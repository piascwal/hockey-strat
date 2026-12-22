import type { Frame, PlayChoice, RosterEntry, SurfaceSpec, Vec2 } from '@hockey-strat/engine';

/**
 * Le moment du choix en 3D : la caméra prend de la hauteur et chaque choix est posé sur la glace,
 * là où il mène. Ici, seulement des calculs (sans three.js) : où mène chaque choix, d'où regarder
 * pour tout voir, où poser les palets à toucher sans cacher un joueur.
 */

/** Ce que fait le choix : je patine, le palet part, ou je reste sur place. */
export type AimKind = 'skate' | 'puck' | 'stay';

export interface ChoiceAim {
  readonly id: string;
  readonly kind: AimKind;
  readonly from: Vec2;
  readonly to: Vec2;
  /** Joueur visé (passe) : le repère l'entoure. */
  readonly targetId?: string;
}

const PUCK_ICONS = new Set(['pass', 'shot', 'goalie']);
const STAY_ICONS = new Set(['wait', 'stop']);
/** Distance maximale entre le point écrit dans l'action et le joueur visé. */
const SNAP = 5;

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Où mène chaque choix. On montre l'intention (« passe au 7 »), jamais ce qui va se passer. */
export function aimChoices(
  choices: readonly PlayChoice[],
  frame: Frame,
  roster: readonly RosterEntry[],
  focusId: string | undefined,
  goal: Vec2,
): ChoiceAim[] {
  const me = (focusId && frame.players[focusId]?.pos) || frame.puck?.pos;
  if (!me) return [];
  const team = roster.find((r) => r.id === focusId)?.team ?? 'home';
  const nearest = (p: Vec2, goalie: boolean) => {
    let best: { id: string; pos: Vec2 } | undefined;
    for (const r of roster) {
      const pos = frame.players[r.id]?.pos;
      if (!pos || r.id === focusId || r.team !== team) continue;
      if ((r.role === 'goalie') !== goalie || dist(pos, p) > SNAP) continue;
      if (!best || dist(pos, p) < dist(best.pos, p)) best = { id: r.id, pos };
    }
    return best;
  };
  return choices.map((c) => {
    const icon = c.icon ?? '';
    if (STAY_ICONS.has(icon)) return { id: c.id, kind: 'stay', from: me, to: me };
    if (!PUCK_ICONS.has(icon)) return { id: c.id, kind: 'skate', from: me, to: c.at };
    const from = frame.puck?.pos ?? me;
    // Un tir vise la cage ; un dégagement (même icône) garde son point.
    if (icon === 'shot')
      return { id: c.id, kind: 'puck', from, to: /\btir/i.test(c.label) ? goal : c.at };
    const mate = nearest(c.at, icon === 'goalie');
    return { id: c.id, kind: 'puck', from, to: mate?.pos ?? c.at, targetId: mate?.id };
  });
}

/** Ce qu'il faut voir pour décider : moi, le palet, les arrivées, et les joueurs proches. */
export function pointsToSee(
  aims: readonly ChoiceAim[],
  frame: Frame,
  roster: readonly RosterEntry[],
  me: Vec2,
): Vec2[] {
  const near = roster.flatMap((r) => {
    const pos = frame.players[r.id]?.pos;
    return pos && dist(pos, me) < (r.role === 'goalie' ? 9 : 14) ? [pos] : [];
  });
  return [me, ...(frame.puck ? [frame.puck.pos] : []), ...aims.map((a) => a.to), ...near];
}

/* ---------------------------------------------------------------- caméra */

export interface P3 {
  x: number;
  y: number;
  z: number;
}

/** Bords de l'écran à laisser libres (px). */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface FitInput {
  points: readonly Vec2[];
  /** Direction du regard au sol (radians). */
  angle: number;
  /** Champ vertical (radians) et taille de l'écran (px). */
  vfov: number;
  size: { w: number; h: number };
  insets: Insets;
  surface: Pick<SurfaceSpec, 'length' | 'width'>;
}

const HEAD = 1.7;
/** Hauteur minimale de la caméra pendant un choix (m). */
const MIN_HEIGHT = 7.5;
const PITCHES = [46, 52, 58, 64, 70, 76].map((d) => (d * Math.PI) / 180);

/** De combien la caméra peut tourner autour du jeu pour mieux le cadrer (degrés). */
const TURNS = [0, 10, 20, 30, 40, 50, 60, 70].flatMap((d) => (d ? [d, -d] : [0]));

const inside = ({ pos }: { pos: P3 }, s: FitInput['surface']) =>
  pos.x > 0 && pos.z > 0 && pos.x < s.length && pos.z < s.width;

/**
 * Caméra en hauteur, la plus proche possible, d'où tous les points tiennent dans l'écran.
 * On reste incliné tant que la caméra est au-dessus de la glace ; près d'une bande, on regarde
 * plus à la verticale plutôt que de passer dans les gradins.
 */
export function fitFromAbove(input: FitInput): { pos: P3; look: P3 } {
  let last: { pos: P3; look: P3 } | undefined;
  for (const pitch of PITCHES) {
    last = fitAt(input, pitch);
    if (inside(last, input.surface)) break;
  }
  return last!;
}

/**
 * Direction d'où l'on voit la situation de plus près. On part du regard du joueur : tourner autour
 * du jeu n'est permis que si cela rapproche nettement la caméra, pour ne pas perdre l'enfant.
 */
export function bestAngle(input: FitInput): number {
  let best = { angle: input.angle, cost: Infinity };
  for (const turn of TURNS) {
    const angle = input.angle + (turn * Math.PI) / 180;
    const cam = fitFromAbove({ ...input, angle });
    const away = inside(cam, input.surface) ? 1 : 1.3;
    const cost = cam.pos.y * away * (1 + Math.abs(turn) / 140);
    if (cost < best.cost) best = { angle, cost };
  }
  return best.angle;
}

function fitAt({ points, angle, vfov, size, insets }: FitInput, pitch: number) {
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  // Axes de la caméra : droite, haut, devant.
  const R = { x: -sa, y: 0, z: ca };
  const U = { x: ca * sp, y: cp, z: sa * sp };
  const F = { x: ca * cp, y: -sp, z: sa * cp };
  const tv = Math.tan(vfov / 2);
  const th = (tv * size.w) / size.h;
  const lim = {
    l: -th * (1 - (2 * insets.left) / size.w),
    r: th * (1 - (2 * insets.right) / size.w),
    b: -tv * (1 - (2 * insets.bottom) / size.h),
    t: tv * (1 - (2 * insets.top) / size.h),
  };
  // Chaque point donne une limite de chaque côté ; la distance juste suffisante en découle.
  const e = { l: Infinity, r: -Infinity, b: Infinity, t: -Infinity };
  for (const p of points)
    for (const h of [0, HEAD]) {
      const u = p.x * R.x + p.y * R.z;
      const v = p.x * U.x + h * U.y + p.y * U.z;
      const d = p.x * F.x + h * F.y + p.y * F.z;
      e.l = Math.min(e.l, u - lim.l * d);
      e.r = Math.max(e.r, u - lim.r * d);
      e.b = Math.min(e.b, v - lim.b * d);
      e.t = Math.max(e.t, v - lim.t * d);
    }
  const d = Math.min((e.l - e.r) / (lim.r - lim.l), (e.b - e.t) / (lim.t - lim.b));
  const u = (e.l + lim.l * d + e.r + lim.r * d) / 2;
  const v = (e.b + lim.b * d + e.t + lim.t * d) / 2;
  const eye = {
    x: u * R.x + v * U.x + d * F.x,
    y: v * U.y + d * F.y,
    z: u * R.z + v * U.z + d * F.z,
  };
  // Point regardé : là où l'axe de la caméra touche la glace.
  const k = eye.y / sp;
  const look = { x: eye.x + F.x * k, y: 0, z: eye.z + F.z * k };
  // Action très resserrée : on garde un peu de glace autour.
  const up = Math.max(1, MIN_HEIGHT / eye.y);
  const pos = {
    x: look.x + (eye.x - look.x) * up,
    y: eye.y * up,
    z: look.z + (eye.z - look.z) * up,
  };
  return { pos, look };
}

/* ---------------------------------------------------------------- palets à toucher */

export interface Rect {
  /** Centre et taille (px). */
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Pose les palets à toucher au plus près de leur arrivée (`want`), sans qu'ils se touchent ni ne
 * cachent un joueur, dans la zone libre de l'écran. Retourne leurs centres.
 */
export function placePucks(
  want: readonly { x: number; y: number }[],
  sizes: readonly { w: number; h: number }[],
  obstacles: readonly Rect[],
  size: { w: number; h: number },
  insets: Insets,
): { x: number; y: number }[] {
  const out: Rect[] = [];
  want.forEach((p, i) => {
    const { w, h } = sizes[i]!;
    const x0 = insets.left + w / 2;
    const x1 = size.w - insets.right - w / 2;
    const y0 = insets.top + h / 2;
    const y1 = size.h - insets.bottom - h / 2;
    // On cherche en spirale autour de l'arrivée la première place libre (sinon la moins gênante).
    let best = { x: p.x, y: p.y, cost: Infinity };
    for (let ring = 0; ring <= 24 && best.cost > 0; ring++) {
      const n = ring === 0 ? 1 : 16;
      for (let k = 0; k < n; k++) {
        // En partant du haut : au-dessus d'un joueur, le palet reste le plus lisible.
        const a = -Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * ((2 * Math.PI) / n);
        const x = Math.max(x0, Math.min(x1, p.x + Math.cos(a) * ring * 8));
        const y = Math.max(y0, Math.min(y1, p.y + Math.sin(a) * ring * 8));
        let cost = 0;
        for (const o of out) cost += 4 * overlap({ x, y, w, h }, o);
        for (const o of obstacles) cost += overlap({ x, y, w, h }, o);
        if (cost < best.cost) best = { x, y, cost };
        if (cost === 0) break;
      }
    }
    out.push({ x: best.x, y: best.y, w, h });
  });
  return out.map(({ x, y }) => ({ x, y }));
}

/** Pose le nom du choix touché : dessous, dessus ou à côté, là où il cache le moins de monde. */
export function placeName(
  puck: { x: number; y: number },
  puckSize: number,
  { w, h }: { w: number; h: number },
  obstacles: readonly Rect[],
  size: { w: number; h: number },
  insets: Insets,
): { x: number; y: number } {
  const dx = (puckSize + w) / 2 + 2;
  const dy = (puckSize + h) / 2 + 2;
  const self = { x: puck.x, y: puck.y, w: puckSize, h: puckSize };
  let best = { x: puck.x, y: puck.y + dy, cost: Infinity };
  for (const [ox, oy] of [
    [0, dy],
    [0, -dy],
    [dx, 0],
    [-dx, 0],
  ] as const) {
    const x = Math.max(insets.left + w / 2, Math.min(size.w - insets.right - w / 2, puck.x + ox));
    const y = Math.max(insets.top + h / 2, Math.min(size.h - insets.bottom - h / 2, puck.y + oy));
    const cost = [self, ...obstacles].reduce((c, o) => c + overlap({ x, y, w, h }, o), 0);
    if (cost < best.cost) best = { x, y, cost };
  }
  return { x: best.x, y: best.y };
}

/** Surface commune (px²) de deux rectangles. */
export function overlap(a: Rect, b: Rect): number {
  const ox = (a.w + b.w) / 2 - Math.abs(a.x - b.x);
  const oy = (a.h + b.h) / 2 - Math.abs(a.y - b.y);
  return ox > 0 && oy > 0 ? ox * oy : 0;
}
