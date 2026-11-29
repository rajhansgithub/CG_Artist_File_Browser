// The players behind the hover preview (see hoverPreview.js). One engine plays one file inside one tile.
//
// Every engine has the same small shape, so the controller treats them alike:
//   node        the element that is put over the tile's picture
//   scrubbable  false for pictures that only loop (the strip is hidden)
//   segments    how many ticks the strip shows (0 = a fine row of ticks)
//   open()      loads enough to show the first picture; rejects when the file cannot be played
//   update(now) called every frame while the preview is showing
//   play() pause() scrub(fraction) step(direction)
//   position()  0 to 1, label() the text for the chips, index() the page or picture shown (or -1)
//   destroy()   gives every resource back
// Everything is built only when a preview starts and torn down when it ends.
import { SequenceFrameLoader } from './sequenceFrameLoader';
import { openPdfDocument } from './pdfLoader';
import { getFileBuffer } from './thumbnailService';
import { toStreamUrl } from './formatHelpers';

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const pad2 = (n) => String(Math.max(0, Math.floor(n))).padStart(2, '0');

class StoppedError extends Error {
  constructor() {
    super('The preview was stopped');
    this.name = 'AbortError';
  }
}

// Fills the tile the way the thumbnail does: edge to edge, or whole inside it for a very thin or wide picture
function fillTile(node, fit) {
  node.style.cssText = `position:absolute;inset:0;width:100%;height:100%;object-fit:${fit === 'contain' ? 'contain' : 'cover'};display:block;animation:none;pointer-events:none;`;
}

// The app's accent colour, read once so canvases can paint with it
function accentColor() {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
  return value || '#0a84ff';
}

class Engine {
  constructor(options) {
    this.options = options;
    this.item = options.item;
    this.node = null;
    this.scrubbable = true;
    this.segments = 0;
    this.destroyed = false;
  }

  // Called after every wait: stops the loading as soon as the preview has ended
  alive() {
    if (this.destroyed || this.options.signal.aborted) throw new StoppedError();
  }

  async open() {}
  update() {}
  play() {}
  pause() {}
  scrub() {}
  step() {}
  position() {
    return 0;
  }
  index() {
    return -1;
  }
  label() {
    return { chip: '', bubble: '' };
  }
  dispose() {}

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.dispose();
  }
}

// ---------- Video ----------

// The same SMPTE-style frame rate the video player starts with; the file's own rate is not known to the webview
const VIDEO_FPS = 24;
const VIDEO_LOAD_TIMEOUT_MS = 10000;

class VideoEngine extends Engine {
  async open() {
    const video = document.createElement('video');
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.loop = true;
    video.preload = 'metadata';
    video.disablePictureInPicture = true;
    fillTile(video, this.options.fit);
    // Shown once it has a picture, so the thumbnail stays until then
    video.style.opacity = '0';
    this.node = video;
    this.video = video;
    this.cursor = null; // seconds while scrubbing or stepping, else the video's own clock
    this.pending = null;

    const reveal = () => {
      video.style.opacity = '1';
    };
    video.addEventListener('loadeddata', reveal);
    video.addEventListener('seeked', () => {
      reveal();
      // A seek asked for while another was running goes next, so scrubbing never queues up
      if (this.pending !== null) {
        const t = this.pending;
        this.pending = null;
        video.currentTime = t;
      }
    });

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('The video took too long to load')), VIDEO_LOAD_TIMEOUT_MS);
      video.addEventListener(
        'loadedmetadata',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true }
      );
      video.addEventListener(
        'error',
        () => {
          clearTimeout(timer);
          reject(new Error('This video cannot be played here'));
        },
        { once: true }
      );
      video.src = toStreamUrl(this.item.path);
    });
    this.alive();
    // A file whose picture cannot be decoded here (some codecs) has no size: nothing to show
    if (!video.videoWidth) throw new Error('This video has no picture the app can show');
    // A problem after it started (the file went away, a bad frame) ends the preview and the picture comes back
    video.addEventListener('error', () => this.options.onError?.());
    this.duration = video.duration;
    this.scrubbable = Number.isFinite(this.duration) && this.duration > 0;
  }

  time() {
    return this.cursor ?? this.video.currentTime;
  }

  seekTo(t) {
    const target = clamp(t, 0, Math.max(0, this.duration - 0.001));
    this.cursor = target;
    if (this.video.seeking) this.pending = target;
    else this.video.currentTime = target;
  }

  play() {
    this.cursor = null;
    this.pending = null;
    this.video.play().catch(() => {});
  }

  pause() {
    this.video.pause();
  }

  scrub(fraction) {
    this.seekTo(fraction * this.duration);
  }

  step(direction) {
    this.video.pause();
    this.seekTo((Math.round(this.time() * VIDEO_FPS) + direction) / VIDEO_FPS);
  }

  position() {
    return this.duration > 0 ? clamp(this.time() / this.duration, 0, 1) : 0;
  }

  label() {
    // seconds:frames, like the video player's timecode without the hours and minutes
    const t = this.time();
    const text = `${pad2(t)}:${pad2((t % 1) * VIDEO_FPS)}`;
    return { chip: text, bubble: text };
  }

  dispose() {
    const video = this.video;
    if (!video) return;
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.remove();
  }
}

// ---------- Audio ----------

// Longer files are streamed instead of decoded, so a long recording never fills memory
const MAX_DECODE_BYTES = 32 * 1024 * 1024;
const WAVE_BARS = 72;
const GRAIN_SECONDS = 0.09;
const AUDIO_STEP_SECONDS = 0.1;

let sharedAudio = null;

// One audio context for the whole app, made on the first sound and kept; a browser only allows a few
function audioContext() {
  if (!sharedAudio) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return null;
    const context = new Context();
    const master = context.createGain();
    master.gain.value = 0.8;
    master.connect(context.destination);
    sharedAudio = { context, master };
  }
  return sharedAudio;
}

// The loudest sample in each of `bars` equal blocks, as 0 to 1
function wavePeaks(buffer, bars) {
  const peaks = new Array(bars).fill(0);
  const block = Math.max(1, Math.floor(buffer.length / bars));
  const stride = Math.max(1, Math.floor(block / 256));
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let bar = 0; bar < bars; bar++) {
      let top = peaks[bar];
      const end = Math.min(data.length, (bar + 1) * block);
      for (let i = bar * block; i < end; i += stride) {
        const v = Math.abs(data[i]);
        if (v > top) top = v;
      }
      peaks[bar] = top;
    }
  }
  const loudest = Math.max(...peaks, 0.0001);
  return peaks.map((v) => v / loudest);
}

class AudioEngine extends Engine {
  async open() {
    const canvas = document.createElement('canvas');
    const scale = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(48, Math.round(this.options.width * scale));
    canvas.height = Math.max(32, Math.round(this.options.height * scale));
    fillTile(canvas, 'cover');
    this.node = canvas;
    this.accent = accentColor();
    this.pos = 0;
    this.base = 0;
    this.clockStart = 0;
    this.playing = false;
    this.lastGrain = { t: 0, pos: -1 };
    this.sound = !!this.options.sound;
    this.source = null;

    const audio = audioContext();
    // Decoded once, so playing, scrubbing and the waveform all work from memory. A long file is streamed instead.
    if (audio && this.item.size > 0 && this.item.size <= MAX_DECODE_BYTES) {
      try {
        const bytes = await getFileBuffer(this.item.path);
        this.alive();
        this.buffer = await audio.context.decodeAudioData(bytes);
        this.alive();
        this.duration = this.buffer.duration;
        this.peaks = wavePeaks(this.buffer, WAVE_BARS);
      } catch (err) {
        if (err?.name === 'AbortError') throw err;
        this.buffer = null;
      }
    }
    if (!this.buffer) await this.openStream();
    this.alive();
    if (this.sound && audio) audio.context.resume().catch(() => {});
    this.paint();
  }

  // The file is played by an <audio> element: no waveform, scrubbing plays short bursts
  async openStream() {
    const element = new Audio();
    element.preload = 'metadata';
    element.loop = true;
    this.element = element;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('The audio took too long to load')), VIDEO_LOAD_TIMEOUT_MS);
      element.addEventListener(
        'loadedmetadata',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true }
      );
      element.addEventListener(
        'error',
        () => {
          clearTimeout(timer);
          reject(new Error('This audio cannot be played here'));
        },
        { once: true }
      );
      element.src = toStreamUrl(this.item.path);
    });
    this.duration = Number.isFinite(element.duration) && element.duration > 0 ? element.duration : 1;
    this.peaks = null;
  }

  fadeOut(source, gain) {
    const { context } = sharedAudio;
    const t = context.currentTime;
    try {
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + 0.04);
      source.stop(t + 0.06);
    } catch {
      /* already stopped */
    }
  }

  stopSource() {
    if (this.source) {
      this.fadeOut(this.source.node, this.source.gain);
      this.source = null;
    }
    if (this.element && !this.burst) this.element.pause();
  }

  // Plays from `offset` seconds, looping, or `length` seconds once (a grain, for scrubbing)
  startSource(offset, length) {
    if (!this.sound || !this.buffer || !sharedAudio) return null;
    const { context, master } = sharedAudio;
    const node = context.createBufferSource();
    const gain = context.createGain();
    const t = context.currentTime;
    node.buffer = this.buffer;
    gain.gain.setValueAtTime(0, t);
    if (length) {
      gain.gain.linearRampToValueAtTime(0.9, t + 0.008);
      gain.gain.linearRampToValueAtTime(0, t + length);
      node.start(0, clamp(offset, 0, Math.max(0, this.duration - length)), length + 0.02);
    } else {
      node.loop = true;
      gain.gain.linearRampToValueAtTime(1, t + 0.03);
      node.start(0, clamp(offset, 0, this.duration));
    }
    node.connect(gain).connect(master);
    return { node, gain };
  }

  play() {
    this.stopSource();
    this.playing = true;
    this.base = this.pos;
    this.clockStart = performance.now();
    if (this.buffer) {
      if (this.sound && sharedAudio) sharedAudio.context.resume().catch(() => {});
      this.source = this.startSource(this.pos);
    } else if (this.element && this.sound) {
      this.burst = false;
      this.element.currentTime = this.pos;
      this.element.play().catch(() => {});
    }
  }

  pause() {
    this.playing = false;
    this.stopSource();
  }

  // A short grain of sound at the new position, not more often than every 45 ms
  grain() {
    const now = performance.now();
    if (now - this.lastGrain.t < 45 || Math.abs(this.pos - this.lastGrain.pos) < 0.012) return;
    this.lastGrain = { t: now, pos: this.pos };
    if (this.buffer) {
      if (this.sound && sharedAudio) sharedAudio.context.resume().catch(() => {});
      const grain = this.startSource(this.pos, GRAIN_SECONDS);
      if (grain) setTimeout(() => this.fadeOut(grain.node, grain.gain), GRAIN_SECONDS * 1000 + 60);
    } else if (this.element && this.sound) {
      this.burst = true;
      this.element.currentTime = this.pos;
      this.element.play().catch(() => {});
      clearTimeout(this.burstTimer);
      this.burstTimer = setTimeout(() => {
        this.burst = false;
        if (!this.playing) this.element.pause();
      }, GRAIN_SECONDS * 1000);
    }
  }

  scrub(fraction) {
    this.pos = clamp(fraction * this.duration, 0, this.duration);
    this.grain();
  }

  step(direction) {
    this.pos = clamp(this.pos + direction * AUDIO_STEP_SECONDS, 0, this.duration);
    this.lastGrain.pos = -1;
    this.grain();
  }

  update(now) {
    if (this.playing) {
      // A streamed file with the sound on is timed by the <audio> element; otherwise a clock keeps the time
      this.pos = this.element && !this.buffer && this.sound
        ? this.element.currentTime
        : (this.base + (now - this.clockStart) / 1000) % this.duration;
    }
    this.paint();
  }

  // Waveform bars (or plain ticks for a streamed file); the part already played is in the accent colour
  paint() {
    const canvas = this.node;
    const bucket = Math.floor(this.position() * WAVE_BARS * 2);
    if (bucket === this.painted) return;
    this.painted = bucket;
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(8, 8, 10, 0.82)';
    ctx.fillRect(0, 0, width, height);
    const slot = width / WAVE_BARS;
    const lit = this.position() * WAVE_BARS;
    for (let i = 0; i < WAVE_BARS; i++) {
      const level = this.peaks ? Math.max(0.06, this.peaks[i]) : 0.12;
      const barHeight = Math.max(2, level * height * 0.5);
      ctx.fillStyle = i + 0.5 <= lit ? this.accent : 'rgba(255, 255, 255, 0.38)';
      ctx.fillRect(i * slot + slot * 0.2, (height - barHeight) / 2, slot * 0.6, barHeight);
    }
  }

  position() {
    return this.duration > 0 ? clamp(this.pos / this.duration, 0, 1) : 0;
  }

  label() {
    return { chip: `${this.pos.toFixed(1)} s`, bubble: `${this.pos.toFixed(2)} s` };
  }

  dispose() {
    clearTimeout(this.burstTimer);
    if (this.source) this.fadeOut(this.source.node, this.source.gain);
    this.source = null;
    if (this.element) {
      this.element.pause();
      this.element.removeAttribute('src');
      this.element.load();
    }
    this.buffer = null;
    // Nothing is playing, so the audio device is let go until the next preview
    sharedAudio?.context.suspend().catch(() => {});
  }
}

// ---------- Image sequences ----------

// Frames are decoded at full size, so the preview keeps far fewer of them than the player does
const SEQUENCE_CACHE_BYTES = 192 * 1024 * 1024;
const SEQUENCE_FPS_KEY = 'cg_artist_seq_fps';
const SEQUENCE_LOAD_TIMEOUT_MS = 15000;

class SequenceEngine extends Engine {
  async open() {
    const seq = this.item.sequence;
    if (!seq) throw new Error('Not an image sequence');
    this.seq = seq;
    // A missing frame holds the one before it, like the player
    const present = new Uint8Array(seq.slots);
    for (const n of seq.numbers) present[(n - seq.first) / seq.step] = 1;
    this.hold = new Int32Array(seq.slots);
    let last = 0;
    for (let i = 0; i < seq.slots; i++) {
      if (present[i]) last = i;
      this.hold[i] = last;
    }
    let fps = 0;
    try {
      fps = Number(localStorage.getItem(SEQUENCE_FPS_KEY));
    } catch {
      /* storage unavailable: the default rate is used */
    }
    this.fps = fps > 0 ? fps : 24;
    this.cur = 0;
    this.playing = false;
    this.clock = 0;
    this.drawn = -1;

    const canvas = document.createElement('canvas');
    fillTile(canvas, this.options.fit);
    this.node = canvas;

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('The first frame took too long')), SEQUENCE_LOAD_TIMEOUT_MS);
      this.loader = new SequenceFrameLoader(seq, {
        onFrame: (slot) => {
          if (slot === this.hold[this.cur]) {
            this.draw();
            clearTimeout(timer);
            resolve();
          }
        },
        onError: (slot, message) => {
          if (slot === this.hold[this.cur] && this.drawn < 0) {
            clearTimeout(timer);
            reject(new Error(message));
          }
        }
      });
      this.loader.budget = Math.min(this.loader.budget, SEQUENCE_CACHE_BYTES);
      this.refill();
    });
    this.alive();
  }

  draw() {
    const frame = this.loader?.get(this.hold[this.cur]);
    if (!frame) return false;
    const src = this.hold[this.cur];
    if (this.drawn === src) return true;
    const canvas = this.node;
    if (canvas.width !== frame.width || canvas.height !== frame.height) {
      canvas.width = frame.width;
      canvas.height = frame.height;
    }
    canvas.getContext('2d').drawImage(frame.bitmap, 0, 0);
    this.drawn = src;
    return true;
  }

  // Tells the loader what to decode next: the frame on show, then the ones playback will reach
  refill() {
    const loader = this.loader;
    const slots = this.seq.slots;
    const ahead = this.playing ? Math.max(8, Math.min(slots - 1, loader.capacity() - 4)) : Math.min(12, slots - 1);
    const wanted = [];
    const seen = new Set();
    const want = (slot) => {
      const src = this.hold[(slot + slots) % slots];
      if (!seen.has(src)) {
        seen.add(src);
        wanted.push(src);
      }
    };
    want(this.cur);
    for (let k = 1; k <= ahead; k++) want(this.cur + k);
    if (!this.playing) for (let k = 1; k <= 4; k++) want(this.cur - k);
    loader.setWanted(wanted, this.hold[this.cur]);
  }

  show(slot) {
    this.cur = clamp(slot, 0, this.seq.slots - 1);
    this.loader.retry(this.hold[this.cur]);
    this.draw();
    this.refill();
  }

  play() {
    this.playing = true;
    this.clock = performance.now();
    this.refill();
  }

  pause() {
    this.playing = false;
    this.refill();
  }

  // Plays at the clip's rate. When decoding falls behind it shows the newest frame that is ready, or waits for the next.
  update(now) {
    if (!this.playing) return;
    const slotMs = 1000 / this.fps;
    const owed = Math.floor((now - this.clock) / slotMs);
    if (owed < 1) return;
    for (let k = Math.min(owed, 8); k >= 1; k--) {
      const candidate = (this.cur + k) % this.seq.slots;
      if (this.loader.has(this.hold[candidate])) {
        this.show(candidate);
        this.clock = now;
        return;
      }
    }
    // Nothing ready yet: wait here and carry on the moment a frame arrives
    this.clock = now - slotMs;
  }

  scrub(fraction) {
    this.show(Math.floor(fraction * this.seq.slots));
  }

  step(direction) {
    this.show(this.cur + direction);
  }

  position() {
    return (this.cur + 0.5) / this.seq.slots;
  }

  label() {
    const number = this.seq.first + this.cur * this.seq.step;
    return { chip: String(number), bubble: `f ${number}` };
  }

  dispose() {
    this.loader?.dispose();
    this.loader = null;
  }
}

// ---------- Animated GIF and WebP ----------

// The original file in an <img>, which loops by itself. There is nothing to scrub.
class AnimatedEngine extends Engine {
  async open() {
    this.scrubbable = false;
    const img = new Image();
    fillTile(img, this.options.fit);
    img.src = toStreamUrl(this.item.path);
    this.node = img;
    await Promise.race([
      img.decode(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('The picture took too long to load')), VIDEO_LOAD_TIMEOUT_MS))
    ]);
    this.alive();
  }

  dispose() {
    if (this.node) {
      this.node.removeAttribute('src');
      this.node.remove();
    }
  }
}

// ---------- PDF ----------

const PDF_FLIP_MS = 800;
const PDF_MAX_CACHED = 40;
const PDF_MAX_SIDE = 1024;

class PdfEngine extends Engine {
  async open() {
    const pdf = await openPdfDocument(this.item.path);
    this.pdf = pdf;
    if (this.destroyed) {
      pdf.destroy().catch(() => {});
      throw new StoppedError();
    }
    this.pages = pdf.numPages;
    if (this.pages < 2) throw new Error('A one page document has nothing to flip');
    this.segments = this.pages <= 24 ? this.pages : 0;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    this.w = clamp(Math.round(this.options.width * scale), 32, PDF_MAX_SIDE);
    this.h = clamp(Math.round(this.options.height * scale), 32, PDF_MAX_SIDE);
    const canvas = document.createElement('canvas');
    canvas.width = this.w;
    canvas.height = this.h;
    fillTile(canvas, 'cover');
    this.node = canvas;
    // Pages are rendered once each at the tile's own size and kept only while this file is hovered
    this.cache = new Map();
    this.bad = new Set();
    this.cur = 0;
    this.wanted = 0;
    this.playing = false;
    this.flipAt = 0;
    this.rendering = false;
    await this.renderPage(0);
    this.alive();
    this.paintPage(0);
  }

  async renderPage(index) {
    const page = await this.pdf.getPage(index + 1);
    this.alive();
    const base = page.getViewport({ scale: 1 });
    const scale = Math.max(this.w / base.width, this.h / base.height);
    const viewport = page.getViewport({
      scale,
      offsetX: (this.w - base.width * scale) / 2,
      offsetY: (this.h - base.height * scale) / 2
    });
    const canvas = document.createElement('canvas');
    canvas.width = this.w;
    canvas.height = this.h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, this.w, this.h);
    this.task = page.render({ canvasContext: ctx, viewport });
    await this.task.promise;
    this.task = null;
    this.alive();
    if (this.cache.size >= PDF_MAX_CACHED) {
      const oldest = [...this.cache.keys()].find((key) => key !== this.cur);
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(index, canvas);
  }

  paintPage(index) {
    const canvas = this.cache.get(index);
    if (!canvas) return;
    this.node.getContext('2d').drawImage(canvas, 0, 0);
  }

  // Renders what is wanted, then (while flipping) the page after it, one at a time
  async pump() {
    if (this.rendering || this.destroyed) return;
    const next = (this.wanted + 1) % this.pages;
    let target = this.wanted;
    if (this.cache.has(target) || this.bad.has(target)) target = this.playing ? next : -1;
    if (target < 0 || this.cache.has(target) || this.bad.has(target)) return;
    this.rendering = true;
    try {
      await this.renderPage(target);
    } catch (err) {
      if (this.destroyed) return;
      this.bad.add(target);
    }
    this.rendering = false;
    if (this.destroyed) return;
    if (this.wanted === target) this.paintPage(target);
    this.pump();
  }

  goTo(index) {
    this.cur = clamp(index, 0, this.pages - 1);
    this.wanted = this.cur;
    if (this.cache.has(this.cur)) this.paintPage(this.cur);
    this.pump();
  }

  play() {
    this.playing = true;
    this.flipAt = performance.now();
    this.pump();
  }

  pause() {
    this.playing = false;
  }

  update(now) {
    if (!this.playing || now - this.flipAt < PDF_FLIP_MS) return;
    this.flipAt = now;
    this.goTo((this.cur + 1) % this.pages);
  }

  scrub(fraction) {
    this.goTo(Math.floor(fraction * this.pages));
  }

  step(direction) {
    this.goTo(this.cur + direction);
  }

  position() {
    return (this.cur + 0.5) / this.pages;
  }

  index() {
    return this.cur;
  }

  label() {
    return { chip: `${this.cur + 1}/${this.pages}`, bubble: `p ${this.cur + 1} / ${this.pages}` };
  }

  dispose() {
    try {
      this.task?.cancel();
    } catch {
      /* already finished */
    }
    this.pdf?.destroy().catch(() => {});
    this.pdf = null;
    this.cache?.clear();
  }
}

// ---------- Folder pictures ----------

const FOLDER_FLIP_MS = 700;

// Cycles through the pictures the folder tile already shows (up to four), one full tile at a time
class FolderEngine extends Engine {
  async open() {
    const urls = (this.options.peekUrls || []).slice(0, 4);
    if (urls.length < 2) throw new Error('Not enough pictures to cycle');
    this.count = urls.length;
    this.segments = urls.length;
    const holder = document.createElement('div');
    holder.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
    this.pictures = urls.map((url) => {
      const img = new Image();
      fillTile(img, 'cover');
      img.src = url;
      img.style.visibility = 'hidden';
      holder.appendChild(img);
      return img;
    });
    this.node = holder;
    await Promise.all(this.pictures.map((img) => img.decode().catch(() => {})));
    this.alive();
    this.cur = 0;
    this.playing = false;
    this.flipAt = 0;
    this.showPicture(0);
  }

  showPicture(index) {
    this.cur = clamp(index, 0, this.count - 1);
    this.pictures.forEach((img, i) => {
      img.style.visibility = i === this.cur ? 'visible' : 'hidden';
    });
  }

  play() {
    this.playing = true;
    this.flipAt = performance.now();
  }

  pause() {
    this.playing = false;
  }

  update(now) {
    if (!this.playing || now - this.flipAt < FOLDER_FLIP_MS) return;
    this.flipAt = now;
    this.showPicture((this.cur + 1) % this.count);
  }

  scrub(fraction) {
    this.showPicture(Math.floor(fraction * this.count));
  }

  step(direction) {
    this.showPicture(this.cur + direction);
  }

  position() {
    return (this.cur + 0.5) / this.count;
  }

  index() {
    return this.cur;
  }

  label() {
    return { chip: `${this.cur + 1}/${this.count}`, bubble: `${this.cur + 1} / ${this.count}` };
  }

  dispose() {
    this.pictures?.forEach((img) => {
      img.removeAttribute('src');
      img.remove();
    });
    this.pictures = null;
  }
}

const ENGINES = {
  video: VideoEngine,
  audio: AudioEngine,
  sequence: SequenceEngine,
  animated: AnimatedEngine,
  pdf: PdfEngine,
  folder: FolderEngine
};

export function createEngine(kind, options) {
  const EngineClass = ENGINES[kind];
  if (!EngineClass) throw new Error(`No hover preview for ${kind}`);
  return new EngineClass(options);
}
