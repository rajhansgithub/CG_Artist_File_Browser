// Colour scheme picked in Settings > Appearance: Dark (charcoal), Light (eggshell) or System (follows Windows).
// The choice is saved as 'dark' | 'light' | 'system'. index.css sets the surface and text tokens from the
// resolved scheme (data-theme on <html>); the accent colour comes from utils/accent.js on top of either one.
export const THEMES = [
  { id: 'dark', label: 'Dark', hint: 'Charcoal' },
  { id: 'light', label: 'Light', hint: 'Eggshell' },
  { id: 'system', label: 'System', hint: 'Follow the Windows setting' }
];

const STORAGE_KEY = 'cg_artist_theme';
const LEGACY_STORAGE_KEY = 'vfx_studio_theme';

// Saved values from before 1.28.0 (Obsidian Dark, Dark Gray, True Black, Light) map onto the new three
export function migrateTheme(saved) {
  if (saved === 'dark' || saved === 'light' || saved === 'system') return saved;
  if (saved === 'gray' || saved === 'oled') return 'dark';
  return 'dark';
}

export function loadSavedTheme() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    const theme = migrateTheme(raw);
    if (raw && raw !== theme) rememberTheme(theme);
    return theme;
  } catch {
    return 'dark';
  }
}

export function rememberTheme(id) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* storage unavailable: the choice just won't be remembered */
  }
}

const systemQuery = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null);

// The scheme actually shown: 'dark' or 'light'
export function resolveTheme(pref) {
  if (pref === 'light') return 'light';
  if (pref === 'system') return systemQuery()?.matches ? 'light' : 'dark';
  return 'dark';
}

let stopSystemWatch = null;

export function applyTheme(pref) {
  const root = document.documentElement;
  const set = () => {
    const resolved = resolveTheme(pref);
    root.setAttribute('data-theme', resolved);
    root.setAttribute('data-theme-pref', pref);
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.content = resolved;
    window.dispatchEvent(new CustomEvent('cg-theme-change', { detail: resolved }));
  };
  set();
  if (stopSystemWatch) {
    stopSystemWatch();
    stopSystemWatch = null;
  }
  if (pref === 'system') {
    const mq = systemQuery();
    if (mq) {
      mq.addEventListener('change', set);
      stopSystemWatch = () => mq.removeEventListener('change', set);
    }
  }
}
