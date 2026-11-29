import { create } from 'zustand';
import {
  cloneScenario,
  createScenario,
  type CarryStyle,
  type Scenario,
} from '@hockey-strat/engine';
import { isBuiltinScenario } from '../../content';
import type { ReachDisplay } from '../board/FrameLayer';
import type { ViewPreset } from '../board/viewport';
import { loadPrefs, repository, savePrefs } from '../library/storage';
import { createStarterScenario } from './starter';
import { toast } from '../../shared/ui/Toast';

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
  lastDocId?: string;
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
  /** -1 = mise en place de départ ; sinon index de l'étape éditée. */
  stepIndex: number;
  mode: Mode;
  tool: Tool;
  prefs: Prefs;
  selection: Selection | null;

  /** Applique une modification (avec historique et sauvegarde automatique). */
  apply(fn: (s: Scenario) => Scenario): void;
  load(doc: Scenario, opts?: { stepIndex?: number; mode?: Mode }): void;
  newDoc(): void;
  undo(): void;
  redo(): void;
  setStep(i: number): void;
  setMode(m: Mode): void;
  setTool(t: Tool): void;
  setPrefs(p: Partial<Prefs>): void;
  select(selection: Selection | null): void;
}

const HISTORY_LIMIT = 80;

function initialDoc(prefs: Prefs): Scenario {
  const last = prefs.lastDocId ? repository.get(prefs.lastDocId) : undefined;
  return last ?? createStarterScenario();
}

const initialPrefs = loadPrefs(DEFAULT_PREFS);

export const useEditor = create<EditorState>((set, get) => ({
  doc: initialDoc(initialPrefs),
  past: [],
  future: [],
  stepIndex: -1,
  mode: 'edit',
  tool: 'move',
  prefs: initialPrefs,
  selection: null,

  apply(fn) {
    const { doc, past } = get();
    // Un exemple intégré n'est jamais modifié : on travaille sur une copie personnelle.
    const forked = isBuiltinScenario(doc.id);
    const base = forked ? { ...cloneScenario(doc), title: doc.title } : doc;
    if (forked) toast('Copie enregistrée dans « Mes stratégies »');
    const next = fn(base);
    if (next === base && base === doc) return;
    set({ doc: next, past: [...past, doc].slice(-HISTORY_LIMIT), future: [] });
  },

  load(doc, opts) {
    set({
      doc,
      past: [],
      future: [],
      stepIndex: opts?.stepIndex ?? -1,
      mode: opts?.mode ?? 'edit',
      tool: 'move',
      selection: null,
    });
  },

  newDoc() {
    get().load(
      createScenario({
        title: 'Nouvelle stratégie',
        players: createStarterScenario().players,
        puck: null,
      }),
    );
  },

  undo() {
    const { past, doc, future } = get();
    const prev = past[past.length - 1];
    if (!prev) return;
    set({
      doc: prev,
      past: past.slice(0, -1),
      future: [doc, ...future],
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

// Sauvegarde automatique (stratégies personnelles uniquement) + préférences.
let saveTimer: ReturnType<typeof setTimeout> | undefined;
useEditor.subscribe((state, prev) => {
  if (state.doc !== prev.doc && !isBuiltinScenario(state.doc.id)) {
    clearTimeout(saveTimer);
    const doc = state.doc;
    saveTimer = setTimeout(() => repository.save(doc), 400);
  }
  if (state.prefs !== prev.prefs || state.doc.id !== prev.doc.id) {
    savePrefs({ ...state.prefs, lastDocId: state.doc.id });
  }
});
