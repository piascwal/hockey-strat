import { useState } from 'react';
import { type PlayTree } from '@hockey-strat/engine';
import { PLAY_GROUPS } from '../../content/play';
import { Icon } from '../../shared/ui/Icon';
import { Vignette } from '../board/Vignette';
import { PlayRunner } from './PlayRunner';
import { followUpFor } from '../../content/play/followUps';

/** La difficulté en palets : 1, 2 ou 3. */
function LevelPucks({ level }: { level: number }) {
  return (
    <span className="level-pucks" role="img" aria-label={`Niveau ${level}`}>
      {[1, 2, 3].map((i) => (
        <span key={i} className={i <= level ? 'on' : ''} />
      ))}
    </span>
  );
}

/** Les actions à jouer, en images ; on en joue une, ou toute une famille à la suite. */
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
        {PLAY_GROUPS.map((g) => (
          <section key={g.id}>
            <div className="group-head">
              <h2>{g.title}</h2>
              {g.trees.length > 1 && (
                <button
                  className="chain-btn"
                  aria-label={`Enchaîner : ${g.title}`}
                  onClick={() => setRun({ trees: g.trees, index: 0, series: true })}
                >
                  <Icon name="play" size={16} /> Tout jouer
                </button>
              )}
            </div>
            <div className="cards scenes">
              {g.trees.map((t) => (
                <button
                  key={t.id}
                  className="scene"
                  onClick={() =>
                    setRun({ trees: ordered, index: ordered.indexOf(t), series: false })
                  }
                >
                  <Vignette tree={t} />
                  <span className="tape scene-title">
                    {t.title}
                    <LevelPucks level={t.level ?? 1} />
                  </span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
