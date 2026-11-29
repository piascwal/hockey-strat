import type { TeamSide } from '@hockey-strat/engine';

export const TEAM_COLORS: Record<TeamSide, { fill: string; dark: string; light: string }> = {
  home: { fill: '#1e6fd9', dark: '#0f4a9c', light: 'rgba(30,111,217,0.16)' },
  away: { fill: '#d63a3a', dark: '#9b1f1f', light: 'rgba(214,58,58,0.2)' },
};

export const FOCUS_COLOR = '#ffc531';
export const STICK_COLOR = '#4a3421';
export const PEN_COLORS = ['#10233d', '#d63a3a', '#1e6fd9', '#1fa35b', '#ff8a1f', '#8b3fd9'];
