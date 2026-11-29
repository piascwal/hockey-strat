import { describe, expect, it } from 'vitest';
import { createScenario, createStep } from '../model/edit';
import type { Player, Scenario } from '../model/types';
import { distance } from '../math/vec';
import { compileScenario } from './timeline';

const me: Player = {
  id: 'me',
  team: 'home',
  role: 'skater',
  label: 'Moi',
  pos: { x: 10, y: 15 },
  focus: true,
};
const mate: Player = { id: 'mate', team: 'home', role: 'skater', label: '2', pos: { x: 20, y: 8 } };
const d1: Player = { id: 'd1', team: 'away', role: 'skater', label: '1', pos: { x: 30, y: 15 } };
const g: Player = { id: 'g', team: 'away', role: 'goalie', label: 'G', pos: { x: 55, y: 15 } };

function scenario(partial: Partial<Scenario>): Scenario {
  return createScenario({ players: [me, mate, d1, g], puck: { carrier: 'me' }, ...partial });
}

describe('ScenarioTimeline', () => {
  it('sans étape, tout reste en place', () => {
    const tl = compileScenario(scenario({}));
    expect(tl.duration).toBe(0);
    const f = tl.frameAt(0);
    expect(f.players.me!.pos).toEqual(me.pos);
    expect(f.puck!.carrierId).toBe('me');
  });

  it('un déplacement arrive à destination et la durée dépend de la distance', () => {
    const tl = compileScenario(
      scenario({
        steps: [createStep({ moves: { me: { path: [{ x: 20, y: 15 }], style: 'carry' } } })],
      }),
    );
    expect(tl.duration).toBeGreaterThan(2);
    const end = tl.frameAt(tl.duration);
    expect(distance(end.players.me!.pos, { x: 20, y: 15 })).toBeLessThan(1e-6);
    // Le palet suit la palette.
    expect(distance(end.puck!.pos, end.players.me!.pos)).toBeLessThan(1.6);
  });

  it('les petits dribbles font bouger la palette de gauche à droite', () => {
    const tl = compileScenario(
      scenario({
        steps: [createStep({ moves: { me: { path: [{ x: 25, y: 15 }], style: 'small' } } })],
      }),
    );
    const ys = Array.from({ length: 40 }, (_, i) => tl.frameAt(0.5 + i * 0.05).puck!.pos.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.4);
  });

  it('une passe change le porteur et le palet est continu entre les étapes', () => {
    const tl = compileScenario(
      scenario({
        steps: [
          createStep({ puck: { type: 'pass', to: 'mate' } }),
          createStep({ moves: { mate: { path: [{ x: 28, y: 6 }] } } }),
        ],
      }),
    );
    const boundary = tl.stepStartTime(1);
    expect(tl.frameAt(boundary).puck!.carrierId).toBe('mate');
    const a = tl.frameAt(boundary - 1e-3).puck!.pos;
    const b = tl.frameAt(boundary + 1e-3).puck!.pos;
    expect(distance(a, b)).toBeLessThan(0.05);
    expect(tl.events.some((e) => e.type === 'pass')).toBe(true);
  });

  it('un tir dans la cage produit un but', () => {
    const tl = compileScenario(
      scenario({ steps: [createStep({ puck: { type: 'shot', target: { x: 56.5, y: 15.5 } } })] }),
    );
    expect(tl.events.find((e) => e.type === 'goal')?.team).toBe('home');
    expect(tl.frameAt(tl.duration).puck!.carrierId).toBeNull();
  });

  it('détecte le palet à portée de crosse adverse', () => {
    const tl = compileScenario(
      scenario({
        steps: [createStep({ moves: { me: { path: [{ x: 28.5, y: 15 }], style: 'carry' } } })],
      }),
    );
    const end = tl.frameAt(tl.duration);
    expect(end.threats).toContain('d1');
    expect(tl.frameAt(0).threats).toHaveLength(0);
  });

  it('le gardien automatique suit le palet devant sa cage', () => {
    const tl = compileScenario(
      scenario({
        steps: [createStep({ moves: { me: { path: [{ x: 45, y: 5 }], style: 'carry' } } })],
      }),
    );
    const gEnd = tl.frameAt(tl.duration).players.g!.pos;
    expect(gEnd.y).toBeLessThan(15);
    expect(gEnd.x).toBeLessThan(56);
  });

  it('ignore une passe impossible et le signale', () => {
    const tl = compileScenario(
      scenario({ puck: null, steps: [createStep({ puck: { type: 'pass', to: 'mate' } })] }),
    );
    expect(tl.warnings).toHaveLength(1);
  });

  it('protéger le palet : le palet passe du côté opposé à l’adversaire, même immobile', () => {
    const near: Player = { ...d1, pos: { x: 12.5, y: 15 } };
    const base = { players: [me, near], puck: { carrier: 'me' } as const };
    const plain = compileScenario(
      createScenario({ ...base, steps: [createStep({ duration: 1 })] }),
    );
    const shield = compileScenario(
      createScenario({
        ...base,
        steps: [createStep({ duration: 1, moves: { me: { path: [], style: 'protect' } } })],
      }),
    );
    const dPlain = distance(plain.frameAt(1).puck!.pos, near.pos);
    const dShield = distance(shield.frameAt(1).puck!.pos, near.pos);
    expect(dShield).toBeGreaterThan(dPlain + 1);
    expect(shield.frameAt(1).threats).toEqual([]);
  });

  it('une passe qui traverse la portée de crosse adverse est interceptable', () => {
    const blocker: Player = { ...d1, pos: { x: 15, y: 11.5 } };
    const tl = compileScenario(
      createScenario({
        players: [me, mate, blocker],
        puck: { carrier: 'me' },
        steps: [createStep({ puck: { type: 'pass', to: 'mate' } })],
      }),
    );
    const seen = new Set<string>();
    for (let t = 0; t < tl.duration; t += 0.02) tl.frameAt(t).threats.forEach((id) => seen.add(id));
    expect(seen.has('d1')).toBe(true);
  });

  it('dans une étape, tous les joueurs arrivent en même temps (trajet court = plus lent)', () => {
    const tl = compileScenario(
      scenario({
        puck: null,
        steps: [
          createStep({
            moves: { me: { path: [{ x: 30, y: 15 }] }, mate: { path: [{ x: 23, y: 8 }] } },
          }),
        ],
      }),
    );
    const m = tl.steps[0]!.moves;
    const endMe = m.get('me')!.start + m.get('me')!.duration;
    const endMate = m.get('mate')!.start + m.get('mate')!.duration;
    expect(endMate).toBeCloseTo(endMe);
    // À mi-parcours, le joueur au trajet court bouge encore.
    const mid = tl.frameAt(endMe * 0.8);
    expect(mid.players.mate!.moving).toBe(true);
  });

  it('un joueur qui enchaîne deux étapes ne s’arrête pas à la jonction', () => {
    const tl = compileScenario(
      scenario({
        steps: [
          createStep({ moves: { me: { path: [{ x: 18, y: 15 }], style: 'small' } } }),
          createStep({ moves: { me: { path: [{ x: 26, y: 18 }], style: 'small' } } }),
        ],
      }),
    );
    const s0 = tl.steps[0]!;
    // Pas de pause en fin d'étape quand on continue.
    expect(s0.duration).toBeCloseTo(s0.moves.get('me')!.duration);
    const t = tl.stepStartTime(1);
    const dt = 0.05;
    const speedBefore =
      distance(tl.frameAt(t - dt).players.me!.pos, tl.frameAt(t).players.me!.pos) / dt;
    const speedAfter =
      distance(tl.frameAt(t).players.me!.pos, tl.frameAt(t + dt).players.me!.pos) / dt;
    expect(speedBefore).toBeGreaterThan(2);
    expect(speedAfter).toBeGreaterThan(2);
    // Le palet (dribble) ne saute pas à la jonction.
    const jump = distance(tl.frameAt(t - 0.005).puck!.pos, tl.frameAt(t + 0.005).puck!.pos);
    expect(jump).toBeLessThan(0.15);
  });

  it('sans étape suivante, le joueur freine et la position finale reste visible un instant', () => {
    const tl = compileScenario(
      scenario({ steps: [createStep({ moves: { me: { path: [{ x: 18, y: 15 }] } } })] }),
    );
    const s0 = tl.steps[0]!;
    expect(s0.duration).toBeGreaterThan(s0.moves.get('me')!.duration);
  });
});
