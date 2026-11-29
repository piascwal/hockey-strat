import type { Vec2 } from '../math/vec';
import type { TeamSide } from '../model/types';

/** Primitive de tracé du terrain (purement descriptive : le rendu est fait par l'application). */
export type Marking =
  | { kind: 'line'; from: Vec2; to: Vec2; color: string; width: number; dashed?: boolean }
  | { kind: 'circle'; center: Vec2; r: number; color: string; width: number; fill?: string }
  | {
      kind: 'arc';
      center: Vec2;
      r: number;
      /** Angles en radians (repère y vers le bas). */
      start: number;
      end: number;
      color: string;
      width: number;
      fill?: string;
    }
  | { kind: 'dot'; center: Vec2; r: number; color: string };

export interface GoalSpec {
  /** Équipe qui attaque ce but. */
  readonly attackedBy: TeamSide;
  /** Centre de la ligne de but (entre les poteaux). */
  readonly center: Vec2;
  readonly mouthWidth: number;
  /** Profondeur de la cage (vers la bande). Signe = côté de la bande. */
  readonly depth: number;
}

export interface SurfaceSpec {
  readonly id: string;
  readonly name: string;
  /** Longueur (axe x) et largeur (axe y) en mètres. */
  readonly length: number;
  readonly width: number;
  readonly cornerRadius: number;
  readonly iceColor: string;
  readonly boardColor: string;
  readonly markings: readonly Marking[];
  readonly goals: readonly GoalSpec[];
}
