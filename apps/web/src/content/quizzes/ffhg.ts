import type { Step } from '@hockey-strat/engine';
import { P, ally, goalie, me, opp, scenario, steps } from '../builders';

/**
 * Quiz « Règles et principes FFHG » pour les U9 / U11.
 * Il reprend le format de jeu des cahiers des charges fédéraux U9-U11-U13 :
 * match sur un tiers de glace avec une ligne médiane (zone offensive / défensive),
 * changements simultanés à la sonnerie en laissant le palet libre, pas de hors-jeu
 * ni de dégagement interdit, charges interdites, zone de gardien de 220 cm (U11).
 */

const outcome = (prefix: string, specs: Parameters<typeof steps>[1]): Step[] =>
  steps(prefix, specs);
const SURFACE = 'ice-third';

export const ffhgBuzzer = scenario({
  id: 'qz-ffhg-buzzer',
  title: 'La sonnerie du changement',
  tags: ['quiz', 'FFHG', 'règles'],
  surface: SURFACE,
  players: [me(P(10, 8)), opp('d1', '4', P(21, 12)), goalie('g-away', 'away', P(26.4, 10))],
  puck: { carrier: 'me' },
  steps: steps('fb', [
    {
      title: 'Tu attaques',
      moves: { me: { path: [P(16.5, 8.5)], style: 'small' }, d1: { path: [P(20.5, 11)] } },
    },
    {
      title: 'Tu laisses le palet et tu sors',
      note: 'Changement : tout le monde sort en même temps, le palet reste sur la glace.',
      decision: {
        prompt: 'Driiing ! La sonnerie du changement retentit. Tu fais quoi ?',
        options: [
          {
            id: 'a',
            icon: 'stop',
            label: 'Je laisse le palet et je sors',
            correct: true,
            feedback:
              'Oui ! En U9 / U11, à la sonnerie, tout le monde change en même temps et on laisse le palet libre.',
          },
          {
            id: 'b',
            icon: 'shot',
            label: 'Je garde le palet et je vais au but',
            correct: false,
            feedback:
              'Non : à la sonnerie, on s’arrête et on laisse le palet. Le changement est le même pour tout le monde.',
            outcome: outcome('fb-b', [
              { title: 'Tu continues…', moves: { me: { path: [P(21.5, 8.2)], style: 'small' } } },
            ]),
          },
          {
            id: 'c',
            icon: 'pass',
            label: 'Je donne le palet à un remplaçant',
            correct: false,
            feedback:
              'Non : pendant le changement, le palet reste libre sur la glace pour les joueurs qui entrent.',
          },
        ],
      },
      moves: {
        me: { path: [P(16, 4.5), P(15, 1.2)] },
        d1: { path: [P(21, 17.5), P(16, 18.8)], delay: 0.2 },
      },
      puck: { type: 'loose', path: [P(18, 8.8)] },
    },
  ]),
});

export const ffhgNoCheck = scenario({
  id: 'qz-ffhg-no-check',
  title: 'Récupérer le palet sans charger',
  tags: ['quiz', 'FFHG', 'défense', 'règles'],
  surface: SURFACE,
  players: [
    goalie('g-home', 'home', P(3.6, 10)),
    me(P(13.5, 12.5)),
    opp('a1', '9', P(21, 17), { facing: Math.PI }),
  ],
  puck: { carrier: 'a1' },
  steps: steps('fc', [
    {
      title: 'Il longe la bande avec le palet',
      moves: { a1: { path: [P(16.8, 17.3)], style: 'small' }, me: { path: [P(14.2, 14.6)] } },
    },
    {
      title: 'Crosse sur la glace',
      note: 'On joue le palet avec la crosse, pas le joueur.',
      decision: {
        prompt: 'Il longe la bande avec le palet. Comment tu le récupères ?',
        options: [
          {
            id: 'a',
            icon: 'stick',
            label: 'Crosse sur la glace, je vise le palet',
            correct: true,
            feedback:
              'Oui ! On attaque le palet avec la crosse. Les charges sont interdites en U9, U11 et U13.',
          },
          {
            id: 'b',
            icon: 'forbidden',
            label: 'Je le pousse contre la bande',
            correct: false,
            feedback:
              'Non ! Les charges sont interdites jusqu’en U13 : c’est une pénalité. Et lui garde le palet.',
            outcome: outcome('fc-b', [
              {
                title: 'Tu le pousses…',
                moves: {
                  me: { path: [P(16.5, 16.2)] },
                  a1: { path: [P(15.2, 18.7), P(12, 18)], style: 'small' },
                },
              },
              {
                title: 'Il file vers ta cage',
                moves: { a1: { path: [P(7, 13)], style: 'small' } },
              },
            ]),
          },
        ],
      },
      moves: { a1: { path: [P(14.8, 17.6)], style: 'carry' }, me: { path: [P(14, 16.4)] } },
      puck: { type: 'take', by: 'me', delay: 0.5 },
    },
    { title: 'Et tu repars', moves: { me: { path: [P(18, 15), P(21, 12)], style: 'small' } } },
  ]),
});

export const ffhgGoalie = scenario({
  id: 'qz-ffhg-goalie',
  title: 'Le gardien a bloqué le palet',
  tags: ['quiz', 'FFHG', 'gardien', 'règles'],
  surface: SURFACE,
  players: [me(P(19, 12.5)), goalie('g-away', 'away', P(26.4, 10))],
  puck: { carrier: 'me' },
  steps: steps('fg', [
    { title: 'Tu arrives vers la cage', moves: { me: { path: [P(22.8, 11.8)], style: 'small' } } },
    { title: 'Tu tires', puck: { type: 'shot', target: P(26.9, 10.3) } },
    {
      title: 'Arrêt du gardien',
      puck: { type: 'take', by: 'g-away' },
      moves: { me: { path: [P(24.3, 11.5)] } },
    },
    {
      title: 'Tu te replaces',
      note: 'On laisse le gardien tranquille et on se prépare pour la suite.',
      decision: {
        prompt: 'Le gardien tient le palet devant sa cage. Tu fais quoi ?',
        options: [
          {
            id: 'a',
            icon: 'arrow-left',
            label: 'Je m’écarte et je me replace',
            correct: true,
            feedback:
              'Oui ! Quand le gardien tient le palet, on ne le touche pas et on n’entre pas dans sa zone (220 cm en U11).',
          },
          {
            id: 'b',
            icon: 'forbidden',
            label: 'Je pousse pour faire entrer le palet',
            correct: false,
            feedback:
              'Non : on ne pousse ni le gardien ni le palet qu’il tient. C’est dangereux et le but ne compterait pas.',
            outcome: outcome('fg-b', [
              { title: 'Tu fonces sur le gardien…', moves: { me: { path: [P(25.2, 10.9)] } } },
            ]),
          },
        ],
      },
      moves: { me: { path: [P(22, 13.5), P(19.5, 14)] } },
    },
  ]),
});

export const ffhgNoOffside = scenario({
  id: 'qz-ffhg-no-offside',
  title: 'Pas de hors-jeu sur le tiers de glace',
  tags: ['quiz', 'FFHG', 'passe', 'règles'],
  surface: SURFACE,
  players: [
    me(P(9, 13)),
    ally('mate', '7', P(21.5, 5.5)),
    opp('d1', '4', P(17.5, 12.5)),
    goalie('g-away', 'away', P(26.4, 10)),
  ],
  puck: { carrier: 'me' },
  steps: steps('fo', [
    {
      title: 'Tu sors de ta zone',
      moves: { me: { path: [P(12, 13)], style: 'small' }, d1: { path: [P(15.5, 14.8)] } },
    },
    {
      title: 'Passe à ton partenaire',
      decision: {
        prompt:
          'Ton partenaire est déjà de l’autre côté de la ligne du milieu. Tu peux lui passer ?',
        options: [
          {
            id: 'a',
            icon: 'pass',
            label: 'Oui, je lui passe',
            correct: true,
            feedback:
              'Oui ! Sur le tiers de glace, il n’y a pas de hors-jeu : la passe est permise.',
          },
          {
            id: 'b',
            icon: 'forbidden',
            label: 'Non, il est hors-jeu',
            correct: false,
            feedback:
              'Il n’y a pas de hors-jeu en U9 / U11 sur le tiers de glace. Pendant que tu hésites, le défenseur arrive…',
            outcome: outcome('fo-b', [
              { title: 'Tu hésites…', moves: { d1: { path: [P(13.6, 12.8)] } } },
              { title: 'Il prend le palet', puck: { type: 'take', by: 'd1' } },
            ]),
          },
        ],
      },
      moves: { mate: { path: [P(23, 7)] } },
      puck: { type: 'pass', to: 'mate' },
    },
    {
      title: 'Il tire',
      moves: { 'g-away': { path: [P(26.8, 8.2)] } },
      puck: { type: 'shot', target: P(28, 10.75), delay: 0.5 },
    },
  ]),
});

export const FFHG_QUIZZES = [ffhgBuzzer, ffhgNoCheck, ffhgGoalie, ffhgNoOffside];
