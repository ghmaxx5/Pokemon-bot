const { createCanvas } = require("@napi-rs/canvas");

/**
 * Gets a freshly downloaded sprite ready to stand in a scene. Runs once per
 * sprite; spriteCache keeps the result.
 *
 *   - Art painted on a solid dark background (the event forms) gets it removed,
 *     otherwise it shows up as a black box over the scene.
 *   - The visible part is measured, because official artwork is a square canvas
 *     with a lot of empty space. Placing the whole square left about a third of
 *     all Pokemon floating above their platform.
 */

const MEASURE_SIZE = 160;   // bounds are found on a small copy; plenty accurate
const MAX_BACKDROP = 48;    // corners brighter than this are not a dark background
const SOLID_MARGIN = 6;     // this close to the background colour: fully removed
const FADE_MARGIN = 20;     // up to this much brighter: faded out

function pixelsOf(img, w, h) {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, ctx, image: ctx.getImageData(0, 0, w, h) };
}

/** Brightness of a solid dark background, or null if the art doesn't have one. */
function darkBackdropLevel({ image }, w, h) {
  const d = image.data;
  let level = 0;
  for (const p of [0, w - 1, (h - 1) * w, h * w - 1]) {
    const i = p * 4;
    if (d[i + 3] < 250) return null;
    level = Math.max(level, d[i], d[i + 1], d[i + 2]);
  }
  return level <= MAX_BACKDROP ? level : null;
}

/**
 * Flood fill from the border, so dark parts inside the Pokemon are kept. The limits
 * follow the actual background: pure black needs far less tolerance than charcoal,
 * and a generous fixed limit ate into Eternamax's dark limbs.
 */
function removeDarkBackdrop(img, backdrop) {
  const solid = backdrop + SOLID_MARGIN;
  const limit = backdrop + FADE_MARGIN;
  const w = img.width;
  const h = img.height;
  const { canvas, ctx, image } = pixelsOf(img, w, h);
  const d = image.data;
  const seen = new Uint8Array(w * h);
  const stack = [];

  const visit = (p) => {
    if (seen[p]) return;
    seen[p] = 1;
    const i = p * 4;
    const level = Math.max(d[i], d[i + 1], d[i + 2]);
    if (level >= limit) return;
    // Fade instead of cutting, so glow and smoke keep a soft edge.
    d[i + 3] = level <= solid ? 0 : Math.round(((level - solid) / (limit - solid)) * 255);
    stack.push(p);
  };

  for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
  while (stack.length) {
    const p = stack.pop();
    const x = p % w;
    if (x > 0) visit(p - 1);
    if (x < w - 1) visit(p + 1);
    if (p >= w) visit(p - w);
    if (p < w * (h - 1)) visit(p + w);
  }

  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** The visible rectangle in source pixels, or the whole image if it has none. */
function visibleBounds(img, { image }, w, h) {
  const d = image.data;
  // Ignore rows and columns with only a stray pixel or two.
  const rows = new Uint16Array(h);
  const cols = new Uint16Array(w);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 40) { rows[y]++; cols[x]++; }
    }
  }
  const first = (a) => a.findIndex(n => n > 1);
  const last = (a) => a.length - 1 - a.slice().reverse().findIndex(n => n > 1);
  const top = first(rows);
  const left = first(cols);
  if (top < 0 || left < 0) return { x: 0, y: 0, w: img.width, h: img.height };

  const sx = img.width / w;
  const sy = img.height / h;
  return {
    x: left * sx,
    y: top * sy,
    w: (last(cols) - left + 1) * sx,
    h: (last(rows) - top + 1) * sy
  };
}

function prepareSprite(img) {
  const q = Math.min(1, MEASURE_SIZE / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * q));
  const h = Math.max(1, Math.round(img.height * q));

  let sprite = img;
  let small = pixelsOf(sprite, w, h);
  const backdrop = darkBackdropLevel(small, w, h);
  if (backdrop !== null) {
    sprite = removeDarkBackdrop(img, backdrop);
    small = pixelsOf(sprite, w, h);
  }
  sprite.visible = visibleBounds(sprite, small, w, h);
  return sprite;
}

module.exports = { prepareSprite };
