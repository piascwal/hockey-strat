/**
 * @hockey-strat/engine — cœur indépendant de toute interface.
 *
 * - math     : vecteurs, trajectoires lissées, simplification de tracés
 * - surface  : patinoires (glace, roller…) décrites comme données
 * - model    : scénario par étapes (joueurs, déplacements, palet, dessins, quiz) + opérations d'édition
 * - eval     : ScenarioTimeline, qui transforme un scénario en images (Frame) à n'importe quel instant
 * - playback : horloge de lecture (play / pause / vitesse / pas à pas)
 * - sim      : simulation de match par ticks produisant les mêmes Frame
 */
export * from './math/vec';
export * from './math/path';
export * from './math/easing';
export * from './surface/types';
export * from './surface/registry';
export {
  createRink,
  createSmallArea,
  type RinkOptions,
  type SmallAreaOptions,
} from './surface/rink';
export * from './model/types';
export * from './model/defaults';
export * from './model/edit';
export * from './model/repair';
export * from './model/playTree';
export * from './eval/frame';
export * from './eval/stick';
export * from './eval/timeline';
export * from './playback/playback';
export * from './sim/simulation';
export * from './sim/rng';
export * from './sim/flow';
