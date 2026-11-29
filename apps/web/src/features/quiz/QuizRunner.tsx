import { useEffect, useMemo, useState } from 'react';
import { compileScenario, type DecisionOption } from '@hockey-strat/engine';
import { Board } from '../board/Board';
import { autoView } from '../board/viewport';
import { FrameLayer } from '../board/FrameLayer';
import { DrawingLayer, MarkersLayer } from '../editor/overlays/DrawingLayer';
import { GoalBurst } from '../playback/GoalBurst';
import { usePlayback } from '../playback/usePlayback';
import { Icon, resolveIcon } from '../../shared/ui/Icon';

function OptionIcon({ icon }: { icon?: string }) {
  const name = resolveIcon(icon);
  return name ? (
    <span className="emo">
      <Icon name={name} size={30} />
    </span>
  ) : null;
}
import { scenarioAfterChoice, starsFor, type QuizQuestion } from './quizModel';

type Phase = 'intro' | 'ask' | 'result' | 'done';

/** Déroulé d'une série de questions visuelles. */
export function QuizRunner({ questions, onExit }: { questions: QuizQuestion[]; onExit(): void }) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('intro');
  const [choice, setChoice] = useState<DecisionOption | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);
  const [round, setRound] = useState(0);

  const q = questions[index]!;
  const scenario = useMemo(
    () => (choice && phase === 'result' ? scenarioAfterChoice(q, choice) : q.scenario),
    [q, choice, phase],
  );
  const timeline = useMemo(() => compileScenario(scenario), [scenario]);
  const decisionTime = useMemo(() => compileScenario(q.scenario).stepStartTime(q.stepIndex), [q]);
  const { state, playback } = usePlayback(timeline, { speed: 1 });
  const view = useMemo(() => {
    const xs = [
      ...q.scenario.players.map((p) => p.pos.x),
      ...q.scenario.steps.flatMap((st) =>
        Object.values(st.moves).flatMap((m) => m.path.map((pt) => pt.x)),
      ),
    ];
    return autoView(compileScenario(q.scenario).surface, xs);
  }, [q]);

  // Démarrage de chaque question : on joue la mise en situation.
  useEffect(() => {
    setPhase('intro');
    setChoice(null);
    setAttempts(0);
    playback.seek(0);
    if (decisionTime <= 0.01) setPhase('ask');
    else playback.play();
  }, [q, decisionTime, playback, round]);

  // Arrêt au moment de la décision.
  useEffect(() => {
    if (phase === 'intro' && state.time >= decisionTime - 1e-3) {
      playback.pause();
      playback.seek(decisionTime);
      setPhase('ask');
    }
  }, [phase, state.time, decisionTime, playback]);

  const choose = (o: DecisionOption) => {
    setChoice(o);
    setPhase('result');
    if (attempts === 0) setResults((r) => [...r, o.correct]);
    setAttempts((a) => a + 1);
  };

  // Lecture de la conséquence du choix.
  useEffect(() => {
    if (phase !== 'result') return;
    playback.seek(decisionTime);
    playback.play();
  }, [phase, choice, decisionTime, playback]);

  const retry = () => {
    setChoice(null);
    setPhase('ask');
    playback.pause();
    playback.seek(decisionTime);
  };
  const showAnswer = () => {
    const right = q.decision.options.find((o) => o.correct);
    if (right) setChoice(right);
  };
  const next = () => {
    if (index + 1 < questions.length) setIndex(index + 1);
    else setPhase('done');
  };

  const frame = timeline.frameAt(state.time);
  const step = frame.stepIndex >= 0 ? scenario.steps[frame.stepIndex] : undefined;
  const score = results.filter(Boolean).length;

  if (phase === 'done') {
    const stars = starsFor(score, questions.length);
    return (
      <div className="screen">
        <div className="topbar">
          <button className="icon-btn" onClick={onExit} aria-label="Retour">
            <Icon name="back" />
          </button>
          <div className="title">Quiz terminé</div>
        </div>
        <div
          className="page"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            textAlign: 'center',
          }}
        >
          <div className="stars">
            {[0, 1, 2].map((i) => (
              <Icon key={i} name="star" size={44} filled={i < stars} />
            ))}
          </div>
          <div style={{ fontSize: 22, fontWeight: 800 }}>
            {score} / {questions.length} du premier coup !
          </div>
          <div style={{ opacity: 0.8 }}>
            {stars === 3
              ? 'Champion ! Tu lis le jeu comme un pro.'
              : 'Bien joué ! On recommence pour avoir 3 étoiles ?'}
          </div>
          <div className="row" style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn primary"
              onClick={() => {
                setResults([]);
                setIndex(0);
                setPhase('intro');
                setRound((r) => r + 1);
              }}
            >
              Recommencer
            </button>
            <button className="btn" onClick={onExit}>
              Retour
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onExit} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title">
          Quiz {index + 1}/{questions.length} · {q.scenario.title}
        </div>
        <button
          className="icon-btn"
          onClick={() => playback.toggle()}
          aria-label="Lecture / pause"
          disabled={phase === 'ask'}
        >
          <Icon name={state.playing ? 'pause' : 'play'} />
        </button>
      </div>
      <div
        className="with-side"
        style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
      >
        <div className="board-wrap">
          {step?.title && phase !== 'ask' && (
            <div className="caption" style={{ pointerEvents: 'none' }}>
              <div className="cap-title">{step.title}</div>
            </div>
          )}
          <Board surface={timeline.surface} view={view} panWithOneFinger>
            <MarkersLayer markers={scenario.markers} />
            <DrawingLayer drawings={scenario.drawings} stepId={step?.id ?? null} />
            <FrameLayer roster={timeline.roster} frame={frame} reach="opponents" />
          </Board>
          <GoalBurst events={timeline.events} time={state.time} />
        </div>
        <div className="quiz-panel">
          <div className="progress-dots">
            {questions.map((_, i) => (
              <span
                key={i}
                className={
                  i < results.length ? (results[i] ? 'done' : 'miss') : i === index ? 'cur' : ''
                }
              />
            ))}
          </div>
          {phase === 'intro' && <div className="quiz-prompt">Regarde bien…</div>}
          {(phase === 'ask' || phase === 'result') && (
            <div className="quiz-prompt">{q.decision.prompt}</div>
          )}
          {(phase === 'ask' || phase === 'result') && (
            <div className="quiz-options">
              {q.decision.options.map((o) => (
                <button
                  key={o.id}
                  className={`quiz-option ${choice?.id === o.id ? (o.correct ? 'right' : 'wrong') : ''}`}
                  disabled={phase === 'result'}
                  onClick={() => choose(o)}
                >
                  <OptionIcon icon={o.icon} />
                  {o.label}
                </button>
              ))}
            </div>
          )}
          {phase === 'result' && choice && (
            <>
              <div className={`quiz-feedback ${choice.correct ? 'ok' : 'ko'}`}>
                <Icon name={choice.correct ? 'ok' : 'ko'} size={20} />{' '}
                <b>{choice.correct ? 'Bravo !' : 'Pas tout à fait…'}</b> {choice.feedback}
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                {!choice.correct && (
                  <>
                    <button className="btn" onClick={retry}>
                      Réessayer
                    </button>
                    <button className="btn" onClick={showAnswer}>
                      Voir la bonne réponse
                    </button>
                  </>
                )}
                <button className="btn primary" onClick={next}>
                  {index + 1 < questions.length ? 'Question suivante' : 'Terminer'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
