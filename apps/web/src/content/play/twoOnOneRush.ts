import { P, ally, goalie, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('2c1');

/** 2 contre 1 jusqu'au but : attirer le défenseur, partager, aller au rebond. 4 moments de choix. */
export const twoOnOneRush = playTree({
  id: 'play-2c1',
  title: '2 contre 1 jusqu’au but',
  description:
    'Vous attaquez à deux contre un défenseur. Attire-le, partage le palet et va au but.',
  tags: ['attaque', '2 contre 1', 'rebond'],
  level: 2,
  surface: 'ice',
  players: [
    me(P(29, 20)),
    ally('mate', '7', P(29, 10)),
    opp('d1', '4', P(45, 15)),
    goalie('g-away', 'away', P(54.8, 15)),
  ],
  puck: { carrier: 'me' },
  start: 'A',
  nodes: [
    node(
      'A',
      [
        {
          title: 'Vous attaquez à deux',
          moves: {
            me: { path: [P(36, 20)], style: 'small' },
            mate: { path: [P(36, 10)] },
            d1: { path: [P(46, 15)], backwards: true },
          },
        },
      ],
      ask(
        'À deux contre un. Le 4 reste au milieu. Que fais-tu ?',
        choice(
          'drive',
          'Fonce vers le but',
          'arrow-up',
          'good',
          P(44, 21),
          'B',
          'Tu attaques le but : le 4 doit choisir entre toi et le 7.',
        ),
        choice(
          'early',
          'Passe tout de suite',
          'pass',
          'risky',
          P(40, 11),
          'R1',
          'Passe trop tôt : le 4 a le temps de glisser sur le 7.',
        ),
        choice(
          'slow',
          'Je ralentis',
          'wait',
          'bad',
          P(32, 23),
          'X1',
          'En ralentissant, tu laisses le 4 venir sur toi.',
        ),
      ),
    ),
    node(
      'X1',
      [
        {
          title: 'Tu ralentis…',
          moves: { me: { path: [P(37, 20)], style: 'carry' }, d1: { path: [P(38.6, 19.8)] } },
        },
        { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
      ],
      end(
        'lost',
        'Palet perdu',
        'À deux contre un, il faut attaquer le but pour obliger le défenseur à choisir.',
      ),
    ),
    node(
      'R1',
      [
        {
          title: 'Passe tout de suite',
          moves: { mate: { path: [P(40, 10.5)] }, d1: { path: [P(43.5, 12)] } },
          puck: { type: 'pass', to: 'mate' },
        },
        {
          title: 'Le 4 est déjà sur le 7',
          moves: { mate: { path: [P(42, 10.5)], style: 'protect' }, d1: { path: [P(44, 11.6)] } },
        },
      ],
      end(
        'ok',
        'Attaque ralentie',
        'Le 7 garde le palet, mais le 4 a eu le temps de se placer sur lui.',
      ),
    ),
    node(
      'B',
      [
        {
          title: 'Tu fonces vers le but',
          moves: {
            me: { path: [P(43, 20.5)], style: 'small' },
            mate: { path: [P(42, 10.5)] },
            d1: { path: [P(46.5, 18.8)] },
          },
        },
      ],
      ask(
        'Le 4 vient sur toi. Et maintenant ?',
        choice(
          'pass',
          'Passe au 7',
          'pass',
          'good',
          P(41, 11),
          'C',
          'Le 4 est sur toi : le 7 est seul. Tu partages le palet.',
        ),
        choice(
          'shoot',
          'Je tire',
          'shot',
          'risky',
          P(54, 16),
          'R2',
          'Tir de loin et de côté : le gardien est prêt.',
        ),
        choice(
          'deke',
          'Je dribble le 4',
          'wave-wide',
          'bad',
          P(47, 22),
          'X2',
          'À 1 contre 1 alors que le 7 est libre : le 4 te prend le palet.',
        ),
      ),
    ),
    node(
      'X2',
      [
        {
          title: 'Tu essaies de dribbler…',
          moves: { me: { path: [P(45.4, 20.2)], style: 'wide' }, d1: { path: [P(46.4, 19.4)] } },
        },
        { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
      ],
      end(
        'lost',
        'Palet perdu',
        'Quand un partenaire est seul, partage le palet au lieu de dribbler.',
      ),
    ),
    node(
      'R2',
      [
        { title: 'Tir de loin', puck: { type: 'shot', target: P(55.2, 15.6) } },
        { title: 'Arrêt du gardien', puck: { type: 'take', by: 'g-away' } },
      ],
      end(
        'saved',
        'Arrêt du gardien',
        'Le 7 était seul : la passe donnait une bien meilleure occasion.',
      ),
    ),
    node(
      'C',
      [
        {
          title: 'Passe au 7',
          moves: { me: { path: [P(49, 19)] }, d1: { path: [P(46, 16)] } },
          puck: { type: 'pass', to: 'mate' },
        },
        {
          title: 'Le 7 avance vers le but',
          moves: {
            mate: { path: [P(47, 11)], style: 'small' },
            me: { path: [P(51, 18.5)] },
            d1: { path: [P(47.5, 14.8)] },
          },
        },
      ],
      ask(
        'Le 7 a le palet près du but. Que fais-tu ?',
        choice(
          'net',
          'Devant la cage',
          'net',
          'good',
          P(53, 17),
          'D',
          'Devant la cage, crosse sur la glace : prêt pour le rebond.',
        ),
        choice(
          'stay',
          'Je reste en retrait',
          'wait',
          'risky',
          P(48, 22),
          'R3',
          'Le 7 tire seul : s’il y a un rebond, personne n’est là.',
        ),
        choice(
          'toward',
          'Vers le 7',
          'magnet',
          'bad',
          P(47, 13),
          'X3',
          'Vous vous gênez : le 4 récupère le palet.',
        ),
      ),
    ),
    node(
      'X3',
      [
        {
          title: 'Tu vas vers le 7…',
          moves: { me: { path: [P(48, 13.6)] }, d1: { path: [P(48, 12.4)] } },
        },
        { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
      ],
      end(
        'lost',
        'Palet perdu',
        'Sans le palet, va dans l’espace libre : devant la cage, pas sur ton partenaire.',
      ),
    ),
    node(
      'R3',
      [
        { title: 'Le 7 tire', puck: { type: 'shot', target: P(55.2, 14.6) } },
        { title: 'Arrêt du gardien', puck: { type: 'take', by: 'g-away' } },
      ],
      end(
        'saved',
        'Arrêt du gardien',
        'Le rebond était pour toi… si tu étais allé devant la cage.',
      ),
    ),
    node(
      'D',
      [
        {
          title: 'Le 7 tire',
          moves: { d1: { path: [P(49.5, 15.5)] } },
          puck: { type: 'shot', target: P(55.1, 14.4) },
        },
        {
          title: 'Rebond !',
          moves: { me: { path: [P(52.3, 16.9)] } },
          puck: { type: 'loose', path: [P(52.7, 16.4)], pickup: 'me' },
        },
      ],
      ask(
        'Le palet rebondit devant toi !',
        choice(
          'quick',
          'Je tire tout de suite',
          'shot',
          'good',
          P(56, 14),
          'E',
          'Tout de suite, avant que le gardien se replace !',
        ),
        choice(
          'control',
          'Je contrôle d’abord',
          'carry',
          'risky',
          P(51, 20),
          'R4',
          'Le temps de contrôler, le gardien s’est replacé.',
        ),
        choice(
          'back',
          'Je redonne au 7',
          'pass',
          'bad',
          P(48, 12),
          'X4',
          'Le 4 est sur la ligne de passe : interception.',
        ),
      ),
    ),
    node(
      'E',
      [
        {
          title: 'BUT !',
          moves: { 'g-away': { path: [P(55.4, 16.4)] } },
          puck: { type: 'shot', target: P(56.3, 14.2) },
        },
      ],
      end(
        'goal',
        'BUT !',
        'Tu as attiré le défenseur, partagé, puis suivi le tir : un vrai 2 contre 1.',
      ),
    ),
    node(
      'R4',
      [
        { title: 'Tu contrôles…', moves: { me: { path: [P(52.8, 17.4)], style: 'carry' } } },
        { title: 'Arrêt du gardien', puck: { type: 'shot', target: P(55.2, 15.4) } },
        { title: 'Il bloque le palet', puck: { type: 'take', by: 'g-away' } },
      ],
      end(
        'saved',
        'Arrêt du gardien',
        'Sur un rebond, tire tout de suite : le gardien n’est pas encore replacé.',
      ),
    ),
    node(
      'X4',
      [
        {
          title: 'Passe interceptée',
          moves: { d1: { path: [P(50, 14.5)] } },
          puck: { type: 'pass', to: 'd1' },
        },
      ],
      end('lost', 'Palet perdu', 'Devant la cage avec le palet : tire !'),
    ),
  ],
});
