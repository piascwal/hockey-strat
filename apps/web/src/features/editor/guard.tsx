import { create } from 'zustand';
import { useState } from 'react';
import { Sheet } from '../../shared/ui/Sheet';
import { toast } from '../../shared/ui/Toast';
import { useEditor } from './store';

/**
 * Protection contre la perte de travail : avant de remplacer l'ardoise en cours
 * (nouvelle ardoise, ouvrir une stratégie, importer…), on prévient si elle n'est pas enregistrée.
 */
interface GuardState {
  pending: (() => void) | null;
  ask(action: () => void): void;
  close(): void;
}

const useGuard = create<GuardState>((set) => ({
  pending: null,
  ask: (action) => set({ pending: action }),
  close: () => set({ pending: null }),
}));

/** Exécute l'action tout de suite si rien n'est perdu, sinon demande confirmation. */
export function confirmDiscard(action: () => void): void {
  const { dirty, doc } = useEditor.getState();
  const meaningful = doc.steps.length > 0 || doc.drawings.length > 0;
  if (!dirty || !meaningful) action();
  else useGuard.getState().ask(action);
}

export function DiscardGuardHost() {
  const { pending, close } = useGuard();
  const { doc, savedId, save } = useEditor();
  const [naming, setNaming] = useState(false);
  const [title, setTitle] = useState('');
  if (!pending) return null;
  const proceed = () => {
    close();
    setNaming(false);
    pending();
  };
  if (naming) {
    return (
      <Sheet title="Enregistrer l’ardoise" onClose={() => setNaming(false)}>
        <input
          type="text"
          autoFocus
          value={title}
          placeholder="Nom de la stratégie"
          onChange={(e) => setTitle(e.target.value)}
        />
        <div className="actions">
          <button className="btn" onClick={() => setNaming(false)}>
            Annuler
          </button>
          <button
            className="btn primary"
            disabled={!title.trim()}
            onClick={() => {
              save(title);
              toast('Enregistré dans « Mes stratégies »');
              proceed();
            }}
          >
            Enregistrer
          </button>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet title="Ardoise non enregistrée" onClose={close}>
      <p style={{ margin: '0 0 8px' }}>
        Attention : « {doc.title} » contient des modifications non enregistrées. Si tu continues,
        elles seront perdues.
      </p>
      <div className="actions" style={{ flexWrap: 'wrap' }}>
        <button className="btn" onClick={close}>
          Annuler
        </button>
        <button className="btn danger" onClick={proceed}>
          Continuer sans enregistrer
        </button>
        <button
          className="btn primary"
          onClick={() => {
            if (savedId) {
              save();
              toast('Enregistré');
              proceed();
            } else {
              setTitle(doc.title === 'Mon ardoise' ? '' : doc.title);
              setNaming(true);
            }
          }}
        >
          Enregistrer
        </button>
      </div>
    </Sheet>
  );
}
