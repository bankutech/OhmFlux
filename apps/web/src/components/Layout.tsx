import { NavLink, Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { publicDemo } from '../lib/api';

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand" aria-label="OhmFlux home">
            <span className="brand-mark" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <rect x="2" y="2" width="20" height="20" rx="3" stroke="#1B3665" strokeWidth="1.8" />
                <path d="M5 12h3l2-5 4 10 2-5h3" stroke="#A86039" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span>OHMFLUX</span>
          </Link>

          <nav className="nav-links" aria-label="Primary navigation">
            <NavLink to="/workspace" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              Workspace
            </NavLink>
            <NavLink to="/benchmarks" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              Benchmarks
            </NavLink>
            <NavLink to="/models" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              Models
            </NavLink>
            <NavLink to="/docs" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              Method
            </NavLink>
            <NavLink to="/settings" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              {publicDemo ? 'Local setup' : 'Settings'}
            </NavLink>
            <Link to="/workspace" className="btn btn-primary" style={{ minHeight: 36, padding: '6px 14px', marginLeft: 6 }}>
              Open workbench
            </Link>
          </nav>
        </div>
      </header>

      <main style={{ flex: 1 }}>{children}</main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div>
            <strong>OhmFlux</strong> — Independent local-first research workbench inspired by SCETATHON 2.0 (IN-07 Track A). Not an official organizer submission or safety-certified EDA tool.
          </div>
          <div className="mono" style={{ display: 'flex', gap: 16 }}>
            <Link to="/docs">Grammar &amp; Scope</Link>
            <Link to="/benchmarks">Evidence</Link>
            <Link to="/settings">{publicDemo ? 'Local setup' : 'Local Limits'}</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function StatusBadge({ state }: { state: string | null | undefined }) {
  if (!state) return <span className="badge badge-neutral">READY</span>;
  const s = state.toUpperCase();
  if (s === 'VERIFIED' || s === 'PROMOTED') {
    return <span className="badge badge-verified">● {s}</span>;
  }
  if (s === 'VERIFIED_FALLBACK' || s === 'REFERENCE_ONLY' || s === 'INTERRUPTED') {
    return <span className="badge badge-fallback">▲ {s.replace('_', ' ')}</span>;
  }
  if (s === 'FAILED' || s === 'REJECTED' || s === 'CANCELLED') {
    return <span className="badge badge-failed">✕ {s}</span>;
  }
  return <span className="badge badge-neutral">{s}</span>;
}
