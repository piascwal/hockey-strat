import { vec } from '../math/vec';
import type { GoalSpec, Marking, SurfaceSpec } from './types';

const RED = '#d4343c';
const BLUE = '#2a62c9';

export interface RinkOptions {
  id: string;
  name: string;
  length: number;
  width: number;
  cornerRadius: number;
  goalLineFromEnd: number;
  /** Distance de la ligne bleue à la bande de fond ; absente = pas de ligne bleue (roller). */
  blueLineFromEnd?: number;
  faceoffRadius: number;
  faceoffFromGoalLine: number;
  faceoffOffsetY: number;
}

/** Fabrique paramétrable d'une patinoire (glace ou roller). */
export function createRink(o: RinkOptions): SurfaceSpec {
  const cy = o.width / 2;
  const L = o.length;
  const m: Marking[] = [];
  const glL = o.goalLineFromEnd;
  const glR = L - o.goalLineFromEnd;

  // Lignes de but (raccourcies pour ne pas sortir des coins arrondis).
  const inset = goalLineInset(o.cornerRadius, glL, o.width);
  m.push({
    kind: 'line',
    from: vec(glL, inset),
    to: vec(glL, o.width - inset),
    color: RED,
    width: 0.08,
  });
  m.push({
    kind: 'line',
    from: vec(glR, inset),
    to: vec(glR, o.width - inset),
    color: RED,
    width: 0.08,
  });

  // Ligne centrale + rond central.
  m.push({ kind: 'line', from: vec(L / 2, 0), to: vec(L / 2, o.width), color: RED, width: 0.3 });
  m.push({ kind: 'circle', center: vec(L / 2, cy), r: o.faceoffRadius, color: BLUE, width: 0.08 });
  m.push({ kind: 'dot', center: vec(L / 2, cy), r: 0.3, color: BLUE });

  if (o.blueLineFromEnd !== undefined) {
    m.push({
      kind: 'line',
      from: vec(o.blueLineFromEnd, 0),
      to: vec(o.blueLineFromEnd, o.width),
      color: BLUE,
      width: 0.3,
    });
    m.push({
      kind: 'line',
      from: vec(L - o.blueLineFromEnd, 0),
      to: vec(L - o.blueLineFromEnd, o.width),
      color: BLUE,
      width: 0.3,
    });
    // Points d'engagement de zone neutre.
    for (const x of [o.blueLineFromEnd + 1.5, L - o.blueLineFromEnd - 1.5]) {
      for (const y of [cy - o.faceoffOffsetY, cy + o.faceoffOffsetY]) {
        m.push({ kind: 'dot', center: vec(x, y), r: 0.3, color: RED });
      }
    }
  }

  // Cercles d'engagement de zone.
  for (const x of [glL + o.faceoffFromGoalLine, glR - o.faceoffFromGoalLine]) {
    for (const y of [cy - o.faceoffOffsetY, cy + o.faceoffOffsetY]) {
      m.push({ kind: 'circle', center: vec(x, y), r: o.faceoffRadius, color: RED, width: 0.08 });
      m.push({ kind: 'dot', center: vec(x, y), r: 0.3, color: RED });
    }
  }

  // Zones de but (demi-cercles bleus).
  const crease = 1.8;
  m.push({
    kind: 'arc',
    center: vec(glL, cy),
    r: crease,
    start: -Math.PI / 2,
    end: Math.PI / 2,
    color: RED,
    width: 0.06,
    fill: '#9cc7f0',
  });
  m.push({
    kind: 'arc',
    center: vec(glR, cy),
    r: crease,
    start: Math.PI / 2,
    end: (3 * Math.PI) / 2,
    color: RED,
    width: 0.06,
    fill: '#9cc7f0',
  });

  const goals: GoalSpec[] = [
    { attackedBy: 'away', center: vec(glL, cy), mouthWidth: 1.83, depth: -1.1 },
    { attackedBy: 'home', center: vec(glR, cy), mouthWidth: 1.83, depth: 1.1 },
  ];

  return {
    id: o.id,
    name: o.name,
    length: o.length,
    width: o.width,
    cornerRadius: o.cornerRadius,
    iceColor: '#f7fbff',
    boardColor: '#3b4a5c',
    markings: m,
    goals,
  };
}

function goalLineInset(r: number, x: number, _width: number): number {
  if (x >= r) return 0;
  const dx = r - x;
  return r - Math.sqrt(Math.max(0, r * r - dx * dx));
}

export interface SmallAreaOptions {
  id: string;
  name: string;
  length: number;
  width: number;
  goalLineFromEnd: number;
  mouthWidth: number;
  creaseRadius: number;
}

/**
 * Surface réduite (format FFHG U9 / U11 : match en travers d'un tiers de glace),
 * avec une ligne médiane qui sépare zone offensive et zone défensive.
 */
export function createSmallArea(o: SmallAreaOptions): SurfaceSpec {
  const cy = o.width / 2;
  const L = o.length;
  const glL = o.goalLineFromEnd;
  const glR = L - o.goalLineFromEnd;
  const m: Marking[] = [
    { kind: 'line', from: vec(L / 2, 0), to: vec(L / 2, o.width), color: RED, width: 0.25 },
    { kind: 'dot', center: vec(L / 2, cy), r: 0.3, color: BLUE },
    { kind: 'line', from: vec(glL, cy - 3), to: vec(glL, cy + 3), color: RED, width: 0.08 },
    { kind: 'line', from: vec(glR, cy - 3), to: vec(glR, cy + 3), color: RED, width: 0.08 },
    {
      kind: 'arc',
      center: vec(glL, cy),
      r: o.creaseRadius,
      start: -Math.PI / 2,
      end: Math.PI / 2,
      color: RED,
      width: 0.06,
      fill: '#9cc7f0',
    },
    {
      kind: 'arc',
      center: vec(glR, cy),
      r: o.creaseRadius,
      start: Math.PI / 2,
      end: (3 * Math.PI) / 2,
      color: RED,
      width: 0.06,
      fill: '#9cc7f0',
    },
  ];
  return {
    id: o.id,
    name: o.name,
    length: L,
    width: o.width,
    cornerRadius: 1.5,
    iceColor: '#f7fbff',
    boardColor: '#3b4a5c',
    markings: m,
    goals: [
      { attackedBy: 'away', center: vec(glL, cy), mouthWidth: o.mouthWidth, depth: -1 },
      { attackedBy: 'home', center: vec(glR, cy), mouthWidth: o.mouthWidth, depth: 1 },
    ],
  };
}
