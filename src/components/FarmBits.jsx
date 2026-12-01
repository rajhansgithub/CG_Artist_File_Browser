import React from 'react';
import Led from './Led';

// Small pieces of the farm & dailies look that tiles, the Inspector and the viewers share.

// Dots for the chunks of a series: filled = all there, hatched = something missing in that chunk.
// info comes from buildSeriesIndex (utils/dailies.js); `s` is the dot pitch in px.
export function ChunkDots({ dots, s = 5, className = '' }) {
  const n = dots.length;
  const r = s * 0.36;
  const cx = (i) => (i * s + s / 2).toFixed(1);
  return (
    <svg className={`chunk-dots ${className}`} width={n * s} height={s} viewBox={`0 0 ${n * s} ${s}`} aria-hidden="true">
      {[...dots].map((d, i) => (
        <circle
          key={i}
          className={d === '1' ? 'd' : d === '2' ? 'f p' : d === 'r' ? 'r' : d === 'x' ? 'x' : 'f'}
          cx={cx(i)}
          cy={s / 2}
          r={d === 'r' ? r * 0.8 : r}
        />
      ))}
    </svg>
  );
}

const KIND_TITLE = { frames: 'frames', udim: 'UDIM tiles', texset: 'texture maps' };

// The strip above a tile's name: what a series has and what it is missing. Single plain files have none.
export function ChunkStrip({ info, lit = true }) {
  if (!info) return null;
  const missing = info.total - info.found;
  const title =
    info.kind === 'texset'
      ? `Texture set: ${info.found} maps found next to each other`
      : `${info.found} of ${info.total} ${KIND_TITLE[info.kind]}${missing > 0 ? `, ${missing} missing` : ', none missing'}${info.chunk > 1 ? ` (one dot is ${info.chunk} frames)` : ''}`;
  return (
    <span className={`chunk-strip kind-${info.kind}${lit ? '' : ' dim'}`} title={title}>
      <ChunkDots dots={info.dots} s={5} />
      <span className="chunk-count">{info.kind === 'texset' ? `${info.found} maps` : `${info.found}/${info.total}`}</span>
    </span>
  );
}

// The version a file name carries, as LED numerals: v012
export function VersionTag({ version }) {
  if (!version) return null;
  return (
    <span className="ver-tag" title={`Version ${version.text} (from the file name)`}>
      <Led text={version.text.toUpperCase()} s={2} />
    </span>
  );
}

// A colour label as an LED stamp, written with the label's own name
export function Stamp({ color, s = 1.7 }) {
  if (!color) return null;
  return (
    <span className="stamp" style={{ '--stamp': color.hex }} title={`${color.name} label`}>
      <Led text={color.name.toUpperCase()} s={s} />
    </span>
  );
}
