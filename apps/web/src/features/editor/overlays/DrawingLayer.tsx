import { memo } from 'react';
import type { Drawing, Marker, Vec2 } from '@hockey-strat/engine';
import { Arrowhead, polyline } from './PathOverlay';
import { catmullRom } from '@hockey-strat/engine';

/** Dessins à main levée (stylo) visibles pour l'étape courante. */
export const DrawingLayer = memo(function DrawingLayer({
  drawings,
  stepId,
  live,
}: {
  drawings: readonly Drawing[];
  /** Étape affichée (null = départ). */
  stepId: string | null;
  live?: { points: readonly Vec2[]; color: string; arrow: boolean } | null;
}) {
  const visible = drawings.filter((d) => d.stepId === null || d.stepId === stepId);
  return (
    <g pointerEvents="none">
      {visible.map((d) => (
        <Stroke key={d.id} points={d.points} color={d.color} width={d.width} arrow={!!d.arrow} />
      ))}
      {live && live.points.length > 1 && (
        <Stroke points={live.points} color={live.color} width={0.22} arrow={live.arrow} />
      )}
    </g>
  );
});

function Stroke({
  points,
  color,
  width,
  arrow,
}: {
  points: readonly Vec2[];
  color: string;
  width: number;
  arrow: boolean;
}) {
  const smooth = points.length > 2 ? catmullRom(points, 6) : points;
  return (
    <g>
      <path
        d={polyline(smooth)}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {arrow && <Arrowhead points={smooth} color={color} size={0.8} />}
    </g>
  );
}

export function MarkersLayer({ markers }: { markers: readonly Marker[] }) {
  return (
    <g pointerEvents="none">
      {markers.map((m) => (
        <g key={m.id} transform={`translate(${m.pos.x} ${m.pos.y})`}>
          <path
            d="M0 -0.6 L0.5 0.45 L-0.5 0.45 Z"
            fill="#ff8a1f"
            stroke="#b35a00"
            strokeWidth={0.06}
          />
          <rect x={-0.6} y={0.4} width={1.2} height={0.18} rx={0.05} fill="#b35a00" />
        </g>
      ))}
    </g>
  );
}
