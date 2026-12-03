import { useState } from 'react';
import { type PlayTree } from '@hockey-strat/engine';
import { PLAY_GROUPS, PLAY_TREES } from '../../content/play';
import { Icon } from '../../shared/ui/Icon';
import { PlayRunner } from './PlayRunner';
import { followUpFor } from '../../content/play/followUps';

/** Liste des actions à jouer, par situation ; on peut en jouer une ou les enchaîner. */
export function PlayScreen({ onBack }: { onBack(): void }) {
  // `series` : enchaînement demandé (on affiche « 3/17 ») ; sinon, après une action seule,
  // « Action suivante » propose naturellement la suivante de la liste.
  // `chain` : les suites enchaînées depuis l'action de la liste (palet perdu → repli…).
  const [run, setRun] = useState<{
    trees: PlayTree[];
    index: number;
    series: boolean;
    chain?: PlayTree[];
  } | null>(null);
  const ordered = PLAY_GROUPS.flatMap((g) => g.trees);

  if (run) {
    const chain = run.chain ?? [];
    const tree = chain[chain.length - 1] ?? run.trees[run.index]!;
    return (
      <PlayRunner
        key={`${tree.id}-${run.index}-${chain.length}`}
        tree={tree}
        chainLength={chain.length}
        followUp={(ending) => {
          const f = followUpFor(tree, ending);
          return f && { ...f, go: () => setRun({ ...run, chain: [...chain, f.tree] }) };
        }}
        onExit={() => setRun(null)}
        queue={
          run.index + 1 < run.trees.length
            ? {
                index: run.index,
                total: run.trees.length,
                showCount: run.series,
                nextTitle: run.trees[run.index + 1]!.title,
                onNext: () => setRun({ ...run, index: run.index + 1, chain: [] }),
              }
            : undefined
        }
      />
    );
  }

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title">Jouer l’action</div>
      </div>
      <div className="page">
        <button
          className="btn primary pack-run"
          style={{ marginTop: 8 }}
          onClick={() => setRun({ trees: ordered, index: 0, series: true })}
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
                <button
                  className="btn"
                  onClick={() => setRun({ trees: g.trees, index: 0, series: true })}
                >
                  <Icon name="play" size={18} /> Enchaîner
                </button>
              )}
            </div>
            <div className="cards">
              {g.trees.map((t) => (
                <button
                  key={t.id}
                  className="card"
                  onClick={() =>
                    setRun({ trees: ordered, index: ordered.indexOf(t), series: false })
                  }
                >
                  <div className="card-title with-icon">
                    <Icon name="play" /> {t.title}
                  </div>
                  {t.description && <div className="card-desc">{t.description}</div>}
                  <div className="tags">
                    <span className={`tag level level-${t.level ?? 1}`}>Niveau {t.level ?? 1}</span>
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
