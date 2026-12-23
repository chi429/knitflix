// Draws the needles, the yarn and the finished fabric.
import * as THREE from 'three';
import { picture, finishedRow, thread, needles, needleRadius, smooth, refine, PARTING, STRIDE, ROW, TAPER } from './paths.js';
import { Yarn, yarnMaterials, fabric, setCalm, setDots } from './yarn.js';

// Rows take turns, so the loop you are making never has the colour of the loop it goes through.
export const COLOURS = ['#f28fb2', '#6fb1f2'];
const NEEDLE_LENGTH = 15;
const CLOSE = [-0.3, 0.1]; // middle of the close-up
const lerp = (a, b, t) => a + (b - a) * t;

function bambooTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#e6c48c';
  g.fillRect(0, 0, 64, 512);
  for (let i = 0; i < 260; i++) {
    const a = Math.abs(Math.sin(i * 91.7)), b = Math.abs(Math.sin(i * 37.3)), d = Math.abs(Math.sin(i * 12.9));
    g.fillStyle = d > 0.45 ? `rgba(150,96,44,${0.05 + b * 0.14})` : `rgba(255,236,196,${0.08 + b * 0.18})`;
    g.fillRect(a * 64, b * 512 - 120, 0.6 + d * 1.6, 90 + a * 300);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function needleMesh(material) {
  const profile = [new THREE.Vector2(0, 0)];
  for (const s of [0.008, 0.02, 0.04, 0.07, 0.12, 0.2, 0.32, 0.46, 0.62, 0.8, 1, TAPER, 2, 5, 10, NEEDLE_LENGTH]) {
    profile.push(new THREE.Vector2(needleRadius(s), -s));
  }
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(profile.reverse(), 28), material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

const UP = new THREE.Vector3(0, 1, 0);
function placeNeedle(mesh, { tip, dir }, slide = 0) {
  mesh.position.set(tip[0] + slide, tip[1], tip[2]);
  mesh.quaternion.setFromUnitVectors(UP, new THREE.Vector3(...dir));
}

export class Scene {
  constructor(canvas, stitches) {
    this.stitches = stitches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.5, 80);

    this.scene.add(new THREE.HemisphereLight('#fff6fb', '#c39fc4', 1.7));
    const key = new THREE.DirectionalLight('#fff0dc', 2.9);
    key.position.set(-4, 7, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 4;
    key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -5.5, right: 5.5, top: 4.5, bottom: -6.5, near: 1, far: 26 });
    const back = new THREE.DirectionalLight('#d5e2ff', 1.3);
    back.position.set(5, 4, -5);
    this.scene.add(key, back);
    this.key = key;

    // Everything that turns over at the end of a row, turning about x = 0.5.
    this.pivot = new THREE.Group();
    this.pivot.position.x = 0.5;
    this.work = new THREE.Group();
    this.work.matrixAutoUpdate = false;
    this.pivot.add(this.work);
    this.scene.add(this.pivot);

    const bamboo = new THREE.MeshPhysicalMaterial({ map: bambooTexture(), roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 });
    this.free = needleMesh(bamboo);    // left needle; empty while the work turns
    this.holding = needleMesh(bamboo); // right needle
    this.scene.add(this.free);
    this.work.add(this.holding);

    this.materials = COLOURS.map(yarnMaterials);
    const max = Math.ceil(stitches * 58 + 340);
    this.buffer = new Float32Array(max * STRIDE);
    this.finer = new Float32Array(max * STRIDE);
    this.below = new Yarn(max, this.materials[0].working, 10);
    this.above = new Yarn(max, this.materials[1].working, 10);
    this.work.add(this.below, this.above);
    this.rows = [];
    this.#castOnEdge();
    this.pull = 0; // 0 = close to the stitch, 1 = the whole piece
    this.view = { yaw: 0, pitch: 0 }; // looking from the side, or from above
  }

  /** Bake a finished row. Rows are stored as seen from the side of row 0. */
  addRow(row, index) {
    const side = index % 2 ? -1 : 1;
    this.#bake(finishedRow(row).map(([x, y, z, d]) => [x * side, y + index * ROW, z * side, d * side, 0]), index);
  }

  #castOnEdge() {
    const n = this.stitches, keys = [];
    for (let i = 0; i <= n * 4; i++) {
      const a = (i / 4) * 2 * Math.PI;
      keys.push([-n / 2 + i / 4, 0.02 + 0.1 * Math.sin(a), 0.2 * Math.cos(a), 0.12, 0]);
    }
    keys.push([n / 2 + 0.25, -0.5, 0.1, 0.1, 0], [n / 2 + 0.2, -1.3, 0.15, 0.1, 0], [n / 2 + 0.45, -2.1, 0.1, 0.1, 0]);
    this.#bake(keys, 0);
  }

  #bake(keys, index) {
    const count = thread(keys, this.buffer);
    const yarn = new Yarn(count, this.materials[index % 2].finished);
    yarn.update(this.buffer, count);
    this.rows.push(yarn);
    this.work.add(yarn);
  }

  resize(width, height, centre) {
    this.renderer.setSize(width, height, false);
    setDots(4.5 * this.renderer.getPixelRatio());
    this.size = { width, height };
    this.centre = centre; // where on the screen the stitch sits, 0 = top, 1 = bottom
  }

  /**
   * @param state { row, done, below, above } what has been knitted
   * @param u     0..4 through the current stitch
   * @param turn  { t: 0..1 while turning, neutral: 0..1 }
   * @param pull  0..1 while the yarn is pulled tight
   */
  draw(state, u, turn, pull = 0) {
    const spin = smooth(0.1, 0.92, turn.t);
    const angle = Math.PI * spin;
    const p = picture({ stitches: this.stitches, done: state.done, below: state.below, above: state.above }, u, { neutral: turn.neutral, angle }, pull);

    this.pivot.rotation.y = angle;
    placeNeedle(this.holding, p.needles.right);
    if (turn.t > 0.55) placeNeedle(this.free, needles(0, 1).right, 9 * (1 - smooth(0.55, 1, turn.t)));
    else placeNeedle(this.free, p.needles.left, -11 * smooth(0, 0.45, turn.t));

    if (this.row !== state.row) {
      this.row = state.row;
      this.above.wear(this.materials[state.row % 2].working);
      this.below.wear(this.materials[(state.row + 1) % 2].working);
    }
    setCalm(1 - this.pull);

    const both = [p.needles.left, p.needles.right];
    for (const row of ['below', 'above']) {
      const count = thread(p[row], this.buffer, turn.t ? [] : both, PARTING[row]);
      this[row].update(this.finer, refine(this.buffer, count, this.finer));
    }

    fabric.uLeft.value.fromArray(p.hang.left);
    fabric.uRight.value.fromArray(p.hang.right);
    fabric.uPlace.value.set(state.row % 2 ? -1 : 1, p.centre, p.low - (state.row - 1) * ROW);
    fabric.uLevel.value.set(state.done === this.stitches ? 1 : 0, turn.neutral);

    this.#aim(p.centre, p.needles.right, state.row);
    this.renderer.render(this.scene, this.camera);
  }

  /** Where a point near the current stitch is on the screen, in pixels from the canvas corner. */
  project([x, y, z]) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return [(v.x + 1) / 2 * this.size.width, (1 - v.y) / 2 * this.size.height];
  }

  #aim(centre, needle, rows) {
    const { width, height } = this.size;
    const aspect = width / height, far = this.pull;
    const slope = needle.dir[1] / needle.dir[0];
    // The camera tilts to hold the needle level, so let the fabric hang straight down from it.
    const lean = slope * far, base = needle.tip[1] - slope * needle.tip[0];
    this.work.matrix.set(
      1 + lean * slope, -lean, 0, lean * base - 0.5,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1);
    this.work.matrixWorldNeedsUpdate = true;

    // Close: the stitch being made. Far: the whole piece, held level.
    const length = Math.min(rows * ROW + 2.6, 13);
    const fit = lerp(Math.max(4.3 / aspect, 5), Math.max((this.stitches + 3) / aspect, length + 1.6), far);
    const middle = needle.tip[1] + (centre - needle.tip[0]) * slope - length / 2 + 0.9;
    const x = lerp(CLOSE[0], centre + 0.35 + slope * (length / 2 - 0.9), far), y = lerp(CLOSE[1], middle, far);
    const distance = fit / 2 / Math.tan((this.camera.fov * Math.PI) / 360);
    this.camera.aspect = aspect;
    this.camera.up.set(-slope * far, 1, 0).normalize();
    const yaw = 0.05 + this.view.yaw, pitch = 0.13 + this.view.pitch;
    this.camera.position.set(
      x + distance * Math.sin(yaw) * Math.cos(pitch), y + distance * Math.sin(pitch), distance * Math.cos(yaw) * Math.cos(pitch));
    this.camera.lookAt(x, y, 0);
    this.camera.setViewOffset(width, height, 0, (0.5 - this.centre) * height, width, height);

    this.key.target.position.set(x, y, 0);
    this.key.position.set(x - 4, y + 7, 8);
    this.key.target.updateMatrixWorld();
    const reach = lerp(4.6, 10, far), cam = this.key.shadow.camera;
    if (cam.right !== reach) {
      Object.assign(cam, { left: -reach, right: reach, top: reach, bottom: -reach });
      cam.updateProjectionMatrix();
    }
    // Rows far below the screen cost nothing. rows[0] is the cast-on edge.
    const visible = Math.ceil((fit * 0.75) / ROW) + 2;
    this.rows.forEach((row, i) => { row.visible = this.rows.length - Math.max(1, i) < visible; });
  }
}
