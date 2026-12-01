import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronUp, Box, Film, Music, FileText, Image as ImageIcon, Sun } from 'lucide-react';
import { getCachedThumbnail, getOrGenerateThumbnail } from '../utils/thumbnailService';
import { isTextEntryTarget } from '../utils/quickLook';

// The filmstrip under the viewers (1.29.0). A glass pill shows the open file and how many sit beside it; a click
// (or T) slides up a row of the folder's files around it, and a click on one opens it in its own viewer.
// Viewers that need the room start with it down: 3D, video, image sequences and audio. Whatever you choose is
// remembered for that kind of viewer.

const STORAGE_KEY = 'cg_artist_filmstrip';
const STARTS_DOWN = new Set(['studio3d', 'video', 'sequence', 'audio']);
const SIDE = 7; // files shown either side of the open one

function loadChoices() {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

const KIND_ICON = { '3d': Box, video: Film, audio: Music, pdf: FileText, markdown: FileText, hdr: Sun };

function Thumb({ item }) {
  const [url, setUrl] = useState(() => getCachedThumbnail(item.path));
  useEffect(() => {
    const cached = getCachedThumbnail(item.path);
    setUrl(cached);
    if (cached) return undefined;
    const ctrl = new AbortController();
    getOrGenerateThumbnail(item, { signal: ctrl.signal })
      .then((u) => {
        if (!ctrl.signal.aborted && u) setUrl(u);
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [item]);
  if (url) return <img src={url} alt="" draggable={false} onError={() => setUrl(null)} />;
  const Icon = KIND_ICON[item.category] || ImageIcon;
  return <Icon size={14} />;
}

export default function FilmstripDock({ viewMode, items, current, onPick, paused }) {
  const [choices, setChoices] = useState(loadChoices);
  const on = viewMode in choices ? !!choices[viewMode] : !STARTS_DOWN.has(viewMode);

  const toggle = () => {
    setChoices((prev) => {
      const wasOn = viewMode in prev ? !!prev[viewMode] : !STARTS_DOWN.has(viewMode);
      const next = { ...prev, [viewMode]: !wasOn };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable: the choice just won't be remembered */
      }
      return next;
    });
  };
  const toggleRef = useRef(toggle);
  toggleRef.current = toggle;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  // T slides the strip up or down
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key?.toLowerCase() !== 't' || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      if (pausedRef.current || isTextEntryTarget(e.target)) return;
      e.preventDefault();
      toggleRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const index = current ? items.findIndex((i) => i.path === current.path) : -1;
  const shown = useMemo(() => {
    if (index < 0) return items.slice(0, SIDE * 2 + 1).map((item, k) => ({ item, d: k }));
    const from = Math.max(0, index - SIDE);
    return items.slice(from, index + SIDE + 1).map((item, k) => ({ item, d: Math.abs(from + k - index) }));
  }, [items, index]);

  if (!items.length) return null;
  const name = current?.name || '';

  return (
    <div className={`film-dock ${on ? 'on' : ''}`}>
      <button
        type="button"
        className="film-tab"
        onClick={toggle}
        title={on ? 'Hide the filmstrip (T)' : 'Show the filmstrip (T)'}
        aria-expanded={on}
      >
        {current && !current.isDirectory ? (
          <span className="film-tab-thumb">
            <Thumb item={current} />
          </span>
        ) : null}
        <span className="film-tab-name">{name}</span>
        <em>
          {index >= 0 ? index + 1 : '–'} / {items.length}
        </em>
        <ChevronUp size={13} />
      </button>
      <div className="film-row" aria-hidden={!on}>
        {shown.map(({ item, d }) => (
          <button
            key={item.path}
            type="button"
            className={item.path === current?.path ? 'cur' : ''}
            style={{ '--d': Math.min(d, 6) }}
            title={item.name}
            tabIndex={on ? 0 : -1}
            onClick={() => onPick(item)}
          >
            <Thumb item={item} />
          </button>
        ))}
      </div>
    </div>
  );
}
