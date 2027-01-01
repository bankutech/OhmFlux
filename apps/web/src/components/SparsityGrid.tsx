import type { SparsityPreview } from '../lib/api';

export function SparsityGrid({ sparsity, size = 148 }: { sparsity: SparsityPreview; size?: number }) {
  const bins = Math.max(1, sparsity.bins || 1);
  const cell = size / bins;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{
          background: '#10171C',
          border: '1px solid #293C49',
          borderRadius: 3,
          display: 'block',
        }}
        role="img"
        aria-label={`Sparse matrix pattern, ${sparsity.n} by ${sparsity.n}, ${sparsity.nnz} nonzeros`}
      >
        {/* Subtle diagonal guide */}
        <line x1={0} y1={0} x2={size} y2={size} stroke="#22323E" strokeWidth="1" />
        {sparsity.points.map((pt, idx) => (
          <rect
            key={idx}
            x={pt.c * cell + 0.5}
            y={pt.r * cell + 0.5}
            width={Math.max(2, cell - 1)}
            height={Math.max(2, cell - 1)}
            fill={pt.r === pt.c ? '#62EAD5' : '#A86039'}
            opacity={0.45 + 0.55 * Math.min(1, pt.w)}
          />
        ))}
      </svg>
      <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
        {sparsity.n}×{sparsity.n} · nnz={sparsity.nnz}
      </div>
    </div>
  );
}
