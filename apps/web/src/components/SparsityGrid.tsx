import { useState } from 'react';
import type { SparsityPreview } from '../lib/api';

interface SparsityGridProps {
  sparsity: SparsityPreview;
  size?: number;
  interactive?: boolean;
}

export function SparsityGrid({ sparsity, size = 180, interactive = true }: SparsityGridProps) {
  const bins = Math.max(1, sparsity.bins || 1);
  const pad = interactive ? 20 : 0;
  const plotSize = size - pad;
  const cell = plotSize / bins;
  const [active, setActive] = useState<{ r: number; c: number; w: number } | null>(null);

  const showIndices = bins <= 8;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          style={{
            background: '#0D141A',
            border: '1px solid #273A48',
            borderRadius: 4,
            display: 'block',
            flexShrink: 0,
            maxWidth: '100%',
            height: 'auto',
          }}
          role="img"
          aria-label={`Sparse matrix pattern, ${sparsity.n} by ${sparsity.n}, ${sparsity.nnz} nonzeros`}
          onPointerLeave={() => setActive(null)}
        >
          {/* Row/column index ticks for compact systems */}
          {interactive && showIndices && Array.from({ length: bins }, (_, i) => (
            <g key={`idx-${i}`}>
              <text
                x={pad + i * cell + cell / 2}
                y={13}
                textAnchor="middle"
                fontSize="10.5"
                fill={active?.c === i ? '#5CE5D0' : '#A8BDCC'}
                fontFamily="IBM Plex Mono, monospace"
              >
                {i}
              </text>
              <text
                x={9}
                y={pad + i * cell + cell / 2 + 3.5}
                textAnchor="middle"
                fontSize="10.5"
                fill={active?.r === i ? '#5CE5D0' : '#A8BDCC'}
                fontFamily="IBM Plex Mono, monospace"
              >
                {i}
              </text>
            </g>
          ))}

          {/* Matrix cell grid */}
          {showIndices && Array.from({ length: bins * bins }, (_, idx) => {
            const r = Math.floor(idx / bins);
            const c = idx % bins;
            return (
              <rect
                key={`bg-${idx}`}
                x={pad + c * cell + 1}
                y={pad + r * cell + 1}
                width={Math.max(1, cell - 2)}
                height={Math.max(1, cell - 2)}
                fill="#142029"
                opacity="0.55"
                rx="1.5"
              />
            );
          })}

          {/* Diagonal guide */}
          <line x1={pad} y1={pad} x2={size} y2={size} stroke="#283C4B" strokeWidth="1" />

          {/* Nonzero entries */}
          {sparsity.points.map((pt, idx) => {
            const isDiag = pt.r === pt.c;
            const isActive = active?.r === pt.r && active?.c === pt.c;
            const fill = isDiag ? '#5CE5D0' : '#D98B5F';
            const baseOpacity = 0.52 + 0.48 * Math.min(1, Math.pow(pt.w, 0.35));
            return (
              <rect
                key={idx}
                x={pad + pt.c * cell + 2}
                y={pad + pt.r * cell + 2}
                width={Math.max(3, cell - 4)}
                height={Math.max(3, cell - 4)}
                rx="2"
                fill={fill}
                opacity={active ? (isActive ? 1 : 0.38) : baseOpacity}
                stroke={isActive ? '#EAF1F3' : 'none'}
                strokeWidth={isActive ? 1.5 : 0}
                tabIndex={interactive ? 0 : undefined}
                aria-label={interactive ? `Matrix entry row ${pt.r} column ${pt.c}, ${isDiag ? 'diagonal' : 'coupling'}, normalized weight ${pt.w}` : undefined}
                style={{ cursor: interactive ? 'pointer' : 'default', transition: 'opacity 140ms ease' }}
                onPointerEnter={() => interactive && setActive(pt)}
                onFocus={() => interactive && setActive(pt)}
                onBlur={() => interactive && setActive(null)}
              />
            );
          })}
        </svg>

        {interactive && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 136, flex: 1 }}>
            <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', lineHeight: 1.6 }}>
              <div><strong style={{ color: 'var(--cobalt)' }}>{sparsity.n}×{sparsity.n}</strong> sparse CSC</div>
              <div><strong style={{ color: 'var(--cobalt)' }}>{sparsity.nnz}</strong> nonzeros ({((sparsity.nnz / (sparsity.n * sparsity.n)) * 100).toFixed(0)}% fill)</div>
            </div>

            <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', lineHeight: 1.75 }}>
              <div><span style={{ color: '#0F6B63', marginRight: 6 }}>■</span>Diagonal</div>
              <div><span style={{ color: '#9E5730', marginRight: 6 }}>■</span>Coupling</div>
            </div>

            <div
              className="mono"
              aria-live="polite"
              style={{
                fontSize: '0.74rem',
                paddingTop: 8,
                borderTop: '1px solid var(--border)',
                color: active ? 'var(--cobalt)' : 'var(--ink-muted)',
                minHeight: 42,
              }}
            >
              {active ? (
                <>
                  <div>A[{active.r}, {active.c}] · {active.r === active.c ? 'diagonal' : 'off-diagonal'}</div>
                  <div>rel weight = {active.w < 0.001 ? active.w.toExponential(1) : active.w.toFixed(4)}</div>
                </>
              ) : (
                <div>Hover or focus a cell to inspect its structural entry.</div>
              )}
            </div>
          </div>
        )}
      </div>

      {!interactive && (
        <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
          {sparsity.n}×{sparsity.n} · nnz={sparsity.nnz}
        </div>
      )}
    </div>
  );
}
