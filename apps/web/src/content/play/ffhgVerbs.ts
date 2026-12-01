import type { PlayChoice } from '@hockey-strat/engine';
import { P, ally, goalie, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('verbes');

type Verb = 'garder' | 'partager' | 'proteger' | 'recuperer';
const VERB: Record<Verb, { label: string; icon: string }> = {
  garder: { label: 'Garder', icon: 'carry' },
  partager: { label: 'Partager', icon: 'pass' },
  proteger: { label: 'Protéger', icon: 'shield' },
  recuperer: { label: 'Récupérer', icon: 'steal' },
};
/** Un choix « verbe FFHG ». */
const verb = (
  v: Verb,
  grade: PlayChoice['grade'],
  at: { x: number; y: number },
  next: string,
  why: string,
) => choice(v, VERB[v].label, VERB[v].icon, grade, at, next, why);

/**
 * « Notre ami le palet » (FFHG, Philosophie d'Actions p. 12) en une seule action :
 * garder, partager, récupérer, protéger, sur tiers de glace. 4 moments de choix.
 */
export const ffhgVerbs = playTree({
  id: 'play-ffhg-verbs',
  title: 'Les 4 verbes du palet',
  description: '« Notre ami le palet » de la FFHG : à chaque moment, choisis le bon verbe.',
  tags: ['FFHG', 'notre ami le palet', 'tiers de glace'],
  level: 1,
  surface: 'ice-third',
  players: [
    me(P(5, 10)),
    ally('mate', '7', P(8, 4)),
    opp('a1', '4', P(24, 4.5)),
    opp('a2', '5', P(22, 16.5)),
    goalie('g-away', 'away', P(26.4, 10)),
  ],
  puck: { carrier: 'me' },
  start: 'A',
  nodes: [
    node(
      'A',
      [
        {
          title: 'Tu as le palet',
          moves: { me: { path: [P(8.5, 10)], style: 'small' }, mate: { path: [P(11, 4.5)] } },
        },
      ],
      ask(
        'Personne devant toi. Que fais-tu du palet ?',
        verb(
          'garder',
          'good',
          P(14, 10),
          'B',
          'La glace est libre : tu gardes le palet et tu avances.',
        ),
        verb(
          'partager',
          'risky',
          P(12, 5),
          'R1',
          'Tu peux, mais rien ne presse : avance d’abord avec le palet.',
        ),
        verb('recuperer', 'bad', P(8, 15), 'X1', 'Tu as déjà le palet ! En hésitant, le 5 arrive.'),
      ),
    ),
    node(
      'R1',
      [
        {
          title: 'Tu passes au 7',
          moves: { mate: { path: [P(14, 4.8)] } },
          puck: { type: 'pass', to: 'mate' },
        },
      ],
      end(
        'ok',
        'Passe réussie',
        'Bien, mais personne ne te gênait : tu pouvais garder et avancer.',
      ),
    ),
    node(
      'X1',
      [
        { title: 'Tu hésites…', moves: { a2: { path: [P(10, 11.6)] } } },
        { title: 'Le 5 prend le palet', puck: { type: 'take', by: 'a2' } },
      ],
      end('lost', 'Palet perdu', 'Quand tu as le palet et de la place : garder, c’est avancer.'),
    ),
    node(
      'B',
      [
        {
          title: 'Garder : tu avances',
          moves: {
            me: { path: [P(14.5, 10)], style: 'carry' },
            mate: { path: [P(16, 4.6)] },
            a2: { path: [P(17.5, 13.2)] },
          },
        },
      ],
      ask(
        'Le 5 arrive sur toi, le 7 est libre. Que fais-tu ?',
        verb(
          'partager',
          'good',
          P(17, 5),
          'C',
          'Le 7 est libre : tu partages avant que le 5 arrive.',
        ),
        verb(
          'proteger',
          'risky',
          P(13, 7),
          'R2',
          'Tu gardes le palet, mais l’attaque n’avance plus.',
        ),
        verb('garder', 'bad', P(17, 11), 'X2', 'Tu gardes face au 5 : il te prend le palet.'),
      ),
    ),
    node(
      'R2',
      [
        {
          title: 'Tu protèges',
          moves: { me: { path: [P(14, 8.5)], style: 'protect' }, a2: { path: [P(15.6, 10.6)] } },
        },
      ],
      end(
        'ok',
        'Palet gardé',
        'Bien protégé, mais le 7 était libre : partager faisait avancer l’attaque.',
      ),
    ),
    node(
      'X2',
      [
        {
          title: 'Tu gardes…',
          moves: { me: { path: [P(16.2, 10.4)], style: 'carry' }, a2: { path: [P(17.2, 11.6)] } },
        },
        { title: 'Le 5 prend le palet', puck: { type: 'take', by: 'a2' } },
      ],
      end('lost', 'Palet perdu', 'Un adversaire arrive et un partenaire est libre : partage.'),
    ),
    node(
      'C',
      [
        { title: 'Partager : passe au 7', puck: { type: 'pass', to: 'mate' } },
        {
          title: 'Le 7 avance',
          moves: {
            mate: { path: [P(18.3, 4.8)], style: 'small' },
            me: { path: [P(18, 9.5)] },
            a1: { path: [P(21, 5.7)] },
          },
        },
        {
          title: 'Le 4 prend le palet au 7',
          moves: { me: { path: [P(19, 8.6)] } },
          puck: { type: 'take', by: 'a1' },
        },
      ],
      ask(
        'Le 4 vient de prendre le palet au 7. Que fais-tu ?',
        verb(
          'recuperer',
          'good',
          P(21, 6),
          'D',
          'Tout de suite, crosse sur la glace : tu vas récupérer le palet.',
        ),
        verb(
          'garder',
          'bad',
          P(16, 12),
          'X3',
          'Tu n’as pas le palet ! Pendant que tu regardes, le 4 s’en va.',
        ),
        verb(
          'proteger',
          'risky',
          P(15, 9),
          'R3',
          'Tu recules pour protéger ta cage : prudent, mais le palet reste à eux.',
        ),
      ),
    ),
    node(
      'X3',
      [
        {
          title: 'Le 4 s’en va',
          moves: { a1: { path: [P(19.8, 7.4), P(15, 6.8), P(9, 6)], style: 'small' } },
        },
      ],
      end('lost', 'Palet perdu', 'Quand l’adversaire a le palet : récupérer, tout de suite.'),
    ),
    node(
      'R3',
      [
        {
          title: 'Tu recules',
          moves: {
            me: { path: [P(13, 9)], backwards: true },
            a1: { path: [P(19.5, 7.6)], style: 'small' },
          },
        },
      ],
      end(
        'ok',
        'Bien placé',
        'Tu protèges ta cage, mais en récupérant tout de suite tu reprenais le palet.',
      ),
    ),
    node(
      'D',
      [
        {
          title: 'Récupérer : tu prends le palet',
          moves: {
            me: { path: [P(20.4, 7.2)], style: 'protect' },
            a1: { path: [P(21.4, 5.3)], style: 'carry' },
          },
          puck: { type: 'take', by: 'me', delay: 0.4 },
        },
      ],
      ask(
        'Tu as récupéré le palet, le 4 te colle. Que fais-tu ?',
        verb(
          'proteger',
          'good',
          P(22, 11),
          'E',
          'Ton corps entre le 4 et le palet : il ne peut plus le toucher.',
        ),
        verb(
          'partager',
          'risky',
          P(19, 3),
          'R4',
          'Le 7 est tombé derrière : la passe est difficile.',
        ),
        verb('garder', 'bad', P(23, 7), 'X4', 'Sans te protéger, le 4 reprend le palet.'),
      ),
    ),
    node(
      'E',
      [
        {
          title: 'Protéger : tu files vers la cage',
          moves: { me: { path: [P(22.5, 10.5)], style: 'protect' }, a1: { path: [P(20.5, 7)] } },
        },
        {
          title: 'BUT !',
          moves: { 'g-away': { path: [P(26.7, 12)] } },
          puck: { type: 'shot', target: P(27.95, 9.2), delay: 0.4 },
        },
      ],
      end(
        'goal',
        'BUT !',
        'Garder, partager, récupérer, protéger : les 4 verbes en une seule action !',
      ),
    ),
    node(
      'R4',
      [
        {
          title: 'Passe difficile',
          moves: { mate: { path: [P(17.5, 4.2)] } },
          puck: { type: 'pass', to: 'mate' },
        },
      ],
      end('ok', 'Passe réussie… de justesse', 'Ça passe, mais protéger le palet était plus sûr.'),
    ),
    node(
      'X4',
      [
        {
          title: 'Tu gardes sans protéger…',
          moves: { me: { path: [P(21.5, 7.8)], style: 'carry' }, a1: { path: [P(21.6, 6.6)] } },
        },
        { title: 'Le 4 reprend le palet', puck: { type: 'take', by: 'a1' } },
      ],
      end('lost', 'Palet perdu', 'Avec un adversaire collé à toi : protège le palet.'),
    ),
  ],
});
