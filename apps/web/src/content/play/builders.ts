import {
  SCHEMA_VERSION,
  type ChoiceGrade,
  type PlayChoice,
  type PlayEnding,
  type PlayNode,
  type PlayResult,
  type PlayTree,
  type Vec2,
} from '@hockey-strat/engine';
import { steps, type StepSpec } from '../builders';

/** Outils d'écriture des actions « Jouer l'action » (lisibles et compacts). */

type NodeEnd = { prompt: string; choices: PlayChoice[] } | { ending: PlayEnding };

/** Fabrique de nœuds pour un arbre donné : les ids d'étapes sont préfixés pour rester uniques. */
export function nodesFor(treeId: string) {
  return (id: string, specs: StepSpec[], end: NodeEnd): PlayNode => ({
    id,
    steps: steps(`${treeId}-${id}`, specs),
    ...end,
  });
}

export const ask = (prompt: string, ...choices: PlayChoice[]): NodeEnd => ({ prompt, choices });

export const end = (result: PlayResult, title: string, message: string): NodeEnd => ({
  ending: { result, title, message },
});

/** Un choix : `at` donne la direction de la bulle (vers le partenaire, la bande, le but…). */
export const choice = (
  id: string,
  label: string,
  icon: string,
  grade: ChoiceGrade,
  at: Vec2,
  next: string,
  explanation: string,
): PlayChoice => ({ id, label, icon, grade, at, next, explanation });

export function playTree(
  t: Omit<PlayTree, 'schemaVersion' | 'nodes'> & { nodes: PlayNode[] },
): PlayTree {
  return {
    ...t,
    schemaVersion: SCHEMA_VERSION,
    nodes: Object.fromEntries(t.nodes.map((n) => [n.id, n])),
  };
}
