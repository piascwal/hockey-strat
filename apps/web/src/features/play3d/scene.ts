import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Frame, PlayerFrame, RosterEntry, SurfaceSpec, Vec2 } from '@hockey-strat/engine';
import { STICK, type Marker } from '@hockey-strat/engine';
import { FOCUS_COLOR } from '../board/colors';
import { Hall, buildBoards, buildGoal, buildIce } from './arena';
import { LOOK, type MyLook } from './look';
import { ChoiceMarks } from './choiceMarks';
import { bestAngle, fitFromAbove, type ChoiceAim, type FitInput, type Insets } from './choiceView';
import { modelReady } from './model';
import { ReachZone3D } from './player';
import { Skater, type Feeling, type Player3D } from './skater';
import { Snow } from './snow';
import type { ExtraFrame } from './crowd';

/**
 * Rendu 3D (three.js) d'une image du moteur, caméra derrière le joueur coaché.
 * Repère : x du moteur → X, y du moteur → Z, la hauteur est Y.
 * Les hockeyeurs sont dans skater.ts (leur modèle : model.ts), la salle dans arena.ts, la glace
 * et ses reflets dans ice.ts, les couleurs communes dans look.ts.
 */

const at = (p: Vec2, h = 0) => new THREE.Vector3(p.x, h, p.y);

/** Le palet est-il au fond de la cage ? */
const inNet = (g: { x: number; y: number; half: number; depth: number }, p?: Vec2) =>
  !!p &&
  Math.abs(p.y - g.y) < g.half &&
  (p.x - g.x) * Math.sign(g.depth) > 0.05 &&
  Math.abs(p.x - g.x) < Math.abs(g.depth) + 0.2;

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

export const CAMERA_BEHIND: CameraOptions = { back: 4.1, height: 2.9, ahead: 3.6, hfov: 84 };
export const CAMERA_EYES: CameraOptions = { back: 0.5, height: 2, ahead: 3.2, hfov: 100 };

/** Limites du zoom à deux doigts. En écartant tout, la caméra monte au-dessus du jeu. */
export const ZOOM_MIN = 0.35;
export const ZOOM_MAX = 3;
/** Caméra tout en haut du zoom arrière. */
const SKY = { back: 9, height: 13, ahead: 3 };
/** Champ vertical (degrés) quand la caméra a pris de la hauteur pour un choix. */
const ABOVE_FOV = 58;
/** Hauteur (m) sous laquelle tout reste dessiné quand la caméra est haute (joueurs, bandes). */
const CLEAR_BELOW = 4;

/** Moment du choix : la caméra monte et cadre tout ce qui compte. */
export interface ChoiceShot {
  readonly aims: readonly ChoiceAim[];
  /** Choix touché une première fois. */
  readonly picked: string | null;
  /** Les choix sont peints sur la glace (après la montée de la caméra). */
  readonly shown: boolean;
  /** Points à garder dans l'écran. */
  readonly points: readonly Vec2[];
  readonly insets: Insets;
}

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
  /** Pendant un choix : vue en hauteur et choix peints sur la glace. */
  choice?: ChoiceShot;
  /** Plots posés sur la glace (exercices, stratégies). */
  markers?: readonly Marker[];
  /** Regard tourné par l'enfant (radians, + = vers la droite du joueur). */
  yaw: number;
  /** Zoom de la caméra (1 = normal, 2 = deux fois plus près). */
  zoom?: number;
}

/** Durée (s) du mouvement de caméra vers un choix. */
const FLIGHT = 0.8;
const UP = new THREE.Vector3(0, 1, 0);

interface ChoiceHold {
  points: readonly Vec2[];
  eyes: boolean;
  w: number;
  h: number;
  angle: number;
  fov: number;
  /** Cadrage en hauteur ; null dans ses yeux. */
  fit: { pos: THREE.Vector3; look: THREE.Vector3 } | null;
  from: { pos: THREE.Vector3; look: THREE.Vector3; fov: number };
  /** Avancement du mouvement (0 à 1). */
  t: number;
}

/** Écart d'angle le plus court (radians). */
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Rejoint `to` en douceur et s'y arrête vraiment (sinon l'image tremble sans fin). */
const settle = (v: number, to: number, k: number) =>
  Math.abs(to - v) < 0.002 ? to : v + (to - v) * (1 - Math.exp(-k));

export class Rink3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
  private players = new Map<string, Player3D>();
  private cones = new Map<string, THREE.Group>();
  private zones = new Map<string, { zone: ReachZone3D; team: RosterEntry['team'] }>();
  private puck: THREE.Group;
  private marks: ChoiceMarks;
  private snow = new Snow();
  private sides = new Map<string, RosterEntry['team']>();
  private goalies: string[] = [];
  private size = { w: 1, h: 1 };
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private snapped = false;
  private yaw = 0;
  private angle = 0;
  private lastTime = 0;
  private hfov = CAMERA_BEHIND.hfov;
  private hall: Hall;
  private ice: ReturnType<typeof buildIce>;
  private gone = false;
  private goals: {
    x: number;
    y: number;
    half: number;
    depth: number;
    lamp: THREE.MeshBasicMaterial;
  }[] = [];
  private envMap: THREE.Texture;
  private sun: THREE.DirectionalLight;

  constructor(
    canvas: HTMLCanvasElement,
    private surface: SurfaceSpec,
    roster: readonly RosterEntry[],
    /** Numéro et couleur de ruban de l'enfant. */
    private my: MyLook = {},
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
    this.scene.background = new THREE.Color(LOOK.night);
    this.scene.fog = new THREE.Fog(LOOK.night, 60, 150);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.75;

    this.scene.add(new THREE.HemisphereLight('#ffffff', '#cfdcea', 0.35));
    this.sun = new THREE.DirectionalLight('#fff4e6', 2.6);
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
    const fill = new THREE.DirectionalLight('#dfe8ff', 0.35);
    fill.position.set(-surface.length / 2, 12, surface.width);
    this.scene.add(fill);

    this.hall = new Hall(surface);
    this.ice = buildIce(surface);
    void this.hall.ready.then(() => this.reflectHall());
    this.scene.add(this.ice, buildBoards(surface), this.hall.group);
    for (const g of surface.goals) {
      const { group, lamp } = buildGoal(g);
      this.scene.add(group);
      this.goals.push({ ...g.center, half: g.mouthWidth / 2, depth: g.depth, lamp });
    }

    for (const r of roster) {
      const m = new Skater(
        r.team,
        r.label,
        r.role === 'goalie',
        r.id,
        r.focus ? { ...this.my, hero: true } : undefined,
        this.snow,
      );
      this.players.set(r.id, m);
      this.sides.set(r.id, r.team);
      if (r.role === 'goalie') this.goalies.push(r.id);
      this.scene.add(m.group);
      const zone = new ReachZone3D(r.team, r.reach, STICK.dekeMargin);
      zone.group.visible = false;
      this.zones.set(r.id, { zone, team: r.team });
      this.scene.add(zone.group);
    }
    this.puck = buildPuck();
    this.scene.add(this.puck, this.snow.points);

    this.marks = new ChoiceMarks(this.my.tape ?? FOCUS_COLOR);
    this.scene.add(this.marks.group);
  }

  /** Les images de la salle sont là : ses lampes et ses couleurs éclairent l'équipement. */
  private reflectHall() {
    if (this.gone) return;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const { length, width } = this.surface;
    const next = pmrem.fromScene(this.hall.mirrorScene(), 0.01, 0.1, 200, {
      position: new THREE.Vector3(length / 2, 1.4, width / 2),
    });
    pmrem.dispose();
    this.envMap.dispose();
    this.envMap = next.texture;
    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.62;
  }

  resize(w: number, h: number) {
    this.size = { w: Math.max(1, w), h: Math.max(1, h) };
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  private playFov() {
    // FOV horizontal constant → FOV vertical selon le format de l'écran (portrait / paysage).
    const hf = THREE.MathUtils.degToRad(this.hfov);
    const vf = 2 * Math.atan(Math.tan(hf / 2) / this.camera.aspect);
    // En portrait, on limite la hauteur du champ (sinon trop de plafond) : les joueurs hors
    // de l'écran sont signalés sur les bords.
    return Math.max(50, Math.min(72, THREE.MathUtils.radToDeg(vf)));
  }

  /** Recaler la caméra sans glissement (recommencer, revoir). */
  snap() {
    this.snapped = false;
  }

  render(input: SceneInput, now: number) {
    const dt = this.lastTime ? Math.min(0.1, (now - this.lastTime) / 1000) : 0;
    this.easeLoad(dt);
    this.lastTime = now;
    const { frame } = input;
    const scored = this.goals.find((g) => inNet(g, frame.puck?.pos));
    const winners = scored && this.scorers(frame, scored);
    const mood = (team?: RosterEntry['team']): Feeling =>
      !winners || !team ? null : team === winners ? 'joy' : 'sorry';

    for (const [id, m] of this.players) {
      const pf = frame.players[id];
      m.group.visible = !!pf;
      m.watch(dt, frame.puck, mood(this.sides.get(id)));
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
        m = new Skater(e.team, e.label, !!e.goalie, e.id, undefined, this.snow);
        this.players.set(e.id, m);
        this.sides.set(e.id, e.team);
        this.scene.add(m.group);
      }
      m.updateSimple(e.pos, e.facing, e.moving);
    }

    if (frame.puck) {
      this.puck.visible = true;
      const air = frame.puck.state === 'shot' ? 0.06 : 0;
      this.puck.position.copy(at(frame.puck.pos, 0.02 + air));
    } else this.puck.visible = false;

    for (const g of this.goals)
      g.lamp.color.set(g === scored && now % 500 < 300 ? '#ff4a35' : '#7a1712');
    this.hall.update(dt, !!scored);
    this.snow.update(dt);

    this.syncCones(input.markers ?? []);
    this.marks.update(
      input.choice?.aims ?? [],
      input.choice?.picked ?? null,
      !!input.choice?.shown,
      now,
    );
    this.updateCamera(input, dt);
    this.refine();
    // Ombres nettes là où l'on regarde : la zone d'ombre suit le joueur suivi.
    const c = this.focusFrame(frame)?.pos ?? frame.puck?.pos ?? { x: 30, y: 15 };
    this.sun.target.position.set(c.x, 0, c.y);
    this.sun.position.set(c.x - 4, 20, c.y + 6);
    this.sun.target.updateMatrixWorld();
    this.draw();
  }

  /** Tout est chargé : salle, modèle des joueurs. */
  get ready(): Promise<unknown> {
    return Promise.all([this.hall.ready, modelReady]);
  }

  /** Dessine le reflet dans la glace, puis l'image. */
  draw() {
    this.ice.reflect(this.renderer, this.scene, this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  /** Visages détaillés pour les joueurs proches de la caméra, légers pour les autres. */
  refine() {
    for (const m of this.players.values())
      if (m.group.visible)
        m.detail(m.group.position.distanceTo(this.camera.position) / this.camera.zoom);
  }

  /** Qui vient de marquer : l'équipe qui ne garde pas cette cage. */
  private scorers(frame: Frame, goal: Vec2): RosterEntry['team'] {
    const near = this.goalies
      .filter((id) => frame.players[id])
      .map((id) => ({
        id,
        d: Math.hypot(frame.players[id]!.pos.x - goal.x, frame.players[id]!.pos.y - goal.y),
      }))
      .sort((a, b) => a.d - b.d)[0];
    const keeper = near && near.d < 12 ? this.sides.get(near.id) : undefined;
    // Sans gardien : chez nous, on attaque toujours vers la droite.
    return keeper
      ? keeper === 'home'
        ? 'away'
        : 'home'
      : goal.x > this.surface.length / 2
        ? 'home'
        : 'away';
  }

  private frames = 0;
  private spent = 0;
  /** Téléphone à la peine (moins de 36 images par seconde) : image un peu moins fine, plus fluide. */
  private easeLoad(dt: number) {
    if (dt <= 0 || dt >= 0.1) return;
    this.spent += dt;
    if (++this.frames < 70) return;
    const ratio = this.renderer.getPixelRatio();
    if (this.spent / this.frames > 1 / 36 && ratio > 1)
      this.renderer.setPixelRatio(Math.max(1, ratio * 0.8));
    this.frames = this.spent = 0;
  }

  private focusId?: string;

  private focusFrame(frame: Frame): PlayerFrame | undefined {
    return this.focusId ? frame.players[this.focusId] : undefined;
  }

  private updateCamera(input: SceneInput, dt: number) {
    this.focusId = input.focusId;
    this.hfov = input.camera.hfov;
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
    if (input.choice) {
      this.holdChoice(input, input.choice, base, target, jump, dt);
      return;
    }
    this.hold = null;
    if (jump) {
      this.angle = target;
      this.yaw = input.yaw;
      this.snapped = true;
    } else {
      this.angle += turn(this.angle, target) * (1 - Math.exp(-dt * 3));
      this.yaw += (input.yaw - this.yaw) * (1 - Math.exp(-dt * 12));
    }
    const zoom = (this.zoom = input.zoom ?? 1);
    const { pos, look, eyes } = this.follow(input.camera, base, this.angle + this.yaw, zoom);
    this.setLens(this.playFov(), input.camera.back < 1 ? Math.max(1, zoom) : 1, dt, jump);
    if (jump) {
      this.camPos.copy(pos);
      this.camLook.copy(look);
    } else {
      // Hauteur, recul (changement de caméra) : transition douce.
      const k = 1 - Math.exp(-dt * 8);
      this.camPos.lerp(pos, k);
      this.camLook.lerp(look, k);
    }
    this.aimCamera();
    // Vue « dans ses yeux » : on ne voit plus que ses bras et sa crosse.
    for (const [id, m] of this.players) m.setRole(id === input.focusId, eyes);
  }

  /** Où est la caméra quand elle suit un joueur, dans une direction et avec un zoom donnés. */
  private follow(camera: CameraOptions, base: Vec2, a: number, zoom: number) {
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const c = this.zoomed(camera, zoom);
    // Un peu au-dessus de l'épaule droite : le joueur ne cache pas le palet.
    const side = c.side ?? (c.back > 1 ? 0.8 : 0);
    const rx = -dy * side;
    const ry = dx * side;
    const pos = new THREE.Vector3(base.x - dx * c.back + rx, c.height, base.y - dy * c.back + ry);
    // La caméra reste au-dessus de la glace : jamais assise au milieu du public.
    pos.x = THREE.MathUtils.clamp(pos.x, 0.4, this.surface.length - 0.4);
    pos.z = THREE.MathUtils.clamp(pos.z, 0.4, this.surface.width - 0.4);
    const look = new THREE.Vector3(
      base.x + dx * c.ahead + rx,
      c.lookHeight ?? 0,
      base.y + dy * c.ahead + ry,
    );
    return { pos, look, eyes: c.back < 1 };
  }

  private hold: ChoiceHold | null = null;
  private zoom = 1;
  /** La caméra telle qu'elle sera une fois posée : sert à donner aux choix une place fixe. */
  private restCam = new THREE.PerspectiveCamera();

  /** Le cadrage du choix en cours ; un nouvel objet quand il change (vue, taille de l'écran). */
  get choiceFrame(): object | null {
    return this.hold;
  }
  /** La caméra est arrivée : les choix peuvent apparaître. */
  get arrived(): boolean {
    return !!this.hold && this.hold.t >= 1;
  }

  /**
   * Pendant un choix, la caméra va se poser à un endroit calculé une seule fois, puis ne bouge
   * plus toute seule. Glisser ou pincer la déplace autour de cet endroit.
   */
  private holdChoice(
    input: SceneInput,
    shot: ChoiceShot,
    base: Vec2,
    ahead: number,
    jump: boolean,
    dt: number,
  ) {
    const eyes = input.camera.back < 1;
    const { w, h } = this.size;
    const old = this.hold;
    let hold = old;
    if (
      !hold ||
      hold.points !== shot.points ||
      hold.eyes !== eyes ||
      hold.w !== w ||
      hold.h !== h
    ) {
      // Écran redimensionné : même mouvement, nouveau cadrage. Sinon, on part d'où l'on est.
      const same = !!old && old.points === shot.points && old.eyes === eyes;
      const angle = eyes ? ahead : bestAngle(this.fitInput(shot, ahead));
      const fit = eyes ? null : fitFromAbove(this.fitInput(shot, angle));
      hold = {
        points: shot.points,
        eyes,
        w,
        h,
        angle,
        fov: eyes ? this.playFov() : ABOVE_FOV,
        fit: fit && {
          pos: new THREE.Vector3(fit.pos.x, fit.pos.y, fit.pos.z),
          look: new THREE.Vector3(fit.look.x, 0, fit.look.z),
        },
        from: same
          ? old.from
          : { pos: this.camPos.clone(), look: this.camLook.clone(), fov: this.camera.fov },
        t: same ? old.t : 0,
      };
      this.hold = hold;
      const rest = this.choicePose(hold, input.camera, base, 0, 1);
      this.restCam.fov = hold.fov;
      this.restCam.aspect = this.camera.aspect;
      this.restCam.position.copy(rest.pos);
      this.restCam.lookAt(rest.look);
      this.restCam.updateProjectionMatrix();
      this.restCam.updateMatrixWorld();
    }
    const wanted = input.zoom ?? 1;
    if (jump) {
      hold.t = 1;
      this.yaw = input.yaw;
      this.zoom = wanted;
      this.snapped = true;
    } else {
      hold.t = Math.min(1, hold.t + dt / FLIGHT);
      this.yaw = settle(this.yaw, input.yaw, dt * 12);
      this.zoom = settle(this.zoom, wanted, dt * 12);
    }
    this.angle = hold.angle;
    const goal = this.choicePose(hold, input.camera, base, this.yaw, this.zoom);
    const k = THREE.MathUtils.smootherstep(hold.t, 0, 1);
    this.camPos.lerpVectors(hold.from.pos, goal.pos, k);
    this.camLook.lerpVectors(hold.from.look, goal.look, k);
    this.camera.fov = hold.from.fov + (hold.fov - hold.from.fov) * k;
    this.camera.zoom = eyes ? Math.max(1, this.zoom) : 1;
    this.camera.updateProjectionMatrix();
    this.aimCamera();
    for (const [id, m] of this.players) m.setRole(id === input.focusId, goal.eyes && hold.t > 0.6);
  }

  private choicePose(
    hold: ChoiceHold,
    camera: CameraOptions,
    base: Vec2,
    yaw: number,
    zoom: number,
  ) {
    if (!hold.fit) return this.follow(camera, base, hold.angle + yaw, zoom);
    // Vue en hauteur : on tourne autour du point regardé, et pincer rapproche ou éloigne.
    const { pos, look } = hold.fit;
    const arm = pos
      .clone()
      .sub(look)
      .applyAxisAngle(UP, -yaw)
      .multiplyScalar(1 / THREE.MathUtils.clamp(zoom, 0.6, 2.2));
    return { pos: arm.add(look), look: look.clone(), eyes: false };
  }

  private fitInput(shot: ChoiceShot, angle: number): FitInput {
    return {
      points: shot.points,
      angle,
      vfov: THREE.MathUtils.degToRad(ABOVE_FOV),
      size: this.size,
      insets: shot.insets,
      surface: this.surface,
    };
  }

  private aimCamera() {
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.growTags();
    // Caméra haute : la charpente et les lampes qui passeraient devant elle ne sont pas dessinées.
    const near = Math.max(0.1, (this.camPos.y - CLEAR_BELOW) * 0.75);
    if (Math.abs(near - this.camera.near) > 0.01) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Les numéros au-dessus des joueurs grandissent avec la hauteur : « le 9 » reste lisible. */
  private growTags() {
    const k = THREE.MathUtils.clamp(this.camPos.y / 7, 1, 2.4);
    for (const m of this.players.values())
      for (const o of m.group.children) {
        if (!(o instanceof THREE.Sprite)) continue;
        const base = (o.userData.base ??= { w: o.scale.x, h: o.scale.y, y: o.position.y }) as {
          w: number;
          h: number;
          y: number;
        };
        o.scale.set(base.w * k, base.h * k, 1);
        o.position.y = base.y + (base.h * (k - 1)) / 2;
      }
  }

  /** Champ et grossissement, sans à-coup quand la caméra monte ou redescend. */
  private setLens(fov: number, zoom: number, dt: number, jump: boolean) {
    const next = jump ? fov : this.camera.fov + (fov - this.camera.fov) * (1 - Math.exp(-dt * 6));
    if (Math.abs(next - this.camera.fov) < 1e-3 && this.camera.zoom === zoom) return;
    this.camera.fov = next;
    this.camera.zoom = zoom;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Zoom à deux doigts. En rapprochant, la caméra avance vers le joueur et descend à sa hauteur :
   * on peut l'admirer de près (dans ses yeux, c'est le champ qui se resserre). En écartant, elle
   * monte pour de bon au-dessus du jeu, dans les deux vues.
   */
  private zoomed(c: CameraOptions, zoom: number): CameraOptions {
    const mix = (a: number, b: number, k: number) => a + (b - a) * k;
    if (zoom < 1) {
      const up = THREE.MathUtils.clamp((1 - zoom) / (1 - ZOOM_MIN), 0, 1);
      return {
        ...c,
        back: mix(c.back, SKY.back, up),
        height: mix(c.height, SKY.height, up),
        ahead: mix(c.ahead, SKY.ahead, up),
      };
    }
    if (c.back < 1 || zoom === 1) return c;
    const k = THREE.MathUtils.clamp((zoom - 1) / (ZOOM_MAX - 1), 0, 1);
    const near = 1 - Math.pow(1 - k, 1.6);
    return {
      ...c,
      back: mix(c.back, 1.7, near),
      height: mix(c.height, 1.35, near),
      ahead: mix(c.ahead, 0, near),
      lookHeight: mix(c.lookHeight ?? 0, 0.85, near),
      side: mix(c.side ?? 0.8, 0, near),
    };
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
  projectNdc(p: Vec2, height: number, rest = false): { x: number; y: number; behind: boolean } {
    const cam = rest ? this.restCam : this.camera;
    const v = at(p, height).applyMatrix4(cam.matrixWorldInverse);
    const behind = v.z > 0;
    const n = at(p, height).project(cam);
    return { x: behind ? -n.x : n.x, y: behind ? -n.y : n.y, behind };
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
    this.gone = true;
    this.ice.free();
    this.scene.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          (m as THREE.MeshStandardMaterial).map?.dispose();
          (m as THREE.MeshStandardMaterial).bumpMap?.dispose();
          m.dispose();
        }
      }
    });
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
    new THREE.RingGeometry(0.115, 0.14, 40),
    new THREE.MeshBasicMaterial({ color: FOCUS_COLOR, transparent: true, opacity: 0.8 }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.005;
  g.add(puck, halo);
  return g;
}
