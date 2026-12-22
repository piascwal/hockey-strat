import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  compileScenario,
  currentNode,
  nodeIndexOfStep,
  playStars,
  walkTree,
  type PlayChoice,
  type PlayEnding,
  type PlayTree,
} from '@hockey-strat/engine';
import { Board } from '../board/Board';
import { autoView } from '../board/viewport';
import { FrameLayer } from '../board/FrameLayer';
import { MarkersLayer } from '../editor/overlays/DrawingLayer';
import { GoalBurst } from '../playback/GoalBurst';
import { usePlayback } from '../playback/usePlayback';
import { Icon } from '../../shared/ui/Icon';
import { ChoiceLayer } from './ChoiceLayer';
import { GRADE_COLORS } from './grades';
import { GradeStamp } from './GradeStamp';
import { EXTRAS_BY_TREE, crowdFor } from '../play3d/crowd';
import { LiveViews, ViewSwitch, useViewMode } from '../play3d/viewMode';

// Vue 3D chargée à la demande : three.js n'alourdit pas la vue de dessus.
const View3D = lazy(() => import('../play3d/View3D'));

type Phase = 'playing' | 'choosing' | 'ended' | 'review';

/**
 * « Jouer l'action » : l'action se déroule, s'arrête aux moments clés, l'enfant choisit
 * sur le terrain et l'action continue selon son choix, jusqu'au but… ou à la perte du palet.
 */
export interface PlayQueue {
  /** Position dans la série (0 = première) et nombre d'actions de la série. */
  index: number;
  total: number;
  /** Afficher « 3/17 » dans le titre (enchaînement demandé). */
  showCount?: boolean;
  /** Titre de l'action suivante, montré sur le bouton. */
  nextTitle?: string;
  onNext(): void;
}

export function PlayRunner({
  tree,
  onExit,
  queue,
  followUp,
  chainLength = 0,
}: {
  tree: PlayTree;
  onExit(): void;
  queue?: PlayQueue;
  /** La suite en match selon la fin obtenue (palet perdu → repli défensif…). */
  followUp?(ending: PlayEnding): { tree: PlayTree; title: string; go(): void } | undefined;
  /** Nombre de suites déjà enchaînées depuis l'action de départ. */
  chainLength?: number;
}) {
  const [choiceIds, setChoiceIds] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>('playing');
  const [round, setRound] = useState(0);

  const path = useMemo(() => walkTree(tree, choiceIds), [tree, choiceIds]);
  const timeline = useMemo(() => compileScenario(path.scenario), [path]);
  const node = currentNode(path);
  const nodeStart = timeline.stepStartTime(path.nodeFirstStep[path.nodeFirstStep.length - 1] ?? 0);
  const { state, playback } = usePlayback(timeline, { speed: 1 });
  const [viewMode, setViewMode] = useViewMode();
  // Vue 3D : les autres joueurs de la glace quand l'action en a (sinon seulement les siens).
  const crowdAt = useMemo(
    () => crowdFor(EXTRAS_BY_TREE[tree.id], (t) => timeline.frameAt(t)),
    [tree.id, timeline],
  );
  // Zoom automatique sur la zone où se joue toute l'action (tous chemins confondus).
  const view = useMemo(() => {
    const xs = [
      ...tree.players.filter((p) => p.role !== 'goalie').map((p) => p.pos.x),
      ...Object.values(tree.nodes).flatMap((n) =>
        n.steps.flatMap((st) => Object.values(st.moves).flatMap((m) => m.path.map((pt) => pt.x))),
      ),
    ];
    return autoView(timeline.surface, xs);
  }, [tree, timeline.surface]);

  // Chaque nouveau nœud (nouveau choix ou recommencer) : on joue sa partie de l'action.
  useEffect(() => {
    setPhase('playing');
    playback.seek(nodeStart);
    playback.play();
    // nodeStart dépend du chemin : on relance à chaque changement de choix.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choiceIds, round, playback]);

  // Fin de la partie jouée : question suivante ou fin de l'action.
  useEffect(() => {
    if (state.playing || state.time < timeline.duration - 1e-3) return;
    if (phase === 'playing') setPhase(node.choices?.length ? 'choosing' : 'ended');
    if (phase === 'review') setPhase('ended');
  }, [state.playing, state.time, timeline.duration, phase, node]);

  const choose = (c: PlayChoice) => setChoiceIds((ids) => [...ids, c.id]);
  const restart = () => {
    setChoiceIds([]);
    setRound((r) => r + 1);
  };
  const retryLast = () => {
    // On revient juste avant le dernier choix, sans rejouer le début.
    const ids = choiceIds.slice(0, -1);
    setChoiceIds(ids);
  };
  const review = () => {
    setPhase('review');
    playback.seek(0);
    playback.play();
  };
  /** Revoir le moment qui mène au choix (si on a regardé ailleurs). */
  const replayMoment = () => {
    setPhase('playing');
    playback.seek(nodeStart);
    playback.play();
  };

  const frame = timeline.frameAt(state.time);
  const stepIdx = frame.stepIndex;
  const nodeIdx = stepIdx >= 0 ? nodeIndexOfStep(path, stepIdx) : 0;
  const ledBy = nodeIdx > 0 ? path.choices[nodeIdx - 1] : undefined;
  const step = stepIdx >= 0 ? path.scenario.steps[stepIdx] : undefined;
  // Les choix partent du joueur coaché (« Moi »), qu'il ait le palet ou non.
  const focusId = tree.players.find((p) => p.focus)?.id;
  const actor = (focusId && frame.players[focusId]) || undefined;
  const from = actor?.pos ?? frame.puck?.pos ?? { x: 0, y: 0 };
  const ending = node.ending;
  const stars = playStars(path);
  const next = ending && phase === 'ended' ? followUp?.(ending) : undefined;

  // Au moment du choix, on cadre l'action (joueurs proches + directions des choix) pour bien voir.
  const focus = useMemo(() => {
    if (phase !== 'choosing' || !node.choices) return null;
    const near = Object.values(frame.players)
      .map((p) => p.pos)
      .filter((p) => Math.hypot(p.x - from.x, p.y - from.y) < 13);
    const towards = node.choices.map((c) => {
      const dx = c.at.x - from.x;
      const dy = c.at.y - from.y;
      const l = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, 9 / l);
      return { x: from.x + dx * k, y: from.y + dy * k };
    });
    const pts = [from, ...near, ...towards];
    const pad = 4;
    let x0 = Math.min(...pts.map((p) => p.x)) - pad;
    let x1 = Math.max(...pts.map((p) => p.x)) + pad;
    let y0 = Math.min(...pts.map((p) => p.y)) - pad;
    let y1 = Math.max(...pts.map((p) => p.y)) + pad;
    // Taille minimale : on garde un peu de contexte autour.
    const minW = 20;
    const minH = 14;
    if (x1 - x0 < minW) [x0, x1] = [(x0 + x1) / 2 - minW / 2, (x0 + x1) / 2 + minW / 2];
    if (y1 - y0 < minH) [y0, y1] = [(y0 + y1) / 2 - minH / 2, (y0 + y1) / 2 + minH / 2];
    return { x0, x1, y0, y1 };
    // Le cadrage se calcule une fois par moment de choix.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, node]);

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onExit} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title">
          {queue?.showCount ? `${queue.index + 1}/${queue.total} · ` : ''}
          {chainLength > 0 ? `Suite ${chainLength} · ` : ''}
          {tree.title}
        </div>
        <div className="play-trail" aria-label="Tes choix">
          {path.choices.map((c, i) => (
            <span key={i} style={{ background: GRADE_COLORS[c.grade] }} />
          ))}
        </div>
      </div>

      <div className="board-wrap">
        {phase === 'choosing' ? (
          <div className="caption prompt with-replay">
            <div>
              <div className="cap-title">{node.prompt?.replace(/-(?=tu\b)/g, '\u2011')}</div>
            </div>
            <button className="replay-btn" onClick={replayMoment} aria-label="Revoir le moment">
              <Icon name="undo" size={20} />
              <span>Revoir</span>
            </button>
          </div>
        ) : ledBy && phase !== 'ended' ? (
          <div className="caption graded">
            <GradeStamp grade={ledBy.grade} />
            <div className="cap-note">{ledBy.explanation}</div>
          </div>
        ) : (
          step?.title &&
          phase !== 'ended' && (
            <div className="caption">
              <div className="cap-title">{step.title}</div>
            </div>
          )
        )}

        <LiveViews
          mode={viewMode}
          top={
            <Board
              surface={timeline.surface}
              view={view}
              focus={focus}
              panWithOneFinger
              onTap={() => phase !== 'choosing' && playback.toggle()}
            >
              <MarkersLayer markers={path.scenario.markers} />
              <FrameLayer roster={timeline.roster} frame={frame} reach="opponents" />
              {phase === 'choosing' && node.choices && (
                <ChoiceLayer choices={node.choices} from={from} frame={frame} onChoose={choose} />
              )}
            </Board>
          }
          three={(mode, active) => (
            <Suspense fallback={<div className="board-3d-loading">Chargement de la 3D…</div>}>
              <View3D
                timeline={timeline}
                frame={frame}
                mode={mode}
                active={active}
                extras={crowdAt(state.time)}
                choices={phase === 'choosing' ? node.choices : undefined}
                onChoose={choose}
                onTap={() => phase !== 'choosing' && playback.toggle()}
                onOpenTop={() => setViewMode('top')}
                resetKey={round}
                markers={path.scenario.markers}
              />
            </Suspense>
          )}
        />
        <ViewSwitch mode={viewMode} onChange={setViewMode} className="floating-view" />
        <GoalBurst events={timeline.events} time={state.time} />
      </div>

      {phase === 'ended' && ending && (
        <div className="quiz-panel play-end">
          <div className="stars">
            {[0, 1, 2].map((i) => (
              <Icon key={i} name="star" size={44} filled={i < stars} />
            ))}
          </div>
          <div className="quiz-prompt">{ending.title}</div>
          <div className="quiz-feedback">{ending.message}</div>
          <div className="play-recap">
            {path.choices.map((c, i) => (
              // Un mot par choix ; on touche pour savoir pourquoi.
              <details key={i}>
                <summary>
                  <span className="dot" style={{ background: GRADE_COLORS[c.grade] }} />
                  {c.label}
                  <Icon name="plus" size={16} strokeWidth={3} />
                </summary>
                <p>{c.explanation}</p>
              </details>
            ))}
          </div>
          {next && (
            <button className="play-follow" onClick={next.go}>
              <span className="play-follow-text">{next.title}</span>
              <span className="play-follow-go">
                La suite <Icon name="next" size={18} />
              </span>
            </button>
          )}
          <div className="play-actions">
            <button className="btn" onClick={review}>
              <Icon name="play" size={18} /> Revoir
            </button>
            {path.choices.some((c) => c.grade !== 'good') && (
              <button className="btn" onClick={retryLast}>
                <Icon name="undo" size={18} /> Corriger
              </button>
            )}
            <button className={`btn ${queue ? '' : 'primary'}`} onClick={restart}>
              <Icon name="turn" size={18} /> Recommencer
            </button>
            {queue ? (
              <button className="btn primary play-next" onClick={queue.onNext}>
                <span>
                  Action suivante
                  {queue.nextTitle && <small>{queue.nextTitle}</small>}
                </span>
                <Icon name="next" size={18} />
              </button>
            ) : (
              <button className="btn" onClick={onExit}>
                <Icon name="back" size={18} /> Toutes les actions
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
