import {
  forwardRef,
  useImperativeHandle,
  useRef,
  type ReactNode,
  type PointerEventHandler,
} from 'react';
import type { SurfaceSpec, Vec2 } from '@hockey-strat/engine';
import { useElementSize, useScreenPortrait } from '../../shared/useOrientation';
import { BoardContext } from './BoardContext';
import { RinkLayer } from './RinkLayer';
import {
  clientToWorld,
  pixelsPerMeter,
  viewBoxFor,
  worldRect,
  worldTransform,
  type ViewPreset,
} from './viewport';

export interface BoardHandle {
  toWorld(clientX: number, clientY: number): Vec2;
  pxPerMeter(): number;
}

interface BoardProps {
  surface: SurfaceSpec;
  view?: ViewPreset;
  children?: ReactNode;
  onPointerDown?: PointerEventHandler<SVGSVGElement>;
  onPointerMove?: PointerEventHandler<SVGSVGElement>;
  onPointerUp?: PointerEventHandler<SVGSVGElement>;
  onPointerCancel?: PointerEventHandler<SVGSVGElement>;
}

/**
 * Surface de rendu générique : affiche une patinoire en coordonnées « mètres »,
 * en paysage ou pivotée en portrait selon la place disponible.
 */
export const Board = forwardRef<BoardHandle, BoardProps>(function Board(
  { surface, view = 'full', children, ...handlers },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<SVGGElement>(null);
  const size = useElementSize(containerRef);
  const portrait = useScreenPortrait();
  const rect = worldRect(surface, view);
  const vbW = portrait ? rect.y1 - rect.y0 : rect.x1 - rect.x0;
  const vbH = portrait ? rect.x1 - rect.x0 : rect.y1 - rect.y0;
  const ppm = size.width > 0 ? Math.min(size.width / vbW, size.height / vbH) : 10;
  // Un pion doit faire au moins ~26 px de diamètre pour rester lisible et attrapable.
  const tokenScale = Math.min(1.2, Math.max(1, 24 / (1.36 * ppm)));

  useImperativeHandle(ref, () => ({
    toWorld: (x, y) => (worldRef.current ? clientToWorld(worldRef.current, x, y) : { x: 0, y: 0 }),
    pxPerMeter: () => (worldRef.current ? pixelsPerMeter(worldRef.current) : 10),
  }));

  return (
    <div ref={containerRef} className="board-area">
      <svg
        className="board-svg"
        viewBox={viewBoxFor(surface, rect, portrait)}
        preserveAspectRatio="xMidYMid meet"
        {...handlers}
        onContextMenu={(e) => e.preventDefault()}
      >
        <BoardContext.Provider value={{ portrait, tokenScale }}>
          <g ref={worldRef} transform={worldTransform(surface, portrait)}>
            <RinkLayer surface={surface} />
            {children}
          </g>
        </BoardContext.Provider>
      </svg>
    </div>
  );
});
