import { useEffect, useMemo, useRef, useState } from 'react';
import {
  compileScenario,
  currentNode,
  nodeIndexOfStep,
  playStars,
  walkTree,
  type Frame,
  type PlayChoice,
  type PlayTree,
  type Vec2,
} from '@hockey-strat/engine';
import { twoOnOneRush } from '../../content/play/twoOnOneRush';
import { usePlayback } from '../playback/usePlayback';
import { Icon, resolveIcon } from '../../shared/ui/Icon';
import { GRADE_COLORS, GRADE_LABELS } from '../play/grades';
import { FOCUS_COLOR, TEAM_COLORS } from '../board/colors';
import { Board } from '../board/Board';
import { FrameLayer } from '../board/FrameLayer';
import { autoView } from '../board/viewport';
import { CAMERA_BEHIND, CAMERA_CHOOSE, CAMERA_EYES, Rink3D } from './scene';
import { TWO_ON_ONE_EXTRAS, extrasAt, puckPos, type ExtraFrame } from './crowd';
import './play3d.css';

/**
 * PROTOTYPE « vue joueur » : la même action que « Jouer l'action » (même arbre, même moteur),
 * mais vue en 3D, derrière le joueur. L'enfant choisit en touchant une bulle ; il glisse le doigt
 * (ou la souris) pour regarder autour, et peut ouvrir la vue de dessus à tout moment.
 * Tout le prototype tient dans ce dossier : le supprimer suffit à revenir en arrière.
 */

type Phase = 'intro' | 'playing' | 'choosing' | 'ended' | 'review';

const TREE: PlayTree = twoOnOneRush;

export default function Play3DScreen({ onBack }: { onBack(): void }) {
  const [choiceIds, setChoiceIds] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [eyes, setEyes] = useState(false);
  /** Regard tourné au doigt (radians, + = droite). Revient devant après chaque choix. */
  const [yaw, setYaw] = useState(0);
  const [topView, setTopView] = useState(false);

  const path = useMemo(() => walkTree(TREE, choiceIds), [choiceIds]);
  const timeline = useMemo(() => compileScenario(path.scenario), [path]);
  const node = currentNode(path);
  const nodeStart = timeline.stepStartTime(path.nodeFirstStep[path.nodeFirstStep.length - 1] ?? 0);
  const { state, playback } = usePlayback(timeline, { speed: 1 });

  // Les figurants suivent le palet de l'action complète (même chemin) : rejouable à l'identique.
  const crowdAt = useMemo(() => {
    const cache = new Map<number, Vec2>();
    const puckAt = (t: number) => {
      const key = Math.round(t * 20);
      let p = cache.get(key);
      if (!p) {
        p = puckPos(timeline.frameAt(key / 20));
        cache.set(key, p);
      }
      return p;
    };
    // Durée de référence fixe : les figurants ne « sautent » pas quand l'action s'allonge.
    return (t: number) => extrasAt(TWO_ON_ONE_EXTRAS, t, 9, puckAt);
  }, [timeline]);

  useEffect(() => {
    if (phase === 'intro') return;
    setPhase('playing');
    playback.seek(nodeStart);
    playback.play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choiceIds, round, playback]);

  useEffect(() => {
    if (state.playing || state.time < timeline.duration - 1e-3) return;
    if (phase === 'playing') setPhase(node.choices?.length ? 'choosing' : 'ended');
    if (phase === 'review') setPhase('ended');
  }, [state.playing, state.time, timeline.duration, phase, node]);

  const frame = timeline.frameAt(state.time);
  const extras = crowdAt(state.time);
  const stepIdx = frame.stepIndex;
  const nodeIdx = stepIdx >= 0 ? nodeIndexOfStep(path, stepIdx) : 0;
  const ledBy = nodeIdx > 0 ? path.choices[nodeIdx - 1] : undefined;
  const step = stepIdx >= 0 ? path.scenario.steps[stepIdx] : undefined;
  const me = frame.players.me;
  const goal = timeline.surface.goals.find((g) => g.attackedBy === 'home')?.center ?? {
    x: 60,
    y: 15,
  };
  const choices = phase === 'choosing' ? (node.choices ?? []) : [];
  // Caméra : vers les options au moment du choix ; vers le palet quand quelqu'un d'autre l'a
  // (passe, tir, partenaire) pour qu'on voie où il va ; sinon vers le but attaqué.
  const puck = frame.puck;
  const followPuck =
    me &&
    puck &&
    puck.carrierId !== 'me' &&
    Math.hypot(puck.pos.x - me.pos.x, puck.pos.y - me.pos.y) > 1.5;
  const lookTo =
    me && choices.length ? frameChoices(me.pos, goal, choices) : followPuck ? puck.pos : goal;

  const choose = (c: PlayChoice) => {
    setYaw(0);
    setChoiceIds((ids) => [...ids, c.id]);
  };
  const start = () => {
    setPhase('playing');
    setRound((r) => r + 1);
  };
  const restart = () => {
    setChoiceIds([]);
    setRound((r) => r + 1);
  };
  const retryLast = () => setChoiceIds((ids) => ids.slice(0, -1));
  const review = () => {
    setPhase('review');
    playback.seek(0);
    playback.play();
  };

  const stars = playStars(path);
  const ending = node.ending;

  return (
    <div className="screen p3d">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title">
          <span className="p3d-badge">3D</span> {TREE.title}
        </div>
        <div className="play-trail" aria-label="Tes choix">
          {path.choices.map((c, i) => (
            <span key={i} style={{ background: GRADE_COLORS[c.grade] }} />
          ))}
        </div>
      </div>

      <div className="board-wrap">
        <Stage
          frame={frame}
          extras={extras}
          roster={timeline.roster}
          surface={timeline.surface}
          lookTo={lookTo}
          eyes={eyes}
          yaw={yaw}
          choices={choices}
          me={me?.pos}
          resetKey={round}
          onYaw={setYaw}
          onChoose={choose}
          onTap={() => (phase === 'playing' || phase === 'review') && playback.toggle()}
        />

        <MiniMap
          frame={frame}
          extras={extras}
          roster={timeline.roster}
          surfaceSize={timeline.surface}
          lookTo={lookTo}
          yaw={yaw}
          onOpen={() => {
            playback.pause();
            setTopView(true);
          }}
        />

        {Math.abs(yaw) > 0.2 && (
          <button className="p3d-front" onClick={() => setYaw(0)}>
            <Icon name="arrow-up" size={16} /> Regarder devant
          </button>
        )}

        <div className="p3d-cam" role="group" aria-label="Caméra">
          <button className={eyes ? '' : 'on'} onClick={() => setEyes(false)}>
            <Icon name="me" size={18} />
            <span>Derrière moi</span>
          </button>
          <button className={eyes ? 'on' : ''} onClick={() => setEyes(true)}>
            <Icon name="eye" size={18} />
            <span>Dans mes yeux</span>
          </button>
        </div>

        {topView && (
          <TopView
            frame={frame}
            extras={extras}
            roster={timeline.roster}
            surface={timeline.surface}
            lookTo={lookTo}
            yaw={yaw}
            onClose={() => {
              setTopView(false);
              if (phase === 'playing' || phase === 'review') playback.play();
            }}
          />
        )}

        {phase === 'choosing' ? (
          <div className="caption prompt">
            <div className="cap-title">{node.prompt}</div>
            <div className="cap-hint">Touche ton choix · glisse le doigt pour regarder autour</div>
          </div>
        ) : ledBy && phase !== 'ended' && phase !== 'intro' ? (
          <div className="caption graded" style={{ borderColor: GRADE_COLORS[ledBy.grade] }}>
            <div className="cap-title" style={{ color: GRADE_COLORS[ledBy.grade] }}>
              {ledBy.label} · {GRADE_LABELS[ledBy.grade]}
            </div>
            <div className="cap-note">{ledBy.explanation}</div>
          </div>
        ) : (
          step?.title &&
          phase !== 'ended' &&
          phase !== 'intro' && (
            <div className="caption">
              <div className="cap-title">{step.title}</div>
            </div>
          )
        )}

        {phase === 'intro' && (
          <div className="p3d-intro">
            <div className="p3d-intro-card">
              <div className="p3d-intro-title">Tu es le joueur jaune</div>
              <p>
                Tu vois la glace comme en match. Tous les joueurs sont là : regarde bien, mais ne
                t’occupe que de ceux qui comptent.
              </p>
              <p>
                Glisse le doigt pour <b>regarder autour de toi</b>. Touche la petite carte pour voir
                la situation d’en haut.
              </p>
              <p>Quand l’action s’arrête, touche ton choix.</p>
              <button className="btn primary" onClick={start}>
                <Icon name="play" size={18} /> C’est parti
              </button>
            </div>
          </div>
        )}
      </div>

      {phase === 'ended' && ending && (
        <div className="quiz-panel play-end">
          <div className="stars">
            {[0, 1, 2].map((i) => (
              <Icon key={i} name="star" size={34} filled={i < stars} />
            ))}
          </div>
          <div className="quiz-prompt">{ending.title}</div>
          <div className="quiz-feedback">{ending.message}</div>
          <ol className="play-recap">
            {path.choices.map((c, i) => (
              <li key={i}>
                <span className="dot" style={{ background: GRADE_COLORS[c.grade] }} />
                <b>{c.label}</b> — {c.explanation}
              </li>
            ))}
          </ol>
          <div className="play-actions">
            <button className="btn" onClick={review}>
              <Icon name="play" size={18} /> Revoir l’action
            </button>
            {path.choices.some((c) => c.grade !== 'good') && (
              <button className="btn" onClick={retryLast}>
                <Icon name="undo" size={18} /> Rejouer ce moment
              </button>
            )}
            <button className="btn primary" onClick={restart}>
              <Icon name="turn" size={18} /> Rejouer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ scène */

interface StageProps {
  frame: Frame;
  extras: readonly ExtraFrame[];
  roster: ReturnType<typeof compileScenario>['roster'];
  surface: ReturnType<typeof compileScenario>['surface'];
  lookTo: Vec2;
  eyes: boolean;
  yaw: number;
  choices: readonly PlayChoice[];
  me?: Vec2;
  resetKey: number;
  onYaw(y: number): void;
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

  // Création de la scène et boucle de rendu (la caméra glisse en continu).
  useEffect(() => {
    const canvas = canvasRef.current!;
    const host = hostRef.current!;
    const rink = new Rink3D(canvas, props.surface, props.roster);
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
          trace: [],
          hints,
          yaw: p.yaw,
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
    // Une seule scène pour la durée de l'écran (même patinoire, mêmes joueurs).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => rinkRef.current?.snap(), [props.resetKey]);

  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, yaw: props.yaw, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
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
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) props.onTap();
  };

  return (
    <div className="p3d-stage" ref={hostRef}>
      <canvas
        ref={canvasRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => {
          drag.current = null;
        }}
      />
      {props.roster
        .filter((r) => !r.focus && r.role !== 'goalie')
        .map((r) => (
          <div
            key={r.id}
            ref={(el) => {
              markerRefs.current.set(r.id, el);
            }}
            className="p3d-edge"
            style={{ background: TEAM_COLORS[r.team].fill }}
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
          <span className="p3d-bubble-label">{c.label}</span>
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
  // Écarte les bulles trop proches à l'écran (et du joueur, qu'on doit continuer à voir).
  const self = rink.project(me, 0.9, size.w, size.h);
  for (let pass = 0; pass < 8; pass++) {
    if (self)
      for (const a of pts) {
        const dx = a.x - self.x;
        const dy = a.y - self.y;
        const d = Math.hypot(dx, dy);
        if (d < 80) {
          const ux = d ? dx / d : 0;
          const uy = d ? dy / d : -1;
          a.x = self.x + ux * 80;
          a.y = self.y + uy * 80;
        }
      }
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i]!;
        const b = pts[j]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 96;
        if (d < min) {
          const ux = d ? dx / d : 1;
          const uy = d ? dy / d : 0;
          const push = (min - d) / 2;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
        }
      }
  }
  pts.forEach((pt, i) => {
    const el = els[i];
    if (!el) return;
    el.style.visibility = pt.off ? 'hidden' : 'visible';
    const half = el.offsetWidth / 2 + 4;
    const x = Math.max(half, Math.min(size.w - half, pt.x));
    const y = Math.max(120, Math.min(size.h - 130, pt.y));
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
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
    if (!pf) {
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
  lookTo,
  yaw,
  onOpen,
}: {
  frame: Frame;
  extras: readonly ExtraFrame[];
  roster: StageProps['roster'];
  surfaceSize: { length: number; width: number; cornerRadius: number };
  lookTo: Vec2;
  yaw: number;
  onOpen(): void;
}) {
  const W = 150;
  const s = W / surfaceSize.length;
  const H = surfaceSize.width * s;
  const me = frame.players.me;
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
        {dots.map((d) => (
          <circle
            key={d.id}
            cx={d.pos.x * s}
            cy={d.pos.y * s}
            r={d.id === 'me' ? 3.6 : 2.6}
            fill={d.id === 'me' ? FOCUS_COLOR : TEAM_COLORS[d.team].fill}
            stroke={d.id === 'me' ? '#10233d' : 'white'}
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

/* ---------------------------------------------------------------- vue de dessus */

/**
 * La même situation, vue d'en haut, comme dans « Jouer l'action » : pour expliquer à l'enfant
 * « d'ici tu vois ça, mais d'en haut, voilà la situation ». Zoom à deux doigts, fermer pour choisir.
 */
function TopView({
  frame,
  extras,
  roster,
  surface,
  lookTo,
  yaw,
  onClose,
}: {
  frame: Frame;
  extras: readonly ExtraFrame[];
  roster: StageProps['roster'];
  surface: StageProps['surface'];
  lookTo: Vec2;
  yaw: number;
  onClose(): void;
}) {
  const me = frame.players.me;
  const xs = [...Object.values(frame.players), ...extras].map((p) => p.pos.x);
  const view = autoView(surface, xs);
  const cone = (() => {
    if (!me) return '';
    const a = Math.atan2(lookTo.y - me.pos.y, lookTo.x - me.pos.x) + yaw;
    const half = (41 * Math.PI) / 180;
    const r = 16;
    const p = (d: number) => `${me.pos.x + Math.cos(a + d) * r},${me.pos.y + Math.sin(a + d) * r}`;
    return `${me.pos.x},${me.pos.y} ${p(-half)} ${p(half)}`;
  })();
  return (
    <div className="p3d-top">
      <div className="p3d-top-head">
        <span>Vu d’en haut</span>
        <button className="btn primary" onClick={onClose}>
          <Icon name="close" size={18} /> Revenir sur la glace
        </button>
      </div>
      <div className="p3d-top-board">
        <Board surface={surface} view={view} panWithOneFinger>
          {cone && <polygon points={cone} fill="rgba(255,197,49,0.28)" pointerEvents="none" />}
          {extras.map((e) => (
            <g key={e.id} pointerEvents="none" opacity={0.85}>
              <circle
                cx={e.pos.x}
                cy={e.pos.y}
                r={0.75}
                fill={TEAM_COLORS[e.team].fill}
                stroke="white"
                strokeWidth={0.12}
              />
              <text
                x={e.pos.x}
                y={e.pos.y + 0.32}
                fontSize={0.85}
                fontWeight={800}
                textAnchor="middle"
                fill="white"
              >
                {e.label}
              </text>
            </g>
          ))}
          <FrameLayer roster={roster} frame={frame} reach="opponents" />
        </Board>
      </div>
      <div className="p3d-top-hint">Le cône jaune, c’est ce que tu vois sur la glace.</div>
    </div>
  );
}
