import * as THREE from 'three';
import type { TeamSide } from '@hockey-strat/engine';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Couleurs communes et petits outils de la 3D (pièces peintes puis soudées, toiles dessinées). */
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

/** Couleur des étiquettes de numéro au-dessus des joueurs. */
export const TAG: Record<TeamSide, string> = { home: LOOK.orange, away: '#1a1b20' };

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
