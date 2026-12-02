import { useState } from 'react';
import { Icon } from '../../shared/ui/Icon';

/**
 * Choix de la vue en lecture (Jouer l'action, Ardoise) : vue de dessus (tactique),
 * 3D derrière le joueur, ou 3D dans ses yeux. Retenu sur l'appareil.
 * Ce module ne charge pas three.js : seule la vue 3D le fait, à la demande.
 */
export type ViewMode = 'top' | 'behind' | 'eyes';
export type View3DMode = Exclude<ViewMode, 'top'>;

const KEY = 'hockey-strat:view-mode:v1';
const MODES: readonly ViewMode[] = ['top', 'behind', 'eyes'];

export function readViewMode(): ViewMode {
  try {
    const v = localStorage.getItem(KEY);
    return MODES.includes(v as ViewMode) ? (v as ViewMode) : 'top';
  } catch {
    return 'top';
  }
}

export function saveViewMode(m: ViewMode) {
  try {
    localStorage.setItem(KEY, m);
  } catch {
    /* navigation privée : le choix reste pour cet écran */
  }
}

export function useViewMode(): [ViewMode, (m: ViewMode) => void] {
  const [mode, setMode] = useState<ViewMode>(readViewMode);
  return [
    mode,
    (m) => {
      setMode(m);
      saveViewMode(m);
    },
  ];
}

const LABELS: Record<ViewMode, string> = {
  top: 'Dessus',
  behind: 'Derrière',
  eyes: 'Mes yeux',
};

/** Sélecteur compact : Dessus · Derrière · Mes yeux. */
export function ViewSwitch({
  mode,
  onChange,
  className = '',
}: {
  mode: ViewMode;
  onChange(m: ViewMode): void;
  className?: string;
}) {
  return (
    <div className={`view-switch ${className}`} role="group" aria-label="Vue">
      {MODES.map((m) => (
        <button
          key={m}
          className={mode === m ? 'on' : ''}
          onClick={() => onChange(m)}
          aria-pressed={mode === m}
          aria-label={
            m === 'top'
              ? 'Vue de dessus'
              : m === 'behind'
                ? 'Vue 3D derrière le joueur'
                : 'Vue 3D dans ses yeux'
          }
        >
          <Icon name={m === 'top' ? 'zoom' : m === 'behind' ? 'me' : 'eye'} size={16} />
          <span>{LABELS[m]}</span>
        </button>
      ))}
    </div>
  );
}
