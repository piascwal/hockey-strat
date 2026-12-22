import { P, goalie, me, opp, scenario, steps } from '../builders';

/** 1 contre 1 : la feinte doit commencer AVANT d'entrer dans la portée de crosse. */
export const oneOnOne = scenario({
  id: 'ex-one-on-one',
  title: '1 contre 1 : feinte avant la crosse',
  description:
    'Tu attaques un défenseur qui recule. Regarde son cercle plein (sa portée de crosse) et le cercle pointillé : c’est là que la feinte doit commencer.',
  tags: ['attaque', '1 contre 1', 'feinte', 'portée de crosse'],
  surface: 'ice',
  players: [me(P(33, 15)), opp('d1', '4', P(47, 15)), goalie('g-away', 'away', P(54.8, 15))],
  puck: { carrier: 'me' },
  steps: steps('1v1', [
    {
      title: 'Fonce sur lui avec de la vitesse',
      note: 'Petits dribbles, tête haute : regarde sa crosse.',
      moves: {
        me: { path: [P(39.5, 15)], style: 'small' },
        d1: { path: [P(45.8, 15)], backwards: true },
      },
    },
    {
      title: 'Feinte d’un côté',
      note: 'Tu fais semblant de partir à gauche (épaules et palet). Tu es encore hors de sa portée !',
      moves: {
        me: { path: [P(40.4, 13.9)], style: 'carry' },
        d1: { path: [P(45.6, 14.3)], backwards: true, delay: 0.2 },
      },
    },
    {
      title: '… et pars de l’autre côté !',
      note: 'Grand dribble à droite et accélère : il est parti du mauvais côté.',
      moves: {
        me: { path: [P(42.5, 16.4), P(45, 18.6), P(48.5, 19)], style: 'wide' },
        d1: { path: [P(44.6, 15.3)], delay: 0.5 },
      },
    },
    {
      title: 'Seul face au gardien',
      note: 'Rapproche-toi de la cage en gardant le palet.',
      moves: { me: { path: [P(51.2, 17.4)], style: 'small' }, d1: { path: [P(47, 17.5)] } },
    },
    {
      title: 'Tir dans le coin',
      note: 'Vise le côté que le gardien ne couvre pas.',
      moves: { 'g-away': { path: [P(55.3, 16.4)] } },
      puck: { type: 'shot', target: P(56.3, 14.2), delay: 0.5 },
    },
  ]),
});
