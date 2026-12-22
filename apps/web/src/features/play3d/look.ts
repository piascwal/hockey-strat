import * as THREE from 'three';
import type { TeamSide } from '@hockey-strat/engine';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Le « look » de la 3D : une petite patinoire faite main. Couleurs communes et petits outils
 * de modelage (surfaces dessinées par une formule, pièces peintes puis soudées en un seul objet).
 */
export const LOOK = {
  night: '#0a1230',
  navy: '#101c47',
  navySoft: '#24367a',
  orange: '#ff4014',
  tape: '#fbfaf4',
  rubber: '#1a1b20',
  goalRed: '#c8102e',
  silver: '#b2b3b6',
  sun: '#ffc46b',
  wood: '#d9a566',
  woodDark: '#a8733f',
  steel: '#cfd8dc',
} as const;

/** Une tenue : tissus et accessoires d'une équipe. */
export interface Kit {
  main: string;
  /** Nuance de `main` pour les motifs ton sur ton. */
  soft: string;
  second: string;
  dark: string;
  trim: string;
  number: string;
  /** Contour des numéros. */
  edge: string;
  collar: string;
  pants: string;
  helmet: string;
}

/** Bleu nuit et orange, écailles de serpent (nous) ; blanc et noir (eux). */
export const KIT: Record<TeamSide, Kit> = {
  home: {
    main: '#16245a',
    soft: '#1e2f70',
    second: LOOK.orange,
    dark: LOOK.navy,
    trim: '#ffffff',
    number: '#ffffff',
    edge: LOOK.orange,
    collar: LOOK.navy,
    pants: '#13204f',
    helmet: '#f7f8fa',
  },
  away: {
    main: '#ffffff',
    soft: '#e6e8ec',
    second: '#9aa0ad',
    dark: '#1a1b20',
    trim: '#1a1b20',
    number: '#1a1b20',
    edge: '#c3c8d2',
    collar: '#1a1b20',
    pants: '#1f2127',
    helmet: '#24262d',
  },
};

/** Réglages de l'enfant : son numéro et la couleur du ruban de sa crosse. */
export interface MyLook {
  name?: string;
  number?: string;
  tape?: string;
  /** « Moi » : garçon aux cheveux cuivrés mi-longs, mèche devant les yeux. */
  hero?: boolean;
}

/** Tirage stable : le même joueur garde toujours la même tête. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Suite de nombres pseudo-aléatoires (0..1), rejouable à l'identique. */
export function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Surface fermée sur elle-même en u (tour complet), ouverte en v. `f` donne le point ;
 * les normales sont raccordées à la couture. Les faces regardent vers l'extérieur.
 */
export function shell(
  nu: number,
  nv: number,
  f: (u: number, v: number, out: THREE.Vector3) => void,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      f(i === nu ? 0 : i / nu, j / nv, p);
      pos.push(p.x, p.y, p.z);
      uv.push(i / nu, j / nv);
    }
  const w = nu + 1;
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * w + i;
      idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Sens des faces : la normale moyenne doit s'éloigner de l'axe central.
  g.computeBoundingBox();
  const c = g.boundingBox!.getCenter(new THREE.Vector3());
  const n = g.getAttribute('normal');
  let out = 0;
  for (let i = 0; i < n.count; i++)
    out +=
      n.getX(i) * (pos[i * 3]! - c.x) +
      n.getY(i) * (pos[i * 3 + 1]! - c.y) +
      n.getZ(i) * (pos[i * 3 + 2]! - c.z);
  if (out < 0) {
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i]!;
      idx[i] = idx[i + 1]!;
      idx[i + 1] = t;
    }
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  for (let j = 0; j <= nv; j++) {
    const a = j * w;
    const b = a + nu;
    p.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, p.x, p.y, p.z);
    n.setXYZ(b, p.x, p.y, p.z);
  }
  return g;
}

/** Nappe ouverte (paupière, bouche, iris…), tournée vers l'extérieur vu de `from`. */
export function patch(
  nu: number,
  nv: number,
  f: (u: number, v: number, out: THREE.Vector3) => void,
  from = new THREE.Vector3(),
): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      f(i / nu, j / nv, p);
      pos.push(p.x, p.y, p.z);
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i;
        idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.getAttribute('normal');
  let out = 0;
  for (let i = 0; i < n.count; i++)
    out +=
      n.getX(i) * (pos[i * 3]! - from.x) +
      n.getY(i) * (pos[i * 3 + 1]! - from.y) +
      n.getZ(i) * (pos[i * 3 + 2]! - from.z);
  if (out < 0) {
    g.setIndex(idx.map((_, i) => idx[i - (i % 3) + [0, 2, 1][i % 3]!]!));
    g.computeVertexNormals();
  }
  return g;
}

type Tint = THREE.ColorRepresentation | ((p: THREE.Vector3, i: number) => THREE.Color);

/** Peint une pièce (couleur unie, ou choisie point par point), prête à être soudée à d'autres. */
export function paint(g: THREE.BufferGeometry, color: Tint) {
  const out = g.clone();
  out.clearGroups();
  for (const k of Object.keys(out.attributes))
    if (k !== 'position' && k !== 'normal') out.deleteAttribute(k);
  const pos = out.getAttribute('position');
  const n = pos.count;
  const col = new Float32Array(n * 3);
  const flat = typeof color === 'function' ? null : new THREE.Color(color);
  const p = new THREE.Vector3();
  for (let i = 0; i < n; i++)
    (
      flat ??
      (color as (p: THREE.Vector3, i: number) => THREE.Color)(p.fromBufferAttribute(pos, i), i)
    ).toArray(col, i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // Toutes les pièces partagent leurs sommets : moins de calculs pour le téléphone.
  if (!out.index) out.setIndex(Array.from({ length: n }, (_, i) => i));
  return out;
}

export const weld = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts)!;

/**
 * Pièce qui change de forme : `build(k)` donne la forme de repos (k = -1) puis chaque variante,
 * avec les mêmes sommets. `kinds` liste les variantes qui la concernent.
 */
export interface Living {
  build: (k: number) => THREE.BufferGeometry;
  color: Tint;
  kinds: readonly number[];
}

/** Soude des pièces fixes et des pièces vivantes ; `count` variantes, mélangées par l'écran. */
export function weldLiving(
  fixed: THREE.BufferGeometry[],
  living: Living[],
  count: number,
): THREE.BufferGeometry {
  const rest = living.map((l) => paint(l.build(-1), l.color));
  const g = weld([...fixed, ...rest]);
  const total = g.getAttribute('position').count;
  const start = fixed.reduce((n, f) => n + f.getAttribute('position').count, 0);
  g.morphAttributes.position = Array.from({ length: count }, (_, k) => {
    const d = new Float32Array(total * 3);
    let o = start * 3;
    living.forEach((l, i) => {
      const a = rest[i]!.getAttribute('position').array;
      if (l.kinds.includes(k)) {
        const b = l.build(k).getAttribute('position').array;
        for (let j = 0; j < a.length; j++) d[o + j] = b[j]! - a[j]!;
      }
      o += a.length;
    });
    return new THREE.BufferAttribute(d, 3);
  });
  g.morphTargetsRelative = true;
  return g;
}

/** Déplace, tourne et met à l'échelle une pièce (dans cet ordre inverse), sans copie. */
export function placed(
  g: THREE.BufferGeometry,
  p: [number, number, number],
  s: [number, number, number] | number = 1,
  r: [number, number, number] = [0, 0, 0],
) {
  const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
  return g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...p),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
      sc,
    ),
  );
}

export const tubeAlong = (pts: THREE.Vector3[], r: number, seg = 14, sides = 6, closed = false) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg, r, sides, closed);

/** Toile dessinée → texture (couleurs sRGB). */
export function canvasTex(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  srgb = true,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Tête de vipère de face (dessin original) : museau en triangle, zigzag, crocs. */
export function drawViper(
  g: CanvasRenderingContext2D,
  r: number,
  main: string,
  detail: string,
  eyes: string = LOOK.sun,
) {
  g.save();
  g.scale(r, r);
  g.lineJoin = 'round';
  const head = () => {
    g.beginPath();
    g.moveTo(0, -0.86);
    g.bezierCurveTo(0.42, -0.86, 0.92, -0.55, 0.86, -0.14);
    g.bezierCurveTo(0.8, 0.16, 0.5, 0.3, 0.4, 0.62);
    g.quadraticCurveTo(0.22, 0.84, 0, 0.84);
    g.quadraticCurveTo(-0.22, 0.84, -0.4, 0.62);
    g.bezierCurveTo(-0.5, 0.3, -0.8, 0.16, -0.86, -0.14);
    g.bezierCurveTo(-0.92, -0.55, -0.42, -0.86, 0, -0.86);
  };
  head();
  g.fillStyle = main;
  g.fill();
  g.strokeStyle = detail;
  g.lineWidth = 0.11;
  g.beginPath();
  for (const [x, y] of [
    [0, -0.8],
    [0.2, -0.62],
    [-0.2, -0.42],
    [0.2, -0.22],
    [-0.2, -0.02],
    [0, 0.12],
  ] as const)
    g.lineTo(x, y);
  g.stroke();
  for (const k of [-1, 1]) {
    g.fillStyle = eyes;
    g.beginPath();
    g.moveTo(k * 0.22, 0.2);
    g.quadraticCurveTo(k * 0.34, -0.12, k * 0.66, -0.16);
    g.quadraticCurveTo(k * 0.56, 0.16, k * 0.22, 0.2);
    g.fill();
    g.fillStyle = LOOK.rubber;
    g.beginPath();
    g.ellipse(k * 0.43, 0.01, 0.045, 0.14, k * 0.5, 0, 7);
    g.fill();
    g.fillStyle = LOOK.tape;
    g.beginPath();
    g.moveTo(k * 0.12, 0.76);
    g.lineTo(k * 0.34, 0.66);
    g.lineTo(k * 0.2, 1.12);
    g.fill();
  }
  g.restore();
}
