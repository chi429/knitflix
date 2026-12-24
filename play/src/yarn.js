// Turns a line of samples into woollen yarn: three twisted plies plus loose fibres.
import * as THREE from 'three';
import { BEND, STRIDE, strength } from './paths.js';

const PLIES = 3;
const PLY_OFFSET = 0.09, PLY_RADIUS = 0.108;
const TWIST = (2 * Math.PI) / 1.15;             // one full twist every 1.15 stitch widths
const HAIRS = 3;                                // loose fibres per sample

/** Uniforms shared by all the finished rows: they hang from the needles together. */
export const fabric = {
  uLeft: { value: new THREE.Vector4() },
  uRight: { value: new THREE.Vector4() },
  uPlace: { value: new THREE.Vector3(1, 0, 0) },  // side facing us, middle x, y of row 0
  uLevel: { value: new THREE.Vector3() },         // and the height of a row
};

/** 1 = everything but the stitch being made is paler, 0 = the whole piece in full colour. */
const calm = { value: 1 };
export const setCalm = (v) => { calm.value = v; };

/** What the paler yarn fades into, and how yarn behind a needle shows through it: lighter on dark wood, darker on pale wood. */
const LOOKS = { day: { pale: '#f3e2c8', fade: 1, through: [0.12, 1] }, night: { pale: '#41281f', fade: 1.5, through: [0, 0.55] } };
const pale = { value: new THREE.Color(LOOKS.day.pale) }, fade = { value: 1 };
let through = LOOKS.day.through;
export function setLook(look) {
  pale.value.set(LOOKS[look].pale);
  fade.value = LOOKS[look].fade;
  through = LOOKS[look].through;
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

function fibreTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#d6d6d6';
  g.fillRect(0, 0, c.width, c.height);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) {
    const x = rnd() * c.width, y = rnd() * c.height, len = 60 + rnd() * 170, lift = (rnd() - 0.35) * 34;
    const v = Math.round(rnd() < 0.5 ? 120 + rnd() * 60 : 225 + rnd() * 30);
    g.strokeStyle = `rgba(${v},${v},${v},${0.25 + rnd() * 0.4})`;
    g.lineWidth = 0.6 + rnd() * 1.5;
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

/** Dye yarn that is being worked with. `colour` is a THREE.Color. */
export function dye({ wool, fuzz, edge, hidden }, colour) {
  wool.color.copy(colour);
  fuzz.color.copy(colour).lerp(WHITE, 0.45);
  edge.color.copy(colour).multiplyScalar(0.2);
  hidden.color.copy(colour).lerp(WHITE, through[0]).multiplyScalar(through[1]);
}
const WHITE = new THREE.Color('#ffffff');

let fibres, shadow;
export function yarnMaterials(colour) {
  fibres ??= fibreTexture();
  const wool = (hung) => {
    const m = new THREE.MeshStandardMaterial({
      color: colour, map: fibres, bumpMap: fibres, bumpScale: 1.6, roughness: 0.95, metalness: 0, vertexColors: true,
    });
    m.onBeforeCompile = (shader) => {
      if (hung) hangShader(shader);
      shader.uniforms.uCalm = calm;
      Object.assign(shader.uniforms, { uPale: pale, uFade: fade });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 shade; varying vec3 vShade;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>\nvShade = vec3(shade.x, shade.y${hung ? ' * uPlace.x' : ''}, shade.z);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vShade; uniform float uCalm, uFade; uniform vec3 uPale;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float crevice = smoothstep(0.0, 0.75, vShade.x);
          float front = smoothstep(-0.30, 0.16, vShade.y);
          diffuseColor.rgb *= mix(vec3(0.50, 0.33, 0.30), vec3(1.0), crevice * mix(mix(0.5, 0.86, clamp(vShade.z, 0.0, 1.0)), 1.0, front));`)
        .replace('#include <opaque_fragment>', `
          float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.2);
          outgoingLight += diffuseColor.rgb * rim * 0.42; // light caught in the fuzz
          float calm = uCalm * (1.0 - clamp(vShade.z, 0.0, 1.0));
          outgoingLight = mix(outgoingLight, uPale, calm * uFade * ${hung ? '0.5' : '0.34'});
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `wool-${hung}`;
    return m;
  };
  const fuzz = (hung) => {
    const m = new THREE.LineBasicMaterial({ color: new THREE.Color(colour).lerp(new THREE.Color('#ffffff'), 0.45), vertexColors: true, transparent: true, depthWrite: false });
    if (hung) m.onBeforeCompile = hangShader;
    m.customProgramCacheKey = () => `fuzz-${hung}`;
    return m;
  };
  if (!shadow) {
    shadow = new THREE.MeshDepthMaterial();
    shadow.onBeforeCompile = hangShader;
    shadow.customProgramCacheKey = () => 'hung-shadow';
  }
  return {
    working: { wool: wool(false), fuzz: fuzz(false), edge: edge(colour), hidden: hidden(colour) },
    finished: { wool: wool(true), fuzz: fuzz(true), shadow },
  };
}

const active = (shader, body) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 shade; varying float vActive;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvActive = clamp(shade.z, 0.0, 1.0);\n${body}`);
};

/** A thin shadow round the stitch being made, so you can see which strand lies on top. */
function edge(colour) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(0.2), side: THREE.BackSide });
  m.onBeforeCompile = (shader) => active(shader, 'transformed += normal * mix(0.004, 0.015, vActive);');
  m.customProgramCacheKey = () => 'edge';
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

export class Yarn extends THREE.Group {
  constructor(max, { wool, fuzz, shadow, edge, hidden }, sides = 6) {
    super();
    const SIDES = this.sides = sides, RING = SIDES + 1; // one extra vertex closes the texture seam
    this.circle = Array.from({ length: RING }, (_, k) => [Math.cos((k / SIDES) * 2 * Math.PI), Math.sin((k / SIDES) * 2 * Math.PI)]);
    this.renderOrder = 1; // after the needles
    this.max = max;
    const verts = max * PLIES * RING;
    const attr = (size, count = verts) => new THREE.BufferAttribute(new Float32Array(count * size), size);
    const g = this.surface = new THREE.BufferGeometry();
    g.setAttribute('position', attr(3));
    g.setAttribute('normal', attr(3));
    g.setAttribute('uv', attr(2));
    g.setAttribute('shade', attr(3));
    const tint = attr(3);
    const index = new Uint32Array((max - 1) * PLIES * SIDES * 6);
    for (let i = 0, v = 0; i < max; i++) for (let p = 0; p < PLIES; p++) for (let k = 0; k < RING; k++, v++) {
      const t = [1, 0.93, 1.06][p];
      tint.setXYZ(v, t, t * (p === 1 ? 0.97 : 1), t);
    }
    for (let i = 0, n = 0; i < max - 1; i++) for (let p = 0; p < PLIES; p++) for (let k = 0; k < SIDES; k++) {
      const a = (i * PLIES + p) * RING + k, b = a + PLIES * RING;
      index.set([a, a + 1, b, b, a + 1, b + 1], n);
      n += 6;
    }
    g.setAttribute('color', tint);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.Mesh(g, wool);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    if (shadow) mesh.customDepthMaterial = shadow;
    mesh.renderOrder = 2;
    const extra = [hidden, edge].map((material, i) => {
      if (!material) return null;
      const m = new THREE.Mesh(g, material);
      m.renderOrder = i;
      m.frustumCulled = false;
      return m;
    }).filter(Boolean);
    this.parts = { mesh, extra };

    const h = this.hair = new THREE.BufferGeometry();
    const ends = max * HAIRS * 4;
    h.setAttribute('position', attr(3, ends));
    const fade = attr(4, ends);
    for (let i = 0; i < ends; i++) fade.setXYZW(i, 1, 1, 1, [0.5, 0.32, 0.32, 0][i % 4]);
    h.setAttribute('color', fade);
    const lines = new THREE.LineSegments(h, fuzz);
    lines.frustumCulled = false;
    this.add(...extra, mesh, lines);
    this.parts.lines = lines;
  }

  /** Leave out the first samples. */
  startAt(sample) {
    const n = this.count, a = Math.max(0, Math.min(n - 1, sample));
    this.surface.setDrawRange(a * PLIES * this.sides * 6, Math.max(0, n - 1 - a) * PLIES * this.sides * 6);
    this.hair.setDrawRange(a * HAIRS * 4, (n - a) * HAIRS * 4);
  }

  /** samples: x, y, z, depth, focus for each point, along the yarn. */
  update(samples, count) {
    const n = Math.min(count, this.max), SIDES = this.sides, RING = SIDES + 1, circle = this.circle;
    const { position, normal, uv, shade } = this.surface.attributes;
    const [P, N, U, S, H] = [position.array, normal.array, uv.array, shade.array, this.hair.attributes.position.array];
    let nx = 0, ny = 0, nz = 1, arc = 0, v = 0, h = 0;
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
      const offset = PLY_OFFSET * end, radius = PLY_RADIUS * end;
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
      for (let k = 0; k < HAIRS; k++) {
        const id = i * HAIRS + k, r = hash(id), r2 = hash(id + 0.5);
        const f = r * 2 * Math.PI, cf = Math.cos(f), sf = Math.sin(f);
        const dx = cf * nx + sf * bx, dy = cf * ny + sf * by, dz = cf * nz + sf * bz;
        const long = 0.05 + 0.13 * r2 * r2, lean = (hash(id + 0.25) - 0.4) * 0.3, side = (r2 - 0.5) * 0.14;
        const base = 0.175, mid = base + long * 0.75, top = base + long;
        const put = (away, t, q) => {
          H[h++] = x + dx * away + tx * t + (sf * nx - cf * bx) * q;
          H[h++] = y + dy * away + ty * t + (sf * ny - cf * by) * q;
          H[h++] = z + dz * away + tz * t + (sf * nz - cf * bz) * q;
        };
        put(base, 0, 0); put(mid, lean * 0.4, side * 0.4); put(mid, lean * 0.4, side * 0.4); put(top, lean, side);
      }
    }
    for (const a of [position, normal, uv, shade, this.hair.attributes.position]) a.needsUpdate = true;
    this.count = n;
    this.startAt(0);
  }

  dispose() { this.surface.dispose(); this.hair.dispose(); }
}
