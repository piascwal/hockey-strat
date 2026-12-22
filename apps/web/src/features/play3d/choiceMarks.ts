import * as THREE from 'three';
import type { Vec2 } from '@hockey-strat/engine';
import type { ChoiceAim } from './choiceView';

/**
 * Les choix peints sur la glace : un trait plein quand je patine, des tirets quand le palet part
 * (comme sur l'ardoise), et un anneau à l'arrivée. Le choix touché s'allume à la couleur du ruban.
 */

const INK = '#101c47';
/** Longueur d'un tiret et de l'espace qui suit (m). */
const DASH = 0.55;
const GAP = 0.4;

export class ChoiceMarks {
  readonly group = new THREE.Group();
  private marks: { id: string; group: THREE.Group; mat: THREE.MeshBasicMaterial; flow: number }[] =
    [];
  private key = '';

  constructor(private tape: string) {}

  update(aims: readonly ChoiceAim[], picked: string | null, shown: boolean, now: number) {
    const key = aims.map((a) => `${a.id}:${a.from.x},${a.from.y}>${a.to.x},${a.to.y}`).join('|');
    if (key !== this.key) {
      this.key = key;
      this.clear();
      for (const a of aims) this.add(a);
    }
    this.group.visible = shown;
    for (const m of this.marks) {
      const on = m.id === picked;
      m.mat.color.set(on ? this.tape : INK);
      m.mat.opacity = on ? 1 : picked ? 0.14 : 0.5;
      m.group.position.y = on ? 0.012 : 0;
      // Les tirets avancent vers l'arrivée quand le choix est touché.
      m.group.children.forEach((c) => {
        const base = c.userData.along as number | undefined;
        if (base === undefined) return;
        const dir = c.userData.dir as Vec2;
        // Le tiret le plus proche de la flèche n'avance pas : il passerait dessous.
        const shift = on && !c.userData.last ? ((now / 1000) * 1.6) % m.flow : 0;
        c.position.set(dir.x * shift, 0, dir.y * shift);
      });
    }
  }

  private add(a: ChoiceAim) {
    if (a.kind === 'stay') return;
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: INK,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const dx = a.to.x - a.from.x;
    const dy = a.to.y - a.from.y;
    const len = Math.hypot(dx, dy) || 1;
    const dir = { x: dx / len, y: dy / len };
    const radius = a.targetId ? 1 : 0.6;
    const start = a.kind === 'skate' ? 0.9 : 0.35;
    const end = len - radius - 0.1;
    const at = (d: number, side = 0): Vec2 => ({
      x: a.from.x + dir.x * d - dir.y * side,
      y: a.from.y + dir.y * d + dir.x * side,
    });
    const poly = (pts: readonly Vec2[]) => {
      const m = new THREE.Mesh(flat(pts), mat);
      g.add(m);
      return m;
    };
    const head = 0.6;
    if (end - start > head) {
      const stop = end - head;
      const w = 0.09;
      if (a.kind === 'skate') poly([at(start, w), at(stop, w), at(stop, -w), at(start, -w)]);
      else
        for (let d = stop - DASH; d > start; d -= DASH + GAP) {
          const m = poly([at(d, w), at(d + DASH, w), at(d + DASH, -w), at(d, -w)]);
          m.userData = { along: d, dir, last: d === stop - DASH };
        }
      poly([at(stop, 0.32), at(end), at(stop, -0.32)]);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.12, radius, 40), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(a.to.x, 0.03, a.to.y);
    g.add(ring);
    this.group.add(g);
    this.marks.push({ id: a.id, group: g, mat, flow: DASH + GAP });
  }

  private clear() {
    for (const m of this.marks) {
      m.group.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
      m.mat.dispose();
    }
    this.marks = [];
    this.group.clear();
  }
}

/** Polygone convexe posé juste au-dessus de la glace. */
function flat(pts: readonly Vec2[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      pts.flatMap((p) => [p.x, 0.03, p.y]),
      3,
    ),
  );
  const idx: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) idx.push(0, i, i + 1);
  g.setIndex(idx);
  return g;
}
