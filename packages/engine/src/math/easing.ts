export type EasingName = 'linear' | 'inOut' | 'out';

export const easings: Record<EasingName, (t: number) => number> = {
  linear: (t) => t,
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  out: (t) => 1 - (1 - t) ** 2,
};

/** Accélération douce au départ et à l'arrivée, avec une vitesse quasi constante au milieu. */
export const smoothRamp = (t: number, ramp = 0.15): number => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  // Profil trapézoïdal de vitesse : intégrale normalisée.
  const r = Math.min(ramp, 0.5);
  const vmax = 1 / (1 - r);
  if (t < r) return (vmax * t * t) / (2 * r);
  if (t > 1 - r) {
    const u = 1 - t;
    return 1 - (vmax * u * u) / (2 * r);
  }
  return vmax * (t - r / 2);
};

/**
 * Progression le long d'un trajet avec accélération / freinage optionnels :
 * pas de freinage si le joueur enchaîne sur l'étape suivante, pas d'accélération
 * s'il arrivait déjà lancé de l'étape précédente.
 */
export const rampProgress = (t: number, rampIn: boolean, rampOut: boolean, ramp = 0.15): number => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const ri = rampIn ? ramp : 0;
  const ro = rampOut ? ramp : 0;
  const vmax = 1 / (1 - ri / 2 - ro / 2);
  if (t < ri) return (vmax * t * t) / (2 * ri);
  if (t > 1 - ro) {
    const u = 1 - t;
    return 1 - (vmax * u * u) / (2 * ro);
  }
  return vmax * (t - ri / 2);
};
