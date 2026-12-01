// Farm & dailies helpers. Everything here is read from the file names, the listing and the file headers; nothing is
// invented. A version is only shown when the name carries one (v012, _v3), a shot only when the name has SEQ / SH
// codes, a frame number only when the viewer knows it.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { groupImageSequences, framePath } from './imageSequence';
import { parseTextureMap } from './textureSets';

// ---------- Settings (Settings > Dailies), remembered between runs ----------

const STORAGE_KEY = 'cg_artist_dailies';
const DEFAULTS = { slate: true, burnIns: true };

function clean(raw) {
  const saved = raw && typeof raw === 'object' ? raw : {};
  return {
    slate: typeof saved.slate === 'boolean' ? saved.slate : DEFAULTS.slate,
    burnIns: typeof saved.burnIns === 'boolean' ? saved.burnIns : DEFAULTS.burnIns
  };
}

let settings = { ...DEFAULTS };
try {
  settings = clean(JSON.parse(localStorage.getItem(STORAGE_KEY)));
} catch {
  /* defaults */
}
const listeners = new Set();
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const getDailiesSettings = () => settings;

export function setDailiesSettings(patch) {
  settings = clean({ ...settings, ...patch });
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable: the choice just won't be remembered */
  }
  listeners.forEach((fn) => fn());
}

export function useDailiesSettings() {
  return useSyncExternalStore(subscribe, () => settings);
}

export const prefersReducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ---------- Names: version, shot, frame ----------

const EXT = /\.[^./\\]+$/;
// v012, _v3, .v2. : a "v" and digits between separators (or at the ends of the name)
const VERSION = /(^|[._\-\s])v(\d{1,4})(?=$|[._\-\s])/i;
// a frame number before the extension: shot.1001.exr, shot_0042.png
const TRAIL_FRAME = /[._\-](\d{3,8})$/;

// { num, text } for a name with a version in it ("v012" -> num 12, text "v012"), else null
export function parseVersion(name) {
  if (!name) return null;
  const stem = name.replace(EXT, '');
  const m = VERSION.exec(stem);
  return m ? { num: parseInt(m[2], 10), text: `v${m[2]}` } : null;
}

// The frame number a file name ends in, e.g. 1042 for comp.1042.exr, or null
export function parseFrame(name) {
  if (!name) return null;
  const m = TRAIL_FRAME.exec(name.replace(EXT, ''));
  return m ? parseInt(m[1], 10) : null;
}

// { seq: 'SEQ010', shot: 'SH0040' } where the name has them
export function parseShot(name) {
  const stem = String(name || '');
  const seq = /(?:^|[^a-z0-9])(seq\d+)/i.exec(stem);
  const shot = /(?:^|[^a-z0-9])(sh\d+)/i.exec(stem);
  return { seq: seq ? seq[1].toUpperCase() : null, shot: shot ? shot[1].toUpperCase() : null };
}

function splitPath(path) {
  const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return cut < 0 ? { dir: '', name: path } : { dir: path.slice(0, cut), name: path.slice(cut + 1) };
}

// The same file in another version has the same key: the version digits and the frame number are masked
function versionKey(item) {
  const { dir, name } = splitPath(item.path);
  const ext = (name.match(EXT) || [''])[0].toLowerCase();
  let stem = name.replace(EXT, '');
  stem = stem.replace(VERSION, (m, sep) => `${sep}v#`).replace(TRAIL_FRAME, (m) => m.replace(/\d+$/, '#'));
  return `${dir.toLowerCase()}|${stem.toLowerCase()}|${ext}`;
}

// Other versions of this file in the same folder: [{ num, text, item, count, size, modified, current }], newest first.
// A sequence's frames count as one version. Empty when the name has no version or nothing else matches.
export function findVersionStack(item, items) {
  const own = item && !item.isDirectory ? parseVersion(item.name) : null;
  if (!own) return [];
  const key = versionKey(item);
  const byNum = new Map();
  for (const other of items) {
    if (other.isDirectory) continue;
    const v = parseVersion(other.name);
    if (!v || versionKey(other) !== key) continue;
    let row = byNum.get(v.num);
    if (!row) {
      row = { num: v.num, text: v.text, item: other, count: 0, size: 0, modified: 0, current: false };
      byNum.set(v.num, row);
    }
    row.count += other.isSequence ? other.frameCount || 1 : 1;
    row.size += other.size || 0;
    row.modified = Math.max(row.modified, other.modified || 0);
    if (other.path === item.path) {
      row.current = true;
      row.item = other;
    }
  }
  if (byNum.size < 2) return [];
  const rows = [...byNum.values()];
  // a version whose item is a single frame of a series is selected at its first frame
  rows.sort((a, b) => b.num - a.num);
  return rows;
}

// ---------- Series: image sequences and texture sets as dots ----------

const MAX_DOTS = 24;

// dots: string of '1' (all present), '0' (missing) and '2' (some missing), one per chunk
function chunkDots(slots, isPresent) {
  const n = Math.min(MAX_DOTS, slots);
  const per = slots / n;
  let out = '';
  for (let i = 0; i < n; i++) {
    const from = Math.floor(i * per);
    const to = Math.max(from + 1, Math.floor((i + 1) * per));
    let have = 0;
    for (let j = from; j < to; j++) if (isPresent(j)) have++;
    out += have === to - from ? '1' : have === 0 ? '0' : '2';
  }
  return out;
}

// path (lower case) -> { kind: 'frames' | 'udim' | 'texset', dots, found, total, chunk }
// frames: a numbered series, found / total frames between the first and last. udim: texture tiles 1001..n.
// texset: the maps of one material found next to each other (no gaps to show: every dot is a map that exists).
export function buildSeriesIndex(items, grouped) {
  const index = new Map();
  if (!items || items.length < 3) return index;

  const sequences = grouped || groupImageSequences(items);
  for (const s of sequences) {
    if (!s.isSequence) continue;
    const seq = s.sequence;
    const have = new Set(seq.numbers);
    const base = seq.prefix.replace(/[._\-\s]+$/, '');
    const udim = seq.pad === 4 && seq.step === 1 && seq.first >= 1001 && seq.last <= 1999 && !!parseTextureMap(`${base}${seq.suffix}`);
    let info;
    if (udim) {
      const total = seq.last - 1000;
      info = { kind: 'udim', total, found: seq.numbers.length, dots: chunkDots(total, (j) => have.has(1001 + j)), chunk: 1 };
    } else {
      info = {
        kind: 'frames',
        total: seq.slots,
        found: seq.numbers.length,
        dots: chunkDots(seq.slots, (j) => have.has(seq.first + j * seq.step)),
        chunk: Math.max(1, Math.round(seq.slots / Math.min(MAX_DOTS, seq.slots)))
      };
    }
    for (const n of seq.numbers) index.set(framePath(seq, n).toLowerCase(), info);
  }

  // Texture sets: the same base name and folder, two or more different map roles, each role once
  const sets = new Map();
  for (const item of items) {
    if (item.isDirectory || item.category === 'folder') continue;
    if (index.has(item.path.toLowerCase())) continue;
    const parsed = parseTextureMap(item.name);
    if (!parsed) continue;
    const key = `${splitPath(item.path).dir.toLowerCase()}|${parsed.base}`;
    let set = sets.get(key);
    if (!set) sets.set(key, (set = { roles: new Map(), items: [] }));
    set.roles.set(parsed.role, (set.roles.get(parsed.role) || 0) + 1);
    set.items.push(item);
  }
  for (const set of sets.values()) {
    if (set.roles.size < 2 || [...set.roles.values()].some((n) => n > 1)) continue;
    const info = { kind: 'texset', total: set.items.length, found: set.items.length, dots: '1'.repeat(Math.min(set.items.length, MAX_DOTS)), chunk: 1 };
    for (const it of set.items) index.set(it.path.toLowerCase(), info);
  }
  return index;
}

// ---------- Time ----------

// Frame number and timecode, the way the burn-ins and the slate write them
export function timecode(frames, fps) {
  const f = Math.max(0, Math.floor(frames));
  const rate = Math.max(1, Math.round(fps || 24));
  const s = Math.floor(f / rate);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}:${p(f % rate)}`;
}

export const fmtFps = (fps) => (Number.isFinite(fps) && fps > 0 ? String(Number(fps.toFixed(3))) : '');

// ---------- File header info (shared by the Inspector and the slate) ----------

const INFO_LIMIT = 300;
const infoCache = new Map();

export function readFileInfo(item) {
  const key = `${item.path}|${item.modified}`;
  if (infoCache.has(key)) return Promise.resolve(infoCache.get(key));
  const request = window.electronAPI?.getFileInfo ? window.electronAPI.getFileInfo(item.path) : Promise.resolve(null);
  return request
    .catch(() => null)
    .then((info) => {
      if (infoCache.size >= INFO_LIMIT) infoCache.delete(infoCache.keys().next().value);
      infoCache.set(key, info);
      return info;
    });
}

// ---------- Pixel size of a file, from its header (for the slate and the burn-ins) ----------


// The header info of a file ({ width, height, frameRate, duration, videoCodec ... } or null), read once and cached
export function useFileInfo(item) {
  const path = item?.path || '';
  const modified = item?.modified;
  const [info, setInfo] = useState(null);
  useEffect(() => {
    let stale = false;
    setInfo(null);
    if (!item || item.isDirectory) return undefined;
    readFileInfo(item).then((res) => {
      if (!stale) setInfo(res || null);
    });
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, modified]);
  return info;
}

// Viewers that open on a slate (the slate does not show for Compare, which holds two files)
export const SLATE_VIEWS = new Set(['image', 'txtex', 'sequence', 'video', 'audio', 'studio3d', 'hdrexr', 'pdf', 'markdown']);
