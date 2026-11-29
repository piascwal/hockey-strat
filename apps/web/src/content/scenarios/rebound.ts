import { P, ally, goalie, me, opp, scenario, steps } from '../builders';

/** Aller au but : le rebond est pour celui qui est devant la cage. */
export const rebound = scenario({
  id: 'ex-rebound',
  title: 'Va au but pour le rebond',
  description:
    'Quand un partenaire tire, tu fonces devant la cage, crosse sur la glace : le gardien repousse souvent le palet.',
  tags: ['attaque', 'jeu sans palet', 'rebond'],
  surface: 'ice',
  players: [
    me(P(40, 21)),
    ally('mate', '7', P(42, 10)),
    opp('d1', '4', P(47, 19)),
    goalie('g-away', 'away', P(54.8, 15)),
  ],
  puck: { carrier: 'mate' },
  steps: steps('reb', [
    {
      title: 'Ton partenaire avance, toi tu fonces au but',
      note: 'Crosse sur la glace, direction la cage.',
      moves: {
        mate: { path: [P(46.5, 11)], style: 'small' },
        me: { path: [P(46, 20), P(50.5, 17.6)] },
        d1: { path: [P(48.5, 20.8)] },
      },
    },
    {
      title: 'Il tire',
      note: 'Le gardien arrête… mais le palet rebondit.',
      puck: { type: 'shot', target: P(55.1, 14.2) },
    },
    {
      title: 'Rebond !',
      note: 'Tu es au bon endroit : tu récupères le palet.',
      moves: { me: { path: [P(52, 16.6)] } },
      puck: { type: 'loose', path: [P(52.8, 16.4)], pickup: 'me' },
    },
    {
      title: 'Et tu marques',
      moves: { 'g-away': { path: [P(55.3, 14)] } },
      puck: { type: 'shot', target: P(56.3, 15.75), delay: 0.4 },
    },
  ]),
});
