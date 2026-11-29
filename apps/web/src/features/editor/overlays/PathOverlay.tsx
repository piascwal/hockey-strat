import { memo } from 'react';
import {
  samplePath,
  pointAtDistance,
  tangentAtDistance,
  rightOf,
  type CompiledStep,
  type ScenarioTimeline,
  type Vec2,
  type Frame,
} from '@hockey-strat/engine';
import { PlayerToken, Puck } from '../../board/FrameLayer';
import { TEAM_COLORS } from '../../board/colors';
import type { Selection } from '../store';
import { IconSvg } from '../../../shared/ui/Icon';

/**
 * Notation classique des schémas de hockey :
 *  — trait plein    : patinage
 *  ∿ trait ondulé   : avec le palet (petits ou grands dribbles)
 *  - - pointillés   : passe
 *  ═ double trait   : tir
 */
export const PathOverlay = memo(function PathOverlay({
  timeline,
  stepIndex,
  endFrame,
  selection,
}: {
  timeline: ScenarioTimeline;
  stepIndex: number;
  endFrame: Frame;
  selection?: Selection | null;
}) {
  const step = timeline.steps[stepIndex];
  if (!step) return null;
  const byId = new Map(timeline.scenario.players.map((p) => [p.id, p]));
  const carriers = carriersOf(step);
  return (
    <g pointerEvents="none">
      {[...step.moves.entries()].map(([id, m]) => {
        const player = byId.get(id);
        if (!player) return null;
        const start = step.start.positions[id]!;
        const color = TEAM_COLORS[player.team].dark;
        const points = m.path.points;
        const withPuck = carriers.has(id);
        const selected = selection?.kind === 'player' && selection.id === id;
        return (
          <g key={id}>
            {selected && (
              <path
                d={polyline(points)}
                fill="none"
                stroke="#ff8a1f"
                strokeWidth={0.9}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.35}
              />
            )}
            <PlayerToken
              ghost
              entry={player}
              frame={{
                pos: start,
                facing: step.start.facings[id] ?? 0,
                stick: { hand: start, blade: start },
              }}
            />
            <path
              d={
                withPuck
                  ? wavyPath(
                      points,
                      m.style === 'wide' ? 0.45 : m.style === 'small' ? 0.22 : 0.08,
                      m.style === 'wide' ? 2.2 : 1.1,
                    )
                  : polyline(points)
              }
              fill="none"
              stroke={color}
              strokeWidth={0.16}
              strokeDasharray={m.backwards ? '0.15 0.25' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.85}
            />
            <Arrowhead points={points} color={color} />
          </g>
        );
      })}
      {[...step.protect].map((id) => {
        const pf = endFrame.players[id];
        if (!pf) return null;
        return (
          <g key={`protect-${id}`} transform={`translate(${pf.pos.x} ${pf.pos.y - 1.9})`}>
            <circle r={0.75} fill="#fff" stroke="#1fa35b" strokeWidth={0.12} />
            <IconSvg name="shield" x={-0.5} y={-0.5} size={1} color="#1fa35b" />
          </g>
        );
      })}
      <PuckActionPath step={step} endFrame={endFrame} selected={selection?.kind === 'puck'} />
    </g>
  );
});

function carriersOf(step: CompiledStep): Set<string> {
  const s = new Set<string>();
  if (step.start.carrier) s.add(step.start.carrier);
  return s;
}

function PuckActionPath({
  step,
  endFrame,
  selected,
}: {
  step: CompiledStep;
  endFrame: Frame;
  selected?: boolean;
}) {
  const a = step.puck;
  if (a.type === 'none') return null;
  const color = '#10233d';
  let to: Vec2 | null = null;
  if ((a.type === 'pass' || a.type === 'take') && a.to)
    to = endFrame.players[a.to]?.stick.blade ?? null;
  if (a.type === 'shot') to = a.target;
  if (a.type === 'loose' && a.path) {
    const pts = a.path.points;
    return (
      <g>
        {selected && <Halo points={pts} />}
        <path
          d={polyline(pts)}
          fill="none"
          stroke={color}
          strokeWidth={0.12}
          strokeDasharray="0.1 0.3"
          strokeLinecap="round"
        />
        <Arrowhead points={pts} color={color} />
        <Puck pos={a.origin} ghost />
      </g>
    );
  }
  if (!to) return null;
  const pts = [a.origin, to];
  if (a.type === 'shot') {
    const n = rightOf(normalizeVec({ x: to.x - a.origin.x, y: to.y - a.origin.y }));
    const off = (k: number) => pts.map((p) => ({ x: p.x + n.x * k, y: p.y + n.y * k }));
    return (
      <g>
        {selected && <Halo points={pts} />}
        <path d={polyline(off(0.14))} stroke={color} strokeWidth={0.1} fill="none" />
        <path d={polyline(off(-0.14))} stroke={color} strokeWidth={0.1} fill="none" />
        <Arrowhead points={pts} color={color} size={0.7} />
        <Puck pos={a.origin} ghost />
      </g>
    );
  }
  return (
    <g>
      {selected && <Halo points={pts} />}
      <path
        d={polyline(pts)}
        stroke={color}
        strokeWidth={0.13}
        strokeDasharray="0.5 0.3"
        fill="none"
      />
      <Arrowhead points={pts} color={color} />
      <Puck pos={a.origin} ghost />
    </g>
  );
}

function Halo({ points }: { points: readonly Vec2[] }) {
  return (
    <path
      d={polyline(points)}
      fill="none"
      stroke="#ff8a1f"
      strokeWidth={0.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={0.35}
    />
  );
}

function normalizeVec(v: Vec2): Vec2 {
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
}

export function polyline(points: readonly Vec2[]): string {
  return points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join('');
}

/** Ligne ondulée le long d'une trajectoire (symbole « avec le palet »). */
export function wavyPath(points: readonly Vec2[], amplitude: number, wavelength: number): string {
  const path = samplePath(points, false);
  if (path.length < 0.1) return polyline(points);
  const out: Vec2[] = [];
  const stepLen = 0.12;
  const endTaper = Math.min(1, path.length / 3);
  for (let s = 0; s <= path.length; s += stepLen) {
    const p = pointAtDistance(path, s);
    const n = rightOf(tangentAtDistance(path, s, 0.2));
    const taper = Math.min(1, s / endTaper, (path.length - s) / endTaper);
    const k = Math.sin((s / wavelength) * Math.PI * 2) * amplitude * Math.max(0, taper);
    out.push({ x: p.x + n.x * k, y: p.y + n.y * k });
  }
  out.push(points[points.length - 1]!);
  return polyline(out);
}

export function Arrowhead({
  points,
  color,
  size = 0.6,
}: {
  points: readonly Vec2[];
  color: string;
  size?: number;
}) {
  const n = points.length;
  if (n < 2) return null;
  const end = points[n - 1]!;
  let prev = points[n - 2]!;
  for (let i = n - 2; i >= 0; i--) {
    prev = points[i]!;
    if (Math.hypot(end.x - prev.x, end.y - prev.y) > 0.4) break;
  }
  const a = Math.atan2(end.y - prev.y, end.x - prev.x);
  const p1 = { x: end.x - Math.cos(a - 0.45) * size, y: end.y - Math.sin(a - 0.45) * size };
  const p2 = { x: end.x - Math.cos(a + 0.45) * size, y: end.y - Math.sin(a + 0.45) * size };
  return (
    <path
      d={`M${p1.x} ${p1.y} L${end.x} ${end.y} L${p2.x} ${p2.y}`}
      fill="none"
      stroke={color}
      strokeWidth={0.16}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}
