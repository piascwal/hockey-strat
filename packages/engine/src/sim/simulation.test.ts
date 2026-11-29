import { describe, expect, it } from 'vitest';
import { recordMatch } from './simulation';

describe('MatchSimulation', () => {
  it('est déterministe pour une même graine et produit des images', () => {
    const a = recordMatch({ duration: 20, seed: 7 });
    const b = recordMatch({ duration: 20, seed: 7 });
    expect(a.score).toEqual(b.score);
    expect(a.source.duration).toBeGreaterThan(19);
    const f = a.source.frameAt(10);
    expect(Object.keys(f.players)).toHaveLength(8);
    expect(f.puck).not.toBeNull();
  });
});
