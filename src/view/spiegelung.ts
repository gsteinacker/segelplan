import * as THREE from 'three';

// Spiegelbild für die Wasseroberfläche (Stufe „hoch“): die Szene noch einmal aus einer an der Ebene y = 0 gespiegelten
// Kamera in ein Ziel halber Auflösung zeichnen. Vorgehen wie three/addons/objects/Reflector.js (schiefe Nahebene nach
// Lengyel, damit nichts unter Wasser im Spiegelbild erscheint), aber nur das Bild; das Wasser verzerrt es mit seinen Normalen.

export class Spiegelung {
  readonly ziel = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  /** Weltkoordinaten → Texturkoordinaten (projektiv) im Spiegelbild */
  readonly texturMatrix = new THREE.Matrix4();
  private kamera = new THREE.PerspectiveCamera();
  private zuletzt = -1;
  /** Bildnummer; je Bild höchstens eine Spiegelung, auch wenn die Szene mehrfach gezeichnet wird (GTAO) */
  bild = 0;
  an = false;

  setSize(w: number, h: number) { this.ziel.setSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2))); }

  zeichne(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, wasser: THREE.Object3D) {
    if (!this.an || this.zuletzt === this.bild) return;
    this.zuletzt = this.bild;
    const cam = camera as THREE.PerspectiveCamera, k = this.kamera;
    const pos = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
    if (pos.y <= 0.05) return; // unter Wasser: kein Spiegelbild
    const dreh = new THREE.Matrix4().extractRotation(cam.matrixWorld);
    const blick = new THREE.Vector3(0, 0, -1).applyMatrix4(dreh).add(pos);
    k.position.set(pos.x, -pos.y, pos.z);
    k.up.set(0, 1, 0).applyMatrix4(dreh).reflect(new THREE.Vector3(0, 1, 0));
    k.lookAt(blick.x, -blick.y, blick.z);
    k.far = cam.far;
    k.updateMatrixWorld();
    k.projectionMatrix.copy(cam.projectionMatrix);
    // Das Spiegelbild ist seitenverkehrt: auch die Bildverschiebung (setViewOffset) spiegeln
    k.projectionMatrix.elements[8] *= -1;
    k.projectionMatrix.elements[12] *= -1;
    this.texturMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(k.projectionMatrix).multiply(k.matrixWorldInverse);
    // schiefe Nahebene in der Wasseroberfläche
    const ebene = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0).applyMatrix4(k.matrixWorldInverse);
    const c = new THREE.Vector4(ebene.normal.x, ebene.normal.y, ebene.normal.z, ebene.constant), p = k.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(c.x) + p[8]) / p[0], (Math.sign(c.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    c.multiplyScalar(2 / c.dot(q));
    p[2] = c.x; p[6] = c.y; p[10] = c.z + 1; p[14] = c.w;
    k.projectionMatrixInverse.copy(k.projectionMatrix).invert();

    const vorher = renderer.getRenderTarget(), schatten = renderer.shadowMap.autoUpdate;
    wasser.visible = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.ziel);
    renderer.state.buffers.depth.setMask(true);
    if (!renderer.autoClear) renderer.clear();
    renderer.render(scene, k);
    renderer.setRenderTarget(vorher);
    renderer.shadowMap.autoUpdate = schatten;
    wasser.visible = true;
  }
}
