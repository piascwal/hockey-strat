import * as THREE from 'three';
import type { TeamSide, Vec2 } from '@hockey-strat/engine';
import { TEAM_COLORS } from '../board/colors';
import { LOOK, canvasTex } from './look';

/** Repères posés autour des joueurs : étiquette au ruban, zones de crosse et de feinte. */

const labelCache = new Map<string, THREE.SpriteMaterial>();
/** Bout de ruban blanc au-dessus d'un joueur, souligné à la couleur de son équipe. */
export function labelSprite(text: string, color: string): THREE.Sprite {
  const key = `${text}|${color}`;
  let m = labelCache.get(key);
  if (!m) {
    const map = canvasTex(192, 128, (g, w, h) => {
      g.translate(w / 2, h / 2);
      g.rotate(-0.05);
      g.translate(-w / 2, -h / 2);
      // Bords déchirés à la main.
      g.beginPath();
      g.moveTo(16, 18);
      g.lineTo(w - 14, 18);
      for (let i = 0; i <= 8; i++) g.lineTo(w - 14 + (i % 2 ? 6 : 0), 18 + (i * 92) / 8);
      for (let i = 8; i >= 0; i--) g.lineTo(16 - (i % 2 ? 6 : 0), 18 + (i * 92) / 8);
      g.closePath();
      g.fillStyle = LOOK.tape;
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = color;
      g.fillRect(0, 88, w, 24);
      g.restore();
      g.fillStyle = LOOK.rubber;
      g.font = `900 ${text.length > 2 ? 48 : 66}px Ruban, "Arial Black", system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, w / 2, 56, w - 44);
    });
    m = new THREE.SpriteMaterial({ map, depthTest: false });
    labelCache.set(key, m);
  }
  const s = new THREE.Sprite(m);
  s.scale.set(0.6, 0.4, 1);
  s.renderOrder = 3;
  return s;
}

/**
 * Zones de l'Ardoise, posées sur la glace : portée de crosse (disque) et zone de feinte
 * (cercle pointillé, où il faut avoir commencé à esquiver). Rouge / orange quand elles
 * menacent le porteur, comme en vue de dessus.
 */
export class ReachZone3D {
  readonly group = new THREE.Group();
  private disc: THREE.Mesh;
  private dashed: THREE.Mesh;
  private discMat: THREE.MeshBasicMaterial;
  private dashMat: THREE.MeshBasicMaterial;

  constructor(
    private team: TeamSide,
    reach: number,
    margin: number,
  ) {
    this.discMat = new THREE.MeshBasicMaterial({
      map: discTexture(),
      transparent: true,
      depthWrite: false,
    });
    this.dashMat = new THREE.MeshBasicMaterial({
      map: dashTexture(),
      transparent: true,
      depthWrite: false,
    });
    this.disc = new THREE.Mesh(new THREE.PlaneGeometry(reach * 2, reach * 2), this.discMat);
    const R = reach + margin;
    this.dashed = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2), this.dashMat);
    for (const m of [this.disc, this.dashed]) {
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 1;
    }
    this.disc.position.y = 0.012;
    this.dashed.position.y = 0.011;
    this.group.add(this.dashed, this.disc);
  }

  update(pos: Vec2, threat: boolean, warning: boolean) {
    this.group.position.set(pos.x, 0, pos.y);
    const c = TEAM_COLORS[this.team];
    this.discMat.color.set(threat ? '#c8102e' : c.line);
    this.discMat.opacity = threat ? 0.95 : 0.6;
    this.dashMat.color.set(warning ? '#ff8a1f' : c.line);
    this.dashMat.opacity = warning ? 1 : 0.55;
  }
}

let discTex: THREE.Texture | null = null;
function discTexture() {
  if (discTex) return discTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(255,255,255,0.32)';
  g.beginPath();
  g.arc(128, 128, 124, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = 'rgba(255,255,255,1)';
  g.stroke();
  discTex = new THREE.CanvasTexture(c);
  return discTex;
}

let dashTex: THREE.Texture | null = null;
function dashTexture() {
  if (dashTex) return dashTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(255,255,255,1)';
  g.setLineDash([14, 12]);
  g.beginPath();
  g.arc(128, 128, 124, 0, Math.PI * 2);
  g.stroke();
  dashTex = new THREE.CanvasTexture(c);
  return dashTex;
}
