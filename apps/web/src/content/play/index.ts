import type { PlayTree } from '@hockey-strat/engine';
import { backcheck } from './backcheck';
import { boardsEscape } from './boardsEscape';
import { breakaway } from './breakaway';
import { breakout } from './breakout';
import { cornerRace } from './cornerRace';
import { cornerTrap } from './cornerTrap';
import { counterAttack } from './counterAttack';
import { defendTwoOnOne } from './defendTwoOnOne';
import { faceoff } from './faceoff';
import { ffhgRules } from './ffhgRules';
import { ffhgTwoOnTwo } from './ffhgTwoOnTwo';
import { ffhgVerbs } from './ffhgVerbs';
import { forecheck } from './forecheck';
import { oneOnOneDefense } from './oneOnOneDefense';
import { slotDefense } from './slotDefense';
import { threeOnTwo } from './threeOnTwo';
import { twoOnOneRush } from './twoOnOneRush';

export interface PlayGroup {
  id: string;
  title: string;
  description: string;
  trees: PlayTree[];
}

const byLevel = (trees: PlayTree[]) => [...trees].sort((a, b) => (a.level ?? 1) - (b.level ?? 1));

/** Actions de jeu à choix (« Jouer l'action »), par situation de jeu puis par niveau. */
export const PLAY_GROUPS: PlayGroup[] = [
  {
    id: 'exit',
    title: 'Sous pression',
    description:
      'Coincé dans ton coin ou contre la bande : protège le palet, jamais devant ta cage.',
    trees: byLevel([cornerTrap, boardsEscape, breakout]),
  },
  {
    id: 'attack',
    title: 'Attaquer',
    description: 'Engagement, échappée, surnombre, jeu dans le coin adverse.',
    trees: byLevel([faceoff, breakaway, counterAttack, twoOnOneRush, cornerRace, threeOnTwo]),
  },
  {
    id: 'defense',
    title: 'Défendre',
    description: 'Revenir, se placer, couper les passes, récupérer.',
    trees: byLevel([oneOnOneDefense, slotDefense, defendTwoOnOne, forecheck, backcheck]),
  },
  {
    id: 'u9',
    title: 'Format U9 / U11 (tiers de glace, FFHG)',
    description: 'Les 4 verbes du palet, les règles et le jeu à deux, sur tiers de glace.',
    trees: byLevel([ffhgVerbs, ffhgRules, ffhgTwoOnTwo]),
  },
];

export const PLAY_TREES: PlayTree[] = PLAY_GROUPS.flatMap((g) => g.trees);
