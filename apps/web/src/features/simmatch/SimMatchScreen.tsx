import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  compileScenario,
  createRng,
  playTurn,
  startFlow,
  type FlowLevel,
  type FlowState,
  type FlowTurn,
  type Frame,
  type PlayChoice,
} from '@hockey-strat/engine';
import { Board } from '../board/Board';
import { autoView } from '../board/viewport';
import { FrameLayer } from '../board/FrameLayer';
import { GoalBurst } from '../playback/GoalBurst';
import { usePlayback } from '../playback/usePlayback';
import { Icon } from '../../shared/ui/Icon';
import { ChoiceLayer } from '../play/ChoiceLayer';
import { GRADE_COLORS, GRADE_LABELS } from '../play/grades';
import { ViewSwitch, useViewMode } from '../play3d/viewMode';
import { OUTCOMES, SIM_RULES, SIM_SITUATIONS } from '../../content/sim/match';
import { buildTurn } from '../../content/sim/turn';

const View3D = lazy(() => import('../play3d/View3D'));

type Phase = 'setup' | 'playing' | 'choosing' | 'resolving' | 'result' | 'over';

const LEVELS: { level: FlowLevel; label: string; hint: string }[] = [
  { level: 1, label: 'Facile', hint: 'Les adversaires se trompent souvent' },
  { level: 2, label: 'Moyen', hint: 'Ils lisent le jeu de temps en temps' },
  { level: 3, label: 'Difficile', hint: 'Ils devinent tes passes' },
];

/**
 * Simulation (essai) : un match de 10 décisions. L'enfant choisit, l'adversaire réagit,
 * un peu de hasard décide, et l'action continue dans la situation suivante.
 */
export function SimMatchScreen({ onBack }: { onBack(): void }) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [level, setLevel] = useState<FlowLevel>(1);
  const rng = useRef(createRng(1));
  const [flow, setFlow] = useState<FlowState | null>(null);
  // Tour en cours : situation jouée, image de départ, choix et issue une fois tirés.
  const [turn, setTurn] = useState<{
    index: number;
    situation: string;
    from?: Frame;
    result?: { state: FlowState; turn: FlowTurn };
  }>({ index: 0, situation: 'rush' });

  const sit = SIM_SITUATIONS[turn.situation]!;
  const built = useMemo(
    () =>
      buildTurn(
        turn.situation,
        { from: turn.from },
        turn.result && {
          choice: turn.result.turn.choice,
          reaction: turn.result.turn.reaction,
          outcome: turn.result.turn.outcome,
        },
        turn.index,
      ),
    [turn],
  );
  const timeline = useMemo(() => compileScenario(built.scenario), [built]);
  const decisionTime = timeline.stepStartTime(built.decisionStep);
  const { state, playback } = usePlayback(timeline, { speed: 1 });
  const [viewMode, setViewMode] = useViewMode();
  // Zoom sur la zone de la situation (et d'où l'on vient).
  const view = useMemo(() => {
    const xs = [
      ...Object.values(sit.entry).map((p) => p.x),
      ...sit.leadIn.flatMap((st) =>
        Object.values(st.moves ?? {}).flatMap((m) => m.path.map((p) => p.x)),
      ),
      ...Object.values(turn.from?.players ?? {})
        .filter((p) => p.id !== 'g-away' && p.id !== 'g-home')
        .map((p) => p.pos.x),
    ];
    return autoView(timeline.surface, xs);
  }, [sit, turn.from, timeline.surface]);
  // La lecture du tour a vraiment démarré (évite de conclure sur l'image du tour précédent).
  const started = useRef(false);
  useEffect(() => {
    if (state.playing) started.current = true;
  }, [state.playing]);

  // Nouveau tour ou choix fait : on joue la partie correspondante.
  useEffect(() => {
    if (phase === 'setup' || phase === 'over') return;
    started.current = false;
    playback.seek(turn.result ? decisionTime : 0);
    playback.play();
    // Relancé seulement quand le tour change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, playback]);

  // Fin de la partie jouée : choix, puis issue.
  useEffect(() => {
    if (state.playing || !started.current) return;
    if (phase === 'playing' && state.time >= decisionTime - 1e-3) setPhase('choosing');
    if (phase === 'resolving' && state.time >= timeline.duration - 1e-3) setPhase('result');
  }, [state.playing, state.time, decisionTime, timeline.duration, phase]);

  const start = (lvl: FlowLevel) => {
    setLevel(lvl);
    rng.current = createRng(Math.floor(Math.random() * 1e9));
    const f = startFlow(SIM_RULES, rng.current);
    setFlow(f);
    setTurn({ index: 0, situation: f.situation });
    setPhase('playing');
  };

  const choose = (c: PlayChoice) => {
    if (!flow) return;
    const result = playTurn(SIM_RULES, flow, c.id, level, rng.current);
    setTurn((t) => ({ ...t, result }));
    setPhase('resolving');
  };

  const next = () => {
    const res = turn.result;
    if (!res) return;
    setFlow(res.state);
    if (res.state.over) {
      setPhase('over');
      return;
    }
    const end = timeline.frameAt(timeline.duration);
    setTurn({
      index: turn.index + 1,
      situation: res.state.situation,
      from: res.turn.faceoff ? undefined : end,
    });
    setPhase('playing');
  };

  const frame = timeline.frameAt(state.time);
  const step = frame.stepIndex >= 0 ? built.scenario.steps[frame.stepIndex] : undefined;
  const me = frame.players.me;
  const from = me?.pos ?? frame.puck?.pos ?? { x: 30, y: 15 };
  const choices: PlayChoice[] = sit.choices.map((c) => ({ ...c, next: '' }));
  const score = turn.result && phase === 'result' ? turn.result.state : flow;
  const history = flow?.history ?? [];
  const done =
    phase === 'result' || phase === 'over' ? (turn.result?.state.history ?? history) : history;

  // Au moment du choix, on cadre l'action autour de « Moi » et des directions des choix.
  const focus = useMemo(() => {
    if (phase !== 'choosing') return null;
    const pts = [from, ...sit.choices.map((c) => c.at)];
    const pad = 5;
    let x0 = Math.min(...pts.map((p) => p.x)) - pad;
    let x1 = Math.max(...pts.map((p) => p.x)) + pad;
    let y0 = Math.min(...pts.map((p) => p.y)) - pad;
    let y1 = Math.max(...pts.map((p) => p.y)) + pad;
    if (x1 - x0 < 22) [x0, x1] = [(x0 + x1) / 2 - 11, (x0 + x1) / 2 + 11];
    if (y1 - y0 < 15) [y0, y1] = [(y0 + y1) / 2 - 7.5, (y0 + y1) / 2 + 7.5];
    return { x0, x1, y0, y1 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, turn.index]);

  if (phase === 'setup')
    return (
      <div className="screen">
        <div className="topbar">
          <button className="icon-btn" onClick={onBack} aria-label="Retour">
            <Icon name="back" />
          </button>
          <div className="title">Simulation (essai)</div>
        </div>
        <div className="page sim-setup">
          <p>
            Un match de {SIM_RULES.turns} décisions. À chaque choix, l’adversaire réagit et l’action
            continue : montée, face au gardien, coin, repli… Même un bon choix ne marche pas à tous
            les coups : c’est le hockey !
          </p>
          <h2>Choisis le niveau des adversaires</h2>
          <div className="cards">
            {LEVELS.map((l) => (
              <button key={l.level} className="card" onClick={() => start(l.level)}>
                <div className="card-title with-icon">
                  <Icon name="play" /> {l.label}
                </div>
                <div className="card-desc">{l.hint}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );

  if (phase === 'over' && flow)
    return <Recap flow={flow} onAgain={() => start(level)} onBack={onBack} />;

  const t = turn.result?.turn;
  const outcome = t ? OUTCOMES[t.outcome] : undefined;
  const chosen = t ? sit.choices.find((c) => c.id === t.choice) : undefined;
  const reaction = t
    ? SIM_RULES.situations[t.situation]!.reactions.find((r) => r.id === t.reaction)
    : undefined;

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title sim-score">
          <span className="sim-us">Nous {score?.us ?? 0}</span> –{' '}
          <span className="sim-them">{score?.them ?? 0} Eux</span>
          <small>
            {' '}
            · {Math.min(done.length + (phase === 'result' ? 0 : 1), SIM_RULES.turns)}/
            {SIM_RULES.turns}
          </small>
        </div>
        <div className="play-trail" aria-label="Tes choix">
          {done.map((h, i) => (
            <span key={i} style={{ background: GRADE_COLORS[h.grade] }} />
          ))}
        </div>
      </div>

      <div className="board-wrap">
        {phase === 'choosing' ? (
          <div className="caption prompt">
            <div className="cap-title">{sit.prompt}</div>
            <div className="cap-hint">{sit.title} · touche ton choix sur la glace</div>
          </div>
        ) : phase === 'resolving' && reaction ? (
          <div className="caption">
            <div className="cap-title">{reaction.label}</div>
            {step?.title && <div className="cap-note">{step.title}</div>}
          </div>
        ) : (
          step?.title &&
          phase === 'playing' && (
            <div className="caption">
              <div className="cap-title">{step.title}</div>
            </div>
          )
        )}

        {viewMode === 'top' ? (
          <Board
            surface={timeline.surface}
            view={view}
            focus={focus}
            panWithOneFinger
            onTap={() => phase !== 'choosing' && phase !== 'result' && playback.toggle()}
          >
            <FrameLayer roster={timeline.roster} frame={frame} reach="opponents" />
            {phase === 'choosing' && (
              <ChoiceLayer choices={choices} from={from} frame={frame} onChoose={choose} />
            )}
          </Board>
        ) : (
          <div className="board-3d">
            <Suspense fallback={<div className="board-3d-loading">Chargement de la 3D…</div>}>
              <View3D
                timeline={timeline}
                frame={frame}
                mode={viewMode}
                choices={phase === 'choosing' ? choices : undefined}
                onChoose={choose}
                onTap={() => phase !== 'choosing' && phase !== 'result' && playback.toggle()}
                onOpenTop={() => setViewMode('top')}
                resetKey={turn.index}
                markers={[]}
              />
            </Suspense>
          </div>
        )}
        <ViewSwitch mode={viewMode} onChange={setViewMode} className="floating-view" />
        <GoalBurst events={timeline.events} time={state.time} />
      </div>

      {phase === 'result' && t && outcome && chosen && (
        <div className="quiz-panel play-end sim-result">
          <div className="quiz-prompt" style={{ color: outcome.good ? undefined : '#d9480f' }}>
            {outcome.title}
          </div>
          <div className="sim-choice" style={{ borderColor: GRADE_COLORS[t.grade] }}>
            <b style={{ color: GRADE_COLORS[t.grade] }}>
              {chosen.label} · {GRADE_LABELS[t.grade]}
            </b>
            <div>{verdict(t.grade, outcome.good, chosen.explanation)}</div>
          </div>
          <button className="btn primary play-next" onClick={next}>
            <span>
              {turn.result!.state.over ? 'Voir le bilan du match' : 'Continuer'}
              {!turn.result!.state.over && (
                <small>
                  {t.faceoff ? 'Engagement, puis ' : ''}
                  {SIM_SITUATIONS[t.next]!.title.toLowerCase()}
                </small>
              )}
            </span>
            <Icon name="next" size={18} />
          </button>
        </div>
      )}
    </div>
  );
}

/** Le message qui relie la qualité du choix et ce qui s'est passé (le hasard existe). */
function verdict(grade: FlowTurn['grade'], good: boolean, explanation: string): string {
  if (grade === 'good' && !good)
    return `Bon choix ! Cette fois, ça n’a pas marché : ça arrive. ${explanation}`;
  if (grade === 'good') return explanation;
  if (good) return `Ça a marché… mais c’était risqué. ${explanation}`;
  return explanation;
}

function Recap({ flow, onAgain, onBack }: { flow: FlowState; onAgain(): void; onBack(): void }) {
  const skills = new Map<string, { good: number; total: number }>();
  for (const h of flow.history) {
    const s = skills.get(h.skill) ?? { good: 0, total: 0 };
    s.total++;
    if (h.grade === 'good') s.good++;
    skills.set(h.skill, s);
  }
  const good = flow.history.filter((h) => h.grade === 'good').length;
  const title =
    flow.us > flow.them ? 'Victoire !' : flow.us === flow.them ? 'Match nul' : 'Défaite';
  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title">Bilan du match</div>
      </div>
      <div className="page sim-recap">
        <div className="sim-final">
          <div className="sim-final-title">{title}</div>
          <div className="sim-final-score">
            <span className="sim-us">Nous {flow.us}</span> –{' '}
            <span className="sim-them">{flow.them} Eux</span>
          </div>
          <div className="sim-final-good">
            {good} bons choix sur {flow.history.length}
          </div>
        </div>
        <h2>Par compétence</h2>
        <ul className="sim-skills">
          {[...skills].map(([skill, s]) => (
            <li key={skill}>
              <span>{skill}</span>
              <span className="sim-skill-bar">
                <span style={{ width: `${(100 * s.good) / s.total}%` }} />
              </span>
              <b>
                {s.good}/{s.total}
              </b>
            </li>
          ))}
        </ul>
        <h2>Tes décisions</h2>
        <ol className="play-recap">
          {flow.history.map((h, i) => {
            const sit = SIM_SITUATIONS[h.situation]!;
            const c = sit.choices.find((x) => x.id === h.choice)!;
            return (
              <li key={i}>
                <span className="dot" style={{ background: GRADE_COLORS[h.grade] }} />
                <span>
                  <b>{sit.title}</b> : {c.label} → {OUTCOMES[h.outcome]!.title}
                </span>
              </li>
            );
          })}
        </ol>
        <div className="play-actions">
          <button className="btn primary" onClick={onAgain}>
            <Icon name="turn" size={18} /> Rejouer un match
          </button>
          <button className="btn" onClick={onBack}>
            <Icon name="back" size={18} /> Retour
          </button>
        </div>
      </div>
    </div>
  );
}
