import { P, ally, me, opp, scenario, steps } from '../builders';

/** Sous pression le long de la bande : demi-tour pour protéger le palet. */
export const escapeTurn = scenario({
  id: 'ex-escape-turn',
  title: 'Sous pression : demi-tour',
  description:
    'Un adversaire arrive en face le long de la bande. Au lieu de foncer dans sa crosse, tu fais demi-tour en gardant ton corps entre lui et le palet.',
  tags: ['protection du palet', 'demi-tour'],
  surface: 'ice',
  players: [me(P(38, 26.5)), ally('mate', '7', P(34, 14)), opp('d1', '4', P(50, 25))],
  puck: { carrier: 'me' },
  steps: steps('esc', [
    {
      title: 'Tu avances le long de la bande',
      moves: { me: { path: [P(42.5, 26.5)], style: 'small' }, d1: { path: [P(47.5, 25.8)] } },
    },
    {
      title: 'Il arrive : demi-tour !',
      note: 'Virage serré vers l’intérieur, le palet reste loin de sa crosse.',
      moves: {
        me: { path: [P(43.8, 25.6), P(43.6, 23.8), P(41.8, 23.4)], style: 'carry' },
        d1: { path: [P(46.3, 25.4)], delay: 0.3 },
      },
    },
    {
      title: 'Protège le palet',
      note: 'Ton corps est entre lui et le palet. Tête haute : cherche un partenaire.',
      moves: {
        me: { path: [P(38.5, 21.5)], style: 'small' },
        d1: { path: [P(43.5, 23.5)] },
        mate: { path: [P(38, 13.5)] },
      },
    },
    {
      title: 'Passe au partenaire libre',
      puck: { type: 'pass', to: 'mate' },
      moves: { mate: { path: [P(42, 12.5)] } },
    },
  ]),
});
