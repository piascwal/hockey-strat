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
import { CAMERA_BEHIND, CAMERA_CHOOSE, CAMERA_EYES, Rink3D } from './scene';
import { TWO_ON_ONE_EXTRAS, extrasAt, puckPos, type ExtraFrame } from './crowd';
import './play3d.css';

/**
 * PROTOTYPE « vue joueur » : la même action que « Jouer l'action » (même arbre, même moteur),
 * mais vue en 3D, derrière le joueur. L'enfant trace son choix sur la glace (ou touche une bulle).
 * Tout le prototype tient dans ce dossier : le supprimer suffit à revenir en arrière.
 */

type Phase = 'intro' | 'playing' | 'choosing' | 'ended' | 'review';

const TREE: PlayTree = twoOnOneRush;

export default function Play3DScreen({ onBack }: { onBack(): void }) {
  const [choiceIds, setChoiceIds] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [eyes, setEyes] = useState(false);
  const [trace, setTrace] = useState<Vec2[]>([]);
  /** Regard tourné avant de choisir (radians, + = droite). Revient devant après chaque choix. */
  const [yaw, setYaw] = useState(0);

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
  const lookTo = me && choices.length ? frameChoices(me.pos, goal, choices) : goal;

  const choose = (c: PlayChoice) => {
    setTrace([]);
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
        <button
          className={`icon-btn ${eyes ? 'active' : ''}`}
          onClick={() => setEyes((v) => !v)}
          aria-label={eyes ? 'Caméra derrière moi' : 'Dans mes yeux'}
          title={eyes ? 'Caméra derrière moi' : 'Dans mes yeux'}
        >
          <Icon name="eye" />
        </button>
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
          trace={trace}
          choices={choices}
          me={me?.pos}
          resetKey={round}
          onTrace={setTrace}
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
        />

        {phase === 'choosing' && <LookBar yaw={yaw} onYaw={setYaw} />}

        {phase === 'choosing' ? (
          <div className="caption prompt">
            <div className="cap-title">{node.prompt}</div>
            <div className="cap-hint">Trace ton geste sur la glace, ou touche une bulle</div>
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
                Quand l’action s’arrête, <b>trace avec ton doigt</b> où tu passes le palet ou où tu
                patines.
              </p>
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
  trace: readonly Vec2[];
  choices: readonly PlayChoice[];
  me?: Vec2;
  resetKey: number;
  onTrace(t: Vec2[]): void;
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
  const drawing = useRef<Vec2[] | null>(null);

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
          trace: p.trace,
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

  const toIce = (e: React.PointerEvent): Vec2 | null => {
    const rink = rinkRef.current;
    if (!rink) return null;
    const r = canvasRef.current!.getBoundingClientRect();
    return rink.pickIce(e.clientX - r.left, e.clientY - r.top, r.width, r.height);
  };

  const onDown = (e: React.PointerEvent) => {
    if (!props.choices.length || !props.me) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    drawing.current = [props.me];
    const p = toIce(e);
    if (p) drawing.current.push(p);
    props.onTrace([...drawing.current]);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const p = toIce(e);
    if (!p) return;
    const last = drawing.current[drawing.current.length - 1]!;
    if (Math.hypot(p.x - last.x, p.y - last.y) < 0.25) return;
    drawing.current.push(p);
    props.onTrace([...drawing.current]);
  };
  const onUp = () => {
    const pts = drawing.current;
    drawing.current = null;
    if (!pts) {
      props.onTap();
      return;
    }
    const picked = pickChoice(pts, props.choices);
    if (picked) props.onChoose(picked);
    else props.onTrace([]);
  };

  return (
    <div className="p3d-stage" ref={hostRef}>
      <canvas
        ref={canvasRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => {
          drawing.current = null;
          props.onTrace([]);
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
    // Une option hors de l'écran (on regarde ailleurs) : sa bulle est cachée.
    const off = !s || s.x < -20 || s.x > size.w + 20 || s.y < 40 || s.y > size.h + 20;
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

/** Le choix dont la direction ressemble le plus au geste (et assez long pour être voulu). */
export function pickChoice(trace: readonly Vec2[], choices: readonly PlayChoice[]) {
  const a = trace[0];
  const b = trace[trace.length - 1];
  if (!a || !b) return null;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.hypot(dx, dy) < 1.2) return null;
  const angle = Math.atan2(dy, dx);
  let best: PlayChoice | null = null;
  let bestDiff = Infinity;
  for (const c of choices) {
    const ca = Math.atan2(c.at.y - a.y, c.at.x - a.x);
    let diff = Math.abs(ca - angle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < bestDiff) {
      bestDiff = diff;
      best = c;
    }
  }
  return bestDiff < (55 * Math.PI) / 180 ? best : null;
}

/* ---------------------------------------------------------------- regarder autour */

const LOOK_STEP = Math.PI / 3;
const LOOK_MAX = (5 * Math.PI) / 6;

/**
 * Avant de choisir, l'enfant peut tourner la tête : à gauche, à droite, jusqu'à regarder
 * derrière (le coup d'œil par-dessus l'épaule), puis revenir devant.
 */
function LookBar({ yaw, onYaw }: { yaw: number; onYaw(y: number): void }) {
  const turn = (d: number) => onYaw(Math.max(-LOOK_MAX, Math.min(LOOK_MAX, yaw + d * LOOK_STEP)));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') turn(-1);
      if (e.key === 'ArrowRight') turn(1);
      if (e.key === 'ArrowUp') onYaw(0);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <div className="p3d-look" aria-label="Regarder autour">
      <button
        onClick={() => turn(-1)}
        disabled={yaw <= -LOOK_MAX + 1e-6}
        aria-label="Regarder à gauche"
      >
        <Icon name="arrow-left" size={22} />
        <span>Gauche</span>
      </button>
      <button
        className={yaw === 0 ? 'on' : ''}
        onClick={() => onYaw(0)}
        aria-label="Regarder devant"
      >
        <Icon name="eye" size={20} />
        <span>Devant</span>
      </button>
      <button
        onClick={() => turn(1)}
        disabled={yaw >= LOOK_MAX - 1e-6}
        aria-label="Regarder à droite"
      >
        <span>Droite</span>
        <Icon name="arrow-right" size={22} />
      </button>
    </div>
  );
}

/* ---------------------------------------------------------------- mini-carte */

/** La vue d'en haut, en petit : on garde le lien entre ce qu'on voit et le schéma. */
function MiniMap({
  frame,
  extras,
  roster,
  surfaceSize,
  lookTo,
  yaw,
}: {
  frame: Frame;
  extras: readonly ExtraFrame[];
  roster: StageProps['roster'];
  surfaceSize: { length: number; width: number; cornerRadius: number };
  lookTo: Vec2;
  yaw: number;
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
    <svg className="p3d-minimap" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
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
      <line x1={W - 22.5 * s} y1={0} x2={W - 22.5 * s} y2={H} stroke="#2a62c9" strokeWidth={1.2} />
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
  );
}
