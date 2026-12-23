import * as THREE from 'three';
import { canvasTex, dice } from './look';

/**
 * La glace : un vrai miroir dépoli. La scène est dessinée une deuxième fois, vue d'en dessous, en
 * petit ; la glace montre cette image, étirée et floue comme sur une patinoire éclairée, de plus
 * en plus nette quand on la regarde de biais. Rayures de patins et reflets gravés par-dessus.
 */

/** Rayures fines, répétées tous les 5 m : claires (neige) et sombres (creux). */
function scratches() {
  const t = canvasTex(
    1024,
    1024,
    (g, w, h) => {
      g.fillStyle = 'rgb(128,128,128)';
      g.fillRect(0, 0, w, h);
      const roll = dice(41);
      g.lineCap = 'round';
      for (let i = 0; i < 520; i++) {
        const [x, y, a] = [roll() * w, roll() * h, roll() * Math.PI * 2];
        const len = 60 + roll() * 420;
        const bend = (roll() - 0.5) * 260;
        const up = roll() > 0.36;
        g.strokeStyle = up
          ? `rgba(255,255,255,${0.12 + roll() * 0.4})`
          : `rgba(20,20,20,${0.08 + roll() * 0.2})`;
        g.lineWidth = 0.7 + roll() * 1.7;
        // Dessiné neuf fois : le motif se raccorde sur les bords.
        for (const ox of [-w, 0, w])
          for (const oy of [-h, 0, h]) {
            const [px, py] = [x + ox, y + oy];
            g.beginPath();
            g.moveTo(px, py);
            g.quadraticCurveTo(
              px + Math.cos(a) * len * 0.5 - Math.sin(a) * bend,
              py + Math.sin(a) * len * 0.5 + Math.cos(a) * bend,
              px + Math.cos(a) * len,
              py + Math.sin(a) * len,
            );
            g.stroke();
          }
      }
    },
    false,
  );
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export class IceMirror extends THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> {
  private target = new THREE.WebGLRenderTarget(512, 512, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  private eye = new THREE.PerspectiveCamera();
  private matrixTex = new THREE.Matrix4();
  private marks = scratches();
  private size = new THREE.Vector2();

  constructor(length: number, width: number, map: THREE.Texture) {
    super(
      new THREE.PlaneGeometry(length, width),
      new THREE.MeshStandardMaterial({
        map,
        color: '#e4edf6',
        roughness: 0.7,
      }),
    );
    this.rotation.x = -Math.PI / 2;
    this.receiveShadow = true;
    this.material.onBeforeCompile = (sh) => {
      sh.uniforms.tMirror = { value: this.target.texture };
      sh.uniforms.mMirror = { value: this.matrixTex };
      sh.uniforms.tMarks = { value: this.marks };
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform mat4 mMirror;\nvarying vec4 vMirror;\nvarying vec3 vIce;',
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vec4 iceP = modelMatrix * vec4(position, 1.0);
vIce = iceP.xyz;
vMirror = mMirror * iceP;`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform sampler2D tMirror, tMarks;
varying vec4 vMirror;
varying vec3 vIce;`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
float cut = texture2D(tMarks, vIce.xz / 5.0).r + 0.6 * texture2D(tMarks, vIce.zx / 13.7).r;
cut = (cut - 0.803) * 1.6;
diffuseColor.rgb *= 1.0 + 0.19 * cut;`,
        )
        .replace(
          '#include <opaque_fragment>',
          `vec2 muv = vMirror.xy / vMirror.w;
float grazing = 1.0 - clamp(normalize(cameraPosition - vIce).y, 0.0, 1.0);
muv += cut * vec2(0.004, 0.012);
vec3 seen = vec3(0.0);
float sum = 0.0;
for (int i = -3; i <= 3; i++) {
  float k = float(i) / 3.0;
  float w = 1.0 - 0.7 * abs(k);
  seen += min(texture2D(tMirror, muv + vec2(0.0, k * 0.022), 1.6).rgb, vec3(2.2)) * w;
  sum += w;
}
seen /= sum;
float f = 0.1 + 0.78 * pow(grazing, 2.2);
f *= clamp(1.0 - 0.7 * max(cut, 0.0), 0.0, 1.0);
outgoingLight = outgoingLight * (1.0 - 0.8 * f) + seen * f;
#include <opaque_fragment>`,
        );
    };
  }

  /** Dessine le reflet (à appeler juste avant l'image). */
  reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    renderer.getDrawingBufferSize(this.size);
    // Un tiers de la définition suffit : la glace est dépolie.
    const w = Math.max(64, Math.round(this.size.x / 2.6));
    const h = Math.max(64, Math.round(this.size.y / 2.6));
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);
    camera.updateMatrixWorld();
    const eye = this.eye;
    const dir = camera.getWorldDirection(new THREE.Vector3());
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(
      camera.getWorldQuaternion(new THREE.Quaternion()),
    );
    eye.position.setFromMatrixPosition(camera.matrixWorld);
    const look = eye.position.clone().add(dir);
    eye.position.y *= -1;
    eye.up.set(-up.x, up.y, -up.z);
    // Symétrie par rapport à la glace (y = 0).
    eye.up.copy(up).multiply(new THREE.Vector3(1, -1, 1));
    eye.lookAt(look.x, -look.y, look.z);
    eye.updateMatrixWorld();
    eye.projectionMatrix.copy(camera.projectionMatrix);
    // Plan de coupe oblique : on ne dessine que ce qui est au-dessus de la glace.
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0).applyMatrix4(
      eye.matrixWorldInverse.copy(eye.matrixWorld).invert(),
    );
    this.matrixTex
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(eye.projectionMatrix)
      .multiply(eye.matrixWorldInverse);
    const e = eye.projectionMatrix.elements;
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const q = new THREE.Vector4(
      (Math.sign(clip.x) + e[8]!) / e[0]!,
      (Math.sign(clip.y) + e[9]!) / e[5]!,
      -1,
      (1 + e[10]!) / e[14]!,
    );
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x;
    e[6] = clip.y;
    e[10] = clip.z + 1;
    e[14] = clip.w;
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();

    const was = {
      target: renderer.getRenderTarget(),
      shadows: renderer.shadowMap.autoUpdate,
    };
    this.visible = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, eye);
    renderer.setRenderTarget(was.target);
    renderer.shadowMap.autoUpdate = was.shadows;
    this.visible = true;
  }

  free() {
    this.target.dispose();
    this.marks.dispose();
  }
}
