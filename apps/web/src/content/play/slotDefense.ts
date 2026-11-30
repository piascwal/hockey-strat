import { P, ally, goalie, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('enclave');

/** Devant ma cage : surveiller l'adversaire seul, couper la passe, sortir par la bande. 3 moments de choix. */
export const slotDefense = playTree({
  id: 'play-slot-defense',
  title: 'Devant ma cage',
  description:
    'Le 9 a le palet dans ton coin, le 8 attend devant ta cage. Protège ta cage, puis sors le palet.',
  tags: ['défense', 'devant la cage', 'erreur fréquente'],
  level: 2,
  surface: 'ice',
  players: [
    goalie('g-home', 'home', P(5.2, 15)),
    me(P(15, 19.5)),
    ally('mate', '7', P(10, 26), { facing: Math.PI }),
    opp('a1', '9', P(6, 25.5), { facing: 0 }),
    opp('a2', '8', P(12.5, 16), { facing: Math.PI }),
  ],
  puck: { carrier: 'a1' },
  start: 'A',
  nodes: [
    node(
      'A',
      [
        {
          title: 'Le 9 a le palet dans ton coin',
          moves: { a1: { path: [P(7, 26.3)], style: 'carry' }, mate: { path: [P(9, 26.8)] } },
        },
      ],
      ask(
        'Le 7 est sur le 9. Le 8 attend seul devant ta cage. Où vas-tu ?',
        choice(
          'mark',
          'Entre le 8 et ma cage',
          'shield',
          'good',
          P(10, 16),
          'B',
          'Entre le 8 et ta cage, crosse sur la glace : il n’est plus seul.',
        ),
        choice(
          'watch',
          'Je regarde le palet',
          'eye',
          'risky',
          P(16, 23),
          'R1',
          'Tu ne vois plus le 8 : il est libre devant ta cage.',
        ),
        choice(
          'corner',
          'Je vais aussi dans le coin',
          'magnet',
          'bad',
          P(10, 23),
          'X1',
          'Deux dans le coin, personne devant ta cage : le 8 est seul.',
        ),
      ),
    ),
    node(
      'X1',
      [
        {
          title: 'Tu vas dans le coin…',
          moves: {
            me: { path: [P(10.5, 23)] },
            a2: { path: [P(10, 15.6)] },
            'g-home': { path: [P(5, 17.4)] },
          },
          puck: { type: 'pass', to: 'a2', delay: 0.8 },
        },
        {
          title: 'But adverse',
          moves: { 'g-home': { path: [P(5, 17.4)] } },
          puck: { type: 'shot', target: P(3.3, 14.2) },
        },
      ],
      end(
        'lost',
        'But encaissé',
        'Quand un partenaire est déjà sur le porteur, toi tu surveilles devant la cage.',
      ),
    ),
    node(
      'R1',
      [
        {
          title: 'Le 8 se démarque',
          moves: { me: { path: [P(15.5, 21)] }, a2: { path: [P(10.5, 14.5)] } },
          puck: { type: 'pass', to: 'a2', delay: 0.5 },
        },
        { title: 'Il tire', puck: { type: 'shot', target: P(4.3, 14.8) } },
        { title: 'Arrêt de ton gardien', puck: { type: 'take', by: 'g-home' } },
      ],
      end('saved', 'Ton gardien sauve l’équipe', 'Regarde le palet ET le joueur devant ta cage.'),
    ),
    node(
      'B',
      [
        {
          title: 'Tu te places devant ta cage',
          moves: {
            me: { path: [P(10, 17.5)] },
            a1: { path: [P(8, 26.6)], style: 'small' },
            mate: { path: [P(9.5, 25.8)] },
          },
        },
      ],
      ask(
        'Le 9 veut passer au 8. Que fais-tu ?',
        choice(
          'lane',
          'Crosse dans la ligne de passe',
          'stick',
          'good',
          P(9.5, 20),
          'C',
          'Ta crosse coupe la passe : tu récupères le palet.',
        ),
        choice(
          'goalie',
          'Je colle mon gardien',
          'net',
          'risky',
          P(6, 15),
          'R2',
          'Le 8 est libre de recevoir et de tirer.',
        ),
        choice(
          'push',
          'Je pousse le 8',
          'forbidden',
          'bad',
          P(14, 16),
          'X2',
          'Charge interdite : pénalité, et le 8 marque.',
        ),
      ),
    ),
    node(
      'X2',
      [
        {
          title: 'Tu pousses le 8…',
          moves: {
            me: { path: [P(11.6, 17.4)] },
            a2: { path: [P(10.4, 14.4)] },
            'g-home': { path: [P(5, 17.4)] },
          },
          puck: { type: 'pass', to: 'a2', delay: 0.6 },
        },
        {
          title: 'But adverse',
          moves: { 'g-home': { path: [P(5, 17.4)] } },
          puck: { type: 'shot', target: P(3.3, 14.2) },
        },
      ],
      end('lost', 'But encaissé', 'On ne pousse pas : on se place et on joue avec la crosse.'),
    ),
    node(
      'R2',
      [
        {
          title: 'Tu recules sur ton gardien',
          moves: { me: { path: [P(7, 16.5)] } },
          puck: { type: 'pass', to: 'a2' },
        },
        { title: 'Le 8 tire', puck: { type: 'shot', target: P(4.3, 15.2) } },
        { title: 'Arrêt de ton gardien', puck: { type: 'take', by: 'g-home' } },
      ],
      end(
        'saved',
        'Ton gardien sauve l’équipe',
        'Reste devant le 8, la crosse dans la ligne de passe.',
      ),
    ),
    node(
      'C',
      [
        {
          title: 'Tu coupes la passe',
          moves: { me: { path: [P(9.8, 19.2)] } },
          puck: { type: 'pass', to: 'me', delay: 0.4 },
        },
      ],
      ask(
        'Tu as le palet, juste devant ta cage ! Que fais-tu ?',
        choice(
          'boards',
          'Le long de la bande',
          'shield',
          'good',
          P(14, 26),
          'D',
          'Tu protèges le palet et tu sors par la bande, loin de ta cage.',
        ),
        choice(
          'middle',
          'Je dégage au milieu',
          'shot',
          'bad',
          P(15, 15),
          'X3',
          'Au milieu, le 8 récupère et tire.',
        ),
        choice(
          'goalie',
          'Je redonne au gardien',
          'goalie',
          'bad',
          P(5, 18),
          'X4',
          'Le 8 est à côté : le palet traîne devant ta cage.',
        ),
      ),
    ),
    node(
      'D',
      [
        {
          title: 'Tu sors par la bande',
          moves: {
            me: { path: [P(13, 22.5), P(18, 25.5)], style: 'protect' },
            a2: { path: [P(12, 19)] },
          },
        },
        {
          title: 'Passe au 7',
          moves: { mate: { path: [P(14, 27)] } },
          puck: { type: 'pass', to: 'mate' },
        },
      ],
      end(
        'win',
        'Défense réussie !',
        'Surveiller devant la cage, couper la passe, sortir par la bande : parfait.',
      ),
    ),
    node(
      'X3',
      [
        {
          title: 'Tu dégages au milieu…',
          moves: { a2: { path: [P(13, 16.5)] }, 'g-home': { path: [P(5, 17.4)] } },
          puck: { type: 'pass', to: 'a2' },
        },
        {
          title: 'But adverse',
          moves: { 'g-home': { path: [P(5, 17.4)] } },
          puck: { type: 'shot', target: P(3.3, 14.2) },
        },
      ],
      end('lost', 'But encaissé', 'Devant ta cage, jamais au milieu : la bande.'),
    ),
    node(
      'X4',
      [
        {
          title: 'Tu redonnes au gardien…',
          moves: { a2: { path: [P(8, 15.8)] } },
          puck: { type: 'pass', to: 'g-home' },
        },
        {
          title: 'Le palet lui échappe',
          moves: { 'g-home': { path: [P(5, 13.6)] } },
          puck: { type: 'take', by: 'a2' },
        },
        {
          title: 'But adverse',
          moves: { 'g-home': { path: [P(5, 13.6)] } },
          puck: { type: 'shot', target: P(3.3, 15.8) },
        },
      ],
      end(
        'lost',
        'But encaissé',
        'Avec un adversaire tout près, ne rends jamais le palet à ton gardien.',
      ),
    ),
  ],
});
