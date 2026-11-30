import { describe, expect, it } from 'vitest';
import { compileScenario, type Scenario } from '@hockey-strat/engine';
import { parseScenario } from '../features/library/schema';
import { EXAMPLES, QUIZZES, QUIZ_PACKS } from './index';
import { questionsOf, scenarioAfterChoice } from '../features/quiz/quizModel';
import { soloRush } from './scenarios/soloRush';
import { realismIssues } from './realism';
import { PREMATCH_SCENARIOS } from './prematch';

/** Contrôle de cohérence de tout le contenu pédagogique. */
/**
 * Moments où une crosse adverse peut toucher NOTRE palet : porté par un des nôtres,
 * ou pendant une de nos passes / un de nos tirs (interception).
 */
function threatsWhileHomeCarries(s: Scenario): { t: number; ids: readonly string[] }[] {
  const tl = compileScenario(s);
  const out: { t: number; ids: readonly string[] }[] = [];
  const team = new Map(s.players.map((p) => [p.id, p.team]));
  for (let t = 0; t <= tl.duration; t += 0.04) {
    const f = tl.frameAt(t);
    const ids = f.threats.filter((id) => team.get(id) === 'away');
    if (ids.length) out.push({ t: Math.round(t * 100) / 100, ids });
  }
  return out;
}

describe('contenu', () => {
  it.each([...EXAMPLES, ...QUIZZES].map((s) => [s.title, s] as const))(
    '%s : compile sans avertissement et valide le schéma',
    (_t, s) => {
      const tl = compileScenario(s);
      expect(tl.warnings).toEqual([]);
      expect(tl.duration).toBeGreaterThan(1);
      expect(parseScenario(JSON.parse(JSON.stringify(s)))).not.toBeNull();
    },
  );

  it('remontée solo : passe du gardien, aucune crosse adverse ne touche le palet, but final', () => {
    const tl = compileScenario(soloRush);
    expect(tl.events[0]).toMatchObject({ type: 'pass', playerId: 'g-home' });
    expect(threatsWhileHomeCarries(soloRush)).toEqual([]);
    const goal = tl.events.find((e) => e.type === 'goal');
    expect(goal?.team).toBe('home');
    expect(goal?.playerId).toBe('me');
    // Deux esquives vers l'extérieur (vers la bande, y croissant) avant de repiquer au centre.
    const ys = tl.steps.map((st) => st.end.positions.me!.y);
    expect(ys[2]!).toBeGreaterThan(ys[1]! + 3);
    expect(ys[4]!).toBeGreaterThan(ys[3]! + 1.5);
    expect(ys[ys.length - 1]!).toBeLessThan(15);
  });

  it.each(EXAMPLES.filter((s) => s.id !== 'ex-defense-between').map((s) => [s.title, s] as const))(
    '%s : la bonne façon de faire ne laisse jamais le palet à portée adverse',
    (_t, s) => {
      expect(threatsWhileHomeCarries(s)).toEqual([]);
    },
  );

  it.each(QUIZZES.map((s) => [s.title, s] as const))(
    '%s : contient une question avec une seule bonne réponse',
    (_t, s) => {
      const defensive = s.tags?.includes('défense');
      const decisions = s.steps.filter((st) => st.decision);
      expect(decisions).toHaveLength(1);
      expect(decisions[0]!.decision!.options.filter((o) => o.correct)).toHaveLength(1);
      if (!defensive) expect(threatsWhileHomeCarries(s)).toEqual([]);
    },
  );

  it.each(QUIZZES.map((s) => [s.title, s] as const))(
    '%s : chaque mauvaise réponse a une suite jouable',
    (_t, s) => {
      for (const q of questionsOf(s)) {
        for (const o of q.decision.options) {
          const tl = compileScenario(scenarioAfterChoice(q, o));
          expect(tl.warnings).toEqual([]);
        }
      }
    },
  );

  it('le quiz FFHG se joue sur le tiers de glace', () => {
    const ffhg = QUIZ_PACKS.find((p) => p.id === 'ffhg')!;
    expect(ffhg.scenarios.length).toBeGreaterThanOrEqual(4);
    for (const s of ffhg.scenarios) expect(s.surface).toBe('ice-third');
  });

  it.each(EXAMPLES.map((s) => [s.title, s] as const))(
    '%s : réaliste (pas de chevauchement, pas de but à travers le gardien)',
    (_t, s) => {
      expect(realismIssues(s)).toEqual([]);
    },
  );

  it.each(QUIZZES.map((s) => [s.title, s] as const))(
    '%s : toutes les suites du quiz sont réalistes',
    (_t, s) => {
      for (const q of questionsOf(s))
        for (const o of q.decision.options)
          expect(realismIssues(scenarioAfterChoice(q, o))).toEqual([]);
    },
  );

  it.each(PREMATCH_SCENARIOS.map((s) => [s.title, s] as const))(
    'avant-match « %s » : cohérent et réaliste',
    (_t, s) => {
      expect(compileScenario(s).warnings).toEqual([]);
      expect(realismIssues(s)).toEqual([]);
      expect(threatsWhileHomeCarries(s)).toEqual([]);
    },
  );
});
