import { P, goalie, me, opp, scenario, steps } from '../builders';

/**
 * Remontée solo demandée : le gardien fait la passe, on dribble tout droit,
 * on esquive deux adversaires par l'extérieur, puis on repique au centre
 * et on contourne le gardien pour marquer.
 */
export const soloRush = scenario({
  id: 'ex-solo-rush',
  title: 'Remontée solo jusqu’au but',
  description:
    'Le gardien te passe le palet, tu remontes toute la glace en dribblant, tu esquives deux adversaires par l’extérieur AVANT leur crosse, puis tu repiques au centre et tu contournes le gardien.',
  tags: ['attaque', '1 contre 1', 'feinte', 'exemple'],
  surface: 'ice',
  players: [
    goalie('g-home', 'home', P(5.2, 15)),
    me(P(9, 21)),
    opp('d1', '4', P(24, 18.5)),
    opp('d2', '5', P(40, 22.5)),
    goalie('g-away', 'away', P(54.8, 15)),
  ],
  puck: { carrier: 'g-home' },
  steps: steps('solo', [
    {
      title: 'Le gardien te fait la passe',
      note: 'Crosse sur la glace, tu montres ta palette au gardien : « je suis là ! »',
      moves: { me: { path: [P(11, 21)] } },
      puck: { type: 'pass', to: 'me' },
    },
    {
      title: 'Dribble tout droit, tête haute',
      note: 'Petits dribbles et tête levée : tu regardes où est l’adversaire.',
      moves: {
        me: { path: [P(15, 20.5)], style: 'small' },
        d1: { path: [P(21.5, 20)] },
      },
    },
    {
      title: 'Esquive vers l’extérieur… AVANT sa crosse !',
      note: 'Tu changes de direction avant d’entrer dans le cercle rouge (sa portée de crosse) : grand dribble vers la bande.',
      moves: {
        me: { path: [P(17.5, 22.6), P(20.5, 25.4), P(24, 26)], style: 'wide' },
        d1: { path: [P(20, 21)], delay: 0.4 },
      },
    },
    {
      title: 'Accélère tout droit',
      note: 'Il est derrière toi : petits dribbles et tu files tout droit.',
      moves: {
        me: { path: [P(31, 26)], style: 'small' },
        d1: { path: [P(22, 24)] },
        d2: { path: [P(37, 24.5)] },
      },
    },
    {
      title: 'Deuxième esquive vers l’extérieur',
      note: 'Même idée : tu pars sur le côté avant qu’il puisse toucher le palet.',
      moves: {
        me: { path: [P(32.8, 27.4), P(36, 28.3), P(39.5, 28)], style: 'wide' },
        d2: { path: [P(35.5, 25.2)], delay: 0.3 },
      },
    },
    {
      title: 'Tout droit vers la zone',
      note: 'Tu entres dans la zone adverse avec de la vitesse.',
      moves: {
        me: { path: [P(46, 26.5)], style: 'small' },
        d2: { path: [P(39, 25.5)] },
      },
    },
    {
      title: 'Repique vers l’intérieur',
      note: 'Tu reviens vers le milieu, face à la cage. Le gardien se déplace avec toi pour protéger sa cage.',
      moves: { me: { path: [P(49.5, 21.5), P(51.2, 17.6)], style: 'small' } },
    },
    {
      title: 'Feinte sur le gardien',
      note: 'Tu fais semblant de partir à droite : le gardien glisse de ce côté.',
      moves: {
        me: { path: [P(52, 17.4)], style: 'carry' },
        'g-away': { path: [P(55, 16.2)], delay: 0.15 },
      },
    },
    {
      title: 'Passe à côté de lui',
      note: 'Grand dribble de l’autre côté : il ne peut pas revenir assez vite.',
      moves: {
        me: { path: [P(52.8, 15.2), P(53.4, 13.2)], style: 'wide' },
        'g-away': { path: [P(55.1, 15.4)], delay: 0.5 },
      },
    },
    {
      title: 'Et BUT !',
      note: 'Tu glisses le palet dans le côté ouvert de la cage.',
      moves: { 'g-away': { path: [P(55.2, 15.0)], delay: 0.1 } },
      puck: { type: 'shot', target: P(56.3, 14.1) },
    },
  ]),
});
