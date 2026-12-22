import { useState } from 'react';
import { cloneScenario, type Scenario } from '@hockey-strat/engine';
import { EXAMPLES } from '../../content';
import { Icon } from '../../shared/ui/Icon';
import { toast } from '../../shared/ui/Toast';
import { Vignette } from '../board/Vignette';
import { useEditor } from '../editor/store';
import { confirmDiscard } from '../editor/guard';
import { hasQuiz } from '../quiz/quizModel';
import { exportScenario, importScenarioFile } from './io';
import { repository } from './storage';

/** Mes stratégies + exemples prêts à l'emploi. */
export function LibraryScreen({
  onBack,
  onOpen,
  onQuiz,
}: {
  onBack(): void;
  onOpen(): void;
  onQuiz(s: Scenario): void;
}) {
  const [mine, setMine] = useState(() => repository.list());
  const load = useEditor((s) => s.load);
  const refresh = () => setMine(repository.list());

  const open = (s: Scenario, play = false) => {
    confirmDiscard(() => {
      load(s, play ? { mode: 'play' } : undefined);
      onOpen();
    });
  };

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title">Stratégies</div>
        <button
          className="icon-btn"
          onClick={async () => {
            const list = await importScenarioFile();
            list.forEach((s) => repository.save(s));
            refresh();
            toast(list.length ? `${list.length} stratégie(s) importée(s)` : 'Aucun fichier valide');
          }}
        >
          Importer
        </button>
      </div>
      <div className="page">
        <h2>Mes stratégies</h2>
        {mine.length === 0 && (
          <p className="empty">Encore vide. Dessine sur ton ardoise, puis enregistre.</p>
        )}
        <div className="cards scenes">
          {mine.map((s) => (
            <ScenarioCard
              key={s.id}
              s={s}
              onOpen={() => open(s)}
              onPlay={() => open(s, true)}
              onQuiz={hasQuiz(s) ? () => onQuiz(s) : undefined}
              extra={
                <>
                  <button className="btn" onClick={() => exportScenario(s)}>
                    Partager
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      repository.save(cloneScenario(s, `${s.title} (copie)`));
                      refresh();
                    }}
                  >
                    Copier
                  </button>
                  <button
                    className="btn danger"
                    onClick={() => {
                      if (confirm(`Supprimer « ${s.title} » ?`)) {
                        repository.remove(s.id);
                        refresh();
                      }
                    }}
                  >
                    Supprimer
                  </button>
                </>
              }
            />
          ))}
        </div>
        <h2>Exemples</h2>
        <div className="cards scenes">
          {EXAMPLES.map((s) => (
            <ScenarioCard key={s.id} s={s} onOpen={() => open(s)} onPlay={() => open(s, true)} />
          ))}
        </div>
      </div>
    </div>
  );
}

function ScenarioCard({
  s,
  onOpen,
  onPlay,
  onQuiz,
  extra,
}: {
  s: Scenario;
  onOpen(): void;
  onPlay(): void;
  onQuiz?: () => void;
  extra?: React.ReactNode;
}) {
  return (
    <div className="saved">
      <button className="scene" onClick={onPlay} aria-label={`Voir « ${s.title} »`}>
        <Vignette scenario={s} />
        <span className="tape scene-title">{s.title}</span>
      </button>
      <div className="card-actions">
        <button className="btn" onClick={onOpen}>
          <Icon name="pen" size={18} /> Modifier
        </button>
        {onQuiz && (
          <button className="btn" onClick={onQuiz}>
            <Icon name="quiz" size={18} /> Quiz
          </button>
        )}
        {extra}
      </div>
    </div>
  );
}
