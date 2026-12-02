import { useState } from 'react';
import { allPlayPaths, walkTree, type PlayTree } from '@hockey-strat/engine';
import { PLAY_GROUPS, PLAY_TREES } from '../../content/play';
import { Icon } from '../../shared/ui/Icon';
import { GRADE_COLORS } from './grades';
import { PlayRunner } from './PlayRunner';
import { clearProgress, loadProgress, treeStatus, type PlayProgress } from './progress';

/** Étoiles, statut et derniers choix d'une action déjà jouée. */
function TreeProgressRow({ tree, progress }: { tree: PlayTree; progress: PlayProgress }) {
  const p = progress[tree.id];
  if (!p) return null;
  const status = treeStatus(tree, progress);
  const last = p.history[0];
  const lastChoices = last ? walkTree(tree, last.choiceIds).choices : [];
  return (
    <div className="card-progress">
      <span className="stars mini" aria-label={`Meilleur score : ${p.best} étoile(s) sur 3`}>
        {[0, 1, 2].map((i) => (
          <Icon key={i} name="star" size={16} filled={i < p.best} />
        ))}
      </span>
      {status === 'mastered' ? (
        <span className="tag status mastered">
          <Icon name="check" size={13} /> Réussie
        </span>
      ) : (
        <span className="tag status retry">À rejouer</span>
      )}
      {lastChoices.length > 0 && (
        <span className="play-trail mini" aria-label="Tes derniers choix">
          {lastChoices.map((c, i) => (
            <span key={i} style={{ background: GRADE_COLORS[c.grade] }} title={c.label} />
          ))}
        </span>
      )}
      <span className="card-attempts">
        {p.attempts} partie{p.attempts > 1 ? 's' : ''}
      </span>
    </div>
  );
}

/** Liste des actions à jouer, par situation ; on peut en jouer une ou les enchaîner. */
export function PlayScreen({ onBack }: { onBack(): void }) {
  const [run, setRun] = useState<{ trees: PlayTree[]; index: number } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  // Relue au retour sur la liste : la partie jouée a pu changer la progression.
  const [progress, setProgress] = useState<PlayProgress>(loadProgress);
  const exitRun = () => {
    setRun(null);
    setProgress(loadProgress());
  };

  if (run) {
    const tree = run.trees[run.index]!;
    return (
      <PlayRunner
        key={`${tree.id}-${run.index}`}
        tree={tree}
        onExit={exitRun}
        queue={
          run.trees.length > 1
            ? {
                index: run.index,
                total: run.trees.length,
                onNext: () => setRun({ ...run, index: run.index + 1 }),
              }
            : undefined
        }
      />
    );
  }

  const mastered = PLAY_TREES.filter((t) => treeStatus(t, progress) === 'mastered');
  const toRetry = PLAY_TREES.filter((t) => treeStatus(t, progress) === 'retry');
  const played = mastered.length + toRetry.length;

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title">Jouer l’action</div>
      </div>
      <div className="page">
        {played > 0 && (
          <div className="progress-summary">
            <div className="progress-head">
              <b>
                {mastered.length}/{PLAY_TREES.length} actions réussies
              </b>
              {toRetry.length > 0 && <span> · {toRetry.length} à rejouer</span>}
            </div>
            <div className="progress-bar" aria-hidden>
              <span style={{ width: `${(100 * mastered.length) / PLAY_TREES.length}%` }} />
            </div>
            {toRetry.length > 0 && (
              <button
                className="btn pack-run retry-run"
                onClick={() => setRun({ trees: toRetry, index: 0 })}
              >
                <Icon name="undo" /> Rejouer les actions ratées ({toRetry.length})
              </button>
            )}
          </div>
        )}
        <button
          className="btn primary pack-run"
          style={{ marginTop: 8 }}
          onClick={() => setRun({ trees: PLAY_TREES, index: 0 })}
        >
          <Icon name="play" /> Tout enchaîner ({PLAY_TREES.length} actions)
        </button>
        {PLAY_GROUPS.map((g) => (
          <section key={g.id}>
            <div className="group-head">
              <div>
                <h2>{g.title}</h2>
                <p className="pack-desc">{g.description}</p>
              </div>
              {g.trees.length > 1 && (
                <button className="btn" onClick={() => setRun({ trees: g.trees, index: 0 })}>
                  <Icon name="play" size={18} /> Enchaîner
                </button>
              )}
            </div>
            <div className="cards">
              {g.trees.map((t) => (
                <button
                  key={t.id}
                  className="card"
                  onClick={() => setRun({ trees: [t], index: 0 })}
                >
                  <div className="card-title with-icon">
                    <Icon name="play" /> {t.title}
                  </div>
                  {t.description && <div className="card-desc">{t.description}</div>}
                  <div className="tags">
                    <span className={`tag level level-${t.level ?? 1}`}>Niveau {t.level ?? 1}</span>
                    <span className="tag">{allPlayPaths(t).length} fins possibles</span>
                  </div>
                  <TreeProgressRow tree={t} progress={progress} />
                </button>
              ))}
            </div>
          </section>
        ))}
        {played > 0 && (
          <div className="progress-reset">
            {confirmReset ? (
              <>
                <span>Effacer toutes les étoiles et les choix ?</span>
                <button
                  className="btn danger"
                  onClick={() => {
                    clearProgress();
                    setConfirmReset(false);
                    setProgress(loadProgress());
                  }}
                >
                  Effacer
                </button>
                <button className="btn" onClick={() => setConfirmReset(false)}>
                  Annuler
                </button>
              </>
            ) : (
              <button className="link-btn" onClick={() => setConfirmReset(true)}>
                Effacer la progression
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
