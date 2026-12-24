// Draws the needles, the yarn and the finished fabric.
import * as THREE from 'three';
import { longEdge } from './longtail.js';
import { picture, finishedRow, castOnEdge, FINGER, fingerRadius, interlock, setRow, rowHeight, heightOf, high, thread, needles, needleRadius, smooth, refine, LetGo, STRIDE, ROW, TAPER } from './paths.js';
import { SIZES, MOST } from './stitches.js';
import { outfit, WOODS } from './colour.js';
import { Yarn, yarnMaterials, dropMaterials, dye, fabric, setCalm, setMeeting, setDots, setLook } from './yarn.js';

// Which colours: see colour.js. Rows take turns, so the loop you are making never has the colour of the loop it goes through.
export const PHOTO_STYLE = 2; // photos from before this look are taken again when the piece is opened
const CLOSE = [-0.3, 0.1, 4.3];     // middle and width of the close-up
const CLOSE_BIND = [0.3, 0.0, 4.9]; // binding off happens further to the right
const CLOSE_LONG = [-0.55, -0.1, 5.1]; // casting on with a long tail, further to the left: there are the fingers
const lerp = (a, b, t) => a + (b - a) * t;
const closeFit = (width, aspect) => Math.max(width / aspect, 5); // how much height the close-up shows

// Needles that stand out from both yarns: dark walnut by day and pale blush wood by night, unless the yarn is too much like that.
// `grain`: how much of it you see. The last three are painted metal.
const GRAIN = {
  walnut: { dark: '40,18,10', light: '214,150,112', grain: 1 },
  blush: { dark: '150,84,70', light: '255,232,222', grain: 1 },
  bamboo: { dark: '140,96,30', light: '255,236,180', grain: 1 },
  steel: { dark: '60,78,92', light: '240,248,255', grain: 0.5 },
  teal: { dark: '10,40,40', light: '150,214,206', grain: 0.5 },
  ink: { dark: '14,20,40', light: '160,180,220', grain: 0.5 },
};
const isDark = (wood) => ['walnut', 'teal', 'ink'].includes(wood);
function woodTexture(wood) {
  const base = WOODS[wood], { dark, light, grain } = GRAIN[wood];
  const c = document.createElement('canvas');
  c.width = 64; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 64, 512);
  for (let i = 0; i < 260; i++) {
    const a = Math.abs(Math.sin(i * 91.7)), b = Math.abs(Math.sin(i * 37.3)), d = Math.abs(Math.sin(i * 12.9));
    g.fillStyle = d > 0.45 ? `rgba(${dark},${(0.05 + b * 0.14) * grain})` : `rgba(${light},${(0.06 + b * 0.14) * grain})`;
    g.fillRect(a * 64, b * 512 - 120, 0.6 + d * 1.6, 90 + a * 300);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function needleShape(length) {
  const profile = [new THREE.Vector2(0, 0)];
  for (const s of [0.008, 0.02, 0.04, 0.07, 0.12, 0.2, 0.32, 0.46, 0.62, 0.8, 1, TAPER, 2, 5, 10, 15, 20, length]) {
    profile.push(new THREE.Vector2(needleRadius(s), -s));
  }
  return new THREE.LatheGeometry(profile.reverse(), 28);
}
function needleMesh(material) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** A finger of the left hand, for casting on with a long tail. Its own y axis is the way it points. */
function fingerMesh(material) {
  const profile = [0, 0.004, 0.02, 0.05, 0.1, 0.16, 0.23, 0.3, FINGER, 0.6, 1.1].map((s) => new THREE.Vector2(fingerRadius(s), -s));
  profile.push(new THREE.Vector2(FINGER * 1.04, -1.7), new THREE.Vector2(FINGER * 1.2, -2.6), new THREE.Vector2(FINGER * 1.24, -4), new THREE.Vector2(FINGER * 1.5, -9));
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(profile.reverse(), 32), material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** A crochet hook. Its own y axis is the way it points, and the yarn it holds is at the origin, on its upper side (z). */
function hookMesh() {
  const plastic = new THREE.MeshPhysicalMaterial({ color: '#4f8f86', roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.3 });
  const bend = [[-1.1, -0.31], [-0.2, -0.31], [0.14, -0.27], [0.31, -0.1], [0.32, 0.1], [0.2, 0.23], [0.05, 0.24]];
  const curve = new THREE.CatmullRomCurve3(bend.map(([y, z]) => new THREE.Vector3(0, y, z)));
  const end = new THREE.SphereGeometry(0.105, 12, 10).translate(0, 0.05, 0.24);
  const shaft = new THREE.CylinderGeometry(0.105, 0.17, 1, 18).translate(0, -1.5, -0.31), handle = new THREE.CylinderGeometry(0.17, 0.17, 12, 18).translate(0, -8, -0.31);
  const hook = new THREE.Group();
  for (const g of [new THREE.TubeGeometry(curve, 30, 0.105, 12), end, shaft, handle]) {
    const m = new THREE.Mesh(g, plastic);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    hook.add(m);
  }
  hook.visible = false;
  hook.plastic = plastic;
  return hook;
}
function placeHook(hook, held) {
  hook.visible = !!held;
  if (!held) return;
  const y = new THREE.Vector3(...held.dir), x = new THREE.Vector3().crossVectors(y, UP).normalize(), z = new THREE.Vector3().crossVectors(x, y);
  hook.position.set(...held.at);
  hook.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

const UP = new THREE.Vector3(0, 1, 0);
/** `out` = how far it is drawn back, along its own direction. */
function placeNeedle(mesh, { tip, dir }, out, length) {
  mesh.position.set(tip[0] - dir[0] * out, tip[1] - dir[1] * out, tip[2] - dir[2] * out);
  mesh.visible = out < length;
  mesh.quaternion.setFromUnitVectors(UP, new THREE.Vector3(...dir));
}

export class Scene {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.5, 600); // a big piece is seen from far away

    this.scene.add(new THREE.HemisphereLight('#fff9f0', '#c9a08a', 1.7));
    const key = new THREE.DirectionalLight('#fff0dc', 2.9);
    key.position.set(-4, 7, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 4;
    key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -5.5, right: 5.5, top: 4.5, bottom: -6.5, near: 1, far: 26 });
    const back = new THREE.DirectionalLight('#ffe9d2', 1.3);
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

    this.woods = {}; // a picture of each, made when it is needed
    this.wood = new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 });
    this.free = needleMesh(this.wood);    // left needle; empty while the work turns
    this.holding = needleMesh(this.wood); // right needle
    this.scene.add(this.free);
    this.hook = hookMesh();
    this.work.add(this.holding, this.hook);
    this.skin = new THREE.MeshPhysicalMaterial({ roughness: 0.62, sheen: 0.4, sheenRoughness: 0.6 });
    this.fingers = { thumb: fingerMesh(this.skin), finger: fingerMesh(this.skin) };
    this.work.add(...Object.values(this.fingers));

    this.letGo = { below: new LetGo(), above: new LetGo() };
    this.rows = [];
    this.chosen = null; // the colours you chose; null = those of the app
    this.dress('day');
    this.useYarn('merino', SIZES[0]);
    this.pull = 0; // 0 = close to the stitch, 1 = the whole piece
    this.binding = 0; // 1 = the close-up for binding off
    this.slinging = 0; // 1 = the one for casting on with a long tail
    this.lower = 0; // how far down the close-up looks, to follow a dropped stitch
    this.view = { yaw: 0, pitch: 0 }; // looking from the side, or from above
    this.flip = 0; // 1 = a finished piece is turned over, to show its front
  }

  /** 'day' or 'night', and the colours chosen for the yarn: everything takes its colour from those. */
  dress(look = this.look, chosen = this.chosen) {
    Object.assign(this, { look, chosen });
    const { yarns, quiet, casting, made, wood, hook } = outfit(chosen, look);
    this.wood.map = this.woods[wood] ??= woodTexture(wood);
    this.wood.needsUpdate = true;
    this.hook.plastic.color.set(hook);
    this.skin.color.set(look === 'night' ? '#b9a6bd' : '#ecd9c6');
    this.casting = new THREE.Color(casting);
    this.made = new THREE.Color(made);
    this.dyed = yarns.map((c) => new THREE.Color(c));
    this.quiet = quiet.map((c) => new THREE.Color(c));
    setLook(look, isDark(wood));
    this.materials?.forEach((set, i) => dye(set, this.dyed[i], this.quiet[i])); // what lies there already is dyed over
  }

  /** Take another fibre from the basket: everything made of yarn is drawn anew. */
  useYarn(fibre, stitches) {
    const room = stitches > SIZES.at(-1) ? MOST : SIZES.at(-1); // a wide piece needs more of everything, and that is slower on a phone
    if (fibre === this.fibre && room === this.room) return;
    if (room !== this.room) {
      this.room = room;
      this.needle = room + 6; // how long it is
      for (const mesh of [this.free, this.holding]) { mesh.geometry.dispose(); mesh.geometry = needleShape(this.needle); }
      this.max = Math.ceil(room * 58 + 340);
      this.buffer = new Float32Array(this.max * STRIDE);
      this.finer = new Float32Array(this.max * STRIDE);
    }
    this.fibre = fibre;
    (this.worn ??= []).push(...(this.sets ?? []));
    for (const yarn of [this.below, this.above, ...this.rows]) if (yarn) { this.work.remove(yarn); yarn.dispose(); }
    this.rows = [];
    this.sets = this.dyed.map((c) => yarnMaterials(c, fibre));
    this.materials = this.sets.map((s) => s.finished);
    this.sets.forEach(({ finished }, i) => dye(finished, this.dyed[i], this.quiet[i]));
    const [below, above] = this.sets.map((s) => s.working);
    this.below = new Yarn(this.max, below, 10);
    this.above = new Yarn(this.max, above, 10);
    this.work.add(this.below, this.above);
    this.dyes = { below, above };
  }

  /** A new piece, or one that was knitted before. `rows` = the rows below the one on the needle, `top` = that one. `parts`: its fabrics, see rowIn() in stitches.js. */
  reset(stitches, rows = [], top = [], parts = [[1, 'garter']], fibre = 'merino', long = false) {
    this.stitches = stitches;
    this.long = long;
    this.useYarn(fibre, stitches);
    this.parts = parts;
    setRow(parts, rows.length + 1, stitches);
    for (const row of this.rows) { this.work.remove(row); row.dispose(); }
    this.rows = [];
    this.letGo.below.forget(); this.letGo.above.forget();
    this.lastPurled = []; // for each row: did it end with a purl stitch?
    this.#castOnEdge();
    rows.forEach((row, i) => this.addRow(row, i, rows[i + 1] ?? top));
  }

  /** Is yarn that a needle let go of still coming down? */
  get settling() { return this.letGo.below.left > 0 || this.letGo.above.left > 0; }

  /** Bake a finished row, with the row above it. Rows are stored as seen from the side of row 0. */
  addRow(row, index, above) { this.#bake(this.#rowKeys(row, index, above), index); }
  /** One of its stitches has changed: draw it again. */
  setRow(row, index, above) {
    const old = this.rows[index + 1], count = thread(this.#rowKeys(row, index, above), this.buffer);
    if (count <= old.max) { old.update(this.buffer, count); return; }
    const yarn = new Yarn(count + 60, this.materials[index % 2]); // with room to grow
    yarn.update(this.buffer, count);
    this.work.remove(old);
    old.dispose();
    this.rows[index + 1] = yarn;
    this.work.add(yarn);
  }
  #rowKeys(row, index, above) {
    const side = index % 2 ? -1 : 1, [own, into] = [index, index + 1].map((r) => rowHeight(this.parts, r, this.stitches)), feet = this.#feet(index);
    this.lastPurled[index] = !!row.at(-1).purl;
    return finishedRow(interlock(row, above), this.lastPurled[index - 1], 1, own, into).map(([x, y, z, d, f]) => [x * side, y + feet, z * side, d * side, f]);
  }

  /** How far row `r` is above the first one. */
  #feet(r) { return heightOf(this.parts, r, this.stitches); }

  /** The strand under the first loops. While casting on, it goes no further than the last of them. */
  #castOnEdge(loops = this.stitches) {
    if (!this.rows.length) this.#bake(this.long ? longEdge(this.stitches, rowHeight(this.parts, 1, this.stitches)) : castOnEdge(this.stitches), 0);
    else if (loops !== this.edge && !this.long) this.rows[0].update(this.buffer, thread(castOnEdge(this.stitches, loops), this.buffer));
    this.edge = loops;
  }

  #bake(keys, index) {
    const count = thread(keys, this.buffer);
    const yarn = new Yarn(count, this.materials[index % 2]);
    yarn.update(this.buffer, count);
    this.rows.push(yarn);
    this.work.add(yarn);
    return count;
  }

  /** `centre`: where on the screen the stitch sits, 0 = top, 1 = bottom. `top`: so far down, something covers it. */
  resize(width, height, centre, top = 0) {
    this.renderer.setSize(width, height, false);
    setDots(4.5 * this.renderer.getPixelRatio());
    this.size = { width, height };
    this.centre = centre;
    this.top = top;
  }

  /**
   * @param state { phase, row, done, below, above } what has been knitted, and while binding off
   *              `over` 0..1 = the older loop passes over the newer one, `ending` 0..1 = the yarn is cut.
   *              `wrong`, `extra`, `slip`, `hook`, `purl`, `front`, `how`, `coming`: see picture().
   *              `fresh` 0..1: how far the yarn has taken the colour of a new row after casting on.
   * @param u     0..4 through the current stitch
   * @param turn  { t: 0..1 while turning, neutral: 0..1 }
   * @param pull  0..1 while the yarn is pulled tight
   * @param dt    seconds since the last picture, in which so much of a movement was made (`step`)
   */
  draw(state, u, turn, pull = 0, dt = 0, step = 0) {
    const { phase, done, over, ending = 0 } = state, long = phase === 'cast' && this.long, cast = phase === 'cast' && !long, binding = phase !== 'cast' && phase !== 'knit';
    const spin = smooth(0.1, 0.92, turn.t);
    const angle = Math.PI * spin;
    setRow(this.parts, state.row, this.stitches);
    const p = picture(cast ? { cast: true, stitches: done, done: 0, below: state.above.slice(0, done), above: [] } : long ? { long, stitches: this.stitches, done, above: state.above } : {
      stitches: this.stitches, done, below: state.below, above: state.above, over, ending,
      wrong: state.wrong, extra: state.extra, slip: state.slip, hook: state.hook,
      purl: state.purl, front: state.front, how: state.how, coming: state.coming, corner: this.lastPurled[state.row - 2],
      bound: binding ? Math.max(0, done - (over === undefined ? 1 : 2)) : undefined,
    }, u, { neutral: turn.neutral, angle }, pull);

    this.pivot.rotation.y = angle + Math.PI * this.flip;
    (cast ? this.work : this.scene).add(this.free);
    placeNeedle(this.holding, p.needles.right, this.needle * smooth(0.08, 0.5, ending), this.needle);
    placeHook(this.hook, p.hook);
    for (const [name, mesh] of Object.entries(this.fingers)) { mesh.visible = !!p.fingers?.there || (name === 'thumb' && !!p.fingers && p.fingers.thumb.tip[0] > -3); if (mesh.visible) placeNeedle(mesh, p.fingers[name], 0, 1); }
    if (turn.t > 0.55) placeNeedle(this.free, needles(0, 1).right, -9 * (1 - smooth(0.55, 1, turn.t)), this.needle);
    else if (long) this.free.visible = false;
    else placeNeedle(this.free, p.needles.left, 11 * smooth(0, 0.45, turn.t) + this.needle * smooth(0, 0.3, ending), this.needle);

    const mine = this.dyed[state.row % 2], other = this.dyed[(state.row + 1) % 2];
    const making = cast ? smooth(0.1, 0.7, u) * (1 - smooth(3.4, 3.95, u)) : long ? (done === this.stitches ? 0 : 1) * (done === this.stitches - 1 ? 1 - smooth(3.4, 3.95, u) : 1) : 0;
    const [rest, next] = [(state.row + 1) % 2, state.row % 2].map((i) => this.quiet[phase === 'cast' ? 0 : i]);
    dye(this.dyes.below, phase === 'cast' ? this.dyed[0] : other, rest);
    const above = phase === 'cast' ? new THREE.Color().lerpColors(this.dyed[0], this.casting, making) : new THREE.Color().lerpColors(other, mine, state.fresh ?? 1);
    dye(this.dyes.above, above, long ? new THREE.Color().lerpColors(next, this.made, making) : next);
    setMeeting(this.fibre, long ? p.seam : null, this.dyed[0], above);
    setCalm(1 - this.pull);

    const both = ending > 0.05 ? [] : [long ? p.fingers.thumb : p.needles.left, p.needles.right];
    for (const row of ['below', 'above']) {
      const count = thread(p[row], this.buffer, turn.t ? [] : both, p.parting[row]);
      this.letGo[row].ease(this.buffer, count, p[row].length, dt, step);
      this[row].update(this.finer, refine(this.buffer, count, this.finer));
    }

    // While casting on, the middle of the piece is not known to the loops yet: count from the first one.
    const moved = cast && u > 3 ? p.shift : 0, loops = done - moved;
    const centre = cast ? 1 - loops + (this.stitches - 1) / 2 : p.centre;
    this.#castOnEdge(cast ? done + smooth(3.6, 3.95, u) : this.stitches); // it reaches a new loop when that has come down
    fabric.uLeft.value.fromArray(p.hang.left);
    fabric.uRight.value.fromArray(p.hang.right);
    fabric.uPlace.value.set(long || state.row % 2 === 0 ? 1 : -1, centre, p.low - this.#feet(state.row - 1));
    fabric.uLevel.value.set(long || (!cast && done === this.stitches) ? 1 : 0, turn.neutral, ROW);

    this.#aim(centre, cast ? p.needles.left : p.needles.right, state.row, ending);
    if (long) this.rows[0].visible = false; // it is still being made
    this.renderer.render(this.scene, this.camera);
    // Only now: a yarn that was put away shares its drawing programs with the new one, and making those is slow.
    if (this.worn?.length) this.worn.splice(0).forEach(dropMaterials);
  }

  /** A small square picture of the whole piece. Only right after draw(). */
  photo(size, background) {
    const c = document.createElement('canvas'), { canvas } = { canvas: this.renderer.domElement };
    c.width = c.height = size;
    const g = c.getContext('2d'), side = Math.min(canvas.width, canvas.height);
    g.fillStyle = background;
    g.fillRect(0, 0, size, size);
    g.drawImage(canvas, (canvas.width - side) / 2, Math.max(0, Math.min(canvas.height - side, canvas.height * this.centre - side / 2)), side, side, 0, 0, size, size);
    return c.toDataURL('image/jpeg', 0.82);
  }

  /** Where a point near the current stitch is on the screen, in pixels from the canvas corner. */
  project([x, y, z]) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return [(v.x + 1) / 2 * this.size.width, (1 - v.y) / 2 * this.size.height];
  }

  /** The other way round, for the close-up when it does not look lower: how high is what we see at this line of the screen? */
  heightAt(line) {
    const { width, height } = this.size;
    return CLOSE[1] - (line / height - this.centre) * closeFit(CLOSE[2], width / height);
  }

  #aim(centre, needle, rows, finished) {
    const { width, height } = this.size;
    const aspect = width / height, far = this.pull;
    const close = CLOSE.map((v, i) => lerp(lerp(v, CLOSE_BIND[i], this.binding), CLOSE_LONG[i], this.slinging));
    const slope = needle.dir[1] / needle.dir[0];
    // The camera tilts to hold the needle level, so let the fabric hang straight down from it.
    const lean = slope * far, base = needle.tip[1] - slope * needle.tip[0];
    this.work.matrix.set(
      1 + lean * slope, -lean, 0, lean * base - 0.5,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1);
    this.work.matrixWorldNeedsUpdate = true;

    // Close: the stitch being made. Far: the whole piece, held level, with a little air above it and above the hill.
    // On the needle that is from the loops to the cast-on edge, or as much of it as you can still see well. A finished piece is shown whole.
    const tall = Math.min(this.#feet(rows), 107), length = lerp(Math.min(tall + 2.5, 13), tall + 1, finished), down = length / 2 - lerp(0.66, -0.84, finished);
    const free = 2 * Math.min(1 - this.centre, this.centre - this.top);
    const fit = lerp(closeFit(close[2], aspect), Math.max((this.stitches + 3) / aspect, (length + Math.max(1.2, 0.17 * length)) / free), far);
    const middle = needle.tip[1] + (centre - needle.tip[0]) * slope - down;
    const over = Math.cos(Math.PI * this.flip); // 1 = as it was knitted, -1 = turned over, about x = 0.5
    const x = 0.5 + (lerp(close[0], centre + 0.35 + slope * down, far) - 0.5) * over, y = lerp(close[1] - this.lower, middle, far);
    const distance = fit / 2 / Math.tan((this.camera.fov * Math.PI) / 360);
    this.camera.aspect = aspect;
    this.camera.up.set(-slope * far * over, 1, 0).normalize();
    const yaw = 0.05 + this.view.yaw, pitch = 0.13 + this.view.pitch;
    this.camera.position.set(
      x + distance * Math.sin(yaw) * Math.cos(pitch), y + distance * Math.sin(pitch), distance * Math.cos(yaw) * Math.cos(pitch));
    this.camera.lookAt(x, y, 0);
    this.camera.setViewOffset(width, height, 0, (0.5 - this.centre) * height, width, height);

    this.key.target.position.set(x, y, 0);
    this.key.position.set(x - 4, y + 7, 8);
    this.key.target.updateMatrixWorld();
    const reach = lerp(4.6, Math.max(10, this.stitches / 2 + 3, length / 2 + 2), far), cam = this.key.shadow.camera;
    if (cam.right !== reach) {
      Object.assign(cam, { left: -reach, right: reach, top: reach, bottom: -reach });
      cam.updateProjectionMatrix();
    }
    // Rows far below the screen cost nothing. rows[0] is the cast-on edge.
    const visible = Math.ceil((fit * 0.75 + this.lower) / Math.min(...this.parts.map(([, name]) => high(name)))) + 2;
    this.rows.forEach((row, i) => { row.visible = this.rows.length - Math.max(1, i) < visible; row.outline.visible = far < 0.99; });
  }
}
