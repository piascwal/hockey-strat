import { describe, expect, it } from 'vitest';
import { allPlayPaths, compileScenario, validatePlayTree, walkTree } from '@hockey-strat/engine';
import { PLAY_TREES } from './index';
import { realismIssues } from '../realism';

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
        // Réalisme : pas de joueurs qui se traversent, pas de but à travers le gardien.
        expect(realismIssues(path.scenario)).toEqual([]);
        const team = new Map(tree.players.map((p) => [p.id, p.team]));
        const allGood = path.choices.every((c) => c.grade === 'good');
        const end = tl.frameAt(tl.duration);
        const result = path.nodes[path.nodes.length - 1]!.ending!.result;
        // La fin annoncée correspond à ce qui se passe sur la glace.
        if (result === 'goal')
          expect(tl.events.some((e) => e.type === 'goal' && e.team === 'home')).toBe(true);
        else expect(tl.events.some((e) => e.type === 'goal' && e.team === 'home')).toBe(false);
        // Perdu = l'adversaire a le palet ou a marqué.
        if (result === 'lost') {
          const awayGoal = tl.events.some((e) => e.type === 'goal' && e.team === 'away');
          expect(awayGoal || team.get(end.puck?.carrierId ?? '') === 'away').toBe(true);
        }
        // Mission réussie : le palet n'est pas à l'adversaire à la fin.
        if (result === 'win') expect(team.get(end.puck?.carrierId ?? '')).not.toBe('away');
        // Avec de bons choix, aucune crosse adverse ne touche notre palet.
        if (allGood) {
          for (let t = 0; t <= tl.duration; t += 0.04) {
            const f = tl.frameAt(t);
            // Palet porté OU en passe / tir : aucune crosse adverse ne doit pouvoir le toucher.
            expect(f.threats.filter((id) => team.get(id) === 'away')).toEqual([]);
          }
        }
      },
    );
  },
);
