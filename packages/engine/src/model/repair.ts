import { ScenarioTimeline } from '../eval/timeline';
import { setMove, setPuckAction } from './edit';
import type { Scenario } from './types';

/**
 * Retire les actions du palet devenues impossibles (ex. une passe depuis un joueur
 * qui n'a plus le palet parce qu'on a supprimé la passe précédente).
 * Les déplacements, eux, s'adaptent tout seuls : chaque étape part de la fin de la précédente.
 */
export function pruneInvalidActions(s: Scenario): { scenario: Scenario; removed: number } {
  let current = s;
  let removed = 0;
  // Une suppression peut en invalider une autre plus loin : on recommence jusqu'à stabilité.
  for (let guard = 0; guard < s.steps.length + 1; guard++) {
    const tl = new ScenarioTimeline(current);
    const bad = [...new Set(tl.warnings.map((w) => w.stepIndex))];
    if (bad.length === 0) break;
    for (const i of bad) {
      const step = current.steps[i];
      if (step?.puck) {
        current = setPuckAction(current, step.id, null);
        removed++;
      }
    }
  }
  return { scenario: current, removed };
}

export type StepActionRef = { kind: 'move'; playerId: string } | { kind: 'puck' };

/** Supprime une action d'une étape puis adapte les étapes suivantes. */
export function removeStepAction(
  s: Scenario,
  stepId: string,
  action: StepActionRef,
): { scenario: Scenario; removed: number } {
  const next =
    action.kind === 'move'
      ? setMove(s, stepId, action.playerId, null)
      : setPuckAction(s, stepId, null);
  return pruneInvalidActions(next);
}
