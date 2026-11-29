import { useRef } from 'react';
import type { Playback, PlaybackState } from '@hockey-strat/engine';
import { Icon } from '../../shared/ui/Icon';
import { capturePointer } from '../../shared/pointer';

const DEFAULT_SPEEDS = [0.5, 1, 2];

interface Props {
  state: PlaybackState;
  playback: Playback;
  stops: readonly number[];
  speed: number;
  onSpeed(speed: number): void;
  stepByStep: boolean;
  onStepByStep(on: boolean): void;
  onClose?(): void;
  speeds?: number[];
}

/** Barre de lecture : précédent / lecture / suivant, curseur, vitesse, pas à pas. */
export function PlaybackBar({
  state,
  playback,
  stops,
  speed,
  onSpeed,
  stepByStep,
  onStepByStep,
  onClose,
  speeds = DEFAULT_SPEEDS,
}: Props) {
  const scrubRef = useRef<HTMLDivElement>(null);
  const pct = state.duration > 0 ? (state.time / state.duration) * 100 : 0;

  const seekFromEvent = (clientX: number) => {
    const el = scrubRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    playback.seek(((clientX - r.left) / r.width) * state.duration);
  };

  return (
    <div className="playbar">
      {onClose && (
        <button className="icon-btn" onClick={onClose} aria-label="Retour à l’édition">
          <Icon name="close" />
        </button>
      )}
      <button
        className="icon-btn"
        onClick={() => playback.seek(playback.previousStop(state.time - 0.05))}
        aria-label="Étape précédente"
      >
        <Icon name="prev" />
      </button>
      <button
        className="play-btn"
        onClick={() => playback.toggle()}
        aria-label={state.playing ? 'Pause' : 'Lecture'}
      >
        <Icon name={state.playing ? 'pause' : 'play'} />
      </button>
      <button
        className="icon-btn"
        onClick={() => {
          playback.pause();
          playback.seek(playback.nextStop());
        }}
        aria-label="Étape suivante"
      >
        <Icon name="next" />
      </button>
      <div
        className="scrub"
        ref={scrubRef}
        onPointerDown={(e) => {
          capturePointer(e.currentTarget, e.pointerId);
          playback.pause();
          seekFromEvent(e.clientX);
        }}
        onPointerMove={(e) => e.buttons && seekFromEvent(e.clientX)}
      >
        <div className="track" />
        <div className="fill" style={{ width: `${pct}%` }} />
        {stops.slice(0, -1).map((s, i) => (
          <div key={i} className="tick" style={{ left: `${(s / (state.duration || 1)) * 100}%` }} />
        ))}
        <div className="knob" style={{ left: `${pct}%` }} />
      </div>
      <button
        className="icon-btn"
        onClick={() => onSpeed(speeds[(speeds.indexOf(speed) + 1) % speeds.length] ?? 1)}
        aria-label="Vitesse"
      >
        {speed}×
      </button>
      {stops.length > 1 && (
        <button
          className={`icon-btn ${stepByStep ? 'active' : ''}`}
          onClick={() => onStepByStep(!stepByStep)}
          aria-label="Pause à chaque étape"
          title="Pause à chaque étape"
        >
          <Icon name="steps" />
        </button>
      )}
    </div>
  );
}
