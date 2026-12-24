// Shows a stitch in every colour of the basket, by day and by night, to judge by eye if front and back can be told apart.
// On the development server, open /play/ and run in the console, with the window as narrow as a phone: (await import('/play/tools/colour-sheet.js')).show()
import { BASKET } from '../src/colour.js';

export function show(colours = BASKET.map((main) => ({ main })), stop = 5, make = () => window.__knit.make(12, 5, 'knit', 'diamond')) {
  const { scene, show: put, tick } = window.__knit, { LOOK } = window, was = LOOK.get(), columns = Math.min(8, colours.length), W = 190, H = 190;
  const sheet = document.createElement('canvas'), rows = Math.ceil(colours.length / columns);
  Object.assign(sheet, { width: columns * W, height: rows * 2 * H, id: 'sheet' });
  sheet.style.cssText = 'position:fixed;inset:0;z-index:99;width:100%;height:auto;background:#fff';
  const g = sheet.getContext('2d');
  ['day', 'night'].forEach((look, l) => {
    LOOK.set(look);
    colours.forEach((c, i) => {
      const k = make();
      for (let n = 0; n < stop; n++) k.advance(1.001);
      k.advance(0.6);
      k.colours = c;
      put(k);
      tick(50, 30);
      const { domElement: canvas } = scene.renderer, side = Math.min(canvas.width, canvas.height * 0.8), x = (canvas.width - side) / 2, y = Math.max(0, Math.min(canvas.height - side, canvas.height * scene.centre - side * 0.42));
      const at = [(i % columns) * W, (Math.floor(i / columns) * 2 + l) * H];
      g.fillStyle = look === 'day' ? '#FAF5EA' : '#3A221B';
      g.fillRect(...at, W, H);
      g.drawImage(canvas, x, y, side, side, ...at, W, H);
    });
  });
  LOOK.set(was);
  document.getElementById('sheet')?.remove();
  document.body.append(sheet);
  return sheet;
}
