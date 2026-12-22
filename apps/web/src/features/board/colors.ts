import type { TeamSide } from '@hockey-strat/engine';

export const TEAM_COLORS: Record<TeamSide, { fill: string; dark: string; light: string }> = {
  home: { fill: '#101C47', dark: '#050A1F', light: 'rgba(16,28,71,0.16)' },
  away: { fill: '#C8102E', dark: '#7D0A1D', light: 'rgba(200,16,46,0.18)' },
};

/** Repère « Moi » de la 3D ; en 2D, il prend la couleur du ruban de l'enfant (--tape). */
export const FOCUS_COLOR = '#FF4014';
export const STICK_COLOR = '#8A5A2B';
export const PEN_COLORS = ['#0B1027', '#C8102E', '#101C47', '#12924F', '#F07A13', '#8B3FD9'];
