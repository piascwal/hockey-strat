import { useEffect, useMemo, useRef, useState } from 'react';
import type { Frame, Marker, PlayChoice, Vec2, compileScenario } from '@hockey-strat/engine';
import { Icon, resolveIcon } from '../../shared/ui/Icon';
import { readProfile } from '../me/profile';
import { wrapLabel } from '../play/ChoiceLayer';
import { FOCUS_COLOR, TEAM_COLORS } from '../board/colors';
import { CAMERA_BEHIND, CAMERA_CHOOSE, CAMERA_EYES, Rink3D, ZOOM_MAX, ZOOM_MIN } from './scene';
import type { ExtraFrame } from './crowd';
import type { View3DMode } from './viewMode';
import './play3d.css';

/**
 * Vue 3D d'une image du moteur (three.js), réutilisable partout où l'on regarde une action :
 * « Jouer l'action », lecture de l'Ardoise. Caméra derrière le joueur suivi, ou dans ses yeux.
 * - le joueur suivi : le joueur coaché (« Moi ») s'il existe, sinon le porteur du palet ;
 * - glisser le doigt (ou la souris) pour regarder autour, toucher bref = pause / lecture ;
 * - pincer à deux doigts (ou molette) pour zoomer / dézoomer ;
 * - au moment d'un choix, des bulles dans la direction de chaque option ;
 * - mini-carte vue de dessus (la toucher repasse en vue de dessus).
 * Chargé à la demande : three.js n'alourdit pas le reste de l'app.
 */

type Timeline = ReturnType<typeof compileScenario>;

export interface View3DProps {
  timeline: Timeline;
  frame: Frame;
  mode: View3DMode;
  extras?: readonly ExtraFrame[];
  choices?: readonly PlayChoice[];
  onChoose?(c: PlayChoice): void;
  onTap?(): void;
  /** Toucher la mini-carte : revenir à la vue de dessus. */
  onOpenTop?(): void;
  /** Change à chaque « recommencer » : la caméra se recale sans glisser. */
  resetKey?: number;
  /** Zones de crosse et de feinte sur la glace (Ardoise, réglage de la roue crantée). */
  reach?: 'opponents' | 'all' | 'none';
  /** Plots de la stratégie. */
  markers?: readonly Marker[];
}

const NO_MARKERS: readonly Marker[] = [];
const NO_EXTRAS: readonly ExtraFrame[] = [];
const NO_CHOICES: readonly PlayChoice[] = [];

export default function View3D({
  timeline,
  frame,
  mode,
  extras = NO_EXTRAS,
  choices = NO_CHOICES,
  onChoose,
  onTap,
  onOpenTop,
  resetKey = 0,
  reach = 'none',
  markers = NO_MARKERS,
}: View3DProps) {
  const [yaw, setYaw] = useState(0);
  /** Zoom à deux doigts (la caméra le lit à chaque image, sans redessiner React). */
  const zoom = useRef(1);
  const [zoomed, setZoomed] = useState(false);
  const setZoom = (z: number) => {
    zoom.current = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
    setZoomed(Math.abs(zoom.current - 1) > 0.08);
  };
  const recentre = () => {
    setYaw(0);
    zoom.current = 1;
    setZoomed(false);
  };
  const choiceKey = choices.map((c) => c.id).join('|');
  // Nouveau moment de choix (ou choix fait) : on regarde de nouveau devant.
  useEffect(recentre, [choiceKey, resetKey]);

  // Joueur suivi : « Moi » s'il existe, sinon le dernier porteur du palet.
  const lastCarrier = useRef<string | undefined>(undefined);
  const fixedFocus = timeline.roster.find((r) => r.focus)?.id;
  const carrier = frame.puck?.carrierId ?? undefined;
  if (carrier) lastCarrier.current = carrier;
  const focusId =
    fixedFocus ??
    lastCarrier.current ??
    timeline.roster.find((r) => r.team === 'home' && r.role !== 'goalie')?.id;
  const focus = focusId ? frame.players[focusId] : undefined;
  const team = timeline.roster.find((r) => r.id === focusId)?.team ?? 'home';
  const goal = timeline.surface.goals.find((g) => g.attackedBy === team)?.center ?? {
    x: timeline.surface.length,
    y: timeline.surface.width / 2,
  };

  // Caméra : vers les options au moment du choix ; vers le palet quand quelqu'un d'autre l'a
  // (passe, tir, partenaire) pour qu'on voie où il va ; sinon vers le but attaqué.
  const puck = frame.puck;
  const followPuck =
    focus &&
    puck &&
    puck.carrierId !== focusId &&
    Math.hypot(puck.pos.x - focus.pos.x, puck.pos.y - focus.pos.y) > 1.5;
  const lookTo =
    focus && choices.length ? frameChoices(focus.pos, goal, choices) : followPuck ? puck.pos : goal;

  // L'ensemble des joueurs ne change pas pendant la lecture : une scène par effectif.
  const rosterKey = useMemo(
    () => timeline.surface.id + ':' + timeline.roster.map((r) => r.id).join(','),
    [timeline],
  );

  return (
    <div className="p3d-view">
      <Stage
        key={rosterKey}
        frame={frame}
        extras={extras}
        roster={timeline.roster}
        surface={timeline.surface}
        lookTo={lookTo}
        eyes={mode === 'eyes'}
        yaw={yaw}
        choices={choices}
        focusId={focusId}
        me={focus?.pos}
        resetKey={resetKey}
        reach={reach}
        markers={markers}
        onYaw={setYaw}
        zoom={zoom}
        onZoom={setZoom}
        onChoose={(c) => onChoose?.(c)}
        onTap={() => onTap?.()}
      />
      {(zoomed || Math.abs(yaw) > 0.2) && (
        <button className="p3d-front" onClick={recentre}>
          <Icon name="arrow-up" size={16} /> Recentrer
        </button>
      )}
      <MiniMap
        frame={frame}
        extras={extras}
        roster={timeline.roster}
        surfaceSize={timeline.surface}
        focusId={focusId}
        lookTo={lookTo}
        yaw={yaw}
        markers={markers}
        onOpen={() => onOpenTop?.()}
      />
    </div>
  );
}

interface StageProps {
  frame: Frame;
  extras: readonly ExtraFrame[];
  roster: Timeline['roster'];
  surface: Timeline['surface'];
  lookTo: Vec2;
  eyes: boolean;
  yaw: number;
  choices: readonly PlayChoice[];
  focusId?: string;
  me?: Vec2;
  resetKey: number;
  reach: 'opponents' | 'all' | 'none';
  markers: readonly Marker[];
  onYaw(y: number): void;
  zoom: { current: number };
  onZoom(z: number): void;
  onChoose(c: PlayChoice): void;
  onTap(): void;
}

/** Distance (m) à laquelle on montre une bulle de choix dans sa direction. */
const BUBBLE_REACH = 5.5;

function Stage(props: StageProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bubbleRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const markerRefs = useRef(new Map<string, HTMLDivElement | null>());
  const rinkRef = useRef<Rink3D | null>(null);
  const sizeRef = useRef({ w: 1, h: 1 });
  const propsRef = useRef(props);
  propsRef.current = props;
  /** Glisser pour tourner la caméra ; un toucher bref = pause / lecture. */
  const drag = useRef<{ x: number; yaw: number; moved: boolean } | null>(null);
  /** Pincer à deux doigts (ou molette) pour zoomer / dézoomer. */
  const { zoom, onZoom: setZoom } = props;
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d0: number; z0: number } | null>(null);

  // Création de la scène et boucle de rendu (la caméra glisse en continu).
  useEffect(() => {
    const canvas = canvasRef.current!;
    const host = hostRef.current!;
    const start = () => {
      const rink = new Rink3D(canvas, props.surface, props.roster, readProfile());
      rinkRef.current = rink;
      const ro = new ResizeObserver(() => {
        const r = host.getBoundingClientRect();
        sizeRef.current = { w: r.width, h: r.height };
        rink.resize(r.width, r.height);
      });
      ro.observe(host);
      let raf = 0;
      const loop = (now: number) => {
        const p = propsRef.current;
        const hints = p.choices.map((c) => c.at);
        rink.render(
          {
            frame: p.frame,
            extras: p.extras,
            lookTo: p.lookTo,
            camera: p.eyes ? CAMERA_EYES : p.choices.length ? CAMERA_CHOOSE : CAMERA_BEHIND,
            hints,
            zoom: zoom.current,
            yaw: p.yaw,
            focusId: p.focusId,
            reach: p.reach,
            markers: p.markers,
          },
          now,
        );
        placeBubbles(rink, p, bubbleRefs.current, sizeRef.current);
        placeEdgeMarkers(rink, p, markerRefs.current, sizeRef.current);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      return () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        rink.dispose();
        rinkRef.current = null;
      };
    };
    // La police des maillots doit être prête avant de dessiner les numéros.
    let stop = () => {};
    let cancelled = false;
    const font = document.fonts?.load('40px Ruban') ?? Promise.resolve();
    void font
      .catch(() => null)
      .then(() => {
        if (!cancelled) stop = start();
      });
    return () => {
      cancelled = true;
      stop();
    };
    // Une seule scène pour la durée de l'écran (même patinoire, mêmes joueurs).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => rinkRef.current?.snap(), [props.resetKey]);

  const spread = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      // Deuxième doigt : on pince (ni rotation ni pause).
      drag.current = null;
      pinch.current = { d0: Math.max(1, spread()), z0: zoom.current };
    } else if (pointers.current.size === 1) {
      drag.current = { x: e.clientX, yaw: props.yaw, moved: false };
    }
  };
  const onMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pz = pinch.current;
    if (pz && pointers.current.size >= 2) {
      setZoom((pz.z0 * spread()) / pz.d0);
      return;
    }
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 6) d.moved = true;
    if (!d.moved) return;
    // Toute la largeur de l'écran = un demi-tour. Glisser vers la droite = regarder à gauche
    // (on « tire » la glace, comme dans les jeux).
    const w = sizeRef.current.w || 1;
    const y = d.yaw - (dx / w) * Math.PI;
    props.onYaw(Math.max(-LOOK_MAX, Math.min(LOOK_MAX, y)));
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pinch.current) {
      // Fin du pincement : le doigt restant ne déclenche ni rotation ni pause.
      if (pointers.current.size < 2) pinch.current = null;
      drag.current = null;
      return;
    }
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) props.onTap();
  };
  const onCancel = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    drag.current = null;
  };

  return (
    <div className="p3d-stage" ref={hostRef}>
      <canvas
        ref={canvasRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        onWheel={(e) => setZoom(zoom.current * Math.exp(-e.deltaY * 0.0015))}
      />
      {props.roster
        .filter((r) => r.role !== 'goalie')
        .map((r) => (
          <div
            key={r.id}
            ref={(el) => {
              markerRefs.current.set(r.id, el);
            }}
            className="p3d-edge"
            style={{
              background: TEAM_COLORS[r.team].fill,
              color: TEAM_COLORS[r.team].ink,
              borderColor: TEAM_COLORS[r.team].edge,
            }}
          >
            <span className="p3d-edge-arrow">➜</span>
            {r.label}
          </div>
        ))}
      {props.choices.map((c, i) => (
        <button
          key={c.id}
          ref={(el) => {
            bubbleRefs.current[i] = el;
          }}
          className="p3d-bubble"
          onClick={() => props.onChoose(c)}
        >
          <span className="p3d-bubble-icon">
            <Icon name={resolveIcon(c.icon) ?? 'arrow-up'} size={22} />
          </span>
          <span className="p3d-bubble-label">
            {wrapLabel(c.label).map((row) => (
              <span key={row}>{row}</span>
            ))}
          </span>
        </button>
      ))}
    </div>
  );
}

/** Place les bulles (DOM) à l'écran, dans la direction de chaque choix, sans chevauchement. */
function placeBubbles(
  rink: Rink3D,
  p: StageProps,
  els: (HTMLButtonElement | null)[],
  size: { w: number; h: number },
) {
  if (!p.me || !p.choices.length) return;
  const me = p.me;
  const pts = p.choices.map((c) => {
    const dx = c.at.x - me.x;
    const dy = c.at.y - me.y;
    const l = Math.hypot(dx, dy) || 1;
    const k = Math.min(l, BUBBLE_REACH);
    const s = rink.project({ x: me.x + (dx / l) * k, y: me.y + (dy / l) * k }, 0.4, size.w, size.h);
    // Option sur le côté : sa bulle reste au bord de l'écran. Derrière soi : cachée.
    const off = !s;
    return { x: s?.x ?? 0, y: s?.y ?? 0, off };
  });
  // Écarte les bulles (icône et étiquette comprises) entre elles et du joueur, dans l'écran.
  const self = rink.project(me, 0.8, size.w, size.h);
  const box = els.map((el) => ({
    w: (el?.offsetWidth ?? 90) + 8,
    h: (el?.offsetHeight ?? 80) + 8,
  }));
  const shown = pts.map((_, i) => i).filter((i) => !pts[i]!.off);
  const clampIn = (i: number) => {
    const pt = pts[i]!;
    const b = box[i]!;
    pt.x = Math.max(b.w / 2, Math.min(size.w - b.w / 2, pt.x));
    pt.y = Math.max(96 + b.h / 2, Math.min(size.h - 112 - b.h / 2, pt.y));
  };
  for (let pass = 0; pass < 40; pass++) {
    let moved = false;
    for (const i of shown) {
      const a = pts[i]!;
      const b = box[i]!;
      if (self) {
        const ox = b.w / 2 + 34 - Math.abs(a.x - self.x);
        const oy = b.h / 2 + 58 - Math.abs(a.y - self.y);
        if (ox > 0 && oy > 0) {
          moved = true;
          if (ox < oy) a.x += a.x < self.x ? -ox : ox;
          else a.y += a.y <= self.y ? -oy : oy;
        }
      }
      for (const j of shown) {
        if (j <= i) continue;
        const o = pts[j]!;
        const q = box[j]!;
        const ox = (b.w + q.w) / 2 - Math.abs(a.x - o.x);
        const oy = (b.h + q.h) / 2 - Math.abs(a.y - o.y);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        if (ox < oy) {
          const s = a.x <= o.x ? -1 : 1;
          a.x += (s * ox) / 2;
          o.x -= (s * ox) / 2;
        } else {
          const s = a.y <= o.y ? -1 : 1;
          a.y += (s * oy) / 2;
          o.y -= (s * oy) / 2;
        }
      }
    }
    for (const i of shown) clampIn(i);
    if (!moved) break;
  }
  pts.forEach((pt, i) => {
    const el = els[i];
    if (!el) return;
    el.style.visibility = pt.off ? 'hidden' : 'visible';
    el.style.transform = `translate(${pt.x}px, ${pt.y}px) translate(-50%, -50%)`;
  });
}

/**
 * Partenaires et adversaires hors de l'écran : une pastille sur le bord indique où ils sont
 * (comme dans les jeux vidéo). En vrai, c'est le coup d'œil par-dessus l'épaule.
 */
function placeEdgeMarkers(
  rink: Rink3D,
  p: StageProps,
  els: Map<string, HTMLDivElement | null>,
  size: { w: number; h: number },
) {
  for (const [id, el] of els) {
    if (!el) continue;
    const pf = p.frame.players[id];
    if (!pf || id === p.focusId) {
      el.style.display = 'none';
      continue;
    }
    const n = rink.projectNdc(pf.pos, 1.2);
    const inside = !n.behind && Math.abs(n.x) < 0.98 && Math.abs(n.y) < 0.98;
    if (inside) {
      el.style.display = 'none';
      continue;
    }
    // Direction depuis le centre de l'écran, ramenée sur le bord.
    let x = n.x;
    let y = n.y;
    if (n.behind && Math.abs(x) < 0.2) x = x < 0 ? -1 : 1;
    const k = 1 / Math.max(Math.abs(x), Math.abs(y), 1e-6);
    x *= k;
    y *= k;
    const px = Math.max(26, Math.min(size.w - 26, ((x + 1) / 2) * size.w));
    const py = Math.max(130, Math.min(size.h - 130, ((1 - y) / 2) * size.h));
    const angle = Math.atan2(-y, x);
    el.style.display = 'flex';
    el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%)`;
    const arrow = el.firstElementChild as HTMLElement | null;
    if (arrow) arrow.style.transform = `rotate(${angle}rad)`;
  }
}

/** Au moment du choix, la caméra se tourne pour montrer les options vers l'avant. */
function frameChoices(me: Vec2, goal: Vec2, choices: readonly PlayChoice[]): Vec2 {
  const unit = (to: Vec2) => {
    const dx = to.x - me.x;
    const dy = to.y - me.y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: dx / l, y: dy / l };
  };
  const g = unit(goal);
  let sx = g.x * 1.5;
  let sy = g.y * 1.5;
  for (const c of choices) {
    const u = unit(c.at);
    if (u.x * g.x + u.y * g.y > -0.2) {
      sx += u.x;
      sy += u.y;
    }
  }
  const l = Math.hypot(sx, sy) || 1;
  return { x: me.x + (sx / l) * 10, y: me.y + (sy / l) * 10 };
}

/** Regard maximum de chaque côté : jusqu'à voir derrière soi. */
const LOOK_MAX = (5 * Math.PI) / 6;

/* ---------------------------------------------------------------- mini-carte */

/** La vue d'en haut, en petit : on garde le lien entre ce qu'on voit et le schéma. */
function MiniMap({
  frame,
  extras,
  roster,
  surfaceSize,
  focusId,
  lookTo,
  yaw,
  markers,
  onOpen,
}: {
  markers: readonly Marker[];
  frame: Frame;
  extras: readonly ExtraFrame[];
  roster: StageProps['roster'];
  surfaceSize: { length: number; width: number; cornerRadius: number };
  focusId?: string;
  lookTo: Vec2;
  yaw: number;
  onOpen(): void;
}) {
  const W = 150;
  const s = W / surfaceSize.length;
  const H = surfaceSize.width * s;
  const me = focusId ? frame.players[focusId] : undefined;
  const cone = me
    ? (() => {
        const a = Math.atan2(lookTo.y - me.pos.y, lookTo.x - me.pos.x) + yaw;
        const half = (41 * Math.PI) / 180;
        const r = 22;
        const p = (d: number) =>
          `${(me.pos.x + Math.cos(a + d) * r) * s},${(me.pos.y + Math.sin(a + d) * r) * s}`;
        return `${me.pos.x * s},${me.pos.y * s} ${p(-half)} ${p(half)}`;
      })()
    : '';
  const dots = [
    ...Object.entries(frame.players).map(([id, p]) => ({
      id,
      pos: p.pos,
      team: roster.find((r) => r.id === id)?.team ?? 'away',
    })),
    ...extras.map((e) => ({ id: e.id, pos: e.pos, team: e.team })),
  ];
  return (
    <button className="p3d-minimap" onClick={onOpen} aria-label="Voir d’en haut">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
        <rect
          x={0.5}
          y={0.5}
          width={W - 1}
          height={H - 1}
          rx={surfaceSize.cornerRadius * s}
          fill="rgba(247,251,255,0.9)"
          stroke="#3b4a5c"
        />
        <line x1={W / 2} y1={0} x2={W / 2} y2={H} stroke="#d4343c" strokeWidth={1.2} />
        <line x1={22.5 * s} y1={0} x2={22.5 * s} y2={H} stroke="#2a62c9" strokeWidth={1.2} />
        <line
          x1={W - 22.5 * s}
          y1={0}
          x2={W - 22.5 * s}
          y2={H}
          stroke="#2a62c9"
          strokeWidth={1.2}
        />
        {cone && <polygon points={cone} fill="rgba(255,197,49,0.25)" />}
        {markers.map((m) => (
          <polygon
            key={m.id}
            points={`${m.pos.x * s},${m.pos.y * s - 2.4} ${m.pos.x * s - 2},${m.pos.y * s + 1.6} ${m.pos.x * s + 2},${m.pos.y * s + 1.6}`}
            fill="#ff6a00"
          />
        ))}
        {dots.map((d) => (
          <circle
            key={d.id}
            cx={d.pos.x * s}
            cy={d.pos.y * s}
            r={d.id === focusId ? 3.6 : 2.6}
            fill={d.id === focusId ? FOCUS_COLOR : TEAM_COLORS[d.team].fill}
            stroke={d.id === focusId ? '#10233d' : TEAM_COLORS[d.team].edge}
            strokeWidth={0.8}
          />
        ))}
        {frame.puck && (
          <circle cx={frame.puck.pos.x * s} cy={frame.puck.pos.y * s} r={1.6} fill="#000" />
        )}
      </svg>
      <span className="p3d-minimap-zoom">
        <Icon name="zoom" size={14} />
      </span>
    </button>
  );
}
