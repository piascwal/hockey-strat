import { describe, expect, it } from 'vitest';
import { PLAY_GROUPS } from './index';
import { followUpFor } from './followUps';

describe('La suite des actions', () => {
  const big = PLAY_GROUPS.filter((g) => g.id !== 'u9').flatMap((g) => g.trees);
  const endings = big.flatMap((t) =>
    Object.values(t.nodes).flatMap((n) => (n.ending ? [{ t, e: n.ending }] : [])),
  );

  it('enchaîne vers une autre action de grande glace', () => {
    for (const { t, e } of endings) {
      const f = followUpFor(t, e);
      if (!f) continue;
      expect(f.tree).not.toBe(t);
      expect(big).toContain(f.tree);
    }
  });

  it('propose une suite pour presque toutes les fins', () => {
    const covered = endings.filter(({ t, e }) => followUpFor(t, e)).length;
    expect(covered / endings.length).toBeGreaterThan(0.9);
  });

  it('palet perdu en attaque → repli défensif', () => {
    const rush = big.find((t) => t.id === 'play-2c1')!;
    expect(followUpFor(rush, rush.nodes.X1!.ending!)?.tree.id).toBe('play-backcheck');
  });
});
