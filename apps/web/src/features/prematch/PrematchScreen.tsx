import { useEffect, useMemo, useState } from 'react';
import { compileScenario } from '@hockey-strat/engine';
import { PREMATCH, type PrematchRule } from '../../content/prematch';
import { Board } from '../board/Board';
import { FrameLayer } from '../board/FrameLayer';
import { DrawingLayer } from '../editor/overlays/DrawingLayer';
import { usePlayback } from '../playback/usePlayback';
import { GoalBurst } from '../playback/GoalBurst';
import { Icon } from '../../shared/ui/Icon';

/**
 * Fiche d'avant-match : les consignes à se répéter avant chaque match, par niveau,
 * une par une, avec une petite animation qui tourne en boucle.
 */
export function PrematchScreen({ onBack }: { onBack(): void }) {
  const [levelIdx, setLevelIdx] = useState(0);
  const [ruleIdx, setRuleIdx] = useState(0);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const level = PREMATCH[levelIdx]!;
  const rule = level.rules[ruleIdx];
  const done = ruleIdx >= level.rules.length;

  const goLevel = (i: number) => {
    setLevelIdx(i);
    setRuleIdx(0);
  };
  const next = () => {
    if (rule) setChecked((c) => new Set(c).add(`${level.level}-${rule.id}`));
    setRuleIdx((i) => i + 1);
  };

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title">Avant le match</div>
      </div>
      <div className="level-tabs">
        {PREMATCH.map((l, i) => (
          <button
            key={l.level}
            className={`level-tab ${i === levelIdx ? 'on' : ''}`}
            onClick={() => goLevel(i)}
          >
            <span className="lvl">Niveau {l.level}</span>
            <span className="lvl-title">{l.title}</span>
          </button>
        ))}
      </div>

      {rule && !done ? (
        <RuleCard key={`${level.level}-${rule.id}`} rule={rule} />
      ) : (
        <div className="page prematch-recap">
          <h2>
            Niveau {level.level} · {level.title}
          </h2>
          <p className="pack-desc">{level.subtitle} Avant d’entrer sur la glace, je me répète :</p>
          <ul className="checklist">
            {level.rules.map((r) => {
              const key = `${level.level}-${r.id}`;
              const on = checked.has(key);
              return (
                <li key={r.id}>
                  <button
                    className={on ? 'on' : ''}
                    onClick={() =>
                      setChecked((c) => {
                        const n = new Set(c);
                        if (on) n.delete(key);
                        else n.add(key);
                        return n;
                      })
                    }
                  >
                    <Icon name={on ? 'ok' : r.icon} size={26} />
                    <span>{r.title}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {level.rules.every((r) => checked.has(`${level.level}-${r.id}`)) && (
            <div className="ready">Prêt pour le match !</div>
          )}
          <div className="play-actions">
            <button className="btn" onClick={() => setRuleIdx(0)}>
              <Icon name="play" size={18} /> Revoir les animations
            </button>
            {levelIdx + 1 < PREMATCH.length && (
              <button className="btn primary" onClick={() => goLevel(levelIdx + 1)}>
                Niveau {PREMATCH[levelIdx + 1]!.level} <Icon name="next" size={18} />
              </button>
            )}
          </div>
        </div>
      )}

      {rule && !done && (
        <div className="prematch-nav">
          <button
            className="icon-btn"
            disabled={ruleIdx === 0}
            onClick={() => setRuleIdx((i) => i - 1)}
            aria-label="Précédent"
          >
            <Icon name="back" />
          </button>
          <div className="progress-dots">
            {level.rules.map((r, i) => (
              <span key={r.id} className={i < ruleIdx ? 'done' : i === ruleIdx ? 'cur' : ''} />
            ))}
          </div>
          <button className="btn primary" onClick={next}>
            {ruleIdx + 1 < level.rules.length ? 'Suivant' : 'Récap'} <Icon name="next" size={18} />
          </button>
        </div>
      )}
    </div>
  );
}

function RuleCard({ rule }: { rule: PrematchRule }) {
  const timeline = useMemo(() => compileScenario(rule.scenario), [rule]);
  const { state, playback } = usePlayback(timeline, { loop: true });
  useEffect(() => playback.play(), [playback]);
  const frame = timeline.frameAt(state.time);
  const step = frame.stepIndex >= 0 ? rule.scenario.steps[frame.stepIndex] : undefined;
  return (
    <div className="rule-card">
      <div className="rule-text">
        <div className="rule-title with-icon">
          <Icon name={rule.icon} size={30} />
          {rule.title}
        </div>
        <div className="rule-detail">{rule.detail}</div>
      </div>
      <div className="board-wrap">
        {step?.title && (
          <div className="caption" style={{ pointerEvents: 'none' }}>
            <div className="cap-title">{step.title}</div>
          </div>
        )}
        <Board surface={timeline.surface} onTap={() => playback.toggle()}>
          <DrawingLayer drawings={rule.scenario.drawings} stepId={step?.id ?? null} />
          <FrameLayer roster={timeline.roster} frame={frame} reach="opponents" />
        </Board>
        <GoalBurst events={timeline.events} time={state.time} />
      </div>
    </div>
  );
}
