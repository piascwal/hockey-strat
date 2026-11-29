import { describe, expect, it } from 'vitest';
import { Playback } from './playback';

describe('Playback', () => {
  it('avance selon la vitesse et s’arrête à la fin', () => {
    const pb = new Playback({ duration: 2, speed: 2 });
    pb.play();
    pb.tick(0);
    pb.tick(100);
    expect(pb.state.time).toBeCloseTo(0.2);
    for (let t = 200; t < 3000; t += 50) pb.tick(t);
    expect(pb.state.time).toBe(2);
    expect(pb.state.playing).toBe(false);
  });

  it('en pas à pas, fait une pause à chaque fin d’étape', () => {
    const pb = new Playback({ duration: 3, stops: [1, 2, 3], stepByStep: true });
    pb.play();
    for (let t = 0; t < 2000; t += 50) pb.tick(t);
    expect(pb.state.time).toBe(1);
    expect(pb.state.playing).toBe(false);
    expect(pb.nextStop()).toBe(2);
  });
});
