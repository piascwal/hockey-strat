import {
  branchScenario,
  type Decision,
  type DecisionOption,
  type Scenario,
} from '@hockey-strat/engine';

/** Une question = un scénario + l'étape où l'on s'arrête pour décider. */
export interface QuizQuestion {
  scenario: Scenario;
  stepIndex: number;
  decision: Decision;
}

export function questionsOf(scenario: Scenario): QuizQuestion[] {
  return scenario.steps.flatMap((step, stepIndex) =>
    step.decision ? [{ scenario, stepIndex, decision: step.decision }] : [],
  );
}

export function hasQuiz(scenario: Scenario): boolean {
  return scenario.steps.some((s) => s.decision);
}

/** Scénario à jouer après un choix : la suite normale, ou la conséquence d'une erreur. */
export function scenarioAfterChoice(q: QuizQuestion, option: DecisionOption): Scenario {
  if (option.correct || !option.outcome?.length) return q.scenario;
  return branchScenario(q.scenario, q.stepIndex, option.outcome);
}

export function starsFor(score: number, total: number): number {
  if (total === 0) return 0;
  const ratio = score / total;
  return ratio >= 0.99 ? 3 : ratio >= 0.6 ? 2 : ratio > 0 ? 1 : 0;
}
