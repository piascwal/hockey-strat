import { create } from 'zustand';
import { cloneScenario, createId, type CarryStyle, type Scenario } from '@hockey-strat/engine';
import { isBuiltinScenario } from '../../content';
import type { ReachDisplay } from '../board/FrameLayer';
import type { ViewPreset } from '../board/viewport';
import { parseScenario } from '../library/schema';
import { loadPrefs, repository, savePrefs } from '../library/storage';
import { createStarterScenario } from './starter';

export type Tool = 'move' | 'pen' | 'eraser';
export type Mode = 'edit' | 'play';

/** Élément sélectionné sur l'étape courante : un joueur (et son trajet) ou l'action du palet. */
export type Selection = { kind: 'player'; id: string } | { kind: 'puck' };

export interface Prefs {
  reach: ReachDisplay;
  view: ViewPreset;
  notation: boolean;
  carryStyle: CarryStyle;
  penColor: string;
  penArrow: boolean;
  speed: number;
  stepByStep: boolean;
  seenHelp?: boolean;
}

const DEFAULT_PREFS: Prefs = {
  reach: 'opponents',
  view: 'full',
  notation: true,
  carryStyle: 'small',
  penColor: '#10233d',
  penArrow: true,
  speed: 1,
  stepByStep: false,
};

interface EditorState {
  doc: Scenario;
  past: Scenario[];
  future: Scenario[];
  /** Id de la stratégie dans « Mes stratégies » (null = jamais enregistrée). */
  savedId: string | null;
  /** Modifications non enregistrées. */
  dirty: boolean;
  /** -1 = mise en place de départ ; sinon index de l'étape éditée. */
  stepIndex: number;
  mode: Mode;
  tool: Tool;
  prefs: Prefs;
  selection: Selection | null;

  /** Applique une modification (avec historique). Rien n'est enregistré sans le demander. */
  apply(fn: (s: Scenario) => Scenario): void;
  /** Ouvre une ardoise (remplace l'ardoise en cours : vérifier `dirty` avant, cf. confirmDiscard). */
  load(doc: Scenario, opts?: { stepIndex?: number; mode?: Mode }): void;
  /** Enregistre dans « Mes stratégies » (une première fois avec un nom, ensuite on écrase ; ou en copie). */
  save(title?: string, asCopy?: boolean): Scenario;
  undo(): void;
  redo(): void;
  setStep(i: number): void;
  setMode(m: Mode): void;
  setTool(t: Tool): void;
  setPrefs(p: Partial<Prefs>): void;
  select(selection: Selection | null): void;
}

const HISTORY_LIMIT = 80;
const DRAFT_KEY = 'hockey-strat:draft:v1';

interface Draft {
  doc: Scenario;
  savedId: string | null;
  dirty: boolean;
}

/** L'ardoise en cours survit à un rechargement de la page (sans encombrer « Mes stratégies »). */
function loadDraft(): Draft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) {
      const d = JSON.parse(raw) as { doc: unknown; savedId?: string | null; dirty?: boolean };
      const doc = parseScenario(d.doc);
      if (doc) return { doc, savedId: d.savedId ?? null, dirty: !!d.dirty };
    }
  } catch {
    /* brouillon illisible : on repart d'une ardoise neuve */
  }
  return { doc: createStarterScenario(), savedId: null, dirty: false };
}

function savedIdFor(doc: Scenario): string | null {
  return repository.get(doc.id) ? doc.id : null;
}

const initialDraft = loadDraft();

export const useEditor = create<EditorState>((set, get) => ({
  doc: initialDraft.doc,
  past: [],
  future: [],
  savedId: initialDraft.savedId,
  dirty: initialDraft.dirty,
  stepIndex: -1,
  mode: 'edit',
  tool: 'move',
  prefs: loadPrefs(DEFAULT_PREFS),
  selection: null,

  apply(fn) {
    const { doc, past } = get();
    const next = fn(doc);
    if (next === doc) return;
    set({ doc: next, past: [...past, doc].slice(-HISTORY_LIMIT), future: [], dirty: true });
  },

  load(doc, opts) {
    set({
      doc,
      past: [],
      future: [],
      savedId: savedIdFor(doc),
      dirty: false,
      stepIndex: opts?.stepIndex ?? -1,
      mode: opts?.mode ?? 'edit',
      tool: 'move',
      selection: null,
    });
  },

  save(title, asCopy) {
    const { doc, savedId } = get();
    const name = title?.trim() || doc.title;
    // Exemple intégré, ardoise jamais enregistrée ou copie : nouvelle stratégie avec son propre id.
    const needsNewId = asCopy || !savedId || isBuiltinScenario(doc.id);
    const base = needsNewId ? { ...cloneScenario(doc), id: createId('sc') } : doc;
    const saved: Scenario = { ...base, title: name, updatedAt: Date.now() };
    repository.save(saved);
    set({ doc: saved, savedId: saved.id, dirty: false });
    return saved;
  },

  undo() {
    const { past, doc, future } = get();
    const prev = past[past.length - 1];
    if (!prev) return;
    set({
      doc: prev,
      past: past.slice(0, -1),
      future: [doc, ...future],
      dirty: true,
      stepIndex: clampStep(get().stepIndex, prev),
    });
  },

  redo() {
    const { past, doc, future } = get();
    const next = future[0];
    if (!next) return;
    set({
      doc: next,
      past: [...past, doc],
      future: future.slice(1),
      dirty: true,
      stepIndex: clampStep(get().stepIndex, next),
    });
  },

  setStep(i) {
    set({ stepIndex: clampStep(i, get().doc), mode: 'edit', selection: null });
  },
  setMode(mode) {
    set({ mode, selection: null });
  },
  setTool(tool) {
    set({ tool });
  },
  setPrefs(p) {
    set({ prefs: { ...get().prefs, ...p } });
  },
  select(selection) {
    set({ selection });
  },
}));

function clampStep(i: number, doc: Scenario): number {
  return Math.max(-1, Math.min(doc.steps.length - 1, i));
}

// Brouillon de l'ardoise en cours + préférences (stockage local, jamais dans « Mes stratégies »).
let draftTimer: ReturnType<typeof setTimeout> | undefined;
useEditor.subscribe((state, prev) => {
  if (state.doc !== prev.doc || state.dirty !== prev.dirty || state.savedId !== prev.savedId) {
    clearTimeout(draftTimer);
    const draft: Draft = { doc: state.doc, savedId: state.savedId, dirty: state.dirty };
    draftTimer = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      } catch {
        /* stockage indisponible */
      }
    }, 300);
  }
  if (state.prefs !== prev.prefs) savePrefs(state.prefs);
});
