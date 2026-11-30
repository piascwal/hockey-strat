import type {
  Decision,
  Move,
  Player,
  PuckAction,
  Scenario,
  Step,
  Vec2,
} from '@hockey-strat/engine';
import { SCHEMA_VERSION } from '@hockey-strat/engine';

/** Petits utilitaires pour écrire les scénarios d'exemple de façon lisible. */
export const P = (x: number, y: number): Vec2 => ({ x, y });

export const ally = (
  id: string,
  label: string,
  pos: Vec2,
  extra: Partial<Player> = {},
): Player => ({
  id,
  team: 'home',
  role: 'skater',
  label,
  pos,
  facing: 0,
  ...extra,
});

export const me = (pos: Vec2, extra: Partial<Player> = {}): Player =>
  ally('me', 'Moi', pos, { focus: true, ...extra });

export const opp = (id: string, label: string, pos: Vec2, extra: Partial<Player> = {}): Player => ({
  id,
  team: 'away',
  role: 'skater',
  label,
  pos,
  facing: Math.PI,
  ...extra,
});

export const goalie = (id: string, team: 'home' | 'away', pos: Vec2): Player => ({
  id,
  team,
  role: 'goalie',
  label: 'G',
  pos,
  facing: team === 'home' ? 0 : Math.PI,
  autoGuard: true,
});

export interface StepSpec {
  title: string;
  note?: string;
  duration?: number;
  moves?: Record<string, Move>;
  puck?: PuckAction;
  decision?: Decision;
  stickUp?: string[];
}

export const steps = (prefix: string, specs: StepSpec[]): Step[] =>
  specs.map((s, i) => ({
    id: `${prefix}-s${i + 1}`,
    title: s.title,
    note: s.note,
    duration: s.duration,
    moves: s.moves ?? {},
    puck: s.puck,
    decision: s.decision,
    stickUp: s.stickUp,
  }));

export const scenario = (
  s: Omit<Scenario, 'schemaVersion' | 'markers' | 'drawings'> & Partial<Scenario>,
): Scenario => ({
  schemaVersion: SCHEMA_VERSION,
  markers: [],
  drawings: [],
  ...s,
});
