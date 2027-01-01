from __future__ import annotations

from .ast import AnalysisSpec, CircuitAST, Component

PRESETS: dict[str, dict] = {
    "rc_lowpass": {
        "id": "rc_lowpass",
        "name": "RC Low-Pass Filter",
        "family": "rc_filter",
        "description": "First-order passive RC low-pass network with step stimulus for transient and AC inspection.",
        "default_analysis": AnalysisSpec(
            type="tran_be",
            t_stop_s=0.006,
            t_step_s=0.0001,
            f_start_hz=10.0,
            f_stop_hz=100_000.0,
            points_per_decade=12,
        ),
        "components": [
            Component("V1", "V", "in", "0", 5.0, "V", ac_mag=1.0, waveform="step", x=100, y=150),
            Component("R1", "R", "in", "out", 1000.0, "Ohm", x=250, y=90),
            Component("C1", "C", "out", "0", 1e-6, "F", x=370, y=150),
        ],
    },
    "voltage_divider": {
        "id": "voltage_divider",
        "name": "Precision Voltage Divider",
        "family": "resistor_chain",
        "description": "Two-resistor analytic DC divider (Vout = Vin * R2 / (R1 + R2)).",
        "default_analysis": AnalysisSpec(type="dc_op"),
        "components": [
            Component("V1", "V", "n1", "0", 10.0, "V", ac_mag=1.0, waveform="dc", x=100, y=150),
            Component("R1", "R", "n1", "n2", 2000.0, "Ohm", x=250, y=90),
            Component("R2", "R", "n2", "0", 3000.0, "Ohm", x=370, y=150),
        ],
    },
    "resistor_ladder": {
        "id": "resistor_ladder",
        "name": "6-Stage Resistor Ladder",
        "family": "resistor_ladder",
        "description": "Sparse banded ladder driven by a current source (certified SPD principal minor).",
        "default_analysis": AnalysisSpec(type="dc_op"),
        "components": [
            Component("I1", "I", "n1", "0", 0.01, "A", x=80, y=160),
            Component("R1", "R", "n1", "n2", 1000.0, "Ohm", x=150, y=90),
            Component("R2", "R", "n2", "0", 2000.0, "Ohm", x=200, y=160),
            Component("R3", "R", "n2", "n3", 1000.0, "Ohm", x=250, y=90),
            Component("R4", "R", "n3", "0", 2000.0, "Ohm", x=300, y=160),
            Component("R5", "R", "n3", "n4", 1000.0, "Ohm", x=350, y=90),
            Component("R6", "R", "n4", "0", 2000.0, "Ohm", x=400, y=160),
            Component("R7", "R", "n4", "n5", 1000.0, "Ohm", x=450, y=90),
            Component("R8", "R", "n5", "0", 2000.0, "Ohm", x=500, y=160),
            Component("R9", "R", "n5", "n6", 1000.0, "Ohm", x=550, y=90),
            Component("R10", "R", "n6", "0", 1000.0, "Ohm", x=600, y=160),
        ],
    },
    "wheatstone_bridge": {
        "id": "wheatstone_bridge",
        "name": "Wheatstone Bridge",
        "family": "bridge",
        "description": "Classic balanced/unbalanced four-arm bridge with central detector resistor.",
        "default_analysis": AnalysisSpec(type="dc_op"),
        "components": [
            Component("V1", "V", "src", "0", 12.0, "V", waveform="dc", x=90, y=150),
            Component("R1", "R", "src", "a", 1000.0, "Ohm", x=200, y=80),
            Component("R2", "R", "src", "b", 1000.0, "Ohm", x=200, y=220),
            Component("R3", "R", "a", "0", 1000.0, "Ohm", x=360, y=80),
            Component("R4", "R", "b", "0", 2000.0, "Ohm", x=360, y=220),
            Component("R5", "R", "a", "b", 1500.0, "Ohm", x=280, y=150),
        ],
    },
    "damped_rlc": {
        "id": "damped_rlc",
        "name": "Damped Series RLC",
        "family": "rlc",
        "description": "Underdamped passive RLC resonator driven by a 5 V step input.",
        "default_analysis": AnalysisSpec(
            type="tran_be",
            t_stop_s=0.008,
            t_step_s=0.00004,
            f_start_hz=50.0,
            f_stop_hz=50_000.0,
            points_per_decade=20,
        ),
        "components": [
            Component("V1", "V", "in", "0", 5.0, "V", ac_mag=1.0, waveform="step", x=90, y=150),
            Component("R1", "R", "in", "n1", 40.0, "Ohm", x=190, y=90),
            Component("L1", "L", "n1", "out", 0.015, "H", x=310, y=90),
            Component("C1", "C", "out", "0", 1e-6, "F", x=410, y=150),
        ],
    },
    "sparse_grid_4x4": {
        "id": "sparse_grid_4x4",
        "name": "Sparse 4x4 Resistor Grid",
        "family": "sparse_grid",
        "description": "2D grounded resistor mesh (SPD Laplacian minor) driven by a corner current injection.",
        "default_analysis": AnalysisSpec(type="dc_op"),
        "components": [],
    },
}


def _build_grid_components(rows: int = 4, cols: int = 4, r_ohm: float = 100.0) -> list[Component]:
    comps: list[Component] = [
        Component("I1", "I", "n0_0", "0", 0.05, "A", x=70, y=120),
    ]
    idx = 1
    for r in range(rows):
        for c in range(cols):
            u = f"n{r}_{c}"
            if c + 1 < cols:
                comps.append(Component(f"R{idx}", "R", u, f"n{r}_{c+1}", r_ohm, "Ohm"))
                idx += 1
            if r + 1 < rows:
                comps.append(Component(f"R{idx}", "R", u, f"n{r+1}_{c}", r_ohm, "Ohm"))
                idx += 1
    comps.append(Component(f"R{idx}", "R", f"n{rows-1}_{cols-1}", "0", r_ohm, "Ohm"))
    return comps


PRESETS["sparse_grid_4x4"]["components"] = _build_grid_components(4, 4, 100.0)


def list_presets() -> list[dict]:
    items = []
    for preset in PRESETS.values():
        ast = CircuitAST(
            title=preset["name"],
            components=tuple(preset["components"]),
            source_kind="preset",
            metadata={"preset_id": preset["id"], "family": preset["family"]},
        )
        items.append(
            {
                "id": preset["id"],
                "name": preset["name"],
                "family": preset["family"],
                "description": preset["description"],
                "component_count": len(ast.components),
                "node_count": len(ast.non_ground_nodes()),
                "default_analysis": preset["default_analysis"].to_dict(),
                "netlist": ast.to_netlist(),
                "canonical_hash": ast.canonical_hash(),
                "ast": ast.to_dict(),
            }
        )
    return items


def get_preset(preset_id: str) -> tuple[CircuitAST, AnalysisSpec] | None:
    preset = PRESETS.get(preset_id)
    if not preset:
        return None
    ast = CircuitAST(
        title=preset["name"],
        components=tuple(preset["components"]),
        source_kind="preset",
        metadata={"preset_id": preset["id"], "family": preset["family"]},
    )
    return ast, preset["default_analysis"]
