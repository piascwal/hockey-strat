import { P, goalie, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('1c1d');

/** 1 contre 1 en défense : reculer face à lui, crosse sur la glace, le pousser vers la bande. 3 moments de choix. */
export const oneOnOneDefense = playTree({
  id: 'play-1c1-defense',
  title: '1 contre 1 en défense',
  description:
    'Un attaquant arrive vite avec le palet. Tu es le dernier défenseur avant ton gardien.',
  tags: ['défense', '1 contre 1'],
  level: 1,
  surface: 'ice',
  players: [
    goalie('g-home', 'home', P(5.2, 15)),
    me(P(20, 15)),
    opp('a1', '9', P(35, 15), { facing: Math.PI }),
  ],
  puck: { carrier: 'a1' },
  start: 'A',
  nodes: [
    node(
      'A',
      [
        {
          title: 'Il arrive vite',
          moves: {
            a1: { path: [P(29, 15)], style: 'small' },
            me: { path: [P(18.5, 15)], backwards: true },
          },
        },
      ],
      ask(
        'Il arrive vite sur toi. Que fais-tu ?',
        choice(
          'back',
          'Je recule face à lui',
          'backwards',
          'good',
          P(14, 15),
          'B',
          'Tu recules à sa vitesse, face à lui : il ne peut pas te dépasser facilement.',
        ),
        choice(
          'stop',
          'Je m’arrête',
          'wait',
          'risky',
          P(19, 20),
          'R1',
          'Arrêté, tu le laisses prendre de la vitesse : il te contourne.',
        ),
        choice(
          'rush',
          'Je fonce sur lui',
          'arrow-right',
          'bad',
          P(25, 15),
          'X1',
          'Tu fonces : une feinte et il est passé.',
        ),
      ),
    ),
    node(
      'X1',
      [
        {
          title: 'Tu fonces…',
          moves: {
            me: { path: [P(24, 15)] },
            a1: { path: [P(25.5, 11.5), P(20, 10), P(12, 13)], style: 'wide' },
          },
        },
        {
          title: 'But adverse',
          moves: { 'g-home': { path: [P(5, 13.5)] } },
          puck: { type: 'shot', target: P(3.3, 15.75) },
        },
      ],
      end(
        'lost',
        'But encaissé',
        'Contre un attaquant rapide, recule face à lui au lieu de foncer.',
      ),
    ),
    node(
      'R1',
      [
        {
          title: 'Il te contourne',
          moves: { a1: { path: [P(24, 20), P(17, 21), P(11, 18)], style: 'wide' } },
        },
        { title: 'Il tire', puck: { type: 'shot', target: P(4.3, 15.4) } },
        { title: 'Arrêt de ton gardien', puck: { type: 'take', by: 'g-home' } },
      ],
      end('saved', 'Ton gardien sauve l’équipe', 'Reste en mouvement, en reculant face à lui.'),
    ),
    node(
      'B',
      [
        {
          title: 'Tu recules',
          moves: {
            me: { path: [P(14.5, 15)], backwards: true },
            a1: { path: [P(21, 14.5)], style: 'small' },
          },
        },
      ],
      ask(
        'Il est à deux crosses de toi.',
        choice(
          'stick',
          'Crosse sur la glace',
          'stick',
          'good',
          P(18, 14),
          'C',
          'Ta crosse sur la glace ferme le passage du palet.',
        ),
        choice(
          'retreat',
          'Je recule jusqu’à ma cage',
          'net',
          'risky',
          P(8, 15),
          'R2',
          'Trop près de ton gardien : il a de la place pour tirer.',
        ),
        choice(
          'dive',
          'Je plonge',
          'forbidden',
          'bad',
          P(19, 12),
          'X2',
          'Par terre, tu ne peux plus défendre : il passe.',
        ),
      ),
    ),
    node(
      'X2',
      [
        {
          title: 'Tu plonges…',
          moves: {
            me: { path: [P(18, 14.6)] },
            a1: { path: [P(19, 19), P(12, 17)], style: 'wide' },
          },
        },
        {
          title: 'But adverse',
          moves: { 'g-home': { path: [P(5, 16.6)] } },
          puck: { type: 'shot', target: P(3.3, 14.2) },
        },
      ],
      end('lost', 'But encaissé', 'Reste debout, crosse sur la glace.'),
    ),
    node(
      'R2',
      [
        {
          title: 'Tu recules jusqu’à ta cage',
          moves: {
            me: { path: [P(8, 15)], backwards: true },
            a1: { path: [P(15, 15.5)], style: 'small' },
          },
        },
        { title: 'Il tire', puck: { type: 'shot', target: P(4.3, 15.3) } },
        { title: 'Arrêt de ton gardien', puck: { type: 'take', by: 'g-home' } },
      ],
      end(
        'saved',
        'Ton gardien sauve l’équipe',
        'Défends plus haut : ne laisse pas le tireur s’approcher autant.',
      ),
    ),
    node(
      'C',
      [
        {
          title: 'Il essaie de passer sur le côté',
          moves: {
            a1: { path: [P(18.5, 19), P(15, 21.5)], style: 'small' },
            me: { path: [P(13.5, 17.5), P(12.8, 19.6)], backwards: true },
          },
        },
      ],
      ask(
        'Il part sur le côté, vers la bande.',
        choice(
          'inside',
          'Je le pousse vers la bande',
          'shield',
          'good',
          P(13, 24),
          'D',
          'Tu restes entre lui et la cage, il n’a plus de place.',
        ),
        choice(
          'net',
          'Je reviens devant la cage',
          'net',
          'risky',
          P(8, 16),
          'R3',
          'Tu protèges la cage mais il a le temps de tirer.',
        ),
        choice(
          'let',
          'Je le laisse passer',
          'wait',
          'bad',
          P(9, 21),
          'X3',
          'Il passe et se retrouve seul face au gardien.',
        ),
      ),
    ),
    node(
      'X3',
      [
        {
          title: 'Il passe…',
          moves: {
            a1: { path: [P(12, 21), P(8, 17.5)], style: 'small' },
            'g-home': { path: [P(5, 17.3)], delay: 0.5 },
          },
        },
        {
          title: 'But adverse',
          moves: { 'g-home': { path: [P(5, 17.4)] } },
          puck: { type: 'shot', target: P(3.3, 14.2) },
        },
      ],
      end('lost', 'But encaissé', 'Accompagne-le vers la bande : c’est toi qui choisis où il va.'),
    ),
    node(
      'R3',
      [
        {
          title: 'Tu reviens devant la cage',
          moves: { me: { path: [P(8.5, 15.5)] }, a1: { path: [P(10.5, 20)], style: 'small' } },
        },
        { title: 'Il tire', puck: { type: 'shot', target: P(4.3, 15.5) } },
        { title: 'Arrêt de ton gardien', puck: { type: 'take', by: 'g-home' } },
      ],
      end(
        'saved',
        'Ton gardien sauve l’équipe',
        'En le poussant vers la bande, il n’aurait pas pu tirer.',
      ),
    ),
    node(
      'D',
      [
        {
          title: 'Tu prends le palet',
          moves: {
            me: { path: [P(12.4, 21.6)], style: 'protect' },
            a1: { path: [P(12.8, 23.6)], style: 'carry' },
          },
          puck: { type: 'take', by: 'me', delay: 0.5 },
        },
        { title: 'Et tu repars', moves: { me: { path: [P(18, 19)], style: 'protect' } } },
      ],
      end(
        'win',
        'Palet récupéré !',
        'Reculer face à lui, crosse sur la glace, le pousser vers la bande : parfait.',
      ),
    ),
  ],
});
