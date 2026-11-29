import type { Vec2 } from '../math/vec';
import type { TeamSide } from '../model/types';
import { createRink, createSmallArea } from './rink';
import type { GoalSpec, SurfaceSpec } from './types';

/** Patinoire de hockey sur glace aux dimensions IIHF (60 × 30 m). */
export const ICE_RINK = createRink({
  id: 'ice',
  name: 'Glace (60 × 30 m)',
  length: 60,
  width: 30,
  cornerRadius: 8.5,
  goalLineFromEnd: 4,
  blueLineFromEnd: 22.5,
  faceoffRadius: 4.5,
  faceoffFromGoalLine: 6,
  faceoffOffsetY: 7,
});

/** Piste de roller hockey (40 × 20 m), sans ligne bleue. */
export const ROLLER_RINK = createRink({
  id: 'roller',
  name: 'Roller (40 × 20 m)',
  length: 40,
  width: 20,
  cornerRadius: 5,
  goalLineFromEnd: 3.5,
  faceoffRadius: 3,
  faceoffFromGoalLine: 4.5,
  faceoffOffsetY: 4.5,
});

/**
 * Format FFHG des U9 / U11 : match en travers d'un tiers de glace (≈ 30 × 20 m),
 * ligne médiane (zone offensive / défensive), zone de gardien de 220 cm.
 */
export const ICE_THIRD = createSmallArea({
  id: 'ice-third',
  name: 'Tiers de glace U9/U11',
  length: 30,
  width: 20,
  goalLineFromEnd: 2.5,
  mouthWidth: 1.83,
  creaseRadius: 1.1,
});

const registry = new Map<string, SurfaceSpec>([
  [ICE_RINK.id, ICE_RINK],
  [ICE_THIRD.id, ICE_THIRD],
  [ROLLER_RINK.id, ROLLER_RINK],
]);

export type SurfaceId = string;

export function registerSurface(spec: SurfaceSpec): void {
  registry.set(spec.id, spec);
}

export function getSurface(id: SurfaceId): SurfaceSpec {
  return registry.get(id) ?? ICE_RINK;
}

export function listSurfaces(): SurfaceSpec[] {
  return [...registry.values()];
}

/** But attaqué par une équipe. */
export function goalAttackedBy(surface: SurfaceSpec, team: TeamSide): GoalSpec {
  return surface.goals.find((g) => g.attackedBy === team) ?? surface.goals[0]!;
}

/** Le point est-il dans la cage ? (franchi la ligne, entre les poteaux) */
export function goalContaining(surface: SurfaceSpec, p: Vec2): GoalSpec | undefined {
  return surface.goals.find((g) => {
    const half = g.mouthWidth / 2;
    if (Math.abs(p.y - g.center.y) > half + 0.05) return false;
    const behind = (p.x - g.center.x) * Math.sign(g.depth);
    return behind > 0.02 && behind <= Math.abs(g.depth) + 0.05;
  });
}

/** Zone « tir » élargie autour d'une cage (pour l'interface : lâcher le palet près du but). */
export function goalNear(surface: SurfaceSpec, p: Vec2, tolerance = 1.6): GoalSpec | undefined {
  return surface.goals.find((g) => {
    const half = g.mouthWidth / 2 + tolerance * 0.6;
    if (Math.abs(p.y - g.center.y) > half) return false;
    const behind = (p.x - g.center.x) * Math.sign(g.depth);
    return behind > -tolerance * 0.5 && behind <= Math.abs(g.depth) + tolerance;
  });
}

/** Point visé dans la cage le plus proche d'un point donné. */
export function shotTargetIn(goal: GoalSpec, aim: Vec2): Vec2 {
  const half = goal.mouthWidth / 2 - 0.2;
  const y = Math.max(goal.center.y - half, Math.min(goal.center.y + half, aim.y));
  return { x: goal.center.x + goal.depth * 0.45, y };
}

/** Garde le point dans les limites de la piste. */
export function clampToSurface(surface: SurfaceSpec, p: Vec2, margin = 0.5): Vec2 {
  return {
    x: Math.max(margin, Math.min(surface.length - margin, p.x)),
    y: Math.max(margin, Math.min(surface.width - margin, p.y)),
  };
}
