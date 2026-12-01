import { describe, expect, it } from 'vitest';
import { layoutBubbles, layoutChoices, type Box } from './ChoiceLayer';

describe('placement des bulles de choix', () => {
  it('écarte les directions trop proches et garde l’ordre', () => {
    const out = layoutChoices([0, 0.1, Math.PI], (60 * Math.PI) / 180);
    expect(out[1]! - out[0]!).toBeGreaterThanOrEqual((60 * Math.PI) / 180 - 1e-6);
    expect(out[2]).toBeCloseTo(Math.PI);
  });

  it('dans un coin, 4 bulles ne se chevauchent pas et restent visibles', () => {
    const bounds = { x: 0, y: 0, w: 30, h: 50 };
    const widths = [8, 9, 7, 10];
    const height = 4;
    const r = 1.2;
    const centers = layoutBubbles({
      from: { x: 27, y: 46 }, // tout près du coin
      angles: [-2.5, -2, -1.5, -1],
      widths,
      height,
      radius: r,
      distance: 5,
      bounds,
      obstacles: [{ c: { x: 27, y: 46 }, r: 1.5 }],
      padding: 0.3,
    });
    const boxes: Box[] = centers.map((c, i) => ({
      x: c.x - widths[i]! / 2,
      y: c.y - r,
      w: widths[i]!,
      h: height,
    }));
    for (const b of boxes) {
      expect(b.x).toBeGreaterThanOrEqual(-1e-6);
      expect(b.y).toBeGreaterThanOrEqual(-1e-6);
      expect(b.x + b.w).toBeLessThanOrEqual(30 + 1e-6);
      expect(b.y + b.h).toBeLessThanOrEqual(50 + 1e-6);
    }
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const overlap =
          Math.min(a.x + a.w, b.x + b.w) > Math.max(a.x, b.x) &&
          Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y);
        expect(overlap).toBe(false);
      }
  });
});
