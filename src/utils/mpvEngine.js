// mpv video engine for the full video viewer (docs/MPV.md).
//
// libmpv (an LGPL build, loaded at run time from the `lib` folder next to the exe) draws the video into the main
// window, underneath the web page. The page then makes the viewer's stage, and everything behind it, see-through, so
// the video shows in that hole while the header, transport, burn-ins and guides stay ordinary HTML on top.
//
// MpvMedia mimics the small part of HTMLVideoElement that VideoPlayer uses (currentTime, duration, paused, play(),
// pause(), playbackRate, volume, muted, videoWidth / videoHeight and the loadedmetadata, timeupdate, play, pause,
// ended and error events), so the viewer's transport, loops, frame steps and shortcuts work the same on both engines.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { save as saveDialog } from '@tauri-apps/plugin-dialog';

// ---------- Settings > Video engine, remembered between runs ----------

const STORAGE_KEY = 'cg_artist_video_engine';
export const ENGINES = ['mpv', 'builtin'];
// Off by default: the built-in player stays the default until the user picks mpv in Settings > Video engine
const DEFAULT_SETTINGS = { engine: 'builtin' };

function cleanSettings(raw) {
  const saved = raw && typeof raw === 'object' ? raw : {};
  return { engine: ENGINES.includes(saved.engine) ? saved.engine : DEFAULT_SETTINGS.engine };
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
const notify = () => listeners.forEach((l) => l());
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function setVideoEngineSettings(patch) {
  settings = cleanSettings({ ...settings, ...patch });
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable: the choice just won't be remembered */
  }
  notify();
}

export function useVideoEngineSettings() {
  return useSyncExternalStore(subscribe, () => settings);
}

// ---------- Can mpv run here? ----------

// { available, missing } from the backend, asked once. The portable exe and non-Windows builds answer false.
let statusPromise = null;
let lastStatus = null;
// Set when mpv failed to start in this run (a DLL that won't load, a GPU it can't use): the viewer stays on the
// built-in player until the app restarts, so one failure doesn't repeat on every file.
let failedThisRun = null;

export function getMpvStatus() {
  if (!statusPromise) {
    statusPromise = (isTauri() ? invoke('mpv_status') : Promise.resolve({ available: false, missing: ['not-tauri'] }))
      .catch((err) => ({ available: false, missing: [String(err)] }))
      .then((s) => {
        lastStatus = s;
        notify();
        return s;
      });
  }
  return statusPromise;
}

export function useMpvStatus() {
  const status = useSyncExternalStore(subscribe, () => lastStatus);
  useEffect(() => {
    getMpvStatus();
  }, []);
  return { status, failed: useSyncExternalStore(subscribe, () => failedThisRun) };
}

function markFailed(reason) {
  failedThisRun = String(reason || 'mpv failed to start');
  console.error('mpv engine:', failedThisRun);
  notify();
}

// Which engine the viewer should use: 'mpv', 'builtin', or 'pending' while the backend is still being asked
// (the viewer waits a moment rather than start a <video> and swap it out).
export function useVideoEngine(floating) {
  const { engine } = useVideoEngineSettings();
  const { status, failed } = useMpvStatus();
  if (floating || engine !== 'mpv' || failed) return 'builtin';
  if (!status) return 'pending';
  return status.available ? 'mpv' : 'builtin';
}

// ---------- The plugin's commands (tauri-plugin-libmpv) ----------

const label = () => getCurrentWindow().label;
const mpvCommand = (name, args = []) => invoke('plugin:libmpv|command', { name, args, windowLabel: label() });
const mpvSet = (name, value) => invoke('plugin:libmpv|set_property', { name, value, windowLabel: label() });
const mpvGet = (name, format) => invoke('plugin:libmpv|get_property', { name, format, windowLabel: label() });

const OBSERVED = {
  pause: 'flag',
  'time-pos': 'double',
  duration: 'double',
  'eof-reached': 'flag',
  speed: 'double',
  volume: 'double',
  mute: 'flag'
};

const INITIAL_OPTIONS = {
  vo: 'gpu-next',
  // Copy-back decoding, so the exposure and channel filters below can run on any file
  hwdec: 'auto-copy-safe',
  'keep-open': 'yes',
  'force-window': 'yes',
  idle: 'yes',
  pause: 'yes',
  // Exact seeks, so frame steps and the scrubber land on real frames
  'hr-seek': 'yes',
  'hr-seek-framedrop': 'no',
  // The web page owns every key and click
  osc: 'no',
  'osd-level': 0,
  'input-default-bindings': 'no',
  'input-vo-keyboard': 'no',
  'input-cursor': 'no',
  'cursor-autohide': 'no',
  'background-color': '#000000',
  // No mpv config, scripts or saved positions from the user's own mpv install
  config: 'no',
  'load-scripts': 'no',
  'save-position-on-quit': 'no',
  'resume-playback': 'no',
  'audio-display': 'no'
};

// ---------- MpvMedia: the <video>-like object VideoPlayer drives ----------

let owner = null; // only one viewer can hold the window's mpv at a time

export class MpvMedia extends EventTarget {
  constructor() {
    super();
    this._time = 0;
    this._duration = NaN;
    this._paused = true;
    this._rate = 1;
    this._volume = 1;
    this._muted = false;
    this._w = 0;
    this._h = 0;
    this._eof = false;
    this._ready = false;
    this._unlisten = null;
    this._closed = false;
    this._path = null;
    this._seekTarget = null;
    this._seekBusy = false;
  }

  // Start mpv in this window. Rejects when the DLLs won't load; the caller then falls back to the built-in player.
  async open() {
    if (owner && owner !== this) await owner.close();
    owner = this;
    this._unlisten = await listen(`mpv-event-${label()}`, (e) => this._onEvent(e.payload));
    try {
      await invoke('plugin:libmpv|init', {
        mpvConfig: { initialOptions: INITIAL_OPTIONS, observedProperties: OBSERVED },
        windowLabel: label()
      });
    } catch (err) {
      this._unlisten?.();
      this._unlisten = null;
      if (owner === this) owner = null;
      markFailed(err);
      throw err;
    }
    this._ready = true;
  }

  async load(path) {
    if (!this._ready || this._closed) return;
    this._path = path;
    this._w = 0;
    this._h = 0;
    this._duration = NaN;
    this._time = 0;
    this._eof = false;
    await mpvSet('pause', true).catch(() => {});
    await mpvCommand('loadfile', [path, 'replace']);
  }

  async close() {
    if (this._closed) return;
    this._closed = true;
    this._unlisten?.();
    this._unlisten = null;
    if (owner === this) owner = null;
    if (this._ready) await invoke('plugin:libmpv|destroy', { windowLabel: label() }).catch(() => {});
  }

  _emit(type) {
    this.dispatchEvent(new Event(type));
  }

  async _onEvent(ev) {
    if (!ev || this._closed) return;
    switch (ev.event) {
      case 'property-change':
        this._onProperty(ev.name, ev.data);
        break;
      case 'file-loaded': {
        const [duration, w, h] = await Promise.all([
          mpvGet('duration', 'double').catch(() => null),
          mpvGet('width', 'int64').catch(() => null),
          mpvGet('height', 'int64').catch(() => null)
        ]);
        if (this._closed) return;
        if (typeof duration === 'number') this._duration = duration;
        this._w = w || 0;
        this._h = h || 0;
        this._emit('loadedmetadata');
        break;
      }
      case 'video-reconfig': {
        // The size can arrive after file-loaded for some containers
        const [w, h] = await Promise.all([mpvGet('width', 'int64').catch(() => null), mpvGet('height', 'int64').catch(() => null)]);
        if (this._closed || !w || !h || (w === this._w && h === this._h)) return;
        this._w = w;
        this._h = h;
        this._emit('loadedmetadata');
        break;
      }
      case 'end-file':
        if (ev.reason === 'error') this._emit('error');
        break;
      default:
        break;
    }
  }

  _onProperty(name, data) {
    switch (name) {
      case 'pause': {
        const was = this._paused;
        this._paused = !!data;
        if (was !== this._paused) this._emit(this._paused ? 'pause' : 'play');
        break;
      }
      case 'time-pos':
        if (typeof data === 'number') {
          this._time = data;
          this._emit('timeupdate');
        }
        break;
      case 'duration':
        if (typeof data === 'number') this._duration = data;
        break;
      case 'eof-reached': {
        const was = this._eof;
        this._eof = !!data;
        if (this._eof && !was) this._emit('ended');
        break;
      }
      case 'speed':
        if (typeof data === 'number') this._rate = data;
        break;
      case 'volume':
        if (typeof data === 'number') this._volume = data / 100;
        break;
      case 'mute':
        this._muted = !!data;
        break;
      default:
        break;
    }
  }

  // ---- HTMLVideoElement-like surface ----

  get currentTime() {
    return this._time;
  }
  set currentTime(t) {
    const time = Math.max(0, Number(t) || 0);
    this._time = time;
    this._eof = false;
    this._seek(time);
  }

  // Scrubbing sends many seeks; only the newest one waits behind the one mpv is doing
  async _seek(time) {
    this._seekTarget = time;
    if (this._seekBusy) return;
    this._seekBusy = true;
    try {
      while (this._seekTarget !== null && !this._closed) {
        const target = this._seekTarget;
        this._seekTarget = null;
        await mpvCommand('seek', [target, 'absolute+exact']).catch(() => {});
      }
    } finally {
      this._seekBusy = false;
    }
  }

  get duration() {
    return this._duration;
  }
  get paused() {
    return this._paused;
  }
  get ended() {
    return this._eof;
  }
  get videoWidth() {
    return this._w;
  }
  get videoHeight() {
    return this._h;
  }

  get playbackRate() {
    return this._rate;
  }
  set playbackRate(r) {
    this._rate = Number(r) || 1;
    mpvSet('speed', this._rate).catch(() => {});
  }

  get volume() {
    return this._volume;
  }
  set volume(v) {
    this._volume = Math.max(0, Math.min(1, Number(v) || 0));
    mpvSet('volume', Math.round(this._volume * 100)).catch(() => {});
  }

  get muted() {
    return this._muted;
  }
  set muted(m) {
    this._muted = !!m;
    mpvSet('mute', this._muted).catch(() => {});
  }

  async play() {
    if (this._eof || (Number.isFinite(this._duration) && this._time >= this._duration - 0.001)) {
      this._eof = false;
      await mpvCommand('seek', [0, 'absolute+exact']).catch(() => {});
    }
    this._paused = false;
    await mpvSet('pause', false);
  }

  pause() {
    this._paused = true;
    mpvSet('pause', true).catch(() => {});
  }

  // ---- Viewer extras ----

  // Where the video goes: the stage's box, as fractions of the window's page area
  setRect(rect) {
    const W = window.innerWidth || 1;
    const H = window.innerHeight || 1;
    const clamp = (v) => Math.max(0, Math.min(1, v));
    invoke('plugin:libmpv|set_video_margin_ratio', {
      ratio: {
        left: clamp(rect.left / W),
        top: clamp(rect.top / H),
        right: clamp((W - rect.right) / W),
        bottom: clamp((H - rect.bottom) / H)
      },
      windowLabel: label()
    }).catch(() => {});
  }

  // Fit mode and zoom, as close to the built-in player's CSS sizing as mpv allows (no scrolling: big zooms crop)
  setFit(fitMode, zoom, stageW, stageH) {
    const vw = this._w;
    const vh = this._h;
    let unscaled = false;
    let keepAspect = true;
    let factor = 1; // relative to mpv's own "fit inside" size
    if (vw > 0 && vh > 0 && stageW > 0 && stageH > 0) {
      const contain = Math.min(stageW / vw, stageH / vh);
      if (fitMode === 'width') factor = stageW / vw / contain;
      else if (fitMode === 'height') factor = stageH / vh / contain;
    }
    if (fitMode === '1:1' || fitMode === 'off') {
      unscaled = true;
      factor = 1;
    }
    if (fitMode === 'fill') keepAspect = false;
    const z = Math.log2(Math.max(0.01, factor * (zoom || 1)));
    mpvSet('video-unscaled', unscaled ? 'yes' : 'no').catch(() => {});
    mpvSet('keepaspect', keepAspect).catch(() => {});
    mpvSet('video-zoom', Number.isFinite(z) ? z : 0).catch(() => {});
  }

  // Exposure (EV) and channel solo, the same maths as the built-in player's SVG colour matrix
  setLook(channel, exposure) {
    const filters = [];
    const mix = {
      r: 'rr=1:rg=0:rb=0:gr=1:gg=0:gb=0:br=1:bg=0:bb=0',
      g: 'rr=0:rg=1:rb=0:gr=0:gg=1:gb=0:br=0:bg=1:bb=0',
      b: 'rr=0:rg=0:rb=1:gr=0:gg=0:gb=1:br=0:bg=0:bb=1',
      alpha: 'rr=0:rg=0:rb=0:ra=1:gr=0:gg=0:gb=0:ga=1:br=0:bg=0:bb=0:ba=1:aa=1',
      lum: 'rr=0.2126:rg=0.7152:rb=0.0722:gr=0.2126:gg=0.7152:gb=0.0722:br=0.2126:bg=0.7152:bb=0.0722'
    }[channel];
    if (mix) filters.push(`lavfi=[colorchannelmixer=${mix}]`);
    if (exposure) {
      const gain = Math.pow(2, exposure).toFixed(5);
      filters.push(`lavfi=[lutrgb=r=val*${gain}:g=val*${gain}:b=val*${gain}]`);
    }
    mpvSet('vf', filters.join(',')).catch((err) => console.warn('mpv look filter:', err));
  }

  // Frame grab through mpv (it has the decoded, filtered frame; the page can't read the native video)
  async screenshot(defaultFilename) {
    const filePath = await saveDialog({
      defaultPath: defaultFilename,
      filters: [{ name: 'PNG Image (*.png)', extensions: ['png'] }]
    });
    if (!filePath) return { success: false, cancelled: true };
    await mpvSet('screenshot-format', 'png').catch(() => {});
    await mpvCommand('screenshot-to-file', [filePath, 'video']);
    return { success: true, path: filePath };
  }
}

// ---------- See-through page around the stage ----------

const HOLE = 'mpv-hole';
const HOLE_PSEUDO = 'mpv-hole-pseudo';

// Make the stage and everything painted behind it transparent, so mpv's video (under the page) shows through.
// Gaps between panels that used to show an ancestor's background get it back from one backdrop layer, painted under
// the whole page with the stage's box cut out of it, so only the stage shows mpv.
// Returns { update(rect), restore() }.
export function punchHole(stage) {
  const touched = new Set();
  const pageColor = getComputedStyle(document.body).backgroundColor || '#000';
  const mark = (el) => {
    if (!el || touched.has(el)) return;
    touched.add(el);
    el.classList.add(HOLE);
    for (const pseudo of ['::before', '::after']) {
      const cs = getComputedStyle(el, pseudo);
      if (cs.content !== 'none' && (cs.position === 'absolute' || cs.position === 'fixed')) {
        el.classList.add(HOLE_PSEUDO);
        break;
      }
    }
  };

  // Layers painted below the stage that are not its ancestors (a theme's backdrop, a texture): found at a few
  // points inside the stage, everything listed after the stage is underneath it
  const r = stage.getBoundingClientRect();
  const below = [];
  for (const [fx, fy] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) {
    const stack = document.elementsFromPoint(r.left + r.width * fx, r.top + r.height * fy);
    const at = stack.indexOf(stage);
    if (at >= 0) below.push(...stack.slice(at + 1));
  }

  mark(stage);
  for (let el = stage.parentElement; el; el = el.parentElement) mark(el);
  below.forEach(mark);

  const backdrop = document.createElement('div');
  backdrop.className = 'mpv-backdrop';
  backdrop.style.background = pageColor;
  document.body.prepend(backdrop);
  document.documentElement.classList.add('mpv-on');

  const update = (rect) => {
    const x = Math.round(rect.left);
    const y = Math.round(rect.top);
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    backdrop.style.setProperty('--hole-x', `${x}px`);
    backdrop.style.setProperty('--hole-y', `${y}px`);
    backdrop.style.setProperty('--hole-w', `${w}px`);
    backdrop.style.setProperty('--hole-h', `${h}px`);
  };
  update(r);

  return {
    update,
    restore() {
      backdrop.remove();
      document.documentElement.classList.remove('mpv-on');
      touched.forEach((el) => el.classList.remove(HOLE, HOLE_PSEUDO));
    }
  };
}

// ---------- Hook: one mpv player for one viewer ----------

// Starts mpv for `path` while `active`, keeps the video on the stage, and hands the MpvMedia to `onMedia`
// (VideoPlayer puts it in videoRef). `handlersRef.current` holds the viewer's latest event handlers.
export function useMpvPlayer({ active, path, stageRef, handlersRef, onMedia }) {
  const [media, setMedia] = useState(null);

  // One mpv instance for the viewer's life
  useEffect(() => {
    if (!active) return undefined;
    const m = new MpvMedia();
    let cancelled = false;
    const forward = (type) => () => handlersRef.current?.[type]?.();
    const types = ['loadedmetadata', 'timeupdate', 'play', 'pause', 'ended', 'error'];
    const fns = types.map((t) => [t, forward(t)]);
    fns.forEach(([t, fn]) => m.addEventListener(t, fn));
    m.open()
      .then(() => {
        if (cancelled) {
          m.close();
          return;
        }
        setMedia(m);
        onMedia?.(m);
      })
      .catch(() => {
        /* markFailed already switched the viewer to the built-in player */
      });
    return () => {
      cancelled = true;
      fns.forEach(([t, fn]) => m.removeEventListener(t, fn));
      onMedia?.(null, m);
      setMedia(null);
      m.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // A new file in the same viewer
  useEffect(() => {
    if (media && path) media.load(path).catch((err) => console.error('mpv load:', err));
  }, [media, path]);

  // The stage's box, kept in step with layout, window size and full screen
  useEffect(() => {
    const stage = stageRef.current;
    if (!media || !stage) return undefined;
    const hole = punchHole(stage);
    const update = () => {
      const rect = stage.getBoundingClientRect();
      media.setRect(rect);
      hole.update(rect);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(stage);
    window.addEventListener('resize', update);
    document.addEventListener('fullscreenchange', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
      document.removeEventListener('fullscreenchange', update);
      hole.restore();
    };
  }, [media, stageRef]);

  return media;
}
