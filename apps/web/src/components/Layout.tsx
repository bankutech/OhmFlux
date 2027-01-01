import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { publicDemo } from '../lib/api';
import { useMotionPreference } from '../hooks/useMotionPreference';

export function Layout({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const { motionEnabled, toggleMode, systemReduced } = useMotionPreference();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <header className="site-header">
        <div className="container header-inner">
          {/* Zone 1: Single-line brand mark */}
          <Link to="/" className="brand" aria-label="OhmFlux home">
            <span className="brand-mark" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <rect x="2" y="2" width="20" height="20" rx="3" stroke="#1B3665" strokeWidth="1.75" />
                <path
                  d="M4.5 12h3l2-5.2 4 10.4 2-5.2h4"
                  stroke="#9E5730"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span>OHMFLUX</span>
          </Link>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="nav-desktop" aria-label="Primary navigation">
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
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="header-action">
            <Link to="/workspace" className="btn btn-primary btn-compact">
              {publicDemo ? 'Inspect evidence' : 'Open workbench'}
            </Link>
          </div>

          <button
            type="button"
            className="nav-mobile-toggle"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {menuOpen && (
          <nav id="mobile-nav-drawer" className="nav-mobile-drawer" aria-label="Mobile navigation">
            <NavLink to="/workspace" className={({ isActive }) => `nav-mobile-link${isActive ? ' active' : ''}`}>
              {publicDemo ? 'Evidence dossier' : 'Workspace'}
            </NavLink>
            <NavLink to="/benchmarks" className={({ isActive }) => `nav-mobile-link${isActive ? ' active' : ''}`}>
              Benchmarks
            </NavLink>
            <NavLink to="/models" className={({ isActive }) => `nav-mobile-link${isActive ? ' active' : ''}`}>
              Models
            </NavLink>
            <NavLink to="/docs" className={({ isActive }) => `nav-mobile-link${isActive ? ' active' : ''}`}>
              Method
            </NavLink>
            <NavLink to="/settings" className={({ isActive }) => `nav-mobile-link${isActive ? ' active' : ''}`}>
              {publicDemo ? 'Local setup' : 'Settings'}
            </NavLink>
            <div style={{ paddingTop: 12 }}>
              <Link to="/workspace" className="btn btn-primary" style={{ width: '100%' }}>
                {publicDemo ? 'Inspect evidence' : 'Open workbench'}
              </Link>
            </div>
          </nav>
        )}
      </header>

      <main id="main-content" style={{ flex: 1 }}>
        {children}
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div style={{ maxWidth: '64ch', lineHeight: 1.55 }}>
            <strong style={{ color: 'var(--cobalt)' }}>OhmFlux</strong> — Independent local-first research workbench
            inspired by SCETATHON 2.0 (IN-07 Track A). Not an official organizer submission or safety-certified EDA tool.
          </div>
          <div className="footer-right">
            <div className="footer-links mono">
              <Link to="/docs">Grammar &amp; scope</Link>
              <Link to="/benchmarks">Evidence</Link>
              <Link to="/models">Model sheet</Link>
              <Link to="/settings">{publicDemo ? 'Local setup' : 'Limits'}</Link>
            </div>
            <button
              type="button"
              className="footer-motion-btn mono"
              aria-pressed={!motionEnabled}
              title={
                systemReduced
                  ? 'System reduced-motion is enabled. Toggle between static view and automatic transitions.'
                  : 'Toggle between automatic phase transitions and static view.'
              }
              onClick={toggleMode}
            >
              <span className={`footer-motion-dot${motionEnabled ? ' is-auto' : ''}`} aria-hidden="true" />
              Motion: {motionEnabled ? 'Automatic' : 'Static'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function StatusBadge({ state }: { state: string | null | undefined }) {
  if (!state) return <span className="badge badge-neutral">READY</span>;
  const s = state.toUpperCase();
  if (s === 'VERIFIED' || s === 'PROMOTED' || s === 'PASS' || s === 'OK') {
    return <span className="badge badge-verified">● {s.replaceAll('_', ' ')}</span>;
  }
  if (s === 'VERIFIED_FALLBACK' || s === 'REFERENCE_ONLY' || s === 'INTERRUPTED' || s === 'FAIL') {
    return <span className="badge badge-fallback">▲ {s.replaceAll('_', ' ')}</span>;
  }
  if (s === 'FAILED' || s === 'REJECTED' || s === 'CANCELLED') {
    return <span className="badge badge-failed">✕ {s.replaceAll('_', ' ')}</span>;
  }
  return <span className="badge badge-neutral">{s.replaceAll('_', ' ')}</span>;
}
