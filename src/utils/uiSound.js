// Tactile UI sounds (1.29.0). Very quiet, synthesized with WebAudio, so there are no sound files to ship.
// Three sets: Soft (paper and felt clicks), Click (crisp switches) and Felt (low, round taps).
// Sounds only follow something you did: a click, a toggle, a slider step, a viewer opening or closing, a star,
// a delete, a finished copy. Never on hover or scroll, and never while a video or audio file is playing.
// Settings > Sound turns them on or off, sets the volume and the set. Saved in localStorage like the other preferences.
import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'cg_artist_ui_sound';
export const SOUND_KITS = [
  { id: 'soft', label: 'Soft' },
  { id: 'click', label: 'Click' },
  { id: 'felt', label: 'Felt' }
];
const DEFAULTS = { enabled: true, volume: 0.4, kit: 'soft' };

let settings = load();
let version = 0;
const listeners = new Set();

function load() {
  try {
    const st = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (st && typeof st === 'object') {
      return {
        enabled: st.enabled !== false,
        volume: Number.isFinite(st.volume) ? Math.max(0, Math.min(1, st.volume)) : DEFAULTS.volume,
        kit: SOUND_KITS.some((k) => k.id === st.kit) ? st.kit : DEFAULTS.kit
      };
    }
  } catch {
    /* nothing saved */
  }
  return { ...DEFAULTS };
}

export function setSoundSettings(patch) {
  settings = { ...settings, ...patch };
  version++;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable: the choice just won't be remembered */
  }
  listeners.forEach((fn) => fn());
}

export const getSoundSettings = () => settings;

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function useSoundSettings() {
  useSyncExternalStore(subscribe, () => version);
  return settings;
}

// ---- synth -----------------------------------------------------------------------------------------------------

let ctx = null;
let master = null;
let noise = null;

function audio() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch {
      ctx = null;
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

// A short burst of filtered noise: the body of a click
function nz(t, { f = 3000, q = 1, dur = 0.015, g = 0.4, type = 'bandpass', f2 }) {
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const fl = ctx.createBiquadFilter();
  fl.type = type;
  fl.frequency.setValueAtTime(f, t);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  fl.Q.value = q;
  const e = ctx.createGain();
  e.gain.setValueAtTime(0, t);
  e.gain.linearRampToValueAtTime(g, t + 0.0015);
  e.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  s.connect(fl);
  fl.connect(e);
  e.connect(master);
  s.start(t);
  s.stop(t + dur + 0.02);
}

// A short tone: the pitch of a click
function tn(t, { f = 600, f2, dur = 0.04, g = 0.15, w = 'sine' }) {
  const o = ctx.createOscillator();
  o.type = w;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const e = ctx.createGain();
  e.gain.setValueAtTime(0, t);
  e.gain.linearRampToValueAtTime(g, t + 0.002);
  e.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  o.connect(e);
  e.connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

const KITS = {
  soft: {
    tick: (t) => nz(t, { f: 3400, q: 1.4, dur: 0.012, g: 0.35 }),
    tap: (t) => {
      nz(t, { f: 1900, q: 1, dur: 0.02, g: 0.4 });
      tn(t, { f: 520, f2: 430, dur: 0.03, g: 0.07 });
    },
    open: (t) => nz(t, { f: 500, f2: 2600, dur: 0.13, g: 0.14, type: 'lowpass', q: 0.7 }),
    close: (t) => nz(t, { f: 2600, f2: 500, dur: 0.11, g: 0.12, type: 'lowpass', q: 0.7 }),
    detent: (t) => nz(t, { f: 4600, q: 3, dur: 0.006, g: 0.18 }),
    select: (t) => {
      nz(t, { f: 2800, q: 1.2, dur: 0.01, g: 0.28 });
      tn(t, { f: 1320, dur: 0.03, g: 0.025 });
    },
    fav: (t) => {
      tn(t, { f: 880, dur: 0.07, g: 0.05 });
      tn(t + 0.05, { f: 1320, dur: 0.09, g: 0.04 });
    },
    trash: (t) => nz(t, { f: 900, f2: 220, dur: 0.16, g: 0.2, type: 'lowpass' }),
    done: (t) => {
      tn(t, { f: 660, dur: 0.09, g: 0.05 });
      tn(t + 0.07, { f: 990, dur: 0.14, g: 0.045 });
    }
  },
  click: {
    tick: (t) => {
      nz(t, { f: 5200, q: 4, dur: 0.007, g: 0.5 });
      tn(t + 0.003, { f: 240, f2: 160, dur: 0.025, g: 0.12 });
    },
    tap: (t) => {
      nz(t, { f: 4200, q: 3, dur: 0.008, g: 0.45 });
      nz(t + 0.035, { f: 3000, q: 3, dur: 0.006, g: 0.25 });
    },
    open: (t) => {
      nz(t, { f: 4800, q: 4, dur: 0.006, g: 0.4 });
      tn(t, { f: 660, f2: 990, dur: 0.08, g: 0.04, w: 'triangle' });
    },
    close: (t) => {
      nz(t, { f: 4200, q: 4, dur: 0.006, g: 0.35 });
      tn(t, { f: 990, f2: 620, dur: 0.07, g: 0.035, w: 'triangle' });
    },
    detent: (t) => nz(t, { f: 6400, q: 6, dur: 0.004, g: 0.28 }),
    select: (t) => {
      nz(t, { f: 5600, q: 5, dur: 0.005, g: 0.35 });
      tn(t, { f: 1760, dur: 0.02, g: 0.02, w: 'square' });
    },
    fav: (t) => {
      tn(t, { f: 1046, dur: 0.05, g: 0.04, w: 'triangle' });
      tn(t + 0.06, { f: 1568, dur: 0.07, g: 0.035, w: 'triangle' });
    },
    trash: (t) => {
      nz(t, { f: 3000, q: 2, dur: 0.01, g: 0.3 });
      tn(t, { f: 400, f2: 120, dur: 0.12, g: 0.08 });
    },
    done: (t) => {
      tn(t, { f: 1046, dur: 0.06, g: 0.04, w: 'triangle' });
      tn(t + 0.08, { f: 1568, dur: 0.1, g: 0.04, w: 'triangle' });
    }
  },
  felt: {
    tick: (t) => {
      tn(t, { f: 190, f2: 110, dur: 0.05, g: 0.32 });
      nz(t, { f: 900, dur: 0.02, g: 0.18, type: 'lowpass' });
    },
    tap: (t) => {
      tn(t, { f: 150, f2: 90, dur: 0.07, g: 0.38 });
      nz(t, { f: 1200, dur: 0.025, g: 0.2, type: 'lowpass' });
    },
    open: (t) => {
      tn(t, { f: 120, f2: 220, dur: 0.12, g: 0.22 });
      nz(t, { f: 300, f2: 1400, dur: 0.14, g: 0.1, type: 'lowpass' });
    },
    close: (t) => {
      tn(t, { f: 220, f2: 110, dur: 0.11, g: 0.22 });
      nz(t, { f: 1400, f2: 300, dur: 0.12, g: 0.09, type: 'lowpass' });
    },
    detent: (t) => tn(t, { f: 260, f2: 200, dur: 0.018, g: 0.16 }),
    select: (t) => {
      tn(t, { f: 210, f2: 150, dur: 0.04, g: 0.26 });
      nz(t, { f: 1600, dur: 0.012, g: 0.1 });
    },
    fav: (t) => {
      tn(t, { f: 392, dur: 0.08, g: 0.1 });
      tn(t + 0.06, { f: 587, dur: 0.1, g: 0.08 });
    },
    trash: (t) => {
      tn(t, { f: 140, f2: 60, dur: 0.18, g: 0.3 });
      nz(t, { f: 700, f2: 150, dur: 0.16, g: 0.15, type: 'lowpass' });
    },
    done: (t) => {
      tn(t, { f: 392, dur: 0.1, g: 0.1 });
      tn(t + 0.09, { f: 523, dur: 0.14, g: 0.09 });
    }
  }
};

// A video or audio file playing anywhere in the window keeps the UI quiet
function mediaPlaying() {
  for (const el of document.querySelectorAll('video, audio')) {
    if (!el.paused && !el.ended && !el.muted && el.volume > 0) return true;
  }
  return false;
}

let lastAt = 0;
let lastDetent = 0;

// Play one sound: tick, tap, open, close, detent, select, fav, trash or done. `preview` plays it even when sounds
// are off (the buttons in Settings > Sound).
export function playSound(name, { preview = false } = {}) {
  if (!preview && (!settings.enabled || settings.volume <= 0)) return;
  if (!preview && mediaPlaying()) return;
  const kit = KITS[settings.kit] || KITS.soft;
  if (!kit[name] || !audio()) return;
  const now = ctx.currentTime;
  if (name === 'detent') {
    if (now - lastDetent < 0.028) return;
    lastDetent = now;
  }
  lastAt = performance.now();
  master.gain.value = settings.volume * settings.volume * 0.5;
  try {
    kit[name](now + 0.001);
  } catch {
    /* a sound that fails is just skipped */
  }
}

// One quiet tap for any button or card click, unless the click already made its own sound (a star, a delete...).
// Runs after React's own handlers, which is why the click listener sits on window in the bubble phase.
let installed = false;
export function installUiSounds() {
  if (installed) return;
  installed = true;
  window.addEventListener('click', (e) => {
    if (!settings.enabled || e.detail > 1 || performance.now() - lastAt < 40) return;
    const el = e.target instanceof Element ? e.target : null;
    if (!el || el.closest('[data-snd="off"]')) return;
    const btn = el.closest('button, [role="button"], [role="switch"], [role="tab"], input[type="checkbox"]');
    if (!btn) {
      if (el.closest('.asset-card, .details-row')) playSound('select');
      return;
    }
    if (btn.disabled) return;
    const toggle = btn.matches('[aria-pressed], [aria-checked], [role="switch"], [role="tab"], input[type="checkbox"]');
    playSound(toggle ? 'tick' : 'tap');
  });
  // the thumbnail size and Settings sliders step with a faint detent (the viewers' scrub bars stay quiet)
  window.addEventListener('input', (e) => {
    const el = e.target;
    if (el instanceof HTMLInputElement && el.type === 'range' && el.closest('.filter-dock, .modal-card')) {
      playSound('detent');
    }
  });
}
