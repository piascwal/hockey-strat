import type { DecisionOption, Step } from '@hockey-strat/engine';
import { P, ally, goalie, me, opp, scenario, steps } from '../builders';

/**
 * Quiz « Notre ami le palet » d'après la Philosophie d'Actions de la FFHG (DTN, MAJ 07/10/2024) :
 * - p. 12 : jeux de coopération et d'opposition « Notre ami le palet : Garder – Partager –
 *   Protéger – Récupérer ; Duel » ;
 * - p. 14 (U11) : « Développer les outils OFF / DEF liés aux palets libres et 1c1 » ;
 * - p. 10 (U9 / U11) : « il n'y a pas de poste d'Attaquant et de Défenseur », les enfants
 *   tiennent tous les postes.
 * Les 4 premières questions proposent toujours les 4 mêmes verbes.
 */

const outcome = (prefix: string, specs: Parameters<typeof steps>[1]): Step[] =>
  steps(prefix, specs);
const SURFACE = 'ice-third';

type Verb = 'garder' | 'partager' | 'proteger' | 'recuperer';

/** Les 4 verbes FFHG ; on précise la bonne réponse, les explications et les suites. */
function verbs(
  correct: Verb,
  feedback: Partial<Record<Verb, string>>,
  outcomes: Partial<Record<Verb, Step[]>> = {},
): DecisionOption[] {
  const all: { id: Verb; label: string; icon: string }[] = [
    { id: 'garder', label: 'Garder', icon: 'carry' },
    { id: 'partager', label: 'Partager', icon: 'pass' },
    { id: 'proteger', label: 'Protéger', icon: 'shield' },
    { id: 'recuperer', label: 'Récupérer', icon: 'steal' },
  ];
  return all.map((v) => ({
    ...v,
    correct: v.id === correct,
    feedback: feedback[v.id],
    outcome: outcomes[v.id],
  }));
}

export const puckKeep = scenario({
  id: 'qz-ffhg-keep',
  title: 'Personne autour de toi',
  tags: ['quiz', 'FFHG', 'notre ami le palet'],
  surface: SURFACE,
  players: [
    me(P(6, 10)),
    opp('a1', '4', P(24, 4)),
    opp('a2', '5', P(24, 16)),
    goalie('g-away', 'away', P(26.4, 10)),
  ],
  puck: { carrier: 'me' },
  steps: steps('fk', [
    { title: 'Tu as le palet', moves: { me: { path: [P(10, 10)], style: 'small' } } },
    {
      title: 'Garder : tu avances avec le palet',
      decision: {
        prompt: 'Tu as le palet et personne n’est près de toi. Tu fais quoi ?',
        options: verbs('garder', {
          garder: 'Oui ! La glace est libre : tu gardes le palet et tu avances vers le but.',
          partager: 'Tu peux, mais rien ne presse : personne ne te gêne, avance avec le palet.',
          proteger: 'Personne ne t’attaque : pas besoin de te protéger, avance !',
          recuperer: 'Tu as déjà le palet !',
        }),
      },
      moves: {
        me: { path: [P(17, 10)], style: 'carry' },
        a1: { path: [P(21.5, 6)] },
        a2: { path: [P(21.5, 14)] },
      },
    },
  ]),
});

export const puckShare = scenario({
  id: 'qz-ffhg-share',
  title: 'Un adversaire arrive, un partenaire est libre',
  tags: ['quiz', 'FFHG', 'notre ami le palet'],
  surface: SURFACE,
  players: [
    me(P(7, 13)),
    ally('mate', '7', P(12, 5)),
    opp('d1', '4', P(17.5, 12.5)),
    goalie('g-away', 'away', P(26.4, 10)),
  ],
  puck: { carrier: 'me' },
  steps: steps('fs', [
    {
      title: 'Il vient sur toi',
      moves: { me: { path: [P(10.5, 13)], style: 'small' }, d1: { path: [P(14.4, 12.8)] } },
    },
    {
      title: 'Partager : passe au partenaire libre',
      decision: {
        prompt: 'Un adversaire arrive sur toi et ton partenaire est libre. Tu fais quoi ?',
        options: verbs(
          'partager',
          {
            partager:
              'Oui ! Ton partenaire est libre : tu partages le palet avant que l’adversaire arrive.',
            garder: 'Il va te prendre le palet : ton partenaire était libre !',
            proteger: 'Tu pourrais, mais ton partenaire est libre : la passe est plus simple.',
            recuperer: 'Tu as déjà le palet !',
          },
          {
            garder: outcome('fs-g', [
              {
                title: 'Tu gardes…',
                moves: {
                  me: { path: [P(12.6, 13)], style: 'carry' },
                  d1: { path: [P(13.8, 13.4)] },
                },
              },
              { title: 'Il prend le palet', puck: { type: 'take', by: 'd1' } },
            ]),
          },
        ),
      },
      moves: { mate: { path: [P(16, 5.5)] } },
      puck: { type: 'pass', to: 'mate' },
    },
    { title: 'Il fonce au but', moves: { mate: { path: [P(21, 7)], style: 'small' } } },
    {
      title: 'Tir',
      moves: { 'g-away': { path: [P(26.7, 8.8)] } },
      puck: { type: 'shot', target: P(28, 10.75), delay: 0.5 },
    },
  ]),
});

export const puckProtect = scenario({
  id: 'qz-ffhg-protect',
  title: 'Un adversaire te colle',
  tags: ['quiz', 'FFHG', 'notre ami le palet'],
  surface: SURFACE,
  players: [me(P(13, 18)), ally('mate', '7', P(20, 8)), opp('a1', '4', P(9.5, 17))],
  puck: { carrier: 'me' },
  steps: steps('fp', [
    {
      title: 'Il te poursuit le long de la bande',
      moves: { me: { path: [P(16.5, 18.2)], style: 'small' }, a1: { path: [P(13, 17.6)] } },
    },
    {
      title: 'Protéger : ton corps entre lui et le palet',
      note: 'Le palet reste du côté opposé à l’adversaire.',
      decision: {
        prompt: 'Il te colle par derrière et ton partenaire n’est pas encore libre. Tu fais quoi ?',
        options: verbs('proteger', {
          proteger: 'Oui ! Ton corps entre lui et le palet : il ne peut pas l’atteindre.',
          garder: 'Garder oui, mais en le protégeant : il est juste derrière toi.',
          partager: 'Ton partenaire n’est pas libre : la passe risque d’être perdue.',
          recuperer: 'Tu as déjà le palet !',
        }),
      },
      moves: {
        me: { path: [P(19, 18.3), P(21.5, 17.2)], style: 'carry' },
        a1: { path: [P(16.5, 17.8)] },
        mate: { path: [P(22, 10)] },
      },
    },
    { title: 'Ton partenaire se démarque : passe', puck: { type: 'pass', to: 'mate' } },
  ]),
});

export const puckRecover = scenario({
  id: 'qz-ffhg-recover',
  title: 'L’adversaire a le palet',
  tags: ['quiz', 'FFHG', 'notre ami le palet', 'défense'],
  surface: SURFACE,
  players: [
    goalie('g-home', 'home', P(3.6, 10)),
    me(P(13.5, 8.5)),
    opp('a1', '9', P(19.5, 12), { facing: Math.PI }),
  ],
  puck: { carrier: 'a1' },
  steps: steps('fr', [
    {
      title: 'Il avance vers ta cage',
      moves: { a1: { path: [P(16.8, 11.6)], style: 'small' }, me: { path: [P(14.2, 9.8)] } },
    },
    {
      title: 'Récupérer : crosse sur le palet',
      decision: {
        prompt: 'C’est l’adversaire qui a le palet. Tu fais quoi ?',
        options: verbs('recuperer', {
          recuperer: 'Oui ! Crosse sur la glace, tu vas chercher le palet.',
          garder: 'C’est lui qui a le palet : il faut d’abord le récupérer.',
          partager: 'Tu n’as pas le palet : il faut d’abord le récupérer.',
          proteger: 'Tu n’as pas le palet à protéger : va le récupérer !',
        }),
      },
      moves: { a1: { path: [P(15.6, 11.5)], style: 'carry' }, me: { path: [P(14.6, 10.8)] } },
      puck: { type: 'take', by: 'me', delay: 0.5 },
    },
    {
      title: 'Et tu repars à l’attaque',
      moves: { me: { path: [P(17, 8), P(21, 7.5)], style: 'small' } },
    },
  ]),
});

export const looseRace = scenario({
  id: 'qz-ffhg-loose',
  title: 'Le palet est libre',
  tags: ['quiz', 'FFHG', 'palet libre'],
  surface: SURFACE,
  players: [me(P(9.5, 7.5)), opp('a1', '4', P(21.5, 12.5)), goalie('g-away', 'away', P(26.4, 10))],
  puck: { pos: P(15, 10) },
  steps: steps('fl', [
    {
      title: 'Personne n’a le palet',
      moves: { me: { path: [P(10.5, 8)] }, a1: { path: [P(20.5, 12)] } },
    },
    {
      title: 'Le premier sur le palet',
      decision: {
        prompt: 'Le palet est libre entre toi et un adversaire. Tu fais quoi ?',
        options: [
          {
            id: 'a',
            icon: 'arrow-up',
            label: 'J’y vais le premier',
            correct: true,
            feedback: 'Oui ! Le premier sur un palet libre l’emporte. Ensuite tu le protèges.',
          },
          {
            id: 'b',
            icon: 'wait',
            label: 'J’attends qu’il vienne',
            correct: false,
            feedback: 'Il arrive le premier et il repart avec le palet.',
            outcome: outcome('fl-b', [
              { title: 'Tu attends…', moves: { a1: { path: [P(15.9, 10.4)] } } },
              { title: 'Il prend le palet', puck: { type: 'take', by: 'a1' } },
            ]),
          },
        ],
      },
      moves: { me: { path: [P(14, 9.6)] }, a1: { path: [P(19, 11.5)] } },
      puck: { type: 'take', by: 'me', delay: 0.7 },
    },
    { title: 'Tu repars avec', moves: { me: { path: [P(17.5, 7)], style: 'small' } } },
  ]),
});

export const everyoneDefends = scenario({
  id: 'qz-ffhg-everyone',
  title: 'On perd le palet',
  tags: ['quiz', 'FFHG', 'défense'],
  surface: SURFACE,
  players: [
    goalie('g-home', 'home', P(3.6, 10)),
    me(P(22, 6)),
    ally('mate', '7', P(23, 12.5), { facing: 0 }),
    opp('a1', '4', P(24.6, 14.2), { facing: Math.PI }),
    goalie('g-away', 'away', P(26.4, 10)),
  ],
  puck: { carrier: 'mate' },
  steps: steps('fe', [
    { title: 'Ton partenaire perd le palet', puck: { type: 'take', by: 'a1' } },
    { title: 'Il part vers ta cage', moves: { a1: { path: [P(17, 13.5)], style: 'small' } } },
    {
      title: 'Tout le monde défend',
      note: 'En U9 / U11, pas de poste fixe : tout le monde attaque et tout le monde défend.',
      decision: {
        prompt: 'Vous avez perdu le palet et tu es devant leur cage. Tu fais quoi ?',
        options: [
          {
            id: 'a',
            icon: 'arrow-left',
            label: 'Je reviens défendre',
            correct: true,
            feedback:
              'Oui ! En U9 / U11 il n’y a pas d’attaquant ni de défenseur : tout le monde revient.',
          },
          {
            id: 'b',
            icon: 'wait',
            label: 'J’attends devant leur cage',
            correct: false,
            feedback:
              'Il n’y a pas de poste fixe : si tu restes devant, il est seul contre ton gardien.',
            outcome: outcome('fe-b', [
              { title: 'Il est seul…', moves: { a1: { path: [P(7, 11.5)], style: 'small' } } },
              {
                title: 'But adverse',
                moves: { 'g-home': { path: [P(3.4, 11.3)] } },
                puck: { type: 'shot', target: P(1.9, 9.25), delay: 0.5 },
              },
            ]),
          },
        ],
      },
      moves: {
        me: { path: [P(16, 8), P(9, 10.5)] },
        a1: { path: [P(11.5, 12.6)], style: 'small' },
      },
    },
    { title: 'Tu récupères le palet', puck: { type: 'take', by: 'me' } },
  ]),
});

export const FFHG_PUCK_QUIZZES = [
  puckKeep,
  puckShare,
  puckProtect,
  puckRecover,
  looseRace,
  everyoneDefends,
];
