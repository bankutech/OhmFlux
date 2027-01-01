from __future__ import annotations

import math
import time
from dataclasses import dataclass, field
from typing import Any

import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spla

from .solvers import SolverAttemptResult, solve_with_profile


@dataclass
class GuardResult:
    passed: bool
    reason: str
    residual_rel: float | None
    residual_abs: float | None
    backward_error: float | None
    guard_ms: float
    verification_label: str


def evaluate_guard(
    A: sp.csc_matrix,
    b: np.ndarray,
    attempt: SolverAttemptResult,
    *,
    rtol: float = 1e-8,
    atol: float = 1e-10,
    eta_limit: float = 1e-8,
    reference_label: str = "linear_residual_checked",
) -> GuardResult:
    t0 = time.perf_counter_ns()
    if attempt.error is not None or attempt.x is None:
        return GuardResult(
            passed=False,
            reason=attempt.error or "MISSING_SOLUTION",
            residual_rel=None,
            residual_abs=None,
            backward_error=None,
            guard_ms=(time.perf_counter_ns() - t0) / 1e6,
            verification_label="failed",
        )
    if attempt.solver_info != 0:
        return GuardResult(
            passed=False,
            reason=f"NON_CONVERGED (info={attempt.solver_info})",
            residual_rel=None,
            residual_abs=None,
            backward_error=None,
            guard_ms=(time.perf_counter_ns() - t0) / 1e6,
            verification_label="failed",
        )
    if any("singular" in w.lower() or "nan" in w.lower() or "overflow" in w.lower() for w in attempt.warnings):
        return GuardResult(
            passed=False,
            reason=f"SOLVER_WARNING: {attempt.warnings[0]}",
            residual_rel=None,
            residual_abs=None,
            backward_error=None,
            guard_ms=(time.perf_counter_ns() - t0) / 1e6,
            verification_label="failed",
        )

    x = attempt.x
    if x.shape != b.shape:
        return GuardResult(
            passed=False,
            reason="SHAPE_MISMATCH",
            residual_rel=None,
            residual_abs=None,
            backward_error=None,
            guard_ms=(time.perf_counter_ns() - t0) / 1e6,
            verification_label="failed",
        )
    if not np.all(np.isfinite(x)):
        return GuardResult(
            passed=False,
            reason="NON_FINITE_SOLUTION",
            residual_rel=None,
            residual_abs=None,
            backward_error=None,
            guard_ms=(time.perf_counter_ns() - t0) / 1e6,
            verification_label="failed",
        )

    r = b - A @ x
    r_2 = float(np.linalg.norm(r, 2))
    b_2 = float(np.linalg.norm(b, 2))
    r_inf = float(np.max(np.abs(r))) if r.size else 0.0
    b_inf = float(np.max(np.abs(b))) if b.size else 0.0
    x_inf = float(np.max(np.abs(x))) if x.size else 0.0
    a_inf = float(spla.norm(A, np.inf)) if A.nnz else 0.0

    rho = r_2 / max(b_2, 1e-30) if b_2 > atol else r_2
    eta = r_inf / (a_inf * x_inf + b_inf + 1e-30)

    if not (math.isfinite(r_2) and math.isfinite(rho) and math.isfinite(eta)):
        return GuardResult(
            passed=False,
            reason="NON_FINITE_RESIDUAL",
            residual_rel=None,
            residual_abs=None,
            backward_error=None,
            guard_ms=(time.perf_counter_ns() - t0) / 1e6,
            verification_label="failed",
        )

    if b_2 <= atol:
        passed = r_2 <= atol
        reason = "OK_ZERO_RHS" if passed else f"ABS_RESIDUAL_EXCEEDED ({r_2:.2e} > {atol:.2e})"
    else:
        passed = (rho <= rtol or r_2 <= atol) and eta <= eta_limit
        if passed:
            reason = "OK"
        elif rho > rtol and r_2 > atol:
            reason = f"REL_RESIDUAL_EXCEEDED ({rho:.2e} > {rtol:.2e})"
        else:
            reason = f"BACKWARD_ERROR_EXCEEDED ({eta:.2e} > {eta_limit:.2e})"

    return GuardResult(
        passed=passed,
        reason=reason,
        residual_rel=rho,
        residual_abs=r_2,
        backward_error=eta,
        guard_ms=(time.perf_counter_ns() - t0) / 1e6,
        verification_label=reference_label if passed else "failed",
    )


@dataclass
class GuardedSolveOutcome:
    final_state: str  # "VERIFIED" | "VERIFIED_FALLBACK" | "FAILED"
    chosen_method: str
    fallback_used: bool
    final_reason: str
    verification_label: str
    x: np.ndarray | None
    attempts: list[dict[str, Any]] = field(default_factory=list)
    total_ms: float = 0.0


def run_guarded_solve(
    A: sp.csc_matrix,
    b: np.ndarray,
    *,
    preferred_method: str = "direct_splu",
    baseline_method: str = "direct_splu",
    spd_certified: bool = False,
    rtol: float = 1e-8,
    atol: float = 1e-10,
    eta_limit: float = 1e-8,
    feature_ms: float = 0.0,
    policy_ms: float = 0.0,
    force_fallback_reason: str | None = None,
) -> GuardedSolveOutcome:
    """Execute at most one candidate attempt and one baseline fallback if the guard rejects the candidate."""
    t_start = time.perf_counter_ns()
    records: list[dict[str, Any]] = []

    if force_fallback_reason:
        base_att, _ = solve_with_profile(baseline_method, A, b, spd_certified=spd_certified, rtol=rtol, atol=atol)
        base_guard = evaluate_guard(A, b, base_att, rtol=rtol, atol=atol, eta_limit=eta_limit)
        records.append(_attempt_record(base_att, base_guard, order=1, feature_ms=feature_ms, policy_ms=policy_ms, note=force_fallback_reason))
        total_ms = (time.perf_counter_ns() - t_start) / 1e6
        if base_guard.passed:
            return GuardedSolveOutcome(
                final_state="VERIFIED_FALLBACK",
                chosen_method=baseline_method,
                fallback_used=True,
                final_reason=force_fallback_reason,
                verification_label=base_guard.verification_label,
                x=base_att.x,
                attempts=records,
                total_ms=total_ms,
            )
        return GuardedSolveOutcome(
            final_state="FAILED",
            chosen_method=baseline_method,
            fallback_used=True,
            final_reason=f"BASELINE_FAILED: {base_guard.reason}",
            verification_label="failed",
            x=None,
            attempts=records,
            total_ms=total_ms,
        )

    att1, _ = solve_with_profile(preferred_method, A, b, spd_certified=spd_certified, rtol=rtol, atol=atol)
    g1 = evaluate_guard(A, b, att1, rtol=rtol, atol=atol, eta_limit=eta_limit)
    records.append(_attempt_record(att1, g1, order=1, feature_ms=feature_ms, policy_ms=policy_ms))

    if g1.passed:
        total_ms = (time.perf_counter_ns() - t_start) / 1e6
        return GuardedSolveOutcome(
            final_state="VERIFIED",
            chosen_method=preferred_method,
            fallback_used=False,
            final_reason="OK",
            verification_label=g1.verification_label,
            x=att1.x,
            attempts=records,
            total_ms=total_ms,
        )

    if preferred_method == baseline_method:
        total_ms = (time.perf_counter_ns() - t_start) / 1e6
        return GuardedSolveOutcome(
            final_state="FAILED",
            chosen_method=preferred_method,
            fallback_used=False,
            final_reason=f"BASELINE_FAILED: {g1.reason}",
            verification_label="failed",
            x=None,
            attempts=records,
            total_ms=total_ms,
        )

    att2, _ = solve_with_profile(baseline_method, A, b, spd_certified=spd_certified, rtol=rtol, atol=atol)
    g2 = evaluate_guard(A, b, att2, rtol=rtol, atol=atol, eta_limit=eta_limit)
    records.append(_attempt_record(att2, g2, order=2, note=f"Fallback after {preferred_method}: {g1.reason}"))
    total_ms = (time.perf_counter_ns() - t_start) / 1e6

    if g2.passed:
        return GuardedSolveOutcome(
            final_state="VERIFIED_FALLBACK",
            chosen_method=baseline_method,
            fallback_used=True,
            final_reason=f"CANDIDATE_REJECTED: {g1.reason}",
            verification_label=g2.verification_label,
            x=att2.x,
            attempts=records,
            total_ms=total_ms,
        )

    return GuardedSolveOutcome(
        final_state="FAILED",
        chosen_method=baseline_method,
        fallback_used=True,
        final_reason=f"BOTH_FAILED: candidate={g1.reason}; baseline={g2.reason}",
        verification_label="failed",
        x=None,
        attempts=records,
        total_ms=total_ms,
    )


def _attempt_record(
    att: SolverAttemptResult,
    guard: GuardResult,
    *,
    order: int,
    feature_ms: float = 0.0,
    policy_ms: float = 0.0,
    note: str | None = None,
) -> dict[str, Any]:
    return {
        "method_id": att.method_id,
        "config_hash": att.config_hash,
        "order": order,
        "setup_ms": round(att.setup_ms, 5),
        "feature_ms": round(feature_ms, 5),
        "policy_ms": round(policy_ms, 5),
        "solve_ms": round(att.solve_ms, 5),
        "guard_ms": round(guard.guard_ms, 5),
        "cpu_ms": round(att.cpu_ms, 5),
        "solver_info": att.solver_info,
        "iterations": att.iterations,
        "warnings": att.warnings,
        "residual_rel": guard.residual_rel,
        "residual_abs": guard.residual_abs,
        "backward_error": guard.backward_error,
        "outcome": "VERIFIED" if guard.passed else "REJECTED",
        "reason": note or guard.reason,
        "error": att.error,
        "reused_factor": att.reused_factor,
    }
