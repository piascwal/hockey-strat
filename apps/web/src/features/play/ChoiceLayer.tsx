import type { PlayChoice, SurfaceSpec, Vec2 } from '@hockey-strat/engine';
import { useBoard } from '../board/BoardContext';
import { IconSvg, resolveIcon } from '../../shared/ui/Icon';

const BUBBLE_PX = 24;
const DISTANCE_PX = 92;
const MIN_GAP = (58 * Math.PI) / 180;

/**
 * Répartit les bulles en éventail autour du joueur : chacune dans la direction de son
 * action (vers le partenaire, vers la bande, vers le but…), à distance fixe à l'écran,
 * et suffisamment écartées pour ne pas se chevaucher.
 */
export function layoutChoices(angles: readonly number[], minGap = MIN_GAP): number[] {
  const order = angles.map((a, i) => ({ a, i })).sort((p, q) => p.a - q.a);
  const out = order.map((o) => o.a);
  for (let pass = 0; pass < 20; pass++) {
    let moved = false;
    for (let k = 0; k < out.length; k++) {
      const next = (k + 1) % out.length;
      if (next === k) break;
      let gap = out[next]! - out[k]!;
      if (next === 0) gap += Math.PI * 2;
      if (gap < minGap) {
        const push = (minGap - gap) / 2;
        out[k] = out[k]! - push;
        out[next] = out[next]! + push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  const result: number[] = [];
  order.forEach((o, k) => (result[o.i] = out[k]!));
  return result;
}

/**
 * Bulles de choix dessinées sur le terrain, reliées au joueur qui décide.
 * Leur taille est fixe à l'écran : faciles à toucher, même dézoomé.
 */
export function ChoiceLayer({
  choices,
  from,
  surface,
  onChoose,
}: {
  choices: readonly PlayChoice[];
  from: Vec2;
  surface: SurfaceSpec;
  onChoose(c: PlayChoice): void;
}) {
  const { portrait, pxPerMeter } = useBoard();
  const px = (n: number) => n / pxPerMeter;
  const r = px(BUBBLE_PX);
  const font = px(12.5);

  // Directions à l'écran (en portrait le terrain est pivoté : écran = (y, -x)).
  const toScreen = (d: Vec2): Vec2 => (portrait ? { x: d.y, y: -d.x } : d);
  const toWorld = (d: Vec2): Vec2 => (portrait ? { x: -d.y, y: d.x } : d);
  const angles = choices.map((c) => {
    const s = toScreen({ x: c.at.x - from.x, y: c.at.y - from.y });
    return Math.atan2(s.y, s.x);
  });
  const spread = layoutChoices(angles);
  const margin = r * 1.8;

  const placed = choices.map((c, i) => {
    const a = spread[i]!;
    const screenDir = { x: Math.cos(a), y: Math.sin(a) };
    const w = toWorld(screenDir);
    const pos = {
      x: Math.min(surface.length - margin, Math.max(margin, from.x + w.x * px(DISTANCE_PX))),
      y: Math.min(surface.width - margin, Math.max(margin, from.y + w.y * px(DISTANCE_PX))),
    };
    return { c, pos, screenDir };
  });

  return (
    <g className="choice-layer">
      {placed.map(({ c, pos }) => (
        <line
          key={`l-${c.id}`}
          x1={from.x}
          y1={from.y}
          x2={pos.x}
          y2={pos.y}
          stroke="#ff8a1f"
          strokeWidth={px(3)}
          strokeDasharray={`${px(7)} ${px(5)}`}
          strokeLinecap="round"
          pointerEvents="none"
        />
      ))}
      {placed.map(({ c, pos, screenDir }) => {
        // Étiquettes d'abord (dessous) : elles ne captent pas le toucher.
        const labelW = c.label.length * font * 0.56 + px(14);
        const labelH = font * 1.7;
        // Étiquette du côté opposé au joueur, pour ne pas recouvrir les autres bulles.
        const side = r + px(4) + labelW / 2;
        let lx = screenDir.x > 0.35 ? side : screenDir.x < -0.35 ? -side : 0;
        // Position de la bulle à l'écran (en mètres) : on garde l'étiquette dans le terrain.
        const sx = portrait ? pos.y : pos.x;
        const maxX = portrait ? surface.width : surface.length;
        let below = false;
        if (sx + lx + labelW / 2 > maxX || sx + lx - labelW / 2 < 0) {
          // Pas la place sur le côté : étiquette sous la bulle, décalée pour rester visible.
          below = true;
          lx = Math.max(labelW / 2 - sx, Math.min(maxX - sx - labelW / 2, 0));
        }
        const ly =
          !below && lx !== 0
            ? 0
            : screenDir.y >= 0 || below
              ? r + px(4) + labelH / 2
              : -(r + px(4) + labelH / 2);
        return (
          <g
            key={`label-${c.id}`}
            className="choice-label"
            transform={`translate(${pos.x} ${pos.y}) rotate(${portrait ? 90 : 0})`}
            pointerEvents="none"
          >
            <rect
              x={lx - labelW / 2}
              y={ly - labelH / 2}
              width={labelW}
              height={labelH}
              rx={font * 0.5}
              fill="#0f2744"
              opacity={0.92}
            />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={font}
              fontWeight={800}
              fill="#fff"
              style={{ fontFamily: 'system-ui, sans-serif' }}
            >
              {c.label}
            </text>
          </g>
        );
      })}
      {placed.map(({ c, pos }, i) => {
        // Bulles ensuite (dessus) : seules zones à toucher.
        const icon = resolveIcon(c.icon);
        return (
          <g
            key={c.id}
            className="choice-bubble"
            style={{ animationDelay: `${i * 80}ms` }}
            transform={`translate(${pos.x} ${pos.y}) rotate(${portrait ? 90 : 0})`}
            onClick={(e) => {
              e.stopPropagation();
              onChoose(c);
            }}
            onPointerDown={(e) => e.stopPropagation()}
            role="button"
            aria-label={c.label}
          >
            <circle r={r * 1.15} fill="transparent" />
            <circle r={r} fill="#fff" stroke="#ff8a1f" strokeWidth={px(3)} />
            {icon && (
              <IconSvg name={icon} x={-r * 0.62} y={-r * 0.62} size={r * 1.24} color="#10233d" />
            )}
          </g>
        );
      })}
    </g>
  );
}
