import type { Scenario } from '@hockey-strat/engine';
import { parseScenario } from './schema';

/**
 * Dépôt local des stratégies (localStorage). Interface volontairement simple
 * pour pouvoir la remplacer plus tard (cloud, fichiers…).
 */
export interface ScenarioRepository {
  list(): Scenario[];
  get(id: string): Scenario | undefined;
  save(s: Scenario): void;
  remove(id: string): void;
}

const KEY = 'hockey-strat:scenarios:v1';

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function createLocalRepository(storage: Storage | null = safeStorage()): ScenarioRepository {
  let memory: Scenario[] | null = null;
  const read = (): Scenario[] => {
    if (memory) return memory;
    try {
      const raw = storage?.getItem(KEY);
      const arr: unknown = raw ? JSON.parse(raw) : [];
      memory = Array.isArray(arr) ? arr.map(parseScenario).filter((s): s is Scenario => !!s) : [];
    } catch {
      memory = [];
    }
    return memory;
  };
  const write = (list: Scenario[]) => {
    memory = list;
    try {
      storage?.setItem(KEY, JSON.stringify(list));
    } catch {
      /* stockage plein ou indisponible : on garde en mémoire */
    }
  };
  return {
    list: () => [...read()].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)),
    get: (id) => read().find((s) => s.id === id),
    save: (s) => write([s, ...read().filter((x) => x.id !== s.id)]),
    remove: (id) => write(read().filter((x) => x.id !== id)),
  };
}

export const repository = createLocalRepository();

const PREFS_KEY = 'hockey-strat:prefs:v1';
export function loadPrefs<T>(fallback: T): T {
  try {
    const raw = safeStorage()?.getItem(PREFS_KEY);
    return raw ? { ...fallback, ...(JSON.parse(raw) as Partial<T>) } : fallback;
  } catch {
    return fallback;
  }
}
export function savePrefs<T>(prefs: T): void {
  try {
    safeStorage()?.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}
