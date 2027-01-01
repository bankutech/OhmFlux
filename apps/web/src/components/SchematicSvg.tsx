import type { CircuitAST } from '../lib/api';

/** Clean deterministic schematic preview SVG derived directly from canonical circuit AST. */
export function SchematicSvg({ ast, height = 220 }: { ast: CircuitAST; height?: number }) {
  const comps = ast.components.slice(0, 12);
  const cols = Math.min(4, Math.max(1, comps.length));
  const width = 560;
  const colW = (width - 80) / cols;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{
        width: '100%',
        height: 'auto',
        background: '#FBF9F4',
        border: '1px solid #CFD5DC',
        borderRadius: 3,
        display: 'block',
      }}
      role="img"
      aria-label={`Circuit schematic overview for ${ast.title} with ${ast.components.length} components`}
    >
      {/* Engineering blueprint grid */}
      <defs>
        <pattern id="schem-grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(27,54,101,0.06)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={width} height={height} fill="url(#schem-grid)" />

      {/* Top rail & bottom ground bus */}
      <line x1="36" y1="68" x2={width - 36} y2="68" stroke="#1B3665" strokeWidth="1.6" />
      <line x1="36" y1="168" x2={width - 36} y2="168" stroke="#1B3665" strokeWidth="1.6" />

      {/* Ground symbol */}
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
        const color = isSource ? '#A86039' : '#1B3665';

        return (
          <g key={c.id}>
            <line x1={cx} y1="68" x2={cx} y2={yMid - 18} stroke={color} strokeWidth="1.5" />
            <line x1={cx} y1={yMid + 18} x2={cx} y2="168" stroke={color} strokeWidth="1.5" />

            {c.kind === 'R' && (
              <rect x={cx - 10} y={yMid - 18} width="20" height="36" fill="#FBF9F4" stroke={color} strokeWidth="1.8" rx="1" />
            )}
            {c.kind === 'C' && (
              <g>
                <rect x={cx - 12} y={yMid - 6} width="24" height="12" fill="#FBF9F4" />
                <line x1={cx - 14} y1={yMid - 5} x2={cx + 14} y2={yMid - 5} stroke={color} strokeWidth="2.2" />
                <line x1={cx - 14} y1={yMid + 5} x2={cx + 14} y2={yMid + 5} stroke={color} strokeWidth="2.2" />
              </g>
            )}
            {c.kind === 'L' && (
              <g>
                <rect x={cx - 10} y={yMid - 18} width="20" height="36" fill="#FBF9F4" />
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
                <circle cx={cx} cy={yMid} r="16" fill="#FBF9F4" stroke={color} strokeWidth="1.8" />
                <text x={cx} y={yMid + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill={color} fontFamily="monospace">
                  {c.kind}
                </text>
              </g>
            )}

            <circle cx={cx} cy="68" r="2.8" fill={color} />
            <circle cx={cx} cy="168" r="2.8" fill="#1B3665" />
            <text x={cx} y={yTop - 10 > 24 ? yTop - 10 : 32} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1B3665" fontFamily="monospace">
              {c.id}
            </text>
            <text x={cx} y={yMid + 32} textAnchor="middle" fontSize="9.5" fill="#4B5D6C" fontFamily="monospace">
              {c.node_pos}→{c.node_neg}
            </text>
          </g>
        );
      })}

      {ast.components.length > 12 && (
        <text x={width - 14} y={height - 10} textAnchor="end" fontSize="10" fill="#4B5D6C" fontFamily="monospace">
          +{ast.components.length - 12} more elements
        </text>
      )}
    </svg>
  );
}
