import type { Vec2 } from '../math/vec';
import { getSurface } from '../surface/registry';
import {
  SCHEMA_VERSION,
  type Decision,
  type Drawing,
  type Marker,
  type Move,
  type Player,
  type PlayerRole,
  type PuckAction,
  type PuckStart,
  type Scenario,
  type Step,
  type TeamSide,
} from './types';

/**
 * Opérations d'édition immuables sur un scénario.
 * Chaque fonction renvoie un NOUVEAU scénario : idéal pour l'annuler/refaire.
 */

let counter = 0;
export function createId(prefix: string): string {
  counter = (counter + 1) % 1_000_000;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function createScenario(init: Partial<Scenario> = {}): Scenario {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: init.id ?? createId('sc'),
    title: init.title ?? 'Nouvelle stratégie',
    description: init.description,
    tags: init.tags,
    surface: init.surface ?? 'ice',
    players: init.players ?? [],
    puck: init.puck ?? null,
    markers: init.markers ?? [],
    steps: init.steps ?? [],
    drawings: init.drawings ?? [],
    createdAt: init.createdAt ?? Date.now(),
    updatedAt: init.updatedAt ?? Date.now(),
  };
}

const touch = (s: Scenario, patch: Partial<Scenario>): Scenario => ({
  ...s,
  ...patch,
  updatedAt: Date.now(),
});

// --- Joueurs -----------------------------------------------------------------

export function nextLabel(s: Scenario, team: TeamSide, role: PlayerRole): string {
  if (role === 'goalie') return 'G';
  const used = new Set(s.players.filter((p) => p.team === team).map((p) => p.label));
  for (let n = 1; n < 100; n++) if (!used.has(String(n))) return String(n);
  return '?';
}

export function addPlayer(
  s: Scenario,
  init: {
    team: TeamSide;
    role?: PlayerRole;
    pos: Vec2;
    label?: string;
    focus?: boolean;
    id?: string;
  },
): { scenario: Scenario; id: string } {
  const role = init.role ?? 'skater';
  const id = init.id ?? createId('p');
  const player: Player = {
    id,
    team: init.team,
    role,
    pos: init.pos,
    label: init.label ?? (init.focus ? 'Moi' : nextLabel(s, init.team, role)),
    focus: init.focus,
    facing: init.team === 'home' ? 0 : Math.PI,
  };
  let players = [...s.players, player];
  if (init.focus) players = players.map((p) => (p.id === id ? p : { ...p, focus: false }));
  return { scenario: touch(s, { players }), id };
}

export function updatePlayer(
  s: Scenario,
  id: string,
  patch: Partial<Omit<Player, 'id'>>,
): Scenario {
  let players = s.players.map((p) => (p.id === id ? { ...p, ...patch } : p));
  if (patch.focus) players = players.map((p) => (p.id === id ? p : { ...p, focus: false }));
  return touch(s, { players });
}

export function removePlayer(s: Scenario, id: string): Scenario {
  const steps = s.steps.map((step) => {
    const { [id]: _removed, ...moves } = step.moves;
    const puck = step.puck && actionInvolves(step.puck, id) ? undefined : step.puck;
    return { ...step, moves, puck };
  });
  const puck =
    s.puck && 'carrier' in s.puck && s.puck.carrier === id ? { pos: playerPos(s, id) } : s.puck;
  return touch(s, { players: s.players.filter((p) => p.id !== id), steps, puck });
}

function playerPos(s: Scenario, id: string): Vec2 {
  return s.players.find((p) => p.id === id)?.pos ?? { x: 0, y: 0 };
}

function actionInvolves(a: PuckAction, id: string): boolean {
  return (
    (a.type === 'pass' && a.to === id) ||
    (a.type === 'take' && a.by === id) ||
    (a.type === 'loose' && a.pickup === id)
  );
}

/** Position de départ (avant toute étape). */
export function setStartPosition(s: Scenario, id: string, pos: Vec2): Scenario {
  return updatePlayer(s, id, { pos });
}

// --- Palet -------------------------------------------------------------------

export function setStartPuck(s: Scenario, puck: PuckStart): Scenario {
  return touch(s, { puck });
}

// --- Étapes ------------------------------------------------------------------

export function createStep(init: Partial<Step> = {}): Step {
  return { id: init.id ?? createId('st'), moves: {}, ...init };
}

/** Insère une étape après l'index donné (-1 = au début). */
export function insertStep(
  s: Scenario,
  afterIndex: number,
  init: Partial<Step> = {},
): { scenario: Scenario; id: string } {
  const step = createStep(init);
  const steps = [...s.steps];
  steps.splice(afterIndex + 1, 0, step);
  return { scenario: touch(s, { steps }), id: step.id };
}

export function updateStep(
  s: Scenario,
  stepId: string,
  patch: Partial<Omit<Step, 'id'>>,
): Scenario {
  return touch(s, { steps: s.steps.map((st) => (st.id === stepId ? { ...st, ...patch } : st)) });
}

export function removeStep(s: Scenario, stepId: string): Scenario {
  return touch(s, {
    steps: s.steps.filter((st) => st.id !== stepId),
    drawings: s.drawings.filter((d) => d.stepId !== stepId),
  });
}

export function duplicateStep(s: Scenario, stepId: string): { scenario: Scenario; id: string } {
  const index = s.steps.findIndex((st) => st.id === stepId);
  const source = s.steps[index];
  if (!source) return { scenario: s, id: stepId };
  return insertStep(s, index, { ...source, id: createId('st') });
}

export function moveStep(s: Scenario, stepId: string, toIndex: number): Scenario {
  const steps = [...s.steps];
  const from = steps.findIndex((st) => st.id === stepId);
  if (from < 0) return s;
  const [step] = steps.splice(from, 1);
  steps.splice(Math.max(0, Math.min(steps.length, toIndex)), 0, step!);
  return touch(s, { steps });
}

export function setMove(
  s: Scenario,
  stepId: string,
  playerId: string,
  move: Move | null,
): Scenario {
  return touch(s, {
    steps: s.steps.map((st) => {
      if (st.id !== stepId) return st;
      const { [playerId]: _old, ...rest } = st.moves;
      return { ...st, moves: move ? { ...rest, [playerId]: move } : rest };
    }),
  });
}

/** Prolonge (ou crée) le déplacement d'un joueur dans une étape. */
export function extendMove(
  s: Scenario,
  stepId: string,
  playerId: string,
  points: readonly Vec2[],
  init: Partial<Move> = {},
): Scenario {
  const step = s.steps.find((st) => st.id === stepId);
  if (!step || points.length === 0) return s;
  const prev = step.moves[playerId];
  const move: Move = prev
    ? { ...prev, ...init, path: [...prev.path, ...points] }
    : { ...init, path: [...points] };
  return setMove(s, stepId, playerId, move);
}

export function setPuckAction(s: Scenario, stepId: string, action: PuckAction | null): Scenario {
  return updateStep(s, stepId, { puck: action ?? undefined });
}

export function setDecision(s: Scenario, stepId: string, decision: Decision | null): Scenario {
  return updateStep(s, stepId, { decision: decision ?? undefined });
}

// --- Dessins & plots ---------------------------------------------------------

export function addDrawing(s: Scenario, d: Omit<Drawing, 'id'>): Scenario {
  return touch(s, { drawings: [...s.drawings, { ...d, id: createId('d') }] });
}

export function removeDrawing(s: Scenario, id: string): Scenario {
  return touch(s, { drawings: s.drawings.filter((d) => d.id !== id) });
}

export function clearDrawings(s: Scenario, stepId: string | null | 'all'): Scenario {
  return touch(s, {
    drawings: stepId === 'all' ? [] : s.drawings.filter((d) => d.stepId !== stepId),
  });
}

export function addMarker(s: Scenario, pos: Vec2): Scenario {
  const m: Marker = { id: createId('m'), kind: 'cone', pos };
  return touch(s, { markers: [...s.markers, m] });
}

export function moveMarker(s: Scenario, id: string, pos: Vec2): Scenario {
  return touch(s, { markers: s.markers.map((m) => (m.id === id ? { ...m, pos } : m)) });
}

export function removeMarker(s: Scenario, id: string): Scenario {
  return touch(s, { markers: s.markers.filter((m) => m.id !== id) });
}

// --- Scénario ----------------------------------------------------------------

export function renameScenario(s: Scenario, title: string): Scenario {
  return touch(s, { title });
}

export function setSurface(s: Scenario, surfaceId: string): Scenario {
  const from = getSurface(s.surface);
  const to = getSurface(surfaceId);
  if (from.id === to.id) return s;
  // Mise à l'échelle des positions pour conserver la mise en place.
  const kx = to.length / from.length;
  const ky = to.width / from.width;
  const map = (p: Vec2): Vec2 => ({ x: p.x * kx, y: p.y * ky });
  return touch(s, {
    surface: to.id,
    players: s.players.map((p) => ({ ...p, pos: map(p.pos) })),
    markers: s.markers.map((m) => ({ ...m, pos: map(m.pos) })),
    puck: s.puck && 'pos' in s.puck ? { pos: map(s.puck.pos) } : s.puck,
    steps: s.steps.map((st) => ({
      ...st,
      moves: Object.fromEntries(
        Object.entries(st.moves).map(([id, m]) => [id, { ...m, path: m.path.map(map) }]),
      ),
      puck:
        st.puck?.type === 'shot'
          ? { ...st.puck, target: map(st.puck.target) }
          : st.puck?.type === 'loose'
            ? { ...st.puck, path: st.puck.path.map(map) }
            : st.puck,
    })),
    drawings: s.drawings.map((d) => ({ ...d, points: d.points.map(map) })),
  });
}

/** Copie indépendante (nouvel identifiant). */
export function cloneScenario(s: Scenario, title?: string): Scenario {
  return {
    ...structuredCloneSafe(s),
    id: createId('sc'),
    title: title ?? s.title,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

/**
 * Scénario « embranchement » : les étapes avant `stepIndex` puis une suite alternative
 * (utilisé par le quiz pour montrer la conséquence d'un mauvais choix).
 */
export function branchScenario(s: Scenario, stepIndex: number, outcome: readonly Step[]): Scenario {
  return { ...s, steps: [...s.steps.slice(0, stepIndex), ...outcome] };
}

function structuredCloneSafe<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
