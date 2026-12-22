import { ICE_RINK, type Frame, type PlayerFrame, type RosterEntry } from '@hockey-strat/engine';
import { Rink3D } from '../features/play3d/scene';

/**
 * Vitrine de développement : trois hockeyeurs vus de près, caméra qui tourne autour du joueur.
 * Glisser pour tourner ; ?yaw=1.2&still=1 pour une image fixe (captures), &move, &shot ou &goal
 * pour voir la foulée, l'arrêt du gardien ou la joie du public.
 */

const q = new URLSearchParams(location.search);
const still = q.has('still');
let yaw = Number(q.get('yaw') ?? 0.6);
let moving = q.has('move');
let near = q.has('near');
const dist = Number(q.get('d') ?? 2.2);
const lh = Number(q.get('lh') ?? 1.0);

const roster: RosterEntry[] = [
  { id: 'me', team: 'home', role: 'skater', label: '9', focus: true, reach: 1.6 },
  { id: 'd1', team: 'away', role: 'skater', label: '4', reach: 1.6 },
  { id: 'g', team: 'away', role: 'goalie', label: 'G', reach: 1.6 },
];

function pf(id: string, x: number, y: number, facing: number, mv: boolean): PlayerFrame {
  const f = { x: Math.cos(facing), y: Math.sin(facing) };
  const s = { x: -f.y, y: f.x };
  return {
    id,
    pos: { x, y },
    facing,
    moving: mv,
    carrying: id === 'me',
    stick: {
      hand: { x: x + f.x * 0.3 + s.x * 0.2, y: y + f.y * 0.3 + s.y * 0.2 },
      blade: { x: x + f.x * 1.1 + s.x * 0.35, y: y + f.y * 1.1 + s.y * 0.35 },
    },
  };
}

function frame(): Frame {
  // En mouvement, il va et vient de 5 m : la foulée dépend de la distance parcourue.
  const t = performance.now() / 1000;
  const me = pf('me', moving ? 41 + ((t * 4.5) % 5) : 44, 15, 0, moving);
  return {
    t: 0,
    players: {
      me,
      d1: pf('d1', 47.5, 13.2, Math.PI - 0.3, false),
      g: pf('g', 54.6, 15, Math.PI, false),
    },
    puck: q.has('shot')
      ? { pos: { x: 52, y: 14.6 }, carrierId: null, state: 'shot' }
      : q.has('goal')
        ? { pos: { x: 56.6, y: 15.3 }, carrierId: null, state: 'still' }
        : { pos: me.stick.blade, carrierId: 'me', state: 'carried' },
    threats: [],
    warnings: [],
    stepIndex: 0,
    stepProgress: 0,
  };
}

const canvas = document.getElementById('c') as HTMLCanvasElement;
document.getElementById('ver')!.textContent = 'vitrine 3D';
for (const b of document.querySelectorAll<HTMLButtonElement>('#btn button')) {
  b.onclick = () => {
    if (b.dataset.m === 'move') moving = !moving;
    else near = !near;
  };
}

let drag: { x: number; yaw: number } | null = null;
canvas.addEventListener('pointerdown', (e) => (drag = { x: e.clientX, yaw }));
addEventListener('pointermove', (e) => {
  if (drag) yaw = drag.yaw - (e.clientX - drag.x) * 0.01;
});
addEventListener('pointerup', () => (drag = null));

{
  const rink = new Rink3D(canvas, ICE_RINK, roster, { number: '9', tape: '#ff4014' });
  const resize = () => rink.resize(innerWidth, innerHeight);
  addEventListener('resize', resize);
  resize();
  let last = performance.now();
  const loop = (now: number) => {
    if (!still && !drag) yaw += ((now - last) / 1000) * 0.25;
    last = now;
    rink.render(
      {
        frame: frame(),
        extras: [],
        lookTo: { x: 60, y: 15 },
        camera: near
          ? { back: dist, height: lh + 0.3, ahead: 0, hfov: 55, lookHeight: lh, side: 0 }
          : { back: 4, height: 1.7, ahead: 0.5, hfov: 66, lookHeight: 0.8, side: 0 },
        hints: [],
        focusId: 'me',
        yaw,
      },
      now,
    );
    // Gros plan libre (?cam=x,y,z&at=x,y,z) pour vérifier un détail.
    const cam = q.get('cam')?.split(',').map(Number);
    const at = q.get('at')?.split(',').map(Number);
    if (cam && at) {
      rink.camera.position.set(cam[0]!, cam[1]!, cam[2]!);
      rink.camera.lookAt(at[0]!, at[1]!, at[2]!);
      rink.renderer.render(rink.scene, rink.camera);
    }
    (window as unknown as { info: unknown }).info = rink.renderer.info.render;
    (window as unknown as { ready: boolean }).ready = true;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
