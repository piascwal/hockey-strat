import * as THREE from 'three';
import type { PlayerFrame, TeamSide, Vec2 } from '@hockey-strat/engine';
import { FOCUS_COLOR, TEAM_COLORS } from '../board/colors';

/**
 * Hockeyeur en 3D, construit en formes simples mais lisibles (pas de modèle à télécharger) :
 * patins à lame, jambières et bas rayés, culotte, maillot avec épaulières et numéro dans le dos,
 * casque à visière, bras articulés, gants, crosse tenue à deux mains avec ruban blanc.
 * Le gardien a ses jambières, sa mitaine, son bloqueur et son masque.
 * Repère du corps : x = vers l'avant, y = haut, z = côté droit.
 */

export const SKIN = '#f1c7a3';
export const STICK_SHAFT = '#202226';
export const WHITE = '#f6f7f9';

export const geo = {
  limb: new THREE.CylinderGeometry(1, 1, 1, 10),
  joint: new THREE.SphereGeometry(1, 12, 10),
  boot: new THREE.BoxGeometry(0.27, 0.12, 0.105),
  toe: new THREE.SphereGeometry(0.06, 10, 8),
  blade: new THREE.BoxGeometry(0.32, 0.035, 0.014),
  helmet: new THREE.SphereGeometry(0.125, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
  face: new THREE.SphereGeometry(0.098, 14, 12),
  visor: new THREE.BoxGeometry(0.03, 0.045, 0.17),
  glove: new THREE.BoxGeometry(0.15, 0.12, 0.12),
  cuff: new THREE.CylinderGeometry(0.07, 0.07, 0.08, 10),
  stick: new THREE.CylinderGeometry(0.021, 0.021, 1, 8),
  stickBlade: new THREE.BoxGeometry(0.34, 0.075, 0.028),
  tape: new THREE.BoxGeometry(0.2, 0.068, 0.032),
  knob: new THREE.CylinderGeometry(0.027, 0.027, 0.09, 8),
  number: new THREE.PlaneGeometry(0.24, 0.24),
  pad: new THREE.BoxGeometry(0.2, 0.58, 0.17),
  padStripe: new THREE.BoxGeometry(0.205, 0.05, 0.175),
  blocker: new THREE.BoxGeometry(0.06, 0.3, 0.2),
  catcher: new THREE.CylinderGeometry(0.16, 0.16, 0.06, 14),
  shadow: new THREE.CircleGeometry(0.4, 20),
  ring: new THREE.RingGeometry(0.44, 0.56, 32),
};

/** Maillot : profil tourné (taille fine, épaules larges avec épaulières). */
const jerseyGeo = (() => {
  const pts = [
    [0.17, 0],
    [0.185, 0.08],
    [0.19, 0.2],
    [0.215, 0.33],
    [0.245, 0.43],
    [0.25, 0.48],
    [0.2, 0.54],
    [0.09, 0.58],
    [0.05, 0.6],
  ].map(([r, y]) => new THREE.Vector2(r!, y!));
  return new THREE.LatheGeometry(pts, 18);
})();
/** Culotte de hockey : large, arrêtée au-dessus du genou. */
const pantsGeo = (() => {
  const pts = [
    [0.12, 0],
    [0.2, 0.02],
    [0.215, 0.12],
    [0.205, 0.24],
    [0.18, 0.3],
  ].map(([r, y]) => new THREE.Vector2(r!, y!));
  return new THREE.LatheGeometry(pts, 18);
})();
const bandGeo = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true);

const mats = new Map<string, THREE.Material>();
export function mat(
  color: string,
  rough = 0.65,
  extra: Partial<THREE.MeshStandardMaterialParameters> = {},
) {
  const key = `${color}|${rough}|${JSON.stringify(extra)}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
    mats.set(key, m);
  }
  return m;
}

export const ringMat = new THREE.MeshBasicMaterial({ color: FOCUS_COLOR, side: THREE.DoubleSide });
export const shadowMat = new THREE.MeshBasicMaterial({
  color: '#0b1a2c',
  transparent: true,
  opacity: 0.22,
  depthWrite: false,
});

export function setBetween(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r?: number) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  mesh.position.copy(a).addScaledVector(d, 0.5);
  mesh.scale.set(r ?? 1, len || 0.001, r ?? 1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
}

const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m);

interface Leg {
  thigh: THREE.Mesh;
  knee: THREE.Mesh;
  shin: THREE.Mesh;
  stripe: THREE.Mesh;
  foot: THREE.Group;
}

export class PlayerMesh {
  readonly group = new THREE.Group();
  /** Corps (tourne avec le joueur). */
  private body = new THREE.Group();
  /** Haut du corps, penché vers l'avant en patinant. */
  private upper = new THREE.Group();
  /** Bras, gants et crosse : placés d'après la crosse du moteur (repère du groupe). */
  private gear = new THREE.Group();
  private legs: Leg[] = [];
  private upperArms: THREE.Mesh[] = [];
  private elbows: THREE.Mesh[] = [];
  private forearms: THREE.Mesh[] = [];
  private hands: THREE.Object3D[] = [];
  private stick = new THREE.Group();
  private shaft: THREE.Mesh;
  private blade = new THREE.Group();
  private tag: THREE.Sprite;
  private ring: THREE.Mesh;
  private phase = Math.random() * 6;
  private lean = 0;

  constructor(
    team: TeamSide,
    label: string,
    private goalie: boolean,
  ) {
    const c = TEAM_COLORS[team];
    const jersey = mat(c.fill, 0.7);
    const dark = mat(c.dark, 0.6);
    const white = mat(WHITE, 0.6);
    const skin = mat(SKIN, 0.8);
    const black = mat('#141518', 0.5);
    const steel = mat('#cfd6de', 0.25, { metalness: 0.6 });
    const helmetMat = mat(goalie ? WHITE : c.dark, 0.3);
    const w = goalie ? 1.25 : 1;

    const shadow = mesh(geo.shadow, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    shadow.scale.setScalar(w);
    this.body.add(shadow);

    this.ring = mesh(geo.ring, ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.015;
    this.ring.visible = false;
    this.group.add(this.ring);

    // Jambes : cuisse (culotte), genou, bas rayé (ou jambière du gardien), patin.
    for (const side of [-1, 1]) {
      const thigh = mesh(geo.limb, dark);
      const knee = mesh(geo.joint, goalie ? white : jersey);
      const shin = goalie ? mesh(geo.pad, white) : mesh(geo.limb, jersey);
      const stripe = goalie ? mesh(geo.padStripe, jersey) : mesh(bandGeo, white);
      const foot = new THREE.Group();
      const boot = mesh(geo.boot, black);
      boot.position.set(0.02, 0.085, 0);
      const toe = mesh(geo.toe, black);
      toe.position.set(0.13, 0.07, 0);
      toe.scale.set(1, 0.9, 0.85);
      const blade = mesh(geo.blade, steel);
      blade.position.set(0.02, 0.018, 0);
      foot.add(boot, toe, blade);
      this.body.add(thigh, knee, shin, stripe, foot);
      this.legs.push({ thigh, knee, shin, stripe, foot });
      void side;
    }

    // Culotte.
    const pants = mesh(pantsGeo, dark);
    pants.position.y = 0.5;
    pants.scale.set(0.85 * w, 1, w);
    this.body.add(pants);
    const pantsBand = mesh(bandGeo, white);
    pantsBand.scale.set(0.183 * w, 0.03, 0.215 * w);
    pantsBand.position.y = 0.56;
    this.body.add(pantsBand);

    // Haut du corps : maillot, bandes, numéro dans le dos, tête.
    this.upper.position.y = 0.76;
    this.body.add(this.upper);
    const torso = mesh(jerseyGeo, jersey);
    torso.scale.set(0.78 * w, 1, w);
    this.upper.add(torso);
    for (const [y, m] of [
      [0.06, white],
      [0.1, dark],
    ] as const) {
      const band = mesh(bandGeo, m);
      band.scale.set(0.188 * 0.78 * w + 0.003, 0.035, 0.188 * w + 0.003);
      band.position.y = y;
      this.upper.add(band);
    }
    for (const side of [-1, 1]) {
      const pad = mesh(geo.joint, jersey);
      pad.scale.set(0.095, 0.08, 0.095);
      pad.position.set(0, 0.46, side * 0.2 * w);
      this.upper.add(pad);
    }
    if (!goalie) {
      const num = new THREE.Mesh(geo.number, numberMaterial(label));
      num.position.set(-(0.212 * 0.78 * w + 0.012), 0.27, 0);
      num.rotation.y = -Math.PI / 2;
      this.upper.add(num);
    }
    const head = new THREE.Group();
    head.position.y = 0.7;
    const face = mesh(geo.face, skin);
    face.position.x = 0.01;
    const helmet = mesh(geo.helmet, helmetMat);
    helmet.scale.set(1.1, 1.05, 1);
    helmet.position.y = -0.005;
    head.add(face, helmet);
    if (goalie) {
      // Masque : grille sombre devant le visage.
      const cage = mesh(geo.joint, mat('#2b2f36', 0.5, { wireframe: true }));
      cage.scale.set(0.09, 0.1, 0.1);
      cage.position.set(0.05, -0.02, 0);
      head.add(cage);
    } else {
      const visor = mesh(
        geo.visor,
        mat('#1d2a3a', 0.1, { transparent: true, opacity: 0.55, metalness: 0.3 }),
      );
      visor.position.set(0.112, 0.005, 0);
      head.add(visor);
    }
    this.upper.add(head);

    // Bras (deux morceaux + coude) et mains ; le gardien a mitaine et bloqueur.
    for (let i = 0; i < 2; i++) {
      const ua = mesh(geo.limb, jersey);
      const el = mesh(geo.joint, jersey);
      el.scale.setScalar(0.07);
      const fa = mesh(geo.limb, jersey);
      this.upperArms.push(ua);
      this.elbows.push(el);
      this.forearms.push(fa);
      const hand = new THREE.Group();
      if (goalie && i === 0) {
        hand.add(mesh(geo.blocker, white));
      } else if (goalie) {
        const catcher = mesh(geo.catcher, white);
        catcher.rotation.z = Math.PI / 2;
        hand.add(catcher);
      } else {
        const glove = mesh(geo.glove, dark);
        const cuff = mesh(geo.cuff, dark);
        cuff.position.y = 0.08;
        hand.add(glove, cuff);
      }
      this.hands.push(hand);
      this.gear.add(ua, el, fa, hand);
    }

    // Crosse : manche noir, bouchon et palette avec ruban blanc.
    this.shaft = mesh(geo.stick, mat(STICK_SHAFT, 0.4));
    const knob = mesh(geo.knob, white);
    knob.name = 'knob';
    const bladeMesh = mesh(geo.stickBlade, mat(STICK_SHAFT, 0.4));
    const tape = mesh(geo.tape, white);
    tape.position.x = 0.03;
    this.blade.add(bladeMesh, tape);
    if (goalie) this.blade.scale.set(1.1, 1.6, 1);
    this.stick.add(this.shaft, knob, this.blade);
    this.gear.add(this.stick);

    this.group.add(this.body, this.gear);

    this.tag = labelSprite(label, c.fill);
    this.tag.position.y = 1.95;
    this.group.add(this.tag);
  }

  /**
   * Joueur suivi : anneau jaune, pas d'étiquette. En vue « dans mes yeux », on cache son corps
   * et on garde avant-bras, gants et crosse (vus de si près, les bras cacheraient tout).
   */
  setRole(focus: boolean, firstPerson: boolean) {
    const fp = focus && firstPerson;
    this.ring.visible = focus && !fp;
    this.tag.visible = !focus;
    this.body.visible = !fp;
    for (const m of [...this.upperArms, ...this.elbows]) m.visible = !fp;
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
    const rel = (p: Vec2, h: number) => new THREE.Vector3(p.x - pos.x, h, p.y - pos.y);
    const top = rel(hand2, 0.92);
    const bladePos = rel(blade2, 0.04);
    // Palette dans le prolongement du manche (vu d'en haut), le manche fixé au talon.
    const flat = new THREE.Vector3(bladePos.x - top.x, 0, bladePos.z - top.z).normalize();
    const heel = bladePos.clone().addScaledVector(flat, -0.15 * this.blade.scale.x);
    const shaft = new THREE.Vector3().subVectors(heel, top);
    const butt = top.clone().addScaledVector(shaft, -0.1);
    const low = top.clone().addScaledVector(shaft, 0.33);
    setBetween(this.shaft, butt, heel);
    const knob = this.stick.getObjectByName('knob')!;
    setBetween(knob, butt, butt.clone().addScaledVector(shaft, 0.06));
    knob.scale.set(1, 1, 1);
    this.blade.position.copy(bladePos);
    this.blade.rotation.set(0, -Math.atan2(flat.z, flat.x), 0);
    this.hands[0]!.position.copy(top);
    this.hands[1]!.position.copy(low);
    for (const h of this.hands) h.rotation.set(0, -facing, 0);

    // Épaules : suivent la penche du buste.
    const fx = Math.cos(facing);
    const fz = Math.sin(facing);
    const reach = Math.sin(this.lean) * 0.5;
    const sh = 0.76 + Math.cos(this.lean) * 0.48;
    const w = this.goalie ? 1.25 : 1;
    const s1 = new THREE.Vector3(fx * reach - fz * 0.21 * w, sh, fz * reach + fx * 0.21 * w);
    const s2 = new THREE.Vector3(fx * reach + fz * 0.21 * w, sh, fz * reach - fx * 0.21 * w);
    const [forTop, forLow] = s1.distanceTo(top) <= s2.distanceTo(top) ? [s1, s2] : [s2, s1];
    this.limb(0, forTop, top);
    this.limb(1, forLow, low);
  }

  /** Bras en deux morceaux, coude un peu vers l'extérieur et vers le bas. */
  private limb(i: number, shoulder: THREE.Vector3, hand: THREE.Vector3) {
    const mid = shoulder.clone().lerp(hand, 0.5);
    const out = new THREE.Vector3(shoulder.x, 0, shoulder.z).normalize().multiplyScalar(0.1);
    mid.add(out);
    mid.y -= 0.07;
    setBetween(this.upperArms[i]!, shoulder, mid, 0.065);
    this.elbows[i]!.position.copy(mid);
    setBetween(this.forearms[i]!, mid, hand, 0.058);
  }

  private place(pos: Vec2, facing: number, moving: boolean) {
    this.group.position.set(pos.x, 0, pos.y);
    this.body.rotation.set(0, -facing, 0);
    // Posture de hockeyeur : genoux fléchis, buste penché ; plus marqué en patinant.
    const target = this.goalie ? 0.3 : moving ? 0.42 : 0.2;
    this.lean += (target - this.lean) * 0.15;
    this.upper.rotation.z = -this.lean;
    this.phase += moving ? 0.17 : 0;
    const s = moving && !this.goalie ? Math.sin(this.phase) : 0;
    const crouch = this.goalie ? 0.12 : moving ? 0.08 : 0.04;
    const stance = this.goalie ? 0.2 : 0.12;
    this.body.position.y = -crouch;
    this.legs.forEach((leg, i) => {
      const side = i === 0 ? -1 : 1;
      const push = s * side;
      // Poussée en patinant : le pied part en arrière et vers l'extérieur.
      const hip = new THREE.Vector3(0, 0.62, side * 0.1 * (this.goalie ? 1.3 : 1));
      const ankle = new THREE.Vector3(
        0.02 - Math.max(0, push) * 0.28 + Math.max(0, -push) * 0.1,
        0.13,
        side * (stance + Math.max(0, push) * 0.14),
      );
      const knee = new THREE.Vector3(
        0.16 + crouch * 0.6 - Math.max(0, push) * 0.1,
        0.37,
        (hip.z + ankle.z) / 2,
      );
      setBetween(leg.thigh, hip, knee, 0.088);
      leg.knee.position.copy(knee);
      leg.knee.scale.setScalar(this.goalie ? 0.12 : 0.075);
      if (this.goalie) {
        // Jambière : grand bloc du genou à la cheville.
        setBetween(leg.shin, knee, ankle);
        leg.shin.scale.set(1, (knee.distanceTo(ankle) + 0.08) / 0.58, 1);
        setBetween(leg.stripe, knee.clone().lerp(ankle, 0.35), knee.clone().lerp(ankle, 0.4));
        leg.stripe.scale.set(1, 1, 1);
      } else {
        setBetween(leg.shin, knee, ankle, 0.066);
        setBetween(
          leg.stripe,
          knee.clone().lerp(ankle, 0.35),
          knee.clone().lerp(ankle, 0.5),
          0.069,
        );
      }
      leg.foot.position.set(ankle.x, 0, ankle.z);
      leg.foot.rotation.y = side * Math.max(0, push) * 0.5;
    });
  }
}

/* ---------------------------------------------------------------- étiquettes */

const labelCache = new Map<string, THREE.SpriteMaterial>();
export function labelSprite(text: string, color: string): THREE.Sprite {
  const key = `${text}|${color}`;
  let m = labelCache.get(key);
  if (!m) {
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
    m = new THREE.SpriteMaterial({ map: tex, depthTest: false });
    labelCache.set(key, m);
  }
  const s = new THREE.Sprite(m);
  s.scale.setScalar(0.5);
  s.renderOrder = 3;
  return s;
}

/** Numéro dans le dos du maillot (blanc cerné, comme les vrais). */
const numberCache = new Map<string, THREE.Material>();
export function numberMaterial(text: string): THREE.Material {
  let m = numberCache.get(text);
  if (!m) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d')!;
    const t = text.length > 3 ? text.slice(0, 3) : text;
    g.font = `900 ${t.length > 2 ? 52 : 84}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 10;
    g.strokeStyle = '#10233d';
    g.strokeText(t, 64, 70);
    g.fillStyle = '#ffffff';
    g.fillText(t, 64, 70);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    numberCache.set(text, m);
  }
  return m;
}

/* ---------------------------------------------------------------- zones de crosse */

/**
 * Zones de l'Ardoise, posées sur la glace : portée de crosse (disque) et zone de feinte
 * (cercle pointillé, où il faut avoir commencé à esquiver). Rouge / orange quand elles
 * menacent le porteur, comme en vue de dessus.
 */
export class ReachZone3D {
  readonly group = new THREE.Group();
  private disc: THREE.Mesh;
  private dashed: THREE.Mesh;
  private discMat: THREE.MeshBasicMaterial;
  private dashMat: THREE.MeshBasicMaterial;

  constructor(
    private team: TeamSide,
    reach: number,
    margin: number,
  ) {
    this.discMat = new THREE.MeshBasicMaterial({
      map: discTexture(),
      transparent: true,
      depthWrite: false,
    });
    this.dashMat = new THREE.MeshBasicMaterial({
      map: dashTexture(),
      transparent: true,
      depthWrite: false,
    });
    this.disc = new THREE.Mesh(new THREE.PlaneGeometry(reach * 2, reach * 2), this.discMat);
    const R = reach + margin;
    this.dashed = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2), this.dashMat);
    for (const m of [this.disc, this.dashed]) {
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 1;
    }
    this.disc.position.y = 0.012;
    this.dashed.position.y = 0.011;
    this.group.add(this.dashed, this.disc);
  }

  update(pos: Vec2, threat: boolean, warning: boolean) {
    this.group.position.set(pos.x, 0, pos.y);
    const c = TEAM_COLORS[this.team];
    this.discMat.color.set(threat ? '#d63a3a' : c.fill);
    this.discMat.opacity = threat ? 0.95 : 0.6;
    this.dashMat.color.set(warning ? '#ff8a1f' : c.fill);
    this.dashMat.opacity = warning ? 1 : 0.55;
  }
}

let discTex: THREE.Texture | null = null;
function discTexture() {
  if (discTex) return discTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(255,255,255,0.32)';
  g.beginPath();
  g.arc(128, 128, 124, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = 'rgba(255,255,255,1)';
  g.stroke();
  discTex = new THREE.CanvasTexture(c);
  return discTex;
}

let dashTex: THREE.Texture | null = null;
function dashTexture() {
  if (dashTex) return dashTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(255,255,255,1)';
  g.setLineDash([14, 12]);
  g.beginPath();
  g.arc(128, 128, 124, 0, Math.PI * 2);
  g.stroke();
  dashTex = new THREE.CanvasTexture(c);
  return dashTex;
}
