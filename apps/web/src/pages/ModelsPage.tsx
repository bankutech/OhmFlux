import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { StatusBadge } from '../components/Layout';

export function ModelsPage() {
  const [models, setModels] = useState<any[]>([]);

  useEffect(() => {
    api.models().then((r) => setModels(r.models)).catch(() => {});
  }, []);

  return (
    <div className="container" style={{ padding: '28px 24px 48px' }}>
      <h1 style={{ margin: '0 0 6px', color: 'var(--cobalt)', fontSize: '1.9rem' }}>Model Registry</h1>
      <p style={{ margin: '0 0 22px', color: 'var(--ink-muted)' }}>
        Pickle-free JSON-serialized solver selection policies with explicit promotion gates.
      </p>

      {models.length === 0 ? (
        <div className="panel" style={{ color: 'var(--ink-muted)' }}>
          No trained model artifact found. Baseline direct sparse LU remains active for all runs.
        </div>
      ) : (
        models.map((m) => (
          <div className="panel" key={m.id} style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--cobalt)' }}>{m.algorithm}</h2>
                <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                  sha256: {m.model_hash}
                </div>
              </div>
              <StatusBadge state={m.promotion_state} />
            </div>

            <div className="grid-4" style={{ marginBottom: 18 }}>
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
                <div className="metric-label">Confidence threshold</div>
              </div>
              <div>
                <div className="metric-value">{m.ood_threshold}</div>
                <div className="metric-label">OOD distance limit</div>
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
              <strong style={{ fontSize: '0.86rem', color: 'var(--cobalt)' }}>Eligible class labels</strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {m.classes.map((c: string) => (
                  <span key={c} className="badge badge-neutral">{c}</span>
                ))}
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14, marginTop: 14 }}>
              <strong style={{ fontSize: '0.86rem', color: 'var(--cobalt)' }}>Leakage-free feature schema ({m.schema_version})</strong>
              <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: 8, lineHeight: 1.7 }}>
                {m.feature_names.join(', ')}
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
