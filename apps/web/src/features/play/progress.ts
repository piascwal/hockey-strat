import {
  allPlayPaths,
  currentNode,
  playStars,
  walkTree,
  type PlayResult,
  type PlayTree,
} from '@hockey-strat/engine';

/**
 * Progression de l'enfant dans « Jouer l'action », enregistrée sur l'appareil (localStorage) :
 * pour chaque action, les étoiles et les choix faits à chaque partie terminée.
 */

/** Une partie terminée. */
export interface PlayAttempt {
  readonly choiceIds: readonly string[];
  readonly stars: number;
  readonly result: PlayResult;
  /** Date (ms). */
  readonly at: number;
}

export interface TreeProgress {
  /** Meilleur nombre d'étoiles obtenu. */
  readonly best: number;
  /** Choix de la meilleure partie. */
  readonly bestChoiceIds: readonly string[];
  /** Nombre de parties terminées. */
  readonly attempts: number;
  /** Dernières parties, la plus récente d'abord. */
  readonly history: readonly PlayAttempt[];
}

export type PlayProgress = Readonly<Record<string, TreeProgress>>;

/** new : jamais terminée ; mastered : meilleur score possible atteint ; retry : à retravailler. */
export type TreeStatus = 'new' | 'mastered' | 'retry';

const KEY = 'hockey-strat:play-progress:v1';
const HISTORY_MAX = 10;

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isIds = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string');

function parseAttempt(v: unknown): PlayAttempt | null {
  if (!v || typeof v !== 'object') return null;
  const a = v as Record<string, unknown>;
  if (!isIds(a.choiceIds) || !isNum(a.stars) || !isNum(a.at) || typeof a.result !== 'string') {
    return null;
  }
  return { choiceIds: a.choiceIds, stars: a.stars, result: a.result as PlayResult, at: a.at };
}

function parseTree(v: unknown): TreeProgress | null {
  if (!v || typeof v !== 'object') return null;
  const t = v as Record<string, unknown>;
  if (!isNum(t.best) || !isNum(t.attempts) || !isIds(t.bestChoiceIds)) return null;
  const history = Array.isArray(t.history)
    ? t.history.map(parseAttempt).filter((a): a is PlayAttempt => !!a)
    : [];
  return { best: t.best, attempts: t.attempts, bestChoiceIds: t.bestChoiceIds, history };
}

export function loadProgress(storage: Storage | null = safeStorage()): PlayProgress {
  try {
    const raw = storage?.getItem(KEY);
    const obj: unknown = raw ? JSON.parse(raw) : {};
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
    const out: Record<string, TreeProgress> = {};
    for (const [id, v] of Object.entries(obj)) {
      const t = parseTree(v);
      if (t) out[id] = t;
    }
    return out;
  } catch {
    return {};
  }
}

function saveProgress(p: PlayProgress, storage: Storage | null): void {
  try {
    storage?.setItem(KEY, JSON.stringify(p));
  } catch {
    /* stockage plein ou indisponible : tant pis, la partie reste jouée */
  }
}

/** Ajoute une partie terminée à la progression (fonction pure). */
export function addAttempt(
  progress: PlayProgress,
  treeId: string,
  attempt: PlayAttempt,
): PlayProgress {
  const prev = progress[treeId];
  const better = !prev || attempt.stars > prev.best;
  return {
    ...progress,
    [treeId]: {
      best: better ? attempt.stars : prev.best,
      bestChoiceIds: better ? attempt.choiceIds : prev.bestChoiceIds,
      attempts: (prev?.attempts ?? 0) + 1,
      history: [attempt, ...(prev?.history ?? [])].slice(0, HISTORY_MAX),
    },
  };
}

/** Enregistre une partie terminée de l'action ; renvoie la progression mise à jour. */
export function recordAttempt(
  tree: PlayTree,
  choiceIds: readonly string[],
  storage: Storage | null = safeStorage(),
  now = Date.now(),
): PlayProgress {
  const path = walkTree(tree, choiceIds);
  const ending = currentNode(path).ending;
  const progress = loadProgress(storage);
  if (!ending) return progress;
  const next = addAttempt(progress, tree.id, {
    choiceIds: path.choices.map((c) => c.id),
    stars: playStars(path),
    result: ending.result,
    at: now,
  });
  saveProgress(next, storage);
  return next;
}

export function clearProgress(storage: Storage | null = safeStorage()): void {
  try {
    storage?.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

const maxCache = new WeakMap<PlayTree, number>();
/** Meilleur nombre d'étoiles possible dans cette action (certaines fins valent 2 au mieux). */
export function maxStars(tree: PlayTree): number {
  let m = maxCache.get(tree);
  if (m === undefined) {
    m = Math.max(0, ...allPlayPaths(tree).map((ids) => playStars(walkTree(tree, ids))));
    maxCache.set(tree, m);
  }
  return m;
}

export function treeStatus(tree: PlayTree, progress: PlayProgress): TreeStatus {
  const p = progress[tree.id];
  if (!p) return 'new';
  return p.best >= maxStars(tree) ? 'mastered' : 'retry';
}
