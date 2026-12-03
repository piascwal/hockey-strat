import type { Frame, Player, PuckStart, Scenario, Step } from '@hockey-strat/engine';
import { SCHEMA_VERSION } from '@hockey-strat/engine';
import { steps, type StepSpec } from '../builders';
import {
  FACEOFF_POS,
  SIM_ROSTER,
  SIM_SITUATIONS,
  type RoleId,
  type SimSituationView,
} from './match';

/**
 * Un tour de Simulation sous forme de Scenario ordinaire :
 * [pont depuis la fin du tour précédent (ou engagement)] + [mise en place] + [résolution].
 * La lecture s'arrête au début de la résolution pour le choix.
 */
export interface TurnStart {
  /** Image de fin du tour précédent ; absente = engagement. */
  from?: Frame;
}

export interface TurnScenario {
  scenario: Scenario;
  /** Index de la première étape de résolution (= moment du choix). */
  decisionStep: number;
}

const team = (id: string) => SIM_ROSTER.find((p) => p.id === id)?.team;
const near = (a: { x: number; y: number }, b: { x: number; y: number }, d = 0.4) =>
  Math.hypot(a.x - b.x, a.y - b.y) < d;

function startPlayers(from: Frame | undefined): Player[] {
  return SIM_ROSTER.map((p) => {
    const f = from?.players[p.id];
    if (f) return { ...p, pos: f.pos, facing: f.facing };
    const pos = FACEOFF_POS[p.id as RoleId] ?? p.pos;
    return { ...p, pos, facing: p.team === 'home' ? 0 : Math.PI };
  });
}

function startPuck(from: Frame | undefined): PuckStart {
  if (!from?.puck) return { pos: { x: 30, y: 15 } };
  return from.puck.carrierId ? { carrier: from.puck.carrierId } : { pos: from.puck.pos };
}

/** Étapes qui amènent tout le monde de l'image de départ à l'entrée de la situation. */
function bridge(sit: SimSituationView, from: Frame | undefined): StepSpec[] {
  const out: StepSpec[] = [];
  const players = startPlayers(from);
  let carrier: string | null = from?.puck?.carrierId ?? null;
  if (!from) {
    out.push({
      title: 'Engagement',
      duration: 1,
      puck: { type: 'take', by: sit.faceoffWinner },
    });
    carrier = sit.faceoffWinner;
  }
  // Le bon porteur avant de se mettre en place (passe entre partenaires, sinon récupération).
  if (sit.carrier && carrier !== sit.carrier) {
    const sameTeam = carrier && team(carrier) === team(sit.carrier);
    out.push({
      title: sameTeam ? 'Relance' : 'Récupération du palet',
      puck: sameTeam ? { type: 'pass', to: sit.carrier } : { type: 'take', by: sit.carrier },
    });
  }
  const moves: StepSpec['moves'] = {};
  for (const p of players) {
    const to = sit.entry[p.id as RoleId];
    if (to && !near(p.pos, to)) moves[p.id] = { path: [to], style: 'carry' };
  }
  const puckMove =
    !sit.carrier && sit.loosePuck && !(from?.puck && near(from.puck.pos, sit.loosePuck, 1))
      ? ({ type: 'loose', path: [sit.loosePuck] } as const)
      : undefined;
  if (Object.keys(moves).length || puckMove)
    out.push({ title: sit.bridgeTitle, moves, puck: puckMove });
  return out;
}

export function buildTurn(
  situationId: string,
  start: TurnStart,
  resolution?: { choice: string; reaction: string; outcome: string },
  turnIndex = 0,
): TurnScenario {
  const sit = SIM_SITUATIONS[situationId];
  if (!sit) throw new Error(`Situation inconnue : ${situationId}`);
  const lead = [...bridge(sit, start.from), ...sit.leadIn];
  const all: StepSpec[] = resolution
    ? [...lead, ...sit.resolve(resolution.choice, resolution.reaction, resolution.outcome)]
    : lead;
  const built: Step[] = steps(`sim-t${turnIndex}`, all);
  return {
    decisionStep: lead.length,
    scenario: {
      schemaVersion: SCHEMA_VERSION,
      id: `sim-${turnIndex}`,
      title: sit.title,
      surface: 'ice',
      players: startPlayers(start.from),
      puck: start.from ? startPuck(start.from) : { pos: { x: 30, y: 15 } },
      markers: [],
      steps: built,
      drawings: [],
    },
  };
}
