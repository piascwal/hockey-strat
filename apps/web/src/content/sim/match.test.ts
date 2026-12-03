import { describe, expect, it } from 'vitest';
import {
  compileScenario,
  createRng,
  playTurn,
  startFlow,
  validateFlow,
  type FlowLevel,
  type FlowState,
} from '@hockey-strat/engine';
import { OUTCOMES, SIM_RULES, SIM_SITUATIONS } from './match';
import { buildTurn } from './turn';

type Policy = 'good' | 'bad' | 'random';

function playMatch(seed: number, policy: Policy, level: FlowLevel) {
  const rng = createRng(seed);
  let state: FlowState = startFlow(SIM_RULES, rng);
  while (!state.over) {
    const sit = SIM_RULES.situations[state.situation]!;
    const pool =
      policy === 'random'
        ? sit.choices
        : sit.choices.filter((c) => c.grade === policy).length
          ? sit.choices.filter((c) => c.grade === policy)
          : sit.choices;
    const choice = pool[Math.floor(rng() * pool.length)]!;
    state = playTurn(SIM_RULES, state, choice.id, level, rng).state;
  }
  return state;
}

describe('Simulation : règles du match', () => {
  it('tables complètes', () => {
    expect(validateFlow(SIM_RULES)).toEqual([]);
    for (const s of Object.values(SIM_RULES.situations)) {
      const view = SIM_SITUATIONS[s.id]!;
      expect(view.choices.map((c) => c.id).sort()).toEqual(s.choices.map((c) => c.id).sort());
      for (const c of s.choices) {
        expect(view.choices.find((v) => v.id === c.id)!.grade).toBe(c.grade);
        for (const res of Object.values(c.results))
          for (const x of res) expect(OUTCOMES[x.outcome], x.outcome).toBeDefined();
      }
    }
  });

  it('10 000 matchs : tout se termine, chaque situation sert, les bons choix paient', () => {
    const seen = new Set<string>();
    const goals: Record<Policy, number> = { good: 0, bad: 0, random: 0 };
    const against: Record<Policy, number> = { good: 0, bad: 0, random: 0 };
    const N = 10_000;
    for (let i = 0; i < N; i++) {
      const policy: Policy = (['good', 'bad', 'random'] as const)[i % 3]!;
      const level = ((i % 9) % 3) + 1;
      const s = playMatch(i + 1, policy, level as FlowLevel);
      expect(s.history.length).toBe(SIM_RULES.turns);
      s.history.forEach((t) => seen.add(t.situation));
      goals[policy] += s.us;
      against[policy] += s.them;
    }
    expect([...seen].sort()).toEqual(Object.keys(SIM_RULES.situations).sort());
    const per = (n: number) => n / (N / 3);
    // Les bons choix marquent nettement plus et encaissent moins que les mauvais.
    expect(per(goals.good)).toBeGreaterThan(2 * per(goals.bad));
    expect(per(against.good)).toBeLessThan(per(against.bad));
    // Un match de 10 décisions reste un match de hockey, pas un festival de buts.
    expect(per(goals.good)).toBeGreaterThan(1);
    expect(per(goals.good)).toBeLessThan(5);
  });
});

describe('Simulation : animations', () => {
  it('chaque issue s’anime sans avertissement, depuis un engagement', () => {
    for (const s of Object.values(SIM_RULES.situations))
      for (const c of s.choices)
        for (const [reaction, res] of Object.entries(c.results))
          for (const x of res) {
            const t = buildTurn(s.id, {}, { choice: c.id, reaction, outcome: x.outcome });
            const tl = compileScenario(t.scenario);
            expect(tl.warnings, `${s.id}/${c.id}/${reaction}/${x.outcome}`).toEqual([]);
          }
  });

  it('des matchs entiers s’enchaînent : le bon porteur à chaque choix', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const rng = createRng(seed);
      let state = startFlow(SIM_RULES, rng);
      let from: ReturnType<ReturnType<typeof compileScenario>['frameAt']> | undefined;
      let i = 0;
      while (!state.over) {
        const sit = SIM_SITUATIONS[state.situation]!;
        const flowSit = SIM_RULES.situations[state.situation]!;
        const choice = flowSit.choices[Math.floor(rng() * flowSit.choices.length)]!;
        const lead = compileScenario(buildTurn(sit.id, { from }, undefined, i).scenario);
        const atChoice = lead.frameAt(lead.duration);
        if (sit.carrier)
          expect(atChoice.puck?.carrierId, `${seed}:${i}:${sit.id}`).toBe(sit.carrier);
        const res = playTurn(SIM_RULES, state, choice.id, 2, rng);
        const full = compileScenario(buildTurn(sit.id, { from }, { ...res.turn }, i).scenario);
        expect(full.warnings, `${seed}:${i}`).toEqual([]);
        from = res.turn.faceoff ? undefined : full.frameAt(full.duration);
        state = res.state;
        i++;
      }
    }
  });
});
