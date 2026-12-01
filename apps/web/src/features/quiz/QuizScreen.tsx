import { useMemo, useState } from 'react';
import type { Scenario } from '@hockey-strat/engine';
import { QUIZ_PACKS, type QuizPack } from '../../content';
import { repository } from '../library/storage';
import { Icon } from '../../shared/ui/Icon';
import { hasQuiz, questionsOf, type QuizQuestion } from './quizModel';
import { QuizRunner } from './QuizRunner';

/** Séries de quiz (intégrées + stratégies personnelles contenant une question). */
export function QuizScreen({ onBack, initial }: { onBack(): void; initial?: Scenario }) {
  const packs = useMemo<QuizPack[]>(() => {
    const mine = repository.list().filter(hasQuiz);
    return mine.length
      ? [
          ...QUIZ_PACKS,
          {
            id: 'mine',
            title: 'Mes questions',
            description: 'Créées sur tes stratégies.',
            scenarios: mine,
          },
        ]
      : QUIZ_PACKS;
  }, []);
  const [running, setRunning] = useState<QuizQuestion[] | null>(
    initial ? questionsOf(initial) : null,
  );

  if (running && running.length)
    return (
      <QuizRunner questions={running} onExit={() => (initial ? onBack() : setRunning(null))} />
    );

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title">Quiz</div>
      </div>
      <div className="page">
        <button
          className="btn primary pack-run"
          style={{ marginTop: 8 }}
          onClick={() => setRunning(packs.flatMap((p) => p.scenarios.flatMap(questionsOf)))}
        >
          <Icon name="play" /> Tout enchaîner (
          {packs.flatMap((p) => p.scenarios.flatMap(questionsOf)).length} questions)
        </button>
        {packs.map((pack) => {
          const questions = pack.scenarios.flatMap(questionsOf);
          return (
            <section key={pack.id}>
              <h2>{pack.title}</h2>
              <p className="pack-desc">{pack.description}</p>
              <button className="btn pack-run" onClick={() => setRunning(questions)}>
                <Icon name="play" /> Lancer la série ({questions.length} questions)
              </button>
              <div className="cards">
                {pack.scenarios.map((s) => (
                  <button key={s.id} className="card" onClick={() => setRunning(questionsOf(s))}>
                    <div className="card-title with-icon">
                      <Icon name="quiz" /> {s.title}
                    </div>
                    <div className="card-desc">{questionsOf(s)[0]?.decision.prompt}</div>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
        <p className="empty">
          Pour créer tes propres questions : dans l’ardoise, sur une étape, appui long puis «
          Question quiz ».
        </p>
      </div>
    </div>
  );
}
