import { describe, expect, it } from 'vitest';
import { allPlayPaths, compileScenario, walkTree } from '@hockey-strat/engine';
import { PLAY_TREES } from '../../content/play';
import {
  aimChoices,
  bestAngle,
  fitFromAbove,
  overlap,
  placePucks,
  pointsToSee,
} from './choiceView';

const INSETS = { top: 30, bottom: 74, left: 34, right: 34 };
const VFOV = (58 * Math.PI) / 180;

/** Tous les moments de choix de toutes les actions. */
const moments = PLAY_TREES.flatMap((tree) => {
  const seen = new Set<string>();
  return allPlayPaths(tree).flatMap((ids) =>
    ids.flatMap((_, i) => {
      const path = walkTree(tree, ids.slice(0, i));
      const node = path.nodes[path.nodes.length - 1]!;
      if (seen.has(node.id)) return [];
      seen.add(node.id);
      const tl = compileScenario(path.scenario);
      return [{ name: `${tree.id} ${node.id}`, tl, choices: node.choices! }];
    }),
  );
});

/** Projection à l'écran, comme la caméra de la 3D. */
function projector(cam: ReturnType<typeof fitFromAbove>, size: { w: number; h: number }) {
  const f = { x: cam.look.x - cam.pos.x, y: -cam.pos.y, z: cam.look.z - cam.pos.z };
  const fl = Math.hypot(f.x, f.y, f.z);
  const F = { x: f.x / fl, y: f.y / fl, z: f.z / fl };
  const g = Math.hypot(F.x, F.z);
  const R = { x: -F.z / g, z: F.x / g };
  const U = { x: (-F.x * F.y) / g, y: g, z: (-F.z * F.y) / g };
  const focal = size.h / 2 / Math.tan(VFOV / 2);
  return (p: { x: number; y: number }, h = 0) => {
    const d = { x: p.x - cam.pos.x, y: h - cam.pos.y, z: p.y - cam.pos.z };
    const z = d.x * F.x + d.y * F.y + d.z * F.z;
    return {
      x: size.w / 2 + (focal * (d.x * R.x + d.z * R.z)) / z,
      y: size.h / 2 - (focal * (d.x * U.x + d.y * U.y + d.z * U.z)) / z,
    };
  };
}

describe.each([
  ['téléphone debout', { w: 390, h: 690 }],
  ['petit téléphone debout', { w: 360, h: 480 }],
  ['téléphone couché', { w: 844, h: 336 }],
])('choix vus d’en haut : %s', (_n, size) => {
  it.each(moments.map((m) => [m.name, m] as const))('%s', (_name, { tl, choices }) => {
    const frame = tl.frameAt(tl.duration);
    const me = tl.roster.find((r) => r.focus)!;
    const pos = frame.players[me.id]!.pos;
    const goal = tl.surface.goals.find((g) => g.attackedBy === me.team)!.center;
    const aims = aimChoices(choices, frame, tl.roster, me.id, goal);
    const points = pointsToSee(aims, frame, tl.roster, pos);
    const input = {
      points,
      angle: Math.atan2(goal.y - pos.y, goal.x - pos.x),
      vfov: VFOV,
      size,
      insets: INSETS,
      surface: tl.surface,
    };
    const angle = bestAngle(input);
    const cam = fitFromAbove({ ...input, angle });
    const see = projector(cam, size);
    // Tout ce qui compte est dans l'écran, et la caméra a vraiment pris de la hauteur.
    for (const p of points) {
      const s = see(p);
      expect(s.x).toBeGreaterThanOrEqual(INSETS.left - 1);
      expect(s.x).toBeLessThanOrEqual(size.w - INSETS.right + 1);
      expect(s.y).toBeGreaterThanOrEqual(INSETS.top - 1);
      expect(s.y).toBeLessThanOrEqual(size.h - INSETS.bottom + 1);
    }
    expect(cam.pos.y).toBeGreaterThan(7);
    // Les palets ne se recouvrent pas et ne cachent personne.
    const spots = placePucks(
      aims.map((a) => see(a.to)),
      aims.map(() => ({ w: 54, h: 54 })),
      [],
      size,
      { top: 6, left: 6, right: 6, bottom: 62 },
    ).map((s) => ({ ...s, w: 54, h: 54 }));
    spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(0)));
    // Assez près pour reconnaître les joueurs.
    expect(cam.pos.y).toBeLessThan(23);
  });
});
