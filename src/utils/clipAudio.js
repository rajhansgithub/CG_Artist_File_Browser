// The sound of a video clip as samples, for the waveform and frequency views of the video compare.
// Rust streams and decodes the usual codecs (clip_audio.rs). Whatever it cannot read (Opus, for one) goes through the
// webview's own decoder, which needs the whole file in memory, so only up to a size.
import { toStreamUrl } from './assetLoader';

const MAX_WEBVIEW_BYTES = 300 * 1024 * 1024;
const MAX_BUCKETS = 16384;
const FALLBACK_RATE = 48000;
const RELEASE_DELAY_MS = 400; // long enough for a swap of A and B to keep both clips

export const SILENT = 'silent'; // the clip has no sound
export const UNKNOWN = 'unknown'; // it may have sound, but it cannot be drawn

const clips = new Map(); // path -> { refs, promise, jobId, settled }
let nextJob = 1;

// Loudest, quietest and average level of up to 16384 equal blocks. Everything drawn over time reads from these.
export function summarise(samples, rate) {
  const count = Math.max(1, Math.min(MAX_BUCKETS, Math.ceil(samples.length / 64)));
  const max = new Float32Array(count);
  const min = new Float32Array(count);
  const energy = new Float64Array(count + 1); // running total of the mean squares, so any span is one subtraction
  for (let b = 0; b < count; b++) {
    const start = Math.floor((b * samples.length) / count);
    const end = Math.max(start + 1, Math.floor(((b + 1) * samples.length) / count));
    let hi = -32768;
    let lo = 32767;
    let sum = 0;
    for (let i = start; i < end; i++) {
      const v = samples[i] || 0;
      if (v > hi) hi = v;
      if (v < lo) lo = v;
      sum += v * v;
    }
    max[b] = hi / 32768;
    min[b] = lo / 32768;
    energy[b + 1] = energy[b] + sum / (end - start) / (32768 * 32768);
  }
  return { state: 'ready', samples, rate, duration: samples.length / rate, buckets: count, max, min, energy };
}

async function decodeInRust(path, jobId) {
  const bytes = await window.electronAPI.decodeClipAudio(path, jobId);
  const rate = new DataView(bytes).getUint32(0, true);
  if (!rate) return { state: SILENT };
  return summarise(new Int16Array(bytes.slice(4)), rate);
}

async function decodeInWebview(asset) {
  if (asset.size > MAX_WEBVIEW_BYTES) return { state: UNKNOWN };
  const bytes = window.electronAPI?.readFileBuffer
    ? await window.electronAPI.readFileBuffer(asset.path)
    : await (await fetch(toStreamUrl(asset.path))).arrayBuffer();
  const buffer = await new OfflineAudioContext(1, 1, FALLBACK_RATE).decodeAudioData(bytes);
  const samples = new Int16Array(buffer.length);
  const channels = buffer.numberOfChannels;
  for (let c = 0; c < channels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) samples[i] += (Math.max(-1, Math.min(1, data[i])) * 32767) / channels;
  }
  return summarise(samples, buffer.sampleRate);
}

async function load(asset, entry) {
  if (window.electronAPI?.decodeClipAudio) {
    try {
      return await decodeInRust(asset.path, entry.jobId);
    } catch {
      if (entry.refs <= 0) return { state: UNKNOWN }; // dropped
    }
  }
  try {
    return await decodeInWebview(asset);
  } catch {
    return { state: UNKNOWN };
  }
}

// Ask for a clip's sound. Call releaseClipAudio with the same path when it is no longer shown.
export function acquireClipAudio(asset) {
  let entry = clips.get(asset.path);
  if (!entry) {
    entry = { refs: 0, jobId: `clip-audio-${nextJob++}`, settled: false };
    clips.set(asset.path, entry);
    entry.refs++;
    entry.promise = load(asset, entry).finally(() => {
      entry.settled = true;
    });
  } else {
    entry.refs++;
  }
  return entry.promise;
}

export function releaseClipAudio(path) {
  const entry = clips.get(path);
  if (!entry) return;
  entry.refs--;
  setTimeout(() => {
    if (entry.refs > 0 || clips.get(path) !== entry) return;
    clips.delete(path);
    if (!entry.settled) window.electronAPI?.cancelClipAudio?.(entry.jobId);
  }, RELEASE_DELAY_MS);
}

// ---- drawing data ----------------------------------------------------------------------------------------------

const FLOOR_DB = -54;
const MIN_RANGE_DB = 18;

// Loudness in decibels at `width` points from `start` to `start + span` seconds of the clip.
// Each point averages a wide window, which is what turns the sound into a calm up-and-down line. NaN outside the clip.
export function loudnessCurve(clip, start, span, width) {
  const out = new Float32Array(width).fill(NaN);
  const perSecond = clip.buckets / clip.duration;
  const half = Math.max(1, (span / 260) * perSecond);
  for (let x = 0; x < width; x++) {
    const t = start + (x / width) * span;
    if (t < 0 || t > clip.duration) continue;
    const from = Math.max(0, Math.floor(t * perSecond - half));
    const to = Math.min(clip.buckets, Math.ceil(t * perSecond + half));
    const mean = (clip.energy[to] - clip.energy[from]) / Math.max(1, to - from);
    out[x] = Math.max(FLOOR_DB, 10 * Math.log10(mean + 1e-9));
  }
  // Two passes of a small average round the corners off
  const r = Math.max(1, Math.round(width / 400));
  for (let pass = 0; pass < 2; pass++) {
    const src = out.slice();
    for (let x = 0; x < width; x++) {
      if (Number.isNaN(src[x])) continue;
      let sum = 0;
      let n = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(width - 1, x + r); k++) {
        if (!Number.isNaN(src[k])) {
          sum += src[k];
          n++;
        }
      }
      out[x] = sum / n;
    }
  }
  return out;
}

// The decibel range that lets both curves fill the height. One range for both, so the louder clip still sits higher.
export function loudnessRange(curves) {
  let top = FLOOR_DB;
  let bottom = 0;
  for (const curve of curves) {
    for (const db of curve) {
      if (db > top) top = db;
      if (db < bottom) bottom = db;
    }
  }
  return [Math.min(bottom, top - MIN_RANGE_DB), top];
}

// Highest and lowest sample of pixel column x; null outside the clip
export function peakAt(clip, start, span, x, width) {
  const perSecond = clip.buckets / clip.duration;
  const from = Math.floor((start + (x / width) * span) * perSecond);
  const to = Math.max(from + 1, Math.floor((start + ((x + 1) / width) * span) * perSecond));
  if (to <= 0 || from >= clip.buckets) return null;
  let hi = -1;
  let lo = 1;
  for (let b = Math.max(0, from); b < Math.min(clip.buckets, to); b++) {
    if (clip.max[b] > hi) hi = clip.max[b];
    if (clip.min[b] < lo) lo = clip.min[b];
  }
  return [hi, lo];
}

const FFT_SIZE = 4096;
const FFT_BITS = Math.log2(FFT_SIZE);
export const FREQ_POINTS = 160;
const LOW_HZ = 40;
const HIGH_HZ = 20000;
let fft = null;

function fftTables() {
  if (!fft) {
    const window_ = new Float32Array(FFT_SIZE);
    const cos = new Float32Array(FFT_SIZE / 2);
    const sin = new Float32Array(FFT_SIZE / 2);
    const reverse = new Uint16Array(FFT_SIZE);
    for (let i = 0; i < FFT_SIZE; i++) {
      window_[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1));
      let r = 0;
      for (let b = 0; b < FFT_BITS; b++) if (i & (1 << b)) r |= 1 << (FFT_BITS - 1 - b);
      reverse[i] = r;
    }
    for (let i = 0; i < FFT_SIZE / 2; i++) {
      cos[i] = Math.cos((2 * Math.PI * i) / FFT_SIZE);
      sin[i] = -Math.sin((2 * Math.PI * i) / FFT_SIZE);
    }
    fft = { window: window_, cos, sin, reverse, re: new Float32Array(FFT_SIZE), im: new Float32Array(FFT_SIZE) };
  }
  return fft;
}

// The frequencies sounding at `time`: FREQ_POINTS levels (0 to 1) from 40 Hz to 20 kHz, evenly spaced to the ear
export function spectrumAt(clip, time) {
  const out = new Float32Array(FREQ_POINTS);
  if (time < 0 || time > clip.duration) return out;
  const { window: w, cos, sin, reverse, re, im } = fftTables();
  const first = Math.round(time * clip.rate) - FFT_SIZE / 2;
  for (let i = 0; i < FFT_SIZE; i++) {
    re[reverse[i]] = ((clip.samples[first + i] || 0) / 32768) * w[i];
    im[i] = 0;
  }
  for (let size = 2; size <= FFT_SIZE; size *= 2) {
    const half = size / 2;
    const step = FFT_SIZE / size;
    for (let base = 0; base < FFT_SIZE; base += size) {
      for (let k = 0; k < half; k++) {
        const a = base + k;
        const b = a + half;
        const c = cos[k * step];
        const s = sin[k * step];
        const tr = re[b] * c - im[b] * s;
        const ti = re[b] * s + im[b] * c;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
  const hzPerBin = clip.rate / FFT_SIZE;
  const magnitude = (bin) => Math.hypot(re[bin], im[bin]) / (FFT_SIZE / 4);
  const last = FFT_SIZE / 2 - 1;
  for (let p = 0; p < FREQ_POINTS; p++) {
    const from = (LOW_HZ * (HIGH_HZ / LOW_HZ) ** ((p - 0.5) / (FREQ_POINTS - 1))) / hzPerBin;
    const to = (LOW_HZ * (HIGH_HZ / LOW_HZ) ** ((p + 0.5) / (FREQ_POINTS - 1))) / hzPerBin;
    if (from > last) break;
    let level = 0;
    if (to - from < 1.5) {
      // Low notes: fewer than one bin per point, so blend the two nearest
      const at = (from + to) / 2;
      const bin = Math.min(last - 1, Math.floor(at));
      level = magnitude(bin) + (magnitude(bin + 1) - magnitude(bin)) * (at - bin);
    } else {
      for (let bin = Math.ceil(from); bin <= Math.min(last, to); bin++) level = Math.max(level, magnitude(bin));
    }
    out[p] = Math.max(0, Math.min(1, 1 + (20 * Math.log10(level + 1e-6) + 12) / 72));
  }
  // A light blend with the neighbours, so single notes read as hills and not as spikes
  return out.map((v, p) => (out[Math.max(0, p - 1)] + v * 2 + out[Math.min(FREQ_POINTS - 1, p + 1)]) / 4);
}
