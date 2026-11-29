import { P, goalie, me, opp, scenario, steps } from '../builders';

/** Défense : rester entre l'attaquant et sa cage, crosse sur la glace. */
export const defenseBetween = scenario({
  id: 'ex-defense-between',
  title: 'Défense : entre lui et ma cage',
  description:
    'Cette fois tu défends. Tu patines en arrière, tu restes TOUJOURS entre l’attaquant et ta cage, et tu attends le bon moment pour prendre le palet avec ta crosse.',
  tags: ['défense', 'patinage arrière'],
  surface: 'ice',
  players: [
    goalie('g-home', 'home', P(5.2, 15)),
    me(P(23, 13.5)),
    opp('a1', '9', P(33, 12), { facing: Math.PI }),
  ],
  puck: { carrier: 'a1' },
  steps: steps('def', [
    {
      title: 'Il arrive avec le palet',
      note: 'Patine en arrière en le regardant. Ne fonce pas sur lui !',
      moves: {
        a1: { path: [P(25.5, 11)], style: 'small' },
        me: { path: [P(18, 12.5)], backwards: true },
      },
    },
    {
      title: 'Il part sur l’extérieur',
      note: 'Reste entre lui et la cage : tu le pousses vers la bande.',
      moves: {
        a1: { path: [P(21, 8.5), P(17.5, 6.5)], style: 'small' },
        me: { path: [P(16, 9.6), P(14.5, 8.5)], backwards: true },
      },
    },
    {
      title: 'Crosse sur la glace : prends le palet',
      note: 'Il n’a plus de place. Ta palette va chercher le palet.',
      moves: { a1: { path: [P(14.5, 6.2)], style: 'carry' }, me: { path: [P(14.2, 7.4)] } },
      puck: { type: 'take', by: 'me', delay: 0.6 },
    },
    {
      title: 'Relance vers l’avant',
      note: 'Tête haute, tu repars à l’attaque.',
      moves: { me: { path: [P(19, 9), P(25, 11)], style: 'small' }, a1: { path: [P(16, 6.5)] } },
    },
  ]),
});
