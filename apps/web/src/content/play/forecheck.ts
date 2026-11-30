import { P, ally, goalie, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('pressing');

/** Récupérer tout de suite après la perte : presser, couper la passe, servir le partenaire. 3 moments de choix. */
export const forecheck = playTree({
  id: 'play-forecheck',
  title: 'Récupérer tout de suite',
  description: 'Vous perdez le palet dans la zone adverse. Récupère-le avant qu’ils ressortent.',
  tags: ['défense', 'récupérer', 'pressing'],
  level: 2,
  surface: 'ice',
  players: [
    me(P(46, 23)),
    ally('mate', '7', P(40, 12)),
    opp('a1', '9', P(54, 25), { facing: Math.PI }),
    opp('a2', '8', P(38, 20)),
    goalie('g-away', 'away', P(54.8, 15)),
  ],
  puck: { carrier: 'a1' },
  start: 'A',
  nodes: [
    node(
      'A',
      [
        {
          title: 'Le 9 récupère le palet dans son coin',
          moves: { a1: { path: [P(53, 26)], style: 'carry' } },
        },
      ],
      ask(
        'Vous avez perdu le palet. Que fais-tu ?',
        choice(
          'press',
          'Je presse tout de suite',
          'steal',
          'good',
          P(52, 25),
          'B',
          'Tout de suite, avant qu’il lève la tête !',
        ),
        choice(
          'back',
          'Je recule au centre',
          'backwards',
          'risky',
          P(40, 20),
          'R1',
          'Tu protèges le centre, mais il sort tranquillement.',
        ),
        choice(
          'watch',
          'Je regarde',
          'eye',
          'bad',
          P(46, 27),
          'X1',
          'Il a tout le temps : il passe au 8 et ils attaquent.',
        ),
      ),
    ),
    node(
      'X1',
      [
        { title: 'Il a tout le temps', moves: { a1: { path: [P(50, 27)], style: 'small' } } },
        { title: 'Passe au 8', puck: { type: 'pass', to: 'a2' } },
        {
          title: 'Ils repartent à l’attaque',
          moves: { a2: { path: [P(30, 20)], style: 'small' } },
        },
      ],
      end(
        'lost',
        'Palet perdu',
        'Quand on perd le palet, on presse tout de suite : c’est là qu’il est le plus facile à reprendre.',
      ),
    ),
    node(
      'R1',
      [
        {
          title: 'Tu recules',
          moves: {
            me: { path: [P(41, 19.5)], backwards: true },
            a1: { path: [P(47, 27)], style: 'small' },
          },
        },
        { title: 'Passe au 8', puck: { type: 'pass', to: 'a2' } },
      ],
      end(
        'ok',
        'Bien placé',
        'Ils sortent de leur zone, mais tu es prêt à défendre. Presser tout de suite pouvait récupérer le palet.',
      ),
    ),
    node(
      'B',
      [
        {
          title: 'Tu presses',
          moves: {
            me: { path: [P(50.5, 24.3)] },
            a1: { path: [P(51, 27.2)], style: 'small' },
            mate: { path: [P(46, 14)] },
          },
        },
      ],
      ask(
        'Il veut faire la passe au 8. Que fais-tu ?',
        choice(
          'lane',
          'Je coupe la ligne de passe',
          'stick',
          'good',
          P(45, 24),
          'C',
          'Ta crosse entre lui et le 8 : la passe est impossible.',
        ),
        choice(
          'follow',
          'Je le suis',
          'arrow-left',
          'risky',
          P(51, 28),
          'R2',
          'Il garde la main : il finit par passer.',
        ),
        choice(
          'charge',
          'Je le charge',
          'forbidden',
          'bad',
          P(52, 27),
          'X2',
          'Charge interdite : pénalité, et il s’échappe.',
        ),
      ),
    ),
    node(
      'X2',
      [
        {
          title: 'Tu le charges…',
          moves: { me: { path: [P(51, 26.6)] }, a1: { path: [P(46, 28)], style: 'small' } },
        },
        { title: 'Passe au 8', puck: { type: 'pass', to: 'a2' } },
      ],
      end('lost', 'Palet perdu', 'Pas de charge : coupe plutôt la ligne de passe avec ta crosse.'),
    ),
    node(
      'R2',
      [
        {
          title: 'Tu le suis',
          moves: { me: { path: [P(49, 25.6)] }, a1: { path: [P(46, 27.6)], style: 'small' } },
        },
        { title: 'Passe au 8', puck: { type: 'pass', to: 'a2' } },
      ],
      end(
        'ok',
        'Passe réussie… pour eux',
        'Tu l’as gêné, mais en coupant la ligne de passe tu récupérais le palet.',
      ),
    ),
    node(
      'C',
      [
        {
          title: 'Tu coupes la passe',
          moves: {
            me: { path: [P(46, 25.5)] },
            a1: { path: [P(49, 27.6)], style: 'small' },
            mate: { path: [P(49, 15.5)] },
          },
          puck: { type: 'pass', to: 'me', delay: 0.9 },
        },
      ],
      ask(
        'Tu as intercepté le palet ! Le 7 est devant la cage.',
        choice(
          'pass',
          'Passe au 7',
          'pass',
          'good',
          P(50, 15),
          'D',
          'Le 7 est seul devant la cage.',
        ),
        choice(
          'shoot',
          'Je tire',
          'shot',
          'risky',
          P(56, 17),
          'R3',
          'Tir de loin et de côté : arrêt du gardien.',
        ),
        choice(
          'dribble',
          'Je dribble le 9',
          'wave-wide',
          'bad',
          P(49, 27),
          'X3',
          'Le 9 te reprend le palet.',
        ),
      ),
    ),
    node(
      'D',
      [
        { title: 'Passe au 7', puck: { type: 'pass', to: 'mate' } },
        {
          title: 'BUT du 7 !',
          moves: { 'g-away': { path: [P(55.4, 16.8)] } },
          puck: { type: 'shot', target: P(56.3, 14.3) },
        },
      ],
      end(
        'goal',
        'BUT !',
        'Presser, couper la passe, servir le partenaire : récupérer vite, ça marque !',
      ),
    ),
    node(
      'R3',
      [
        { title: 'Tu tires', puck: { type: 'shot', target: P(55.2, 15.8) } },
        { title: 'Arrêt du gardien', puck: { type: 'take', by: 'g-away' } },
      ],
      end(
        'saved',
        'Arrêt du gardien',
        'Le 7 était seul devant la cage : la passe était meilleure.',
      ),
    ),
    node(
      'X3',
      [
        {
          title: 'Tu dribbles…',
          moves: { me: { path: [P(47.9, 26.2)], style: 'wide' }, a1: { path: [P(49.2, 27.4)] } },
        },
        { title: 'Le 9 reprend le palet', puck: { type: 'take', by: 'a1' } },
      ],
      end('lost', 'Palet perdu', 'Après une interception, joue simple : le partenaire libre.'),
    ),
  ],
});
