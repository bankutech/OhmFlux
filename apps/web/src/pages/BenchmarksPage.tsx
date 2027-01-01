import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { api } from '../lib/api';
import { StatusBadge } from '../components/Layout';
import {
  formatGateSpec,
  sortBenchmarkCases,
  type BenchmarkCaseRow,
  type BenchmarkSortKey,
} from '../lib/format';

function PairedLatencyChart({ cases }: { cases: BenchmarkCaseRow[] }) {
  if (cases.length === 0) return null;
  const maxMs = Math.max(1, ...cases.flatMap((c) => [c.baseline_ms ?? 0, c.policy_total_ms]));
  const rowH = 28;
  const padL = 104;
  const padR = 92;
  const padT = 30;
  const padB = 16;
  const w = 1080;
  const h = padT + cases.length * rowH + padB;
  const pw = w - padL - padR;
  const toW = (v: number) => Math.max(2, (v / maxMs) * pw);

  return (
    <div className="panel" style={{ marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.22rem', color: 'var(--cobalt)' }}>
            Baseline LU vs adaptive policy wall time
          </h2>
          <p style={{ margin: '2px 0 0', fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
            Recorded median milliseconds per case on Windows ARM64 (lower is faster).
          </p>
        </div>
        <div className="mono" style={{ display: 'flex', gap: 16, fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
          <span><span style={{ color: '#1B3665', marginRight: 6 }}>■</span>Direct LU baseline</span>
          <span><span style={{ color: '#9E5730', marginRight: 6 }}>■</span>Policy total</span>
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <svg
          viewBox={`0 0 ${w} ${h}`}
          style={{ width: '100%', minWidth: 580, height: 'auto', display: 'block' }}
          role="img"
          aria-label="Paired horizontal bar chart comparing direct LU baseline milliseconds against adaptive policy total milliseconds for each benchmark case"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const x = padL + f * pw;
            return (
              <g key={f}>
                <line x1={x} y1={padT - 8} x2={x} y2={h - padB} stroke="#E2DCD0" strokeWidth="1" />
                <text x={x} y={14} textAnchor="middle" fontSize="11" fill="#3E4F5E" fontFamily="IBM Plex Mono, monospace">
                  {(f * maxMs).toFixed(1)} ms
                </text>
              </g>
            );
          })}

          {cases.map((c, idx) => {
            const y0 = padT + idx * rowH;
            const baseMs = c.baseline_ms ?? 0;
            return (
              <g key={c.case_id}>
                <text
                  x={padL - 12}
                  y={y0 + 18}
                  textAnchor="end"
                  fontSize="11.5"
                  fill="#17232C"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight={500}
                >
                  {c.case_id}
                </text>
                <rect x={padL} y={y0 + 5} width={toW(baseMs)} height={8.5} fill="#1B3665" rx="1" />
                <rect x={padL} y={y0 + 16} width={toW(c.policy_total_ms)} height={8.5} fill="#9E5730" rx="1" />
                <text
                  x={padL + Math.max(toW(baseMs), toW(c.policy_total_ms)) + 10}
                  y={y0 + 19}
                  fontSize="11"
                  fill="#2B3B48"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {c.policy_total_ms.toFixed(2)} ms
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function BenchmarksPage() {
  const [data, setData] = useState<any>(null);
  const [part, setPart] = useState<'test' | 'val' | 'ood'>('test');
  const [sortKey, setSortKey] = useState<BenchmarkSortKey>('case_id');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .benchmarks()
      .then((res) => setData(res.summary))
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load benchmarks.'));
  }, []);

  const partition = data?.partitions?.[part];
  const sortedCases = useMemo(() => {
    const raw = (partition?.cases ?? []) as BenchmarkCaseRow[];
    return sortBenchmarkCases(raw, sortKey, sortDir);
  }, [partition, sortKey, sortDir]);

  const handleSort = (key: BenchmarkSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'case_id' ? 'asc' : 'desc');
    }
  };

  if (error) {
    return (
      <div className="container" style={{ padding: '40px 28px' }}>
        <div className="panel" role="alert" style={{ color: 'var(--vermilion-text)' }}>{error}</div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="container" style={{ padding: '40px 28px' }}>
        <h1 className="page-title">Benchmark evidence</h1>
        <p className="mono" style={{ color: 'var(--ink-muted)', fontSize: '0.86rem' }}>
          Loading measured benchmark snapshot…
        </p>
      </div>
    );
  }

  const p = data.partitions[part];
  const boot = p.bootstrap;

  const SortIcon = ({ col }: { col: BenchmarkSortKey }) =>
    sortKey === col ? (sortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />) : null;

  return (
    <div className="container" style={{ padding: '40px 28px 56px' }}>
      <div className="dossier-header">
        <div>
          <h1 className="page-title">Benchmark evidence</h1>
          <div className="meta-line mono" style={{ marginTop: 6 }}>
            <span>{data.manifest_id}</span>
            <span className="meta-sep" aria-hidden="true">·</span>
            <span>{data.env.machine}</span>
            <span className="meta-sep" aria-hidden="true">·</span>
            <span>Python {data.env.python}</span>
            <span className="meta-sep" aria-hidden="true">·</span>
            <span>SciPy {data.env.scipy}</span>
            <span className="meta-sep" aria-hidden="true">·</span>
            <span>{data.env.blas_threads} BLAS threads</span>
          </div>
        </div>
        <StatusBadge state={data.promotion_state} />
      </div>

      {/* Predeclared promotion gates with visual measured-vs-threshold strips */}
      <div className="gate-grid">
        {Object.entries(data.promotion_gates).map(([k, v]: [string, any]) => {
          const spec = formatGateSpec(k);
          const numVal = v.value !== null ? Number(v.value) : 0;
          const maxScale = spec.direction === 'lte' ? Math.max(spec.target * 2, numVal * 1.15) : Math.max(spec.target * 1.35, numVal * 1.15);
          const valPct = Math.min(100, Math.max(2, (numVal / maxScale) * 100));
          const targetPct = Math.min(96, Math.max(4, (spec.target / maxScale) * 100));
          return (
            <div className="gate-card" key={k}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <span style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--cobalt)' }}>{spec.label}</span>
                <StatusBadge state={v.passed ? 'PASS' : 'FAIL'} />
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span className="metric-value">
                  {v.value !== null ? `${Number(v.value).toFixed(4)}${spec.unit}` : '—'}
                </span>
                <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                  gate {spec.requirement}
                </span>
              </div>
              <div className="gate-bar-track" aria-hidden="true">
                <div
                  className="gate-bar-fill"
                  style={{
                    width: `${valPct}%`,
                    background: v.passed ? 'var(--teal-dark)' : 'var(--copper)',
                  }}
                />
                <div className="gate-bar-marker" style={{ left: `${targetPct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Partition selector + summary strip */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginBottom: 22 }}>
        <div className="segmented" role="tablist" aria-label="Benchmark partition">
          {(['test', 'val', 'ood'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={part === k}
              className={`segmented-btn${part === k ? ' is-active' : ''}`}
              onClick={() => setPart(k)}
            >
              {k.toUpperCase()} ({data.split_counts[k]} / {data.group_counts[k]} grp)
            </button>
          ))}
        </div>

        <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
          Zero topology-group leakage across splits
        </div>
      </div>

      <div className="grid-4" style={{ marginBottom: 24 }}>
        <div className="panel">
          <div className="metric-value">
            {boot.median_speedup !== null ? `${boot.median_speedup.toFixed(4)}×` : '—'}
          </div>
          <div className="metric-label">Median speedup (95% CI [{boot.ci_low}, {boot.ci_high}])</div>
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
          <div className="metric-value">{p.p95_tail_ratio !== null ? `${p.p95_tail_ratio.toFixed(3)}×` : '—'}</div>
          <div className="metric-label">p95 tail ratio vs baseline</div>
        </div>
      </div>

      {/* Real paired latency SVG chart */}
      <PairedLatencyChart cases={sortedCases} />

      {/* Sortable per-case evidence table */}
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>
                <button type="button" className="table-sort-btn" onClick={() => handleSort('case_id')}>
                  Case <SortIcon col="case_id" />
                </button>
              </th>
              <th>Family / Group</th>
              <th className="num">
                <button type="button" className="table-sort-btn" onClick={() => handleSort('n')}>
                  n / nnz <SortIcon col="n" />
                </button>
              </th>
              <th>SPD</th>
              <th>Winner</th>
              <th>Predicted</th>
              <th className="num">
                <button type="button" className="table-sort-btn" onClick={() => handleSort('confidence')}>
                  Conf <SortIcon col="confidence" />
                </button>
              </th>
              <th className="num">
                <button type="button" className="table-sort-btn" onClick={() => handleSort('baseline_ms')}>
                  Base (ms) <SortIcon col="baseline_ms" />
                </button>
              </th>
              <th className="num">
                <button type="button" className="table-sort-btn" onClick={() => handleSort('policy_total_ms')}>
                  Policy (ms) <SortIcon col="policy_total_ms" />
                </button>
              </th>
              <th>Outcome</th>
            </tr>
          </thead>
          <tbody>
            {sortedCases.map((c) => (
              <tr key={c.case_id}>
                <td className="mono">{c.case_id}</td>
                <td>
                  <div style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--ink)' }}>{c.family_id}</div>
                  <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>{c.group_id}</div>
                </td>
                <td className="mono num">
                  {c.n} / {c.nnz}
                </td>
                <td className="mono">{c.spd_certified ? 'YES' : 'NO'}</td>
                <td className="mono">{c.winner}</td>
                <td className="mono">{c.predicted}</td>
                <td className="mono num">{c.confidence.toFixed(2)}</td>
                <td className="mono num">{c.baseline_ms !== null ? c.baseline_ms.toFixed(3) : '—'}</td>
                <td className="mono num">{c.policy_total_ms.toFixed(3)}</td>
                <td>
                  {c.is_ood ? (
                    <span className="badge badge-fallback">▲ OOD ABSTAIN</span>
                  ) : c.fallback_used ? (
                    <span className="badge badge-fallback">▲ FALLBACK</span>
                  ) : (
                    <span className="badge badge-verified">● OK</span>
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
