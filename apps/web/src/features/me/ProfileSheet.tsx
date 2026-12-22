import { Icon } from '../../shared/ui/Icon';
import { Sheet } from '../../shared/ui/Sheet';
import { TAPES, cleanName, cleanNumber, useProfile } from './profile';

/** L'enfant écrit son ruban : prénom, numéro, couleur. */
export function ProfileSheet({ onClose }: { onClose(): void }) {
  const { name, number, tape, update } = useProfile();
  return (
    <Sheet title="Mon ruban" onClose={onClose}>
      <div className="me-preview" aria-hidden>
        <span className="tape me-name">{name || 'Moi'}</span>
        <span className="me-number">{number}</span>
      </div>
      <div className="me-fields">
        <div>
          <label htmlFor="me-name">Prénom</label>
          <input
            id="me-name"
            type="text"
            autoComplete="off"
            value={name}
            onChange={(e) => update({ name: cleanName(e.target.value) })}
          />
        </div>
        <div>
          <label htmlFor="me-number">Numéro</label>
          <input
            id="me-number"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={number}
            onChange={(e) => update({ number: cleanNumber(e.target.value) })}
          />
        </div>
      </div>
      <div className="me-tapes" role="group" aria-label="Couleur du ruban">
        {TAPES.map((t) => (
          <button
            key={t.color}
            style={{ background: t.color }}
            aria-label={t.label}
            aria-pressed={tape === t.color}
            onClick={() => update({ tape: t.color })}
          >
            {tape === t.color && <Icon name="check" size={26} strokeWidth={3.5} />}
          </button>
        ))}
      </div>
      <div className="actions">
        <button className="btn primary" onClick={onClose}>
          C’est moi !
        </button>
      </div>
    </Sheet>
  );
}
