import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useImperativeHandle,
  forwardRef
} from 'react';
import { Play, Pause, Repeat, Volume2, VolumeX, Spline, AudioLines, ChartArea } from 'lucide-react';
import { formatTimecode } from '../utils/formatHelpers';
import { acquireClipAudio, releaseClipAudio, SILENT } from '../utils/clipAudio';
import CompareAudioLane from './CompareAudioLane';

const FPS_OPTIONS = [24, 25, 29.97, 30, 60];
const RATE_OPTIONS = [0.25, 0.5, 1, 2];

const AUDIO_VIEW_KEY = 'cg_artist_compare_audio_view';
const AUDIO_VIEWS = [
  { id: 'curve', label: 'Loudness curve', Icon: Spline },
  { id: 'wave', label: 'Waveform', Icon: AudioLines },
  { id: 'freq', label: 'Frequencies at the playhead', Icon: ChartArea }
];
const savedAudioView = () => {
  const saved = localStorage.getItem(AUDIO_VIEW_KEY);
  return saved === 'off' || AUDIO_VIEWS.some((v) => v.id === saved) ? saved : 'curve';
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const durationOf = (v) => (v && isFinite(v.duration) && v.duration > 0 ? v.duration : 0);

// Shared transport for the two <video> elements of the Compare view.
// One timeline drives both clips: play, pause, scrub and frame-step move A and B together.
// You hear one clip at a time, A or B. The clip you hear is never nudged to stay in step: it leads, the other follows.
// "B offset" shifts clip B by whole frames so two takes that start at different moments can be lined up.
const CompareVideoTransport = forwardRef(function CompareVideoTransport(
  { videoARef, videoBRef, assetA, assetB },
  ref
) {
  const resetKey = `${assetA.path}|${assetB.path}`;
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [total, setTotal] = useState(0);
  const [fps, setFps] = useState(24);
  const [rate, setRate] = useState(1);
  const [offset, setOffset] = useState(0); // frames; clip B shows time + offset / fps
  const [loop, setLoop] = useState(false);
  const [heard, setHeard] = useState(null); // 'A', 'B' or null (sound off)
  const [volume, setVolume] = useState(1);
  const [audioView, setAudioView] = useState(savedAudioView);
  const [clipA, setClipA] = useState(null); // decoded sound of each clip; null while it loads
  const [clipB, setClipB] = useState(null);

  // Mirrors for the animation loop and for handlers that must never see stale values
  const timeRef = useRef(0);
  const playingRef = useRef(false);
  const fpsRef = useRef(24);
  const rateRef = useRef(1);
  const offsetRef = useRef(0);
  const loopRef = useRef(false);
  const heardRef = useRef(null);
  const lastHeardRef = useRef('A'); // what the speaker button turns back on
  const volumeRef = useRef(1);

  fpsRef.current = fps;
  rateRef.current = rate;
  offsetRef.current = offset;
  loopRef.current = loop;
  heardRef.current = heard;
  volumeRef.current = volume;

  const offsetSeconds = () => offsetRef.current / fpsRef.current;

  const getTotal = () => {
    const durA = durationOf(videoARef.current);
    const durB = durationOf(videoBRef.current);
    return Math.max(durA, durB - offsetSeconds(), 0);
  };

  const applyMediaSettings = () => {
    for (const [slot, video] of [['A', videoARef.current], ['B', videoBRef.current]]) {
      if (!video) continue;
      video.muted = heardRef.current !== slot;
      video.volume = volumeRef.current;
      video.playbackRate = rateRef.current;
    }
  };

  // Put both clips on the frame for shared time t
  const seekTo = (t) => {
    const a = videoARef.current;
    const b = videoBRef.current;
    const end = getTotal();
    const next = clamp(t, 0, end);
    timeRef.current = next;
    if (a && durationOf(a)) a.currentTime = clamp(next, 0, durationOf(a));
    if (b && durationOf(b)) b.currentTime = clamp(next + offsetSeconds(), 0, durationOf(b));
    setTotal(end);
    setTime(next);
  };

  const playBoth = () => {
    const a = videoARef.current;
    const b = videoBRef.current;
    const t = timeRef.current;
    const off = offsetSeconds();
    applyMediaSettings();
    if (a && t < durationOf(a) - 0.02) a.play().catch(() => {});
    if (b && t + off >= 0 && t + off < durationOf(b) - 0.02) b.play().catch(() => {});
  };

  const pauseBoth = () => {
    videoARef.current?.pause();
    videoBRef.current?.pause();
  };

  const play = () => {
    if (timeRef.current >= getTotal() - 0.02) seekTo(0);
    playingRef.current = true;
    setPlaying(true);
    playBoth();
  };

  const pause = () => {
    playingRef.current = false;
    setPlaying(false);
    pauseBoth();
    seekTo(timeRef.current);
  };

  const togglePlay = () => (playingRef.current ? pause() : play());

  const step = (frames) => {
    if (playingRef.current) pause();
    seekTo(timeRef.current + frames / fpsRef.current);
  };

  const changeOffset = (delta) => {
    const next = offsetRef.current + delta;
    offsetRef.current = next;
    setOffset(next);
    seekTo(timeRef.current);
  };

  // The parent calls this after a <video> element (re)mounts, e.g. when the compare mode changes
  useImperativeHandle(ref, () => ({
    syncNow() {
      applyMediaSettings();
      seekTo(timeRef.current);
      if (playingRef.current) playBoth();
    }
  }));

  // New clips: back to the start, paused, no offset
  useEffect(() => {
    playingRef.current = false;
    setPlaying(false);
    pauseBoth();
    offsetRef.current = 0;
    setOffset(0);
    seekTo(0);
  }, [resetKey]);

  // Follow the timeline while playing. One clip is the clock and the other is kept in step with it: the clip you hear
  // when it is playing (a nudge would be audible), otherwise the one that ends last.
  useEffect(() => {
    if (!playing) return;
    let frameId;
    let lastNow = performance.now();

    const inRange = (v, at) => durationOf(v) > 0 && !v.ended && at >= 0 && at < durationOf(v) - 0.02;

    const follow = (v, expected) => {
      const dur = durationOf(v);
      if (!v || !dur) return;
      if (!inRange(v, expected)) {
        if (!v.paused) v.pause();
        const held = clamp(expected, 0, dur);
        if (Math.abs(v.currentTime - held) > 0.05) v.currentTime = held;
      } else {
        if (Math.abs(v.currentTime - expected) > 0.12) v.currentTime = expected;
        if (v.paused) v.play().catch(() => {});
      }
    };

    const tick = (now) => {
      if (!playingRef.current) return; // stopped since this frame was asked for
      const elapsed = Math.max(0, now - lastNow) / 1000;
      lastNow = now;
      const off = offsetSeconds();
      const end = getTotal();
      const clips = [
        { slot: 'A', video: videoARef.current, shift: 0 },
        { slot: 'B', video: videoBRef.current, shift: off }
      ].filter((c) => c.video);
      clips.sort((x, y) => durationOf(y.video) - y.shift - (durationOf(x.video) - x.shift));
      clips.sort((x, y) => (y.slot === heardRef.current) - (x.slot === heardRef.current));

      let t = timeRef.current;
      const running = clips.filter((c) => inRange(c.video, t + c.shift));
      const clock = running.find((c) => !c.video.paused && !c.video.seeking);
      if (clock) t = clock.video.currentTime - clock.shift;
      else if (!running.length) t += elapsed * rateRef.current; // a gap where neither clip has a picture

      if (end > 0 && t >= end - 0.02) {
        if (loopRef.current) {
          seekTo(0);
          playBoth();
        } else {
          playingRef.current = false;
          setPlaying(false);
          pauseBoth();
          seekTo(end);
          return;
        }
      } else {
        timeRef.current = t;
        for (const c of clips) if (c !== clock) follow(c.video, t + c.shift);
        setTime(t);
      }
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [playing]);

  useEffect(() => {
    applyMediaSettings();
  }, [rate, heard, volume]);

  // Decode the sound of each clip for the lane, and to know which clips have any
  useEffect(() => {
    setClipA(null);
    let current = true;
    acquireClipAudio(assetA).then((clip) => current && setClipA(clip));
    return () => {
      current = false;
      releaseClipAudio(assetA.path);
    };
  }, [assetA.path]);
  useEffect(() => {
    setClipB(null);
    let current = true;
    acquireClipAudio(assetB).then((clip) => current && setClipB(clip));
    return () => {
      current = false;
      releaseClipAudio(assetB.path);
    };
  }, [assetB.path]);

  const silent = { A: clipA?.state === SILENT, B: clipB?.state === SILENT };
  const allSilent = silent.A && silent.B;
  const silentRef = useRef(silent);
  silentRef.current = silent;

  const listenTo = (slot) => {
    if (slot && silentRef.current[slot]) return;
    if (slot) lastHeardRef.current = slot;
    heardRef.current = slot;
    setHeard(slot);
  };
  const toggleSound = () => {
    if (heardRef.current) return listenTo(null);
    const last = lastHeardRef.current;
    listenTo(silentRef.current[last] ? (last === 'A' ? 'B' : 'A') : last);
  };
  const switchHeard = () => listenTo((heardRef.current || lastHeardRef.current) === 'A' ? 'B' : 'A');

  // The clip you were listening to was replaced by one without sound: listen to the other, or to nothing
  useEffect(() => {
    if (heard && silent[heard]) listenTo(allSilent ? null : heard === 'A' ? 'B' : 'A');
  }, [heard, silent.A, silent.B]);

  const pickAudioView = (id) => {
    const next = id === audioView ? 'off' : id;
    setAudioView(next);
    localStorage.setItem(AUDIO_VIEW_KEY, next);
  };
  const clips = useMemo(() => ({ A: clipA, B: clipB }), [clipA, clipB]);
  // Nothing to draw once both clips turn out to be silent or unreadable
  const canDraw = !clipA || !clipB || clipA.state === 'ready' || clipB.state === 'ready';

  // Keyboard: Space play/pause, arrows step a frame (Shift = one second), Home to start,
  // M sound on/off, S listen to the other clip
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const jump = e.shiftKey ? fpsRef.current : 1;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft' || e.key === ',') {
        e.preventDefault();
        step(-jump);
      } else if (e.key === 'ArrowRight' || e.key === '.') {
        e.preventDefault();
        step(jump);
      } else if (e.key === 'Home') {
        e.preventDefault();
        seekTo(0);
      } else if (!e.ctrlKey && !e.altKey && !e.metaKey && !e.repeat) {
        if (e.key === 'm' || e.key === 'M') toggleSound();
        else if (e.key === 's' || e.key === 'S') switchHeard();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => () => pauseBoth(), []);

  const frameNumber = Math.round(time * fps);
  const totalFrames = Math.round(total * fps);
  const offsetLabel = `${offset > 0 ? '+' : ''}${offset}f`;

  return (
    <div className="media-controls-dock">
      {audioView !== 'off' && canDraw && (
        <CompareAudioLane
          clips={clips}
          view={audioView}
          heard={heard}
          time={time}
          total={total}
          offset={offset / fps}
          onSeek={seekTo}
        />
      )}
      <div className="video-scrubber-wrapper">
        <input
          type="range"
          className="video-scrubber"
          min="0"
          max={total > 0 ? total : 1}
          step={1 / fps}
          value={time}
          onChange={(e) => seekTo(parseFloat(e.target.value))}
          onPointerUp={(e) => e.currentTarget.blur()} // so Space and the arrows work again right away
        />
      </div>

      <div className="video-transport-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            className="icon-btn"
            style={{ width: 28, height: 28 }}
            onClick={() => step(-1)}
            title="Step both clips -1 frame (Left Arrow)"
          >
            <span style={{ fontSize: 11, fontWeight: 700 }}>-1F</span>
          </button>
          <button
            className="icon-btn active"
            style={{ width: 34, height: 34, borderRadius: '50%' }}
            onClick={togglePlay}
            title={playing ? 'Pause both clips (Space)' : 'Play both clips (Space)'}
          >
            {playing ? <Pause size={15} /> : <Play size={15} style={{ marginLeft: 2 }} />}
          </button>
          <button
            className="icon-btn"
            style={{ width: 28, height: 28 }}
            onClick={() => step(1)}
            title="Step both clips +1 frame (Right Arrow)"
          >
            <span style={{ fontSize: 11, fontWeight: 700 }}>+1F</span>
          </button>
        </div>

        <div className="video-timecode-box" title="Shared frame counter and timecode for both clips">
          <span>
            Frame <strong style={{ color: 'var(--text-main)' }}>{frameNumber}</strong> / {totalFrames}
            <span style={{ marginLeft: 10, color: '#888888' }}>{formatTimecode(time, fps)}</span>
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 3,
              background: 'var(--bg-tertiary)',
              padding: '2px 6px',
              borderRadius: 4,
              border: '1px solid var(--border-subtle)'
            }}
            title="Shift clip B against clip A by whole frames to line two takes up"
          >
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>B offset</span>
            <button
              className="text-btn"
              style={{ fontSize: 11, padding: '2px 5px', fontWeight: 700 }}
              onClick={() => changeOffset(-1)}
            >
              -
            </button>
            <span
              style={{
                fontSize: 11,
                fontFamily: 'var(--font-mono)',
                minWidth: 30,
                textAlign: 'center',
                color: offset === 0 ? 'var(--text-secondary)' : 'var(--text-main)'
              }}
            >
              {offsetLabel}
            </span>
            <button
              className="text-btn"
              style={{ fontSize: 11, padding: '2px 5px', fontWeight: 700 }}
              onClick={() => changeOffset(1)}
            >
              +
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              background: 'var(--bg-tertiary)',
              padding: '2px 8px',
              borderRadius: 4,
              border: '1px solid var(--border-subtle)',
              height: 28
            }}
          >
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>FPS:</span>
            <select
              value={fps}
              onChange={(e) => {
                const next = Number(e.target.value);
                fpsRef.current = next;
                setFps(next);
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-main)',
                fontSize: 11,
                fontFamily: 'var(--font-mono)',
                cursor: 'pointer'
              }}
            >
              {FPS_OPTIONS.map((f) => (
                <option key={f} value={f} style={{ color: '#000', backgroundColor: '#fff' }}>
                  {f} fps
                </option>
              ))}
            </select>
          </div>

          <select
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
            title="Playback speed for both clips"
            style={{
              background: 'var(--bg-tertiary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 4,
              height: 28,
              color: 'var(--text-main)',
              fontSize: 11,
              fontFamily: 'var(--font-mono)',
              cursor: 'pointer'
            }}
          >
            {RATE_OPTIONS.map((r) => (
              <option key={r} value={r} style={{ color: '#000', backgroundColor: '#fff' }}>
                {r}x
              </option>
            ))}
          </select>

          <button
            className={`icon-btn ${loop ? 'active' : ''}`}
            style={{ width: 28, height: 28 }}
            onClick={() => setLoop((prev) => !prev)}
            title={loop ? 'Loop: on' : 'Loop: off'}
          >
            <Repeat size={13} />
          </button>

          <div className="cmp-audio-group" role="group" aria-label="Sound">
            <button
              className={heard ? 'on' : ''}
              onClick={toggleSound}
              disabled={allSilent}
              title={allSilent ? 'These clips have no sound' : heard ? 'Sound off (M)' : 'Sound on (M)'}
              aria-label={heard ? 'Sound off' : 'Sound on'}
            >
              {heard ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>
            {['A', 'B'].map((slot) => (
              <button
                key={slot}
                className={`slot ${slot.toLowerCase()} ${heard === slot ? 'on' : ''}`}
                onClick={() => listenTo(heard === slot ? null : slot)}
                disabled={silent[slot]}
                aria-pressed={heard === slot}
                title={
                  silent[slot]
                    ? `Clip ${slot} has no sound`
                    : heard === slot
                    ? `Listening to ${slot} only`
                    : `Listen to ${slot} only (S switches)`
                }
              >
                {slot}
              </button>
            ))}
            <input
              type="range"
              className="video-scrubber"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              disabled={allSilent}
              onChange={(e) => setVolume(Number(e.target.value))}
              onPointerUp={(e) => e.currentTarget.blur()}
              title={`Volume: ${Math.round(volume * 100)}%`}
              aria-label="Volume"
            />
          </div>

          <div className="cmp-audio-group" role="group" aria-label="Sound view">
            {AUDIO_VIEWS.map(({ id, label, Icon }) => (
              <button
                key={id}
                className={audioView === id ? 'on' : ''}
                onClick={() => pickAudioView(id)}
                disabled={!canDraw}
                aria-pressed={audioView === id}
                aria-label={label}
                title={audioView === id ? `${label} (click to hide)` : label}
              >
                <Icon size={14} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
});

export default CompareVideoTransport;
