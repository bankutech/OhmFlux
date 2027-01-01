import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { api } from '../lib/api';
import { StatusBadge } from '../components/Layout';
import { SparsityGrid } from '../components/SparsityGrid';
import { WaveformChart } from '../components/WaveformChart';

export function PublicEvidencePage() {
  const [showcase, setShowcase] = useState<Awaited<ReturnType<typeof api.showcase>> | null>(null);
  const [error, setError] = useState('');
  const [showTable, setShowTable] = useState(false);
  useEffect(() => {
    api.showcase().then(setShowcase).catch((e) => setError(String(e)));
  }, []);
  const sim = showcase?.simulation;
  return (
    <section className="container" style={{ padding: '32px 24px 48px' }}>
      <div style={{ marginBottom: 20 }}>
        <span className="badge badge-neutral">PUBLIC DEMO · READ ONLY</span>
        <h1 style={{ color: 'var(--cobalt)', marginBottom: 8 }}>Explore the workbench</h1>
        <p style={{ color: 'var(--ink-muted)', maxWidth: '70ch' }}>
          Inspect a recorded educational passive-circuit result produced by the actual OhmFlux numerical backend. This public replay does not execute new simulations, save projects or access local files.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <a className="btn btn-primary" href="https://github.com/bankutech/OhmFlux#local-launch-windows-powershell" target="_blank" rel="noreferrer">Local workbench setup</a>
          <a className="btn btn-secondary" href="/demo-data/showcase.json" download="ohmflux-demo-evidence.json"><Download size={16} /> Download recorded evidence</a>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {!showcase && !error && <p role="status">Loading recorded evidence…</p>}
      {showcase && sim && (
        <>
          <div className="panel" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
            <div>
              <strong style={{ color: 'var(--cobalt)' }}>{showcase.circuit.title}</strong>
              <p className="mono" style={{ fontSize: '0.8rem' }}>{sim.chosen_method} · {sim.verification_label}</p>
            </div>
            <StatusBadge state={sim.state} />
          </div>
          <div className="grid-3" style={{ marginBottom: 18 }}>
            <div className="panel">
              <div className="metric-value">{Number(sim.summary.max_relative_residual).toExponential(2)}</div>
              <div className="metric-label">Recorded maximum relative residual</div>
            </div>
            <div className="panel">
              <div className="metric-value">{sim.series.x.length}</div>
              <div className="metric-label">Recorded samples</div>
            </div>
            <div className="panel">
              <div className="metric-value">{Number(sim.summary.total_ms).toFixed(2)} ms</div>
              <div className="metric-label">Recorded local run time (not browser timing)</div>
            </div>
          </div>
          <div className="grid-2" style={{ alignItems: 'start', marginBottom: 18 }}>
            <div>
              <WaveformChart series={sim.series} title="Recorded passive circuit response" subtitle="Hover or touch to inspect the trace" />
              <button className="btn btn-ghost" style={{ marginTop: 8 }} onClick={() => setShowTable(v => !v)} aria-expanded={showTable}>
                {showTable ? 'Hide sample table' : 'Show sample table'}
              </button>
              {showTable && <div className="data-table-wrap" style={{ maxHeight: 280, overflow: 'auto' }}>
                <table className="data-table"><thead><tr>
                  <th>{sim.series.x_label} ({sim.series.x_unit})</th>
                  {Object.keys(sim.series.channels).map(n => <th key={n}>{n}</th>)}
                </tr></thead><tbody>
                  {sim.series.x.map((value, i) => <tr key={i}>
                    <td className="mono">{value}</td>
                    {Object.entries(sim.series.channels).map(([name, data]) => <td key={name} className="mono">{Number(data[i]).toPrecision(6)}</td>)}
                  </tr>)}
                </tbody></table>
              </div>}
            </div>
            <div className="panel">
              <h2 style={{ color: 'var(--cobalt)' }}>Sparse matrix evidence</h2>
              <SparsityGrid sparsity={sim.sparsity} size={240} />
              <p style={{ color: 'var(--ink-muted)' }}>The matrix pattern and response above are preserved from one local run; the public demo performs no new solve.</p>
              <Link className="btn btn-secondary" to="/benchmarks">Compare measured benchmarks</Link>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export function PublicLocalSetupPage() {
  return <section className="container" style={{ padding: '32px 24px 48px', maxWidth: 850 }}>
    <h1 style={{ color: 'var(--cobalt)' }}>Local workbench</h1>
    <div className="panel">
      <p>Private projects, edited circuits, solver runs, reports, and worker settings are available only in the full local application. The hosted portfolio is a fixed educational replay and does not expose a local API, accept uploads, or start computation.</p>
      <a className="btn btn-primary" href="https://github.com/bankutech/OhmFlux#local-launch-windows-powershell" target="_blank" rel="noreferrer">Setup instructions on GitHub</a>
      <Link className="btn btn-ghost" to="/workspace">Return to recorded evidence</Link>
    </div>
  </section>;
}
