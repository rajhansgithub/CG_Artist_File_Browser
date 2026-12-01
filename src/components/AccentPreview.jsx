import React from 'react';

// A row of dots in one colour, as a preview of how the accent draws chunk strips (no data: just the colour).
const PATTERN = [2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0];

export default function AccentPreview({ color, wide = false, light = false }) {
  const pat = wide ? PATTERN : PATTERN.slice(0, 16);
  const s = wide ? 10 : 6;
  const r = wide ? 3.6 : 2.2;
  const off = light ? '#d3d1c7' : '#2a2e2c';
  return (
    <svg width={pat.length * s} height={s} viewBox={`0 0 ${pat.length * s} ${s}`} aria-hidden="true" className="acc-prev-dots">
      {pat.map((v, i) => (
        <circle
          key={i}
          cx={i * s + s / 2}
          cy={s / 2}
          r={v === 1 ? r * 0.8 : r}
          fill={v === 2 ? color || 'var(--farm-done)' : v === 1 ? 'none' : off}
          stroke={v === 1 ? color || 'var(--farm-done)' : 'none'}
          strokeWidth="1.2"
        />
      ))}
    </svg>
  );
}
