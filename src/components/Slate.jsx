import React, { useEffect, useRef, useState } from 'react';
import AppMark from './AppMark';
import Led from './Led';
import { formatBytes, formatDate, formatDuration, getTypeLabel } from '../utils/formatHelpers';
import { fmtFps, parseShot, parseVersion, prefersReducedMotion, useDailiesSettings, useFileInfo } from '../utils/dailies';

const SHOW_MS = 480; // then 120 ms of fade: about 600 ms in all
const FADE_MS = 120;

// The slate before a viewer opens: the file's own details on a dark card for a moment, like the clapper at the head
// of a take. Click or press any key to skip it. It is not shown when it is switched off in Settings > Dailies or when
// Windows asks for reduced motion. Only facts about the file are on it: name, SEQ / SH codes and version from the
// name, size and date from the listing, pixel size, frame rate and duration from the file header.
export default function Slate({ asset, onDone }) {
  const { slate } = useDailiesSettings();
  const [phase, setPhase] = useState(() => (slate && !prefersReducedMotion() && asset ? 'in' : 'off'));
  const info = useFileInfo(phase === 'off' ? null : asset);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (phase === 'off') {
      done.current?.();
      return undefined;
    }
    const skip = () => setPhase((p) => (p === 'in' ? 'out' : p));
    const t = setTimeout(skip, SHOW_MS);
    window.addEventListener('keydown', skip, true);
    window.addEventListener('pointerdown', skip, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', skip, true);
      window.removeEventListener('pointerdown', skip, true);
    };
  }, [phase === 'off']);

  useEffect(() => {
    if (phase !== 'out') return undefined;
    const t = setTimeout(() => {
      setPhase('off');
    }, FADE_MS);
    return () => clearTimeout(t);
  }, [phase]);

  if (phase === 'off' || !asset) return null;

  const { seq, shot } = parseShot(asset.name);
  const version = parseVersion(asset.name);
  const rows = [
    seq && ['Sequence', seq],
    shot && ['Shot', shot],
    version && ['Version', version.text],
    ['Type', getTypeLabel(asset)],
    asset.size ? ['Size', formatBytes(asset.size)] : null,
    info?.width && info?.height ? ['Resolution', `${info.width} × ${info.height} px`] : null,
    fmtFps(info?.frameRate) ? ['Frame rate', `${fmtFps(info.frameRate)} fps`] : null,
    Number.isFinite(info?.duration) && info.duration > 0 ? ['Duration', formatDuration(info.duration)] : null,
    asset.modified ? ['Modified', formatDate(asset.modified)] : null
  ].filter(Boolean);

  return (
    <div className={`slate ${phase === 'out' ? 'out' : ''}`} role="presentation" onPointerDown={() => setPhase('out')}>
      <div className="slate-card">
        <div className="slate-head">
          <AppMark size={22} />
          <span className="lbl">CG Artist File Browser</span>
          <span className="slate-skip">any key to skip</span>
        </div>
        <div className="slate-name" title={asset.path}>
          {asset.name}
        </div>
        <dl className="slate-rows">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div className="slate-foot" aria-hidden="true">
          <span className="slate-dots">
            {Array.from({ length: 16 }, (_, i) => (
              <i key={i} style={{ animationDelay: `${(i * SHOW_MS) / 16}ms` }} />
            ))}
          </span>
          {version && <Led text={version.text.toUpperCase()} s={3} hot />}
        </div>
      </div>
    </div>
  );
}
