import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSeriesBounds,
  computeTimingBreakdown,
  formatComponentValue,
  formatGateSpec,
  formatResidual,
  groupFeaturesByDomain,
  sortBenchmarkCases,
} from './format';

test('formatComponentValue renders SI engineering units cleanly', () => {
  assert.equal(formatComponentValue(40, 'Ohm'), '40 Ω');
  assert.equal(formatComponentValue(1000, 'Ohm'), '1 kΩ');
  assert.equal(formatComponentValue(0.015, 'H'), '15 mH');
  assert.equal(formatComponentValue(1e-6, 'F'), '1 µF');
  assert.equal(formatComponentValue(5, 'V'), '5 V');
});

test('formatResidual handles zero, null, and scientific notation', () => {
  assert.equal(formatResidual(null), '—');
  assert.equal(formatResidual(0), '0.00');
  assert.equal(formatResidual(2.0351e-16, 2), '2.04e-16');
});

test('computeTimingBreakdown preserves exact recorded shares summing to 100%', () => {
  const res = computeTimingBreakdown({
    method_id: 'direct_splu',
    config_hash: 'abc',
    setup_ms: 0.3298,
    feature_ms: 2.4679,
    policy_ms: 0.2147,
    solve_ms: 0.1266,
    guard_ms: 0.7131,
    cpu_ms: 0,
    solver_info: 0,
    iterations: null,
    residual_rel: 2.5e-17,
    residual_abs: 1.2e-16,
    backward_error: 6.7e-20,
    outcome: 'VERIFIED',
    reason: 'OK',
    error: null,
    warnings: [],
    reused_factor: false,
  });
  assert.equal(res.stages.length, 5);
  const sumPct = res.stages.reduce((acc, s) => acc + s.sharePct, 0);
  assert.ok(Math.abs(sumPct - 100) < 1e-6);
  assert.equal(res.stages[0].key, 'feature_ms');
  assert.ok(res.totalStepMs > 3.85 && res.totalStepMs < 3.86);
});

test('computeSeriesBounds computes padded bounds across selected channels', () => {
  const bounds = computeSeriesBounds(
    {
      x_label: 'Time',
      x_unit: 'ms',
      y_unit: 'V',
      x: [0, 1, 2],
      channels: { 'V(in)': [0, 5, 5], 'V(out)': [0, 6.8, 5] },
    },
    ['V(out)'],
    false,
  );
  assert.ok(bounds.minY < 0);
  assert.ok(bounds.maxY > 6.8);
});

test('groupFeaturesByDomain partitions all 25 features with zero loss', () => {
  const all = [
    'log_n', 'log_nnz', 'density', 'nnz_per_row', 'deg_mean', 'deg_std', 'deg_max', 'bw_rel_max', 'bw_rel_mean',
    'diag_zero_frac', 'diag_dom_frac', 'diag_dom_min', 'struct_sym_ratio', 'num_sym_ratio', 'is_complex', 'spd_certified', 'log_val_range',
    'n_r', 'n_c', 'n_l', 'n_v', 'n_i', 'branch_frac', 'analysis_code', 'reuse_flag',
  ];
  const groups = groupFeaturesByDomain(all);
  assert.equal(groups.length, 4);
  const total = groups.reduce((acc, g) => acc + g.features.length, 0);
  assert.equal(total, 25);
});

test('sortBenchmarkCases sorts numerically without mutating input', () => {
  const cases = [
    { case_id: 'b', family_id: 'f', group_id: 'g', n: 120, nnz: 300, spd_certified: true, winner: 'a', predicted: 'a', confidence: 0.5, is_ood: false, fallback_used: false, baseline_ms: 0.4, policy_total_ms: 6.9 },
    { case_id: 'a', family_id: 'f', group_id: 'g', n: 60, nnz: 150, spd_certified: false, winner: 'a', predicted: 'a', confidence: 0.8, is_ood: false, fallback_used: false, baseline_ms: 0.2, policy_total_ms: 4.1 },
  ];
  const sorted = sortBenchmarkCases(cases, 'n', 'asc');
  assert.equal(sorted[0].case_id, 'a');
  assert.equal(cases[0].case_id, 'b');
  assert.equal(formatGateSpec('p95_tail_ratio_lte_1_10').direction, 'lte');
});
