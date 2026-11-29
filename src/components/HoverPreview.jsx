import { useEffect, useRef } from 'react';
import { HoverController, useHoverPreviewEnabled } from '../utils/hoverPreview';
import '../styles/hover-preview.css';

// The box over a tile's picture where its hover preview plays (see utils/hoverPreview.js). It renders an empty
// box and nothing else: the preview is built inside it by hand, only while the tile is hovered, and the box is
// emptied again when the pointer leaves or the tile goes away (scrolled out of the grid, folder left).
// `kind` says what the tile plays; `fit` is how the tile shows its picture ('cover' or 'contain').
export default function HoverPreview({ item, kind, cardRef, fit, peekUrls, markCount }) {
  const enabled = useHoverPreviewEnabled();
  const hostRef = useRef(null);

  // What the controller reads each time a preview starts; changing it never restarts the controller
  const latest = useRef({});
  latest.current = { item, fit, peekUrls, markCount };

  useEffect(() => {
    const card = cardRef.current;
    const host = hostRef.current;
    if (!enabled || !kind || !card || !host) return undefined;
    const controller = new HoverController({ card, host, kind, getState: () => latest.current });
    controller.attach();
    return () => controller.destroy();
  }, [enabled, kind, item.path, cardRef]);

  return enabled ? <div ref={hostRef} className="hp-host" aria-hidden="true" /> : null;
}
