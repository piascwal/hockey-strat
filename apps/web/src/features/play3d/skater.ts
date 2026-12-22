import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PlayerFrame, PuckState, TeamSide, Vec2 } from '@hockey-strat/engine';
import { FOCUS_COLOR } from '../board/colors';
import { jerseyCloth, limbCloth, pantsCloth } from './cloth';
import {
  KIT,
  LOOK,
  canvasTex,
  dice,
  hash,
  paint,
  placed,
  shell,
  smooth,
  tubeAlong,
  weld,
  type MyLook,
} from './look';
import { labelSprite } from './player';

/**
 * Le hockeyeur : un enfant de 8-10 ans dans un équipement un peu trop grand, maillot trop large,
 * grille complète, nom au ruban sur le casque. Tout est modelé ici, sans fichier à télécharger.
 * Le corps suit ce qui se passe : foulée réglée sur la distance parcourue, tête qui suit
 * le palet, gardien qui glisse en papillon sur un tir.
 * Repère du corps : x = devant, y = haut, z = côté droit.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const HIP = 0.57;

const painted = {
  soft: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
  shiny: new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.28,
    side: THREE.DoubleSide,
  }),
  leather: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
};
const ringMat = new THREE.MeshBasicMaterial({ color: FOCUS_COLOR, side: THREE.DoubleSide });
const contactMat = new THREE.MeshBasicMaterial({
  color: '#04323a',
  transparent: true,
  opacity: 0.2,
  depthWrite: false,
});
const contactGeo = new THREE.CircleGeometry(0.38, 24);
const ringGeo = new THREE.RingGeometry(0.46, 0.58, 40);

const ball = (r = 1, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b);
const box = (x: number, y: number, z: number, r: number) =>
  new RoundedBoxGeometry(x, y, z, 3, Math.min(r, x / 2, y / 2, z / 2));

/* ---------------------------------------------------------------- maillot et culotte */

const superR = (a: number, rx: number, rz: number, n: number) =>
  Math.pow(
    Math.pow(Math.abs(Math.cos(a)) / rx, n) + Math.pow(Math.abs(Math.sin(a)) / rz, n),
    -1 / n,
  );

/** Interpolation douce dans une petite table [v, valeur]. */
function table(rows: readonly (readonly [number, number])[], v: number) {
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1]!;
    const b = rows[i]!;
    if (v <= b[0]) return a[1] + (b[1] - a[1]) * smooth(a[0], b[0], v);
  }
  return rows[rows.length - 1]![1];
}

let torsoGeo: THREE.BufferGeometry | null = null;
/** Maillot : large, il flotte sur la culotte, épaulières dessous, col roulé serré. */
const torso = () =>
  (torsoGeo ??= shell(56, 26, (u, v, out) => {
    const a = Math.PI - (u - 0.75) * Math.PI * 2;
    const rz = table(
      [
        [0, 0.262],
        [0.25, 0.232],
        [0.6, 0.25],
        [0.78, 0.258],
        [0.9, 0.18],
        [1, 0.088],
      ],
      v,
    );
    const rx = table(
      [
        [0, 0.215],
        [0.25, 0.188],
        [0.6, 0.198],
        [0.78, 0.18],
        [0.9, 0.13],
        [1, 0.088],
      ],
      v,
    );
    const drape = 1 - smooth(0.05, 0.55, v);
    const r =
      superR(a, rx, rz, 2.5) *
        (1 + drape * 0.035 * Math.sin(a * 7 + Math.sin(a * 2) * 1.6 + v * 5)) +
      0.006 * Math.sin(v * 34 + a * 2) * (1 - smooth(0.2, 0.5, Math.abs(v - 0.3)));
    out.set(Math.cos(a) * r, v * 0.54 - 0.03 + drape * 0.008 * Math.sin(a * 5), Math.sin(a) * r);
  }));

let pantsGeo: THREE.BufferGeometry | null = null;
const pants = () =>
  (pantsGeo ??= shell(30, 8, (u, v, out) => {
    const a = u * Math.PI * 2;
    const r =
      superR(a, 0.165 + 0.02 * Math.sin(v * 3), 0.215, 2.4) * (v < 0.15 ? 0.5 + v * 3.3 : 1);
    out.set(Math.cos(a) * r, -0.12 + v * 0.24, Math.sin(a) * r);
  }));

/** Jambe de culotte : un tonneau rembourré. Repère : y = -0.5 (hanche) à 0.5 (genou). */
let thighGeo: THREE.BufferGeometry | null = null;
const thigh = () =>
  (thighGeo ??= shell(24, 10, (u, v, out) => {
    const a = u * Math.PI * 2;
    const pad = 1 + 0.03 * Math.pow(Math.abs(Math.sin(a * 3)), 0.5);
    const r = (0.108 + 0.026 * Math.sin(Math.min(1, v * 1.15) * 2.4)) * pad;
    out.set(Math.cos(a) * r, v - 0.5, Math.sin(a) * r);
  }));

/** Bas sur les protège-tibias, qui fait des plis au-dessus du patin. */
let sockGeo: THREE.BufferGeometry | null = null;
const sock = () =>
  (sockGeo ??= shell(24, 22, (u, v, out) => {
    const a = u * Math.PI * 2;
    const d = v; // 0 = genou, 1 = cheville
    const r = table(
      [
        [0, 0.002], // genou fermé et arrondi
        [0.045, 0.066],
        [0.14, 0.098],
        [0.45, 0.085],
        [0.8, 0.068],
        [1, 0.072],
      ],
      d,
    );
    const front = Math.max(0, Math.cos(a));
    const slouch = smooth(0.7, 0.95, d) * 0.007 * Math.sin(d * 75);
    out.set(
      Math.cos(a) * (r + slouch) + front * front * 0.014 * (1 - d),
      d - 0.5,
      Math.sin(a) * (r + slouch),
    );
  }));

/* ---------------------------------------------------------------- patins et gants */

let skateGeo: THREE.BufferGeometry | null = null;
/** Patin : chausson haut, languette, lacets, porte-lame et lame. Origine : la cheville au sol. */
function skate(): THREE.BufferGeometry {
  if (skateGeo) return skateGeo;
  const s = new THREE.Shape();
  s.moveTo(-0.085, 0.065);
  s.lineTo(0.13, 0.062);
  s.quadraticCurveTo(0.17, 0.066, 0.165, 0.1);
  s.quadraticCurveTo(0.15, 0.132, 0.09, 0.138);
  s.quadraticCurveTo(0.055, 0.15, 0.052, 0.21);
  s.lineTo(-0.075, 0.235);
  s.quadraticCurveTo(-0.082, 0.17, -0.098, 0.12);
  s.quadraticCurveTo(-0.105, 0.075, -0.085, 0.065);
  const boot = new THREE.ExtrudeGeometry(s, {
    depth: 0.062,
    bevelEnabled: true,
    bevelSize: 0.014,
    bevelThickness: 0.018,
    bevelSegments: 3,
    curveSegments: 6,
  });
  boot.translate(0, 0, -0.031);
  const parts = [
    paint(boot, LOOK.rubber),
    paint(placed(box(0.09, 0.05, 0.1, 0.02), [0.125, 0.088, 0]), '#3a3d45'),
    paint(placed(box(0.03, 0.13, 0.066, 0.014), [0.068, 0.205, 0], 1, [0, 0, 0.16]), LOOK.tape),
    paint(placed(box(0.24, 0.036, 0.026, 0.01), [0.022, 0.04, 0]), LOOK.tape),
    paint(placed(box(0.29, 0.024, 0.009, 0.004), [0.025, 0.012, 0]), '#aeb9c0'),
  ];
  for (let i = 0; i < 4; i++)
    parts.push(
      paint(
        placed(
          new THREE.CapsuleGeometry(0.006, 0.05, 3, 6),
          [0.108 - i * 0.014, 0.146 + i * 0.022, 0],
          1,
          [Math.PI / 2, 0, 0],
        ),
        LOOK.orange,
      ),
    );
  return (skateGeo = weld(parts));
}

const gloveGeos = new Map<string, THREE.BufferGeometry>();
/** Gant : le manche passe dans l'axe y, les doigts s'enroulent devant (+x). */
function glove(team: TeamSide): THREE.BufferGeometry {
  let g = gloveGeos.get(team);
  if (g) return g;
  const c = KIT[team];
  const parts = [paint(placed(box(0.1, 0.13, 0.11, 0.035), [-0.012, 0, 0]), c.dark)];
  for (let i = 0; i < 4; i++) {
    const y = 0.048 - i * 0.032;
    parts.push(
      paint(
        placed(new THREE.CapsuleGeometry(0.02, 0.066, 4, 8), [0.042, y, 0], 1, [Math.PI / 2, 0, 0]),
        i === 1 ? LOOK.tape : i === 3 ? c.main : c.second,
      ),
    );
  }
  parts.push(
    paint(
      placed(new THREE.CapsuleGeometry(0.021, 0.05, 4, 8), [0.01, 0.068, 0.04], 1, [0.5, 0, -0.9]),
      c.dark,
    ),
  );
  gloveGeos.set(team, (g = weld(parts)));
  return g;
}

/** Manchette évasée : y = -0.5 côté main, +0.5 côté avant-bras. */
const cuffGeos = new Map<string, THREE.BufferGeometry>();
function cuff(team: TeamSide): THREE.BufferGeometry {
  let g = cuffGeos.get(team);
  if (g) return g;
  const c = KIT[team];
  const roll = (y: number, r: number, t: number, color: string) =>
    paint(placed(new THREE.TorusGeometry(r, t, 8, 18), [0, y, 0], 1, [Math.PI / 2, 0, 0]), color);
  g = weld([
    paint(new THREE.CylinderGeometry(0.075, 0.052, 0.12, 18, 1, true), c.dark),
    roll(-0.03, 0.05, 0.024, c.dark),
    roll(0.01, 0.056, 0.024, c.second),
    roll(0.05, 0.064, 0.02, LOOK.tape),
  ]);
  cuffGeos.set(team, g);
  return g;
}

/* ---------------------------------------------------------------- tête */

const SKINS = ['#ffd9bd', '#f3bf98', '#d99a6c', '#a9693f', '#74452b'];
const HAIRS = ['#2a1b14', '#5b3520', '#a4602c', '#e0b04e', '#c2452a', '#15131a'];
const COPPER = '#b4561f';
const EYES = ['#3a2417', '#2d6fa3', '#3f7a48', '#241b1a'];

/** Point d'une coque : azimut `a` (0 = devant), angle depuis le sommet `t`. */
const onHead = (a: number, t: number, r: readonly [number, number, number], out = V(0, 0, 0)) =>
  out.set(Math.cos(a) * Math.sin(t) * r[0], Math.cos(t) * r[1], Math.sin(a) * Math.sin(t) * r[2]);

const rad = THREE.MathUtils.degToRad;
const FACE: [number, number, number] = [0.142, 0.152, 0.136];
const HELMET: [number, number, number] = [0.19, 0.178, 0.17];
const CAGE: [number, number, number] = [0.205, 0.192, 0.172];

function helmetPoint(a: number, v: number, out: THREE.Vector3) {
  const f = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  const edge = rad(66 + 47 * smooth(rad(38), rad(72), f) + 6 * smooth(rad(120), rad(180), f));
  const t = 0.02 + v * edge;
  onHead(a, t, HELMET, out);
  // Deux nervures qui courent d'avant en arrière, et le crâne un peu aplati dessus.
  const rib = Math.exp(-Math.pow((Math.abs(out.z) - 0.062) / 0.016, 2)) * smooth(0.02, 0.1, out.y);
  out.y += rib * 0.013;
  out.multiplyScalar(1 + 0.03 * smooth(rad(60), rad(95), t) * smooth(rad(60), rad(90), f));
  return out;
}

const rimPoints = (f: (a: number, out: THREE.Vector3) => void) =>
  Array.from({ length: 40 }, (_, i) => {
    const p = V(0, 0, 0);
    f((i / 40) * Math.PI * 2, p);
    return p;
  });

function cageBars(color: string, thick: number): THREE.BufferGeometry[] {
  const bars: THREE.BufferGeometry[] = [];
  const add = (pts: THREE.Vector3[]) => bars.push(paint(tubeAlong(pts, thick, 12, 5), color));
  const line = (n: number, f: (k: number) => THREE.Vector3) =>
    add(Array.from({ length: n + 1 }, (_, i) => f(i / n)));
  // On laisse une grande fenêtre pour voir les yeux.
  for (const a of [-44, -22, 0, 22, 44])
    line(6, (k) => onHead(rad(a), rad((a === 0 ? 100 : 70) + k * (a === 0 ? 38 : 68)), CAGE));
  for (const t of [70, 103, 121, 138]) line(10, (k) => onHead(rad(-62 + k * 124), rad(t), CAGE));
  return bars;
}

interface Head {
  soft: THREE.BufferGeometry;
  shiny: THREE.BufferGeometry;
}

/** Mèche : un brin souple qui s'affine jusqu'à la pointe. */
function strand(pts: THREE.Vector3[], r: number, color: THREE.ColorRepresentation) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const seg = 10;
  const sides = 6;
  const g = new THREE.TubeGeometry(curve, seg, r, sides);
  const p = g.getAttribute('position');
  const v = V(0, 0, 0);
  for (let i = 0; i <= seg; i++) {
    const c = curve.getPointAt(i / seg);
    const k = Math.max(0.04, 1 - Math.pow(i / seg, 2.6));
    for (let j = 0; j <= sides; j++) {
      const n = i * (sides + 1) + j;
      v.fromBufferAttribute(p, n).sub(c).multiplyScalar(k).add(c);
      p.setXYZ(n, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return paint(g, color);
}

/**
 * Cheveux de « Moi » : cuivrés, mi-longs. Ils dépassent un peu du casque sur la nuque et les
 * côtés, et une longue frange tombe devant les yeux, entre le visage et la grille.
 */
function heroHair(roll: () => number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const tone = () =>
    new THREE.Color(COPPER).offsetHSL(0.012 * (roll() - 0.5), 0, 0.09 * (roll() - 0.45));
  const n = 26;
  for (let i = 0; i < n; i++) {
    const a = rad(82 + (196 * i) / (n - 1));
    const at = (t: number, k: number, da = 0) =>
      onHead(a + da, rad(t), [0.156 * k, 0.162, 0.148 * k]);
    const long = 7 * roll();
    const turn = (roll() - 0.5) * 0.16;
    // La pointe rebique vers l'extérieur.
    out.push(
      strand(
        [at(98, 1), at(116, 1.05), at(130 + long, 1.02, turn), at(141 + long, 1.2, turn * 1.6)],
        0.021,
        tone(),
      ),
    );
  }
  // Frange balayée d'un côté : [azimut de départ, azimut et angle de la pointe, épaisseur].
  for (const [a0, a1, t1, r] of [
    [-40, -47, 103, 0.014],
    [-27, -36, 99, 0.014],
    [-14, -25, 96, 0.013],
    [-3, -11, 98, 0.014],
    [9, -1, 91, 0.012],
    [20, 11, 94, 0.013],
    [33, 27, 86, 0.013],
    [44, 43, 97, 0.014],
  ] as const) {
    const at = (k: number, lift: number) =>
      onHead(rad(a0 + (a1 - a0) * k * k), rad(56 + (t1 - 56) * k), [
        0.152 + lift,
        0.158,
        0.146 + lift,
      ]);
    out.push(strand([at(0, 0), at(0.35, 0.012), at(0.7, 0.012), at(1, 0.006)], r, tone()));
  }
  return out;
}

/** Visage, cheveux, casque et grille : chaque enfant a le sien. */
function buildHead(team: TeamSide, seed: string, goalie: boolean, hero = false): Head {
  const c = KIT[team];
  const roll = dice(hash(seed));
  const pick = <T>(list: readonly T[]) => list[Math.floor(roll() * list.length)]!;
  const skin = new THREE.Color(hero ? SKINS[0] : pick(SKINS));
  const hair = hero ? COPPER : pick(HAIRS);
  const eye = hero ? EYES[0]! : pick(EYES);
  const style = hero ? 4 : Math.floor(roll() * 4);
  const soft: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, color: THREE.ColorRepresentation) =>
    soft.push(paint(g, color));

  add(placed(ball(1, 28, 20), [0, 0, 0], FACE), skin);
  add(placed(ball(1, 14, 10), [0.045, -0.085, 0], [0.09, 0.07, 0.1]), skin); // joues et menton
  add(placed(new THREE.CylinderGeometry(0.066, 0.075, 0.12, 14), [-0.02, -0.16, 0]), skin);
  const blush = skin.clone().lerp(new THREE.Color('#e8503f'), 0.42);
  for (const s of [-1, 1]) {
    const at = (a: number, t: number, k = 1) =>
      onHead(rad(a) * s, rad(t), FACE)
        .multiplyScalar(k)
        .toArray() as [number, number, number];
    const turn: [number, number, number] = [0, -rad(23) * s, 0];
    add(placed(ball(1, 14, 10), at(23, 88, 0.965), [0.014, 0.03, 0.024], turn), '#ffffff');
    add(placed(ball(1, 12, 10), at(21.5, 88.5, 1.035), [0.009, 0.021, 0.0165], turn), eye);
    add(placed(ball(1, 8, 6), at(18.5, 85, 1.085), [0.004, 0.0065, 0.0055], turn), '#ffffff');
    add(
      placed(ball(1, 12, 8), at(37, 107, 0.985), [0.01, 0.019, 0.026], [0, -rad(37) * s, 0]),
      blush,
    );
    const brow = [11, 22, 33].map((a, i) => V(...at(a, i === 1 ? 72.5 : 75, 1.02)));
    add(tubeAlong(brow, 0.0055, 8, 6), hair);
  }
  add(
    placed(ball(1, 12, 8), [0.143, -0.028, 0], [0.018, 0.016, 0.018]),
    skin.clone().lerp(blush, 0.5),
  );
  // Sourire, parfois avec une dent en moins.
  const grin = [-20, -10, 0, 10, 20].map((a) =>
    onHead(rad(a), rad(119 + 4.5 * Math.cos(rad(a * 4))), [0.15, 0.158, 0.14]),
  );
  add(tubeAlong(grin, 0.0055, 12, 6), '#8d2f2b');
  // Taches de rousseur.
  if (!hero && roll() < 0.4)
    for (let i = 0; i < 8; i++) {
      const a = (i < 4 ? -1 : 1) * (22 + roll() * 20);
      add(
        placed(
          ball(0.0035, 5, 4),
          onHead(rad(a), rad(99 + roll() * 7), FACE).toArray() as [number, number, number],
        ),
        skin.clone().multiplyScalar(0.62),
      );
    }
  // Cheveux qui dépassent du casque : courts, mi-longs, queue de cheval ou boucles.
  if (style === 2) {
    add(
      tubeAlong(
        [V(-0.15, -0.03, 0), V(-0.24, -0.03, 0.01), V(-0.27, -0.13, 0), V(-0.25, -0.25, 0.02)],
        0.036,
        14,
        9,
      ),
      hair,
    );
    add(
      placed(new THREE.TorusGeometry(0.036, 0.011, 6, 12), [-0.2, -0.018, 0], 1, [
        0,
        Math.PI / 2,
        0,
      ]),
      LOOK.orange,
    );
    add(placed(ball(0.037, 9, 7), [-0.25, -0.25, 0.02], [1, 1.3, 1]), hair);
  }
  if (hero) for (const g of heroHair(roll)) soft.push(g);
  const locks = hero ? 0 : style === 1 ? 15 : style === 3 ? 13 : 9;
  for (let i = 0; i < locks; i++) {
    const a = rad(100 + (160 * i) / (locks - 1));
    const p = onHead(a, rad(112 + roll() * 5), [0.158, 0.16, 0.148]);
    const len = style === 1 ? 0.06 + roll() * 0.02 : style === 3 ? 0.032 : 0.028;
    add(placed(ball(1, 8, 6), [p.x, p.y - len * 0.5, p.z], [0.024, len, 0.024]), hair);
  }

  const shiny: THREE.BufferGeometry[] = [];
  const shellColor = c.helmet;
  const cap = shell(48, 18, (u, v, out) => void helmetPoint(u * Math.PI * 2, v, out));
  const uCap = paint(cap, shellColor);
  if (goalie) paintMask(uCap, team);
  shiny.push(uCap);
  shiny.push(
    paint(
      tubeAlong(
        rimPoints((a, o) => void helmetPoint(a, 1, o)),
        0.0075,
        80,
        6,
        true,
      ),
      LOOK.rubber,
    ),
  );
  if (goalie) {
    // Menton du masque : il descend devant et rejoint la coque sur les côtés.
    const chin = shell(40, 10, (u, v, out) => {
      const a = u * Math.PI * 2;
      const f = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      const side = smooth(rad(44), rad(80), f);
      const t0 = 112 - 26 * side;
      const t1 = 146 - 24 * smooth(rad(60), rad(130), f);
      onHead(a, rad(t0 + (t1 - t0) * v), [0.212 - 0.02 * side, 0.196, 0.176], out);
    });
    const g = paint(chin, shellColor);
    paintMask(g, team);
    shiny.push(g);
  } else {
    // Aérations, et la bande de ruban blanc sur le front (le numéro est écrit dessus).
    for (const s of [-1, 1])
      for (const x of [-0.07, 0.0, 0.07])
        shiny.push(
          paint(
            placed(ball(1, 10, 6), [x, 0.17 - x * x * 3.2, s * 0.03], [0.022, 0.006, 0.0085]),
            LOOK.rubber,
          ),
        );
    shiny.push(
      paint(placed(ball(1, 12, 8), [0.165, -0.142, 0], [0.032, 0.022, 0.05]), LOOK.tape), // mentonnière
    );
  }
  shiny.push(...cageBars(goalie ? '#e8edef' : '#dfe6e9', goalie ? 0.0058 : 0.0042));
  return { soft: weld(soft), shiny: weld(shiny) };
}

/** Masque peint : la gueule de la vipère, crocs blancs (nous), ou des flammes (eux). */
function paintMask(g: THREE.BufferGeometry, team: TeamSide) {
  const c = KIT[team];
  const p = g.getAttribute('position');
  const col = g.getAttribute('color');
  const base = new THREE.Color(team === 'home' ? c.main : c.second);
  const dark = new THREE.Color(c.dark);
  const club = new THREE.Color(team === 'home' ? c.second : c.dark);
  const white = new THREE.Color(LOOK.tape);
  // Une couleur par facette : le bord du motif reste net.
  for (let i = 0; i < p.count; i += 3) {
    const mean = (f: (k: number) => number) => (f(i) + f(i + 1) + f(i + 2)) / 3;
    const y = mean((k) => p.getY(k));
    const a = Math.atan2(
      mean((k) => p.getZ(k)),
      mean((k) => p.getX(k)),
    );
    const wave = (n: number) => Math.abs((((a * n) / Math.PI + 0.5) % 2) + 2) % 2;
    const tooth = Math.abs(wave(9) - 1);
    let k: THREE.Color;
    if (team === 'home') {
      const z = y - (0.045 + tooth * 0.05);
      k = Math.abs(z) < 0.016 ? club : z > 0 ? base : y < -0.06 && tooth > 0.45 ? white : dark;
    } else {
      const z = y - (0.015 + Math.pow(tooth, 0.6) * 0.085);
      k = z < -0.03 ? club : z < 0 ? base : white;
    }
    for (let j = 0; j < 3; j++) k.toArray(col.array, (i + j) * 3);
  }
}

/** Bande de ruban écrite au feutre, collée sur le front du casque. */
const tapeTags = new Map<string, THREE.MeshStandardMaterial>();
function tapeTag(text: string): THREE.MeshStandardMaterial {
  let m = tapeTags.get(text);
  if (!m) {
    const map = canvasTex(192, 80, (g, w, h) => {
      g.fillStyle = LOOK.tape;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(0,0,0,0.05)';
      for (let x = 0; x < w; x += 5) g.strokeRect(x, -1, 5, h + 2);
      g.fillStyle = LOOK.rubber;
      g.font = '900 66px Ruban, "Arial Black", system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.translate(w / 2, h / 2 + 4);
      g.rotate(-0.04);
      g.fillText(text, 0, 0, w - 24);
    });
    m = new THREE.MeshStandardMaterial({ map, roughness: 0.9 });
    tapeTags.set(text, m);
  }
  return m;
}
let tapeTagGeo: THREE.BufferGeometry | null = null;
function tagGeo() {
  if (tapeTagGeo) return tapeTagGeo;
  const g = new THREE.PlaneGeometry(1, 1, 10, 3);
  const p = g.getAttribute('position');
  const o = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    // Vu de face, la droite de l'image est du côté gauche du joueur (-z).
    const a = -p.getX(i) * rad(52);
    onHead(
      a,
      rad(50 - p.getY(i) * 24),
      [HELMET[0] + 0.004, HELMET[1] + 0.006, HELMET[2] + 0.004],
      o,
    );
    p.setXYZ(i, o.x, o.y, o.z);
  }
  g.computeVertexNormals();
  return (tapeTagGeo = g);
}

/* ---------------------------------------------------------------- équipement du gardien */

const padMats = new Map<string, THREE.MeshStandardMaterial>();
/** Face peinte des jambières, du bouclier et de la mitaine. */
function padFace(team: TeamSide): THREE.MeshStandardMaterial {
  const c = KIT[team];
  let m = padMats.get(team + c.main);
  if (!m) {
    const map = canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = LOOK.tape;
      g.fillRect(0, 0, w, h);
      const teeth = (y: number, amp: number, color: string) => {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(0, h);
        g.lineTo(0, y);
        for (let i = 0; i <= 4; i++) {
          const x = (i / 4) * w;
          if (team === 'home') g.lineTo(x, y - (i % 2) * amp);
          else g.quadraticCurveTo(x - w / 8, y + amp * 0.3, x, y - ((i % 2) * 0.7 + 0.3) * amp);
        }
        g.lineTo(w, h);
        g.fill();
      };
      teeth(h * 0.7, 120, team === 'home' ? c.main : c.dark);
      teeth(h * 0.84, 90, c.second);
      g.fillStyle = c.dark;
      g.fillRect(0, h * 0.955, w, h * 0.045);
      g.fillRect(0, h * 0.16, w, 14);
      // Boudins horizontaux au genou, coutures.
      g.strokeStyle = 'rgba(20,40,50,0.35)';
      g.lineWidth = 5;
      for (const y of [0.24, 0.32, 0.4]) {
        g.beginPath();
        g.moveTo(0, h * y);
        g.lineTo(w, h * y);
        g.stroke();
      }
      g.setLineDash([10, 8]);
      g.lineWidth = 3;
      g.strokeRect(14, 14, w - 28, h - 28);
    });
    m = new THREE.MeshStandardMaterial({ map, roughness: 0.55 });
    padMats.set(team + c.main, m);
  }
  return m;
}

let padGeo: THREE.BufferGeometry | null = null;
/** Jambière : planche rembourrée, bombée, qui s'évase au genou. y = haut, +x = devant. */
function pad(): THREE.BufferGeometry {
  if (padGeo) return padGeo;
  const g = new RoundedBoxGeometry(0.13, 0.66, 0.27, 5, 0.05);
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 0.66; // -0.5 (pied) .. 0.5 (cuisse)
    const z = p.getZ(i);
    uv[i * 2] = 0.5 - z / 0.27;
    uv[i * 2 + 1] = y + 0.5;
    p.setX(i, p.getX(i) + 0.035 * (1 - 4 * y * y) - 0.05 * z * z * 10 + (y < -0.4 ? 0.02 : 0));
    p.setZ(i, z * (1 + 0.07 * Math.sin((y + 0.5) * 3)));
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return (padGeo = g);
}

const catcherGeos = new Map<string, THREE.BufferGeometry>();
/** Mitaine ouverte vers l'avant : une grande poche tressée et son bourrelet. */
function catcher(team: TeamSide): THREE.BufferGeometry {
  let g = catcherGeos.get(team);
  if (g) return g;
  const c = KIT[team];
  const parts: THREE.BufferGeometry[] = [];
  const cup = new THREE.SphereGeometry(0.145, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  parts.push(paint(placed(cup, [0, 0, 0], [1, 0.62, 1.12], [0, 0, Math.PI / 2]), c.dark));
  parts.push(
    paint(
      placed(
        new THREE.TorusGeometry(0.143, 0.021, 10, 28),
        [0, 0, 0],
        [1.12, 1, 1],
        [0, Math.PI / 2, 0],
      ),
      c.main,
    ),
  );
  for (let i = 0; i < 4; i++)
    parts.push(
      paint(
        placed(
          new THREE.CapsuleGeometry(0.007, 0.16, 3, 6),
          [0.012, 0.07, -0.06 + i * 0.04],
          1,
          [0, 0, 0],
        ),
        LOOK.tape,
      ),
    );
  parts.push(paint(placed(box(0.09, 0.12, 0.13, 0.03), [-0.05, -0.15, 0]), LOOK.tape));
  g = weld(parts);
  // L'intérieur de la poche se voit aussi.
  catcherGeos.set(team, g);
  return g;
}

/* ---------------------------------------------------------------- manches souples */

/** Manche : un tube de tissu qui suit épaule → coude → poignet, recalculé à chaque image. */
class Sleeve {
  static readonly NU = 16;
  static readonly NV = 22;
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  private nor: THREE.BufferAttribute;

  constructor(
    material: THREE.Material,
    private wide: number,
  ) {
    const { NU, NV } = Sleeve;
    const n = (NU + 1) * (NV + 1);
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    const uv = new Float32Array(n * 2);
    const idx: number[] = [];
    for (let j = 0; j <= NV; j++)
      for (let i = 0; i <= NU; i++) {
        const k = j * (NU + 1) + i;
        uv[k * 2] = i / NU;
        uv[k * 2 + 1] = j / NV;
        if (j < NV && i < NU) idx.push(k, k + 1, k + NU + 1, k + 1, k + NU + 2, k + NU + 1);
      }
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.nor);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
  }

  set(a: THREE.Vector3, elbow: THREE.Vector3, b: THREE.Vector3) {
    const { NU, NV } = Sleeve;
    // Point de contrôle : la courbe passe par le coude.
    const ctrl = elbow.clone().multiplyScalar(2).addScaledVector(a, -0.5).addScaledVector(b, -0.5);
    const p = V(0, 0, 0);
    const t = V(0, 0, 0);
    const s = V(0, 0, 0);
    const w = V(0, 0, 0);
    const n = V(0, 0, 0);
    const ref = elbow.clone().sub(a.clone().lerp(b, 0.5));
    if (ref.lengthSq() < 1e-6) ref.set(0, -1, 0);
    let k = 0;
    for (let j = 0; j <= NV; j++) {
      const v = j / NV;
      const i0 = (1 - v) * (1 - v);
      const i1 = 2 * v * (1 - v);
      const i2 = v * v;
      p.set(0, 0, 0).addScaledVector(a, i0).addScaledVector(ctrl, i1).addScaledVector(b, i2);
      t.set(0, 0, 0)
        .addScaledVector(a, v - 1)
        .addScaledVector(ctrl, 1 - 2 * v)
        .addScaledVector(b, v)
        .normalize();
      s.crossVectors(ref, t).normalize();
      w.crossVectors(t, s);
      const folds = 0.004 * Math.sin(v * 30) * smooth(0.25, 0.5, v);
      // Épaule fermée et ronde : aucun trou visible entre la manche et le maillot.
      const cap = v < 0.22 ? Math.sqrt(1 - (1 - v / 0.22) ** 2) : 1;
      const r = (0.1 - 0.03 * v + 0.012 * Math.sin(v * Math.PI) + folds) * this.wide * cap;
      for (let i = 0; i <= NU; i++, k++) {
        const q = (i / NU) * Math.PI * 2;
        n.set(0, 0, 0).addScaledVector(s, Math.cos(q)).addScaledVector(w, Math.sin(q));
        this.nor.setXYZ(k, n.x, n.y, n.z);
        this.pos.setXYZ(k, p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}

/* ---------------------------------------------------------------- crosse */

const BLADE = 0.3;
let bladeGeo: THREE.BufferGeometry | null = null;
/** Palette courbée ; la partie rubanée est une peau à part, à la couleur du ruban. */
function blade(): THREE.BufferGeometry {
  if (bladeGeo) return bladeGeo;
  const g = new RoundedBoxGeometry(BLADE, 0.074, 0.02, 4, 0.01);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i) / BLADE + 0.5;
    p.setZ(i, p.getZ(i) + 0.03 * t * t);
    p.setY(i, p.getY(i) + 0.012 * t * t);
  }
  g.computeVertexNormals();
  return (bladeGeo = g);
}

const tapeMats = new Map<string, THREE.MeshStandardMaterial>();
/** Ruban enroulé en biais : chaque tour recouvre un peu le précédent. */
function tapeMat(color: string): THREE.MeshStandardMaterial {
  let m = tapeMats.get(color);
  if (!m) {
    const map = canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = color;
      g.fillRect(0, 0, w, h);
      for (let x = -32; x < w + 32; x += 26) {
        const k = g.createLinearGradient(x, 0, x + 26, 0);
        k.addColorStop(0, 'rgba(0,0,0,0.34)');
        k.addColorStop(0.16, 'rgba(255,255,255,0.12)');
        k.addColorStop(1, 'rgba(0,0,0,0)');
        g.save();
        g.transform(1, 0, -0.22, 1, 0, 0);
        g.fillStyle = k;
        g.fillRect(x, 0, 26, h);
        g.restore();
      }
    });
    map.wrapS = THREE.RepeatWrapping;
    m = new THREE.MeshStandardMaterial({ map, roughness: 0.92 });
    tapeMats.set(color, m);
  }
  return m;
}

const stickMat = new THREE.MeshStandardMaterial({ color: '#e2b172', roughness: 0.45 });
const shaftGeo = new RoundedBoxGeometry(0.031, 1, 0.024, 2, 0.008);
const knobGeo = new THREE.CylinderGeometry(0.023, 0.023, 1, 12);
const paddleGeo = new RoundedBoxGeometry(0.085, 1, 0.026, 2, 0.01);

/* ---------------------------------------------------------------- joueur */

const UP = V(0, 1, 0);
const m4 = new THREE.Matrix4();

/** Étire une pièce (hauteur 1) de a à b ; son devant (+x) regarde vers `fwd`. */
function span(
  o: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  fwd: THREE.Vector3,
  stretch = true,
) {
  const y = b.clone().sub(a);
  const len = y.length() || 0.001;
  y.divideScalar(len);
  const x = fwd.clone().addScaledVector(y, -fwd.dot(y));
  if (x.lengthSq() < 1e-5) x.set(0, 0, 1).addScaledVector(y, -y.z);
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  o.quaternion.setFromRotationMatrix(m4.makeBasis(x, y, z));
  o.position.copy(a).add(b).multiplyScalar(0.5);
  if (stretch) o.scale.y = len;
}

export interface PuckView {
  pos: Vec2;
  state: PuckState;
}

export interface Player3D {
  readonly group: THREE.Group;
  setRole(focus: boolean, firstPerson: boolean): void;
  update(pf: PlayerFrame): void;
  updateSimple(pos: Vec2, facing: number, moving: boolean): void;
  /** Avant chaque image : temps écoulé et palet (regard, arrêt du gardien). */
  watch(dt: number, puck: PuckView | null): void;
}

export class Skater implements Player3D {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private upper = new THREE.Group();
  private head = new THREE.Group();
  private hips: THREE.Mesh;
  private legs: { thigh: THREE.Mesh; shin: THREE.Mesh; foot: THREE.Mesh; pad?: THREE.Mesh }[] = [];
  private sleeves: Sleeve[] = [];
  private cuffs: THREE.Mesh[] = [];
  private gloves: THREE.Mesh[] = [];
  private shaft: THREE.Mesh;
  private knob: THREE.Mesh;
  private blade = new THREE.Group();
  private paddle?: THREE.Mesh;
  private blocker?: THREE.Mesh;
  private tag: THREE.Sprite;
  private ring: THREE.Mesh;

  private dt = 0;
  private puck: PuckView | null = null;
  private last: Vec2 | null = null;
  private speed = 0;
  private phase: number;
  private clock: number;
  private lean = 0.35;
  private look = 0;
  private slide = 0;

  constructor(
    team: TeamSide,
    label: string,
    private goalie: boolean,
    id: string,
    me?: MyLook,
  ) {
    const c = KIT[team];
    const digits = me?.number || (/^\d+$/.test(label) ? label : goalie ? '1' : '9');
    this.phase = (hash(id) % 628) / 100;
    this.clock = this.phase * 3;
    const nylon = pantsCloth(team);
    const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material) => {
      const o = new THREE.Mesh(g, m);
      parent.add(o);
      return o;
    };

    this.hips = add(this.body, pants(), nylon);
    for (let i = 0; i < 2; i++) {
      const leg = {
        thigh: add(this.body, thigh(), nylon),
        shin: add(this.body, sock(), limbCloth(team, 'sock')),
        foot: add(this.body, skate(), painted.leather),
        pad: goalie ? add(this.body, pad(), padFace(team)) : undefined,
      };
      this.legs.push(leg);
      const s = new Sleeve(limbCloth(team, 'sleeve'), goalie ? 1.18 : 1);
      this.sleeves.push(s);
      this.group.add(s.mesh);
      this.cuffs.push(add(this.group, cuff(team), painted.leather));
    }
    const chest = add(this.upper, torso(), jerseyCloth(team, digits, me?.name));
    if (goalie) chest.scale.set(1.16, 1, 1.12);
    const { soft, shiny } = buildHead(team, `${team}-${id}-${label}`, goalie, me?.hero);
    add(this.head, soft, painted.soft);
    add(this.head, shiny, painted.shiny);
    if (!goalie) add(this.head, tagGeo(), tapeTag(digits));
    this.head.position.set(0.015, 0.665, 0);
    this.upper.add(this.head);
    this.body.add(this.upper);

    if (goalie) {
      this.gloves.push(add(this.group, glove(team), painted.leather));
      const open = painted.leather.clone();
      open.side = THREE.DoubleSide;
      this.gloves.push(add(this.group, catcher(team), open));
      this.blocker = add(this.group, box(0.05, 0.34, 0.21, 0.024), padFace(team));
      this.paddle = add(this.group, paddleGeo, stickMat);
    } else {
      this.gloves.push(add(this.group, glove(team), painted.leather));
      this.gloves.push(add(this.group, glove(team), painted.leather));
    }
    const tape = tapeMat(me?.tape ?? (goalie ? LOOK.tape : LOOK.rubber));
    this.shaft = add(this.group, shaftGeo, stickMat);
    this.knob = add(this.group, knobGeo, tape);
    add(this.blade, blade(), stickMat);
    const wrap = add(this.blade, blade(), tape);
    wrap.scale.set(0.72, 1.07, 1.25);
    wrap.position.x = 0.012;
    if (goalie) this.blade.scale.set(1.25, 1.5, 1.2);
    this.group.add(this.blade);

    const contact = add(this.body, contactGeo, contactMat);
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.008;
    this.ring = add(
      this.group,
      ringGeo,
      me?.tape ? new THREE.MeshBasicMaterial({ color: me.tape }) : ringMat,
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.014;
    this.ring.visible = false;
    this.tag = labelSprite(label, team === 'home' ? c.second : c.dark);
    this.tag.position.y = 1.95;
    this.group.add(this.body, this.tag);

    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m === contact || m === this.ring) return;
      m.castShadow = true;
      m.receiveShadow = true;
    });
  }

  setRole(focus: boolean, firstPerson: boolean) {
    const fp = focus && firstPerson;
    this.ring.visible = focus && !fp;
    this.tag.visible = !focus;
    this.body.visible = !fp;
  }

  watch(dt: number, puck: PuckView | null) {
    this.dt = dt;
    this.puck = puck;
  }

  update(pf: PlayerFrame) {
    this.place(pf.pos, pf.facing);
    this.hold(pf.pos, pf.facing, pf.stick.hand, pf.stick.blade);
  }

  updateSimple(pos: Vec2, facing: number) {
    this.place(pos, facing);
    const f = { x: Math.cos(facing), y: Math.sin(facing) };
    const at = (a: number, b: number) => ({
      x: pos.x + f.x * a - f.y * b,
      y: pos.y + f.y * a + f.x * b,
    });
    this.hold(pos, facing, at(0.3, 0.2), at(1.1, 0.35));
  }

  /** Corps : foulée, buste penché, tête tournée vers le palet, papillon du gardien. */
  private place(pos: Vec2, facing: number) {
    const dt = this.dt;
    const ease = (rate: number) => 1 - Math.exp(-dt * rate);
    const step = this.last ? Math.hypot(pos.x - this.last.x, pos.y - this.last.y) : 0;
    const jumped = step > 2;
    this.last = { x: pos.x, y: pos.y };
    if (dt > 0 && !jumped) {
      this.speed += (Math.min(9, step / dt) - this.speed) * ease(6);
      this.phase += step * 1.9;
    }
    this.clock += dt;
    this.group.position.set(pos.x, 0, pos.y);
    this.body.rotation.y = -facing;

    const go = this.goalie ? 0 : smooth(0.4, 4, this.speed);
    const s = Math.sin(this.phase) * go;
    const breath = Math.sin(this.clock * 2.1);
    const p = this.puck;
    const far = p ? Math.hypot(p.pos.x - pos.x, p.pos.y - pos.y) : 99;
    const save = this.goalie && p?.state === 'shot' && far < 9;
    this.slide += ((save ? 1 : 0) - this.slide) * ease(save ? 9 : 3.5);
    const b = this.slide;

    const crouch = (this.goalie ? 0.12 : 0.05 + 0.07 * go) + b * 0.19 - 0.004 * breath;
    const hip = HIP - crouch;
    const sway = s * 0.045;
    this.lean += ((this.goalie ? 0.42 - b * 0.2 : 0.32 + 0.3 * go) - this.lean) * ease(5);
    this.hips.position.set(-0.02, hip, sway);
    this.hips.rotation.set(s * 0.06, 0, -this.lean * 0.4);
    this.upper.position.set(-0.02, hip + 0.05, sway);
    this.upper.rotation.set(s * 0.09, s * 0.12, -this.lean);
    this.upper.scale.y = 1 + breath * 0.006;

    // La tête reste droite et cherche le palet (sans se dévisser).
    let want = 0;
    if (p && far > 0.6 && far < 40) {
      const a = Math.atan2(p.pos.y - pos.y, p.pos.x - pos.x) - facing;
      want = THREE.MathUtils.clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.1, 1.1);
    }
    this.look += (want - this.look) * ease(7);
    this.head.rotation.set(
      -s * 0.09,
      -this.look,
      this.lean * 0.88 - (p && far < 1.6 ? 0.22 : 0.05),
      'ZYX',
    );

    const fwd = V(1, 0, 0);
    this.legs.forEach((leg, i) => {
      const k = i === 0 ? -1 : 1;
      const push = Math.max(0, s * k); // jambe qui pousse, tendue vers l'arrière et le côté
      const lift = Math.max(0, -s * k);
      const stance = this.goalie ? 0.2 : 0.125 + 0.03 * go;
      const hipP = V(-0.02, hip - 0.02, k * 0.1 + sway);
      const ankle = V(
        -push * 0.36 + lift * 0.15 - 0.02,
        0.2 + lift * 0.05 + push * 0.03,
        k * (stance + push * 0.24),
      );
      const knee = hipP.clone().lerp(ankle, 0.5);
      knee.x += 0.13 + crouch * 0.55 - push * 0.12;
      knee.y += 0.045;
      if (b > 0.001) {
        // Papillon : genoux sur la glace, jambières à plat vers les côtés.
        knee.lerp(V(0.14, 0.15, k * 0.13), b);
        ankle.lerp(V(0.04, 0.15, k * 0.6), b);
      }
      span(leg.thigh, hipP, knee.clone().lerp(hipP, -0.06), fwd);
      span(leg.shin, knee, ankle, fwd);
      if (leg.pad) {
        // Debout : presque verticale devant la jambe ; en papillon : à plat, vers le côté.
        const low = V(0.13, 0.05, k * 0.215).lerp(V(0.12, 0.15, k * 0.74), b);
        const top = V(0.2, 0.7, k * 0.165).lerp(V(0.18, 0.16, k * 0.08), b);
        span(leg.pad, low, top, fwd, false);
      }
      leg.foot.position.set(ankle.x, ankle.y - 0.2 + b * 0.03, ankle.z);
      leg.foot.rotation.set(
        k * (b * 1.2 - push * 0.25),
        -k * (push * 0.75 + (this.goalie ? 0.15 : 0.08)),
        -push * 0.2,
      );
    });
    this.group.updateMatrixWorld(true);
  }

  /** Mains sur la crosse, coudes souples, palette posée où le moteur l'a mise. */
  private hold(pos: Vec2, facing: number, hand2: Vec2, blade2: Vec2) {
    const f = V(Math.cos(facing), 0, Math.sin(facing));
    const right = V(-f.z, 0, f.x);
    const drop = this.slide * 0.2;
    const top = V(hand2.x - pos.x, 0.86 - drop, hand2.y - pos.y);
    const tip = V(blade2.x - pos.x, 0.045, blade2.y - pos.y);
    const local = (o: THREE.Object3D, p: THREE.Vector3) =>
      this.group.worldToLocal(o.localToWorld(p));
    const wide = this.goalie ? 0.235 : 0.2;
    const shoulders = [-1, 1].map((k) => local(this.upper, V(0, 0.4, k * wide)));

    const flat = V(tip.x - top.x, 0, tip.z - top.z).normalize();
    const heel = tip.clone().addScaledVector(flat, -(BLADE / 2) * this.blade.scale.x * 0.92);
    const along = heel.clone().sub(top);
    const butt = top.clone().addScaledVector(along, -0.11);
    span(this.shaft, butt, heel, f);
    span(this.knob, butt, butt.clone().addScaledVector(along, 0.11), f);
    this.blade.position.copy(tip);
    this.blade.rotation.y = -Math.atan2(flat.z, flat.x);

    const near = shoulders[0]!.distanceTo(top) <= shoulders[1]!.distanceTo(top) ? 0 : 1;
    const low = top.clone().addScaledVector(along, 0.38);
    const grips: [THREE.Vector3, THREE.Vector3] = near === 0 ? [top, low] : [low, top];
    if (this.goalie && this.paddle && this.blocker) {
      // Gardien : une seule main sur la crosse (bouclier), la mitaine ouverte de l'autre côté.
      const k = near === 0 ? -1 : 1;
      const stickHand = top.clone().addScaledVector(along, 0.3);
      span(this.paddle, stickHand.clone().addScaledVector(along, 0.12), heel, f);
      const mitt = V(0, 0.76 - drop * 0.5, 0)
        .addScaledVector(f, 0.34)
        .addScaledVector(right, -k * (0.42 + this.slide * 0.1));
      grips[near] = stickHand;
      grips[1 - near] = mitt;
      const board = stickHand
        .clone()
        .addScaledVector(f, 0.075)
        .add(V(0, 0.05, 0));
      this.blocker.position.copy(board);
      this.blocker.rotation.y = -facing;
    }
    shoulders.forEach((sh, i) => {
      const k = i === 0 ? -1 : 1;
      const grip = grips[i as 0 | 1];
      const onStick = !this.goalie || i === near;
      // Poignet : un peu en retrait de la prise, vers l'épaule.
      const back = sh.clone().sub(grip).normalize();
      const wrist = grip.clone().addScaledVector(back, 0.05);
      const elbow = sh
        .clone()
        .lerp(wrist, 0.52)
        .addScaledVector(right, k * 0.1)
        .add(V(0, -0.085, 0))
        .addScaledVector(f, -0.05);
      const fore = elbow.clone().sub(wrist).normalize();
      const cuffEnd = wrist.clone().addScaledVector(fore, 0.13);
      span(this.cuffs[i]!, wrist.clone().addScaledVector(fore, 0.01), cuffEnd, f, false);
      this.sleeves[i]!.set(sh, elbow, wrist.clone().addScaledVector(fore, 0.07));
      const hand = this.gloves[this.goalie ? (onStick ? 0 : 1) : i]!;
      if (onStick)
        span(
          hand,
          grip.clone().addScaledVector(along, 0.05),
          grip.clone().addScaledVector(along, -0.05),
          fore.negate(),
          false,
        );
      else span(hand, grip, grip.clone().add(UP), f, false);
      hand.position.copy(grip);
    });
  }
}
