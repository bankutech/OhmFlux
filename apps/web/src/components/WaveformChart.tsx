import { useEffect, useMemo, useRef, useState } from 'react';
import type { SeriesPayload } from '../lib/api';

interface WaveformChartProps {
  series: SeriesPayload;
  height?: number;
  title?: string;
  subtitle?: string;
  autoPlay?: boolean;
  showReference?: boolean;
}

const COLORS = ['#62EAD5', '#F3B766', '#98C4FF', '#EF7970'];

export function WaveformChart({
  series,
  height = 280,
  title = 'Waveform Trace',
  subtitle,
  autoPlay = false,
  showReference = true,
}: WaveformChartProps) {
  const channelNames = Object.keys(series.channels ?? {});
  const primaryName = channelNames.find((k) => k.toLowerCase().includes('out')) ?? channelNames[0] ?? '';
  const primaryValues = primaryName ? series.channels[primaryName] ?? [] : [];
  const refValues =
    showReference && primaryName && series.reference_channels?.[primaryName]
      ? series.reference_channels[primaryName]
      : null;

  const [drawProgress, setDrawProgress] = useState(autoPlay ? 0 : 1);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!autoPlay) {
      setDrawProgress(1);
      return;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDrawProgress(1);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const duration = 950;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      // smooth ease-out cubic
      setDrawProgress(1 - Math.pow(1 - p, 3));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoPlay, series]);

  const width = 620;
  const padL = 52;
  const padR = 20;
  const padT = 20;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const { minY, maxY, mainPath, refPath, points } = useMemo(() => {
    const all = [...primaryValues, ...(refValues ?? [])].filter((v) => Number.isFinite(v));
    if (all.length === 0) {
      return { minY: 0, maxY: 1, mainPath: '', refPath: '', points: [] as { x: number; y: number }[] };
    }
    let lo = Math.min(...all);
    let hi = Math.max(...all);
    if (Math.abs(hi - lo) < 1e-9) {
      lo -= 1;
      hi += 1;
    } else {
      const margin = (hi - lo) * 0.1;
      lo -= margin;
      hi += margin;
    }
    const n = Math.max(2, primaryValues.length);
    const pts = primaryValues.map((v, i) => ({
      x: padL + (i / (n - 1)) * plotW,
      y: padT + (1 - (v - lo) / (hi - lo)) * plotH,
    }));
    const dMain = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const dRef = refValues
      ? refValues
          .map((v, i) => {
            const x = padL + (i / (n - 1)) * plotW;
            const y = padT + (1 - (v - lo) / (hi - lo)) * plotH;
            return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : '';
    return { minY: lo, maxY: hi, mainPath: dMain, refPath: dRef, points: pts };
  }, [primaryValues, refValues, plotW, plotH]);

  const handleMove = (clientX: number) => {
    if (!svgRef.current || points.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * width;
    const frac = Math.max(0, Math.min(1, (relX - padL) / plotW));
    setHoverIdx(Math.round(frac * (points.length - 1)));
  };

  const clipW = padL + plotW * drawProgress + 2;
  const activePt = hoverIdx !== null ? points[hoverIdx] : null;
  const activeX = hoverIdx !== null ? series.x[hoverIdx] : null;
  const activeVal = hoverIdx !== null ? primaryValues[hoverIdx] : null;
  const activeRef = hoverIdx !== null && refValues ? refValues[hoverIdx] : null;

  return (
    <div className="instrument-panel" style={{ padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 10 }}>
        <div>
          <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--instrument-muted)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
            {title}
          </div>
          {subtitle && (
            <div style={{ fontSize: '0.82rem', color: 'var(--instrument-ink)', opacity: 0.85 }}>{subtitle}</div>
          )}
        </div>
        <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--teal)' }}>
          {activePt && activeVal !== null ? (
            <span>
              {activeX} {series.x_unit} · {activeVal.toFixed(4)} {series.y_unit}
              {activeRef !== null ? ` · Δ=${Math.abs(activeVal - activeRef).toExponential(1)}` : ''}
            </span>
          ) : (
            <span>{primaryName || 'No channel'}</span>
          )}
        </div>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block', touchAction: 'none', cursor: 'crosshair' }}
        role="img"
        aria-label={`${title} showing ${primaryName}`}
        onPointerMove={(e) => handleMove(e.clientX)}
        onPointerLeave={() => setHoverIdx(null)}
      >
        <defs>
          <clipPath id="ohmflux-wave-clip">
            <rect x="0" y="0" width={clipW} height={height} />
          </clipPath>
        </defs>

        {/* Grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = padT + f * plotH;
          const label = (maxY - f * (maxY - minY)).toFixed(2);
          return (
            <g key={f}>
              <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="#233340" strokeWidth="1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#8ea3b0" fontFamily="monospace">
                {label}
              </text>
            </g>
          );
        })}

        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const x = padL + f * plotW;
          const idx = Math.round(f * Math.max(0, series.x.length - 1));
          const xLabel = series.x[idx] !== undefined ? String(series.x[idx]) : '';
          return (
            <g key={`x-${f}`}>
              <line x1={x} y1={padT} x2={x} y2={padT + plotH} stroke="#1d2b36" strokeWidth="1" />
              <text x={x} y={height - 10} textAnchor="middle" fontSize="10" fill="#8ea3b0" fontFamily="monospace">
                {xLabel}
              </text>
            </g>
          );
        })}

        <g clipPath="url(#ohmflux-wave-clip)">
          {refPath && (
            <path d={refPath} fill="none" stroke={COLORS[1]} strokeWidth="2.2" strokeDasharray="5 4" opacity="0.9" />
          )}
          {mainPath && (
            <path d={mainPath} fill="none" stroke={COLORS[0]} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          )}
        </g>

        {activePt && (
          <g>
            <line x1={activePt.x} y1={padT} x2={activePt.x} y2={padT + plotH} stroke="#62EAD5" strokeWidth="1" strokeDasharray="3 3" opacity="0.7" />
            <circle cx={activePt.x} cy={activePt.y} r="4.5" fill="#10171C" stroke="#62EAD5" strokeWidth="2" />
          </g>
        )}
      </svg>

      <div className="mono" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 10, fontSize: '0.73rem', color: 'var(--instrument-muted)' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 12, height: 2, background: COLORS[0], display: 'inline-block' }} />
          Computed ({primaryName})
        </span>
        {refValues && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 12, height: 2, borderTop: `2px dashed ${COLORS[1]}`, display: 'inline-block' }} />
            Direct LU Reference
          </span>
        )}
        <span style={{ marginLeft: 'auto' }}>
          {series.x_label} ({series.x_unit}) · Hover to inspect
        </span>
      </div>
    </div>
  );
}
