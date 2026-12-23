import * as THREE from 'three';
import type { TeamSide } from '@hockey-strat/engine';
import binUrl from './assets/joueur.bin?url';
import homeUrl from './assets/tissu_home.webp';
import awayUrl from './assets/tissu_away.webp';
import faceUrl from './assets/visage.webp';
import eyeUrl from './assets/yeux.webp';
import { canvasTex, dice } from './look';

/**
 * Le hockeyeur réaliste, préparé dans Blender (voir tools/patinoire) : tenue simulée comme un
 * vrai tissu et accrochée à dix os, casque, grille, gants, patins et crosse. Un seul fichier,
 * lu ici, avec une version légère (`_loin`) de chaque pièce.
 * Repères : x = devant, y = haut, z = côté droit.
 */

interface Part {
  n: number;
  tri: number;
  c: [number, number, number];
  s: number;
  /** Où commencent positions, normales, rôles, uv, os, poids et faces dans le fichier. */
  p: number;
  q: number;
  r: number;
  u?: number;
  j?: number;
  w?: number;
  i: number;
}
type P3 = [number, number, number];
export type JointName =
  | 'bassin'
  | 'cou'
  | 'tete'
  | `${'epaule' | 'coude' | 'main' | 'hanche' | 'genou' | 'cheville'}${'G' | 'D'}`;
interface Header {
  meshes: Record<string, Part>;
  roles: string[];
  bones: string[];
  joints: Record<JointName, P3>;
}

/** Endroit du dos où l'on écrit le nom et le numéro, sur l'image du maillot (px, sur 2048). */
const BACK = { x: 258, y: 1642, perM: 800 };

/** Matière de chaque rôle : couleur chez nous, couleur en face, rugosité, métal. */
const ROLE: Record<string, [string, string, number, number]> = {
  casque: ['#f1f3f6', '#17191e', 0.24, 0],
  mousse: ['#15171b', '#15171b', 0.9, 0],
  'plastique noir': ['#121317', '#0c0d10', 0.4, 0],
  vis: ['#9aa0a6', '#9aa0a6', 0.35, 1],
  grille: ['#d5dae0', '#d5dae0', 0.22, 1],
  gant: ['#12224a', '#17191e', 0.52, 0],
  'gant 2': ['#1a2f61', '#24262d', 0.46, 0],
  paume: ['#b39b76', '#a7a29a', 0.85, 0],
  'gant filet': ['#f26112', '#f1f2f4', 0.5, 0],
  patin: ['#111216', '#111216', 0.3, 0],
  'patin bout': ['#1b1c21', '#1b1c21', 0.2, 0],
  languette: ['#2a2c31', '#2a2c31', 0.8, 0],
  lacets: ['#f1f2f3', '#f1f2f3', 0.8, 0],
  'porte-lame': ['#eef1f4', '#eef1f4', 0.28, 0],
  lame: ['#c9d0d7', '#c9d0d7', 0.14, 1],
  'patin logo': ['#42464e', '#42464e', 0.3, 0],
  'gardien blanc': ['#eff1f4', '#eff1f4', 0.4, 0],
  'gardien couleur': ['#12224a', '#17191e', 0.4, 0],
  'gardien filet': ['#f26112', '#8f95a0', 0.4, 0],
  'gardien dos': ['#1a1c22', '#1a1c22', 0.8, 0],
  'gardien lacet': ['#cfc09a', '#cfc09a', 0.8, 0],
  manche: ['#14161a', '#1b1c20', 0.28, 0],
  'manche 2': ['#f26112', '#e9ebee', 0.35, 0],
  ruban: ['#ffffff', '#ffffff', 0.92, 0],
};

let head: Header | null = null;
let data: ArrayBuffer;

/** Télécharge le modèle ; un réseau hésitant a droit à deux autres essais. */
async function load(tries = 3): Promise<void> {
  try {
    const r = await fetch(binUrl);
    if (!r.ok) throw new Error(`Modèle 3D illisible (${r.status})`);
    const buf = await r.arrayBuffer();
    const len = new DataView(buf).getUint32(0, true);
    const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as Header;
    data = buf.slice(4 + len);
    head = h;
  } catch (e) {
    if (tries <= 1) throw e;
    await new Promise((next) => setTimeout(next, 1500));
    await load(tries - 1);
  }
}
/** Prêt quand le modèle est lu ; les joueurs s'habillent à ce moment-là. */
export const modelReady: Promise<void> = load();
export const hasModel = () => head !== null;

const images = new Map<string, THREE.Texture>();
function image(url: string) {
  let t = images.get(url);
  if (!t) {
    t = new THREE.TextureLoader().load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    images.set(url, t);
  }
  return t;
}

export const joint = (n: JointName, out = new THREE.Vector3()) => out.fromArray(head!.joints[n]);

const geos = new Map<string, THREE.BufferGeometry>();
/** Une pièce du modèle ; `team` peint chaque matière, sans lui la couleur vient d'une image. */
export function part(name: string, fine: boolean, team?: TeamSide): THREE.BufferGeometry {
  const file = !fine && head!.meshes[`${name}_loin`] ? `${name}_loin` : name;
  const key = `${file}|${team ?? ''}`;
  const known = geos.get(key);
  if (known) return known;
  const m = head!.meshes[file]!;
  const g = new THREE.BufferGeometry();
  const raw = new Int16Array(data, m.p, m.n * 3);
  const pos = new Float32Array(m.n * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = (raw[i]! / 32767) * m.s + m.c[i % 3]!;
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(data, m.q, m.n * 3), 3, true));
  if (m.u !== undefined)
    g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(data, m.u, m.n * 2), 2, true));
  if (m.j !== undefined && m.w !== undefined) {
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(data, m.j, m.n * 4), 4));
    g.setAttribute(
      'skinWeight',
      new THREE.BufferAttribute(new Uint8Array(data, m.w, m.n * 4), 4, true),
    );
  }
  const faces =
    m.n < 65536 ? new Uint16Array(data, m.i, m.tri * 3) : new Uint32Array(data, m.i, m.tri * 3);
  g.setIndex(new THREE.BufferAttribute(faces, 1));
  // Couleur et matière par sommet : l'ombre propre (calculée dans Blender) assombrit les creux.
  const roles = new Uint8Array(data, m.r, m.n * 2);
  const col = new Float32Array(m.n * 3);
  const rm = new Float32Array(m.n * 2);
  const mix = head!.roles.map((r) => {
    const k = ROLE[r];
    const c = new THREE.Color(team && k ? k[team === 'home' ? 0 : 1] : '#ffffff');
    return { c, rough: k?.[2] ?? 0.6, metal: k?.[3] ?? 0 };
  });
  for (let i = 0; i < m.n; i++) {
    const k = mix[roles[i * 2]!]!;
    const ao = 0.3 + 0.7 * (roles[i * 2 + 1]! / 255);
    col[i * 3] = k.c.r * ao;
    col[i * 3 + 1] = k.c.g * ao;
    col[i * 3 + 2] = k.c.b * ao;
    rm[i * 2] = k.rough;
    rm[i * 2 + 1] = k.metal;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('rm', new THREE.BufferAttribute(rm, 2));
  geos.set(key, g);
  return g;
}

/* ---------------------------------------------------------------- matières */

/** Équipement : rugosité et métal viennent de chaque sommet. */
function gear(color = '#ffffff') {
  const m = new THREE.MeshStandardMaterial({ color, vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 rm;\nvarying vec2 vRm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRm = rm;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRm;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRm.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRm.y;');
  };
  m.customProgramCacheKey = () => 'gear';
  return m;
}
export const gearMat = gear();
const tapes = new Map<string, THREE.MeshStandardMaterial>();
/** Crosse rubanée : la couleur teinte le ruban (blanc) et ne se voit pas sur le carbone noir. */
export function tapedMat(color: string) {
  let m = tapes.get(color);
  if (!m) tapes.set(color, (m = gear(color)));
  return m;
}

/** Maille ajourée du maillot : un relief minuscule, visible de tout près. */
let knit: THREE.Texture | null = null;
function weave() {
  if (knit) return knit;
  knit = canvasTex(
    32,
    32,
    (g) => {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 32, 32);
      g.fillStyle = '#444';
      for (const [x, y] of [
        [8, 8],
        [24, 24],
      ] as const) {
        g.beginPath();
        g.ellipse(x, y, 4, 5.5, 0, 0, 7);
        g.fill();
      }
    },
    false,
  );
  knit.wrapS = knit.wrapT = THREE.RepeatWrapping;
  knit.repeat.set(300, 300);
  knit.anisotropy = 4;
  return knit;
}

const cloths = new Map<string, THREE.MeshStandardMaterial>();
/** Tenue complète d'un joueur : l'image de l'équipe, avec son nom et son numéro dans le dos. */
export function clothMat(
  team: TeamSide,
  digits: string,
  name = '',
  hero = false,
): THREE.MeshStandardMaterial {
  const key = `${team}|${digits}|${name}|${hero}`;
  let m = cloths.get(key);
  if (m) return m;
  const url = team === 'home' ? homeUrl : awayUrl;
  m = new THREE.MeshStandardMaterial({
    map: image(url),
    bumpMap: weave(),
    bumpScale: 0.6,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  cloths.set(key, m);
  const own = m;
  const paint = (img: HTMLImageElement) => {
    // De près seulement le héros mérite 2048 px : les autres tiennent en 1024.
    const size = hero ? 2048 : 1024;
    const tex = canvasTex(size, size, (g) => {
      const k = size / 2048;
      g.scale(k, k);
      g.drawImage(img, 0, 0, 2048, 2048);
      number(g, team, digits, name);
    });
    tex.anisotropy = 8;
    own.map = tex;
    own.needsUpdate = true;
  };
  const el = new Image();
  el.onload = () => paint(el);
  el.src = url;
  return m;
}

function number(g: CanvasRenderingContext2D, team: TeamSide, digits: string, name: string) {
  const u = BACK.perM;
  g.save();
  g.translate(BACK.x, BACK.y);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'miter';
  g.miterLimit = 3;
  const font = (px: number) => `900 ${px}px Ruban, "Arial Black", Impact, system-ui, sans-serif`;
  const y = name ? 0.08 * u : 0.055 * u;
  const size = 0.25 * u;
  g.font = font(size);
  const wide = size * 1.35;
  g.strokeStyle = team === 'home' ? '#f2610f' : '#9298a3';
  g.lineWidth = size * 0.12;
  g.strokeText(digits, 0, y, wide);
  g.fillStyle = team === 'home' ? '#f4f5f7' : '#15171b';
  g.fillText(digits, 0, y, wide);
  if (name) {
    g.font = font(0.058 * u);
    g.fillStyle = team === 'home' ? '#f4f5f7' : '#15171b';
    g.fillText(name.toUpperCase(), 0, -0.082 * u, 0.28 * u);
  }
  g.restore();
}

let skinM: THREE.MeshStandardMaterial | null = null;
export const skinMat = () =>
  (skinM ??= new THREE.MeshStandardMaterial({
    map: image(faceUrl),
    vertexColors: true,
    roughness: 0.52,
  }));
let eyeM: THREE.MeshStandardMaterial | null = null;
export const eyeMat = () =>
  (eyeM ??= new THREE.MeshStandardMaterial({ map: image(eyeUrl), roughness: 0.12 }));

/** Cheveux : quatre mèches de fils, effilées vers la pointe, teintées pour chaque joueur. */
let strands: THREE.Texture | null = null;
function strandTex() {
  return (strands ??= canvasTex(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const roll = dice(31);
    for (let q = 0; q < 4; q++)
      for (let i = 0; i < 95; i++) {
        const x = w * ((q + 0.06 + 0.88 * roll()) / 4);
        const tone = 120 + Math.round(roll() * 135);
        const end = h * (0.62 + 0.38 * Math.sqrt(roll()));
        g.strokeStyle = `rgb(${tone},${tone},${tone})`;
        g.lineWidth = 1.6 + roll() * 3;
        g.beginPath();
        g.moveTo(x, 0);
        const mid = w * ((q + 0.5) / 4);
        g.bezierCurveTo(
          x,
          end * 0.4,
          x,
          end * 0.7,
          x + (mid - x) * 0.35 + (roll() - 0.5) * 10,
          end,
        );
        g.stroke();
      }
  }));
}
const hairs = new Map<string, THREE.MeshStandardMaterial>();
export function hairMat(color: string): THREE.MeshStandardMaterial {
  let m = hairs.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      map: strandTex(),
      color,
      vertexColors: true,
      alphaTest: 0.45,
      roughness: 0.42,
      side: THREE.DoubleSide,
    });
    hairs.set(color, m);
  }
  return m;
}

/* ---------------------------------------------------------------- os */

const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const Z = new THREE.Vector3();
/** Repère d'un membre : origine a, axe y vers b, x du côté de `pole`. */
export function limbFrame(
  out: THREE.Matrix4,
  a: THREE.Vector3,
  b: THREE.Vector3,
  pole: THREE.Vector3,
  stretch = 1,
): THREE.Matrix4 {
  Y.copy(b).sub(a).normalize();
  X.copy(pole).addScaledVector(Y, -pole.dot(Y)).normalize();
  Z.crossVectors(X, Y);
  return out.makeBasis(X, Y.multiplyScalar(stretch), Z).setPosition(a);
}

export type BoneName = 'bassin' | 'buste' | `${'bras' | 'avant' | 'cuisse' | 'tibia'}${'G' | 'D'}`;

/** La tenue accrochée à ses dix os ; `pose` place chaque os d'après deux points et un côté. */
export class Outfit {
  readonly mesh: THREE.SkinnedMesh;
  private bones = new Map<BoneName, THREE.Bone>();
  private inverse = new Map<BoneName, THREE.Matrix4>();

  constructor(material: THREE.Material) {
    const names = head!.bones as BoneName[];
    const list = names.map((n) => {
      const b = new THREE.Bone();
      b.matrixAutoUpdate = false;
      this.bones.set(n, b);
      this.inverse.set(n, bindFrame(n).invert());
      return b;
    });
    this.mesh = new THREE.SkinnedMesh(part('tenue', false), material);
    for (const b of list) this.mesh.add(b);
    // La pose est écrite comme un déplacement depuis la pose du modèle : inverses neutres.
    this.mesh.bind(
      new THREE.Skeleton(
        list,
        list.map(() => new THREE.Matrix4()),
      ),
      new THREE.Matrix4(),
    );
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
  }

  /** `frame` : repère voulu de l'os, dans le repère du groupe. */
  pose(name: BoneName, frame: THREE.Matrix4) {
    this.bones.get(name)!.matrix.multiplyMatrices(frame, this.inverse.get(name)!);
    this.bones.get(name)!.matrixWorldNeedsUpdate = true;
  }

  detail(fine: boolean) {
    this.mesh.geometry = part('tenue', fine);
  }
}

const FWD = new THREE.Vector3(1, 0, 0);
/** Côté vers lequel plie un bras, pour que la manche tourne avec le coude. */
export function elbowPole(
  sh: THREE.Vector3,
  el: THREE.Vector3,
  wr: THREE.Vector3,
  out = new THREE.Vector3(),
) {
  const mid = sh.clone().add(wr).multiplyScalar(0.5);
  return out.copy(el).sub(mid);
}

/** Repère de l'os dans la pose du modèle. */
function bindFrame(n: BoneName): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  const s = n.slice(-1) as 'G' | 'D';
  const j = (k: JointName) => joint(k);
  if (n === 'bassin' || n === 'buste') return limbFrame(m, j('bassin'), j('cou'), FWD);
  if (n.startsWith('cuisse')) return limbFrame(m, j(`hanche${s}`), j(`genou${s}`), FWD);
  if (n.startsWith('tibia')) return limbFrame(m, j(`genou${s}`), j(`cheville${s}`), FWD);
  const [a, b, c] = [j(`epaule${s}`), j(`coude${s}`), j(`main${s}`)];
  const pole = elbowPole(a, b, c);
  return n.startsWith('bras') ? limbFrame(m, a, b, pole) : limbFrame(m, b, c, pole);
}
