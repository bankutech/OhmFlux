import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { SeriesPayload } from '../lib/api';
import { computeSeriesBounds } from '../lib/format';
import { useMotionPreference } from '../hooks/useMotionPreference';

interface WaveformChartProps {
  series: SeriesPayload;
  height?: number;
  title?: string;
  subtitle?: string;
  autoPlay?: boolean;
  showReference?: boolean;
  allowChannelToggle?: boolean;
}

const CHANNEL_COLORS = ['#5CE5D0', '#84B4F5', '#D98B5F', '#EF7970'];
const CHANNEL_COLOR_MAP: Record<string, string> = {
  'V(out)': '#5CE5D0',
  'V(n1)': '#84B4F5',
  'V(in)': '#D98B5F',
};
const REF_COLOR = '#F0B25A';

export function WaveformChart({
  series,
  height = 300,
  title = 'Waveform trace',
  subtitle,
  autoPlay = false,
  showReference = true,
  allowChannelToggle = true,
}: WaveformChartProps) {
  const clipId = useId().replace(/:/g, '');
  const { motionEnabled } = useMotionPreference();
  const channelNames = Object.keys(series.channels ?? {});
  const defaultChannel = channelNames.find((k) => k.toLowerCase().includes('out')) ?? channelNames[0] ?? '';

  const [selectedChannels, setSelectedChannels] = useState<string[]>(() =>
    defaultChannel ? [defaultChannel] : [],
  );
  const [refVisible, setRefVisible] = useState(showReference);
  const [drawProgress, setDrawProgress] = useState(autoPlay && motionEnabled ? 0 : 1);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setSelectedChannels(defaultChannel ? [defaultChannel] : []);
  }, [defaultChannel]);

  useEffect(() => {
    if (!autoPlay || !motionEnabled) {
      setDrawProgress(1);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const duration = 850;
    const tick = (now: number) => {
      const p = Math.max(0, Math.min(1, (now - start) / duration));
      setDrawProgress(1 - Math.pow(1 - p, 3));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoPlay, motionEnabled, series]);

  const activeChannels = selectedChannels.length > 0 ? selectedChannels : defaultChannel ? [defaultChannel] : [];
  const primaryName = activeChannels[0] ?? '';
  const hasRef = Boolean(series.reference_channels && primaryName && series.reference_channels[primaryName]);
  const showRef = refVisible && hasRef;

  const width = 860;
  const padL = 56;
  const padR = 22;
  const padT = 22;
  const padB = 36;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const { minY, maxY, paths, refPath, xCoords } = useMemo(() => {
    const bounds = computeSeriesBounds(series, activeChannels, showRef);
    const n = Math.max(2, series.x.length);
    const toX = (i: number) => padL + (i / (n - 1)) * plotW;
    const toY = (v: number) => padT + (1 - (v - bounds.minY) / (bounds.maxY - bounds.minY)) * plotH;

    const computedPaths = activeChannels.map((ch) => {
      const vals = series.channels[ch] ?? [];
      const colorIdx = Math.max(0, channelNames.indexOf(ch));
      const color = CHANNEL_COLOR_MAP[ch] ?? CHANNEL_COLORS[colorIdx % CHANNEL_COLORS.length];
      const d = vals.map((v, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
      return { ch, d, vals, color };
    });

    const refArr = showRef && primaryName ? series.reference_channels?.[primaryName] ?? null : null;
    const dRef = refArr
      ? refArr.map((v, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ')
      : '';

    return {
      minY: bounds.minY,
      maxY: bounds.maxY,
      paths: computedPaths,
      refPath: dRef,
      xCoords: Array.from({ length: series.x.length }, (_, i) => toX(i)),
    };
  }, [series, activeChannels, showRef, primaryName, channelNames, plotW, plotH]);

  const handleScrub = (clientX: number) => {
    if (!svgRef.current || series.x.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * width;
    const frac = Math.max(0, Math.min(1, (relX - padL) / plotW));
    setHoverIdx(Math.round(frac * (series.x.length - 1)));
  };

  const handleKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (series.x.length === 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setHoverIdx((prev) => Math.min(series.x.length - 1, (prev ?? -1) + (e.shiftKey ? 10 : 1)));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setHoverIdx((prev) => Math.max(0, (prev ?? series.x.length) - (e.shiftKey ? 10 : 1)));
    } else if (e.key === 'Escape') {
      setHoverIdx(null);
    }
  };

  const toggleChannel = (ch: string) => {
    setSelectedChannels((prev) => {
      if (prev.includes(ch)) {
        return prev.length > 1 ? prev.filter((c) => c !== ch) : prev;
      }
      return [...prev, ch];
    });
  };

  const selectAllChannels = () => {
    setSelectedChannels(channelNames);
  };

  const clipW = Math.max(0, padL + plotW * drawProgress + 2);
  const activeXCoord = hoverIdx !== null ? xCoords[hoverIdx] : null;
  const activeTime = hoverIdx !== null ? series.x[hoverIdx] : null;
  const activePrimaryVal =
    hoverIdx !== null && primaryName ? series.channels[primaryName]?.[hoverIdx] ?? null : null;
  const activeRefVal =
    hoverIdx !== null && showRef && primaryName ? series.reference_channels?.[primaryName]?.[hoverIdx] ?? null : null;

  return (
    <div className="instrument-panel" style={{ padding: 18 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          flexWrap: 'wrap',
          gap: '8px 16px',
          marginBottom: 12,
        }}
      >
        <div>
          <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--instrument-ink)' }}>
            {title}
          </div>
          {subtitle && (
            <div style={{ fontSize: '0.78rem', color: 'var(--instrument-muted)', marginTop: 2 }}>
              {subtitle}
            </div>
          )}
        </div>
        <div className="mono" aria-live="polite" style={{ fontSize: '0.76rem', color: 'var(--teal)' }}>
          {hoverIdx !== null && activePrimaryVal !== null ? (
            <span>
              t={activeTime} {series.x_unit} · {primaryName}={activePrimaryVal.toFixed(4)} {series.y_unit}
              {activeRefVal !== null ? ` · Δ=${Math.abs(activePrimaryVal - activeRefVal).toExponential(1)}` : ''}
            </span>
          ) : (
            <span>{series.x.length} samples · {series.x[0]}–{series.x[series.x.length - 1]} {series.x_unit}</span>
          )}
        </div>
      </div>

      {allowChannelToggle && channelNames.length > 1 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 10 }}>
          {channelNames.map((ch, idx) => {
            const isOn = activeChannels.includes(ch);
            const color = CHANNEL_COLOR_MAP[ch] ?? CHANNEL_COLORS[idx % CHANNEL_COLORS.length];
            return (
              <button
                key={ch}
                type="button"
                aria-pressed={isOn}
                className={`sig-ch-btn${isOn ? ' is-active' : ''}`}
                onClick={() => toggleChannel(ch)}
              >
                <span className="sig-ch-swatch" style={{ background: color }} />
                {ch}
              </button>
            );
          })}
          {channelNames.length > 1 && (
            <button
              type="button"
              className="sig-ch-btn"
              onClick={selectAllChannels}
              aria-pressed={activeChannels.length === channelNames.length}
            >
              All channels
            </button>
          )}
          {hasRef && (
            <button
              type="button"
              aria-pressed={refVisible}
              className={`sig-ch-btn${refVisible ? ' is-active' : ''}`}
              onClick={() => setRefVisible((v) => !v)}
              style={{ marginLeft: 'auto' }}
            >
              <span className="sig-ch-swatch" style={{ borderTop: `2px dashed ${REF_COLOR}`, background: 'transparent' }} />
              LU ref
            </button>
          )}
        </div>
      )}

      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        tabIndex={0}
        style={{ width: '100%', height: 'auto', display: 'block', touchAction: 'pan-y', cursor: 'crosshair', outline: 'none' }}
        role="img"
        aria-label={`${title} showing ${activeChannels.join(', ')}. Hover, drag, or use left and right arrow keys to inspect samples.`}
        onPointerDown={(e) => handleScrub(e.clientX)}
        onPointerMove={(e) => handleScrub(e.clientX)}
        onPointerLeave={() => setHoverIdx(null)}
        onKeyDown={handleKeyDown}
      >
        <defs>
          <clipPath id={`wf-clip-${clipId}`}>
            <rect x="0" y="0" width={clipW} height={height} />
          </clipPath>
        </defs>

        {/* Unit caption */}
        <text x={padL - 8} y={12} textAnchor="end" fontSize="10.5" fill="#9EB5C4" fontFamily="IBM Plex Mono, monospace">
          {series.y_unit}
        </text>

        {/* Horizontal grid + clean human-readable Y ticks */}
        {(() => {
          const span = Math.max(1e-6, maxY - minY);
          const rawStep = span / 4;
          const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
          const norm = rawStep / mag;
          const step = norm <= 1 ? 1 * mag : norm <= 2 ? 2 * mag : norm <= 2.5 ? 2.5 * mag : norm <= 5 ? 5 * mag : 10 * mag;
          const startTick = Math.ceil(minY / step) * step;
          const ticks: number[] = [];
          for (let v = startTick; v <= maxY + step * 1e-6; v += step) {
            ticks.push(Number(v.toFixed(6)));
          }
          return ticks.map((val) => {
            const y = padT + (1 - (val - minY) / (maxY - minY)) * plotH;
            const label = Number.isInteger(val) ? String(val) : val.toFixed(1);
            return (
              <g key={val}>
                <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="#263B4B" strokeWidth="1" />
                <text x={padL - 10} y={y + 4} textAnchor="end" fontSize="11.5" fill="#B8CBD8" fontFamily="IBM Plex Mono, monospace">
                  {label}
                </text>
              </g>
            );
          });
        })()}

        {/* Vertical grid + X ticks */}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const x = padL + f * plotW;
          const idx = Math.round(f * Math.max(0, series.x.length - 1));
          const xRaw = series.x[idx] !== undefined ? String(series.x[idx]) : '';
          const xLabel = f === 0 || f === 1 ? `${xRaw} ${series.x_unit}` : xRaw;
          return (
            <g key={`x-${f}`}>
              <line x1={x} y1={padT} x2={x} y2={padT + plotH} stroke="#1F313E" strokeWidth="1" />
              <text x={x} y={height - 10} textAnchor="middle" fontSize="11.5" fill="#B8CBD8" fontFamily="IBM Plex Mono, monospace">
                {xLabel}
              </text>
            </g>
          );
        })}

        {/* Crisp axis border + 0V guide */}
        <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#365063" strokeWidth="1" />
        <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="#365063" strokeWidth="1" />
        {minY <= 0 && maxY >= 0 && (
          <line
            x1={padL}
            y1={padT + (1 - (0 - minY) / (maxY - minY)) * plotH}
            x2={padL + plotW}
            y2={padT + (1 - (0 - minY) / (maxY - minY)) * plotH}
            stroke="#507087"
            strokeWidth="1"
            strokeDasharray="3 4"
            opacity="0.7"
          />
        )}

        {/* Trace paths */}
        <g clipPath={`url(#wf-clip-${clipId})`}>
          {paths.map(({ ch, d, color }) => (
            <path
              key={ch}
              d={d}
              fill="none"
              stroke={color}
              strokeWidth={ch === primaryName ? 2.4 : 1.75}
              opacity={ch === primaryName ? 1 : 0.85}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {refPath && (
            <path
              d={refPath}
              fill="none"
              stroke={REF_COLOR}
              strokeWidth="1.5"
              strokeDasharray="3 7"
              opacity="0.92"
            />
          )}
        </g>

        {/* Crosshair + sample dots */}
        {hoverIdx !== null && activeXCoord !== null && (
          <g>
            <line
              x1={activeXCoord}
              y1={padT}
              x2={activeXCoord}
              y2={padT + plotH}
              stroke="#5CE5D0"
              strokeWidth="1"
              strokeDasharray="3 3"
              opacity="0.75"
            />
            {paths.map(({ ch, vals, color }) => {
              const v = vals[hoverIdx];
              if (v === undefined || !Number.isFinite(v)) return null;
              const y = padT + (1 - (v - minY) / (maxY - minY)) * plotH;
              return <circle key={`pt-${ch}`} cx={activeXCoord} cy={y} r="4.5" fill="#0D141A" stroke={color} strokeWidth="2" />;
            })}
          </g>
        )}
      </svg>

      <div className="mono" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', marginTop: 12, fontSize: '0.78rem', color: '#B4C7D4' }}>
        {hoverIdx !== null ? (
          paths.map(({ ch, vals, color }) => (
            <span key={`rd-${ch}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--instrument-ink)' }}>
              <span style={{ width: 10, height: 2, background: color, display: 'inline-block' }} />
              {ch}: {vals[hoverIdx]?.toFixed(4)} {series.y_unit}
            </span>
          ))
        ) : (
          <span>
            {series.x_label} ({series.x_unit}) vs voltage ({series.y_unit})
          </span>
        )}
        <span style={{ marginLeft: 'auto', color: 'var(--instrument-muted)' }}>Hover, touch, or ←/→ keys</span>
      </div>
    </div>
  );
}
