import { useEffect, useMemo, useRef, useState } from 'react';
import type { Frame, Marker, PlayChoice, Vec2, compileScenario } from '@hockey-strat/engine';
import { Icon, resolveIcon } from '../../shared/ui/Icon';
import { readProfile } from '../me/profile';
import { wrapLabel } from '../play/ChoiceLayer';
import { FOCUS_COLOR, TEAM_COLORS } from '../board/colors';
import {
  aimChoices,
  placeName,
  placePucks,
  pointsToSee,
  type ChoiceAim,
  type Rect,
} from './choiceView';
import { CAMERA_BEHIND, CAMERA_EYES, Rink3D, ZOOM_MAX, ZOOM_MIN } from './scene';
import type { ExtraFrame } from './crowd';
import type { View3DMode } from './viewMode';
import './play3d.css';

/**
 * Vue 3D d'une image du moteur (three.js), réutilisable partout où l'on regarde une action :
 * « Jouer l'action », lecture de l'Ardoise. Caméra derrière le joueur suivi, ou dans ses yeux.
 * - le joueur suivi : le joueur coaché (« Moi ») s'il existe, sinon le porteur du palet ;
 * - glisser le doigt (ou la souris) pour regarder autour, toucher bref = pause / lecture ;
 * - pincer à deux doigts (ou molette) pour s'approcher, ou monter au-dessus du jeu ;
 * - au moment d'un choix, la caméra monte et chaque option est posée là où elle mène : un toucher
 *   la montre (tracé, nom), un deuxième la joue ;
 * - mini-carte vue de dessus (la toucher repasse en vue de dessus).
 * Chargé à la demande : three.js n'alourdit pas le reste de l'app.
 */

type Timeline = ReturnType<typeof compileScenario>;

export interface View3DProps {
  timeline: Timeline;
  frame: Frame;
  mode: View3DMode;
  /** Faux quand une autre vue est affichée : la 3D reste prête pour y revenir aussitôt. */
  active?: boolean;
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
  active = true,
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
    setZoom(1);
  };
  const choiceKey = choices.map((c) => c.id).join('|');
  // Au moment du choix, la caméra cadre tout elle-même ; après, on retrouve son propre zoom.
  const playZoom = useRef(1);
  useEffect(() => {
    setYaw(0);
    if (!choiceKey) return setZoom(playZoom.current);
    playZoom.current = zoom.current;
    setZoom(1);
  }, [choiceKey]);
  // Changer de vue pendant un choix : la nouvelle vue s'ouvre bien cadrée.
  useEffect(() => {
    if (!choiceKey) return;
    setYaw(0);
    setZoom(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, active]);
  useEffect(() => {
    playZoom.current = 1;
    setYaw(0);
    setZoom(1);
  }, [resetKey]);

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
        active={active}
        yaw={yaw}
        choices={choices}
        focusId={focusId}
        goal={goal}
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
      {/* Pendant un choix, la caméra voit déjà tout d'en haut : la glace reste dégagée. */}
      {active && !choices.length && (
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
      )}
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
  active: boolean;
  yaw: number;
  choices: readonly PlayChoice[];
  focusId?: string;
  goal: Vec2;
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

/** Temps (ms) pour regarder la situation pendant que la caméra monte, avant les choix. */
const LOOK_FIRST = 900;
/** Bords de l'écran libres pendant un choix (px) : consigne en haut, choix de vue en bas. */
const insetsFor = (size: { w: number; h: number }) => ({
  top: size.w > size.h ? 74 : 30,
  bottom: 74,
  left: 34,
  right: 34,
});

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
  /** Le doigt a glissé ou pincé en partant d'un palet : ce n'est pas un choix. */
  const gesture = useRef(false);

  // Choix : on regarde d'abord, puis on touche une fois pour voir, une deuxième fois pour jouer.
  const [picked, setPicked] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const choiceKey = props.choices.map((c) => c.id).join('|');
  useEffect(() => {
    setPicked(null);
    setShown(false);
    if (!choiceKey) return;
    const t = setTimeout(() => setShown(true), LOOK_FIRST);
    return () => clearTimeout(t);
  }, [choiceKey]);
  // L'image est arrêtée pendant le choix : un seul calcul par moment.
  const shot = useMemo(() => {
    if (!props.choices.length || !props.me) return null;
    const aims = aimChoices(props.choices, props.frame, props.roster, props.focusId, props.goal);
    return { aims, points: pointsToSee(aims, props.frame, props.roster, props.me) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choiceKey]);
  const choiceRef = useRef({ shot, picked, shown });
  choiceRef.current = { shot, picked, shown };
  const layoutRef = useRef<ChoiceLayout | null>(null);
  const stemRefs = useRef<(SVGLineElement | null)[]>([]);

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
        raf = requestAnimationFrame(loop);
        // Vue de dessus affichée : la 3D reste prête, sans rien calculer.
        if (!p.active) {
          rink.snap();
          return;
        }
        const { shot, picked, shown } = choiceRef.current;
        const insets = insetsFor(sizeRef.current);
        rink.render(
          {
            frame: p.frame,
            extras: p.extras,
            lookTo: p.lookTo,
            camera: p.eyes ? CAMERA_EYES : CAMERA_BEHIND,
            choice: shot ? { ...shot, picked, shown, insets } : undefined,
            zoom: zoom.current,
            yaw: p.yaw,
            focusId: p.focusId,
            reach: p.reach,
            markers: p.markers,
          },
          now,
        );
        host.classList.toggle('flying', !!shot && !rink.arrived);
        if (shot)
          placeChoices(
            rink,
            p,
            shot.aims,
            picked,
            layoutRef,
            bubbleRefs.current,
            stemRefs.current,
            sizeRef.current,
          );
        placeEdgeMarkers(rink, p, markerRefs.current, sizeRef.current);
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
    if (pointers.current.size === 0) gesture.current = false;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      // Deuxième doigt : on pince (ni rotation ni pause).
      drag.current = null;
      gesture.current = true;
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
    // Pendant un choix, un doigt qui tremble ne doit pas faire tourner la caméra.
    if (Math.abs(dx) > (props.choices.length ? 14 : 6) && !d.moved) {
      d.moved = gesture.current = true;
      // La souris peut sortir de l'écran en glissant ; un doigt reste attaché tout seul.
      e.currentTarget.setPointerCapture(e.pointerId);
    }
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
    // Toucher la glace : pause / lecture, ou reposer le choix qu'on regardait.
    if (!d || d.moved || e.target !== canvasRef.current) return;
    setPicked(null);
    props.onTap();
  };
  const onCancel = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    drag.current = null;
  };

  return (
    <div
      className="p3d-stage"
      ref={hostRef}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      onWheel={(e) => setZoom(zoom.current * Math.exp(-e.deltaY * 0.0015))}
    >
      <canvas ref={canvasRef} />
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
      {shown && (
        <svg className="p3d-stems" aria-hidden>
          {props.choices.map((c, i) => (
            <line
              key={c.id}
              ref={(el) => {
                stemRefs.current[i] = el;
              }}
              className={picked && picked !== c.id ? 'faded' : ''}
            />
          ))}
        </svg>
      )}
      {shown &&
        props.choices.map((c, i) => {
          const on = picked === c.id;
          return (
            <button
              key={c.id}
              ref={(el) => {
                bubbleRefs.current[i] = el;
              }}
              className={`p3d-choice ${on ? 'on' : picked ? 'faded' : ''}`}
              aria-label={on ? `${c.label} : jouer` : c.label}
              onClick={() => {
                if (gesture.current) return;
                if (on) props.onChoose(c);
                else setPicked(c.id);
              }}
            >
              <span className="p3d-choice-puck" style={{ animationDelay: `${i * 90}ms` }}>
                <Icon name={resolveIcon(c.icon) ?? 'arrow-up'} size={24} />
              </span>
              {on && (
                <span className="p3d-choice-name">
                  <span>
                    {wrapLabel(c.label).map((row) => (
                      <span key={row}>{row}</span>
                    ))}
                  </span>
                  <Icon name="play" size={20} filled />
                </span>
              )}
            </button>
          );
        })}
    </div>
  );
}

/** Demi-largeur (m) et hauteur (m) d'un joueur, pour ne pas poser un palet sur lui. */
const BODY = { half: 0.55, height: 1.55 };

/** Places des palets à l'écran, calculées une fois par cadrage. */
interface ChoiceLayout {
  frame: object;
  /** Place de chaque palet quand la caméra est posée, et écart avec son arrivée. */
  spots: { x: number; y: number; dx: number; dy: number }[];
  bodies: Rect[];
  name: { id: string; dx: number; dy: number } | null;
}

/** Point de la glace à l'écran ; hors champ, ramené au bord dans sa direction. */
function onScreen(rink: Rink3D, pos: Vec2, size: { w: number; h: number }, rest: boolean) {
  const n = rink.projectNdc(pos, 0, rest);
  const half = PUCK_PX / 2;
  const x0 = SCREEN_EDGE.left + half;
  const x1 = size.w - SCREEN_EDGE.right - half;
  const y0 = SCREEN_EDGE.top + half;
  const y1 = size.h - SCREEN_EDGE.bottom - half;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const dx = ((n.x + 1) / 2) * size.w - cx;
  const dy = ((1 - n.y) / 2) * size.h - cy;
  const far = Math.max(Math.abs(dx) / (x1 - cx), Math.abs(dy) / (y1 - cy), 1e-6);
  const k = n.behind ? 1 / far : Math.min(1, 1 / far);
  return { x: cx + dx * k, y: cy + dy * k };
}

function layoutChoices(
  rink: Rink3D,
  frame: object,
  p: StageProps,
  aims: readonly ChoiceAim[],
  size: { w: number; h: number },
): ChoiceLayout {
  const bodies: Rect[] = Object.entries(p.frame.players).flatMap(([id, { pos }]) => {
    if (p.eyes && id === p.focusId) return [];
    const a = rink.projectNdc(pos, 0, true);
    const b = rink.projectNdc(pos, BODY.height, true);
    if (a.behind || b.behind) return [];
    const h = (Math.abs(a.y - b.y) / 2) * size.h + 10;
    const x = ((a.x + b.x) / 2 + 1) / 2;
    const y = (1 - (a.y + b.y) / 2) / 2;
    return [{ x: x * size.w, y: y * size.h, w: h * BODY.half * 1.5, h }];
  });
  const targets = aims.map((a) => onScreen(rink, a.to, size, true));
  const spots = placePucks(
    targets,
    aims.map(() => ({ w: PUCK_PX, h: PUCK_PX })),
    bodies,
    size,
    SCREEN_EDGE,
  ).map((s, i) => ({ ...s, dx: s.x - targets[i]!.x, dy: s.y - targets[i]!.y }));
  return { frame, spots, bodies, name: null };
}

/**
 * Pose les palets (DOM) là où mène chaque choix. Leur place est décidée une seule fois : ensuite
 * ils ne bougent que si l'enfant tourne ou zoome lui-même, collés à la glace, sans jamais sauter.
 */
function placeChoices(
  rink: Rink3D,
  p: StageProps,
  aims: readonly ChoiceAim[],
  picked: string | null,
  cache: { current: ChoiceLayout | null },
  els: (HTMLButtonElement | null)[],
  stems: (SVGLineElement | null)[],
  size: { w: number; h: number },
) {
  const key = rink.choiceFrame;
  if (!key) return;
  if (cache.current?.frame !== key) cache.current = layoutChoices(rink, key, p, aims, size);
  const layout = cache.current;
  const half = PUCK_PX / 2;
  aims.forEach((a, i) => {
    const el = els[i];
    const rest = layout.spots[i]!;
    const live = onScreen(rink, a.to, size, false);
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const s = {
      x: Math.round(
        clamp(live.x + rest.dx, SCREEN_EDGE.left + half, size.w - SCREEN_EDGE.right - half),
      ),
      y: Math.round(
        clamp(live.y + rest.dy, SCREEN_EDGE.top + half, size.h - SCREEN_EDGE.bottom - half),
      ),
    };
    if (el) {
      el.style.transform = `translate(${s.x}px, ${s.y}px)`;
      const name = el.children[1] as HTMLElement | undefined;
      if (name && picked === a.id) {
        const box = { w: name.offsetWidth, h: name.offsetHeight };
        if (layout.name?.id !== a.id) {
          // Le nom se met du côté du palet qui cache le moins les joueurs et les autres choix.
          const others = layout.spots
            .filter((_, k) => k !== i)
            .map((o) => ({ x: o.x, y: o.y, w: PUCK_PX, h: PUCK_PX }));
          const n = placeName(rest, PUCK_PX, box, [...layout.bodies, ...others], size, SCREEN_EDGE);
          layout.name = { id: a.id, dx: n.x - rest.x, dy: n.y - rest.y };
        }
        const x = clamp(s.x + layout.name.dx, 6 + box.w / 2, size.w - 6 - box.w / 2) - s.x;
        name.style.transform = `translate(${x}px, ${layout.name.dy}px) translate(-50%, -50%)`;
      }
    }
    const line = stems[i];
    if (!line) return;
    const t = rink.project(a.to, 0, size.w, size.h);
    const far = t && Math.hypot(rest.dx, rest.dy) > half;
    line.style.display = far && a.kind !== 'stay' ? '' : 'none';
    if (!far) return;
    line.setAttribute('x1', `${s.x}`);
    line.setAttribute('y1', `${s.y}`);
    line.setAttribute('x2', `${t.x}`);
    line.setAttribute('y2', `${t.y}`);
  });
}

/** Bords de l'écran où ne poser ni palet ni nom (px) : le choix de vue est en bas. */
const SCREEN_EDGE = { top: 6, left: 6, right: 6, bottom: 62 };
/** Côté (px) de la zone à toucher d'un palet. */
const PUCK_PX = 54;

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
    const edge = Math.min(130, size.h * 0.2);
    const py = Math.max(edge, Math.min(size.h - edge, ((1 - y) / 2) * size.h));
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
