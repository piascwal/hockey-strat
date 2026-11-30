import { P, ally, goalie, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('repli');

/** Repli défensif : revenir, se placer entre le porteur et la cage, récupérer, relancer. 5 moments de choix. */
export const backcheck = playTree({
  id: 'play-backcheck',
  title: 'Repli défensif',
  description:
    'Ton équipe perd le palet en attaque. Reviens défendre, récupère le palet et relance.',
  tags: ['défense', 'repli', 'récupérer'],
  level: 3,
  surface: 'ice',
  players: [
    goalie('g-home', 'home', P(5.2, 15)),
    me(P(41, 9)),
    ally('mate', '7', P(45, 20)),
    opp('a1', '9', P(46.5, 18), { facing: Math.PI }),
    opp('a2', '8', P(40, 24), { facing: Math.PI }),
    goalie('g-away', 'away', P(54.8, 15)),
  ],
  puck: { carrier: 'mate' },
  start: 'A',
  nodes: [
    node(
      'A',
      [
        { title: 'Le 9 prend le palet au 7', puck: { type: 'take', by: 'a1' } },
        {
          title: 'Il part vers ta cage',
          moves: { a1: { path: [P(36, 16.5)], style: 'small' }, a2: { path: [P(33, 23)] } },
        },
      ],
      ask(
        'Vous avez perdu le palet. Que fais-tu ?',
        choice(
          'back',
          'Je reviens défendre',
          'arrow-left',
          'good',
          P(30, 10),
          'B',
          'Tout le monde défend : tu rentres vite entre le palet et ta cage.',
        ),
        choice(
          'chase',
          'Je le poursuis par derrière',
          'steal',
          'risky',
          P(38, 14),
          'R1',
          'Tu le gênes, mais par derrière il garde de l’avance.',
        ),
        choice(
          'stay',
          'Je reste en attaque',
          'wait',
          'bad',
          P(47, 9),
          'X1',
          'Il n’y a pas de poste fixe : seul contre ton gardien, le 9 marque.',
        ),
      ),
    ),
    node(
      'X1',
      [
        { title: 'Le 9 file seul', moves: { a1: { path: [P(12, 15.5)], style: 'small' } } },
        {
          title: 'But adverse',
          moves: { 'g-home': { path: [P(5.1, 16.4)] } },
          puck: { type: 'shot', target: P(3.3, 14.2) },
        },
      ],
      end('lost', 'But encaissé', 'Quand on perd le palet, tout le monde revient défendre.'),
    ),
    node(
      'R1',
      [
        {
          title: 'Tu le poursuis',
          moves: { me: { path: [P(30, 15.5)] }, a1: { path: [P(16, 16)], style: 'small' } },
        },
        { title: 'Il tire', puck: { type: 'shot', target: P(4.3, 15.3) } },
        { title: 'Arrêt de ton gardien', puck: { type: 'take', by: 'g-home' } },
      ],
      end(
        'saved',
        'Ton gardien sauve l’équipe',
        'En revenant vite DEVANT le 9, tu pouvais l’empêcher de tirer.',
      ),
    ),
    node(
      'B',
      [
        {
          title: 'Tu reviens vite',
          moves: {
            me: { path: [P(33, 11), P(24, 13)] },
            a1: { path: [P(28, 16.5)], style: 'small' },
            a2: { path: [P(26, 23)] },
            mate: { path: [P(32, 9)] },
          },
        },
      ],
      ask(
        'Tu es revenu devant le 9. Où te places-tu ?',
        choice(
          'between',
          'Entre lui et ma cage',
          'shield',
          'good',
          P(18, 15),
          'C',
          'Entre le palet et ta cage : il ne peut pas aller tout droit au but.',
        ),
        choice(
          'watch8',
          'Je surveille le 8',
          'eye',
          'risky',
          P(22, 22),
          'R2',
          'Le 8 est loin : le danger, c’est le 9 qui a le palet.',
        ),
        choice(
          'charge',
          'Je le charge',
          'forbidden',
          'bad',
          P(27, 16),
          'X2',
          'Pas de charge (interdit jusqu’en U13) : il t’évite et file au but.',
        ),
      ),
    ),
    node(
      'X2',
      [
        {
          title: 'Tu le charges…',
          moves: {
            me: { path: [P(27.2, 15.4)] },
            a1: { path: [P(27, 19.5), P(18, 18), P(10, 16)], style: 'small' },
          },
        },
        {
          title: 'But adverse',
          moves: { 'g-home': { path: [P(5.1, 16.6)] } },
          puck: { type: 'shot', target: P(3.3, 14.2) },
        },
      ],
      end(
        'lost',
        'But encaissé',
        'On ne charge pas : on reste entre le porteur et la cage, crosse sur la glace.',
      ),
    ),
    node(
      'R2',
      [
        {
          title: 'Tu vas vers le 8',
          moves: {
            me: { path: [P(21, 21)], speed: 4.5 },
            a1: { path: [P(14, 16)], style: 'small' },
          },
        },
        { title: 'Le 9 tire', puck: { type: 'shot', target: P(4.3, 15.2) } },
        { title: 'Arrêt de ton gardien', puck: { type: 'take', by: 'g-home' } },
      ],
      end('saved', 'Ton gardien sauve l’équipe', 'Occupe-toi d’abord du joueur qui a le palet.'),
    ),
    node(
      'C',
      [
        {
          title: 'Tu recules face à lui',
          moves: {
            me: { path: [P(17, 14.5)], backwards: true },
            a1: { path: [P(22, 18.5)], style: 'small' },
            mate: { path: [P(22, 9.5)] },
          },
        },
      ],
      ask(
        'Il part sur l’extérieur.',
        choice(
          'escort',
          'Je l’accompagne vers la bande',
          'shield',
          'good',
          P(15, 22),
          'D',
          'Tu restes à l’intérieur et tu le pousses vers la bande, loin de ta cage.',
        ),
        choice(
          'net',
          'Je fonce devant ma cage',
          'net',
          'risky',
          P(8, 15),
          'R3',
          'Tu protèges la cage, mais tu lui laisses tout l’espace pour tirer.',
        ),
        choice(
          'dive',
          'Je plonge sur le palet',
          'forbidden',
          'bad',
          P(21, 18),
          'X3',
          'En plongeant, tu es par terre : il passe et tire.',
        ),
      ),
    ),
    node(
      'X3',
      [
        {
          title: 'Tu plonges…',
          moves: {
            me: { path: [P(20.5, 17.5)] },
            a1: { path: [P(19, 22), P(12, 19), P(9, 16.5)], style: 'small' },
            'g-home': { path: [P(5, 17.4)], delay: 1.5 },
          },
        },
        {
          title: 'But adverse',
          moves: { 'g-home': { path: [P(5, 17.4)] } },
          puck: { type: 'shot', target: P(3.3, 14.15) },
        },
      ],
      end(
        'lost',
        'But encaissé',
        'Reste debout et crosse sur la glace : un défenseur par terre ne défend plus.',
      ),
    ),
    node(
      'R3',
      [
        {
          title: 'Tu recules devant ta cage',
          moves: { me: { path: [P(8.5, 15)] }, a1: { path: [P(13, 20)], style: 'small' } },
        },
        { title: 'Il tire', puck: { type: 'shot', target: P(4.3, 15.6) } },
        { title: 'Arrêt de ton gardien', puck: { type: 'take', by: 'g-home' } },
      ],
      end(
        'saved',
        'Ton gardien sauve l’équipe',
        'En l’accompagnant vers la bande, il n’aurait même pas pu tirer.',
      ),
    ),
    node(
      'D',
      [
        {
          title: 'Il est coincé contre la bande',
          moves: {
            me: { path: [P(15, 19.8)], backwards: true },
            a1: { path: [P(15.8, 23.4)], style: 'carry' },
          },
        },
      ],
      ask(
        'Il n’a plus de place. Que fais-tu ?',
        choice(
          'take',
          'Crosse sur le palet',
          'stick',
          'good',
          P(16, 24),
          'E',
          'Crosse sur la glace, tu vas chercher le palet : récupérer !',
        ),
        choice(
          'wait',
          'J’attends',
          'wait',
          'risky',
          P(11, 18),
          'R4',
          'Il a le temps de lever la tête et de passer au 8.',
        ),
        choice(
          'push',
          'Je le pousse contre la bande',
          'forbidden',
          'bad',
          P(17, 25),
          'X4',
          'Charge interdite : pénalité, et il garde le palet.',
        ),
      ),
    ),
    node(
      'X4',
      [
        {
          title: 'Tu le pousses…',
          moves: {
            me: { path: [P(15.6, 22.4)] },
            a1: { path: [P(12, 24), P(8, 20)], style: 'small' },
          },
        },
        {
          title: 'But adverse',
          moves: { 'g-home': { path: [P(5, 14.4)] } },
          puck: { type: 'shot', target: P(3.3, 15.75) },
        },
      ],
      end('lost', 'But encaissé', 'Pas de charge : on joue le palet avec la crosse.'),
    ),
    node(
      'R4',
      [
        {
          title: 'Il passe au 8',
          moves: { a2: { path: [P(20, 21)] } },
          puck: { type: 'pass', to: 'a2' },
        },
        { title: 'Le 8 tire', puck: { type: 'shot', target: P(4.3, 15.2) } },
        { title: 'Arrêt de ton gardien', puck: { type: 'take', by: 'g-home' } },
      ],
      end(
        'saved',
        'Ton gardien sauve l’équipe',
        'Quand il n’a plus de place, c’est le moment d’aller chercher le palet.',
      ),
    ),
    node(
      'E',
      [
        {
          title: 'Tu récupères le palet',
          moves: {
            me: { path: [P(15.4, 21.4)], style: 'protect' },
            a1: { path: [P(15.9, 23.6)], style: 'carry' },
          },
          puck: { type: 'take', by: 'me', delay: 0.4 },
        },
      ],
      ask(
        'Le palet est à toi ! Le 7 est revenu.',
        choice(
          'pass',
          'Passe au 7',
          'pass',
          'good',
          P(21, 11),
          'F',
          'Tu relances vers ton partenaire, loin des adversaires.',
        ),
        choice(
          'protect',
          'Je protège le long de la bande',
          'shield',
          'risky',
          P(14, 26),
          'R5',
          'Tu gardes le palet, mais le 9 reste sur toi.',
        ),
        choice(
          'clear',
          'Je dégage devant ma cage',
          'shot',
          'bad',
          P(9, 16),
          'X5',
          'Devant ta cage, le 8 récupère et tire.',
        ),
      ),
    ),
    node(
      'F',
      [
        {
          title: 'Passe au 7',
          moves: { me: { path: [P(17, 18.5)], style: 'protect' } },
          puck: { type: 'pass', to: 'mate' },
        },
        {
          title: 'Le 7 relance',
          moves: { mate: { path: [P(29, 9)], style: 'small' }, me: { path: [P(24, 17)] } },
        },
      ],
      end(
        'win',
        'Palet récupéré !',
        'Revenir, se placer entre le porteur et la cage, récupérer, relancer : c’est le repli défensif.',
      ),
    ),
    node(
      'R5',
      [
        {
          title: 'Tu protèges le palet',
          moves: { me: { path: [P(20, 26.5)], style: 'protect' }, a1: { path: [P(17, 26.8)] } },
        },
      ],
      end(
        'ok',
        'Palet gardé',
        'Tu as le palet, mais le 9 te colle. La passe au 7 était plus sûre.',
      ),
    ),
    node(
      'X5',
      [
        {
          title: 'Le 8 récupère',
          moves: { a2: { path: [P(12, 18)] } },
          puck: { type: 'pass', to: 'a2' },
        },
        {
          title: 'But adverse',
          moves: { 'g-home': { path: [P(5, 16.9)] } },
          puck: { type: 'shot', target: P(3.3, 14.2) },
        },
      ],
      end(
        'lost',
        'But encaissé',
        'Ne dégage jamais au milieu devant ta cage : passe ou protège le long de la bande.',
      ),
    ),
  ],
});
