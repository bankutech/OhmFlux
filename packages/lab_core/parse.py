from __future__ import annotations

import math
import re
from collections import defaultdict, deque

from .ast import (
    CircuitAST,
    Component,
    ComponentKind,
    MAX_ABS_SOURCE_VALUE,
    MAX_COMPONENTS,
    MAX_COMPONENT_VALUE,
    MAX_INPUT_BYTES,
    MAX_UNKNOWNS,
    MIN_COMPONENT_VALUE,
    ValidationIssue,
    default_unit,
)

_ID_RE = re.compile(r"^[RCLVI][A-Za-z0-9_]{0,31}$")
_NODE_RE = re.compile(r"^[A-Za-z0-9_]{1,32}$")
_NUM_RE = re.compile(
    r"^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)(Meg|MEG|meg|G|g|k|K|m|u|U|n|N|p|P)?$"
)
_AC_RE = re.compile(r"^AC\s+(\S+)(?:\s+(\S+))?$", re.IGNORECASE)
_WAVE_RE = re.compile(r"^(STEP|SINE)\(([^)]*)\)$", re.IGNORECASE)

_SCALE_MAP: dict[str, float] = {
    "G": 1e9,
    "g": 1e9,
    "Meg": 1e6,
    "MEG": 1e6,
    "meg": 1e6,
    "k": 1e3,
    "K": 1e3,
    "m": 1e-3,
    "u": 1e-6,
    "U": 1e-6,
    "n": 1e-9,
    "N": 1e-9,
    "p": 1e-12,
    "P": 1e-12,
}


class ParseError(ValueError):
    def __init__(self, issues: list[ValidationIssue]):
        self.issues = issues
        summary = issues[0].message if issues else "Invalid circuit input."
        super().__init__(summary)


def parse_si_number(token: str) -> float | None:
    cleaned = token.strip()
    if not cleaned:
        return None
    m = _NUM_RE.match(cleaned)
    if not m:
        return None
    base_str, suffix = m.group(1), m.group(2)
    try:
        val = float(base_str)
    except ValueError:
        return None
    if suffix:
        val *= _SCALE_MAP[suffix]
    if not math.isfinite(val):
        return None
    return val


def _normalize_node(raw: str) -> str:
    if raw.upper() == "GND" or raw == "0":
        return "0"
    return raw


def parse_netlist(
    text: str,
    title: str = "Untitled circuit",
    source_kind: str = "netlist",
) -> tuple[CircuitAST | None, list[ValidationIssue]]:
    issues: list[ValidationIssue] = []
    if not isinstance(text, str):
        return None, [ValidationIssue("INVALID_INPUT", "Netlist must be text.")]
    encoded = text.encode("utf-8", errors="replace")
    if len(encoded) > MAX_INPUT_BYTES:
        return None, [
            ValidationIssue(
                "INPUT_TOO_LARGE",
                f"Input is {len(encoded)} bytes; maximum allowed is {MAX_INPUT_BYTES} bytes.",
            )
        ]
    if "\x00" in text:
        return None, [ValidationIssue("INVALID_CHARACTER", "Null bytes are not allowed in netlists.")]

    components: list[Component] = []
    seen_ids: set[str] = set()
    lines = text.splitlines()
    for idx, raw_line in enumerate(lines, start=1):
        stripped = raw_line.strip()
        if not stripped:
            continue
        if stripped.startswith("*"):
            if idx == 1 and title == "Untitled circuit":
                cand = stripped[1:].strip()
                if cand:
                    title = cand[:120]
            continue
        if stripped.startswith("."):
            issues.append(
                ValidationIssue(
                    code="UNSUPPORTED_DIRECTIVE",
                    message="Only the restricted passive-circuit grammar is supported; SPICE dot-directives are rejected.",
                    line=idx,
                    column=1,
                    expected="R, C, L, V, or I component line",
                )
            )
            continue

        tokens = stripped.split()
        if len(tokens) < 4:
            issues.append(
                ValidationIssue(
                    code="MALFORMED_LINE",
                    message="Expected at least 4 tokens: <id> <node+> <node-> <value>.",
                    line=idx,
                    column=1,
                    expected="R, C, L, V or I",
                )
            )
            continue

        comp_id, raw_pos, raw_neg, raw_val = tokens[0], tokens[1], tokens[2], tokens[3]
        if not _ID_RE.match(comp_id):
            issues.append(
                ValidationIssue(
                    code="UNSUPPORTED_ELEMENT",
                    message=f"Element '{comp_id}' is not allowed. Only R, C, L, V, and I elements are supported.",
                    line=idx,
                    column=1,
                    component_id=comp_id,
                    expected="R, C, L, V or I",
                )
            )
            continue
        if comp_id in seen_ids:
            issues.append(
                ValidationIssue(
                    code="DUPLICATE_ID",
                    message=f"Duplicate component ID '{comp_id}'.",
                    line=idx,
                    column=1,
                    component_id=comp_id,
                )
            )
            continue

        if not _NODE_RE.match(raw_pos) or not _NODE_RE.match(raw_neg):
            issues.append(
                ValidationIssue(
                    code="INVALID_NODE",
                    message=f"Invalid node name in '{comp_id}'. Use alphanumeric/underscore names or 0/GND.",
                    line=idx,
                    column=len(comp_id) + 2,
                    component_id=comp_id,
                )
            )
            continue

        node_pos = _normalize_node(raw_pos)
        node_neg = _normalize_node(raw_neg)
        if node_pos == node_neg:
            issues.append(
                ValidationIssue(
                    code="SELF_LOOP",
                    message=f"Component '{comp_id}' connects node '{node_pos}' to itself.",
                    line=idx,
                    column=1,
                    component_id=comp_id,
                )
            )
            continue

        val = parse_si_number(raw_val)
        if val is None:
            issues.append(
                ValidationIssue(
                    code="INVALID_VALUE",
                    message=f"Could not parse finite numeric literal '{raw_val}' for '{comp_id}'.",
                    line=idx,
                    column=1,
                    component_id=comp_id,
                )
            )
            continue

        kind: ComponentKind = comp_id[0]  # type: ignore[assignment]
        ac_mag = 0.0
        ac_phase_deg = 0.0
        waveform = "dc"
        freq_hz = 0.0

        rest = " ".join(tokens[4:]).strip()
        if rest:
            if kind not in ("V", "I"):
                issues.append(
                    ValidationIssue(
                        code="UNEXPECTED_TOKENS",
                        message=f"Passive element '{comp_id}' does not accept trailing modifiers '{rest}'.",
                        line=idx,
                        column=1,
                        component_id=comp_id,
                    )
                )
                continue
            rem_tokens = tokens[4:]
            pos = 0
            bad_mod = False
            while pos < len(rem_tokens):
                tok = rem_tokens[pos]
                if tok.upper() == "AC":
                    if pos + 1 >= len(rem_tokens):
                        issues.append(
                            ValidationIssue("INVALID_MODIFIER", f"Missing AC magnitude on '{comp_id}'.", line=idx, component_id=comp_id)
                        )
                        bad_mod = True
                        break
                    mag = parse_si_number(rem_tokens[pos + 1])
                    if mag is None or abs(mag) > MAX_ABS_SOURCE_VALUE:
                        issues.append(
                            ValidationIssue("INVALID_VALUE", f"Invalid AC magnitude on '{comp_id}'.", line=idx, component_id=comp_id)
                        )
                        bad_mod = True
                        break
                    ac_mag = mag
                    pos += 2
                    if pos < len(rem_tokens) and rem_tokens[pos].upper() not in ("AC",) and not _WAVE_RE.match(rem_tokens[pos]):
                        ph = parse_si_number(rem_tokens[pos])
                        if ph is None or abs(ph) > 3600.0:
                            issues.append(
                                ValidationIssue("INVALID_VALUE", f"Invalid AC phase on '{comp_id}'.", line=idx, component_id=comp_id)
                            )
                            bad_mod = True
                            break
                        ac_phase_deg = ph
                        pos += 1
                    continue
                wm = _WAVE_RE.match(tok)
                if wm:
                    wkind = wm.group(1).lower()
                    args = [a.strip() for a in wm.group(2).split(",") if a.strip()]
                    if wkind == "step" and len(args) == 1:
                        sv = parse_si_number(args[0])
                        if sv is None or abs(sv) > MAX_ABS_SOURCE_VALUE:
                            bad_mod = True
                            issues.append(ValidationIssue("INVALID_VALUE", f"Invalid STEP value on '{comp_id}'.", line=idx, component_id=comp_id))
                            break
                        val = sv
                        waveform = "step"
                        pos += 1
                        continue
                    if wkind == "sine" and len(args) == 2:
                        sv = parse_si_number(args[0])
                        fv = parse_si_number(args[1])
                        if sv is None or fv is None or abs(sv) > MAX_ABS_SOURCE_VALUE or fv <= 0 or fv > 1e8:
                            bad_mod = True
                            issues.append(ValidationIssue("INVALID_VALUE", f"Invalid SINE arguments on '{comp_id}'.", line=idx, component_id=comp_id))
                            break
                        val = sv
                        freq_hz = fv
                        waveform = "sine"
                        pos += 1
                        continue
                issues.append(
                    ValidationIssue(
                        "UNSUPPORTED_MODIFIER",
                        f"Unsupported modifier '{tok}' on '{comp_id}'.",
                        line=idx,
                        component_id=comp_id,
                    )
                )
                bad_mod = True
                break
            if bad_mod:
                continue

        if kind in ("R", "C", "L"):
            if val <= 0 or val < MIN_COMPONENT_VALUE or val > MAX_COMPONENT_VALUE:
                issues.append(
                    ValidationIssue(
                        code="OUT_OF_RANGE",
                        message=f"'{comp_id}' value must be finite and positive within [{MIN_COMPONENT_VALUE:g}, {MAX_COMPONENT_VALUE:g}].",
                        line=idx,
                        component_id=comp_id,
                    )
                )
                continue
        else:
            if abs(val) > MAX_ABS_SOURCE_VALUE:
                issues.append(
                    ValidationIssue(
                        code="OUT_OF_RANGE",
                        message=f"Source '{comp_id}' magnitude exceeds educational bound ({MAX_ABS_SOURCE_VALUE:g}).",
                        line=idx,
                        component_id=comp_id,
                    )
                )
                continue

        seen_ids.add(comp_id)
        components.append(
            Component(
                id=comp_id,
                kind=kind,
                node_pos=node_pos,
                node_neg=node_neg,
                value=val,
                unit=default_unit(kind),
                ac_mag=ac_mag,
                ac_phase_deg=ac_phase_deg,
                waveform=waveform,  # type: ignore[arg-type]
                freq_hz=freq_hz,
            )
        )
        if len(components) > MAX_COMPONENTS:
            issues.append(
                ValidationIssue(
                    code="TOO_MANY_COMPONENTS",
                    message=f"Exceeded component cap ({MAX_COMPONENTS}).",
                    line=idx,
                )
            )
            break

    if issues:
        return None, issues

    ast = CircuitAST(title=title, components=tuple(components), source_kind=source_kind)
    topo_issues = validate_circuit_ast(ast)
    if topo_issues:
        return None, topo_issues
    return ast, []


def validate_circuit_ast(ast: CircuitAST) -> list[ValidationIssue]:
    issues: list[ValidationIssue] = []
    if not ast.components:
        return [ValidationIssue("EMPTY_CIRCUIT", "Circuit must contain at least one element.")]
    if len(ast.components) > MAX_COMPONENTS:
        return [ValidationIssue("TOO_MANY_COMPONENTS", f"Maximum supported components is {MAX_COMPONENTS}.")]

    seen_ids: set[str] = set()
    has_ground = False
    adj: dict[str, set[str]] = defaultdict(set)
    voltage_edges: list[tuple[str, str, str]] = []

    for c in ast.components:
        if c.id in seen_ids:
            issues.append(ValidationIssue("DUPLICATE_ID", f"Duplicate component ID '{c.id}'.", component_id=c.id))
        seen_ids.add(c.id)
        if not _ID_RE.match(c.id) or c.id[0] != c.kind:
            issues.append(ValidationIssue("INVALID_ID", f"Component ID '{c.id}' does not match kind '{c.kind}'.", component_id=c.id))
        if c.node_pos == c.node_neg:
            issues.append(ValidationIssue("SELF_LOOP", f"Component '{c.id}' connects a node to itself.", component_id=c.id))
        if c.node_pos == ast.ground_node or c.node_neg == ast.ground_node:
            has_ground = True
        if c.kind in ("R", "C", "L"):
            if not math.isfinite(c.value) or c.value < MIN_COMPONENT_VALUE or c.value > MAX_COMPONENT_VALUE:
                issues.append(ValidationIssue("OUT_OF_RANGE", f"Component '{c.id}' value out of bounds.", component_id=c.id))
        else:
            if not math.isfinite(c.value) or abs(c.value) > MAX_ABS_SOURCE_VALUE:
                issues.append(ValidationIssue("OUT_OF_RANGE", f"Source '{c.id}' value out of bounds.", component_id=c.id))
        adj[c.node_pos].add(c.node_neg)
        adj[c.node_neg].add(c.node_pos)
        if c.kind == "V":
            voltage_edges.append((c.id, c.node_pos, c.node_neg))

    if not has_ground:
        issues.append(
            ValidationIssue(
                code="MISSING_GROUND",
                message="Circuit requires at least one connection to reference ground node '0' (or 'GND').",
                expected="node 0",
            )
        )
        return issues

    non_ground = ast.non_ground_nodes()
    n_vsources = sum(1 for c in ast.components if c.kind == "V")
    n_inductors = sum(1 for c in ast.components if c.kind == "L")
    est_unknowns = len(non_ground) + n_vsources + n_inductors
    if est_unknowns > MAX_UNKNOWNS:
        issues.append(
            ValidationIssue(
                code="TOO_MANY_UNKNOWNS",
                message=f"Circuit has {est_unknowns} MNA unknowns; cap is {MAX_UNKNOWNS}.",
            )
        )

    visited: set[str] = {ast.ground_node}
    q: deque[str] = deque([ast.ground_node])
    while q:
        cur = q.popleft()
        for nxt in adj[cur]:
            if nxt not in visited:
                visited.add(nxt)
                q.append(nxt)
    floating = sorted(set(non_ground) - visited)
    if floating:
        issues.append(
            ValidationIssue(
                code="FLOATING_NODE",
                message=f"Disconnected floating node(s) without path to ground: {', '.join(floating[:8])}.",
            )
        )

    v_adj: dict[str, set[str]] = defaultdict(set)
    for vid, a, b in voltage_edges:
        if b in v_adj[a]:
            issues.append(
                ValidationIssue(
                    code="VOLTAGE_SOURCE_LOOP",
                    message=f"Ideal voltage source '{vid}' forms a closed loop of voltage sources.",
                    component_id=vid,
                )
            )
        v_adj[a].add(b)
        v_adj[b].add(a)

    return issues


def validate_netlist(text: str, title: str = "Untitled circuit") -> dict:
    ast, issues = parse_netlist(text, title=title)
    if issues or ast is None:
        return {
            "valid": False,
            "ast": None,
            "issues": [i.to_dict() for i in issues],
        }
    return {
        "valid": True,
        "ast": ast.to_dict(),
        "issues": [],
    }
