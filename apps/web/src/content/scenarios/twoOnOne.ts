import { P, ally, goalie, me, opp, scenario, steps } from '../builders';

/** 2 contre 1 : attirer le défenseur puis passer au partenaire seul. */
export const twoOnOne = scenario({
  id: 'ex-two-on-one',
  title: '2 contre 1 : attire puis passe',
  description:
    'Tu fonces vers le but avec le palet. Si le défenseur vient sur toi, ton partenaire est seul : passe-lui !',
  tags: ['attaque', 'passe', '2 contre 1'],
  surface: 'ice',
  players: [
    me(P(31, 19)),
    ally('mate', '7', P(31, 9)),
    opp('d1', '4', P(45, 14)),
    goalie('g-away', 'away', P(54.8, 15)),
  ],
  puck: { carrier: 'me' },
  steps: steps('2v1', [
    {
      title: 'Fonce vers le but',
      note: 'Menace le but : le défenseur doit choisir.',
      moves: {
        me: { path: [P(39, 18.5)], style: 'small' },
        mate: { path: [P(39, 9.5)] },
        d1: { path: [P(46, 14.5)], backwards: true },
      },
    },
    {
      title: 'Le défenseur vient sur toi',
      note: 'Il quitte ton partenaire… qui se retrouve seul.',
      moves: {
        me: { path: [P(41.5, 18.2)], style: 'small' },
        mate: { path: [P(43, 10)] },
        d1: { path: [P(44.2, 20.4)] },
      },
    },
    {
      title: 'Passe au partenaire seul',
      note: 'Passe à plat, sur sa palette.',
      moves: { mate: { path: [P(47.5, 11.2)] }, me: { path: [P(44, 19)] } },
      puck: { type: 'pass', to: 'mate' },
    },
    {
      title: 'Il tire, toi tu vas au but',
      note: 'Va devant la cage pour un éventuel rebond.',
      moves: { me: { path: [P(51, 17)] }, 'g-away': { path: [P(55.3, 14)] } },
      puck: { type: 'shot', target: P(56.3, 15.75), delay: 0.5 },
    },
  ]),
});
