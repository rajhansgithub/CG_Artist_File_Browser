// Renders the app mark (src/utils/appMark.js) into the Windows and Tauri icon files in src-tauri/icons:
// 32x32.png, 128x128.png, 128x128@2x.png, icon.png, icon.ico (16 to 256) and icon.icns, plus installer-sidebar.bmp:
// the 164 x 314 picture on the Windows installer's Welcome and Finish pages (the mark on graphite).
// The mark is drawn in the default Indigo on a graphite plate (1.29.1; it was Lime on charcoal in 1.28.0). 16 px uses the pixel version, 24 and 32 px the
// small 16-dot grid, bigger sizes a finer grid. Needs only Node: it has its own tiny rasterizer and PNG writer.
//
//   node scripts/make-icons.mjs
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { markDots, markGridFor } from '../src/utils/appMark.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(rootDir, 'src-tauri', 'icons');

const PLATE = [18, 17, 16]; // Graphite #121110
const COLORS = { ink: [242, 241, 236], acc: [126, 154, 254] }; // Paper white #f2f1ec, Indigo #7e9afe

// Draw the icon at `size` px with `ss`x supersampling, return straight (non-premultiplied) RGBA
function render(size, ss, variant) {
  const W = size * ss;
  const buf = new Float32Array(W * W * 4); // premultiplied RGBA, 0..1
  const over = (x, y, c, a) => {
    if (a <= 0) return;
    const o = (y * W + x) * 4;
    const ia = 1 - a;
    buf[o] = c[0] / 255 * a + buf[o] * ia;
    buf[o + 1] = c[1] / 255 * a + buf[o + 1] * ia;
    buf[o + 2] = c[2] / 255 * a + buf[o + 2] * ia;
    buf[o + 3] = a + buf[o + 3] * ia;
  };
  // the plate: a rounded square
  const r = size * 0.22 * ss;
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const cx = Math.min(Math.max(px, r), W - r);
      const cy = Math.min(Math.max(py, r), W - r);
      const d = Math.hypot(px - cx, py - cy);
      if (d <= r) over(x, y, PLATE, 1);
    }
  }
  // the dots
  const dots = markDots(size, { N: variant.N, px: variant.px, plate: true });
  for (const d of dots) {
    const c = COLORS[d.role];
    if (d.sq) {
      for (let y = d.y * ss; y < (d.y + d.w) * ss; y++) for (let x = d.x * ss; x < (d.x + d.w) * ss; x++) over(x, y, c, 1);
    } else {
      const cx = d.x * ss;
      const cy = d.y * ss;
      const rr = d.r * ss;
      for (let y = Math.floor(cy - rr - 1); y <= Math.ceil(cy + rr + 1); y++) {
        for (let x = Math.floor(cx - rr - 1); x <= Math.ceil(cx + rr + 1); x++) {
          if (x < 0 || y < 0 || x >= W || y >= W) continue;
          const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          const cov = Math.min(1, Math.max(0, rr - dist + 0.5)); // 1 px soft edge in supersampled space
          over(x, y, c, cov);
        }
      }
    }
  }
  // box filter down to size x size
  const out = Buffer.alloc(size * size * 4);
  const n = ss * ss;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let R = 0;
      let G = 0;
      let B = 0;
      let A = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const o = ((y * ss + sy) * W + x * ss + sx) * 4;
          R += buf[o];
          G += buf[o + 1];
          B += buf[o + 2];
          A += buf[o + 3];
        }
      }
      const o = (y * size + x) * 4;
      const a = A / n;
      out[o] = a ? Math.round((R / n / a) * 255) : 0;
      out[o + 1] = a ? Math.round((G / n / a) * 255) : 0;
      out[o + 2] = a ? Math.round((B / n / a) * 255) : 0;
      out[o + 3] = Math.round(a * 255);
    }
  }
  return out;
}

// ---- PNG writer ---------------------------------------------------------------------------------------------
const crcTable = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

// ---- sizes ----------------------------------------------------------------------------------------------------
function variantFor(size) {
  if (size <= 16) return { N: 16, px: true };
  if (size <= 32) return { N: 16, px: false };
  return { N: markGridFor(size), px: false };
}
const cache = new Map();
function pngFor(size) {
  if (!cache.has(size)) {
    const ss = size >= 512 ? 2 : size >= 128 ? 3 : 8;
    cache.set(size, png(size, render(size, ss, variantFor(size))));
  }
  return cache.get(size);
}

function ico(sizes) {
  const images = sizes.map(pngFor);
  const head = Buffer.alloc(6);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  const dir = Buffer.alloc(16 * sizes.length);
  let offset = 6 + dir.length;
  sizes.forEach((s, i) => {
    dir[i * 16] = s >= 256 ? 0 : s;
    dir[i * 16 + 1] = s >= 256 ? 0 : s;
    dir.writeUInt16LE(1, i * 16 + 4);
    dir.writeUInt16LE(32, i * 16 + 6);
    dir.writeUInt32LE(images[i].length, i * 16 + 8);
    dir.writeUInt32LE(offset, i * 16 + 12);
    offset += images[i].length;
  });
  return Buffer.concat([head, dir, ...images]);
}

function icns(entries) {
  const parts = entries.map(([type, size]) => {
    const data = pngFor(size);
    const h = Buffer.alloc(8);
    h.write(type, 0, 'ascii');
    h.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([h, data]);
  });
  const total = 8 + parts.reduce((n, p) => n + p.length, 0);
  const h = Buffer.alloc(8);
  h.write('icns', 0, 'ascii');
  h.writeUInt32BE(total, 4);
  return Buffer.concat([h, ...parts]);
}

// ---- installer sidebar (24-bit BMP, what NSIS wants) ---------------------------------------------------------
function sidebarBmp(w, h, markSize, top) {
  const mark = render(markSize, 3, variantFor(markSize)); // straight RGBA
  const left = Math.round((w - markSize) / 2);
  const px = (x, y) => {
    let c = PLATE;
    const mx = x - left;
    const my = y - top;
    if (mx >= 0 && my >= 0 && mx < markSize && my < markSize) {
      const o = (my * markSize + mx) * 4;
      const a = mark[o + 3] / 255;
      c = [0, 1, 2].map(k => Math.round(mark[o + k] * a + PLATE[k] * (1 - a)));
    }
    // a thin Indigo line near the bottom
    if (y >= h - 26 && y < h - 24 && x >= 24 && x < w - 24) c = COLORS.acc;
    return c;
  };
  const rowLen = Math.ceil((w * 3) / 4) * 4;
  const data = Buffer.alloc(rowLen * h);
  for (let y = 0; y < h; y++) {
    const row = (h - 1 - y) * rowLen; // bottom-up
    for (let x = 0; x < w; x++) {
      const [r, g, b] = px(x, y);
      data[row + x * 3] = b;
      data[row + x * 3 + 1] = g;
      data[row + x * 3 + 2] = r;
    }
  }
  const head = Buffer.alloc(54);
  head.write('BM', 0, 'ascii');
  head.writeUInt32LE(54 + data.length, 2);
  head.writeUInt32LE(54, 10);
  head.writeUInt32LE(40, 14);
  head.writeInt32LE(w, 18);
  head.writeInt32LE(h, 22);
  head.writeUInt16LE(1, 26);
  head.writeUInt16LE(24, 28);
  head.writeUInt32LE(data.length, 34);
  head.writeInt32LE(2835, 38);
  head.writeInt32LE(2835, 42);
  return Buffer.concat([head, data]);
}

fs.mkdirSync(outDir, { recursive: true });
const write = (name, data) => {
  fs.writeFileSync(path.join(outDir, name), data);
  console.log(`  ${name.padEnd(16)} ${data.length} bytes`);
};
write('32x32.png', pngFor(32));
write('128x128.png', pngFor(128));
write('128x128@2x.png', pngFor(256));
write('icon.png', pngFor(512));
write('icon.ico', ico([16, 24, 32, 48, 64, 128, 256]));
write('icon.icns', icns([['icp4', 16], ['icp5', 32], ['icp6', 64], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024]]));
write('installer-sidebar.bmp', sidebarBmp(164, 314, 112, 64));
