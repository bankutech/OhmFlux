import type { CircuitAST } from '../lib/api';
import { formatComponentValue } from '../lib/format';

/** Authentic textbook-grade schematic SVG derived directly from canonical circuit AST. */
export function SchematicSvg({ ast, height = 220 }: { ast: CircuitAST; height?: number }) {
  const byId = new Map(ast.components.map((c) => [c.id, c]));
  const v1 = byId.get('V1');
  const r1 = byId.get('R1');
  const l1 = byId.get('L1');
  const c1 = byId.get('C1');

  const isSeriesRlc =
    ast.components.length === 4 &&
    v1?.kind === 'V' &&
    r1?.kind === 'R' &&
    l1?.kind === 'L' &&
    c1?.kind === 'C' &&
    r1.node_pos === v1.node_pos &&
    l1.node_pos === r1.node_neg &&
    c1.node_pos === l1.node_neg &&
    c1.node_neg === ast.ground_node;

  const width = 560;

  if (isSeriesRlc && v1 && r1 && l1 && c1) {
    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{
          width: '100%',
          height: 'auto',
          background: '#FAF8F2',
          border: '1px solid #D2CCC0',
          borderRadius: 3,
          display: 'block',
        }}
        role="img"
        aria-label={`Series RLC schematic: V1 ${formatComponentValue(v1.value, v1.unit)} step, R1 ${formatComponentValue(r1.value, r1.unit)}, L1 ${formatComponentValue(l1.value, l1.unit)}, C1 ${formatComponentValue(c1.value, c1.unit)}`}
      >
        <defs>
          <pattern id="schem-grid-rlc" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(27,54,101,0.055)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={width} height={height} fill="url(#schem-grid-rlc)" />

        {/* Closed series loop rails */}
        <path
          d="M 88 164 L 88 64 L 472 64 L 472 164 Z"
          fill="none"
          stroke="#1B3665"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />

        {/* V1 step voltage source */}
        <g transform="translate(88, 114)">
          <circle r="20" fill="#FAF8F2" stroke="#9E5730" strokeWidth="2" />
          <path d="M -8 5 L -2 5 L -2 -5 L 8 -5" fill="none" stroke="#9E5730" strokeWidth="1.8" strokeLinecap="round" />
          <text x="-30" y="-4" textAnchor="end" fontSize="11.5" fontWeight="700" fill="#7D4120" fontFamily="IBM Plex Mono, monospace">
            {v1.id}
          </text>
          <text x="-30" y="11" textAnchor="end" fontSize="10" fill="#465766" fontFamily="IBM Plex Mono, monospace">
            {formatComponentValue(v1.value, v1.unit)} step
          </text>
        </g>

        {/* R1 resistor */}
        <g transform="translate(212, 64)">
          <rect x="-32" y="-10" width="64" height="20" fill="#FAF8F2" stroke="#1B3665" strokeWidth="1.9" rx="1.5" />
          <text x="0" y="-20" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#1B3665" fontFamily="IBM Plex Mono, monospace">
            {r1.id} · {formatComponentValue(r1.value, r1.unit)}
          </text>
        </g>

        {/* L1 inductor */}
        <g transform="translate(362, 64)">
          <rect x="-38" y="-12" width="76" height="24" fill="#FAF8F2" />
          <path
            d="M -36 0 c 0 -15 18 -15 18 0 c 0 -15 18 -15 18 0 c 0 -15 18 -15 18 0 c 0 -15 18 -15 18 0"
            fill="none"
            stroke="#1B3665"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <text x="0" y="-20" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#1B3665" fontFamily="IBM Plex Mono, monospace">
            {l1.id} · {formatComponentValue(l1.value, l1.unit)}
          </text>
        </g>

        {/* C1 capacitor */}
        <g transform="translate(472, 114)">
          <rect x="-22" y="-8" width="44" height="16" fill="#FAF8F2" />
          <line x1="-22" y1="-6" x2="22" y2="-6" stroke="#1B3665" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="-22" y1="6" x2="22" y2="6" stroke="#1B3665" strokeWidth="2.4" strokeLinecap="round" />
          <text x="30" y="-2" textAnchor="start" fontSize="11.5" fontWeight="700" fill="#1B3665" fontFamily="IBM Plex Mono, monospace">
            {c1.id}
          </text>
          <text x="30" y="13" textAnchor="start" fontSize="10" fill="#465766" fontFamily="IBM Plex Mono, monospace">
            {formatComponentValue(c1.value, c1.unit)}
          </text>
        </g>

        {/* Explicit nodes */}
        {[
          { x: 88, y: 64, label: 'in', dx: 0, dy: -13, anchor: 'middle' as const },
          { x: 288, y: 64, label: 'n1', dx: 0, dy: 21, anchor: 'middle' as const },
          { x: 472, y: 64, label: 'out', dx: 0, dy: -13, anchor: 'middle' as const },
        ].map((node) => (
          <g key={node.label}>
            <circle cx={node.x} cy={node.y} r="4" fill="#FAF8F2" stroke="#9E5730" strokeWidth="2" />
            <text
              x={node.x + node.dx}
              y={node.y + node.dy}
              textAnchor={node.anchor}
              fontSize="10.5"
              fontWeight="600"
              fill="#7D4120"
              fontFamily="IBM Plex Mono, monospace"
            >
              {node.label}
            </text>
          </g>
        ))}

        {/* Ground reference symbol */}
        <g transform="translate(280, 164)">
          <circle cx="0" cy="0" r="3" fill="#1B3665" />
          <line x1="0" y1="0" x2="0" y2="12" stroke="#1B3665" strokeWidth="1.8" />
          <line x1="-14" y1="12" x2="14" y2="12" stroke="#1B3665" strokeWidth="1.8" />
          <line x1="-9" y1="17" x2="9" y2="17" stroke="#1B3665" strokeWidth="1.5" />
          <line x1="-4" y1="22" x2="4" y2="22" stroke="#1B3665" strokeWidth="1.3" />
          <text x="20" y="15" fontSize="9.5" fill="#465766" fontFamily="IBM Plex Mono, monospace">
            GND (0)
          </text>
        </g>

        {/* Subtle current direction arrow */}
        <g transform="translate(148, 64)">
          <path d="M -6 -4 L 2 0 L -6 4" fill="none" stroke="#9E5730" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* Canonical equation annotation */}
        <text x="24" y={height - 14} fontSize="9.5" fill="#465766" fontFamily="IBM Plex Mono, monospace">
          KVL: L·di/dt + R·i + (1/C)∫i dt = V1(t)
        </text>
        <text x={width - 24} y={height - 14} textAnchor="end" fontSize="9.5" fill="#465766" fontFamily="IBM Plex Mono, monospace">
          {ast.nodes.length} nodes · 5 MNA unknowns
        </text>
      </svg>
    );
  }

  // Fallback deterministic AST layout for arbitrary passive circuits
  const comps = ast.components.slice(0, 12);
  const cols = Math.min(4, Math.max(1, comps.length));
  const colW = (width - 80) / cols;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{
        width: '100%',
        height: 'auto',
        background: '#FAF8F2',
        border: '1px solid #D2CCC0',
        borderRadius: 3,
        display: 'block',
      }}
      role="img"
      aria-label={`Circuit schematic overview for ${ast.title} with ${ast.components.length} components`}
    >
      <defs>
        <pattern id="schem-grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(27,54,101,0.055)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={width} height={height} fill="url(#schem-grid)" />

      <line x1="36" y1="68" x2={width - 36} y2="68" stroke="#1B3665" strokeWidth="1.6" />
      <line x1="36" y1="168" x2={width - 36} y2="168" stroke="#1B3665" strokeWidth="1.6" />

      <g transform={`translate(${width / 2}, 168)`}>
        <line x1="0" y1="0" x2="0" y2="12" stroke="#1B3665" strokeWidth="1.6" />
        <line x1="-12" y1="12" x2="12" y2="12" stroke="#1B3665" strokeWidth="1.6" />
        <line x1="-7" y1="17" x2="7" y2="17" stroke="#1B3665" strokeWidth="1.4" />
        <line x1="-3" y1="22" x2="3" y2="22" stroke="#1B3665" strokeWidth="1.2" />
      </g>

      {comps.map((c, idx) => {
        const col = idx % cols;
        const rowOffset = Math.floor(idx / cols) * 14;
        const cx = 40 + col * colW + colW / 2;
        const yTop = 68 + rowOffset;
        const yMid = 118;
        const isSource = c.kind === 'V' || c.kind === 'I';
        const color = isSource ? '#9E5730' : '#1B3665';

        return (
          <g key={c.id}>
            <line x1={cx} y1="68" x2={cx} y2={yMid - 18} stroke={color} strokeWidth="1.5" />
            <line x1={cx} y1={yMid + 18} x2={cx} y2="168" stroke={color} strokeWidth="1.5" />

            {c.kind === 'R' && (
              <rect x={cx - 10} y={yMid - 18} width="20" height="36" fill="#FAF8F2" stroke={color} strokeWidth="1.8" rx="1" />
            )}
            {c.kind === 'C' && (
              <g>
                <rect x={cx - 12} y={yMid - 6} width="24" height="12" fill="#FAF8F2" />
                <line x1={cx - 14} y1={yMid - 5} x2={cx + 14} y2={yMid - 5} stroke={color} strokeWidth="2.2" />
                <line x1={cx - 14} y1={yMid + 5} x2={cx + 14} y2={yMid + 5} stroke={color} strokeWidth="2.2" />
              </g>
            )}
            {c.kind === 'L' && (
              <g>
                <rect x={cx - 10} y={yMid - 18} width="20" height="36" fill="#FAF8F2" />
                <path
                  d={`M ${cx} ${yMid - 18} c 10 0 10 9 0 9 c 10 0 10 9 0 9 c 10 0 10 9 0 9 c 10 0 10 9 0 9`}
                  fill="none"
                  stroke={color}
                  strokeWidth="1.8"
                />
              </g>
            )}
            {isSource && (
              <g>
                <circle cx={cx} cy={yMid} r="16" fill="#FAF8F2" stroke={color} strokeWidth="1.8" />
                <text x={cx} y={yMid + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill={color} fontFamily="IBM Plex Mono, monospace">
                  {c.kind}
                </text>
              </g>
            )}

            <circle cx={cx} cy="68" r="2.8" fill={color} />
            <circle cx={cx} cy="168" r="2.8" fill="#1B3665" />
            <text x={cx} y={yTop - 10 > 24 ? yTop - 10 : 32} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1B3665" fontFamily="IBM Plex Mono, monospace">
              {c.id}
            </text>
            <text x={cx} y={yMid + 32} textAnchor="middle" fontSize="9.5" fill="#465766" fontFamily="IBM Plex Mono, monospace">
              {c.node_pos}→{c.node_neg}
            </text>
          </g>
        );
      })}

      {ast.components.length > 12 && (
        <text x={width - 14} y={height - 10} textAnchor="end" fontSize="10" fill="#465766" fontFamily="IBM Plex Mono, monospace">
          +{ast.components.length - 12} more elements
        </text>
      )}
    </svg>
  );
}
