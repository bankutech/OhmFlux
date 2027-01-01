import { publicDemo } from '../lib/api';

const ELEMENTS = [
  { kind: 'R', role: 'Linear resistor', unit: 'Ω', note: 'Strictly positive resistance stamped into G' },
  { kind: 'C', role: 'Linear capacitor', unit: 'F', note: 'Stamped into dynamic matrix C' },
  { kind: 'L', role: 'Linear inductor', unit: 'H', note: 'Augments MNA vector with branch current' },
  { kind: 'V', role: 'Independent voltage source', unit: 'V', note: 'Bounded DC, step, or sine excitation' },
  { kind: 'I', role: 'Independent current source', unit: 'A', note: 'Bounded excitation into RHS vector z' },
];

export function DocsPage() {
  return (
    <div className="container" style={{ padding: '40px 28px 56px', maxWidth: 1080 }}>
      <div className="dossier-header">
        <div>
          <h1 className="page-title">Method, grammar &amp; scope</h1>
          <p className="page-lead">
            OhmFlux is an independent, local-first engineering research workbench inspired by SCETATHON 2.0 (Industry 5.0, IN-07 Track A). It is not an official organizer submission, certified EDA tool, or safety sign-off instrument.
          </p>
        </div>
      </div>

      <div className="monograph-layout">
        <nav className="monograph-toc" aria-label="Method sections">
          <a href="#mna">Modified nodal analysis</a>
          <a href="#grammar">Passive grammar boundary</a>
          <a href="#guard">Eligibility &amp; residual guard</a>
          <a href="#limitations">Honest limitations</a>
        </nav>

        <div>
          <section id="mna" className="monograph-section">
            <h2>Modified nodal analysis</h2>
            <p style={{ margin: '0 0 14px', fontSize: '0.96rem', color: 'var(--ink-muted)', lineHeight: 1.65 }}>
              Circuits are stamped deterministically from a canonical AST into sorted compressed-sparse-column (<span className="mono">CSC</span>) matrices. Fixed-step implicit backward Euler reduces each transient step to a sparse linear system:
            </p>
            <pre className="code-block">
{`G x(t) + C dx(t)/dt = z(t)

DC operating point :  G x = z
AC frequency sweep :  (G + jωC) x = z
Transient (BE)     :  (G + C/h) x_k = z(t_k) + (C/h) x_(k-1)`}
            </pre>
          </section>

          <section id="grammar" className="monograph-section">
            <h2>Restricted passive grammar</h2>
            <p style={{ margin: '0 0 16px', fontSize: '0.96rem', color: 'var(--ink-muted)', lineHeight: 1.65 }}>
              Only five allowlisted linear element types are accepted, referenced to explicit ground <span className="mono">0</span> or <span className="mono">GND</span>. SPICE dot-directives (<span className="mono">.include</span>, <span className="mono">.control</span>, <span className="mono">.model</span>), semiconductor models, hazardous voltages, floating nodes, and ideal voltage-source loops are rejected before reaching the solver.
            </p>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Element</th>
                    <th>Role</th>
                    <th>Unit</th>
                    <th>Stamping behavior</th>
                  </tr>
                </thead>
                <tbody>
                  {ELEMENTS.map((el) => (
                    <tr key={el.kind}>
                      <td className="mono" style={{ fontWeight: 600, color: 'var(--cobalt)' }}>{el.kind}</td>
                      <td style={{ fontWeight: 500 }}>{el.role}</td>
                      <td className="mono">{el.unit}</td>
                      <td style={{ color: 'var(--ink-muted)' }}>{el.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section id="guard" className="monograph-section">
            <h2>Deterministic eligibility &amp; residual guard</h2>
            <p style={{ margin: '0 0 14px', fontSize: '0.96rem', color: 'var(--ink-muted)', lineHeight: 1.65 }}>
              The learned policy recommends only among deterministically eligible solvers. Conjugate Gradient (<span className="mono">cg_diag</span>) is strictly restricted to structurally certified SPD networks (grounded, connected, resistor-only with optional current sources). Every candidate solve is checked independently:
            </p>
            <pre className="code-block">
{`r   = b - A x
rho = ||r||_2 / max(||b||_2, 1e-30)                        <= 1e-8
eta = ||r||_inf / (||A||_inf ||x||_inf + ||b||_inf + eps)  <= 1e-8`}
            </pre>
            <p style={{ margin: '12px 0 0', fontSize: '0.9rem', color: 'var(--ink-muted)', lineHeight: 1.6 }}>
              Any non-finite entry, solver warning, non-convergence, out-of-distribution input, or guard failure falls back automatically to the direct sparse LU baseline (<span className="mono">direct_splu</span>).
            </p>
          </section>

          <section id="limitations" className="monograph-section">
            <h2>Honest limitations</h2>
            <ul style={{ margin: 0, paddingLeft: 20, fontSize: '0.94rem', color: 'var(--ink-muted)', lineHeight: 1.75 }}>
              <li>
                No external <span className="mono">ngspice</span> comparator is installed on the recorded Windows ARM64 host; runs execute in <span className="mono">guard_only</span> mode and report <span className="mono">linear_residual_checked</span> against internal direct sparse LU.
              </li>
              <li>
                Small sparse systems (n ≤ 256) solve faster directly via LU than through Python feature extraction and tree traversal; the policy therefore stays <span className="mono">REFERENCE_ONLY</span>.
              </li>
              <li>
                Educational passive circuits only — not for tape-out, hazardous voltage design, or safety-critical engineering.
              </li>
              <li>
                {publicDemo
                  ? 'This hosted build replays fixed recorded educational evidence only. Live computation and private projects stay strictly local under 127.0.0.1.'
                  : 'All data, models, and runs stay strictly local under 127.0.0.1 with zero paid APIs or external telemetry.'}
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
