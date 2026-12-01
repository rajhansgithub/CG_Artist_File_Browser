import React from 'react';
import { parseShot, parseVersion, parseFrame, useDailiesSettings, useFileInfo } from '../utils/dailies';

// The corners of a picture in a viewer: what the file is called (with its SEQ / SH codes), its version, the frame and
// timecode where the viewer knows them, and the pixel size. Everything comes from the file name, the file header or
// the viewer's own playhead; a corner with nothing real to say stays empty. Switched off in Settings > Dailies.
//   frame     the frame number on screen (a sequence's own number, a video's time x frame rate)
//   timecode  the viewer's timecode for it
//   size      { width, height } the viewer measured, otherwise the header's
export default function BurnIns({ asset, frame = null, timecode = '', size = null, floating = false, note = '' }) {
  const { burnIns } = useDailiesSettings();
  const info = useFileInfo(burnIns ? asset : null);
  if (!burnIns || !asset) return null;

  const { seq, shot } = parseShot(asset.name);
  const version = parseVersion(asset.name);
  const w = size?.width || info?.width;
  const h = size?.height || info?.height;
  const nameFrame = frame == null && !asset.isSequence ? parseFrame(asset.name) : null;
  const shownFrame = frame != null ? frame : nameFrame;

  return (
    <div className={`burn-ins ${floating ? 'small' : ''}`} aria-hidden="true">
      <div className="burn tl">
        <span>
          {[seq, shot].filter(Boolean).map((c) => (
            <em key={c}>{c} </em>
          ))}
          {asset.name}
        </span>
      </div>
      <div className="burn tr">{version && <span>{version.text}</span>}</div>
      <div className="burn bl">{note && <span>{note}</span>}</div>
      <div className="burn br">
        {shownFrame != null && (
          <span>
            f<b>{shownFrame}</b>
          </span>
        )}
        {timecode && <span>{timecode}</span>}
        {w > 0 && h > 0 && (
          <span>
            {w} × {h}
          </span>
        )}
      </div>
    </div>
  );
}
