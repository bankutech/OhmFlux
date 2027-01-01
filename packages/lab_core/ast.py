from __future__ import annotations

import hashlib
import json
import math
from dataclasses import dataclass, field
from typing import Any, Literal

GRAMMAR_VERSION = "ohmflux-passive-1.0"
ComponentKind = Literal["R", "C", "L", "V", "I"]
AnalysisType = Literal["dc_op", "ac_sweep", "tran_be"]

MAX_COMPONENTS = 5000
MAX_UNKNOWNS = 1000
MAX_SAMPLES = 5000
MAX_INPUT_BYTES = 262_144
MAX_ABS_SOURCE_VALUE = 1e6
MAX_COMPONENT_VALUE = 1e12
MIN_COMPONENT_VALUE = 1e-15


@dataclass(frozen=True)
class ValidationIssue:
    code: str
    message: str
    line: int | None = None
    column: int | None = None
    component_id: str | None = None
    expected: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "code": self.code,
            "message": self.message,
            "line": self.line,
            "column": self.column,
            "component_id": self.component_id,
            "expected": self.expected,
        }


@dataclass(frozen=True)
class Component:
    id: str
    kind: ComponentKind
    node_pos: str
    node_neg: str
    value: float
    unit: str
    ac_mag: float = 0.0
    ac_phase_deg: float = 0.0
    waveform: Literal["dc", "step", "sine"] = "dc"
    freq_hz: float = 0.0
    x: float | None = None
    y: float | None = None

    def canonical_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "kind": self.kind,
            "node_pos": self.node_pos,
            "node_neg": self.node_neg,
            "value": float(self.value),
            "unit": self.unit,
            "ac_mag": float(self.ac_mag),
            "ac_phase_deg": float(self.ac_phase_deg),
            "waveform": self.waveform,
            "freq_hz": float(self.freq_hz),
        }

    def to_dict(self) -> dict[str, Any]:
        data = self.canonical_dict()
        data["x"] = self.x
        data["y"] = self.y
        return data


@dataclass(frozen=True)
class CircuitAST:
    title: str
    components: tuple[Component, ...]
    ground_node: str = "0"
    grammar_version: str = GRAMMAR_VERSION
    source_kind: str = "manual"
    metadata: dict[str, Any] = field(default_factory=dict)

    def sorted_components(self) -> tuple[Component, ...]:
        return tuple(sorted(self.components, key=lambda c: (c.kind, c.id)))

    def non_ground_nodes(self) -> tuple[str, ...]:
        nodes: set[str] = set()
        for comp in self.components:
            if comp.node_pos != self.ground_node:
                nodes.add(comp.node_pos)
            if comp.node_neg != self.ground_node:
                nodes.add(comp.node_neg)
        return tuple(sorted(nodes))

    def canonical_payload(self) -> dict[str, Any]:
        return {
            "grammar_version": self.grammar_version,
            "ground_node": self.ground_node,
            "components": [c.canonical_dict() for c in self.sorted_components()],
        }

    def canonical_hash(self) -> str:
        encoded = json.dumps(
            self.canonical_payload(), sort_keys=True, separators=(",", ":")
        ).encode("utf-8")
        return hashlib.sha256(encoded).hexdigest()

    def to_netlist(self) -> str:
        lines = [f"* {self.title}"]
        for c in self.sorted_components():
            base = f"{c.id} {c.node_pos} {c.node_neg} {format_si(c.value)}"
            if c.kind in ("V", "I"):
                if c.waveform == "sine" and c.freq_hz > 0:
                    base += f" SINE({format_si(c.value)} {format_si(c.freq_hz)})"
                elif c.waveform == "step":
                    base += f" STEP({format_si(c.value)})"
                if c.ac_mag != 0.0:
                    base += f" AC {format_si(c.ac_mag)} {c.ac_phase_deg:g}"
            lines.append(base)
        return "\n".join(lines) + "\n"

    def to_dict(self) -> dict[str, Any]:
        return {
            "title": self.title,
            "grammar_version": self.grammar_version,
            "ground_node": self.ground_node,
            "source_kind": self.source_kind,
            "canonical_hash": self.canonical_hash(),
            "nodes": list(self.non_ground_nodes()),
            "components": [c.to_dict() for c in self.sorted_components()],
            "metadata": self.metadata,
        }


@dataclass(frozen=True)
class AnalysisSpec:
    type: AnalysisType = "dc_op"
    relative_tolerance: float = 1e-8
    absolute_tolerance: float = 1e-10
    backward_error_limit: float = 1e-8
    f_start_hz: float = 1.0
    f_stop_hz: float = 1e5
    points_per_decade: int = 10
    t_stop_s: float = 1e-2
    t_step_s: float = 1e-4

    def validate(self) -> list[ValidationIssue]:
        issues: list[ValidationIssue] = []
        if self.type not in ("dc_op", "ac_sweep", "tran_be"):
            issues.append(
                ValidationIssue(
                    code="UNSUPPORTED_ANALYSIS",
                    message=f"Unsupported analysis type '{self.type}'.",
                    expected="dc_op, ac_sweep, or tran_be",
                )
            )
        for name, val in [
            ("relative_tolerance", self.relative_tolerance),
            ("absolute_tolerance", self.absolute_tolerance),
            ("backward_error_limit", self.backward_error_limit),
        ]:
            if not math.isfinite(val) or val <= 0 or val > 1e-2:
                issues.append(
                    ValidationIssue(
                        code="INVALID_TOLERANCE",
                        message=f"{name} must be finite in (0, 1e-2].",
                    )
                )
        if self.type == "ac_sweep":
            if not (math.isfinite(self.f_start_hz) and math.isfinite(self.f_stop_hz)):
                issues.append(ValidationIssue("INVALID_FREQUENCY", "Frequencies must be finite."))
            elif self.f_start_hz <= 0 or self.f_stop_hz < self.f_start_hz:
                issues.append(ValidationIssue("INVALID_FREQUENCY", "Require 0 < f_start_hz <= f_stop_hz."))
            if self.points_per_decade < 1 or self.points_per_decade > 200:
                issues.append(ValidationIssue("INVALID_SWEEP", "points_per_decade must be in [1, 200]."))
            decades = math.log10(self.f_stop_hz / self.f_start_hz) if self.f_start_hz > 0 and self.f_stop_hz >= self.f_start_hz else 0.0
            est_points = int(math.ceil(decades * self.points_per_decade)) + 1
            if est_points > MAX_SAMPLES:
                issues.append(ValidationIssue("TOO_MANY_SAMPLES", f"AC sweep requests {est_points} samples; cap is {MAX_SAMPLES}."))
        if self.type == "tran_be":
            if not (math.isfinite(self.t_stop_s) and math.isfinite(self.t_step_s)):
                issues.append(ValidationIssue("INVALID_TIME_GRID", "Time bounds must be finite."))
            elif self.t_stop_s <= 0 or self.t_step_s <= 0 or self.t_step_s > self.t_stop_s:
                issues.append(ValidationIssue("INVALID_TIME_GRID", "Require 0 < t_step_s <= t_stop_s."))
            else:
                steps = int(math.ceil(self.t_stop_s / self.t_step_s)) + 1
                if steps > MAX_SAMPLES:
                    issues.append(ValidationIssue("TOO_MANY_SAMPLES", f"Transient requests {steps} samples; cap is {MAX_SAMPLES}."))
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "type": self.type,
            "relative_tolerance": float(self.relative_tolerance),
            "absolute_tolerance": float(self.absolute_tolerance),
            "backward_error_limit": float(self.backward_error_limit),
            "f_start_hz": float(self.f_start_hz),
            "f_stop_hz": float(self.f_stop_hz),
            "points_per_decade": int(self.points_per_decade),
            "t_stop_s": float(self.t_stop_s),
            "t_step_s": float(self.t_step_s),
        }


def default_unit(kind: ComponentKind) -> str:
    return {"R": "Ohm", "C": "F", "L": "H", "V": "V", "I": "A"}[kind]


def format_si(value: float) -> str:
    if value == 0.0:
        return "0"
    abs_val = abs(value)
    for prefix, scale in [
        ("G", 1e9),
        ("Meg", 1e6),
        ("k", 1e3),
        ("", 1.0),
        ("m", 1e-3),
        ("u", 1e-6),
        ("n", 1e-9),
        ("p", 1e-12),
    ]:
        if abs_val >= scale:
            scaled = value / scale
            if abs(scaled) < 1000.0 or prefix == "G":
                return f"{scaled:.6g}{prefix}"
    return f"{value:.6e}"
