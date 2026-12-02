import * as THREE from 'three';
import type {
  Frame,
  GoalSpec,
  Marking,
  PlayerFrame,
  RosterEntry,
  SurfaceSpec,
  TeamSide,
  Vec2,
} from '@hockey-strat/engine';
import { FOCUS_COLOR, STICK_COLOR, TEAM_COLORS } from '../board/colors';
import type { ExtraFrame } from './crowd';

/**
 * Rendu 3D (three.js) d'une image du moteur, caméra derrière le joueur coaché.
 * Repère : x du moteur → X, y du moteur → Z, la hauteur est Y.
 * Tout est construit en formes simples (pas de modèle à charger) pour rester léger sur mobile.
 */

const at = (p: Vec2, h = 0) => new THREE.Vector3(p.x, h, p.y);

export interface CameraOptions {
  /** Distance derrière le joueur, hauteur de la caméra, distance du point visé. */
  back: number;
  height: number;
  ahead: number;
  /** Champ de vision horizontal (degrés) : constant quelle que soit l'orientation de l'écran. */
  hfov: number;
}

export const CAMERA_BEHIND: CameraOptions = { back: 5, height: 3.2, ahead: 5, hfov: 84 };
/** Au moment du choix : un peu plus haut et plus loin pour voir toutes les options. */
export const CAMERA_CHOOSE: CameraOptions = { back: 6.5, height: 4.4, ahead: 5, hfov: 90 };
export const CAMERA_EYES: CameraOptions = { back: 0.9, height: 1.8, ahead: 4.5, hfov: 100 };

export interface SceneInput {
  frame: Frame;
  extras: readonly ExtraFrame[];
  /** Point du terrain vers lequel regarde la caméra (ex. le but attaqué). */
  lookTo: Vec2;
  camera: CameraOptions;
  /** Tracé de l'enfant sur la glace (geste en cours). */
  trace: readonly Vec2[];
  /** Directions proposées (petites flèches au sol) pendant un choix. */
  hints: readonly Vec2[];
  /** Regard tourné par l'enfant (radians, + = vers la droite du joueur). */
  yaw: number;
}

export class Rink3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
  private players = new Map<string, PlayerMesh>();
  private puck: THREE.Group;
  private traceLine: THREE.Mesh;
  private hintGroup = new THREE.Group();
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private snapped = false;
  private yaw = 0;
  private angle = 0;
  private lastTime = 0;
  private hfov = CAMERA_BEHIND.hfov;
  private iceTexture: THREE.CanvasTexture;

  constructor(
    canvas: HTMLCanvasElement,
    private surface: SurfaceSpec,
    roster: readonly RosterEntry[],
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.background = new THREE.Color('#1c2b44');
    this.scene.fog = new THREE.Fog('#1c2b44', 50, 120);

    this.scene.add(new THREE.HemisphereLight('#ffffff', '#5a6b82', 2.2));
    const sun = new THREE.DirectionalLight('#ffffff', 1.4);
    sun.position.set(surface.length / 2 - 10, 30, surface.width / 2 - 15);
    this.scene.add(sun);

    this.iceTexture = buildIceTexture(surface);
    this.scene.add(buildIce(surface, this.iceTexture));
    this.scene.add(buildBoards(surface));
    this.scene.add(buildStands(surface));
    for (const g of surface.goals) this.scene.add(buildGoal(g));

    for (const r of roster) {
      const m = new PlayerMesh(r.team, r.label, r.role === 'goalie', !!r.focus);
      this.players.set(r.id, m);
      this.scene.add(m.group);
    }
    this.puck = buildPuck();
    this.scene.add(this.puck);

    this.traceLine = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        color: FOCUS_COLOR,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      }),
    );
    this.traceLine.renderOrder = 2;
    this.scene.add(this.traceLine);
    this.scene.add(this.hintGroup);
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.applyFov();
  }

  private applyFov() {
    // FOV horizontal constant → FOV vertical selon le format de l'écran (portrait / paysage).
    const hf = THREE.MathUtils.degToRad(this.hfov);
    const vf = 2 * Math.atan(Math.tan(hf / 2) / this.camera.aspect);
    // En portrait, on limite la hauteur du champ (sinon trop de plafond) : les joueurs hors
    // de l'écran sont signalés sur les bords.
    this.camera.fov = Math.max(50, Math.min(72, THREE.MathUtils.radToDeg(vf)));
    this.camera.updateProjectionMatrix();
  }

  /** Recaler la caméra sans glissement (recommencer, revoir). */
  snap() {
    this.snapped = false;
  }

  render(input: SceneInput, now: number) {
    const dt = this.lastTime ? Math.min(0.1, (now - this.lastTime) / 1000) : 0;
    this.lastTime = now;
    const { frame } = input;

    for (const [id, m] of this.players) {
      const pf = frame.players[id];
      m.group.visible = !!pf;
      if (pf) m.update(pf);
    }
    // Figurants : créés à la volée.
    for (const e of input.extras) {
      let m = this.players.get(e.id);
      if (!m) {
        m = new PlayerMesh(e.team, e.label, e.goalie, false);
        this.players.set(e.id, m);
        this.scene.add(m.group);
      }
      m.updateSimple(e.pos, e.facing, e.moving);
    }

    if (frame.puck) {
      this.puck.visible = true;
      const air = frame.puck.state === 'shot' ? 0.06 : 0;
      this.puck.position.copy(at(frame.puck.pos, 0.02 + air));
    } else this.puck.visible = false;

    this.updateTrace(input.trace);
    this.updateHints(input.hints, frame);
    this.updateCamera(input, dt);
    this.renderer.render(this.scene, this.camera);
  }

  private focusFrame(frame: Frame): PlayerFrame | undefined {
    for (const [id, m] of this.players) if (m.focus) return frame.players[id];
    return undefined;
  }

  private updateCamera(input: SceneInput, dt: number) {
    if (input.camera.hfov !== this.hfov) {
      this.hfov = input.camera.hfov;
      this.applyFov();
    }
    const me = this.focusFrame(input.frame);
    const base = me?.pos ?? input.frame.puck?.pos ?? { x: 30, y: 15 };
    // Direction : vers le but attaqué, un peu tournée vers là où regarde le joueur.
    let dx = input.lookTo.x - base.x;
    let dy = input.lookTo.y - base.y;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    if (me) {
      const fx = Math.cos(me.facing);
      const fy = Math.sin(me.facing);
      // On ne suit pas le regard quand le joueur patine à reculons.
      if (fx * dx + fy * dy > 0) {
        dx = dx * 0.75 + fx * 0.25;
        dy = dy * 0.75 + fy * 0.25;
        const k = Math.hypot(dx, dy) || 1;
        dx /= k;
        dy /= k;
      }
    }
    // La direction de la caméra tourne en douceur autour du joueur (jamais à travers lui),
    // puis on ajoute le regard tourné au doigt.
    const target = Math.atan2(dy, dx);
    const jump = !this.snapped || dt === 0;
    if (jump) {
      this.angle = target;
      this.yaw = input.yaw;
      this.snapped = true;
    } else {
      let diff = target - this.angle;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.angle += diff * (1 - Math.exp(-dt * 3));
      this.yaw += (input.yaw - this.yaw) * (1 - Math.exp(-dt * 12));
    }
    const a = this.angle + this.yaw;
    dx = Math.cos(a);
    dy = Math.sin(a);
    const c = input.camera;
    // Un peu au-dessus de l'épaule droite : le joueur ne cache pas le palet.
    const side = c.back > 1 ? 0.8 : 0;
    const rx = -dy * side;
    const ry = dx * side;
    const pos = new THREE.Vector3(base.x - dx * c.back + rx, c.height, base.y - dy * c.back + ry);
    const look = new THREE.Vector3(base.x + dx * c.ahead + rx, 0, base.y + dy * c.ahead + ry);
    if (jump) {
      this.camPos.copy(pos);
      this.camLook.copy(look);
    } else {
      // Hauteur, recul (changement de caméra) : transition douce.
      const k = 1 - Math.exp(-dt * 8);
      this.camPos.lerp(pos, k);
      this.camLook.lerp(look, k);
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    // Vue « dans ses yeux » : on ne voit plus que ses bras et sa crosse.
    for (const m of this.players.values()) if (m.focus) m.setFirstPerson(c.back < 1);
  }

  private updateTrace(trace: readonly Vec2[]) {
    const geo = this.traceLine.geometry;
    if (trace.length < 2) {
      this.traceLine.visible = false;
      return;
    }
    this.traceLine.visible = true;
    this.traceLine.geometry = ribbon(trace, 0.4, 0.05);
    geo.dispose();
  }

  private updateHints(hints: readonly Vec2[], frame: Frame) {
    this.hintGroup.clear();
    const me = this.focusFrame(frame);
    if (!me || !hints.length) return;
    for (const h of hints) {
      const dx = h.x - me.pos.x;
      const dy = h.y - me.pos.y;
      const l = Math.hypot(dx, dy) || 1;
      const len = Math.min(l, 6);
      const pts: Vec2[] = [];
      for (let i = 0; i <= 8; i++) {
        const k = 0.9 + (len - 0.9) * (i / 8);
        pts.push({ x: me.pos.x + (dx / l) * k, y: me.pos.y + (dy / l) * k });
      }
      const mesh = new THREE.Mesh(
        ribbon(pts, 0.12, 0.03),
        new THREE.MeshBasicMaterial({
          color: '#ffffff',
          transparent: true,
          opacity: 0.6,
          side: THREE.DoubleSide,
        }),
      );
      this.hintGroup.add(mesh);
    }
  }

  /** Point de la glace sous un point de l'écran (coordonnées du canvas en px). */
  pickIce(px: number, py: number, w: number, h: number): Vec2 | null {
    const ndc = new THREE.Vector2((px / w) * 2 - 1, -(py / h) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return { x: hit.x, y: hit.z };
  }

  /** Position à l'écran (px) d'un point du terrain ; null s'il est derrière la caméra. */
  project(p: Vec2, height: number, w: number, h: number): { x: number; y: number } | null {
    const v = at(p, height).project(this.camera);
    if (v.z > 1) return null;
    return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h };
  }

  /** Projection brute (-1..1) et indicateur « derrière la caméra ». */
  projectNdc(p: Vec2, height: number): { x: number; y: number; behind: boolean } {
    const v = at(p, height).applyMatrix4(this.camera.matrixWorldInverse);
    const behind = v.z > 0;
    const n = at(p, height).project(this.camera);
    return { x: behind ? -n.x : n.x, y: behind ? -n.y : n.y, behind };
  }

  dispose() {
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => m.dispose());
      }
    });
    this.iceTexture.dispose();
    this.renderer.dispose();
  }
}

/* ---------------------------------------------------------------- joueurs */

const SKIN = '#f1c7a3';
const PANTS = '#1d2533';
const STICK_SHAFT = '#26282c';
const sharedGeo = {
  leg: new THREE.CylinderGeometry(0.075, 0.065, 0.5, 8),
  skate: new THREE.BoxGeometry(0.3, 0.08, 0.1),
  shorts: new THREE.CylinderGeometry(0.21, 0.19, 0.22, 12),
  torso: new THREE.CylinderGeometry(0.24, 0.2, 0.5, 12),
  head: new THREE.SphereGeometry(0.12, 14, 10),
  helmet: new THREE.SphereGeometry(0.135, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  arm: new THREE.CylinderGeometry(0.06, 0.055, 1, 8),
  glove: new THREE.BoxGeometry(0.13, 0.11, 0.13),
  stick: new THREE.CylinderGeometry(0.03, 0.03, 1, 8),
  blade: new THREE.BoxGeometry(0.34, 0.09, 0.04),
  shadow: new THREE.CircleGeometry(0.38, 16),
  ring: new THREE.RingGeometry(0.42, 0.55, 28),
  pad: new THREE.BoxGeometry(0.16, 0.55, 0.16),
};
const shadowMat = new THREE.MeshBasicMaterial({
  color: '#0b1a2c',
  transparent: true,
  opacity: 0.22,
  depthWrite: false,
});

class PlayerMesh {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  /** Bras, gants et crosse : restent visibles en vue « dans mes yeux ». */
  private gear = new THREE.Group();
  private stick: THREE.Mesh;
  private blade: THREE.Mesh;
  private arms: THREE.Mesh[] = [];
  private gloves: THREE.Mesh[] = [];
  private tag?: THREE.Sprite;
  private legs: THREE.Mesh[] = [];
  private phase = Math.random() * 6;

  constructor(
    team: TeamSide,
    label: string,
    private goalie: boolean,
    readonly focus: boolean,
  ) {
    const c = TEAM_COLORS[team];
    const jersey = new THREE.MeshLambertMaterial({ color: c.fill });
    const dark = new THREE.MeshLambertMaterial({ color: c.dark });
    const pants = new THREE.MeshLambertMaterial({ color: PANTS });
    const skin = new THREE.MeshLambertMaterial({ color: SKIN });
    const shaftMat = new THREE.MeshLambertMaterial({ color: STICK_SHAFT });
    const bladeMat = new THREE.MeshLambertMaterial({ color: STICK_COLOR });
    const w = goalie ? 1.35 : 1;

    const shadow = new THREE.Mesh(sharedGeo.shadow, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    shadow.scale.setScalar(w);
    this.body.add(shadow);
    if (focus) {
      const ring = new THREE.Mesh(
        sharedGeo.ring,
        new THREE.MeshBasicMaterial({ color: FOCUS_COLOR, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.015;
      this.group.add(ring);
    }

    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(
        goalie ? sharedGeo.pad : sharedGeo.leg,
        goalie ? skinPad() : pants,
      );
      leg.position.set(0, 0.33, side * 0.11 * w);
      this.legs.push(leg);
      this.body.add(leg);
      const skate = new THREE.Mesh(
        sharedGeo.skate,
        new THREE.MeshLambertMaterial({ color: '#111' }),
      );
      skate.position.set(0.04, 0.05, side * 0.11 * w);
      this.body.add(skate);
    }
    const shorts = new THREE.Mesh(sharedGeo.shorts, pants);
    shorts.position.y = 0.66;
    shorts.scale.set(w, 1, w);
    this.body.add(shorts);
    const torso = new THREE.Mesh(sharedGeo.torso, jersey);
    torso.position.y = 1.0;
    torso.scale.set(w, 1, w * 1.05);
    this.body.add(torso);
    const head = new THREE.Mesh(sharedGeo.head, skin);
    head.position.y = 1.36;
    this.body.add(head);
    const helmet = new THREE.Mesh(sharedGeo.helmet, dark);
    helmet.position.y = 1.37;
    this.body.add(helmet);

    // Deux bras en deux morceaux (bras + avant-bras) et deux gants sur le manche.
    for (let i = 0; i < 4; i++) {
      const a = new THREE.Mesh(sharedGeo.arm, jersey);
      this.arms.push(a);
      this.gear.add(a);
    }
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Mesh(sharedGeo.glove, dark);
      this.gloves.push(g);
      this.gear.add(g);
    }
    this.stick = new THREE.Mesh(sharedGeo.stick, shaftMat);
    this.blade = new THREE.Mesh(sharedGeo.blade, bladeMat);
    this.gear.add(this.stick, this.blade);
    // Le corps tourne avec le joueur ; les bras et la crosse sont placés en coordonnées du monde.
    this.group.add(this.body);
    this.group.add(this.gear);

    if (!focus) {
      this.tag = labelSprite(label, c.fill);
      this.tag.position.y = 1.85;
      this.group.add(this.tag);
    }
  }

  /** Vue « dans mes yeux » : on cache le corps, on garde les bras et la crosse. */
  setFirstPerson(on: boolean) {
    this.body.visible = !on;
    // Vus de si près, les bras cacheraient tout : on garde avant-bras, gants et crosse.
    this.arms[0]!.visible = this.arms[2]!.visible = !on;
    this.group.children.forEach((o) => {
      if (o !== this.body && o !== this.gear) o.visible = !on;
    });
  }

  update(pf: PlayerFrame) {
    this.place(pf.pos, pf.facing, pf.moving);
    this.pose(pf.pos, pf.facing, pf.stick.hand, pf.stick.blade);
  }

  /** Figurant : pas de crosse calculée par le moteur, on la pose devant lui. */
  updateSimple(pos: Vec2, facing: number, moving: boolean) {
    this.place(pos, facing, moving);
    const f = { x: Math.cos(facing), y: Math.sin(facing) };
    const side = { x: -f.y, y: f.x };
    this.pose(
      pos,
      facing,
      { x: pos.x + f.x * 0.25 + side.x * 0.2, y: pos.y + f.y * 0.25 + side.y * 0.2 },
      { x: pos.x + f.x * 1.1 + side.x * 0.35, y: pos.y + f.y * 1.1 + side.y * 0.35 },
    );
  }

  /** Crosse tenue à deux mains : main du haut au bout du manche, main du bas un tiers plus loin. */
  private pose(pos: Vec2, facing: number, hand2: Vec2, blade2: Vec2) {
    // Tout est relatif au groupe (placé sur le joueur).
    const rel = (p: Vec2, h: number) => new THREE.Vector3(p.x - pos.x, h, p.y - pos.y);
    const top = rel(hand2, 0.9);
    const blade = rel(blade2, 0.05);
    const shaft = new THREE.Vector3().subVectors(blade, top);
    const butt = top.clone().addScaledVector(shaft, -0.08);
    const low = top.clone().addScaledVector(shaft, 0.32);
    setBetween(this.stick, butt, blade);
    this.blade.position.copy(blade);
    this.blade.rotation.set(0, -Math.atan2(shaft.z, shaft.x) + Math.PI / 2, 0);
    this.gloves[0]!.position.copy(top);
    this.gloves[1]!.position.copy(low);

    // Épaules de part et d'autre du buste ; chaque main prend l'épaule la plus proche.
    const sx = -Math.sin(facing) * 0.22;
    const sz = Math.cos(facing) * 0.22;
    const s1 = new THREE.Vector3(sx, 1.18, sz);
    const s2 = new THREE.Vector3(-sx, 1.18, -sz);
    const [forTop, forLow] = s1.distanceTo(top) <= s2.distanceTo(top) ? [s1, s2] : [s2, s1];
    this.limb(0, forTop, top);
    this.limb(2, forLow, low);
  }

  /** Bras en deux morceaux, coude un peu vers l'extérieur et vers le bas. */
  private limb(i: number, shoulder: THREE.Vector3, hand: THREE.Vector3) {
    const mid = shoulder.clone().lerp(hand, 0.5);
    const out = new THREE.Vector3(shoulder.x, 0, shoulder.z).normalize().multiplyScalar(0.12);
    mid.add(out);
    mid.y -= 0.08;
    setBetween(this.arms[i]!, shoulder, mid);
    setBetween(this.arms[i + 1]!, mid, hand);
  }

  private place(pos: Vec2, facing: number, moving: boolean) {
    this.group.position.set(pos.x, 0, pos.y);
    this.body.rotation.set(0, -facing, 0);
    // Penché en avant quand il patine, petites foulées.
    const lean = moving && !this.goalie ? 0.22 : this.goalie ? 0.12 : 0.05;
    this.body.rotation.z = -lean;
    this.phase += moving ? 0.18 : 0;
    const stride = moving ? Math.sin(this.phase) * 0.12 : 0;
    this.legs[0]!.position.x = stride;
    this.legs[1]!.position.x = -stride;
    this.body.position.y = this.goalie ? -0.12 : moving ? -0.05 : 0;
  }
}

function skinPad() {
  return new THREE.MeshLambertMaterial({ color: '#f3f3f3' });
}

function setBetween(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  mesh.position.copy(a).addScaledVector(d, 0.5);
  mesh.scale.set(1, len || 0.001, 1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
}

const labelCache = new Map<string, THREE.SpriteMaterial>();
function labelSprite(text: string, color: string): THREE.Sprite {
  const key = `${text}|${color}`;
  let mat = labelCache.get(key);
  if (!mat) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = color;
    g.beginPath();
    g.arc(64, 64, 56, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = '#ffffff';
    g.stroke();
    g.fillStyle = '#ffffff';
    g.font = `bold ${text.length > 2 ? 44 : 64}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 64, 68);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.SpriteMaterial({ map: tex, depthTest: false });
    labelCache.set(key, mat);
  }
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(0.5);
  s.renderOrder = 3;
  return s;
}

function buildPuck(): THREE.Group {
  const g = new THREE.Group();
  const puck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.04, 20),
    new THREE.MeshLambertMaterial({ color: '#0a0a0a' }),
  );
  puck.position.y = 0.02;
  // Halo pour qu'on le voie de loin (comme dans les jeux vidéo).
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.17, 24),
    new THREE.MeshBasicMaterial({ color: FOCUS_COLOR, transparent: true, opacity: 0.8 }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.005;
  g.add(puck, halo);
  return g;
}

/** Ruban posé sur la glace le long d'un tracé (épaisseur en mètres). */
function ribbon(pts: readonly Vec2[], width: number, height: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(pts.length - 1, i + 1)]!;
    let nx = -(b.y - a.y);
    let ny = b.x - a.x;
    const l = Math.hypot(nx, ny) || 1;
    nx = (nx / l) * (width / 2);
    ny = (ny / l) * (width / 2);
    pos.push(p.x + nx, height, p.y + ny, p.x - nx, height, p.y - ny);
    if (i > 0) {
      const k = i * 2;
      idx.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/* ---------------------------------------------------------------- patinoire */

const PX_PER_M = 28;

function roundedRect(g: CanvasRenderingContext2D, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(r, 0);
  g.lineTo(w - r, 0);
  g.arcTo(w, 0, w, r, r);
  g.lineTo(w, h - r);
  g.arcTo(w, h, w - r, h, r);
  g.lineTo(r, h);
  g.arcTo(0, h, 0, h - r, r);
  g.lineTo(0, r);
  g.arcTo(0, 0, r, 0, r);
  g.closePath();
}

function buildIceTexture(s: SurfaceSpec): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = Math.round(s.length * PX_PER_M);
  c.height = Math.round(s.width * PX_PER_M);
  const g = c.getContext('2d')!;
  g.fillStyle = '#2a3646';
  g.fillRect(0, 0, c.width, c.height);
  g.save();
  g.scale(PX_PER_M, PX_PER_M);
  roundedRect(g, s.length, s.width, s.cornerRadius);
  g.fillStyle = s.iceColor;
  g.fill();
  g.clip();
  // Légères traces de patins pour donner de la matière à la glace.
  g.globalAlpha = 0.05;
  g.strokeStyle = '#7d99b8';
  g.lineWidth = 0.04;
  for (let i = 0; i < 160; i++) {
    const x = (Math.sin(i * 12.9898) * 0.5 + 0.5) * s.length;
    const y = (Math.sin(i * 78.233) * 0.5 + 0.5) * s.width;
    const a = Math.sin(i * 3.1) * 0.6;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 3, y + a * 2, x + 6, y + a);
    g.stroke();
  }
  g.globalAlpha = 1;
  for (const m of s.markings) drawMarking(g, m);
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function drawMarking(g: CanvasRenderingContext2D, m: Marking) {
  g.setLineDash([]);
  switch (m.kind) {
    case 'line':
      g.strokeStyle = m.color;
      g.lineWidth = m.width;
      if (m.dashed) g.setLineDash([0.5, 0.4]);
      g.beginPath();
      g.moveTo(m.from.x, m.from.y);
      g.lineTo(m.to.x, m.to.y);
      g.stroke();
      break;
    case 'circle':
      g.beginPath();
      g.arc(m.center.x, m.center.y, m.r, 0, Math.PI * 2);
      if (m.fill) {
        g.fillStyle = m.fill;
        g.fill();
      }
      g.strokeStyle = m.color;
      g.lineWidth = m.width;
      g.stroke();
      break;
    case 'arc':
      g.beginPath();
      g.moveTo(m.center.x, m.center.y);
      g.arc(m.center.x, m.center.y, m.r, m.start, m.end);
      g.closePath();
      if (m.fill) {
        g.fillStyle = m.fill;
        g.fill();
      }
      g.strokeStyle = m.color;
      g.lineWidth = m.width;
      g.stroke();
      break;
    case 'dot':
      g.beginPath();
      g.arc(m.center.x, m.center.y, m.r, 0, Math.PI * 2);
      g.fillStyle = m.color;
      g.fill();
      break;
  }
}

function buildIce(s: SurfaceSpec, tex: THREE.Texture): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(s.length, s.width);
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(s.length / 2, 0, s.width / 2);
  return mesh;
}

/** Contour arrondi de la patinoire, agrandi de `grow` mètres (plan (x, -y) avant rotation). */
function rinkShape(s: SurfaceSpec, grow: number): THREE.Shape {
  const r = Math.max(0.01, s.cornerRadius + grow);
  const x0 = -grow;
  const x1 = s.length + grow;
  // Après la rotation (-90° autour de X), la coordonnée v de la forme devient z = -v.
  const y0 = -(s.width + grow);
  const y1 = grow;
  const sh = new THREE.Shape();
  sh.moveTo(x0 + r, y0);
  sh.lineTo(x1 - r, y0);
  sh.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  sh.lineTo(x1, y1 - r);
  sh.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  sh.lineTo(x0 + r, y1);
  sh.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  sh.lineTo(x0, y0 + r);
  sh.absarc(x0 + r, y0 + r, r, Math.PI, (3 * Math.PI) / 2, false);
  return sh;
}

function ringMesh(
  s: SurfaceSpec,
  inner: number,
  outer: number,
  height: number,
  y: number,
  mat: THREE.Material,
): THREE.Mesh {
  const outerShape = rinkShape(s, outer);
  const hole = rinkShape(s, inner);
  const path = new THREE.Path(hole.getPoints(12));
  outerShape.holes.push(path);
  const geo = new THREE.ExtrudeGeometry(outerShape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 16,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

function buildBoards(s: SurfaceSpec): THREE.Group {
  const g = new THREE.Group();
  g.add(ringMesh(s, 0, 0.18, 1.0, 0, new THREE.MeshLambertMaterial({ color: '#f4f6f9' })));
  g.add(ringMesh(s, 0, 0.18, 0.2, 0, new THREE.MeshLambertMaterial({ color: '#f2c230' })));
  g.add(ringMesh(s, -0.02, 0.24, 0.08, 1.0, new THREE.MeshLambertMaterial({ color: '#2a62c9' })));
  g.add(
    ringMesh(
      s,
      0.06,
      0.1,
      1.4,
      1.08,
      new THREE.MeshLambertMaterial({ color: '#cfe6ff', transparent: true, opacity: 0.18 }),
    ),
  );
  return g;
}

function buildStands(s: SurfaceSpec): THREE.Group {
  const g = new THREE.Group();
  const crowd = crowdTexture();
  const mat = new THREE.MeshLambertMaterial({ map: crowd });
  for (let i = 0; i < 7; i++) {
    g.add(ringMesh(s, 2 + i * 1.6, 3.6 + i * 1.6, 1, 0.4 + i * 1.1, mat));
  }
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.MeshLambertMaterial({ color: '#1a2638' }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(s.length / 2, -0.02, s.width / 2);
  g.add(floor);
  return g;
}

/** Gradins : des petites taches de couleur, de loin on dirait des spectateurs. */
function crowdTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2b3b55';
  g.fillRect(0, 0, c.width, c.height);
  const colors = ['#d63a3a', '#1e6fd9', '#f4f6f9', '#ffc531', '#3d4f6b', '#8fa3bf'];
  for (let i = 0; i < 700; i++) {
    g.fillStyle = colors[i % colors.length]!;
    const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * c.width;
    const y = (Math.sin(i * 37.3) * 0.5 + 0.5) * c.height;
    g.fillRect(x, y, 3, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.25, 1);
  return tex;
}

function buildGoal(goal: GoalSpec): THREE.Group {
  const g = new THREE.Group();
  const red = new THREE.MeshLambertMaterial({ color: '#d4343c' });
  const H = 1.22;
  const half = goal.mouthWidth / 2;
  const post = new THREE.CylinderGeometry(0.04, 0.04, H, 8);
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(post, red);
    p.position.set(goal.center.x, H / 2, goal.center.y + side * half);
    g.add(p);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, goal.mouthWidth, 8), red);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(goal.center.x, H, goal.center.y);
  g.add(bar);
  const net = new THREE.Mesh(
    new THREE.BoxGeometry(Math.abs(goal.depth), H, goal.mouthWidth),
    new THREE.MeshLambertMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  net.position.set(goal.center.x + goal.depth / 2, H / 2, goal.center.y);
  g.add(net);
  return g;
}
