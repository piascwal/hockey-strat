import type { ChoiceGrade, FlowRules, FlowSituation, Player, Vec2 } from '@hockey-strat/engine';
import { P, ally, goalie, me, opp, type StepSpec } from '../builders';

/**
 * Mode Simulation (essai) : 4 situations de match qui s'enchaînent.
 * Les mêmes 6 joueurs tout le match (Moi, le 7, le 4 et le 9 adverses, deux gardiens) :
 * on passe d'une situation à l'autre sans « saut », par un pont d'animation.
 * Nous attaquons toujours vers la droite (cage adverse en x ≈ 55,5).
 */

export const SIM_ROSTER: Player[] = [
  me(P(30, 20)),
  ally('mate', '7', P(30, 10)),
  opp('d1', '4', P(44, 15)),
  opp('f1', '9', P(22, 16)),
  goalie('g-away', 'away', P(54.8, 15)),
  goalie('g-home', 'home', P(5.2, 15)),
];

export type RoleId = 'me' | 'mate' | 'd1' | 'f1' | 'g-away' | 'g-home';

/** Positions à l'engagement (centre de la glace). */
export const FACEOFF_POS: Record<RoleId, Vec2> = {
  me: P(29.2, 15),
  f1: P(30.8, 15),
  mate: P(27, 9),
  d1: P(33, 21),
  'g-away': P(54.8, 15),
  'g-home': P(5.2, 15),
};

export interface SimChoiceView {
  id: string;
  label: string;
  icon: string;
  grade: ChoiceGrade;
  at: Vec2;
  explanation: string;
}

export interface SimSituationView {
  id: string;
  title: string;
  /** Titre de l'étape « pont » qui amène les joueurs dans la situation. */
  bridgeTitle: string;
  /** Qui gagne l'engagement quand on arrive ici après un engagement. */
  faceoffWinner: RoleId;
  entry: Partial<Record<RoleId, Vec2>>;
  /** Porteur du palet à l'entrée, ou position du palet libre. */
  carrier: RoleId | null;
  loosePuck?: Vec2;
  leadIn: StepSpec[];
  prompt: string;
  choices: SimChoiceView[];
  /** Animation de la réaction de l'IA et de l'issue. */
  resolve(choice: string, reaction: string, outcome: string): StepSpec[];
}

/** Textes des issues. */
export const OUTCOMES: Record<string, { title: string; good: boolean }> = {
  'to-goalie': { title: 'Te voilà face au gardien !', good: true },
  stolen: { title: 'Palet perdu', good: false },
  intercepted: { title: 'Passe coupée', good: false },
  slowed: { title: 'Attaque ralentie : palet dans le coin', good: false },
  goal: { title: 'BUT !', good: true },
  'mate-goal': { title: 'BUT du 7 !', good: true },
  rebound: { title: 'Arrêt… le palet file dans le coin', good: false },
  'mate-rebound': { title: 'Arrêt… le palet file dans le coin', good: false },
  saved: { title: 'Arrêt du gardien', good: false },
  'mate-saved': { title: 'Arrêt du gardien', good: false },
  caught: { title: 'Le 4 t’a rattrapé', good: false },
  'won-goal': { title: 'BUT du 7 !', good: true },
  'won-saved': { title: 'Arrêt du gardien', good: false },
  'won-kept': { title: 'Palet gardé : on relance', good: true },
  'lost-corner': { title: 'Le 4 a le palet', good: false },
  recovered: { title: 'Palet récupéré !', good: true },
  'home-saved': { title: 'Ton gardien arrête !', good: true },
  conceded: { title: 'But encaissé', good: false },
};

// Cage adverse : poteaux en y ≈ 14,1 et 15,9, ligne de but en x ≈ 55,2.
const NET_HIGH = P(56.3, 14.4);
const NET_LOW = P(56.3, 15.6);
const AWAY_PADS = P(55.1, 15.2);
const CORNER = P(55.5, 4.5);
const HOME_NET = P(3.8, 15.5);
const HOME_PADS = P(4.9, 15.2);

const shotGoal = (target: Vec2 = NET_HIGH): StepSpec[] => [
  { title: 'BUT !', puck: { type: 'shot', target, delay: 0.1 } },
];
const shotSaved = (): StepSpec[] => [
  { title: 'Le tir…', puck: { type: 'shot', target: AWAY_PADS } },
  { title: 'Arrêt du gardien', puck: { type: 'take', by: 'g-away' } },
];
const shotRebound = (): StepSpec[] => [
  { title: 'Le tir…', puck: { type: 'shot', target: AWAY_PADS } },
  { title: 'Le palet rebondit dans le coin', puck: { type: 'loose', path: [CORNER] } },
];
/** Fin d'un tir adverse sur notre cage. */
const homeShot = (outcome: string): StepSpec[] =>
  outcome === 'conceded'
    ? [{ title: 'Il tire… but', puck: { type: 'shot', target: HOME_NET, delay: 0.1 } }]
    : [
        { title: 'Il tire…', puck: { type: 'shot', target: HOME_PADS } },
        { title: 'Arrêt de ton gardien', puck: { type: 'take', by: 'g-home' } },
      ];

// ——— Montée à 2 contre 1 ———
const rush: SimSituationView = {
  id: 'rush',
  title: 'Montée à 2 contre 1',
  bridgeTitle: 'On remonte la glace',
  faceoffWinner: 'me',
  entry: { me: P(30, 20), mate: P(30, 10), d1: P(44, 15), f1: P(22, 16) },
  carrier: 'me',
  leadIn: [
    {
      title: 'Vous attaquez à deux',
      moves: {
        me: { path: [P(37, 20)], style: 'small' },
        mate: { path: [P(37, 10)] },
        d1: { path: [P(45.5, 15)], backwards: true },
        f1: { path: [P(29, 16)] },
      },
    },
  ],
  prompt: 'À deux contre le 4. Que fais-tu ?',
  choices: [
    {
      id: 'drive',
      label: 'Je fonce vers le but',
      icon: 'arrow-up',
      grade: 'good',
      at: P(45, 21),
      explanation: 'Tu attaques le but : le 4 doit choisir entre toi et le 7.',
    },
    {
      id: 'pass',
      label: 'Passe au 7 tout de suite',
      icon: 'pass',
      grade: 'risky',
      at: P(41, 10.5),
      explanation: 'Une passe trop tôt laisse le 4 glisser vers le 7.',
    },
    {
      id: 'slow',
      label: 'Je ralentis',
      icon: 'wait',
      grade: 'bad',
      at: P(33, 23),
      explanation: 'En ralentissant, tu laisses revenir le 4 et le 9.',
    },
  ],
  resolve(choice, reaction, outcome): StepSpec[] {
    const d1 =
      reaction === 'carrier' ? P(42.5, 18.6) : reaction === 'lane' ? P(42, 12.6) : P(44.5, 15);
    const react = { d1: { path: [d1], backwards: reaction === 'middle' } };
    if (choice === 'drive') {
      if (outcome === 'stolen')
        return [
          {
            title: 'Tu fonces…',
            moves: { me: { path: [P(41.8, 19.4)], style: 'carry' }, d1: { path: [P(42.6, 18.8)] } },
          },
          { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
        ];
      return [
        {
          title: 'Tu fonces vers le but',
          moves: {
            ...react,
            me: { path: [P(44, 19)], style: 'small' },
            mate: { path: [P(43, 10)] },
            f1: { path: [P(34, 15.5)] },
          },
        },
      ];
    }
    if (choice === 'pass') {
      if (outcome === 'intercepted')
        return [
          {
            title: 'Le 4 coupe la passe',
            moves: { ...react, mate: { path: [P(41, 10.5)] } },
            puck: { type: 'loose', path: [d1], pickup: 'd1', delay: 0.3 },
          },
        ];
      const pass: StepSpec = {
        title: 'Passe au 7',
        moves: { ...react, mate: { path: [P(45, 11)] }, me: { path: [P(43, 18.5)] } },
        puck: { type: 'pass', to: 'mate' },
      };
      const drive: StepSpec = {
        title: 'Le 7 file au but',
        moves: { mate: { path: [P(49.5, 12.5)], style: 'carry' }, me: { path: [P(48, 17)] } },
      };
      if (outcome === 'mate-goal') return [pass, drive, ...shotGoal(NET_LOW)];
      if (outcome === 'mate-rebound') return [pass, drive, ...shotRebound()];
      return [pass, drive, ...shotSaved()];
    }
    // Je ralentis
    if (outcome === 'stolen')
      return [
        {
          title: 'Tu ralentis…',
          moves: {
            me: { path: [P(38.6, 20.2)], style: 'carry' },
            d1: { path: [P(39.3, 19.6)] },
            f1: { path: [P(35, 18)] },
          },
        },
        { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
      ];
    return [
      {
        title: 'Tu ralentis…',
        moves: { ...react, me: { path: [P(39, 20.5)], style: 'carry' }, f1: { path: [P(34, 18)] } },
      },
      {
        title: 'Tu envoies le palet dans le coin',
        moves: { me: { path: [P(44, 14)] }, mate: { path: [P(44, 9)] } },
        puck: { type: 'loose', path: [P(49, 3.6), CORNER] },
      },
    ];
  },
};

// ——— Face au gardien ———
const goalieDuel: SimSituationView = {
  id: 'goalie',
  title: 'Face au gardien',
  bridgeTitle: 'Tu files vers le but',
  faceoffWinner: 'me',
  entry: { me: P(44, 19), mate: P(43, 10), d1: P(42, 17), f1: P(34, 15) },
  carrier: 'me',
  leadIn: [
    {
      title: 'Seul face au gardien… le 7 arrive',
      moves: {
        me: { path: [P(50, 17)], style: 'carry' },
        mate: { path: [P(49, 11.5)] },
        d1: { path: [P(47.5, 17.9)] },
        f1: { path: [P(40, 15)] },
      },
    },
  ],
  prompt: 'Le gardien t’attend, le 7 suit. Et maintenant ?',
  choices: [
    {
      id: 'shoot',
      label: 'Je tire tout de suite',
      icon: 'shot',
      grade: 'risky',
      at: P(54.5, 16.4),
      explanation: 'Un tir direct, le gardien est prêt : il faut un peu de chance.',
    },
    {
      id: 'deke',
      label: 'Feinte, puis tir',
      icon: 'deke',
      grade: 'good',
      at: P(52.5, 19.8),
      explanation: 'La feinte fait bouger le gardien : la cage s’ouvre.',
    },
    {
      id: 'pass',
      label: 'Décalage au 7',
      icon: 'pass',
      grade: 'good',
      at: P(51, 11),
      explanation: 'Le gardien est sur toi : le 7 a la cage ouverte.',
    },
  ],
  resolve(choice, reaction, outcome): StepSpec[] {
    const g =
      reaction === 'out' ? P(53.4, 15.8) : reaction === 'slide' ? P(54.9, 13.9) : P(55, 15.3);
    const react = { 'g-away': { path: [g] } };
    if (choice === 'shoot') {
      const lead: StepSpec = { title: 'Tu tires !', moves: react, duration: 0.6 };
      if (outcome === 'goal') return [lead, ...shotGoal(reaction === 'slide' ? NET_LOW : NET_HIGH)];
      if (outcome === 'rebound') return [lead, ...shotRebound()];
      return [lead, ...shotSaved()];
    }
    if (choice === 'deke') {
      const feint: StepSpec = {
        title: 'Feinte',
        moves: {
          ...react,
          me: { path: [P(52, 18.6)], style: 'wide' },
          d1: { path: [P(50.5, 18.4)] },
        },
      };
      if (outcome === 'caught')
        return [
          feint,
          { title: 'Le 4 revient sur toi', moves: { d1: { path: [P(51.4, 18.6)] } } },
          { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
        ];
      const cut: StepSpec = {
        title: 'Tu passes de l’autre côté',
        moves: { me: { path: [P(53.2, 16.8)], style: 'wide' }, 'g-away': { path: [P(55, 16.3)] } },
      };
      if (outcome === 'goal') return [feint, cut, ...shotGoal(NET_HIGH)];
      if (outcome === 'rebound') return [feint, cut, ...shotRebound()];
      return [feint, cut, ...shotSaved()];
    }
    // Décalage au 7
    if (outcome === 'intercepted')
      return [
        {
          title: reaction === 'slide' ? 'Le gardien coupe la passe' : 'Le 4 coupe la passe',
          moves: react,
          puck: {
            type: 'loose',
            path: [reaction === 'slide' ? P(54.2, 13.6) : P(47.8, 17.2)],
            pickup: reaction === 'slide' ? 'g-away' : 'd1',
          },
        },
      ];
    const pass: StepSpec = {
      title: 'Décalage au 7',
      moves: { ...react, mate: { path: [P(51.8, 12.2)] } },
      puck: { type: 'pass', to: 'mate' },
    };
    if (outcome === 'mate-goal') return [pass, ...shotGoal(NET_LOW)];
    if (outcome === 'mate-rebound') return [pass, ...shotRebound()];
    return [pass, ...shotSaved()];
  },
};

// ——— Coin et rebond ———
const corner: SimSituationView = {
  id: 'corner',
  title: 'Course au palet dans le coin',
  bridgeTitle: 'Le palet file dans le coin',
  faceoffWinner: 'me',
  entry: { me: P(47, 9), mate: P(46, 16), d1: P(50, 13), f1: P(40, 18) },
  carrier: null,
  loosePuck: CORNER,
  leadIn: [
    {
      title: 'Palet libre dans le coin',
      moves: {
        me: { path: [P(49, 7.2)] },
        d1: { path: [P(51, 11.5)] },
        mate: { path: [P(48, 16.5)] },
        f1: { path: [P(43, 17)] },
      },
    },
  ],
  prompt: 'Le palet est dans le coin. Que fais-tu ?',
  choices: [
    {
      id: 'race',
      label: 'J’y vais le premier',
      icon: 'arrow-up',
      grade: 'good',
      at: P(54, 5),
      explanation: 'Un palet libre près de toi : vas-y le premier et protège-le.',
    },
    {
      id: 'front',
      label: 'Je vais devant la cage',
      icon: 'net',
      grade: 'risky',
      at: P(51.5, 15),
      explanation: 'Le 7 est plus loin du palet : c’est à toi d’y aller.',
    },
    {
      id: 'wait',
      label: 'J’attends le long de la bande',
      icon: 'wait',
      grade: 'bad',
      at: P(46, 4.5),
      explanation: 'En attendant, tu laisses le palet au 4.',
    },
  ],
  resolve(choice, reaction, outcome): StepSpec[] {
    const d1 =
      reaction === 'race' ? P(53.6, 6.8) : reaction === 'mate' ? P(49.6, 15.2) : P(52, 14.6);
    const react = { d1: { path: [d1] } };
    const lostCorner: StepSpec[] = [
      {
        title: 'Le 4 arrive le premier',
        moves: { d1: { path: [P(54.6, 5.4)] }, me: { path: [P(52.6, 6.4)] } },
      },
      { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
    ];
    if (choice === 'race' || choice === 'wait') {
      if (outcome === 'lost-corner') {
        return choice === 'wait'
          ? [{ title: 'Tu attends…', moves: { me: { path: [P(50, 4.4)] } } }, ...lostCorner]
          : lostCorner;
      }
      const first: StepSpec[] = [
        {
          title: choice === 'race' ? 'Tu fonces au palet' : 'Tu y vas… en retard',
          moves: { ...react, me: { path: [P(54.7, 5.3)] }, mate: { path: [P(51.6, 14.6)] } },
          puck: { type: 'take', by: 'me', delay: 0.6 },
        },
        {
          title: 'Tu protèges le palet',
          moves: { me: { path: [P(53.6, 7.6)], style: 'protect' } },
        },
      ];
      if (outcome === 'won-kept')
        return [
          ...first,
          {
            title: 'Tu ressors avec le palet',
            moves: { me: { path: [P(46, 8)], style: 'carry' } },
          },
        ];
      const pass: StepSpec = { title: 'Passe devant la cage', puck: { type: 'pass', to: 'mate' } };
      if (outcome === 'won-goal') return [...first, pass, ...shotGoal(NET_LOW)];
      return [...first, pass, ...shotSaved()];
    }
    // Je vais devant la cage : le 7 doit aller au palet.
    if (outcome === 'lost-corner')
      return [
        {
          title: 'Le 4 arrive le premier',
          moves: {
            me: { path: [P(51.5, 15.2)] },
            mate: { path: [P(52.4, 9)] },
            d1: { path: [P(54.6, 5.4)] },
          },
        },
        { title: 'Le 4 prend le palet', puck: { type: 'take', by: 'd1' } },
      ];
    const mateFirst: StepSpec = {
      title: 'Le 7 va au palet',
      moves: { ...react, me: { path: [P(51.5, 15.2)] }, mate: { path: [P(54.6, 5.4)] } },
      puck: { type: 'take', by: 'mate', delay: 1 },
    };
    if (outcome === 'won-kept')
      return [
        mateFirst,
        { title: 'Le 7 ressort le palet', moves: { mate: { path: [P(47, 9)], style: 'carry' } } },
      ];
    const pass: StepSpec = { title: 'Le 7 te passe le palet', puck: { type: 'pass', to: 'me' } };
    if (outcome === 'mate-goal') return [mateFirst, pass, ...shotGoal(NET_HIGH)];
    return [mateFirst, pass, ...shotSaved()];
  },
};

// ——— Repli défensif ———
const backcheck: SimSituationView = {
  id: 'backcheck',
  title: 'Repli défensif',
  bridgeTitle: 'Ils ont le palet : reviens !',
  faceoffWinner: 'f1',
  entry: { f1: P(34, 11), d1: P(40, 21), me: P(38, 15), mate: P(44, 19) },
  carrier: 'f1',
  leadIn: [
    {
      title: 'Le 9 attaque ta cage',
      moves: {
        f1: { path: [P(23, 12)], style: 'small' },
        me: { path: [P(26.5, 14.6)] },
        d1: { path: [P(30, 21)] },
        mate: { path: [P(35, 18)] },
      },
    },
  ],
  prompt: 'Le 9 file vers ta cage. Que fais-tu ?',
  choices: [
    {
      id: 'between',
      label: 'Je reviens entre lui et la cage',
      icon: 'shield',
      grade: 'good',
      at: P(17, 14),
      explanation: 'Entre le porteur et ta cage, crosse sur la glace : c’est le repli.',
    },
    {
      id: 'cover',
      label: 'Je surveille le 4',
      icon: 'eye',
      grade: 'risky',
      at: P(24, 20.5),
      explanation: 'Le porteur passe d’abord : occupe-toi de lui en premier.',
    },
    {
      id: 'charge',
      label: 'Je fonce sur lui',
      icon: 'arrow-up',
      grade: 'bad',
      at: P(21, 10.5),
      explanation: 'En fonçant, tu te fais dribbler : reste entre lui et la cage.',
    },
  ],
  resolve(choice, reaction, outcome): StepSpec[] {
    const passes = reaction === 'pass';
    const shooter = passes ? 'd1' : 'f1';
    const carrierTo = reaction === 'wide' ? P(14, 6.5) : P(14, 13.5);
    const attack: StepSpec = {
      title:
        reaction === 'wide'
          ? 'Le 9 passe par la bande'
          : passes
            ? 'Le 9 passe au 4'
            : 'Le 9 coupe au milieu',
      moves: passes
        ? { f1: { path: [P(17, 11)], style: 'carry' }, d1: { path: [P(17, 19)] } }
        : { f1: { path: [carrierTo], style: 'small' }, d1: { path: [P(20, 20)] } },
      puck: passes ? { type: 'pass', to: 'd1', delay: 0.5 } : undefined,
    };
    const meTo =
      choice === 'charge'
        ? P(22, 11.6)
        : choice === 'cover'
          ? P(20, 19.4)
          : reaction === 'wide'
            ? P(14.6, 8.6)
            : passes
              ? P(16, 17.6)
              : P(13.2, 14.6);
    attack.moves = {
      ...attack.moves,
      me: { path: [meTo], backwards: choice === 'between' },
      mate: { path: [P(26, 17)] },
    };
    if (outcome === 'recovered') {
      const taker: StepSpec = {
        title: 'Tu récupères le palet !',
        moves: {
          me: {
            path: [passes ? P(17, 18.6) : reaction === 'wide' ? P(14.4, 7.4) : P(14.2, 13.8)],
          },
        },
        puck: { type: 'take', by: 'me', delay: 0.3 },
      };
      return [attack, taker];
    }
    const approach: StepSpec = {
      title: 'Il s’approche de ta cage',
      moves: {
        [shooter]: { path: [shooter === 'd1' ? P(10, 17.5) : P(10, 12.5)], style: 'carry' },
        me: { path: [choice === 'between' ? P(9, 14.6) : P(13, 15)] },
      },
    };
    return [attack, approach, ...homeShot(outcome)];
  },
};

export const SIM_SITUATIONS: Record<string, SimSituationView> = {
  rush,
  goalie: goalieDuel,
  corner,
  backcheck,
};

/** Réactions possibles de l'IA, par situation ; poids pour les niveaux 1, 2, 3. */
const r = (outcome: string, weight: number, next: string, score?: 'us' | 'them') => ({
  outcome,
  weight,
  next,
  score,
});

const flowRush: FlowSituation = {
  id: 'rush',
  reactions: [
    { id: 'carrier', label: 'Le 4 vient sur toi', weights: [3, 3, 3] },
    { id: 'middle', label: 'Le 4 reste au milieu', weights: [3, 3, 3] },
    { id: 'lane', label: 'Le 4 coupe la passe', weights: [1, 2, 3] },
  ],
  choices: [
    {
      id: 'drive',
      grade: 'good',
      skill: 'Aller au but',
      results: {
        carrier: [r('to-goalie', 80, 'goalie'), r('stolen', 20, 'backcheck')],
        middle: [r('to-goalie', 90, 'goalie'), r('stolen', 10, 'backcheck')],
        lane: [r('to-goalie', 95, 'goalie'), r('stolen', 5, 'backcheck')],
      },
    },
    {
      id: 'pass',
      grade: 'risky',
      skill: 'Partager le palet',
      results: {
        carrier: [
          r('mate-goal', 30, 'faceoff', 'us'),
          r('mate-rebound', 40, 'corner'),
          r('mate-saved', 15, 'faceoff'),
          r('intercepted', 15, 'backcheck'),
        ],
        middle: [
          r('mate-goal', 15, 'faceoff', 'us'),
          r('mate-rebound', 25, 'corner'),
          r('mate-saved', 15, 'faceoff'),
          r('intercepted', 45, 'backcheck'),
        ],
        lane: [
          r('mate-goal', 5, 'faceoff', 'us'),
          r('mate-rebound', 10, 'corner'),
          r('mate-saved', 5, 'faceoff'),
          r('intercepted', 80, 'backcheck'),
        ],
      },
    },
    {
      id: 'slow',
      grade: 'bad',
      skill: 'Garder sa vitesse',
      results: {
        carrier: [r('stolen', 80, 'backcheck'), r('slowed', 20, 'corner')],
        middle: [r('stolen', 50, 'backcheck'), r('slowed', 50, 'corner')],
        lane: [r('stolen', 40, 'backcheck'), r('slowed', 60, 'corner')],
      },
    },
  ],
};

const flowGoalie: FlowSituation = {
  id: 'goalie',
  reactions: [
    { id: 'deep', label: 'Le gardien reste dans sa cage', weights: [3, 2, 2] },
    { id: 'out', label: 'Le gardien sort à ta rencontre', weights: [2, 3, 3] },
    { id: 'slide', label: 'Le gardien anticipe la passe', weights: [2, 2, 3] },
  ],
  choices: [
    {
      id: 'shoot',
      grade: 'risky',
      skill: 'Tirer au bon moment',
      results: {
        deep: [
          r('goal', 20, 'faceoff', 'us'),
          r('rebound', 45, 'corner'),
          r('saved', 35, 'faceoff'),
        ],
        out: [
          r('goal', 10, 'faceoff', 'us'),
          r('rebound', 30, 'corner'),
          r('saved', 60, 'faceoff'),
        ],
        slide: [
          r('goal', 45, 'faceoff', 'us'),
          r('rebound', 35, 'corner'),
          r('saved', 20, 'faceoff'),
        ],
      },
    },
    {
      id: 'deke',
      grade: 'good',
      skill: 'Tirer au bon moment',
      results: {
        deep: [
          r('goal', 45, 'faceoff', 'us'),
          r('rebound', 20, 'corner'),
          r('saved', 20, 'faceoff'),
          r('caught', 15, 'backcheck'),
        ],
        out: [
          r('goal', 60, 'faceoff', 'us'),
          r('rebound', 15, 'corner'),
          r('saved', 15, 'faceoff'),
          r('caught', 10, 'backcheck'),
        ],
        slide: [
          r('goal', 35, 'faceoff', 'us'),
          r('rebound', 25, 'corner'),
          r('saved', 30, 'faceoff'),
          r('caught', 10, 'backcheck'),
        ],
      },
    },
    {
      id: 'pass',
      grade: 'good',
      skill: 'Partager le palet',
      results: {
        deep: [
          r('mate-goal', 45, 'faceoff', 'us'),
          r('mate-rebound', 30, 'corner'),
          r('mate-saved', 15, 'faceoff'),
          r('intercepted', 10, 'backcheck'),
        ],
        out: [
          r('mate-goal', 70, 'faceoff', 'us'),
          r('mate-rebound', 15, 'corner'),
          r('mate-saved', 10, 'faceoff'),
          r('intercepted', 5, 'backcheck'),
        ],
        slide: [
          r('mate-goal', 15, 'faceoff', 'us'),
          r('mate-rebound', 30, 'corner'),
          r('mate-saved', 35, 'faceoff'),
          r('intercepted', 20, 'backcheck'),
        ],
      },
    },
  ],
};

const flowCorner: FlowSituation = {
  id: 'corner',
  reactions: [
    { id: 'race', label: 'Le 4 fonce au palet', weights: [2, 3, 3] },
    { id: 'front', label: 'Le 4 reste devant la cage', weights: [3, 2, 2] },
    { id: 'mate', label: 'Le 4 surveille le 7', weights: [2, 2, 2] },
  ],
  choices: [
    {
      id: 'race',
      grade: 'good',
      skill: 'Aller au palet',
      results: {
        race: [
          r('won-goal', 20, 'faceoff', 'us'),
          r('won-saved', 20, 'faceoff'),
          r('won-kept', 25, 'rush'),
          r('lost-corner', 35, 'backcheck'),
        ],
        front: [
          r('won-goal', 15, 'faceoff', 'us'),
          r('won-saved', 30, 'faceoff'),
          r('won-kept', 45, 'rush'),
          r('lost-corner', 10, 'backcheck'),
        ],
        mate: [
          r('won-goal', 35, 'faceoff', 'us'),
          r('won-saved', 20, 'faceoff'),
          r('won-kept', 30, 'rush'),
          r('lost-corner', 15, 'backcheck'),
        ],
      },
    },
    {
      id: 'front',
      grade: 'risky',
      skill: 'Aller au palet',
      results: {
        race: [
          r('mate-goal', 10, 'faceoff', 'us'),
          r('mate-saved', 20, 'faceoff'),
          r('won-kept', 15, 'rush'),
          r('lost-corner', 55, 'backcheck'),
        ],
        front: [
          r('mate-goal', 10, 'faceoff', 'us'),
          r('mate-saved', 30, 'faceoff'),
          r('won-kept', 30, 'rush'),
          r('lost-corner', 30, 'backcheck'),
        ],
        mate: [
          r('mate-goal', 20, 'faceoff', 'us'),
          r('mate-saved', 20, 'faceoff'),
          r('won-kept', 20, 'rush'),
          r('lost-corner', 40, 'backcheck'),
        ],
      },
    },
    {
      id: 'wait',
      grade: 'bad',
      skill: 'Aller au palet',
      results: {
        race: [r('lost-corner', 85, 'backcheck'), r('won-kept', 15, 'rush')],
        front: [r('lost-corner', 40, 'backcheck'), r('won-kept', 60, 'rush')],
        mate: [r('lost-corner', 50, 'backcheck'), r('won-kept', 50, 'rush')],
      },
    },
  ],
};

const flowBackcheck: FlowSituation = {
  id: 'backcheck',
  reactions: [
    { id: 'wide', label: 'Le 9 passe par la bande', weights: [3, 2, 2] },
    { id: 'middle', label: 'Le 9 coupe au milieu', weights: [2, 3, 3] },
    { id: 'pass', label: 'Le 9 passe au 4', weights: [1, 2, 3] },
  ],
  choices: [
    {
      id: 'between',
      grade: 'good',
      skill: 'Se replacer',
      results: {
        wide: [
          r('recovered', 60, 'rush'),
          r('home-saved', 30, 'rush'),
          r('conceded', 10, 'faceoff', 'them'),
        ],
        middle: [
          r('recovered', 45, 'rush'),
          r('home-saved', 35, 'rush'),
          r('conceded', 20, 'faceoff', 'them'),
        ],
        pass: [
          r('recovered', 30, 'rush'),
          r('home-saved', 40, 'rush'),
          r('conceded', 30, 'faceoff', 'them'),
        ],
      },
    },
    {
      id: 'cover',
      grade: 'risky',
      skill: 'Se replacer',
      results: {
        wide: [
          r('recovered', 20, 'rush'),
          r('home-saved', 40, 'rush'),
          r('conceded', 40, 'faceoff', 'them'),
        ],
        middle: [
          r('recovered', 20, 'rush'),
          r('home-saved', 35, 'rush'),
          r('conceded', 45, 'faceoff', 'them'),
        ],
        pass: [
          r('recovered', 55, 'rush'),
          r('home-saved', 30, 'rush'),
          r('conceded', 15, 'faceoff', 'them'),
        ],
      },
    },
    {
      id: 'charge',
      grade: 'bad',
      skill: 'Se replacer',
      results: {
        wide: [
          r('recovered', 20, 'rush'),
          r('home-saved', 35, 'rush'),
          r('conceded', 45, 'faceoff', 'them'),
        ],
        middle: [
          r('recovered', 15, 'rush'),
          r('home-saved', 30, 'rush'),
          r('conceded', 55, 'faceoff', 'them'),
        ],
        pass: [
          r('recovered', 15, 'rush'),
          r('home-saved', 35, 'rush'),
          r('conceded', 50, 'faceoff', 'them'),
        ],
      },
    },
  ],
};

export const SIM_RULES: FlowRules = {
  situations: {
    rush: flowRush,
    goalie: flowGoalie,
    corner: flowCorner,
    backcheck: flowBackcheck,
  },
  faceoff: [
    { next: 'rush', weight: 55 },
    { next: 'backcheck', weight: 45 },
  ],
  turns: 10,
};
