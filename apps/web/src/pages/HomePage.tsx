import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { api, publicDemo } from '../lib/api';
import { SignatureHeroArtwork } from '../components/SignatureHeroArtwork';
import { StatusBadge } from '../components/Layout';
import { useScrollReveal } from '../hooks/useReveal';

export function HomePage() {
  const [showcase, setShowcase] = useState<Awaited<ReturnType<typeof api.showcase>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const evidenceReveal = useScrollReveal<HTMLElement>();
  const rulesReveal = useScrollReveal<HTMLElement>();

  useEffect(() => {
    api
      .showcase()
      .then(setShowcase)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load showcase data.'));
  }, []);

  const sim = showcase?.simulation;
  const bench = showcase?.benchmark_snapshot;

  return (
    <div>
      {/* Spacious Editorial Blueprint Hero with Single Signature Spatial Artwork */}
      <section className="blueprint-surface">
        <div className="container home-hero-grid">
          <div>
            <h1 className="editorial-title">
              Faster solves.
              <br />
              Same math.
            </h1>
            <p className="editorial-lead">
              Choose a numerical solver from passive circuit structure, verify the answer against an independent residual guard, and measure the real difference on your own CPU.
            </p>
            <div className="hero-actions">
              <Link to="/workspace" className="btn btn-primary">
                Open workbench <ArrowRight size={16} />
              </Link>
              <Link to="/benchmarks" className="btn btn-secondary">
                Inspect benchmarks
              </Link>
              <Link to="/docs" className="btn btn-ghost">
                Method &amp; scope
              </Link>
            </div>
            {publicDemo && (
              <p style={{ marginTop: 14, color: 'var(--ink-muted)', fontSize: '0.82rem' }}>
                Public demo · recorded educational evidence. New simulations require the local installation.
              </p>
            )}
            {error && (
              <p className="mono" style={{ marginTop: 14, color: 'var(--vermilion-text)', fontSize: '0.82rem' }}>
                {publicDemo ? 'Recorded evidence unavailable: ' : 'Backend offline: '}{error}
              </p>
            )}
          </div>

          <div>
            {sim ? (
              <SignatureHeroArtwork
                series={sim.series}
                sparsity={sim.sparsity}
                chosenMethod={sim.chosen_method}
                residualText={
                  sim.summary.max_relative_residual !== undefined
                    ? Number(sim.summary.max_relative_residual).toExponential(1)
                    : '—'
                }
                runtimeMs={String(sim.summary.total_ms ?? '—')}
                sampleCount={String(sim.summary.n_points ?? '')}
                state={sim.state}
              />
            ) : (
              <div className="sig-canvas" style={{ minHeight: 340, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span className="mono" style={{ color: 'var(--instrument-muted)', fontSize: '0.84rem' }}>
                  {publicDemo ? 'Loading recorded educational evidence…' : 'Assembling damped RLC transient on local CPU.'}
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Clean unnumbered engineering pipeline strip */}
      <section className="flow-strip" aria-label="Solver pipeline">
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
      </section>

      {/* Open editorial benchmark evidence spread */}
      <section
        ref={evidenceReveal.ref}
        className={`section-block reveal ${evidenceReveal.visible ? 'is-visible' : ''}`}
        style={{ borderTop: 'none', padding: '72px 0' }}
      >
        <div className="container evidence-spread">
          <div>
            <h2 style={{ margin: '0 0 14px', color: 'var(--cobalt)', fontSize: 'clamp(1.65rem, 3vw, 2.15rem)', letterSpacing: '-0.02em', lineHeight: 1.15 }}>
              Measured evidence, including negative results
            </h2>
            <p style={{ margin: '0 0 24px', color: 'var(--ink-muted)', fontSize: '0.98rem', lineHeight: 1.62, maxWidth: '52ch' }}>
              The recorded benchmark suite ran on a Windows ARM64 machine across topology-grouped splits. When feature extraction and policy overhead outweigh sub-millisecond direct LU solves, OhmFlux marks the policy <span className="mono">REFERENCE_ONLY</span> rather than claiming an unverified speedup.
            </p>
            <Link to="/benchmarks" className="btn btn-secondary">
              Explore full benchmark suite <ArrowRight size={15} />
            </Link>
          </div>

          <div>
            {bench ? (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                    {bench.manifest_id}
                  </span>
                  <StatusBadge state={bench.promotion_state} />
                </div>

                <div className="evidence-stats">
                  <div>
                    <div className="evidence-num">
                      {bench.test_bootstrap.median_speedup !== null
                        ? `${bench.test_bootstrap.median_speedup.toFixed(2)}×`
                        : '—'}
                    </div>
                    <div className="evidence-caption">Test median speedup</div>
                  </div>
                  <div>
                    <div className="evidence-num">{(bench.test_winner_accuracy * 100).toFixed(0)}%</div>
                    <div className="evidence-caption">Winner accuracy</div>
                  </div>
                  <div>
                    <div className="evidence-num">{(bench.test_fallback_rate * 100).toFixed(1)}%</div>
                    <div className="evidence-caption">Fallback rate</div>
                  </div>
                </div>

                <p className="mono" style={{ margin: '14px 0 0', fontSize: '0.76rem', color: 'var(--ink-muted)', lineHeight: 1.6 }}>
                  Paired 95% group bootstrap CI: [{bench.test_bootstrap.ci_low ?? '—'}, {bench.test_bootstrap.ci_high ?? '—'}] across {bench.test_bootstrap.n_groups} held-out topology groups · OOD abstention {(bench.ood_rate * 100).toFixed(0)}%.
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

      {/* Hairline architectural guarantees — no card clutter */}
      <section
        ref={rulesReveal.ref}
        className={`section-block reveal ${rulesReveal.visible ? 'is-visible' : ''}`}
        style={{ background: 'var(--paper-elevated)', padding: '64px 0' }}
      >
        <div className="container rule-list">
          <div className="rule-item">
            <h3 style={{ margin: '0 0 8px', fontSize: '1.02rem', color: 'var(--cobalt)' }}>Strict grammar boundary</h3>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-muted)', lineHeight: 1.58 }}>
              Allowlist parser accepts only ordinary passive R, C, L and bounded independent V/I sources. SPICE dot-directives, scripts, floating nodes, and voltage-source loops are rejected before reaching the worker.
            </p>
          </div>
          <div className="rule-item copper">
            <h3 style={{ margin: '0 0 8px', fontSize: '1.02rem', color: 'var(--cobalt)' }}>Pickle-free policy artifact</h3>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-muted)', lineHeight: 1.58 }}>
              The trained RandomForest classifier exports directly to inspectable, SHA-256 hashed JSON tree arrays. No unsafe pickle or joblib deserialization ever executes on this host.
            </p>
          </div>
          <div className="rule-item teal">
            <h3 style={{ margin: '0 0 8px', fontSize: '1.02rem', color: 'var(--cobalt)' }}>Explicit reference scope</h3>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-muted)', lineHeight: 1.58 }}>
              Without an isolated external <span className="mono">ngspice</span> binary installed, every run reports <span className="mono">linear_residual_checked</span> against the internal direct sparse LU baseline rather than claiming external agreement.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
