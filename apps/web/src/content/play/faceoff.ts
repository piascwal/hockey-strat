import { P, ally, goalie, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('engagement');

/** Engagement au centre : gagner le palet vers un partenaire, puis se démarquer. 2 moments de choix. */
export const faceoff = playTree({
  id: 'play-faceoff',
  title: 'Engagement au centre',
  description: 'L’arbitre lâche le palet. Gagne l’engagement et lance l’attaque avec le 7.',
  tags: ['attaque', 'engagement', 'jeu sans palet'],
  level: 1,
  surface: 'ice',
  players: [
    me(P(29.2, 15)),
    ally('mate', '7', P(26, 10)),
    opp('a1', '9', P(30.8, 15), { facing: Math.PI }),
    opp('a2', '8', P(34, 20), { facing: Math.PI }),
    goalie('g-away', 'away', P(54.8, 15)),
  ],
  puck: { pos: P(30, 15) },
  start: 'A',
  nodes: [
    node(
      'A',
      [{ title: 'L’arbitre lâche le palet', duration: 0.9 }],
      ask(
        'Engagement ! Que fais-tu ?',
        choice(
          'back',
          'Je le gagne vers le 7',
          'pass',
          'good',
          P(26, 11),
          'B',
          'Tu tires le palet en arrière vers ton partenaire : vous l’avez.',
        ),
        choice(
          'forward',
          'Je pousse vers l’avant',
          'arrow-up',
          'risky',
          P(35, 15),
          'R1',
          'Le palet part tout seul : c’est à qui y arrive le premier.',
        ),
        choice(
          'wait',
          'J’attends',
          'wait',
          'bad',
          P(29, 19),
          'X1',
          'Le 9 est plus rapide : il gagne l’engagement.',
        ),
      ),
    ),
    node(
      'X1',
      [
        { title: 'Le 9 gagne l’engagement', puck: { type: 'take', by: 'a1' } },
        {
          title: 'Ils partent à l’attaque',
          moves: { a1: { path: [P(31.5, 18.5), P(24, 19.5)], style: 'small' } },
        },
      ],
      end(
        'lost',
        'Engagement perdu',
        'À l’engagement, sois prêt : crosse sur la glace, les yeux sur le palet.',
      ),
    ),
    node(
      'R1',
      [
        { title: 'Le palet part devant', puck: { type: 'loose', path: [P(35.5, 16.5)] } },
        {
          title: 'Le 8 le récupère',
          moves: { a2: { path: [P(35.2, 18.4)] } },
          puck: { type: 'take', by: 'a2' },
        },
      ],
      end(
        'ok',
        'Palet disputé',
        'Ça aurait pu marcher, mais le 8 était plus près. Vers un partenaire, c’est plus sûr.',
      ),
    ),
    node(
      'B',
      [
        {
          title: 'Tu gagnes vers le 7',
          puck: { type: 'loose', path: [P(26.6, 10.9)], pickup: 'mate' },
        },
      ],
      ask(
        'Le 7 a le palet. Où vas-tu ?',
        choice(
          'space',
          'Dans l’espace libre',
          'free-space',
          'good',
          P(36, 8),
          'C',
          'Tu files vers l’avant, là où il n’y a personne : le 7 a une solution.',
        ),
        choice(
          'stay',
          'Je reste au centre',
          'wait',
          'risky',
          P(29, 19),
          'R2',
          'Le 9 est sur toi : tu n’es pas une solution de passe.',
        ),
        choice(
          'toward',
          'Vers le 7',
          'magnet',
          'bad',
          P(25, 13),
          'X2',
          'Collés, le 9 vous gêne tous les deux.',
        ),
      ),
    ),
    node(
      'X2',
      [
        {
          title: 'Tu vas vers le 7…',
          moves: { me: { path: [P(27, 12)] }, a1: { path: [P(27.6, 10.2)] } },
        },
        { title: 'Le 9 prend le palet', puck: { type: 'take', by: 'a1' } },
      ],
      end('lost', 'Palet perdu', 'Sans le palet, écarte-toi pour être une solution.'),
    ),
    node(
      'R2',
      [
        {
          title: 'Le 7 garde le palet',
          moves: { mate: { path: [P(28, 8)], style: 'protect' }, a1: { path: [P(29.8, 12)] } },
        },
      ],
      end('ok', 'Attaque ralentie', 'Le 7 garde le palet, mais il n’a personne à qui passer.'),
    ),
    node(
      'C',
      [
        {
          title: 'Tu files dans l’espace libre',
          moves: { me: { path: [P(33, 9), P(37, 7.5)] }, a1: { path: [P(29, 13)] } },
        },
        { title: 'Le 7 te passe le palet', puck: { type: 'pass', to: 'me' } },
        {
          title: 'Vous attaquez',
          moves: { me: { path: [P(44, 8.5)], style: 'small' }, mate: { path: [P(36, 13)] } },
        },
      ],
      end(
        'win',
        'Engagement gagné !',
        'Gagner vers un partenaire, puis se démarquer vers l’avant : l’attaque est lancée.',
      ),
    ),
  ],
});
