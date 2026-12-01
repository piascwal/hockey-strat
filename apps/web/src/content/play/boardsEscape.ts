import { P, ally, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('bande');

/** Coincé contre la bande : demi-tour, protéger le palet, relancer. 2 moments de choix. */
export const boardsEscape = playTree({
  id: 'play-boards-escape',
  title: 'Coincé contre la bande',
  description:
    'Un adversaire arrive en face le long de la bande. Fais demi-tour et protège le palet.',
  tags: ['protection du palet', 'demi-tour'],
  level: 1,
  surface: 'ice',
  players: [me(P(38, 26.5)), ally('mate', '7', P(36, 13)), opp('d1', '4', P(49, 25.5))],
  puck: { carrier: 'me' },
  start: 'A',
  nodes: [
    node(
      'A',
      [
        {
          title: 'Tu longes la bande',
          moves: { me: { path: [P(42.5, 26.5)], style: 'small' }, d1: { path: [P(47.2, 25.8)] } },
        },
      ],
      ask(
        'Il arrive en face et tu es contre la bande. Que fais-tu ?',
        choice(
          'turn',
          'Demi-tour',
          'turn',
          'good',
          P(40, 22),
          'B',
          'Tu te retournes : ton corps protège le palet, tu gardes la possession.',
        ),
        choice(
          'dump',
          'Je dégage dans le coin',
          'shot',
          'risky',
          P(52, 28.5),
          'R1',
          'Tu ne perds pas le palet devant lui… mais tu le lui rends dans le coin.',
        ),
        choice(
          'corner',
          'Je fonce dans le coin',
          'arrow-right',
          'bad',
          P(46, 28),
          'X1',
          'Il n’y a plus de place : il te bloque et prend le palet.',
        ),
      ),
    ),
    node(
      'X1',
      [
        {
          title: 'Tu fonces…',
          moves: { me: { path: [P(45, 26.8)], style: 'carry' }, d1: { path: [P(46.2, 26.1)] } },
        },
        { title: 'Palet perdu', puck: { type: 'take', by: 'd1' } },
      ],
      end(
        'lost',
        'Palet perdu',
        'Contre la bande, face à un adversaire : demi-tour et protection.',
      ),
    ),
    node(
      'R1',
      [
        {
          title: 'Tu dégages dans le coin',
          moves: { d1: { path: [P(52, 27)] } },
          puck: { type: 'loose', path: [P(54, 28.3)], pickup: 'd1' },
        },
      ],
      end(
        'ok',
        'Danger évité',
        'Tu n’as pas perdu le palet devant lui, mais c’est lui qui l’a maintenant.',
      ),
    ),
    node(
      'B',
      [
        {
          title: 'Demi-tour : tu protèges le palet',
          moves: {
            me: { path: [P(43.8, 25.6), P(43.6, 23.8), P(41.8, 23.4)], style: 'protect' },
            d1: { path: [P(46, 25.4)], delay: 0.3 },
          },
        },
        {
          title: 'Tête haute',
          moves: { me: { path: [P(39, 21.5)], style: 'small' }, d1: { path: [P(43.5, 23.5)] } },
        },
      ],
      ask(
        'Tu as gardé le palet. Le 7 est libre au milieu.',
        choice(
          'pass',
          'Passe au 7',
          'pass',
          'good',
          P(36, 14),
          'C',
          'Tu partages avec le partenaire libre : l’attaque repart.',
        ),
        choice(
          'alone',
          'Je repars seul',
          'carry',
          'risky',
          P(34, 23),
          'R2',
          'Tu gardes le palet, mais le 4 te suit de près.',
        ),
        choice(
          'again',
          'Je retourne vers la bande',
          'arrow-right',
          'bad',
          P(44, 26),
          'X2',
          'Tu retournes droit sur le 4.',
        ),
      ),
    ),
    node(
      'C',
      [
        { title: 'Passe au 7', puck: { type: 'pass', to: 'mate' } },
        {
          title: 'Le 7 attaque',
          moves: { mate: { path: [P(44, 13)], style: 'small' }, me: { path: [P(40, 18)] } },
        },
      ],
      end(
        'win',
        'Palet gardé et relancé !',
        'Demi-tour, protection, passe : c’est comme ça qu’on se sort d’un adversaire contre la bande.',
      ),
    ),
    node(
      'R2',
      [
        {
          title: 'Tu repars seul',
          moves: { me: { path: [P(33, 22)], style: 'protect' }, d1: { path: [P(37, 22.4)] } },
        },
      ],
      end(
        'ok',
        'Palet gardé',
        'Tu as gardé le palet, mais le 7 était libre : la passe était plus simple.',
      ),
    ),
    node(
      'X2',
      [
        {
          title: 'Tu retournes vers la bande…',
          moves: { me: { path: [P(42, 23.5)], style: 'carry' }, d1: { path: [P(43, 24)] } },
        },
        { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
      ],
      end('lost', 'Palet perdu', 'Après le demi-tour, cherche le partenaire libre.'),
    ),
  ],
});
