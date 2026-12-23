import React, { useEffect, useRef, useState } from 'react';
import { FREQ_POINTS, loudnessCurve, loudnessRange, peakAt, spectrumAt } from '../utils/clipAudio';

const HEIGHT = 84;
const PAD = 6;
const SLOTS = ['A', 'B'];

const slotColor = (slot) =>
  getComputedStyle(document.documentElement).getPropertyValue(slot === 'A' ? '--c-coral' : '--c-sky').trim() || '#fff';

// The sound of both clips over the shared timeline: A coral, B sky. The clip you hear is drawn strong, the other faint.
//   curve  how loud each clip is, as one calm line each, on top of each other
//   wave   the waveform, A above B
//   freq   the frequencies sounding right now, low notes left, high notes right
// `clips` is { A, B } from utils/clipAudio.js; clip B is shifted by `offset` seconds, as on the picture.
export default function CompareAudioLane({ clips, view, heard, time, total, offset, onSeek }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const stillRef = useRef({ key: '', canvas: null }); // the drawn curves; only the playhead moves on every frame
  const levelsRef = useRef({ A: null, B: null });
  const draggingRef = useRef(false);
  const [width, setWidth] = useState(0);
  const [theme, setTheme] = useState(0);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(wrapRef.current);
    const themes = new MutationObserver(() => setTheme((n) => n + 1));
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] });
    return () => {
      observer.disconnect();
      themes.disconnect();
    };
  }, []);

  const shift = (slot) => (slot === 'B' ? offset : 0);
  const strength = (slot) => (!heard || heard === slot ? 1 : 0.34);
  const ready = (slot) => clips[slot]?.state === 'ready';

  const line = (ctx, points, xOf, yOf, color, alpha, base) => {
    let open = -1;
    const flush = (end) => {
      if (open < 0) return;
      ctx.beginPath();
      ctx.moveTo(xOf(open), yOf(points[open]));
      for (let i = open + 1; i < end - 1; i++) {
        ctx.quadraticCurveTo(
          xOf(i),
          yOf(points[i]),
          (xOf(i) + xOf(i + 1)) / 2,
          (yOf(points[i]) + yOf(points[i + 1])) / 2
        );
      }
      ctx.lineTo(xOf(end - 1), yOf(points[end - 1]));
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.75;
      ctx.lineJoin = 'round';
      ctx.globalAlpha = alpha;
      ctx.stroke();
      ctx.lineTo(xOf(end - 1), base);
      ctx.lineTo(xOf(open), base);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha * 0.09;
      ctx.fill();
      ctx.globalAlpha = 1;
      open = -1;
    };
    for (let i = 0; i < points.length; i++) {
      if (Number.isNaN(points[i])) flush(i);
      else if (open < 0) open = i;
    }
    flush(points.length);
  };

  // The clip you hear goes on top
  const order = heard === 'A' ? ['B', 'A'] : SLOTS;

  const drawStill = (ctx) => {
    const curves = {};
    if (view === 'curve') {
      for (const slot of SLOTS) if (ready(slot)) curves[slot] = loudnessCurve(clips[slot], shift(slot), total, width);
    }
    const [low, high] = loudnessRange(Object.values(curves));
    for (const slot of order) {
      if (!ready(slot)) continue;
      const clip = clips[slot];
      const color = slotColor(slot);
      if (view === 'curve') {
        const yOf = (db) => HEIGHT - PAD - ((db - low) / (high - low)) * (HEIGHT - PAD * 2);
        line(ctx, curves[slot], (i) => i, yOf, color, strength(slot), HEIGHT);
      } else {
        const mid = slot === 'A' ? HEIGHT * 0.25 : HEIGHT * 0.75;
        const reach = HEIGHT * 0.25 - 3;
        ctx.fillStyle = color;
        ctx.globalAlpha = strength(slot);
        for (let x = 0; x < width; x++) {
          const peak = peakAt(clip, shift(slot), total, x, width);
          if (!peak) continue;
          const top = mid - peak[0] * reach;
          ctx.fillRect(x, top, 1, Math.max(1, mid - peak[1] * reach - top));
        }
        ctx.globalAlpha = 1;
      }
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !width) return;
    const scale = window.devicePixelRatio || 1;
    const size = [Math.round(width * scale), Math.round(HEIGHT * scale)];
    if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (view === 'freq') {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      for (const slot of order) {
        if (!ready(slot)) continue;
        const now = spectrumAt(clips[slot], time + shift(slot));
        // Peaks fall back softly instead of flickering
        const before = levelsRef.current[slot];
        if (before) for (let i = 0; i < now.length; i++) now[i] = Math.max(now[i], before[i] - 0.035);
        levelsRef.current[slot] = now;
        const xOf = (i) => (i / (FREQ_POINTS - 1)) * width;
        line(ctx, now, xOf, (v) => HEIGHT - 1 - v * (HEIGHT - PAD), slotColor(slot), strength(slot), HEIGHT);
      }
      return;
    }

    const still = stillRef.current;
    const key = [view, heard, total, offset, theme, ...size].join('|');
    if (still.key !== key || still.a !== clips.A || still.b !== clips.B) {
      const layer = still.canvas || document.createElement('canvas');
      [layer.width, layer.height] = size;
      const layerCtx = layer.getContext('2d');
      layerCtx.setTransform(scale, 0, 0, scale, 0, 0);
      if (total > 0) drawStill(layerCtx);
      stillRef.current = { key, a: clips.A, b: clips.B, canvas: layer };
    }
    const playhead = total > 0 ? (time / total) * canvas.width : 0;
    // What is still to come is a little quieter than what has played
    ctx.globalAlpha = 0.6;
    ctx.drawImage(stillRef.current.canvas, 0, 0);
    ctx.globalAlpha = 1;
    if (playhead >= 1) {
      ctx.clearRect(0, 0, playhead, canvas.height);
      ctx.drawImage(stillRef.current.canvas, 0, 0, playhead, canvas.height, 0, 0, playhead, canvas.height);
    }
    ctx.fillStyle = getComputedStyle(canvas).color;
    ctx.fillRect(Math.min(canvas.width - scale, Math.max(0, playhead - scale / 2)), 0, Math.max(1, scale), canvas.height);
  }, [clips, view, heard, time, total, offset, width, theme]);

  const seekTo = (e) => {
    const rect = wrapRef.current.getBoundingClientRect();
    onSeek(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * total);
  };
  const seekable = view !== 'freq' && total > 0;
  const loading = SLOTS.some((slot) => !clips[slot]);

  return (
    <div
      ref={wrapRef}
      className={`cmp-audio-lane ${seekable ? 'seekable' : ''} ${loading ? 'loading' : ''}`}
      style={{ height: HEIGHT }}
      onPointerDown={(e) => {
        if (!seekable || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingRef.current = true;
        seekTo(e);
      }}
      onPointerMove={(e) => draggingRef.current && seekTo(e)}
      onPointerUp={() => (draggingRef.current = false)}
      onPointerCancel={() => (draggingRef.current = false)}
    >
      <canvas ref={canvasRef} aria-label="Sound of clip A and clip B" />
    </div>
  );
}
