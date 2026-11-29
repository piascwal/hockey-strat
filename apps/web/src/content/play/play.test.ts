import { describe, expect, it } from 'vitest';
import { allPlayPaths, compileScenario, validatePlayTree, walkTree } from '@hockey-strat/engine';
import { PLAY_TREES } from './index';

describe.each(PLAY_TREES.map((t) => [t.title, t] as const))(
  'Jouer l’action : %s',
  (_title, tree) => {
    const paths = allPlayPaths(tree);

    it('structure valide', () => {
      expect(validatePlayTree(tree)).toEqual([]);
      expect(paths.length).toBeGreaterThan(2);
    });

    it.each(paths.map((p) => [p.join(' → '), p] as const))(
      'chemin %s : se joue sans incohérence',
      (_l, choices) => {
        const path = walkTree(tree, choices);
        expect(path.nodes[path.nodes.length - 1]!.ending).toBeDefined();
        const tl = compileScenario(path.scenario);
        expect(tl.warnings).toEqual([]);
        const team = new Map(tree.players.map((p) => [p.id, p.team]));
        const allGood = path.choices.every((c) => c.grade === 'good');
        const end = tl.frameAt(tl.duration);
        const result = path.nodes[path.nodes.length - 1]!.ending!.result;
        // La fin annoncée correspond à ce qui se passe sur la glace.
        if (result === 'goal')
          expect(tl.events.some((e) => e.type === 'goal' && e.team === 'home')).toBe(true);
        else expect(tl.events.some((e) => e.type === 'goal' && e.team === 'home')).toBe(false);
        if (result === 'lost') expect(team.get(end.puck?.carrierId ?? '')).toBe('away');
        // Avec de bons choix, aucune crosse adverse ne touche notre palet.
        if (allGood) {
          for (let t = 0; t <= tl.duration; t += 0.04) {
            const f = tl.frameAt(t);
            if (f.puck?.carrierId && team.get(f.puck.carrierId) === 'home')
              expect(f.threats).toEqual([]);
          }
        }
      },
    );
  },
);
