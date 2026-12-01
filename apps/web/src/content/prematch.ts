import type { Drawing, Scenario } from '@hockey-strat/engine';
import type { IconName } from '../shared/ui/Icon';
import { P, ally, goalie, me, opp, scenario, steps } from './builders';

/**
 * Fiche d'avant-match : les consignes à se répéter avant chaque match, par niveau.
 * Chaque consigne a une petite animation (tiers de glace, format U9 / U11).
 */
export interface PrematchRule {
  id: string;
  icon: IconName;
  /** Phrase courte, à dire à l'enfant. */
  title: string;
  /** Une phrase courte, montrée avec l'animation. */
  detail: string;
  /** Explications supplémentaires (pour le coach ou si l'enfant veut en savoir plus). */
  more?: string;
  scenario: Scenario;
}

export interface PrematchLevel {
  level: 0 | 1 | 2;
  title: string;
  subtitle: string;
  rules: PrematchRule[];
}

const S = 'ice-third';
const awayGoalie = () => goalie('g-away', 'away', P(26.4, 10));

/** Traits de « regard » (dessins) pour montrer ce que l'enfant doit voir. */
const look = (
  stepId: string,
  from: { x: number; y: number },
  to: { x: number; y: number },
  color: string,
  id: string,
): Drawing => ({
  id,
  stepId,
  points: [from, to],
  color,
  width: 0.14,
  arrow: true,
});

// ---------------------------------------------------------------- Niveau 0

const buzzer = scenario({
  id: 'pm-buzzer',
  title: 'Je joue jusqu’à la sonnerie',
  surface: S,
  players: [me(P(8, 12)), ally('mate', '7', P(10, 5)), opp('d1', '4', P(19, 13)), awayGoalie()],
  puck: { carrier: 'me' },
  steps: steps('pm-buzzer', [
    {
      title: 'Je joue à fond, sans regarder le temps',
      moves: { me: { path: [P(13, 12)], style: 'small' }, d1: { path: [P(17.5, 13)] } },
    },
    {
      title: 'Je partage avec le 7',
      moves: { mate: { path: [P(13.5, 5.5)] }, me: { path: [P(15.5, 15)] } },
      puck: { type: 'pass', to: 'mate' },
    },
    {
      title: 'Driiing ! La sonnerie : je change',
      moves: { me: { path: [P(15.5, 18.6)] }, mate: { path: [P(14.5, 1.6)] } },
      puck: { type: 'loose', path: [P(15.5, 7)] },
    },
  ]),
});

const stickDown = scenario({
  id: 'pm-stick',
  title: 'Crosse sur la glace',
  surface: S,
  players: [ally('mate', '7', P(8, 7)), me(P(15, 13))],
  puck: { carrier: 'mate' },
  steps: steps('pm-stick', [
    {
      title: 'Crosse en l’air…',
      stickUp: ['me'],
      puck: { type: 'loose', path: [P(15.6, 12.2), P(19, 16.5)] },
    },
    { title: '… le palet m’échappe', stickUp: ['me'], moves: { me: { path: [P(17.6, 15.2)] } } },
    {
      title: 'Je pose ma crosse sur la glace',
      moves: { me: { path: [P(18.2, 15.8)] } },
      puck: { type: 'take', by: 'me', delay: 0.3 },
    },
    {
      title: 'Crosse posée : je suis prêt',
      moves: { me: { path: [P(22, 13.5)], style: 'small' } },
    },
  ]),
});

const wantIt = scenario({
  id: 'pm-want',
  title: 'J’ai envie : je vais au palet',
  surface: S,
  players: [me(P(9.5, 7.5)), opp('a1', '4', P(21.5, 12.5)), awayGoalie()],
  puck: { pos: P(15, 10) },
  steps: steps('pm-want', [
    {
      title: 'Le palet est libre',
      moves: { me: { path: [P(10.5, 8)] }, a1: { path: [P(20.5, 12)] } },
    },
    {
      title: 'Je fonce le premier !',
      moves: { me: { path: [P(14, 9.6)] }, a1: { path: [P(19, 11.5)] } },
      puck: { type: 'take', by: 'me', delay: 0.7 },
    },
    { title: 'Et je le garde', moves: { me: { path: [P(17.5, 7)], style: 'small' } } },
  ]),
});

// ---------------------------------------------------------------- Niveau 1

const eyesUp = scenario({
  id: 'pm-eyes',
  title: 'Je regarde partout',
  surface: S,
  players: [me(P(7, 13)), ally('mate', '7', P(12, 5)), opp('d1', '4', P(17, 13)), awayGoalie()],
  puck: { carrier: 'me' },
  steps: steps('pm-eyes', [
    {
      title: 'Je conduis le palet, tête haute',
      moves: {
        me: { path: [P(11, 13)], style: 'small' },
        mate: { path: [P(14, 5.5)] },
        d1: { path: [P(15.8, 13)] },
      },
    },
    { title: 'Je regarde : le palet, le 4 qui arrive, le 7 libre', duration: 2.2 },
    {
      title: 'Alors je passe au 7',
      moves: { mate: { path: [P(18, 6)] } },
      puck: { type: 'pass', to: 'mate' },
    },
  ]),
  drawings: [
    look('pm-eyes-s2', P(11, 12.4), P(14, 6.2), '#1e6fd9', 'l1'),
    look('pm-eyes-s2', P(11.6, 13.2), P(14.8, 13), '#d63a3a', 'l2'),
    look('pm-eyes-s2', P(11.6, 12.6), P(26, 10.4), '#ff8a1f', 'l3'),
  ],
});

const freeSpace = scenario({
  id: 'pm-space',
  title: 'Je trouve l’espace libre',
  surface: S,
  players: [
    ally('mate', '7', P(8, 10)),
    me(P(13, 15.5)),
    opp('d1', '4', P(11, 13)),
    opp('d2', '5', P(18, 7)),
    awayGoalie(),
  ],
  puck: { carrier: 'mate' },
  steps: steps('pm-space', [
    { title: 'Caché derrière le 4, le 7 ne peut pas me passer', duration: 1.6 },
    {
      title: 'Je bouge vers l’espace libre',
      moves: {
        me: { path: [P(16, 13), P(17, 11)] },
        mate: { path: [P(9.5, 10)], style: 'small' },
        d2: { path: [P(19, 5.5)] },
      },
    },
    { title: 'Le 7 peut me passer le palet', puck: { type: 'pass', to: 'me' } },
    { title: 'Je file au but', moves: { me: { path: [P(22, 11)], style: 'small' } } },
  ]),
});

const support = scenario({
  id: 'pm-support',
  title: 'Je propose une solution',
  surface: S,
  players: [ally('mate', '7', P(10, 6)), me(P(8, 14)), opp('d1', '4', P(15, 7)), awayGoalie()],
  puck: { carrier: 'mate' },
  steps: steps('pm-support', [
    {
      title: 'Le 7 est pressé par le 4',
      moves: { d1: { path: [P(13, 6.8)] }, mate: { path: [P(11, 5.6)], style: 'protect' } },
    },
    { title: 'Je me montre, crosse sur la glace', moves: { me: { path: [P(9.5, 11)] } } },
    { title: 'Il me passe le palet', puck: { type: 'pass', to: 'me' } },
    {
      title: 'Et on attaque',
      moves: { me: { path: [P(19, 12)], style: 'small' }, mate: { path: [P(15, 4.5)] } },
    },
  ]),
});

const pressure = scenario({
  id: 'pm-pressure',
  title: 'Ou je gêne l’adversaire',
  surface: S,
  players: [
    me(P(12, 8)),
    opp('a1', '9', P(21, 8), { facing: Math.PI }),
    opp('a2', '8', P(14, 15), { facing: Math.PI }),
    awayGoalie(),
  ],
  puck: { carrier: 'a1' },
  steps: steps('pm-pressure', [
    { title: 'L’adversaire a le palet', moves: { a1: { path: [P(18.5, 8.3)], style: 'small' } } },
    {
      title: 'Je le gêne : crosse dans la ligne de passe',
      moves: { me: { path: [P(15.6, 10.4)] } },
    },
    { title: 'Sa passe est coupée !', puck: { type: 'pass', to: 'me', delay: 0.3 } },
    { title: 'Et je repars', moves: { me: { path: [P(20, 13.5)], style: 'small' } } },
  ]),
});

// ---------------------------------------------------------------- Niveau 2

const dare = scenario({
  id: 'pm-dare',
  title: 'J’ose tenter un dribble',
  surface: S,
  players: [me(P(6, 10)), opp('d1', '4', P(18, 10)), awayGoalie()],
  puck: { carrier: 'me' },
  steps: steps('pm-dare', [
    {
      title: 'En face, c’est un grand',
      moves: {
        me: { path: [P(10, 10)], style: 'small' },
        d1: { path: [P(16, 10)], backwards: true },
      },
    },
    {
      title: 'J’ose : une feinte…',
      moves: {
        me: { path: [P(11.4, 8.9)], style: 'carry' },
        d1: { path: [P(15.4, 9.2)], backwards: true, delay: 0.2 },
      },
    },
    {
      title: '… et je passe !',
      moves: {
        me: { path: [P(12.6, 11.4), P(15.2, 13.4), P(19, 13)], style: 'wide' },
        d1: { path: [P(15.2, 10.3)], delay: 0.5 },
      },
    },
  ]),
});

const shoot = scenario({
  id: 'pm-shoot',
  title: 'J’ose tirer',
  surface: S,
  players: [me(P(13, 13)), opp('d1', '4', P(18, 17)), awayGoalie()],
  puck: { carrier: 'me' },
  steps: steps('pm-shoot', [
    {
      title: 'Je m’approche du but',
      moves: { me: { path: [P(20, 11.8)], style: 'small' }, d1: { path: [P(20.5, 16)] } },
    },
    {
      title: 'Je tire !',
      moves: { 'g-away': { path: [P(26.6, 11.5)] } },
      puck: { type: 'shot', target: P(27.95, 9.25), delay: 0.5 },
    },
  ]),
});

const vary = scenario({
  id: 'pm-vary',
  title: 'Je varie',
  surface: S,
  players: [me(P(8, 12)), ally('mate', '7', P(12, 5)), opp('d1', '4', P(19, 12.5)), awayGoalie()],
  puck: { carrier: 'me' },
  steps: steps('pm-vary', [
    {
      title: 'D’habitude, je dribble…',
      moves: { me: { path: [P(13, 12)], style: 'small' }, d1: { path: [P(17.6, 12.6)] } },
    },
    {
      title: '… cette fois, je fais semblant…',
      moves: {
        me: { path: [P(14.2, 13.2)], style: 'carry' },
        d1: { path: [P(17.4, 13.6)] },
        mate: { path: [P(16, 5.5)] },
      },
    },
    { title: '… et je passe !', puck: { type: 'pass', to: 'mate' } },
    { title: 'Le 7 file au but', moves: { mate: { path: [P(21, 7.5)], style: 'small' } } },
  ]),
});

const adjust = scenario({
  id: 'pm-adjust',
  title: 'J’ajuste',
  surface: S,
  players: [me(P(14, 12)), awayGoalie()],
  puck: { carrier: 'me' },
  steps: steps('pm-adjust', [
    {
      title: 'Essai : je tire sur le gardien…',
      moves: { me: { path: [P(19, 11.5)], style: 'small' } },
    },
    { title: '… arrêté ! Le palet revient', puck: { type: 'shot', target: P(26.9, 10.5) } },
    {
      title: 'Il rebondit vers moi',
      moves: { me: { path: [P(21, 12.4)] } },
      puck: { type: 'loose', path: [P(21.8, 12.4)], pickup: 'me' },
    },
    {
      title: 'J’ajuste : je regarde où il n’est pas',
      moves: { me: { path: [P(22.5, 13)], style: 'carry' }, 'g-away': { path: [P(26.7, 12)] } },
    },
    {
      title: 'Et je tire de l’autre côté !',
      moves: { 'g-away': { path: [P(26.7, 12)] } },
      puck: { type: 'shot', target: P(27.95, 9.2), delay: 0.3 },
    },
  ]),
});

export const PREMATCH: PrematchLevel[] = [
  {
    level: 0,
    title: 'Les bases',
    subtitle: 'Avant même de penser au jeu.',
    rules: [
      {
        id: 'buzzer',
        icon: 'bell',
        title: 'Je joue jusqu’à la sonnerie',
        detail: 'C’est la sonnerie qui dit quand changer.',
        more: 'Je ne regarde pas le temps qui reste : je joue à fond jusqu’à la sonnerie, puis on change tous en même temps.',
        scenario: buzzer,
      },
      {
        id: 'stick',
        icon: 'stick',
        title: 'Crosse sur la glace',
        detail: 'Crosse posée : je suis prêt.',
        more: 'Une crosse en l’air ou derrière moi laisse passer le palet. Posée sur la glace, je peux recevoir une passe et défendre.',
        scenario: stickDown,
      },
      {
        id: 'want',
        icon: 'trophy',
        title: 'J’ai envie de gagner',
        detail: 'Je fonce sur le palet.',
        more: 'Je veux le palet : sur un palet libre, j’y vais le premier ; je ne le laisse pas à l’adversaire.',
        scenario: wantIt,
      },
    ],
  },
  {
    level: 1,
    title: 'Je regarde',
    subtitle: 'Je lève la tête avant d’agir.',
    rules: [
      {
        id: 'eyes',
        icon: 'eye',
        title: 'Je regarde : palet, adversaires, coéquipiers',
        detail: 'Tête haute avant de choisir.',
        more: 'Je sais où sont le palet, les adversaires et mes partenaires avant de dribbler, passer ou tirer.',
        scenario: eyesUp,
      },
      {
        id: 'space',
        icon: 'free-space',
        title: 'Je trouve les espaces libres',
        detail: 'Je vais là où il n’y a personne.',
        more: 'Sans le palet, je ne reste pas caché derrière un adversaire : je me déplace pour qu’on puisse me faire la passe.',
        scenario: freeSpace,
      },
      {
        id: 'support',
        icon: 'pass',
        title: 'Je propose une solution',
        detail: 'Je me montre, crosse sur la glace.',
        more: 'Quand mon partenaire est pressé, je me place près de lui, en biais, pour qu’il puisse me passer le palet.',
        scenario: support,
      },
      {
        id: 'pressure',
        icon: 'steal',
        title: 'Ou je gêne l’adversaire',
        detail: 'Crosse dans la ligne de passe.',
        more: 'Quand l’adversaire a le palet, je le gêne : je ne le laisse pas jouer tranquille.',
        scenario: pressure,
      },
    ],
  },
  {
    level: 2,
    title: 'J’ose',
    subtitle: 'Oser, tenter, varier, ajuster.',
    rules: [
      {
        id: 'dare',
        icon: 'deke',
        title: 'J’ose tenter',
        detail: 'Je tente, même face à plus fort.',
        more: 'Rester sans rien faire ne marche jamais : je tente un dribble, une passe ou un tir.',
        scenario: dare,
      },
      {
        id: 'shoot',
        icon: 'shot',
        title: 'J’ose tirer',
        detail: 'Près du but, je tire.',
        more: 'On ne marque pas si on ne tire pas.',
        scenario: shoot,
      },
      {
        id: 'vary',
        icon: 'turn',
        title: 'Je varie',
        detail: 'Pas toujours la même chose.',
        more: 'Une fois je dribble, une fois je passe, une fois je tire : l’adversaire ne sait pas ce que je vais faire.',
        scenario: vary,
      },
      {
        id: 'adjust',
        icon: 'undo',
        title: 'J’ajuste',
        detail: 'Ça rate ? J’essaie autrement.',
        more: 'Je réfléchis à ce qui n’a pas marché et je change : un autre côté, un autre geste.',
        scenario: adjust,
      },
    ],
  },
];

export const PREMATCH_SCENARIOS: Scenario[] = PREMATCH.flatMap((l) =>
  l.rules.map((r) => r.scenario),
);
