import { P, ally, goalie, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('sortie');

/** Sortie de zone sous pression : protéger, partager, soutenir. 3 moments de choix. */
export const breakout = playTree({
  id: 'play-breakout',
  title: 'Sortie de zone sous pression',
  description:
    'Tu récupères le palet dans ton coin avec un adversaire sur le dos. Sors de la zone avec le palet.',
  tags: ['protection du palet', 'passe', 'soutien'],
  level: 2,
  surface: 'ice',
  players: [
    goalie('g-home', 'home', P(5.2, 15)),
    me(P(5, 24.5)),
    ally('mate', '7', P(14, 10)),
    opp('a1', '9', P(15, 21), { facing: Math.PI }),
    opp('a2', '8', P(27, 13), { facing: Math.PI }),
  ],
  puck: { carrier: 'me' },
  start: 'A',
  nodes: [
    node(
      'A',
      [
        {
          title: 'Tu as le palet dans ton coin',
          moves: { me: { path: [P(6.5, 25.5)], style: 'carry' }, a1: { path: [P(10.5, 24)] } },
        },
      ],
      ask(
        'Le 9 fonce sur toi. Que fais-tu ?',
        choice(
          'protect',
          'Je protège le palet',
          'shield',
          'good',
          P(9, 28),
          'B',
          'Ton corps entre le 9 et le palet : il ne peut pas l’atteindre.',
        ),
        choice(
          'clear',
          'Je dégage le long de la bande',
          'shot',
          'risky',
          P(20, 28),
          'R1',
          'Danger écarté, mais tu rends le palet à l’adversaire.',
        ),
        choice(
          'middle',
          'Passe devant ma cage',
          'pass',
          'bad',
          P(9, 16),
          'X1',
          'Une passe devant ta cage, c’est le plus dangereux : le 9 l’intercepte.',
        ),
      ),
    ),
    node(
      'X1',
      [
        {
          title: 'Passe interceptée',
          moves: { a1: { path: [P(9.5, 19.5)] }, 'g-home': { path: [P(4.7, 17.6)], delay: 0.2 } },
          puck: { type: 'pass', to: 'a1' },
        },
        {
          title: 'Il tire',
          moves: { 'g-home': { path: [P(4.7, 17.6)] } },
          puck: { type: 'shot', target: P(3.3, 14.2) },
        },
      ],
      end(
        'lost',
        'But encaissé',
        'Devant ta cage, ne passe jamais au milieu sous la pression : protège ou longe la bande.',
      ),
    ),
    node(
      'R1',
      [
        {
          title: 'Tu dégages',
          moves: { a2: { path: [P(29, 25)] } },
          puck: { type: 'loose', path: [P(30, 28.4)], pickup: 'a2' },
        },
      ],
      end(
        'ok',
        'Danger écarté',
        'La zone est dégagée… mais le palet est à eux. En le protégeant, tu pouvais le garder.',
      ),
    ),
    node(
      'B',
      [
        {
          title: 'Tu protèges le palet le long de la bande',
          moves: {
            me: { path: [P(9.5, 27.3), P(13, 27.6)], style: 'protect' },
            a1: { path: [P(9.2, 26), P(10.5, 26.2)], delay: 0.4 },
            mate: { path: [P(15, 12)] },
          },
        },
      ],
      ask(
        'Tu as gardé le palet. Le 7 se démarque au milieu.',
        choice(
          'pass',
          'Passe au 7',
          'pass',
          'good',
          P(15, 14),
          'C',
          'Le 7 est libre : tu partages dès que tu peux.',
        ),
        choice(
          'alone',
          'Je remonte seul',
          'carry',
          'risky',
          P(22, 28),
          'R2',
          'Tu sors de la zone, mais seul contre deux.',
        ),
        choice(
          'turn',
          'Je tourne devant ma cage',
          'turn',
          'bad',
          P(9, 21),
          'X2',
          'Tourner devant ta cage avec le 9 à côté : il te prend le palet.',
        ),
      ),
    ),
    node(
      'X2',
      [
        {
          title: 'Tu tournes…',
          moves: { me: { path: [P(11.8, 24.4)], style: 'carry' }, a1: { path: [P(10.6, 23.4)] } },
        },
        { title: 'Le 9 prend le palet', puck: { type: 'take', by: 'a1' } },
      ],
      end(
        'lost',
        'Palet perdu',
        'Près de ta cage, garde le palet du côté de la bande, loin de l’adversaire.',
      ),
    ),
    node(
      'R2',
      [
        {
          title: 'Tu remontes seul',
          moves: { me: { path: [P(21, 27.5)], style: 'small' }, a2: { path: [P(25.5, 24.5)] } },
        },
      ],
      end(
        'ok',
        'Sortie difficile',
        'Tu es sorti, mais le 8 t’attend. Le 7 était libre : à deux, c’est plus facile.',
      ),
    ),
    node(
      'C',
      [
        {
          title: 'Passe au 7',
          moves: { me: { path: [P(17, 26.5)] }, a1: { path: [P(12, 25.5)] } },
          puck: { type: 'pass', to: 'mate' },
        },
        {
          title: 'Le 7 remonte',
          moves: {
            mate: { path: [P(24, 10.5)], style: 'small' },
            me: { path: [P(25, 25.5)] },
            a2: { path: [P(29.5, 12.8)] },
          },
        },
      ],
      ask(
        'Le 7 remonte avec le palet. Où vas-tu ?',
        choice(
          'support',
          'Je monte le long de la bande',
          'free-space',
          'good',
          P(32, 26),
          'D',
          'Tu restes une solution de passe vers l’avant.',
        ),
        choice(
          'stay',
          'Je reste derrière',
          'wait',
          'risky',
          P(20, 27),
          'R3',
          'Le 7 n’a plus de solution vers l’avant.',
        ),
        choice(
          'toward',
          'Vers le 7',
          'magnet',
          'bad',
          P(23, 15),
          'X3',
          'Collés, le 8 vous gêne tous les deux.',
        ),
      ),
    ),
    node(
      'X3',
      [
        {
          title: 'Tu vas vers le 7…',
          moves: { me: { path: [P(25, 13.5)] }, a2: { path: [P(26.4, 11.4)] } },
        },
        { title: 'Le 8 prend le palet', puck: { type: 'take', by: 'a2' } },
      ],
      end(
        'lost',
        'Palet perdu',
        'Écartez-vous : deux joueurs collés, c’est une seule solution de passe.',
      ),
    ),
    node(
      'R3',
      [
        {
          title: 'Le 7 est bloqué',
          moves: {
            mate: { path: [P(26.5, 10.3)], style: 'protect' },
            a2: { path: [P(28.6, 11.4)] },
          },
        },
      ],
      end('ok', 'Attaque bloquée', 'Le 7 garde le palet mais n’a personne à qui passer.'),
    ),
    node(
      'D',
      [
        {
          title: 'Le 7 te passe le palet',
          moves: { me: { path: [P(32, 25.5)] }, a2: { path: [P(29, 14)] } },
          puck: { type: 'pass', to: 'me', delay: 0.6 },
        },
        {
          title: 'Tu files vers la zone',
          moves: { me: { path: [P(40, 24)], style: 'small' }, a2: { path: [P(32, 18)] } },
        },
      ],
      end(
        'win',
        'Sortie de zone réussie !',
        'Protéger, partager, soutenir : vous êtes sortis de la zone avec le palet.',
      ),
    ),
  ],
});
