import {
  clampToSurface,
  distance,
  distanceToSegment,
  extendMove,
  goalNear,
  setPuckAction,
  setStartPosition,
  setStartPuck,
  shotTargetIn,
  simplify,
  type CarryStyle,
  type Frame,
  type Scenario,
  type ScenarioTimeline,
  type Vec2,
  type Drawing,
} from '@hockey-strat/engine';
import { releaseDelay } from './puckActions';

/**
 * Traduction des gestes en opérations sur le scénario (logique pure, testable).
 * L'interface ne fait que collecter les points du doigt et appeler ces fonctions.
 */

export type HitTarget =
  | { kind: 'player'; id: string }
  | { kind: 'puck' }
  | { kind: 'marker'; id: string }
  /** Trajet d'un joueur dessiné dans l'étape courante. */
  | { kind: 'path'; playerId: string }
  /** Flèche de passe / tir / palet libre de l'étape courante. */
  | { kind: 'puckAction' }
  | { kind: 'empty' };

export function hitTest(
  frame: Frame,
  scenario: Scenario,
  p: Vec2,
  tolerance: { player: number; puck: number },
  timeline?: ScenarioTimeline,
  stepIndex = -1,
): HitTarget {
  let best: { id: string; d: number } | null = null;
  for (const [id, pf] of Object.entries(frame.players)) {
    const d = distance(pf.pos, p);
    if (d <= tolerance.player && (!best || d < best.d)) best = { id, d };
  }
  const puckD = frame.puck ? distance(frame.puck.pos, p) : Infinity;
  if (puckD <= tolerance.puck && (!best || puckD < best.d)) return { kind: 'puck' };
  if (best) return { kind: 'player', id: best.id };
  const marker = scenario.markers.find((m) => distance(m.pos, p) <= tolerance.puck);
  if (marker) return { kind: 'marker', id: marker.id };
  const step = timeline?.steps[stepIndex];
  if (step) {
    const near = (pts: readonly Vec2[]) => polylineDistance(pts, p) <= tolerance.puck * 0.8;
    const a = step.puck;
    if (a.type !== 'none') {
      const to = a.type === 'shot' ? a.target : a.to ? (frame.players[a.to]?.pos ?? null) : null;
      const pts = a.path ? a.path.points : to ? [a.origin, to] : [];
      if (pts.length > 1 && near(pts)) return { kind: 'puckAction' };
    }
    for (const [id, m] of step.moves) {
      if (near(m.path.points)) return { kind: 'path', playerId: id };
    }
  }
  return { kind: 'empty' };
}

function polylineDistance(points: readonly Vec2[], p: Vec2): number {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    best = Math.min(best, distanceToSegment(p, points[i - 1]!, points[i]!));
  }
  return best;
}

export function playerAt(
  frame: Frame,
  p: Vec2,
  tolerance: number,
  exclude?: string,
): string | null {
  let best: { id: string; d: number } | null = null;
  for (const [id, pf] of Object.entries(frame.players)) {
    if (id === exclude) continue;
    const d = Math.min(distance(pf.pos, p), distance(pf.stick.blade, p));
    if (d <= tolerance && (!best || d < best.d)) best = { id, d };
  }
  return best?.id ?? null;
}

/** Ajoute un point au tracé si le doigt s'est assez déplacé. */
export function pushTracePoint(trace: Vec2[], p: Vec2, minSpacing: number): boolean {
  const last = trace[trace.length - 1];
  if (last && distance(last, p) < minSpacing) return false;
  trace.push(p);
  return true;
}

/** Déplacement d'un joueur : repositionnement au départ, ou trajectoire dans une étape. */
export function applyPlayerDrag(
  doc: Scenario,
  timeline: ScenarioTimeline,
  stepIndex: number,
  playerId: string,
  trace: readonly Vec2[],
  carryStyle: CarryStyle,
  final: boolean,
): Scenario {
  const surface = timeline.surface;
  const last = trace[trace.length - 1];
  if (!last) return doc;
  if (stepIndex < 0) return setStartPosition(doc, playerId, clampToSurface(surface, last));
  const step = doc.steps[stepIndex];
  if (!step) return doc;
  const pts = (final ? simplify(trace, 0.18) : trace)
    .slice(1)
    .map((q) => clampToSurface(surface, q));
  if (pts.length === 0) return doc;
  const isCarrier = timeline.stateBeforeStep(stepIndex).carrier === playerId;
  const existing = step.moves[playerId];
  return extendMove(
    doc,
    step.id,
    playerId,
    pts,
    existing ? {} : isCarrier ? { style: carryStyle } : {},
  );
}

/**
 * Lâcher du palet :
 *  - sur un joueur → passe (ou récupération si palet libre)
 *  - dans/près d'une cage → tir
 *  - ailleurs → palet qui glisse (dégagement)
 */
export function applyPuckDrop(
  doc: Scenario,
  timeline: ScenarioTimeline,
  stepIndex: number,
  endFrame: Frame,
  drop: Vec2,
  tolerance: number,
): { scenario: Scenario; message: string } {
  const surface = timeline.surface;
  if (stepIndex < 0) {
    const target = playerAt(endFrame, drop, tolerance);
    if (target) return { scenario: setStartPuck(doc, { carrier: target }), message: 'Palet donné' };
    return {
      scenario: setStartPuck(doc, { pos: clampToSurface(surface, drop) }),
      message: 'Palet posé',
    };
  }
  const step = doc.steps[stepIndex];
  if (!step) return { scenario: doc, message: '' };
  const startCarrier = timeline.stateBeforeStep(stepIndex).carrier;
  const target = playerAt(endFrame, drop, tolerance, undefined);
  if (target) {
    if (target === startCarrier)
      return { scenario: setPuckAction(doc, step.id, null), message: 'Action du palet effacée' };
    if (startCarrier)
      return {
        scenario: setPuckAction(doc, step.id, {
          type: 'pass',
          to: target,
          delay: releaseDelay(timeline, stepIndex, startCarrier),
        }),
        message: 'Passe !',
      };
    return {
      scenario: setPuckAction(doc, step.id, { type: 'take', by: target }),
      message: 'Palet récupéré',
    };
  }
  const goal = goalNear(surface, drop);
  if (goal && startCarrier) {
    return {
      scenario: setPuckAction(doc, step.id, {
        type: 'shot',
        target: shotTargetIn(goal, drop),
        delay: releaseDelay(timeline, stepIndex, startCarrier),
      }),
      message: 'Tir !',
    };
  }
  return {
    scenario: setPuckAction(doc, step.id, {
      type: 'loose',
      path: [clampToSurface(surface, drop, 0.4)],
    }),
    message: startCarrier ? 'Palet envoyé' : 'Palet déplacé',
  };
}

export function drawingsHit(
  drawings: readonly Drawing[],
  stepId: string | null,
  p: Vec2,
  tolerance: number,
): string[] {
  return drawings
    .filter((d) => d.stepId === stepId || d.stepId === null)
    .filter((d) => {
      for (let i = 1; i < d.points.length; i++) {
        if (distanceToSegment(p, d.points[i - 1]!, d.points[i]!) <= tolerance) return true;
      }
      return d.points.length === 1 && distance(d.points[0]!, p) <= tolerance;
    })
    .map((d) => d.id);
}

/** Image affichée en édition : la position À LA FIN de l'étape (résultat de l'étape). */
export function editFrame(timeline: ScenarioTimeline, stepIndex: number): Frame {
  if (stepIndex < 0) return timeline.frameAt(0);
  const step = timeline.steps[stepIndex];
  if (!step) return timeline.frameAt(timeline.duration);
  return timeline.frameAt(step.startTime + step.duration);
}
