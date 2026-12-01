import React, { useEffect, useRef, useState } from 'react';
import { Pipette, RotateCcw, X } from 'lucide-react';
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT,
  getAccent,
  isHex,
  setAccent,
  setAccentHex,
  useAccent
} from '../utils/accent';
import { hsvToRgb, toHex } from '../utils/accent';
import ChunkDotsPreview from './AccentPreview';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function paintSV(cv, h) {
  const x = cv.getContext('2d');
  const { width: W, height: H } = cv;
  x.fillStyle = toHex(hsvToRgb(h, 100, 100));
  x.fillRect(0, 0, W, H);
  let g = x.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, '#fff');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, '#000');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
}

function paintHue(cv) {
  const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, cv.width, 0);
  for (let k = 0; k <= 12; k++) g.addColorStop(k / 12, toHex(hsvToRgb(k * 30, 100, 100)));
  x.fillStyle = g;
  x.fillRect(0, 0, cv.width, cv.height);
}

const FIELDS = [
  ['h', 'H', 360, '°', 0.6],
  ['s', 'S', 100, '%', 0.3],
  ['v', 'V', 100, '%', 0.3]
];

// The HSV picker: saturation/value square, hue strip, H S V fields whose labels scrub, hex, eyedropper.
// compact = the narrow layout of the title-bar pop-over.
export function AccentPicker({ compact = false }) {
  const { hsv, colors } = useAccent();
  const svRef = useRef(null);
  const svCv = useRef(null);
  const hueRef = useRef(null);
  const hueCv = useRef(null);
  const [hexText, setHexText] = useState(null);
  const [shake, setShake] = useState(false);
  const canEyedrop = typeof window !== 'undefined' && 'EyeDropper' in window;

  useEffect(() => {
    if (hueCv.current) paintHue(hueCv.current);
  }, []);
  const hueKey = Math.round(hsv.h);
  useEffect(() => {
    if (svCv.current) paintSV(svCv.current, hueKey);
  }, [hueKey]);

  const dragger = (ref, fn) => ({
    onPointerDown: (e) => {
      ref.current.setPointerCapture(e.pointerId);
      ref.current._d = true;
      fn(e);
    },
    onPointerMove: (e) => {
      if (ref.current?._d) fn(e);
    },
    onPointerUp: () => {
      if (ref.current) ref.current._d = false;
      setAccent(getAccent());
    }
  });
  const svDrag = dragger(svRef, (e) => {
    const r = svRef.current.getBoundingClientRect();
    const a = getAccent();
    setAccent(
      { h: a.h, s: clamp((e.clientX - r.left) / r.width, 0, 1) * 100, v: (1 - clamp((e.clientY - r.top) / r.height, 0, 1)) * 100 },
      { save: false }
    );
  });
  const hueDrag = dragger(hueRef, (e) => {
    const r = hueRef.current.getBoundingClientRect();
    setAccent({ ...getAccent(), h: clamp((e.clientX - r.left) / r.width, 0, 1) * 360 }, { save: false });
  });

  // Drag a field's label sideways to change its value: Shift = fine, Ctrl = coarse
  const scrub = (key, rate) => {
    let x0 = 0;
    let v0 = 0;
    let moved = false;
    let down = false;
    return {
      onPointerDown: (e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        x0 = e.clientX;
        v0 = getAccent()[key];
        moved = false;
        down = true;
        e.currentTarget.classList.add('drag');
      },
      onPointerMove: (e) => {
        if (!down) return;
        const dx = e.clientX - x0;
        if (Math.abs(dx) > 2) moved = true;
        if (!moved) return;
        const m = e.shiftKey ? 0.2 : e.ctrlKey || e.metaKey ? 5 : 1;
        let v = v0 + dx * rate * m;
        if (key === 'h') v = ((v % 360) + 360) % 360;
        setAccent({ ...getAccent(), [key]: v }, { save: false });
      },
      onPointerUp: (e) => {
        down = false;
        e.currentTarget.classList.remove('drag');
        if (moved) {
          e.preventDefault();
          setAccent(getAccent());
        }
      },
      onClick: (e) => {
        if (moved) e.preventDefault();
      }
    };
  };

  const setField = (key, max, raw) => {
    const v = parseFloat(raw);
    if (!isNaN(v)) setAccent({ ...getAccent(), [key]: clamp(v, 0, max) });
  };
  const onFieldKey = (key, max, e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const st = (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1);
    setAccent({ ...getAccent(), [key]: clamp(getAccent()[key] + st, 0, max) });
  };

  const commitHex = () => {
    if (hexText == null) return;
    if (!setAccentHex(hexText, { fade: true })) {
      setShake(true);
      setTimeout(() => setShake(false), 220);
    }
    setHexText(null);
  };

  const eyedrop = async () => {
    if (!canEyedrop) return;
    try {
      const r = await new window.EyeDropper().open();
      setAccentHex(r.sRGBHex, { fade: true });
    } catch {
      /* cancelled or blocked in this view */
    }
  };

  return (
    <div className={`ap ${compact ? 'cmp' : ''}`}>
      <div className="ap-l">
        <div className="ap-sv" ref={svRef} {...svDrag}>
          <canvas ref={svCv} width="480" height="320" />
          <i className="ap-k" style={{ left: `${hsv.s}%`, top: `${100 - hsv.v}%`, background: colors.base }} />
        </div>
        <div className="ap-hue" ref={hueRef} {...hueDrag}>
          <canvas ref={hueCv} width="480" height="28" />
          <i className="ap-hk" style={{ left: `${(hsv.h / 360) * 100}%` }} />
        </div>
      </div>
      <div className="ap-r">
        {FIELDS.map(([k, label, max, unit, rate]) => (
          <div className="ap-f" key={k}>
            <label className="ap-scrub" htmlFor={`ap-${compact ? 'c' : 'f'}-${k}`} title="Drag to scrub. Shift: fine. Ctrl: coarse." {...scrub(k, rate)}>
              {label}
            </label>
            <input
              id={`ap-${compact ? 'c' : 'f'}-${k}`}
              type="number"
              min="0"
              max={max}
              step="1"
              inputMode="numeric"
              value={Math.round(hsv[k])}
              onChange={(e) => setField(k, max, e.target.value)}
              onKeyDown={(e) => onFieldKey(k, max, e)}
            />
            <span className="ap-u">{unit}</span>
          </div>
        ))}
        <div className={`ap-f ap-hexf ${shake ? 'shake' : ''}`}>
          <label htmlFor={`ap-${compact ? 'c' : 'f'}-x`}>HEX</label>
          <input
            id={`ap-${compact ? 'c' : 'f'}-x`}
            className="ap-hex"
            maxLength={7}
            spellCheck={false}
            autoComplete="off"
            value={hexText ?? colors.base}
            onChange={(e) => setHexText(e.target.value)}
            onBlur={commitHex}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') setHexText(null);
            }}
          />
        </div>
        <button
          type="button"
          className="btn-secondary ap-eye"
          disabled={!canEyedrop}
          onClick={eyedrop}
          title={canEyedrop ? 'Pick a colour from the screen' : 'The eyedropper is not available in this view. Type a hex instead.'}
        >
          <Pipette size={13} />
          {compact ? '' : 'Eyedropper'}
        </button>
      </div>
    </div>
  );
}

// What the accent adjusts for the two themes, in words
export function AccentNote() {
  const { colors: c } = useAccent();
  const out = [];
  if (c.lightAdj) {
    out.push(
      <span key="l">
        <i style={{ background: c.lText }} /> Adjusted for the light theme: text <b>{c.lText}</b>, dots <b>{c.lDone}</b>
      </span>
    );
  }
  if (c.darkAdj) {
    out.push(
      <span key="d">
        <i style={{ background: c.acc }} /> Lifted for the dark theme: <b>{c.acc}</b>
      </span>
    );
  }
  if (c.failAdj) {
    out.push(
      <span key="f">
        <i style={{ background: c.fail }} /> Failure red moved to <b>{c.fail}</b> so it stays apart from the accent
      </span>
    );
  }
  return <div className="accnote">{out.length ? out : <span>Reads on the dark and light themes as picked. No adjustment needed.</span>}</div>;
}

export function AccentPresets({ dots = false }) {
  const { colors } = useAccent();
  const pick = (hex) => setAccentHex(hex, { fade: true });
  if (dots) {
    return (
      <div className="apdots">
        {ACCENT_PRESETS.map((p) => (
          <button
            key={p.hex}
            type="button"
            className={colors.base === p.hex ? 'on' : ''}
            style={{ background: p.hex }}
            title={`${p.name} ${p.hex}`}
            aria-label={p.name}
            onClick={() => pick(p.hex)}
          />
        ))}
      </div>
    );
  }
  return (
    <div className="apre">
      {ACCENT_PRESETS.map((p) => (
        <button
          key={p.hex}
          type="button"
          className={`apb ${colors.base === p.hex ? 'on' : ''}`}
          title={`${p.name} ${p.hex}`}
          onClick={() => pick(p.hex)}
        >
          <span className="sw" style={{ background: p.hex }} />
          <b>{p.name}</b>
          <span>{p.hex}</span>
          <span className="fr">
            <ChunkDotsPreview color={p.hex} />
          </span>
        </button>
      ))}
    </div>
  );
}

export const resetAccent = () => setAccentHex(DEFAULT_ACCENT, { fade: true });
export { isHex };

// The Appearance > Accent block of the Settings window
export function AccentSection() {
  return (
    <div className="accset-block">
      <div className="accset">
        <AccentPicker />
        <div className="acc-side">
          <div className="accprev">
            <AccentPreviewPlate theme="dark" />
            <AccentPreviewPlate theme="light" />
          </div>
          <AccentNote />
          <div className="acc-actions">
            <button type="button" className="btn-secondary" onClick={resetAccent}>
              <RotateCcw size={13} />
              Reset to Indigo
            </button>
            <span className="dim-note">Drag the H, S, V labels to scrub. Shift: fine. Ctrl: coarse.</span>
          </div>
        </div>
      </div>
      <div className="lbl">Presets, tuned for the dark and light themes</div>
      <AccentPresets />
    </div>
  );
}

// The accent as it will look on each theme: dots and a button, in that theme's own colours
function AccentPreviewPlate({ theme }) {
  const { colors: c } = useAccent();
  const light = theme === 'light';
  const style = {
    '--acc-text': light ? c.lText : c.text,
    '--farm-done': light ? c.lDone : c.acc,
    '--acc-line': light ? `rgba(${c.lTRGB.join(',')},.55)` : `rgba(${c.accRGB.join(',')},.5)`
  };
  return (
    <div className={`aplate ${light ? 'lt' : 'dk'}`} style={style}>
      <div className="lbl">
        <span>{light ? 'Light' : 'Dark'}</span>
        <span>preview</span>
      </div>
      <ChunkDotsPreview wide light={light} />
      <div className="row">
        <span className="pv-btn">Open</span>
        <span className="pv-on">on</span>
        <span className="pv-link">link</span>
      </div>
    </div>
  );
}

// The title-bar pop-over: a compact picker, the presets as dots, a link to all the settings
export function AccentPopover({ onClose, onMore }) {
  const ref = useRef(null);
  useEffect(() => {
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target) && !e.target.closest('.acc-btn')) onClose();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  return (
    <div className="accpop" ref={ref} role="dialog" aria-label="Accent colour">
      <div className="hd">
        <span className="lbl">Accent, HSV</span>
        <button type="button" className="icon-btn xs" onClick={onClose} title="Close" aria-label="Close">
          <X size={13} />
        </button>
      </div>
      <AccentPicker compact />
      <AccentPresets dots />
      <AccentNote />
      <div className="accpop-foot">
        <button type="button" className="btn-secondary" onClick={resetAccent}>
          <RotateCcw size={13} />
          Indigo
        </button>
        <button type="button" className="btn-secondary" onClick={onMore}>
          All accent settings
        </button>
      </div>
    </div>
  );
}
