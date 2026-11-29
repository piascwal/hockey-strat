import { describe, expect, it } from 'vitest';
import { clampView, viewOrigin, zoomView } from './viewport';

describe('zoom', () => {
  const base = { x: 0, y: 0, w: 60, h: 30 };

  it('zoomer autour d’un point garde ce point fixe', () => {
    const v = zoomView(base, { x: 45, y: 10 }, 2);
    expect(v.w).toBe(30);
    // Le point (45, 10) est à la même proportion dans la nouvelle vue.
    expect((45 - v.x) / v.w).toBeCloseTo(45 / 60);
    expect((10 - v.y) / v.h).toBeCloseTo(10 / 30);
  });

  it('la vue reste dans le terrain et le zoom est borné', () => {
    expect(clampView({ x: -50, y: -50, w: 10, h: 5 }, base, 6)).toEqual({
      x: 0,
      y: 0,
      w: 10,
      h: 5,
    });
    expect(clampView({ x: 0, y: 0, w: 1, h: 0.5 }, base, 6).w).toBe(10);
    expect(clampView({ x: 0, y: 0, w: 200, h: 100 }, base, 6)).toEqual(base);
  });

  it('calcule le cadrage « meet »', () => {
    const o = viewOrigin({ left: 0, top: 0, width: 600, height: 600 }, base);
    expect(o.scale).toBe(10);
    expect(o.top).toBe(150);
  });
});
