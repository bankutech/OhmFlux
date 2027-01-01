import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy } from 'lucide-react';
import { api } from '../lib/api';
import { StatusBadge } from '../components/Layout';
import { formatGateSpec, groupFeaturesByDomain } from '../lib/format';

export function ModelsPage() {
  const [models, setModels] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    api
      .models()
      .then((r) => setModels(r.models))
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load model registry.'));
  }, []);

  const handleCopyHash = async (id: string, hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="container" style={{ padding: '40px 28px 56px' }}>
      <div className="dossier-header">
        <div>
          <h1 className="page-title">Model registry</h1>
          <p className="page-lead">
            Pickle-free JSON-serialized solver selection policy with explicit promotion gates and full SHA-256 artifact provenance.
          </p>
        </div>
        <Link to="/benchmarks" className="btn btn-secondary">
          Inspect gate evidence
        </Link>
      </div>

      {error && (
        <div className="panel" role="alert" style={{ color: 'var(--vermilion-text)' }}>{error}</div>
      )}

      {!error && models.length === 0 ? (
        <div className="panel" style={{ color: 'var(--ink-muted)' }}>
          No trained model artifact found. Baseline direct sparse LU remains active for all runs.
        </div>
      ) : (
        models.map((m) => {
          const featureGroups = groupFeaturesByDomain(m.feature_names ?? []);
          return (
            <article key={m.id} className="model-grid">
              {/* Primary Artifact Sheet */}
              <div className="panel">
                <div style={{ marginBottom: 18 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 12 }}>
                    <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.4rem', color: 'var(--cobalt)' }}>
                      {m.algorithm}
                    </h2>
                    <StatusBadge state={m.promotion_state} />
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost mono"
                    style={{ minHeight: 28, padding: '2px 0', marginTop: 6, fontSize: '0.75rem', color: 'var(--ink-muted)', whiteSpace: 'normal', textAlign: 'left' }}
                    onClick={() => handleCopyHash(m.id, m.model_hash)}
                    aria-label="Copy model artifact SHA-256 hash"
                  >
                    {copiedId === m.id ? <Check size={13} /> : <Copy size={13} />}
                    <span style={{ wordBreak: 'break-all' }}>sha256: {m.model_hash}</span>
                  </button>
                </div>

                <div className="grid-4" style={{ padding: '18px 0', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', marginBottom: 20 }}>
                  <div>
                    <div className="metric-value">{m.tree_count}</div>
                    <div className="metric-label">Decision trees (JSON)</div>
                  </div>
                  <div>
                    <div className="metric-value">{m.feature_count}</div>
                    <div className="metric-label">Pre-solve features</div>
                  </div>
                  <div>
                    <div className="metric-value">{m.confidence_threshold}</div>
                    <div className="metric-label">Confidence limit</div>
                  </div>
                  <div>
                    <div className="metric-value">{Number(m.ood_threshold).toFixed(3)}</div>
                    <div className="metric-label">OOD distance limit</div>
                  </div>
                </div>

                <div>
                  <h3 style={{ margin: '0 0 10px', fontSize: '0.94rem', color: 'var(--cobalt)' }}>
                    Leakage-free feature schema ({m.schema_version})
                  </h3>
                  {featureGroups.map((g) => (
                    <div className="feature-group" key={g.title}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 4, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '0.86rem', color: 'var(--ink)' }}>{g.title}</strong>
                        <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>{g.description}</span>
                      </div>
                      <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--cobalt)', lineHeight: 1.7 }}>
                        {g.features.join(' · ')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right rail: Promotion status, Classes, Environment */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <div className="panel">
                  <h3 style={{ margin: '0 0 12px', fontFamily: 'var(--font-display)', fontSize: '1.16rem', color: 'var(--cobalt)' }}>
                    Promotion gates
                  </h3>
                  <p style={{ margin: '0 0 14px', fontSize: '0.84rem', color: 'var(--ink-muted)', lineHeight: 1.55 }}>
                    Because small sparse matrices (n ≤ 256) solve faster directly via LU than through Python feature extraction and tree traversal, this artifact stays <span className="mono">REFERENCE_ONLY</span>.
                  </p>
                  {m.promotion_gates &&
                    Object.entries(m.promotion_gates).map(([k, v]: [string, any]) => {
                      const spec = formatGateSpec(k);
                      return (
                        <div
                          key={k}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '10px 0',
                            borderTop: '1px solid var(--border)',
                            gap: 10,
                          }}
                        >
                          <div>
                            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--ink)' }}>{spec.label}</div>
                            <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
                              {v.value !== null ? `${Number(v.value).toFixed(4)}${spec.unit}` : '—'} vs {spec.requirement}
                            </div>
                          </div>
                          <StatusBadge state={v.passed ? 'PASS' : 'FAIL'} />
                        </div>
                      );
                    })}
                </div>

                <div className="panel">
                  <h3 style={{ margin: '0 0 10px', fontFamily: 'var(--font-display)', fontSize: '1.16rem', color: 'var(--cobalt)' }}>
                    Eligible class labels
                  </h3>
                  <div className="mono" style={{ fontSize: '0.82rem', color: 'var(--ink)', lineHeight: 1.9 }}>
                    {(m.classes ?? []).join(' · ')}
                  </div>
                  <p style={{ margin: '10px 0 0', fontSize: '0.8rem', color: 'var(--ink-muted)', lineHeight: 1.5 }}>
                    Only deterministically eligible classes are scored at inference; <span className="mono">cg_diag</span> stays excluded unless SPD certification succeeds.
                  </p>
                </div>

                {m.env && (
                  <div className="panel">
                    <h3 style={{ margin: '0 0 10px', fontFamily: 'var(--font-display)', fontSize: '1.16rem', color: 'var(--cobalt)' }}>
                      Training environment
                    </h3>
                    <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', lineHeight: 1.8 }}>
                      <div>OS: {m.env.os} ({m.env.machine})</div>
                      <div>Python {m.env.python} · NumPy {m.env.numpy} · SciPy {m.env.scipy}</div>
                      <div>scikit-learn {m.env.sklearn} · {m.env.blas_threads} BLAS threads</div>
                      <div>Split: {m.split_counts?.train} train / {m.split_counts?.val} val / {m.split_counts?.test} test / {m.split_counts?.ood} ood</div>
                    </div>
                  </div>
                )}
              </div>
            </article>
          );
        })
      )}
    </div>
  );
}
