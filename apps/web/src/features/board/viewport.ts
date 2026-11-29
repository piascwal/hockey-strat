import type { SurfaceSpec, Vec2 } from '@hockey-strat/engine';

export type ViewPreset = 'full' | 'attack' | 'defense';

export interface WorldRect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

const MARGIN = 1.2;

export function worldRect(surface: SurfaceSpec, view: ViewPreset): WorldRect {
  const L = surface.length;
  const base = { y0: -MARGIN, y1: surface.width + MARGIN };
  if (view === 'attack') return { x0: L / 2 - 3, x1: L + MARGIN, ...base };
  if (view === 'defense') return { x0: -MARGIN, x1: L / 2 + 3, ...base };
  return { x0: -MARGIN, x1: L + MARGIN, ...base };
}

/**
 * En portrait, on fait pivoter la patinoire de 90° : on attaque vers le HAUT.
 * Monde (x, y) → écran (y, L - x).
 */
export function viewBoxFor(surface: SurfaceSpec, rect: WorldRect, portrait: boolean): string {
  if (!portrait) return `${rect.x0} ${rect.y0} ${rect.x1 - rect.x0} ${rect.y1 - rect.y0}`;
  const L = surface.length;
  return `${rect.y0} ${L - rect.x1} ${rect.y1 - rect.y0} ${rect.x1 - rect.x0}`;
}

export function worldTransform(surface: SurfaceSpec, portrait: boolean): string | undefined {
  return portrait ? `translate(0 ${surface.length}) rotate(-90)` : undefined;
}

/** Convertit un point écran (clientX/Y) en coordonnées terrain via la matrice SVG. */
export function clientToWorld(g: SVGGraphicsElement, clientX: number, clientY: number): Vec2 {
  const m = g.getScreenCTM();
  if (!m) return { x: 0, y: 0 };
  const inv = m.inverse();
  return {
    x: inv.a * clientX + inv.c * clientY + inv.e,
    y: inv.b * clientX + inv.d * clientY + inv.f,
  };
}

/** Nombre de pixels écran par mètre (pour régler les seuils tactiles). */
export function pixelsPerMeter(g: SVGGraphicsElement): number {
  const m = g.getScreenCTM();
  return m ? Math.hypot(m.a, m.b) : 10;
}

/** Choisit automatiquement la zone à afficher selon où se passe l'action. */
export function autoView(surface: SurfaceSpec, xs: readonly number[]): ViewPreset {
  // Petites surfaces (tiers de glace, roller) : on montre toujours tout.
  if (xs.length === 0 || surface.length < 45) return 'full';
  const mid = surface.length / 2;
  if (Math.min(...xs) > mid - 3) return 'attack';
  if (Math.max(...xs) < mid + 3) return 'defense';
  return 'full';
}

/** viewBox courante (coordonnées « écran » du SVG, après rotation éventuelle). */
export interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function parseViewBox(s: string): ViewBox {
  const [x = 0, y = 0, w = 1, h = 1] = s.split(' ').map(Number);
  return { x, y, w, h };
}

/** Position et échelle du contenu dans l'élément (preserveAspectRatio « meet », centré). */
export function viewOrigin(
  rect: { left: number; top: number; width: number; height: number },
  v: ViewBox,
) {
  const scale = Math.min(rect.width / v.w, rect.height / v.h);
  return {
    scale,
    left: rect.left + (rect.width - v.w * scale) / 2,
    top: rect.top + (rect.height - v.h * scale) / 2,
  };
}

/** Garde la vue zoomée à l'intérieur de la vue de base (et le zoom entre 1× et max). */
export function clampView(v: ViewBox, base: ViewBox, maxZoom: number): ViewBox {
  const w = Math.min(base.w, Math.max(base.w / maxZoom, v.w));
  const h = (w * base.h) / base.w;
  const x = Math.min(base.x + base.w - w, Math.max(base.x, v.x + (v.w - w) / 2));
  const y = Math.min(base.y + base.h - h, Math.max(base.y, v.y + (v.h - h) / 2));
  return { x, y, w, h };
}

/** Zoom de facteur k autour d'un point (en coordonnées de vue). */
export function zoomView(v: ViewBox, around: { x: number; y: number }, k: number): ViewBox {
  const w = v.w / k;
  const h = v.h / k;
  return { w, h, x: around.x - (around.x - v.x) / k, y: around.y - (around.y - v.y) / k };
}
