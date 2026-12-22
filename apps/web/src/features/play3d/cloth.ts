import * as THREE from 'three';
import type { TeamSide } from '@hockey-strat/engine';
import { KIT, canvasTex, dice, drawViper } from './look';

/**
 * Les tissus des tenues, dessinés ici sans aucune image à télécharger. Chez nous : bleu nuit,
 * empiècement d'épaules et bas en écailles de serpent orange, bandes orange-blanc-orange.
 * En face : blanc à larges bandes noires. Le tissu a la fine maille ajourée d'un maillot.
 */

type G = CanvasRenderingContext2D;

/**
 * Écailles de serpent : des hexagones irréguliers, serrés, arrondis, qui se décalent d'un rang
 * à l'autre. Le motif se raccorde sur la largeur (le vêtement fait le tour du corps).
 */
function scales(g: G, w: number, y0: number, y1: number, size: number, color: string, seed = 5) {
  const roll = dice(seed);
  const cols = Math.round(w / size);
  const sx = w / cols;
  const sy = size * 0.72;
  const rows = Math.ceil((y1 - y0) / sy) + 1;
  const jit = Array.from({ length: (rows + 2) * cols * 2 }, () => roll() - 0.5);
  /** Sommet commun à trois écailles : même décalage pour les voisines. */
  const corner = (c: number, r: number): [number, number] => {
    const k = (((c % (cols * 2)) + cols * 2) % (cols * 2)) + 0;
    const j = ((r + 1) * cols * 2 + k) % jit.length;
    return [
      (c * sx) / 2 + jit[j]! * sx * 0.36,
      y0 + r * sy + jit[(j * 7 + 3) % jit.length]! * sy * 0.3,
    ];
  };
  g.save();
  g.beginPath();
  g.rect(0, y0, w, y1 - y0);
  g.clip();
  g.fillStyle = color;
  g.lineJoin = 'round';
  for (let r = -1; r < rows; r++)
    for (let c = -1; c <= cols; c++) {
      const o = c * 2 + (r & 1);
      const pts = [
        corner(o, r),
        corner(o + 1, r),
        corner(o + 2, r),
        corner(o + 2, r + 1),
        corner(o + 1, r + 1),
        corner(o, r + 1),
      ];
      pts[1]![1] -= sy * 0.3;
      pts[4]![1] -= sy * 0.3;
      const cx = pts.reduce((s, p) => s + p[0], 0) / 6;
      const cy = pts.reduce((s, p) => s + p[1], 0) / 6;
      const k = 0.8;
      g.beginPath();
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % 6]!;
        const ax = cx + (p[0] - cx) * k;
        const ay = cy + (p[1] - cy) * k;
        const bx = cx + (q[0] - cx) * k;
        const by = cy + (q[1] - cy) * k;
        if (!i) g.moveTo((ax + bx) / 2, (ay + by) / 2);
        else g.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
      });
      g.closePath();
      g.fill();
    }
  g.restore();
}

const stripe = (g: G, w: number, h: number, a: number, b: number, color: string) => {
  g.fillStyle = color;
  g.fillRect(0, a * h, w, (b - a) * h);
};

/** Maille ajourée : un petit relief répété. */
let holes: HTMLCanvasElement | null = null;
function mesh(x: number, y: number) {
  holes ??= canvasTex(
    32,
    32,
    (g) => {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 32, 32);
      g.fillStyle = '#555';
      for (const [cx, cy] of [
        [8, 8],
        [24, 24],
      ] as const) {
        g.beginPath();
        g.ellipse(cx, cy, 4, 5.5, 0, 0, 7);
        g.fill();
      }
    },
    false,
  ).image as HTMLCanvasElement;
  const t = new THREE.CanvasTexture(holes);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(x, y);
  t.anisotropy = 4;
  return t;
}

/** Tissu mat, avec un reflet doux sur les bords qui détache le bleu nuit du décor. */
function fabric(map: THREE.Texture, x: number, y: number, roughness = 0.8) {
  const m = new THREE.MeshStandardMaterial({
    map,
    bumpMap: mesh(x, y),
    bumpScale: 0.7,
    roughness,
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float rimF = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.0);
outgoingLight += (diffuseColor.rgb * 0.5 + vec3(0.05, 0.06, 0.09)) * rimF;
#include <opaque_fragment>`,
    );
  };
  m.customProgramCacheKey = () => 'fabric';
  return m;
}

/** Numéro du dos, à l'ancienne : chiffres blancs épais, coins coupés, cernés de couleur. */
function drawNumber(
  g: G,
  text: string,
  x: number,
  y: number,
  size: number,
  fill: string,
  edge: string,
) {
  g.save();
  g.translate(x, y);
  g.font = `900 ${size}px Ruban, "Arial Black", Impact, system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'miter';
  g.miterLimit = 3;
  const max = size * 1.45;
  g.strokeStyle = edge;
  g.lineWidth = size * 0.13;
  g.strokeText(text, 0, 0, max);
  g.fillStyle = fill;
  g.fillText(text, 0, 0, max);
  g.restore();
}

function jersey(team: TeamSide, text: string, name: string) {
  const k = KIT[team];
  return canvasTex(1536, 592, (g, w, h) => {
    g.fillStyle = k.main;
    g.fillRect(0, 0, w, h);
    if (team === 'home') {
      // Écailles ton sur ton sur tout le corps, puis l'empiècement orange des épaules.
      scales(g, w, h * 0.3, h * 0.82, 21, k.soft, 9);
      const yoke = (x: number) => h * (0.315 + 0.035 * Math.cos((x / w) * Math.PI * 4));
      g.save();
      g.beginPath();
      g.moveTo(0, h * 0.06);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, yoke(x));
      g.lineTo(w, h * 0.06);
      g.closePath();
      g.clip();
      g.fillStyle = k.dark;
      g.fillRect(0, 0, w, h);
      scales(g, w, h * 0.05, h * 0.4, 25, k.second);
      g.restore();
      g.strokeStyle = k.second;
      g.lineWidth = 9;
      g.beginPath();
      for (let x = -8; x <= w + 8; x += 8) g.lineTo(x, yoke(x));
      g.stroke();
      stripe(g, w, h, 0.82, 0.87, k.second);
      stripe(g, w, h, 0.87, 0.905, k.trim);
      stripe(g, w, h, 0.905, 0.955, k.second);
    } else {
      stripe(g, w, h, 0.06, 0.2, k.trim);
      stripe(g, w, h, 0.2, 0.225, k.dark);
      stripe(g, w, h, 0.79, 0.815, k.dark);
      stripe(g, w, h, 0.815, 0.9, k.trim);
      stripe(g, w, h, 0.9, 0.925, k.dark);
    }
    stripe(g, w, h, 0, 0.055, k.collar);
    drawNumber(
      g,
      text,
      w * 0.75,
      h * (name ? 0.63 : 0.59),
      h * (name ? 0.4 : 0.48),
      k.number,
      k.edge,
    );
    if (name) {
      // Le prénom au-dessus du numéro, comme les grands.
      g.font = `900 ${h * 0.115}px Ruban, "Arial Black", system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = k.second;
      g.fillText(name.toUpperCase(), w * 0.75, h * 0.395, w * 0.3);
    }
    // Lacet au col, devant.
    g.strokeStyle = k.trim;
    g.lineWidth = 6;
    g.beginPath();
    for (let i = 0; i < 3; i++) {
      const y = h * (0.075 + i * 0.045);
      g.moveTo(w * 0.25 - 16, y);
      g.lineTo(w * 0.25 + 16, y + 18);
      g.moveTo(w * 0.25 + 16, y);
      g.lineTo(w * 0.25 - 16, y + 18);
    }
    g.stroke();
    if (team === 'home') {
      g.save();
      g.translate(w * 0.25, h * 0.55);
      drawViper(g, h * 0.17, k.second, k.dark, '#ffffff');
      g.restore();
    } else drawNumber(g, text, w * 0.25, h * 0.5, h * 0.26, k.number, k.edge);
  });
}

/** Haut de l'image = poignet ou cheville (v = 1) ; bas = épaule ou genou (v = 0). */
function limb(team: TeamSide, kind: 'sleeve' | 'sock') {
  const k = KIT[team];
  return canvasTex(384, 384, (g, w, h) => {
    g.fillStyle = k.main;
    g.fillRect(0, 0, w, h);
    const band = (a: number, b: number, color: string) => stripe(g, w, h, 1 - b, 1 - a, color);
    if (kind === 'sleeve') {
      if (team === 'home') {
        g.fillStyle = k.dark;
        g.fillRect(0, h * 0.76, w, h * 0.24);
        scales(g, w, h * 0.76, h, 21, k.second, 3);
        band(0.225, 0.245, k.second);
      }
      band(0.5, 0.59, k.trim);
      band(0.61, 0.7, team === 'home' ? k.second : k.dark);
    } else if (team === 'home') {
      g.fillStyle = k.dark;
      g.fillRect(0, 0, w, h);
      scales(g, w, 0, h, 27, k.second, 11);
    } else {
      band(0.3, 0.62, k.trim);
      band(0.26, 0.3, k.dark);
      band(0.62, 0.66, k.dark);
    }
  });
}

/** Culotte : nylon uni et bande orange-blanc-orange sur les côtés. */
function trousers(team: TeamSide) {
  const k = KIT[team];
  return canvasTex(512, 64, (g, w, h) => {
    g.fillStyle = k.pants;
    g.fillRect(0, 0, w, h);
    for (const u of [0.25, 0.75]) {
      g.fillStyle = team === 'home' ? k.second : k.dark;
      g.fillRect(w * u - 27, 0, 54, h);
      g.fillStyle = team === 'home' ? k.trim : k.main;
      g.fillRect(w * u - 9, 0, 18, h);
    }
  });
}

const cache = new Map<string, THREE.Material>();
function cached(key: string, make: () => THREE.Material) {
  let m = cache.get(key);
  if (!m) cache.set(key, (m = make()));
  return m;
}

export const jerseyCloth = (team: TeamSide, text: string, name = '') =>
  cached(`${team}|${text}|${name}`, () => fabric(jersey(team, text, name), 110, 44));
export const limbCloth = (team: TeamSide, kind: 'sleeve' | 'sock') =>
  cached(`${team}|${kind}`, () => fabric(limb(team, kind), 40, 30, kind === 'sock' ? 0.9 : 0.8));
export const pantsCloth = (team: TeamSide) =>
  cached(`${team}|pants`, () => fabric(trousers(team), 60, 24, 0.55));
