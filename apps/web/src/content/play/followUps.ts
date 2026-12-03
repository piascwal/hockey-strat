import type { PlayEnding, PlayTree } from '@hockey-strat/engine';
import { backcheck } from './backcheck';
import { breakout } from './breakout';
import { cornerRace } from './cornerRace';
import { counterAttack } from './counterAttack';
import { faceoff } from './faceoff';
import { forecheck } from './forecheck';
import { slotDefense } from './slotDefense';
import { twoOnOneRush } from './twoOnOneRush';
import { PLAY_GROUPS } from './index';

/**
 * « La suite » : en match, une action ne s'arrête pas au palet perdu ou à l'arrêt du gardien.
 * Selon la fin obtenue, on propose d'enchaîner sur l'action qui suit naturellement
 * (palet perdu → repli défensif, palet récupéré → contre-attaque, but → engagement…).
 * Règles génériques par type de fin : elles valent pour toutes les actions.
 */
export interface FollowUp {
  tree: PlayTree;
  /** Ce qui se passe maintenant, en une phrase. */
  title: string;
}

const groupOf = (tree: PlayTree) => PLAY_GROUPS.find((g) => g.trees.includes(tree))?.id;

export function followUpFor(tree: PlayTree, ending: PlayEnding): FollowUp | undefined {
  const group = groupOf(tree);
  // Le format U9 se joue sur tiers de glace : pas d'enchaînement vers la grande glace.
  if (!group || group === 'u9') return undefined;
  const defending = group === 'defense' && tree !== forecheck;
  const pick = (): FollowUp | undefined => {
    switch (ending.result) {
      case 'goal':
        return { tree: faceoff, title: 'But ! Retour au centre pour l’engagement.' };
      case 'lost':
        if (/but encaissé/i.test(ending.title))
          return { tree: faceoff, title: 'But encaissé : on repart de l’engagement.' };
        if (/palet perdu|engagement perdu/i.test(ending.title))
          return { tree: backcheck, title: 'L’adversaire a le palet : reviens défendre !' };
        return undefined;
      case 'win':
        if (group === 'defense')
          return { tree: counterAttack, title: 'Palet récupéré : à toi d’attaquer !' };
        return { tree: twoOnOneRush, title: 'Le palet est à vous : file vers le but !' };
      case 'saved':
        return defending
          ? { tree: breakout, title: 'Ton gardien a arrêté : sors le palet de ta zone.' }
          : { tree: cornerRace, title: 'Le rebond file dans le coin : premier au palet !' };
      case 'ok':
        if (defending)
          return { tree: slotDefense, title: 'Ils entrent dans ta zone : protège ta cage.' };
        if (group === 'exit')
          return { tree: forecheck, title: 'Ils ont le palet : récupère-le tout de suite !' };
        return { tree: cornerRace, title: 'L’attaque continue dans le coin.' };
    }
  };
  const next = pick();
  // On ne relance pas la même action : elle reste dans « Rejouer ».
  return next && next.tree !== tree ? next : undefined;
}
