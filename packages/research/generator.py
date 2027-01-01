from __future__ import annotations

import hashlib
import math
import random
from dataclasses import dataclass
from typing import Any

import numpy as np
import scipy.sparse as sp

from packages.lab_core import CircuitAST, Component, assemble_mna, assemble_step_matrix, extract_features


@dataclass
class GeneratedCase:
    case_id: str
    family_id: str
    group_id: str
    is_ood_family: bool
    topology_hash: str
    seed: int
    n: int
    nnz: int
    spd_certified: bool
    analysis_type: str
    A: sp.csc_matrix
    b: np.ndarray
    features: dict[str, float]
    feature_ms: float

    def metadata_dict(self) -> dict[str, Any]:
        return {
            "case_id": self.case_id,
            "family_id": self.family_id,
            "group_id": self.group_id,
            "is_ood_family": self.is_ood_family,
            "topology_hash": self.topology_hash,
            "seed": self.seed,
            "n": self.n,
            "nnz": self.nnz,
            "spd_certified": self.spd_certified,
            "analysis_type": self.analysis_type,
            "features": {k: round(float(v), 6) for k, v in self.features.items()},
            "feature_ms": round(float(self.feature_ms), 5),
        }


def _topo_hash(A: sp.csc_matrix) -> str:
    h = hashlib.sha256()
    h.update(str(A.shape).encode())
    h.update(A.indptr.tobytes())
    h.update(A.indices.tobytes())
    return h.hexdigest()[:16]


def _build_resistor_ladder(rng: random.Random, stages: int) -> CircuitAST:
    comps: list[Component] = [Component("I1", "I", "n1", "0", rng.uniform(1e-3, 5e-2), "A")]
    rid = 1
    for i in range(1, stages + 1):
        r_ser = 10.0 ** rng.uniform(1.5, 4.0)
        r_sh = 10.0 ** rng.uniform(2.0, 4.5)
        if i < stages:
            comps.append(Component(f"R{rid}", "R", f"n{i}", f"n{i+1}", r_ser, "Ohm"))
            rid += 1
        comps.append(Component(f"R{rid}", "R", f"n{i}", "0", r_sh, "Ohm"))
        rid += 1
    return CircuitAST(title=f"Ladder_{stages}", components=tuple(comps), source_kind="synthetic")


def _build_sparse_grid(rng: random.Random, rows: int, cols: int, spread_decades: float = 1.5) -> CircuitAST:
    comps: list[Component] = [Component("I1", "I", "n0_0", "0", rng.uniform(5e-3, 5e-2), "A")]
    rid = 1
    for r in range(rows):
        for c in range(cols):
            u = f"n{r}_{c}"
            if c + 1 < cols:
                val = 10.0 ** rng.uniform(2.0 - spread_decades / 2, 2.0 + spread_decades / 2)
                comps.append(Component(f"R{rid}", "R", u, f"n{r}_{c+1}", val, "Ohm"))
                rid += 1
            if r + 1 < rows:
                val = 10.0 ** rng.uniform(2.0 - spread_decades / 2, 2.0 + spread_decades / 2)
                comps.append(Component(f"R{rid}", "R", u, f"n{r+1}_{c}", val, "Ohm"))
                rid += 1
    # Ground bottom-right corner and one mid-edge node
    comps.append(Component(f"R{rid}", "R", f"n{rows-1}_{cols-1}", "0", 10.0 ** rng.uniform(1.5, 3.0), "Ohm"))
    rid += 1
    comps.append(Component(f"R{rid}", "R", f"n{rows-1}_0", "0", 10.0 ** rng.uniform(1.5, 3.0), "Ohm"))
    return CircuitAST(title=f"Grid_{rows}x{cols}", components=tuple(comps), source_kind="synthetic")


def _build_rc_ladder(rng: random.Random, stages: int) -> tuple[CircuitAST, float]:
    comps: list[Component] = [Component("V1", "V", "n0", "0", rng.uniform(1.0, 10.0), "V", waveform="step")]
    rid = 1
    cid = 1
    for i in range(stages):
        r_val = 10.0 ** rng.uniform(2.0, 3.8)
        c_val = 10.0 ** rng.uniform(-7.0, -5.5)
        comps.append(Component(f"R{rid}", "R", f"n{i}", f"n{i+1}", r_val, "Ohm"))
        comps.append(Component(f"C{cid}", "C", f"n{i+1}", "0", c_val, "F"))
        rid += 1
        cid += 1
    dt = 10.0 ** rng.uniform(-5.0, -3.5)
    return CircuitAST(title=f"RC_Ladder_{stages}", components=tuple(comps), source_kind="synthetic"), dt


def _build_source_constrained_mesh(rng: random.Random, rows: int, cols: int) -> CircuitAST:
    comps: list[Component] = [Component("V1", "V", "n0_0", "0", rng.uniform(3.0, 15.0), "V", waveform="dc")]
    rid = 1
    for r in range(rows):
        for c in range(cols):
            u = f"n{r}_{c}"
            if c + 1 < cols:
                comps.append(Component(f"R{rid}", "R", u, f"n{r}_{c+1}", 10.0 ** rng.uniform(2.0, 4.0), "Ohm"))
                rid += 1
            if r + 1 < rows:
                comps.append(Component(f"R{rid}", "R", u, f"n{r+1}_{c}", 10.0 ** rng.uniform(2.0, 4.0), "Ohm"))
                rid += 1
    comps.append(Component(f"R{rid}", "R", f"n{rows-1}_{cols-1}", "0", 10.0 ** rng.uniform(2.0, 3.5), "Ohm"))
    return CircuitAST(title=f"VSrcGrid_{rows}x{cols}", components=tuple(comps), source_kind="synthetic")


def _build_rlc_chain(rng: random.Random, stages: int) -> tuple[CircuitAST, float]:
    comps: list[Component] = [Component("V1", "V", "n0", "0", rng.uniform(2.0, 12.0), "V", waveform="step")]
    rid = cid = lid = 1
    for i in range(stages):
        comps.append(Component(f"R{rid}", "R", f"n{i}", f"m{i}", 10.0 ** rng.uniform(1.0, 2.5), "Ohm"))
        comps.append(Component(f"L{lid}", "L", f"m{i}", f"n{i+1}", 10.0 ** rng.uniform(-3.0, -1.5), "H"))
        comps.append(Component(f"C{cid}", "C", f"n{i+1}", "0", 10.0 ** rng.uniform(-7.0, -5.5), "F"))
        rid += 1
        lid += 1
        cid += 1
    dt = 10.0 ** rng.uniform(-5.0, -4.0)
    return CircuitAST(title=f"RLC_Chain_{stages}", components=tuple(comps), source_kind="synthetic"), dt


def generate_corpus(seed: int = 2027, cases_per_group: int = 2) -> list[GeneratedCase]:
    """Generate a compact, reproducible educational corpus with explicit topology groups and one held-out OOD family."""
    rng = random.Random(seed)
    cases: list[GeneratedCase] = []
    idx = 0

    def add_case(
        family_id: str,
        group_id: str,
        ast: CircuitAST,
        *,
        analysis_type: str = "dc_op",
        dt: float | None = None,
        is_ood: bool = False,
        case_seed: int = 0,
    ) -> None:
        nonlocal idx
        idx += 1
        mna = assemble_mna(ast)
        if analysis_type == "tran_be" and dt is not None:
            A = assemble_step_matrix(mna, dt)
            b = mna.z_dc.copy()
            spd = False
        else:
            A = mna.G
            b = mna.z_dc.copy()
            spd = mna.spd_certified
        feats, f_ms = extract_features(
            A,
            spd_certified=spd,
            component_counts=mna.component_counts,
            n_branches=mna.n_vsources + mna.n_inductors,
            analysis_type=analysis_type,
        )
        cases.append(
            GeneratedCase(
                case_id=f"case-{idx:04d}",
                family_id=family_id,
                group_id=group_id,
                is_ood_family=is_ood,
                topology_hash=_topo_hash(A),
                seed=case_seed,
                n=int(A.shape[0]),
                nnz=int(A.nnz),
                spd_certified=spd,
                analysis_type=analysis_type,
                A=A,
                b=b,
                features=feats,
                feature_ms=f_ms,
            )
        )

    # 1. Grounded resistor ladders (SPD)
    for stages in [12, 24, 48, 80, 120]:
        gid = f"resistor_ladder_{stages}"
        for rep in range(cases_per_group):
            cs = seed + idx * 17 + rep
            add_case("resistor_ladder", gid, _build_resistor_ladder(random.Random(cs), stages), case_seed=cs)

    # 2. Grounded 2D sparse resistor grids (SPD)
    for r, c in [(4, 4), (6, 6), (8, 8), (10, 10), (12, 12)]:
        gid = f"sparse_grid_{r}x{c}"
        for rep in range(cases_per_group):
            cs = seed + idx * 19 + rep
            add_case("sparse_grid", gid, _build_sparse_grid(random.Random(cs), r, c), case_seed=cs)

    # 3. Source-constrained grids (indefinite MNA)
    for r, c in [(4, 4), (6, 6), (8, 8), (10, 10)]:
        gid = f"source_mesh_{r}x{c}"
        for rep in range(cases_per_group):
            cs = seed + idx * 23 + rep
            add_case("source_mesh", gid, _build_source_constrained_mesh(random.Random(cs), r, c), case_seed=cs)

    # 4. RC ladders (backward Euler transient step matrix)
    for stages in [10, 20, 40, 60, 90]:
        gid = f"rc_ladder_{stages}"
        for rep in range(cases_per_group):
            cs = seed + idx * 29 + rep
            ast, dt = _build_rc_ladder(random.Random(cs), stages)
            add_case("rc_ladder", gid, ast, analysis_type="tran_be", dt=dt, case_seed=cs)

    # 5. Damped RLC chains (inductive branch variables)
    for stages in [6, 12, 20, 32]:
        gid = f"rlc_chain_{stages}"
        for rep in range(cases_per_group):
            cs = seed + idx * 31 + rep
            ast, dt = _build_rlc_chain(random.Random(cs), stages)
            add_case("rlc_chain", gid, ast, analysis_type="tran_be", dt=dt, case_seed=cs)

    # 6. Held-out OOD family: strongly heterogeneous (6-decade spread) larger grids
    for r, c in [(14, 14), (16, 16)]:
        gid = f"ood_hetero_grid_{r}x{c}"
        for rep in range(max(1, cases_per_group)):
            cs = seed + 9000 + idx * 37 + rep
            add_case(
                "ood_hetero_grid",
                gid,
                _build_sparse_grid(random.Random(cs), r, c, spread_decades=6.0),
                is_ood=True,
                case_seed=cs,
            )

    return cases
