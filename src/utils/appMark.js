// The app mark: a clapper slate over two interlocked rings, drawn as a grid of dots (the same dots the farm
// strips and LED numerals use). Pure geometry, no DOM, so the React component, the favicon and the script that
// renders the Windows icon files all share it. Colour roles: 'ink' (rings, the dark clapper stripes),
// 'acc' (the accent: the second ring and the lit stripes) and 'off' (unlit dots, only when asked for).

const TAU = Math.PI * 2;
const adiff = (a, b) => {
  let d = Math.abs(a - b) % TAU;
  if (d > Math.PI) d = TAU - d;
  return d;
};

const cellCache = new Map();

// The two rings: A (ink) on the left, B (accent) on the right, each broken where the other passes through
function ringCells(N) {
  if (cellCache.has(N)) return cellCache.get(N);
  const A = { x: 0.37, y: 0.66 };
  const B = { x: 0.63, y: 0.66 };
  const R = N < 20 ? 0.2 : 0.205;
  const T = N < 20 ? 0.075 : 0.046;
  const D = N < 20 ? 0.08 : 0.056;
  const out = [];
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const u = (i + 0.5) / N;
      const v = (j + 0.5) / N;
      const da = Math.hypot(u - A.x, v - A.y);
      const db = Math.hypot(u - B.x, v - B.y);
      const aA = Math.atan2(v - A.y, u - A.x);
      const aB = Math.atan2(v - B.y, u - B.x);
      const inA = Math.abs(da - R) < T && adiff(aA, 0) > 0.5;
      const inB = Math.abs(db - R) < T && adiff(aB, Math.PI) > 0.5;
      let w = null;
      if (da < D) w = 'a';
      else if (db < D) w = 'b';
      else if (inA && inB) w = v < A.y ? 'B' : 'A';
      else if (inA) w = 'A';
      else if (inB) w = 'B';
      out.push({ i, j, u, v, w });
    }
  }
  cellCache.set(N, out);
  return out;
}

// Stripe index (0 = lit, 1 = dark) of the clapper at this cell, or null when the cell is not on a stick.
// The top stick is tilted by `ang` degrees around the hinge.
function stripe(u, v, ca, sa) {
  if (u > 0.08 && u < 0.92 && v > 0.255 && v < 0.345) return ((Math.floor((u - 0.08 + (v - 0.25)) * 5.2) % 2) + 2) % 2;
  const du = u - 0.08;
  const dv = v - 0.245;
  const ru = du * ca + dv * sa;
  const rv = -du * sa + dv * ca;
  if (ru > -0.01 && ru < 0.85 && rv > -0.098 && rv < -0.008) return ((Math.floor((ru - rv) * 5.2) % 2) + 2) % 2;
  return null;
}

const shapeCache = new Map();

// Dots of the mark on a size x size canvas. opts: N (grid), px (square pixels, for 16 px), off (unlit dots),
// plate (leave room for a plate around it), ang (clapper tilt in degrees, default -8).
export function markDots(size, opts = {}) {
  const N = opts.N || 16;
  const px = !!opts.px;
  const pad = px ? 0 : opts.plate ? size * 0.08 : 0;
  const key = [size, N, px, pad, !!opts.off, opts.ang ?? -8].join('|');
  if (shapeCache.has(key)) return shapeCache.get(key);
  const cs = (size - 2 * pad) / N;
  const a = ((opts.ang ?? -8) * Math.PI) / 180;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const dots = [];
  for (const c of ringCells(N)) {
    const st = stripe(c.u, c.v, ca, sa);
    let role = null;
    if (st !== null) role = st === 0 ? 'acc' : 'ink';
    else if (c.w) role = c.w === 'A' || c.w === 'a' ? 'ink' : 'acc';
    else if (opts.off) {
      role = 'off';
    }
    if (!role) continue;
    if (px) {
      if (role === 'off') continue;
      dots.push({ role, sq: true, x: Math.round(pad + c.i * cs), y: Math.round(pad + c.j * cs), w: Math.ceil(cs) });
    } else {
      const r = role === 'off' ? 0.16 : 0.42;
      dots.push({ role, x: pad + (c.i + 0.5) * cs, y: pad + (c.j + 0.5) * cs, r: cs * r });
    }
  }
  shapeCache.set(key, dots);
  return dots;
}

const f = (n) => +n.toFixed(2);

// One SVG path string per colour role
export function markPaths(size, opts = {}) {
  const out = { ink: '', acc: '', off: '' };
  for (const d of markDots(size, opts)) {
    if (d.sq) out[d.role] += `M${d.x} ${d.y}h${d.w}v${d.w}h-${d.w}z`;
    else out[d.role] += `M${f(d.x - d.r)} ${f(d.y)}a${f(d.r)} ${f(d.r)} 0 1 0 ${f(d.r * 2)} 0a${f(d.r)} ${f(d.r)} 0 1 0 -${f(d.r * 2)} 0z`;
  }
  return out;
}

// Which grid and pixel mode suit a drawn size, as in the design: a coarse grid for small marks
export function markGridFor(size) {
  return size >= 96 ? 32 : size >= 40 ? 22 : 16;
}

// A complete SVG document with concrete colours (favicon, icon files). o: { size, plate: 'dark'|'light'|null,
// acc, ink, N, px, off }
export function markSvg(o = {}) {
  const size = o.size || 64;
  const plate = o.plate === undefined ? 'dark' : o.plate;
  const dark = plate !== 'light';
  const N = o.N || markGridFor(size);
  const ink = o.ink || (dark ? '#eef0e8' : '#141514');
  const acc = o.acc || '#c6f24e';
  const off = o.offColor || (dark ? '#202322' : '#dedcd4');
  const paths = markPaths(size, { N, px: o.px, off: o.off, plate: !!plate, ang: o.ang });
  const bg = plate
    ? `<rect width="${size}" height="${size}" rx="${f(size * 0.22)}" fill="${dark ? '#101112' : '#efeee9'}"${dark ? '' : ' stroke="rgba(20,21,20,.12)"'}/>`
    : '';
  const p = (d, c) => (d ? `<path d="${d}" fill="${c}"/>` : '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${bg}${p(paths.off, off)}${p(paths.ink, ink)}${p(paths.acc, acc)}</svg>`;
}
