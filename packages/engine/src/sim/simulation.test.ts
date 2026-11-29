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

  it('le gardien qui bloque le palet le garde puis relance (pas de but en le poussant)', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { source } = recordMatch({ duration: 120, seed });
      const ev = source.events;
      ev.forEach((e, i) => {
        if (e.type !== 'save') return;
        const next = ev.slice(i + 1).find((x) => x.type !== 'shot');
        if (!next) return;
        // Après un arrêt, l'action suivante est la relance du gardien.
        expect(next).toMatchObject({ type: 'pass', team: e.team });
      });
    }
  });
});
