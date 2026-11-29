import { describe, expect, it } from 'vitest';
import { compileScenario } from '../eval/timeline';
import { allPlayPaths, playStars, validatePlayTree, walkTree, type PlayTree } from './playTree';
import { SCHEMA_VERSION } from './types';

const tree: PlayTree = {
  schemaVersion: SCHEMA_VERSION,
  id: 't',
  title: 'Test',
  surface: 'ice',
  players: [
    { id: 'a', team: 'home', role: 'skater', label: '1', pos: { x: 10, y: 10 } },
    { id: 'b', team: 'home', role: 'skater', label: '2', pos: { x: 20, y: 10 } },
  ],
  puck: { carrier: 'a' },
  start: 'n1',
  nodes: {
    n1: {
      id: 'n1',
      steps: [{ id: 's1', moves: { a: { path: [{ x: 14, y: 10 }] } } }],
      prompt: 'Que fais-tu ?',
      choices: [
        {
          id: 'pass',
          label: 'Passe',
          at: { x: 20, y: 12 },
          grade: 'good',
          explanation: '',
          next: 'n2',
        },
        {
          id: 'keep',
          label: 'Garde',
          at: { x: 18, y: 8 },
          grade: 'risky',
          explanation: '',
          next: 'n3',
        },
      ],
    },
    n2: {
      id: 'n2',
      steps: [{ id: 's2', moves: {}, puck: { type: 'pass', to: 'b' } }],
      ending: { result: 'goal', title: '', message: '' },
    },
    n3: {
      id: 'n3',
      steps: [{ id: 's3', moves: { a: { path: [{ x: 18, y: 10 }] } } }],
      ending: { result: 'ok', title: '', message: '' },
    },
  },
};

describe('Jouer l’action', () => {
  it('structure valide et tous les chemins énumérés', () => {
    expect(validatePlayTree(tree)).toEqual([]);
    expect(allPlayPaths(tree)).toEqual([['pass'], ['keep']]);
  });

  it('un chemin devient un scénario qui enchaîne les positions', () => {
    const path = walkTree(tree, ['pass']);
    expect(path.nodes.map((n) => n.id)).toEqual(['n1', 'n2']);
    expect(path.nodeFirstStep).toEqual([0, 1]);
    const tl = compileScenario(path.scenario);
    expect(tl.frameAt(tl.duration).puck?.carrierId).toBe('b');
    // Le receveur part de la position atteinte à la fin du nœud précédent.
    expect(tl.stateBeforeStep(1).positions.a).toEqual({ x: 14, y: 10 });
  });

  it('étoiles selon la fin et la qualité des choix', () => {
    expect(playStars(walkTree(tree, ['pass']))).toBe(3);
    expect(playStars(walkTree(tree, ['keep']))).toBe(1);
    expect(playStars(walkTree(tree, []))).toBe(0);
  });

  it('détecte un nœud suivant manquant', () => {
    const broken = {
      ...tree,
      nodes: {
        ...tree.nodes,
        n1: { ...tree.nodes.n1!, choices: [{ ...tree.nodes.n1!.choices![0]!, next: 'zz' }] },
      },
    };
    expect(validatePlayTree(broken).join(' ')).toContain('introuvable');
  });
});
