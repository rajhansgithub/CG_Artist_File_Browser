// The accent colour. One HSV value drives every signal in the app: selection, LED numerals, stamps, chunk dots,
// slates, burn-ins, the 3D wire and the app mark. From it this file builds the CSS variables for both themes,
// nudging the colour where it would be hard to read on Graphite or Paper (contrast targets below), and tells
// canvases and 3D scenes to redraw when it changes. Saved in localStorage like the other preferences.
import { useSyncExternalStore } from 'react';

// The studio palette (1.29.0). Indigo is the default; Lime stays for anyone who liked the 1.28.0 look.
export const ACCENT_PRESETS = [
  { name: 'Indigo', hex: '#5b78fa' },
  { name: 'Sky', hex: '#4c93c9' },
  { name: 'Coral', hex: '#e2664c' },
  { name: 'Amber', hex: '#e0a23b' },
  { name: 'Sage', hex: '#6f8a6a' },
  { name: 'Crimson', hex: '#c23838' },
  { name: 'Slate', hex: '#6b7076' },
  { name: 'Stone', hex: '#dad6cd' },
  { name: 'Paper white', hex: '#f2f1ec' },
  { name: 'Lime', hex: '#c6f24e' }
];
export const DEFAULT_ACCENT = '#5b78fa';
export const DEFAULT_ACCENT_NAME = 'Indigo';
const FAIL = '#d95350'; // Crimson

const STORAGE_KEY = 'cg_artist_accent';
const DARK_BG = [18, 17, 16]; // Graphite
const LIGHT_BG = [242, 241, 236]; // Paper

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const toHex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
export function fromHex(h) {
  h = String(h).trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
export const isHex = (h) => /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(h).trim());

export function hsvToRgb(h, s, v) {
  s /= 100;
  v /= 100;
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)].map((x) => Math.round(x * 255));
}

export function rgbToHsv(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let h = 0;
  if (d) {
    h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: mx ? (d / mx) * 100 : 0, v: mx * 100 };
}

const lin = (c) => {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a, b) => {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

// Walk the colour (lighter on Graphite, darker on Paper) until it reaches the contrast target
function fit(hsv, bg, target, dir) {
  let { h, s, v } = hsv;
  for (let i = 0; i < 260; i++) {
    if (contrast(hsvToRgb(h, s, v), bg) >= target) break;
    if (dir < 0) {
      if (v > 6) v -= 1;
      else break;
    } else if (v < 100) v = Math.min(100, v + 1);
    else if (s > 0) s = Math.max(0, s - 1.5);
    else break;
  }
  return { h, s, v };
}

const asArr = (o) => [o.h, o.s, o.v];

// Everything derived from one HSV value
export function computeAccent(hsv) {
  const base = hsvToRgb(hsv.h, hsv.s, hsv.v);
  // Graphite: fill >= 3.2:1, text >= 5:1
  const dA = hsvToRgb(...asArr(fit(hsv, DARK_BG, 3.2, 1)));
  const dT = hsvToRgb(...asArr(fit(rgbToHsv(...dA), DARK_BG, 5, 1)));
  // Paper: text >= 4.5:1, dots >= 2.6:1
  const lT = hsvToRgb(...asArr(fit(hsv, LIGHT_BG, 4.5, -1)));
  const lD = hsvToRgb(...asArr(fit(hsv, LIGHT_BG, 2.6, -1)));
  const ink = contrast(dA, DARK_BG) >= contrast(dA, [255, 255, 255]) ? '#121110' : '#ffffff';
  // the failed colour moves off red when the accent is near red
  const nearRed = Math.min(hsv.h, 360 - hsv.h);
  const fail = hsv.s > 35 && nearRed < 32 ? (hsv.h <= 180 ? '#e0368f' : '#ff7a1a') : FAIL;
  return {
    base: toHex(base),
    acc: toHex(dA),
    accRGB: dA,
    text: toHex(dT),
    ink,
    lText: toHex(lT),
    lDone: toHex(lD),
    lTRGB: lT,
    lDRGB: lD,
    mid: toHex(mix(dA, DARK_BG, 0.55)),
    fail,
    darkAdj: toHex(dA) !== toHex(base),
    lightAdj: toHex(lT) !== toHex(base),
    failAdj: fail !== FAIL
  };
}

export function accentCss(V) {
  const a = V.accRGB.join(',');
  const shared = `--acc:${V.acc};--acc-ink:${V.ink};--acc-rgb:${V.accRGB.join(' ')};--acc-glow:rgba(${a},.55);--fail:${V.fail};`;
  const light =
    `${shared}--acc-text:${V.lText};--acc-soft:rgba(${V.lDRGB.join(',')},.2);--acc-line:rgba(${V.lTRGB.join(',')},.55);` +
    `--farm-done:${V.lDone};--dot-on:${V.lText};--dot-mid:#a2a19d`;
  return (
    `:root{${shared}--acc-text:${V.text};--acc-soft:rgba(${a},.10);--acc-line:rgba(${a},.5);` +
    `--dot-on:${V.acc};--dot-mid:${V.mid};--farm-done:${V.acc}}\n` +
    `:root[data-theme="light"]{${light}}`
  );
}

// ---- state ---------------------------------------------------------------------------------------------------

let hsv = rgbToHsv(...fromHex(DEFAULT_ACCENT));
let derived = computeAccent(hsv);
let version = 0;
let styleEl = null;
const listeners = new Set(); // React and anything else that wants to know
const redrawers = new Set(); // canvases and 3D scenes: called once per animation frame at most

function loadSaved() {
  try {
    const st = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (st && isFinite(st.h) && isFinite(st.s) && isFinite(st.v)) {
      return { h: clamp(st.h, 0, 360), s: clamp(st.s, 0, 100), v: clamp(st.v, 0, 100) };
    }
  } catch {
    /* no saved accent */
  }
  return null;
}

let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(hsv));
    } catch {
      /* storage unavailable: the choice just won't be remembered */
    }
  }, 250);
}

let redrawQueued = false;
let lastRedraw = 0;
function queueRedraw() {
  if (redrawQueued || !redrawers.size) return;
  redrawQueued = true;
  const wait = Math.max(0, 70 - (performance.now() - lastRedraw));
  setTimeout(() => {
    requestAnimationFrame(() => {
      redrawQueued = false;
      lastRedraw = performance.now();
      redrawers.forEach((fn) => {
        try {
          fn(derived);
        } catch {
          /* one failing canvas must not stop the others */
        }
      });
    });
  }, wait);
}

const reduceMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function setAccent(next, opts = {}) {
  hsv = { h: clamp(next.h, 0, 360), s: clamp(next.s, 0, 100), v: clamp(next.v, 0, 100) };
  derived = computeAccent(hsv);
  version++;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'accent-vars';
    document.head.appendChild(styleEl);
  }
  if (opts.fade && !reduceMotion()) {
    const r = document.documentElement;
    r.classList.add('acc-fade');
    clearTimeout(r._accFade);
    r._accFade = setTimeout(() => r.classList.remove('acc-fade'), 520);
  }
  styleEl.textContent = accentCss(derived);
  if (opts.save !== false) save();
  listeners.forEach((fn) => fn());
  queueRedraw();
}

export function setAccentHex(hex, opts) {
  if (!isHex(hex)) return false;
  setAccent(rgbToHsv(...fromHex(hex)), opts);
  return true;
}

export const getAccent = () => hsv;
export const getAccentColors = () => derived;
export const isDefaultAccent = () => derived.base === DEFAULT_ACCENT;

// Run fn(colors) after every accent change (and once now). Returns the stop function.
export function onAccentChange(fn) {
  redrawers.add(fn);
  try {
    fn(derived);
  } catch {
    /* ignore */
  }
  return () => redrawers.delete(fn);
}

// Resolve a theme-aware accent for canvas drawing: the colour that reads on the current theme
export function currentAccentRgb() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? derived.lDRGB : derived.accRGB;
}

// The accent for three.js: a 0xRRGGBB number of the colour that reads on the current theme
export function accentHex3d() {
  const c = currentAccentRgb();
  return (c[0] << 16) | (c[1] << 8) | c[2];
}

// A CSS colour string of the accent that reads on the current theme, for canvas drawing
export function accentCss2d(alpha = 1) {
  const c = currentAccentRgb();
  return alpha >= 1 ? `rgb(${c[0]} ${c[1]} ${c[2]})` : `rgb(${c[0]} ${c[1]} ${c[2]} / ${alpha})`;
}

export function loadAccent() {
  const saved = loadSaved();
  setAccent(saved || rgbToHsv(...fromHex(DEFAULT_ACCENT)), { save: false });
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function useAccent() {
  useSyncExternalStore(subscribe, () => version);
  return { hsv, colors: derived };
}
