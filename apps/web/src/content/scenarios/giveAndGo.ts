import { P, ally, goalie, me, opp, scenario, steps } from '../builders';

/** Passe et va (« une-deux ») : passer puis filer dans l'espace libre. */
export const giveAndGo = scenario({
  id: 'ex-give-and-go',
  title: 'Passe et va (une-deux)',
  description:
    'Tu fais la passe et tu ne restes pas planté : tu files dans l’espace libre derrière le défenseur pour recevoir le retour.',
  tags: ['attaque', 'passe', 'jeu sans palet'],
  surface: 'ice',
  players: [
    me(P(31, 20)),
    ally('mate', '7', P(36, 10)),
    opp('d1', '4', P(41, 17.5)),
    goalie('g-away', 'away', P(54.8, 15)),
  ],
  puck: { carrier: 'me' },
  steps: steps('gg', [
    {
      title: 'Passe à ton partenaire',
      note: 'Le défenseur vient sur toi : passe avant qu’il arrive.',
      moves: { me: { path: [P(34.5, 21)] }, d1: { path: [P(38, 19)] } },
      puck: { type: 'pass', to: 'mate' },
    },
    {
      title: 'Et va ! Dans l’espace libre',
      note: 'Tu passes dans son dos pendant qu’il regarde le palet.',
      moves: {
        me: { path: [P(39, 22.5), P(44, 21), P(47, 17.5)] },
        mate: { path: [P(39.5, 10.5)], style: 'small' },
        d1: { path: [P(38.8, 14)] },
      },
    },
    {
      title: 'Il te redonne le palet',
      note: 'Crosse sur la glace pour montrer où tu veux la passe.',
      moves: { me: { path: [P(49.5, 15.8)] }, d1: { path: [P(41, 15)] } },
      puck: { type: 'pass', to: 'me' },
    },
    {
      title: 'Tir !',
      note: 'Le gardien est parti du mauvais côté : tire dans le côté ouvert.',
      moves: { 'g-away': { path: [P(55.3, 14)] } },
      puck: { type: 'shot', target: P(56.3, 15.75), delay: 0.5 },
    },
  ]),
});
