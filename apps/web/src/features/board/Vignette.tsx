import { useMemo } from 'react';
import { compileScenario, walkTree, type PlayTree, type Scenario } from '@hockey-strat/engine';
import { BoardContext } from './BoardContext';
import { FrameLayer } from './FrameLayer';
import { RinkLayer } from './RinkLayer';
import { worldTransform } from './viewport';

const RATIO = 1.3;

/**
 * Petit dessin d'une action : la vraie position de départ, cadrée sur les joueurs.
 * Remplace la description écrite dans les listes.
 */
export function Vignette({ scenario, tree }: { scenario?: Scenario; tree?: PlayTree }) {
  const { timeline, frame } = useMemo(() => {
    const t = compileScenario(tree ? walkTree(tree, []).scenario : scenario!);
    return { timeline: t, frame: t.frameAt(0) };
  }, [scenario, tree]);
  const { surface, roster } = timeline;
  const L = surface.length;

  // Comme sur téléphone, on attaque vers le haut : écran = (y, L - x).
  const pts = roster
    .filter((r) => r.role !== 'goalie' || roster.length < 3)
    .flatMap((r) => (frame.players[r.id] ? [frame.players[r.id]!.pos] : []))
    .concat(frame.puck ? [frame.puck.pos] : [])
    .map((p) => ({ x: p.y, y: L - p.x }));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const w = Math.max(17, x1 - x0 + 7, (y1 - y0 + 9) * RATIO);
  const h = w / RATIO;
  // Le cadre reste sur la patinoire (avec un peu de bande visible).
  // En bas, on laisse la place du titre collé sur l'image.
  const keep = (c: number, len: number, max: number, extra = 1) =>
    len >= max + 1 + extra ? max / 2 : Math.min(max + extra - len / 2, Math.max(len / 2 - 1, c));
  const cx = keep((x0 + x1) / 2, w, surface.width);
  const cy = keep((y0 + y1) / 2 + h * 0.03, h, L, h * 0.16);
  const box = { x: cx - w / 2, y: cy - h / 2, w, h };

  return (
    <svg className="vignette" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} aria-hidden>
      <BoardContext.Provider
        value={{
          portrait: true,
          tokenScale: w / 14,
          pxPerMeter: 10,
          visible: box,
          surfaceLength: L,
        }}
      >
        <g transform={worldTransform(surface, true)}>
          <RinkLayer surface={surface} />
          <FrameLayer roster={roster} frame={frame} reach="none" />
        </g>
      </BoardContext.Provider>
    </svg>
  );
}
