import { publicDemo } from '../lib/api';

export function DocsPage() {
  return (
    <div className="container" style={{ padding: '28px 24px 48px', maxWidth: 920 }}>
      <h1 style={{ margin: '0 0 8px', color: 'var(--cobalt)', fontSize: '1.9rem' }}>Method, Grammar &amp; Scope</h1>
      <p style={{ margin: '0 0 28px', color: 'var(--ink-muted)' }}>
        OhmFlux is an independent, local-first engineering research workbench inspired by SCETATHON 2.0 (Industry 5.0, IN-07 Track A). It is not an official organizer submission, certified EDA tool, or safety sign-off instrument.
      </p>

      <div className="panel" style={{ marginBottom: 18 }}>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.15rem', color: 'var(--cobalt)' }}>1. Modified Nodal Analysis (MNA)</h2>
        <p style={{ margin: '0 0 8px', fontSize: '0.92rem' }}>
          Circuits are stamped deterministically in canonical sorted CSC format:
        </p>
        <pre className="instrument-panel mono" style={{ padding: 14, fontSize: '0.84rem', overflowX: 'auto' }}>
{`G x(t) + C dx(t)/dt = z(t)

DC operating point :  G x = z
AC frequency sweep :  (G + jωC) x = z
Transient (BE)     :  (G + C/h) x_k = z(t_k) + (C/h) x_(k-1)`}
        </pre>
      </div>

      <div className="panel" style={{ marginBottom: 18 }}>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.15rem', color: 'var(--cobalt)' }}>2. Restricted Passive Grammar</h2>
        <p style={{ margin: '0 0 8px', fontSize: '0.92rem', color: 'var(--ink-muted)' }}>
          Only five allowlisted element types are accepted: <span className="mono">R</span> (Ohm), <span className="mono">C</span> (F), <span className="mono">L</span> (H), independent <span className="mono">V</span> (V), and independent <span className="mono">I</span> (A). Ground is <span className="mono">0</span> or <span className="mono">GND</span>. SPICE dot-directives (<span className="mono">.include</span>, <span className="mono">.control</span>, <span className="mono">.model</span>), semiconductor devices, floating nodes, and ideal voltage-source loops are rejected before execution.
        </p>
      </div>

      <div className="panel" style={{ marginBottom: 18 }}>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.15rem', color: 'var(--cobalt)' }}>3. Deterministic Eligibility &amp; Numerical Guard</h2>
        <p style={{ margin: '0 0 8px', fontSize: '0.92rem', color: 'var(--ink-muted)' }}>
          The learned policy only recommends among deterministically eligible solvers. Conjugate Gradient (<span className="mono">cg_diag</span>) is strictly restricted to structurally certified SPD networks (grounded, connected, resistor-only with optional current sources). Every candidate solution is independently checked:
        </p>
        <pre className="instrument-panel mono" style={{ padding: 14, fontSize: '0.84rem', overflowX: 'auto' }}>
{`r   = b - A x
rho = ||r||_2 / max(||b||_2, 1e-30)     <= 1e-8
eta = ||r||_inf / (||A||_inf ||x||_inf + ||b||_inf + eps) <= 1e-8`}
        </pre>
        <p style={{ margin: '10px 0 0', fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
          Any non-finite entry, warning, non-convergence, or guard failure triggers automatic fallback to the fixed direct sparse LU baseline (<span className="mono">direct_splu</span>).
        </p>
      </div>

      <div className="panel">
        <h2 style={{ margin: '0 0 8px', fontSize: '1.15rem', color: 'var(--cobalt)' }}>4. Honest Limitations</h2>
        <ul style={{ margin: 0, paddingLeft: 20, fontSize: '0.9rem', color: 'var(--ink-muted)', lineHeight: 1.7 }}>
          <li>No external <span className="mono">ngspice</span> comparator is currently installed on this Windows ARM64 host; verification runs in <span className="mono">guard_only</span> mode against the internal direct sparse LU baseline.</li>
          <li>Educational passive circuits only; not for production tape-out, hazardous voltage design, or safety-critical engineering.</li>
          <li>{publicDemo ? 'This hosted replay contains fixed synthetic educational evidence only. Private data and new runs stay local under ' : 'All data, models, and runs stay strictly local under '} <span className="mono">127.0.0.1</span> with zero paid APIs or external telemetry.</li>
        </ul>
      </div>
    </div>
  );
}
