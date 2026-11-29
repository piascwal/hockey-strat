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
  if (xs.length === 0) return 'full';
  const mid = surface.length / 2;
  if (Math.min(...xs) > mid - 3) return 'attack';
  if (Math.max(...xs) < mid + 3) return 'defense';
  return 'full';
}
