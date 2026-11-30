import { P, goalie, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('def2c1');

/** Seul contre deux en défense : rester au milieu, couper la passe, gagner le rebond. 3 moments de choix. */
export const defendTwoOnOne = playTree({
  id: 'play-defend-2c1',
  title: 'Seul contre deux',
  description:
    'Deux attaquants arrivent sur toi. Reste au milieu, coupe la passe et aide ton gardien.',
  tags: ['défense', '2 contre 1'],
  level: 2,
  surface: 'ice',
  players: [
    goalie('g-home', 'home', P(5.2, 15)),
    me(P(20, 15)),
    opp('a1', '9', P(34, 19), { facing: Math.PI }),
    opp('a2', '8', P(34, 10), { facing: Math.PI }),
  ],
  puck: { carrier: 'a1' },
  start: 'A',
  nodes: [
    node(
      'A',
      [
        {
          title: 'Ils attaquent à deux',
          moves: {
            a1: { path: [P(27, 19)], style: 'small' },
            a2: { path: [P(27, 10.5)] },
            me: { path: [P(18, 15)], backwards: true },
          },
        },
      ],
      ask(
        'Ils sont deux contre toi. Où te places-tu ?',
        choice(
          'middle',
          'Au milieu, je recule',
          'backwards',
          'good',
          P(14, 15),
          'B',
          'Au milieu, tu gênes à la fois la passe et le porteur.',
        ),
        choice(
          'mark8',
          'Je marque le 8',
          'eye',
          'risky',
          P(22, 10),
          'R1',
          'Le porteur a le champ libre vers ta cage.',
        ),
        choice(
          'rush',
          'Je fonce sur le porteur',
          'arrow-right',
          'bad',
          P(24, 20),
          'X1',
          'Il passe au 8, qui se retrouve seul devant ta cage.',
        ),
      ),
    ),
    node(
      'X1',
      [
        {
          title: 'Tu fonces sur le 9…',
          moves: { me: { path: [P(24.5, 17.6)] }, a2: { path: [P(22, 11)] } },
          puck: { type: 'pass', to: 'a2' },
        },
        {
          title: 'Le 8 est seul',
          moves: {
            a2: { path: [P(11, 13)], style: 'small' },
            'g-home': { path: [P(5, 13.4)], delay: 1.5 },
          },
        },
        {
          title: 'But adverse',
          moves: { 'g-home': { path: [P(5, 13.4)] } },
          puck: { type: 'shot', target: P(3.3, 15.8) },
        },
      ],
      end(
        'lost',
        'But encaissé',
        'Seul contre deux, ne te jette pas sur le porteur : reste au milieu.',
      ),
    ),
    node(
      'R1',
      [
        {
          title: 'Le 9 file vers ta cage',
          moves: { me: { path: [P(19, 11.5)] }, a1: { path: [P(13, 18)], style: 'small' } },
        },
        { title: 'Il tire', puck: { type: 'shot', target: P(4.3, 15.6) } },
        { title: 'Arrêt de ton gardien', puck: { type: 'take', by: 'g-home' } },
      ],
      end('saved', 'Ton gardien sauve l’équipe', 'Au milieu, tu aurais gêné le porteur ET le 8.'),
    ),
    node(
      'B',
      [
        {
          title: 'Tu recules au milieu',
          moves: {
            me: { path: [P(14, 15.3)], backwards: true },
            a1: { path: [P(20, 18.5)], style: 'small' },
            a2: { path: [P(20, 11)] },
          },
        },
      ],
      ask(
        'Le porteur arrive. Que fais-tu ?',
        choice(
          'lane',
          'Crosse dans la ligne de passe',
          'stick',
          'good',
          P(16, 13),
          'C',
          'Ta crosse coupe la passe : il doit tirer de loin et de côté.',
        ),
        choice(
          'net',
          'Je recule jusqu’à ma cage',
          'net',
          'risky',
          P(8, 15),
          'R2',
          'Trop près de ta cage : ils ont le temps de se passer le palet.',
        ),
        choice(
          'rush',
          'Je fonce sur lui',
          'arrow-right',
          'bad',
          P(18, 19),
          'X2',
          'Il passe au 8, seul devant ta cage.',
        ),
      ),
    ),
    node(
      'X2',
      [
        {
          title: 'Tu fonces sur le 9…',
          moves: { me: { path: [P(17.6, 17.4)] }, a2: { path: [P(15, 11.5)] } },
          puck: { type: 'pass', to: 'a2' },
        },
        {
          title: 'But adverse',
          moves: { a2: { path: [P(10, 12.5)], style: 'carry' }, 'g-home': { path: [P(5, 17)] } },
          puck: { type: 'shot', target: P(3.3, 14.2), delay: 0.9 },
        },
      ],
      end(
        'lost',
        'But encaissé',
        'Garde ta crosse dans la ligne de passe et laisse ton gardien s’occuper du tireur.',
      ),
    ),
    node(
      'R2',
      [
        {
          title: 'Ils se passent le palet',
          moves: { me: { path: [P(8.5, 15)], backwards: true }, a2: { path: [P(14, 11.5)] } },
          puck: { type: 'pass', to: 'a2' },
        },
        { title: 'Le 8 tire', puck: { type: 'shot', target: P(4.3, 14.6) } },
        { title: 'Arrêt de ton gardien', puck: { type: 'take', by: 'g-home' } },
      ],
      end(
        'saved',
        'Ton gardien sauve l’équipe',
        'Défends plus haut, au milieu, la crosse dans la ligne de passe.',
      ),
    ),
    node(
      'C',
      [
        {
          title: 'Il doit tirer de loin',
          moves: {
            a1: { path: [P(16.5, 19)], style: 'small' },
            me: { path: [P(13.2, 14.4)] },
            a2: { path: [P(16, 11)] },
          },
        },
        { title: 'Arrêt de ton gardien… rebond !', puck: { type: 'shot', target: P(4.4, 15.8) } },
        { title: 'Le palet rebondit', puck: { type: 'loose', path: [P(8.6, 13.6)] } },
      ],
      ask(
        'Le palet rebondit devant ta cage. Que fais-tu ?',
        choice(
          'take',
          'Je récupère le palet',
          'steal',
          'good',
          P(9, 13),
          'D',
          'Le premier sur le rebond : tu protèges ta cage.',
        ),
        choice(
          'watch',
          'Je regarde le rebond',
          'eye',
          'bad',
          P(14, 17),
          'X3',
          'Le 8 arrive le premier sur le rebond.',
        ),
      ),
    ),
    node(
      'D',
      [
        {
          title: 'Tu récupères le palet',
          moves: { me: { path: [P(9.6, 13.4)], style: 'protect' }, a2: { path: [P(12.4, 11.6)] } },
          puck: { type: 'take', by: 'me', delay: 0.5 },
        },
        {
          title: 'Et tu sors le palet par la bande',
          moves: { me: { path: [P(12, 6.5), P(18, 4)], style: 'protect' } },
        },
      ],
      end(
        'win',
        'Défense réussie !',
        'Au milieu, crosse dans la ligne de passe, puis le rebond : tu as sauvé ton équipe.',
      ),
    ),
    node(
      'X3',
      [
        {
          title: 'Le 8 arrive le premier',
          moves: { a2: { path: [P(9.4, 12.6)] } },
          puck: { type: 'take', by: 'a2' },
        },
        {
          title: 'But adverse',
          moves: { 'g-home': { path: [P(5, 17)] } },
          puck: { type: 'shot', target: P(3.3, 14.2), delay: 0.4 },
        },
      ],
      end('lost', 'But encaissé', 'Après un arrêt, le rebond est pour le plus rapide : vas-y !'),
    ),
  ],
});
