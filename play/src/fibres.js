// The 8 fibres of the app's Wiki, as a knitter tells them apart: how many plies and how tightly they are twisted,
// how even the thread is, how it shines, and the hairs that stand off it. The colours are the same for all of them,
// so it is the yarn itself that looks different. Only numbers in here; yarn.js draws them.
//
//   plies, offset, radius   threads twisted together, how far from the middle they lie, and how thick they are
//   twist                   stitch widths for one full turn: small = tightly twisted
//   slub                    0..1, thick and thin places
//   plyTint                 how light each ply is
//   grain                   the fibres on the surface: { count, contrast, lift: how much they slant, width }
//   rough, rim, crevice     matt or shiny; light caught at the edge; how dark it is between the plies
//   tint                    [colour, how much of it]: what the fibre does to the dye
//   hair                    { count, long: [shortest, extra], lean: along the yarn, curl, alpha, pale }
//   halo                    a cloud of finer hairs round the thread: { radius, alpha, soft: how it thins out at the edge, pale }, or none

const HAIR = { count: 3, long: [0.05, 0.13], lean: 0.3, curl: 0.14, alpha: 0.5, pale: 0.45 };
const GRAIN = { count: 900, contrast: 1, lift: 34, width: 1 };

export const YARNS = {
  // Round, springy, a little fuzz.
  merino: { plies: 3, offset: 0.09, radius: 0.108, twist: 1.15, slub: 0, plyTint: [1, 0.93, 1.06], grain: GRAIN, rough: 0.95, bump: 1.6, rim: 0.42, crevice: 1, tint: ['#ffffff', 0], hair: HAIR, halo: null },
  // Two soft plies that melt into each other under a short, even down.
  cashmere: { plies: 2, offset: 0.074, radius: 0.118, twist: 1.7, slub: 0.05, plyTint: [1, 0.98], grain: { count: 700, contrast: 0.45, lift: 60, width: 1.6 }, rough: 1, bump: 0.7, rim: 0.7, crevice: 0.55, tint: ['#fff3e6', 0.035],
    hair: { count: 7, long: [0.03, 0.05], lean: 0.1, curl: 0.05, alpha: 0.5, pale: 0.5 }, halo: { radius: 0.25, alpha: 0.5, soft: 1.4, pale: 0.12 } },
  // Four thin plies, tightly twisted, clean and matt: every ply can be counted.
  cotton: { plies: 4, offset: 0.112, radius: 0.08, twist: 0.8, slub: 0, plyTint: [1, 0.97, 1.03, 0.98], grain: { count: 420, contrast: 0.35, lift: 6, width: 0.8 }, rough: 0.78, bump: 0.5, rim: 0.1, crevice: 1.35, tint: ['#fff8ee', 0.045],
    hair: null, halo: null },
  // Uneven, crisp and a little shiny, with long straight fibres of different shades.
  linen: { plies: 2, offset: 0.062, radius: 0.088, twist: 0.95, slub: 0.42, plyTint: [1.1, 0.8], grain: { count: 760, contrast: 1.5, lift: 3, width: 0.9 }, rough: 0.5, bump: 1.2, rim: 0.08, crevice: 1.2, tint: ['#c8b27e', 0.24],
    hair: { count: 1, long: [0.02, 0.16], lean: 0.5, curl: 0.02, alpha: 0.6, pale: 0.35 }, halo: null },
  // Long silky hairs that lie along a loosely twisted thread.
  alpaca: { plies: 2, offset: 0.07, radius: 0.118, twist: 2.8, slub: 0.12, plyTint: [1.04, 0.8], grain: { count: 1300, contrast: 1.5, lift: 10, width: 0.8 }, rough: 0.42, bump: 1.3, rim: 0.4, crevice: 0.8, tint: ['#5a2a1a', 0.13],
    hair: { count: 9, long: [0.05, 0.22], lean: 1.5, curl: 0.25, alpha: 0.65, pale: 0.4 }, halo: null },
  // A very thin core in a wide, shiny cloud.
  mohair: { plies: 2, offset: 0.04, radius: 0.062, twist: 0.8, slub: 0.15, plyTint: [1, 0.9], grain: { count: 700, contrast: 0.8, lift: 20, width: 1 }, rough: 0.55, bump: 0.8, rim: 0.5, crevice: 0.8, tint: ['#ffffff', 0],
    hair: { count: 8, long: [0.1, 0.42], lean: 0.5, curl: 0.5, alpha: 0.6, pale: 0.4 }, halo: { radius: 0.36, alpha: 0.55, soft: 1.2, pale: 0.12 } },
  // Plump, perfectly even plies with a slight plastic shine.
  acrylic: { plies: 4, offset: 0.102, radius: 0.1, twist: 1.5, slub: 0, plyTint: [1, 1, 1, 1], grain: { count: 200, contrast: 0.25, lift: 10, width: 1 }, rough: 0.36, bump: 0.25, rim: 0.2, crevice: 0.9, tint: ['#ffffff', 0],
    hair: null, halo: null },
  // Dense, pale fluff: the thread itself is hardly seen.
  angora: { plies: 2, offset: 0.055, radius: 0.09, twist: 1.3, slub: 0.05, plyTint: [1, 0.95], grain: { count: 500, contrast: 0.5, lift: 60, width: 1.4 }, rough: 1, bump: 0.5, rim: 0.8, crevice: 0.5, tint: ['#fff4ea', 0.05],
    hair: { count: 14, long: [0.1, 0.16], lean: 0.12, curl: 0.12, alpha: 0.5, pale: 0.42 }, halo: { radius: 0.34, alpha: 0.95, soft: 0.9, pale: 0.16 } },
};
/** Finished rows are drawn many at a time, and from further away: fewer hairs do. */
export const sparser = (count) => Math.ceil(count * 0.6);
