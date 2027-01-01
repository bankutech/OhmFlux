import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { SeriesPayload, SparsityPreview } from '../lib/api';

interface SignatureHeroArtworkProps {
  series: SeriesPayload;
  sparsity: SparsityPreview;
  chosenMethod: string;
  residualText: string;
  runtimeMs: string;
  sampleCount: string;
  state: string;
}

const STAGES = [
  { id: 'circuit', label: 'Circuit topology', detail: 'Passive R · L · C · V step loop' },
  { id: 'matrix', label: 'Sparse MNA system', detail: 'Canonical CSC descriptor stamp' },
  { id: 'trace', label: 'Verified response', detail: 'Direct LU residual check' },
] as const;

export function SignatureHeroArtwork({
  series,
  sparsity,
  chosenMethod,
  residualText,
  runtimeMs,
  sampleCount,
  state,
}: SignatureHeroArtworkProps) {
  const reducedMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  const [playing, setPlaying] = useState(!reducedMotion);
  const [stageIdx, setStageIdx] = useState(0);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const targetTiltRef = useRef({ x: 0, y: 0 });
  const curTiltRef = useRef({ x: 0, y: 0 });
  const velRef = useRef({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgWaveRef = useRef<SVGSVGElement | null>(null);

  // Automatic 5s phase playback (4–6 s calm engineering rhythm)
  useEffect(() => {
    if (!playing || reducedMotion) return;
    const id = window.setInterval(() => {
      setStageIdx((prev) => (prev + 1) % STAGES.length);
    }, 5000);
    return () => window.clearInterval(id);
  }, [playing, reducedMotion]);

  // Smooth damped spring return for pointer/touch reaction
  useEffect(() => {
    if (reducedMotion) return;
    let raf = 0;
    const stiffness = 0.08;
    const damping = 0.78;
    const step = () => {
      const dx = targetTiltRef.current.x - curTiltRef.current.x;
      const dy = targetTiltRef.current.y - curTiltRef.current.y;
      velRef.current.x = (velRef.current.x + dx * stiffness) * damping;
      velRef.current.y = (velRef.current.y + dy * stiffness) * damping;
      curTiltRef.current.x += velRef.current.x;
      curTiltRef.current.y += velRef.current.y;
      if (
        Math.abs(dx) > 0.01 ||
        Math.abs(dy) > 0.01 ||
        Math.abs(velRef.current.x) > 0.01 ||
        Math.abs(velRef.current.y) > 0.01
      ) {
        setTilt({ x: curTiltRef.current.x, y: curTiltRef.current.y });
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    targetTiltRef.current = { x: nx * 10, y: ny * -8 };
  };

  const handlePointerLeave = () => {
    targetTiltRef.current = { x: 0, y: 0 };
    setHoverIdx(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setPlaying(false);
      setStageIdx((prev) => (prev + 1) % STAGES.length);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setPlaying(false);
      setStageIdx((prev) => (prev + STAGES.length - 1) % STAGES.length);
    } else if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      setPlaying((p) => !p);
    }
  };

  // Primary waveform math from real backend-computed RLC data
  const channelNames = Object.keys(series.channels ?? {});
  const primaryName = channelNames.find((k) => k.toLowerCase().includes('out')) ?? channelNames[0] ?? 'V(out)';
  const values = series.channels[primaryName] ?? [];
  const refValues = series.reference_channels?.[primaryName] ?? null;

  const waveGeom = useMemo(() => {
    const w = 440;
    const h = 190;
    const padL = 38;
    const padR = 14;
    const padT = 18;
    const padB = 26;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const all = [...values, ...(refValues ?? [])].filter((v) => Number.isFinite(v));
    if (all.length === 0) return { w, h, padL, padT, pw, ph, minY: 0, maxY: 1, mainPath: '', refPath: '', pts: [] as { x: number; y: number }[] };
    let lo = Math.min(...all);
    let hi = Math.max(...all);
    if (Math.abs(hi - lo) < 1e-9) { lo -= 1; hi += 1; } else {
      const m = (hi - lo) * 0.12;
      lo -= m; hi += m;
    }
    const n = Math.max(2, values.length);
    const pts = values.map((v, i) => ({
      x: padL + (i / (n - 1)) * pw,
      y: padT + (1 - (v - lo) / (hi - lo)) * ph,
    }));
    const mainPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const refPath = refValues
      ? refValues
          .map((v, i) => {
            const x = padL + (i / (n - 1)) * pw;
            const y = padT + (1 - (v - lo) / (hi - lo)) * ph;
            return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : '';
    return { w, h, padL, padT, pw, ph, minY: lo, maxY: hi, mainPath, refPath, pts };
  }, [values, refValues]);

  const handleWaveScrub = (clientX: number) => {
    if (!svgWaveRef.current || waveGeom.pts.length === 0) return;
    const rect = svgWaveRef.current.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * waveGeom.w;
    const frac = Math.max(0, Math.min(1, (relX - waveGeom.padL) / waveGeom.pw));
    setHoverIdx(Math.round(frac * (waveGeom.pts.length - 1)));
  };

  const activeStage = STAGES[stageIdx].id;
  const activePt = hoverIdx !== null ? waveGeom.pts[hoverIdx] : null;
  const activeVal = hoverIdx !== null ? values[hoverIdx] : null;
  const activeX = hoverIdx !== null ? series.x[hoverIdx] : null;

  // Sparsity grid dimensions
  const bins = Math.max(1, sparsity.bins || 5);
  const matSize = 112;
  const cell = matSize / bins;

  return (
    <div
      ref={containerRef}
      className="sig-artwork-shell"
      tabIndex={0}
      role="region"
      aria-label="Interactive circuit to sparse matrix to verified transient artwork. Use left and right arrow keys to switch stages, space to pause playback."
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onKeyDown={handleKeyDown}
    >
      {/* Unified spatial canvas with gentle 3D perspective spring tilt */}
      <div
        className="sig-canvas"
        style={{
          transform: reducedMotion
            ? undefined
            : `perspective(1100px) rotateY(${tilt.x.toFixed(2)}deg) rotateX(${tilt.y.toFixed(2)}deg)`,
        }}
      >
        {/* Top instrument hairline bar */}
        <div className="sig-topbar">
          <div className="sig-status-group">
            <span className="sig-live-dot" aria-hidden="true" />
            <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--instrument-ink)' }}>
              Damped RLC · {state.toLowerCase()}
            </span>
          </div>
          <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--instrument-muted)' }}>
            {chosenMethod} · {runtimeMs} ms · ρ={residualText}
          </div>
        </div>

        {/* Single unified visual flow: Circuit -> Matrix -> Computed Waveform */}
        <div className="sig-stage-grid">
          {/* Left column: Passive circuit + Sparse MNA descriptor */}
          <div className="sig-left-stack">
            {/* Passive RLC Schematic Node */}
            <div className={`sig-layer ${activeStage === 'circuit' ? 'is-active' : ''}`}>
              <div className="sig-layer-head">
                <span>Circuit</span>
                <span className="mono">R · L · C</span>
              </div>
              <svg viewBox="0 0 220 112" className="sig-circuit-svg" role="img" aria-label="Series RLC passive circuit loop with animated current flow">
                {/* Copper signal rails */}
                <path
                  d="M 28 84 L 28 28 L 190 28 L 190 84 L 28 84"
                  fill="none"
                  stroke="#314656"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                {/* Animated copper current-flow trace */}
                <path
                  d="M 28 84 L 28 28 L 190 28 L 190 84 L 28 84"
                  fill="none"
                  stroke="#D98B5F"
                  strokeWidth="2"
                  strokeDasharray="10 18"
                  className={playing && !reducedMotion ? 'sig-current-flow' : ''}
                  opacity={activeStage === 'circuit' ? 0.95 : 0.45}
                />

                {/* V1 step source */}
                <g transform="translate(28, 56)">
                  <circle r="13" fill="#10171C" stroke="#D98B5F" strokeWidth="1.6" />
                  <path d="M -5 3 L -1 3 L -1 -3 L 5 -3" fill="none" stroke="#E6EFEE" strokeWidth="1.4" />
                  <text x="0" y="25" textAnchor="middle" fill="#93A7B4" fontSize="8" fontFamily="monospace">V1</text>
                </g>

                {/* R1 resistor */}
                <g transform="translate(76, 28)">
                  <rect x="-15" y="-6" width="30" height="12" fill="#10171C" stroke="#62EAD5" strokeWidth="1.6" rx="1" />
                  <text x="0" y="-11" textAnchor="middle" fill="#93A7B4" fontSize="8" fontFamily="monospace">R1</text>
                </g>

                {/* L1 inductor */}
                <g transform="translate(138, 28)">
                  <rect x="-20" y="-7" width="40" height="14" fill="#10171C" />
                  <path d="M -18 0 c 0 -8 9 -8 9 0 c 0 -8 9 -8 9 0 c 0 -8 9 -8 9 0 c 0 -8 9 -8 9 0" fill="none" stroke="#62EAD5" strokeWidth="1.6" />
                  <text x="0" y="-11" textAnchor="middle" fill="#93A7B4" fontSize="8" fontFamily="monospace">L1</text>
                </g>

                {/* C1 capacitor */}
                <g transform="translate(190, 56)">
                  <rect x="-10" y="-6" width="20" height="12" fill="#10171C" />
                  <line x1="-11" y1="-4" x2="11" y2="-4" stroke="#62EAD5" strokeWidth="2" />
                  <line x1="-11" y1="4" x2="11" y2="4" stroke="#62EAD5" strokeWidth="2" />
                  <text x="-18" y="3" textAnchor="end" fill="#93A7B4" fontSize="8" fontFamily="monospace">C1</text>
                </g>

                {/* Ground tick */}
                <g transform="translate(109, 84)">
                  <line x1="0" y1="0" x2="0" y2="7" stroke="#93A7B4" strokeWidth="1.4" />
                  <line x1="-9" y1="7" x2="9" y2="7" stroke="#93A7B4" strokeWidth="1.4" />
                  <line x1="-5" y1="11" x2="5" y2="11" stroke="#93A7B4" strokeWidth="1.2" />
                </g>
              </svg>
            </div>

            {/* Sparse MNA Matrix Node */}
            <div className={`sig-layer sig-layer-matrix ${activeStage === 'matrix' ? 'is-active' : ''}`}>
              <div className="sig-layer-head">
                <span>Sparse MNA</span>
                <span className="mono">{sparsity.n}×{sparsity.n} · {sparsity.nnz} nnz</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <svg
                  width={matSize}
                  height={matSize}
                  viewBox={`0 0 ${matSize} ${matSize}`}
                  className="sig-matrix-svg"
                  role="img"
                  aria-label={`Sparse MNA matrix structure ${sparsity.n} by ${sparsity.n}`}
                >
                  <line x1="0" y1="0" x2={matSize} y2={matSize} stroke="#233441" strokeWidth="1" />
                  {sparsity.points.map((pt, i) => {
                    const isDiag = pt.r === pt.c;
                    return (
                      <rect
                        key={i}
                        x={pt.c * cell + 1.5}
                        y={pt.r * cell + 1.5}
                        width={Math.max(4, cell - 3)}
                        height={Math.max(4, cell - 3)}
                        rx="1.5"
                        fill={isDiag ? '#62EAD5' : '#D98B5F'}
                        opacity={activeStage === 'matrix' ? 0.55 + 0.45 * pt.w : 0.35 + 0.4 * pt.w}
                        style={{
                          transition: 'opacity 380ms ease, transform 380ms ease',
                        }}
                      />
                    );
                  })}
                </svg>
                <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--instrument-muted)', lineHeight: 1.7 }}>
                  <div><span style={{ color: '#62EAD5' }}>■</span> Diagonal</div>
                  <div><span style={{ color: '#D98B5F' }}>■</span> Coupling</div>
                  <div style={{ marginTop: 4, color: 'var(--instrument-ink)' }}>A = G + C/h</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right column: Computed Waveform Trace */}
          <div className={`sig-layer sig-layer-wave ${activeStage === 'trace' ? 'is-active' : ''}`}>
            <div className="sig-layer-head">
              <span>Computed transient ({primaryName})</span>
              <span className="mono" style={{ color: 'var(--teal)' }}>
                {activePt && activeVal !== null
                  ? `${activeX} ${series.x_unit} · ${activeVal.toFixed(3)} ${series.y_unit}`
                  : `${sampleCount} samples`}
              </span>
            </div>

            <svg
              ref={svgWaveRef}
              viewBox={`0 0 ${waveGeom.w} ${waveGeom.h}`}
              className="sig-wave-svg"
              style={{ touchAction: 'none', cursor: 'crosshair' }}
              role="img"
              aria-label="Live computed damped RLC transient waveform with direct LU reference overlay"
              onPointerMove={(e) => handleWaveScrub(e.clientX)}
              onPointerLeave={() => setHoverIdx(null)}
            >
              {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                const y = waveGeom.padT + f * waveGeom.ph;
                const label = (waveGeom.maxY - f * (waveGeom.maxY - waveGeom.minY)).toFixed(1);
                return (
                  <g key={f}>
                    <line x1={waveGeom.padL} y1={y} x2={waveGeom.padL + waveGeom.pw} y2={y} stroke="#20303C" strokeWidth="1" />
                    <text x={waveGeom.padL - 7} y={y + 3.5} textAnchor="end" fontSize="9.5" fill="#7C92A1" fontFamily="monospace">
                      {label}
                    </text>
                  </g>
                );
              })}

              {/* Direct LU reference dashed overlay */}
              {waveGeom.refPath && (
                <path
                  d={waveGeom.refPath}
                  fill="none"
                  stroke="#F3B766"
                  strokeWidth="1.9"
                  strokeDasharray="4 4"
                  opacity="0.88"
                />
              )}

              {/* Computed trace */}
              {waveGeom.mainPath && (
                <path
                  d={waveGeom.mainPath}
                  fill="none"
                  stroke="#62EAD5"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={activeStage === 'trace' && !reducedMotion ? 'sig-trace-glow' : ''}
                />
              )}

              {/* Interactive scrub crosshair */}
              {activePt && (
                <g>
                  <line x1={activePt.x} y1={waveGeom.padT} x2={activePt.x} y2={waveGeom.padT + waveGeom.ph} stroke="#62EAD5" strokeWidth="1" strokeDasharray="3 3" opacity="0.7" />
                  <circle cx={activePt.x} cy={activePt.y} r="4.5" fill="#10171C" stroke="#62EAD5" strokeWidth="2" />
                </g>
              )}

              {/* X-axis endpoints */}
              <text x={waveGeom.padL} y={waveGeom.h - 8} fontSize="9" fill="#7C92A1" fontFamily="monospace">
                {series.x[0]} {series.x_unit}
              </text>
              <text x={waveGeom.padL + waveGeom.pw} y={waveGeom.h - 8} textAnchor="end" fontSize="9" fill="#7C92A1" fontFamily="monospace">
                {series.x[series.x.length - 1]} {series.x_unit}
              </text>
            </svg>

            <div className="sig-wave-legend mono">
              <span><i style={{ background: '#62EAD5' }} /> Computed</span>
              <span><i style={{ borderTop: '2px dashed #F3B766', background: 'transparent' }} /> Direct LU reference</span>
              <span style={{ marginLeft: 'auto' }}>Hover trace to inspect</span>
            </div>
          </div>
        </div>

        {/* Phase switcher + play/pause control */}
        <div className="sig-footer-bar">
          <div className="sig-phase-tabs" role="tablist" aria-label="Simulation pipeline phase">
            {STAGES.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                role="tab"
                aria-selected={stageIdx === idx}
                className={`sig-phase-tab ${stageIdx === idx ? 'is-selected' : ''}`}
                onClick={() => {
                  setStageIdx(idx);
                  setPlaying(false);
                }}
              >
                <span className="sig-phase-dot" />
                <span>{st.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="sig-play-btn"
            aria-label={playing ? 'Pause phase playback' : 'Resume phase playback'}
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? <Pause size={13} /> : <Play size={13} />}
            <span>{playing ? 'Pause' : 'Play'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
