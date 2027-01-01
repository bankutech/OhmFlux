import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { StatusBadge } from '../components/Layout';

export function BenchmarksPage() {
  const [data, setData] = useState<any>(null);
  const [part, setPart] = useState<'test' | 'val' | 'ood'>('test');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .benchmarks()
      .then((res) => setData(res.summary))
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load benchmarks.'));
  }, []);

  if (error) {
    return <div className="container" style={{ padding: 32 }}><div className="panel">{error}</div></div>;
  }

  if (!data) {
    return (
      <div className="container" style={{ padding: 32 }}>
        <h1 style={{ color: 'var(--cobalt)' }}>Benchmarks</h1>
        <div className="panel" style={{ color: 'var(--ink-muted)' }}>
          No completed benchmark suite found yet. Run the local benchmark script to populate measured ARM64 results.
        </div>
      </div>
    );
  }

  const p = data.partitions[part];
  const boot = p.bootstrap;

  return (
    <div className="container" style={{ padding: '28px 24px 48px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: '0 0 6px', color: 'var(--cobalt)', fontSize: '1.9rem' }}>Benchmark Evidence</h1>
          <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
            {data.manifest_id} · {data.env.machine} · Python {data.env.python} · SciPy {data.env.scipy} · {data.env.blas_threads} BLAS threads
          </div>
        </div>
        <StatusBadge state={data.promotion_state} />
      </div>

      {/* Promotion Gates */}
      <div className="grid-3" style={{ marginBottom: 22 }}>
        {Object.entries(data.promotion_gates).map(([k, v]: [string, any]) => (
          <div className="panel" key={k} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', wordBreak: 'break-word' }}>{k}</span>
              <StatusBadge state={v.passed ? 'VERIFIED' : 'REFERENCE_ONLY'} />
            </div>
            <div className="metric-value">{v.value !== null ? Number(v.value).toFixed(3) : '—'}</div>
          </div>
        ))}
      </div>

      {/* Partition Selector */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {(['test', 'val', 'ood'] as const).map((k) => (
          <button
            key={k}
            className={`btn ${part === k ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setPart(k)}
          >
            {k.toUpperCase()} ({data.split_counts[k]} cases / {data.group_counts[k]} groups)
          </button>
        ))}
      </div>

      <div className="grid-4" style={{ marginBottom: 20 }}>
        <div className="panel">
          <div className="metric-value">{boot.median_speedup !== null ? `${boot.median_speedup.toFixed(2)}×` : '—'}</div>
          <div className="metric-label">Median speedup (CI [{boot.ci_low}, {boot.ci_high}])</div>
        </div>
        <div className="panel">
          <div className="metric-value">{(p.winner_accuracy * 100).toFixed(1)}%</div>
          <div className="metric-label">Winner accuracy</div>
        </div>
        <div className="panel">
          <div className="metric-value">{(p.fallback_rate * 100).toFixed(1)}%</div>
          <div className="metric-label">Fallback rate ({p.fallback_count}/{p.n_cases})</div>
        </div>
        <div className="panel">
          <div className="metric-value">{p.p95_tail_ratio !== null ? `${p.p95_tail_ratio.toFixed(2)}×` : '—'}</div>
          <div className="metric-label">p95 tail ratio vs baseline</div>
        </div>
      </div>

      {/* Per-case Table */}
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Case</th>
              <th>Family / Group</th>
              <th>n / nnz</th>
              <th>SPD</th>
              <th>Winner</th>
              <th>Predicted</th>
              <th>Conf</th>
              <th>Base (ms)</th>
              <th>Policy (ms)</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {p.cases.map((c: any) => (
              <tr key={c.case_id}>
                <td className="mono">{c.case_id}</td>
                <td>
                  <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{c.family_id}</div>
                  <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>{c.group_id}</div>
                </td>
                <td className="mono">{c.n} / {c.nnz}</td>
                <td className="mono">{c.spd_certified ? 'YES' : 'NO'}</td>
                <td className="mono">{c.winner}</td>
                <td className="mono">{c.predicted}</td>
                <td className="mono">{c.confidence.toFixed(2)}</td>
                <td className="mono">{c.baseline_ms !== null ? c.baseline_ms.toFixed(3) : '—'}</td>
                <td className="mono">{c.policy_total_ms.toFixed(3)}</td>
                <td>
                  {c.is_ood ? (
                    <span className="badge badge-fallback">OOD ABSTAIN</span>
                  ) : c.fallback_used ? (
                    <span className="badge badge-fallback">FALLBACK</span>
                  ) : (
                    <span className="badge badge-verified">OK</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
