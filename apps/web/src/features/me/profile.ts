import { create } from 'zustand';

/**
 * « Mon ruban » : le prénom, le numéro et la couleur de ruban de l'enfant.
 * Gardé sur l'appareil seulement. La couleur habille toute l'application (variable CSS --tape).
 */
export interface Profile {
  name: string;
  number: string;
  /** Couleur du ruban (hexadécimal). */
  tape: string;
}

/** Des couleurs claires : le texte écrit dessus est toujours noir caoutchouc. */
export const TAPES: { color: string; label: string }[] = [
  { color: '#FF4014', label: 'Orange' },
  { color: '#FFD400', label: 'Jaune' },
  { color: '#FF85B8', label: 'Rose' },
  { color: '#BDA2FF', label: 'Violet' },
  { color: '#6FDDEB', label: 'Turquoise' },
  { color: '#8EE05A', label: 'Vert' },
];

const KEY = 'hockey-strat:profile:v1';
const DEFAULT: Profile = { name: '', number: '9', tape: TAPES[0]!.color };

export const cleanName = (v: string) => v.replace(/\s+/g, ' ').trimStart().slice(0, 12);
export const cleanNumber = (v: string) => v.replace(/\D/g, '').slice(0, 2);

export function readProfile(): Profile {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Profile> | null;
    if (!raw || typeof raw !== 'object') return DEFAULT;
    return {
      name: typeof raw.name === 'string' ? cleanName(raw.name) : DEFAULT.name,
      number: typeof raw.number === 'string' ? cleanNumber(raw.number) : DEFAULT.number,
      tape: TAPES.some((t) => t.color === raw.tape) ? raw.tape! : DEFAULT.tape,
    };
  } catch {
    return DEFAULT;
  }
}

function applyTape(tape: string) {
  document.documentElement.style.setProperty('--tape', tape);
}

interface ProfileStore extends Profile {
  update(patch: Partial<Profile>): void;
}

export const useProfile = create<ProfileStore>((set, get) => ({
  ...readProfile(),
  update: (patch) => {
    set(patch);
    const { name, number, tape } = get();
    applyTape(tape);
    try {
      localStorage.setItem(KEY, JSON.stringify({ name, number, tape }));
    } catch {
      /* navigation privée : le ruban reste le temps de la visite */
    }
  },
}));

/** À appeler au démarrage, avant le premier affichage. */
export const initProfile = () => applyTape(useProfile.getState().tape);
