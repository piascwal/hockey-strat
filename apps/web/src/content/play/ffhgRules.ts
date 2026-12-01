import { P, ally, goalie, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('regles');

/**
 * Les règles du tiers de glace (cahiers des charges FFHG U9 / U11 / U13) en une action :
 * pas de hors-jeu, on laisse le gardien tranquille, pas de charge, changement à la sonnerie.
 */
export const ffhgRules = playTree({
  id: 'play-ffhg-rules',
  title: 'Les règles du tiers de glace',
  description: 'Pas de hors-jeu, respect du gardien, pas de charge, changement à la sonnerie.',
  tags: ['FFHG', 'règles', 'tiers de glace'],
  level: 1,
  surface: 'ice-third',
  players: [
    me(P(9, 13)),
    ally('mate', '7', P(21.5, 5.5)),
    opp('d1', '4', P(17.5, 12.5)),
    opp('a2', '5', P(23, 17)),
    goalie('g-away', 'away', P(26.4, 10)),
  ],
  puck: { carrier: 'me' },
  start: 'A',
  nodes: [
    node(
      'A',
      [
        {
          title: 'Tu sors de ta zone',
          moves: { me: { path: [P(12, 13)], style: 'small' }, d1: { path: [P(15.5, 14.8)] } },
        },
      ],
      ask(
        'Le 7 est déjà de l’autre côté de la ligne du milieu. Tu peux lui passer ?',
        choice(
          'pass',
          'Oui, je lui passe',
          'pass',
          'good',
          P(18, 8),
          'B',
          'Sur le tiers de glace, il n’y a pas de hors-jeu : la passe est permise.',
        ),
        choice(
          'wait',
          'Non, il est hors-jeu',
          'forbidden',
          'bad',
          P(12, 17),
          'X1',
          'Il n’y a pas de hors-jeu en U9 / U11 : pendant que tu hésites, le 4 arrive.',
        ),
      ),
    ),
    node(
      'X1',
      [
        { title: 'Tu hésites…', moves: { d1: { path: [P(13.6, 13.4)] } } },
        { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
      ],
      end(
        'lost',
        'Palet perdu',
        'Pas de hors-jeu sur le tiers de glace : la passe vers l’avant est permise.',
      ),
    ),
    node(
      'B',
      [
        {
          title: 'Passe au 7',
          moves: { mate: { path: [P(23, 7)] }, me: { path: [P(17, 11.5)] } },
          puck: { type: 'pass', to: 'mate' },
        },
        {
          title: 'Le 7 tire',
          moves: { me: { path: [P(22, 13.5)] } },
          puck: { type: 'shot', target: P(26.9, 10.3) },
        },
        { title: 'Le gardien bloque le palet', puck: { type: 'take', by: 'g-away' } },
      ],
      ask(
        'Le gardien tient le palet devant sa cage. Que fais-tu ?',
        choice(
          'back',
          'Je m’écarte',
          'arrow-left',
          'good',
          P(19, 15),
          'C',
          'Quand le gardien tient le palet, on ne le touche pas et on n’entre pas dans sa zone.',
        ),
        choice(
          'push',
          'Je pousse pour marquer',
          'forbidden',
          'bad',
          P(25, 11.5),
          'X2',
          'On ne pousse ni le gardien ni le palet qu’il tient : c’est dangereux et le but ne compterait pas.',
        ),
      ),
    ),
    node(
      'X2',
      [{ title: 'Tu fonces sur le gardien…', moves: { me: { path: [P(25, 11.4)] } } }],
      end('lost', 'Pénalité', 'Le gardien est protégé : quand il tient le palet, on s’écarte.'),
    ),
    node(
      'C',
      [
        {
          title: 'Tu t’écartes',
          moves: { me: { path: [P(19, 15.5)] }, d1: { path: [P(13, 11)] } },
        },
        {
          title: 'Le gardien relance au 5',
          moves: { a2: { path: [P(22, 17.5)] } },
          puck: { type: 'pass', to: 'a2' },
        },
        {
          title: 'Le 5 longe la bande',
          moves: { a2: { path: [P(17.5, 18.2)], style: 'small' }, me: { path: [P(17.4, 16)] } },
        },
      ],
      ask(
        'Le 5 longe la bande avec le palet. Comment le récupérer ?',
        choice(
          'stick',
          'Crosse sur le palet',
          'stick',
          'good',
          P(16, 19),
          'D',
          'On joue le palet avec la crosse : les charges sont interdites jusqu’en U13.',
        ),
        choice(
          'check',
          'Je le pousse contre la bande',
          'forbidden',
          'bad',
          P(18, 19.5),
          'X3',
          'Charge interdite : pénalité, et il garde le palet.',
        ),
      ),
    ),
    node(
      'X3',
      [
        {
          title: 'Tu le pousses…',
          moves: {
            me: { path: [P(16.8, 16.6)] },
            a2: { path: [P(15.5, 18.6), P(12, 17.5)], style: 'small' },
          },
        },
      ],
      end('lost', 'Pénalité', 'Pas de charge : crosse sur la glace, on vise le palet.'),
    ),
    node(
      'D',
      [
        {
          title: 'Tu prends le palet',
          moves: {
            me: { path: [P(16.4, 16.9)], style: 'protect' },
            a2: { path: [P(16.2, 18.6)], style: 'carry' },
          },
          puck: { type: 'take', by: 'me', delay: 0.4 },
        },
      ],
      ask(
        'Driiing ! La sonnerie du changement retentit.',
        choice(
          'leave',
          'Je laisse le palet et je sors',
          'stop',
          'good',
          P(15, 19.5),
          'E',
          'À la sonnerie, tout le monde change en même temps et on laisse le palet libre.',
        ),
        choice(
          'keep',
          'Je garde le palet',
          'carry',
          'bad',
          P(20, 13),
          'X4',
          'À la sonnerie, on s’arrête : l’arbitre rend le palet à l’adversaire.',
        ),
      ),
    ),
    node(
      'E',
      [
        {
          title: 'Tu laisses le palet et tu sors',
          moves: { me: { path: [P(14.5, 19.2)] } },
          puck: { type: 'loose', path: [P(17, 14.5)] },
        },
      ],
      end(
        'win',
        'Tu connais les règles !',
        'Pas de hors-jeu, respect du gardien, pas de charge, changement à la sonnerie.',
      ),
    ),
    node(
      'X4',
      [
        { title: 'Tu continues…', moves: { me: { path: [P(20, 14)], style: 'small' } } },
        {
          title: 'Coup de sifflet : palet à l’adversaire',
          moves: { d1: { path: [P(21.4, 13.2)] } },
          puck: { type: 'take', by: 'd1' },
        },
      ],
      end('lost', 'Changement raté', 'À la sonnerie, on laisse le palet et on change.'),
    ),
  ],
});
