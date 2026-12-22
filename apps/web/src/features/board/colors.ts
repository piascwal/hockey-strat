import type { TeamSide } from '@hockey-strat/engine';

export interface TeamColors {
  fill: string;
  dark: string;
  light: string;
  /** Texte écrit sur `fill`. */
  ink: string;
  /** Contour des pions et pastilles. */
  edge: string;
  /** Tracés et cercles posés sur la glace. */
  line: string;
}

/**
 * Bleu nuit contre blanc et noir : les équipes se distinguent par la clarté, pas par la teinte,
 * donc aussi quand on voit mal les couleurs (un rouge se confondait avec notre orange).
 */
export const TEAM_COLORS: Record<TeamSide, TeamColors> = {
  home: {
    fill: '#101C47',
    dark: '#050A1F',
    light: 'rgba(16,28,71,0.16)',
    ink: '#FFFFFF',
    edge: '#FFFFFF',
    line: '#101C47',
  },
  away: {
    fill: '#FFFFFF',
    dark: '#1A1B20',
    light: 'rgba(26,27,32,0.12)',
    ink: '#1A1B20',
    edge: '#1A1B20',
    line: '#6B7080',
  },
};

/** Repère « Moi » de la 3D ; en 2D, il prend la couleur du ruban de l'enfant (--tape). */
export const FOCUS_COLOR = '#FF4014';
export const STICK_COLOR = '#8A5A2B';
export const PEN_COLORS = ['#0B1027', '#C8102E', '#101C47', '#12924F', '#F07A13', '#8B3FD9'];
