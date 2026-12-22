import * as THREE from 'three';
import { patch, shell, smooth } from './look';
import { once, superR, table } from './gear';

/** Le corps habillé : maillot flottant, culotte rembourrée, bas et manches de tissu souple. */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Mouvements du tissu, dans l'ordre de `morphTargetInfluences`. */
export const DRAPE = { back: 0, side: 1, flutter: 2 } as const;

function torsoPoint(u: number, v: number, out: THREE.Vector3, move = -1) {
  const a = Math.PI - (u - 0.75) * Math.PI * 2;
  const c = Math.cos(a);
  const s = Math.sin(a);
  // Un torse d'athlète : bassin, taille plus fine, cage thoracique, épaulières, trapèzes, cou.
  const rz = table(
    [
      [0, 0.206],
      [0.26, 0.176],
      [0.6, 0.204],
      [0.77, 0.232],
      [0.86, 0.196],
      [0.94, 0.098],
      [1, 0.07],
    ],
    v,
  );
  const rx = table(
    [
      [0, 0.158],
      [0.26, 0.132],
      [0.6, 0.15],
      [0.76, 0.142],
      [0.88, 0.104],
      [0.95, 0.076],
      [1, 0.07],
    ],
    v,
  );
  const drape = 1 - smooth(0.05, 0.6, v);
  // Plis verticaux du bas, puis plis en biais qui partent des aisselles et de la taille.
  const hem = drape * 0.042 * Math.sin(a * 7 + Math.sin(a * 2) * 1.6 + v * 5);
  const ripple = Math.sin(v * 40 + Math.abs(s) * 9 - c * 2.5);
  const mid = smooth(0.12, 0.3, v) * (1 - smooth(0.56, 0.72, v));
  const fold = 0.0085 * mid * ripple * (0.35 + 0.65 * Math.abs(s));
  let r = superR(a, rx, rz, 2.5) * (1 + hem) + fold;
  // Bourrelet : le maillot blouse au-dessus de la taille.
  r += 0.008 * Math.exp(-(((v - 0.34) / 0.07) ** 2));
  // Coussinets des épaulières sous le tissu.
  r += 0.012 * Math.exp(-(((v - 0.8) / 0.05) ** 2)) * Math.abs(s) ** 3;
  // Col rond un peu épais.
  r += 0.007 * Math.exp(-(((v - 0.975) / 0.016) ** 2));
  // Dos arrondi : les épaules et le cou partent vers l'avant.
  const hunch = 0.05 * smooth(0.35, 1, v);
  out.set(c * r + hunch, v * 0.54 - 0.03 + drape * 0.012 * Math.sin(a * 5), s * r);
  if (move >= 0) {
    const free = Math.pow(1 - smooth(0, 0.62, v), 1.4);
    if (move === DRAPE.back) {
      // Le vent de la course plaque le devant et gonfle le dos.
      out.x -= free * (c < 0 ? 0.075 : 0.03);
      out.y += free * (c < 0 ? 0.028 : 0);
    } else if (move === DRAPE.side) out.z += free * 0.06;
    else {
      const w = 0.016 * free * Math.sin(a * 5 + v * 9);
      out.x += c * w;
      out.z += s * w;
    }
  }
  return out;
}

/** Maillot : large, il flotte sur la culotte, épaulières dessous, col rond. */
export const torso = (fine: boolean) =>
  once('torso', fine, () => buildTorso(fine ? 72 : 32, fine ? 44 : 20));
function buildTorso(nu: number, nv: number): THREE.BufferGeometry {
  const build = (move: number) => shell(nu, nv, (u, v, out) => void torsoPoint(u, v, out, move));
  const g = build(-1);
  const rest = g.getAttribute('position').array;
  g.morphAttributes.position = [0, 1, 2].map((k) => {
    const p = build(k).getAttribute('position');
    for (let i = 0; i < p.array.length; i++) p.array[i]! -= rest[i]!;
    return p;
  });
  g.morphTargetsRelative = true;
  return g;
}

let pantsGeo: THREE.BufferGeometry | null = null;
export const pants = () =>
  (pantsGeo ??= shell(36, 10, (u, v, out) => {
    const a = u * Math.PI * 2;
    const r =
      superR(a, 0.13 + 0.018 * Math.sin(v * 3), 0.178, 2.5) * (v < 0.15 ? 0.5 + v * 3.3 : 1);
    out.set(Math.cos(a) * r, -0.12 + v * 0.24, Math.sin(a) * r);
  }));

/** Jambe de culotte : un tonneau rembourré. Repère : y = -0.5 (hanche) à 0.5 (genou). */
export const thigh = (fine: boolean) =>
  once('thigh', fine, () =>
    shell(fine ? 32 : 14, fine ? 18 : 9, (u, v, out) => {
      const a = u * Math.PI * 2;
      // Plaques de protection sur le devant et le côté, ourlet qui s'ouvre sur le genou.
      const plate = 0.045 * Math.pow(Math.abs(Math.sin(a * 2.5 + 0.4)), 0.35);
      const seam = 1 - 0.05 * Math.exp(-(((v - 0.55) / 0.035) ** 2));
      const lip = v > 0.97 ? 0.8 : 1;
      const r = (0.092 + 0.014 * Math.sin(v * 2.6) - 0.004 * v) * (0.97 + plate) * seam * lip;
      out.set(Math.cos(a) * r, v - 0.5, Math.sin(a) * r);
    }),
  );

/** Bas sur les protège-tibias : coque du genou, mollet, plis au-dessus du patin. */
export const sock = (fine: boolean) =>
  once('sock', fine, () =>
    shell(fine ? 28 : 12, fine ? 34 : 16, (u, v, out) => {
      const a = u * Math.PI * 2;
      const d = v; // 0 = genou, 1 = cheville
      const r = table(
        [
          [0, 0.002], // genou fermé et arrondi
          [0.04, 0.05],
          [0.13, 0.066],
          [0.28, 0.065],
          [0.46, 0.066],
          [0.8, 0.054],
          [1, 0.055],
        ],
        d,
      );
      const front = Math.max(0, Math.cos(a));
      const calf = Math.max(0, -Math.cos(a)) * 0.012 * Math.exp(-(((d - 0.42) / 0.18) ** 2));
      const slouch = smooth(0.62, 0.92, d) * 0.008 * Math.sin(d * 62 + Math.cos(a) * 0.9);
      const knee = 0.012 * front * Math.exp(-(((d - 0.14) / 0.08) ** 2));
      // Arête du protège-tibia sous le tissu.
      const shin = 0.012 * front ** 4 * smooth(0.22, 0.4, d) * (1 - smooth(0.6, 0.85, d));
      // Élastiques qui serrent le bas sous le genou.
      const tie = -0.003 * Math.exp(-(((d - 0.27) / 0.012) ** 2));
      const q = r + slouch + knee + shin + calf + tie;
      out.set(Math.cos(a) * q, d - 0.5, Math.sin(a) * q);
    }),
  );

/* ---------------------------------------------------------------- manches souples */

const p = V(0, 0, 0);
const t = V(0, 0, 0);
const s = V(0, 0, 0);
const w = V(0, 0, 0);
const n = V(0, 0, 0);
const ref = V(0, 0, 0);
const c1 = V(0, 0, 0);
const c2 = V(0, 0, 0);
const acc = V(0, 0, 0);
const hug = V(0, 0, 0);

const bell = (x: number, at: number, wide: number) => Math.exp(-(((x - at) / wide) ** 2));

/** Manche : un tube de tissu qui suit épaule → coude → poignet, recalculé à chaque image. */
export class Sleeve {
  static readonly NU = 18;
  static readonly NV = 28;
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  private nor: THREE.BufferAttribute;

  constructor(
    material: THREE.Material,
    private wide: number,
  ) {
    const { NU, NV } = Sleeve;
    const g = patch(NU, NV, (u, v, out) => void out.set(u, v, 0));
    const uv = new Float32Array((NU + 1) * (NV + 1) * 2);
    for (let j = 0; j <= NV; j++)
      for (let i = 0; i <= NU; i++) uv.set([i / NU, j / NV], (j * (NU + 1) + i) * 2);
    const idx: number[] = [];
    for (let j = 0; j < NV; j++)
      for (let i = 0; i < NU; i++) {
        const k = j * (NU + 1) + i;
        idx.push(k, k + 1, k + NU + 1, k + 1, k + NU + 2, k + NU + 1);
      }
    g.setIndex(idx);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.pos = g.getAttribute('position') as THREE.BufferAttribute;
    this.nor = g.getAttribute('normal') as THREE.BufferAttribute;
    this.pos.setUsage(THREE.DynamicDrawUsage);
    this.nor.setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
  }

  /** Deux segments droits, bras puis avant-bras, reliés par un coude court. */
  set(a: THREE.Vector3, elbow: THREE.Vector3, b: THREE.Vector3) {
    const { NU, NV } = Sleeve;
    const from = c1.copy(elbow).lerp(a, 0.34);
    const to = c2.copy(elbow).lerp(b, 0.34);
    ref.copy(a).lerp(b, 0.5).negate().add(elbow);
    // Plus le bras est plié, plus le tissu se froisse à l'intérieur du coude.
    const bend = Math.min(1, ref.length() / 0.14);
    if (ref.lengthSq() < 1e-6) ref.set(0, -1, 0);
    ref.normalize();
    acc.copy(from).add(to).addScaledVector(elbow, -2).multiplyScalar(2);
    let k = 0;
    for (let j = 0; j <= NV; j++) {
      const v = j / NV;
      let curl = 0;
      if (v < 0.36) {
        p.copy(a).lerp(from, v / 0.36);
        t.copy(from).sub(a).normalize();
      } else if (v > 0.64) {
        p.copy(to).lerp(b, (v - 0.64) / 0.36);
        t.copy(b).sub(to).normalize();
      } else {
        const q = (v - 0.36) / 0.28;
        p.set(0, 0, 0)
          .addScaledVector(from, (1 - q) * (1 - q))
          .addScaledVector(elbow, 2 * q * (1 - q))
          .addScaledVector(to, q * q);
        t.set(0, 0, 0)
          .addScaledVector(from, 2 * (q - 1))
          .addScaledVector(elbow, 2 * (1 - 2 * q))
          .addScaledVector(to, 2 * q);
        const pace = t.length() || 1e-3;
        t.divideScalar(pace);
        // Creux du coude : le tissu ne se retourne jamais sur lui-même.
        curl = hug.crossVectors(t, acc).length() / (pace * pace);
      }
      s.crossVectors(ref, t).normalize();
      w.crossVectors(t, s);
      // Épaule fermée et ronde : aucun trou visible entre la manche et le maillot.
      const cap = v < 0.18 ? Math.sqrt(1 - (1 - v / 0.18) ** 2) : 1;
      // Épaulière, bras, coudière, avant-bras qui s'affine vers le poignet.
      const base =
        0.068 +
        0.02 * bell(v, 0.16, 0.14) +
        0.004 * bell(v, 0.36, 0.1) +
        0.007 * bell(v, 0.68, 0.12) -
        0.004 * smooth(0.75, 1, v);
      const elbowPad = 0.012 * bell(v, 0.5, 0.09);
      const near = smooth(0.24, 0.4, v) * (1 - smooth(0.62, 0.78, v));
      const wave = Math.sin(v * 52);
      const end = smooth(0.74, 0.95, v) * 0.003 * Math.sin(v * 58);
      for (let i = 0; i <= NU; i++, k++) {
        const q = (i / NU) * Math.PI * 2;
        n.set(0, 0, 0).addScaledVector(s, Math.cos(q)).addScaledVector(w, Math.sin(q));
        // `inner` : côté creux du coude.
        const inner = n.dot(ref) > 0 ? 0 : 1;
        const crease = near * bend * 0.006 * wave * (0.3 + 0.7 * inner);
        const fold = (base + crease + end + elbowPad * (1 - inner)) * this.wide * cap;
        const deep = -n.dot(ref) * curl;
        const r = deep > 0 ? Math.max(Math.min(fold, 0.85 / deep), 0.05 * this.wide * cap) : fold;
        // La lumière accroche les plis : on incline un peu la normale.
        const slope =
          near * bend * 0.35 * Math.cos(v * 52) * (0.3 + 0.7 * inner) +
          smooth(0.74, 0.95, v) * 0.25 * Math.cos(v * 58);
        this.nor.setXYZ(k, n.x - t.x * slope, n.y - t.y * slope, n.z - t.z * slope);
        this.pos.setXYZ(k, p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}
