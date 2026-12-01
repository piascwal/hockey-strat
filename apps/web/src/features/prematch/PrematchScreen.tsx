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
 * Avant le match : on lit vite les consignes, niveau par niveau (juste les titres, en gros).
 * Toucher une consigne montre l'animation et une phrase d'explication.
 */
export function PrematchScreen({ onBack }: { onBack(): void }) {
  const [levelIdx, setLevelIdx] = useState(0);
  const [open, setOpen] = useState<PrematchRule | null>(null);
  const level = PREMATCH[levelIdx]!;
  const last = levelIdx + 1 >= PREMATCH.length;

  if (open) return <RuleDetail rule={open} onBack={() => setOpen(null)} />;

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title">Avant le match</div>
        <div className="progress-dots" style={{ margin: '0 10px' }}>
          {PREMATCH.map((l, i) => (
            <span key={l.level} className={i < levelIdx ? 'done' : i === levelIdx ? 'cur' : ''} />
          ))}
        </div>
      </div>
      <div className="page prematch-level">
        <div className="level-head">
          <span className="level-num">Niveau {level.level}</span>
          <span className="level-name">{level.title}</span>
        </div>
        <ul className="rule-list">
          {level.rules.map((r) => (
            <li key={r.id}>
              <button onClick={() => setOpen(r)}>
                <Icon name={r.icon} size={34} />
                <span>{r.title}</span>
                <Icon name="play" size={20} />
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="prematch-nav">
        <button
          className="icon-btn"
          disabled={levelIdx === 0}
          onClick={() => setLevelIdx(levelIdx - 1)}
          aria-label="Niveau précédent"
        >
          <Icon name="back" />
        </button>
        <div style={{ flex: 1 }} />
        {last ? (
          <button className="btn primary big" onClick={onBack}>
            Prêt pour le match ! <Icon name="check" size={20} />
          </button>
        ) : (
          <button className="btn primary big" onClick={() => setLevelIdx(levelIdx + 1)}>
            Niveau {PREMATCH[levelIdx + 1]!.level} <Icon name="next" size={20} />
          </button>
        )}
      </div>
    </div>
  );
}

/** Une consigne : l'animation d'abord, une phrase, et plus d'explications si on veut. */
function RuleDetail({ rule, onBack }: { rule: PrematchRule; onBack(): void }) {
  const timeline = useMemo(() => compileScenario(rule.scenario), [rule]);
  const { state, playback } = usePlayback(timeline, { loop: true });
  const [more, setMore] = useState(false);
  useEffect(() => playback.play(), [playback]);
  const frame = timeline.frameAt(state.time);
  const step = frame.stepIndex >= 0 ? rule.scenario.steps[frame.stepIndex] : undefined;
  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Retour aux consignes">
          <Icon name="back" />
        </button>
        <div className="title with-icon">
          <Icon name={rule.icon} size={22} /> {rule.title}
        </div>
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
      <div className="rule-foot">
        <div className="rule-detail">{rule.detail}</div>
        {rule.more &&
          (more ? (
            <div className="rule-more">{rule.more}</div>
          ) : (
            <button className="link-btn" onClick={() => setMore(true)}>
              Plus d’explications
            </button>
          ))}
      </div>
    </div>
  );
}
