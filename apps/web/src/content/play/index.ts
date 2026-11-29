import type { PlayTree } from '@hockey-strat/engine';
import { counterAttack } from './counterAttack';

/** Actions de jeu à choix (« Jouer l'action »). */
export const PLAY_TREES: PlayTree[] = [counterAttack];
