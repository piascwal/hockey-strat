import { add, fromAngle, rightOf, scale, type Vec2 } from '../math/vec';
import { lerp as lerpNum } from './util';
import { STICK } from '../model/defaults';
import type { CarryStyle, Handedness, PlayerRole } from '../model/types';
import type { StickFrame } from './frame';

export interface StickInput {
  readonly pos: Vec2;
  readonly facing: number;
  readonly role: PlayerRole;
  readonly hand: Handedness;
  readonly carrying: boolean;
  /** Style de dribble en cours (si porteur en mouvement). */
  readonly dribble?: {
    readonly style: CarryStyle;
    /** Temps écoulé depuis le début du mouvement (s). */
    readonly time: number;
    /** Intensité 0..1 (montée/descente progressive). */
    readonly envelope: number;
  };
}

/**
 * Calcule la position de la crosse. Les dribbles sont un déplacement latéral sinusoïdal
 * de la palette devant le joueur : petits = rapides et serrés, grands = amples et lents.
 */
export function computeStick(input: StickInput): StickFrame {
  const f = fromAngle(input.facing);
  const r = rightOf(f);
  const side = input.hand === 'left' ? -1 : 1;
  const hand = add(add(input.pos, scale(f, 0.25)), scale(r, side * 0.2));

  if (input.role === 'goalie') {
    return { hand, blade: add(input.pos, scale(f, 0.65)) };
  }

  if (!input.carrying) {
    const blade = add(add(input.pos, scale(f, 0.9)), scale(r, side * 0.5));
    return { hand, blade };
  }

  let lateral = side * STICK.restSide;
  let forward: number = STICK.bladeForward;
  const d = input.dribble;
  if (d && d.style !== 'carry') {
    const cfg = d.style === 'small' ? STICK.small : STICK.wide;
    const osc = cfg.amplitude * Math.sin(2 * Math.PI * cfg.frequency * d.time);
    lateral = lerpNum(lateral, osc, d.envelope);
    if (d.style === 'wide') forward = lerpNum(forward, 1.1, d.envelope);
  }
  const blade = add(add(input.pos, scale(f, forward)), scale(r, lateral));
  return { hand, blade };
}

/** Position du palet quand il est contrôlé : juste devant la palette. */
export function puckOnBlade(stick: StickFrame, facing: number): Vec2 {
  return add(stick.blade, scale(fromAngle(facing), 0.12));
}
