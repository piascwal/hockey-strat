import { useState } from 'react';
import { allPlayPaths, type PlayTree } from '@hockey-strat/engine';
import { PLAY_GROUPS } from '../../content/play';
import { Icon } from '../../shared/ui/Icon';
import { PlayRunner } from './PlayRunner';

/** Liste des actions à jouer, par thème. */
export function PlayScreen({ onBack }: { onBack(): void }) {
  const [running, setRunning] = useState<PlayTree | null>(null);
  if (running)
    return <PlayRunner key={running.id} tree={running} onExit={() => setRunning(null)} />;
  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title">Jouer l’action</div>
      </div>
      <div className="page">
        {PLAY_GROUPS.map((g) => (
          <section key={g.id}>
            <h2>{g.title}</h2>
            <p className="pack-desc">{g.description}</p>
            <div className="cards">
              {g.trees.map((t) => (
                <button key={t.id} className="card" onClick={() => setRunning(t)}>
                  <div className="card-title with-icon">
                    <Icon name="play" /> {t.title}
                  </div>
                  {t.description && <div className="card-desc">{t.description}</div>}
                  <div className="tags">
                    <span className={`tag level level-${t.level ?? 1}`}>Niveau {t.level ?? 1}</span>
                    <span className="tag">{allPlayPaths(t).length} fins possibles</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
