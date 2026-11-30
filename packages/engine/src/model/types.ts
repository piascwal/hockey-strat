import type { Vec2 } from '../math/vec';

/** home = notre équipe (alliés), away = adversaires. */
export type TeamSide = 'home' | 'away';
export type PlayerRole = 'skater' | 'goalie';
/** Côté de la palette : « gaucher » = crosse à gauche. */
export type Handedness = 'left' | 'right';

/**
 * Façon de conduire le palet :
 * - carry : palet poussé devant, sans dribble
 * - small : petits dribbles rapides gauche/droite
 * - wide  : grands dribbles amples
 * - protect : protection du palet, le corps entre le palet et l'adversaire le plus proche
 *   (s'applique pendant toute l'étape, même sans se déplacer)
 */
export type CarryStyle = 'carry' | 'small' | 'wide' | 'protect';

export interface Player {
  readonly id: string;
  readonly team: TeamSide;
  readonly role: PlayerRole;
  /** Texte affiché dans le pion : « Moi », « 7 », « G »… */
  readonly label: string;
  /** Position de départ. */
  readonly pos: Vec2;
  /** Orientation de départ en radians (défaut : vers le but adverse). */
  readonly facing?: number;
  /** Le joueur coaché (mis en valeur). */
  readonly focus?: boolean;
  readonly hand?: Handedness;
  /** Portée de crosse en mètres (corps + bras + crosse). */
  readonly reach?: number;
  /** Gardien : se place automatiquement entre le palet et sa cage quand il ne bouge pas. */
  readonly autoGuard?: boolean;
}

export interface Marker {
  readonly id: string;
  readonly kind: 'cone';
  readonly pos: Vec2;
}

/** Déplacement d'un joueur pendant une étape. */
export interface Move {
  /** Points de passage APRÈS la position de départ (le dernier = arrivée). */
  readonly path: readonly Vec2[];
  /** Style de conduite si le joueur a le palet. */
  readonly style?: CarryStyle;
  /** Vitesse en m/s (sinon vitesse naturelle selon le rôle et le style). */
  readonly speed?: number;
  /** Départ retardé (secondes après le début de l'étape). */
  readonly delay?: number;
  /** Patinage arrière (le joueur regarde dans le sens opposé à sa marche). */
  readonly backwards?: boolean;
}

/** Ce qu'il arrive au palet pendant une étape (une seule action par étape). */
export type PuckAction =
  /** Passe du porteur actuel vers un partenaire (qui reçoit à son arrivée). */
  | { readonly type: 'pass'; readonly to: string; readonly delay?: number; readonly speed?: number }
  /** Tir du porteur vers un point (dans la cage = but). */
  | {
      readonly type: 'shot';
      readonly target: Vec2;
      readonly delay?: number;
      readonly speed?: number;
    }
  /** Palet libre qui glisse le long d'un chemin (dégagement, rebond), éventuellement récupéré. */
  | {
      readonly type: 'loose';
      readonly path: readonly Vec2[];
      readonly pickup?: string;
      readonly delay?: number;
      readonly speed?: number;
    }
  /** Récupération / vol du palet par un joueur (glissement court jusqu'à sa palette). */
  | { readonly type: 'take'; readonly by: string; readonly delay?: number };

export type PuckStart = { readonly carrier: string } | { readonly pos: Vec2 } | null;

/** Option d'une question de quiz. */
export interface DecisionOption {
  readonly id: string;
  readonly label: string;
  /** Emoji ou nom d'icône. */
  readonly icon?: string;
  readonly correct: boolean;
  /** Explication affichée après le choix. */
  readonly feedback?: string;
  /** Suite alternative jouée si l'on choisit cette option (sinon la suite normale si correcte). */
  readonly outcome?: readonly Step[];
}

/** Point de décision : la lecture s'arrête au début de l'étape et pose la question. */
export interface Decision {
  readonly prompt: string;
  readonly options: readonly DecisionOption[];
}

export interface Step {
  readonly id: string;
  readonly title?: string;
  /** Consigne du coach affichée pendant l'étape. */
  readonly note?: string;
  /** Durée imposée (s). Sinon calculée selon les distances. */
  readonly duration?: number;
  readonly moves: Readonly<Record<string, Move>>;
  readonly puck?: PuckAction;
  readonly decision?: Decision;
  /** Joueurs qui ont la crosse levée / en arrière pendant l'étape (pas prêts à recevoir). */
  readonly stickUp?: readonly string[];
}

export interface Drawing {
  readonly id: string;
  /** Étape à laquelle le dessin est rattaché ; null = visible tout le temps. */
  readonly stepId: string | null;
  readonly points: readonly Vec2[];
  readonly color: string;
  readonly width: number;
  readonly arrow?: boolean;
}

export const SCHEMA_VERSION = 1 as const;

export interface Scenario {
  readonly schemaVersion: typeof SCHEMA_VERSION;
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly tags?: readonly string[];
  readonly surface: string;
  readonly players: readonly Player[];
  readonly puck: PuckStart;
  readonly markers: readonly Marker[];
  readonly steps: readonly Step[];
  readonly drawings: readonly Drawing[];
  readonly createdAt?: number;
  readonly updatedAt?: number;
}
