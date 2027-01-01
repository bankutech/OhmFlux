from __future__ import annotations

import math
import time
from typing import Any

import numpy as np
import scipy.sparse as sp

FEATURE_SCHEMA_VERSION = "ohmflux-features-1.0"

ANALYSIS_CODE = {"dc_op": 0.0, "ac_sweep": 1.0, "tran_be": 2.0, "generic_matrix": 3.0}

FEATURE_NAMES: tuple[str, ...] = (
    "log_n",
    "log_nnz",
    "density",
    "nnz_per_row",
    "deg_mean",
    "deg_std",
    "deg_max",
    "bw_rel_max",
    "bw_rel_mean",
    "diag_zero_frac",
    "diag_dom_frac",
    "diag_dom_min",
    "struct_sym_ratio",
    "num_sym_ratio",
    "is_complex",
    "spd_certified",
    "log_val_range",
    "n_r",
    "n_c",
    "n_l",
    "n_v",
    "n_i",
    "branch_frac",
    "analysis_code",
    "reuse_flag",
)


def extract_features(
    A: sp.csc_matrix,
    *,
    spd_certified: bool = False,
    component_counts: dict[str, int] | None = None,
    n_branches: int = 0,
    analysis_type: str = "dc_op",
    reuse_flag: bool = False,
) -> tuple[dict[str, float], float]:
    """Extract cheap, leakage-free pre-solve sparse structural features. Returns (features, elapsed_ms)."""
    t0 = time.perf_counter_ns()
    n = int(A.shape[0])
    nnz = int(A.nnz)
    counts = component_counts or {}

    if n == 0 or nnz == 0:
        feats = {k: 0.0 for k in FEATURE_NAMES}
        feats["analysis_code"] = ANALYSIS_CODE.get(analysis_type, 3.0)
        return feats, (time.perf_counter_ns() - t0) / 1e6

    csr = A.tocsr()
    row_deg = np.diff(csr.indptr).astype(np.float64)
    deg_mean = float(np.mean(row_deg))
    deg_std = float(np.std(row_deg))
    deg_max = float(np.max(row_deg))

    coo = A.tocoo()
    bw = np.abs(coo.row - coo.col).astype(np.float64)
    bw_rel_max = float(np.max(bw) / max(1, n))
    bw_rel_mean = float(np.mean(bw) / max(1, n))

    diag = A.diagonal()
    abs_diag = np.abs(diag)
    diag_zero_frac = float(np.mean(abs_diag == 0.0))

    abs_csr = np.abs(csr)
    row_sums = np.asarray(abs_csr.sum(axis=1)).ravel()
    off_sums = np.maximum(0.0, row_sums - abs_diag)
    denom = np.where(off_sums > 0, off_sums, 1.0)
    ratios = np.where(off_sums > 0, abs_diag / denom, np.where(abs_diag > 0, 10.0, 0.0))
    diag_dom_frac = float(np.mean(abs_diag >= off_sums))
    diag_dom_min = float(np.min(ratios)) if ratios.size else 0.0
    diag_dom_min = min(diag_dom_min, 1e3)

    # Structural symmetry ratio
    AT = A.T.tocsr()
    p_A = csr.copy()
    p_A.data = np.ones_like(p_A.data, dtype=np.float64)
    p_AT = AT.copy()
    p_AT.data = np.ones_like(p_AT.data, dtype=np.float64)
    shared = int(p_A.multiply(p_AT).nnz)
    struct_sym_ratio = float(shared / max(1, nnz))

    # Sampled numerical symmetry check (cheap without full norm if huge)
    diff = A - A.T
    diff_norm = float(np.max(np.abs(diff.data))) if diff.nnz else 0.0
    a_max = float(np.max(np.abs(A.data))) if nnz else 1.0
    num_sym_ratio = float(max(0.0, 1.0 - min(1.0, diff_norm / max(a_max, 1e-30))))

    abs_data = np.abs(A.data)
    nonzero_data = abs_data[abs_data > 0]
    if nonzero_data.size:
        val_min = float(np.min(nonzero_data))
        val_max = float(np.max(nonzero_data))
        log_val_range = math.log10(max(val_max / max(val_min, 1e-30), 1.0))
    else:
        log_val_range = 0.0

    feats: dict[str, float] = {
        "log_n": math.log10(max(1, n)),
        "log_nnz": math.log10(max(1, nnz)),
        "density": float(nnz / max(1, n * n)),
        "nnz_per_row": float(nnz / max(1, n)),
        "deg_mean": deg_mean,
        "deg_std": deg_std,
        "deg_max": deg_max,
        "bw_rel_max": bw_rel_max,
        "bw_rel_mean": bw_rel_mean,
        "diag_zero_frac": diag_zero_frac,
        "diag_dom_frac": diag_dom_frac,
        "diag_dom_min": diag_dom_min,
        "struct_sym_ratio": struct_sym_ratio,
        "num_sym_ratio": num_sym_ratio,
        "is_complex": 1.0 if np.iscomplexobj(A) else 0.0,
        "spd_certified": 1.0 if spd_certified else 0.0,
        "log_val_range": float(log_val_range),
        "n_r": float(counts.get("R", 0)),
        "n_c": float(counts.get("C", 0)),
        "n_l": float(counts.get("L", 0)),
        "n_v": float(counts.get("V", 0)),
        "n_i": float(counts.get("I", 0)),
        "branch_frac": float(n_branches / max(1, n)),
        "analysis_code": ANALYSIS_CODE.get(analysis_type, 3.0),
        "reuse_flag": 1.0 if reuse_flag else 0.0,
    }
    elapsed_ms = (time.perf_counter_ns() - t0) / 1e6
    return feats, elapsed_ms


def features_to_vector(feats: dict[str, float]) -> np.ndarray:
    return np.asarray([float(feats.get(name, 0.0)) for name in FEATURE_NAMES], dtype=np.float64)


def feature_summary(feats: dict[str, float]) -> dict[str, Any]:
    return {
        "schema_version": FEATURE_SCHEMA_VERSION,
        "values": {k: round(float(v), 6) for k, v in feats.items()},
    }
