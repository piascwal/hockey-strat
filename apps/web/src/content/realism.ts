import { compileScenario, distance, type Scenario } from '@hockey-strat/engine';

/**
 * Contrôles de réalisme visuel d'un scénario (utilisés par les tests du contenu) :
 * - deux joueurs ne se traversent pas ;
 * - un tir qui marque ne passe pas à travers le gardien.
 */
export function realismIssues(
  s: Scenario,
  opts: { minGap?: number; goalieGap?: number } = {},
): string[] {
  const minGap = opts.minGap ?? 0.9;
  const goalieGap = opts.goalieGap ?? 0.9;
  const tl = compileScenario(s);
  const goals = tl.events.filter((e) => e.type === 'goal');
  const goalies = s.players.filter((p) => p.role === 'goalie');
  const ids = s.players.map((p) => p.id);
  const issues = new Set<string>();
  for (let t = 0; t <= tl.duration; t += 0.03) {
    const f = tl.frameAt(t);
    const title = s.steps[f.stepIndex]?.title ?? '';
    const scoring =
      f.puck?.state === 'shot' &&
      goals.some((g) => tl.stepIndexAt(g.t - 1e-3) === f.stepIndex && g.t >= t - 1e-6);
    if (scoring) {
      for (const g of goalies) {
        if (distance(f.players[g.id]!.pos, f.puck!.pos) < goalieGap)
          issues.add(`tir à travers le gardien ${g.id} (« ${title} »)`);
      }
    }
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        if (distance(f.players[ids[i]!]!.pos, f.players[ids[j]!]!.pos) < minGap) {
          issues.add(`${ids[i]} et ${ids[j]} se chevauchent (« ${title} »)`);
        }
      }
    }
  }
  return [...issues];
}
