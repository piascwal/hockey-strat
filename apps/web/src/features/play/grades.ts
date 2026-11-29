import type { ChoiceGrade } from '@hockey-strat/engine';

export const GRADE_COLORS: Record<ChoiceGrade, string> = {
  good: '#1fa35b',
  risky: '#ff8a1f',
  bad: '#d63a3a',
};

export const GRADE_LABELS: Record<ChoiceGrade, string> = {
  good: 'Bon choix',
  risky: 'Jouable, mais risqué',
  bad: 'Mauvais choix',
};
