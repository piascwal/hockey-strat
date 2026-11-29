import type { CarryStyle, Player, PlayerRole } from './types';

/**
 * Constantes physiques « enfant 8-10 ans » volontairement ralenties pour la lisibilité.
 * Toutes les distances sont en mètres, les vitesses en m/s.
 */
export const PHYSICS = {
  skateSpeed: 4.2,
  backwardSpeed: 3,
  goalieSpeed: 2.5,
  carrySpeed: { carry: 4, small: 3.2, wide: 2.8, protect: 2.6 } satisfies Record<
    CarryStyle,
    number
  >,
  passSpeed: 10,
  shotSpeed: 15,
  looseSpeed: 7,
  takeDuration: 0.35,
  /** Petit temps de pause à la fin de chaque étape pour bien voir la position. */
  stepHold: 0.35,
  minStepDuration: 0.8,
  /** Durée de transition d'orientation (s). */
  turnBlend: 0.35,
  /** Décalage du « dribble » qui monte/descend en début/fin de mouvement. */
  dribbleRamp: 0.3,
  /** Délai de réaction du gardien automatique (s). */
  goalieLag: 0.4,
  /** Temps pour que le gardien rejoigne sa position au début d’une étape (s). */
  goalieBlend: 0.5,
} as const;

export const STICK = {
  skaterReach: 1.7,
  goalieReach: 1.4,
  /** Marge conseillée : commencer sa feinte avant d'entrer dans la portée. */
  dekeMargin: 1.5,
  bladeForward: 1.0,
  restSide: 0.35,
  /** Petits dribbles : amplitude latérale (m) et fréquence (Hz). */
  small: { amplitude: 0.35, frequency: 2.4 },
  wide: { amplitude: 0.85, frequency: 1.0 },
} as const;

export const BODY = {
  radius: 0.55,
  goalieRadius: 0.7,
} as const;

export function reachOf(p: Pick<Player, 'reach' | 'role'>): number {
  return p.reach ?? (p.role === 'goalie' ? STICK.goalieReach : STICK.skaterReach);
}

export function naturalSpeed(
  role: PlayerRole,
  carrying: boolean,
  style: CarryStyle,
  backwards: boolean,
): number {
  if (role === 'goalie') return PHYSICS.goalieSpeed;
  if (carrying) return PHYSICS.carrySpeed[style];
  return backwards ? PHYSICS.backwardSpeed : PHYSICS.skateSpeed;
}

export const DEFAULT_CARRY_STYLE: CarryStyle = 'small';

export const CARRY_STYLE_LABELS: Record<CarryStyle, string> = {
  carry: 'Conduite simple',
  small: 'Petits dribbles',
  wide: 'Grands dribbles',
  protect: 'Protéger le palet',
};
