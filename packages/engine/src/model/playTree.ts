import type { Vec2 } from '../math/vec';
import {
  SCHEMA_VERSION,
  type Marker,
  type Player,
  type PuckStart,
  type Scenario,
  type Step,
} from './types';

/**
 * « Jouer l'action » : une action de jeu de bout en bout, sous forme d'arbre.
 * Chaque nœud est une suite d'étapes ; à la fin du nœud, l'enfant choisit et la suite dépend
 * de son choix. Un chemin dans l'arbre redevient un Scenario ordinaire : les positions,
 * le palet et les animations s'enchaînent naturellement.
 */

/** Qualité d'un choix : bon, jouable mais risqué, ou perte du palet. */
export type ChoiceGrade = 'good' | 'risky' | 'bad';

export interface PlayChoice {
  readonly id: string;
  readonly label: string;
  /** Nom d'icône (interprété par l'interface). */
  readonly icon?: string;
  /** Où placer la bulle du choix sur le terrain. */
  readonly at: Vec2;
  readonly grade: ChoiceGrade;
  /** Pourquoi c'est un bon / moins bon choix. */
  readonly explanation: string;
  /** Nœud joué ensuite. */
  readonly next: string;
}

/**
 * - goal : on marque ; win : mission réussie sans but (ex. palet récupéré en défense)
 * - ok : action correcte mais moins dangereuse ; saved : arrêt d'un gardien ; lost : palet perdu / but encaissé
 */
export type PlayResult = 'goal' | 'win' | 'ok' | 'saved' | 'lost';

export interface PlayEnding {
  readonly result: PlayResult;
  readonly title: string;
  readonly message: string;
}

export interface PlayNode {
  readonly id: string;
  readonly steps: readonly Step[];
  /** Question posée à la fin du nœud. */
  readonly prompt?: string;
  readonly choices?: readonly PlayChoice[];
  /** Fin de l'action (nœud sans choix). */
  readonly ending?: PlayEnding;
}

export interface PlayTree {
  readonly schemaVersion: typeof SCHEMA_VERSION;
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly tags?: readonly string[];
  /** Difficulté : 1 = facile, 2 = moyen, 3 = difficile. */
  readonly level?: 1 | 2 | 3;
  readonly surface: string;
  readonly players: readonly Player[];
  readonly puck: PuckStart;
  readonly markers?: readonly Marker[];
  readonly start: string;
  readonly nodes: Readonly<Record<string, PlayNode>>;
}

/** Un choix fait pendant la partie. */
export interface PlayMove {
  readonly nodeId: string;
  readonly choiceId: string;
}

export interface PlayPath {
  /** Nœuds traversés, dans l'ordre. */
  readonly nodes: readonly PlayNode[];
  /** Choix faits (un de moins que de nœuds). */
  readonly choices: readonly PlayChoice[];
  /** Index de la première étape de chaque nœud dans le scénario reconstitué. */
  readonly nodeFirstStep: readonly number[];
  readonly scenario: Scenario;
}

/** Suit les choix depuis le départ ; ignore un choix inconnu (s'arrête là). */
export function walkTree(tree: PlayTree, choiceIds: readonly string[]): PlayPath {
  const nodes: PlayNode[] = [];
  const choices: PlayChoice[] = [];
  let node = tree.nodes[tree.start];
  for (let i = 0; node; i++) {
    nodes.push(node);
    const id = choiceIds[i];
    const choice = id ? node.choices?.find((c) => c.id === id) : undefined;
    if (!choice) break;
    choices.push(choice);
    node = tree.nodes[choice.next];
    if (nodes.length > 64) break; // garde-fou contre les boucles
  }
  const nodeFirstStep: number[] = [];
  const steps: Step[] = [];
  for (const n of nodes) {
    nodeFirstStep.push(steps.length);
    steps.push(...n.steps);
  }
  const scenario: Scenario = {
    schemaVersion: SCHEMA_VERSION,
    id: `${tree.id}#${choiceIds.slice(0, choices.length).join('/')}`,
    title: tree.title,
    surface: tree.surface,
    players: tree.players,
    puck: tree.puck,
    markers: tree.markers ?? [],
    steps,
    drawings: [],
  };
  return { nodes, choices, nodeFirstStep, scenario };
}

/** Nœud courant (le dernier du chemin). */
export function currentNode(path: PlayPath): PlayNode {
  return path.nodes[path.nodes.length - 1]!;
}

/** Index du nœud du chemin auquel appartient une étape du scénario. */
export function nodeIndexOfStep(path: PlayPath, stepIndex: number): number {
  let idx = 0;
  path.nodeFirstStep.forEach((first, i) => {
    if (stepIndex >= first) idx = i;
  });
  return idx;
}

/** Toutes les suites de choix possibles jusqu'à une fin (pour vérifier le contenu). */
export function allPlayPaths(tree: PlayTree): string[][] {
  const out: string[][] = [];
  const visit = (nodeId: string, acc: string[], seen: Set<string>) => {
    const node = tree.nodes[nodeId];
    if (!node || seen.has(nodeId)) return;
    if (!node.choices?.length) {
      out.push(acc);
      return;
    }
    const nextSeen = new Set(seen).add(nodeId);
    for (const c of node.choices) visit(c.next, [...acc, c.id], nextSeen);
  };
  visit(tree.start, [], new Set());
  return out;
}

/** Erreurs de structure : nœud manquant, sans fin ni choix, inatteignable, ids d'étapes en double… */
export function validatePlayTree(tree: PlayTree): string[] {
  const errors: string[] = [];
  if (!tree.nodes[tree.start]) errors.push(`Nœud de départ introuvable : ${tree.start}`);
  const reachable = new Set<string>();
  const stack = [tree.start];
  while (stack.length) {
    const id = stack.pop()!;
    if (reachable.has(id)) continue;
    reachable.add(id);
    const n = tree.nodes[id];
    if (!n) continue;
    for (const c of n.choices ?? []) {
      if (!tree.nodes[c.next])
        errors.push(`${id} → ${c.id} : nœud suivant introuvable (${c.next})`);
      stack.push(c.next);
    }
  }
  const stepIds = new Set<string>();
  for (const [id, n] of Object.entries(tree.nodes)) {
    if (n.id !== id) errors.push(`Nœud ${id} : id incohérent (${n.id})`);
    if (!reachable.has(id)) errors.push(`Nœud ${id} : jamais atteint`);
    if (!n.choices?.length && !n.ending) errors.push(`Nœud ${id} : ni choix ni fin`);
    if (n.choices?.length && n.ending) errors.push(`Nœud ${id} : choix ET fin`);
    if (n.choices?.length && !n.prompt) errors.push(`Nœud ${id} : choix sans question`);
    for (const s of n.steps) {
      if (stepIds.has(s.id)) errors.push(`Étape en double : ${s.id}`);
      stepIds.add(s.id);
    }
  }
  return errors;
}

const RESULT_STARS: Record<PlayResult, number> = { goal: 3, win: 3, ok: 2, saved: 2, lost: 1 };

/**
 * Étoiles (0 à 3) : selon la fin de l'action, moins une étoile si un choix était risqué.
 * Une action perdue sans aucun bon choix vaut 0.
 */
export function playStars(path: PlayPath): number {
  const ending = currentNode(path).ending;
  if (!ending) return 0;
  const risky = path.choices.some((c) => c.grade === 'risky');
  const anyGood = path.choices.some((c) => c.grade === 'good');
  if (ending.result === 'lost') return anyGood ? 1 : 0;
  return Math.max(1, RESULT_STARS[ending.result] - (risky ? 1 : 0));
}
