import { useEffect, useMemo, useState } from 'react';
import { Playback, type FrameSource, type PlaybackState } from '@hockey-strat/engine';

export interface PlaybackApi {
  state: PlaybackState;
  playback: Playback;
}

/**
 * Relie l'horloge du moteur à requestAnimationFrame.
 * La source peut changer (édition) : la durée est mise à jour sans perdre la position.
 */
export function usePlayback(
  source: FrameSource,
  opts: { speed?: number; stepByStep?: boolean; loop?: boolean } = {},
): PlaybackApi {
  const playback = useMemo(
    () =>
      new Playback({
        duration: source.duration,
        stops: source.stops,
        speed: opts.speed,
        stepByStep: opts.stepByStep,
        loop: opts.loop,
      }),
    // Instance unique pour la durée de vie du composant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [state, setState] = useState(playback.state);

  useEffect(() => playback.subscribe(setState), [playback]);
  useEffect(() => playback.setSource(source.duration, source.stops), [playback, source]);
  useEffect(() => {
    if (opts.speed !== undefined) playback.setSpeed(opts.speed);
  }, [playback, opts.speed]);
  useEffect(() => {
    if (opts.stepByStep !== undefined) playback.setStepByStep(opts.stepByStep);
  }, [playback, opts.stepByStep]);

  useEffect(() => {
    if (!state.playing) return;
    let raf = 0;
    const loop = (now: number) => {
      playback.tick(now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playback, state.playing]);

  return { state, playback };
}
