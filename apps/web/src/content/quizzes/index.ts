import type { Scenario, Step } from '@hockey-strat/engine';
import { P, ally, goalie, me, opp, scenario, steps } from '../builders';
import { FFHG_QUIZZES } from './ffhg';
import { FFHG_PUCK_QUIZZES } from './ffhgPuck';

/**
 * Quiz visuels : la scène se joue, s'arrête au moment clé et l'enfant choisit.
 * La bonne réponse joue la suite ; une mauvaise réponse montre ce qui se serait passé.
 */

const outcome = (prefix: string, specs: Parameters<typeof steps>[1]): Step[] =>
  steps(prefix, specs);

export const quizDefender = scenario({
  id: 'qz-defender',
  title: 'Le défenseur arrive en face',
  tags: ['quiz', '1 contre 1'],
  surface: 'ice',
  players: [me(P(30, 15)), opp('d1', '4', P(44, 15)), goalie('g-away', 'away', P(54.8, 15))],
  puck: { carrier: 'me' },
  steps: steps('qd', [
    {
      title: 'Tu remontes avec le palet',
      moves: { me: { path: [P(37, 15)], style: 'small' }, d1: { path: [P(42.5, 15)] } },
    },
    {
      title: 'Feinte et esquive',
      decision: {
        prompt: 'Le défenseur arrive. Tu fais quoi ?',
        options: [
          {
            id: 'a',
            icon: 'deke',
            label: 'J’esquive sur le côté',
            correct: true,
            feedback: 'Oui ! Tu changes de direction AVANT d’être à portée de sa crosse.',
          },
          {
            id: 'b',
            icon: 'arrow-up',
            label: 'Je fonce tout droit',
            correct: false,
            feedback: 'Tu entres dans le cercle rouge : sa crosse touche le palet !',
            outcome: outcome('qd-b', [
              {
                title: 'Tout droit…',
                moves: { me: { path: [P(40.5, 15)], style: 'carry' }, d1: { path: [P(41.8, 15)] } },
              },
              { title: 'Il prend le palet', puck: { type: 'take', by: 'd1' } },
            ]),
          },
          {
            id: 'c',
            icon: 'stop',
            label: 'Je m’arrête',
            correct: false,
            feedback: 'Arrêté, tu es une cible facile : il vient te prendre le palet.',
            outcome: outcome('qd-c', [
              { title: 'Tu t’arrêtes', moves: { d1: { path: [P(39.2, 15)] } } },
              { title: 'Il prend le palet', puck: { type: 'take', by: 'd1' } },
            ]),
          },
        ],
      },
      moves: {
        me: { path: [P(39, 16.6), P(41.5, 19), P(45, 19.4)], style: 'wide' },
        d1: { path: [P(41.8, 15.8)], delay: 0.4 },
      },
    },
    { title: 'Seul devant le but !', moves: { me: { path: [P(50.5, 17.5)], style: 'small' } } },
    {
      title: 'Tir',
      moves: { 'g-away': { path: [P(55.3, 16.4)] } },
      puck: { type: 'shot', target: P(56.3, 14.2), delay: 0.5 },
    },
  ]),
});

export const quizTwoOnOne = scenario({
  id: 'qz-two-on-one',
  title: 'Ton partenaire est seul',
  tags: ['quiz', 'passe'],
  surface: 'ice',
  players: [
    me(P(34, 18.5)),
    ally('mate', '7', P(34, 9.5)),
    opp('d1', '4', P(45, 15)),
    goalie('g-away', 'away', P(54.8, 15)),
  ],
  puck: { carrier: 'me' },
  steps: steps('q2', [
    {
      title: 'Le défenseur vient sur toi',
      moves: {
        me: { path: [P(40.5, 18.2)], style: 'small' },
        mate: { path: [P(41, 10)] },
        d1: { path: [P(44, 16.8)] },
      },
    },
    {
      title: 'Passe au partenaire',
      decision: {
        prompt: 'Le défenseur est sur toi. Ton partenaire est seul…',
        options: [
          {
            id: 'a',
            icon: 'pass',
            label: 'Je passe',
            correct: true,
            feedback: 'Bravo ! Tu as attiré le défenseur, ton partenaire est seul.',
          },
          {
            id: 'b',
            icon: 'wave-small',
            label: 'Je dribble le défenseur',
            correct: false,
            feedback: 'Pas facile à 1 contre 1 alors qu’un partenaire est libre…',
            outcome: outcome('q2-b', [
              {
                title: 'Tu essaies de passer',
                moves: {
                  me: { path: [P(42.6, 18)], style: 'small' },
                  d1: { path: [P(43.3, 17.2)] },
                },
              },
              { title: 'Il récupère le palet', puck: { type: 'take', by: 'd1' } },
            ]),
          },
          {
            id: 'c',
            icon: 'shot',
            label: 'Je tire de loin',
            correct: false,
            feedback: 'De si loin, le gardien arrête facilement.',
            outcome: outcome('q2-c', [
              { title: 'Tir de loin', puck: { type: 'shot', target: P(55.2, 15.2) } },
              { title: 'Arrêt du gardien', puck: { type: 'take', by: 'g-away' } },
            ]),
          },
        ],
      },
      moves: { mate: { path: [P(46.5, 11)] } },
      puck: { type: 'pass', to: 'mate' },
    },
    {
      title: 'But !',
      moves: { 'g-away': { path: [P(55.3, 14)] } },
      puck: { type: 'shot', target: P(56.3, 15.75), delay: 0.5 },
    },
  ]),
});

export const quizBoards = scenario({
  id: 'qz-boards',
  title: 'Coincé contre la bande',
  tags: ['quiz', 'protection du palet'],
  surface: 'ice',
  players: [me(P(38, 26.5)), ally('mate', '7', P(36, 13)), opp('d1', '4', P(49, 25.5))],
  puck: { carrier: 'me' },
  steps: steps('qb', [
    {
      title: 'Tu longes la bande',
      moves: { me: { path: [P(42.5, 26.5)], style: 'small' }, d1: { path: [P(47.2, 25.8)] } },
    },
    {
      title: 'Demi-tour',
      decision: {
        prompt: 'Il arrive en face et tu es contre la bande !',
        options: [
          {
            id: 'a',
            icon: 'turn',
            label: 'Demi-tour',
            correct: true,
            feedback: 'Super ! Tu protèges le palet avec ton corps et tu gardes la possession.',
          },
          {
            id: 'b',
            icon: 'arrow-right',
            label: 'Je fonce dans le coin',
            correct: false,
            feedback: 'Il n’y a plus de place : il te bloque et prend le palet.',
            outcome: outcome('qb-b', [
              {
                title: 'Tu fonces…',
                moves: { me: { path: [P(45, 26.8)], style: 'carry' }, d1: { path: [P(46, 26.2)] } },
              },
              { title: 'Palet perdu', puck: { type: 'take', by: 'd1' } },
            ]),
          },
        ],
      },
      moves: {
        me: { path: [P(43.8, 25.6), P(43.6, 23.8), P(41.8, 23.4)], style: 'carry' },
        d1: { path: [P(46, 25.4)], delay: 0.3 },
      },
    },
    {
      title: 'Protège et lève la tête',
      moves: { me: { path: [P(39, 21.5)], style: 'small' }, d1: { path: [P(43.5, 23.5)] } },
    },
    { title: 'Passe au partenaire', puck: { type: 'pass', to: 'mate' } },
  ]),
});

export const quizGoalie = scenario({
  id: 'qz-goalie',
  title: 'Seul face au gardien',
  tags: ['quiz', 'tir'],
  surface: 'ice',
  players: [me(P(42, 18)), goalie('g-away', 'away', P(54.8, 15))],
  puck: { carrier: 'me' },
  steps: steps('qg', [
    { title: 'Tu arrives seul', moves: { me: { path: [P(49.5, 16.5)], style: 'small' } } },
    {
      title: 'Feinte et contourne',
      decision: {
        prompt: 'Tu es tout près du gardien, il est bien placé devant sa cage…',
        options: [
          {
            id: 'a',
            icon: 'around',
            label: 'Je le contourne',
            correct: true,
            feedback: 'Oui ! Une feinte et il est battu.',
          },
          {
            id: 'b',
            icon: 'shot',
            label: 'Je tire sur lui',
            correct: false,
            feedback: 'Tu tires sur le gardien : il arrête facilement. Regarde où il n’est pas !',
            outcome: outcome('qg-b', [
              { title: 'Tir…', puck: { type: 'shot', target: P(55.1, 15.4) } },
              { title: 'Arrêt', puck: { type: 'take', by: 'g-away' } },
            ]),
          },
        ],
      },
      moves: {
        me: { path: [P(51, 17.4), P(52.6, 15.2), P(53.4, 13.2)], style: 'wide' },
        'g-away': { path: [P(55.1, 15.8)], delay: 0.2 },
      },
    },
    {
      title: 'But !',
      moves: { 'g-away': { path: [P(55.2, 15.2)], delay: 0.1 } },
      puck: { type: 'shot', target: P(56.3, 14.1) },
    },
  ]),
});

export const quizDefense = scenario({
  id: 'qz-defense',
  title: 'Tu défends',
  tags: ['quiz', 'défense'],
  surface: 'ice',
  players: [
    goalie('g-home', 'home', P(5.2, 15)),
    me(P(20, 13)),
    opp('a1', '9', P(30, 12), { facing: Math.PI }),
  ],
  puck: { carrier: 'a1' },
  steps: steps('qdf', [
    {
      title: 'Il arrive vers ta cage',
      moves: {
        a1: { path: [P(24, 11)], style: 'small' },
        me: { path: [P(17, 12.5)], backwards: true },
      },
    },
    {
      title: 'Reste entre lui et la cage',
      decision: {
        prompt: 'Il part sur le côté. Tu fais quoi ?',
        options: [
          {
            id: 'a',
            icon: 'shield',
            label: 'Je reste entre lui et ma cage',
            correct: true,
            feedback: 'Parfait ! Tu le pousses vers la bande, loin de ta cage.',
          },
          {
            id: 'b',
            icon: 'arrow-up',
            label: 'Je fonce sur le palet',
            correct: false,
            feedback: 'Il t’évite facilement et file vers ta cage…',
            outcome: outcome('qdf-b', [
              {
                title: 'Tu fonces',
                moves: {
                  me: { path: [P(22, 11)] },
                  a1: { path: [P(20.5, 8), P(14, 9.5)], style: 'wide' },
                },
              },
              {
                title: 'Il est seul face au gardien',
                moves: { a1: { path: [P(9, 13)], style: 'small' } },
              },
              { title: 'But adverse', puck: { type: 'shot', target: P(3.7, 16.2) } },
            ]),
          },
        ],
      },
      moves: {
        a1: { path: [P(20.5, 8.5), P(17.5, 6.5)], style: 'small' },
        me: { path: [P(15.5, 9.6), P(14.3, 8.4)], backwards: true },
      },
    },
    {
      title: 'Prends-lui le palet',
      moves: { a1: { path: [P(14.5, 6.2)], style: 'carry' }, me: { path: [P(14.1, 7.3)] } },
      puck: { type: 'take', by: 'me', delay: 0.6 },
    },
  ]),
});

export const quizSupport = scenario({
  id: 'qz-support',
  title: 'Sans le palet, où vas-tu ?',
  tags: ['quiz', 'jeu sans palet'],
  surface: 'ice',
  players: [
    ally('mate', '7', P(30, 9)),
    me(P(28, 18)),
    opp('d1', '4', P(38, 10.5)),
    opp('d2', '5', P(40, 14)),
    goalie('g-away', 'away', P(54.8, 15)),
  ],
  puck: { carrier: 'mate' },
  steps: steps('qs', [
    {
      title: 'Ton partenaire a le palet',
      moves: { mate: { path: [P(33.5, 9)], style: 'small' }, d1: { path: [P(37.6, 9.3)] } },
    },
    {
      title: 'Démarque-toi',
      decision: {
        prompt: 'Ton partenaire est bloqué. Où vas-tu ?',
        options: [
          {
            id: 'a',
            icon: 'free-space',
            label: 'Dans l’espace libre',
            correct: true,
            feedback: 'Oui ! Tu te rends disponible : il peut te faire la passe.',
          },
          {
            id: 'b',
            icon: 'magnet',
            label: 'Vers mon partenaire',
            correct: false,
            feedback: 'Collés l’un à l’autre, un seul défenseur vous gêne tous les deux.',
            outcome: outcome('qs-b', [
              {
                title: 'Tu te rapproches',
                moves: { me: { path: [P(32.5, 11)] }, d2: { path: [P(35, 12)] } },
              },
              { title: 'Il perd le palet', puck: { type: 'take', by: 'd1' } },
            ]),
          },
          {
            id: 'c',
            icon: 'hide',
            label: 'Derrière un adversaire',
            correct: false,
            feedback: 'Caché derrière un adversaire, la passe sera interceptée.',
            outcome: outcome('qs-c', [
              { title: 'Tu te caches derrière lui', moves: { me: { path: [P(43, 17.5)] } } },
              { title: 'Passe interceptée', puck: { type: 'pass', to: 'd2' } },
            ]),
          },
        ],
      },
      moves: { me: { path: [P(33, 20), P(37.5, 22.5)] } },
    },
    {
      title: 'Il te passe le palet',
      puck: { type: 'pass', to: 'me' },
      moves: { me: { path: [P(41, 22)] } },
    },
  ]),
});

export const BASIC_QUIZZES: Scenario[] = [
  quizDefender,
  quizTwoOnOne,
  quizBoards,
  quizGoalie,
  quizDefense,
  quizSupport,
];

export interface QuizPack {
  id: string;
  title: string;
  description: string;
  scenarios: Scenario[];
}

export const QUIZ_PACKS: QuizPack[] = [
  {
    id: 'reflexes',
    title: 'Les bons réflexes',
    description: 'Feinter avant la crosse, passer au partenaire seul, protéger le palet, défendre.',
    scenarios: BASIC_QUIZZES,
  },
  {
    id: 'ffhg-puck',
    title: 'Notre ami le palet (FFHG)',
    description:
      'Garder, partager, protéger, récupérer : les 4 verbes de la Philosophie d’Actions FFHG. Plus le palet libre et « tout le monde défend ».',
    scenarios: FFHG_PUCK_QUIZZES,
  },
  {
    id: 'ffhg',
    title: 'Règles du tiers de glace (FFHG U9 / U11)',
    description: 'Changement à la sonnerie, pas de charge, pas de hors-jeu, respect du gardien.',
    scenarios: FFHG_QUIZZES,
  },
];

export const QUIZZES: Scenario[] = QUIZ_PACKS.flatMap((p) => p.scenarios);
