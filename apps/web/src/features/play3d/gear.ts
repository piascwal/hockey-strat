import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { TeamSide } from '@hockey-strat/engine';
import { KIT, LOOK, canvasTex, paint, patch, placed, shell, smooth, tubeAlong, weld } from './look';

/** L'équipement : patins, gants, manchettes, crosse, et tout l'attirail du gardien. */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const ball = (r = 1, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b);
const box = (x: number, y: number, z: number, r: number, n = 2) =>
  new RoundedBoxGeometry(x, y, z, n, Math.min(r, x / 2, y / 2, z / 2));

/** Valeur lue dans une petite table [v, valeur], en douceur. */
export function table(rows: readonly (readonly [number, number])[], v: number) {
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1]!;
    const b = rows[i]!;
    if (v <= b[0]) return a[1] + (b[1] - a[1]) * smooth(a[0], b[0], v);
  }
  return rows[rows.length - 1]![1];
}

/** Rayon d'un « carré arrondi » (n = 2 : ovale ; plus grand : plus carré). */
export const superR = (a: number, rx: number, rz: number, n: number) =>
  Math.pow(
    Math.pow(Math.abs(Math.cos(a)) / rx, n) + Math.pow(Math.abs(Math.sin(a)) / rz, n),
    -1 / n,
  );

/** Pièces modelées une seule fois, en version de près (`fine`) et en version légère. */
const made = new Map<string, THREE.BufferGeometry>();
export function once(key: string, fine: boolean, make: () => THREE.BufferGeometry) {
  const k = `${key}|${fine}`;
  let g = made.get(k);
  if (!g) made.set(k, (g = make()));
  return g;
}

/* ---------------------------------------------------------------- patins */

/** Patin : coque, bout renforcé, languette, lacets, porte-lame et lame. Origine : la cheville au sol. */
export const skate = (fine: boolean) => once('skate', fine, () => buildSkate(fine));
function buildSkate(fine: boolean): THREE.BufferGeometry {
  // Pied : des tranches du talon (u = 0) à la pointe ; chaque tranche est un ovale aplati dessous.
  const foot = shell(fine ? 18 : 8, fine ? 18 : 7, (u, v, out) => {
    const a = u * Math.PI * 2;
    const x = -0.105 + 0.285 * v;
    const end = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v * 2 - 1), 5)), 0.5);
    const top = table(
      [
        [0, 0.17],
        [0.35, 0.165],
        [0.62, 0.142],
        [0.85, 0.124],
        [1, 0.105],
      ],
      v,
    );
    const half = table(
      [
        [0, 0.034],
        [0.25, 0.037],
        [0.7, 0.048],
        [1, 0.04],
      ],
      v,
    );
    const mid = (top + 0.062) / 2;
    const r = superR(a, (top - 0.062) / 2, half, 2.7) * end;
    out.set(x, mid + Math.cos(a) * r, Math.sin(a) * r);
  });
  // Tige : elle monte autour de la cheville, plus haute derrière.
  const ankle = shell(fine ? 18 : 8, fine ? 10 : 2, (u, v, out) => {
    const a = u * Math.PI * 2;
    const c = Math.cos(a);
    const y = 0.1 + v * (0.135 - 0.02 * c);
    const r = superR(a, 0.068 + 0.008 * v, 0.044 + 0.006 * v, 2.3);
    out.set(-0.024 + 0.012 * v + c * r, y, Math.sin(a) * r);
  });
  const parts = [
    paint(foot, (p) =>
      new THREE.Color(p.x > 0.115 ? '#3b3f49' : LOOK.rubber).multiplyScalar(p.y < 0.07 ? 0.7 : 1),
    ),
    paint(ankle, LOOK.rubber),
    // Bourrelet du haut et protège-tendon.
    paint(
      placed(
        new THREE.TorusGeometry(1, 0.13, fine ? 7 : 4, fine ? 22 : 10),
        [-0.012, 0.236, 0],
        [0.072, 0.047, 0.08],
        [Math.PI / 2, 0, 0],
      ),
      '#4a4e59',
    ),
    paint(placed(box(0.016, 0.07, 0.05, 0.008), [-0.088, 0.245, 0], 1, [0, 0, 0.12]), LOOK.orange),
    // Languette de feutre, qui dépasse vers l'avant.
    paint(
      patch(
        8,
        8,
        (u, v, out) => {
          const s = u * 2 - 1;
          out.set(
            0.074 - 0.018 * v + 0.05 * v ** 2.4 - 0.012 * s * s,
            0.14 + 0.155 * v,
            s * 0.036 * (1 + 0.15 * v),
          );
        },
        V(-0.2, 0.2, 0),
      ),
      LOOK.tape,
    ),
    // Porte-lame à deux pieds, puis la lame légèrement cintrée.
    paint(placed(box(0.27, 0.02, 0.03, 0.008), [0.03, 0.03, 0]), LOOK.tape),
    paint(
      placed(new THREE.CylinderGeometry(0.03, 0.022, 0.034, 12), [-0.055, 0.05, 0], [1.25, 1, 0.6]),
      LOOK.tape,
    ),
    paint(
      placed(new THREE.CylinderGeometry(0.03, 0.022, 0.034, 12), [0.105, 0.05, 0], [1.25, 1, 0.6]),
      LOOK.tape,
    ),
    paint(placed(box(0.225, 0.008, 0.074, 0.004), [0.03, 0.066, 0]), '#2b2e36'),
  ];
  const steel = box(0.3, 0.024, 0.007, 0.003, fine ? 2 : 1);
  const sp = steel.getAttribute('position');
  for (let i = 0; i < sp.count; i++) sp.setY(i, sp.getY(i) + 0.012 + 0.34 * sp.getX(i) ** 2);
  parts.push(paint(placed(steel, [0.032, 0, 0]), '#b8c4cb'));
  // Lacets croisés et œillets.
  for (let i = 0; i < (fine ? 5 : 0); i++) {
    const k = i / 4;
    const x = 0.118 - 0.052 * k ** 0.6;
    const y = 0.138 + 0.088 * k ** 1.25;
    parts.push(
      paint(
        tubeAlong(
          [
            V(x - 0.008, y - 0.004, -0.036),
            V(x + 0.006, y + 0.007, 0),
            V(x - 0.006, y + 0.008, 0.036),
          ],
          0.0045,
          6,
          5,
        ),
        LOOK.orange,
      ),
    );
    for (const s of [-1, 1])
      parts.push(paint(placed(ball(0.005, 6, 5), [x - 0.01, y - 0.002, s * 0.041]), LOOK.steel));
  }
  return weld(parts);
}

/* ---------------------------------------------------------------- gants */

/**
 * Gant droit fermé sur le manche (qui passe dans l'axe y) : dos en boudins vers +z, doigts qui
 * font le tour par devant (+x). Le gauche est son miroir.
 */
export const glove = (team: TeamSide, fine: boolean) =>
  once(`glove${team}`, fine, () => buildGlove(team, fine));
function buildGlove(team: TeamSide, fine: boolean): THREE.BufferGeometry {
  const c = KIT[team];
  const parts: THREE.BufferGeometry[] = [];
  // Paume et dos de la main.
  parts.push(
    paint(
      placed(ball(1, fine ? 16 : 8, fine ? 12 : 6), [-0.035, 0, 0.012], [0.062, 0.066, 0.045]),
      c.dark,
    ),
  );
  // Trois boudins sur le dos, puis la jointure des doigts.
  const rolls = [c.second, LOOK.tape, c.dark];
  rolls.forEach((color, i) =>
    parts.push(
      paint(
        placed(
          box(0.036, 0.122 - i * 0.004, 0.036, 0.016, fine ? 3 : 1),
          [-0.066 + i * 0.034, 0, 0.05 - (i === 2 ? 0.004 : 0)],
          1,
          [0, 0.12 * i, 0],
        ),
        color,
      ),
    ),
  );
  // Quatre doigts en deux boudins, enroulés autour du manche.
  for (let i = 0; i < 4; i++) {
    const y = 0.047 - i * 0.0315;
    const len = i === 0 || i === 3 ? 0.88 : 1;
    const path = new THREE.CatmullRomCurve3([
      V(0.02, y, 0.05),
      V(0.05 * len, y, 0.034),
      V(0.057 * len, y - 0.002, 0),
      V(0.036, y - 0.004, -0.032),
      V(0.008, y - 0.004, -0.036),
    ]);
    const q = V(0, 0, 0);
    const t = V(0, 0, 0);
    const n = V(0, 0, 0);
    parts.push(
      paint(
        shell(fine ? 9 : 5, fine ? 16 : 6, (u, v, out) => {
          path.getPoint(v, q);
          path.getTangent(v, t);
          n.set(-t.z, 0, t.x);
          const a = u * Math.PI * 2;
          const pad = 0.78 + 0.22 * Math.pow(Math.abs(Math.sin(v * Math.PI * 2.5)), 0.5);
          const r = 0.0178 * pad * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v * 2 - 1), 7)), 0.5);
          out.copy(q).addScaledVector(n, Math.cos(a) * r);
          out.y += Math.sin(a) * r;
        }),
        (p) => new THREE.Color(p.z > 0.016 ? (i === 1 ? LOOK.tape : c.second) : c.dark),
      ),
    );
  }
  // Pouce, par-dessus le bout des doigts, avec sa coque.
  parts.push(
    paint(
      tubeAlong(
        [V(-0.05, 0.052, -0.02), V(-0.01, 0.07, -0.044), V(0.04, 0.058, -0.04)],
        0.02,
        10,
        9,
      ),
      c.dark,
    ),
    paint(placed(ball(0.021, 10, 8), [0.04, 0.058, -0.04]), c.dark),
    paint(
      placed(ball(1, 12, 8), [-0.006, 0.076, -0.05], [0.032, 0.014, 0.016], [0, 0, -0.1]),
      c.second,
    ),
  );
  return weld(parts);
}

/** Manchette évasée : y = -0.06 côté main, +0.06 côté avant-bras. */
export const cuff = (team: TeamSide, fine: boolean) =>
  once(`cuff${team}`, fine, () => buildCuff(team, fine));
function buildCuff(team: TeamSide, fine: boolean): THREE.BufferGeometry {
  const c = KIT[team];
  const colors = [c.dark, c.second, LOOK.tape];
  const nu = fine ? 22 : 10;
  return weld([
    paint(
      shell(nu, 21, (u, v, out) => {
        const a = u * Math.PI * 2;
        const roll = Math.pow(Math.abs(Math.sin(v * Math.PI * 3)), 0.45);
        const r = (0.05 + 0.021 * v) * (0.8 + 0.24 * roll);
        out.set(Math.cos(a) * r, -0.06 + v * 0.125, Math.sin(a) * r * 0.94);
      }),
      (_, i) => new THREE.Color(colors[Math.min(2, Math.floor(Math.floor(i / (nu + 1)) / 7))]),
    ),
    paint(new THREE.CylinderGeometry(0.066, 0.046, 0.12, 16, 1, true), c.dark),
  ]);
}

/* ---------------------------------------------------------------- gardien */

const padMats = new Map<string, THREE.MeshStandardMaterial>();
/** Face peinte des jambières et du bouclier. */
export function padFace(team: TeamSide): THREE.MeshStandardMaterial {
  const c = KIT[team];
  let m = padMats.get(team);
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
      teeth(h * 0.72, 110, team === 'home' ? c.main : c.dark);
      teeth(h * 0.86, 84, c.second);
      g.fillStyle = c.dark;
      g.fillRect(0, h * 0.965, w, h * 0.035);
      g.fillStyle = team === 'home' ? c.second : c.dark;
      g.fillRect(0, h * 0.115, w, 16);
      // Bords usés et coutures.
      const side = g.createLinearGradient(0, 0, w, 0);
      side.addColorStop(0, 'rgba(20,30,60,0.3)');
      side.addColorStop(0.12, 'rgba(20,30,60,0)');
      side.addColorStop(0.88, 'rgba(20,30,60,0)');
      side.addColorStop(1, 'rgba(20,30,60,0.3)');
      g.fillStyle = side;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(20,40,50,0.45)';
      g.setLineDash([9, 7]);
      g.lineWidth = 2.5;
      for (const x of [32, w - 32]) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, h);
        g.stroke();
      }
    });
    m = new THREE.MeshStandardMaterial({ map, roughness: 0.5 });
    padMats.set(team, m);
  }
  return m;
}

/** Une planche rembourrée : `thick` et `x` (décalage vers l'avant) selon la hauteur -0.5..0.5. */
function board(
  height: number,
  wide: (y: number) => number,
  thick: (y: number, s: number) => number,
  lean: (y: number) => number,
) {
  const g = shell(36, 46, (u, v, out) => {
    const a = u * Math.PI * 2;
    const y = -0.5 + v;
    const end = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y * 2), 14)), 0.5);
    const half = wide(y) / 2;
    const r = superR(a, 0.05, half, 4.5);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r * end;
    const front = x > 0 ? thick(y, z / half) : 0;
    out.set((x + front) * end + lean(y), y * height, z);
  });
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 - p.getZ(i) / 0.29, p.getY(i) / height + 0.5);
  return g;
}

let padGeo: THREE.BufferGeometry | null = null;
/** Jambière : cuisse, trois boudins au genou, tibia bombé, cassure sur le patin. +x = devant. */
export const pad = () =>
  (padGeo ??= board(
    0.7,
    (y) => 0.262 + 0.022 * smooth(-0.1, 0.25, y) - 0.02 * smooth(0.3, 0.5, y),
    (y, s) => {
      const knee = smooth(0.06, 0.1, y) * smooth(0.34, 0.3, y);
      const roll =
        knee * 0.02 * Math.pow(Math.abs(Math.sin(((y - 0.08) / 0.24) * Math.PI * 3)), 0.6);
      // Le bord extérieur est relevé pour garder le palet devant.
      const rim = 0.016 * smooth(0.62, 0.85, Math.abs(s)) * (1 - knee);
      return 0.02 + roll + rim + 0.014 * (1 - (y / 0.5) ** 2);
    },
    (y) =>
      0.03 * smooth(0.1, 0.5, y) * -1 + 0.075 * smooth(-0.28, -0.5, y) + 0.02 * (1 - 4 * y * y),
  ));

let blockerGeo: THREE.BufferGeometry | null = null;
/** Bouclier : une planche au bord supérieur recourbé vers l'avant. */
export const blockerBoard = () =>
  (blockerGeo ??= board(
    0.37,
    () => 0.205,
    (_, s) => 0.012 * smooth(0.6, 0.85, Math.abs(s)),
    (y) => 0.05 * smooth(0.2, 0.5, y) - 0.02,
  ));

const catcherGeos = new Map<string, THREE.BufferGeometry>();
/**
 * Mitaine ouverte vers l'avant (+x) : poche profonde, bourrelet, filet tressé entre le pouce et
 * les doigts, et la plaque de la manchette dessous.
 */
export function catcher(team: TeamSide): THREE.BufferGeometry {
  let g = catcherGeos.get(team);
  if (g) return g;
  const c = KIT[team];
  // Contour de la poche, comme une grosse goutte penchée. a = 0 vers le haut.
  const edge = (a: number) => {
    const r =
      0.135 + 0.03 * Math.exp(-((Math.atan2(Math.sin(a - 0.35), Math.cos(a - 0.35)) / 0.7) ** 2));
    return { y: Math.cos(a) * r + 0.02, z: Math.sin(a) * r };
  };
  const inNet = (a: number) => Math.abs(Math.atan2(Math.sin(a - 0.35), Math.cos(a - 0.35))) < 0.5;
  const parts: THREE.BufferGeometry[] = [];
  parts.push(
    paint(
      shell(40, 12, (u, v, out) => {
        const a = u * Math.PI * 2;
        const e = edge(a);
        const deep = -0.12 * Math.pow(1 - v ** 2.4, 0.7);
        out.set(deep, 0.02 * (1 - v) + e.y * v, e.z * v);
      }),
      (p) =>
        new THREE.Color(c.dark).lerp(new THREE.Color('#5a6072'), 0.35 * smooth(-0.02, -0.12, p.x)),
    ),
  );
  const ring = Array.from({ length: 28 }, (_, i) => {
    const e = edge((i / 28) * Math.PI * 2);
    return V(0.004, e.y, e.z);
  });
  parts.push(
    paint(
      tubeAlong(ring, 0.02, 64, 9, true),
      (p) =>
        new THREE.Color(
          inNet(Math.atan2(p.z, p.y - 0.02)) ? c.dark : team === 'home' ? c.second : LOOK.tape,
        ),
    ),
  );
  // Filet : tresses blanches en travers de la poche haute.
  for (let i = 0; i < 4; i++) {
    const a = 0.35 + (i - 1.5) * 0.24;
    const e = edge(a);
    parts.push(
      paint(
        tubeAlong(
          [V(0.012, e.y, e.z), V(-0.012, e.y * 0.75, e.z * 0.75), V(-0.05, e.y * 0.42, e.z * 0.42)],
          0.0052,
          8,
          5,
        ),
        LOOK.tape,
      ),
    );
  }
  for (const k of [0.62, 0.84])
    parts.push(
      paint(
        tubeAlong(
          Array.from({ length: 5 }, (_, i) => {
            const e = edge(0.35 + (i - 2) * 0.24);
            return V(-0.045 * (1 - k) * 2 - 0.004, e.y * k, e.z * k);
          }),
          0.0052,
          12,
          5,
        ),
        LOOK.tape,
      ),
    );
  // Doigts cousus au dos, puis la manchette.
  for (let i = 0; i < 4; i++)
    parts.push(
      paint(placed(ball(1, 10, 8), [-0.168, 0.02, -0.07 + i * 0.045], [0.04, 0.1, 0.022]), c.dark),
    );
  parts.push(
    paint(placed(box(0.05, 0.13, 0.17, 0.022, 3), [-0.075, -0.15, 0], 1, [0, 0, 0.22]), LOOK.tape),
  );
  catcherGeos.set(team, (g = weld(parts)));
  return g;
}

/* ---------------------------------------------------------------- crosse */

export const BLADE = 0.3;
let bladeGeo: THREE.BufferGeometry | null = null;
/** Palette courbée ; la partie rubanée est une peau à part, à la couleur du ruban. */
export function blade(): THREE.BufferGeometry {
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
export function tapeMat(color: string): THREE.MeshStandardMaterial {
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

export const stickMat = new THREE.MeshStandardMaterial({ color: '#e2b172', roughness: 0.45 });

/** Manche en bois, avec les bandes de l'équipe près du talon (y = 0.5 : le talon). */
const shafts = new Map<string, THREE.BufferGeometry>();
export function shaft(team: TeamSide): THREE.BufferGeometry {
  let g = shafts.get(team);
  if (!g) {
    const c = KIT[team];
    const piece = (a: number, b: number, color: string, fat = 1) =>
      paint(
        placed(new RoundedBoxGeometry(0.031 * fat, b - a, 0.024 * fat, 2, 0.007), [
          0,
          (a + b) / 2,
          0,
        ]),
        color,
      );
    g = weld([
      piece(-0.5, 0.5, '#d9a466'),
      piece(0.1, 0.3, c.main, 1.06),
      piece(0.3, 0.33, LOOK.tape, 1.06),
      piece(0.33, 0.4, team === 'home' ? c.second : c.dark, 1.06),
    ]);
    shafts.set(team, g);
  }
  return g;
}
export const knobGeo = new THREE.CylinderGeometry(0.023, 0.023, 1, 12);
export const paddleGeo = new RoundedBoxGeometry(0.085, 1, 0.034, 2, 0.01);
