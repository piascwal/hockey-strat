import { EXAMPLES, SOURCES, TIPS } from '../../content';
import { Icon } from '../../shared/ui/Icon';
import { useEditor } from '../editor/store';
import { confirmDiscard } from '../editor/guard';

/** Repères pédagogiques pour l'enfant et le coach. */
export function LearnScreen({ onBack, onOpen }: { onBack(): void; onOpen(): void }) {
  const load = useEditor((s) => s.load);
  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title">Conseils du coach</div>
      </div>
      <div className="page tips">
        <div className="cards" style={{ marginTop: 8 }}>
          {TIPS.map((tip) => {
            const ex = tip.scenarioId ? EXAMPLES.find((e) => e.id === tip.scenarioId) : undefined;
            return (
              <div className="card" key={tip.title}>
                <div className="card-title with-icon">
                  <Icon name={tip.icon} /> {tip.title}
                </div>
                <p className="tip-kid">{tip.kid}</p>
                {ex && (
                  <div className="card-actions">
                    <button
                      className="btn primary"
                      onClick={() => {
                        confirmDiscard(() => {
                          load(ex, { mode: 'play' });
                          onOpen();
                        });
                      }}
                    >
                      <Icon name="play" size={18} /> Voir
                    </button>
                  </div>
                )}
                <details className="coach-only">
                  <summary>Pour le coach</summary>
                  <ul>
                    {tip.coach.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </details>
              </div>
            );
          })}
        </div>
        <details className="coach-only sources">
          <summary>Sources</summary>
          <ul>
            {SOURCES.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </div>
  );
}
