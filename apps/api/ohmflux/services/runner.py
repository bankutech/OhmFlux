from __future__ import annotations

import json
import math
import time
from pathlib import Path
from typing import Any

import numpy as np

from packages.lab_core import (
    AnalysisSpec,
    CircuitAST,
    assemble_mna,
    assemble_step_matrix,
    eligible_profiles,
    evaluate_guard,
    extract_features,
    parse_netlist,
    run_guarded_solve,
    solve_with_profile,
)
from packages.lab_core.assemble import (
    assemble_ac_matrix,
    evaluate_source_vector,
    matrix_sparsity_preview,
)
from packages.research.pipeline import BASELINE_ID, predict_with_json_model


def load_model_artifact(model_path: Path) -> dict[str, Any] | None:
    if not model_path.exists():
        return None
    try:
        return json.loads(model_path.read_text(encoding="utf-8"))
    except Exception:
        return None


def _select_method(
    mode: str,
    requested_method: str | None,
    eligible: list[str],
    features: dict[str, float],
    model_artifact: dict[str, Any] | None,
) -> tuple[str, dict[str, Any]]:
    if mode == "baseline":
        return BASELINE_ID, {
            "mode": "baseline",
            "recommended_method": BASELINE_ID,
            "reason": "FIXED_BASELINE_MODE",
            "confidence": None,
            "is_ood": False,
            "policy_ms": 0.0,
            "model_hash": None,
            "eligible_methods": eligible,
        }
    if mode == "manual" and requested_method:
        return requested_method, {
            "mode": "manual",
            "recommended_method": requested_method,
            "reason": "MANUAL_SELECTION",
            "confidence": None,
            "is_ood": False,
            "policy_ms": 0.0,
            "model_hash": None,
            "eligible_methods": eligible,
        }
    if model_artifact is None:
        return BASELINE_ID, {
            "mode": "adaptive",
            "recommended_method": BASELINE_ID,
            "reason": "NO_MODEL_AVAILABLE: defaulting to baseline direct sparse LU.",
            "confidence": None,
            "is_ood": False,
            "policy_ms": 0.0,
            "model_hash": None,
            "eligible_methods": eligible,
        }
    pred = predict_with_json_model(model_artifact, features, eligible)
    return pred["recommended_method"], {
        "mode": "adaptive",
        "model_hash": model_artifact.get("model_hash"),
        "eligible_methods": eligible,
        **pred,
    }


def execute_simulation(
    netlist_text: str,
    title: str,
    analysis: AnalysisSpec,
    *,
    mode: str = "adaptive",
    requested_method: str | None = None,
    model_path: Path | None = None,
    cancel_check=None,
) -> dict[str, Any]:
    t_total0 = time.perf_counter_ns()
    ast, issues = parse_netlist(netlist_text, title=title)
    if issues or ast is None:
        return {
            "state": "FAILED",
            "final_reason": issues[0].message if issues else "Invalid circuit.",
            "verification_label": "failed",
            "chosen_method": None,
            "fallback_used": False,
            "attempts": [],
            "features": {},
            "sparsity": {},
            "policy": {},
            "summary": {"issues": [i.to_dict() for i in issues]},
            "series": None,
        }

    mna = assemble_mna(ast)
    if analysis.type == "dc_op":
        A_rep = mna.G
        spd_rep = mna.spd_certified
    elif analysis.type == "ac_sweep":
        A_rep = assemble_ac_matrix(mna, analysis.f_start_hz)
        spd_rep = False
    else:
        A_rep = assemble_step_matrix(mna, analysis.t_step_s)
        spd_rep = False

    sparsity = matrix_sparsity_preview(A_rep, max_bins=28)
    features, feature_ms = extract_features(
        A_rep,
        spd_certified=spd_rep,
        component_counts=mna.component_counts,
        n_branches=mna.n_vsources + mna.n_inductors,
        analysis_type=analysis.type,
    )
    eligible, elig_reasons = eligible_profiles(A_rep, spd_certified=spd_rep)
    model_artifact = load_model_artifact(model_path) if model_path else None
    chosen, policy = _select_method(mode, requested_method, eligible, features, model_artifact)
    policy["eligibility_reasons"] = elig_reasons

    if analysis.type == "dc_op":
        outcome = run_guarded_solve(
            mna.G,
            mna.z_dc,
            preferred_method=chosen,
            baseline_method=BASELINE_ID,
            spd_certified=mna.spd_certified,
            rtol=analysis.relative_tolerance,
            atol=analysis.absolute_tolerance,
            eta_limit=analysis.backward_error_limit,
            feature_ms=feature_ms,
            policy_ms=float(policy.get("policy_ms", 0.0)),
        )
        channels = {}
        if outcome.x is not None:
            for name, val in zip(mna.unknown_names, outcome.x.tolist()):
                channels[name] = round(float(val), 9)
        return {
            "state": outcome.final_state,
            "final_reason": outcome.final_reason,
            "verification_label": outcome.verification_label,
            "chosen_method": outcome.chosen_method,
            "fallback_used": outcome.fallback_used,
            "attempts": outcome.attempts,
            "features": {k: round(float(v), 6) for k, v in features.items()},
            "sparsity": sparsity,
            "policy": policy,
            "summary": {
                "analysis_type": "dc_op",
                "n_unknowns": mna.n,
                "nnz": int(mna.G.nnz),
                "spd_certified": mna.spd_certified,
                "values": channels,
                "total_ms": round((time.perf_counter_ns() - t_total0) / 1e6, 4),
            },
            "series": {
                "x_label": "Unknown",
                "x_unit": "",
                "y_unit": "V / A",
                "x": list(channels.keys()),
                "channels": {"DC Operating Point": list(channels.values())},
            },
        }

    if analysis.type == "ac_sweep":
        decades = math.log10(analysis.f_stop_hz / analysis.f_start_hz)
        n_pts = max(2, min(400, int(math.ceil(decades * analysis.points_per_decade)) + 1))
        freqs = np.logspace(math.log10(analysis.f_start_hz), math.log10(analysis.f_stop_hz), n_pts)
        # First sample through full guarded solve
        A0 = assemble_ac_matrix(mna, float(freqs[0]))
        first_out = run_guarded_solve(
            A0,
            mna.z_ac,
            preferred_method=chosen,
            baseline_method=BASELINE_ID,
            spd_certified=False,
            rtol=analysis.relative_tolerance,
            atol=analysis.absolute_tolerance,
            eta_limit=analysis.backward_error_limit,
            feature_ms=feature_ms,
            policy_ms=float(policy.get("policy_ms", 0.0)),
        )
        if first_out.final_state == "FAILED":
            return {
                "state": "FAILED",
                "final_reason": first_out.final_reason,
                "verification_label": "failed",
                "chosen_method": first_out.chosen_method,
                "fallback_used": first_out.fallback_used,
                "attempts": first_out.attempts,
                "features": {k: round(float(v), 6) for k, v in features.items()},
                "sparsity": sparsity,
                "policy": policy,
                "summary": {"analysis_type": "ac_sweep", "total_ms": round((time.perf_counter_ns() - t_total0) / 1e6, 4)},
                "series": None,
            }

        mag_db: dict[str, list[float]] = {name: [] for name in mna.unknown_names[: mna.n_nodes]}
        phase_deg: dict[str, list[float]] = {name: [] for name in mna.unknown_names[: mna.n_nodes]}
        max_res = 0.0
        for f in freqs:
            if cancel_check and cancel_check():
                return {"state": "CANCELLED", "final_reason": "Cancelled by user.", "verification_label": "cancelled", "chosen_method": first_out.chosen_method, "fallback_used": first_out.fallback_used, "attempts": first_out.attempts, "features": features, "sparsity": sparsity, "policy": policy, "summary": {}, "series": None}
            Af = assemble_ac_matrix(mna, float(f))
            att, _ = solve_with_profile(first_out.chosen_method, Af, mna.z_ac, rtol=analysis.relative_tolerance, atol=analysis.absolute_tolerance)
            g = evaluate_guard(Af, mna.z_ac, att, rtol=analysis.relative_tolerance, atol=analysis.absolute_tolerance, eta_limit=analysis.backward_error_limit)
            if not g.passed or att.x is None:
                att, _ = solve_with_profile(BASELINE_ID, Af, mna.z_ac, rtol=analysis.relative_tolerance, atol=analysis.absolute_tolerance)
                g = evaluate_guard(Af, mna.z_ac, att, rtol=analysis.relative_tolerance, atol=analysis.absolute_tolerance, eta_limit=analysis.backward_error_limit)
            if g.residual_rel is not None:
                max_res = max(max_res, g.residual_rel)
            if att.x is not None:
                for idx, name in enumerate(mna.unknown_names[: mna.n_nodes]):
                    val = complex(att.x[idx])
                    mag_db[name].append(round(20.0 * math.log10(max(abs(val), 1e-12)), 4))
                    phase_deg[name].append(round(math.degrees(np.angle(val)), 3))

        channels_out: dict[str, list[float]] = {}
        for name, arr in mag_db.items():
            channels_out[f"|{name}| dB"] = arr
        for name, arr in phase_deg.items():
            channels_out[f"∠{name} deg"] = arr
        return {
            "state": first_out.final_state,
            "final_reason": first_out.final_reason,
            "verification_label": first_out.verification_label,
            "chosen_method": first_out.chosen_method,
            "fallback_used": first_out.fallback_used,
            "attempts": first_out.attempts,
            "features": {k: round(float(v), 6) for k, v in features.items()},
            "sparsity": sparsity,
            "policy": policy,
            "summary": {
                "analysis_type": "ac_sweep",
                "n_unknowns": mna.n,
                "nnz": int(A_rep.nnz),
                "spd_certified": False,
                "n_points": len(freqs),
                "max_relative_residual": max_res,
                "total_ms": round((time.perf_counter_ns() - t_total0) / 1e6, 4),
            },
            "series": {
                "x_label": "Frequency",
                "x_unit": "Hz",
                "y_unit": "dB / deg",
                "x": [round(float(f), 4) for f in freqs.tolist()],
                "channels": channels_out,
            },
        }

    # Fixed-step implicit backward Euler transient
    dt = analysis.t_step_s
    steps = max(2, min(1000, int(math.ceil(analysis.t_stop_s / dt))))
    A_step = assemble_step_matrix(mna, dt)
    x_prev = np.zeros(mna.n, dtype=np.float64)
    z1 = evaluate_source_vector(ast, mna, dt)
    first_out = run_guarded_solve(
        A_step,
        z1,
        preferred_method=chosen,
        baseline_method=BASELINE_ID,
        spd_certified=False,
        rtol=analysis.relative_tolerance,
        atol=analysis.absolute_tolerance,
        eta_limit=analysis.backward_error_limit,
        feature_ms=feature_ms,
        policy_ms=float(policy.get("policy_ms", 0.0)),
    )
    if first_out.final_state == "FAILED" or first_out.x is None:
        return {
            "state": "FAILED",
            "final_reason": first_out.final_reason,
            "verification_label": "failed",
            "chosen_method": first_out.chosen_method,
            "fallback_used": first_out.fallback_used,
            "attempts": first_out.attempts,
            "features": {k: round(float(v), 6) for k, v in features.items()},
            "sparsity": sparsity,
            "policy": policy,
            "summary": {"analysis_type": "tran_be", "total_ms": round((time.perf_counter_ns() - t_total0) / 1e6, 4)},
            "series": None,
        }

    ts: list[float] = [0.0]
    waveforms: dict[str, list[float]] = {name: [0.0] for name in mna.unknown_names[: mna.n_nodes]}
    max_res = 0.0
    lu_cache = None
    # Also compute a reference direct LU trace for overlay comparison on small systems
    ref_x = np.zeros(mna.n, dtype=np.float64)
    ref_waveforms: dict[str, list[float]] = {name: [0.0] for name in mna.unknown_names[: mna.n_nodes]}
    ref_lu = None
    max_ref_err = 0.0

    for k in range(1, steps + 1):
        if cancel_check and cancel_check():
            return {"state": "CANCELLED", "final_reason": "Cancelled by user.", "verification_label": "cancelled", "chosen_method": first_out.chosen_method, "fallback_used": first_out.fallback_used, "attempts": first_out.attempts, "features": features, "sparsity": sparsity, "policy": policy, "summary": {}, "series": None}
        t_k = k * dt
        rhs = evaluate_source_vector(ast, mna, t_k) + (1.0 / dt) * (mna.C @ x_prev)
        att, lu_cache = solve_with_profile(
            first_out.chosen_method,
            A_step,
            rhs,
            rtol=analysis.relative_tolerance,
            atol=analysis.absolute_tolerance,
            cached_lu=lu_cache if first_out.chosen_method == BASELINE_ID else None,
        )
        g = evaluate_guard(A_step, rhs, att, rtol=analysis.relative_tolerance, atol=analysis.absolute_tolerance, eta_limit=analysis.backward_error_limit)
        if not g.passed or att.x is None:
            att, lu_cache = solve_with_profile(BASELINE_ID, A_step, rhs, rtol=analysis.relative_tolerance, atol=analysis.absolute_tolerance, cached_lu=lu_cache)
            g = evaluate_guard(A_step, rhs, att, rtol=analysis.relative_tolerance, atol=analysis.absolute_tolerance, eta_limit=analysis.backward_error_limit)
        if g.residual_rel is not None:
            max_res = max(max_res, g.residual_rel)
        x_prev = att.x if att.x is not None else x_prev

        rhs_ref = evaluate_source_vector(ast, mna, t_k) + (1.0 / dt) * (mna.C @ ref_x)
        r_att, ref_lu = solve_with_profile(BASELINE_ID, A_step, rhs_ref, cached_lu=ref_lu)
        if r_att.x is not None:
            ref_x = r_att.x
            diff = float(np.max(np.abs(x_prev - ref_x)))
            max_ref_err = max(max_ref_err, diff)

        ts.append(round(t_k * 1000.0, 5))  # milliseconds for UI readability
        for idx, name in enumerate(mna.unknown_names[: mna.n_nodes]):
            waveforms[name].append(round(float(x_prev[idx]), 7))
            ref_waveforms[name].append(round(float(ref_x[idx]), 7))

    return {
        "state": first_out.final_state,
        "final_reason": first_out.final_reason,
        "verification_label": first_out.verification_label,
        "chosen_method": first_out.chosen_method,
        "fallback_used": first_out.fallback_used,
        "attempts": first_out.attempts,
        "features": {k: round(float(v), 6) for k, v in features.items()},
        "sparsity": sparsity,
        "policy": policy,
        "summary": {
            "analysis_type": "tran_be",
            "n_unknowns": mna.n,
            "nnz": int(A_step.nnz),
            "spd_certified": False,
            "n_points": len(ts),
            "max_relative_residual": max_res,
            "max_reference_diff_v": max_ref_err,
            "total_ms": round((time.perf_counter_ns() - t_total0) / 1e6, 4),
        },
        "series": {
            "x_label": "Time",
            "x_unit": "ms",
            "y_unit": "V",
            "x": ts,
            "channels": waveforms,
            "reference_channels": ref_waveforms,
        },
    }
