export interface ComponentItem {
  id: string;
  kind: 'R' | 'C' | 'L' | 'V' | 'I';
  node_pos: string;
  node_neg: string;
  value: number;
  unit: string;
  ac_mag: number;
  ac_phase_deg: number;
  waveform: 'dc' | 'step' | 'sine';
  freq_hz: number;
  x?: number | null;
  y?: number | null;
}

export interface CircuitAST {
  title: string;
  grammar_version: string;
  ground_node: string;
  source_kind: string;
  canonical_hash: string;
  nodes: string[];
  components: ComponentItem[];
  metadata?: Record<string, unknown>;
}

export interface SparsityPreview {
  n: number;
  nnz: number;
  bins: number;
  points: { r: number; c: number; w: number }[];
}

export interface AttemptRecord {
  method_id: string;
  attempt_order?: number;
  order?: number;
  config_hash: string;
  setup_ms: number;
  feature_ms: number;
  policy_ms: number;
  solve_ms: number;
  guard_ms: number;
  cpu_ms: number;
  solver_info: number | null;
  iterations: number | null;
  residual_rel: number | null;
  residual_abs: number | null;
  backward_error: number | null;
  outcome: string;
  reason: string | null;
  error: string | null;
  warnings: string[];
  reused_factor: boolean | number;
}

export interface SeriesPayload {
  x_label: string;
  x_unit: string;
  y_unit: string;
  x: (number | string)[];
  channels: Record<string, number[]>;
  reference_channels?: Record<string, number[]>;
  decimated?: boolean;
}

export interface PresetItem {
  id: string;
  name: string;
  family: string;
  description: string;
  component_count: number;
  node_count: number;
  default_analysis: AnalysisSpec;
  netlist: string;
  canonical_hash: string;
  ast: CircuitAST;
}

export interface AnalysisSpec {
  type: 'dc_op' | 'ac_sweep' | 'tran_be';
  relative_tolerance?: number;
  absolute_tolerance?: number;
  backward_error_limit?: number;
  f_start_hz?: number;
  f_stop_hz?: number;
  points_per_decade?: number;
  t_stop_s?: number;
  t_step_s?: number;
}

export interface ProjectSummary {
  id: string;
  name: string;
  description: string;
  family: string;
  current_revision_id: string;
  revision_no: number;
  canonical_hash: string;
  last_run_state: string | null;
  last_run_id: string | null;
  updated_at: string;
}

export interface RunDetail {
  id: string;
  project_id: string | null;
  project_name: string | null;
  revision_id: string | null;
  revision_no: number | null;
  input_hash: string;
  mode: string;
  state: string;
  chosen_method: string | null;
  fallback_used: number | boolean;
  verification_label: string | null;
  final_reason: string | null;
  analysis: AnalysisSpec;
  summary: Record<string, unknown> | null;
  features: Record<string, number> | null;
  sparsity: SparsityPreview | null;
  policy: Record<string, unknown> | null;
  attempts: AttemptRecord[];
  created_at: string;
  completed_at: string | null;
}

declare const __OHMFLUX_PUBLIC_DEMO__: boolean;
export const publicDemo = __OHMFLUX_PUBLIC_DEMO__;

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  if (publicDemo) {
    const snapshots: Record<string, string> = {
      '/api/v1/showcase': '/demo-data/showcase.json',
      '/api/v1/benchmarks': '/demo-data/benchmarks.json',
      '/api/v1/models': '/demo-data/models.json',
    };
    const snapshot = snapshots[url];
    if (!snapshot || (init?.method && init.method.toUpperCase() !== 'GET')) {
      throw new Error('This operation requires the private local installation.');
    }
    const response = await fetch(snapshot);
    if (!response.ok) throw new Error('Recorded public evidence could not be loaded.');
    return response.json() as Promise<T>;
  }
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const j = await res.json();
      msg = j?.detail?.message ?? j?.error?.message ?? msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => req<{
    status: string;
    queue_pending: number;
    queue_max: number;
    active_run_id: string | null;
    reference: { ngspice_available: boolean; mode: string; reason: string };
    model_loaded: boolean;
    model_hash: string | null;
    artifact_disk_bytes: number;
  }>('/api/v1/health'),

  presets: () => req<{ presets: PresetItem[] }>('/api/v1/presets'),
  solvers: () => req<{ solvers: { id: string; label: string; kind: string; requires_spd: boolean; is_baseline: boolean }[] }>('/api/v1/solvers'),
  showcase: () => req<{
    circuit: CircuitAST;
    simulation: {
      state: string;
      chosen_method: string;
      verification_label: string;
      fallback_used: boolean;
      summary: Record<string, unknown>;
      sparsity: SparsityPreview;
      attempts: AttemptRecord[];
      policy: Record<string, unknown>;
      series: SeriesPayload;
    };
    benchmark_snapshot: {
      manifest_id: string;
      promotion_state: string;
      split_counts: Record<string, number>;
      test_bootstrap: { median_speedup: number | null; ci_low: number | null; ci_high: number | null; n_groups: number };
      test_winner_accuracy: number;
      test_fallback_rate: number;
      ood_rate: number;
    } | null;
  }>('/api/v1/showcase'),

  validateCircuit: (netlist: string, title?: string) =>
    req<{
      valid: boolean;
      ast: CircuitAST | null;
      issues: { code: string; message: string; line?: number | null; component_id?: string | null }[];
      mna_preview?: { n_unknowns: number; nnz: number; spd_certified: boolean; sparsity: SparsityPreview };
    }>('/api/v1/circuits/validate', { method: 'POST', body: JSON.stringify({ netlist, title: title ?? 'Draft' }) }),

  listProjects: (q = '') => req<{ projects: ProjectSummary[] }>(`/api/v1/projects?q=${encodeURIComponent(q)}`),
  createProject: (body: { name: string; description?: string; preset_id?: string; netlist?: string }) =>
    req<{ id: string; current_revision_id: string; name: string }>('/api/v1/projects', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getProject: (id: string) =>
    req<{
      project: ProjectSummary;
      revisions: { id: string; revision_no: number; canonical_hash: string; netlist_text: string; ast: CircuitAST; created_at: string }[];
      runs: { id: string; mode: string; state: string; chosen_method: string | null; fallback_used: number; verification_label: string | null; created_at: string }[];
    }>(`/api/v1/projects/${id}`),
  createRevision: (projectId: string, body: { netlist: string; title?: string; source_kind?: string }) =>
    req<{ id: string; revision_no: number; canonical_hash: string; ast: CircuitAST; netlist_text: string }>(
      `/api/v1/projects/${projectId}/revisions`,
      { method: 'POST', body: JSON.stringify(body) },
    ),

  createRun: (body: {
    revision_id: string;
    analysis: AnalysisSpec;
    mode: 'baseline' | 'adaptive' | 'manual';
    requested_method?: string;
    idempotency_key?: string;
  }) => req<{ run_id: string; state: string; status_url: string }>('/api/v1/runs', { method: 'POST', body: JSON.stringify(body) }),
  listRuns: () => req<{ runs: RunDetail[] }>('/api/v1/runs'),
  getRun: (id: string) => req<RunDetail>(`/api/v1/runs/${id}`),
  getRunTimeseries: (id: string) => req<{ available: boolean; series: SeriesPayload | null }>(`/api/v1/runs/${id}/timeseries`),
  cancelRun: (id: string) => req<{ run_id: string; cancellation_requested: boolean }>(`/api/v1/runs/${id}/cancel`, { method: 'POST' }),
  createReport: (body: { run_id?: string; suite_id?: string }) =>
    req<{ id: string; artifact_id: string; download_url: string }>('/api/v1/reports', { method: 'POST', body: JSON.stringify(body) }),

  benchmarks: () => req<{ available: boolean; summary: any }>('/api/v1/benchmarks'),
  models: () => req<{ active_model_hash: string | null; models: any[] }>('/api/v1/models'),
  settings: () => req<{ settings: Record<string, any> }>('/api/v1/settings'),
  updateSettings: (body: Record<string, any>) =>
    req<{ settings: Record<string, any> }>('/api/v1/settings', { method: 'PATCH', body: JSON.stringify(body) }),
};
