import * as THREE from 'three';
import type { SurfaceSpec } from '@hockey-strat/engine';
import { FIRST_ROW, ROWS, ROW_DEPTH, ring, rowHeight } from './arena';
import { KIT, LOOK, canvasTex, dice, paint, placed, weld } from './look';

/**
 * Le public : des parents, des grands-parents et des copains en doudoune, bonnet à pompon et
 * écharpe. Chacun bouge à son rythme ; sur un but, tout le monde se lève les bras en l'air.
 * Des centaines de personnes en quelques dessins seulement (instances), animées par la carte
 * graphique pour rester fluide sur un téléphone.
 */

const SEAT = 0.62;
/** Taux de remplissage : quelques places vides, comme un samedi matin. */
const FILL = 0.8;

/** Attribut `arm` : hauteur de l'épaule si le sommet appartient à un bras, 0 sinon. */
function withArm(g: THREE.BufferGeometry, shoulder: number) {
  const n = g.getAttribute('position').count;
  g.setAttribute('arm', new THREE.BufferAttribute(new Float32Array(n).fill(shoulder), 1));
  return g;
}

const SHOULDER = 0.47;
/** Tout est assis, face à +z, le banc à y = 0. Peint en blanc : la couleur vient de l'instance. */
function figure() {
  const w = '#ffffff';
  const coat = [
    withArm(
      paint(placed(new THREE.SphereGeometry(1, 10, 8), [0, 0.27, 0], [0.225, 0.32, 0.175]), w),
      0,
    ),
    withArm(
      paint(
        placed(new THREE.SphereGeometry(1, 8, 6), [0, 0.06, 0.16], [0.2, 0.1, 0.23]),
        '#8f979b',
      ),
      0,
    ),
  ];
  for (const s of [-1, 1])
    coat.push(
      withArm(
        paint(
          placed(new THREE.CapsuleGeometry(0.068, 0.24, 2, 7), [s * 0.235, 0.31, 0.05], 1, [
            -0.35,
            0,
            s * 0.12,
          ]),
          '#e4e8ea',
        ),
        SHOULDER,
      ),
    );
  const skin = [
    withArm(
      paint(placed(new THREE.SphereGeometry(1, 10, 8), [0, 0.71, 0], [0.125, 0.145, 0.125]), w),
      0,
    ),
  ];
  for (const s of [-1, 1]) {
    skin.push(
      withArm(
        paint(placed(new THREE.SphereGeometry(0.018, 5, 4), [s * 0.045, 0.715, 0.118]), '#1d1512'),
        0,
      ),
    );
    skin.push(
      withArm(
        paint(placed(new THREE.SphereGeometry(0.062, 6, 5), [s * 0.25, 0.15, 0.12]), w),
        SHOULDER,
      ),
    );
  }
  skin.push(
    withArm(
      paint(
        placed(new THREE.SphereGeometry(1, 6, 4), [0, 0.655, 0.115], [0.035, 0.012, 0.012]),
        '#7a2a26',
      ),
      0,
    ),
  );
  const wool = [
    withArm(
      paint(
        placed(
          new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.5),
          [0, 0.755, -0.01],
          [0.145, 0.16, 0.145],
        ),
        w,
      ),
      0,
    ),
    withArm(
      paint(
        placed(new THREE.TorusGeometry(0.138, 0.028, 5, 12), [0, 0.765, -0.005], 1, [
          Math.PI / 2,
          0,
          0,
        ]),
        '#cfd4d6',
      ),
      0,
    ),
    withArm(paint(placed(new THREE.SphereGeometry(0.058, 6, 5), [0, 0.95, -0.01]), '#ffffff'), 0),
    withArm(
      paint(
        placed(
          new THREE.TorusGeometry(0.115, 0.05, 5, 12),
          [0, 0.565, 0.005],
          [1, 1, 1],
          [Math.PI / 2, 0, 0],
        ),
        '#e8ecee',
      ),
      0,
    ),
    withArm(
      paint(
        placed(new THREE.BoxGeometry(0.075, 0.2, 0.03), [0.06, 0.44, 0.165], 1, [-0.12, 0, 0]),
        '#e8ecee',
      ),
      0,
    ),
  ];
  return { coat: weld(coat), skin: weld(skin), wool: weld(wool) };
}

export interface FanClock {
  uTime: { value: number };
  uCheer: { value: number };
}

/** Balancement, sauts et bras levés, calculés pour chaque sommet. */
function lively(m: THREE.Material, clock: FanClock, key: string) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, clock);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float arm;
attribute float mood;
uniform float uTime;
uniform float uCheer;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float beat = uTime * (1.6 + mood * 1.4) + mood * 40.0;
// Une ola lente fait le tour des gradins ; les plus agités lèvent parfois les bras.
float wave = pow(max(0.0, sin(uTime * 0.55 - mood * 6.2832)), 26.0) * step(0.55, fract(mood * 7.3));
float joy = clamp(uCheer + wave, 0.0, 1.0);
if (arm > 0.0) {
  float a = joy * (2.55 + 0.35 * sin(beat * 5.0));
  vec2 q = transformed.yz - vec2(arm, 0.0);
  transformed.y = arm + q.x * cos(a) + q.y * sin(a);
  transformed.z = q.y * cos(a) - q.x * sin(a);
}
transformed.x += sin(beat) * 0.022 * (transformed.y + 0.1);
transformed.y += abs(sin(beat * 3.2)) * 0.2 * uCheer + joy * 0.12 + sin(beat * 1.3) * 0.006;`,
      );
  };
  m.customProgramCacheKey = () => `fan-${key}`;
  return m;
}

const COATS = [
  LOOK.tape,
  LOOK.navy,
  LOOK.navySoft,
  LOOK.silver,
  '#2b2d35',
  '#e9e2d0',
  '#54698f',
  '#8a5a34',
  '#3f6b57',
  '#d8a54a',
  '#7b8aa6',
  '#a34a35',
];
/** Bonnets et écharpes : surtout aux couleurs du club. */
const CLUB = LOOK.navySoft;
const WOOLS = [CLUB, LOOK.orange, CLUB, LOOK.orange, LOOK.tape, LOOK.tape, KIT.away.main];
const SKINS = ['#ffd9bd', '#f3bf98', '#e0a980', '#b87a4e', '#7c4c30'];

/** Pancartes en carton tenues par quelques supporters. */
function signTexture() {
  return canvasTex(512, 128, (g) => {
    const card = (i: number, bg: string, draw: () => void) => {
      g.save();
      g.translate(i * 128, 0);
      g.fillStyle = bg;
      g.fillRect(0, 0, 128, 128);
      g.translate(64, 66);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      draw();
      g.restore();
    };
    const word = (t: string, color: string) => () => {
      g.fillStyle = color;
      g.font = '900 46px "Arial Black", system-ui, sans-serif';
      g.rotate(-0.06);
      g.fillText(t, 0, 0, 116);
    };
    card(0, LOOK.tape, word('ALLEZ', CLUB));
    card(1, LOOK.tape, () => {
      g.fillStyle = LOOK.orange;
      g.beginPath();
      g.moveTo(0, 40);
      g.bezierCurveTo(-72, -8, -34, -56, 0, -20);
      g.bezierCurveTo(34, -56, 72, -8, 0, 40);
      g.fill();
    });
    card(2, LOOK.tape, () => {
      g.fillStyle = LOOK.orange;
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 23 : 54;
        g.lineTo(Math.sin((i * Math.PI) / 5) * r, -Math.cos((i * Math.PI) / 5) * r);
      }
      g.fill();
    });
    card(3, LOOK.orange, word('GO !', LOOK.tape));
  });
}

export class Crowd {
  readonly group = new THREE.Group();
  readonly clock: FanClock = { uTime: { value: 0 }, uCheer: { value: 0 } };

  constructor(s: SurfaceSpec) {
    const { coat, skin, wool } = figure();
    const roll = dice(2026);
    const pick = <T>(l: readonly T[]) => l[Math.floor(roll() * l.length)]!;
    interface Seat {
      m: THREE.Matrix4;
      mood: number;
      coat: string;
      skin: string;
      wool: string;
      side: number;
    }
    const seats: Seat[] = [];
    const signs: { m: THREE.Matrix4; kind: number }[] = [];
    const o = new THREE.Object3D();
    for (let r = 0; r < ROWS; r++) {
      const path = ring(s, FIRST_ROW + r * ROW_DEPTH);
      const n = Math.floor(path.length / SEAT);
      for (let i = 0; i < n; i++) {
        // Allées entre les blocs.
        const d = (i + (r % 2) * 0.5) * SEAT;
        if (d % 13 < 1.1 || roll() > FILL) continue;
        const p = path.at(d + (roll() - 0.5) * 0.14);
        const child = roll() < 0.24;
        const k = child ? 0.74 + roll() * 0.08 : 0.94 + roll() * 0.14;
        o.position.set(p.x + p.nx * 0.05, rowHeight(r), p.z + p.nz * 0.05);
        o.rotation.y = Math.atan2(-p.nx, -p.nz) + (roll() - 0.5) * 0.4;
        o.scale.set(k * (0.94 + roll() * 0.14), k, k);
        o.updateMatrix();
        const side = Math.abs(p.nx) > Math.abs(p.nz) ? (p.nx > 0 ? 0 : 1) : p.nz > 0 ? 2 : 3;
        seats.push({
          m: o.matrix.clone(),
          mood: d / path.length,
          coat: pick(COATS),
          skin: pick(SKINS),
          wool: pick(WOOLS),
          side,
        });
        if (roll() < 0.028 && r < ROWS - 1) {
          o.position.y += 1.12 * k;
          o.position.x -= p.nx * 0.2;
          o.position.z -= p.nz * 0.2;
          o.rotation.z = (roll() - 0.5) * 0.24;
          o.scale.setScalar(0.72);
          o.updateMatrix();
          signs.push({ m: o.matrix.clone(), kind: Math.floor(roll() * 4) });
          o.rotation.z = 0;
        }
      }
    }
    // Un groupe par côté : ce qui est derrière la caméra n'est pas dessiné.
    const mats = {
      coat: lively(new THREE.MeshLambertMaterial({ vertexColors: true }), this.clock, 'coat'),
      skin: lively(new THREE.MeshLambertMaterial({ vertexColors: true }), this.clock, 'skin'),
      wool: lively(new THREE.MeshLambertMaterial({ vertexColors: true }), this.clock, 'wool'),
    };
    const color = new THREE.Color();
    for (let side = 0; side < 4; side++) {
      const list = seats.filter((x) => x.side === side);
      if (!list.length) continue;
      const mood = new THREE.InstancedBufferAttribute(
        Float32Array.from(list, (x) => x.mood),
        1,
      );
      for (const [part, base] of [
        ['coat', coat],
        ['skin', skin],
        ['wool', wool],
      ] as const) {
        const g = base.clone();
        g.setAttribute('mood', mood);
        const mesh = new THREE.InstancedMesh(g, mats[part], list.length);
        list.forEach((x, i) => {
          mesh.setMatrixAt(i, x.m);
          mesh.setColorAt(i, color.set(x[part]));
        });
        mesh.computeBoundingSphere();
        mesh.boundingSphere!.radius += 1;
        this.group.add(mesh);
      }
    }
    const signMat = new THREE.MeshLambertMaterial({ map: signTexture(), side: THREE.DoubleSide });
    for (let k = 0; k < 4; k++) {
      const list = signs.filter((x) => x.kind === k);
      if (!list.length) continue;
      const g = new THREE.PlaneGeometry(1, 0.8);
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + k) / 4);
      const mesh = new THREE.InstancedMesh(g, signMat, list.length);
      list.forEach((x, i) => mesh.setMatrixAt(i, x.m));
      this.group.add(mesh);
    }
  }

  update(dt: number, goal: boolean) {
    this.clock.uTime.value += dt;
    const c = this.clock.uCheer;
    c.value += ((goal ? 1 : 0) - c.value) * (1 - Math.exp(-dt * (goal ? 7 : 1.2)));
  }
}
