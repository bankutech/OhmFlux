import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import type { SeriesPayload, SparsityPreview } from '../lib/api';
import { useMotionPreference } from '../hooks/useMotionPreference';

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
  { id: 'circuit', label: 'Circuit topology' },
  { id: 'matrix', label: 'Sparse MNA system' },
  { id: 'trace', label: 'Recorded response' },
] as const;

const PHASE_DURATION_MS = 5200;

const CH_COLORS: Record<string, string> = {
  'V(out)': '#5CE5D0',
  'V(n1)': '#84B4F5',
  'V(in)': '#D98B5F',
};

export function SignatureHeroArtwork({
  series,
  sparsity,
  chosenMethod,
  residualText,
  runtimeMs,
  sampleCount,
  state,
}: SignatureHeroArtworkProps) {
  const { motionEnabled } = useMotionPreference();

  const channelNames = Object.keys(series.channels ?? {});
  const defaultCh = channelNames.find((k) => k.toLowerCase().includes('out')) ?? channelNames[0] ?? 'V(out)';

  const [stageIdx, setStageIdx] = useState(0);
  const [cycleSeed, setCycleSeed] = useState(0);
  const [isInView, setIsInView] = useState(true);
  const [isTabVisible, setIsTabVisible] = useState(
    () => (typeof document === 'undefined' ? true : document.visibilityState === 'visible'),
  );
  const [activeChannel, setActiveChannel] = useState(defaultCh);
  const [showRef, setShowRef] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverCell, setHoverCell] = useState<{ r: number; c: number; w: number } | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const targetTiltRef = useRef({ x: 0, y: 0 });
  const curTiltRef = useRef({ x: 0, y: 0 });
  const velRef = useRef({ x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgWaveRef = useRef<SVGSVGElement | null>(null);

  const shouldAnimate = motionEnabled && isInView && isTabVisible;

  useEffect(() => {
    setActiveChannel(defaultCh);
  }, [defaultCh]);

  // Stop decorative cycling & animations when hero scrolls out of view
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsInView(entry.isIntersecting);
        }
      },
      { threshold: 0.12 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Pause decorative cycling when browser tab is hidden
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setIsTabVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Smooth automatic 3-phase narrative cycle (no Play/Pause button)
  useEffect(() => {
    if (!shouldAnimate) return;
    const id = window.setInterval(() => {
      setStageIdx((prev) => (prev + 1) % STAGES.length);
    }, PHASE_DURATION_MS);
    return () => window.clearInterval(id);
  }, [shouldAnimate, cycleSeed]);

  // Cancel RAF and snap tilt flat immediately if motion is disabled or out of view
  useEffect(() => {
    if (shouldAnimate) return;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    targetTiltRef.current = { x: 0, y: 0 };
    curTiltRef.current = { x: 0, y: 0 };
    velRef.current = { x: 0, y: 0 };
    setTilt({ x: 0, y: 0 });
  }, [shouldAnimate]);

  const startSpring = () => {
    if (!shouldAnimate || rafRef.current !== null) return;
    const stiffness = 0.085;
    const damping = 0.78;
    const step = () => {
      const dx = targetTiltRef.current.x - curTiltRef.current.x;
      const dy = targetTiltRef.current.y - curTiltRef.current.y;
      velRef.current.x = (velRef.current.x + dx * stiffness) * damping;
      velRef.current.y = (velRef.current.y + dy * stiffness) * damping;
      curTiltRef.current.x += velRef.current.x;
      curTiltRef.current.y += velRef.current.y;
      setTilt({ x: curTiltRef.current.x, y: curTiltRef.current.y });
      if (
        Math.abs(dx) > 0.02 ||
        Math.abs(dy) > 0.02 ||
        Math.abs(velRef.current.x) > 0.02 ||
        Math.abs(velRef.current.y) > 0.02
      ) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        curTiltRef.current = { ...targetTiltRef.current };
        velRef.current = { x: 0, y: 0 };
        setTilt({ ...targetTiltRef.current });
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!shouldAnimate || !containerRef.current || e.pointerType === 'touch') return;
    const rect = containerRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    targetTiltRef.current = { x: nx * 6.0, y: ny * -4.6 };
    startSpring();
  };

  const handlePointerLeave = () => {
    targetTiltRef.current = { x: 0, y: 0 };
    startSpring();
    setHoverIdx(null);
    setHoverCell(null);
  };

  const selectStage = (idx: number) => {
    setStageIdx(idx);
    setCycleSeed((s) => s + 1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement | null)?.closest('button, svg')) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectStage((stageIdx + 1) % STAGES.length);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectStage((stageIdx + STAGES.length - 1) % STAGES.length);
    }
  };

  const primaryName = series.channels[activeChannel] ? activeChannel : defaultCh;
  const values = series.channels[primaryName] ?? [];
  const refValues = showRef ? series.reference_channels?.[primaryName] ?? null : null;
  const traceColor = CH_COLORS[primaryName] ?? '#5CE5D0';

  const waveGeom = useMemo(() => {
    const w = 468;
    const h = 264;
    const padL = 44;
    const padR = 16;
    const padT = 26;
    const padB = 34;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const all = [...values, ...(refValues ?? [])].filter((v) => Number.isFinite(v));
    if (all.length === 0) {
      return {
        w,
        h,
        padL,
        padT,
        pw,
        ph,
        minY: 0,
        maxY: 1,
        ticks: [0, 0.5, 1],
        zeroY: null as number | null,
        peak: null as { x: number; y: number; v: number; t: number } | null,
        mainPath: '',
        refPath: '',
        areaPath: '',
        pts: [] as { x: number; y: number }[],
      };
    }
    const rawLo = Math.min(...all);
    const rawHi = Math.max(...all);
    const span = Math.max(1e-6, rawHi - rawLo);
    const rawStep = span / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const norm = rawStep / mag;
    const step = norm <= 1 ? 1 * mag : norm <= 2 ? 2 * mag : norm <= 2.5 ? 2.5 * mag : norm <= 5 ? 5 * mag : 10 * mag;
    let lo = Math.floor(rawLo / step) * step;
    let hi = Math.ceil(rawHi / step) * step;
    if (hi - rawHi < step * 0.18) hi += step;
    if (hi - lo < step) hi = lo + step;
    const ticks: number[] = [];
    for (let v = lo; v <= hi + step * 0.001; v += step) {
      ticks.push(Number(v.toFixed(6)));
    }
    const n = Math.max(2, values.length);
    const toY = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * ph;
    const pts = values.map((v, i) => ({
      x: padL + (i / (n - 1)) * pw,
      y: toY(v),
    }));
    const mainPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const baseY = toY(0);
    const clampedBase = Math.max(padT, Math.min(padT + ph, baseY));
    const zeroY = lo <= 0 && hi >= 0 ? baseY : null;
    const areaPath =
      pts.length > 1
        ? `${mainPath} L${pts[pts.length - 1].x.toFixed(1)},${clampedBase.toFixed(1)} L${pts[0].x.toFixed(1)},${clampedBase.toFixed(1)} Z`
        : '';
    const refPath = refValues
      ? refValues
          .map((v, i) => {
            const x = padL + (i / (n - 1)) * pw;
            const y = toY(v);
            return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : '';
    let peakIdx = 0;
    for (let i = 1; i < values.length; i += 1) {
      if (values[i] > values[peakIdx]) peakIdx = i;
    }
    const showPeak = values.length > 5 && values[peakIdx] - values[values.length - 1] > span * 0.12;
    const peak = showPeak
      ? { x: pts[peakIdx].x, y: pts[peakIdx].y, v: values[peakIdx], t: series.x[peakIdx] }
      : null;
    return { w, h, padL, padT, pw, ph, minY: lo, maxY: hi, ticks, zeroY, peak, mainPath, refPath, areaPath, pts };
  }, [values, refValues, series.x]);

  const handleWaveScrub = (clientX: number) => {
    if (!svgWaveRef.current || waveGeom.pts.length === 0) return;
    const rect = svgWaveRef.current.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * waveGeom.w;
    const frac = Math.max(0, Math.min(1, (relX - waveGeom.padL) / waveGeom.pw));
    setHoverIdx(Math.round(frac * (waveGeom.pts.length - 1)));
  };

  const handleWaveKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (waveGeom.pts.length === 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setHoverIdx((prev) => Math.min(waveGeom.pts.length - 1, (prev ?? -1) + (e.shiftKey ? 10 : 1)));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setHoverIdx((prev) => Math.max(0, (prev ?? waveGeom.pts.length) - (e.shiftKey ? 10 : 1)));
    } else if (e.key === 'Escape') {
      setHoverIdx(null);
    }
  };

  const activeStage = STAGES[stageIdx].id;
  const activePt = hoverIdx !== null ? waveGeom.pts[hoverIdx] : null;
  const activeVal = hoverIdx !== null ? values[hoverIdx] : null;
  const activeRef = hoverIdx !== null && refValues ? refValues[hoverIdx] : null;
  const activeX = hoverIdx !== null ? series.x[hoverIdx] : null;

  const bins = Math.max(1, sparsity.bins || 5);
  const matSize = 108;
  const cell = matSize / bins;

  return (
    <div
      ref={containerRef}
      className="sig-artwork-shell"
      data-stage={activeStage}
      data-animating={shouldAnimate ? 'true' : 'false'}
      tabIndex={0}
      role="region"
      aria-label="Interactive damped RLC circuit to sparse MNA matrix to recorded transient plate. Automatically highlights each pipeline phase; use left and right arrow keys to inspect phases."
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onKeyDown={handleKeyDown}
    >
      <div
        className="sig-canvas"
        style={{
          transform: !shouldAnimate
            ? undefined
            : `perspective(1200px) rotateY(${tilt.x.toFixed(2)}deg) rotateX(${tilt.y.toFixed(2)}deg)`,
        }}
      >
        {/* Crisp instrument top bar */}
        <div className="sig-topbar">
          <div className="sig-title-text">
            Damped Series RLC <span style={{ color: 'var(--instrument-muted)', fontWeight: 400 }}>· {state.toLowerCase()}</span>
          </div>
          <div className="sig-meta-text">
            {chosenMethod} · {runtimeMs} ms · ρ={residualText}
          </div>
        </div>

        {/* Unified spatial flow */}
        <div className="sig-stage-grid">
          <div className="sig-left-stack">
            {/* Stage 1: Passive RLC Circuit */}
            <div className={`sig-layer ${activeStage === 'circuit' ? 'is-active' : ''}`}>
              <div className="sig-layer-head">
                <span>Circuit loop</span>
                <span className="mono">5 V step · 40 Ω · 15 mH · 1 µF</span>
              </div>
              <svg
                viewBox="0 0 244 122"
                className="sig-circuit-svg"
                role="img"
                aria-label="Series RLC passive circuit loop with step source V1, resistor R1, inductor L1, and capacitor C1"
              >
                {/* Structural rail */}
                <path
                  d="M 36 92 L 36 32 L 210 32 L 210 92 Z"
                  fill="none"
                  stroke="#364F63"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                {/* Current-flow trace */}
                <path
                  d="M 36 92 L 36 32 L 210 32 L 210 92 Z"
                  fill="none"
                  stroke="#D98B5F"
                  strokeWidth="2"
                  strokeDasharray="9 19"
                  className={shouldAnimate ? 'sig-current-flow' : ''}
                  opacity={activeStage === 'circuit' ? 0.96 : 0.44}
                />

                {/* V1 step source */}
                <g transform="translate(36, 62)">
                  <circle r="13.5" fill="#0D141A" stroke="#D98B5F" strokeWidth="1.7" />
                  <path d="M -5 3.5 L -1 3.5 L -1 -3.5 L 5 -3.5" fill="none" stroke="#EAF1F3" strokeWidth="1.4" />
                  <text x="-18" y="3.5" textAnchor="end" fill="#D2E0E9" fontSize="10" fontFamily="IBM Plex Mono, monospace" fontWeight="500">
                    V1
                  </text>
                </g>

                {/* R1 resistor */}
                <g transform="translate(90, 32)">
                  <rect x="-17" y="-6.5" width="34" height="13" fill="#0D141A" stroke="#5CE5D0" strokeWidth="1.6" rx="1.5" />
                  <text x="0" y="-12.5" textAnchor="middle" fill="#D2E0E9" fontSize="10" fontFamily="IBM Plex Mono, monospace" fontWeight="500">
                    R1
                  </text>
                </g>

                {/* L1 inductor */}
                <g transform="translate(156, 32)">
                  <rect x="-22" y="-7.5" width="44" height="15" fill="#0D141A" />
                  <path
                    d="M -20 0 c 0 -9 10 -9 10 0 c 0 -9 10 -9 10 0 c 0 -9 10 -9 10 0 c 0 -9 10 -9 10 0"
                    fill="none"
                    stroke="#5CE5D0"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                  />
                  <text x="0" y="-12.5" textAnchor="middle" fill="#D2E0E9" fontSize="10" fontFamily="IBM Plex Mono, monospace" fontWeight="500">
                    L1
                  </text>
                </g>

                {/* C1 capacitor */}
                <g transform="translate(210, 62)">
                  <rect x="-11" y="-6" width="22" height="12" fill="#0D141A" />
                  <line x1="-11" y1="-4.5" x2="11" y2="-4.5" stroke="#5CE5D0" strokeWidth="2.1" />
                  <line x1="-11" y1="4.5" x2="11" y2="4.5" stroke="#5CE5D0" strokeWidth="2.1" />
                  <text x="-17" y="3.5" textAnchor="end" fill="#D2E0E9" fontSize="10" fontFamily="IBM Plex Mono, monospace" fontWeight="500">
                    C1
                  </text>
                </g>

                {/* Node markers */}
                {[
                  { x: 36, y: 32, label: 'in', dy: -11 },
                  { x: 123, y: 32, label: 'n1', dy: 18 },
                  { x: 210, y: 32, label: 'out', dy: -11 },
                ].map((n) => (
                  <g key={n.label}>
                    <circle cx={n.x} cy={n.y} r="2.7" fill="#0D141A" stroke="#D98B5F" strokeWidth="1.4" />
                    <text x={n.x} y={n.y + n.dy} textAnchor="middle" fill="#B5C8D6" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
                      {n.label}
                    </text>
                  </g>
                ))}

                {/* Ground */}
                <g transform="translate(123, 92)">
                  <line x1="0" y1="0" x2="0" y2="7" stroke="#A8BDCC" strokeWidth="1.4" />
                  <line x1="-9" y1="7" x2="9" y2="7" stroke="#A8BDCC" strokeWidth="1.4" />
                  <line x1="-5" y1="11" x2="5" y2="11" stroke="#A8BDCC" strokeWidth="1.2" />
                </g>
              </svg>
            </div>

            <div className="sig-connector-v" aria-hidden="true">
              <ArrowDown size={12} color={activeStage === 'matrix' ? '#5CE5D0' : '#587285'} />
            </div>

            {/* Stage 2: Sparse MNA Matrix */}
            <div className={`sig-layer ${activeStage === 'matrix' ? 'is-active' : ''}`}>
              <div className="sig-layer-head">
                <span>Sparse MNA</span>
                <span className="mono">{sparsity.n}×{sparsity.n} · {sparsity.nnz} nnz</span>
              </div>
              <div className="sig-matrix-row">
                <svg
                  width={matSize}
                  height={matSize}
                  viewBox={`0 0 ${matSize} ${matSize}`}
                  className="sig-matrix-svg"
                  role="img"
                  aria-label={`Sparse MNA matrix structure ${sparsity.n} by ${sparsity.n} with ${sparsity.nnz} nonzero entries`}
                  onPointerLeave={() => setHoverCell(null)}
                >
                  <line x1="0" y1="0" x2={matSize} y2={matSize} stroke="#2A4051" strokeWidth="1" />
                  {sparsity.points.map((pt, i) => {
                    const isDiag = pt.r === pt.c;
                    const isHot = hoverCell?.r === pt.r && hoverCell?.c === pt.c;
                    return (
                      <rect
                        key={i}
                        x={pt.c * cell + 2}
                        y={pt.r * cell + 2}
                        width={Math.max(4, cell - 4)}
                        height={Math.max(4, cell - 4)}
                        rx="2"
                        fill={isDiag ? '#5CE5D0' : '#D98B5F'}
                        stroke={isHot ? '#EAF1F3' : 'none'}
                        strokeWidth={isHot ? 1.5 : 0}
                        tabIndex={0}
                        aria-label={`Matrix entry row ${pt.r} column ${pt.c}, ${isDiag ? 'diagonal' : 'coupling'}`}
                        opacity={
                          hoverCell
                            ? isHot
                              ? 1
                              : 0.35
                            : activeStage === 'matrix'
                              ? 0.62 + 0.38 * Math.pow(pt.w, 0.35)
                              : 0.48 + 0.38 * Math.pow(pt.w, 0.35)
                        }
                        style={{ cursor: 'pointer', transition: 'opacity 180ms ease' }}
                        onPointerEnter={() => setHoverCell(pt)}
                        onFocus={() => setHoverCell(pt)}
                        onBlur={() => setHoverCell(null)}
                      />
                    );
                  })}
                </svg>

                <div className="mono sig-matrix-meta">
                  <div><span style={{ color: '#5CE5D0' }}>■</span> Diagonal</div>
                  <div><span style={{ color: '#D98B5F' }}>■</span> Coupling</div>
                  <div style={{ marginTop: 6, color: 'var(--instrument-ink)' }}>
                    {hoverCell
                      ? `A[${hoverCell.r},${hoverCell.c}] w=${hoverCell.w < 0.001 ? hoverCell.w.toExponential(1) : hoverCell.w.toFixed(3)}`
                      : 'A = G + C/h'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Stage 3: Recorded Transient Waveform */}
          <div className={`sig-layer sig-layer-wave ${activeStage === 'trace' ? 'is-active' : ''}`}>
            <div>
              <div className="sig-layer-head">
                <span>Recorded transient ({primaryName})</span>
                <span className="mono" style={{ color: 'var(--teal)' }}>
                  {activePt && activeVal !== null
                    ? `${activeX} ${series.x_unit} · ${activeVal.toFixed(3)} ${series.y_unit}${activeRef !== null ? ` · Δ=${Math.abs(activeVal - activeRef).toExponential(0)}` : ''}`
                    : `${sampleCount} samples`}
                </span>
              </div>

              <div className="sig-channel-bar" role="group" aria-label="Waveform channel selector">
                {channelNames.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    aria-pressed={primaryName === ch}
                    className={`sig-ch-btn${primaryName === ch ? ' is-active' : ''}`}
                    onClick={() => setActiveChannel(ch)}
                  >
                    <span className="sig-ch-swatch" style={{ background: CH_COLORS[ch] ?? '#5CE5D0' }} />
                    {ch}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={showRef}
                  className={`sig-ch-btn${showRef ? ' is-active' : ''}`}
                  onClick={() => setShowRef((v) => !v)}
                  style={{ marginLeft: 'auto' }}
                >
                  <span className="sig-ch-swatch" style={{ borderTop: '2px dashed #F0B25A', background: 'transparent' }} />
                  LU ref
                </button>
              </div>
            </div>

            <svg
              ref={svgWaveRef}
              viewBox={`0 0 ${waveGeom.w} ${waveGeom.h}`}
              className="sig-wave-svg"
              tabIndex={0}
              style={{ touchAction: 'pan-y', cursor: 'crosshair', outline: 'none' }}
              role="img"
              aria-label={`Recorded damped RLC transient waveform for ${primaryName}. Hover, drag, or use left and right arrow keys to inspect samples.`}
              onPointerDown={(e) => handleWaveScrub(e.clientX)}
              onPointerMove={(e) => handleWaveScrub(e.clientX)}
              onPointerLeave={() => setHoverIdx(null)}
              onKeyDown={handleWaveKeyDown}
            >
              {/* Unit caption */}
              <text x={waveGeom.padL - 8} y={13} textAnchor="end" fontSize="10.5" fill="#A5BCCB" fontFamily="IBM Plex Mono, monospace" fontWeight="500">
                {series.y_unit}
              </text>

              {/* Horizontal gridlines + clean human-readable Y ticks */}
              {waveGeom.ticks.map((val) => {
                const y = waveGeom.padT + (1 - (val - waveGeom.minY) / (waveGeom.maxY - waveGeom.minY)) * waveGeom.ph;
                const label = Number.isInteger(val) ? String(val) : val.toFixed(1);
                return (
                  <g key={val}>
                    <line x1={waveGeom.padL} y1={y} x2={waveGeom.padL + waveGeom.pw} y2={y} stroke="#233746" strokeWidth="1" />
                    <text x={waveGeom.padL - 10} y={y + 4} textAnchor="end" fontSize="11.5" fill="#B8CBD8" fontFamily="IBM Plex Mono, monospace">
                      {label}
                    </text>
                  </g>
                );
              })}

              {/* Axes baseline */}
              <line x1={waveGeom.padL} y1={waveGeom.padT} x2={waveGeom.padL} y2={waveGeom.padT + waveGeom.ph} stroke="#365063" strokeWidth="1" />
              <line x1={waveGeom.padL} y1={waveGeom.padT + waveGeom.ph} x2={waveGeom.padL + waveGeom.pw} y2={waveGeom.padT + waveGeom.ph} stroke="#365063" strokeWidth="1" />

              {waveGeom.zeroY !== null && waveGeom.zeroY !== waveGeom.padT + waveGeom.ph && (
                <line
                  x1={waveGeom.padL}
                  y1={waveGeom.zeroY}
                  x2={waveGeom.padL + waveGeom.pw}
                  y2={waveGeom.zeroY}
                  stroke="#4B687D"
                  strokeWidth="1"
                  strokeDasharray="2 4"
                  opacity="0.7"
                />
              )}

              {waveGeom.areaPath && (
                <path d={waveGeom.areaPath} fill={traceColor} opacity="0.075" />
              )}

              {waveGeom.mainPath && (
                <path
                  d={waveGeom.mainPath}
                  fill="none"
                  stroke={traceColor}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {waveGeom.refPath && (
                <path
                  d={waveGeom.refPath}
                  fill="none"
                  stroke="#F0B25A"
                  strokeWidth="1.6"
                  strokeDasharray="4 6"
                  opacity="0.92"
                />
              )}

              {/* Subtle publication peak callout when not actively scrubbing */}
              {!activePt && waveGeom.peak && (
                <g>
                  <circle cx={waveGeom.peak.x} cy={waveGeom.peak.y} r="3.5" fill="#0D141A" stroke={traceColor} strokeWidth="2" />
                  <line
                    x1={waveGeom.peak.x + 6}
                    y1={waveGeom.peak.y - 4}
                    x2={waveGeom.peak.x + 22}
                    y2={waveGeom.peak.y - 12}
                    stroke="#617D91"
                    strokeWidth="1"
                  />
                  <text
                    x={waveGeom.peak.x + 26}
                    y={waveGeom.peak.y - 9}
                    fontSize="10.5"
                    fill="#D5E3EC"
                    fontFamily="IBM Plex Mono, monospace"
                    fontWeight="500"
                  >
                    peak {waveGeom.peak.v.toFixed(2)} {series.y_unit} @ {waveGeom.peak.t} {series.x_unit}
                  </text>
                </g>
              )}

              {activePt && (
                <g>
                  <line
                    x1={activePt.x}
                    y1={waveGeom.padT}
                    x2={activePt.x}
                    y2={waveGeom.padT + waveGeom.ph}
                    stroke={traceColor}
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    opacity="0.8"
                  />
                  <circle cx={activePt.x} cy={activePt.y} r="4.5" fill="#0D141A" stroke={traceColor} strokeWidth="2" />
                </g>
              )}

              <text x={waveGeom.padL} y={waveGeom.h - 10} fontSize="11.5" fill="#B8CBD8" fontFamily="IBM Plex Mono, monospace">
                {series.x[0]} {series.x_unit}
              </text>
              <text x={waveGeom.padL + waveGeom.pw / 2} y={waveGeom.h - 10} textAnchor="middle" fontSize="11.5" fill="#B8CBD8" fontFamily="IBM Plex Mono, monospace">
                {series.x[Math.floor(series.x.length / 2)]} {series.x_unit}
              </text>
              <text x={waveGeom.padL + waveGeom.pw} y={waveGeom.h - 10} textAnchor="end" fontSize="11.5" fill="#B8CBD8" fontFamily="IBM Plex Mono, monospace">
                {series.x[series.x.length - 1]} {series.x_unit}
              </text>
            </svg>

            <div className="sig-wave-legend mono">
              <span><i style={{ background: traceColor }} /> Recorded ({primaryName})</span>
              {showRef && <span><i style={{ borderTop: '2px dashed #F0B25A', background: 'transparent' }} /> Direct LU (Δ=0)</span>}
              <span style={{ marginLeft: 'auto' }}>Hover or ←/→</span>
            </div>
          </div>
        </div>

        {/* Calm compositor progress bar for automatic phase cycle */}
        <div className="sig-progress-track" aria-hidden="true">
          {shouldAnimate && (
            <div key={`${stageIdx}-${cycleSeed}`} className="sig-progress-fill" />
          )}
        </div>

        {/* Clean orientation phase indicators — no player Play/Pause button */}
        <div className="sig-footer-bar">
          <div className="sig-phase-tabs" role="tablist" aria-label="Simulation pipeline phase">
            {STAGES.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                role="tab"
                aria-selected={stageIdx === idx}
                className={`sig-phase-tab${stageIdx === idx ? ' is-selected' : ''}`}
                onClick={() => selectStage(idx)}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
