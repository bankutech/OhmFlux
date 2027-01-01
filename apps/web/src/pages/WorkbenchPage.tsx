import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Play, Save } from 'lucide-react';
import { api, type AnalysisSpec, type CircuitAST, type SparsityPreview } from '../lib/api';
import { SchematicSvg } from '../components/SchematicSvg';
import { SparsityGrid } from '../components/SparsityGrid';
import { StatusBadge } from '../components/Layout';

export function WorkbenchPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();

  const [projectName, setProjectName] = useState('');
  const [revisionId, setRevisionId] = useState<string>('');
  const [revisionNo, setRevisionNo] = useState<number>(1);
  const [netlist, setNetlist] = useState('');
  const [savedNetlist, setSavedNetlist] = useState('');
  const [ast, setAst] = useState<CircuitAST | null>(null);
  const [sparsity, setSparsity] = useState<SparsityPreview | null>(null);
  const [spdCertified, setSpdCertified] = useState<boolean>(false);
  const [issues, setIssues] = useState<{ code: string; message: string; line?: number | null }[]>([]);
  const [runs, setRuns] = useState<{ id: string; mode: string; state: string; chosen_method: string | null; created_at: string }[]>([]);

  const [analysisType, setAnalysisType] = useState<AnalysisSpec['type']>('tran_be');
  const [mode, setMode] = useState<'adaptive' | 'baseline' | 'manual'>('adaptive');
  const [manualMethod, setManualMethod] = useState('direct_splu');
  const [tStop, setTStop] = useState('0.006');
  const [tStep, setTStep] = useState('0.0001');
  const [solvers, setSolvers] = useState<{ id: string; label: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!projectId) return;
    Promise.all([api.getProject(projectId), api.solvers()]).then(([data, sRes]) => {
      setProjectName(data.project.name);
      const rev = data.revisions[0];
      if (rev) {
        setRevisionId(rev.id);
        setRevisionNo(rev.revision_no);
        setNetlist(rev.netlist_text);
        setSavedNetlist(rev.netlist_text);
        setAst(rev.ast);
        // Guess sensible default analysis from AST components
        const hasReactive = rev.ast.components.some((c) => c.kind === 'C' || c.kind === 'L');
        setAnalysisType(hasReactive ? 'tran_be' : 'dc_op');
        api.validateCircuit(rev.netlist_text, data.project.name).then((v) => {
          if (v.mna_preview) {
            setSparsity(v.mna_preview.sparsity);
            setSpdCertified(v.mna_preview.spd_certified);
          }
        });
      }
      setRuns(data.runs);
      setSolvers(sRes.solvers);
    });
  }, [projectId]);

  const handleValidate = async (): Promise<boolean> => {
    setMsg(null);
    const v = await api.validateCircuit(netlist, projectName);
    setIssues(v.issues);
    if (v.valid && v.ast) {
      setAst(v.ast);
      if (v.mna_preview) {
        setSparsity(v.mna_preview.sparsity);
        setSpdCertified(v.mna_preview.spd_certified);
      }
      setMsg('Circuit grammar and topology validated.');
      return true;
    }
    return false;
  };

  const handleSaveRevision = async (): Promise<string | null> => {
    if (!projectId) return null;
    try {
      const saved = await api.createRevision(projectId, { netlist, title: projectName, source_kind: 'netlist' });
      setRevisionId(saved.id);
      setRevisionNo(saved.revision_no);
      setSavedNetlist(saved.netlist_text);
      setNetlist(saved.netlist_text);
      setAst(saved.ast);
      setIssues([]);
      setMsg(`Saved immutable revision r${saved.revision_no}.`);
      return saved.id;
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Save failed.');
      return null;
    }
  };

  const handleRun = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const valid = await handleValidate();
      if (!valid) {
        setBusy(false);
        return;
      }
      let targetRev = revisionId;
      if (netlist.trim() !== savedNetlist.trim()) {
        const newRev = await handleSaveRevision();
        if (!newRev) {
          setBusy(false);
          return;
        }
        targetRev = newRev;
      }
      const analysis: AnalysisSpec = {
        type: analysisType,
        t_stop_s: Number(tStop) || 0.006,
        t_step_s: Number(tStep) || 0.0001,
        f_start_hz: 10,
        f_stop_hz: 100000,
        points_per_decade: 12,
      };
      const queued = await api.createRun({
        revision_id: targetRev,
        analysis,
        mode,
        requested_method: mode === 'manual' ? manualMethod : undefined,
      });
      navigate(`/runs/${queued.run_id}`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Run request failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container" style={{ padding: '24px 24px 40px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 18 }}>
        <div>
          <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
            <Link to="/workspace">Workspace</Link> / {projectName || 'Workbench'} / r{revisionNo}
          </div>
          <h1 style={{ margin: '2px 0 0', fontSize: '1.55rem', color: 'var(--cobalt)' }}>{projectName || 'Circuit Workbench'}</h1>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={handleValidate}>
            <CheckCircle2 size={16} /> Validate
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleSaveRevision}>
            <Save size={16} /> Save revision
          </button>
          <button type="button" className="btn btn-primary" onClick={handleRun} disabled={busy}>
            <Play size={16} /> {busy ? 'Queuing…' : 'Run solver'}
          </button>
        </div>
      </div>

      {msg && (
        <div className="panel" style={{ padding: '10px 14px', marginBottom: 14, fontSize: '0.86rem', color: 'var(--cobalt)' }}>
          {msg}
        </div>
      )}

      {issues.length > 0 && (
        <div className="panel" style={{ padding: 14, marginBottom: 14, borderColor: '#e8a9a4', background: '#fdecec' }}>
          <div style={{ fontWeight: 700, color: 'var(--vermilion-text)', marginBottom: 6 }}>Validation diagnostics</div>
          {issues.map((iss, idx) => (
            <div key={idx} className="mono" style={{ fontSize: '0.8rem', color: 'var(--vermilion-text)' }}>
              {iss.line ? `Line ${iss.line}: ` : ''}[{iss.code}] {iss.message}
            </div>
          ))}
        </div>
      )}

      <div className="workbench-grid">
        {/* Netlist Editor */}
        <div className="panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong style={{ color: 'var(--cobalt)', fontSize: '0.9rem' }}>Restricted Netlist</strong>
            <span className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
              R / C / L / V / I
            </span>
          </div>
          <textarea
            aria-label="Circuit netlist editor"
            className="netlist-editor"
            value={netlist}
            onChange={(e) => setNetlist(e.target.value)}
            spellCheck={false}
          />
          <p style={{ margin: '8px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
            Ground is <span className="mono">0</span> or <span className="mono">GND</span>. SPICE dot-directives are rejected.
          </p>
        </div>

        {/* Schematic + Sparsity */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="panel">
            <strong style={{ display: 'block', color: 'var(--cobalt)', fontSize: '0.9rem', marginBottom: 10 }}>
              Canonical Schematic Overview
            </strong>
            {ast ? <SchematicSvg ast={ast} /> : <div style={{ padding: 24, color: 'var(--ink-muted)' }}>No valid AST loaded.</div>}
          </div>

          <div className="panel" style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
            {sparsity && <SparsityGrid sparsity={sparsity} size={132} />}
            <div style={{ flex: 1, minWidth: 180 }}>
              <strong style={{ color: 'var(--cobalt)', fontSize: '0.9rem' }}>MNA Structure Preview</strong>
              <p style={{ margin: '6px 0 8px', fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                {spdCertified
                  ? 'Grounded connected resistor-only network: certified SPD principal minor. CG + Jacobi preconditioning is eligible.'
                  : 'Contains voltage source, capacitor, or inductor stamps: general/indefinite MNA system. CG is excluded by eligibility guard.'}
              </p>
              <span className={`badge ${spdCertified ? 'badge-verified' : 'badge-neutral'}`}>
                {spdCertified ? 'SPD CERTIFIED' : 'GENERAL MNA'}
              </span>
            </div>
          </div>
        </div>

        {/* Run Controls Inspector */}
        <div className="panel">
          <strong style={{ display: 'block', color: 'var(--cobalt)', fontSize: '0.9rem', marginBottom: 12 }}>
            Experiment Setup
          </strong>

          <div className="form-field">
            <label htmlFor="analysis-select">Analysis type</label>
            <select id="analysis-select" value={analysisType} onChange={(e) => setAnalysisType(e.target.value as AnalysisSpec['type'])}>
              <option value="dc_op">DC Operating Point (Gx = z)</option>
              <option value="tran_be">Transient Backward Euler (G + C/h)</option>
              <option value="ac_sweep">AC Frequency Sweep (G + jωC)</option>
            </select>
          </div>

          {analysisType === 'tran_be' && (
            <div className="grid-2" style={{ gap: 8 }}>
              <div className="form-field">
                <label htmlFor="t-stop">t_stop (s)</label>
                <input id="t-stop" value={tStop} onChange={(e) => setTStop(e.target.value)} className="mono" />
              </div>
              <div className="form-field">
                <label htmlFor="t-step">t_step (s)</label>
                <input id="t-step" value={tStep} onChange={(e) => setTStep(e.target.value)} className="mono" />
              </div>
            </div>
          )}

          <div className="form-field">
            <label htmlFor="mode-select">Solver policy</label>
            <select id="mode-select" value={mode} onChange={(e) => setMode(e.target.value as 'adaptive' | 'baseline' | 'manual')}>
              <option value="adaptive">Adaptive + Guard Fallback</option>
              <option value="baseline">Baseline Direct Sparse LU</option>
              <option value="manual">Manual Solver Profile</option>
            </select>
          </div>

          {mode === 'manual' && (
            <div className="form-field">
              <label htmlFor="manual-solver">Manual method</label>
              <select id="manual-solver" value={manualMethod} onChange={(e) => setManualMethod(e.target.value)}>
                {solvers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
            <strong style={{ display: 'block', color: 'var(--cobalt)', fontSize: '0.84rem', marginBottom: 8 }}>Recent Runs</strong>
            {runs.length === 0 ? (
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>No runs recorded for this project yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {runs.slice(0, 6).map((r) => (
                  <Link
                    key={r.id}
                    to={`/runs/${r.id}`}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '6px 8px',
                      border: '1px solid var(--border)',
                      borderRadius: 3,
                      background: '#fff',
                      textDecoration: 'none',
                    }}
                  >
                    <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink)' }}>
                      {r.chosen_method ?? r.mode}
                    </span>
                    <StatusBadge state={r.state} />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
