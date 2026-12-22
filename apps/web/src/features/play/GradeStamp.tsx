import type { ChoiceGrade } from '@hockey-strat/engine';
import { Icon, type IconName } from '../../shared/ui/Icon';
import { GRADE_COLORS, GRADE_LABELS } from './grades';

const ICON: Record<ChoiceGrade, IconName> = { good: 'check', risky: 'wait', bad: 'close' };

/** La note d'un choix : un bout de ruban de couleur, avec un signe et deux mots. */
export function GradeStamp({ grade }: { grade: ChoiceGrade }) {
  return (
    <span
      className="tape grade-stamp"
      style={{
        background: GRADE_COLORS[grade],
        color: grade === 'risky' ? 'var(--rubber)' : undefined,
      }}
    >
      <Icon name={ICON[grade]} size={18} strokeWidth={3.4} />
      {GRADE_LABELS[grade]}
    </span>
  );
}
