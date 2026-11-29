import { describe, expect, it } from 'vitest';
import { createScenario, createStep } from './edit';
import { removeStepAction } from './repair';
import type { Player } from './types';

const a: Player = { id: 'a', team: 'home', role: 'skater', label: '1', pos: { x: 10, y: 10 } };
const b: Player = { id: 'b', team: 'home', role: 'skater', label: '2', pos: { x: 20, y: 10 } };
const c: Player = { id: 'c', team: 'home', role: 'skater', label: '3', pos: { x: 30, y: 10 } };

describe('suppression d’une action d’étape', () => {
  const s = createScenario({
    players: [a, b, c],
    puck: { carrier: 'a' },
    steps: [
      createStep({
        id: 's1',
        puck: { type: 'pass', to: 'b' },
        moves: { a: { path: [{ x: 15, y: 12 }] } },
      }),
      createStep({ id: 's2', puck: { type: 'pass', to: 'c' } }),
      createStep({ id: 's3', moves: { c: { path: [{ x: 40, y: 10 }] } } }),
    ],
  });

  it('supprimer une passe : la passe suivante part du nouveau porteur', () => {
    const { scenario, removed } = removeStepAction(s, 's1', { kind: 'puck' });
    expect(scenario.steps[0]!.puck).toBeUndefined();
    expect(scenario.steps[1]!.puck).toEqual({ type: 'pass', to: 'c' });
    expect(removed).toBe(0);
  });

  it('supprimer une passe retire la passe retour devenue impossible', () => {
    const back = createScenario({
      players: [a, b],
      puck: { carrier: 'a' },
      steps: [
        createStep({ id: 'p1', puck: { type: 'pass', to: 'b' } }),
        createStep({ id: 'p2', puck: { type: 'pass', to: 'a' } }),
      ],
    });
    const { scenario, removed } = removeStepAction(back, 'p1', { kind: 'puck' });
    // « a » a toujours le palet : il ne peut pas se faire une passe à lui-même.
    expect(scenario.steps[1]!.puck).toBeUndefined();
    expect(removed).toBe(1);
  });

  it('supprimer un trajet garde les étapes suivantes cohérentes', () => {
    const { scenario, removed } = removeStepAction(s, 's1', { kind: 'move', playerId: 'a' });
    expect(scenario.steps[0]!.moves.a).toBeUndefined();
    expect(scenario.steps[1]!.puck).toEqual({ type: 'pass', to: 'c' });
    expect(removed).toBe(0);
  });
});
