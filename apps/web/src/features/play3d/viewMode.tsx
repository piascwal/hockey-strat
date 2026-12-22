import { useEffect, useRef, useState, type ReactNode } from 'react';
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

/**
 * La vue de dessus et la 3D, prêtes toutes les deux : on passe de l'une à l'autre en pleine action
 * sans rien relancer. La 3D n'est créée qu'à sa première ouverture, puis elle reste en place.
 */
export function LiveViews({
  mode,
  top,
  three,
}: {
  mode: ViewMode;
  top: ReactNode;
  three(mode: View3DMode, active: boolean): ReactNode;
}) {
  const last = useRef<View3DMode | null>(null);
  if (mode !== 'top') last.current = mode;
  // Le code de la 3D arrive en avance : la première ouverture n'attend pas le réseau.
  useEffect(() => void import('./View3D').catch(() => null), []);
  return (
    <div className="live-views">
      {mode === 'top' && top}
      {last.current && (
        <div className={`board-3d ${mode === 'top' ? 'asleep' : ''}`}>
          {three(last.current, mode !== 'top')}
        </div>
      )}
    </div>
  );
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
