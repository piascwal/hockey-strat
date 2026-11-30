import { easings, rampProgress } from '../math/easing';
import { pointAtDistance, samplePath, tangentAtDistance, type SampledPath } from '../math/path';
import {
  angleOf,
  clamp,
  distance,
  fromAngle,
  lerp,
  lerpAngle,
  normalize,
  sub,
  add,
  scale,
  type Vec2,
} from '../math/vec';
import {
  BODY,
  DEFAULT_CARRY_STYLE,
  PHYSICS,
  STICK,
  naturalSpeed,
  reachOf,
} from '../model/defaults';
import type { CarryStyle, Player, PuckAction, Scenario, Step, TeamSide } from '../model/types';
import { getSurface, goalAttackedBy, goalContaining } from '../surface/registry';
import type { GoalSpec, SurfaceSpec } from '../surface/types';
import type {
  Frame,
  FrameSource,
  PlayerFrame,
  PuckFrame,
  RosterEntry,
  TimelineEvent,
} from './frame';
import { computeStick, puckOnBlade } from './stick';
import { clamp01 } from './util';

/** État figé au début (ou à la fin) d'une étape. */
export interface StepState {
  readonly positions: Readonly<Record<string, Vec2>>;
  readonly facings: Readonly<Record<string, number>>;
  readonly carrier: string | null;
  /** Position du palet s'il n'est pas porté. */
  readonly puckPos: Vec2 | null;
}

interface CompiledMove {
  readonly path: SampledPath;
  readonly start: number;
  readonly duration: number;
  readonly style: CarryStyle;
  readonly backwards: boolean;
  /** Accélère au départ (false = arrive lancé de l'étape précédente). */
  readonly rampIn: boolean;
  /** Freine à l'arrivée (false = enchaîne sur l'étape suivante). */
  readonly rampOut: boolean;
  /** Dribble continu avec l'étape précédente / suivante (même style, sans arrêt). */
  readonly dribbleIn: boolean;
  readonly dribbleOut: boolean;
}

type CompiledPuck =
  | { readonly type: 'none' }
  | {
      readonly type: 'pass' | 'shot' | 'take' | 'loose';
      readonly start: number;
      readonly end: number;
      readonly from: string | null;
      /** Receveur final (passe, récupération, ramassage). */
      readonly to: string | null;
      readonly target: Vec2 | null;
      readonly path: SampledPath | null;
      /** Position réelle du palet au début de l'action (calculée à la compilation). */
      readonly origin: Vec2;
    };

export interface CompiledStep {
  readonly index: number;
  readonly step: Step;
  readonly startTime: number;
  readonly duration: number;
  readonly start: StepState;
  end: StepState;
  readonly moves: ReadonlyMap<string, CompiledMove>;
  /** Porteurs qui protègent le palet pendant cette étape (corps entre le palet et l'adversaire). */
  readonly protect: ReadonlySet<string>;
  readonly puck: CompiledPuck;
}

export interface TimelineWarning {
  readonly stepIndex: number;
  readonly message: string;
}

/**
 * Transforme un scénario (description par étapes) en une fonction du temps.
 * Toute l'évaluation est déterministe et sans état : frameAt(t) peut être appelée
 * dans n'importe quel ordre (lecture, retour arrière, curseur…).
 */
export class ScenarioTimeline implements FrameSource {
  readonly surface: SurfaceSpec;
  readonly surfaceId: string;
  readonly roster: readonly RosterEntry[];
  readonly steps: CompiledStep[] = [];
  readonly events: TimelineEvent[] = [];
  readonly warnings: TimelineWarning[] = [];
  readonly initial: StepState;
  private readonly players = new Map<string, Player>();

  constructor(readonly scenario: Scenario) {
    this.surface = getSurface(scenario.surface);
    this.surfaceId = this.surface.id;
    for (const p of scenario.players) this.players.set(p.id, p);
    this.roster = scenario.players.map((p) => ({
      id: p.id,
      team: p.team,
      role: p.role,
      label: p.label,
      focus: p.focus,
      reach: reachOf(p),
    }));
    this.initial = this.initialState();
    let t = 0;
    let state = this.initial;
    scenario.steps.forEach((step, index) => {
      const compiled = this.compileStep(step, index, t, state);
      this.steps.push(compiled);
      compiled.end = this.stateAt(compiled, compiled.duration);
      this.collectEvents(compiled);
      state = compiled.end;
      t += compiled.duration;
    });
  }

  get duration(): number {
    const last = this.steps[this.steps.length - 1];
    return last ? last.startTime + last.duration : 0;
  }

  get stops(): number[] {
    return this.steps.map((s) => s.startTime + s.duration);
  }

  /** Début de l'étape i (i = steps.length → fin). */
  stepStartTime(i: number): number {
    if (i <= 0) return 0;
    if (i >= this.steps.length) return this.duration;
    return this.steps[i]!.startTime;
  }

  /** État au début de l'étape i (i = steps.length → état final). */
  stateBeforeStep(i: number): StepState {
    if (i <= 0 || this.steps.length === 0) return this.initial;
    if (i >= this.steps.length) return this.steps[this.steps.length - 1]!.end;
    return this.steps[i]!.start;
  }

  stepIndexAt(t: number): number {
    if (this.steps.length === 0 || t < 0) return -1;
    let lo = 0;
    let hi = this.steps.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.steps[mid]!.startTime <= t) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  frameAt(t: number): Frame {
    const time = clamp(t, 0, this.duration);
    const loc = this.locate(time);
    const players: Record<string, PlayerFrame> = {};
    for (const p of this.scenario.players) {
      players[p.id] = this.playerFrame(p, loc);
    }
    const puck = this.puckFrame(loc, players);
    const { threats, warnings } = this.computeThreats(loc, puck, players);
    return {
      t: time,
      players,
      puck,
      threats,
      warnings,
      stepIndex: loc.step ? loc.step.index : -1,
      stepProgress: loc.step && loc.step.duration > 0 ? loc.local / loc.step.duration : 0,
    };
  }

  // ---------------------------------------------------------------------------
  // Compilation

  private initialState(): StepState {
    const positions: Record<string, Vec2> = {};
    const facings: Record<string, number> = {};
    for (const p of this.scenario.players) {
      positions[p.id] = p.pos;
      facings[p.id] = p.facing ?? defaultFacing(p.team);
    }
    const puck = this.scenario.puck;
    let carrier: string | null = null;
    let puckPos: Vec2 | null = null;
    if (puck && 'carrier' in puck && this.players.has(puck.carrier)) carrier = puck.carrier;
    else if (puck && 'pos' in puck) puckPos = puck.pos;
    return { positions, facings, carrier, puckPos };
  }

  private compileStep(
    step: Step,
    index: number,
    startTime: number,
    start: StepState,
  ): CompiledStep {
    const moves = new Map<string, CompiledMove>();
    const protect = new Set<string>();
    const action = this.validateAction(step.puck, start, index);
    const carriers = new Set<string>();
    if (start.carrier) carriers.add(start.carrier);
    if (action && action.type === 'take') carriers.add(action.by);
    if (action && action.type === 'pass') carriers.add(action.to);
    if (action && action.type === 'loose' && action.pickup) carriers.add(action.pickup);

    // 1. Vitesses naturelles (selon le rôle, le palet, le style).
    type Raw = {
      path: SampledPath;
      start: number;
      natural: number;
      style: CarryStyle;
      backwards: boolean;
      fixedSpeed: boolean;
    };
    const raw = new Map<string, Raw>();
    let movesEnd = 0;
    for (const [playerId, move] of Object.entries(step.moves)) {
      const player = this.players.get(playerId);
      const from = start.positions[playerId];
      if (player && move.style === 'protect') protect.add(playerId);
      if (!player || !from || move.path.length === 0) continue;
      const path = samplePath([from, ...move.path]);
      if (path.length < 0.05) continue;
      const style = move.style ?? DEFAULT_CARRY_STYLE;
      const backwards = move.backwards ?? false;
      const speed =
        move.speed ?? naturalSpeed(player.role, carriers.has(playerId), style, backwards);
      const delay = Math.max(0, move.delay ?? 0);
      // Les gardiens réagissent à leur rythme : ils ne sont pas synchronisés avec les joueurs de champ.
      const fixedSpeed = move.speed !== undefined || player.role === 'goalie';
      raw.set(playerId, {
        path,
        start: delay,
        natural: path.length / speed,
        style,
        backwards,
        fixedSpeed,
      });
      movesEnd = Math.max(movesEnd, delay + path.length / speed);
    }

    // 2. Qui enchaîne sans s'arrêter avec l'étape précédente / suivante ?
    const prevStep = this.steps[index - 1];
    const nextRaw = this.scenario.steps[index + 1];
    const continuesOut = (id: string) => {
      const n = nextRaw?.moves[id];
      return !!n && n.path.length > 0 && !(n.delay && n.delay > 0);
    };
    const continuesIn = (id: string, r: Raw) => {
      const pm = prevStep?.moves.get(id);
      return !!pm && r.start === 0 && !pm.rampOut;
    };
    const anyContinue = [...raw.keys()].some(continuesOut);

    // 3. Durée de l'étape : pas de pause finale si quelqu'un continue de bouger.
    const hold = anyContinue ? 0 : PHYSICS.stepHold;
    let duration = step.duration ?? Math.max(PHYSICS.minStepDuration, movesEnd + hold);

    // 4. Tout le monde arrive en même temps (un trajet court est parcouru plus lentement).
    const syncEnd = anyContinue ? duration : Math.min(movesEnd, duration);
    const timed = new Map<string, { start: number; duration: number }>();
    for (const [id, r] of raw) {
      let d = r.fixedSpeed ? r.natural : syncEnd - r.start;
      d = Math.max(0.2, Math.min(d, duration - r.start));
      timed.set(id, { start: r.start, duration: d });
    }

    const buildMoves = (finalDuration: number) => {
      for (const [id, r] of raw) {
        const t = timed.get(id)!;
        const endsAtStepEnd = Math.abs(t.start + t.duration - finalDuration) < 1e-3;
        const cin = continuesIn(id, r);
        const cout = continuesOut(id) && endsAtStepEnd;
        const pm = prevStep?.moves.get(id);
        const nextStyle = nextRaw?.moves[id]?.style ?? DEFAULT_CARRY_STYLE;
        moves.set(id, {
          path: r.path,
          start: t.start,
          duration: t.duration,
          style: r.style,
          backwards: r.backwards,
          rampIn: !cin,
          rampOut: !cout,
          dribbleIn: cin && pm?.style === r.style,
          dribbleOut: cout && nextStyle === r.style,
        });
      }
    };
    buildMoves(duration);

    const partial: CompiledStep = {
      index,
      step,
      startTime,
      duration,
      start,
      end: start,
      moves,
      protect,
      puck: { type: 'none' },
    };

    if (!action) return partial;

    // Origine réelle du palet (palette du porteur, ou palet libre) au moment de l'action.
    const delay = Math.max(0, action.delay ?? 0);
    const origin = this.truePuckPos(this.locAt(partial, Math.min(delay, duration)));
    const puck = this.compileAction(action, partial, origin);
    const actionEnd = puck.type === 'none' ? 0 : puck.end;
    if (actionEnd + PHYSICS.stepHold > duration) {
      duration =
        step.duration !== undefined ? Math.max(duration, actionEnd) : actionEnd + PHYSICS.stepHold;
      // L'étape s'allonge : ceux qui avaient fini avant freinent normalement.
      buildMoves(duration);
    }
    return { ...partial, duration, puck };
  }

  private validateAction(
    action: PuckAction | undefined,
    start: StepState,
    index: number,
  ): PuckAction | null {
    if (!action) return null;
    const warn = (message: string) => this.warnings.push({ stepIndex: index, message });
    switch (action.type) {
      case 'pass':
        if (!start.carrier) return (warn('Passe sans porteur de palet'), null);
        if (!this.players.has(action.to) || action.to === start.carrier)
          return (warn('Receveur invalide'), null);
        return action;
      case 'shot':
        if (!start.carrier) return (warn('Tir sans porteur de palet'), null);
        return action;
      case 'take':
        if (!this.players.has(action.by)) return (warn('Joueur inconnu'), null);
        if (action.by === start.carrier) return null;
        return action;
      case 'loose':
        if (action.path.length === 0) return null;
        return action;
    }
  }

  private compileAction(action: PuckAction, step: CompiledStep, origin: Vec2): CompiledPuck {
    const from = step.start.carrier;
    const delay = Math.max(0, action.delay ?? 0);
    switch (action.type) {
      case 'pass': {
        const speed = action.speed ?? PHYSICS.passSpeed;
        // Point fixe : le receveur peut bouger pendant que la passe voyage.
        let travel = distance(origin, this.bodyAt(action.to, step, delay)) / speed;
        for (let i = 0; i < 4; i++) {
          travel = distance(origin, this.bodyAt(action.to, step, delay + travel)) / speed;
        }
        travel = Math.max(0.25, travel);
        return {
          type: 'pass',
          start: delay,
          end: delay + travel,
          from,
          to: action.to,
          target: null,
          path: null,
          origin,
        };
      }
      case 'shot': {
        const speed = action.speed ?? PHYSICS.shotSpeed;
        const travel = Math.max(0.2, distance(origin, action.target) / speed);
        return {
          type: 'shot',
          start: delay,
          end: delay + travel,
          from,
          to: null,
          target: action.target,
          path: null,
          origin,
        };
      }
      case 'take':
        return {
          type: 'take',
          start: delay,
          end: delay + PHYSICS.takeDuration,
          from,
          to: action.by,
          target: null,
          path: null,
          origin,
        };
      case 'loose': {
        const path = samplePath([origin, ...action.path]);
        const speed = action.speed ?? PHYSICS.looseSpeed;
        const travel = Math.max(0.2, path.length / speed);
        return {
          type: 'loose',
          start: delay,
          end: delay + travel,
          from,
          to: action.pickup && this.players.has(action.pickup) ? action.pickup : null,
          target: null,
          path,
          origin,
        };
      }
    }
  }

  private collectEvents(step: CompiledStep): void {
    const p = step.puck;
    if (p.type === 'none') return;
    const fromTeam = p.from ? this.players.get(p.from)?.team : undefined;
    const t0 = step.startTime + p.start;
    const t1 = step.startTime + p.end;
    if (p.type === 'pass')
      this.events.push({ type: 'pass', t: t0, team: fromTeam, playerId: p.from ?? undefined });
    if (p.type === 'shot' && p.target) {
      this.events.push({ type: 'shot', t: t0, team: fromTeam, playerId: p.from ?? undefined });
      const goal = goalContaining(this.surface, p.target);
      if (goal)
        this.events.push({
          type: 'goal',
          t: t1,
          team: goal.attackedBy,
          playerId: p.from ?? undefined,
        });
    }
    if ((p.type === 'take' || p.type === 'loose') && p.to) {
      const toPlayer = this.players.get(p.to);
      const prevTeam = fromTeam;
      if (toPlayer && prevTeam && toPlayer.team !== prevTeam) {
        this.events.push({
          type: toPlayer.role === 'goalie' ? 'save' : 'steal',
          t: t1,
          team: toPlayer.team,
          playerId: p.to,
        });
      }
    }
  }

  private stateAt(step: CompiledStep, local: number): StepState {
    const loc = { step, local, global: step.startTime + local };
    const positions: Record<string, Vec2> = {};
    const facings: Record<string, number> = {};
    for (const p of this.scenario.players) {
      positions[p.id] = this.body(p, loc);
      facings[p.id] = this.facing(p, loc);
    }
    const carrier = this.carrierAt(loc);
    return { positions, facings, carrier, puckPos: carrier ? null : this.truePuckPos(loc) };
  }

  // ---------------------------------------------------------------------------
  // Évaluation

  private locate(t: number): Loc {
    const idx = this.stepIndexAt(t);
    if (idx < 0) return { step: null, local: 0, global: t };
    const step = this.steps[idx]!;
    return { step, local: clamp(t - step.startTime, 0, step.duration), global: t };
  }

  private locAt(step: CompiledStep, local: number): Loc {
    return { step, local, global: step.startTime + local };
  }

  /** Position à un temps global, en restant dans les étapes déjà compilées. */
  private locGlobal(t: number, current: CompiledStep): Loc {
    if (t >= current.startTime)
      return this.locAt(current, Math.min(t - current.startTime, current.duration));
    return this.locate(Math.max(0, t));
  }

  private bodyAt(id: string, step: CompiledStep, local: number): Vec2 {
    const p = this.players.get(id);
    return p ? this.body(p, this.locAt(step, local)) : { x: 0, y: 0 };
  }

  private moveProgress(m: CompiledMove, local: number): number {
    return clamp01((local - m.start) / m.duration);
  }

  private body(p: Player, loc: Loc): Vec2 {
    const step = loc.step;
    if (!step) return this.initial.positions[p.id] ?? p.pos;
    const startPos = step.start.positions[p.id] ?? p.pos;
    const m = step.moves.get(p.id);
    if (m) {
      const u = rampProgress(this.moveProgress(m, loc.local), m.rampIn, m.rampOut);
      return pointAtDistance(m.path, m.path.length * u);
    }
    if (this.isAutoGuarding(p, step)) {
      const anchor = this.puckAnchor(this.locGlobal(loc.global - PHYSICS.goalieLag, step));
      if (!anchor) return startPos;
      const guard = guardPoint(this.ownGoal(p.team), anchor);
      const w = easings.inOut(clamp01(loc.local / PHYSICS.goalieBlend));
      return lerp(startPos, guard, w);
    }
    return startPos;
  }

  private isAutoGuarding(p: Player, step: CompiledStep): boolean {
    if (p.role !== 'goalie' || p.autoGuard === false) return false;
    // Un déplacement explicite (même nul : « reste là ») désactive le placement automatique.
    if (step.moves.has(p.id) || step.step.moves[p.id]) return false;
    if (step.start.carrier === p.id) return false;
    const a = step.puck;
    if (a.type !== 'none' && (a.to === p.id || a.from === p.id)) return false;
    return true;
  }

  private ownGoal(team: TeamSide): GoalSpec {
    return goalAttackedBy(this.surface, team === 'home' ? 'away' : 'home');
  }

  /** Qui contrôle le palet à cet instant (null = palet libre ou en vol). */
  private carrierAt(loc: Loc): string | null {
    const step = loc.step;
    if (!step) return this.initial.carrier;
    const a = step.puck;
    if (a.type === 'none') return step.start.carrier;
    if (loc.local < a.start) return step.start.carrier;
    if (loc.local < a.end) return null;
    return a.to;
  }

  /**
   * Approximation du palet fondée uniquement sur les positions des corps
   * (sert à orienter les joueurs et placer le gardien sans dépendance circulaire).
   */
  private puckAnchor(loc: Loc): Vec2 | null {
    const step = loc.step;
    const carrier = this.carrierAt(loc);
    if (carrier) {
      const p = this.players.get(carrier);
      return p ? this.body(p, loc) : null;
    }
    if (!step) return this.initial.puckPos;
    const a = step.puck;
    if (a.type === 'none') return step.start.puckPos;
    if (loc.local < a.start) return step.start.puckPos;
    const u = clamp01((loc.local - a.start) / (a.end - a.start));
    switch (a.type) {
      case 'pass':
      case 'take':
        return lerp(a.origin, this.bodyAt(a.to!, step, a.end), u);
      case 'shot':
        return lerp(a.origin, a.target!, u);
      case 'loose':
        return pointAtDistance(a.path!, a.path!.length * easings.out(u));
    }
  }

  private facing(p: Player, loc: Loc): number {
    const step = loc.step;
    if (!step) return this.initial.facings[p.id] ?? defaultFacing(p.team);
    const m = step.moves.get(p.id);
    if (!m) return this.stationaryFacing(p, loc);
    // Arrivé lancé de l'étape précédente : on garde sa direction (pas de demi-tour parasite).
    const before = m.rampIn
      ? this.stationaryFacing(p, this.locAt(step, m.start))
      : (step.start.facings[p.id] ?? defaultFacing(p.team));
    if (loc.local < m.start) return this.stationaryFacing(p, loc);
    const moveTangent = (local: number) => {
      const u = rampProgress(this.moveProgress(m, local), m.rampIn, m.rampOut);
      const tan = tangentAtDistance(m.path, m.path.length * u);
      const a = angleOf(tan);
      return m.backwards ? a + Math.PI : a;
    };
    const moveEnd = m.start + m.duration;
    if (loc.local <= moveEnd) {
      const w = clamp01((loc.local - m.start) / PHYSICS.turnBlend);
      return lerpAngle(before, moveTangent(loc.local), easings.inOut(w));
    }
    const last = moveTangent(moveEnd);
    const w = clamp01((loc.local - moveEnd) / PHYSICS.turnBlend);
    // Le porteur garde sa direction ; les autres se tournent vers le palet.
    if (this.carrierAt(loc) === p.id) return last;
    return lerpAngle(last, this.stationaryFacing(p, loc), easings.inOut(w));
  }

  private stationaryFacing(p: Player, loc: Loc): number {
    const step = loc.step!;
    const startFacing = step.start.facings[p.id] ?? defaultFacing(p.team);
    const self = this.body(p, loc);
    const a = step.puck;
    if (this.carrierAt(loc) === p.id && p.role !== 'goalie') {
      if (a.type !== 'none' && a.to === p.id && loc.local >= a.end) {
        // Vient de recevoir : regarde d'où vient le palet.
        const dir = sub(a.origin, self);
        return distance(a.origin, self) > 0.5 ? angleOf(dir) : startFacing;
      }
      return startFacing;
    }
    const anchor = this.puckAnchor(loc);
    if (!anchor || distance(anchor, self) < 0.8) return startFacing;
    return angleOf(sub(anchor, self));
  }

  private dribbleOf(p: Player, loc: Loc, carrying: boolean) {
    const m = loc.step?.moves.get(p.id);
    if (!carrying || !m) return undefined;
    const elapsed = loc.local - m.start;
    if (elapsed < 0 || elapsed > m.duration) return undefined;
    // Le dribble ne s'interrompt pas entre deux étapes enchaînées (même style) :
    // phase sur le temps global, pas de montée/descente aux jonctions.
    const fromStart = m.dribbleIn ? Infinity : elapsed;
    const toEnd = m.dribbleOut ? Infinity : m.duration - elapsed;
    const env = clamp01(Math.min(fromStart, toEnd) / PHYSICS.dribbleRamp);
    if (env <= 0) return undefined;
    return { style: m.style, time: loc.global, envelope: env };
  }

  /**
   * Intensité de la protection du palet (0..1), avec une transition douce
   * quand on commence ou qu'on arrête de protéger d'une étape à l'autre.
   */
  private protectWeight(p: Player, loc: Loc): number {
    const step = loc.step;
    if (!step) return 0;
    const cur = step.protect.has(p.id);
    const prev = this.steps[step.index - 1]?.protect.has(p.id) ?? false;
    const ramp = clamp01(loc.local / PHYSICS.turnBlend);
    if (cur) return prev ? 1 : ramp;
    return prev ? 1 - ramp : 0;
  }

  /** Adversaire le plus proche (pour savoir de quel côté protéger le palet). */
  private nearestOpponentPos(p: Player, loc: Loc, from: Vec2): Vec2 | null {
    let best: { pos: Vec2; d: number } | null = null;
    for (const q of this.scenario.players) {
      if (q.team === p.team) continue;
      const pos = this.body(q, loc);
      const d = distance(pos, from);
      if (!best || d < best.d) best = { pos, d };
    }
    return best?.pos ?? null;
  }

  private stickOf(p: Player, loc: Loc, pos: Vec2, facing: number, carrying: boolean) {
    let protect: { from: Vec2; weight: number } | undefined;
    if (carrying) {
      const weight = this.protectWeight(p, loc);
      const from = weight > 0 ? this.nearestOpponentPos(p, loc, pos) : null;
      if (from) protect = { from, weight };
    }
    return computeStick({
      pos,
      facing,
      role: p.role,
      hand: p.hand ?? 'left',
      carrying,
      dribble: this.dribbleOf(p, loc, carrying),
      protect,
      raised: !!loc.step?.step.stickUp?.includes(p.id),
    });
  }

  private bladePuck(id: string, loc: Loc): Vec2 {
    const p = this.players.get(id)!;
    const pos = this.body(p, loc);
    const facing = this.facing(p, loc);
    return puckOnBlade(this.stickOf(p, loc, pos, facing, true), facing);
  }

  private truePuckPos(loc: Loc): Vec2 {
    const carrier = this.carrierAt(loc);
    if (carrier) return this.bladePuck(carrier, loc);
    const step = loc.step;
    if (!step) return this.initial.puckPos ?? { x: 0, y: 0 };
    const a = step.puck;
    if (a.type === 'none' || loc.local < a.start) return step.start.puckPos ?? { x: 0, y: 0 };
    const u = clamp01((loc.local - a.start) / (a.end - a.start));
    switch (a.type) {
      case 'pass':
        return lerp(a.origin, this.bladePuck(a.to!, loc), easings.out(u) * 0.3 + u * 0.7);
      case 'take':
        return lerp(a.origin, this.bladePuck(a.to!, loc), easings.inOut(u));
      case 'shot':
        return lerp(a.origin, a.target!, u);
      case 'loose':
        return pointAtDistance(a.path!, a.path!.length * easings.out(u));
    }
  }

  private playerFrame(p: Player, loc: Loc): PlayerFrame {
    const pos = this.body(p, loc);
    const facing = this.facing(p, loc);
    const carrying = this.carrierAt(loc) === p.id;
    const m = loc.step?.moves.get(p.id);
    const moving = !!m && loc.local > m.start && loc.local < m.start + m.duration;
    return {
      id: p.id,
      pos,
      facing,
      carrying,
      moving,
      stick: this.stickOf(p, loc, pos, facing, carrying),
    };
  }

  private puckFrame(loc: Loc, players: Record<string, PlayerFrame>): PuckFrame | null {
    if (!this.scenario.puck && !this.steps.some((s) => s.puck.type !== 'none')) return null;
    const carrier = this.carrierAt(loc);
    if (carrier) {
      const pf = players[carrier];
      if (pf)
        return { pos: puckOnBlade(pf.stick, pf.facing), carrierId: carrier, state: 'carried' };
    }
    const step = loc.step;
    const a = step?.puck;
    let state: PuckFrame['state'] = 'still';
    if (a && a.type !== 'none' && loc.local >= a.start && loc.local < a.end) {
      state =
        a.type === 'pass' || a.type === 'take' ? 'pass' : a.type === 'shot' ? 'shot' : 'loose';
    }
    return { pos: this.truePuckPos(loc), carrierId: null, state };
  }

  /**
   * Crosses adverses qui peuvent toucher le palet : quand il est porté, mais aussi
   * pendant une passe (interception) ou un tir (contré par un joueur de champ).
   */
  private computeThreats(loc: Loc, puck: PuckFrame | null, players: Record<string, PlayerFrame>) {
    const threats: string[] = [];
    const warnings: string[] = [];
    if (!puck) return { threats, warnings };
    let team: TeamSide | undefined;
    let skatersOnly = false;
    if (puck.carrierId) team = this.players.get(puck.carrierId)?.team;
    else {
      const a = loc.step?.puck;
      const inFlight = a && a.type !== 'none' && loc.local >= a.start && loc.local < a.end;
      if (inFlight && (a.type === 'pass' || a.type === 'shot') && a.from) {
        team = this.players.get(a.from)?.team;
        skatersOnly = a.type === 'shot';
      }
    }
    if (!team) return { threats, warnings };
    for (const r of this.roster) {
      if (r.team === team || (skatersOnly && r.role === 'goalie')) continue;
      const pf = players[r.id];
      if (!pf) continue;
      const d = distance(pf.pos, puck.pos);
      if (d <= r.reach) threats.push(r.id);
      else if (puck.carrierId && d <= r.reach + STICK.dekeMargin) warnings.push(r.id);
    }
    return { threats, warnings };
  }
}

interface Loc {
  readonly step: CompiledStep | null;
  readonly local: number;
  readonly global: number;
}

export function defaultFacing(team: TeamSide): number {
  return team === 'home' ? 0 : Math.PI;
}

/** Placement du gardien : sur l'arc devant sa cage, dans l'axe du palet. */
export function guardPoint(goal: GoalSpec, puck: Vec2): Vec2 {
  const outward = { x: -Math.sign(goal.depth), y: 0 };
  const dir = normalize(sub(puck, goal.center));
  const maxAngle = (75 * Math.PI) / 180;
  const base = angleOf(outward);
  let rel = Math.atan2(Math.sin(angleOf(dir) - base), Math.cos(angleOf(dir) - base));
  if (dir.x === 0 && dir.y === 0) rel = 0;
  rel = clamp(rel, -maxAngle, maxAngle);
  const distanceOut = BODY.goalieRadius + 0.35;
  return add(goal.center, scale(fromAngle(base + rel), distanceOut));
}

export function compileScenario(scenario: Scenario): ScenarioTimeline {
  return new ScenarioTimeline(scenario);
}
