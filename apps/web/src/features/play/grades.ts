import type { ChoiceGrade } from '@hockey-strat/engine';

export const GRADE_COLORS: Record<ChoiceGrade, string> = {
  good: '#12924F',
  risky: '#F5B300',
  bad: '#C8102E',
};

export const GRADE_LABELS: Record<ChoiceGrade, string> = {
  good: 'Bon choix',
  risky: 'Risqué',
  bad: 'Mauvais choix',
};
