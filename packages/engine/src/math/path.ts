import { distance, lerp, sub, normalize, type Vec2 } from './vec';

/**
 * Trajectoire échantillonnée par abscisse curviligne : permet de parcourir une courbe
 * à vitesse constante (indispensable pour une animation lisible).
 */
export interface SampledPath {
  readonly points: readonly Vec2[];
  /** Longueurs cumulées, même taille que points. */
  readonly cumulative: readonly number[];
  readonly length: number;
}

/** Courbe de Catmull-Rom centripète passant par tous les points. */
export function catmullRom(points: readonly Vec2[], samplesPerSegment = 12): Vec2[] {
  if (points.length < 3) return points.slice();
  const out: Vec2[] = [];
  const n = points.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[Math.min(n - 1, i + 2)]!;
    for (let s = 0; s < samplesPerSegment; s++) {
      out.push(centripetal(p0, p1, p2, p3, s / samplesPerSegment));
    }
  }
  out.push(points[n - 1]!);
  return out;
}

function centripetal(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const alpha = 0.5;
  const tj = (ti: number, a: Vec2, b: Vec2) => ti + Math.max(distance(a, b), 1e-4) ** alpha;
  const t0 = 0;
  const t1 = tj(t0, p0, p1);
  const t2 = tj(t1, p1, p2);
  const t3 = tj(t2, p2, p3);
  const u = t1 + (t2 - t1) * t;
  const mix = (a: Vec2, b: Vec2, ta: number, tb: number) =>
    tb - ta < 1e-9 ? a : lerp(a, b, (u - ta) / (tb - ta));
  const a1 = mix(p0, p1, t0, t1);
  const a2 = mix(p1, p2, t1, t2);
  const a3 = mix(p2, p3, t2, t3);
  const b1 = mix(a1, a2, t0, t2);
  const b2 = mix(a2, a3, t1, t3);
  return mix(b1, b2, t1, t2);
}

export function samplePath(points: readonly Vec2[], smooth = true): SampledPath {
  const pts = dedupe(smooth ? catmullRom(points) : points.slice());
  const cumulative: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    cumulative.push(cumulative[i - 1]! + distance(pts[i - 1]!, pts[i]!));
  }
  return { points: pts, cumulative, length: cumulative[cumulative.length - 1] ?? 0 };
}

function dedupe(points: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || distance(last, p) > 1e-6) out.push(p);
  }
  return out;
}

/** Position à une distance s le long de la trajectoire. */
export function pointAtDistance(path: SampledPath, s: number): Vec2 {
  const { points, cumulative } = path;
  if (points.length === 0) return { x: 0, y: 0 };
  if (s <= 0 || points.length === 1) return points[0]!;
  if (s >= path.length) return points[points.length - 1]!;
  let lo = 0;
  let hi = cumulative.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cumulative[mid]! <= s) lo = mid;
    else hi = mid;
  }
  const segLen = cumulative[hi]! - cumulative[lo]!;
  return lerp(points[lo]!, points[hi]!, segLen > 0 ? (s - cumulative[lo]!) / segLen : 0);
}

/** Direction (unitaire) de la trajectoire autour de la distance s. */
export function tangentAtDistance(path: SampledPath, s: number, window = 0.4): Vec2 {
  const a = pointAtDistance(path, Math.max(0, s - window));
  const b = pointAtDistance(path, Math.min(path.length, s + window));
  return normalize(sub(b, a));
}

/** Simplification Ramer-Douglas-Peucker d'un tracé au doigt. */
export function simplify(points: readonly Vec2[], epsilon: number): Vec2[] {
  if (points.length <= 2) return points.slice();
  const first = points[0]!;
  const last = points[points.length - 1]!;
  let maxDist = -1;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = distanceToSegment(points[i]!, first, last);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplify(points.slice(0, index + 1), epsilon);
    const right = simplify(points.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

export function distanceToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  if (len2 === 0) return distance(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2));
  return distance(p, { x: a.x + abx * t, y: a.y + aby * t });
}

export function polylineLength(points: readonly Vec2[]): number {
  let l = 0;
  for (let i = 1; i < points.length; i++) l += distance(points[i - 1]!, points[i]!);
  return l;
}
