import { createScenario, type Scenario } from '@hockey-strat/engine';

/** Ardoise de départ : nos joueurs, les adversaires et les deux gardiens déjà en place. */
export function createStarterScenario(): Scenario {
  return createScenario({
    title: 'Mon ardoise',
    surface: 'ice',
    players: [
      {
        id: 'me',
        team: 'home',
        role: 'skater',
        label: 'Moi',
        focus: true,
        pos: { x: 24, y: 15 },
        facing: 0,
      },
      { id: 'h2', team: 'home', role: 'skater', label: '2', pos: { x: 20, y: 7 }, facing: 0 },
      { id: 'h3', team: 'home', role: 'skater', label: '3', pos: { x: 20, y: 23 }, facing: 0 },
      {
        id: 'hg',
        team: 'home',
        role: 'goalie',
        label: 'G',
        pos: { x: 5.2, y: 15 },
        facing: 0,
        autoGuard: true,
      },
      {
        id: 'a1',
        team: 'away',
        role: 'skater',
        label: '1',
        pos: { x: 36, y: 15 },
        facing: Math.PI,
      },
      { id: 'a2', team: 'away', role: 'skater', label: '2', pos: { x: 40, y: 8 }, facing: Math.PI },
      {
        id: 'a3',
        team: 'away',
        role: 'skater',
        label: '3',
        pos: { x: 40, y: 22 },
        facing: Math.PI,
      },
      {
        id: 'ag',
        team: 'away',
        role: 'goalie',
        label: 'G',
        pos: { x: 54.8, y: 15 },
        facing: Math.PI,
        autoGuard: true,
      },
    ],
    puck: { carrier: 'me' },
  });
}
