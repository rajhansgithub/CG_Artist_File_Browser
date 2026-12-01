// Hover preview: rest the pointer on a tile of a playable file and it plays inside the tile, over the thumbnail.
// The strip along the bottom of the tile scrubs: the pointer's position in the strip is the time.
//
// This file holds the settings, the rule for which tiles play, and the controller that watches the pointer on one
// tile. The media engines (video, audio, image sequence, PDF, animated picture, folder pictures) are in
// hoverEngines.js and are only loaded on the first preview, so they cost nothing until then.
// The overlay is built by hand inside the tile (components/HoverPreview.jsx gives the controller an empty box),
// so a playing preview never re-renders the grid.
import { useSyncExternalStore } from 'react';
import { parseShot, parseVersion } from './dailies';
import { isDragOutActive } from './dragOut';
import { toStreamUrl } from './formatHelpers';

// ---------- Settings (Settings > Hover preview), remembered between runs ----------

const STORAGE_KEY = 'cg_artist_hover_preview';
export const DWELL_CHOICES = [0, 250, 600];
const DEFAULT_SETTINGS = { enabled: true, sound: true, dwell: 250 };

function cleanSettings(raw) {
  const saved = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: typeof saved.enabled === 'boolean' ? saved.enabled : DEFAULT_SETTINGS.enabled,
    sound: typeof saved.sound === 'boolean' ? saved.sound : DEFAULT_SETTINGS.sound,
    dwell: DWELL_CHOICES.includes(saved.dwell) ? saved.dwell : DEFAULT_SETTINGS.dwell
  };
}

function loadSettings() {
  try {
    return cleanSettings(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

let settings = loadSettings();
const listeners = new Set();

function subscribe(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getHoverPreviewSettings() {
  return settings;
}

export function setHoverPreviewSettings(patch) {
  settings = cleanSettings({ ...settings, ...patch });
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable: the choice just won't be remembered */
  }
  // Turning it off while something plays stops it at once
  if (!settings.enabled) stopHoverPreview();
  listeners.forEach((listener) => listener());
}

export function useHoverPreviewSettings() {
  return useSyncExternalStore(subscribe, () => settings);
}

// Tiles only need to know whether the feature is on, not the other settings
export function useHoverPreviewEnabled() {
  return useSyncExternalStore(subscribe, () => settings.enabled);
}

// ---------- Which tiles play ----------

// Very large pictures and documents are not worth loading just to look at them
const MAX_PDF_BYTES = 80 * 1024 * 1024;
const MAX_ANIMATED_BYTES = 50 * 1024 * 1024;

// What a tile does on hover: 'video', 'audio', 'sequence', 'animated' (GIF, animated WebP), 'pdf', 'folder', or null
// for tiles that stay as they are (3D, EXR / HDR, still pictures, Markdown, textures).
// `folderPictures` is how many pictures the folder tile shows; with fewer than two there is nothing to cycle.
export function hoverKind(item, folderPictures = 0) {
  if (!item) return null;
  if (item.isDirectory) return folderPictures >= 2 ? 'folder' : null;
  if (item.isSequence) return item.sequence ? 'sequence' : null;
  const ext = (item.extension || '').toLowerCase();
  if (item.category === 'video') return 'video';
  if (item.category === 'audio') return 'audio';
  if (item.category === 'pdf' && !(item.size > MAX_PDF_BYTES)) return 'pdf';
  if ((ext === '.gif' || ext === '.webp') && !(item.size > MAX_ANIMATED_BYTES)) return 'animated';
  return null;
}

// A WebP is animated when its first chunk is VP8X with the animation flag set. Only the first bytes are read.
const webpAnimated = new Map(); // path -> boolean

async function readAnimatedWebp(path, signal) {
  const response = await fetch(toStreamUrl(path), { headers: { Range: 'bytes=0-63' }, signal });
  if (!response.ok || !response.body) return false;
  const reader = response.body.getReader();
  let head = new Uint8Array(0);
  while (head.length < 21) {
    const { done, value } = await reader.read();
    if (done) break;
    const joined = new Uint8Array(head.length + value.length);
    joined.set(head);
    joined.set(value, head.length);
    head = joined;
  }
  reader.cancel().catch(() => {});
  const text = (from, to) => String.fromCharCode(...head.subarray(from, to));
  return head.length >= 21 && text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP' && text(12, 16) === 'VP8X' && (head[20] & 0x02) !== 0;
}

// ---------- The controller: one per eligible tile ----------

// The strip along the bottom of the tile that scrubs
const STRIP_MIN = 34;
const STRIP_SHARE = 0.28;
// Mouse wheel travel for one step (a notch is about 100)
const WHEEL_STEP = 100;

// Only one tile plays at a time
let active = null;
// Files that could not be played are not tried again for a while
const failed = new Map();
const RETRY_AFTER_MS = 30000;

export function stopHoverPreview() {
  if (active) active.stop({ block: true });
}

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

function stripHeightFor(tileHeight) {
  return Math.max(STRIP_MIN, tileHeight * STRIP_SHARE);
}

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

// The pointer is over the tile's own hover bar (open, A, B, star...): the bar wins over the preview
function overActionBar(event) {
  return !!event.target?.closest?.('.card-actions');
}

function quickLookOpen() {
  return !!document.querySelector('.quick-look-window');
}

export class HoverController {
  /**
   * @param card      the tile element that gets the pointer events
   * @param host      an empty box over the tile's picture; the controller builds the overlay inside it
   * @param kind      what the tile plays (see hoverKind)
   * @param getState  () => { item, peekUrls, fit, markCount } read when a preview starts
   */
  constructor({ card, host, kind, getState }) {
    this.card = card;
    this.host = host;
    this.kind = kind;
    this.getState = getState;
    // 'off' pointer outside, 'idle' inside with nothing running, 'wait' counting the dwell, 'load' opening, 'on'
    this.phase = 'off';
    this.mode = '';
    // blocked: a mouse button is down. locked: a drag or the context menu took over, until the pointer leaves.
    this.blocked = false;
    this.locked = false;
    this.timer = 0;
    this.raf = 0;
    this.token = 0;
    this.abort = null;
    this.engine = null;
    this.layer = null;
    this.wheelSum = 0;
    this.stepAt = { x: 0, y: 0 };
    // Where the pointer last was (client pixels), so a preview that has just opened knows where to start
    this.pointer = null;
    this.shown = { p: -1, chip: null, bubble: null, index: -2 };
  }

  attach() {
    const c = this.card;
    c.addEventListener('pointerenter', this.onEnter);
    c.addEventListener('pointermove', this.onMove);
    c.addEventListener('pointerleave', this.onLeave);
    c.addEventListener('pointerdown', this.onDown);
    c.addEventListener('pointerup', this.onUp);
    c.addEventListener('dragstart', this.onLock);
    c.addEventListener('contextmenu', this.onLock);
  }

  destroy() {
    const c = this.card;
    c.removeEventListener('pointerenter', this.onEnter);
    c.removeEventListener('pointermove', this.onMove);
    c.removeEventListener('pointerleave', this.onLeave);
    c.removeEventListener('pointerdown', this.onDown);
    c.removeEventListener('pointerup', this.onUp);
    c.removeEventListener('dragstart', this.onLock);
    c.removeEventListener('contextmenu', this.onLock);
    this.stop();
    this.phase = 'off';
  }

  // ----- Pointer events -----

  onEnter = (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    this.phase = 'idle';
    this.blocked = false;
    this.locked = false;
    this.pointer = { clientX: e.clientX, clientY: e.clientY };
    this.consider(e);
  };

  onMove = (e) => {
    if (this.phase === 'off' || (e.pointerType && e.pointerType !== 'mouse')) return;
    this.pointer = { clientX: e.clientX, clientY: e.clientY };
    // A button held down is a drag or a box selection: nothing plays
    if (e.buttons) {
      if (this.phase !== 'idle') this.stop();
      return;
    }
    if (this.phase === 'idle') this.consider(e);
    else if (this.phase === 'wait' && overActionBar(e)) this.cancelWait();
    else if (this.phase === 'on') this.follow(e);
  };

  onLeave = () => {
    this.stop();
    this.phase = 'off';
    this.blocked = false;
    this.locked = false;
  };

  // A press stops the preview so a click, a double-click or the start of a drag is never fought over
  onDown = (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    this.blocked = true;
    this.stop();
  };

  // A plain click ends here and the preview may start again; a drag or the context menu stays locked until the pointer leaves
  onUp = (e) => {
    if (!this.blocked) return;
    this.blocked = false;
    if (this.phase === 'idle') this.consider(e);
  };

  onLock = () => {
    this.locked = true;
    this.stop();
  };

  // Decides whether the pointer, resting on the tile, should start the dwell
  consider(e) {
    if (this.phase !== 'idle' || this.blocked || this.locked || e.buttons) return;
    const s = getHoverPreviewSettings();
    if (!s.enabled || document.hidden || !document.hasFocus()) return;
    if (isDragOutActive() || quickLookOpen() || overActionBar(e)) return;
    const { item } = this.getState();
    const failedAt = failed.get(item.path);
    if (failedAt && Date.now() - failedAt < RETRY_AFTER_MS) return;

    // A still WebP has nothing to play: find out before the dwell line shows
    if (this.kind === 'animated' && (item.extension || '').toLowerCase() === '.webp') {
      const known = webpAnimated.get(item.path);
      if (known === false) return;
      if (known === undefined) {
        this.checkWebp(item, e);
        return;
      }
    }
    this.arm(s.dwell);
  }

  checkWebp(item, e) {
    const token = ++this.token;
    this.abort = new AbortController();
    readAnimatedWebp(item.path, this.abort.signal)
      .catch(() => false)
      .then((animated) => {
        webpAnimated.set(item.path, animated);
        if (token !== this.token || this.phase !== 'idle') return;
        this.abort = null;
        if (animated) this.consider(e);
      });
  }

  // ----- Dwell, loading and showing -----

  arm(dwell) {
    this.phase = 'wait';
    this.buildLayer();
    this.listenWindow(true);
    if (dwell <= 0) {
      this.start();
      return;
    }
    const line = this.layer.dwell;
    line.style.transition = 'none';
    line.style.transform = 'scaleX(0)';
    void line.offsetWidth;
    line.style.transition = `transform ${dwell}ms linear`;
    line.style.transform = 'scaleX(1)';
    this.timer = setTimeout(() => this.start(), dwell);
  }

  // The pointer went onto the hover bar while the dwell was counting: go back to waiting for it to leave
  cancelWait() {
    clearTimeout(this.timer);
    this.timer = 0;
    this.clearLayer();
    this.listenWindow(false);
    this.phase = 'idle';
  }

  async start() {
    if (this.phase !== 'wait') return;
    this.timer = 0;
    if (active && active !== this) active.stop();
    active = this;
    this.phase = 'load';
    const token = ++this.token;
    this.abort = new AbortController();
    const state = this.getState();
    try {
      const { createEngine } = await import('./hoverEngines.js');
      if (token !== this.token) return;
      const box = this.host.getBoundingClientRect();
      this.engine = createEngine(this.kind, {
        item: state.item,
        peekUrls: state.peekUrls,
        fit: state.fit,
        width: box.width,
        height: box.height,
        sound: getHoverPreviewSettings().sound,
        signal: this.abort.signal,
        // An engine that fails while playing asks for the preview to end
        onError: () => {
          if (token !== this.token) return;
          failed.set(state.item.path, Date.now());
          this.stop();
        }
      });
      await this.engine.open();
      if (token !== this.token) return;
    } catch (err) {
      if (token !== this.token) return;
      failed.set(state.item.path, Date.now());
      if (err?.name !== 'AbortError') console.debug('Hover preview skipped:', state.item.name, err?.message || err);
      this.stop();
      return;
    }
    this.show();
  }

  // The first frame is ready: put the picture in and start playing, or scrubbing if the pointer is in the strip
  show() {
    const engine = this.engine;
    this.phase = 'on';
    this.card.dataset.hp = 'on';
    this.host.dataset.phase = 'on';
    this.layer.media.appendChild(engine.node);
    this.placeChips();
    this.buildTicks();
    if (!engine.scrubbable) this.layer.strip.hidden = true;
    this.shown = { p: -1, chip: null, bubble: null, index: -2 };
    this.wheelSum = 0;
    this.card.addEventListener('wheel', this.onWheel, { passive: false });
    const rect = this.host.getBoundingClientRect();
    if (engine.scrubbable && this.pointer && this.inStrip(this.pointer, rect)) this.follow(this.pointer);
    else this.setMode('play');
    this.paint();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ----- While it plays -----

  inStrip(e, rect) {
    return e.clientY - rect.top > rect.height - stripHeightFor(rect.height);
  }

  // The pointer moved over a playing tile: in the strip it scrubs, above it plays on from there
  follow(e) {
    const engine = this.engine;
    if (!engine || !engine.scrubbable) return;
    const rect = this.host.getBoundingClientRect();
    const inStrip = this.inStrip(e, rect);
    this.host.toggleAttribute('data-instrip', inStrip);
    if (inStrip) {
      // After a wheel step the pointer must really move before it scrubs again, or a tiny shake would undo the step
      if (this.mode === 'step' && Math.abs(e.clientX - this.stepAt.x) < 4) return;
      const fx = clamp((e.clientX - rect.left) / rect.width, 0, 0.9999);
      this.setMode('scrub');
      engine.scrub(fx);
      this.moveHead(fx, rect.width);
    } else if (this.mode === 'scrub' || (this.mode === 'step' && Math.hypot(e.clientX - this.stepAt.x, e.clientY - this.stepAt.y) > 10)) {
      this.setMode('play');
    }
  }

  // The wheel over the strip steps one frame. Anywhere else it is left alone, so the grid scrolls as usual.
  onWheel = (e) => {
    const engine = this.engine;
    if (this.phase !== 'on' || !engine || !engine.scrubbable || e.ctrlKey) return;
    const rect = this.host.getBoundingClientRect();
    if (!this.inStrip(e, rect)) return;
    e.preventDefault();
    this.wheelSum += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    if (Math.abs(this.wheelSum) < WHEEL_STEP) return;
    const dir = Math.sign(this.wheelSum);
    this.wheelSum -= dir * WHEEL_STEP;
    this.setMode('step');
    this.stepAt = { x: e.clientX, y: e.clientY };
    engine.step(dir);
    this.moveHead(engine.position(), rect.width);
  };

  setMode(mode) {
    if (this.mode === mode || !this.engine) return;
    this.mode = mode;
    this.host.dataset.mode = mode;
    this.layer.modeChip.textContent = mode === 'play' ? 'PLAY' : 'SCRUB';
    if (mode === 'play') this.engine.play();
    else this.engine.pause();
    if (mode !== 'step') this.wheelSum = 0;
  }

  // The playhead line follows the pointer; the bubble with the time stays inside the tile
  moveHead(fraction, width) {
    const bubble = this.layer.bubble;
    // The text goes in first, so the bubble is measured at its real width
    this.shown.bubble = this.engine.label().bubble;
    bubble.textContent = this.shown.bubble;
    this.host.style.setProperty('--hp-x', fraction);
    const px = fraction * width;
    const half = (bubble.offsetWidth || 60) / 2;
    const left = clamp(px - half, 6, Math.max(6, width - bubble.offsetWidth - 6));
    this.host.style.setProperty('--hp-bx', `${left - px}px`);
  }

  loop = (now) => {
    if (this.phase !== 'on') return;
    this.raf = requestAnimationFrame(this.loop);
    this.engine.update(now);
    this.paint();
  };

  // Writes the progress, the time and the lit ticks, only when they changed
  paint() {
    const engine = this.engine;
    const layer = this.layer;
    if (!engine || !layer) return;
    const p = engine.position();
    if (Math.abs(p - this.shown.p) > 0.0005) {
      this.shown.p = p;
      this.host.style.setProperty('--hp-p', p);
    }
    const label = engine.label();
    if (label.chip !== this.shown.chip) {
      this.shown.chip = label.chip;
      layer.timeChip.textContent = label.chip;
      layer.timeChip.hidden = !label.chip;
      if (layer.burnRight) layer.burnRight.textContent = label.chip;
    }
    if (label.bubble !== this.shown.bubble) {
      this.shown.bubble = label.bubble;
      layer.bubble.textContent = label.bubble;
    }
    const index = engine.index();
    if (layer.segments && index !== this.shown.index) {
      this.shown.index = index;
      layer.segments.forEach((tick, i) => tick.classList.toggle('on', i <= index));
    }
  }

  // ----- The overlay -----

  buildLayer() {
    this.host.replaceChildren();
    const layer = {
      media: make('div', 'hp-media'),
      dwell: make('div', 'hp-dwell'),
      strip: make('div', 'hp-strip'),
      ticks: make('div', 'hp-ticks'),
      lit: make('div', 'hp-lit'),
      head: make('div', 'hp-playhead'),
      bubble: make('span', 'hp-bubble'),
      modeChip: make('span', 'hp-chip hp-mode', 'PLAY'),
      timeChip: make('span', 'hp-chip hp-time'),
      segments: null
    };
    layer.ticks.appendChild(layer.lit);
    // burn-in line: the shot codes from the name on the left, the frame, time or page on the right
    const item = this.getState().item;
    const codes = parseShot(item?.name);
    const version = parseVersion(item?.name);
    layer.burnRight = make('span', 'r');
    layer.burn = make('div', 'hp-burn');
    layer.burn.append(make('span', 'l', [codes.seq, codes.shot, version?.text].filter(Boolean).join(' ') || ' '), layer.burnRight);
    layer.strip.append(layer.burn, layer.ticks);
    layer.head.appendChild(layer.bubble);
    layer.timeChip.hidden = true;
    this.host.append(layer.media, layer.dwell, layer.strip, layer.head, layer.modeChip, layer.timeChip);
    this.host.style.setProperty('--hp-marks', this.getState().markCount || 0);
    this.layer = layer;
  }

  // Few pages or pictures get one tick each; everything else is a fine row of ticks
  buildTicks() {
    const count = this.engine.segments;
    if (!count) return;
    const layer = this.layer;
    layer.ticks.classList.add('seg');
    layer.lit.remove();
    layer.segments = Array.from({ length: count }, () => make('i'));
    layer.ticks.append(...layer.segments);
  }

  // The PLAY / SCRUB chip sits right of whatever badge or check mark the tile shows at the top left
  placeChips() {
    const rect = this.host.getBoundingClientRect();
    const badge = ['.card-check', '.card-badge-ext', '.card-badge-kind']
      .map((selector) => this.card.querySelector(selector))
      .find((node) => node && node.offsetParent !== null);
    const left = badge ? badge.getBoundingClientRect().right - rect.left + 4 : 8;
    this.host.style.setProperty('--hp-chip-left', `${left}px`);
  }

  clearLayer() {
    this.host.replaceChildren();
    this.host.removeAttribute('data-phase');
    this.host.removeAttribute('data-mode');
    this.host.removeAttribute('data-instrip');
    this.layer = null;
  }

  // ----- Stopping -----

  // Stops whatever is running and gives every resource back. With `block` the tile stays quiet until the pointer leaves.
  stop({ block = false } = {}) {
    clearTimeout(this.timer);
    this.timer = 0;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.token += 1;
    this.abort?.abort();
    this.abort = null;
    const engine = this.engine;
    this.engine = null;
    try {
      engine?.destroy();
    } catch (err) {
      console.debug('Hover preview cleanup failed:', err);
    }
    this.card.removeEventListener('wheel', this.onWheel);
    this.listenWindow(false);
    this.clearLayer();
    delete this.card.dataset.hp;
    this.mode = '';
    if (active === this) active = null;
    if (this.phase !== 'off') this.phase = 'idle';
    if (block) this.locked = true;
  }

  // The preview pauses (stops) when the window loses focus or is hidden, and starts again when the pointer moves
  listenWindow(on) {
    const method = on ? 'addEventListener' : 'removeEventListener';
    window[method]('blur', this.onAway);
    document[method]('visibilitychange', this.onAway);
  }

  onAway = () => {
    if (this.phase === 'idle' || this.phase === 'off') return;
    this.stop();
  };
}
