import { describe, expect, it } from 'vitest';
import { layoutChoices } from './ChoiceLayer';

describe('placement des bulles de choix', () => {
  it('écarte les directions trop proches et garde l’ordre', () => {
    const out = layoutChoices([0, 0.1, Math.PI], (60 * Math.PI) / 180);
    expect(out[1]! - out[0]!).toBeGreaterThanOrEqual((60 * Math.PI) / 180 - 1e-6);
    expect(out[2]).toBeCloseTo(Math.PI);
  });

  it('ne touche pas des directions déjà bien séparées', () => {
    expect(layoutChoices([0, Math.PI / 2, Math.PI])).toEqual([0, Math.PI / 2, Math.PI]);
  });
});
