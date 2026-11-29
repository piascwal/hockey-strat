import {
  goalAttackedBy,
  setMove,
  setPuckAction,
  shotTargetIn,
  type PuckAction,
  type Scenario,
  type ScenarioTimeline,
} from '@hockey-strat/engine';

/**
 * Moment de l'étape où le porteur lâche le palet : à la fin de son déplacement s'il bouge
 * (ex. « je dribble puis je tire »), sinon tout de suite.
 */
export function releaseDelay(
  timeline: ScenarioTimeline,
  stepIndex: number,
  carrierId: string | null,
): number | undefined {
  const m = carrierId ? timeline.steps[stepIndex]?.moves.get(carrierId) : undefined;
  return m ? Math.round((m.start + m.duration) * 100) / 100 : undefined;
}

/** Tir au but : vers le côté de la cage opposé au tireur (le « côté ouvert »). */
export function shotAction(
  doc: Scenario,
  timeline: ScenarioTimeline,
  stepIndex: number,
  carrierId: string,
): PuckAction | null {
  const player = doc.players.find((p) => p.id === carrierId);
  const step = timeline.steps[stepIndex];
  if (!player || !step) return null;
  const goal = goalAttackedBy(timeline.surface, player.team);
  const m = step.moves.get(carrierId);
  const from = m ? m.path.points[m.path.points.length - 1]! : step.start.positions[carrierId]!;
  const side = Math.sign(from.y - goal.center.y) || 1;
  const target = shotTargetIn(goal, { x: goal.center.x, y: goal.center.y - side * 0.6 });
  return { type: 'shot', target, delay: releaseDelay(timeline, stepIndex, carrierId) };
}

export function applyShot(
  doc: Scenario,
  timeline: ScenarioTimeline,
  stepIndex: number,
  carrierId: string,
): Scenario {
  const step = doc.steps[stepIndex];
  const action = shotAction(doc, timeline, stepIndex, carrierId);
  return step && action ? setPuckAction(doc, step.id, action) : doc;
}

/** Active / désactive la protection du palet pour le porteur pendant l'étape (même immobile). */
export function toggleProtect(
  doc: Scenario,
  stepIndex: number,
  playerId: string,
  fallback: 'small' | 'wide' | 'carry',
): Scenario {
  const step = doc.steps[stepIndex];
  if (!step) return doc;
  const move = step.moves[playerId];
  if (move?.style === 'protect') {
    return setMove(doc, step.id, playerId, move.path.length ? { ...move, style: fallback } : null);
  }
  return setMove(doc, step.id, playerId, { ...(move ?? { path: [] }), style: 'protect' });
}
