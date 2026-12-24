// Turns a line of samples into yarn: twisted plies, loose hairs, and a soft cloud round the fluffy ones.
// What each fibre is like is in fibres.js.
import * as THREE from 'three';
import { BEND, STRIDE, strength } from './paths.js';
import { YARNS, sparser } from './fibres.js';

const HAIR_POINTS = 6, HAIR_FADE = [1, 0.7, 0.7, 0.45, 0.45, 0]; // three straight bits, paler towards the end
const HALO_SIDES = 8;

/** Uniforms shared by all the finished rows: they hang from the needles together. */
export const fabric = {
  uLeft: { value: new THREE.Vector4() },
  uRight: { value: new THREE.Vector4() },
  uPlace: { value: new THREE.Vector3(1, 0, 0) },  // side facing us, middle x, y of row 0
  uLevel: { value: new THREE.Vector3() },         // and the height of a row
};

/** 1 = everything but the stitch being made is quieter, 0 = the whole piece in full colour. */
const calm = { value: 1 }, line = { value: 0 };
const LINE = 0.01; // how thick the outline of quiet yarn is; from far away there is none
export const setCalm = (v) => { calm.value = v; line.value = LINE * v; };

/**
 * Quiet yarn goes towards a paler or darker colour of its own (`quiet` in colour.js), in one of two ways. `dye`: it is a paler yarn, and the light falls on it as on any other, so it
 * still looks round. `fade`: the finished picture is mixed with that colour, light and shadow too. That is right at night, when it
 * sinks into the dark; by day it would turn into a ghost that you can see the sky through.
 */
const LOOKS = { day: { dye: 0.35, fade: 0 }, night: { dye: 0, fade: 1.5 } };
const paler = { value: LOOKS.day.dye }, fade = { value: LOOKS.day.fade };
/** How yarn behind a needle shows through it: lighter on dark wood, darker on pale wood. */
const THROUGH = { dark: [0.12, 1], pale: [0, 0.55] };
let through = THROUGH.dark;
export function setLook(look, onDark = look === 'day') {
  paler.value = LOOKS[look].dye;
  fade.value = LOOKS[look].fade;
  through = onDark ? THROUGH.dark : THROUGH.pale;
}

// Same formula as hang() in paths.js.
const HANG = /* glsl */`
  uniform vec4 uLeft, uRight; uniform vec3 uPlace; uniform vec3 uLevel;
  vec3 hang(vec3 p) {
    p = vec3(p.x * uPlace.x + uPlace.y, p.y + uPlace.z, p.z * uPlace.x);
    float w = smoothstep(${BEND[0].toFixed(2)}, ${BEND[1].toFixed(2)}, p.x);
    p.y += mix(uLeft.x + uLeft.y * p.x, uRight.x + uRight.y * p.x, w) - uLevel.z * mix(w, uLevel.x, uLevel.y);
    p.z += mix(uLeft.z + uLeft.w * p.x, uRight.z + uRight.w * p.x, w);
    return p;
  }`;

function hangShader(shader) {
  Object.assign(shader.uniforms, fabric);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${HANG}`)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal.xz *= uPlace.x;')
    .replace('#include <begin_vertex>', 'vec3 transformed = hang(position);');
}

function grainTexture({ count, contrast, lift: slant, width }) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#d6d6d6';
  g.fillRect(0, 0, c.width, c.height);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    const x = rnd() * c.width, y = rnd() * c.height, len = 60 + rnd() * 170, lift = (rnd() - 0.35) * slant;
    const v = Math.round(rnd() < 0.5 ? 120 + rnd() * 60 : 225 + rnd() * 30);
    g.strokeStyle = `rgba(${v},${v},${v},${Math.min(1, (0.25 + rnd() * 0.4) * contrast)})`;
    g.lineWidth = (0.6 + rnd() * 1.5) * width;
    for (const dx of [0, -c.width]) for (const dy of [-c.height, 0, c.height]) {
      g.beginPath();
      g.moveTo(x + dx, y + dy);
      g.quadraticCurveTo(x + dx + len / 2, y + dy + lift + (rnd() - 0.5) * 4, x + dx + len, y + dy + lift);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
/** Fine curled hairs with nothing between them: the cloud round mohair and angora. */
function fluffTexture() {
  const c = document.createElement('canvas'), n = c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, n, n);
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1500; i++) {
    const x = rnd() * n, y = rnd() * n, a = rnd() * 2 * Math.PI, len = 30 + rnd() * 90, bend = (rnd() - 0.5) * 60;
    const ex = Math.cos(a) * len, ey = Math.sin(a) * len, mx = ex / 2 - Math.sin(a) * bend, my = ey / 2 + Math.cos(a) * bend;
    g.strokeStyle = `rgba(255,255,255,${0.15 + rnd() * 0.5})`;
    g.lineWidth = 0.7 + rnd() * 1.1;
    for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
      if (x + dx < -150 || x + dx > n + 150 || y + dy < -150 || y + dy > n + 150) continue;
      g.beginPath();
      g.moveTo(x + dx, y + dy);
      g.quadraticCurveTo(x + dx + mx, y + dy + my, x + dx + ex, y + dy + ey);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
let fluff;
const grains = {}; // one picture for each fibre, made when it is needed
const grainOf = (fibre) => (grains[fibre] ??= grainTexture(YARNS[fibre].grain));

const WHITE = new THREE.Color('#ffffff');
/** The colour that a dye gives on this fibre. */
const onFibre = (fibre, colour) => { const [tint, much] = YARNS[fibre].tint; return new THREE.Color(colour).lerp(new THREE.Color(tint), much); };

/** Dye yarn that is being worked with. `colour` is a THREE.Color, and so is `quiet`: what it goes towards when it rests. */
export function dye({ fibre, wool, fuzz, cloud, edge, hidden, pale }, colour, quiet) {
  if (quiet) pale.value.copy(quiet);
  const { hair, halo } = YARNS[fibre];
  wool.color.copy(onFibre(fibre, colour));
  fuzz?.color.copy(wool.color).lerp(WHITE, hair.pale);
  cloud?.color.copy(wool.color).lerp(WHITE, halo.pale);
  edge?.color.copy(colour).multiplyScalar(0.2);
  hidden?.color.copy(colour).lerp(WHITE, through[0]).multiplyScalar(through[1]);
}

// The two ends of one yarn, each in a colour of its own: from one into the other little by little, or it looks as if they were cut there.
const MEET = { uMeet: { value: new THREE.Vector4() }, uMeetDye: { value: new THREE.Color() } };
/** Where, and which two colours. Without a place they do not meet. */
export function setMeeting(fibre, at, a, b) {
  MEET.uMeet.value.set(...(at ?? [0, 0, 0]), at ? 1 : 0);
  if (at) MEET.uMeetDye.value.copy(onFibre(fibre, a)).lerp(onFibre(fibre, b), 0.5);
}
/** Only the yarn that is being worked with: its points are where they are drawn. */
function meeting(shader, pale = 0) {
  Object.assign(shader.uniforms, MEET, { uMeetPale: { value: pale } });
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform vec4 uMeet; varying float vMeet;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMeet = uMeet.w * (1.0 - smoothstep(0.0, 0.8, distance(position, uMeet.xyz)));');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vMeet; uniform vec3 uMeetDye; uniform float uMeetPale;')
    .replace('#include <map_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, mix(uMeetDye, vec3(1.0), uMeetPale), vMeet);\n#include <map_fragment>');
}

let shadow;
/** Everything one colour of yarn needs: `working` while it is on the needles, `finished` for the rows below. */
export function yarnMaterials(colour, fibre) {
  const look = YARNS[fibre], grain = grainOf(fibre), pales = [0, 1].map(() => ({ value: new THREE.Color('#f3e2c8') })); // of the yarn on the needles, and of the rows below
  const wool = (hung) => {
    const m = new THREE.MeshStandardMaterial({
      map: grain, bumpMap: grain, bumpScale: look.bump, roughness: look.rough, metalness: 0, vertexColors: true,
    });
    m.onBeforeCompile = (shader) => {
      if (hung) hangShader(shader); else meeting(shader);
      Object.assign(shader.uniforms, { uCalm: calm, uPale: pales[+hung], uDye: paler, uFade: fade, uRim: { value: look.rim }, uCrevice: { value: look.crevice } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 shade; varying vec3 vShade;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>\nvShade = vec3(shade.x, shade.y${hung ? ' * uPlace.x' : ''}, shade.z);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vShade; uniform float uCalm, uDye, uFade, uRim, uCrevice; uniform vec3 uPale;')
        .replace('#include <map_fragment>', `float calm = uCalm * (1.0 - clamp(vShade.z, 0.0, 1.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, uPale, calm * uDye);
          #include <map_fragment>`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float crevice = 1.0 - (1.0 - smoothstep(0.0, 0.75, vShade.x)) * uCrevice;
          float front = smoothstep(-0.30, 0.16, vShade.y);
          diffuseColor.rgb *= max(vec3(0.0), mix(vec3(0.50, 0.33, 0.30), vec3(1.0), crevice * mix(mix(0.5, 0.86, clamp(vShade.z, 0.0, 1.0)), 1.0, front)));`)
        .replace('#include <opaque_fragment>', `
          float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.2);
          outgoingLight += diffuseColor.rgb * rim * uRim; // light caught in the fuzz
          outgoingLight = mix(outgoingLight, uPale, calm * uFade * ${hung ? '0.5' : '0.34'});
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `wool-${hung}`;
    return m;
  };
  const fuzz = (hung) => {
    if (!look.hair) return null;
    const m = new THREE.LineBasicMaterial({ transparent: true, depthWrite: false, opacity: look.hair.alpha });
    m.onBeforeCompile = (shader) => {
      if (hung) hangShader(shader);
      Object.assign(shader.uniforms, { uCalm: calm, uPale: pales[+hung], uDye: paler, uFade: fade });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 wisp; varying vec4 vWisp;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWisp = wisp;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vWisp; uniform float uCalm, uDye, uFade; uniform vec3 uPale;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float calm = uCalm * (1.0 - vWisp.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, uPale, calm * max(uDye, uFade * ${hung ? '0.5' : '0.34'}));
          diffuseColor.a *= vWisp.x;`);
    };
    m.customProgramCacheKey = () => `fuzz-${hung}`;
    return m;
  };
  /** Thickest in the middle of the thread, and gone at the edge: no outline, just softness. */
  const cloud = (hung) => {
    if (!look.halo) return null;
    fluff ??= fluffTexture();
    const m = new THREE.MeshLambertMaterial({ map: fluff, transparent: true, depthWrite: false, opacity: look.halo.alpha });
    m.onBeforeCompile = (shader) => {
      if (hung) hangShader(shader); else meeting(shader, look.halo.pale);
      Object.assign(shader.uniforms, { uCalm: calm, uPale: pales[+hung], uDye: paler, uFade: fade, uSoft: { value: look.halo.soft } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow; varying vec3 vN, vV;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvGlow = glow; vN = transformedNormal; vV = -mvPosition.xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGlow; varying vec3 vN, vV; uniform float uCalm, uDye, uFade, uSoft; uniform vec3 uPale;')
        .replace('#include <map_fragment>', `diffuseColor.rgb = mix(diffuseColor.rgb, uPale, uCalm * (1.0 - vGlow) * uDye);
          float wisps = texture2D(map, vMapUv).r + 0.6 * texture2D(map, vMapUv * 0.61 + 0.37).r;`)
        .replace('#include <opaque_fragment>', `
          float facing = saturate(dot(normalize(vN), normalize(vV)));
          diffuseColor.a *= pow(facing, uSoft) * min(1.2, 0.14 + wisps * 1.3) * mix(1.0, 0.55, vGlow); // thinner where you work
          outgoingLight = mix(outgoingLight, uPale, uCalm * (1.0 - vGlow) * uFade * ${hung ? '0.5' : '0.34'});
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `cloud-${hung}`;
    return m;
  };
  if (!shadow) {
    shadow = new THREE.MeshDepthMaterial();
    shadow.onBeforeCompile = (shader) => hangShader(shader);
    shadow.customProgramCacheKey = () => 'hung-shadow';
  }
  const working = { fibre, pale: pales[0], wool: wool(false), fuzz: fuzz(false), cloud: cloud(false), edge: edge(colour), hidden: hidden(colour) };
  const finished = { fibre, pale: pales[1], wool: wool(true), fuzz: fuzz(true), cloud: cloud(true), edge: edge(colour, true), shadow };
  for (const set of [working, finished]) dye(set, new THREE.Color(colour));
  return { working, finished };
}
export function dropMaterials({ working, finished }) {
  for (const m of [working.wool, working.fuzz, working.cloud, working.edge, working.hidden, finished.wool, finished.fuzz, finished.cloud, finished.edge]) m?.dispose();
}

const active = (shader, body) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 shade; varying float vActive;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvActive = clamp(shade.z, 0.0, 1.0);\n${body}`);
};

/** A thin dark line round the yarn, so you can see which strand lies on top. It is thicker round the stitch being made. */
function edge(colour, hung) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(0.2), side: THREE.BackSide });
  m.onBeforeCompile = (shader) => {
    active(shader, `transformed += normal * mix(uLine, 0.015, vActive);${hung ? '\ntransformed = hang(transformed);' : ''}`);
    shader.uniforms.uLine = line;
    if (hung) Object.assign(shader.uniforms, fabric);
    shader.vertexShader = shader.vertexShader.replace('attribute vec3 shade;', `attribute vec3 shade; uniform float uLine;${hung ? `\n${HANG}` : ''}`);
  };
  m.customProgramCacheKey = () => `edge-${!!hung}`;
  return m;
}

const dots = { value: 8 };
export const setDots = (pixels) => { dots.value = pixels; };

/** The part of the stitch that runs behind a needle, seen through it as dots, like the dotted arrow. Drawn after the needles, before the yarn. */
function hidden(colour) {
  const m = new THREE.MeshBasicMaterial({
    color: new THREE.Color(colour).multiplyScalar(0.6), depthFunc: THREE.GreaterDepth, depthWrite: false,
    // each pixel once, however many plies lie behind it
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  m.onBeforeCompile = (shader) => {
    active(shader, '');
    shader.uniforms.uDot = dots;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vActive; uniform float uDot;')
      .replace('#include <opaque_fragment>', 'if (vActive < 0.35) discard;\nvec2 cell = fract(mat2(0.707, -0.707, 0.707, 0.707) * gl_FragCoord.xy / uDot) - 0.5;\ndiffuseColor.a = 0.16 + 0.6 * (1.0 - smoothstep(0.2, 0.32, length(cell)));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'hidden';
  return m;
}

const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/** Smooth noise along the thread, 0..1. */
const wander = (x, seed) => { const i = Math.floor(x), t = x - i, w = t * t * (3 - 2 * t); return hash(i + seed) * (1 - w) + hash(i + 1 + seed) * w; };

export class Yarn extends THREE.Group {
  constructor(max, { fibre, wool, fuzz, cloud, shadow, edge, hidden }, sides = YARNS[fibre].plies > 3 ? 5 : 6) {
    super();
    const look = this.look = YARNS[fibre], { plies: PLIES } = look;
    const SIDES = this.sides = sides, RING = SIDES + 1; // one extra vertex closes the texture seam
    const ringOf = (n) => Array.from({ length: n + 1 }, (_, k) => [Math.cos((k / n) * 2 * Math.PI), Math.sin((k / n) * 2 * Math.PI)]);
    this.circle = ringOf(SIDES);
    this.hairs = look.hair ? (shadow ? sparser(look.hair.count) : look.hair.count) : 0;
    this.renderOrder = 1; // after the needles
    this.max = max;
    const attr = (size, count) => new THREE.BufferAttribute(new Float32Array(count * size), size);
    /** An empty tube for `threads` side by side. */
    const tube = (threads, n) => {
      const g = new THREE.BufferGeometry(), ring = n + 1, count = max * threads * ring;
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(name, attr(size, count));
      const index = new Uint32Array((max - 1) * threads * n * 6);
      for (let i = 0, at = 0; i < max - 1; i++) for (let p = 0; p < threads; p++) for (let k = 0; k < n; k++) {
        const a = (i * threads + p) * ring + k, b = a + threads * ring;
        index.set([a, a + 1, b, b, a + 1, b + 1], at);
        at += 6;
      }
      g.setIndex(new THREE.BufferAttribute(index, 1));
      return g;
    };
    const verts = max * PLIES * RING, g = this.surface = tube(PLIES, SIDES), tint = attr(3, verts);
    g.setAttribute('shade', attr(3, verts));
    for (let i = 0, v = 0; i < max; i++) for (let p = 0; p < PLIES; p++) for (let k = 0; k < RING; k++, v++) {
      const t = look.plyTint[p];
      tint.setXYZ(v, t, t * (p === 1 ? 0.97 : 1), t);
    }
    g.setAttribute('color', tint);
    const mesh = new THREE.Mesh(g, wool);
    mesh.castShadow = mesh.receiveShadow = true;
    if (shadow) mesh.customDepthMaterial = shadow;
    mesh.renderOrder = 2;
    const [behind, outline] = [hidden, edge].map((material, i) => {
      if (!material) return null;
      const m = new THREE.Mesh(g, material);
      m.renderOrder = i;
      return m;
    });
    this.outline = outline;
    this.add(...[behind, outline].filter(Boolean), mesh);

    if (cloud) {
      const c = this.halo = tube(1, HALO_SIDES);
      c.setAttribute('glow', attr(1, max * (HALO_SIDES + 1)));
      this.haloCircle = ringOf(HALO_SIDES);
      const m = new THREE.Mesh(c, cloud);
      m.renderOrder = 3;
      this.add(m);
    }
    if (this.hairs) {
      const h = this.hair = new THREE.BufferGeometry(), ends = max * this.hairs * HAIR_POINTS;
      h.setAttribute('position', attr(3, ends));
      const wisp = new THREE.BufferAttribute(new Uint8Array(ends * 4), 4, true); // how much is left of it here, and is it being worked with?
      for (let i = 0; i < ends; i++) wisp.array[i * 4] = HAIR_FADE[i % HAIR_POINTS] * 255;
      h.setAttribute('wisp', wisp);
      const lines = new THREE.LineSegments(h, fuzz);
      lines.renderOrder = 4;
      this.add(lines);
    }
    for (const part of this.children) part.frustumCulled = false;
  }

  /** samples: x, y, z, depth, focus for each point, along the yarn. */
  update(samples, count) {
    const n = Math.min(count, this.max), SIDES = this.sides, RING = SIDES + 1, { circle, look, hairs: HAIRS } = this;
    const { plies: PLIES, slub, hair, halo } = look, TWIST = (2 * Math.PI) / look.twist, thick = look.offset + look.radius;
    const { position, normal, uv, shade } = this.surface.attributes;
    const [P, N, U, S] = [position.array, normal.array, uv.array, shade.array];
    const H = this.hair?.attributes.position.array, W = this.hair?.attributes.wisp.array, C = this.halo?.attributes;
    let nx = 0, ny = 0, nz = 1, arc = 0, v = 0, h = 0, cv = 0;
    for (let i = 0; i < n; i++) {
      const o = i * STRIDE, a = Math.max(0, i - 1) * STRIDE, b = Math.min(n - 1, i + 1) * STRIDE;
      const x = samples[o], y = samples[o + 1], z = samples[o + 2], depth = samples[o + 3], focus = strength(samples[o + 4]);
      let tx = samples[b] - samples[a], ty = samples[b + 1] - samples[a + 1], tz = samples[b + 2] - samples[a + 2];
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      if (i) arc += Math.hypot(x - samples[a], y - samples[a + 1], z - samples[a + 2]);
      // Carry the previous frame along, so the twist never flips.
      const d = nx * tx + ny * ty + nz * tz;
      nx -= tx * d; ny -= ty * d; nz -= tz * d;
      let nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-3) { nx = -tz; ny = 0; nz = tx; nl = Math.hypot(nx, nz) || 1; }
      nx /= nl; ny /= nl; nz /= nl;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;

      const end = Math.min(1, 0.15 + Math.min(i, n - 1 - i) * 0.3); // closes the cut ends
      const uneven = slub ? 1 + slub * (1.7 * wander(arc * 1.3, 5) ** 2 + 0.5 * wander(arc * 4, 9) - 0.75) : 1;
      const offset = look.offset * end * uneven, radius = look.radius * end * uneven;
      for (let p = 0; p < PLIES; p++) {
        const turn = (p / PLIES) * 2 * Math.PI + arc * TWIST;
        const c = Math.cos(turn), s = Math.sin(turn);
        const ox = c * nx + s * bx, oy = c * ny + s * by, oz = c * nz + s * bz;    // away from the middle
        const sx = -s * nx + c * bx, sy = -s * ny + c * by, sz = -s * nz + c * bz; // sideways
        for (let k = 0; k < RING; k++, v++) {
          const cf = circle[k][0], sf = circle[k][1];
          const dx = cf * ox + sf * sx, dy = cf * oy + sf * sy, dz = cf * oz + sf * sz;
          P[v * 3] = x + ox * offset + dx * radius;
          P[v * 3 + 1] = y + oy * offset + dy * radius;
          P[v * 3 + 2] = z + oz * offset + dz * radius;
          N[v * 3] = dx; N[v * 3 + 1] = dy; N[v * 3 + 2] = dz;
          U[v * 2] = arc * 0.55 + p * 0.37; U[v * 2 + 1] = k / SIDES;
          S[v * 3] = 0.5 + 0.5 * cf; S[v * 3 + 1] = depth; S[v * 3 + 2] = focus;
        }
      }
      if (halo) for (let k = 0; k <= HALO_SIDES; k++, cv++) {
        const [cf, sf] = this.haloCircle[k], away = halo.radius * end * (0.85 + 0.3 * wander(arc * 3, 3));
        const dx = cf * nx + sf * bx, dy = cf * ny + sf * by, dz = cf * nz + sf * bz;
        C.position.setXYZ(cv, x + dx * away, y + dy * away, z + dz * away);
        C.normal.setXYZ(cv, dx, dy, dz);
        C.uv.setXY(cv, arc * 0.55, k / HALO_SIDES);
        C.glow.setX(cv, Math.max(0, Math.min(1, focus)));
      }
      for (let k = 0; k < HAIRS; k++) {
        const id = i * HAIRS + k, r = hash(id), r2 = hash(id + 0.5), r3 = hash(id + 0.25);
        const f = r * 2 * Math.PI, cf = Math.cos(f), sf = Math.sin(f);
        const dx = cf * nx + sf * bx, dy = cf * ny + sf * by, dz = cf * nz + sf * bz;
        const long = (hair.long[0] + hair.long[1] * r2 * r2) * end, lean = (r3 - 0.4) * hair.lean, side = (r2 - 0.5) * hair.curl, back = (hash(id + 0.75) - 0.5) * hair.curl;
        const base = thick * 0.88 * uneven * end, glow = Math.max(0, Math.min(1, focus)) * 255;
        const put = (away, t, q) => {
          W[(h / 3) * 4 + 1] = glow;
          H[h++] = x + dx * away + tx * t + (sf * nx - cf * bx) * q;
          H[h++] = y + dy * away + ty * t + (sf * ny - cf * by) * q;
          H[h++] = z + dz * away + tz * t + (sf * nz - cf * bz) * q;
        };
        put(base, 0, 0);
        put(base + long * 0.5, lean * 0.25, side * 0.5); put(base + long * 0.5, lean * 0.25, side * 0.5);
        put(base + long * 0.85, lean * 0.6, side * 0.8 + back * 0.4); put(base + long * 0.85, lean * 0.6, side * 0.8 + back * 0.4);
        put(base + long, lean, side + back);
      }
    }
    for (const g of [this.surface, this.halo, this.hair]) for (const name of ['position', 'normal', 'uv', 'shade', 'glow', 'wisp']) { const a = g?.attributes[name]; if (a) a.needsUpdate = true; }
    this.count = n;
    const parts = Math.max(0, n - 1);
    this.surface.setDrawRange(0, parts * PLIES * SIDES * 6);
    this.halo?.setDrawRange(0, parts * HALO_SIDES * 6);
    this.hair?.setDrawRange(0, n * HAIRS * HAIR_POINTS);
  }

  dispose() { for (const g of [this.surface, this.halo, this.hair]) g?.dispose(); }
}
