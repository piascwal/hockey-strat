import { describe, expect, it } from 'vitest';
import { pointAtDistance, samplePath, simplify } from './path';

describe('trajectoires', () => {
  it('parcourt une ligne droite à vitesse constante', () => {
    const p = samplePath(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ],
      false,
    );
    expect(p.length).toBeCloseTo(10);
    expect(pointAtDistance(p, 2.5).x).toBeCloseTo(2.5);
  });

  it('la courbe lissée passe par tous les points', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 5, y: 3 },
      { x: 10, y: 0 },
    ];
    const p = samplePath(pts);
    expect(p.points.some((q) => Math.hypot(q.x - 5, q.y - 3) < 1e-6)).toBe(true);
    expect(p.points[p.points.length - 1]).toEqual({ x: 10, y: 0 });
  });

  it('simplifie un tracé au doigt bruité', () => {
    const raw = Array.from({ length: 50 }, (_, i) => ({ x: i * 0.2, y: (i % 2) * 0.02 }));
    expect(simplify(raw, 0.1)).toHaveLength(2);
  });
});
