import type { AttemptRecord, SeriesPayload } from './api';

export function formatComponentValue(value: number, unit: string): string {
  if (!Number.isFinite(value)) return `— ${unit}`;
  if (unit === 'F') {
    if (value < 1e-9) return `${(value * 1e12).toFixed(value * 1e12 % 1 === 0 ? 0 : 1)} pF`;
    if (value < 1e-6) return `${(value * 1e9).toFixed(value * 1e9 % 1 === 0 ? 0 : 1)} nF`;
    if (value < 1e-3) return `${(value * 1e6).toFixed(value * 1e6 % 1 === 0 ? 0 : 1)} µF`;
    return `${value} F`;
  }
  if (unit === 'H') {
    if (value < 1e-6) return `${(value * 1e9).toFixed(value * 1e9 % 1 === 0 ? 0 : 1)} nH`;
    if (value < 1e-3) return `${(value * 1e6).toFixed(value * 1e6 % 1 === 0 ? 0 : 1)} µH`;
    if (value < 1) return `${(value * 1e3).toFixed(value * 1e3 % 1 === 0 ? 0 : 1)} mH`;
    return `${value} H`;
  }
  if (unit === 'Ohm') {
    if (value >= 1e6) return `${(value / 1e6).toFixed(value % 1e6 === 0 ? 0 : 2)} MΩ`;
    if (value >= 1e3) return `${(value / 1e3).toFixed(value % 1e3 === 0 ? 0 : 2)} kΩ`;
    return `${value} Ω`;
  }
  return `${value} ${unit}`;
}

export function formatResidual(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  if (val === 0) return '0.00';
  return val.toExponential(digits);
}

export function formatMs(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toFixed(digits)} ms`;
}

export function shortHash(hash: string | null | undefined, len = 10): string {
  if (!hash) return '—';
  return hash.slice(0, len);
}

export interface TimingStage {
  key: 'feature_ms' | 'guard_ms' | 'setup_ms' | 'policy_ms' | 'solve_ms';
  label: string;
  ms: number;
  sharePct: number;
  color: string;
}

export function computeTimingBreakdown(attempt: AttemptRecord | undefined): {
  stages: TimingStage[];
  totalStepMs: number;
} {
  if (!attempt) return { stages: [], totalStepMs: 0 };
  const raw: Omit<TimingStage, 'sharePct'>[] = [
    { key: 'feature_ms', label: 'Feature extraction', ms: Math.max(0, attempt.feature_ms || 0), color: '#D98B5F' },
    { key: 'guard_ms', label: 'Residual guard', ms: Math.max(0, attempt.guard_ms || 0), color: '#5CE5D0' },
    { key: 'setup_ms', label: 'Matrix setup', ms: Math.max(0, attempt.setup_ms || 0), color: '#7AA8E8' },
    { key: 'policy_ms', label: 'Policy inference', ms: Math.max(0, attempt.policy_ms || 0), color: '#F0B25A' },
    { key: 'solve_ms', label: 'Linear solve (LU)', ms: Math.max(0, attempt.solve_ms || 0), color: '#A5B8C8' },
  ];
  const totalStepMs = raw.reduce((acc, s) => acc + s.ms, 0);
  const stages: TimingStage[] = raw.map((s) => ({
    ...s,
    sharePct: totalStepMs > 0 ? (s.ms / totalStepMs) * 100 : 0,
  }));
  return { stages, totalStepMs };
}

export function computeSeriesBounds(
  series: SeriesPayload,
  activeChannels: string[],
  includeRef: boolean,
): { minY: number; maxY: number } {
  const vals: number[] = [];
  for (const ch of activeChannels) {
    const arr = series.channels[ch];
    if (arr) {
      for (const v of arr) {
        if (Number.isFinite(v)) vals.push(v);
      }
    }
    if (includeRef && series.reference_channels?.[ch]) {
      for (const v of series.reference_channels[ch]) {
        if (Number.isFinite(v)) vals.push(v);
      }
    }
  }
  if (vals.length === 0) return { minY: 0, maxY: 1 };
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (Math.abs(hi - lo) < 1e-9) {
    lo -= 1;
    hi += 1;
  } else {
    const pad = (hi - lo) * 0.1;
    lo -= pad;
    hi += pad;
  }
  return { minY: lo, maxY: hi };
}

export interface FeatureGroup {
  title: string;
  description: string;
  features: string[];
}

export function groupFeaturesByDomain(featureNames: string[]): FeatureGroup[] {
  const geometry = new Set([
    'log_n',
    'log_nnz',
    'density',
    'nnz_per_row',
    'deg_mean',
    'deg_std',
    'deg_max',
    'bw_rel_max',
    'bw_rel_mean',
  ]);
  const numerical = new Set([
    'diag_zero_frac',
    'diag_dom_frac',
    'diag_dom_min',
    'struct_sym_ratio',
    'num_sym_ratio',
    'is_complex',
    'spd_certified',
    'log_val_range',
  ]);
  const composition = new Set(['n_r', 'n_c', 'n_l', 'n_v', 'n_i', 'branch_frac']);

  const groups: FeatureGroup[] = [
    {
      title: 'Graph & sparsity',
      description: 'Matrix size, degree spread, and bandwidth proxies',
      features: featureNames.filter((f) => geometry.has(f)),
    },
    {
      title: 'Numerical structure',
      description: 'Diagonal dominance, symmetry, and SPD certification',
      features: featureNames.filter((f) => numerical.has(f)),
    },
    {
      title: 'Circuit composition',
      description: 'Element counts and auxiliary branch fraction',
      features: featureNames.filter((f) => composition.has(f)),
    },
    {
      title: 'Solve context',
      description: 'Analysis regime and factorization reuse indicator',
      features: featureNames.filter((f) => !geometry.has(f) && !numerical.has(f) && !composition.has(f)),
    },
  ];
  return groups.filter((g) => g.features.length > 0);
}

export interface BenchmarkCaseRow {
  case_id: string;
  family_id: string;
  group_id: string;
  n: number;
  nnz: number;
  spd_certified: boolean;
  winner: string;
  predicted: string;
  confidence: number;
  is_ood: boolean;
  fallback_used: boolean;
  baseline_ms: number | null;
  policy_total_ms: number;
  speedup?: number;
  reason?: string;
}

export type BenchmarkSortKey = 'case_id' | 'n' | 'baseline_ms' | 'policy_total_ms' | 'confidence';

export function sortBenchmarkCases(
  cases: BenchmarkCaseRow[],
  sortKey: BenchmarkSortKey,
  dir: 'asc' | 'desc',
): BenchmarkCaseRow[] {
  const factor = dir === 'asc' ? 1 : -1;
  return [...cases].sort((a, b) => {
    if (sortKey === 'case_id') return a.case_id.localeCompare(b.case_id) * factor;
    const av = a[sortKey] ?? -Infinity;
    const bv = b[sortKey] ?? -Infinity;
    if (av < bv) return -1 * factor;
    if (av > bv) return 1 * factor;
    return a.case_id.localeCompare(b.case_id);
  });
}

export function formatGateSpec(gateKey: string): {
  label: string;
  requirement: string;
  unit: string;
  target: number;
  direction: 'gte' | 'lte';
} {
  if (gateKey === 'median_speedup_gte_1_10') {
    return { label: 'Median speedup', requirement: '≥ 1.10×', unit: '×', target: 1.1, direction: 'gte' };
  }
  if (gateKey === 'lower_95_ci_gte_1_00') {
    return { label: 'Lower 95% group CI', requirement: '≥ 1.00×', unit: '×', target: 1.0, direction: 'gte' };
  }
  if (gateKey === 'p95_tail_ratio_lte_1_10') {
    return { label: 'p95 tail ratio vs LU', requirement: '≤ 1.10×', unit: '×', target: 1.1, direction: 'lte' };
  }
  return { label: gateKey.replaceAll('_', ' '), requirement: 'Predeclared gate', unit: '', target: 1, direction: 'gte' };
}
