import { P, ally, goalie, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('3c2');

/** 3 contre 2 : écarter le jeu, aller au but, finir. 3 moments de choix. */
export const threeOnTwo = playTree({
  id: 'play-3c2',
  title: '3 contre 2',
  description:
    'Vous êtes trois contre deux défenseurs. Écarte le jeu, va au but et termine l’action.',
  tags: ['attaque', 'passe', 'jeu sans palet'],
  level: 3,
  surface: 'ice',
  players: [
    me(P(30, 15)),
    ally('left', '7', P(30, 7)),
    ally('right', '8', P(30, 23)),
    opp('d1', '4', P(44, 11)),
    opp('d2', '5', P(44, 19)),
    goalie('g-away', 'away', P(54.8, 15)),
  ],
  puck: { carrier: 'me' },
  start: 'A',
  nodes: [
    node(
      'A',
      [
        {
          title: 'Vous attaquez à trois',
          moves: {
            me: { path: [P(37, 15)], style: 'small' },
            left: { path: [P(37, 7.5)] },
            right: { path: [P(37, 22.5)] },
            d1: { path: [P(45, 11.5)], backwards: true },
            d2: { path: [P(45, 18.5)], backwards: true },
          },
        },
      ],
      ask(
        'À trois contre deux. Les deux défenseurs reculent. Que fais-tu ?',
        choice(
          'wide',
          'Passe au 8 sur l’aile',
          'pass',
          'good',
          P(41, 22),
          'B',
          'Tu écartes le jeu : un défenseur doit sortir sur le 8, ça ouvre le milieu.',
        ),
        choice(
          'shoot',
          'Je tire de loin',
          'shot',
          'risky',
          P(52, 15),
          'R1',
          'De loin, devant deux défenseurs : le gardien voit tout.',
        ),
        choice(
          'drive',
          'Je fonce entre les deux',
          'arrow-up',
          'bad',
          P(43, 15),
          'X1',
          'Entre deux défenseurs, la porte se referme.',
        ),
      ),
    ),
    node(
      'X1',
      [
        {
          title: 'Tu fonces entre les deux…',
          moves: {
            me: { path: [P(41.4, 15)], style: 'carry' },
            d1: { path: [P(43, 13.6)] },
            d2: { path: [P(43, 16.5)] },
          },
        },
        { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
      ],
      end('lost', 'Palet perdu', 'À 3 contre 2, utilise tes partenaires : écarte le jeu.'),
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
        'Le tir de loin est facile pour le gardien : rapprochez-vous à trois.',
      ),
    ),
    node(
      'B',
      [
        {
          title: 'Passe au 8',
          moves: {
            right: { path: [P(41, 22.5)] },
            me: { path: [P(43.5, 15.5)] },
            left: { path: [P(43.5, 8)] },
          },
          puck: { type: 'pass', to: 'right' },
        },
        {
          title: 'Le 5 sort sur le 8',
          moves: {
            right: { path: [P(45, 22.4)], style: 'small' },
            d2: { path: [P(48.6, 23.4)] },
            d1: { path: [P(47.5, 12.5)] },
            me: { path: [P(46.5, 16)] },
            left: { path: [P(46, 8.5)] },
          },
        },
      ],
      ask(
        'Le 8 a le palet, le 5 sort sur lui. Où vas-tu ?',
        choice(
          'net',
          'Au but, au milieu',
          'net',
          'good',
          P(51, 17),
          'C',
          'Tu vas au but : le 8 a une solution au milieu.',
        ),
        choice(
          'stay',
          'Je reste derrière',
          'wait',
          'risky',
          P(42, 17),
          'R2',
          'Le 8 n’a plus de solution : il tire seul, de côté.',
        ),
        choice(
          'corner',
          'Vers le 8',
          'magnet',
          'bad',
          P(46, 23),
          'X2',
          'Collés au 8, un seul défenseur vous bloque tous les deux.',
        ),
      ),
    ),
    node(
      'X2',
      [
        {
          title: 'Tu vas vers le 8…',
          moves: { me: { path: [P(46.5, 20.6)] }, d2: { path: [P(46.6, 23.4)] } },
        },
        { title: 'Le 5 prend le palet', puck: { type: 'take', by: 'd2' } },
      ],
      end(
        'lost',
        'Palet perdu',
        'Sans le palet, va au but ou dans l’espace libre, pas sur ton partenaire.',
      ),
    ),
    node(
      'R2',
      [
        { title: 'Le 8 tire seul', puck: { type: 'shot', target: P(55.2, 16) } },
        { title: 'Arrêt du gardien', puck: { type: 'take', by: 'g-away' } },
      ],
      end('saved', 'Arrêt du gardien', 'Avec toi devant le but, le 8 avait une passe en or.'),
    ),
    node(
      'C',
      [
        {
          title: 'Tu vas au but',
          moves: { me: { path: [P(50.5, 17)] }, d1: { path: [P(48, 13)] } },
          puck: { type: 'pass', to: 'me', delay: 0.5 },
        },
      ],
      ask(
        'Tu reçois devant la cage ! Que fais-tu ?',
        choice(
          'shoot',
          'Je tire tout de suite',
          'shot',
          'good',
          P(56, 14),
          'D',
          'Le gardien regardait le 8 : tire vite, avant qu’il se replace.',
        ),
        choice(
          'control',
          'Je contrôle d’abord',
          'carry',
          'risky',
          P(51, 20.5),
          'R3',
          'Le temps de contrôler, le gardien s’est replacé.',
        ),
        choice(
          'left',
          'Passe au 7',
          'pass',
          'bad',
          P(46, 9),
          'X3',
          'Le 4 est sur la ligne de passe : interception.',
        ),
      ),
    ),
    node(
      'D',
      [
        {
          title: 'BUT !',
          moves: { 'g-away': { path: [P(55.3, 16.8)] } },
          puck: { type: 'shot', target: P(56.3, 14.2), delay: 0.3 },
        },
      ],
      end('goal', 'BUT !', 'Écarter, aller au but, tirer vite : le 3 contre 2 parfait.'),
    ),
    node(
      'R3',
      [
        { title: 'Tu contrôles…', moves: { me: { path: [P(51.5, 17.6)], style: 'carry' } } },
        { title: 'Tu tires', puck: { type: 'shot', target: P(55.2, 15.6) } },
        { title: 'Arrêt du gardien', puck: { type: 'take', by: 'g-away' } },
      ],
      end('saved', 'Arrêt du gardien', 'Devant la cage, tire tout de suite.'),
    ),
    node(
      'X3',
      [
        {
          title: 'Passe interceptée',
          moves: { d1: { path: [P(48.5, 12)] } },
          puck: { type: 'pass', to: 'd1' },
        },
      ],
      end('lost', 'Palet perdu', 'Devant la cage avec le palet, c’est le moment de tirer.'),
    ),
  ],
});
