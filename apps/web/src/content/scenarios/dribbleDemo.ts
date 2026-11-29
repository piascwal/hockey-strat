import { P, me, scenario, steps } from '../builders';

/** Démonstration des façons de conduire le palet. */
export const dribbleDemo = scenario({
  id: 'ex-dribble-demo',
  title: 'Petits dribbles, grands dribbles',
  description:
    'Regarde la crosse : petits dribbles rapides pour garder le palet près de soi, grands dribbles pour déplacer le palet loin de l’adversaire.',
  tags: ['technique', 'dribble'],
  surface: 'ice',
  players: [me(P(10, 15))],
  puck: { carrier: 'me' },
  markers: [
    { id: 'c1', kind: 'cone', pos: P(30, 15) },
    { id: 'c2', kind: 'cone', pos: P(42, 15) },
  ],
  steps: steps('drb', [
    {
      title: 'Petits dribbles',
      note: 'Palet devant toi, petits gestes rapides gauche-droite, tête haute.',
      moves: { me: { path: [P(25, 15)], style: 'small' } },
    },
    {
      title: 'Décalage pour éviter le plot',
      note: 'Grand dribble sur le côté AVANT d’arriver sur le plot.',
      moves: { me: { path: [P(28, 16.5), P(31, 18), P(34, 17)], style: 'wide' } },
    },
    {
      title: 'Grands dribbles',
      note: 'Gestes amples : le palet passe loin d’un côté à l’autre.',
      moves: { me: { path: [P(38, 16), P(40.5, 13.2), P(44, 13)], style: 'wide' } },
    },
    {
      title: 'Conduite simple, vite !',
      note: 'Quand il n’y a personne, tu pousses le palet devant toi pour aller plus vite.',
      moves: { me: { path: [P(54, 15)], style: 'carry' } },
    },
  ]),
});
