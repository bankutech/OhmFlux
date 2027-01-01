from __future__ import annotations

import hashlib
import json
import time
import warnings
from dataclasses import dataclass, field
from typing import Any

import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spla


@dataclass(frozen=True)
class SolverProfile:
    id: str
    label: str
    kind: str  # "direct" | "iterative"
    requires_spd: bool = False
    allows_complex: bool = True
    is_baseline: bool = False
    max_n: int = 15000
    params: dict[str, Any] = field(default_factory=dict)

    def config_hash(self) -> str:
        payload = json.dumps(
            {"id": self.id, "kind": self.kind, "params": self.params},
            sort_keys=True,
            separators=(",", ":"),
        ).encode()
        return hashlib.sha256(payload).hexdigest()[:16]


SOLVER_PROFILES: dict[str, SolverProfile] = {
    "direct_splu": SolverProfile(
        id="direct_splu",
        label="Direct Sparse LU (COLAMD)",
        kind="direct",
        is_baseline=True,
        params={"permc_spec": "COLAMD"},
    ),
    "direct_mmd_ata": SolverProfile(
        id="direct_mmd_ata",
        label="Direct Sparse LU (MMD_AT_PLUS_A)",
        kind="direct",
        params={"permc_spec": "MMD_AT_PLUS_A"},
    ),
    "cg_diag": SolverProfile(
        id="cg_diag",
        label="CG + Diagonal Preconditioner",
        kind="iterative",
        requires_spd=True,
        allows_complex=False,
        params={"maxiter_factor": 4},
    ),
    "gmres_none": SolverProfile(
        id="gmres_none",
        label="GMRES (Unpreconditioned)",
        kind="iterative",
        params={"restart": 20, "maxiter_factor": 1},
    ),
    "gmres_ilu": SolverProfile(
        id="gmres_ilu",
        label="GMRES + ILU Preconditioner",
        kind="iterative",
        params={"restart": 40, "drop_tol": 1e-4, "fill_factor": 10.0, "maxiter_factor": 2},
    ),
    "bicgstab_none": SolverProfile(
        id="bicgstab_none",
        label="BiCGSTAB (Unpreconditioned)",
        kind="iterative",
        params={"maxiter_factor": 4},
    ),
}


@dataclass
class SolverAttemptResult:
    method_id: str
    config_hash: str
    x: np.ndarray | None
    setup_ms: float
    solve_ms: float
    cpu_ms: float
    solver_info: int
    iterations: int | None
    warnings: list[str]
    error: str | None = None
    reused_factor: bool = False


def check_eligibility(profile: SolverProfile, A: sp.csc_matrix, *, spd_certified: bool) -> tuple[bool, str]:
    n, m = A.shape
    if n != m or n == 0:
        return False, "Matrix must be non-empty and square."
    if n > profile.max_n:
        return False, f"Matrix dimension {n} exceeds profile cap {profile.max_n}."
    if A.dtype not in (np.float64, np.complex128, np.float32, np.complex64):
        return False, f"Unsupported dtype {A.dtype}."
    if not np.all(np.isfinite(A.data)):
        return False, "Matrix contains non-finite entries."
    if profile.requires_spd and not spd_certified:
        return False, "CG requires a certified SPD matrix; general MNA systems are excluded."
    if np.iscomplexobj(A) and not profile.allows_complex:
        return False, f"Profile {profile.id} does not support complex systems."
    return True, "Eligible"


def eligible_profiles(A: sp.csc_matrix, *, spd_certified: bool) -> tuple[list[str], dict[str, str]]:
    ok: list[str] = []
    reasons: dict[str, str] = {}
    for pid, prof in SOLVER_PROFILES.items():
        is_ok, reason = check_eligibility(prof, A, spd_certified=spd_certified)
        reasons[pid] = reason
        if is_ok:
            ok.append(pid)
    return ok, reasons


def _jacobi_precond(A: sp.csc_matrix) -> spla.LinearOperator | None:
    diag = A.diagonal()
    if np.any(diag == 0) or not np.all(np.isfinite(diag)):
        return None
    if np.any(np.real(diag) <= 0):
        return None
    inv_diag = 1.0 / diag

    def matvec(v: np.ndarray) -> np.ndarray:
        return inv_diag * v

    return spla.LinearOperator(A.shape, matvec=matvec, dtype=A.dtype)


def solve_with_profile(
    profile_id: str,
    A: sp.csc_matrix,
    b: np.ndarray,
    *,
    spd_certified: bool = False,
    rtol: float = 1e-8,
    atol: float = 1e-10,
    cached_lu: Any = None,
) -> tuple[SolverAttemptResult, Any]:
    """Run one allowlisted solver profile with monotonic timing and warning capture."""
    profile = SOLVER_PROFILES[profile_id]
    cfg_hash = profile.config_hash()
    is_ok, reason = check_eligibility(profile, A, spd_certified=spd_certified)
    if not is_ok:
        return (
            SolverAttemptResult(
                method_id=profile_id,
                config_hash=cfg_hash,
                x=None,
                setup_ms=0.0,
                solve_ms=0.0,
                cpu_ms=0.0,
                solver_info=-100,
                iterations=None,
                warnings=[],
                error=f"INELIGIBLE: {reason}",
            ),
            cached_lu,
        )

    n = A.shape[0]
    if not np.all(np.isfinite(b)):
        return (
            SolverAttemptResult(
                method_id=profile_id,
                config_hash=cfg_hash,
                x=None,
                setup_ms=0.0,
                solve_ms=0.0,
                cpu_ms=0.0,
                solver_info=-101,
                iterations=None,
                warnings=[],
                error="NON_FINITE_RHS",
            ),
            cached_lu,
        )

    captured_warnings: list[str] = []
    setup_ns = 0
    solve_ns = 0
    cpu_t0 = time.process_time_ns()
    new_lu = cached_lu
    reused = False
    iters = 0
    info = 0
    x: np.ndarray | None = None
    err: str | None = None

    with warnings.catch_warnings(record=True) as wlist:
        warnings.simplefilter("always")
        try:
            if profile.kind == "direct":
                if cached_lu is not None:
                    lu = cached_lu
                    reused = True
                else:
                    t0 = time.perf_counter_ns()
                    lu = spla.splu(A, permc_spec=profile.params.get("permc_spec", "COLAMD"))
                    setup_ns = time.perf_counter_ns() - t0
                    new_lu = lu
                t1 = time.perf_counter_ns()
                x = np.asarray(lu.solve(b), dtype=A.dtype)
                solve_ns = time.perf_counter_ns() - t1

            elif profile_id == "cg_diag":
                t0 = time.perf_counter_ns()
                M = _jacobi_precond(A)
                setup_ns = time.perf_counter_ns() - t0
                if M is None:
                    err = "PRECOND_INVALID"
                    info = -2
                else:
                    maxiter = max(40, min(600, profile.params["maxiter_factor"] * n))

                    def cb(_xk):
                        nonlocal iters
                        iters += 1

                    t1 = time.perf_counter_ns()
                    x, info = spla.cg(A, b, rtol=rtol, atol=atol, maxiter=maxiter, M=M, callback=cb)
                    solve_ns = time.perf_counter_ns() - t1

            elif profile_id == "gmres_none":
                maxiter = max(2, min(8, profile.params["maxiter_factor"]))
                restart = min(profile.params["restart"], n)

                def cb(_rk):
                    nonlocal iters
                    iters += 1

                t1 = time.perf_counter_ns()
                x, info = spla.gmres(A, b, rtol=rtol, atol=atol, restart=restart, maxiter=maxiter, callback=cb, callback_type="pr_norm")
                solve_ns = time.perf_counter_ns() - t1

            elif profile_id == "gmres_ilu":
                t0 = time.perf_counter_ns()
                ilu = spla.spilu(
                    A,
                    drop_tol=profile.params["drop_tol"],
                    fill_factor=profile.params["fill_factor"],
                )
                M = spla.LinearOperator(A.shape, matvec=ilu.solve, dtype=A.dtype)
                setup_ns = time.perf_counter_ns() - t0
                maxiter = max(20, min(120, profile.params["maxiter_factor"] * n))
                restart = min(profile.params["restart"], n)

                def cb(_rk):
                    nonlocal iters
                    iters += 1

                t1 = time.perf_counter_ns()
                x, info = spla.gmres(A, b, rtol=rtol, atol=atol, restart=restart, maxiter=maxiter, M=M, callback=cb, callback_type="pr_norm")
                solve_ns = time.perf_counter_ns() - t1

            elif profile_id == "bicgstab_none":
                maxiter = max(30, min(250, profile.params["maxiter_factor"] * n))

                def cb(_xk):
                    nonlocal iters
                    iters += 1

                t1 = time.perf_counter_ns()
                x, info = spla.bicgstab(A, b, rtol=rtol, atol=atol, maxiter=maxiter, callback=cb)
                solve_ns = time.perf_counter_ns() - t1

        except Exception as exc:
            err = f"{type(exc).__name__}: {exc}"
            info = -1
            x = None

    cpu_ms = (time.process_time_ns() - cpu_t0) / 1e6
    for w in wlist:
        captured_warnings.append(f"{w.category.__name__}: {w.message}")

    return (
        SolverAttemptResult(
            method_id=profile_id,
            config_hash=cfg_hash,
            x=x,
            setup_ms=setup_ns / 1e6,
            solve_ms=solve_ns / 1e6,
            cpu_ms=cpu_ms,
            solver_info=int(info),
            iterations=iters if profile.kind == "iterative" else None,
            warnings=captured_warnings,
            error=err,
            reused_factor=reused,
        ),
        new_lu,
    )
