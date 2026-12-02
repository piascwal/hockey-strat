import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PlayerFrame, TeamSide, Vec2 } from '@hockey-strat/engine';
import { TEAM_COLORS } from '../board/colors';
import {
  SKIN,
  STICK_SHAFT,
  WHITE,
  geo,
  labelSprite,
  mat,
  numberMaterial,
  ringMat,
  setBetween,
  shadowMat,
} from './player';

/**
 * Hockeyeur à partir d'un vrai corps humain articulé (squelette) :
 * « Superhero Male » de Quaternius (CC0, public/models/CREDITS.txt), allégé pour le web.
 * On l'habille en hockeyeur (casque, maillot ample numéroté, culotte, bas, patins, gants)
 * et on le pose image par image : genoux fléchis, buste penché, foulée de patinage,
 * bras qui tiennent la crosse calculée par le moteur (cinématique inverse à deux os).
 *
 * Repère du modèle : y = haut, +z = devant, +x = gauche du joueur (pose en T).
 */

export interface Player3D {
  readonly group: THREE.Group;
  setRole(focus: boolean, firstPerson: boolean): void;
  update(pf: PlayerFrame): void;
  updateSimple(pos: Vec2, facing: number, moving: boolean): void;
}

const MODEL_URL = `${import.meta.env.BASE_URL}models/hockeyeur.glb`;
const BODY_MESH = 'SuperHero_Male';

/* ---------------------------------------------------------------- chargement */

export interface RigTemplate {
  scene: THREE.Object3D;
  /** Partie de l'équipement de chaque sommet du corps (voir Region). */
  regions: Uint8Array;
}

const enum Region {
  Skin,
  Jersey,
  Glove,
  Pants,
  Sock,
  Stripe,
  Skate,
}

let loading: Promise<RigTemplate | null> | null = null;

/** Charge le modèle une fois (≈ 180 Ko). En cas d'échec, on garde les joueurs simples. */
export function loadRig(): Promise<RigTemplate | null> {
  loading ??= new GLTFLoader()
    .loadAsync(MODEL_URL)
    .then((g) => prepare(g.scene))
    .catch(() => null);
  return loading;
}

function prepare(scene: THREE.Object3D): RigTemplate {
  scene.updateMatrixWorld(true);
  const body = scene.getObjectByName(BODY_MESH) as THREE.SkinnedMesh;
  body.skeleton.update();
  const pos = body.geometry.getAttribute('position');
  const si = body.geometry.getAttribute('skinIndex');
  const sw = body.geometry.getAttribute('skinWeight');
  const names = body.skeleton.bones.map((b) => b.name);
  const regions = new Uint8Array(pos.count);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    body.applyBoneTransform(i, v);
    let best = 0;
    let bw = -1;
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k);
      if (w > bw) {
        bw = w;
        best = si.getComponent(i, k);
      }
    }
    regions[i] = regionOf(names[best] ?? '', v);
  }
  return { scene, regions };
}

/** Couleur d'un sommet selon l'os qui le porte et sa hauteur (pose de repos). */
function regionOf(bone: string, p: THREE.Vector3): Region {
  if (/^(Head|neck)/.test(bone)) return Region.Skin;
  if (/hand|index|middle|ring|pinky|thumb/.test(bone)) return Region.Glove;
  if (/lowerarm/.test(bone)) {
    const ax = Math.abs(p.x);
    if (ax > 0.6) return Region.Glove;
    if (ax > 0.53 && ax < 0.57) return Region.Stripe;
    return Region.Jersey;
  }
  if (/spine|clavicle|upperarm/.test(bone)) return Region.Jersey;
  if (/pelvis|thigh/.test(bone)) return p.y > 1.08 ? Region.Jersey : Region.Pants;
  if (/calf/.test(bone)) {
    if (p.y < 0.19) return Region.Skate;
    if (p.y > 0.3 && p.y < 0.36) return Region.Stripe;
    return Region.Sock;
  }
  return Region.Skate;
}

const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
const coloredCache = new Map<string, THREE.BufferGeometry>();

/** Corps aux couleurs de l'équipe (une géométrie par équipe, partagée). */
function coloredGeometry(
  tpl: RigTemplate,
  base: THREE.BufferGeometry,
  team: TeamSide,
  goalie: boolean,
) {
  const key = `${team}|${goalie}`;
  let g = coloredCache.get(key);
  if (!g) {
    const c = TEAM_COLORS[team];
    const palette: Record<Region, THREE.Color> = {
      [Region.Skin]: new THREE.Color(SKIN),
      [Region.Jersey]: new THREE.Color(c.fill),
      [Region.Glove]: new THREE.Color(goalie ? WHITE : c.dark),
      [Region.Pants]: new THREE.Color(c.dark),
      [Region.Sock]: new THREE.Color(c.fill),
      [Region.Stripe]: new THREE.Color(WHITE),
      [Region.Skate]: new THREE.Color('#141518'),
    };
    g = base.clone();
    const col = new Float32Array(tpl.regions.length * 3);
    tpl.regions.forEach((r, i) => palette[r as Region].toArray(col, i * 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    coloredCache.set(key, g);
  }
  return g;
}

/* ---------------------------------------------------------------- équipement */

const lathe = (pts: [number, number][]) =>
  new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    22,
  );
/** Maillot ample avec épaulières dessous (hauteurs du modèle, en m). */
const jerseyShell = lathe([
  [0.172, 0.99],
  [0.186, 1.05],
  [0.182, 1.15],
  [0.19, 1.25],
  [0.226, 1.35],
  [0.248, 1.43],
  [0.244, 1.5],
  [0.196, 1.555],
  [0.11, 1.585],
  [0.07, 1.595],
]);
/** Culotte de hockey (haut), les cuisses ont chacune leur jambe. */
const pantsShell = lathe([
  [0.17, 0.86],
  [0.205, 0.9],
  [0.215, 0.98],
  [0.205, 1.06],
  [0.18, 1.1],
  [0.16, 1.11],
]);
const pantsLeg = new THREE.CylinderGeometry(0.118, 0.128, 1, 14);
const sockGeo = new THREE.CylinderGeometry(0.068, 0.078, 1, 12);
const bandGeo = new THREE.CylinderGeometry(1, 1, 1, 22, 1, true);
const visorGeo = new THREE.CylinderGeometry(0.122, 0.118, 0.055, 16, 1, true, -0.75, 1.5);
const gloveGeo = new THREE.BoxGeometry(0.2, 0.105, 0.12);
const cuffGeo = new THREE.CylinderGeometry(0.068, 0.074, 0.11, 12);
const bootGeo = new THREE.BoxGeometry(0.1, 0.14, 0.26);
const toeGeo = new THREE.SphereGeometry(0.058, 12, 8);
const bladeGeo = new THREE.BoxGeometry(0.014, 0.04, 0.32);
const goaliePad = new THREE.BoxGeometry(0.22, 1, 0.2);

const BONES = [
  'pelvis',
  'spine_01',
  'spine_02',
  'spine_03',
  'neck_01',
  'Head',
  'clavicle_l',
  'clavicle_r',
  'upperarm_l',
  'upperarm_r',
  'lowerarm_l',
  'lowerarm_r',
  'hand_l',
  'hand_r',
  'thigh_l',
  'thigh_r',
  'calf_l',
  'calf_r',
  'foot_l',
  'foot_r',
] as const;
type BoneName = (typeof BONES)[number];

/* ---------------------------------------------------------------- pose (cinématique inverse) */

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();

/** Tourne un os (en repère monde) pour que son enfant pointe vers `target`. */
function aim(bone: THREE.Object3D, child: THREE.Object3D, target: THREE.Vector3) {
  const from = bone.getWorldPosition(v1);
  const cur = child.getWorldPosition(v2).sub(from).normalize();
  const want = v3.copy(target).sub(from).normalize();
  q1.setFromUnitVectors(cur, want);
  bone.getWorldQuaternion(q2).premultiply(q1);
  bone.parent!.getWorldQuaternion(q3).invert();
  bone.quaternion.copy(q3.multiply(q2));
  bone.updateMatrixWorld(true);
}

/** Tourne un os autour d'un axe exprimé en repère monde. */
function rotateWorld(bone: THREE.Object3D, axis: THREE.Vector3, angle: number) {
  q1.setFromAxisAngle(axis, angle);
  bone.getWorldQuaternion(q2).premultiply(q1);
  bone.parent!.getWorldQuaternion(q3).invert();
  bone.quaternion.copy(q3.multiply(q2));
  bone.updateMatrixWorld(true);
}

const ikB = new THREE.Vector3();
const ikT = new THREE.Vector3();
const ikDir = new THREE.Vector3();
const ikPole = new THREE.Vector3();

/** Chaîne à deux os (cuisse-jambe, bras-avant-bras), le coude / genou du côté de `pole`. */
function twoBone(
  a: THREE.Object3D,
  b: THREE.Object3D,
  c: THREE.Object3D,
  target: THREE.Vector3,
  pole: THREE.Vector3,
  lenAB: number,
  lenBC: number,
) {
  const A = a.getWorldPosition(new THREE.Vector3());
  ikDir.copy(target).sub(A);
  const dist = THREE.MathUtils.clamp(ikDir.length(), 0.05, lenAB + lenBC - 0.002);
  ikDir.normalize();
  const cosA = THREE.MathUtils.clamp(
    (lenAB * lenAB + dist * dist - lenBC * lenBC) / (2 * lenAB * dist),
    -1,
    1,
  );
  const sinA = Math.sqrt(1 - cosA * cosA);
  ikPole.copy(pole).addScaledVector(ikDir, -pole.dot(ikDir));
  if (ikPole.lengthSq() < 1e-6) ikPole.set(0, -1, 0);
  ikPole.normalize();
  ikB
    .copy(A)
    .addScaledVector(ikDir, cosA * lenAB)
    .addScaledVector(ikPole, sinA * lenAB);
  aim(a, b, ikB);
  ikT.copy(A).addScaledVector(ikDir, dist);
  aim(b, c, ikT);
}

/* ---------------------------------------------------------------- joueur */

export class RiggedPlayer implements Player3D {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private rig: THREE.Object3D;
  private bones = {} as Record<BoneName, THREE.Bone>;
  private rest = new Map<THREE.Bone, { q: THREE.Quaternion; p: THREE.Vector3 }>();
  /** Orientation de repos (repère du modèle) des pieds : ils restent à plat sur la glace. */
  private footRest: Record<'l' | 'r', THREE.Quaternion>;
  private len: { arm: [number, number]; leg: [number, number] };
  /** Ce qu'on cache en vue « dans mes yeux » (on garde gants et crosse). */
  private hideInEyes: THREE.Object3D[] = [];
  private gloveTips: Record<'l' | 'r', THREE.Object3D>;
  private stick = new THREE.Group();
  private shaft: THREE.Mesh;
  private knob: THREE.Mesh;
  private blade = new THREE.Group();
  private tag: THREE.Sprite;
  private ring: THREE.Mesh;
  private phase = Math.random() * 6;
  private lean = 0.3;

  constructor(
    tpl: RigTemplate,
    team: TeamSide,
    label: string,
    private goalie: boolean,
  ) {
    const c = TEAM_COLORS[team];
    const dark = mat(c.dark, 0.6);
    const jersey = mat(c.fill, 0.75);
    const white = mat(WHITE, 0.6);
    const black = mat('#141518', 0.45);
    const steel = mat('#cfd6de', 0.25, { metalness: 0.6 });

    this.rig = cloneSkinned(tpl.scene);
    this.rig.traverse((o) => {
      if ((o as THREE.Bone).isBone) {
        const b = o as THREE.Bone;
        if ((BONES as readonly string[]).includes(b.name)) this.bones[b.name as BoneName] = b;
        this.rest.set(b, { q: b.quaternion.clone(), p: b.position.clone() });
      }
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) {
        const m = o as THREE.SkinnedMesh;
        m.frustumCulled = false;
        if (m.name === BODY_MESH) {
          m.geometry = coloredGeometry(tpl, m.geometry, team, goalie);
          m.material = bodyMat;
        } else m.material = mat('#2a1d14', 0.6);
        this.hideInEyes.push(m);
      }
    });
    this.rig.updateMatrixWorld(true);
    const B = this.bones;
    const wp = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3());
    this.len = {
      arm: [
        wp(B.upperarm_l).distanceTo(wp(B.lowerarm_l)),
        wp(B.lowerarm_l).distanceTo(wp(B.hand_l)),
      ],
      leg: [wp(B.thigh_l).distanceTo(wp(B.calf_l)), wp(B.calf_l).distanceTo(wp(B.foot_l))],
    };
    this.footRest = {
      l: B.foot_l.getWorldQuaternion(new THREE.Quaternion()),
      r: B.foot_r.getWorldQuaternion(new THREE.Quaternion()),
    };

    /** Pose une pièce en coordonnées du modèle au repos, puis l'accroche à un os. */
    const put = (
      bone: THREE.Object3D,
      m: THREE.Object3D,
      p: [number, number, number],
      hide = true,
    ) => {
      m.position.set(...p);
      this.rig.add(m);
      m.updateMatrixWorld(true);
      bone.attach(m);
      if (hide) this.hideInEyes.push(m);
      return m;
    };
    const gw = goalie ? 1.16 : 1;

    // Casque (ou masque blanc du gardien) et visière.
    const helmet = new THREE.Mesh(geo.helmet, goalie ? white : dark);
    helmet.scale.set(goalie ? 1.05 : 0.98, 1.08, 1.14);
    put(B.Head, helmet, [0, 1.69, -0.012]);
    if (goalie) {
      const cage = new THREE.Mesh(geo.joint, mat('#2b2f36', 0.5, { wireframe: true }));
      cage.scale.set(0.105, 0.115, 0.1);
      put(B.Head, cage, [0, 1.655, 0.045]);
    } else {
      const visor = new THREE.Mesh(
        visorGeo,
        mat('#1d2a3a', 0.1, {
          transparent: true,
          opacity: 0.5,
          metalness: 0.3,
          side: THREE.DoubleSide,
        }),
      );
      visor.scale.set(0.95, 1, 1.1);
      put(B.Head, visor, [0, 1.655, -0.005]);
    }

    // Maillot ample, bande blanche en bas, numéro dans le dos.
    const shell = new THREE.Mesh(jerseyShell, jersey);
    shell.scale.set(gw, 1, 0.72 * gw);
    put(B.spine_02, shell, [0, 0, -0.02]);
    for (const [y, h, m] of [
      [1.04, 0.035, white],
      [1.08, 0.025, dark],
    ] as const) {
      const band = new THREE.Mesh(bandGeo, m);
      band.scale.set(0.187 * gw, h, 0.187 * 0.72 * gw);
      put(B.spine_02, band, [0, y, -0.02]);
    }
    if (!goalie) {
      const num = new THREE.Mesh(geo.number, numberMaterial(label));
      num.rotation.y = Math.PI;
      num.scale.setScalar(0.95);
      put(B.spine_02, num, [0, 1.33, -0.02 - 0.222 * 0.72 - 0.012]);
    }

    // Culotte et ses jambes, bas rayés, patins.
    const pants = new THREE.Mesh(pantsShell, dark);
    pants.scale.set(gw, 1, 0.8 * gw);
    put(B.pelvis, pants, [0, 0, -0.02]);
    for (const s of ['l', 'r'] as const) {
      const x = (s === 'l' ? 1 : -1) * 0.105;
      const thigh = B[`thigh_${s}`];
      const calf = B[`calf_${s}`];
      const foot = B[`foot_${s}`];
      const leg = new THREE.Mesh(pantsLeg, dark);
      leg.scale.set(gw, 0.27, gw);
      put(thigh, leg, [x * gw, 0.8, -0.03]);
      const legBand = new THREE.Mesh(bandGeo, white);
      legBand.scale.set(0.132 * gw, 0.025, 0.132 * gw);
      put(thigh, legBand, [x * gw, 0.7, -0.03]);
      if (goalie) {
        const pad = new THREE.Mesh(goaliePad, white);
        pad.scale.set(0.85, 0.56, 0.8);
        put(calf, pad, [x, 0.33, 0.02]);
        const stripe = new THREE.Mesh(geo.padStripe, jersey);
        stripe.scale.set(0.96, 1, 0.92);
        put(calf, stripe, [x, 0.42, 0.02]);
      } else {
        const sock = new THREE.Mesh(sockGeo, jersey);
        setBetween(sock, new THREE.Vector3(x, 0.17, -0.07), new THREE.Vector3(x, 0.56, -0.04));
        sock.scale.x = sock.scale.z = 1;
        put(calf, sock, [sock.position.x, sock.position.y, sock.position.z]);
        const stripe = new THREE.Mesh(bandGeo, white);
        stripe.scale.set(0.079, 0.045, 0.079);
        put(calf, stripe, [x, 0.33, -0.058]);
      }
      put(foot, new THREE.Mesh(bootGeo, black), [x, 0.095, -0.03]);
      const toe = new THREE.Mesh(toeGeo, black);
      toe.scale.set(0.95, 0.8, 1);
      put(foot, toe, [x, 0.06, 0.1]);
      put(foot, new THREE.Mesh(bladeGeo, steel), [x, 0.012, -0.02]);
    }

    // Gants (le gardien : bloqueur à droite, mitaine à gauche).
    const tips = {} as Record<'l' | 'r', THREE.Object3D>;
    for (const s of ['l', 'r'] as const) {
      const sign = s === 'l' ? 1 : -1;
      const hand = B[`hand_${s}`];
      if (goalie && s === 'r') {
        const blocker = new THREE.Mesh(geo.blocker, white);
        blocker.rotation.set(0, Math.PI / 2, 0);
        put(hand, blocker, [sign * 0.8, 1.45, -0.03], false);
      } else if (goalie) {
        const catcher = new THREE.Mesh(geo.catcher, white);
        catcher.rotation.z = Math.PI / 2;
        put(hand, catcher, [sign * 0.8, 1.45, -0.04], false);
      } else {
        put(hand, new THREE.Mesh(gloveGeo, dark), [sign * 0.8, 1.452, -0.062], false);
      }
      const cuff = new THREE.Mesh(cuffGeo, dark);
      cuff.rotation.z = Math.PI / 2;
      put(hand, cuff, [sign * 0.665, 1.455, -0.064], false);
      // Point de prise de la crosse (centre du gant).
      tips[s] = put(hand, new THREE.Object3D(), [sign * 0.8, 1.452, -0.062], false);
    }
    this.gloveTips = tips;

    // Le modèle regarde +z ; le corps du jeu regarde +x.
    this.rig.rotation.y = Math.PI / 2;
    this.body.add(this.rig);

    const shadow = new THREE.Mesh(geo.shadow, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    shadow.scale.setScalar(goalie ? 1.3 : 1.05);
    this.body.add(shadow);

    this.ring = new THREE.Mesh(geo.ring, ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.015;
    this.ring.visible = false;

    // Crosse : manche noir, bouchon et palette avec ruban blanc (repère du groupe).
    this.shaft = new THREE.Mesh(geo.stick, mat(STICK_SHAFT, 0.4));
    this.knob = new THREE.Mesh(geo.knob, white);
    const bladeMesh = new THREE.Mesh(geo.stickBlade, mat(STICK_SHAFT, 0.4));
    const tape = new THREE.Mesh(geo.tape, white);
    tape.position.x = 0.03;
    this.blade.add(bladeMesh, tape);
    if (goalie) this.blade.scale.set(1.1, 1.6, 1);
    this.stick.add(this.shaft, this.knob, this.blade);

    this.tag = labelSprite(label, c.fill);
    this.tag.position.y = 2.1;
    this.group.add(this.body, this.stick, this.ring, this.tag);
  }

  setRole(focus: boolean, firstPerson: boolean) {
    const fp = focus && firstPerson;
    this.ring.visible = focus && !fp;
    this.tag.visible = !focus;
    for (const o of this.hideInEyes) o.visible = !fp;
  }

  update(pf: PlayerFrame) {
    this.place(pf.pos, pf.facing, pf.moving);
    this.pose(pf.pos, pf.stick.hand, pf.stick.blade);
  }

  updateSimple(pos: Vec2, facing: number, moving: boolean) {
    this.place(pos, facing, moving);
    const f = { x: Math.cos(facing), y: Math.sin(facing) };
    const side = { x: -f.y, y: f.x };
    this.pose(
      pos,
      { x: pos.x + f.x * 0.3 + side.x * 0.2, y: pos.y + f.y * 0.3 + side.y * 0.2 },
      { x: pos.x + f.x * 1.15 + side.x * 0.35, y: pos.y + f.y * 1.15 + side.y * 0.35 },
    );
  }

  /** Corps : position, buste penché, jambes fléchies et foulée. */
  private place(pos: Vec2, facing: number, moving: boolean) {
    this.group.position.set(pos.x, 0, pos.y);
    this.body.rotation.set(0, -facing, 0);
    for (const [b, r] of this.rest) {
      b.quaternion.copy(r.q);
      b.position.copy(r.p);
    }
    const target = this.goalie ? 0.42 : moving ? 0.85 : 0.55;
    this.lean += (target - this.lean) * 0.12;
    this.phase += moving && !this.goalie ? 0.16 : 0;
    const crouch = this.goalie ? 0.27 : moving ? 0.2 : 0.13;
    this.rig.position.y = -crouch;
    this.group.updateMatrixWorld(true);

    const B = this.bones;
    const rigQ = this.rig.getWorldQuaternion(new THREE.Quaternion());
    const lateral = new THREE.Vector3(1, 0, 0).applyQuaternion(rigQ);
    // Buste penché (bassin et bas du dos), tête relevée pour regarder devant.
    rotateWorld(B.spine_01, lateral, this.lean * 0.55);
    rotateWorld(B.spine_02, lateral, this.lean * 0.45);
    rotateWorld(B.neck_01, lateral, -this.lean * 0.55);
    rotateWorld(B.Head, lateral, -this.lean * 0.3);

    // Jambes : chaque patin à sa place sur la glace, genou vers l'avant.
    const s = moving && !this.goalie ? Math.sin(this.phase) : 0;
    const stance = this.goalie ? 0.25 : 0.15;
    const forward = new THREE.Vector3(1, 0, 0).applyQuaternion(this.body.quaternion);
    for (const side of ['l', 'r'] as const) {
      const k = side === 'l' ? -1 : 1; // côté du corps (z du jeu : +droite)
      const push = s * k;
      const ankle = new THREE.Vector3(
        0.03 - Math.max(0, push) * 0.32 + Math.max(0, -push) * 0.12,
        0.086 + Math.max(0, -push) * 0.05,
        k * (stance + Math.max(0, push) * 0.15),
      );
      this.body.localToWorld(ankle);
      const pole = forward.clone().addScaledVector(lateral, (side === 'l' ? 1 : -1) * 0.25);
      twoBone(
        B[`thigh_${side}`],
        B[`calf_${side}`],
        B[`foot_${side}`],
        ankle,
        pole,
        ...this.len.leg,
      );
      // Pied à plat, la pointe tournée vers l'extérieur pendant la poussée.
      const foot = B[`foot_${side}`];
      const want = q1.copy(rigQ).multiply(this.footRest[side]);
      want.premultiply(
        q2.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -k * Math.max(0, push) * 0.45),
      );
      foot.parent!.getWorldQuaternion(q3).invert();
      foot.quaternion.copy(q3.multiply(want));
      foot.updateMatrixWorld(true);
    }
  }

  /** Bras qui tiennent la crosse : main du haut au bout du manche, l'autre plus bas. */
  private pose(pos: Vec2, hand2: Vec2, blade2: Vec2) {
    const B = this.bones;
    const g = this.group;
    const top = g.localToWorld(new THREE.Vector3(hand2.x - pos.x, 0.95, hand2.y - pos.y));
    const bladePos = g.localToWorld(new THREE.Vector3(blade2.x - pos.x, 0.04, blade2.y - pos.y));
    const shL = B.upperarm_l.getWorldPosition(new THREE.Vector3());
    const shR = B.upperarm_r.getWorldPosition(new THREE.Vector3());
    const [topS, lowS] = shL.distanceTo(top) <= shR.distanceTo(top) ? ['l', 'r'] : ['r', 'l'];
    const rigQ = this.rig.getWorldQuaternion(new THREE.Quaternion());
    const lateral = new THREE.Vector3(1, 0, 0).applyQuaternion(rigQ);
    const back = new THREE.Vector3(0, 0, -1).applyQuaternion(rigQ);
    const poleFor = (s: 'l' | 'r') =>
      lateral
        .clone()
        .multiplyScalar(s === 'l' ? 1 : -1)
        .add(new THREE.Vector3(0, -0.7, 0))
        .addScaledVector(back, 0.4);

    // Main du haut : le poignet un peu en retrait, pour que le gant tombe sur le manche.
    this.arm(topS as 'l' | 'r', top, poleFor(topS as 'l' | 'r'));
    const grip = this.gloveTips[topS as 'l' | 'r'].getWorldPosition(new THREE.Vector3());

    // Main du bas : sur le manche, au point le plus proche de son épaule (sans trop descendre).
    const shaft = bladePos.clone().sub(grip);
    const lowSh = lowS === 'l' ? shL : shR;
    const t = THREE.MathUtils.clamp(
      lowSh.clone().sub(grip).dot(shaft) / shaft.lengthSq(),
      0.18,
      this.goalie ? 0.3 : 0.42,
    );
    const low = grip.clone().addScaledVector(shaft, t);
    this.arm(lowS as 'l' | 'r', low, poleFor(lowS as 'l' | 'r'));

    // Crosse en repère du groupe.
    const gTop = g.worldToLocal(grip.clone());
    const gBlade = g.worldToLocal(bladePos.clone());
    const d = new THREE.Vector3().subVectors(gBlade, gTop);
    const butt = gTop.clone().addScaledVector(d, -0.08);
    setBetween(this.shaft, butt, gBlade);
    setBetween(this.knob, butt, butt.clone().addScaledVector(d, 0.05));
    this.knob.scale.set(1, 1, 1);
    this.blade.position.copy(gBlade);
    this.blade.rotation.set(0, -Math.atan2(d.z, d.x) + Math.PI / 2, 0);
  }

  /** Bras vers une prise : le centre du gant (et non le poignet) vient sur la cible. */
  private arm(s: 'l' | 'r', target: THREE.Vector3, pole: THREE.Vector3) {
    const B = this.bones;
    const up = B[`upperarm_${s}`];
    const lo = B[`lowerarm_${s}`];
    const hand = B[`hand_${s}`];
    // Deux passes : la seconde corrige l'écart entre le poignet et le centre du gant.
    const wrist = target.clone();
    for (let i = 0; i < 2; i++) {
      twoBone(up, lo, hand, wrist, pole, ...this.len.arm);
      const tip = this.gloveTips[s].getWorldPosition(new THREE.Vector3());
      const w = hand.getWorldPosition(new THREE.Vector3());
      wrist.copy(target).sub(tip.sub(w));
    }
  }
}
