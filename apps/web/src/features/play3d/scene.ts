import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  Frame,
  GoalSpec,
  Marking,
  PlayerFrame,
  RosterEntry,
  SurfaceSpec,
  Vec2,
} from '@hockey-strat/engine';
import { STICK, type Marker } from '@hockey-strat/engine';
import { FOCUS_COLOR } from '../board/colors';
import { PlayerMesh, ReachZone3D } from './player';
import { RiggedPlayer, type Player3D, type RigTemplate } from './rig';
import type { ExtraFrame } from './crowd';

/**
 * Rendu 3D (three.js) d'une image du moteur, caméra derrière le joueur coaché.
 * Repère : x du moteur → X, y du moteur → Z, la hauteur est Y.
 * Hockeyeurs articulés (rig.ts) habillés de matières réalistes (gear.ts), éclairage de salle.
 */

const at = (p: Vec2, h = 0) => new THREE.Vector3(p.x, h, p.y);

/** Demi-côté (m) de la zone où les ombres sont calculées, autour du joueur suivi. */
const SHADOW_HALF = 14;

export interface CameraOptions {
  /** Distance derrière le joueur, hauteur de la caméra, distance du point visé. */
  back: number;
  height: number;
  ahead: number;
  /** Champ de vision horizontal (degrés) : constant quelle que soit l'orientation de l'écran. */
  hfov: number;
  /** Hauteur du point visé (m) ; 0 = la glace. */
  lookHeight?: number;
  /** Décalage sur le côté (m) ; par défaut au-dessus de l'épaule droite. */
  side?: number;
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
  /** Joueur suivi par la caméra (le joueur coaché, ou le porteur du palet). */
  focusId?: string;
  /** Zones de crosse sur la glace (Ardoise) : adversaires seulement, tout le monde, ou rien. */
  reach?: 'opponents' | 'all' | 'none';
  /** Directions proposées (petites flèches au sol) pendant un choix. */
  hints: readonly Vec2[];
  /** Plots posés sur la glace (exercices, stratégies). */
  markers?: readonly Marker[];
  /** Regard tourné par l'enfant (radians, + = vers la droite du joueur). */
  yaw: number;
  /** Zoom de la caméra (1 = normal, 2 = deux fois plus près). */
  zoom?: number;
}

export class Rink3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
  private players = new Map<string, Player3D>();
  private cones = new Map<string, THREE.Group>();
  private zones = new Map<string, { zone: ReachZone3D; team: RosterEntry['team'] }>();
  private puck: THREE.Group;
  private hintGroup = new THREE.Group();
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private snapped = false;
  private yaw = 0;
  private angle = 0;
  private lastTime = 0;
  private hfov = CAMERA_BEHIND.hfov;
  private iceTexture: THREE.CanvasTexture;
  private envMap: THREE.Texture;
  private sun: THREE.DirectionalLight;

  constructor(
    canvas: HTMLCanvasElement,
    private surface: SurfaceSpec,
    roster: readonly RosterEntry[],
    /** Corps articulé chargé (sinon joueurs simples). */
    private rig: RigTemplate | null = null,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Éclairage de patinoire : reflets d'une salle éclairée (environnement), rampes au plafond
    // qui donnent de vraies ombres sous les joueurs, rendu « film » qui garde les couleurs.
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color('#1c2b44');
    this.scene.fog = new THREE.Fog('#1c2b44', 50, 120);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.75;

    this.scene.add(new THREE.HemisphereLight('#ffffff', '#5a6b82', 1.1));
    this.sun = new THREE.DirectionalLight('#fff8ee', 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -SHADOW_HALF;
    sc.right = sc.top = SHADOW_HALF;
    sc.near = 1;
    sc.far = 40;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target);
    // Lumière de face douce : pas de visages dans le noir sous la visière.
    const fill = new THREE.DirectionalLight('#dfe8ff', 0.6);
    fill.position.set(-surface.length / 2, 12, surface.width);
    this.scene.add(fill);

    this.iceTexture = buildIceTexture(surface);
    this.scene.add(buildIce(surface, this.iceTexture));
    this.scene.add(buildBoards(surface));
    this.scene.add(buildStands(surface));
    for (const g of surface.goals) this.scene.add(buildGoal(g));

    for (const r of roster) {
      const m = this.makePlayer(r.team, r.label, r.role === 'goalie');
      this.players.set(r.id, m);
      this.scene.add(m.group);
      const zone = new ReachZone3D(r.team, r.reach, STICK.dekeMargin);
      zone.group.visible = false;
      this.zones.set(r.id, { zone, team: r.team });
      this.scene.add(zone.group);
    }
    this.puck = buildPuck();
    this.scene.add(this.puck);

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
    // Zones de crosse (Ardoise) : comme en vue de dessus, adversaires du camp « home ».
    const threats = new Set(frame.threats);
    const warnings = new Set(frame.warnings);
    const reach = input.reach ?? 'none';
    for (const [id, z] of this.zones) {
      const pf = frame.players[id];
      const show = !!pf && reach !== 'none' && (reach === 'all' || z.team !== 'home');
      z.zone.group.visible = show;
      if (show) z.zone.update(pf.pos, threats.has(id), warnings.has(id));
    }
    // Figurants : créés à la volée.
    for (const e of input.extras) {
      let m = this.players.get(e.id);
      if (!m) {
        m = this.makePlayer(e.team, e.label, !!e.goalie);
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

    this.syncCones(input.markers ?? []);
    this.updateHints(input.hints, frame);
    this.updateCamera(input, dt);
    // Ombres nettes là où l'on regarde : la zone d'ombre suit le joueur suivi.
    const c = this.focusFrame(frame)?.pos ?? frame.puck?.pos ?? { x: 30, y: 15 };
    this.sun.target.position.set(c.x, 0, c.y);
    this.sun.position.set(c.x - 4, 20, c.y + 6);
    this.sun.target.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera);
  }

  private focusId?: string;

  private focusFrame(frame: Frame): PlayerFrame | undefined {
    return this.focusId ? frame.players[this.focusId] : undefined;
  }

  private updateCamera(input: SceneInput, dt: number) {
    this.focusId = input.focusId;
    // Zoom à deux doigts : resserre (ou élargit) le champ sans bouger la caméra.
    const zoom = input.zoom ?? 1;
    if (zoom !== this.camera.zoom) {
      this.camera.zoom = zoom;
      this.camera.updateProjectionMatrix();
    }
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
    const side = c.side ?? (c.back > 1 ? 0.8 : 0);
    const rx = -dy * side;
    const ry = dx * side;
    const pos = new THREE.Vector3(base.x - dx * c.back + rx, c.height, base.y - dy * c.back + ry);
    const look = new THREE.Vector3(
      base.x + dx * c.ahead + rx,
      c.lookHeight ?? 0,
      base.y + dy * c.ahead + ry,
    );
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
    for (const [id, m] of this.players) m.setRole(id === input.focusId, c.back < 1);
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

  private makePlayer(team: RosterEntry['team'], label: string, goalie: boolean): Player3D {
    return this.rig
      ? new RiggedPlayer(this.rig, team, label, goalie)
      : new PlayerMesh(team, label, goalie);
  }

  /** Plots : créés, déplacés ou retirés pour suivre la stratégie. */
  private syncCones(markers: readonly Marker[]) {
    const seen = new Set<string>();
    for (const m of markers) {
      seen.add(m.id);
      let c = this.cones.get(m.id);
      if (!c) {
        c = buildCone();
        this.cones.set(m.id, c);
        this.scene.add(c);
      }
      c.position.copy(at(m.pos, 0));
    }
    for (const [id, c] of this.cones) {
      if (!seen.has(id)) {
        this.scene.remove(c);
        this.cones.delete(id);
      }
    }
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
    this.envMap.dispose();
    this.renderer.dispose();
  }
}

/* ---------------------------------------------------------------- plots */

let coneParts: { geo: THREE.BufferGeometry[]; mat: THREE.Material[] } | null = null;
/** Plot d'entraînement orange à bande blanche, sur sa base carrée (un peu grand pour se voir). */
function buildCone(): THREE.Group {
  if (!coneParts) {
    coneParts = {
      geo: [
        new THREE.BoxGeometry(0.34, 0.03, 0.34),
        new THREE.CylinderGeometry(0.025, 0.13, 0.42, 20),
        new THREE.CylinderGeometry(0.058, 0.082, 0.09, 20, 1, true),
      ],
      mat: [
        new THREE.MeshStandardMaterial({ color: '#ff6a00', roughness: 0.55 }),
        new THREE.MeshStandardMaterial({
          color: '#ffffff',
          roughness: 0.4,
          side: THREE.DoubleSide,
        }),
      ],
    };
  }
  const [baseG, bodyG, bandG] = coneParts.geo as [
    THREE.BufferGeometry,
    THREE.BufferGeometry,
    THREE.BufferGeometry,
  ];
  const [orange, white] = coneParts.mat as [THREE.Material, THREE.Material];
  const g = new THREE.Group();
  const base = new THREE.Mesh(baseG, orange);
  base.position.y = 0.015;
  const body = new THREE.Mesh(bodyG, orange);
  body.position.y = 0.24;
  const band = new THREE.Mesh(bandG, white);
  band.position.y = 0.25;
  band.scale.setScalar(1.02);
  g.add(base, body, band);
  return g;
}

/* ---------------------------------------------------------------- joueurs */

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
  // Glace lisse : elle reflète les lumières de la salle et reçoit l'ombre des joueurs.
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshPhysicalMaterial({
      map: tex,
      roughness: 0.32,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(s.length / 2, 0, s.width / 2);
  mesh.receiveShadow = true;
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
