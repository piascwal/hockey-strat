import type { Scenario } from '@hockey-strat/engine';
import { QUIZZES, QUIZ_PACKS, type QuizPack } from './quizzes';
import { defenseBetween } from './scenarios/defenseBetween';
import { dribbleDemo } from './scenarios/dribbleDemo';
import { escapeTurn } from './scenarios/escapeTurn';
import { giveAndGo } from './scenarios/giveAndGo';
import { oneOnOne } from './scenarios/oneOnOne';
import { rebound } from './scenarios/rebound';
import { soloRush } from './scenarios/soloRush';
import { twoOnOne } from './scenarios/twoOnOne';

/** Stratégies d'exemple, de la plus simple à la plus complète. */
export const EXAMPLES: Scenario[] = [
  soloRush,
  dribbleDemo,
  oneOnOne,
  escapeTurn,
  giveAndGo,
  twoOnOne,
  rebound,
  defenseBetween,
];

export { QUIZZES, QUIZ_PACKS, type QuizPack };
export { TIPS, SOURCES } from './tips';

const BUILTIN_IDS = new Set([...EXAMPLES, ...QUIZZES].map((s) => s.id));
export const isBuiltinScenario = (id: string): boolean => BUILTIN_IDS.has(id);
export const findBuiltin = (id: string): Scenario | undefined =>
  [...EXAMPLES, ...QUIZZES].find((s) => s.id === id);
