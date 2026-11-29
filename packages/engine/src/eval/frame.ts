import type { Vec2 } from '../math/vec';
import type { PlayerRole, TeamSide } from '../model/types';

/**
 * Format d'échange universel entre une source d'animation (scénario par étapes,
 * simulation de match, enregistrement…) et un moteur de rendu.
 * Le rendu ne connaît QUE ces types : il peut afficher n'importe quelle source.
 */
export interface RosterEntry {
  readonly id: string;
  readonly team: TeamSide;
  readonly role: PlayerRole;
  readonly label: string;
  readonly focus?: boolean;
  readonly reach: number;
}

export interface StickFrame {
  /** Mains (haut du manche). */
  readonly hand: Vec2;
  /** Palette (bas de la crosse, au contact de la glace). */
  readonly blade: Vec2;
}

export interface PlayerFrame {
  readonly id: string;
  readonly pos: Vec2;
  /** Orientation en radians. */
  readonly facing: number;
  readonly stick: StickFrame;
  readonly moving: boolean;
  readonly carrying: boolean;
}

export type PuckState = 'carried' | 'pass' | 'shot' | 'loose' | 'still';

export interface PuckFrame {
  readonly pos: Vec2;
  readonly carrierId: string | null;
  readonly state: PuckState;
}

export interface Frame {
  /** Temps en secondes depuis le début. */
  readonly t: number;
  readonly players: Readonly<Record<string, PlayerFrame>>;
  readonly puck: PuckFrame | null;
  /** Joueurs dont la crosse peut toucher le palet (adversaires du porteur). */
  readonly threats: readonly string[];
  /** Adversaires proches : la feinte doit commencer maintenant. */
  readonly warnings: readonly string[];
  /** Index de l'étape en cours (-1 = avant le début) et progression dans l'étape (0..1). */
  readonly stepIndex: number;
  readonly stepProgress: number;
}

export type TimelineEventType = 'goal' | 'pass' | 'shot' | 'steal' | 'save';

export interface TimelineEvent {
  readonly type: TimelineEventType;
  readonly t: number;
  readonly team?: TeamSide;
  readonly playerId?: string;
}

/** Toute source capable de produire une image à un instant donné. */
export interface FrameSource {
  readonly surfaceId: string;
  readonly roster: readonly RosterEntry[];
  readonly duration: number;
  /** Instants « d'arrêt » (fin d'étape) pour la lecture pas à pas. */
  readonly stops: readonly number[];
  readonly events: readonly TimelineEvent[];
  frameAt(t: number): Frame;
}
