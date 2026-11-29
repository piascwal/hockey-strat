import { useMemo, useState } from 'react';
import type { Scenario } from '@hockey-strat/engine';
import { QUIZZES } from '../../content';
import { repository } from '../library/storage';
import { Icon } from '../../shared/ui/Icon';
import { hasQuiz, questionsOf, type QuizQuestion } from './quizModel';
import { QuizRunner } from './QuizRunner';

/** Liste des quiz : intégrés + stratégies personnelles contenant une question. */
export function QuizScreen({ onBack, initial }: { onBack(): void; initial?: Scenario }) {
  const mine = useMemo(() => repository.list().filter(hasQuiz), []);
  const [running, setRunning] = useState<QuizQuestion[] | null>(
    initial ? questionsOf(initial) : null,
  );

  if (running && running.length)
    return (
      <QuizRunner questions={running} onExit={() => (initial ? onBack() : setRunning(null))} />
    );

  const all = [...QUIZZES, ...mine];
  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title">Quiz : qu’est-ce que tu fais ?</div>
      </div>
      <div className="page">
        <button
          className="btn primary"
          style={{ width: '100%', height: 56, fontSize: 18, marginTop: 8 }}
          onClick={() => setRunning(all.flatMap(questionsOf))}
        >
          ▶️ Lancer tout le quiz ({all.flatMap(questionsOf).length} questions)
        </button>
        <h2>Questions</h2>
        <div className="cards">
          {all.map((s) => (
            <button key={s.id} className="card" onClick={() => setRunning(questionsOf(s))}>
              <div className="card-title">❓ {s.title}</div>
              <div className="card-desc">{questionsOf(s)[0]?.decision.prompt}</div>
              <div className="tags">
                {s.tags
                  ?.filter((t) => t !== 'quiz')
                  .map((t) => (
                    <span className="tag" key={t}>
                      {t}
                    </span>
                  ))}
              </div>
            </button>
          ))}
        </div>
        <p className="empty">
          Astuce coach : dans l’ardoise, sur une étape, appui long → « Question quiz » pour créer
          tes propres questions. Elles apparaîtront ici.
        </p>
      </div>
    </div>
  );
}
