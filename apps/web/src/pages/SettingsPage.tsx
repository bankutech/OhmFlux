import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { StatusBadge } from '../components/Layout';

export function SettingsPage() {
  const [health, setHealth] = useState<any>(null);
  const [settings, setSettings] = useState<Record<string, any> | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    Promise.all([api.health(), api.settings()]).then(([h, s]) => {
      setHealth(h);
      setSettings(s.settings);
    });
  }, []);

  const handleSave = async () => {
    if (!settings) return;
    setSaved(false);
    const res = await api.updateSettings({
      blas_threads: Number(settings.blas_threads),
      wall_timeout_s: Number(settings.wall_timeout_s),
      queue_max_pending: Number(settings.queue_max_pending),
      reduced_motion: Boolean(settings.reduced_motion),
    });
    setSettings(res.settings);
    setSaved(true);
  };

  return (
    <div className="container" style={{ padding: '28px 24px 48px', maxWidth: 860 }}>
      <h1 style={{ margin: '0 0 8px', color: 'var(--cobalt)', fontSize: '1.9rem' }}>Local Settings &amp; Health</h1>
      <p style={{ margin: '0 0 22px', color: 'var(--ink-muted)' }}>Resource caps and diagnostic status for this Windows ARM64 loopback instance.</p>

      {health && (
        <div className="panel" style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <strong style={{ color: 'var(--cobalt)' }}>Runtime Health</strong>
            <StatusBadge state="VERIFIED" />
          </div>
          <div className="grid-3">
            <div>
              <div className="metric-value">{health.queue_pending}/{health.queue_max}</div>
              <div className="metric-label">Queue depth</div>
            </div>
            <div>
              <div className="metric-value">{health.model_loaded ? 'Loaded' : 'None'}</div>
              <div className="metric-label">JSON policy model</div>
            </div>
            <div>
              <div className="metric-value">{(health.artifact_disk_bytes / 1024).toFixed(1)} KB</div>
              <div className="metric-label">Artifact store</div>
            </div>
          </div>
          <div className="panel" style={{ marginTop: 14, background: '#fef4e3', borderColor: '#e8c488', padding: 12 }}>
            <strong style={{ fontSize: '0.84rem', color: '#8a5600' }}>External Reference: {health.reference.mode}</strong>
            <div style={{ fontSize: '0.82rem', color: '#6a4408', marginTop: 4 }}>{health.reference.reason}</div>
          </div>
        </div>
      )}

      {settings && (
        <div className="panel">
          <strong style={{ display: 'block', color: 'var(--cobalt)', marginBottom: 14 }}>Worker Limits</strong>
          <div className="grid-2">
            <div className="form-field">
              <label htmlFor="s-threads">BLAS threads (1–4)</label>
              <input
                id="s-threads"
                type="number"
                min={1}
                max={4}
                value={settings.blas_threads ?? 2}
                onChange={(e) => setSettings({ ...settings, blas_threads: Number(e.target.value) })}
              />
            </div>
            <div className="form-field">
              <label htmlFor="s-timeout">Wall timeout (s)</label>
              <input
                id="s-timeout"
                type="number"
                min={5}
                max={90}
                value={settings.wall_timeout_s ?? 30}
                onChange={(e) => setSettings({ ...settings, wall_timeout_s: Number(e.target.value) })}
              />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12 }}>
            <button className="btn btn-primary" onClick={handleSave}>Save settings</button>
            {saved && <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--teal-dark)' }}>Saved.</span>}
          </div>
        </div>
      )}
    </div>
  );
}
