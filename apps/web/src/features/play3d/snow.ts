import * as THREE from 'three';
import { canvasTex } from './look';

/** La neige que les lames arrachent à la glace : gerbe au freinage, petits éclats à la poussée. */

const MAX = 600;
const GRAVITY = 5.5;

export class Snow {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private vel = new Float32Array(MAX * 3);
  /** Durée de vie restante (1 → 0) ; sert aussi de transparence. */
  private life = new Float32Array(MAX);
  private size = new Float32Array(MAX);
  private next = 0;
  private alive = 0;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('life', new THREE.BufferAttribute(this.life, 1));
    g.setAttribute('size0', new THREE.BufferAttribute(this.size, 1));
    const map = canvasTex(64, 64, (c) => {
      const k = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      k.addColorStop(0, 'rgba(255,255,255,1)');
      k.addColorStop(0.4, 'rgba(226,238,251,0.75)');
      k.addColorStop(1, 'rgba(190,214,240,0)');
      c.fillStyle = k;
      c.fillRect(0, 0, 64, 64);
    });
    const m = new THREE.PointsMaterial({ map, transparent: true, depthWrite: false, size: 0.075 });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace(
          'void main() {',
          'attribute float life;\nattribute float size0;\nvarying float vLife;\nvoid main() {\nvLife = life;',
        )
        .replace('gl_PointSize = size;', 'gl_PointSize = life > 0.0 ? size * size0 : 0.0;');
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'varying float vLife;\nvoid main() {')
        .replace(
          '#include <opaque_fragment>',
          '#include <opaque_fragment>\ngl_FragColor.a *= smoothstep(0.0, 0.55, vLife);',
        );
    };
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  /** `n` flocons partis de (x, z), poussés à la vitesse (vx, vz) ; `up` : hauteur du jet. */
  spray(x: number, z: number, vx: number, vz: number, up: number, n: number) {
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX;
      const j = i * 3;
      const r = () => Math.random() - 0.5;
      this.pos[j] = x + r() * 0.22;
      this.pos[j + 1] = 0.03 + Math.random() * 0.05;
      this.pos[j + 2] = z + r() * 0.22;
      const force = 0.35 + Math.random() * 0.75;
      this.vel[j] = vx * force + r() * 0.9;
      this.vel[j + 1] = up * (0.3 + Math.random() * 0.9);
      this.vel[j + 2] = vz * force + r() * 0.9;
      this.life[i] = 0.7 + Math.random() * 0.3;
      this.size[i] = 0.5 + Math.random() * 1.1;
    }
    this.alive = 1.2;
  }

  update(dt: number) {
    this.alive -= dt;
    this.points.visible = this.alive > 0;
    if (!this.points.visible) return;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i]! <= 0) continue;
      const j = i * 3;
      this.life[i]! -= dt * 1.35;
      this.vel[j + 1]! -= GRAVITY * dt;
      for (let a = 0; a < 3; a++) this.pos[j + a]! += this.vel[j + a]! * dt;
      if (this.pos[j + 1]! < 0.02) {
        // Retombée : le flocon s'arrête sur la glace.
        this.pos[j + 1] = 0.02;
        this.vel[j] = this.vel[j + 1] = this.vel[j + 2] = 0;
      }
    }
    for (const k of ['position', 'life', 'size0'])
      this.points.geometry.getAttribute(k).needsUpdate = true;
  }
}
