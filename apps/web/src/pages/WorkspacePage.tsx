import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { api, type PresetItem, type ProjectSummary } from '../lib/api';
import { StatusBadge } from '../components/Layout';

export function WorkspacePage() {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [presets, setPresets] = useState<PresetItem[]>([]);
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [selectedPreset, setSelectedPreset] = useState('rc_lowpass');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const load = async (q = '') => {
    try {
      const [pRes, prRes] = await Promise.all([api.listProjects(q), api.presets()]);
      setProjects(pRes.projects);
      setPresets(prRes.presets);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load workspace.');
    }
  };

  useEffect(() => {
    load(query);
  }, [query]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newName.trim() || presets.find((p) => p.id === selectedPreset)?.name || 'New Circuit';
    setCreating(true);
    setError(null);
    try {
      const created = await api.createProject({ name: title, preset_id: selectedPreset });
      navigate(`/workbench/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create project.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="container" style={{ padding: '32px 24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', marginBottom: 24 }}>
        <div>
          <h1 style={{ margin: '0 0 6px', color: 'var(--cobalt)', fontSize: '1.9rem' }}>Workspace</h1>
          <p style={{ margin: 0, color: 'var(--ink-muted)' }}>Local SQLite-backed passive circuit projects and immutable revisions.</p>
        </div>
        <div style={{ position: 'relative', minWidth: 240 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--ink-muted)' }} />
          <input
            aria-label="Search projects"
            placeholder="Search projects…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ width: '100%', padding: '8px 10px 8px 32px', border: '1px solid var(--border-strong)', borderRadius: 3, background: '#fff' }}
          />
        </div>
      </div>

      {error && (
        <div className="panel" style={{ borderColor: '#e8a9a4', background: '#fdecec', color: 'var(--vermilion-text)', marginBottom: 18 }}>
          {error}
        </div>
      )}

      {/* Create New Project Bar */}
      <form onSubmit={handleCreate} className="panel" style={{ marginBottom: 24, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div className="form-field" style={{ flex: 1, minWidth: 200, marginBottom: 0 }}>
          <label htmlFor="new-proj-name">Project name</label>
          <input
            id="new-proj-name"
            placeholder="e.g. Lab 3 RC Step Response"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
        </div>
        <div className="form-field" style={{ minWidth: 220, marginBottom: 0 }}>
          <label htmlFor="new-proj-preset">Starter preset</label>
          <select id="new-proj-preset" value={selectedPreset} onChange={(e) => setSelectedPreset(e.target.value)}>
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.component_count} elem)
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-primary" disabled={creating}>
          <Plus size={16} /> Create project
        </button>
      </form>

      {/* Projects Table */}
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Project</th>
              <th>Family</th>
              <th>Revision</th>
              <th>Last run</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {projects.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', color: 'var(--ink-muted)', padding: 28 }}>
                  No projects match your filter. Create one from a preset above.
                </td>
              </tr>
            ) : (
              projects.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link to={`/workbench/${p.id}`} style={{ fontWeight: 600 }}>
                      {p.name}
                    </Link>
                    <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>{p.description}</div>
                  </td>
                  <td className="mono">{p.family}</td>
                  <td className="mono">r{p.revision_no ?? 1}</td>
                  <td>
                    {p.last_run_state ? (
                      <Link to={`/runs/${p.last_run_id}`}>
                        <StatusBadge state={p.last_run_state} />
                      </Link>
                    ) : (
                      <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        No runs yet
                      </span>
                    )}
                  </td>
                  <td>
                    <Link to={`/workbench/${p.id}`} className="btn btn-secondary" style={{ minHeight: 32, padding: '4px 10px', fontSize: '0.8rem' }}>
                      Open workbench
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
