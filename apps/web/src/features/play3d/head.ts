import * as THREE from 'three';
import type { TeamSide } from '@hockey-strat/engine';
import {
  KIT,
  LOOK,
  canvasTex,
  dice,
  hash,
  paint,
  patch,
  placed,
  shell,
  smooth,
  tubeAlong,
  weld,
  weldLiving,
  type Living,
} from './look';

/**
 * La tête des hockeyeurs : visage modelé (yeux, paupières, bouche), cheveux en mèches, casque et
 * grille. Le visage vit : il cligne des yeux, se concentre, rit ou s'inquiète, et les cheveux
 * suivent la vitesse. Repère : x = devant, y = haut, z = côté droit, centre = milieu du crâne.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const rad = THREE.MathUtils.degToRad;
const ball = (r = 1, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b);
type Triple = [number, number, number];

/** Variantes du visage, dans l'ordre des réglages `morphTargetInfluences`. */
export const MOOD = { blink: 0, joy: 1, focus: 2, worry: 3, wind: 4 } as const;
const MOODS = 5;
const FACE_MOODS = [MOOD.blink, MOOD.joy, MOOD.focus, MOOD.worry];

const SKINS = ['#ffd9bd', '#f3bf98', '#d99a6c', '#a9693f', '#74452b'];
const HAIRS = ['#2a1b14', '#5b3520', '#a4602c', '#e0b04e', '#c2452a', '#15131a'];
const COPPER = '#a34a1a';
const EYES = ['#5b3417', '#2d6fa3', '#3f7a48', '#4a2f22'];

const FACE: Triple = [0.142, 0.152, 0.136];
const HELMET: Triple = [0.19, 0.178, 0.17];
const CAGE: Triple = [0.206, 0.192, 0.172];

/** Point d'une coque : azimut `a` (0 = devant), angle depuis le sommet `t`. */
const onHead = (a: number, t: number, r: Readonly<Triple>, out = V(0, 0, 0)) =>
  out.set(Math.cos(a) * Math.sin(t) * r[0], Math.cos(t) * r[1], Math.sin(a) * Math.sin(t) * r[2]);

const bump = (x: number, at: number, wide: number) => Math.exp(-(((x - at) / wide) ** 2));

/* ---------------------------------------------------------------- visage */

/** Relief du visage (degrés) : joues rondes, petit nez, menton, orbites. */
function facePoint(a: number, t: number, out: THREE.Vector3, joy = 0) {
  const f = Math.abs(a);
  onHead(rad(a), rad(t), FACE, out);
  const cheek = bump(f, 37, 19) * bump(t, 109 - joy * 4, 15);
  const relief =
    cheek * (0.011 + joy * 0.007) +
    bump(a, 0, 8) * bump(t, 104, 7.5) * 0.026 +
    bump(a, 0, 6) * bump(t, 93, 11) * 0.006 +
    bump(a, 0, 17) * bump(t, 143, 11) * 0.013 -
    bump(f, 22, 13) * bump(t, 89, 10) * 0.009 +
    bump(f, 20, 16) * bump(t, 73, 7) * 0.004;
  const k = 1 + relief / 0.142;
  // La mâchoire s'affine un peu vers le menton.
  const jaw = 1 - 0.1 * smooth(112, 150, t);
  return out.set(out.x * k, out.y * k, out.z * k * jaw);
}

/** Repère d'un œil : une petite boule posée dans l'orbite. */
function eye(side: number) {
  const a = rad(21.5 * side);
  const c = onHead(rad(23 * side), rad(89), [0.123, 0.152, 0.12]);
  /** elev : hauteur, turn : vers la tempe (degrés). */
  return (elev: number, turn: number, k: number, out: THREE.Vector3) => {
    const e = rad(elev);
    const w = rad(turn);
    const x = Math.cos(e) * Math.cos(w) * 0.0235 * k;
    const y = Math.sin(e) * 0.029 * k;
    const z = Math.cos(e) * Math.sin(w) * 0.0265 * k * side;
    return out.set(
      c.x + x * Math.cos(a) - z * Math.sin(a),
      c.y + y,
      c.z + x * Math.sin(a) + z * Math.cos(a),
    );
  };
}

/** Bouche selon l'humeur : [courbure, ouverture, demi-largeur], en degrés. */
const MOUTHS: Record<number, Triple> = {
  [-1]: [6, 1.6, 17],
  [MOOD.blink]: [6, 1.6, 17],
  [MOOD.joy]: [8, 17, 22],
  [MOOD.focus]: [3.4, 1.6, 12],
  [MOOD.worry]: [-3.6, 4.5, 11],
};

function buildFace(skin: THREE.Color, hair: string, iris: string, freckles: (() => number) | null) {
  const fixed: THREE.BufferGeometry[] = [];
  const living: Living[] = [];
  const live = (
    color: Living['color'],
    build: Living['build'],
    kinds: readonly number[] = FACE_MOODS,
  ) => living.push({ build, color, kinds });

  const blush = skin.clone().lerp(skin.clone().multiply(new THREE.Color('#ff7d6c')), 0.85);
  const shade = skin.clone().multiply(new THREE.Color('#d9988a'));
  const lip = skin.clone().lerp(new THREE.Color('#a3201f'), 0.55);
  const mix = new THREE.Color();

  // Peau : une seule surface, plus fine devant que derrière.
  const skinAt = (p: THREE.Vector3) => {
    const t = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(p.y / 0.158, -1, 1)));
    const a = Math.abs(THREE.MathUtils.radToDeg(Math.atan2(p.z, p.x)));
    mix.copy(skin);
    mix.lerp(blush, 0.95 * bump(a, 40, 13) * bump(t, 108, 10));
    mix.lerp(blush, 0.5 * bump(a, 0, 8) * bump(t, 104, 7));
    mix.lerp(shade, 0.5 * bump(a, 22, 13) * bump(t, 80, 8));
    // Sous le nez, sous la lèvre et sur les côtés du visage : ombres douces.
    mix.lerp(shade, 0.75 * bump(a, 0, 9) * bump(t, 112, 3.2));
    mix.lerp(shade, 0.5 * bump(a, 0, 13) * bump(t, 131, 4));
    mix.lerp(shade, 0.6 * smooth(48, 80, a));
    return mix.lerp(shade, 0.7 * smooth(148, 170, t));
  };
  live(
    skinAt,
    (k) =>
      shell(56, 38, (u, v, out) => {
        const w = (u - 0.5) * Math.PI * 2;
        const a = THREE.MathUtils.radToDeg(w - 0.68 * Math.sin(w));
        facePoint(a, 36 + v * 138, out, k === MOOD.joy ? 1 : 0);
      }),
    [MOOD.joy],
  );
  fixed.push(
    paint(
      placed(new THREE.CylinderGeometry(0.06, 0.072, 0.13, 16, 1, true), [-0.022, -0.16, 0]),
      shade,
    ),
  );

  for (const s of [-1, 1]) {
    const at = eye(s);
    const mid = at(0, 0, 0, V(0, 0, 0));
    /** Pastille ronde posée sur l'œil : rayon en degrés, décalage, épaisseur. */
    const disc = (r: number, up: number, side: number, k: number, squash = 1) =>
      patch(
        18,
        5,
        (u, v, out) => {
          const q = u * Math.PI * 2;
          at(up + Math.sin(q) * r * v, side + Math.cos(q) * r * v * squash, k, out);
        },
        mid,
      );
    const white = new THREE.Color('#ffffff');
    const grey = new THREE.Color('#c9d3e2');
    fixed.push(
      paint(
        patch(14, 12, (u, v, out) => at(-88 + v * 176, -95 + u * 190, 1, out), mid),
        // L'ombre de la paupière sur le blanc de l'œil.
        (p) => mix.copy(white).lerp(grey, smooth(0.008, 0.026, p.y - mid.y)),
      ),
    );
    const base = new THREE.Color(iris);
    const rim = base.clone().multiplyScalar(0.35);
    const glow = base.clone().lerp(new THREE.Color('#ffe2b0'), 0.38);
    fixed.push(
      paint(disc(38, 0, -4, 1.025), (p, i) => {
        const r = Math.floor(i / 19) / 5;
        mix.copy(base).lerp(glow, smooth(0.006, -0.016, p.y - mid.y) * (1 - r));
        return mix.lerp(rim, smooth(0.72, 1, r));
      }),
      paint(disc(20, 0, -4, 1.05), '#120d0c'),
      paint(disc(8.5, 15, -16, 1.075), '#ffffff'),
      paint(disc(4, -15, 8, 1.07), '#ffffff'),
    );

    // Paupières : [haut, bas, inclinaison] ; elles glissent sur l'œil.
    const lids = (k: number): Triple =>
      k === MOOD.blink
        ? [-22, -24, 0]
        : k === MOOD.joy
          ? [50, -22, 0]
          : k === MOOD.focus
            ? [40, -40, 7]
            : k === MOOD.worry
              ? [48, -46, -12]
              : [48, -50, 3];
    const edge = (k: number, w: number, up: boolean) => {
      const [hi, lo, tilt] = lids(k);
      const c = Math.pow(Math.max(0, Math.cos(rad(w * 1.02))), 0.75);
      return up ? 4 + (hi - 4) * c + (tilt * w) / 60 : -4 + (lo + 4) * c;
    };
    const lidSkin = skin.clone().lerp(shade, 0.35);
    live(lidSkin, (k) =>
      patch(
        12,
        5,
        (u, v, out) => {
          const w = -88 + u * 176;
          const e = edge(k, w, true);
          at(e + (96 - e) * v, w, 1.1, out);
        },
        mid,
      ),
    );
    live(lidSkin, (k) =>
      patch(
        12,
        4,
        (u, v, out) => {
          const w = -88 + u * 176;
          const e = edge(k, w, false);
          at(e - (90 + e) * v, w, 1.09, out);
        },
        mid,
      ),
    );
    // Cils : un trait qui s'épaissit vers la tempe.
    live('#22140f', (k) =>
      patch(
        12,
        1,
        (u, v, out) => {
          const w = -72 + u * 152;
          at(edge(k, w, true) - 2 + v * (4 + 7 * u), w, 1.13 + 0.03 * u, out);
        },
        mid,
      ),
    );
    // Sourcils : c'est surtout eux qui disent l'humeur.
    live(new THREE.Color(hair).multiplyScalar(0.8), (k) => {
      const [inn, out2, arch] =
        k === MOOD.joy
          ? [68, 70, 5]
          : k === MOOD.focus
            ? [75.5, 71, 2]
            : k === MOOD.worry
              ? [67, 75, 1]
              : [73, 72.5, 3];
      return patch(10, 3, (u, v, out) => {
        const thick = 2.7 * Math.pow(Math.sin(Math.PI * (0.12 + u * 0.86)), 0.6);
        const t = inn + (out2 - inn) * u - arch * Math.sin(Math.PI * u) + (v - 0.5) * thick * 2;
        facePoint(s * (9 + u * 27), t, out);
        out.multiplyScalar(1 + (0.004 + 0.006 * Math.sin(Math.PI * v)) / 0.142);
      });
    });
  }

  // Bouche : l'intérieur, les dents, la langue, les lèvres.
  const lipLine = (k: number, s: number, low: number) => {
    const [curve, open] = MOUTHS[k]!;
    const mid = 121 + curve * (1 - s * s) - curve * 0.6;
    const o = open * Math.pow(Math.max(0, 1 - s * s), 0.55);
    return mid + (low - 0.32) * o;
  };
  const mouth = (k: number, out: THREE.Vector3, s: number, low: number, lift: number, drop = 0) => {
    facePoint(s * MOUTHS[k]![2], lipLine(k, s, low) + drop, out, k === MOOD.joy ? 1 : 0);
    return out.multiplyScalar(1 + lift / 0.142);
  };
  live('#6d1a20', (k) => patch(14, 4, (u, v, out) => void mouth(k, out, u * 2 - 1, v, 0.002)));
  live('#ffffff', (k) =>
    patch(
      10,
      2,
      (u, v, out) =>
        void mouth(k, out, (u * 2 - 1) * 0.86, 0.02 + v * (k === 1 ? 0.3 : 0.05), 0.0032),
    ),
  );
  live('#e8697a', (k) =>
    patch(
      8,
      3,
      (u, v, out) =>
        void mouth(
          k,
          out,
          (u * 2 - 1) * 0.55,
          k === 1 ? 1 - v * (0.36 - 0.3 * (u * 2 - 1) ** 2) : 0.5,
          0.003,
        ),
    ),
  );
  for (const low of [0, 1])
    live(lip, (k) =>
      patch(14, 3, (u, v, out) => {
        const s = u * 2 - 1;
        const thick = 2.3 * Math.pow(1 - s * s * 0.92, 0.5);
        mouth(k, out, s, low, 0.002 + 0.0035 * Math.sin(Math.PI * v), (v - 0.5) * thick);
      }),
    );

  if (freckles)
    for (let i = 0; i < 12; i++) {
      const a = (i % 2 ? 1 : -1) * (13 + freckles() * 27);
      const p = facePoint(a, 99 + freckles() * 9, V(0, 0, 0)).multiplyScalar(1.006);
      fixed.push(paint(placed(ball(0.0026 + freckles() * 0.0012, 5, 4), [p.x, p.y, p.z]), shade));
    }
  return { fixed, living };
}

/* ---------------------------------------------------------------- cheveux */

/**
 * Mèche : un ruban de cheveux bombé qui s'affine jusqu'à la pointe, plus sombre à la racine.
 * Avec le vent de la course, la pointe part vers l'arrière.
 */
function lock(
  pts: THREE.Vector3[],
  wide: number,
  thick: number,
  color: THREE.Color,
  wind: number,
): Living {
  const root = color.clone().multiplyScalar(0.62);
  const tip = color.clone().offsetHSL(0.008, 0, 0.05);
  const mix = new THREE.Color();
  const NU = 7;
  const NV = 9;
  const build = (k: number) => {
    const curve = new THREE.CatmullRomCurve3(
      k === MOOD.wind
        ? pts.map((p, i) => {
            const q = (i / (pts.length - 1)) ** 2 * wind;
            return V(p.x - 0.055 * q, p.y + 0.035 * q, p.z * (1 + 0.16 * q));
          })
        : pts,
    );
    const c = V(0, 0, 0);
    const t = V(0, 0, 0);
    const n = V(0, 0, 0);
    const w = V(0, 0, 0);
    return shell(NU, NV, (u, v, out) => {
      curve.getPoint(v, c);
      curve.getTangent(v, t);
      n.set(c.x + 0.02, c.y * 0.4, c.z).normalize();
      w.crossVectors(t, n).normalize();
      n.crossVectors(w, t);
      const q = u * Math.PI * 2;
      const taper = Math.max(0.03, (0.72 + 0.28 * Math.sin(v * 3.1)) * (1 - v ** 3.2));
      out
        .copy(c)
        .addScaledVector(w, Math.cos(q) * wide * taper)
        .addScaledVector(n, Math.sin(q) * thick * taper);
    });
  };
  return {
    build,
    color: (_, i) => mix.copy(root).lerp(tip, smooth(0, 0.85, Math.floor(i / (NU + 1)) / NV)),
    kinds: [MOOD.wind],
  };
}

/**
 * Cheveux de « Moi » : cuivrés, mi-longs. Ils dépassent un peu du casque sur la nuque et les
 * côtés, et une longue frange balayée tombe devant les yeux, sans cacher le regard.
 */
function heroHair(roll: () => number): Living[] {
  const out: Living[] = [];
  const tone = () =>
    new THREE.Color(COPPER).offsetHSL(0.014 * (roll() - 0.5), 0, 0.09 * (roll() - 0.45));
  const n = 24;
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < n; i++) {
      const a = rad(80 + (200 * (i + row * 0.5)) / (n - 1));
      const k = row ? 0.95 : 1;
      const at = (t: number, r: number, da = 0) =>
        onHead(a + da, rad(t), [0.158 * r * k, 0.162, 0.15 * r * k]);
      const long = 7 * roll() + row * 6;
      const turn = (roll() - 0.5) * 0.2;
      // La pointe rebique vers l'extérieur.
      out.push(
        lock(
          [at(96, 1), at(114, 1.07), at(129 + long, 1.03, turn), at(141 + long, 1.2, turn * 1.7)],
          0.02,
          0.009,
          tone(),
          0.7 + 0.5 * roll(),
        ),
      );
    }
  // Frange balayée : [azimut de départ, azimut et angle de la pointe, largeur].
  for (const [a0, a1, t1, w] of [
    [-50, -58, 112, 0.015],
    [-40, -47, 105, 0.015],
    [-29, -37, 90, 0.014],
    [-19, -31, 84, 0.013],
    [-10, -15, 93, 0.013],
    [0, -7, 97, 0.013],
    [9, 1, 90, 0.012],
    [18, 9, 85, 0.013],
    [27, 17, 80, 0.013],
    [36, 32, 95, 0.014],
    [46, 46, 106, 0.015],
    [54, 57, 114, 0.014],
  ] as const) {
    const at = (k: number, lift: number) =>
      onHead(rad(a0 + (a1 - a0) * k ** 1.5), rad(52 + (t1 - 52) * k), [
        0.154 + lift,
        0.16,
        0.148 + lift,
      ]);
    out.push(
      lock([at(0, 0), at(0.35, 0.013), at(0.7, 0.015), at(1, 0.012)], w, 0.006, tone(), 0.35),
    );
  }
  return out;
}

/** Les autres : courts, mi-longs, queue de cheval ou boucles, avec quelques mèches devant. */
function otherHair(style: number, color: string, roll: () => number): Living[] {
  const out: Living[] = [];
  const tone = () => new THREE.Color(color).offsetHSL(0, 0, 0.05 * (roll() - 0.4));
  const n = style === 1 ? 20 : 16;
  for (let i = 0; i < n; i++) {
    const a = rad(88 + (184 * i) / (n - 1));
    const long = style === 1 ? 34 + 8 * roll() : style === 3 ? 17 + 8 * roll() : 11 + 5 * roll();
    const at = (t: number, r: number, da = 0) =>
      onHead(a + da, rad(t), [0.156 * r, 0.16, 0.148 * r]);
    const curl = style === 3 ? 0.16 * (i % 2 ? 1 : -1) : (roll() - 0.5) * 0.14;
    out.push(
      lock(
        [
          at(98, 1),
          at(98 + long * 0.5, 1.07, curl),
          at(98 + long, style === 3 ? 1.16 : 1.05, -curl),
        ],
        style === 3 ? 0.022 : 0.021,
        style === 3 ? 0.014 : 0.009,
        tone(),
        style === 1 ? 0.8 : 0.25,
      ),
    );
  }
  if (style === 2)
    for (let i = 0; i < 5; i++) {
      const z = (i - 2) * 0.014;
      out.push(
        lock(
          [
            V(-0.15, -0.03, z * 0.5),
            V(-0.235, -0.035, z),
            V(-0.265, -0.13, z * 1.6),
            V(-0.245, -0.255, z),
          ],
          0.02,
          0.018,
          tone(),
          1.3,
        ),
      );
    }
  const fringe = 3 + Math.floor(roll() * 4);
  for (let i = 0; i < fringe; i++) {
    const a = -32 + (64 * i) / (fringe - 1);
    const at = (k: number, lift: number) =>
      onHead(rad(a - 8 * k), rad(54 + (22 + 5 * roll()) * k), [0.153 + lift, 0.159, 0.147 + lift]);
    out.push(lock([at(0, 0), at(0.5, 0.01), at(1, 0.008)], 0.016, 0.006, tone(), 0.2));
  }
  return out;
}

/* ---------------------------------------------------------------- casque et grille */

function helmetPoint(a: number, v: number, out: THREE.Vector3, goalie = false) {
  const f = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  const edge = rad(66 + 47 * smooth(rad(38), rad(72), f) + 6 * smooth(rad(120), rad(180), f));
  const t = 0.02 + v * edge;
  onHead(a, t, HELMET, out);
  const deg = THREE.MathUtils.radToDeg(t);
  let k = 1 + 0.03 * smooth(60, 95, deg) * smooth(rad(60), rad(90), f);
  if (!goalie) {
    // Coque en deux pièces : arête centrale, rainure de côté, renflement derrière la tête.
    const crest = 1 - smooth(0.034, 0.05, Math.abs(out.z));
    k += 0.05 * crest * smooth(66, 48, deg) * (0.35 + 0.65 * smooth(0.02, 0.09, out.y));
    k -= 0.03 * bump(deg, 64 + 6 * Math.cos(f * 2), 3.4) * smooth(rad(40), rad(56), f);
    k += 0.035 * smooth(rad(128), rad(150), f) * smooth(66, 76, deg) * smooth(112, 100, deg);
  }
  return out.multiplyScalar(k);
}

const loop = (n: number, f: (a: number, out: THREE.Vector3) => void) =>
  Array.from({ length: n }, (_, i) => {
    const p = V(0, 0, 0);
    f((i / n) * Math.PI * 2, p);
    return p;
  });

/** Demi-largeur (degrés) de la grille à la hauteur `t` : elle se referme sous le menton. */
const cageHalf = (t: number) => (t < 110 ? 62 : 62 - 30 * ((t - 110) / 34) ** 1.7);

function cageBars(goalie: boolean, fine: boolean): THREE.BufferGeometry[] {
  const color = goalie ? '#eef2f3' : '#e6ecef';
  const thick = goalie ? 0.0052 : 0.0036;
  const sides = fine ? 6 : 3;
  const bars: THREE.BufferGeometry[] = [];
  const line = (n: number, r: number, f: (k: number) => THREE.Vector3) =>
    bars.push(
      paint(
        tubeAlong(
          Array.from({ length: n + 1 }, (_, i) => f(i / n)),
          r,
          fine ? 14 : 6,
          sides,
        ),
        color,
      ),
    );
  // Le menton du masque du gardien remplace le bas de la grille.
  const end = goalie ? 114 : 144;
  // Le cadre : il monte de chaque côté et passe sous le menton.
  const side = (s: number) => (k: number) => {
    const t = 70 + (end - 70) * k;
    return onHead(rad(s * cageHalf(t)), rad(t), CAGE);
  };
  line(8, thick * 1.35, side(-1));
  line(8, thick * 1.35, side(1));
  const levels = goalie ? [70, 101, 114] : [70, 109, 133, 144];
  for (const t of levels)
    line(10, t === 70 || t === end ? thick * 1.35 : thick, (k) =>
      onHead(rad(cageHalf(t) * (k * 2 - 1)), rad(t), CAGE),
    );
  // Une grande fenêtre reste ouverte devant les yeux.
  for (const a of goalie ? [-36, -12, 12, 36] : [-40, -13, 13, 40])
    line(6, thick, (k) => {
      const t0 = goalie ? 101 : Math.abs(a) < 20 ? 109 : 70;
      const t = t0 + (end - t0) * k;
      return onHead(rad(a * (cageHalf(t) / 62)), rad(t), CAGE);
    });
  return bars;
}

export interface Head {
  soft: THREE.BufferGeometry;
  shiny: THREE.BufferGeometry;
}

/**
 * Visage, cheveux, casque et grille : chaque enfant a le sien. `fine` = version de près, au
 * visage vivant ; sinon une version légère pour les joueurs éloignés.
 */
export function buildHead(
  team: TeamSide,
  seed: string,
  goalie: boolean,
  hero: boolean,
  fine: boolean,
): Head {
  const c = KIT[team];
  const roll = dice(hash(seed));
  const pick = <T>(list: readonly T[]) => list[Math.floor(roll() * list.length)]!;
  const skin = new THREE.Color(hero ? SKINS[0] : pick(SKINS));
  const hair = hero ? COPPER : pick(HAIRS);
  const iris = hero ? EYES[0]! : pick(EYES);
  const style = Math.floor(roll() * 4);
  const spots = !hero && roll() < 0.4;

  let soft: THREE.BufferGeometry;
  if (fine) {
    const face = buildFace(skin, hair, iris, spots ? roll : null);
    const locks = hero ? heroHair(roll) : otherHair(style, hair, roll);
    if (style === 2 && !hero)
      face.fixed.push(
        paint(
          placed(new THREE.TorusGeometry(0.034, 0.011, 8, 16), [-0.19, -0.03, 0], 1, [
            0,
            Math.PI / 2,
            0,
          ]),
          LOOK.orange,
        ),
      );
    soft = weldLiving(face.fixed, [...face.living, ...locks], MOODS);
  } else soft = plainHead(skin, hair, hero || style === 1, style === 2 && !hero);

  const shiny: THREE.BufferGeometry[] = [];
  if (goalie) shiny.push(maskCap(team, fine ? 72 : 36));
  else
    shiny.push(
      paint(
        shell(
          fine ? 72 : 24,
          fine ? 34 : 9,
          (u, v, out) => void helmetPoint(u * Math.PI * 2, v, out),
        ),
        c.helmet,
      ),
    );
  // Mousse noire au bord de la coque.
  shiny.push(
    paint(
      tubeAlong(
        loop(40, (a, o) => void helmetPoint(a, 1, o, goalie).multiplyScalar(0.985)),
        fine ? 0.0085 : 0.009,
        fine ? 80 : 26,
        fine ? 7 : 3,
        true,
      ),
      LOOK.rubber,
    ),
  );
  if (goalie) {
    // Menton du masque : il descend devant et rejoint la coque sur les côtés.
    const nu = fine ? 72 : 36;
    const chin = shell(nu, fine ? 14 : 5, (u, v, out) => {
      const a = u * Math.PI * 2;
      const f = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      const side = smooth(rad(44), rad(80), f);
      const t0 = 113 - 27 * side;
      const t1 = 150 - 28 * smooth(rad(60), rad(130), f);
      // Une arête au milieu du menton.
      const keel = 0.012 * bump(f, 0, 0.16);
      onHead(a, rad(t0 + (t1 - t0) * v), [0.212 - 0.02 * side + keel, 0.198, 0.176], out);
    });
    shiny.push(maskChin(chin, nu, team));
  } else {
    // Aérations en longueur.
    for (const s of [-1, 1])
      for (const [x, z, len, tilt] of [
        [0.095, 0.066, 0.03, -0.62],
        [0.02, 0.07, 0.034, -0.1],
        [-0.06, 0.07, 0.032, 0.36],
      ] as const) {
        const y = 0.178 * Math.sqrt(Math.max(0, 1 - (x / 0.19) ** 2 - (z / 0.17) ** 2));
        shiny.push(
          paint(
            placed(
              ball(1, fine ? 14 : 6, fine ? 8 : 4),
              [x, y, s * z],
              [len, 0.006, 0.0085],
              [s * 0.42, 0, tilt],
            ),
            LOOK.rubber,
          ),
        );
      }
    if (fine) {
      for (const s of [-1, 1]) {
        // Attaches de la grille, oreille, vis et sangle jusqu'à la mentonnière.
        const clip = onHead(rad(63 * s), rad(76), [0.207, 0.192, 0.177]);
        shiny.push(
          paint(
            placed(ball(1, 10, 8), [clip.x, clip.y, clip.z], [0.017, 0.012, 0.009]),
            LOOK.rubber,
          ),
          paint(
            placed(ball(0.006, 8, 6), [clip.x + 0.004, clip.y + 0.004, clip.z + s * 0.007]),
            LOOK.steel,
          ),
        );
        const ear = onHead(rad(94 * s), rad(97), [0.19, 0.176, 0.176]);
        shiny.push(
          paint(
            placed(
              new THREE.TorusGeometry(0.024, 0.0065, 8, 22),
              [ear.x, ear.y, ear.z],
              [0.85, 1.15, 1],
            ),
            LOOK.rubber,
          ),
        );
        shiny.push(
          paint(
            tubeAlong(
              [
                onHead(rad(84 * s), rad(108), [0.176, 0.17, 0.17]),
                onHead(rad(60 * s), rad(130), [0.17, 0.176, 0.16]),
                V(0.15, -0.145, 0.03 * s),
              ],
              0.0055,
              14,
              6,
            ),
            LOOK.rubber,
          ),
        );
      }
      for (const z of [-1, 1])
        shiny.push(
          paint(placed(ball(0.006, 8, 6), [0.158, 0.098, z * 0.074]), LOOK.steel), // vis du front
        );
    }
    shiny.push(
      paint(
        placed(ball(1, fine ? 18 : 8, fine ? 12 : 5), [0.166, -0.142, 0], [0.03, 0.021, 0.046]),
        LOOK.tape, // mentonnière
      ),
    );
  }
  shiny.push(...cageBars(goalie, fine));
  return { soft, shiny: weld(shiny) };
}

/** Tête légère des joueurs éloignés : mêmes couleurs, quelques formes simples. */
function plainHead(skin: THREE.Color, hair: string, long: boolean, tail: boolean) {
  const parts = [
    paint(placed(ball(1, 14, 10), [0, 0, 0], FACE), skin),
    paint(
      placed(new THREE.CylinderGeometry(0.06, 0.072, 0.12, 8, 1, true), [-0.02, -0.16, 0]),
      skin,
    ),
    // Cheveux : une couronne sous le casque.
    paint(
      placed(
        new THREE.SphereGeometry(
          1,
          14,
          5,
          Math.PI * 0.55,
          Math.PI * 0.9,
          Math.PI * 0.5,
          long ? 0.86 : 0.42,
        ),
        [0, 0, 0],
        [0.168, 0.165, 0.16],
        [0, Math.PI, 0],
      ),
      hair,
    ),
  ];
  for (const s of [-1, 1]) {
    const e = onHead(rad(23 * s), rad(89), [0.128, 0.152, 0.124]);
    const p = onHead(rad(22 * s), rad(89), [0.148, 0.152, 0.144]);
    const b = onHead(rad(23 * s), rad(72), [0.143, 0.154, 0.138]);
    parts.push(
      paint(placed(ball(1, 8, 6), [e.x, e.y, e.z], [0.022, 0.032, 0.026]), '#ffffff'),
      paint(placed(ball(1, 6, 4), [p.x, p.y, p.z], [0.008, 0.02, 0.016]), '#1b1210'),
      paint(placed(ball(1, 6, 4), [b.x, b.y, b.z], [0.012, 0.006, 0.026], [0, -0.4 * s, 0]), hair),
    );
  }
  if (tail) parts.push(paint(placed(ball(1, 8, 6), [-0.22, -0.12, 0], [0.045, 0.12, 0.04]), hair));
  return weld(parts);
}

/** Dents du motif : 0 au creux, 1 à la pointe, neuf tout autour du masque. */
const tooth = (a: number) => Math.abs((((((a * 9) / Math.PI + 0.5) % 2) + 2) % 2) - 1);

/** Hauteurs (m) des deux lignes qui séparent les couleurs du masque : crocs, ou flammes. */
function maskLines(a: number, team: TeamSide): [number, number] {
  const k = tooth(a);
  if (team === 'home') return [0.061 + k * 0.05, 0.029 + k * 0.05];
  const y = 0.015 + Math.pow(k, 0.6) * 0.085;
  return [y, y - 0.03];
}

const MASK_ROWS = [10, 3, 12] as const;
/** Coque du masque : ses mailles suivent le motif, donc les bords peints restent nets. */
function maskCap(team: TeamSide, nu: number) {
  const nv = MASK_ROWS[0] + MASK_ROWS[1] + MASK_ROWS[2];
  const g = shell(nu, nv, (u, v, out) => {
    const a = u * Math.PI * 2;
    const f = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    const edge = 66 + 47 * smooth(rad(38), rad(72), f) + 6 * smooth(rad(120), rad(180), f);
    const [t1, t2] = maskLines(a, team).map((y) =>
      Math.min(0.98, THREE.MathUtils.radToDeg(Math.acos(y / HELMET[1])) / edge),
    ) as [number, number];
    const row = Math.round(v * nv);
    const [n1, n2, n3] = MASK_ROWS;
    const k =
      row <= n1
        ? (t1 * row) / n1
        : row <= n1 + n2
          ? t1 + ((t2 - t1) * (row - n1)) / n2
          : t2 + ((1 - t2) * (row - n1 - n2)) / n3;
    helmetPoint(a, k, out, true);
  });
  const c = KIT[team];
  const tints = (team === 'home' ? [c.main, c.second, c.dark] : [LOOK.tape, c.second, c.dark]).map(
    (x) => new THREE.Color(x),
  );
  return byFace(g, (n) => {
    const row = Math.floor(n / 2 / nu);
    return tints[row < MASK_ROWS[0] ? 0 : row < MASK_ROWS[0] + MASK_ROWS[1] ? 1 : 2]!;
  });
}

/** Menton du masque : sombre, avec les crocs blancs de la vipère chez nous. */
function maskChin(g: THREE.BufferGeometry, nu: number, team: TeamSide) {
  const dark = new THREE.Color(KIT[team].dark);
  const white = new THREE.Color(LOOK.tape);
  return byFace(g, (n) => {
    const a = (((Math.floor(n / 2) % nu) + 0.5) / nu) * Math.PI * 2;
    return team === 'home' && tooth(a) > 0.5 && Math.cos(a) > 0.2 ? white : dark;
  });
}

/** Une couleur par facette. */
function byFace(shape: THREE.BufferGeometry, tint: (n: number) => THREE.Color) {
  return paint(shape.toNonIndexed(), (_, i) => tint(Math.floor(i / 3)));
}

/* ---------------------------------------------------------------- numéro sur le front */

const tapeTags = new Map<string, THREE.MeshStandardMaterial>();
/** Bande de ruban écrite au feutre, collée sur le front du casque. */
export function tapeTag(text: string): THREE.MeshStandardMaterial {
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

let tagShape: THREE.BufferGeometry | null = null;
export function tagGeo() {
  if (tagShape) return tagShape;
  const g = new THREE.PlaneGeometry(1, 1, 14, 8);
  const p = g.getAttribute('position');
  const o = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    // Vu de face, la droite de l'image est du côté gauche du joueur (-z). Collée sur la coque.
    const t = 52 - p.getY(i) * 21;
    helmetPoint(-p.getX(i) * rad(50), (rad(t) - 0.02) / rad(66), o).multiplyScalar(1.012);
    p.setXYZ(i, o.x, o.y, o.z);
  }
  g.computeVertexNormals();
  return (tagShape = g);
}
