import { P, goalie, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('echappee');

/** Échappée : garder sa vitesse, se rapprocher, feinter le gardien. 2 moments de choix. */
export const breakaway = playTree({
  id: 'play-breakaway',
  title: 'Seul face au gardien',
  description: 'Tu pars seul avec le palet, un défenseur te poursuit. Comment marquer ?',
  tags: ['attaque', 'échappée', 'feinte'],
  level: 1,
  surface: 'ice',
  players: [me(P(36, 15)), opp('d1', '4', P(30, 19)), goalie('g-away', 'away', P(54.8, 15))],
  puck: { carrier: 'me' },
  start: 'A',
  nodes: [
    node(
      'A',
      [
        {
          title: 'Tu pars seul !',
          moves: { me: { path: [P(43, 15)], style: 'small' }, d1: { path: [P(37, 17.5)] } },
        },
      ],
      ask(
        'Tu es seul, le 4 te poursuit. Que fais-tu ?',
        choice(
          'speed',
          'J’accélère vers le but',
          'arrow-up',
          'good',
          P(49, 15),
          'B',
          'Avec de la vitesse, le 4 ne peut pas te rattraper.',
        ),
        choice(
          'far',
          'Je tire de loin',
          'shot',
          'risky',
          P(52, 11),
          'R1',
          'De si loin, le gardien voit très bien le palet.',
        ),
        choice(
          'slow',
          'Je ralentis pour regarder',
          'wait',
          'bad',
          P(41, 19),
          'X1',
          'En ralentissant, tu laisses le 4 te rattraper.',
        ),
      ),
    ),
    node(
      'X1',
      [
        {
          title: 'Tu ralentis…',
          moves: { me: { path: [P(44, 15.2)], style: 'carry' }, d1: { path: [P(44.4, 16.5)] } },
        },
        { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
      ],
      end('lost', 'Palet perdu', 'En échappée, garde ta vitesse jusqu’au but.'),
    ),
    node(
      'R1',
      [
        { title: 'Tir de loin', puck: { type: 'shot', target: P(55.2, 15.2) } },
        { title: 'Arrêt du gardien', puck: { type: 'take', by: 'g-away' } },
      ],
      end(
        'saved',
        'Arrêt du gardien',
        'Rapproche-toi : plus tu es près, plus le gardien doit bouger.',
      ),
    ),
    node(
      'B',
      [
        {
          title: 'Tu accélères',
          moves: { me: { path: [P(50, 15.4)], style: 'carry' }, d1: { path: [P(43, 16.8)] } },
        },
      ],
      ask(
        'Tu arrives devant le gardien. Que fais-tu ?',
        choice(
          'deke',
          'Feinte et contourne',
          'around',
          'good',
          P(52, 11.5),
          'C',
          'Une feinte : le gardien bouge, et tu passes de l’autre côté.',
        ),
        choice(
          'shoot',
          'Je tire sur lui',
          'shot',
          'risky',
          P(55, 15),
          'R2',
          'Tu tires là où il est : il arrête facilement.',
        ),
        choice('stop', 'Je m’arrête', 'wait', 'bad', P(48, 19), 'X2', 'Arrêté, le 4 te rattrape.'),
      ),
    ),
    node(
      'X2',
      [
        {
          title: 'Tu t’arrêtes…',
          moves: { me: { path: [P(50.6, 15.6)], style: 'carry' }, d1: { path: [P(49.8, 16.9)] } },
        },
        { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
      ],
      end('lost', 'Palet perdu', 'Seul devant le gardien, va jusqu’au bout de ton action.'),
    ),
    node(
      'R2',
      [
        { title: 'Tu tires sur lui', puck: { type: 'shot', target: P(55.2, 15.3) } },
        { title: 'Arrêt du gardien', puck: { type: 'take', by: 'g-away' } },
      ],
      end(
        'saved',
        'Arrêt du gardien',
        'Regarde où le gardien n’est PAS, ou fais-le bouger avec une feinte.',
      ),
    ),
    node(
      'C',
      [
        {
          title: 'Feinte',
          moves: {
            me: { path: [P(51.3, 16.3)], style: 'carry' },
            'g-away': { path: [P(55, 16.2)], delay: 0.15 },
          },
        },
        {
          title: 'Tu passes de l’autre côté',
          moves: {
            me: { path: [P(52.5, 14.3), P(53.4, 12.9)], style: 'wide' },
            'g-away': { path: [P(55.1, 15.5)], delay: 0.5 },
          },
        },
        {
          title: 'BUT !',
          moves: { 'g-away': { path: [P(55.2, 15.3)] } },
          puck: { type: 'shot', target: P(56.3, 14.2), delay: 0.2 },
        },
      ],
      end('goal', 'BUT !', 'Vitesse, puis feinte : le gardien est battu.'),
    ),
  ],
});
