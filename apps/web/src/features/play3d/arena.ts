import * as THREE from 'three';
import type { GoalSpec, Marking, SurfaceSpec } from '@hockey-strat/engine';
import { KIT, LOOK, canvasTex, dice, paint, placed, tubeAlong, weld } from './look';

/**
 * La patinoire : une petite salle du Sud, pas un stade. Charpente en bois comme la coque
 * d'un bateau retourné, grandes baies sur le pic Saint-Loup,
 * les pins parasols et l'étang, gradins en bancs, guirlandes de fanions,
 * bandes décorées à la main. Tout suit le contour de la surface, quelle que soit sa taille.
 */

/* ---------------------------------------------------------------- contour */

export interface RingPoint {
  x: number;
  z: number;
  /** Direction vers l'extérieur. */
  nx: number;
  nz: number;
}
export interface Ring {
  length: number;
  at(dist: number): RingPoint;
}

/** Contour de la patinoire agrandi de `grow` mètres, parcouru en mètres. */
export function ring(s: SurfaceSpec, grow: number): Ring {
  const r = Math.max(0.01, s.cornerRadius + grow);
  const L = s.length - 2 * s.cornerRadius;
  const W = s.width - 2 * s.cornerRadius;
  const q = (Math.PI / 2) * r;
  const c = s.cornerRadius;
  // Départ : coin bas gauche de la grande bande z = 0, puis on tourne.
  const legs = [
    { len: L, x: c, z: c, a: -Math.PI / 2, dx: 1, dz: 0 },
    { len: W, x: c + L, z: c, a: 0, dx: 0, dz: 1 },
    { len: L, x: c + L, z: c + W, a: Math.PI / 2, dx: -1, dz: 0 },
    { len: W, x: c, z: c + W, a: Math.PI, dx: 0, dz: -1 },
  ];
  const length = 2 * (L + W) + 4 * q;
  return {
    length,
    at(dist) {
      let d = ((dist % length) + length) % length;
      for (const g of legs) {
        if (d <= g.len) {
          const nx = Math.cos(g.a);
          const nz = Math.sin(g.a);
          return { x: g.x + g.dx * d + nx * r, z: g.z + g.dz * d + nz * r, nx, nz };
        }
        d -= g.len;
        if (d <= q) {
          const a = g.a + d / r;
          const nx = Math.cos(a);
          const nz = Math.sin(a);
          return { x: g.x + g.dx * g.len + nx * r, z: g.z + g.dz * g.len + nz * r, nx, nz };
        }
        d -= q;
      }
      return this.at(0);
    },
  };
}

/** Bande qui suit le contour : une suite de profils [écart, hauteur] reliés entre eux. */
function loft(
  s: SurfaceSpec,
  profile: readonly (readonly [number, number])[],
  uvPerMeter = 1,
  flip = false,
): THREE.BufferGeometry {
  const n = 180;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const base = ring(s, 0);
  profile.forEach(([grow, y], j) => {
    for (let i = 0; i <= n; i++) {
      const d = (i / n) * base.length;
      const p = base.at(d);
      pos.push(p.x + p.nx * grow, y, p.z + p.nz * grow);
      uv.push(d * uvPerMeter, j / (profile.length - 1));
    }
  });
  const w = n + 1;
  for (let j = 0; j < profile.length - 1; j++)
    for (let i = 0; i < n; i++) {
      const a = j * w + i;
      if (flip) idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
      else idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

const std = (o: THREE.MeshStandardMaterialParameters) =>
  new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o });

/* ---------------------------------------------------------------- glace */

const PX_PER_M = 40;

export function buildIce(s: SurfaceSpec): THREE.Mesh {
  const tex = canvasTex(Math.round(s.length * PX_PER_M), Math.round(s.width * PX_PER_M), (g) => {
    g.scale(PX_PER_M, PX_PER_M);
    g.fillStyle = '#eef8f8';
    g.fillRect(0, 0, s.length, s.width);
    const roll = dice(7);
    // Glace vivante : nuages bleutés très légers.
    for (let i = 0; i < 90; i++) {
      const x = roll() * s.length;
      const y = roll() * s.width;
      const r = 1.5 + roll() * 4;
      const k = g.createRadialGradient(x, y, 0, x, y, r);
      const tone = i % 2 ? '255,255,255' : '176,219,224';
      k.addColorStop(0, `rgba(${tone},0.28)`);
      k.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = k;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (const m of s.markings) drawMarking(g, m);
    drawCentre(g, s);
    // Traces de patins : longues courbes fines, par paires, et freinages poudrés.
    g.lineCap = 'round';
    for (let i = 0; i < 420; i++) {
      const x = roll() * s.length;
      const y = roll() * s.width;
      const a = roll() * Math.PI * 2;
      const len = 1.5 + roll() * 5;
      const bend = (roll() - 0.5) * 3;
      const white = i % 3 !== 0;
      g.strokeStyle = white ? 'rgba(255,255,255,0.75)' : 'rgba(96,158,170,0.3)';
      g.lineWidth = 0.018 + roll() * 0.02;
      for (const o of [0, 0.13]) {
        const ox = -Math.sin(a) * o;
        const oy = Math.cos(a) * o;
        g.beginPath();
        g.moveTo(x + ox, y + oy);
        g.quadraticCurveTo(
          x + ox + Math.cos(a) * len * 0.5 - Math.sin(a) * bend,
          y + oy + Math.sin(a) * len * 0.5 + Math.cos(a) * bend,
          x + ox + Math.cos(a) * len,
          y + oy + Math.sin(a) * len,
        );
        g.stroke();
      }
    }
  });
  const geo = new THREE.PlaneGeometry(s.length, s.width);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.22, metalness: 0 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(s.length / 2, 0, s.width / 2);
  mesh.receiveShadow = true;
  return mesh;
}

/** Tête de vipère de face (dessin original) : museau en triangle, zigzag, crocs. */
function drawViper(g: CanvasRenderingContext2D, r: number, main: string, detail: string) {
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
    g.fillStyle = LOOK.sun;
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

/** Emblème peint sous la glace, au centre. */
function drawCentre(g: CanvasRenderingContext2D, s: SurfaceSpec) {
  if (s.length < 40) return;
  g.save();
  g.translate(s.length / 2, s.width / 2);
  g.rotate(Math.PI / 2);
  g.globalAlpha = 0.85;
  drawViper(g, 2.4, LOOK.navySoft, LOOK.orange);
  g.restore();
}

function drawMarking(g: CanvasRenderingContext2D, m: Marking) {
  g.setLineDash([]);
  if (m.kind === 'line') {
    g.strokeStyle = m.color;
    g.lineWidth = m.width;
    if (m.dashed) g.setLineDash([0.5, 0.4]);
    g.beginPath();
    g.moveTo(m.from.x, m.from.y);
    g.lineTo(m.to.x, m.to.y);
    g.stroke();
    g.setLineDash([]);
    return;
  }
  g.beginPath();
  if (m.kind === 'arc') {
    g.moveTo(m.center.x, m.center.y);
    g.arc(m.center.x, m.center.y, m.r, m.start, m.end);
    g.closePath();
  } else g.arc(m.center.x, m.center.y, m.r, 0, Math.PI * 2);
  if (m.kind === 'dot') {
    g.fillStyle = m.color;
    g.fill();
    return;
  }
  if (m.fill) {
    g.fillStyle = m.fill;
    g.fill();
  }
  g.strokeStyle = m.color;
  g.lineWidth = m.width;
  g.stroke();
}

/* ---------------------------------------------------------------- bandes */

/** Dessins d'enfants peints sur les bandes, sur 16 m puis répétés. */
function boardTexture() {
  const t = canvasTex(2048, 128, (g, w, h) => {
    g.fillStyle = LOOK.tape;
    g.fillRect(0, 0, w, h);
    const u = h / 100;
    const icons: ((x: number) => void)[] = [
      // Pin parasol
      (x) => {
        g.strokeStyle = LOOK.woodDark;
        g.lineWidth = 6 * u;
        g.beginPath();
        g.moveTo(x, 74 * u);
        g.quadraticCurveTo(x + 5 * u, 55 * u, x, 36 * u);
        g.stroke();
        g.fillStyle = '#3f7d5c';
        for (const [o, y, rx] of [
          [-14, 36, 18],
          [15, 34, 19],
          [0, 26, 22],
        ] as const) {
          g.beginPath();
          g.ellipse(x + o * u, y * u, rx * u, 11 * u, 0, 0, 7);
          g.fill();
        }
      },
      // Crosses croisées et palet
      (x) => {
        g.lineCap = g.lineJoin = 'round';
        for (const k of [-1, 1]) {
          g.strokeStyle = k > 0 ? LOOK.navySoft : LOOK.orange;
          g.lineWidth = 7 * u;
          g.beginPath();
          g.moveTo(x - k * 26 * u, 18 * u);
          g.lineTo(x + k * 16 * u, 66 * u);
          g.lineTo(x + k * 32 * u, 67 * u);
          g.stroke();
        }
        g.fillStyle = LOOK.rubber;
        g.beginPath();
        g.ellipse(x, 72 * u, 11 * u, 5 * u, 0, 0, 7);
        g.fill();
      },
      // Chocolat chaud
      (x) => {
        g.fillStyle = KIT.away.main;
        g.beginPath();
        g.roundRect(x - 20 * u, 36 * u, 36 * u, 36 * u, 7 * u);
        g.fill();
        g.strokeStyle = KIT.away.main;
        g.lineWidth = 6 * u;
        g.beginPath();
        g.arc(x + 18 * u, 53 * u, 10 * u, -1.4, 1.4);
        g.stroke();
        g.strokeStyle = LOOK.silver;
        g.lineWidth = 4 * u;
        for (const o of [-12, -1, 9]) {
          g.beginPath();
          g.moveTo(x + o * u, 30 * u);
          g.bezierCurveTo(x + (o + 7) * u, 24 * u, x + (o - 6) * u, 20 * u, x + o * u, 13 * u);
          g.stroke();
        }
      },
      // La vipère du club
      (x) => {
        g.save();
        g.translate(x, 42 * u);
        drawViper(g, 32 * u, LOOK.navySoft, LOOK.orange);
        g.restore();
      },
      // Moufle
      (x) => {
        g.fillStyle = LOOK.navySoft;
        g.beginPath();
        g.roundRect(x - 15 * u, 16 * u, 30 * u, 44 * u, 14 * u);
        g.fill();
        g.beginPath();
        g.ellipse(x + 20 * u, 42 * u, 7 * u, 13 * u, 0.6, 0, 7);
        g.fill();
        g.fillStyle = LOOK.orange;
        g.fillRect(x - 17 * u, 58 * u, 34 * u, 12 * u);
      },
    ];
    for (let i = 0; i < 10; i++) icons[i % icons.length]!((i + 0.5) * (w / 10));
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export function buildBoards(s: SurfaceSpec): THREE.Group {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = shadow;
    g.add(m);
    return m;
  };
  add(
    loft(
      s,
      [
        [0, 0.2],
        [0, 1.02],
      ],
      1 / 16,
      true,
    ),
    std({ map: boardTexture(), roughness: 0.4 }),
  );
  add(
    loft(s, [
      [-0.015, 0],
      [-0.015, 0.21],
      [0.01, 0.215],
    ]),
    std({ color: LOOK.orange, roughness: 0.45 }),
  );
  // Main courante en bois.
  add(
    loft(s, [
      [-0.03, 1.0],
      [-0.03, 1.08],
      [0.2, 1.08],
      [0.2, 0],
    ]),
    std({ color: LOOK.wood, roughness: 0.6 }),
  );
  // Plexiglas : à peine visible, un liseré clair en haut, des montants fins.
  const glass = add(
    loft(s, [
      [0.08, 1.08],
      [0.08, 2.5],
    ]),
    new THREE.MeshBasicMaterial({
      color: '#d8fbff',
      transparent: true,
      opacity: 0.07,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    false,
  );
  glass.renderOrder = 2;
  add(
    loft(s, [
      [0.07, 2.49],
      [0.07, 2.525],
    ]),
    std({ color: '#e8ffff', roughness: 0.3 }),
    false,
  );
  const path = ring(s, 0.08);
  const n = Math.round(path.length / 2.4);
  const posts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.03, 1.44, 0.03),
    std({ color: LOOK.steel, roughness: 0.4 }),
    n,
  );
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const p = path.at((i / n) * path.length);
    posts.setMatrixAt(i, m.makeTranslation(p.x, 1.8, p.z));
  }
  g.add(posts);
  return g;
}

/* ---------------------------------------------------------------- gradins */

export const ROWS = 6;
export const ROW_DEPTH = 0.95;
export const FIRST_ROW = 1.9;
export const rowHeight = (i: number) => 0.55 + i * 0.52;

export function buildStands(s: SurfaceSpec): THREE.Group {
  const g = new THREE.Group();
  const steps: [number, number][] = [
    [0.2, 0.02],
    [FIRST_ROW - 0.45, 0.02],
  ];
  for (let i = 0; i < ROWS; i++) {
    const x = FIRST_ROW - 0.45 + i * ROW_DEPTH;
    steps.push([x, rowHeight(i) - 0.38], [x + ROW_DEPTH, rowHeight(i) - 0.38]);
  }
  const stairs = new THREE.Mesh(loft(s, steps), std({ color: LOOK.navy, roughness: 0.9 }));
  g.add(stairs);
  // Bancs en bois clair.
  const wood = std({ color: LOOK.wood, roughness: 0.7 });
  for (let i = 0; i < ROWS; i++) {
    const x = FIRST_ROW - 0.12 + i * ROW_DEPTH;
    const y = rowHeight(i);
    g.add(
      new THREE.Mesh(
        loft(s, [
          [x, y - 0.09],
          [x, y],
          [x + 0.36, y],
          [x + 0.36, y - 0.09],
        ]),
        wood,
      ),
    );
  }
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(s.length + 60, s.width + 60),
    std({ color: LOOK.navy, roughness: 1 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(s.length / 2, -0.03, s.width / 2);
  g.add(floor);
  return g;
}

/* ---------------------------------------------------------------- salle */

const WALL = FIRST_ROW + ROWS * ROW_DEPTH + 0.6;
const WALL_LOW = rowHeight(ROWS - 1) - 0.4;
const WALL_TOP = WALL_LOW + 4.2;

/** Murs en lames de bois, percés de baies : dehors, le Sud au soleil couchant. */
function wallTexture() {
  const t = canvasTex(2048, 512, (g, w, h) => {
    const roll = dice(23);
    const sky = g.createLinearGradient(0, 0, 0, h * 0.8);
    sky.addColorStop(0, '#1b2c6e');
    sky.addColorStop(0.4, '#8a5a8c');
    sky.addColorStop(0.72, '#ff9a5c');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    // Soleil bas, pic Saint-Loup (pente douce d'un côté, falaise de l'autre), garrigue, étang.
    const hill = (color: string, pts: readonly (readonly [number, number])[]) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, h);
      for (const [x, y] of pts) g.lineTo(x, y);
      g.lineTo(w, h);
      g.fill();
    };
    for (const x of [360, 1430]) {
      g.fillStyle = '#fff1b8';
      g.beginPath();
      g.arc(x, 236, 40, 0, 7);
      g.fill();
    }
    hill('#5b4a86', [
      [0, 285],
      [300, 262],
      [560, 270],
      [760, 190],
      [870, 118],
      [905, 112],
      [935, 205],
      [1010, 240],
      [1100, 205],
      [1180, 160],
      [1205, 166],
      [1235, 250],
      [1500, 280],
      [1800, 258],
      [w, 285],
    ]);
    hill('#2c3570', [
      [0, 312],
      [200, 296],
      [480, 314],
      [800, 292],
      [1200, 312],
      [1600, 294],
      [w, 312],
    ]);
    g.fillStyle = '#f0a37e';
    g.fillRect(0, 328, w, 40);
    g.fillStyle = 'rgba(255,241,184,0.7)';
    for (let i = 0; i < 40; i++) g.fillRect(roll() * w, 330 + roll() * 22, 20 + roll() * 40, 2);
    // Pins parasols, et quelques flamants roses les pieds dans l'eau.
    for (let i = 0; i < 9; i++) {
      const x = 70 + i * 228 + roll() * 70;
      const k = 0.85 + roll() * 0.4;
      g.strokeStyle = '#141b3a';
      g.lineWidth = 7 * k;
      g.beginPath();
      g.moveTo(x, 365);
      g.quadraticCurveTo(x + 14 * k, 290, x + 4, 365 - 130 * k);
      g.stroke();
      g.fillStyle = '#16224f';
      for (const [o, y, rx] of [
        [-34, 124, 36],
        [38, 126, 38],
        [2, 142, 48],
      ] as const) {
        g.beginPath();
        g.ellipse(x + o * k, 365 - y * k, rx * k, 17 * k, 0, 0, 7);
        g.fill();
      }
    }
    g.lineWidth = 2.5;
    for (let i = 0; i < 12; i++) {
      const x = roll() * w;
      g.strokeStyle = g.fillStyle = '#ffd9cf';
      g.beginPath();
      g.ellipse(x, 326, 11, 6, -0.2, 0, 7);
      g.fill();
      g.beginPath();
      g.moveTo(x + 9, 324);
      g.bezierCurveTo(x + 22, 316, x + 8, 306, x + 18, 302);
      g.moveTo(x, 331);
      g.lineTo(x, 350);
      g.stroke();
    }
    // Lames de bois autour des baies.
    const plank = (x: number, y: number, pw: number, ph: number) => {
      for (let i = 0; i < pw; i += 16) {
        const k = 0.86 + roll() * 0.2;
        g.fillStyle = `rgb(${Math.round(190 * k)},${Math.round(133 * k)},${Math.round(78 * k)})`;
        g.fillRect(x + i, y, Math.min(16, pw - i), ph);
        g.fillStyle = 'rgba(60,30,10,0.35)';
        g.fillRect(x + i, y, 1.5, ph);
      }
    };
    plank(0, 0, w, 60);
    plank(0, 360, w, h - 360);
    for (let i = 0; i < 8; i++) plank(i * 256, 0, 48, h);
    g.fillStyle = LOOK.tape;
    for (let i = 0; i < 8; i++) {
      const x = i * 256 + 48;
      g.fillRect(x, 56, 208, 8);
      g.fillRect(x, 354, 208, 10);
      for (const o of [0, 100, 200]) g.fillRect(x + o, 56, 8, 304);
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Point de la voûte au-dessus du contour : k = 0 au mur, 1 au faîtage. */
function vault(s: SurfaceSpec, p: RingPoint, k: number, out = new THREE.Vector3()) {
  const half = s.width / 2;
  const x0 = p.x + p.nx * WALL;
  const z0 = p.z + p.nz * WALL;
  const cx = Math.max(half, Math.min(s.length - half, x0));
  const rise = Math.sin((k * Math.PI) / 2);
  return out.set(x0 + (cx - x0) * k, WALL_TOP + rise * 5.4, z0 + (half - z0) * k);
}

export function buildHall(s: SurfaceSpec): THREE.Group {
  const g = new THREE.Group();
  const path = ring(s, 0);
  const repeat = Math.max(2, Math.round(path.length / 32));
  g.add(
    new THREE.Mesh(
      loft(
        s,
        [
          [WALL, WALL_LOW - 1],
          [WALL, WALL_TOP],
        ],
        repeat / path.length,
        true,
      ),
      new THREE.MeshBasicMaterial({ map: wallTexture(), side: THREE.DoubleSide }),
    ),
  );
  // Voûte en planches teintées, comme une coque de bateau retournée.
  const n = 96;
  const rows = 10;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const v = new THREE.Vector3();
  const lo = new THREE.Color('#1c2c66');
  const hi = new THREE.Color('#0a1230');
  const tone = new THREE.Color();
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= n; i++) {
      vault(s, path.at((i / n) * path.length), j / rows, v);
      pos.push(v.x, v.y, v.z);
      tone.lerpColors(lo, hi, j / rows);
      col.push(tone.r, tone.g, tone.b);
      if (i < n && j < rows) {
        const a = j * (n + 1) + i;
        idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
      }
    }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hull.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  hull.setIndex(idx);
  g.add(
    new THREE.Mesh(
      hull,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    ),
  );

  // Arcs en bois, lisses de la coque et lampes boules.
  const ribs: THREE.BufferGeometry[] = [];
  const count = Math.round(path.length / 5.6);
  const bulbs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const p = path.at(((i + 0.5) / count) * path.length);
    const pts = Array.from({ length: 9 }, (_, k) => {
      const q = vault(s, p, k / 8);
      q.y -= 0.12;
      return q;
    });
    ribs.push(paint(tubeAlong(pts, 0.17, 14, 6), i % 2 ? '#c98f4f' : LOOK.wood));
    const q = vault(s, p, 0.42);
    bulbs.push(
      paint(placed(new THREE.SphereGeometry(0.34, 12, 8), [q.x, q.y - 1.5, q.z]), '#fff3cf'),
    );
    bulbs.push(
      paint(
        placed(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 4), [q.x, q.y - 0.7, q.z]),
        LOOK.rubber,
      ),
    );
  }
  for (const k of [0.25, 0.55, 0.85]) {
    const pts = Array.from({ length: 60 }, (_, i) => vault(s, path.at((i / 60) * path.length), k));
    ribs.push(paint(tubeAlong(pts, 0.08, 120, 5, true), LOOK.woodDark));
  }
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  g.add(new THREE.Mesh(weld(ribs), new THREE.MeshLambertMaterial({ vertexColors: true })));
  g.add(new THREE.Mesh(weld(bulbs), glow));
  g.add(buildBunting(s));
  return g;
}

/** Guirlandes de fanions tendues au-dessus des gradins. */
function buildBunting(s: SurfaceSpec): THREE.Group {
  const g = new THREE.Group();
  const path = ring(s, FIRST_ROW + ROW_DEPTH * (ROWS - 1));
  const swags = Math.round(path.length / 7);
  const per = 9;
  const tri = new THREE.Shape([
    new THREE.Vector2(-0.24, 0),
    new THREE.Vector2(0.24, 0),
    new THREE.Vector2(0, -0.52),
  ]);
  const flags = new THREE.InstancedMesh(
    new THREE.ShapeGeometry(tri),
    std({ roughness: 0.9 }),
    swags * per,
  );
  const colors = [LOOK.tape, LOOK.orange, LOOK.navySoft].map((c) => new THREE.Color(c));
  const o = new THREE.Object3D();
  const line: THREE.Vector3[] = [];
  for (let i = 0; i < swags * per; i++) {
    const k = (i % per) / per;
    const p = path.at((i / (swags * per)) * path.length);
    const y = WALL_TOP - 0.7 - Math.sin((k + 0.5 / per) * Math.PI) * 0.7;
    o.position.set(p.x, y, p.z);
    o.rotation.y = Math.atan2(-p.nx, -p.nz);
    o.updateMatrix();
    flags.setMatrixAt(i, o.matrix);
    flags.setColorAt(i, colors[i % colors.length]!);
    line.push(new THREE.Vector3(p.x, y, p.z));
  }
  const rope = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(line),
    new THREE.LineBasicMaterial({ color: LOOK.tape }),
  );
  g.add(flags, rope);
  return g;
}

/* ---------------------------------------------------------------- cage */

function netTexture() {
  const t = canvasTex(64, 64, (g) => {
    g.clearRect(0, 0, 64, 64);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(0, 32);
    g.lineTo(32, 0);
    g.lineTo(64, 32);
    g.lineTo(32, 64);
    g.closePath();
    g.stroke();
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Cage : poteaux rouges, armature arrondie, vrai filet losangé et lampe de but au-dessus. */
export function buildGoal(goal: GoalSpec): { group: THREE.Group; lamp: THREE.MeshBasicMaterial } {
  const g = new THREE.Group();
  const H = 1.22;
  const half = goal.mouthWidth / 2;
  const d = Math.abs(goal.depth);
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const tube = (pts: THREE.Vector3[], r: number, color: string) => {
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1]!, pts[i]!));
    const parts = path.curves.map((c) => paint(new THREE.TubeGeometry(c, 1, r, 10), color));
    for (const p of pts)
      parts.push(paint(placed(new THREE.SphereGeometry(r, 10, 8), [p.x, p.y, p.z]), color));
    return weld(parts);
  };
  const back = [v(0.05, 0, half), v(d, 0, half * 0.92), v(d, 0, -half * 0.92), v(0.05, 0, -half)];
  const frame = weld([
    tube([v(0, 0, -half), v(0, H, -half), v(0, H, half), v(0, 0, half)], 0.042, KIT.away.main),
    tube(
      back.map((p) => p.setY(0.05)),
      0.035,
      LOOK.tape,
    ),
    tube(
      [v(0, H, -half), v(d * 0.5, H, -half * 0.9), v(d * 0.5, H, half * 0.9), v(0, H, half)],
      0.026,
      LOOK.tape,
    ),
  ]);
  const metal = new THREE.Mesh(
    frame,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }),
  );
  metal.castShadow = true;
  g.add(metal);

  const quads: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [
    [
      v(d, 0.05, -half * 0.92),
      v(d, 0.05, half * 0.92),
      v(d * 0.5, H, half * 0.9),
      v(d * 0.5, H, -half * 0.9),
    ],
    [v(0, H, -half), v(d * 0.5, H, -half * 0.9), v(d * 0.5, H, half * 0.9), v(0, H, half)],
    [v(0, 0.05, -half), v(d, 0.05, -half * 0.92), v(d * 0.5, H, -half * 0.9), v(0, H, -half)],
    [v(0, 0.05, half), v(d, 0.05, half * 0.92), v(d * 0.5, H, half * 0.9), v(0, H, half)],
  ];
  const pos: number[] = [];
  const uv: number[] = [];
  for (const [a, b, c, e] of quads) {
    const w = a.distanceTo(b) * 7;
    const h = a.distanceTo(e) * 7;
    for (const [p, x, y] of [
      [a, 0, 0],
      [b, w, 0],
      [c, w, h],
      [a, 0, 0],
      [c, w, h],
      [e, 0, h],
    ] as const) {
      pos.push(p.x, p.y, p.z);
      uv.push(x, y);
    }
  }
  const net = new THREE.BufferGeometry();
  net.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  net.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(
    net,
    new THREE.MeshBasicMaterial({
      map: netTexture(),
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  g.add(mesh);
  const lamp = new THREE.MeshBasicMaterial({ color: '#7a1712' });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), lamp);
  bulb.position.set(d + 2.6, 2.75, 0);
  g.add(bulb);
  g.position.set(goal.center.x, 0, goal.center.y);
  if (goal.depth < 0) g.rotation.y = Math.PI;
  return { group: g, lamp };
}
