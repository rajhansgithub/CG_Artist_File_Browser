import React from 'react';
import { ledPaths } from '../utils/ledFont';

// A dot-matrix readout: LED numerals and letters made of dots. `s` is the dot pitch in px.
// hot = lit dots in the accent colour; otherwise they follow the text colour.
export default function Led({ text, s = 2, hot = false, className = '', title }) {
  const p = ledPaths(String(text), s);
  return (
    <span className={`led ${hot ? 'hot' : ''} ${className}`} title={title} role="img" aria-label={String(text)}>
      <svg width={p.w} height={p.h} viewBox={`0 0 ${p.w} ${p.h}`} aria-hidden="true">
        <path className="off" d={p.off} />
        <path className="on" d={p.on} />
      </svg>
    </span>
  );
}
