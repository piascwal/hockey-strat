import { describe, expect, it } from 'vitest';
import { allPlayPaths, playStars, walkTree } from '@hockey-strat/engine';
import { PLAY_TREES } from '../../content/play';
import { clearProgress, loadProgress, maxStars, recordAttempt, treeStatus } from './progress';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

const tree = PLAY_TREES[0]!;
const paths = allPlayPaths(tree).map((ids) => ({ ids, stars: playStars(walkTree(tree, ids)) }));
const best = paths.reduce((a, b) => (b.stars > a.stars ? b : a));
const worst = paths.reduce((a, b) => (b.stars < a.stars ? b : a));

describe('progression Jouer l’action', () => {
  it('chaque action peut être réussie (au moins 2 étoiles possibles)', () => {
    for (const t of PLAY_TREES) expect(maxStars(t), t.id).toBeGreaterThanOrEqual(2);
  });

  it('enregistre étoiles et choix, garde le meilleur score', () => {
    const s = memoryStorage();
    expect(treeStatus(tree, loadProgress(s))).toBe('new');

    recordAttempt(tree, worst.ids, s, 1);
    let p = loadProgress(s);
    expect(p[tree.id]).toMatchObject({ best: worst.stars, attempts: 1, bestChoiceIds: worst.ids });
    expect(treeStatus(tree, p)).toBe(worst.stars < maxStars(tree) ? 'retry' : 'mastered');

    recordAttempt(tree, best.ids, s, 2);
    recordAttempt(tree, worst.ids, s, 3);
    p = loadProgress(s);
    expect(p[tree.id]).toMatchObject({
      best: maxStars(tree),
      attempts: 3,
      bestChoiceIds: best.ids,
    });
    expect(p[tree.id]!.history.map((a) => a.at)).toEqual([3, 2, 1]);
    expect(treeStatus(tree, p)).toBe('mastered');
  });

  it('n’enregistre pas une action inachevée', () => {
    const s = memoryStorage();
    recordAttempt(tree, [], s);
    expect(loadProgress(s)).toEqual({});
  });

  it('résiste à des données abîmées et peut tout effacer', () => {
    const s = memoryStorage();
    s.setItem('hockey-strat:play-progress:v1', '{"x":{"best":"a"},"y":3}');
    expect(loadProgress(s)).toEqual({});
    s.setItem('hockey-strat:play-progress:v1', 'pas du json');
    expect(loadProgress(s)).toEqual({});
    recordAttempt(tree, best.ids, s);
    clearProgress(s);
    expect(loadProgress(s)).toEqual({});
  });
});
