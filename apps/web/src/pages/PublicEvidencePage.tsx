import { useMemo, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Download, ExternalLink } from 'lucide-react';
import { api } from '../lib/api';
import { StatusBadge } from '../components/Layout';
import { SchematicSvg } from '../components/SchematicSvg';
import { SparsityGrid } from '../components/SparsityGrid';
import { WaveformChart } from '../components/WaveformChart';
import {
  computeTimingBreakdown,
  formatMs,
  formatResidual,
  shortHash,
} from '../lib/format';

export function PublicEvidencePage() {
  const [showcase, setShowcase] = useState<Awaited<ReturnType<typeof api.showcase>> | null>(null);
  const [error, setError] = useState('');
  const [showTable, setShowTable] = useState(false);
  const [stride, setStride] = useState<1 | 5 | 10>(1);
  const [copiedHash, setCopiedHash] = useState(false);

  useEffect(() => {
    api
      .showcase()
      .then(setShowcase)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const sim = showcase?.simulation;
  const attempt = sim?.attempts?.[0];
  const timing = useMemo(() => computeTimingBreakdown(attempt), [attempt]);
  const policy = (sim?.policy ?? {}) as {
    mode?: string;
    is_ood?: boolean;
    ood_distance?: number;
    ood_threshold?: number;
    reason?: string;
    eligible_methods?: string[];
    eligibility_reasons?: Record<string, string>;
  };

  const handleCopyHash = async () => {
    const hash = showcase?.circuit.canonical_hash;
    if (!hash) return;
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // clipboard unavailable in restricted context
    }
  };

  const sampleIndices = useMemo(() => {
    const n = sim?.series.x.length ?? 0;
    const out: number[] = [];
    for (let i = 0; i < n; i += stride) out.push(i);
    if (n > 0 && out[out.length - 1] !== n - 1) out.push(n - 1);
    return out;
  }, [sim, stride]);

  return (
    <section className="container" style={{ padding: '28px 28px 56px' }}>
      {/* Editorial Dossier Header */}
      <div className="dossier-header" style={{ paddingBottom: 18, marginBottom: 20 }}>
        <div>
          <h1 className="page-title">Evidence dossier</h1>
          <p className="page-lead">
            Recorded output from one local damped RLC run produced by the OhmFlux numerical backend. Read-only replay: no new solves execute in this browser, no files are uploaded, and no local workspace data is accessed.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <a className="btn btn-primary" href="/demo-data/showcase.json" download="ohmflux-demo-evidence.json">
            <Download size={15} /> Download JSON
          </a>
          <Link className="btn btn-secondary" to="/settings">
            Local setup
          </Link>
        </div>
      </div>

      {error && (
        <div className="panel" role="alert" style={{ color: 'var(--vermilion-text)' }}>
          {error}
        </div>
      )}

      {!showcase && !error && (
        <p role="status" className="mono" style={{ color: 'var(--ink-muted)', fontSize: '0.86rem' }}>
          Loading recorded evidence snapshot…
        </p>
      )}

      {showcase && sim && (
        <>
          {/* Unboxed provenance line */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
            <div className="meta-line">
              <strong style={{ color: 'var(--cobalt)' }}>{showcase.circuit.title}</strong>
              <span className="meta-sep" aria-hidden="true">·</span>
              <span className="mono">{sim.chosen_method}</span>
              <span className="meta-sep" aria-hidden="true">·</span>
              <span className="mono">{sim.verification_label}</span>
              <span className="meta-sep" aria-hidden="true">·</span>
              <button
                type="button"
                className="btn btn-ghost mono"
                style={{ minHeight: 28, padding: '2px 6px', fontSize: '0.76rem' }}
                onClick={handleCopyHash}
                aria-label="Copy canonical circuit SHA-256 hash"
              >
                {copiedHash ? <Check size={13} /> : <Copy size={13} />}
                sha256:{shortHash(showcase.circuit.canonical_hash, 12)}
              </button>
            </div>
            <StatusBadge state={sim.state} />
          </div>

          {/* Open 3-metric hairline ledger */}
          <div className="ledger-strip" style={{ paddingBottom: 18, marginBottom: 20 }}>
            <div className="ledger-cell">
              <div className="metric-value">
                {formatResidual(Number(sim.summary.max_relative_residual), 2)}
              </div>
              <div className="metric-label">Max relative residual (guard limit 1.0e-8)</div>
            </div>
            <div className="ledger-cell">
              <div className="metric-value">{sim.series.x.length}</div>
              <div className="metric-label">
                Recorded samples ({sim.series.x[0]}–{sim.series.x[sim.series.x.length - 1]} {sim.series.x_unit}, backward Euler)
              </div>
            </div>
            <div className="ledger-cell">
              <div className="metric-value">{formatMs(Number(sim.summary.total_ms), 2)}</div>
              <div className="metric-label">Recorded local ARM64 run time (not browser timing)</div>
            </div>
          </div>

          {/* Full-width multi-channel interactive waveform inspector */}
          <div style={{ marginBottom: 26 }}>
            <WaveformChart
              series={sim.series}
              height={232}
              title="Recorded passive RLC transient response"
              subtitle="Toggle channels, compare against Direct LU reference (Δ = 0.0 V), and scrub with pointer, touch, or arrow keys"
              autoPlay
              showReference
              allowChannelToggle
            />
          </div>

          {/* Asymmetric Schematic + Matrix Structural Split */}
          <div className="dossier-split">
            <div className="panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.25rem', color: 'var(--cobalt)' }}>
                  Canonical schematic topology
                </h2>
                <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                  {showcase.circuit.grammar_version}
                </span>
              </div>
              <SchematicSvg ast={showcase.circuit} height={224} />
            </div>

            <div className="panel">
              <h2 style={{ margin: '0 0 12px', fontFamily: 'var(--font-display)', fontSize: '1.25rem', color: 'var(--cobalt)' }}>
                Sparse MNA pattern
              </h2>
              <SparsityGrid sparsity={sim.sparsity} size={184} interactive />
              <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                  SPD certified: {sim.summary.spd_certified ? 'YES' : 'NO'}
                </span>
                <Link className="btn btn-ghost" to="/benchmarks" style={{ minHeight: 32, fontSize: '0.82rem' }}>
                  Compare benchmarks →
                </Link>
              </div>
            </div>
          </div>

          {/* Real attempt timing breakdown + OOD policy decision */}
          <div className="grid-2" style={{ marginBottom: 28 }}>
            <div className="panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.2rem', color: 'var(--cobalt)' }}>
                  Single-step timing breakdown
                </h2>
                <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                  {formatMs(timing.totalStepMs, 3)} measured
                </span>
              </div>
              <p style={{ margin: '0 0 14px', fontSize: '0.84rem', color: 'var(--ink-muted)', lineHeight: 1.5 }}>
                First-step breakdown recorded on Windows ARM64. Feature extraction ({formatMs(attempt?.feature_ms, 2)}) outweighs the sparse LU solve itself ({formatMs(attempt?.solve_ms, 2)}).
              </p>
              {timing.stages.map((st) => (
                <div key={st.key} className="timing-row">
                  <span style={{ color: 'var(--ink)', fontWeight: 500 }}>{st.label}</span>
                  <div className="timing-track" aria-hidden="true">
                    <div
                      className="timing-fill"
                      style={{ width: `${Math.max(2, st.sharePct)}%`, background: st.color }}
                    />
                  </div>
                  <span className="mono" style={{ textAlign: 'right', color: 'var(--ink-muted)' }}>
                    {st.ms.toFixed(2)} ms
                  </span>
                </div>
              ))}
            </div>

            <div className="panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.2rem', color: 'var(--cobalt)' }}>
                  Policy &amp; eligibility check
                </h2>
                <StatusBadge state={policy.is_ood ? 'REFERENCE_ONLY' : 'VERIFIED'} />
              </div>
              <p style={{ margin: '0 0 14px', fontSize: '0.86rem', color: 'var(--ink-muted)', lineHeight: 1.55 }}>
                {policy.reason ?? 'Policy decision recorded with deterministic eligibility mask.'}
              </p>
              {policy.ood_distance !== undefined && policy.ood_threshold !== undefined && (
                <div className="mono" style={{ fontSize: '0.78rem', padding: '10px 0', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', marginBottom: 12, display: 'flex', flexWrap: 'wrap', gap: '8px 20px' }}>
                  <span>OOD distance: <strong style={{ color: 'var(--cobalt)' }}>{policy.ood_distance.toFixed(4)}</strong></span>
                  <span>Threshold: <strong style={{ color: 'var(--copper-text)' }}>{policy.ood_threshold.toFixed(4)}</strong></span>
                  <span>Backward error: <strong style={{ color: 'var(--teal-dark)' }}>{formatResidual(attempt?.backward_error, 2)}</strong></span>
                </div>
              )}
              {policy.eligibility_reasons && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.8rem' }}>
                  {Object.entries(policy.eligibility_reasons).map(([method, reason]) => (
                    <div key={method} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                      <span className="mono" style={{ color: reason === 'Eligible' ? 'var(--cobalt)' : 'var(--copper-text)', flexShrink: 0 }}>
                        {method}
                      </span>
                      <span style={{ color: 'var(--ink-muted)', textAlign: 'right' }}>
                        {reason}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Expandable Recorded Sample Table */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: showTable ? 14 : 0 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowTable((v) => !v)}
                aria-expanded={showTable}
              >
                {showTable ? 'Hide recorded sample table' : `Inspect all ${sim.series.x.length} recorded samples`}
              </button>

              {showTable && (
                <div className="segmented" role="group" aria-label="Sample row stride">
                  {([1, 5, 10] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`segmented-btn${stride === s ? ' is-active' : ''}`}
                      onClick={() => setStride(s)}
                    >
                      {s === 1 ? 'All 201' : `Every ${s}th`}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {showTable && (
              <div className="data-table-wrap" style={{ maxHeight: 340, overflow: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Sample</th>
                      <th className="num">
                        {sim.series.x_label} ({sim.series.x_unit})
                      </th>
                      {Object.keys(sim.series.channels).map((n) => (
                        <th key={n} className="num">
                          {n} ({sim.series.y_unit})
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sampleIndices.map((idx) => (
                      <tr key={idx}>
                        <td className="mono" style={{ color: 'var(--ink-muted)' }}>{idx}</td>
                        <td className="mono num">{Number(sim.series.x[idx]).toFixed(2)}</td>
                        {Object.entries(sim.series.channels).map(([name, data]) => (
                          <td key={name} className="mono num">
                            {Number(data[idx]).toFixed(6)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

const LOCAL_LAUNCH_CMD = `# Quick launch on Windows ARM64 (binds 127.0.0.1:8000)
.\\scripts\\run_local.ps1

# Or manual setup from repository root
uv venv .venv --python 3.13
uv pip install --python .venv\\Scripts\\python.exe -r requirements.txt
Set-Location apps\\web
pnpm install --frozen-lockfile
pnpm run build
Set-Location ..\\..
.\\scripts\\run_local.ps1`;

export function PublicLocalSetupPage() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(LOCAL_LAUNCH_CMD);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <section className="container" style={{ padding: '40px 28px 56px', maxWidth: 880 }}>
      <div className="dossier-header" style={{ marginBottom: 24 }}>
        <div>
          <h1 className="page-title">Local workbench setup</h1>
          <p className="page-lead">
            Private projects, netlist editing, live solver runs, report generation, and worker queue settings run strictly in the local-first desktop installation under <span className="mono">127.0.0.1</span>.
          </p>
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 22 }}>
        <p style={{ margin: '0 0 14px', fontSize: '0.94rem', color: 'var(--ink-muted)', lineHeight: 1.62 }}>
          This public web demo replays a frozen educational snapshot only. It exposes zero compute endpoints, accepts no uploads, and stores no user files.
        </p>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
          <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--cobalt)', fontWeight: 600 }}>
            Windows PowerShell launch sequence
          </span>
          <button type="button" className="btn btn-secondary btn-compact" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy commands'}
          </button>
        </div>
        <pre className="code-block">{LOCAL_LAUNCH_CMD}</pre>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        <a
          className="btn btn-primary"
          href="https://github.com/bankutech/OhmFlux#local-launch-windows-powershell"
          target="_blank"
          rel="noreferrer"
        >
          View repository instructions <ExternalLink size={14} />
        </a>
        <Link className="btn btn-secondary" to="/workspace">
          Return to recorded evidence
        </Link>
      </div>
    </section>
  );
}
