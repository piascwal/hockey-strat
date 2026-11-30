import {
  SCHEMA_VERSION,
  type PlayChoice,
  type PlayEnding,
  type PlayNode,
  type PlayTree,
} from '@hockey-strat/engine';
import { P, ally, goalie, me, opp, steps, type StepSpec } from '../builders';

/** Petit utilitaire : un nœud = des étapes (ids préfixés par le nœud) + une question ou une fin. */
function node(
  id: string,
  specs: StepSpec[],
  end: { prompt: string; choices: PlayChoice[] } | { ending: PlayEnding },
): PlayNode {
  return { id, steps: steps(`ca-${id}`, specs), ...end };
}

/**
 * Contre-attaque depuis le gardien : 3 moments de choix, 9 façons de finir l'action.
 * Les explications reprennent la portée de crosse, les verbes FFHG (garder, partager,
 * protéger, récupérer) et le jeu sans palet (espace libre).
 */
export const counterAttack: PlayTree = {
  schemaVersion: SCHEMA_VERSION,
  id: 'play-counter-attack',
  title: 'Contre-attaque depuis le gardien',
  description: 'Ton gardien relance, tu remontes la glace. À toi de choisir à chaque moment clé.',
  tags: ['attaque', 'passe', 'espace libre'],
  level: 1,
  surface: 'ice',
  players: [
    goalie('g-home', 'home', P(5.2, 15)),
    me(P(9, 21)),
    ally('mate', '7', P(13, 9)),
    opp('d1', '4', P(27, 19.5)),
    opp('d2', '5', P(37, 11)),
    goalie('g-away', 'away', P(54.8, 15)),
  ],
  puck: { carrier: 'g-home' },
  start: 'A',
  nodes: {
    // --- 1er choix : le défenseur arrive --------------------------------------------------
    A: node(
      'A',
      [
        {
          title: 'Le gardien te passe le palet',
          moves: { me: { path: [P(11, 21)] } },
          puck: { type: 'pass', to: 'me' },
        },
        {
          title: 'Tu remontes, tête haute',
          moves: {
            me: { path: [P(17.5, 21)], style: 'small' },
            d1: { path: [P(23.5, 20.6)] },
            mate: { path: [P(21, 10)] },
          },
        },
      ],
      {
        prompt: 'Le 4 arrive sur toi. Que fais-tu ?',
        choices: [
          {
            id: 'pass',
            label: 'Passe au 7',
            icon: 'pass',
            at: P(19.5, 13.5),
            grade: 'good',
            explanation:
              'Ton partenaire est libre : tu partages le palet avant que le défenseur arrive.',
            next: 'B',
          },
          {
            id: 'outside',
            label: 'Esquive vers la bande',
            icon: 'wave-wide',
            at: P(21.5, 26.5),
            grade: 'risky',
            explanation: 'L’esquive passe, mais tu t’éloignes du but et de ton partenaire.',
            next: 'F',
          },
          {
            id: 'straight',
            label: 'Tout droit',
            icon: 'carry',
            at: P(20.5, 18.2),
            grade: 'bad',
            explanation:
              'Tout droit, tu entres dans le cercle rouge : sa crosse peut toucher le palet.',
            next: 'X1',
          },
        ],
      },
    ),
    X1: node(
      'X1',
      [
        {
          title: 'Tu fonces tout droit…',
          moves: { me: { path: [P(21.4, 20.9)], style: 'carry' }, d1: { path: [P(22.6, 20.7)] } },
        },
        { title: 'Il prend le palet', puck: { type: 'take', by: 'd1' } },
      ],
      {
        ending: {
          result: 'lost',
          title: 'Palet perdu',
          message: 'Il fallait passer ou esquiver AVANT d’entrer dans sa portée de crosse.',
        },
      },
    ),

    // --- 2e choix (après la passe) : où vas-tu sans le palet ? -----------------------------
    B: node(
      'B',
      [
        {
          title: 'Passe… et va !',
          moves: {
            me: { path: [P(24, 23.5)] },
            mate: { path: [P(24, 10)] },
            d1: { path: [P(24.5, 17)] },
            d2: { path: [P(33, 11.5)] },
          },
          puck: { type: 'pass', to: 'mate' },
        },
      ],
      {
        prompt: 'Le 7 a le palet. Où vas-tu ?',
        choices: [
          {
            id: 'space',
            label: 'Dans l’espace libre',
            icon: 'free-space',
            at: P(33, 23),
            grade: 'good',
            explanation:
              'Tu files vers le but dans l’espace libre : tu deviens une solution de passe.',
            next: 'C',
          },
          {
            id: 'stay',
            label: 'Je reste derrière',
            icon: 'wait',
            at: P(19.5, 25),
            grade: 'risky',
            explanation:
              'Tu ne proposes rien vers l’avant : ton partenaire est seul face au défenseur.',
            next: 'G',
          },
          {
            id: 'toward',
            label: 'Vers mon partenaire',
            icon: 'magnet',
            at: P(19.5, 14.5),
            grade: 'bad',
            explanation: 'Collés l’un à l’autre, un seul défenseur vous gêne tous les deux.',
            next: 'X2',
          },
        ],
      },
    ),
    X2: node(
      'X2',
      [
        {
          title: 'Tu te rapproches du 7…',
          moves: { me: { path: [P(23, 13)] }, d2: { path: [P(27, 11)] } },
        },
        { title: 'Le 5 prend le palet', puck: { type: 'take', by: 'd2' } },
      ],
      {
        ending: {
          result: 'lost',
          title: 'Palet perdu',
          message: 'Écartez-vous : deux joueurs collés, c’est une seule solution de passe.',
        },
      },
    ),
    G: node(
      'G',
      [
        {
          title: 'Le 7 est seul face au 5',
          moves: {
            mate: { path: [P(28, 10)], style: 'small' },
            d2: { path: [P(31.2, 11.2)] },
            me: { path: [P(25, 22)] },
          },
        },
        { title: 'Il doit te redonner le palet en arrière', puck: { type: 'pass', to: 'me' } },
      ],
      {
        ending: {
          result: 'ok',
          title: 'Action ralentie',
          message: 'Vous gardez le palet, mais les défenseurs ont eu le temps de se replacer.',
        },
      },
    ),

    // --- 3e choix : entrée de zone -------------------------------------------------------
    C: node(
      'C',
      [
        {
          title: 'Il te redonne le palet',
          moves: {
            me: { path: [P(33, 23), P(38, 22)] },
            d2: { path: [P(31, 12)] },
            d1: { path: [P(28, 21)] },
          },
          puck: { type: 'pass', to: 'me', delay: 1.2 },
        },
      ],
      {
        prompt: 'Tu entres dans la zone. Que fais-tu ?',
        choices: [
          {
            id: 'drive',
            label: 'Fonce au but',
            icon: 'around',
            at: P(47, 20.5),
            grade: 'good',
            explanation:
              'Personne devant toi : tu te rapproches pour avoir une vraie chance de marquer.',
            next: 'D',
          },
          {
            id: 'shoot',
            label: 'Tirer de loin',
            icon: 'shot',
            at: P(45, 13.5),
            grade: 'risky',
            explanation: 'De si loin, le gardien a le temps de voir le palet.',
            next: 'Y',
          },
          {
            id: 'back',
            label: 'Passe au 7',
            icon: 'pass',
            at: P(33, 16),
            grade: 'bad',
            explanation: 'Le 7 est marqué par le 5 : la passe va être interceptée.',
            next: 'X3',
          },
        ],
      },
    ),
    D: node(
      'D',
      [
        {
          title: 'Tu fonces au but',
          moves: {
            me: { path: [P(45, 21), P(50.5, 18.2)], style: 'small' },
            d1: { path: [P(40, 21.5)] },
          },
        },
        {
          title: 'Feinte sur le gardien',
          moves: {
            me: { path: [P(51.6, 17.6)], style: 'carry' },
            'g-away': { path: [P(55, 16.2)], delay: 0.15 },
          },
        },
        {
          title: 'Tu passes à côté de lui',
          moves: {
            me: { path: [P(52.6, 15.4), P(53.3, 13.4)], style: 'wide' },
            'g-away': { path: [P(55.1, 15.4)], delay: 0.5 },
          },
        },
        {
          title: 'BUT !',
          moves: { 'g-away': { path: [P(55.2, 15)], delay: 0.1 } },
          puck: { type: 'shot', target: P(56.3, 14.1) },
        },
      ],
      {
        ending: {
          result: 'goal',
          title: 'BUT !',
          message: 'Passe, appel dans l’espace libre, puis tu vas au but : l’action parfaite.',
        },
      },
    ),
    Y: node(
      'Y',
      [
        { title: 'Tir de loin', puck: { type: 'shot', target: P(55.2, 14.8) } },
        { title: 'Arrêt du gardien', puck: { type: 'take', by: 'g-away' } },
      ],
      {
        ending: {
          result: 'saved',
          title: 'Arrêt du gardien',
          message: 'Bonne action, mais rapproche-toi du but avant de tirer.',
        },
      },
    ),
    X3: node(
      'X3',
      [
        {
          title: 'Passe interceptée',
          moves: { d2: { path: [P(32.5, 15)] } },
          puck: { type: 'pass', to: 'd2' },
        },
      ],
      {
        ending: {
          result: 'lost',
          title: 'Palet perdu',
          message: 'Avant de passer, regarde si ton partenaire est vraiment libre.',
        },
      },
    ),

    // --- Après l'esquive vers la bande -----------------------------------------------------
    F: node(
      'F',
      [
        {
          title: 'Esquive vers la bande',
          moves: {
            me: { path: [P(19.5, 23), P(22, 25.8), P(26, 26.3)], style: 'wide' },
            d1: { path: [P(21.8, 21.5)], delay: 0.4 },
            mate: { path: [P(26, 11)] },
          },
        },
        {
          title: 'Tu longes la bande',
          moves: {
            me: { path: [P(33, 26.5)], style: 'small' },
            d1: { path: [P(27, 24)] },
            d2: { path: [P(37.5, 24.5)] },
            mate: { path: [P(34, 13)] },
          },
        },
      ],
      {
        prompt: 'Le 5 te bloque le long de la bande. Que fais-tu ?',
        choices: [
          {
            id: 'pass',
            label: 'Passe au 7',
            icon: 'pass',
            at: P(35, 16.5),
            grade: 'good',
            explanation: 'Le 7 coupe au milieu : tu partages avant d’être coincé.',
            next: 'H',
          },
          {
            id: 'turn',
            label: 'Demi-tour',
            icon: 'turn',
            at: P(28.5, 23),
            grade: 'risky',
            explanation: 'Tu protèges le palet, mais l’attaque repart en arrière.',
            next: 'Z',
          },
          {
            id: 'boards',
            label: 'Je continue',
            icon: 'wave-small',
            at: P(40.5, 27.5),
            grade: 'bad',
            explanation: 'Coincé entre la bande et le défenseur : plus de place pour passer.',
            next: 'X4',
          },
        ],
      },
    ),
    H: node(
      'H',
      [
        {
          title: 'Passe au 7',
          puck: { type: 'pass', to: 'mate' },
          moves: { mate: { path: [P(38, 13.5)] } },
        },
        {
          title: 'Il fonce au but',
          moves: { mate: { path: [P(47, 15.5)], style: 'small' }, me: { path: [P(35, 21.5)] } },
        },
        {
          title: 'Il tire, le gardien est battu',
          moves: { 'g-away': { path: [P(55.2, 14)] } },
          puck: { type: 'shot', target: P(56.3, 15.75) },
        },
      ],
      {
        ending: {
          result: 'goal',
          title: 'BUT du 7 !',
          message:
            'L’esquive t’avait éloigné du but, mais ta passe au bon moment a sauvé l’action.',
        },
      },
    ),
    Z: node(
      'Z',
      [
        {
          title: 'Demi-tour',
          moves: {
            me: { path: [P(34.2, 25.5), P(33.8, 23.6), P(31.8, 23.2)], style: 'carry' },
            d2: { path: [P(35.5, 25.2)], delay: 0.3 },
          },
        },
        {
          title: 'Tu protèges le palet',
          moves: { me: { path: [P(28.5, 21.5)], style: 'small' }, d2: { path: [P(32.5, 23.5)] } },
        },
      ],
      {
        ending: {
          result: 'ok',
          title: 'Palet gardé',
          message:
            'Tu as protégé le palet, mais l’attaque repart de loin. La passe au 7 était plus dangereuse.',
        },
      },
    ),
    X4: node(
      'X4',
      [
        {
          title: 'Tu continues…',
          moves: { me: { path: [P(36.2, 27.2)], style: 'carry' }, d2: { path: [P(37, 26.3)] } },
        },
        { title: 'Le 5 prend le palet', puck: { type: 'take', by: 'd2' } },
      ],
      {
        ending: {
          result: 'lost',
          title: 'Palet perdu',
          message: 'Quand la place manque, partage ou protège le palet.',
        },
      },
    ),
  },
};
