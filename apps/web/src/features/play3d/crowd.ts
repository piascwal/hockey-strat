import type { Frame, TeamSide, Vec2 } from '@hockey-strat/engine';

/**
 * Les « autres » joueurs de la glace (prototype) : ils ne décident rien, mais ils sont là,
 * comme en vrai, et entrent parfois dans le champ de vision de l'enfant.
 *
 * Pour rester simple et rejouable (revoir, recommencer), leur position ne dépend que
 * du temps : ils suivent le palet avec un retard et un décalage, dans un couloir.
 */
export interface Extra {
  readonly id: string;
  readonly team: TeamSide;
  readonly label: string;
  readonly goalie?: boolean;
  /** Retard (s) sur le palet. */
  readonly lag: number;
  /** Décalage au palet au début puis à la fin de l'action (il gagne ou perd du terrain). */
  readonly from: Vec2;
  readonly to: Vec2;
  /** Couloir où il reste (x min / max, y min / max). */
  readonly box: { x0: number; x1: number; y0: number; y1: number };
}

export interface ExtraFrame {
  readonly id: string;
  readonly team: TeamSide;
  readonly label: string;
  readonly goalie: boolean;
  readonly pos: Vec2;
  readonly facing: number;
  readonly moving: boolean;
}

/** 2 contre 1 : tout le monde est sur la glace (5 + gardien de chaque côté). */
export const TWO_ON_ONE_EXTRAS: readonly Extra[] = [
  // Nos joueurs : un attaquant qui suit, les deux défenseurs qui montent jusqu'à la ligne bleue.
  {
    id: 'x-h9',
    team: 'home',
    label: '9',
    lag: 1,
    from: { x: -9, y: 4 },
    to: { x: -12, y: 2 },
    box: { x0: 4, x1: 44, y0: 3, y1: 27 },
  },
  {
    id: 'x-h2',
    team: 'home',
    label: '2',
    lag: 2,
    from: { x: -18, y: -6 },
    to: { x: -20, y: -4 },
    box: { x0: 4, x1: 38, y0: 3, y1: 27 },
  },
  {
    id: 'x-h3',
    team: 'home',
    label: '3',
    lag: 2,
    from: { x: -18, y: 6 },
    to: { x: -20, y: 4 },
    box: { x0: 4, x1: 38, y0: 3, y1: 27 },
  },
  {
    id: 'x-hg',
    team: 'home',
    label: 'G',
    goalie: true,
    lag: 0,
    from: { x: 0, y: 0 },
    to: { x: 0, y: 0 },
    box: { x0: 5.2, x1: 5.2, y0: 15, y1: 15 },
  },
  // Adversaires : un attaquant qui revient vite côté opposé (il arrive trop tard),
  // deux autres qui traînent derrière.
  {
    id: 'x-a5',
    team: 'away',
    label: '5',
    lag: 0,
    from: { x: -9, y: -12 },
    to: { x: -3, y: -8 },
    box: { x0: 4, x1: 50, y0: 3, y1: 27 },
  },
  {
    id: 'x-a8',
    team: 'away',
    label: '8',
    lag: 1.5,
    from: { x: -12, y: 2 },
    to: { x: -15, y: 0 },
    box: { x0: 4, x1: 48, y0: 3, y1: 27 },
  },
  {
    id: 'x-a11',
    team: 'away',
    label: '11',
    lag: 2.5,
    from: { x: -16, y: 8 },
    to: { x: -18, y: 6 },
    box: { x0: 4, x1: 46, y0: 3, y1: 27 },
  },
];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Positions des figurants à l'instant t. `puckAt` donne la position du palet
 * (ou du joueur suivi) à n'importe quel instant de l'action.
 */
export function extrasAt(
  extras: readonly Extra[],
  t: number,
  duration: number,
  puckAt: (t: number) => Vec2,
): ExtraFrame[] {
  const k = duration > 0 ? clamp(t / duration, 0, 1) : 0;
  const posAt = (e: Extra, time: number, kk: number): Vec2 => {
    const p = puckAt(Math.max(0, time - e.lag));
    const ox = e.from.x + (e.to.x - e.from.x) * kk;
    const oy = e.from.y + (e.to.y - e.from.y) * kk;
    return { x: clamp(p.x + ox, e.box.x0, e.box.x1), y: clamp(p.y + oy, e.box.y0, e.box.y1) };
  };
  return extras.map((e) => {
    const pos = posAt(e, t, k);
    const before = posAt(e, t - 0.25, duration > 0 ? clamp((t - 0.25) / duration, 0, 1) : 0);
    const dx = pos.x - before.x;
    const dy = pos.y - before.y;
    const moving = Math.hypot(dx, dy) > 0.05;
    const facing = e.goalie
      ? e.team === 'home'
        ? 0
        : Math.PI
      : moving
        ? Math.atan2(dy, dx)
        : e.team === 'home'
          ? 0
          : Math.PI;
    return { id: e.id, team: e.team, label: e.label, goalie: !!e.goalie, pos, facing, moving };
  });
}

/** Position du palet à un instant (ou, à défaut, du premier joueur). */
export function puckPos(frame: Frame): Vec2 {
  return frame.puck?.pos ?? Object.values(frame.players)[0]?.pos ?? { x: 30, y: 15 };
}

/** Figurants par action (les autres actions n'ont que leurs joueurs). */
export const EXTRAS_BY_TREE: Readonly<Record<string, readonly Extra[]>> = {
  'play-2c1': TWO_ON_ONE_EXTRAS,
};

/**
 * Fabrique « temps → figurants » pour une action : ils suivent le palet de l'action complète,
 * donc rejouable à l'identique. Durée de référence fixe pour qu'ils ne « sautent » pas quand
 * l'action s'allonge après un choix.
 */
export function crowdFor(
  extras: readonly Extra[] | undefined,
  frameAt: (t: number) => Frame,
): (t: number) => ExtraFrame[] {
  if (!extras?.length) return () => [];
  const cache = new Map<number, Vec2>();
  const puckAt = (t: number) => {
    const key = Math.round(t * 20);
    let p = cache.get(key);
    if (!p) {
      p = puckPos(frameAt(key / 20));
      cache.set(key, p);
    }
    return p;
  };
  return (t: number) => extrasAt(extras, t, 9, puckAt);
}
