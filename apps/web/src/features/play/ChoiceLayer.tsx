import type { Frame, PlayChoice, Vec2 } from '@hockey-strat/engine';
import { useBoard } from '../board/BoardContext';
import { IconSvg, resolveIcon } from '../../shared/ui/Icon';

const BUBBLE_PX = 26;
const DISTANCE_PX = 96;
const MIN_GAP = (58 * Math.PI) / 180;

/**
 * Répartit les directions en éventail : chaque bulle part dans la direction de son
 * action, et deux directions trop proches sont écartées.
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

/** Coupe une étiquette longue en deux lignes à peu près égales. */
export function wrapLabel(label: string, max = 16): string[] {
  if (label.length <= max) return [label];
  const words = label.split(' ');
  let best = [label];
  let bestLen = label.length;
  for (let i = 1; i < words.length; i++) {
    const rows = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const len = Math.max(rows[0]!.length, rows[1]!.length);
    if (len < bestLen) [best, bestLen] = [rows, len];
  }
  return best;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BubbleLayoutInput {
  /** Joueur qui décide (coordonnées de vue). */
  from: Vec2;
  /** Directions souhaitées (radians, coordonnées de vue). */
  angles: readonly number[];
  /** Largeur de chaque bulle + étiquette. */
  widths: readonly number[];
  /** Hauteur bulle + étiquette, rayon de la bulle, distance au joueur. */
  height: number;
  radius: number;
  distance: number;
  /** Zone où tout doit rester visible. */
  bounds: Box;
  /** Pions à ne pas recouvrir (centre + rayon, coordonnées de vue). */
  obstacles: readonly { c: Vec2; r: number }[];
  padding: number;
}

/**
 * Place les bulles (et leur étiquette dessous) sans qu'elles se chevauchent ni ne cachent
 * les joueurs, en restant dans la zone visible. Retourne le centre de chaque bulle.
 */
export function layoutBubbles(input: BubbleLayoutInput): Vec2[] {
  const { from, widths, height, radius: r, distance, bounds, obstacles, padding } = input;
  const spread = layoutChoices(input.angles);
  const centers = spread.map((a) => ({
    x: from.x + Math.cos(a) * distance,
    y: from.y + Math.sin(a) * distance,
  }));
  const boxOf = (i: number): Box => {
    const c = centers[i]!;
    const w = widths[i]!;
    return { x: c.x - w / 2, y: c.y - r, w, h: height };
  };
  const shift = (i: number, dx: number, dy: number) => {
    const c = centers[i]!;
    centers[i] = { x: c.x + dx, y: c.y + dy };
  };
  for (let iter = 0; iter < 80; iter++) {
    let moved = false;
    // Bulles entre elles.
    for (let i = 0; i < centers.length; i++) {
      for (let j = i + 1; j < centers.length; j++) {
        const a = boxOf(i);
        const b = boxOf(j);
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + padding;
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + padding;
        if (ox > 0 && oy > 0) {
          moved = true;
          if (ox < oy) {
            const s = a.x + a.w / 2 < b.x + b.w / 2 ? -1 : 1;
            shift(i, (s * ox) / 2, 0);
            shift(j, (-s * ox) / 2, 0);
          } else {
            const s = a.y + a.h / 2 < b.y + b.h / 2 ? -1 : 1;
            shift(i, 0, (s * oy) / 2);
            shift(j, 0, (-s * oy) / 2);
          }
        }
      }
    }
    // Pions à ne pas cacher.
    for (let i = 0; i < centers.length; i++) {
      for (const o of obstacles) {
        const b = boxOf(i);
        const nx = Math.max(b.x, Math.min(o.c.x, b.x + b.w));
        const ny = Math.max(b.y, Math.min(o.c.y, b.y + b.h));
        const d = Math.hypot(o.c.x - nx, o.c.y - ny);
        if (d < o.r) {
          moved = true;
          const bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
          let vx = bc.x - o.c.x;
          let vy = bc.y - o.c.y;
          const l = Math.hypot(vx, vy) || 1;
          vx /= l;
          vy /= l;
          const push = Math.min(o.r - d + padding, o.r) * 0.6;
          shift(i, vx * push, vy * push);
        }
      }
    }
    // Rester dans la zone visible.
    for (let i = 0; i < centers.length; i++) {
      const b = boxOf(i);
      let dx = 0;
      let dy = 0;
      if (b.x < bounds.x) dx = bounds.x - b.x;
      else if (b.x + b.w > bounds.x + bounds.w) dx = bounds.x + bounds.w - (b.x + b.w);
      if (b.y < bounds.y) dy = bounds.y - b.y;
      else if (b.y + b.h > bounds.y + bounds.h) dy = bounds.y + bounds.h - (b.y + b.h);
      if (dx || dy) shift(i, dx, dy);
    }
    if (!moved) break;
  }
  return centers;
}

/**
 * Bulles de choix dessinées sur le terrain, reliées au joueur qui décide.
 * Taille fixe à l'écran ; placées pour ne recouvrir ni les autres bulles ni les joueurs.
 */
export function ChoiceLayer({
  choices,
  from,
  frame,
  onChoose,
}: {
  choices: readonly PlayChoice[];
  from: Vec2;
  frame: Frame;
  onChoose(c: PlayChoice): void;
}) {
  const { portrait, pxPerMeter, visible, surfaceLength: L } = useBoard();
  const px = (n: number) => n / pxPerMeter;
  const r = px(BUBBLE_PX);
  const font = px(12.5);
  const gap = px(4);
  const lineH = font * 1.25;
  const lines = choices.map((c) => wrapLabel(c.label));
  const labelH = Math.max(...lines.map((l) => l.length)) * lineH + px(8);

  // Monde ↔ vue (en portrait, le terrain est pivoté : vue = (y, L - x)).
  const toView = (p: Vec2): Vec2 => (portrait ? { x: p.y, y: L - p.x } : p);
  const toWorld = (v: Vec2): Vec2 => (portrait ? { x: L - v.y, y: v.x } : v);

  const fromV = toView(from);
  const angles = choices.map((c) => {
    const t = toView(c.at);
    return Math.atan2(t.y - fromV.y, t.x - fromV.x);
  });
  const widths = choices.map((_, i) =>
    Math.max(2 * r, Math.max(...lines[i]!.map((l) => l.length)) * font * 0.62 + px(18)),
  );
  const margin = px(8);
  const top = portrait ? 0 : px(52);
  const centers = layoutBubbles({
    from: fromV,
    angles,
    widths,
    height: 2 * r + gap + labelH,
    radius: r,
    distance: px(DISTANCE_PX),
    bounds: {
      x: visible.x + margin,
      // En paysage, la question est posée en haut du terrain.
      y: visible.y + margin + top,
      w: visible.w - 2 * margin,
      // Le bas est pris par le choix de vue.
      h: visible.h - 2 * margin - top - px(50),
    },
    obstacles: Object.values(frame.players).map((p) => ({
      c: toView(p.pos),
      r:
        Math.max(1.2, px(18)) + (Math.hypot(p.pos.x - from.x, p.pos.y - from.y) < 0.1 ? px(10) : 0),
    })),
    padding: px(6),
  });

  const placed = choices.map((c, i) => ({
    c,
    pos: toWorld(centers[i]!),
    labelW: widths[i]!,
    lines: lines[i]!,
  }));

  return (
    <g className="choice-layer">
      {placed.map(({ c, pos }) => (
        <line
          key={`l-${c.id}`}
          x1={from.x}
          y1={from.y}
          x2={pos.x}
          y2={pos.y}
          stroke="#0B1027"
          strokeOpacity={0.55}
          strokeWidth={px(3)}
          strokeDasharray={`${px(7)} ${px(5)}`}
          strokeLinecap="round"
          pointerEvents="none"
        />
      ))}
      {placed.map(({ c, pos, labelW, lines: rows }) => (
        // Étiquettes sous les bulles : elles ne captent pas le toucher.
        <g
          key={`label-${c.id}`}
          transform={`translate(${pos.x} ${pos.y}) rotate(${portrait ? 90 : 0})`}
          pointerEvents="none"
        >
          <rect
            x={-labelW / 2}
            y={r + gap}
            width={labelW}
            height={rows.length * lineH + px(8)}
            fill="#FBFAF4"
            stroke="#0B1027"
            strokeOpacity={0.35}
            strokeWidth={px(1)}
          />
          {rows.map((row, k) => (
            <text
              key={k}
              y={r + gap + px(4) + (k + 0.5) * lineH}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={font}
              fontWeight={700}
              fill="#0B1027"
              style={{ fontFamily: 'var(--font-body)' }}
            >
              {row}
            </text>
          ))}
        </g>
      ))}
      {placed.map(({ c, pos }, i) => {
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
            <circle r={r} cy={px(4)} fill="#000" />
            <circle r={r} fill="#0B1027" />
            <circle r={r * 0.84} fill="none" stroke="var(--tape)" strokeWidth={px(3)} />
            {icon && (
              <IconSvg name={icon} x={-r * 0.62} y={-r * 0.62} size={r * 1.24} color="#FBFAF4" />
            )}
          </g>
        );
      })}
    </g>
  );
}
