import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download, StopCircle } from 'lucide-react';
import { api, type RunDetail, type SeriesPayload } from '../lib/api';
import { StatusBadge } from '../components/Layout';
import { WaveformChart } from '../components/WaveformChart';
import { SparsityGrid } from '../components/SparsityGrid';

const TERMINAL = new Set(['VERIFIED', 'VERIFIED_FALLBACK', 'FAILED', 'CANCELLED', 'INTERRUPTED']);

export function RunPage() {
  const { runId } = useParams<{ runId: string }>();
  const [run, setRun] = useState<RunDetail | null>(null);
  const [series, setSeries] = useState<SeriesPayload | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [reportUrl, setReportUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!runId) return;
    let alive = true;
    let timer: number | undefined;

    const poll = async () => {
      try {
        const data = await api.getRun(runId);
        if (!alive) return;
        setRun(data);
        if (TERMINAL.has(data.state)) {
          const ts = await api.getRunTimeseries(runId);
          if (alive && ts.available && ts.series) setSeries(ts.series);
        } else {
          timer = window.setTimeout(poll, 350);
        }
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Failed to load run.');
      }
    };
    poll();
    return () => {
      alive = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [runId]);

  const handleExport = async () => {
    if (!runId) return;
    const rep = await api.createReport({ run_id: runId });
    setReportUrl(rep.download_url);
  };

  if (error) {
    return (
      <div className="container" style={{ padding: 32 }}>
        <div className="panel" style={{ color: 'var(--vermilion-text)' }}>{error}</div>
      </div>
    );
  }

  if (!run) {
    return (
      <div className="container" style={{ padding: 32 }}>
        <div className="mono" style={{ color: 'var(--ink-muted)' }}>Loading run record…</div>
      </div>
    );
  }

  const isRunning = !TERMINAL.has(run.state);
  const dcValues = run.analysis.type === 'dc_op' ? (run.summary?.values as Record<string, number> | undefined) : undefined;

  return (
    <div className="container" style={{ padding: '24px 24px 48px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
        <div>
          <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
            {run.project_id ? <Link to={`/workbench/${run.project_id}`}>{run.project_name}</Link> : 'Run'} / {run.id.slice(0, 8)}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4, flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0, color: 'var(--cobalt)', fontSize: '1.6rem' }}>
              {run.analysis.type.toUpperCase()} · {run.chosen_method ?? 'Pending'}
            </h1>
            <StatusBadge state={run.state} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {isRunning && (
            <button className="btn btn-danger" onClick={() => api.cancelRun(run.id)}>
              <StopCircle size={16} /> Cancel
            </button>
          )}
          {!isRunning && (
            <button className="btn btn-secondary" onClick={handleExport}>
              <Download size={16} /> Export JSON report
            </button>
          )}
          {reportUrl && (
            <a className="btn btn-primary" href={reportUrl} target="_blank" rel="noreferrer">
              Download artifact
            </a>
          )}
        </div>
      </div>

      {/* Verification Label Banner */}
      <div className="panel" style={{ marginBottom: 18, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <strong style={{ color: 'var(--cobalt)', fontSize: '0.9rem' }}>Verification status: </strong>
          <span className="mono" style={{ fontSize: '0.84rem' }}>{run.verification_label ?? 'pending'}</span>
          {run.final_reason && (
            <span style={{ color: 'var(--ink-muted)', marginLeft: 12, fontSize: '0.84rem' }}>{run.final_reason}</span>
          )}
        </div>
        <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
          mode={run.mode} · fallback={run.fallback_used ? 'YES' : 'NO'} · input_hash={run.input_hash.slice(0, 12)}
        </div>
      </div>

      {/* Primary Results */}
      <div className="grid-2" style={{ marginBottom: 20, alignItems: 'start' }}>
        <div>
          {dcValues ? (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Unknown</th>
                    <th>DC Operating Value</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(dcValues).map(([k, v]) => (
                    <tr key={k}>
                      <td className="mono" style={{ fontWeight: 600 }}>{k}</td>
                      <td className="mono">{Number(v).toFixed(7)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : series ? (
            <div>
              <WaveformChart
                series={series}
                title={`${run.analysis.type.toUpperCase()} Response`}
                subtitle={`${series.x.length} samples${series.decimated ? ' (display-decimated)' : ''}`}
                autoPlay
              />
              <button
                type="button"
                className="btn btn-ghost"
                style={{ marginTop: 8, fontSize: '0.8rem' }}
                onClick={() => setShowTable((s) => !s)}
              >
                {showTable ? 'Hide tabular alternative' : 'Show accessible tabular alternative'}
              </button>
              {showTable && (
                <div className="data-table-wrap" style={{ marginTop: 8, maxHeight: 260, overflowY: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{series.x_label} ({series.x_unit})</th>
                        {Object.keys(series.channels).map((ch) => (
                          <th key={ch}>{ch}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {series.x.slice(0, 60).map((xv, i) => (
                        <tr key={i}>
                          <td className="mono">{xv}</td>
                          {Object.keys(series.channels).map((ch) => (
                            <td key={ch} className="mono">{series.channels[ch][i]}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="panel" style={{ color: 'var(--ink-muted)' }}>
              {isRunning ? 'Executing solver in bounded local worker…' : 'No waveform series available for this run.'}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {run.sparsity && (
            <div className="panel" style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
              <SparsityGrid sparsity={run.sparsity} size={130} />
              <div>
                <div style={{ fontWeight: 700, color: 'var(--cobalt)', marginBottom: 6 }}>Policy Decision</div>
                <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                  Recommended: {String(run.policy?.recommended_method ?? run.chosen_method ?? '—')}
                </div>
                <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                  Confidence: {run.policy?.confidence !== null && run.policy?.confidence !== undefined ? Number(run.policy.confidence).toFixed(3) : '—'}
                </div>
                <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                  OOD: {run.policy?.is_ood ? 'YES (abstained)' : 'NO'}
                </div>
                <div style={{ marginTop: 6, fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                  {String(run.policy?.reason ?? '')}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Attempts Table */}
      <h2 style={{ fontSize: '1.15rem', color: 'var(--cobalt)', margin: '0 0 10px' }}>Solver Attempts &amp; Guard Audit</h2>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Method</th>
              <th>Setup (ms)</th>
              <th>Solve (ms)</th>
              <th>Guard (ms)</th>
              <th>Residual ρ</th>
              <th>Backward η</th>
              <th>Outcome</th>
            </tr>
          </thead>
          <tbody>
            {run.attempts.map((a, idx) => (
              <tr key={idx}>
                <td className="mono">{a.attempt_order ?? a.order ?? idx + 1}</td>
                <td className="mono" style={{ fontWeight: 600 }}>{a.method_id}</td>
                <td className="mono">{a.setup_ms.toFixed(3)}</td>
                <td className="mono">{a.solve_ms.toFixed(3)}</td>
                <td className="mono">{a.guard_ms.toFixed(3)}</td>
                <td className="mono">{a.residual_rel !== null ? a.residual_rel.toExponential(2) : '—'}</td>
                <td className="mono">{a.backward_error !== null ? a.backward_error.toExponential(2) : '—'}</td>
                <td>
                  <StatusBadge state={a.outcome} />
                  {a.reason && a.outcome !== 'VERIFIED' && (
                    <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', marginTop: 3 }}>{a.reason}</div>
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
