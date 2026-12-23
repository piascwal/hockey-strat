import * as THREE from 'three';
import type { PlayerFrame, PuckState, TeamSide, Vec2 } from '@hockey-strat/engine';
import { FOCUS_COLOR } from '../board/colors';
import { LOOK, TAG, canvasTex, hash, smooth, type MyLook } from './look';
import {
  Outfit,
  clothMat,
  elbowPole,
  eyeMat,
  gearMat,
  hairMat,
  hasModel,
  limbFrame,
  modelReady,
  part,
  skinMat,
  tapedMat,
  type BoneName,
} from './model';
import { labelSprite } from './player';
import type { Snow } from './snow';

/**
 * Le hockeyeur : un enfant de 10 ans, modèle préparé dans Blender (model.ts). Ici, il bouge :
 * position de patineur genoux pliés et dos penché, foulée réglée sur la distance parcourue,
 * virages penchés, freinage qui fait de la neige, geste du tir, joie après un but, gardien qui
 * va chercher le palet. Les os de la tenue suivent des articulations calculées à chaque image.
 * Repère du corps : x = devant, y = haut, z = côté droit.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Mesures d'un enfant de 10 ans sur patins (m), celles du modèle : hanche debout, cuisse, tibia. */
const HIP = 0.86;
const THIGH = 0.355;
const SHIN = 0.364;
/** Bras et avant-bras (un peu plus longs que le modèle : la manche s'étire avec eux). */
const ARM = 0.25;
const FOREARM = 0.235;
/** Épaule et base du crâne, le long du dos (y) à partir du bassin. */
const SHOULDER = { x: 0, y: 0.363, z: 0.158 };
const SKULL = { x: 0.03, y: 0.53 };
/** Longueur de la palette. */
const BLADE = 0.27;
/** Distance (m) à la caméra sous laquelle on montre la version soignée (et au-delà, on la retire). */
const NEAR_IN = 9;
const NEAR_OUT = 11;

/** Cheveux des autres joueurs ; ceux de l'enfant sont cuivrés. */
const HAIR = ['#3a2a20', '#1d1714', '#7a5a38', '#5a3a26', '#a8875a', '#2a201b'];
const COPPER = '#c8683a';
const ringMat = new THREE.MeshBasicMaterial({ color: FOCUS_COLOR, side: THREE.DoubleSide });
let contactMat: THREE.MeshBasicMaterial | null = null;
/** Ombre de contact : foncée sous les patins, fondue sur les bords. */
function contactShade() {
  return (contactMat ??= new THREE.MeshBasicMaterial({
    map: canvasTex(128, 128, (g) => {
      const k = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      k.addColorStop(0, 'rgba(10,36,66,0.5)');
      k.addColorStop(0.45, 'rgba(10,36,66,0.26)');
      k.addColorStop(1, 'rgba(10,36,66,0)');
      g.fillStyle = k;
      g.fillRect(0, 0, 128, 128);
    }),
    transparent: true,
    depthWrite: false,
  }));
}
const contactGeo = new THREE.PlaneGeometry(1.25, 1.25);
const ringGeo = new THREE.RingGeometry(0.5, 0.535, 64);

const m4 = new THREE.Matrix4();
const ax = V(0, 0, 0);
const ay = V(0, 0, 0);
const az = V(0, 0, 0);
const UP = V(0, 1, 0);

/** Étire une pièce (hauteur 1) de a à b ; son devant (+x) regarde vers `fwd`. */
function span(
  o: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  fwd: THREE.Vector3,
  stretch = true,
) {
  ay.copy(b).sub(a);
  const len = ay.length() || 0.001;
  ay.divideScalar(len);
  ax.copy(fwd).addScaledVector(ay, -fwd.dot(ay));
  if (ax.lengthSq() < 1e-5) ax.set(0, 0, 1).addScaledVector(ay, -ay.z);
  ax.normalize();
  az.crossVectors(ax, ay);
  o.quaternion.setFromRotationMatrix(m4.makeBasis(ax, ay, az));
  o.position.copy(a).add(b).multiplyScalar(0.5);
  if (stretch) o.scale.y = len;
}

/** Genou ou coude : deux os de longueur fixe entre a et b, pliés du côté de `pole`. */
function joint(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3) {
  const dir = b.clone().sub(a);
  const far = dir.length() || 1e-3;
  dir.divideScalar(far);
  // Trop loin : le membre se tend tout droit.
  if (far >= l1 + l2) return a.clone().addScaledVector(dir, (far * l1) / (l1 + l2));
  const x = (l1 * l1 - l2 * l2 + far * far) / (2 * far);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return a.clone().addScaledVector(dir, x).addScaledVector(side, h);
}

export interface PuckView {
  pos: Vec2;
  state: PuckState;
}

/** Après un but : ceux qui ont marqué, ceux qui l'ont encaissé. */
export type Feeling = 'joy' | 'sorry' | null;

export interface Player3D {
  readonly group: THREE.Group;
  setRole(focus: boolean, firstPerson: boolean): void;
  update(pf: PlayerFrame): void;
  updateSimple(pos: Vec2, facing: number, moving: boolean): void;
  /** Avant chaque image : temps écoulé, palet (regard, arrêt du gardien) et émotion du moment. */
  watch(dt: number, puck: PuckView | null, feeling?: Feeling): void;
  /** Distance à la caméra (m) : version soignée de près, légère de loin. */
  detail(distance: number): void;
}

export class Skater implements Player3D {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private upper = new THREE.Group();
  private head = new THREE.Group();
  /** La tenue et ses os ; absente tant que le modèle se télécharge. */
  private outfit?: Outfit;
  private feet: THREE.Group[] = [new THREE.Group(), new THREE.Group()];
  private pads: THREE.Group[] = [];
  private gloves: THREE.Group[] = [];
  private shaft = new THREE.Group();
  private knob = new THREE.Group();
  private blade = new THREE.Group();
  private paddle?: THREE.Group;
  private blocker?: THREE.Group;
  private tag: THREE.Sprite;
  private ring: THREE.Mesh;
  private fine = false;
  private swaps: ((fine: boolean) => void)[] = [];
  private bone = new THREE.Matrix4();
  private behind = V(0, 0.9, 0);

  private dt = 0;
  private puck: PuckView | null = null;
  private feeling: Feeling = null;
  private last: Vec2 | null = null;
  private lastFacing = 0;
  private vel = { x: 0, y: 0 };
  private speed = 0;
  private phase: number;
  private clock: number;
  private lean = 0.35;
  private look = 0;
  private slide = 0;
  /** Freinage (0..1), son côté, et temps restant. */
  private brake = 0;
  private brakeFor = 0;
  private brakeSide = 1;
  private bank = 0;
  private back = 0;
  /** Geste après un tir ou une passe : 1 → 0. */
  private fling = 0;
  private carried = false;
  /** On voit par ses yeux. */
  private eyes = false;
  /** Côté où il tient sa crosse : 1 = droitier, -1 = gaucher. */
  private side = 1;
  private joy = 0;
  private sorry = 0;
  /** Où le palet va passer, vu du gardien (m vers sa droite). */
  private aim = 0;
  private puckWas: Vec2 | null = null;

  constructor(
    team: TeamSide,
    label: string,
    private goalie: boolean,
    id: string,
    me?: MyLook,
    private snow?: Snow,
  ) {
    const digits = me?.number || (/^\d+$/.test(label) ? label : goalie ? '1' : '9');
    this.phase = (hash(id) % 628) / 100;
    this.clock = this.phase * 3;
    this.brakeSide = hash(id) % 2 ? 1 : -1;
    this.head.position.set(SKULL.x, SKULL.y, 0);
    this.upper.add(this.head);
    this.body.add(this.upper, ...this.feet);
    this.body.rotation.order = 'YXZ';
    this.group.add(this.shaft, this.knob, this.blade);
    this.gloves = [new THREE.Group(), new THREE.Group()];
    if (goalie) {
      this.pads = [new THREE.Group(), new THREE.Group()];
      this.blocker = new THREE.Group();
      this.paddle = new THREE.Group();
      this.body.add(...this.pads);
      this.group.add(this.blocker, this.paddle);
    }
    for (const g of this.gloves) this.group.add(g);
    const dress = () => this.dress(team, digits, id, me);
    if (hasModel()) dress();
    else void modelReady.then(dress);

    const contact = new THREE.Mesh(contactGeo, contactShade());
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.008;
    this.ring = new THREE.Mesh(
      ringGeo,
      me?.tape ? new THREE.MeshBasicMaterial({ color: me.tape }) : ringMat,
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.014;
    this.ring.visible = false;
    this.tag = labelSprite(label, TAG[team]);
    this.tag.position.y = 1.95;
    this.group.add(contact, this.ring, this.body, this.tag);
  }

  private solid(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material) {
    const o = new THREE.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  }

  /** Le modèle est là : on habille le joueur, chaque pièce en version légère ou soignée. */
  private dress(team: TeamSide, digits: string, id: string, me?: MyLook) {
    const add = (parent: THREE.Object3D, name: string, m: THREE.Material, painted = true) => {
      const side = painted ? team : undefined;
      const o = this.solid(parent, part(name, this.fine, side), m);
      this.swaps.push((fine) => (o.geometry = part(name, fine, side)));
      return o;
    };
    const outfit = new Outfit(clothMat(team, digits, me?.name, !!me?.hero));
    this.outfit = outfit;
    this.swaps.push((fine) => outfit.detail(fine));
    this.group.add(outfit.mesh);

    add(this.head, 'tete', skinMat(), false);
    add(this.head, 'yeux', eyeMat(), false);
    if (this.goalie) add(this.head, 'masque', gearMat);
    else {
      add(this.head, 'casque', gearMat);
      add(this.head, 'grille', gearMat);
    }
    const hair = me?.hero ? COPPER : HAIR[hash(id) % HAIR.length]!;
    add(this.head, me?.hero ? 'cheveux_moi' : 'cheveux', hairMat(hair), false);
    for (const f of this.feet) add(f, 'patin', gearMat);
    this.gloves.forEach((g, i) => add(g, this.goalie && i === 1 ? 'mitaine' : 'gant', gearMat));
    this.pads.forEach((g, i) => {
      add(g, 'jambiere', gearMat);
      g.scale.z = i === 0 ? 1 : -1;
    });
    if (this.blocker) add(this.blocker, 'bouclier', gearMat);
    if (this.paddle) add(this.paddle, 'pale', gearMat).position.y = -0.5;
    const tape = tapedMat(me?.tape ?? (this.goalie ? LOOK.tape : LOOK.rubber));
    add(this.shaft, 'manche', gearMat);
    add(this.knob, 'embout', tape);
    const blade = add(this.blade, 'palette', tape);
    blade.position.x = -BLADE / 2;
    if (this.goalie) this.blade.scale.set(1.25, 1.5, 1.2);
  }

  setRole(focus: boolean, firstPerson: boolean) {
    const fp = focus && firstPerson;
    this.ring.visible = focus && !fp;
    this.tag.visible = !focus;
    this.body.visible = !fp;
    this.eyes = fp;
  }

  detail(distance: number) {
    const fine = distance < (this.fine ? NEAR_OUT : NEAR_IN);
    if (fine === this.fine) return;
    this.fine = fine;
    for (const swap of this.swaps) swap(fine);
  }

  /** Place un os de la tenue (repère du groupe, ou du corps si `inBody`). */
  private pose(
    name: BoneName,
    a: THREE.Vector3,
    b: THREE.Vector3,
    pole: THREE.Vector3,
    inBody: boolean,
    stretch = 1,
  ) {
    limbFrame(this.bone, a, b, pole, stretch);
    if (inBody) this.bone.premultiply(this.body.matrix);
    // Dans ses yeux : le corps est replié derrière la caméra, seules les manches restent.
    if (this.eyes && !name.startsWith('bras') && !name.startsWith('avant'))
      this.bone.makeScale(0, 0, 0).setPosition(this.behind);
    this.outfit?.pose(name, this.bone);
  }

  watch(dt: number, puck: PuckView | null, feeling: Feeling = null) {
    this.dt = dt;
    this.puck = puck;
    this.feeling = feeling;
  }

  update(pf: PlayerFrame) {
    // Le palet vient de quitter sa palette d'un coup sec : le geste continue vers l'avant.
    const s = this.puck?.state;
    if (this.carried && !pf.carrying && (s === 'shot' || s === 'pass')) this.fling = 1;
    this.carried = pf.carrying;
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

  private ease(rate: number) {
    return 1 - Math.exp(-this.dt * rate);
  }

  /** Vitesse, virage, freinage : ce que fait le joueur, déduit de ses déplacements. */
  private sense(pos: Vec2, facing: number) {
    const dt = this.dt;
    const dx = this.last ? pos.x - this.last.x : 0;
    const dy = this.last ? pos.y - this.last.y : 0;
    const step = Math.hypot(dx, dy);
    const spin = Math.atan2(Math.sin(facing - this.lastFacing), Math.cos(facing - this.lastFacing));
    this.last = { x: pos.x, y: pos.y };
    this.lastFacing = facing;
    if (dt > 0 && step <= 2) {
      const raw = Math.min(9, step / dt);
      // Vrai freinage : il ralentit fort en glissant encore (une pause l'arrête d'un coup).
      if (
        !this.goalie &&
        this.speed > 2 &&
        raw > 0.3 &&
        this.speed - raw > 1 &&
        this.brakeFor <= 0
      ) {
        this.brakeFor = 0.55;
        this.brakeSide = -this.brakeSide;
      }
      this.speed += (raw - this.speed) * this.ease(6);
      const k = this.ease(8);
      this.vel.x += (dx / dt - this.vel.x) * k;
      this.vel.y += (dy / dt - this.vel.y) * k;
      this.phase += step * 1.9;
      const turn = THREE.MathUtils.clamp(spin / dt, -4, 4);
      const want = THREE.MathUtils.clamp(this.speed * turn * 0.05, -0.34, 0.34);
      this.bank += (want - this.bank) * this.ease(4);
    } else if (step > 2) {
      this.speed = this.bank = this.brakeFor = 0;
      this.vel.x = this.vel.y = 0;
    }
    this.brakeFor -= dt;
    this.brake +=
      ((this.brakeFor > 0 ? 1 : 0) - this.brake) * this.ease(this.brakeFor > 0 ? 12 : 5);
    const ahead = this.vel.x * Math.cos(facing) + this.vel.y * Math.sin(facing);
    this.back += (smooth(0.4, 1.6, -ahead) - this.back) * this.ease(5);
    this.fling = Math.max(0, this.fling - dt / 0.55);
    const feel = (now: number, on: boolean, r: number) => now + ((on ? 1 : 0) - now) * this.ease(r);
    this.joy = feel(this.joy, this.feeling === 'joy', 6);
    this.sorry = feel(this.sorry, this.feeling === 'sorry', 3);
    this.clock += dt;
  }

  /** Corps : foulée, buste penché, tête tournée vers le palet, papillon du gardien. */
  private place(pos: Vec2, facing: number) {
    this.sense(pos, facing);
    this.behind.set(-Math.cos(facing) * 0.7, 0.9, -Math.sin(facing) * 0.7);
    const { joy, sorry, brake, bank, back } = this;
    this.group.position.set(pos.x, 0, pos.y);

    // Il se met en travers pour freiner ; le buste, lui, reste tourné vers le jeu.
    const skid = brake * 1.15 * this.brakeSide;
    this.body.rotation.set(bank, -facing - skid, 0);
    const bounce = this.goalie ? 0 : joy * Math.abs(Math.sin(this.clock * 7.5));
    this.body.position.y = bounce * 0.13;

    const go = this.goalie ? 0 : smooth(0.4, 4, this.speed) * (1 - brake) * (1 - joy * 0.8);
    const s = Math.sin(this.phase) * go;
    const breath = Math.sin(this.clock * 2.1);
    const p = this.puck;
    const far = p ? Math.hypot(p.pos.x - pos.x, p.pos.y - pos.y) : 99;
    const save = this.goalie && p?.state === 'shot' && far < 9;
    if (this.goalie) this.anticipate(pos, facing, save);
    this.slide += ((save ? 1 : 0) - this.slide) * this.ease(save ? 9 : 3.5);
    const b = this.slide;

    // Geste du tir : le poids passe sur l'avant, puis le buste se redresse.
    const swing = this.fling > 0 ? Math.sin(this.fling * Math.PI) : 0;
    const crouch =
      (this.goalie ? 0.17 : 0.13 + 0.06 * go) +
      brake * 0.11 +
      swing * 0.05 -
      0.004 * breath -
      joy * 0.07;
    const hip = THREE.MathUtils.lerp(HIP - crouch, 0.46, b);
    // Fesses en arrière, épaules en avant : le poids reste au-dessus des patins.
    const seat = -0.05 - 0.09 * go - brake * 0.06 - (this.goalie ? 0.05 * (1 - b) : 0) + joy * 0.05;
    const sway = s * 0.045;
    const bent = this.goalie
      ? 0.5 - b * 0.28 + sorry * 0.22
      : 0.6 + 0.26 * go * (1 - back * 0.55) + brake * 0.08 + sorry * 0.2;
    this.lean += (bent * (1 - joy * 0.9) - this.lean) * this.ease(5);
    this.upper.position.set(seat, hip, sway);
    // L'épaule de la main basse descend et avance vers la crosse.
    const tuck = this.goalie ? 0 : this.side * (1 - joy);
    this.upper.rotation.set(
      s * 0.09 + tuck * 0.07,
      s * 0.12 + skid * 0.85 + swing * 0.5 * this.side + tuck * 0.2,
      -this.lean,
    );
    this.upper.scale.y = 1 + breath * 0.006;

    // La tête reste droite et cherche le palet (sans se dévisser).
    let want = 0;
    if (p && far > 0.6 && far < 40) {
      const a = Math.atan2(p.pos.y - pos.y, p.pos.x - pos.x) - facing;
      want = THREE.MathUtils.clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.1, 1.1);
    }
    this.look += (want * (1 - joy) - this.look) * this.ease(7);
    this.head.rotation.set(
      -s * 0.09 - bank * 0.7 + joy * 0.08 * Math.sin(this.clock * 6),
      -this.look - tuck * 0.2,
      this.lean * 0.9 - (p && far < 1.6 ? 0.22 : 0.05) * (1 - joy) + joy * 0.16 - sorry * 0.5,
      'ZYX',
    );

    this.body.updateMatrix();
    this.upper.updateMatrix();
    // Bassin : entre les jambes et le dos, pour que le bas du maillot tombe bien.
    const seatP = V(seat, hip, sway);
    const spine = V(0, 1, 0).transformDirection(this.upper.matrix);
    const frontal = V(1, 0, 0).transformDirection(this.upper.matrix);
    const pelvis = V(-0.05, 1, 0).lerp(spine, 0.62).normalize();
    this.pose('buste', seatP, seatP.clone().add(spine), frontal, true);
    this.pose('bassin', seatP, seatP.clone().add(pelvis), V(1, 0, 0), true);

    const fwd = V(1, 0, 0);
    for (let i = 0; i < 2; i++) {
      const k = i === 0 ? -1 : 1;
      const push = Math.max(0, s * k) * (1 - back * 0.7); // jambe qui pousse, vers l'arrière et le côté
      const lift = Math.max(0, -s * k) * (1 - back);
      // À reculons, les patins dessinent des demi-lunes sans quitter la glace.
      const moon = back * (0.5 + 0.5 * Math.sin(this.phase + (k > 0 ? 0 : Math.PI))) * go;
      // En virage, la jambe extérieure passe devant l'autre.
      const cross = Math.max(0, -bank * k) * lift * 0.75;
      const stance = this.goalie ? 0.21 : 0.13 + 0.03 * go + brake * 0.05 + joy * 0.02;
      const hipP = V(seat - 0.006, hip + 0.005, k * 0.091 + sway);
      const ankle = V(
        -0.04 - push * 0.42 + lift * 0.2 + cross * 0.4 + brake * k * 0.12 * this.brakeSide,
        0.19 + lift * 0.05 + push * 0.04 + bounce * 0.05,
        k * (stance + push * 0.26 + moon * 0.2 - cross) - brake * 0.17 * this.brakeSide,
      );
      // Coup de jambe arrière pendant le tir.
      if (swing > 0 && k !== this.side) {
        ankle.x -= swing * 0.26;
        ankle.y += swing * 0.09;
      }
      // Le genou plie vers l'avant, un peu ouvert, au-dessus de la pointe du patin.
      const knee = joint(hipP, ankle, THIGH, SHIN, V(1, 0.15, k * 0.14));
      if (b > 0.001) {
        // Papillon : genoux sur la glace, jambières à plat vers les côtés.
        knee.lerp(V(0.14, 0.14, k * 0.13), b);
        ankle.lerp(V(-0.02, 0.14, k * 0.45), b);
      }
      const side = i === 0 ? 'G' : 'D';
      this.pose(`cuisse${side}`, hipP, knee, fwd, true, hipP.distanceTo(knee) / THIGH);
      this.pose(`tibia${side}`, knee, ankle, fwd, true, knee.distanceTo(ankle) / SHIN);
      const guard = this.pads[i];
      const foot = this.feet[i]!;
      if (guard) {
        // Debout : elle suit le tibia et couvre le genou ; en papillon : à plat, vers le côté.
        const low = V(ankle.x + 0.13, 0.05, ankle.z).lerp(V(0.1, 0.15, k * 0.76), b);
        const top = V(knee.x + 0.1, 0.72, knee.z).lerp(V(0.16, 0.16, k * 0.08), b);
        span(guard, low, top, fwd, false);
      }
      foot.position.set(ankle.x + 0.01, ankle.y - 0.19 + b * 0.03, ankle.z);
      foot.rotation.set(
        k * (b * 1.2 - push * 0.25) + brake * 0.3 * this.brakeSide,
        -k * (push * 0.6 + moon * 0.5 * Math.cos(this.phase) + (this.goalie ? 0.15 : 0.08)),
        -push * 0.35 - swing * (k !== this.side ? 0.6 : 0),
      );
    }
    this.group.updateMatrixWorld(true);
    this.scrape(pos, s);
  }

  /** La neige : une gerbe devant les lames au freinage, un éclat à chaque poussée. */
  private scrape(pos: Vec2, s: number) {
    if (!this.snow || this.dt <= 0) return;
    if (this.brake > 0.35 && this.brakeFor > 0.1)
      this.snow.spray(
        pos.x,
        pos.y,
        this.vel.x * 0.75,
        this.vel.y * 0.75,
        2.4,
        Math.max(1, Math.round(this.dt * 800)),
      );
    else if (!this.goalie && this.speed > 3 && Math.abs(s) > 0.93 && Math.random() < 0.35)
      this.snow.spray(
        pos.x - this.vel.x * 0.05,
        pos.y - this.vel.y * 0.05,
        -this.vel.x * 0.12,
        -this.vel.y * 0.12,
        0.7,
        1,
      );
  }

  /** Gardien : où le palet va-t-il passer ? Il avance la mitaine ou le bouclier de ce côté. */
  private anticipate(pos: Vec2, facing: number, save: boolean) {
    const p = this.puck?.pos;
    const was = this.puckWas;
    this.puckWas = p ? { x: p.x, y: p.y } : null;
    if (!p || !save) return;
    const f = { x: Math.cos(facing), y: Math.sin(facing) };
    const rel = { x: p.x - pos.x, y: p.y - pos.y };
    const ahead = rel.x * f.x + rel.y * f.y;
    let side = -rel.x * f.y + rel.y * f.x;
    if (was) {
      const v = { x: p.x - was.x, y: p.y - was.y };
      const close = -(v.x * f.x + v.y * f.y);
      if (close > 1e-3 && ahead > 0.4) side += ((-v.x * f.y + v.y * f.x) / close) * (ahead - 0.4);
    }
    this.aim += (THREE.MathUtils.clamp(side, -0.85, 0.85) - this.aim) * this.ease(14);
  }

  /** Mains sur la crosse, coudes souples, palette posée où le moteur l'a mise. */
  private hold(pos: Vec2, facing: number, hand2: Vec2, blade2: Vec2) {
    const f = V(Math.cos(facing), 0, Math.sin(facing));
    const right = V(-f.z, 0, f.x);
    const drop = this.slide * 0.2;
    const top = V(
      hand2.x - pos.x,
      (this.goalie ? 0.9 : 0.86 - 0.07 * smooth(1, 5, this.speed)) - drop,
      hand2.y - pos.y,
    );
    const tip = V(blade2.x - pos.x, 0.045, blade2.y - pos.y);
    const local = (o: THREE.Object3D, p: THREE.Vector3) =>
      this.group.worldToLocal(o.localToWorld(p));
    const shoulders = [-1, 1].map((k) =>
      local(this.upper, V(SHOULDER.x, SHOULDER.y, k * SHOULDER.z)),
    );
    // Dans ses yeux, les épaules restent hors de l'image : on ne voit que ses avant-bras.
    if (this.eyes) for (const sh of shoulders) sh.addScaledVector(f, -0.32).add(V(0, -0.12, 0));
    // Un droitier a la main droite en bas de la crosse et la gauche tout en haut, devant lui.
    const sideways = top.x * right.x + top.z * right.z;
    this.side = sideways < 0 ? -1 : 1;
    if (!this.goalie)
      top.addScaledVector(right, -sideways + this.side * 0.02).addScaledVector(f, 0.08);
    const nearSide = this.goalie ? this.side : -this.side;
    const near = nearSide < 0 ? 0 : 1;

    // Geste du tir : la palette monte et file vers la cible, puis revient sur la glace.
    if (this.fling > 0) {
      const w = Math.sin(this.fling * Math.PI);
      tip.y += w * 0.68;
      tip.addScaledVector(f, w * 0.22).addScaledVector(right, -w * 0.3 * this.side);
      top.addScaledVector(f, w * 0.12);
      top.y += w * 0.05;
    }
    // But : la crosse en l'air, l'autre poing levé.
    const cheer = this.goalie ? 0 : this.joy;
    const wave = Math.sin(this.clock * 7.5);
    if (cheer > 0.01) {
      const hop = this.body.position.y;
      top.lerp(
        V(0, 1.64 + hop, 0)
          .addScaledVector(f, 0.12)
          .addScaledVector(right, nearSide * 0.34),
        cheer,
      );
      tip.lerp(
        V(0, 2.5 + hop, 0)
          .addScaledVector(f, 0.42 + wave * 0.12)
          .addScaledVector(right, nearSide * (0.72 + wave * 0.1)),
        cheer,
      );
    }

    // Tir côté bouclier : la main et toute la crosse vont vers le palet.
    if (this.goalie)
      top.addScaledVector(
        right,
        nearSide * this.slide * THREE.MathUtils.clamp(this.aim * nearSide * 0.5, 0, 0.3),
      );

    const flat = V(tip.x - top.x, 0, tip.z - top.z).normalize();
    // En l'air, la palette prolonge le manche ; sur la glace, elle reste à plat.
    const tilt = Math.max(cheer * 0.95, this.fling > 0 ? Math.sin(this.fling * Math.PI) * 0.35 : 0);
    const reach = V(flat.x * Math.cos(tilt), Math.sin(tilt), flat.z * Math.cos(tilt));
    const heel = tip.clone().addScaledVector(reach, -(BLADE / 2) * this.blade.scale.x * 0.92);
    const along = heel.clone().sub(top);
    const butt = top.clone().addScaledVector(along, -0.11);
    span(this.shaft, butt, heel, flat);
    span(this.knob, butt, butt.clone().addScaledVector(along, 0.11), flat);
    // Manche et embout sont modélisés de 0 à 1, pas centrés.
    this.shaft.position.copy(butt);
    this.knob.position.copy(butt);
    this.blade.scale.z = Math.abs(this.blade.scale.x) * -this.side;
    this.blade.position.copy(tip);
    this.blade.rotation.set(0, -Math.atan2(flat.z, flat.x), tilt, 'YXZ');

    // Main basse : aussi loin que le bras le permet, sans jamais l'étirer.
    const low = top.clone();
    const lowShoulder = shoulders[1 - near]!;
    for (let q = 0.44; q > 0.17; q -= 0.01) {
      low.copy(top).addScaledVector(along, q);
      if (lowShoulder.distanceTo(low) < (ARM + FOREARM) * 0.96 + 0.05) break;
    }
    if (cheer > 0.01)
      low.lerp(
        V(0, 1.66 + this.body.position.y - wave * 0.06, 0)
          .addScaledVector(f, 0.12)
          .addScaledVector(right, -nearSide * 0.42),
        cheer,
      );
    const grips: [THREE.Vector3, THREE.Vector3] = near === 0 ? [top, low] : [low, top];
    if (this.goalie && this.paddle && this.blocker) {
      // Gardien : une seule main sur la crosse (bouclier), la mitaine ouverte de l'autre côté.
      const stickHand = top.clone().addScaledVector(along, 0.3);
      const save = this.slide;
      const toMitt = -this.aim * nearSide; // > 0 : le palet vient côté mitaine
      const reachOut = save * smooth(0.02, 0.2, toMitt);
      span(this.paddle, stickHand.clone().addScaledVector(along, 0.12), heel, f);
      const mitt = V(0, 0.82 - drop * 0.5 - this.sorry * 0.2, 0)
        .addScaledVector(f, 0.46)
        .addScaledVector(right, -nearSide * 0.42);
      mitt.lerp(
        V(0, 0.42, 0)
          .addScaledVector(f, 0.5)
          .addScaledVector(right, -nearSide * THREE.MathUtils.clamp(toMitt, 0.3, 0.78)),
        reachOut,
      );
      grips[near] = stickHand;
      grips[1 - near] = mitt;
      this.blocker.position.copy(stickHand).addScaledVector(f, 0.085);
      this.blocker.position.y += 0.05;
      this.blocker.rotation.y = -facing;
    }
    shoulders.forEach((sh, i) => {
      const k = i === 0 ? -1 : 1;
      const grip = grips[i as 0 | 1];
      const onStick = !this.goalie || i === near;
      // Poignet : un peu en retrait de la prise, vers l'épaule.
      const back = sh.clone().sub(grip).normalize();
      const wrist = grip.clone().addScaledVector(back, 0.055);
      // Mitaine : la main entre par derrière, sous la poche.
      if (!onStick)
        wrist
          .copy(grip)
          .addScaledVector(f, -0.15)
          .add(V(0, -0.09, 0));
      const elbow = joint(
        sh,
        wrist,
        ARM,
        FOREARM,
        V(0, -0.75 + cheer * 0.5, 0)
          .addScaledVector(right, k * 0.75)
          .addScaledVector(f, -0.35),
      );
      const fore = elbow.clone().sub(wrist).normalize();
      const s2 = i === 0 ? 'G' : 'D';
      const pole = elbowPole(sh, elbow, wrist);
      // Bras presque tendu : le coude garde un côté, la manche ne se tord pas.
      pole.addScaledVector(right, k * 0.02).add(V(0, -0.02, 0));
      this.pose(`bras${s2}`, sh, elbow, pole, false, sh.distanceTo(elbow) / 0.205);
      this.pose(`avant${s2}`, elbow, wrist, pole, false, elbow.distanceTo(wrist) / 0.204);
      const hand = this.gloves[this.goalie ? (onStick ? 0 : 1) : i]!;
      if (onStick) {
        // Main du haut : le pouce vers la palette ; main du bas : le pouce vers le haut.
        const up = i === near ? 0.05 : -0.05;
        span(
          hand,
          grip.clone().addScaledVector(along, -up),
          grip.clone().addScaledVector(along, up),
          fore.negate(),
          false,
        );
        hand.scale.set(0.9, 0.9, k < 0 ? 0.9 : -0.9); // la main droite est le miroir de la gauche
      } else {
        span(hand, grip, grip.clone().add(UP), f, false);
        hand.scale.z = -nearSide * -1;
      }
      hand.position.copy(grip);
    });
  }
}
