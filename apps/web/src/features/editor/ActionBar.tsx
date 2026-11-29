import {
  CARRY_STYLE_LABELS,
  setMove,
  type CarryStyle,
  type PuckAction,
  type Scenario,
  type ScenarioTimeline,
} from '@hockey-strat/engine';
import { Icon, type IconName } from '../../shared/ui/Icon';
import { deleteAction } from './menus';
import { applyShot, toggleProtect } from './puckActions';
import { useEditor, type Selection } from './store';

const STYLES: { style: CarryStyle; icon: IconName }[] = [
  { style: 'small', icon: 'wave-small' },
  { style: 'wide', icon: 'wave-wide' },
  { style: 'carry', icon: 'carry' },
  { style: 'protect', icon: 'shield' },
];

function puckActionLabel(a: PuckAction, doc: Scenario): string {
  const name = (id: string) => doc.players.find((p) => p.id === id)?.label ?? '?';
  switch (a.type) {
    case 'pass':
      return `Passe vers ${name(a.to)}`;
    case 'shot':
      return 'Tir';
    case 'take':
      return `${name(a.by)} prend le palet`;
    case 'loose':
      return 'Palet envoyé';
  }
}

/**
 * Barre contextuelle de l'élément touché dans l'étape : réglages rapides et suppression.
 * Supprimer une action adapte automatiquement les étapes suivantes.
 */
export function ActionBar({
  selection,
  timeline,
  stepIndex,
}: {
  selection: Selection;
  timeline: ScenarioTimeline;
  stepIndex: number;
}) {
  const { doc, apply, select, setPrefs } = useEditor();
  const step = doc.steps[stepIndex];
  if (!step) return null;
  const startCarrier = timeline.stateBeforeStep(stepIndex).carrier;
  const close = (
    <button className="chip-btn" onClick={() => select(null)} aria-label="Fermer">
      <Icon name="close" size={20} />
    </button>
  );

  if (selection.kind === 'puck') {
    if (!step.puck) return null;
    return (
      <div className="floating bottom-left action-bar">
        <span className="bar-label">
          <Icon name={step.puck.type === 'shot' ? 'shot' : 'pass'} size={20} />
          {puckActionLabel(step.puck, doc)}
        </span>
        <button className="chip-btn danger" onClick={() => deleteAction(step.id, { kind: 'puck' })}>
          <Icon name="trash" size={20} /> Supprimer
        </button>
        {close}
      </div>
    );
  }

  const player = doc.players.find((p) => p.id === selection.id);
  if (!player) return null;
  const move = step.moves[player.id];
  const a = step.puck;
  const involved =
    a &&
    ((a.type === 'pass' && (a.to === player.id || startCarrier === player.id)) ||
      (a.type === 'shot' && startCarrier === player.id) ||
      (a.type === 'take' && a.by === player.id) ||
      (a.type === 'loose' && (a.pickup === player.id || startCarrier === player.id)));
  const isCarrier = startCarrier === player.id;

  return (
    <div className="floating bottom-left action-bar">
      <span className="bar-label">{player.label}</span>
      {move &&
        isCarrier &&
        STYLES.map(({ style, icon }) => (
          <button
            key={style}
            className={`chip-btn ${(move.style ?? 'small') === style ? 'active' : ''}`}
            onClick={() => {
              apply((s) => setMove(s, step.id, player.id, { ...move, style }));
              setPrefs({ carryStyle: style });
            }}
            aria-label={CARRY_STYLE_LABELS[style]}
            title={CARRY_STYLE_LABELS[style]}
          >
            <Icon name={icon} size={22} />
          </button>
        ))}
      {isCarrier && !move && (
        <button
          className="chip-btn"
          onClick={() => apply((s) => toggleProtect(s, stepIndex, player.id, 'small'))}
          title="Protéger le palet"
          aria-label="Protéger le palet"
        >
          <Icon name="shield" size={22} />
        </button>
      )}
      {isCarrier && !a && (
        <button
          className="chip-btn"
          onClick={() => apply((s) => applyShot(s, timeline, stepIndex, player.id))}
          aria-label="Tirer au but"
        >
          <Icon name="shot" size={22} /> Tir
        </button>
      )}
      {move && (
        <button
          className="chip-btn danger"
          onClick={() => deleteAction(step.id, { kind: 'move', playerId: player.id })}
          title="Supprimer le trajet"
        >
          <Icon name="trash" size={20} /> Trajet
        </button>
      )}
      {involved && a && (
        <button
          className="chip-btn danger"
          onClick={() => deleteAction(step.id, { kind: 'puck' })}
          title="Supprimer l’action du palet"
        >
          <Icon name="trash" size={20} />{' '}
          {a.type === 'shot' ? 'Tir' : a.type === 'pass' ? 'Passe' : 'Palet'}
        </button>
      )}
      {!move && !involved && !isCarrier && (
        <span className="bar-hint">Glisse-le pour tracer son trajet</span>
      )}
      {close}
    </div>
  );
}
