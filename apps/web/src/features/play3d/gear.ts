import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Matières réalistes de l'équipement, sans aucune image à télécharger : tout est dessiné
 * dans les shaders d'après la position de repos du corps (attribut « rest »), donc les motifs
 * suivent le tissu quand le joueur bouge.
 * - maillot : maille ajourée, plis (bas du maillot, taille, coudes), coutures surpiquées,
 *   col, écusson sur la poitrine et numéro thermocollé dans le dos ;
 * - culotte : nylon, boudins de protection, ceinture ;  bas : côtes du tricot ;
 * - gants : boudins rembourrés, paume en cuir ;  casque : plastique verni, aérations ;
 * - crosse : manche effilé en carbone verni, palette courbée entourée de ruban.
 * Repère de repos : y = haut, +z = devant, +x = gauche du joueur (pose en T, bras le long de x).
 */

export type GearKind = 'jersey' | 'pants' | 'socks' | 'gloves' | 'skates' | 'helmet';

/** Bande de couleur : sur la hauteur (y) ou le long du bras (|x|), en pose de repos. */
export interface Band {
  axis: 'y' | 'x';
  min: number;
  max: number;
  color: string;
}

/* ---------------------------------------------------------------- GLSL commun */

const COMMON = /* glsl */ `
varying vec3 vRest;
float gHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float gNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(gHash(i), gHash(i + vec3(1, 0, 0)), f.x),
        mix(gHash(i + vec3(0, 1, 0)), gHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(gHash(i + vec3(0, 0, 1)), gHash(i + vec3(1, 0, 1)), f.x),
        mix(gHash(i + vec3(0, 1, 1)), gHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float gGauss(float x, float s) { return exp(-(x * x) / (s * s)); }
float gBand(float x, float a, float b, float e) {
  return smoothstep(a - e, a + e, x) * (1.0 - smoothstep(b - e, b + e, x));
}
/** Motif trop fin pour la taille du pixel : on l'efface (pas de moirage au loin). */
float gFine(vec3 p, float period) {
  float fw = length(fwidth(p));
  return 1.0 - smoothstep(period * 0.2, period * 0.7, fw);
}
/** Relief (en mètres) appliqué à la normale d'après ses dérivées à l'écran. */
vec3 gBump(vec3 surf, vec3 n, vec2 dH, float faceDir) {
  vec3 sx = dFdx(surf);
  vec3 sy = dFdy(surf);
  vec3 r1 = cross(sy, n);
  vec3 r2 = cross(n, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2);
  return normalize(abs(det) * n - grad);
}
`;

/** Motif de chaque pièce : modifie la couleur `col` et le relief `h` (m). */
const PATTERN: Record<GearKind, string> = {
  jersey: /* glsl */ `
    float ax = abs(p.x);
    float torso = 1.0 - smoothstep(0.19, 0.235, ax);
    float sleeve = 1.0 - torso;
    float a = atan(p.x, p.z + 0.02);
    // Plis : le bas du maillot tombe en plis verticaux, il gonfle à la taille.
    float lower = 1.0 - smoothstep(1.1, 1.34, p.y);
    float n1 = gNoise(p * 9.0);
    h += torso * lower * sin(a * 7.0 + sin(p.y * 11.0 + a * 2.0) * 1.3 + n1 * 2.2) * 0.0045;
    h += torso * gGauss(p.y - 1.13, 0.045) * sin(p.y * 140.0 + sin(a * 4.0) * 2.5) * 0.0016;
    // Plis sous les bras et en travers de la poitrine.
    h += torso * gGauss(ax - 0.16, 0.05) * gGauss(p.y - 1.42, 0.07)
      * sin((p.y + ax * 0.9) * 60.0 + n1 * 3.0) * 0.0022;
    // Manches : plis en accordéon au coude, plis le long du bras.
    float a2 = atan(p.z + 0.045, p.y - 1.43);
    h += sleeve * gGauss(ax - 0.47, 0.06) * sin(ax * 150.0 + sin(a2 * 3.0) * 1.8) * 0.003;
    h += sleeve * sin(a2 * 4.0 + ax * 14.0 + gNoise(p * 7.0) * 2.0) * 0.0016;
    float fold = clamp(h / 0.004, -1.0, 1.0);

    // Col côtelé, couleur des bordures.
    float r = length(vec2(p.x, p.z + 0.02));
    float trim = torso * smoothstep(1.5, 1.51, p.y) * (1.0 - smoothstep(0.1, 0.106, r));
    col = mix(col, uTrim, trim);
    h += trim * sin(atan(p.x, p.z) * 70.0) * 0.0003 * gFine(p, 0.005);

    // Écusson sur la poitrine, numéro thermocollé dans le dos (ils suivent les plis).
    vec2 uvC = vec2(0.5 + p.x / 0.21, (p.y - 1.2) / 0.21);
    float inC = torso * smoothstep(0.03, 0.07, p.z) * step(0.0, uvC.x) * step(uvC.x, 1.0)
      * step(0.0, uvC.y) * step(uvC.y, 1.0);
    vec4 crest = texture2D(uCrest, clamp(uvC, 0.0, 1.0));
    col = mix(col, crest.rgb, crest.a * inC);
    h += crest.a * inC * 0.0006;
    vec2 uvN = vec2(0.5 - p.x / 0.27, (p.y - 1.14) / 0.27);
    float inN = uNumOn * torso * (1.0 - smoothstep(-0.09, -0.05, p.z)) * step(0.0, uvN.x)
      * step(uvN.x, 1.0) * step(0.0, uvN.y) * step(uvN.y, 1.0);
    vec4 num = texture2D(uNum, clamp(uvN, 0.0, 1.0));
    col = mix(col, num.rgb, num.a * inN);
    h += num.a * inN * 0.0005;

    // Coutures : côtés du torse et emmanchures, avec deux rangs de surpiqûre.
    float sideD = abs(abs(a) - 1.5708) * 0.16;
    float seamS = torso * gGauss(sideD, 0.002) * (1.0 - smoothstep(1.46, 1.5, p.y));
    float seamA = gGauss(ax - 0.215, 0.0022);
    h -= max(seamS, seamA) * 0.0009;
    col *= 1.0 - max(seamS, seamA) * 0.18;
    float fine = gFine(p, 0.004);
    float stitch = torso * gGauss(sideD - 0.0045, 0.001) * step(0.5, fract(p.y * 260.0))
      * (1.0 - smoothstep(1.46, 1.5, p.y))
      + gGauss(ax - 0.222, 0.001) * step(0.5, fract(a2 * 32.0))
      + gGauss(p.y - 1.062, 0.001) * step(0.5, fract(a * 45.0)) * torso;
    col = mix(col, col * 1.25 + 0.06, clamp(stitch, 0.0, 1.0) * fine);
    h += clamp(stitch, 0.0, 1.0) * fine * 0.0002;

    // Maille ajourée du maillot.
    float k = 6.2832 / 0.0032;
    float w = sin(p.x * k) * sin(p.y * k * 1.15) * sin(p.z * k);
    float mf = gFine(p, 0.0032);
    h += w * 0.00012 * mf * (1.0 - trim);
    col *= 1.0 - 0.05 * mf * (w * 0.5 + 0.5);
    // Ombre dans le creux des plis, tissu un peu plus clair sur les bosses.
    col *= 1.0 + fold * 0.11;
  `,
  pants: /* glsl */ `
    float ax = abs(p.x);
    float a = atan(p.z + 0.02, p.x - sign(p.x) * 0.1);
    float thigh = smoothstep(0.64, 0.7, p.y) * (1.0 - smoothstep(0.93, 0.98, p.y));
    // Boudins de protection verticaux sur les cuisses.
    float ch = abs(sin(a * 4.5 + 0.6));
    h += thigh * (sqrt(ch) - 0.7) * 0.004;
    // Ceinture et passants.
    float belt = gBand(p.y, 1.0, 1.06, 0.003);
    h += belt * 0.0012 - gGauss(p.y - 1.0, 0.003) * 0.0012;
    col *= 1.0 - belt * 0.12;
    // Plis à l'entrejambe et au-dessus du genou.
    h += (1.0 - thigh * 0.5) * gGauss(p.y - 0.88, 0.07) * sin(p.y * 120.0 + sin(a * 3.0) * 2.0) * 0.0013;
    h += gGauss(p.y - 0.72, 0.03) * sin(a * 9.0 + gNoise(p * 12.0) * 3.0) * 0.0012;
    float fold = clamp(h / 0.003, -1.0, 1.0);
    // Couture sur le côté, nylon indéchirable (quadrillage fin).
    float side = gGauss(abs(abs(a) - 1.5708) * 0.1, 0.0016);
    h -= side * 0.0008;
    col *= 1.0 - side * 0.2;
    float k = 6.2832 / 0.005;
    float rip = max(abs(sin(p.y * k)), abs(sin((p.x + p.z) * k)));
    float mf = gFine(p, 0.005);
    h += smoothstep(0.96, 1.0, rip) * 0.00008 * mf;
    col *= 1.0 + fold * 0.12;
  `,
  socks: /* glsl */ `
    float cx = sign(p.x) * 0.105;
    float a = atan(p.z + 0.03, p.x - cx);
    float mf = gFine(p, 0.006);
    float rib = sin(a * 46.0);
    h += rib * 0.00045 * mf;
    col *= 1.0 - 0.07 * mf * (rib * 0.5 + 0.5);
    // Le bas fait des plis au-dessus du patin, et au genou.
    h += (1.0 - smoothstep(0.21, 0.32, p.y)) * sin(p.y * 170.0 + sin(a * 3.0) * 2.0) * 0.0016;
    h += gGauss(p.y - 0.56, 0.04) * sin(p.y * 130.0 + a * 2.0) * 0.0012;
    col *= 1.0 + clamp(h / 0.0016, -1.0, 1.0) * 0.08;
  `,
  gloves: /* glsl */ `
    float ax = abs(p.x);
    // Manchette évasée et dos de la main en gros boudins rembourrés, liseré blanc.
    float cuff = gBand(ax, 0.6, 0.715, 0.006);
    float rollC = pow(abs(sin((ax - 0.6) * 6.2832 / 0.076)), 0.45);
    h += cuff * (rollC - 0.75) * 0.006;
    float hand = smoothstep(0.715, 0.73, ax);
    float rollH = pow(abs(sin((ax - 0.715) * 6.2832 / 0.05)), 0.45);
    h += hand * (rollH - 0.75) * 0.004;
    col *= 1.0 - (cuff * (1.0 - rollC) + hand * (1.0 - rollH)) * 0.35;
    float edge = gBand(ax, 0.6, 0.612, 0.002) + gBand(ax, 0.705, 0.712, 0.0015);
    col = mix(col, vec3(0.9), clamp(edge, 0.0, 1.0));
    // Paume en cuir clair (dessous de la main en pose en T), grain du cuir.
    float palm = hand * (1.0 - smoothstep(1.405, 1.425, p.y));
    col = mix(col, vec3(0.42, 0.34, 0.24), palm);
    h += gNoise(p * 700.0) * 0.00018 * gFine(p, 0.0015);
  `,
  skates: /* glsl */ `
    // Coque vernie : surpiqûre de la tige, embout et talon renforcés.
    float stitch = gGauss(p.y - 0.1, 0.0012) * step(0.5, fract((p.z + p.x) * 240.0));
    col = mix(col, vec3(0.6), stitch * gFine(p, 0.004));
    float cap = smoothstep(0.07, 0.11, p.z) * (1.0 - smoothstep(0.08, 0.1, p.y));
    col = mix(col, col * 1.6 + 0.03, cap * 0.5);
    float guard = 1.0 - smoothstep(-0.11, -0.08, p.z);
    col = mix(col, vec3(0.8), guard * smoothstep(0.12, 0.15, p.y));
    h += gNoise(p * 250.0) * 0.00025 * gFine(p, 0.003);
    h -= gGauss(p.y - 0.1, 0.0015) * 0.0006;
  `,
  helmet: /* glsl */ `
    float ax = abs(p.x);
    // Aérations sur le dessus, arête centrale, réglage de taille à l'arrière.
    float top = smoothstep(1.755, 1.775, p.y);
    float slot = (1.0 - smoothstep(0.005, 0.008, abs(ax - 0.032))) * (1.0 - smoothstep(0.04, 0.046, abs(p.z + 0.01)));
    float vent = top * slot;
    col = mix(col, vec3(0.015), vent * 0.9);
    h -= vent * 0.003;
    h += gGauss(p.x, 0.01) * smoothstep(1.7, 1.76, p.y) * 0.0018;
    float split = gGauss(p.y - 1.715, 0.0016) * (1.0 - smoothstep(-0.03, 0.0, p.z));
    h -= split * 0.001;
    col *= 1.0 - split * 0.4;
    // Vis des oreillettes.
    float screw = 1.0 - smoothstep(0.006, 0.008, length(vec2(p.y - 1.68, p.z + 0.01)));
    col = mix(col, vec3(0.55), screw * step(0.07, ax));
  `,
};

type KindParams = THREE.MeshPhysicalMaterialParameters;

const PARAMS: Record<GearKind, KindParams> = {
  jersey: {
    roughness: 0.78,
    sheen: 0.7,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(0.5, 0.5, 0.5),
  },
  pants: {
    roughness: 0.5,
    sheen: 0.5,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color(0.35, 0.35, 0.35),
  },
  socks: {
    roughness: 0.88,
    sheen: 0.6,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(0.45, 0.45, 0.45),
  },
  gloves: {
    roughness: 0.55,
    sheen: 0.3,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(0.3, 0.3, 0.3),
  },
  skates: { roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.18 },
  helmet: { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 },
};

/* ---------------------------------------------------------------- textures (écusson, numéro) */

const texCache = new Map<string, THREE.Texture>();

function canvasTexture(key: string, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  let t = texCache.get(key);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    draw(c.getContext('2d')!, 256);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texCache.set(key, t);
  }
  return t;
}

/** Numéro dans le dos : blanc, cerné de la couleur foncée de l'équipe puis de blanc. */
export function numberTexture(text: string, dark: string) {
  return canvasTexture(`n|${text}|${dark}`, (g, s) => {
    const t = text.length > 3 ? text.slice(0, 3) : text;
    g.font = `900 ${t.length > 2 ? 104 : t.length > 1 ? 150 : 190}px "Arial Black", Impact, system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 22;
    g.strokeStyle = '#f6f7f9';
    g.strokeText(t, s / 2, s / 2 + 8);
    g.lineWidth = 12;
    g.strokeStyle = dark;
    g.strokeText(t, s / 2, s / 2 + 8);
    g.fillStyle = '#f6f7f9';
    g.fillText(t, s / 2, s / 2 + 8);
  });
}

/** Écusson (dessin original) : bouclier, crosses croisées, palet et étoile. */
export function crestTexture(fill: string, dark: string) {
  return canvasTexture(`c|${fill}|${dark}`, (g, s) => {
    const shield = () => {
      g.beginPath();
      g.moveTo(s * 0.5, s * 0.06);
      g.lineTo(s * 0.88, s * 0.2);
      g.quadraticCurveTo(s * 0.88, s * 0.72, s * 0.5, s * 0.95);
      g.quadraticCurveTo(s * 0.12, s * 0.72, s * 0.12, s * 0.2);
      g.closePath();
    };
    g.lineJoin = 'round';
    shield();
    g.fillStyle = '#f6f7f9';
    g.fill();
    g.save();
    g.translate(s / 2, s / 2);
    g.scale(0.84, 0.84);
    g.translate(-s / 2, -s / 2 + 4);
    shield();
    g.fillStyle = dark;
    g.fill();
    g.clip();
    // Bande diagonale.
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(0, s * 0.62);
    g.lineTo(s, s * 0.3);
    g.lineTo(s, s * 0.5);
    g.lineTo(0, s * 0.82);
    g.fill();
    g.restore();
    // Crosses croisées.
    g.strokeStyle = '#f6f7f9';
    g.lineCap = 'round';
    for (const k of [-1, 1]) {
      g.lineWidth = 15;
      g.beginPath();
      g.moveTo(s * (0.5 - k * 0.24), s * 0.22);
      g.lineTo(s * (0.5 + k * 0.15), s * 0.72);
      g.lineTo(s * (0.5 + k * 0.27), s * 0.73);
      g.stroke();
    }
    // Palet.
    g.fillStyle = '#10141a';
    g.strokeStyle = '#f6f7f9';
    g.lineWidth = 7;
    g.beginPath();
    g.ellipse(s * 0.5, s * 0.6, s * 0.12, s * 0.065, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    // Étoile.
    g.fillStyle = '#ffc531';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? s * 0.035 : s * 0.085;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      g.lineTo(s * 0.5 + Math.cos(a) * r, s * 0.33 + Math.sin(a) * r);
    }
    g.fill();
  });
}

/* ---------------------------------------------------------------- matière des vêtements */

export interface GearLook {
  kind: GearKind;
  bands: Band[];
  /** Couleur des bordures (col du maillot). */
  trim: string;
  crest?: THREE.Texture;
  number?: THREE.Texture;
}

const blank = new THREE.Texture();

const gearCache = new Map<string, THREE.Material>();

export function gearMaterial(look: GearLook): THREE.Material {
  const key = `${look.kind}|${JSON.stringify(look.bands)}|${look.trim}|${look.crest?.uuid}|${look.number?.uuid}`;
  const m = gearCache.get(key);
  if (m) return m;
  const mm = new THREE.MeshPhysicalMaterial({ vertexColors: true, ...PARAMS[look.kind] });
  const bands = look.bands
    .map((b) => {
      const col = new THREE.Color(b.color);
      const v = b.axis === 'y' ? 'p.y' : 'abs(p.x)';
      const f = (x: number) => x.toFixed(4);
      return `col = mix(col, vec3(${f(col.r)}, ${f(col.g)}, ${f(col.b)}), gBand(${v}, ${f(b.min)}, ${f(b.max)}, 0.002));`;
    })
    .join('\n');
  const uniforms = {
    uTrim: { value: new THREE.Color(look.trim) },
    uCrest: { value: look.crest ?? blank },
    uNum: { value: look.number ?? blank },
    uNumOn: { value: look.number ? 1 : 0 },
  };
  mm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 rest;\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = rest;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uTrim;
uniform sampler2D uCrest;
uniform sampler2D uNum;
uniform float uNumOn;
${COMMON}
void gearPattern(vec3 p, inout vec3 col, inout float h) {
  ${bands}
  ${PATTERN[look.kind]}
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float gH = 0.0;
vec3 gCol = diffuseColor.rgb;
gearPattern(vRest, gCol, gH);
diffuseColor.rgb = gCol;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
normal = gBump(-vViewPosition, normal, vec2(dFdx(gH), dFdy(gH)), faceDirection);`,
      );
  };
  // Même code pour la même pièce : les numéros et écussons ne sont que des textures.
  const prog = `gear|${look.kind}|${JSON.stringify(look.bands)}`;
  mm.customProgramCacheKey = () => prog;
  gearCache.set(key, mm);
  return mm;
}

/* ---------------------------------------------------------------- crosse */

/** Longueur de la palette (le talon est à x = -BLADE_LEN/2, la pointe à +BLADE_LEN/2). */
export const BLADE_LEN = 0.3;

const OBJ_VERT = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
};

/** Palette : contour arrondi (talon, pointe relevée), courbée, plus épaisse au talon. */
function buildBlade(): THREE.BufferGeometry {
  const L = BLADE_LEN / 2;
  const sh = new THREE.Shape();
  sh.moveTo(-L - 0.004, 0.026);
  sh.quadraticCurveTo(-L - 0.012, -0.03, -L + 0.012, -0.034);
  for (let i = 1; i <= 24; i++) {
    const x = -L + 0.012 + (i / 24) * (2 * L - 0.04);
    sh.lineTo(x, -0.034 + Math.pow(i / 24, 3) * 0.004);
  }
  sh.quadraticCurveTo(L + 0.018, -0.03, L + 0.012, 0.008);
  sh.quadraticCurveTo(L + 0.004, 0.036, L - 0.03, 0.036);
  for (let i = 1; i <= 20; i++) {
    const x = L - 0.03 - (i / 20) * (2 * L - 0.04);
    sh.lineTo(x, 0.036 - (i / 20) * 0.006);
  }
  sh.lineTo(-L - 0.004, 0.026);
  const g = new THREE.ExtrudeGeometry(sh, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 2,
    curveSegments: 8,
  });
  g.translate(0, 0, -0.004);
  // Courbure de la palette (pointe vers l'avant) et palette plus fine vers la pointe.
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const t = (x + L) / (2 * L);
    pos.setZ(i, pos.getZ(i) * (1.15 - t * 0.4) + 0.022 * t * t);
  }
  g.computeVertexNormals();
  return g;
}

/** Manche rectangulaire aux coins arrondis, effilé dans le dernier quart (vers la palette). */
function buildShaft(): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(0.03, 1, 0.022, 2, 0.007);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const k = 1 - (1 - THREE.MathUtils.smoothstep(y, -0.5, -0.25)) * 0.22;
    pos.setX(i, pos.getX(i) * k);
    pos.setZ(i, pos.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Ruban de tissu blanc : enroulé en biais, bords qui se chevauchent, traces de palet. */
const TAPE = /* glsl */ `
float tapeAt(vec3 q, float pitch, float slope, inout vec3 col) {
  float t = fract((q.x * slope + q.y) / pitch);
  float edge = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.9, 1.0, t));
  vec3 tape = vec3(0.86, 0.87, 0.85) * (0.9 + 0.1 * edge);
  float wear = smoothstep(0.55, 0.85, gNoise(q * 60.0)) * 0.45;
  tape = mix(tape, vec3(0.16, 0.17, 0.19), wear);
  col = tape;
  return t * 0.0005 + gNoise(q * 900.0) * 0.00012;
}
`;

const stickCommon = /* glsl */ `
varying vec3 vObj;
${COMMON.replace('varying vec3 vRest;', '')}
${TAPE}
`;

export interface StickParts {
  shaftGeo: THREE.BufferGeometry;
  knobGeo: THREE.BufferGeometry;
  bladeGeo: THREE.BufferGeometry;
  shaft: THREE.Material;
  knob: THREE.Material;
  blade: THREE.Material;
}

let stickParts: StickParts | null = null;

export function stickParts3D(): StickParts {
  if (stickParts) return stickParts;

  // Manche en carbone verni ; zone graphique mate avec un liseré orange.
  const shaft = new THREE.MeshPhysicalMaterial({
    color: '#15171b',
    roughness: 0.42,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
  });
  shaft.onBeforeCompile = (sh) => {
    OBJ_VERT(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${stickCommon}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float gH = 0.0;
{
  float y = vObj.y;
  float panel = gBand(y, 0.08, 0.34, 0.002);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.055, 0.065), panel);
  float line = gBand(y, 0.075, 0.082, 0.001) + gBand(y, 0.338, 0.343, 0.001);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.38, 0.05), clamp(line, 0.0, 1.0));
  float bar = gBand(y, 0.12, 0.3, 0.002) * (1.0 - smoothstep(0.0025, 0.0035, abs(vObj.x)));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.62, 0.66), bar * 0.7);
  // Tissage du carbone (sergé), visible de près.
  float k = 6.2832 / 0.004;
  float tw = sin((vObj.x + vObj.z) * k + y * k * 0.25) * sin((vObj.x - vObj.z) * k - y * k * 0.25);
  diffuseColor.rgb *= 1.0 + tw * 0.12 * (1.0 - panel);
}`,
      );
  };
  shaft.customProgramCacheKey = () => 'stick-shaft';

  // Bouchon de ruban en haut du manche.
  const knob = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 });
  knob.onBeforeCompile = (sh) => {
    OBJ_VERT(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${stickCommon}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec3 tc = diffuseColor.rgb;
float a = atan(vObj.z, vObj.x) / 6.2832;
float t = fract(a + vObj.y * 7.0);
float ring = smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.85, 1.0, t));
diffuseColor.rgb = vec3(0.9, 0.9, 0.88) * (0.82 + 0.18 * ring);
float gH = (1.0 - t) * 0.0006;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
normal = gBump(-vViewPosition, normal, vec2(dFdx(gH), dFdy(gH)), faceDirection);`,
      );
  };
  knob.customProgramCacheKey = () => 'stick-knob';

  // Palette : carbone au talon et à la pointe, ruban au milieu.
  const blade = new THREE.MeshStandardMaterial({ color: '#16181c', roughness: 0.38 });
  blade.onBeforeCompile = (sh) => {
    OBJ_VERT(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${stickCommon}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float gH = 0.0;
float tapeM = gBand(vObj.x, -0.125, 0.135, 0.002);
{
  vec3 tc = diffuseColor.rgb;
  float th = tapeAt(vObj, 0.02, 0.45, tc);
  diffuseColor.rgb = mix(diffuseColor.rgb, tc, tapeM);
  gH = th * tapeM + tapeM * 0.0012;
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.92, tapeM);',
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
normal = gBump(-vViewPosition, normal, vec2(dFdx(gH), dFdy(gH)), faceDirection);`,
      );
  };
  blade.customProgramCacheKey = () => 'stick-blade';

  stickParts = {
    shaftGeo: buildShaft(),
    knobGeo: new THREE.CylinderGeometry(0.0185, 0.0185, 1, 16, 1),
    bladeGeo: buildBlade(),
    shaft,
    knob,
    blade,
  };
  return stickParts;
}
