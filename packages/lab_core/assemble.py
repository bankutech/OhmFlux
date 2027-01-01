from __future__ import annotations

import hashlib
import math
from collections import defaultdict, deque
from dataclasses import dataclass
from typing import Any

import numpy as np
import scipy.sparse as sp

from .ast import CircuitAST


@dataclass(frozen=True)
class MNASystem:
    G: sp.csc_matrix
    C: sp.csc_matrix
    z_dc: np.ndarray
    z_ac: np.ndarray
    unknown_names: tuple[str, ...]
    node_indices: dict[str, int]
    n_nodes: int
    n_vsources: int
    n_inductors: int
    spd_certified: bool
    canonical_hash: str
    component_counts: dict[str, int]

    @property
    def n(self) -> int:
        return int(self.G.shape[0])


def matrix_hash(A: sp.spmatrix) -> str:
    csc = A.tocsc()
    csc.sum_duplicates()
    csc.sort_indices()
    h = hashlib.sha256()
    h.update(str(csc.shape).encode())
    h.update(str(csc.dtype).encode())
    h.update(csc.indptr.tobytes())
    h.update(csc.indices.tobytes())
    h.update(csc.data.tobytes())
    return h.hexdigest()


def _to_canonical_csc(rows: list[int], cols: list[int], vals: list[float], n: int, dtype=np.float64) -> sp.csc_matrix:
    if not rows:
        return sp.csc_matrix((n, n), dtype=dtype)
    mat = sp.coo_matrix((np.asarray(vals, dtype=dtype), (rows, cols)), shape=(n, n), dtype=dtype).tocsc()
    mat.sum_duplicates()
    mat.eliminate_zeros()
    mat.sort_indices()
    return mat


def check_spd_certificate(ast: CircuitAST, A: sp.csc_matrix) -> bool:
    """Structural certificate: grounded, connected, resistor-only (and optional current sources) yields a weighted Laplacian principal minor which is SPD."""
    if np.iscomplexobj(A) or A.shape[0] != A.shape[1] or A.shape[0] == 0:
        return False
    for c in ast.components:
        if c.kind not in ("R", "I"):
            return False
        if c.kind == "R" and c.value <= 0:
            return False

    adj: dict[str, set[str]] = defaultdict(set)
    for c in ast.components:
        if c.kind == "R":
            adj[c.node_pos].add(c.node_neg)
            adj[c.node_neg].add(c.node_pos)

    if ast.ground_node not in adj:
        return False
    visited: set[str] = {ast.ground_node}
    q: deque[str] = deque([ast.ground_node])
    while q:
        u = q.popleft()
        for v in adj[u]:
            if v not in visited:
                visited.add(v)
                q.append(v)
    return set(ast.non_ground_nodes()).issubset(visited)


def assemble_mna(ast: CircuitAST) -> MNASystem:
    comps = ast.sorted_components()
    nodes = ast.non_ground_nodes()
    node_idx = {name: i for i, name in enumerate(nodes)}
    n_nodes = len(nodes)

    vsources = [c for c in comps if c.kind == "V"]
    inductors = [c for c in comps if c.kind == "L"]
    n_v = len(vsources)
    n_l = len(inductors)
    n = n_nodes + n_v + n_l

    unknown_names: list[str] = [f"V({name})" for name in nodes]
    unknown_names.extend(f"I({c.id})" for c in vsources)
    unknown_names.extend(f"I({c.id})" for c in inductors)

    g_rows: list[int] = []
    g_cols: list[int] = []
    g_vals: list[float] = []

    c_rows: list[int] = []
    c_cols: list[int] = []
    c_vals: list[float] = []

    z_dc = np.zeros(n, dtype=np.float64)
    z_ac = np.zeros(n, dtype=np.complex128)
    counts: dict[str, int] = {"R": 0, "C": 0, "L": 0, "V": 0, "I": 0}

    def stamp(rows: list[int], cols: list[int], vals: list[float], r: int, c: int, v: float) -> None:
        rows.append(r)
        cols.append(c)
        vals.append(v)

    for comp in comps:
        counts[comp.kind] = counts.get(comp.kind, 0) + 1
        ip = node_idx.get(comp.node_pos)
        in_ = node_idx.get(comp.node_neg)

        if comp.kind == "R":
            g = 1.0 / comp.value
            if ip is not None:
                stamp(g_rows, g_cols, g_vals, ip, ip, g)
            if in_ is not None:
                stamp(g_rows, g_cols, g_vals, in_, in_, g)
            if ip is not None and in_ is not None:
                stamp(g_rows, g_cols, g_vals, ip, in_, -g)
                stamp(g_rows, g_cols, g_vals, in_, ip, -g)

        elif comp.kind == "C":
            cap = comp.value
            if ip is not None:
                stamp(c_rows, c_cols, c_vals, ip, ip, cap)
            if in_ is not None:
                stamp(c_rows, c_cols, c_vals, in_, in_, cap)
            if ip is not None and in_ is not None:
                stamp(c_rows, c_cols, c_vals, ip, in_, -cap)
                stamp(c_rows, c_cols, c_vals, in_, ip, -cap)

        elif comp.kind == "I":
            ph = math.radians(comp.ac_phase_deg)
            iac = comp.ac_mag * (math.cos(ph) + 1j * math.sin(ph))
            if ip is not None:
                z_dc[ip] += comp.value
                z_ac[ip] += iac
            if in_ is not None:
                z_dc[in_] -= comp.value
                z_ac[in_] -= iac

    for idx, comp in enumerate(vsources):
        k = n_nodes + idx
        ip = node_idx.get(comp.node_pos)
        in_ = node_idx.get(comp.node_neg)
        if ip is not None:
            stamp(g_rows, g_cols, g_vals, ip, k, 1.0)
            stamp(g_rows, g_cols, g_vals, k, ip, 1.0)
        if in_ is not None:
            stamp(g_rows, g_cols, g_vals, in_, k, -1.0)
            stamp(g_rows, g_cols, g_vals, k, in_, -1.0)
        ph = math.radians(comp.ac_phase_deg)
        z_dc[k] = comp.value
        z_ac[k] = comp.ac_mag * (math.cos(ph) + 1j * math.sin(ph))

    for idx, comp in enumerate(inductors):
        k = n_nodes + n_v + idx
        ip = node_idx.get(comp.node_pos)
        in_ = node_idx.get(comp.node_neg)
        if ip is not None:
            stamp(g_rows, g_cols, g_vals, ip, k, 1.0)
            stamp(g_rows, g_cols, g_vals, k, ip, 1.0)
        if in_ is not None:
            stamp(g_rows, g_cols, g_vals, in_, k, -1.0)
            stamp(g_rows, g_cols, g_vals, k, in_, -1.0)
        stamp(c_rows, c_cols, c_vals, k, k, -comp.value)

    G = _to_canonical_csc(g_rows, g_cols, g_vals, n, dtype=np.float64)
    C = _to_canonical_csc(c_rows, c_cols, c_vals, n, dtype=np.float64)

    spd_cert = check_spd_certificate(ast, G)
    h = hashlib.sha256()
    h.update(ast.canonical_hash().encode())
    h.update(matrix_hash(G).encode())
    h.update(matrix_hash(C).encode())

    return MNASystem(
        G=G,
        C=C,
        z_dc=z_dc,
        z_ac=z_ac,
        unknown_names=tuple(unknown_names),
        node_indices=node_idx,
        n_nodes=n_nodes,
        n_vsources=n_v,
        n_inductors=n_l,
        spd_certified=spd_cert,
        canonical_hash=h.hexdigest(),
        component_counts=counts,
    )


def evaluate_source_vector(ast: CircuitAST, mna: MNASystem, t_s: float) -> np.ndarray:
    comps = ast.sorted_components()
    z = np.zeros(mna.n, dtype=np.float64)
    vsources = [c for c in comps if c.kind == "V"]

    for comp in comps:
        if comp.kind == "I":
            val = _source_val_at(comp.value, comp.waveform, comp.freq_hz, t_s)
            ip = mna.node_indices.get(comp.node_pos)
            in_ = mna.node_indices.get(comp.node_neg)
            if ip is not None:
                z[ip] += val
            if in_ is not None:
                z[in_] -= val

    for idx, comp in enumerate(vsources):
        k = mna.n_nodes + idx
        z[k] = _source_val_at(comp.value, comp.waveform, comp.freq_hz, t_s)

    return z


def _source_val_at(val: float, waveform: str, freq_hz: float, t_s: float) -> float:
    if waveform == "sine" and freq_hz > 0:
        return val * math.sin(2.0 * math.pi * freq_hz * t_s)
    if waveform == "step":
        return val if t_s >= 0.0 else 0.0
    return val


def assemble_step_matrix(mna: MNASystem, dt_s: float) -> sp.csc_matrix:
    if dt_s <= 0 or not math.isfinite(dt_s):
        raise ValueError("dt_s must be positive and finite.")
    A = (mna.G + (1.0 / dt_s) * mna.C).tocsc()
    A.sum_duplicates()
    A.eliminate_zeros()
    A.sort_indices()
    return A


def assemble_ac_matrix(mna: MNASystem, freq_hz: float) -> sp.csc_matrix:
    omega = 2.0 * math.pi * freq_hz
    A = (mna.G.astype(np.complex128) + (1j * omega) * mna.C.astype(np.complex128)).tocsc()
    A.sum_duplicates()
    A.eliminate_zeros()
    A.sort_indices()
    return A


def matrix_sparsity_preview(A: sp.spmatrix, max_bins: int = 32) -> dict[str, Any]:
    """Return bounded non-zero pattern coordinates suitable for lightweight SVG visualization."""
    coo = A.tocoo()
    n = int(coo.shape[0])
    nnz = int(coo.nnz)
    bins = min(max_bins, max(1, n))
    if n == 0 or nnz == 0:
        return {"n": n, "nnz": nnz, "bins": bins, "points": []}
    counts: dict[tuple[int, int], float] = {}
    scale = bins / n
    max_abs = float(np.max(np.abs(coo.data))) if nnz else 1.0
    for r, c, v in zip(coo.row.tolist(), coo.col.tolist(), np.abs(coo.data).tolist()):
        br = min(bins - 1, int(r * scale))
        bc = min(bins - 1, int(c * scale))
        prev = counts.get((br, bc), 0.0)
        if v > prev:
            counts[(br, bc)] = v
    pts = [
        {"r": br, "c": bc, "w": round(val / max_abs, 4) if max_abs > 0 else 0.0}
        for (br, bc), val in sorted(counts.items())
    ]
    return {"n": n, "nnz": nnz, "bins": bins, "points": pts}
