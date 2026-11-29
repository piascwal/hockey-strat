import {
  useCallback,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import {
  addDrawing,
  removeDrawing,
  simplify,
  type Frame,
  type Scenario,
  type ScenarioTimeline,
  type Vec2,
} from '@hockey-strat/engine';
import type { BoardHandle } from '../board/Board';
import { toast } from '../../shared/ui/Toast';
import { useEditor } from './store';
import {
  applyPlayerDrag,
  applyPuckDrop,
  drawingsHit,
  hitTest,
  pushTracePoint,
  type HitTarget,
} from './interactions';
import { moveMarker } from '@hockey-strat/engine';
import { capturePointer } from '../../shared/pointer';

const LONG_PRESS_MS = 450;
const MOVE_SLOP_PX = 9;

export interface LongPressInfo {
  clientX: number;
  clientY: number;
  world: Vec2;
  target: HitTarget;
}

export interface LiveState {
  /** Scénario temporaire pendant un glisser (aperçu en direct). */
  preview: Scenario | null;
  /** Palet tenu au doigt. */
  puckAt: Vec2 | null;
  /** Trait de stylo en cours. */
  stroke: Vec2[] | null;
}

interface Gesture {
  pointerId: number;
  startClient: { x: number; y: number };
  startWorld: Vec2;
  target: HitTarget;
  timer: ReturnType<typeof setTimeout> | null;
  dragging: boolean;
  cancelled: boolean;
  trace: Vec2[];
}

/**
 * Gestes de l'ardoise, pensés pour le doigt :
 *  - glisser un joueur = le placer (départ) ou dessiner sa trajectoire (étape)
 *  - glisser le palet  = passe / tir / dégagement selon où on le lâche
 *  - appui long        = menu radial d'outils à cet endroit
 *  - stylo             = dessin libre ; gomme = effacer en touchant
 */
export function useEditorGestures(opts: {
  board: RefObject<BoardHandle | null>;
  timeline: ScenarioTimeline;
  frame: Frame;
  onLongPress(info: LongPressInfo): void;
  onTapEmpty(): void;
}) {
  const { board, timeline, frame, onLongPress, onTapEmpty } = opts;
  const gesture = useRef<Gesture | null>(null);
  const [live, setLive] = useState<LiveState>({ preview: null, puckAt: null, stroke: null });

  const reset = useCallback(() => {
    if (gesture.current?.timer) clearTimeout(gesture.current.timer);
    gesture.current = null;
    setLive({ preview: null, puckAt: null, stroke: null });
  }, []);

  const tolerances = () => {
    const ppm = board.current?.pxPerMeter() ?? 10;
    return {
      player: Math.max(1.3, 26 / ppm),
      puck: Math.max(0.9, 20 / ppm),
      drop: Math.max(1.6, 30 / ppm),
    };
  };

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    const st = useEditor.getState();
    if (st.mode !== 'edit') return;
    if (gesture.current) reset();
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const world = board.current?.toWorld(e.clientX, e.clientY) ?? { x: 0, y: 0 };
    const tol = tolerances();
    const target =
      st.tool === 'move'
        ? hitTest(frame, st.doc, world, tol, timeline, st.stepIndex)
        : ({ kind: 'empty' } as const);
    capturePointer(e.currentTarget, e.pointerId);
    const g: Gesture = {
      pointerId: e.pointerId,
      startClient: { x: e.clientX, y: e.clientY },
      startWorld: world,
      target,
      timer: null,
      dragging: false,
      cancelled: false,
      trace: [],
    };
    if (target.kind === 'player') g.trace.push(frame.players[target.id]!.pos);
    else g.trace.push(world);
    g.timer = setTimeout(() => {
      if (!gesture.current || gesture.current.dragging) return;
      gesture.current.cancelled = true;
      if (navigator.vibrate) navigator.vibrate(15);
      setLive({ preview: null, puckAt: null, stroke: null });
      onLongPress({ clientX: e.clientX, clientY: e.clientY, world, target });
    }, LONG_PRESS_MS);
    gesture.current = g;
    if (st.tool === 'pen') setLive({ preview: null, puckAt: null, stroke: [world] });
    if (st.tool === 'eraser') erase(world);
  };

  const erase = (p: Vec2) => {
    const st = useEditor.getState();
    const stepId = st.stepIndex >= 0 ? (st.doc.steps[st.stepIndex]?.id ?? null) : null;
    const hits = drawingsHit(st.doc.drawings, stepId, p, Math.max(0.6, tolerances().puck));
    if (hits.length) st.apply((s) => hits.reduce((acc, id) => removeDrawing(acc, id), s));
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId || g.cancelled) return;
    const st = useEditor.getState();
    const world = board.current?.toWorld(e.clientX, e.clientY) ?? g.startWorld;
    const moved = Math.hypot(e.clientX - g.startClient.x, e.clientY - g.startClient.y);
    if (!g.dragging && moved > MOVE_SLOP_PX) {
      g.dragging = true;
      if (g.timer) clearTimeout(g.timer);
    }
    if (!g.dragging) return;

    if (st.tool === 'pen') {
      if (pushTracePoint(g.trace, world, 0.12)) setLive((l) => ({ ...l, stroke: [...g.trace] }));
      return;
    }
    if (st.tool === 'eraser') {
      erase(world);
      return;
    }
    const t = g.target;
    if (t.kind === 'player') {
      if (pushTracePoint(g.trace, world, st.stepIndex < 0 ? 0.05 : 0.35)) {
        const preview = applyPlayerDrag(
          st.doc,
          timeline,
          st.stepIndex,
          t.id,
          g.trace,
          st.prefs.carryStyle,
          false,
        );
        setLive({ preview, puckAt: null, stroke: null });
      }
    } else if (t.kind === 'puck') {
      setLive({ preview: null, puckAt: world, stroke: null });
    } else if (t.kind === 'marker') {
      setLive({ preview: moveMarker(st.doc, t.id, world), puckAt: null, stroke: null });
    }
  };

  const onPointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    if (g.timer) clearTimeout(g.timer);
    const st = useEditor.getState();
    const world = board.current?.toWorld(e.clientX, e.clientY) ?? g.startWorld;
    if (g.cancelled) return reset();

    if (!g.dragging) {
      // Simple toucher.
      const t = g.target;
      const sel = st.selection;
      if (t.kind === 'player' || t.kind === 'path') {
        const id = t.kind === 'player' ? t.id : t.playerId;
        st.select(sel?.kind === 'player' && sel.id === id ? null : { kind: 'player', id });
      } else if (t.kind === 'puckAction' || (t.kind === 'puck' && st.stepIndex >= 0)) {
        st.select(sel?.kind === 'puck' ? null : { kind: 'puck' });
      } else if (st.tool === 'move') {
        st.select(null);
        onTapEmpty();
      }
      return reset();
    }

    if (st.tool === 'pen') {
      const pts = simplify(g.trace, 0.06);
      const stepId = st.stepIndex >= 0 ? (st.doc.steps[st.stepIndex]?.id ?? null) : null;
      if (pts.length > 1) {
        st.apply((s) =>
          addDrawing(s, {
            stepId,
            points: pts,
            color: st.prefs.penColor,
            width: 0.22,
            arrow: st.prefs.penArrow,
          }),
        );
      }
      return reset();
    }
    const t = g.target;
    if (t.kind === 'player') {
      pushTracePoint(g.trace, world, 0.05);
      const id = t.id;
      st.apply((s) =>
        applyPlayerDrag(s, timeline, st.stepIndex, id, g.trace, st.prefs.carryStyle, true),
      );
      st.select({ kind: 'player', id });
    } else if (t.kind === 'puck') {
      const { scenario, message } = applyPuckDrop(
        st.doc,
        timeline,
        st.stepIndex,
        frame,
        world,
        tolerances().drop,
      );
      st.apply(() => scenario);
      if (message) toast(message);
    } else if (t.kind === 'marker') {
      const id = t.id;
      st.apply((s) => moveMarker(s, id, world));
    }
    reset();
  };

  return {
    live,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: reset },
  };
}
