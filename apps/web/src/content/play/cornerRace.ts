import { P, ally, goalie, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('coin');

/** Course au palet dans le coin : arriver le premier, protéger, servir le partenaire. 3 moments de choix. */
export const cornerRace = playTree({
  id: 'play-corner',
  title: 'Course au palet dans le coin',
  description:
    'Le palet file dans le coin adverse. Arrive le premier, protège-le et trouve ton partenaire.',
  tags: ['attaque', 'palet libre', 'protection du palet'],
  level: 2,
  surface: 'ice',
  players: [
    me(P(44, 22)),
    ally('mate', '7', P(42, 12)),
    opp('d1', '4', P(50, 18)),
    goalie('g-away', 'away', P(54.8, 15)),
  ],
  puck: { pos: P(55, 27) },
  start: 'A',
  nodes: [
    node(
      'A',
      [
        {
          title: 'Le palet file dans le coin',
          moves: {
            me: { path: [P(46, 23.5)] },
            d1: { path: [P(50.5, 19.5)] },
            mate: { path: [P(44, 13)] },
          },
        },
      ],
      ask(
        'Le palet est libre dans le coin. Que fais-tu ?',
        choice(
          'race',
          'J’y vais le premier',
          'arrow-right',
          'good',
          P(54, 27),
          'B',
          'Le premier sur un palet libre l’emporte.',
        ),
        choice(
          'wait',
          'J’attends qu’il sorte',
          'wait',
          'risky',
          P(44, 26),
          'R1',
          'Tu laisses le 4 prendre le palet tranquillement.',
        ),
        choice(
          'mate',
          'Je vais vers le 7',
          'magnet',
          'bad',
          P(45, 15),
          'X1',
          'Personne ne va au palet : le 4 le prend.',
        ),
      ),
    ),
    node(
      'X1',
      [
        {
          title: 'Personne ne va au palet',
          moves: { me: { path: [P(45, 16)] }, d1: { path: [P(54, 25.8)] } },
        },
        { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
      ],
      end('lost', 'Palet perdu', 'Un palet libre près de toi : vas-y le premier !'),
    ),
    node(
      'R1',
      [
        { title: 'Le 4 y va', moves: { d1: { path: [P(54, 25.8)] } } },
        { title: 'Il prend le palet', puck: { type: 'take', by: 'd1' } },
        { title: 'Il dégage', puck: { type: 'loose', path: [P(38, 28.5)] } },
      ],
      end(
        'ok',
        'Palet dégagé',
        'L’attaque repart de loin : en allant au palet le premier, tu le gardais.',
      ),
    ),
    node(
      'B',
      [
        {
          title: 'Tu arrives le premier',
          moves: { me: { path: [P(54, 26.3)] }, d1: { path: [P(52.3, 23.8)], delay: 1 } },
          puck: { type: 'take', by: 'me', delay: 1.7 },
        },
      ],
      ask(
        'Tu as le palet, le 4 arrive dans ton dos.',
        choice(
          'protect',
          'Je protège le palet',
          'shield',
          'good',
          P(57, 24),
          'C',
          'Ton corps entre le 4 et le palet : il ne peut rien faire.',
        ),
        choice(
          'turn',
          'Je me retourne',
          'turn',
          'risky',
          P(50, 25),
          'R2',
          'En te retournant, tu montres le palet au 4.',
        ),
        choice(
          'behind',
          'Derrière la cage',
          'carry',
          'bad',
          P(58, 19),
          'X2',
          'Derrière la cage, le 4 te coince contre la bande.',
        ),
      ),
    ),
    node(
      'R2',
      [
        {
          title: 'Tu te retournes',
          moves: { me: { path: [P(53.2, 25.4)], style: 'carry' }, d1: { path: [P(52, 24.2)] } },
        },
        { title: 'Tu dégages vers le 7', puck: { type: 'pass', to: 'mate' } },
      ],
      end('ok', 'Palet sorti du coin', 'Vous gardez le palet, mais l’attaque repart de loin.'),
    ),
    node(
      'X2',
      [
        {
          title: 'Tu vas derrière la cage…',
          moves: {
            me: { path: [P(57, 21.6)], style: 'carry' },
            d1: { path: [P(55.6, 23.8)], delay: 0.6 },
          },
        },
        { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
      ],
      end('lost', 'Palet perdu', 'Dans le coin, protège le palet le long de la bande.'),
    ),
    node(
      'C',
      [
        {
          title: 'Tu protèges le palet',
          moves: {
            me: { path: [P(55.4, 24.6)], style: 'protect' },
            d1: { path: [P(53.6, 25.3)] },
            mate: { path: [P(49, 17)] },
          },
        },
      ],
      ask(
        'Le 7 arrive devant la cage.',
        choice(
          'pass',
          'Passe au 7',
          'pass',
          'good',
          P(49, 17),
          'D',
          'Le 7 est seul devant la cage : la meilleure occasion.',
        ),
        choice(
          'shoot',
          'Je tire',
          'shot',
          'risky',
          P(56, 17),
          'R3',
          'Tir sans angle : le gardien est collé au poteau.',
        ),
        choice(
          'keep',
          'Je garde le palet',
          'carry',
          'bad',
          P(57, 21),
          'X3',
          'Le 4 finit par te le prendre.',
        ),
      ),
    ),
    node(
      'D',
      [
        {
          title: 'Passe au 7',
          moves: { me: { path: [P(54, 21)] } },
          puck: { type: 'pass', to: 'mate' },
        },
        {
          title: 'BUT du 7 !',
          moves: { 'g-away': { path: [P(55.4, 17)] } },
          puck: { type: 'shot', target: P(56.3, 14.3) },
        },
      ],
      end(
        'goal',
        'BUT !',
        'Premier au palet, protection, passe devant la cage : le jeu de coin parfait.',
      ),
    ),
    node(
      'R3',
      [
        { title: 'Tir sans angle', puck: { type: 'shot', target: P(55.6, 16.2) } },
        { title: 'Arrêt du gardien', puck: { type: 'take', by: 'g-away' } },
      ],
      end(
        'saved',
        'Arrêt du gardien',
        'Depuis le coin, l’angle est trop fermé : cherche le partenaire devant la cage.',
      ),
    ),
    node(
      'X3',
      [
        {
          title: 'Tu gardes…',
          moves: { me: { path: [P(56.2, 23.6)], style: 'carry' }, d1: { path: [P(55.4, 24.6)] } },
        },
        { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
      ],
      end(
        'lost',
        'Palet perdu',
        'Protéger, c’est bien… mais quand un partenaire est libre, partage !',
      ),
    ),
  ],
});
