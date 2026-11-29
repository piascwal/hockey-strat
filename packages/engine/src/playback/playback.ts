/**
 * Horloge de lecture indépendante du DOM : on lui fournit le temps courant (ms)
 * à chaque « tick » (requestAnimationFrame côté navigateur, boucle côté serveur/tests).
 */
export interface PlaybackState {
  readonly time: number;
  readonly playing: boolean;
  readonly speed: number;
  /** Lecture pas à pas : pause automatique à chaque arrêt. */
  readonly stepByStep: boolean;
  readonly duration: number;
}

export type PlaybackListener = (state: PlaybackState) => void;

export interface PlaybackOptions {
  duration: number;
  stops?: readonly number[];
  speed?: number;
  stepByStep?: boolean;
  loop?: boolean;
}

export class Playback {
  private time = 0;
  private playing = false;
  private lastTick: number | null = null;
  private duration: number;
  private stops: readonly number[];
  private speed: number;
  private stepByStep: boolean;
  private loop: boolean;
  private listeners = new Set<PlaybackListener>();

  constructor(options: PlaybackOptions) {
    this.duration = options.duration;
    this.stops = [...(options.stops ?? [])].sort((a, b) => a - b);
    this.speed = options.speed ?? 1;
    this.stepByStep = options.stepByStep ?? false;
    this.loop = options.loop ?? false;
  }

  get state(): PlaybackState {
    return {
      time: this.time,
      playing: this.playing,
      speed: this.speed,
      stepByStep: this.stepByStep,
      duration: this.duration,
    };
  }

  subscribe(listener: PlaybackListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Met à jour la source (ex. le scénario a changé) en conservant le temps si possible. */
  setSource(duration: number, stops: readonly number[] = []): void {
    this.duration = duration;
    this.stops = [...stops].sort((a, b) => a - b);
    if (this.time > duration) this.time = duration;
    this.emit();
  }

  play(): void {
    if (this.playing) return;
    if (this.time >= this.duration - 1e-6) this.time = 0;
    this.playing = true;
    this.lastTick = null;
    this.emit();
  }

  pause(): void {
    if (!this.playing) return;
    this.playing = false;
    this.lastTick = null;
    this.emit();
  }

  toggle(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  seek(t: number): void {
    this.time = Math.max(0, Math.min(this.duration, t));
    this.lastTick = null;
    this.emit();
  }

  setSpeed(speed: number): void {
    this.speed = Math.max(0.1, Math.min(16, speed));
    this.emit();
  }

  setStepByStep(on: boolean): void {
    this.stepByStep = on;
    this.emit();
  }

  /** Arrêt suivant (fin d'étape) après le temps courant. */
  nextStop(from = this.time): number {
    return this.stops.find((s) => s > from + 1e-3) ?? this.duration;
  }

  previousStop(from = this.time): number {
    const prev = [...this.stops].reverse().find((s) => s < from - 1e-3);
    return prev ?? 0;
  }

  /** Avance l'horloge ; renvoie le temps courant. */
  tick(nowMs: number): number {
    if (!this.playing) {
      this.lastTick = null;
      return this.time;
    }
    if (this.lastTick === null) {
      this.lastTick = nowMs;
      return this.time;
    }
    const dt = Math.max(0, Math.min(0.1, (nowMs - this.lastTick) / 1000)) * this.speed;
    this.lastTick = nowMs;
    const before = this.time;
    let after = before + dt;

    if (this.stepByStep) {
      const stop = this.stops.find((s) => s > before + 1e-6 && s <= after);
      if (stop !== undefined && stop < this.duration - 1e-6) {
        this.time = stop;
        this.playing = false;
        this.emit();
        return this.time;
      }
    }
    if (after >= this.duration) {
      if (this.loop) after = 0;
      else {
        after = this.duration;
        this.playing = false;
      }
    }
    this.time = after;
    this.emit();
    return this.time;
  }

  private emit(): void {
    const s = this.state;
    for (const l of this.listeners) l(s);
  }
}
