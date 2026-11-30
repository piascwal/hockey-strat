import { P, ally, goalie, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('ffhg2c2');

/**
 * 2 contre 2 sur tiers de glace (format FFHG U9 / U11) avec les verbes
 * « Notre ami le palet » : garder, partager, protéger. 3 moments de choix.
 */
export const ffhgTwoOnTwo = playTree({
  id: 'play-ffhg-2c2',
  title: '2 contre 2 sur tiers de glace',
  description: 'Le format FFHG des U9 / U11. Garder, partager ou protéger : à toi de choisir.',
  tags: ['FFHG', 'tiers de glace', 'notre ami le palet'],
  level: 1,
  surface: 'ice-third',
  players: [
    me(P(5, 14)),
    ally('mate', '7', P(7, 5)),
    opp('d1', '4', P(18, 12.5)),
    opp('d2', '5', P(19, 6)),
    goalie('g-away', 'away', P(26.4, 10)),
  ],
  puck: { carrier: 'me' },
  start: 'A',
  nodes: [
    node(
      'A',
      [
        {
          title: 'Vous partez à l’attaque',
          moves: {
            me: { path: [P(10, 14)], style: 'small' },
            mate: { path: [P(11, 5.5)] },
            d1: { path: [P(15, 13.5)] },
          },
        },
      ],
      ask(
        'Le 4 arrive sur toi. Que fais-tu du palet ?',
        choice(
          'share',
          'Partager',
          'pass',
          'good',
          P(12, 7),
          'B',
          'Le 7 est libre : partager, c’est le plus rapide.',
        ),
        choice(
          'protect',
          'Protéger',
          'shield',
          'risky',
          P(9, 18),
          'R1',
          'Tu gardes le palet, mais l’attaque n’avance plus.',
        ),
        choice(
          'keep',
          'Garder',
          'carry',
          'bad',
          P(14, 14),
          'X1',
          'Tu gardes face au 4 : il te prend le palet.',
        ),
      ),
    ),
    node(
      'X1',
      [
        {
          title: 'Tu gardes…',
          moves: { me: { path: [P(12.8, 14)], style: 'carry' }, d1: { path: [P(13.8, 13.8)] } },
        },
        { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
      ],
      end(
        'lost',
        'Palet perdu',
        'Garder, c’est quand personne ne te gêne. Avec un adversaire en face : partage ou protège.',
      ),
    ),
    node(
      'R1',
      [
        {
          title: 'Tu protèges',
          moves: { me: { path: [P(11, 16.5)], style: 'protect' }, d1: { path: [P(12.6, 15.4)] } },
        },
      ],
      end(
        'ok',
        'Palet gardé',
        'Bien protégé ! Mais le 7 était libre : partager faisait avancer l’attaque.',
      ),
    ),
    node(
      'B',
      [
        {
          title: 'Tu partages',
          moves: {
            mate: { path: [P(12, 5.5)] },
            me: { path: [P(13, 15)] },
            d1: { path: [P(14.5, 12.8)] },
            d2: { path: [P(18.5, 7)] },
          },
          puck: { type: 'pass', to: 'mate' },
        },
        {
          title: 'Le 7 avance',
          moves: {
            mate: { path: [P(16, 5.2)], style: 'small' },
            me: { path: [P(18, 15.5)] },
            d2: { path: [P(20.8, 6.6)] },
            d1: { path: [P(16, 13.4)] },
          },
        },
      ],
      ask(
        'Le 7 a le palet. Où vas-tu ?',
        choice(
          'space',
          'Vers la cage',
          'free-space',
          'good',
          P(22, 15),
          'C',
          'Tu vas dans l’espace libre devant la cage : le 7 a une solution.',
        ),
        choice(
          'stay',
          'Je reste',
          'wait',
          'risky',
          P(14, 17),
          'R2',
          'Sans solution, le 7 est bloqué par le 5.',
        ),
        choice(
          'toward',
          'Vers le 7',
          'magnet',
          'bad',
          P(15, 8),
          'X2',
          'Collés, le 5 vous prend le palet.',
        ),
      ),
    ),
    node(
      'X2',
      [
        {
          title: 'Tu vas vers le 7…',
          moves: { me: { path: [P(16.5, 7.6)] }, d2: { path: [P(18.2, 6)] } },
        },
        { title: 'Le 5 prend le palet', puck: { type: 'take', by: 'd2' } },
      ],
      end('lost', 'Palet perdu', 'Sans le palet, écarte-toi : tu deviens une solution de passe.'),
    ),
    node(
      'R2',
      [
        {
          title: 'Le 7 est bloqué',
          moves: { mate: { path: [P(17.5, 5.2)], style: 'protect' }, d2: { path: [P(19.5, 6.2)] } },
        },
      ],
      end('ok', 'Attaque bloquée', 'Le 7 protège le palet, mais personne ne l’aide.'),
    ),
    node(
      'C',
      [
        {
          title: 'Le 7 te passe le palet',
          moves: { me: { path: [P(21.5, 13.5)] }, d1: { path: [P(17, 15.2)] } },
          puck: { type: 'pass', to: 'me', delay: 0.4 },
        },
      ],
      ask(
        'Tu reçois devant la cage !',
        choice(
          'shoot',
          'Je tire vite',
          'shot',
          'good',
          P(28, 10),
          'D',
          'Tir rapide avant que le gardien se replace.',
        ),
        choice(
          'control',
          'Je contrôle d’abord',
          'carry',
          'risky',
          P(23, 16),
          'R3',
          'Pendant que tu contrôles, le gardien se replace.',
        ),
        choice(
          'back',
          'Je repasse au 7',
          'pass',
          'bad',
          P(17, 6),
          'X3',
          'Le 5 est sur la ligne de passe : interception.',
        ),
      ),
    ),
    node(
      'D',
      [
        {
          title: 'BUT !',
          moves: { 'g-away': { path: [P(26.6, 11.6)] } },
          puck: { type: 'shot', target: P(27.95, 9.25) },
        },
      ],
      end('goal', 'BUT !', 'Partager, se démarquer, tirer vite : le jeu à deux parfait.'),
    ),
    node(
      'R3',
      [
        { title: 'Tu contrôles…', moves: { me: { path: [P(23, 13.4)], style: 'carry' } } },
        { title: 'Tu tires', puck: { type: 'shot', target: P(26.9, 10.4) } },
        { title: 'Arrêt du gardien', puck: { type: 'take', by: 'g-away' } },
      ],
      end('saved', 'Arrêt du gardien', 'Devant la cage, tire tout de suite.'),
    ),
    node(
      'X3',
      [
        {
          title: 'Passe interceptée',
          moves: { d2: { path: [P(19.5, 8.5)] } },
          puck: { type: 'pass', to: 'd2' },
        },
      ],
      end('lost', 'Palet perdu', 'Devant la cage avec le palet, c’est le moment de tirer.'),
    ),
  ],
});
