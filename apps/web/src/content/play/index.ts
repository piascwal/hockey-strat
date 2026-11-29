import type { PlayTree } from '@hockey-strat/engine';
import { backcheck } from './backcheck';
import { breakout } from './breakout';
import { cornerRace } from './cornerRace';
import { counterAttack } from './counterAttack';
import { ffhgTwoOnTwo } from './ffhgTwoOnTwo';
import { forecheck } from './forecheck';
import { oneOnOneDefense } from './oneOnOneDefense';
import { twoOnOneRush } from './twoOnOneRush';

export interface PlayGroup {
  id: string;
  title: string;
  trees: PlayTree[];
}

/** Actions de jeu à choix (« Jouer l'action »), rangées par thème. */
export const PLAY_GROUPS: PlayGroup[] = [
  { id: 'attack', title: 'En attaque', trees: [counterAttack, twoOnOneRush, cornerRace, breakout] },
  { id: 'defense', title: 'En défense', trees: [backcheck, oneOnOneDefense, forecheck] },
  { id: 'ffhg', title: 'Tiers de glace (FFHG U9 / U11)', trees: [ffhgTwoOnTwo] },
];

export const PLAY_TREES: PlayTree[] = PLAY_GROUPS.flatMap((g) => g.trees);
