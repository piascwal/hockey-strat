import type { TimelineEvent } from '@hockey-strat/engine';

/** Grand « BUT ! » animé quand le palet entre dans la cage. */
export function GoalBurst({ events, time }: { events: readonly TimelineEvent[]; time: number }) {
  const goal = events.find((e) => e.type === 'goal' && time >= e.t && time < e.t + 1.8);
  if (!goal) return null;
  return (
    <div className={`goal-burst ${goal.team === 'home' ? '' : 'against'}`} key={goal.t}>
      <span className="tape">{goal.team === 'home' ? 'BUT !' : 'But adverse'}</span>
    </div>
  );
}
