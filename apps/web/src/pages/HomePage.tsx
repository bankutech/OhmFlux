import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { api, publicDemo } from '../lib/api';
import { SignatureHeroArtwork } from '../components/SignatureHeroArtwork';
import { StatusBadge } from '../components/Layout';
import { useScrollReveal } from '../hooks/useReveal';
import { formatMs, formatResidual } from '../lib/format';

interface PartitionBootstrap {
  label: string;
  median: number;
  low: number;
  high: number;
  groups: number;
}

function BootstrapWhiskerPlot({ rows }: { rows: PartitionBootstrap[] }) {
  const w = 540;
  const h = 168;
  const padL = 62;
  const padR = 24;
  const padT = 30;
  const padB = 34;
  const pw = w - padL - padR;
  const ph = h - padT - padB;
  const maxVal = 1.24;
  const toX = (v: number) => padL + Math.max(0, Math.min(1, v / maxVal)) * pw;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      style={{ width: '100%', height: 'auto', display: 'block', marginTop: 20 }}
      role="img"
      aria-label="Paired 95% group bootstrap speedup intervals for test, validation, and out-of-distribution partitions versus 1.0x break-even and 1.10x promotion gate"
    >
      {/* Subtle bottom axis rule */}
      <line x1={padL} y1={padT + ph} x2={padL + pw} y2={padT + ph} stroke="#C7BFB0" strokeWidth="1" />

      {/* Grid ticks */}
      {[0, 0.25, 0.5, 0.75, 1.0, 1.1].map((tick) => {
        const x = toX(tick);
        const isBreakEven = tick === 1.0;
        const isGate = tick === 1.1;
        return (
          <g key={tick}>
            <line
              x1={x}
              y1={padT - 4}
              x2={x}
              y2={padT + ph}
              stroke={isGate ? '#9E5730' : isBreakEven ? '#1B3665' : '#DDD7CA'}
              strokeWidth={isGate || isBreakEven ? 1.6 : 1}
              strokeDasharray={isGate ? '4 3' : isBreakEven ? '2 3' : undefined}
            />
            {tick !== 1.1 && (
              <text
                x={x}
                y={h - 10}
                textAnchor="middle"
                fontSize="11"
                fill={isBreakEven ? '#1B3665' : '#3E4F5E'}
                fontFamily="IBM Plex Mono, monospace"
                fontWeight={isBreakEven ? 600 : 400}
              >
                {tick.toFixed(tick === 0 ? 0 : 2)}×
              </text>
            )}
          </g>
        );
      })}

      {/* Reference line annotations */}
      <text
        x={toX(1.0) - 6}
        y={padT - 12}
        textAnchor="end"
        fontSize="10"
        fill="#1B3665"
        fontFamily="IBM Plex Mono, monospace"
        fontWeight={500}
      >
        Break-even
      </text>
      <text
        x={toX(1.1) + 4}
        y={padT - 12}
        textAnchor="start"
        fontSize="10"
        fill="#7D4120"
        fontFamily="IBM Plex Mono, monospace"
        fontWeight={600}
      >
        Gate ≥1.10×
      </text>

      {rows.map((r, i) => {
        const y = padT + (i + 0.5) * (ph / rows.length);
        return (
          <g key={r.label}>
            <text
              x={padL - 12}
              y={y + 4}
              textAnchor="end"
              fontSize="11.5"
              fill="#17232C"
              fontFamily="IBM Plex Mono, monospace"
              fontWeight={600}
            >
              {r.label}
            </text>
            <line
              x1={toX(r.low)}
              y1={y}
              x2={toX(r.high)}
              y2={y}
              stroke="#1B3665"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <line x1={toX(r.low)} y1={y - 5.5} x2={toX(r.low)} y2={y + 5.5} stroke="#1B3665" strokeWidth="1.6" />
            <line x1={toX(r.high)} y1={y - 5.5} x2={toX(r.high)} y2={y + 5.5} stroke="#1B3665" strokeWidth="1.6" />
            <circle cx={toX(r.median)} cy={y} r="4.5" fill="#9E5730" stroke="#FAF8F2" strokeWidth="1.6" />
            <text
              x={toX(r.high) + 10}
              y={y + 4}
              fontSize="10.8"
              fill="#2B3B48"
              fontFamily="IBM Plex Mono, monospace"
              fontWeight={500}
            >
              {r.median.toFixed(3)}× ({r.groups} grp)
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function HomePage() {
  const [showcase, setShowcase] = useState<Awaited<ReturnType<typeof api.showcase>> | null>(null);
  const [benchSummary, setBenchSummary] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const evidenceReveal = useScrollReveal<HTMLElement>();
  const rulesReveal = useScrollReveal<HTMLElement>();

  useEffect(() => {
    api
      .showcase()
      .then(setShowcase)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load showcase data.'));
    api
      .benchmarks()
      .then((res) => setBenchSummary(res.summary))
      .catch(() => {});
  }, []);

  const sim = showcase?.simulation;
  const bench = showcase?.benchmark_snapshot;

  const bootstrapRows: PartitionBootstrap[] = benchSummary?.partitions
    ? (['test', 'val', 'ood'] as const)
        .filter((k) => benchSummary.partitions[k]?.bootstrap?.median_speedup !== null)
        .map((k) => ({
          label: k.toUpperCase(),
          median: Number(benchSummary.partitions[k].bootstrap.median_speedup),
          low: Number(benchSummary.partitions[k].bootstrap.ci_low),
          high: Number(benchSummary.partitions[k].bootstrap.ci_high),
          groups: Number(benchSummary.partitions[k].bootstrap.n_groups),
        }))
    : [];

  return (
    <div>
      {/* Editorial blueprint hero with unified spatial RLC -> Matrix -> Trace artwork */}
      <section className="blueprint-surface">
        <div className="container home-hero-grid">
          <div>
            <h1 className="editorial-title">
              Faster solves.
              <br />
              Same math.
            </h1>
            <p className="editorial-lead">
              Select a numerical solver from passive circuit structure, verify the solution with an independent residual guard, and inspect measured CPU evidence honestly.
            </p>
            <div className="hero-actions">
              <Link to="/workspace" className="btn btn-primary">
                {publicDemo ? 'Inspect evidence' : 'Open workbench'} <ArrowRight size={16} />
              </Link>
              <Link to="/benchmarks" className="btn btn-secondary">
                Benchmark suite
              </Link>
            </div>
            <div className="hero-note">
              <Link to="/docs" style={{ color: 'var(--copper-text)', fontWeight: 500 }}>
                Read method &amp; scope →
              </Link>
              {publicDemo && (
                <div className="hero-note-sub">
                  Recorded educational evidence · new solves stay local.
                </div>
              )}
            </div>
            {error && (
              <p className="mono" role="alert" style={{ marginTop: 14, color: 'var(--vermilion-text)', fontSize: '0.82rem' }}>
                {publicDemo ? 'Recorded evidence unavailable: ' : 'Backend offline: '}
                {error}
              </p>
            )}
          </div>

          <div>
            {sim ? (
              <SignatureHeroArtwork
                series={sim.series}
                sparsity={sim.sparsity}
                chosenMethod={sim.chosen_method}
                residualText={formatResidual(
                  sim.summary.max_relative_residual !== undefined ? Number(sim.summary.max_relative_residual) : null,
                  1,
                )}
                runtimeMs={sim.summary.total_ms !== undefined ? Number(sim.summary.total_ms).toFixed(2) : '—'}
                sampleCount={String(sim.summary.n_points ?? sim.series.x.length)}
                state={sim.state}
              />
            ) : (
              <div
                className="sig-canvas"
                style={{ minHeight: 360, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <span className="mono" style={{ color: 'var(--instrument-muted)', fontSize: '0.84rem' }}>
                  {publicDemo ? 'Loading recorded damped RLC evidence…' : 'Assembling damped RLC transient on local CPU…'}
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Unnumbered engineering pipeline strip aligned to container grid */}
      <section className="flow-strip" aria-label="Solver pipeline">
        <div className="container flow-strip-inner">
          <div className="flow-item">
            <div className="flow-name">Import</div>
            <div className="flow-desc">Restricted passive R, C, L, V, I grammar with line-level diagnostics.</div>
          </div>
          <div className="flow-item">
            <div className="flow-name">Select</div>
            <div className="flow-desc">Deterministic eligibility mask paired with confidence-gated policy.</div>
          </div>
          <div className="flow-item">
            <div className="flow-name">Solve</div>
            <div className="flow-desc">Measured setup, feature, policy, and sparse linear solve timings.</div>
          </div>
          <div className="flow-item">
            <div className="flow-name">Verify</div>
            <div className="flow-desc">Independent residual and backward-error guard with LU fallback.</div>
          </div>
        </div>
      </section>

      {/* Open editorial benchmark evidence spread */}
      <section
        ref={evidenceReveal.ref}
        className={`section-block reveal ${evidenceReveal.visible ? 'is-visible' : ''}`}
        style={{ borderTop: 'none', padding: '76px 0' }}
      >
        <div className="container evidence-spread">
          <div>
            <h2 className="section-heading">
              Measured evidence, including negative results
            </h2>
            <p style={{ margin: '0 0 24px', color: 'var(--ink-muted)', fontSize: '0.97rem', lineHeight: 1.64, maxWidth: '50ch' }}>
              The recorded suite ran on a Windows ARM64 machine across topology-grouped splits. When feature extraction and tree inference outweigh sub-millisecond direct LU solves, OhmFlux keeps the policy <span className="mono">REFERENCE_ONLY</span> rather than claiming an unverified speedup.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16 }}>
              <Link to="/benchmarks" className="btn btn-secondary">
                Explore full benchmark suite <ArrowRight size={15} />
              </Link>
              <Link to="/models" className="btn btn-ghost">
                Inspect model sheet
              </Link>
            </div>
          </div>

          <div>
            {bench ? (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
                  <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                    {bench.manifest_id}
                  </span>
                  <StatusBadge state={bench.promotion_state} />
                </div>

                <div className="evidence-stats">
                  <div>
                    <div className="evidence-num">
                      {bench.test_bootstrap.median_speedup !== null
                        ? `${bench.test_bootstrap.median_speedup.toFixed(3)}×`
                        : '—'}
                    </div>
                    <div className="evidence-caption">Test median speedup</div>
                  </div>
                  <div>
                    <div className="evidence-num">{(bench.test_winner_accuracy * 100).toFixed(1)}%</div>
                    <div className="evidence-caption">Test winner accuracy</div>
                  </div>
                  <div>
                    <div className="evidence-num">{(bench.test_fallback_rate * 100).toFixed(1)}%</div>
                    <div className="evidence-caption">Test fallback rate</div>
                  </div>
                </div>

                {bootstrapRows.length > 0 && <BootstrapWhiskerPlot rows={bootstrapRows} />}

                <p className="mono" style={{ margin: '10px 0 0', fontSize: '0.75rem', color: 'var(--ink-muted)', lineHeight: 1.6 }}>
                  Paired 95% group CI [{bench.test_bootstrap.ci_low ?? '—'}, {bench.test_bootstrap.ci_high ?? '—'}] across {bench.test_bootstrap.n_groups} held-out groups · OOD abstention {(bench.ood_rate * 100).toFixed(0)}% · recorded run {formatMs(sim?.summary.total_ms ? Number(sim.summary.total_ms) : null)}.
                </p>
              </div>
            ) : (
              <p style={{ color: 'var(--ink-muted)', fontSize: '0.9rem' }}>
                No benchmark suite completed yet. Run the local benchmark pipeline to populate measured ARM64 results.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Hairline architectural guarantees */}
      <section
        ref={rulesReveal.ref}
        className={`section-block reveal ${rulesReveal.visible ? 'is-visible' : ''}`}
        style={{ background: 'var(--paper-elevated)', padding: '68px 0' }}
      >
        <div className="container rule-list">
          <div className="rule-item">
            <h3>Strict grammar boundary</h3>
            <p>
              Allowlist parser accepts only ordinary passive R, C, L and bounded independent V/I sources. SPICE dot-directives, scripts, floating nodes, and ideal voltage-source loops are rejected before execution.
            </p>
          </div>
          <div className="rule-item">
            <h3>Pickle-free policy artifact</h3>
            <p>
              The trained RandomForest classifier exports directly to inspectable, SHA-256 hashed JSON tree arrays. No unsafe pickle or joblib deserialization runs on the host.
            </p>
          </div>
          <div className="rule-item">
            <h3>Explicit reference scope</h3>
            <p>
              Without an external <span className="mono">ngspice</span> binary installed, every run reports <span className="mono">linear_residual_checked</span> against the internal direct sparse LU baseline rather than claiming external agreement.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
