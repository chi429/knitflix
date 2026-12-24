// Makes yarns.webp, the strands on the buttons for choosing a yarn: one under the other, in the order of FIBRES.
// Make it again when fibres.js changes. On the development server, open /play/ and run in the console:
//   (await import('/play/tools/yarn-pictures.js')).download()
import * as THREE from 'three';
import { Yarn, yarnMaterials, dye, setCalm } from '../src/yarn.js';
import { FIBRES } from '../src/stitches.js';
import { STRIDE } from '../src/paths.js';

const WIDTH = 78 * 3, HEIGHT = 34 * 3, WIDE = 2.6; // pixels of one picture, and how many stitch widths it shows

export function draw() {
  const sheet = document.createElement('canvas');
  Object.assign(sheet, { width: WIDTH, height: HEIGHT * FIBRES.length });
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(WIDTH * 2, HEIGHT * 2, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const high = (WIDE * HEIGHT) / WIDTH, camera = new THREE.OrthographicCamera(-WIDE / 2, WIDE / 2, high / 2, -high / 2, 0.1, 20);
  camera.position.z = 10;
  const n = 90, line = new Float32Array(n * STRIDE);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * (WIDE + 1); line.set([x, 0.16 * Math.sin(x * 2.4), 0, 0.3, 1], i * STRIDE); }
  FIBRES.forEach((fibre, i) => {
    const scene = new THREE.Scene(), light = new THREE.DirectionalLight('#fff0dc', 2.9), { working } = yarnMaterials('#c9563a', fibre);
    light.position.set(-4, 7, 8);
    dye(working, new THREE.Color('#c9563a'));
    const yarn = new Yarn(n, { ...working, edge: null, hidden: null }, 12);
    yarn.update(line, n);
    scene.add(new THREE.HemisphereLight('#fff9f0', '#c9a08a', 1.7), light, yarn);
    setCalm(0);
    renderer.render(scene, camera);
    const g = sheet.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(renderer.domElement, 0, i * HEIGHT, WIDTH, HEIGHT);
  });
  renderer.dispose();
  return new Promise((done) => sheet.toBlob(done, 'image/webp', 0.86));
}

export async function download() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await draw());
  a.download = 'yarns.webp';
  a.click();
}
