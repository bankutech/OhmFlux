from __future__ import annotations

import math

import numpy as np
import pytest
import scipy.sparse as sp

from packages.lab_core import (
    AnalysisSpec,
    assemble_mna,
    assemble_step_matrix,
    eligible_profiles,
    evaluate_guard,
    extract_features,
    get_preset,
    parse_netlist,
    run_guarded_solve,
    solve_with_profile,
)
from packages.lab_core.assemble import assemble_ac_matrix, evaluate_source_vector
from packages.lab_core.solvers import SolverAttemptResult


def test_parser_accepts_valid_and_canonical_hash_is_order_invariant():
    n1 = """* Divider
V1 in 0 10
R1 in out 2k
R2 out 0 3k
"""
    n2 = """* Divider
R2 out GND 3000
R1 in out 2.0K
V1 in 0 10.0
"""
    ast1, err1 = parse_netlist(n1)
    ast2, err2 = parse_netlist(n2)
    assert err1 == [] and ast1 is not None
    assert err2 == [] and ast2 is not None
    assert ast1.canonical_hash() == ast2.canonical_hash()


@pytest.mark.parametrize(
    "bad_netlist,expected_code",
    [
        (".include /etc/passwd\nR1 a 0 1k\n", "UNSUPPORTED_DIRECTIVE"),
        (".control\nrun\n.endc\nR1 a 0 1k\n", "UNSUPPORTED_DIRECTIVE"),
        ("Q1 a b c 2N2222\nR1 a 0 1k\n", "UNSUPPORTED_ELEMENT"),
        ("R1 a b 1k\nR2 b c 2k\n", "MISSING_GROUND"),
        ("R1 a 0 1k\nR2 x y 2k\n", "FLOATING_NODE"),
        ("R1 a 0 1k\nR1 a 0 2k\n", "DUPLICATE_ID"),
        ("R1 a 0 -10\n", "OUT_OF_RANGE"),
        ("R1 a a 10\n", "SELF_LOOP"),
        ("V1 a 0 5\nV2 a 0 3\n", "VOLTAGE_SOURCE_LOOP"),
        ("R1 a 0 1k\x00\n", "INVALID_CHARACTER"),
        ("R1 a 0 NaN\n", "INVALID_VALUE"),
    ],
)
def test_parser_rejects_invalid_and_unsupported_inputs(bad_netlist: str, expected_code: str):
    ast, issues = parse_netlist(bad_netlist)
    assert ast is None
    assert any(i.code == expected_code for i in issues), f"Got issues: {issues}"


def test_analytic_voltage_divider_dc():
    preset = get_preset("voltage_divider")
    assert preset is not None
    ast, _ = preset
    mna = assemble_mna(ast)
    assert not mna.spd_certified  # has ideal voltage source constraint
    ok, _ = eligible_profiles(mna.G, spd_certified=mna.spd_certified)
    assert "cg_diag" not in ok
    assert "direct_splu" in ok

    outcome = run_guarded_solve(mna.G, mna.z_dc, preferred_method="direct_splu", spd_certified=mna.spd_certified)
    assert outcome.final_state == "VERIFIED"
    assert outcome.x is not None
    idx_n1 = mna.node_indices["n1"]
    idx_n2 = mna.node_indices["n2"]
    assert math.isclose(outcome.x[idx_n1], 10.0, rel_tol=1e-12, abs_tol=1e-12)
    assert math.isclose(outcome.x[idx_n2], 6.0, rel_tol=1e-12, abs_tol=1e-12)


def test_analytic_wheatstone_bridge_dc():
    preset = get_preset("wheatstone_bridge")
    assert preset is not None
    ast, _ = preset
    mna = assemble_mna(ast)
    outcome = run_guarded_solve(mna.G, mna.z_dc, preferred_method="direct_splu", spd_certified=mna.spd_certified)
    assert outcome.final_state == "VERIFIED"
    assert outcome.x is not None
    # Verify KCL at node a: (Va-12)/1000 + Va/1000 + (Va-Vb)/1500 = 0
    va = outcome.x[mna.node_indices["a"]]
    vb = outcome.x[mna.node_indices["b"]]
    kcl_a = (va - 12.0) / 1000.0 + va / 1000.0 + (va - vb) / 1500.0
    kcl_b = (vb - 12.0) / 1000.0 + vb / 2000.0 + (vb - va) / 1500.0
    assert abs(kcl_a) < 1e-12
    assert abs(kcl_b) < 1e-12


def test_spd_certified_resistor_ladder_allows_cg():
    preset = get_preset("resistor_ladder")
    assert preset is not None
    ast, _ = preset
    mna = assemble_mna(ast)
    assert mna.spd_certified is True
    ok, _ = eligible_profiles(mna.G, spd_certified=True)
    assert "cg_diag" in ok

    out_lu = run_guarded_solve(mna.G, mna.z_dc, preferred_method="direct_splu", spd_certified=True)
    out_cg = run_guarded_solve(mna.G, mna.z_dc, preferred_method="cg_diag", spd_certified=True)
    assert out_lu.final_state == "VERIFIED"
    assert out_cg.final_state == "VERIFIED"
    assert out_lu.x is not None and out_cg.x is not None
    rel_diff = np.linalg.norm(out_cg.x - out_lu.x) / np.linalg.norm(out_lu.x)
    assert rel_diff < 1e-7


def test_rc_lowpass_ac_cutoff_analytic():
    preset = get_preset("rc_lowpass")
    assert preset is not None
    ast, _ = preset
    mna = assemble_mna(ast)
    fc = 1.0 / (2.0 * math.pi * 1000.0 * 1e-6)
    A_ac = assemble_ac_matrix(mna, fc)
    out = run_guarded_solve(A_ac, mna.z_ac, preferred_method="direct_splu", spd_certified=False)
    assert out.final_state == "VERIFIED"
    assert out.x is not None
    v_out = out.x[mna.node_indices["out"]]
    assert math.isclose(abs(v_out), 1.0 / math.sqrt(2.0), rel_tol=1e-9)
    assert math.isclose(math.degrees(np.angle(v_out)), -45.0, abs_tol=1e-6)


def test_rc_lowpass_transient_converges_with_step_halving():
    preset = get_preset("rc_lowpass")
    assert preset is not None
    ast, _ = preset
    mna = assemble_mna(ast)
    tau = 1000.0 * 1e-6
    t_end = 0.002
    exact = 5.0 * (1.0 - math.exp(-t_end / tau))

    def run_be(dt: float) -> float:
        A = assemble_step_matrix(mna, dt)
        x = np.zeros(mna.n, dtype=np.float64)
        steps = int(round(t_end / dt))
        lu_cache = None
        for k in range(1, steps + 1):
            rhs = evaluate_source_vector(ast, mna, k * dt) + (1.0 / dt) * (mna.C @ x)
            att, lu_cache = solve_with_profile("direct_splu", A, rhs, cached_lu=lu_cache)
            assert att.x is not None
            x = att.x
        return float(x[mna.node_indices["out"]])

    err_coarse = abs(run_be(2e-4) - exact)
    err_fine = abs(run_be(1e-4) - exact)
    # Backward Euler is O(dt); halving dt reduces error roughly by 2x
    assert err_fine < err_coarse * 0.6


def test_guard_rejects_wrong_and_nonfinite_candidates():
    preset = get_preset("voltage_divider")
    assert preset is not None
    ast, _ = preset
    mna = assemble_mna(ast)

    wrong = SolverAttemptResult(
        method_id="fake_bad",
        config_hash="0",
        x=np.ones(mna.n, dtype=np.float64) * 999.0,
        setup_ms=0.0,
        solve_ms=0.1,
        cpu_ms=0.1,
        solver_info=0,
        iterations=1,
        warnings=[],
    )
    g_wrong = evaluate_guard(mna.G, mna.z_dc, wrong)
    assert g_wrong.passed is False
    assert "RESIDUAL" in g_wrong.reason or "BACKWARD" in g_wrong.reason

    nan_att = SolverAttemptResult(
        method_id="fake_nan",
        config_hash="0",
        x=np.full(mna.n, np.nan),
        setup_ms=0.0,
        solve_ms=0.1,
        cpu_ms=0.1,
        solver_info=0,
        iterations=1,
        warnings=[],
    )
    g_nan = evaluate_guard(mna.G, mna.z_dc, nan_att)
    assert g_nan.passed is False
    assert g_nan.reason == "NON_FINITE_SOLUTION"


def test_guard_fallback_when_ineligible_method_requested():
    preset = get_preset("voltage_divider")
    assert preset is not None
    ast, _ = preset
    mna = assemble_mna(ast)
    outcome = run_guarded_solve(mna.G, mna.z_dc, preferred_method="cg_diag", spd_certified=False)
    assert outcome.final_state == "VERIFIED_FALLBACK"
    assert outcome.fallback_used is True
    assert outcome.chosen_method == "direct_splu"
    assert len(outcome.attempts) == 2


def test_zero_rhs_guard_uses_absolute_criterion():
    A = sp.eye(3, format="csc", dtype=np.float64)
    b = np.zeros(3, dtype=np.float64)
    good = SolverAttemptResult("direct_splu", "0", np.zeros(3), 0.0, 0.0, 0.0, 0, None, [])
    bad = SolverAttemptResult("direct_splu", "0", np.full(3, 1e-4), 0.0, 0.0, 0.0, 0, None, [])
    assert evaluate_guard(A, b, good, atol=1e-10).passed is True
    assert evaluate_guard(A, b, bad, atol=1e-10).passed is False


def test_feature_extraction_is_finite_and_leak_free():
    preset = get_preset("sparse_grid_4x4")
    assert preset is not None
    ast, _ = preset
    mna = assemble_mna(ast)
    feats, ms = extract_features(
        mna.G,
        spd_certified=mna.spd_certified,
        component_counts=mna.component_counts,
        n_branches=mna.n_vsources + mna.n_inductors,
        analysis_type="dc_op",
    )
    assert ms >= 0.0
    assert all(math.isfinite(v) for v in feats.values())
    assert feats["spd_certified"] == 1.0
    assert feats["log_n"] > 0.0
