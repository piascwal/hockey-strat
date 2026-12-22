import { memo } from 'react';
import type { Marking, SurfaceSpec } from '@hockey-strat/engine';

/** Dessin de la patinoire à partir de sa description (données du moteur). */
export const RinkLayer = memo(function RinkLayer({ surface }: { surface: SurfaceSpec }) {
  const { length: L, width: W, cornerRadius: r } = surface;
  return (
    <g pointerEvents="none">
      {/* La bande : ombre, plastique blanc, puis le bas de bande jaune. */}
      <rect x={-0.8} y={-0.8} width={L + 1.6} height={W + 1.6} rx={r + 0.8} fill="#0A1230" />
      <rect x={-0.65} y={-0.65} width={L + 1.3} height={W + 1.3} rx={r + 0.65} fill="#FBFAF4" />
      <rect x={-0.25} y={-0.25} width={L + 0.5} height={W + 0.5} rx={r + 0.25} fill="#FF4014" />
      <rect x={0} y={0} width={L} height={W} rx={r} fill={surface.iceColor} />
      {surface.markings.map((m, i) => (
        <MarkingShape key={i} m={m} />
      ))}
      {surface.goals.map((g, i) => {
        const half = g.mouthWidth / 2;
        const x = Math.min(g.center.x, g.center.x + g.depth);
        return (
          <g key={i}>
            <rect
              x={x}
              y={g.center.y - half}
              width={Math.abs(g.depth)}
              height={g.mouthWidth}
              fill="url(#net)"
              stroke="#C8102E"
              strokeWidth={0.12}
              rx={0.2}
            />
          </g>
        );
      })}
      <defs>
        <pattern id="net" width={0.3} height={0.3} patternUnits="userSpaceOnUse">
          <rect width={0.3} height={0.3} fill="#fff" />
          <path d="M0 0 L0.3 0.3 M0.3 0 L0 0.3" stroke="#bbb" strokeWidth={0.03} />
        </pattern>
      </defs>
    </g>
  );
});

function MarkingShape({ m }: { m: Marking }) {
  switch (m.kind) {
    case 'line':
      return (
        <line
          x1={m.from.x}
          y1={m.from.y}
          x2={m.to.x}
          y2={m.to.y}
          stroke={m.color}
          strokeWidth={m.width}
          strokeDasharray={m.dashed ? '0.6 0.4' : undefined}
        />
      );
    case 'circle':
      return (
        <circle
          cx={m.center.x}
          cy={m.center.y}
          r={m.r}
          stroke={m.color}
          strokeWidth={m.width}
          fill={m.fill ?? 'none'}
        />
      );
    case 'dot':
      return <circle cx={m.center.x} cy={m.center.y} r={m.r} fill={m.color} />;
    case 'arc': {
      const sx = m.center.x + Math.cos(m.start) * m.r;
      const sy = m.center.y + Math.sin(m.start) * m.r;
      const ex = m.center.x + Math.cos(m.end) * m.r;
      const ey = m.center.y + Math.sin(m.end) * m.r;
      const large = Math.abs(m.end - m.start) > Math.PI ? 1 : 0;
      const d = `M${m.center.x} ${m.center.y} L${sx} ${sy} A${m.r} ${m.r} 0 ${large} 1 ${ex} ${ey} Z`;
      return <path d={d} fill={m.fill ?? 'none'} stroke={m.color} strokeWidth={m.width} />;
    }
  }
}
