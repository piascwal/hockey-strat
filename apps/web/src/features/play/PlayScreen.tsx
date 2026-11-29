import { useState } from 'react';
import type { PlayTree } from '@hockey-strat/engine';
import { PLAY_TREES } from '../../content/play';
import { Icon } from '../../shared/ui/Icon';
import { PlayRunner } from './PlayRunner';

/** Liste des actions à jouer. */
export function PlayScreen({ onBack }: { onBack(): void }) {
  const [running, setRunning] = useState<PlayTree | null>(
    PLAY_TREES.length === 1 ? PLAY_TREES[0]! : null,
  );
  if (running)
    return (
      <PlayRunner
        key={running.id}
        tree={running}
        onExit={() => (PLAY_TREES.length === 1 ? onBack() : setRunning(null))}
      />
    );
  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title">Jouer l’action</div>
      </div>
      <div className="page">
        <div className="cards" style={{ marginTop: 8 }}>
          {PLAY_TREES.map((t) => (
            <button key={t.id} className="card" onClick={() => setRunning(t)}>
              <div className="card-title with-icon">
                <Icon name="play" /> {t.title}
              </div>
              {t.description && <div className="card-desc">{t.description}</div>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
