import * as THREE from 'three';
import type { GoalSpec, Marking, SurfaceSpec } from '@hockey-strat/engine';
import { LOOK, canvasTex, dice, paint, placed, weld } from './look';
import { IceMirror } from './ice';
import toit from './assets/toit.webp';
import tour0 from './assets/tour0.webp';
import tour1 from './assets/tour1.webp';

/**
 * La patinoire : glace, bandes et cage en vraie 3D, la salle autour en images calculées.
 * Tout suit le contour de la surface, quelle que soit sa taille.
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

const PX_PER_M = 64;

export function buildIce(s: SurfaceSpec): IceMirror {
  const tex = canvasTex(Math.round(s.length * PX_PER_M), Math.round(s.width * PX_PER_M), (g) => {
    g.scale(PX_PER_M, PX_PER_M);
    g.fillStyle = '#f3f8fb';
    g.fillRect(0, 0, s.length, s.width);
    const roll = dice(7);
    // Glace vivante : nuages bleutés très légers.
    for (let i = 0; i < 90; i++) {
      const x = roll() * s.length;
      const y = roll() * s.width;
      const r = 1.5 + roll() * 4;
      const k = g.createRadialGradient(x, y, 0, x, y, r);
      const tone = i % 2 ? '255,255,255' : '188,212,232';
      k.addColorStop(0, `rgba(${tone},0.28)`);
      k.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = k;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (const m of s.markings) drawMarking(g, m);
    // Traces de patins : longues courbes fines, par paires, et freinages poudrés.
    g.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const x = roll() * s.length;
      const y = roll() * s.width;
      const a = roll() * Math.PI * 2;
      const len = 1.5 + roll() * 5;
      const bend = (roll() - 0.5) * 3;
      const white = i % 3 !== 0;
      g.strokeStyle = white ? 'rgba(255,255,255,0.4)' : 'rgba(120,150,170,0.16)';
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
  const mesh = new IceMirror(s.length, s.width, tex);
  mesh.position.set(s.length / 2, 0, s.width / 2);
  return mesh;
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

/** Panneaux de bande : joints tous les 2,4 m, traces de palets et de coups de crosse. */
function panels() {
  const t = canvasTex(2048, 256, (g, w, h) => {
    g.fillStyle = '#eef0f1';
    g.fillRect(0, 0, w, h);
    const roll = dice(17);
    const shade = g.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, 'rgba(40,60,90,0)');
    shade.addColorStop(1, 'rgba(40,60,90,0.2)');
    g.fillStyle = shade;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 170; i++) {
      const x = roll() * w;
      const y = h * (0.25 + 0.75 * Math.sqrt(roll()));
      g.strokeStyle = `rgba(25,28,36,${0.05 + roll() * 0.22})`;
      g.lineWidth = 1 + roll() * 3;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(
        x + 20,
        y + 8 * (roll() - 0.5),
        x + 14 + roll() * 60,
        y + 16 * (roll() - 0.5),
      );
      g.stroke();
    }
    for (let i = 0; i < 4; i++) {
      g.fillStyle = 'rgba(20,26,40,0.55)';
      g.fillRect((i * w) / 4, 0, 3, h);
      g.fillStyle = 'rgba(255,255,255,0.7)';
      g.fillRect((i * w) / 4 + 3, 0, 2, h);
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(1 / 9.6, 1);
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
    loft(s, [
      [0, 0.2],
      [0, 1.02],
    ]),
    std({ map: panels(), roughness: 0.32 }),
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

/* ---------------------------------------------------------------- salle */

/**
 * La salle (gradins, public, charpente en bois, soir sur la garrigue) est modélisée et éclairée
 * dans Blender, puis photographiée tout le long du contour (tools/patinoire/). Ici, ces images
 * habillent une coque simple : le relief et la lumière sont dans l'image, le téléphone n'a
 * presque rien à calculer.
 */
const HULL: readonly (readonly [number, number])[] = [
  [1.45, 0],
  [1.45, 1.75],
  [2.1, 2.35],
  [6.85, 5.1],
  [7, 6],
  [8.5, 8.9],
];
const WALL = 8.5;
const WALL_TOP = 8.4;
/** Voûte haute : la caméra peut monter à 14 m au-dessus de la glace sans rien toucher. */
const RISE = 11.5;
const LAMP_H = 10.2;

const loader = new THREE.TextureLoader();
function photo(url: string) {
  const t = loader.load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Images déjà éclairées : montrées telles quelles, sans lumière ni courbe « film ». */
const baked = (map: THREE.Texture) =>
  new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, toneMapped: false, fog: false });

/** Point de la voûte au-dessus du contour : k = 0 au mur, 1 au faîtage. */
function vault(s: SurfaceSpec, p: RingPoint, k: number, out = new THREE.Vector3()) {
  const half = s.width / 2;
  const x0 = p.x + p.nx * WALL;
  const z0 = p.z + p.nz * WALL;
  const cx = Math.max(half, Math.min(s.length - half, x0));
  const rise = Math.sin((k * Math.PI) / 2);
  return out.set(x0 + (cx - x0) * k, WALL_TOP + rise * RISE, z0 + (half - z0) * k);
}

/** Longueur du contour photographié (patinoire de 60 × 30 m), en deux images. */
const PHOTO = 165.407;
/**
 * Moitié du tour de la salle ; u suit le contour, v la longueur du profil. Sur une surface plus
 * petite on montre un bout plus court des images : le public garde sa taille.
 */
function hullHalf(s: SurfaceSpec, half: 0 | 1): THREE.BufferGeometry {
  const n = 120;
  const base = ring(s, 0);
  const from = (half * PHOTO) / 2;
  const share = Math.min(1, Math.max(0, (base.length - from) / (PHOTO / 2)));
  const lens = [0];
  for (let j = 1; j < HULL.length; j++) {
    const [a, b] = [HULL[j - 1]!, HULL[j]!];
    lens.push(lens[j - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = lens[lens.length - 1]!;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  HULL.forEach(([grow, y], j) => {
    for (let i = 0; i <= n; i++) {
      const p = base.at(Math.min(base.length - 1e-4, from + (i / n) * share * (PHOTO / 2)));
      pos.push(p.x + p.nx * grow, y, p.z + p.nz * grow);
      uv.push((i / n) * share, lens[j]! / total);
      if (i < n && j < HULL.length - 1) {
        const a = j * (n + 1) + i;
        idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export class Hall {
  readonly group = new THREE.Group();
  /** Les images sont arrivées : on peut calculer les reflets de la salle. */
  readonly ready: Promise<unknown>;
  private cheer = { value: 0 };
  private time = { value: 0 };

  constructor(private s: SurfaceSpec) {
    const mats = [tour0, tour1].map((url) => {
      const m = baked(photo(url));
      // But : le public se lève et saute, chaque rang à son rythme.
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uCheer = this.cheer;
        sh.uniforms.uTime = this.time;
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uCheer, uTime;')
          .replace(
            '#include <map_fragment>',
            `vec2 crowdUv = vMapUv;
float inCrowd = smoothstep(0.2, 0.24, crowdUv.y) * (1.0 - smoothstep(0.62, 0.68, crowdUv.y));
float who = crowdUv.x * 150.0;
float hop = sin(uTime * 9.0 + who * 2.1 + sin(who * 0.73 + crowdUv.y * 60.0) * 3.0);
crowdUv.y -= inCrowd * uCheer * 0.011 * hop * hop;
crowdUv.x += inCrowd * uCheer * 0.0006 * sin(uTime * 7.0 + who * 1.3 + crowdUv.y * 90.0);
diffuseColor *= texture2D(map, crowdUv);`,
          );
      };
      return m;
    });
    const roofMap = photo(toit);
    // Le plafond reste dans la pénombre : la lumière est sur la glace.
    const roof = baked(roofMap);
    roof.color.set('#8d8a92');
    this.group.add(
      new THREE.Mesh(hullHalf(s, 0), mats[0]),
      new THREE.Mesh(hullHalf(s, 1), mats[1]),
      new THREE.Mesh(this.roof(), roof),
      this.lamps(),
    );
    const floor = new THREE.Mesh(
      loft(s, [
        [0.1, -0.02],
        [1.5, -0.02],
      ]),
      new THREE.MeshBasicMaterial({ color: '#10121a', side: THREE.DoubleSide }),
    );
    this.group.add(floor);
    const maps = [...mats.map((m) => m.map!), roofMap];
    this.ready = Promise.all(
      maps.map(
        (t) =>
          new Promise<void>((done) => {
            const look = () => (t.image ? done() : setTimeout(look, 60));
            look();
          }),
      ),
    );
  }

  private roof() {
    const { s } = this;
    const path = ring(s, 0);
    const n = 96;
    const rows = 10;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const v = new THREE.Vector3();
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= n; i++) {
        vault(s, path.at((i / n) * path.length), 0.012 + (j / rows) * 0.988, v);
        pos.push(v.x, v.y, v.z);
        // Image prise à la verticale, depuis la glace : 78 m de large.
        uv.push(
          (v.x - s.length / 2) / (18 + s.length) + 0.5,
          (v.z - s.width / 2) / (17.99 + s.width) + 0.5,
        );
        if (i < n && j < rows) {
          const a = j * (n + 1) + i;
          idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }

  /** Dalles de lumière au-dessus de la glace : vraies pièces, pour leurs reflets. */
  private lamps(power = 1): THREE.Object3D {
    const { s } = this;
    const cols = Math.max(2, Math.round((s.length - 4) / 8));
    const lit = new THREE.InstancedMesh(
      new THREE.BoxGeometry(2.2, 0.08, 0.42),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(1, 0.985, 0.95).multiplyScalar(power),
        toneMapped: false,
      }),
      cols * 3,
    );
    const m = new THREE.Matrix4();
    for (let i = 0; i < cols * 3; i++)
      lit.setMatrixAt(
        i,
        m.makeTranslation(
          ((Math.floor(i / 3) + 0.5) / cols) * s.length,
          LAMP_H,
          s.width * [0.217, 0.5, 0.783][i % 3]!,
        ),
      );
    return lit;
  }

  /** La salle seule, lampes très vives : sert à calculer ce qui se reflète sur l'équipement. */
  mirrorScene(): THREE.Scene {
    const scene = new THREE.Scene();
    for (const o of this.group.children)
      if (!(o instanceof THREE.InstancedMesh)) scene.add(o.clone());
    scene.add(this.lamps(26));
    const ice = new THREE.Mesh(
      new THREE.PlaneGeometry(this.s.length, this.s.width),
      new THREE.MeshBasicMaterial({ color: '#dfe7ee' }),
    );
    ice.rotation.x = -Math.PI / 2;
    ice.position.set(this.s.length / 2, 0, this.s.width / 2);
    scene.add(ice);
    return scene;
  }

  update(dt: number, happy: boolean) {
    this.cheer.value += ((happy ? 1 : 0) - this.cheer.value) * (1 - Math.exp(-dt * 4));
    this.time.value += dt;
  }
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
    tube([v(0, 0, -half), v(0, H, -half), v(0, H, half), v(0, 0, half)], 0.042, LOOK.goalRed),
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
