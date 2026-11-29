import {
  add,
  angleOf,
  clampLength,
  distance,
  length,
  lerp,
  lerpAngle,
  normalize,
  rightOf,
  scale,
  sub,
  vec,
  type Vec2,
} from '../math/vec';
import { STICK } from '../model/defaults';
import type { Handedness, PlayerRole, TeamSide } from '../model/types';
import { computeStick, puckOnBlade } from '../eval/stick';
import { guardPoint } from '../eval/timeline';
import type { Frame, FrameSource, PlayerFrame, RosterEntry, TimelineEvent } from '../eval/frame';
import { clampToSurface, getSurface, goalAttackedBy, goalContaining } from '../surface/registry';
import type { SurfaceSpec } from '../surface/types';
import { createRng, type Rng } from './rng';

/**
 * Mini moteur de simulation « pas à pas » (tick) : une base pour un futur jeu de
 * gestion/simulation de matchs. Il produit des Frame, exactement comme les scénarios,
 * donc le même rendu peut les afficher (en accéléré si besoin).
 */
export interface SimAgent {
  readonly id: string;
  readonly team: TeamSide;
  readonly role: PlayerRole;
  readonly label: string;
  readonly hand: Handedness;
  pos: Vec2;
  vel: Vec2;
  facing: number;
  /** Qualités 0..1 (pour un futur jeu de gestion). */
  readonly skill: { speed: number; handling: number; checking: number; shooting: number };
  cooldown: number;
}

export interface SimPuck {
  pos: Vec2;
  vel: Vec2;
  carrier: string | null;
}

export interface SimOptions {
  surface?: string;
  seed?: number;
  /** Joueurs par équipe (hors gardien). */
  skatersPerTeam?: number;
}

export class MatchSimulation {
  readonly surface: SurfaceSpec;
  readonly agents: SimAgent[] = [];
  readonly puck: SimPuck = { pos: vec(0, 0), vel: vec(0, 0), carrier: null };
  readonly score: Record<TeamSide, number> = { home: 0, away: 0 };
  readonly events: TimelineEvent[] = [];
  time = 0;
  private readonly rng: Rng;
  private pause = 0;
  /** Temps restant pendant lequel le gardien garde le palet avant de relancer. */
  private goalieHold = 0;

  constructor(options: SimOptions = {}) {
    this.surface = getSurface(options.surface ?? 'ice');
    this.rng = createRng(options.seed ?? 42);
    const n = options.skatersPerTeam ?? 3;
    for (const team of ['home', 'away'] as const) {
      this.agents.push(this.makeAgent(`${team}-G`, team, 'goalie', 'G'));
      for (let i = 1; i <= n; i++)
        this.agents.push(this.makeAgent(`${team}-${i}`, team, 'skater', String(i)));
    }
    this.faceoff();
  }

  get roster(): RosterEntry[] {
    return this.agents.map((a) => ({
      id: a.id,
      team: a.team,
      role: a.role,
      label: a.label,
      reach: a.role === 'goalie' ? STICK.goalieReach : STICK.skaterReach,
    }));
  }

  private makeAgent(id: string, team: TeamSide, role: PlayerRole, label: string): SimAgent {
    const r = () => 0.4 + this.rng() * 0.6;
    return {
      id,
      team,
      role,
      label,
      hand: this.rng() < 0.6 ? 'left' : 'right',
      pos: vec(0, 0),
      vel: vec(0, 0),
      facing: team === 'home' ? 0 : Math.PI,
      skill: { speed: r(), handling: r(), checking: r(), shooting: r() },
      cooldown: 0,
    };
  }

  /** Remise en jeu au centre. */
  faceoff(): void {
    const { length: L, width: W } = this.surface;
    for (const a of this.agents) {
      const dir = a.team === 'home' ? -1 : 1;
      const own = goalAttackedBy(this.surface, a.team === 'home' ? 'away' : 'home');
      if (a.role === 'goalie') a.pos = add(own.center, vec(-Math.sign(own.depth) * 1, 0));
      else {
        const i = Number(a.label);
        const slots = [
          vec(L / 2 + dir * 1.5, W / 2),
          vec(L / 2 + dir * 6, W / 2 - 7),
          vec(L / 2 + dir * 6, W / 2 + 7),
          vec(L / 2 + dir * 12, W / 2),
        ];
        a.pos = slots[(i - 1) % slots.length]!;
      }
      a.vel = vec(0, 0);
      a.facing = a.team === 'home' ? 0 : Math.PI;
    }
    this.puck.pos = vec(L / 2, W / 2);
    this.puck.vel = vec(0, 0);
    this.puck.carrier = null;
  }

  step(dt: number): void {
    this.time += dt;
    if (this.pause > 0) {
      this.pause -= dt;
      if (this.pause <= 0) this.faceoff();
      return;
    }
    for (const a of this.agents) {
      a.cooldown = Math.max(0, a.cooldown - dt);
      const desired = this.decide(a);
      const maxSpeed = (a.role === 'goalie' ? 2.5 : 4.5) * (0.75 + a.skill.speed * 0.35);
      const accel = 8;
      const dv = clampLength(sub(clampLength(desired, maxSpeed), a.vel), accel * dt);
      a.vel = add(a.vel, dv);
      a.pos = clampToSurface(this.surface, add(a.pos, scale(a.vel, dt)), 0.8);
      if (a.role === 'skater') a.pos = this.outsideCreases(a.pos);
      if (length(a.vel) > 0.4) a.facing = lerpAngle(a.facing, angleOf(a.vel), Math.min(1, dt * 8));
      else a.facing = lerpAngle(a.facing, angleOf(sub(this.puck.pos, a.pos)), Math.min(1, dt * 4));
    }
    this.updatePuck(dt);
  }

  /** Les joueurs de champ n'entrent pas dans la zone du gardien. */
  private outsideCreases(p: Vec2): Vec2 {
    for (const g of this.surface.goals) {
      const r = 2;
      const d = distance(p, g.center);
      if (d < r) {
        const dir = d > 1e-6 ? normalize(sub(p, g.center)) : { x: -Math.sign(g.depth), y: 0 };
        return add(g.center, scale(dir, r));
      }
    }
    return p;
  }

  private agent(id: string | null): SimAgent | undefined {
    return id ? this.agents.find((a) => a.id === id) : undefined;
  }

  private decide(a: SimAgent): Vec2 {
    const carrier = this.agent(this.puck.carrier);
    const attackGoal = goalAttackedBy(this.surface, a.team);
    const ownGoal = goalAttackedBy(this.surface, a.team === 'home' ? 'away' : 'home');

    if (a.role === 'goalie') return scale(sub(guardPoint(ownGoal, this.puck.pos), a.pos), 3);

    if (carrier?.id === a.id) {
      // Porteur : fonce vers le but en évitant le défenseur le plus proche.
      const target = attackGoal.center;
      let dir = normalize(sub(target, a.pos));
      const threat = this.nearestOpponent(a);
      if (threat && distance(threat.pos, a.pos) < STICK.skaterReach + STICK.dekeMargin + 1) {
        const side =
          Math.sign(
            rightOf(dir).x * (a.pos.x - threat.pos.x) + rightOf(dir).y * (a.pos.y - threat.pos.y),
          ) || 1;
        dir = normalize(add(dir, scale(rightOf(dir), side * 1.2)));
      }
      if (distance(a.pos, target) < 9 && a.cooldown === 0) this.shoot(a, target);
      else if (threat && distance(threat.pos, a.pos) < STICK.skaterReach && a.cooldown === 0)
        this.tryPass(a);
      return scale(dir, 10);
    }

    if (!carrier) {
      // Palet libre : le plus proche de chaque équipe y va.
      const nearest = this.agents
        .filter((b) => b.team === a.team && b.role === 'skater')
        .sort((x, y) => distance(x.pos, this.puck.pos) - distance(y.pos, this.puck.pos))[0];
      if (nearest?.id === a.id) return scale(sub(this.puck.pos, a.pos), 3);
      return scale(sub(this.supportSpot(a, attackGoal.center), a.pos), 1.5);
    }

    if (carrier.team === a.team)
      return scale(sub(this.supportSpot(a, attackGoal.center), a.pos), 1.5);

    // Défense : le plus proche presse le porteur, les autres se placent entre palet et cage.
    const presser = this.agents
      .filter((b) => b.team === a.team && b.role === 'skater')
      .sort((x, y) => distance(x.pos, carrier.pos) - distance(y.pos, carrier.pos))[0];
    if (presser?.id === a.id) return scale(sub(carrier.pos, a.pos), 3);
    const cover = lerp(this.puck.pos, ownGoal.center, 0.45 + 0.1 * Number(a.label));
    return scale(sub(cover, a.pos), 1.5);
  }

  private supportSpot(a: SimAgent, goal: Vec2): Vec2 {
    const i = Number(a.label) || 1;
    const lane = (i % 3) - 1; // -1, 0, 1
    const ahead = lerp(this.puck.pos, goal, 0.35);
    return clampToSurface(this.surface, add(ahead, vec(0, lane * 8)), 2);
  }

  private nearestOpponent(a: SimAgent): SimAgent | undefined {
    return this.agents
      .filter((b) => b.team !== a.team && b.role === 'skater')
      .sort((x, y) => distance(x.pos, a.pos) - distance(y.pos, a.pos))[0];
  }

  private release(a: SimAgent, target: Vec2, speed: number): void {
    const from = this.bladePuck(a);
    this.puck.pos = from;
    this.puck.vel = scale(normalize(sub(target, from)), speed);
    this.puck.carrier = null;
    a.cooldown = 0.8;
  }

  private shoot(a: SimAgent, goalCenter: Vec2): void {
    const aimY = goalCenter.y + (this.rng() - 0.5) * 2.4;
    this.release(
      a,
      vec(goalCenter.x + Math.sign(goalCenter.x - a.pos.x) * 0.5, aimY),
      14 + a.skill.shooting * 8,
    );
    this.events.push({ type: 'shot', t: this.time, team: a.team, playerId: a.id });
  }

  private tryPass(a: SimAgent): void {
    const mate = this.agents
      .filter((b) => b.team === a.team && b.id !== a.id && b.role === 'skater')
      .sort((x, y) => distance(x.pos, a.pos) - distance(y.pos, a.pos))[0];
    if (!mate) return;
    this.release(a, mate.pos, 11);
    this.events.push({ type: 'pass', t: this.time, team: a.team, playerId: a.id });
  }

  private bladePuck(a: SimAgent): Vec2 {
    return puckOnBlade(this.stickOf(a, true), a.facing);
  }

  stickOf(a: SimAgent, carrying: boolean) {
    return computeStick({
      pos: a.pos,
      facing: a.facing,
      role: a.role,
      hand: a.hand,
      carrying,
      dribble:
        carrying && length(a.vel) > 1
          ? { style: 'small', time: this.time, envelope: 1 }
          : undefined,
    });
  }

  private updatePuck(dt: number): void {
    const carrier = this.agent(this.puck.carrier);
    if (carrier) {
      this.puck.pos = this.bladePuck(carrier);
      if (carrier.role === 'goalie') {
        // Le gardien a bloqué le palet : personne ne peut le lui prendre, il relance ensuite.
        this.goalieHold -= dt;
        if (this.goalieHold <= 0) this.tryPass(carrier);
        return;
      }
      // Tentative de récupération par un adversaire à portée de crosse.
      for (const d of this.agents) {
        if (d.team === carrier.team || d.cooldown > 0) continue;
        const reach = d.role === 'goalie' ? STICK.goalieReach : STICK.skaterReach;
        if (distance(d.pos, this.puck.pos) < reach) {
          const p = (0.6 + d.skill.checking - carrier.skill.handling * 0.8) * dt;
          if (this.rng() < p) {
            this.puck.carrier = d.id;
            carrier.cooldown = 1;
            this.events.push({ type: 'steal', t: this.time, team: d.team, playerId: d.id });
          }
        }
      }
      return;
    }
    this.puck.pos = add(this.puck.pos, scale(this.puck.vel, dt));
    this.puck.vel = scale(this.puck.vel, Math.max(0, 1 - dt * 0.6));
    const goal = goalContaining(this.surface, this.puck.pos);
    if (goal) {
      this.score[goal.attackedBy] += 1;
      this.events.push({ type: 'goal', t: this.time, team: goal.attackedBy });
      this.puck.vel = vec(0, 0);
      this.pause = 1.5;
      return;
    }
    // Rebond sur les bandes.
    const { length: L, width: W } = this.surface;
    if (this.puck.pos.x < 0.3 || this.puck.pos.x > L - 0.3)
      this.puck.vel = vec(-this.puck.vel.x * 0.6, this.puck.vel.y);
    if (this.puck.pos.y < 0.3 || this.puck.pos.y > W - 0.3)
      this.puck.vel = vec(this.puck.vel.x, -this.puck.vel.y * 0.6);
    this.puck.pos = clampToSurface(this.surface, this.puck.pos, 0.3);
    // Contrôle du palet libre.
    for (const a of this.agents) {
      if (a.cooldown > 0) continue;
      const reach = a.role === 'goalie' ? STICK.goalieReach : 1.1;
      if (distance(a.pos, this.puck.pos) < reach) {
        if (a.role === 'goalie')
          this.events.push({ type: 'save', t: this.time, team: a.team, playerId: a.id });
        this.puck.carrier = a.id;
        this.puck.vel = vec(0, 0);
        if (a.role === 'goalie') this.goalieHold = 1.2;
        break;
      }
    }
  }

  snapshot(): Frame {
    const players: Record<string, PlayerFrame> = {};
    for (const a of this.agents) {
      const carrying = this.puck.carrier === a.id;
      players[a.id] = {
        id: a.id,
        pos: a.pos,
        facing: a.facing,
        stick: this.stickOf(a, carrying),
        moving: length(a.vel) > 0.3,
        carrying,
      };
    }
    return {
      t: this.time,
      players,
      puck: {
        pos: this.puck.pos,
        carrierId: this.puck.carrier,
        state: this.puck.carrier ? 'carried' : 'loose',
      },
      threats: [],
      warnings: [],
      stepIndex: -1,
      stepProgress: 0,
    };
  }
}

/** Source d'images enregistrée (interpolée) : rejouable, accélérable, navigable. */
export class RecordedFrameSource implements FrameSource {
  readonly stops: number[] = [];
  constructor(
    readonly surfaceId: string,
    readonly roster: readonly RosterEntry[],
    private readonly frames: readonly Frame[],
    readonly events: readonly TimelineEvent[],
  ) {}

  get duration(): number {
    return this.frames[this.frames.length - 1]?.t ?? 0;
  }

  frameAt(t: number): Frame {
    const frames = this.frames;
    if (frames.length === 0) throw new Error('Aucune image enregistrée');
    if (t <= frames[0]!.t) return frames[0]!;
    if (t >= this.duration) return frames[frames.length - 1]!;
    let lo = 0;
    let hi = frames.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (frames[mid]!.t <= t) lo = mid;
      else hi = mid;
    }
    const a = frames[lo]!;
    const b = frames[hi]!;
    const u = (t - a.t) / (b.t - a.t || 1);
    const players: Record<string, PlayerFrame> = {};
    for (const [id, pa] of Object.entries(a.players)) {
      const pb = b.players[id] ?? pa;
      players[id] = {
        ...pa,
        pos: lerp(pa.pos, pb.pos, u),
        facing: lerpAngle(pa.facing, pb.facing, u),
        stick: {
          hand: lerp(pa.stick.hand, pb.stick.hand, u),
          blade: lerp(pa.stick.blade, pb.stick.blade, u),
        },
      };
    }
    const puck = a.puck && b.puck ? { ...a.puck, pos: lerp(a.puck.pos, b.puck.pos, u) } : a.puck;
    return { ...a, t, players, puck };
  }
}

/** Simule un match et l'enregistre (dt = pas de simulation, en secondes). */
export function recordMatch(options: SimOptions & { duration: number; dt?: number }): {
  source: RecordedFrameSource;
  score: Record<TeamSide, number>;
} {
  const sim = new MatchSimulation(options);
  const dt = options.dt ?? 1 / 30;
  const frames: Frame[] = [sim.snapshot()];
  const steps = Math.ceil(options.duration / dt);
  for (let i = 0; i < steps; i++) {
    sim.step(dt);
    if (i % 2 === 1) frames.push(sim.snapshot());
  }
  return {
    source: new RecordedFrameSource(sim.surface.id, sim.roster, frames, sim.events),
    score: { ...sim.score },
  };
}
