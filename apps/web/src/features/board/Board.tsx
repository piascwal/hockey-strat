import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type PointerEventHandler,
  type ReactNode,
} from 'react';
import type { SurfaceSpec, Vec2 } from '@hockey-strat/engine';
import { Icon } from '../../shared/ui/Icon';
import { useElementSize, useScreenPortrait } from '../../shared/useOrientation';
import { BoardContext } from './BoardContext';
import { RinkLayer } from './RinkLayer';
import {
  clampView,
  clientToWorld,
  parseViewBox,
  pixelsPerMeter,
  viewBoxFor,
  viewOrigin,
  worldRect,
  worldTransform,
  zoomView,
  type ViewBox,
  type ViewPreset,
  type WorldRect,
} from './viewport';
import { capturePointer } from '../../shared/pointer';

export interface BoardHandle {
  toWorld(clientX: number, clientY: number): Vec2;
  pxPerMeter(): number;
  resetZoom(): void;
}

interface BoardProps {
  surface: SurfaceSpec;
  view?: ViewPreset;
  children?: ReactNode;
  /** Gestes à un doigt (édition). Le pincement à deux doigts est géré ici et annule le geste en cours. */
  onPointerDown?: PointerEventHandler<SVGSVGElement>;
  onPointerMove?: PointerEventHandler<SVGSVGElement>;
  onPointerUp?: PointerEventHandler<SVGSVGElement>;
  onPointerCancel?: PointerEventHandler<SVGSVGElement>;
  /** Toucher bref (sans glisser) : ex. lecture / pause. */
  onTap?(): void;
  /** Déplacer la vue avec un seul doigt quand on est zoomé (hors édition). */
  panWithOneFinger?: boolean;
  /**
   * Zone du terrain (coordonnées monde) à cadrer automatiquement, avec une transition douce.
   * null = retour à la vue complète.
   */
  focus?: WorldRect | null;
}

const MAX_ZOOM = 6;

interface Pinch {
  startDist: number;
  startView: ViewBox;
  /** Point du terrain (coordonnées vue) sous le milieu des deux doigts au départ. */
  anchor: Vec2;
}

/**
 * Surface de rendu générique : affiche une patinoire en coordonnées « mètres »,
 * pivotée en portrait, avec zoom à deux doigts / molette et déplacement.
 */
export const Board = forwardRef<BoardHandle, BoardProps>(function Board(
  { surface, view = 'full', children, onTap, panWithOneFinger, focus, ...handlers },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const worldRef = useRef<SVGGElement>(null);
  const size = useElementSize(containerRef);
  const portrait = useScreenPortrait();
  const baseViewBox = viewBoxFor(surface, worldRect(surface, view), portrait);
  const base = parseViewBox(baseViewBox);
  const [zoom, setZoom] = useState<ViewBox | null>(null);

  // Changement de zone ou d'orientation : on repart de la vue complète.
  useEffect(() => setZoom(null), [baseViewBox]);

  const current = zoom ?? base;
  const ppm = size.width > 0 ? Math.min(size.width / current.w, size.height / current.h) : 10;

  // Cadrage automatique (ex. au moment d'un choix) : transition douce vers la zone demandée.
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const focusKey = focus ? `${focus.x0}|${focus.x1}|${focus.y0}|${focus.y1}` : '';
  useEffect(() => {
    if (!size.width || !size.height) return;
    const from = zoomRef.current ?? base;
    let target: ViewBox = base;
    if (focus) {
      const vb = parseViewBox(viewBoxFor(surface, focus, portrait));
      const aspect = size.width / size.height;
      let w = Math.max(vb.w, vb.h * aspect, base.w / MAX_ZOOM);
      let h = w / aspect;
      if (h < vb.h) {
        h = vb.h;
        w = h * aspect;
      }
      const cx = vb.x + vb.w / 2;
      const cy = vb.y + vb.h / 2;
      // On reste dans le terrain quand c'est possible.
      const fit = (c: number, len: number, b0: number, bLen: number) =>
        len >= bLen ? b0 + bLen / 2 : Math.min(b0 + bLen - len / 2, Math.max(b0 + len / 2, c));
      const x = fit(cx, w, base.x, base.w) - w / 2;
      const y = fit(cy, h, base.y, base.h) - h / 2;
      target = w >= base.w && h >= base.h ? base : { x, y, w, h };
    }
    const start = performance.now();
    const duration = 450;
    let raf = 0;
    const step = (now: number) => {
      const u = Math.min(1, (now - start) / duration);
      const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
      const lerp = (a: number, b: number) => a + (b - a) * e;
      const v = {
        x: lerp(from.x, target.x),
        y: lerp(from.y, target.y),
        w: lerp(from.w, target.w),
        h: lerp(from.h, target.h),
      };
      setZoom(u >= 1 && target === base ? null : v);
      if (u < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // Le cadrage ne dépend que de la zone demandée (et de la taille de l'écran).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, size.width, size.height, baseViewBox]);

  // Zone réellement visible (avec les bandes autour, mode « meet ») : sert à placer les bulles.
  const visible: ViewBox =
    size.width > 0
      ? {
          x: current.x + current.w / 2 - size.width / ppm / 2,
          y: current.y + current.h / 2 - size.height / ppm / 2,
          w: size.width / ppm,
          h: size.height / ppm,
        }
      : current;
  // Un pion doit faire au moins ~24 px de diamètre pour rester lisible et attrapable.
  const tokenScale = Math.min(1.2, Math.max(1, 24 / (1.36 * ppm)));

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const forwarded = useRef<number | null>(null);
  const pinch = useRef<Pinch | null>(null);
  const pan = useRef<{ id: number; last: { x: number; y: number } } | null>(null);
  const tap = useRef<{ id: number; x: number; y: number; t: number; moved: boolean } | null>(null);

  const rectOf = () => svgRef.current?.getBoundingClientRect() ?? new DOMRect(0, 0, 1, 1);
  const toView = (clientX: number, clientY: number, v: ViewBox): Vec2 => {
    const o = viewOrigin(rectOf(), v);
    return { x: v.x + (clientX - o.left) / o.scale, y: v.y + (clientY - o.top) / o.scale };
  };
  const setView = (v: ViewBox) => {
    const c = clampView(v, base, MAX_ZOOM);
    setZoom(c.w >= base.w - 1e-6 ? null : c);
  };

  useImperativeHandle(ref, () => ({
    toWorld: (x, y) => (worldRef.current ? clientToWorld(worldRef.current, x, y) : { x: 0, y: 0 }),
    pxPerMeter: () => (worldRef.current ? pixelsPerMeter(worldRef.current) : 10),
    resetZoom: () => setZoom(null),
  }));

  const midpoint = () => {
    const pts = [...pointers.current.values()];
    return {
      x: (pts[0]!.x + pts[1]!.x) / 2,
      y: (pts[0]!.y + pts[1]!.y) / 2,
      d: Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y),
    };
  };

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const n = pointers.current.size;
    if (n === 1) {
      tap.current = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        t: performance.now(),
        moved: false,
      };
      if (panWithOneFinger && zoom) {
        capturePointer(e.currentTarget, e.pointerId);
        pan.current = { id: e.pointerId, last: { x: e.clientX, y: e.clientY } };
      } else {
        forwarded.current = e.pointerId;
        handlers.onPointerDown?.(e);
      }
    } else if (n === 2) {
      // Deuxième doigt : on annule le geste d'édition et on démarre le pincement.
      if (forwarded.current !== null) handlers.onPointerCancel?.(e);
      forwarded.current = null;
      pan.current = null;
      tap.current = null;
      capturePointer(e.currentTarget, e.pointerId);
      const m = midpoint();
      pinch.current = {
        startDist: Math.max(m.d, 1),
        startView: current,
        anchor: toView(m.x, m.y, current),
      };
    }
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const t = tap.current;
    if (t && t.id === e.pointerId && Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10)
      t.moved = true;

    const p = pinch.current;
    if (p && pointers.current.size >= 2) {
      const m = midpoint();
      const k = m.d / p.startDist;
      const w = p.startView.w / k;
      const h = p.startView.h / k;
      // Le point du terrain saisi reste sous les doigts.
      const o = viewOrigin(rectOf(), { x: 0, y: 0, w, h });
      setView({
        w,
        h,
        x: p.anchor.x - (m.x - o.left) / o.scale,
        y: p.anchor.y - (m.y - o.top) / o.scale,
      });
      return;
    }
    const pn = pan.current;
    if (pn && pn.id === e.pointerId && zoom) {
      const o = viewOrigin(rectOf(), zoom);
      setView({
        ...zoom,
        x: zoom.x - (e.clientX - pn.last.x) / o.scale,
        y: zoom.y - (e.clientY - pn.last.y) / o.scale,
      });
      pn.last = { x: e.clientX, y: e.clientY };
      return;
    }
    if (forwarded.current === e.pointerId) handlers.onPointerMove?.(e);
  };

  const onPointerEnd = (e: ReactPointerEvent<SVGSVGElement>, cancelled: boolean) => {
    if (!pointers.current.delete(e.pointerId)) return;
    if (forwarded.current === e.pointerId) {
      forwarded.current = null;
      if (cancelled) handlers.onPointerCancel?.(e);
      else handlers.onPointerUp?.(e);
    }
    if (pan.current?.id === e.pointerId) pan.current = null;
    if (pinch.current && pointers.current.size < 2) pinch.current = null;
    const t = tap.current;
    if (t && t.id === e.pointerId) {
      tap.current = null;
      if (!cancelled && !t.moved && performance.now() - t.t < 400) onTap?.();
    }
  };

  const onWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    const k = Math.exp(-e.deltaY * 0.0015);
    setView(zoomView(current, toView(e.clientX, e.clientY, current), k));
  };

  return (
    <div ref={containerRef} className="board-area">
      <svg
        ref={svgRef}
        className="board-svg"
        viewBox={zoom ? `${zoom.x} ${zoom.y} ${zoom.w} ${zoom.h}` : baseViewBox}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => onPointerEnd(e, false)}
        onPointerCancel={(e) => onPointerEnd(e, true)}
        onWheel={onWheel}
        onContextMenu={(e) => e.preventDefault()}
      >
        <BoardContext.Provider
          value={{ portrait, tokenScale, pxPerMeter: ppm, visible, surfaceLength: surface.length }}
        >
          <g ref={worldRef} transform={worldTransform(surface, portrait)}>
            <RinkLayer surface={surface} />
            {children}
          </g>
        </BoardContext.Provider>
      </svg>
      {zoom && !focus && (
        <button
          className="zoom-reset"
          onClick={() => setZoom(null)}
          aria-label="Voir toute la zone"
        >
          <Icon name="zoom-out" size={20} />
        </button>
      )}
    </div>
  );
});
