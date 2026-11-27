/**
 * Builds every icon and splash image the app needs from one piece of artwork,
 * assets/brand/icon-source.png. Run from apps/mobile:
 *
 *     node scripts/make-icons.js
 *
 * The source is a rounded tile on a white background. App stores and Android
 * need a full square with no white corners (each phone cuts its own shape), so
 * the tile's own colour is carried outward to fill the square first.
 *
 * Needs only `pngjs`, which Expo already installs.
 */
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const SOURCE = path.join(__dirname, '..', 'assets', 'brand', 'icon-source.png');
const OUT = path.join(__dirname, '..', 'assets', 'images');

const src = PNG.sync.read(fs.readFileSync(SOURCE));
const W = src.width;
const H = src.height;
if (W !== H) throw new Error('The source icon must be square.');

// ---------- 1. Find the white background around the tile ----------

/** 1 where a pixel is background: near-white and connected to the image edge. */
const background = new Uint8Array(W * H);
const isLight = (i) => Math.min(src.data[i * 4], src.data[i * 4 + 1], src.data[i * 4 + 2]) >= 150;
{
  const stack = [];
  const visit = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = y * W + x;
    if (background[i] || !isLight(i)) return;
    background[i] = 1;
    stack.push(i);
  };
  for (let k = 0; k < W; k += 1) {
    visit(k, 0);
    visit(k, H - 1);
    visit(0, k);
    visit(W - 1, k);
  }
  while (stack.length) {
    const i = stack.pop();
    const x = i % W;
    const y = (i - x) / W;
    visit(x + 1, y);
    visit(x - 1, y);
    visit(x, y + 1);
    visit(x, y - 1);
  }
}

/** Grow the background a few pixels so the tile's soft, half-white rim goes with it. */
function grow(mask, times) {
  let current = mask;
  for (let t = 0; t < times; t += 1) {
    const next = Uint8Array.from(current);
    for (let y = 1; y < H - 1; y += 1) {
      for (let x = 1; x < W - 1; x += 1) {
        const i = y * W + x;
        if (!current[i] && (current[i - 1] || current[i + 1] || current[i - W] || current[i + W])) next[i] = 1;
      }
    }
    current = next;
  }
  return current;
}
// Two masks. Cutting the tile out for the splash keeps its bright rim, so only
// the half-white fringe goes. Filling the square removes the whole rim, or a
// ghost of the tile's rounded edge would show inside the finished icon.
const cutMask = grow(background, 3);
const outside = grow(background, 18);

// ---------- 2. Fill the corners with the tile's own colour ----------

/** RGBA copy of the source where every outside pixel takes the tile colour nearest to it. */
const filled = Buffer.from(src.data);
{
  const cx = (W - 1) / 2;
  const cy = (H - 1) / 2;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = y * W + x;
      if (!outside[i]) continue;
      // Walk towards the centre until the tile is reached, then a little further in.
      const dx = cx - x;
      const dy = cy - y;
      const length = Math.hypot(dx, dy) || 1;
      let t = 0;
      let px = x;
      let py = y;
      while (t < length) {
        px = Math.round(x + (dx / length) * t);
        py = Math.round(y + (dy / length) * t);
        if (!outside[py * W + px]) break;
        t += 1;
      }
      px = Math.round(x + (dx / length) * Math.min(length, t + 6));
      py = Math.round(y + (dy / length) * Math.min(length, t + 6));
      const from = (py * W + px) * 4;
      filled[i * 4] = src.data[from];
      filled[i * 4 + 1] = src.data[from + 1];
      filled[i * 4 + 2] = src.data[from + 2];
    }
  }

  // Soften the filled area so it reads as one smooth surface, not as streaks.
  // Only filled pixels change; the artwork itself is never blurred.
  const RADIUS = 14;
  for (let pass = 0; pass < 3; pass += 1) {
    for (const horizontal of [true, false]) {
      const before = Buffer.from(filled);
      for (let y = 0; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) {
          const i = y * W + x;
          if (!outside[i]) continue;
          const sum = [0, 0, 0];
          let n = 0;
          for (let d = -RADIUS; d <= RADIUS; d += 1) {
            const sx = horizontal ? Math.max(0, Math.min(W - 1, x + d)) : x;
            const sy = horizontal ? y : Math.max(0, Math.min(H - 1, y + d));
            const o = (sy * W + sx) * 4;
            sum[0] += before[o];
            sum[1] += before[o + 1];
            sum[2] += before[o + 2];
            n += 1;
          }
          filled[i * 4] = Math.round(sum[0] / n);
          filled[i * 4 + 1] = Math.round(sum[1] / n);
          filled[i * 4 + 2] = Math.round(sum[2] / n);
        }
      }
    }
  }
}

// ---------- 3. Resample ----------

/**
 * Colour at a fractional source position, clamped at the edges. `cutOut` reads
 * the untouched artwork and reports transparency outside the tile; otherwise it
 * reads the version filled out to the full square.
 */
function sample(x, y, cutOut) {
  const pixels = cutOut ? src.data : filled;
  const mask = cutOut ? cutMask : null;
  const fx = Math.max(0, Math.min(W - 1, x));
  const fy = Math.max(0, Math.min(H - 1, y));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(W - 1, x0 + 1);
  const y1 = Math.min(H - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const out = [0, 0, 0, 0];
  const corners = [
    [x0, y0, (1 - tx) * (1 - ty)],
    [x1, y0, tx * (1 - ty)],
    [x0, y1, (1 - tx) * ty],
    [x1, y1, tx * ty],
  ];
  for (const [sx, sy, weight] of corners) {
    const i = sy * W + sx;
    out[0] += pixels[i * 4] * weight;
    out[1] += pixels[i * 4 + 1] * weight;
    out[2] += pixels[i * 4 + 2] * weight;
    out[3] += (mask && mask[i] ? 0 : 255) * weight;
  }
  return out;
}

/**
 * @param size  output width and height
 * @param scale how large the artwork is drawn; 1 fills the square, 0.76 leaves a border
 * @param cutOut true to make everything outside the tile transparent
 */
function render(size, scale, cutOut) {
  const png = new PNG({ width: size, height: size });
  const GRID = 3; // sub-samples per pixel in each direction, for smooth edges
  for (let j = 0; j < size; j += 1) {
    for (let i = 0; i < size; i += 1) {
      const sum = [0, 0, 0, 0];
      for (let b = 0; b < GRID; b += 1) {
        for (let a = 0; a < GRID; a += 1) {
          const u = ((i + (a + 0.5) / GRID) / size - 0.5) / scale + 0.5;
          const v = ((j + (b + 0.5) / GRID) / size - 0.5) / scale + 0.5;
          const c = sample(u * W - 0.5, v * H - 0.5, cutOut);
          for (let k = 0; k < 4; k += 1) sum[k] += c[k];
        }
      }
      const o = (j * size + i) * 4;
      const n = GRID * GRID;
      png.data[o] = Math.round(sum[0] / n);
      png.data[o + 1] = Math.round(sum[1] / n);
      png.data[o + 2] = Math.round(sum[2] / n);
      png.data[o + 3] = cutOut ? Math.round(sum[3] / n) : 255;
    }
  }
  return png;
}

function write(name, png) {
  fs.writeFileSync(path.join(OUT, name), PNG.sync.write(png));
  console.log('wrote', name, `${png.width}x${png.height}`);
}

// Store and iOS icon: the full square, fully opaque.
write('icon.png', render(1024, 1, false));

// Android crops to the middle two-thirds, in a circle on some phones. Drawing
// the artwork at 76% keeps the wallet and the leaf inside that circle.
const foreground = render(1024, 0.76, false);
write('android-icon-foreground.png', foreground);

// The layer behind the foreground: one flat colour taken from the artwork's edge.
{
  const solid = new PNG({ width: 1024, height: 1024 });
  const edge = [0, 0, 0];
  for (let k = 0; k < 1024; k += 1) {
    for (const o of [k * 4, (1023 * 1024 + k) * 4, k * 1024 * 4, (k * 1024 + 1023) * 4]) {
      for (let c = 0; c < 3; c += 1) edge[c] += foreground.data[o + c];
    }
  }
  const colour = edge.map((v) => Math.round(v / (1024 * 4)));
  for (let o = 0; o < solid.data.length; o += 4) {
    solid.data[o] = colour[0];
    solid.data[o + 1] = colour[1];
    solid.data[o + 2] = colour[2];
    solid.data[o + 3] = 255;
  }
  write('android-icon-background.png', solid);
  console.log('  background colour', '#' + colour.map((v) => v.toString(16).padStart(2, '0')).join(''));
}

// Splash screen and the in-app logo: the rounded tile with clear corners.
write('splash-icon.png', render(768, 1, true));
write('favicon.png', render(48, 1, true));

// ---------- 4. Single-colour marks ----------
//
// Android's themed icons and the status-bar notification icon must be one flat
// colour, which full-colour artwork cannot provide. They use a simple pocket
// outline drawn from maths instead.

function roundedBox(px, py, halfW, halfH, rTop, rBottom) {
  const r = py > 0 ? rBottom : rTop;
  const qx = Math.abs(px) - halfW + r;
  const qy = Math.abs(py) - halfH + r;
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
}

function segment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

function pocketMark(size, markScale) {
  const png = new PNG({ width: size, height: size });
  const unit = size * markScale;
  for (let j = 0; j < size; j += 1) {
    for (let i = 0; i < size; i += 1) {
      const x = (i + 0.5 - size / 2) / unit;
      const y = (j + 0.5 - size / 2) / unit;
      const stroke = 0.115;
      const d = Math.min(
        Math.abs(roundedBox(x, y, 0.78, 0.86, 0.16, 0.62)) - stroke,
        segment(x, y, -0.3, -0.22, 0.3, -0.22) - stroke,
      );
      const o = (j * size + i) * 4;
      png.data[o] = 255;
      png.data[o + 1] = 255;
      png.data[o + 2] = 255;
      png.data[o + 3] = Math.round(255 * Math.max(0, Math.min(1, 0.5 - d * unit)));
    }
  }
  return png;
}

write('android-icon-monochrome.png', pocketMark(1024, 0.2));
write('notification-icon.png', pocketMark(96, 0.4));
