import React, { useMemo } from 'react';
import { markPaths, markGridFor } from '../utils/appMark';

// The app mark: clapper slate over two rings, made of dots. It is plain SVG painted with CSS variables, so it
// follows the accent colour and the theme with no redraw. `plate` puts it on the dark charcoal squircle that
// the app icon uses; without it the mark sits straight on the surface (ink follows the text colour).
export default function AppMark({ size = 22, plate = true, className = '', title }) {
  const N = markGridFor(size);
  const px = size <= 18;
  const view = px ? 16 : 64;
  const paths = useMemo(() => markPaths(view, { N: px ? 16 : N, px, plate }), [view, N, px, plate]);
  return (
    <svg
      className={`app-mark ${plate ? 'plated' : 'bare'} ${className}`}
      width={size}
      height={size}
      viewBox={`0 0 ${view} ${view}`}
      shapeRendering={px ? 'crispEdges' : 'auto'}
      role="img"
      aria-label={title || 'CG Artist File Browser'}
    >
      {plate && <rect className="mk-plate" width={view} height={view} rx={view * 0.22} />}
      <path className="mk-ink" d={paths.ink} />
      <path className="mk-acc" d={paths.acc} />
    </svg>
  );
}
