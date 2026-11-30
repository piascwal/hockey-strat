import { P, ally, goalie, me, opp } from '../builders';
import { ask, choice, end, nodesFor, playTree } from './builders';

const node = nodesFor('piege');

/**
 * Coincé dans son coin : l'erreur la plus fréquente à 8-10 ans est de rendre le palet
 * devant sa cage (passe au milieu ou passe en retrait au gardien). On sort par la bande.
 */
export const cornerTrap = playTree({
  id: 'play-corner-trap',
  title: 'Coincé dans ton coin',
  description:
    'Le 9 te presse, le 8 attend devant ta cage. Jamais de passe devant ta cage : sors par la bande !',
  tags: ['sortie de zone', 'protection du palet', 'erreur fréquente'],
  level: 1,
  surface: 'ice',
  players: [
    goalie('g-home', 'home', P(5.2, 15)),
    me(P(5, 25.5)),
    ally('mate', '7', P(18, 26)),
    opp('a1', '9', P(12, 22), { facing: Math.PI }),
    opp('a2', '8', P(11, 15), { facing: Math.PI }),
  ],
  puck: { carrier: 'me' },
  start: 'A',
  nodes: [
    node(
      'A',
      [
        {
          title: 'Tu récupères le palet dans ton coin',
          moves: { me: { path: [P(6.5, 26.5)], style: 'carry' }, a1: { path: [P(10, 24.3)] } },
        },
      ],
      ask(
        'Le 9 arrive, le 8 attend devant ta cage. Que fais-tu ?',
        choice(
          'protect',
          'Je protège le long de la bande',
          'shield',
          'good',
          P(10, 28),
          'B',
          'Ton corps entre le 9 et le palet, le long de la bande : loin de ta cage.',
        ),
        choice(
          'clear',
          'Je dégage le long de la bande',
          'shot',
          'risky',
          P(20, 28.5),
          'R1',
          'Le danger est écarté, mais tu rends le palet à l’adversaire.',
        ),
        choice(
          'front',
          'Passe devant ma cage',
          'pass',
          'bad',
          P(10, 18),
          'X1',
          'C’est l’erreur qui coûte le plus de buts : le palet devant ta cage est un cadeau pour le 8.',
        ),
        choice(
          'goalie',
          'Je redonne au gardien',
          'goalie',
          'bad',
          P(4, 19),
          'X2',
          'Sous la pression, ton gardien n’a pas le temps de relancer : le palet traîne devant la cage.',
        ),
      ),
    ),
    node(
      'X1',
      [
        {
          title: 'Passe devant ta cage…',
          moves: { a2: { path: [P(10, 16.8)] }, 'g-home': { path: [P(5, 17.2)] } },
          puck: { type: 'pass', to: 'a2' },
        },
        {
          title: 'Le 8 tire, but',
          moves: { 'g-home': { path: [P(5, 17.3)] } },
          puck: { type: 'shot', target: P(3.3, 14.2) },
        },
      ],
      end(
        'lost',
        'But encaissé',
        'Devant ta cage, jamais de passe au milieu. Le long de la bande, toujours.',
      ),
    ),
    node(
      'X2',
      [
        {
          title: 'Tu redonnes au gardien…',
          moves: { a2: { path: [P(7.4, 16.6)] } },
          puck: { type: 'pass', to: 'g-home' },
        },
        {
          title: 'Le palet lui échappe',
          moves: { 'g-home': { path: [P(5, 13.6)] } },
          puck: { type: 'take', by: 'a2' },
        },
        {
          title: 'Le 8 marque',
          moves: { 'g-home': { path: [P(5, 13.6)] } },
          puck: { type: 'shot', target: P(3.3, 15.8) },
        },
      ],
      end(
        'lost',
        'But encaissé',
        'Ne rends pas le palet à ton gardien quand un adversaire est devant la cage.',
      ),
    ),
    node(
      'R1',
      [
        {
          title: 'Tu dégages',
          moves: { mate: { path: [P(22, 25)] } },
          puck: { type: 'loose', path: [P(32, 28.5)] },
        },
      ],
      end(
        'ok',
        'Danger écarté',
        'Plus de danger… mais plus de palet non plus. En le protégeant, tu le gardais.',
      ),
    ),
    node(
      'B',
      [
        {
          title: 'Tu protèges le long de la bande',
          moves: {
            me: { path: [P(9, 27.6), P(12.5, 27.8)], style: 'protect' },
            a1: { path: [P(9.4, 26), P(9.8, 26.2)], delay: 0.4 },
            mate: { path: [P(20, 26.5)] },
          },
        },
      ],
      ask(
        'Tu as gardé le palet. Le 7 est le long de la bande, le 8 toujours devant ta cage.',
        choice(
          'boards',
          'Passe au 7 par la bande',
          'pass',
          'good',
          P(19, 27),
          'C',
          'Le long de la bande, loin de ta cage : la passe sûre, vers l’avant.',
        ),
        choice(
          'middle',
          'Passe au milieu',
          'pass',
          'bad',
          P(13, 19),
          'X3',
          'Le 8 attend justement au milieu, devant ta cage.',
        ),
        choice(
          'goalie',
          'Je redonne au gardien',
          'goalie',
          'bad',
          P(6, 21),
          'X4',
          'Le 8 est tout près de ta cage : le gardien n’a pas le temps.',
        ),
      ),
    ),
    node(
      'X3',
      [
        {
          title: 'Passe au milieu…',
          moves: { a2: { path: [P(12.5, 18.6)] }, 'g-home': { path: [P(5, 17)] } },
          puck: { type: 'pass', to: 'a2' },
        },
        {
          title: 'Le 8 tire, but',
          moves: { 'g-home': { path: [P(5, 17.3)] } },
          puck: { type: 'shot', target: P(3.3, 14.2) },
        },
      ],
      end(
        'lost',
        'But encaissé',
        'Le milieu, devant ta cage, c’est la zone interdite pour une passe.',
      ),
    ),
    node(
      'X4',
      [
        {
          title: 'Tu redonnes au gardien…',
          moves: { a2: { path: [P(7.4, 16.6)] } },
          puck: { type: 'pass', to: 'g-home' },
        },
        {
          title: 'Le palet lui échappe',
          moves: { 'g-home': { path: [P(5, 13.6)] } },
          puck: { type: 'take', by: 'a2' },
        },
        {
          title: 'Le 8 marque',
          moves: { 'g-home': { path: [P(5, 13.6)] } },
          puck: { type: 'shot', target: P(3.3, 15.8) },
        },
      ],
      end(
        'lost',
        'But encaissé',
        'Même après avoir bien protégé, la sortie se fait par la bande, pas par le gardien.',
      ),
    ),
    node(
      'C',
      [
        { title: 'Passe au 7 par la bande', puck: { type: 'pass', to: 'mate' } },
        {
          title: 'Vous sortez de la zone',
          moves: { mate: { path: [P(28, 26.5)], style: 'small' }, me: { path: [P(19, 23)] } },
        },
      ],
      end(
        'win',
        'Sortie de zone réussie !',
        'Protéger, puis passer le long de la bande : jamais devant ta cage.',
      ),
    ),
  ],
});
