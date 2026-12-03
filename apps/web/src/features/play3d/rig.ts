import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PlayerFrame, TeamSide, Vec2 } from '@hockey-strat/engine';
import { TEAM_COLORS } from '../board/colors';
import {
  SKIN,
  STICK_SHAFT,
  WHITE,
  geo,
  labelSprite,
  mat,
  numberMaterial,
  ringMat,
  setBetween,
  shadowMat,
} from './player';

/**
 * Hockeyeur à partir d'un vrai corps humain articulé (squelette) :
 * « Superhero Male » de Quaternius (CC0, public/models/CREDITS.txt), allégé pour le web.
 * On l'habille en hockeyeur (casque, maillot ample numéroté, culotte, bas, patins, gants)
 * et on le pose image par image : genoux fléchis, buste penché, foulée de patinage,
 * bras qui tiennent la crosse calculée par le moteur (cinématique inverse à deux os).
 *
 * Repère du modèle : y = haut, +z = devant, +x = gauche du joueur (pose en T).
 */

export interface Player3D {
  readonly group: THREE.Group;
  setRole(focus: boolean, firstPerson: boolean): void;
  update(pf: PlayerFrame): void;
  updateSimple(pos: Vec2, facing: number, moving: boolean): void;
}

const MODEL_URL = `${import.meta.env.BASE_URL}models/hockeyeur.glb`;
const BODY_MESH = 'SuperHero_Male';

/* ---------------------------------------------------------------- chargement */

export interface RigTemplate {
  scene: THREE.Object3D;
  /** Partie de l'équipement de chaque sommet du corps (voir Region). */
  regions: Uint8Array;
  /** Corps au repos (repère du modèle) : positions, normales lissées, triangles. */
  rest: Float32Array;
  normals: Float32Array;
  /** Sommets confondus (même position) : même numéro. */
  weld: Int32Array;
  index: ArrayLike<number>;
  /** Os principal de chaque sommet, et poids de peau (pour lier les vêtements). */
  bones: Uint8Array;
  boneNames: string[];
  skinIndex: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  skinWeight: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
}

const enum Region {
  Skin,
  Jersey,
  Glove,
  Pants,
  Sock,
  Stripe,
  Skate,
}

let loading: Promise<RigTemplate | null> | null = null;

/** Charge le modèle une fois (≈ 180 Ko). En cas d'échec, on garde les joueurs simples. */
export function loadRig(): Promise<RigTemplate | null> {
  loading ??= new GLTFLoader()
    .loadAsync(MODEL_URL)
    .then((g) => prepare(g.scene))
    .catch(() => null);
  return loading;
}

function prepare(scene: THREE.Object3D): RigTemplate {
  scene.updateMatrixWorld(true);
  const body = scene.getObjectByName(BODY_MESH) as THREE.SkinnedMesh;
  body.skeleton.update();
  const pos = body.geometry.getAttribute('position');
  const si = body.geometry.getAttribute('skinIndex');
  const sw = body.geometry.getAttribute('skinWeight');
  const names = body.skeleton.bones.map((b) => b.name);
  const regions = new Uint8Array(pos.count);
  const bones = new Uint8Array(pos.count);
  const rest = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    body.applyBoneTransform(i, v);
    let best = 0;
    let bw = -1;
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k);
      if (w > bw) {
        bw = w;
        best = si.getComponent(i, k);
      }
    }
    regions[i] = regionOf(names[best] ?? '', v);
    bones[i] = best;
    v.toArray(rest, i * 3);
  }
  const index = body.geometry.getIndex()!.array;
  return {
    scene,
    regions,
    rest,
    ...weldedNormals(rest, index),
    index,
    bones,
    boneNames: names,
    skinIndex: si,
    skinWeight: sw,
  };
}

/** Normales lissées, identiques pour les sommets confondus (pas de fente aux coutures). */
function weldedNormals(
  rest: Float32Array,
  index: ArrayLike<number>,
): { normals: Float32Array; weld: Int32Array } {
  const n = rest.length / 3;
  const key = (i: number) =>
    `${Math.round(rest[i * 3]! * 2000)},${Math.round(rest[i * 3 + 1]! * 2000)},${Math.round(rest[i * 3 + 2]! * 2000)}`;
  const ids = new Map<string, number>();
  const group = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = key(i);
    let g = ids.get(k);
    if (g === undefined) {
      g = ids.size;
      ids.set(k, g);
    }
    group[i] = g;
  }
  const acc = new Float32Array(ids.size * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let t = 0; t < index.length; t += 3) {
    a.fromArray(rest, index[t]! * 3);
    b.fromArray(rest, index[t + 1]! * 3);
    c.fromArray(rest, index[t + 2]! * 3);
    const f = c.sub(b).cross(a.sub(b)); // pondérée par l'aire
    for (let k = 0; k < 3; k++) {
      const g = group[index[t + k]!]! * 3;
      acc[g] = acc[g]! + f.x;
      acc[g + 1] = acc[g + 1]! + f.y;
      acc[g + 2] = acc[g + 2]! + f.z;
    }
  }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a.fromArray(acc, group[i]! * 3).normalize();
    a.toArray(out, i * 3);
  }
  return { normals: out, weld: group };
}

/**
 * Lisse un vêtement (laplacien) : le tissu ne colle pas aux muscles. Les bords (ourlets)
 * ne glissent que le long du bord, pour rester nets et sans dents de scie.
 */
function smoothShell(pos: Float32Array, idx: number[], weld: Int32Array, iterations: number) {
  const n = pos.length / 3;
  // Sommets confondus (coutures) : on lisse par groupe.
  const ids = new Map<number, number>();
  const gOf = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    let g = ids.get(weld[i]!);
    if (g === undefined) {
      g = ids.size;
      ids.set(weld[i]!, g);
    }
    gOf[i] = g;
  }
  const G = ids.size;
  const edges = new Map<number, number>();
  const ek = (a: number, b: number) => (a < b ? a * G + b : b * G + a);
  for (let t = 0; t < idx.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = gOf[idx[t + k]!]!;
      const b = gOf[idx[t + ((k + 1) % 3)]!]!;
      if (a !== b) edges.set(ek(a, b), (edges.get(ek(a, b)) ?? 0) + 1);
    }
  }
  const nb: number[][] = Array.from({ length: G }, () => []);
  const border = new Uint8Array(G);
  for (const [key, count] of edges) {
    const a = Math.floor(key / G);
    const b = key % G;
    if (count === 1) border[a] = border[b] = 1;
  }
  for (const [key, count] of edges) {
    const a = Math.floor(key / G);
    const b = key % G;
    // Un sommet du bord ne suit que ses voisins du bord.
    if (!border[a] || count === 1) nb[a]!.push(b);
    if (!border[b] || count === 1) nb[b]!.push(a);
  }
  let cur = new Float32Array(G * 3);
  for (let i = 0; i < n; i++) cur.set(pos.subarray(i * 3, i * 3 + 3), gOf[i]! * 3);
  let next = new Float32Array(G * 3);
  for (let it = 0; it < iterations; it++) {
    for (let g = 0; g < G; g++) {
      const list = nb[g]!;
      for (let c = 0; c < 3; c++) {
        let m = 0;
        for (const o of list) m += cur[o * 3 + c]!;
        const v = cur[g * 3 + c]!;
        next[g * 3 + c] = list.length ? v + 0.5 * (m / list.length - v) : v;
      }
    }
    [cur, next] = [next, cur];
  }
  for (let i = 0; i < n; i++) pos.set(cur.subarray(gOf[i]! * 3, gOf[i]! * 3 + 3), i * 3);
}

/** Couleur d'un sommet selon l'os qui le porte et sa hauteur (pose de repos). */
function regionOf(bone: string, p: THREE.Vector3): Region {
  if (/^(Head|neck)/.test(bone)) return Region.Skin;
  if (/hand|index|middle|ring|pinky|thumb/.test(bone)) return Region.Glove;
  if (/lowerarm/.test(bone)) {
    const ax = Math.abs(p.x);
    if (ax > 0.6) return Region.Glove;
    return Region.Jersey;
  }
  if (/spine|clavicle|upperarm/.test(bone)) return Region.Jersey;
  if (/pelvis|thigh/.test(bone)) return p.y > 1.08 ? Region.Jersey : Region.Pants;
  if (/calf/.test(bone)) {
    if (p.y < 0.19) return Region.Skate;
    return Region.Sock;
  }
  return Region.Skate;
}

const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
const coloredCache = new Map<string, THREE.BufferGeometry>();

/** Corps aux couleurs de l'équipe (une géométrie par équipe, partagée). */
function coloredGeometry(
  tpl: RigTemplate,
  base: THREE.BufferGeometry,
  team: TeamSide,
  goalie: boolean,
) {
  const key = `${team}|${goalie}`;
  let g = coloredCache.get(key);
  if (!g) {
    const c = TEAM_COLORS[team];
    const palette: Record<Region, THREE.Color> = {
      [Region.Skin]: new THREE.Color(SKIN),
      [Region.Jersey]: new THREE.Color(c.fill),
      [Region.Glove]: new THREE.Color(goalie ? WHITE : c.dark),
      [Region.Pants]: new THREE.Color(c.dark),
      [Region.Sock]: new THREE.Color(c.fill),
      [Region.Stripe]: new THREE.Color(WHITE),
      [Region.Skate]: new THREE.Color('#141518'),
    };
    g = base.clone();
    const col = new Float32Array(tpl.regions.length * 3);
    tpl.regions.forEach((r, i) => palette[r as Region].toArray(col, i * 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    coloredCache.set(key, g);
  }
  return g;
}

/* ---------------------------------------------------------------- vêtements */

/**
 * Les vêtements sont des « peaux » du corps : on reprend les triangles d'une partie du corps
 * (torse et bras pour le maillot, tête pour le casque…), on les gonfle le long des normales
 * de quelques centimètres, et on les lie au même squelette. Ils épousent donc la forme du corps
 * et bougent avec lui, comme de vrais vêtements (technique classique des jeux : vêtements
 * en SkinnedMesh partageant le squelette du personnage).
 */
type Part = 'jersey' | 'pants' | 'socks' | 'gloves' | 'skates' | 'helmet';
const PARTS: readonly Part[] = ['jersey', 'pants', 'socks', 'gloves', 'skates', 'helmet'];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Épaisseur (m) du vêtement sur ce sommet, ou -1 s'il n'en fait pas partie. */
function thickness(part: Part, bone: string, p: THREE.Vector3, goalie: boolean): number {
  const ax = Math.abs(p.x);
  const isHand = /hand|index|middle|ring|pinky|thumb/.test(bone);
  switch (part) {
    case 'jersey': {
      const torso = /spine|clavicle/.test(bone) || (/pelvis|thigh/.test(bone) && p.y > 0.98);
      const arm = /upperarm/.test(bone) || (/lowerarm/.test(bone) && ax < 0.62);
      if (!torso && !arm) return -1;
      const g = goalie ? 1.35 : 1;
      if (arm) {
        // Manches amples, coudières sous le maillot.
        const elbow = 1 - smooth(0.02, 0.07, Math.abs(ax - 0.46));
        return (0.046 + elbow * 0.02 + (1 - smooth(0.2, 0.3, ax)) * 0.03) * g;
      }
      // Épaulières (haut du torse), maillot qui flotte en bas.
      const pads = smooth(1.3, 1.46, p.y) * (1 - smooth(1.5, 1.6, p.y));
      const hem = 1 - smooth(1.0, 1.16, p.y);
      return (0.05 + pads * 0.025 + hem * 0.055) * g;
    }
    case 'pants': {
      if (!/pelvis|thigh|spine_01/.test(bone) || p.y < 0.64 || p.y > 1.13) return -1;
      const g = goalie ? 1.2 : 1;
      return (0.058 + (1 - smooth(0.66, 0.8, p.y)) * 0.012 + smooth(0.86, 0.98, p.y) * 0.012) * g;
    }
    case 'socks': {
      const calf = /calf/.test(bone) && p.y > 0.17;
      const knee = /thigh/.test(bone) && p.y < 0.72;
      if (!calf && !knee) return -1;
      // Protège-tibias sous les bas (plus épais devant) ; jambières pour le gardien.
      const front = smooth(-0.08, 0.02, p.z);
      return goalie ? 0.07 + front * 0.06 : 0.026 + front * 0.014;
    }
    case 'gloves': {
      if (!isHand && !(/lowerarm/.test(bone) && ax >= 0.6)) return -1;
      if (goalie) return isHand ? 0.06 : 0.055;
      return isHand ? 0.03 : 0.04 + smooth(0.6, 0.68, ax) * 0.008;
    }
    case 'skates': {
      if (!(/foot|ball/.test(bone) || (/calf/.test(bone) && p.y <= 0.2))) return -1;
      return 0.02;
    }
    case 'helmet': {
      if (!/^(Head|neck)/.test(bone)) return -1;
      const face = p.z > 0.03 && p.y < 1.745;
      if (goalie) {
        // Masque : couvre tout sauf la fenêtre de la grille devant les yeux.
        const window = p.z > 0.045 && p.y > 1.625 && p.y < 1.745 && ax < 0.075;
        if (window || p.y < 1.585) return -1;
        return 0.03 + smooth(1.7, 1.8, p.y) * 0.01;
      }
      // Casque : dessus et arrière du crâne, oreillettes ; le visage reste à l'air.
      if (face || p.y < 1.61) return -1;
      return 0.04 + smooth(1.66, 1.8, p.y) * 0.022;
    }
  }
}

/** Couleur de fond d'un vêtement (les bandes viennent ensuite, nettes, au dessin). */
function garmentColor(part: Part, c: { fill: string; dark: string }, goalie: boolean): string {
  switch (part) {
    case 'jersey':
      return c.fill;
    case 'pants':
      return c.dark;
    case 'socks':
      return goalie ? WHITE : c.fill;
    case 'gloves':
      return goalie ? WHITE : c.dark;
    case 'skates':
      return '#141518';
    case 'helmet':
      return goalie ? WHITE : c.dark;
  }
}

/** Bande de couleur : sur la hauteur (y) ou le long du bras (|x|), en pose de repos. */
interface Band {
  axis: 'y' | 'x';
  min: number;
  max: number;
  color: string;
}

function garmentBands(part: Part, c: { fill: string; dark: string }, goalie: boolean): Band[] {
  switch (part) {
    case 'jersey':
      return [
        { axis: 'y', min: 1.07, max: 1.11, color: WHITE },
        { axis: 'y', min: 1.11, max: 1.13, color: c.dark },
        { axis: 'x', min: 0.49, max: 0.535, color: WHITE },
        { axis: 'x', min: 0.535, max: 0.56, color: c.dark },
      ];
    case 'pants':
      return [{ axis: 'y', min: 0.672, max: 0.7, color: WHITE }];
    case 'socks':
      return goalie
        ? [{ axis: 'y', min: 0.36, max: 0.41, color: c.fill }]
        : [
            { axis: 'y', min: 0.29, max: 0.335, color: WHITE },
            { axis: 'y', min: 0.37, max: 0.392, color: WHITE },
          ];
    case 'skates':
      return [{ axis: 'y', min: -1, max: 0.035, color: '#e9edf2' }];
    default:
      return [];
  }
}

/**
 * Tissu : couleur de fond par sommet, bandes dessinées au pixel d'après la position
 * de repos (attribut « rest »), donc nettes et sans dents de scie.
 */
const clothCache = new Map<string, THREE.Material>();
function clothMaterial(bands: Band[]): THREE.Material {
  const key = JSON.stringify(bands);
  let m = clothCache.get(key);
  if (!m) {
    const mm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    const glsl = bands
      .map((b) => {
        const col = new THREE.Color(b.color);
        const v = b.axis === 'y' ? 'vRest.y' : 'abs(vRest.x)';
        const f = (x: number) => x.toFixed(4);
        return `{ float v = ${v}; float a = smoothstep(${f(b.min - 0.002)}, ${f(b.min + 0.002)}, v) * (1.0 - smoothstep(${f(b.max - 0.002)}, ${f(b.max + 0.002)}, v));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${f(col.r)}, ${f(col.g)}, ${f(col.b)}), a); }`;
      })
      .join('\n');
    mm.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec3 rest;\nvarying vec3 vRest;',
        )
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = rest;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
        .replace('#include <color_fragment>', `#include <color_fragment>\n${glsl}`);
    };
    mm.customProgramCacheKey = () => key;
    m = mm;
    clothCache.set(key, m);
  }
  return m;
}

/** Lissage par vêtement : le maillot et la culotte flottent, le casque est une coque lisse. */
const SMOOTHING: Record<Part, number> = {
  jersey: 14,
  pants: 12,
  socks: 6,
  gloves: 4,
  skates: 6,
  helmet: 10,
};

const garmentCache = new Map<string, THREE.BufferGeometry[]>();

/** Géométries des vêtements d'une équipe (partagées entre ses joueurs). */
function garments(tpl: RigTemplate, team: TeamSide, goalie: boolean): THREE.BufferGeometry[] {
  const key = `${team}|${goalie}`;
  const hit = garmentCache.get(key);
  if (hit) return hit;
  const c = TEAM_COLORS[team];
  const { rest, normals, index, bones, skinIndex, skinWeight } = tpl;
  const p = new THREE.Vector3();
  const color = new THREE.Color();
  const out: THREE.BufferGeometry[] = [];
  for (const part of PARTS) {
    const n = rest.length / 3;
    const off = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      p.fromArray(rest, i * 3);
      off[i] = thickness(part, tpl.boneNames[bones[i]!] ?? '', p, goalie);
    }
    // Triangles dont les trois sommets sont dans le vêtement.
    const remap = new Int32Array(n).fill(-1);
    const idx: number[] = [];
    const src: number[] = [];
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t]!;
      const b = index[t + 1]!;
      const d = index[t + 2]!;
      if (off[a]! < 0 || off[b]! < 0 || off[d]! < 0) continue;
      for (const v of [a, b, d]) {
        if (remap[v]! < 0) {
          remap[v] = src.length;
          src.push(v);
        }
        idx.push(remap[v]!);
      }
    }
    const pos = new Float32Array(src.length * 3);
    const col = new Float32Array(src.length * 3);
    const restOut = new Float32Array(src.length * 3);
    const si = new Uint16Array(src.length * 4);
    const sw = new Float32Array(src.length * 4);
    src.forEach((v, j) => {
      p.fromArray(rest, v * 3);
      color.set(garmentColor(part, c, goalie)).toArray(col, j * 3);
      p.toArray(restOut, j * 3);
      p.addScaledVector(new THREE.Vector3().fromArray(normals, v * 3), off[v]!);
      p.toArray(pos, j * 3);
      for (let k = 0; k < 4; k++) {
        si[j * 4 + k] = skinIndex.getComponent(v, k);
        sw[j * 4 + k] = skinWeight.getComponent(v, k);
      }
    });
    const g = new THREE.BufferGeometry();
    smoothShell(
      pos,
      idx,
      Int32Array.from(src, (v) => tpl.weld[v]!),
      SMOOTHING[part],
    );
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('rest', new THREE.BufferAttribute(restOut, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.userData.part = part;
    g.userData.bands = garmentBands(part, c, goalie);
    out.push(g);
  }
  garmentCache.set(key, out);
  return out;
}

/** Visière transparente (joueurs) : laisse voir les yeux. */
const visorGeo = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true, -1.2, 2.4);
const visorRimGeo = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true, -1.2, 2.4);

/** Grille du masque du gardien : barreaux fins et courbes devant le visage. */
let cageGeo: THREE.BufferGeometry | null = null;
function cage(): THREE.BufferGeometry {
  if (cageGeo) return cageGeo;
  const z = (x: number) => 0.142 - 3.2 * x * x;
  const bars: THREE.BufferGeometry[] = [];
  for (const x of [-0.042, -0.014, 0.014, 0.042]) {
    const curve = new THREE.LineCurve3(
      new THREE.Vector3(x, 1.618, z(x) - 0.012),
      new THREE.Vector3(x, 1.75, z(x) - 0.004),
    );
    bars.push(new THREE.TubeGeometry(curve, 1, 0.0042, 6));
  }
  for (const y of [1.645, 1.678, 1.712]) {
    const pts = [-0.085, -0.05, 0, 0.05, 0.085].map(
      (x) => new THREE.Vector3(x, y, z(x) - (1.75 - y) * 0.06),
    );
    bars.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0042, 6));
  }
  cageGeo = mergeGeometries(bars)!;
  return cageGeo;
}

const bladeGeo = new THREE.BoxGeometry(0.012, 0.045, 0.3);
const holderGeo = new THREE.BoxGeometry(0.03, 0.04, 0.26);

const BONES = [
  'pelvis',
  'spine_01',
  'spine_02',
  'spine_03',
  'neck_01',
  'Head',
  'clavicle_l',
  'clavicle_r',
  'upperarm_l',
  'upperarm_r',
  'lowerarm_l',
  'lowerarm_r',
  'hand_l',
  'hand_r',
  'thigh_l',
  'thigh_r',
  'calf_l',
  'calf_r',
  'foot_l',
  'foot_r',
] as const;
type BoneName = (typeof BONES)[number];

/* ---------------------------------------------------------------- pose (cinématique inverse) */

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();

/** Tourne un os (en repère monde) pour que son enfant pointe vers `target`. */
function aim(bone: THREE.Object3D, child: THREE.Object3D, target: THREE.Vector3) {
  const from = bone.getWorldPosition(v1);
  const cur = child.getWorldPosition(v2).sub(from).normalize();
  const want = v3.copy(target).sub(from).normalize();
  q1.setFromUnitVectors(cur, want);
  bone.getWorldQuaternion(q2).premultiply(q1);
  bone.parent!.getWorldQuaternion(q3).invert();
  bone.quaternion.copy(q3.multiply(q2));
  bone.updateMatrixWorld(true);
}

/** Tourne un os autour d'un axe exprimé en repère monde. */
function rotateWorld(bone: THREE.Object3D, axis: THREE.Vector3, angle: number) {
  q1.setFromAxisAngle(axis, angle);
  bone.getWorldQuaternion(q2).premultiply(q1);
  bone.parent!.getWorldQuaternion(q3).invert();
  bone.quaternion.copy(q3.multiply(q2));
  bone.updateMatrixWorld(true);
}

const ikB = new THREE.Vector3();
const ikT = new THREE.Vector3();
const ikDir = new THREE.Vector3();
const ikPole = new THREE.Vector3();

/** Chaîne à deux os (cuisse-jambe, bras-avant-bras), le coude / genou du côté de `pole`. */
function twoBone(
  a: THREE.Object3D,
  b: THREE.Object3D,
  c: THREE.Object3D,
  target: THREE.Vector3,
  pole: THREE.Vector3,
  lenAB: number,
  lenBC: number,
) {
  const A = a.getWorldPosition(new THREE.Vector3());
  ikDir.copy(target).sub(A);
  const dist = THREE.MathUtils.clamp(ikDir.length(), 0.05, lenAB + lenBC - 0.002);
  ikDir.normalize();
  const cosA = THREE.MathUtils.clamp(
    (lenAB * lenAB + dist * dist - lenBC * lenBC) / (2 * lenAB * dist),
    -1,
    1,
  );
  const sinA = Math.sqrt(1 - cosA * cosA);
  ikPole.copy(pole).addScaledVector(ikDir, -pole.dot(ikDir));
  if (ikPole.lengthSq() < 1e-6) ikPole.set(0, -1, 0);
  ikPole.normalize();
  ikB
    .copy(A)
    .addScaledVector(ikDir, cosA * lenAB)
    .addScaledVector(ikPole, sinA * lenAB);
  aim(a, b, ikB);
  ikT.copy(A).addScaledVector(ikDir, dist);
  aim(b, c, ikT);
}

/** Demi-longueur de la palette (le talon est à cette distance du point de jeu). */
const BLADE_HALF = 0.15;

/* ---------------------------------------------------------------- joueur */

export class RiggedPlayer implements Player3D {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private rig: THREE.Object3D;
  private bones = {} as Record<BoneName, THREE.Bone>;
  private rest = new Map<THREE.Bone, { q: THREE.Quaternion; p: THREE.Vector3 }>();
  /** Orientation de repos (repère du modèle) des pieds : ils restent à plat sur la glace. */
  private footRest: Record<'l' | 'r', THREE.Quaternion>;
  private len: { arm: [number, number]; leg: [number, number] };
  /** Ce qu'on cache en vue « dans mes yeux » (on garde gants et crosse). */
  private hideInEyes: THREE.Object3D[] = [];
  private gloveTips: Record<'l' | 'r', THREE.Object3D>;
  private stick = new THREE.Group();
  private shaft: THREE.Mesh;
  private knob: THREE.Mesh;
  private blade = new THREE.Group();
  private tag: THREE.Sprite;
  private ring: THREE.Mesh;
  private phase = Math.random() * 6;
  private lean = 0.3;

  constructor(
    tpl: RigTemplate,
    team: TeamSide,
    label: string,
    private goalie: boolean,
  ) {
    const c = TEAM_COLORS[team];
    const white = mat(WHITE, 0.6);
    const steel = mat('#cfd6de', 0.25, { metalness: 0.6 });

    this.rig = cloneSkinned(tpl.scene);
    this.rig.traverse((o) => {
      if ((o as THREE.Bone).isBone) {
        const b = o as THREE.Bone;
        if ((BONES as readonly string[]).includes(b.name)) this.bones[b.name as BoneName] = b;
        this.rest.set(b, { q: b.quaternion.clone(), p: b.position.clone() });
      }
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) {
        const m = o as THREE.SkinnedMesh;
        m.frustumCulled = false;
        if (m.name === BODY_MESH) {
          m.geometry = coloredGeometry(tpl, m.geometry, team, goalie);
          m.material = bodyMat;
        } else m.material = mat('#2a1d14', 0.6);
        this.hideInEyes.push(m);
      }
    });
    this.rig.updateMatrixWorld(true);
    const B = this.bones;
    const wp = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3());
    this.len = {
      arm: [
        wp(B.upperarm_l).distanceTo(wp(B.lowerarm_l)),
        wp(B.lowerarm_l).distanceTo(wp(B.hand_l)),
      ],
      leg: [wp(B.thigh_l).distanceTo(wp(B.calf_l)), wp(B.calf_l).distanceTo(wp(B.foot_l))],
    };
    this.footRest = {
      l: B.foot_l.getWorldQuaternion(new THREE.Quaternion()),
      r: B.foot_r.getWorldQuaternion(new THREE.Quaternion()),
    };

    /** Pose une pièce en coordonnées du modèle au repos, puis l'accroche à un os. */
    const put = (
      bone: THREE.Object3D,
      m: THREE.Object3D,
      p: [number, number, number],
      hide = true,
    ) => {
      m.position.set(...p);
      this.rig.add(m);
      m.updateMatrixWorld(true);
      bone.attach(m);
      if (hide) this.hideInEyes.push(m);
      return m;
    };
    // Vêtements : peaux gonflées du corps, liées au même squelette.
    const body = this.rig.getObjectByName(BODY_MESH) as THREE.SkinnedMesh;
    const skeleton = new THREE.Skeleton(body.skeleton.bones); // liaison dans la pose de repos
    for (const g of garments(tpl, team, goalie)) {
      const m = new THREE.SkinnedMesh(g, clothMaterial(g.userData.bands as Band[]));
      m.frustumCulled = false;
      this.rig.add(m);
      m.bind(skeleton, new THREE.Matrix4());
      if (g.userData.part !== 'gloves') this.hideInEyes.push(m);
    }

    // Visière transparente (on voit les yeux) ou grille du masque du gardien.
    if (goalie) {
      put(B.Head, new THREE.Mesh(cage(), mat('#c9ced6', 0.3, { metalness: 0.7 })), [0, 0, 0]);
    } else {
      const visor = new THREE.Mesh(
        visorGeo,
        mat('#bfe2ff', 0.05, {
          transparent: true,
          opacity: 0.22,
          metalness: 0.2,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      visor.scale.set(0.122, 0.085, 0.142);
      put(B.Head, visor, [0, 1.69, -0.006]);
      const rim = new THREE.Mesh(visorRimGeo, mat('#9aa6b4', 0.4, { side: THREE.DoubleSide }));
      rim.scale.set(0.123, 0.004, 0.143);
      put(B.Head, rim, [0, 1.6475, -0.006]);
    }

    // Numéro dans le dos du maillot.
    if (!goalie) {
      const num = new THREE.Mesh(geo.number, numberMaterial(label));
      num.rotation.y = Math.PI;
      num.scale.setScalar(0.95);
      put(B.spine_03, num, [0, 1.33, -0.232]);
    }

    // Lames des patins (acier) sur leur support blanc.
    for (const s of ['l', 'r'] as const) {
      const x = (s === 'l' ? 1 : -1) * 0.114;
      put(B[`foot_${s}`], new THREE.Mesh(holderGeo, white), [x, 0.012, 0.0]);
      put(B[`foot_${s}`], new THREE.Mesh(bladeGeo, steel), [x, -0.012, 0.0]);
    }

    // Point de prise de la crosse (centre du gant).
    const tips = {} as Record<'l' | 'r', THREE.Object3D>;
    for (const s of ['l', 'r'] as const) {
      const sign = s === 'l' ? 1 : -1;
      tips[s] = put(B[`hand_${s}`], new THREE.Object3D(), [sign * 0.8, 1.452, -0.062], false);
    }
    this.gloveTips = tips;

    // Le modèle regarde +z ; le corps du jeu regarde +x.
    this.rig.rotation.y = Math.PI / 2;
    this.body.add(this.rig);

    const shadow = new THREE.Mesh(geo.shadow, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    shadow.scale.setScalar(goalie ? 1.3 : 1.05);
    this.body.add(shadow);

    this.ring = new THREE.Mesh(geo.ring, ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.015;
    this.ring.visible = false;

    // Crosse : manche noir, bouchon et palette avec ruban blanc (repère du groupe).
    this.shaft = new THREE.Mesh(geo.stick, mat(STICK_SHAFT, 0.4));
    this.knob = new THREE.Mesh(geo.knob, white);
    const bladeMesh = new THREE.Mesh(geo.stickBlade, mat(STICK_SHAFT, 0.4));
    const tape = new THREE.Mesh(geo.tape, white);
    tape.position.x = 0.03;
    this.blade.add(bladeMesh, tape);
    if (goalie) this.blade.scale.set(1.1, 1.6, 1);
    this.stick.add(this.shaft, this.knob, this.blade);

    this.tag = labelSprite(label, c.fill);
    this.tag.position.y = 2.1;
    this.group.add(this.body, this.stick, this.ring, this.tag);
  }

  setRole(focus: boolean, firstPerson: boolean) {
    const fp = focus && firstPerson;
    this.ring.visible = focus && !fp;
    this.tag.visible = !focus;
    for (const o of this.hideInEyes) o.visible = !fp;
  }

  update(pf: PlayerFrame) {
    this.place(pf.pos, pf.facing, pf.moving);
    this.pose(pf.pos, pf.stick.hand, pf.stick.blade);
  }

  updateSimple(pos: Vec2, facing: number, moving: boolean) {
    this.place(pos, facing, moving);
    const f = { x: Math.cos(facing), y: Math.sin(facing) };
    const side = { x: -f.y, y: f.x };
    this.pose(
      pos,
      { x: pos.x + f.x * 0.3 + side.x * 0.2, y: pos.y + f.y * 0.3 + side.y * 0.2 },
      { x: pos.x + f.x * 1.15 + side.x * 0.35, y: pos.y + f.y * 1.15 + side.y * 0.35 },
    );
  }

  /** Corps : position, buste penché, jambes fléchies et foulée. */
  private place(pos: Vec2, facing: number, moving: boolean) {
    this.group.position.set(pos.x, 0, pos.y);
    this.body.rotation.set(0, -facing, 0);
    for (const [b, r] of this.rest) {
      b.quaternion.copy(r.q);
      b.position.copy(r.p);
    }
    const target = this.goalie ? 0.42 : moving ? 0.85 : 0.55;
    this.lean += (target - this.lean) * 0.12;
    this.phase += moving && !this.goalie ? 0.16 : 0;
    const crouch = this.goalie ? 0.27 : moving ? 0.2 : 0.13;
    this.rig.position.y = -crouch;
    this.group.updateMatrixWorld(true);

    const B = this.bones;
    const rigQ = this.rig.getWorldQuaternion(new THREE.Quaternion());
    const lateral = new THREE.Vector3(1, 0, 0).applyQuaternion(rigQ);
    // Buste penché (bassin et bas du dos), tête relevée pour regarder devant.
    rotateWorld(B.spine_01, lateral, this.lean * 0.55);
    rotateWorld(B.spine_02, lateral, this.lean * 0.45);
    rotateWorld(B.neck_01, lateral, -this.lean * 0.55);
    rotateWorld(B.Head, lateral, -this.lean * 0.3);

    // Jambes : chaque patin à sa place sur la glace, genou vers l'avant.
    const s = moving && !this.goalie ? Math.sin(this.phase) : 0;
    const stance = this.goalie ? 0.25 : 0.15;
    const forward = new THREE.Vector3(1, 0, 0).applyQuaternion(this.body.quaternion);
    for (const side of ['l', 'r'] as const) {
      const k = side === 'l' ? -1 : 1; // côté du corps (z du jeu : +droite)
      const push = s * k;
      const ankle = new THREE.Vector3(
        0.03 - Math.max(0, push) * 0.32 + Math.max(0, -push) * 0.12,
        0.086 + Math.max(0, -push) * 0.05,
        k * (stance + Math.max(0, push) * 0.15),
      );
      this.body.localToWorld(ankle);
      const pole = forward.clone().addScaledVector(lateral, (side === 'l' ? 1 : -1) * 0.25);
      twoBone(
        B[`thigh_${side}`],
        B[`calf_${side}`],
        B[`foot_${side}`],
        ankle,
        pole,
        ...this.len.leg,
      );
      // Pied à plat, la pointe tournée vers l'extérieur pendant la poussée.
      const foot = B[`foot_${side}`];
      const want = q1.copy(rigQ).multiply(this.footRest[side]);
      want.premultiply(
        q2.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -k * Math.max(0, push) * 0.45),
      );
      foot.parent!.getWorldQuaternion(q3).invert();
      foot.quaternion.copy(q3.multiply(want));
      foot.updateMatrixWorld(true);
    }
  }

  /** Bras qui tiennent la crosse : main du haut au bout du manche, l'autre plus bas. */
  private pose(pos: Vec2, hand2: Vec2, blade2: Vec2) {
    const B = this.bones;
    const g = this.group;
    const top = g.localToWorld(new THREE.Vector3(hand2.x - pos.x, 0.95, hand2.y - pos.y));
    const bladePos = g.localToWorld(new THREE.Vector3(blade2.x - pos.x, 0.04, blade2.y - pos.y));
    const shL = B.upperarm_l.getWorldPosition(new THREE.Vector3());
    const shR = B.upperarm_r.getWorldPosition(new THREE.Vector3());
    const [topS, lowS] = shL.distanceTo(top) <= shR.distanceTo(top) ? ['l', 'r'] : ['r', 'l'];
    const rigQ = this.rig.getWorldQuaternion(new THREE.Quaternion());
    const lateral = new THREE.Vector3(1, 0, 0).applyQuaternion(rigQ);
    const back = new THREE.Vector3(0, 0, -1).applyQuaternion(rigQ);
    const poleFor = (s: 'l' | 'r') =>
      lateral
        .clone()
        .multiplyScalar(s === 'l' ? 1 : -1)
        .add(new THREE.Vector3(0, -0.7, 0))
        .addScaledVector(back, 0.4);

    // Main du haut : le poignet un peu en retrait, pour que le gant tombe sur le manche.
    this.arm(topS as 'l' | 'r', top, poleFor(topS as 'l' | 'r'));
    const grip = this.gloveTips[topS as 'l' | 'r'].getWorldPosition(new THREE.Vector3());

    // Main du bas : sur le manche, au point le plus proche de son épaule (sans trop descendre).
    const shaft = bladePos.clone().sub(grip);
    const lowSh = lowS === 'l' ? shL : shR;
    const t = THREE.MathUtils.clamp(
      lowSh.clone().sub(grip).dot(shaft) / shaft.lengthSq(),
      0.18,
      this.goalie ? 0.3 : 0.42,
    );
    const low = grip.clone().addScaledVector(shaft, t);
    this.arm(lowS as 'l' | 'r', low, poleFor(lowS as 'l' | 'r'));

    // Crosse en repère du groupe.
    const gTop = g.worldToLocal(grip.clone());
    const gBlade = g.worldToLocal(bladePos.clone());
    // Palette dans le prolongement du manche (vu d'en haut), le manche fixé au talon ;
    // le palet se joue au milieu de la palette (point donné par le moteur).
    const flat = new THREE.Vector3(gBlade.x - gTop.x, 0, gBlade.z - gTop.z).normalize();
    const heel = gBlade.clone().addScaledVector(flat, -BLADE_HALF * this.blade.scale.x);
    const d = new THREE.Vector3().subVectors(heel, gTop);
    const butt = gTop.clone().addScaledVector(d, -0.08);
    setBetween(this.shaft, butt, heel);
    setBetween(this.knob, butt, butt.clone().addScaledVector(d, 0.05));
    this.knob.scale.set(1, 1, 1);
    this.blade.position.copy(gBlade);
    this.blade.rotation.set(0, -Math.atan2(flat.z, flat.x), 0);
  }

  /** Bras vers une prise : le centre du gant (et non le poignet) vient sur la cible. */
  private arm(s: 'l' | 'r', target: THREE.Vector3, pole: THREE.Vector3) {
    const B = this.bones;
    const up = B[`upperarm_${s}`];
    const lo = B[`lowerarm_${s}`];
    const hand = B[`hand_${s}`];
    // Deux passes : la seconde corrige l'écart entre le poignet et le centre du gant.
    const wrist = target.clone();
    for (let i = 0; i < 2; i++) {
      twoBone(up, lo, hand, wrist, pole, ...this.len.arm);
      const tip = this.gloveTips[s].getWorldPosition(new THREE.Vector3());
      const w = hand.getWorldPosition(new THREE.Vector3());
      wrist.copy(target).sub(tip.sub(w));
    }
  }
}
