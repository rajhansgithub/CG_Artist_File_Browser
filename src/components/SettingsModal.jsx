import React, { useState, useEffect, useRef } from 'react';
import {
  Settings,
  CheckCircle2,
  AlertCircle,
  Trash2,
  RefreshCw,
  CircleHelp,
  Palette,
  Droplet,
  Clapperboard,
  MousePointer2,
  Volume2,
  Download,
  Trophy,
  BookOpen,
  Info,
  Box,
  ExternalLink,
  Database,
  FileType,
  Film
} from 'lucide-react';
import { APP_VERSION } from '../version.js';
import { THEMES } from '../utils/themes.js';
import { AchievementSettings } from './AchievementsScreen.jsx';
import UpdateSection from './UpdateSection.jsx';
import { useExternalApps, addExternalApp, removeExternalApp, scanExternalApps } from '../utils/externalAppStore.js';
import { AccentSection } from './AccentPicker.jsx';
import AppMark from './AppMark.jsx';
import { setDailiesSettings, useDailiesSettings } from '../utils/dailies.js';
import { DWELL_CHOICES, setHoverPreviewSettings, useHoverPreviewSettings } from '../utils/hoverPreview.js';
import { SOUND_KITS, playSound, setSoundSettings, useSoundSettings } from '../utils/uiSound.js';
import { setVideoEngineSettings, useMpvStatus, useVideoEngineSettings } from '../utils/mpvEngine.js';

// The list on the left: one entry per section, a click scrolls to it
const SECTIONS = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'accent', label: 'Accent', icon: Droplet },
  { id: 'dailies', label: 'Dailies', icon: Clapperboard },
  { id: 'hover', label: 'Hover preview', icon: MousePointer2 },
  { id: 'video', label: 'Video engine', icon: Film },
  { id: 'sound', label: 'Sound', icon: Volume2 },
  { id: 'updates', label: 'Updates', icon: Download },
  { id: 'achievements', label: 'Achievements', icon: Trophy },
  { id: 'help', label: 'User guide', icon: BookOpen },
  { id: 'about', label: 'About', icon: Info },
  { id: 'blender', label: 'Blender', icon: Box },
  { id: 'apps', label: 'Send to apps', icon: ExternalLink },
  { id: 'cache', label: 'Cache', icon: Database },
  { id: 'formats', label: 'File formats', icon: FileType }
];

const TRY_SOUNDS = [
  { id: 'tap', label: 'Tap' },
  { id: 'tick', label: 'Toggle' },
  { id: 'select', label: 'Select' },
  { id: 'open', label: 'Open' },
  { id: 'fav', label: 'Star' },
  { id: 'done', label: 'Done' }
];

const ENGINE_CHOICES = [
  { value: 'builtin', label: 'Built-in (default)' },
  { value: 'mpv', label: 'mpv' }
];

// Settings > Video engine: mpv (utils/mpvEngine.js, docs/MPV.md) or the web page's own <video>
function VideoEngineSection() {
  const { engine } = useVideoEngineSettings();
  const { status, failed } = useMpvStatus();
  let note = null;
  if (engine === 'mpv' && failed) note = `mpv did not start, so videos use the built-in player until the app restarts. (${failed})`;
  else if (engine === 'mpv' && status && !status.available)
    note = 'The mpv files are not next to the app (the portable exe has none), so videos use the built-in player. The installer includes them.';
  return (
    <div data-sec="video" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-main)' }}>Video engine</label>
      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
        mpv plays almost any video in the full viewer: ProRes, DNxHR, HEVC, AV1, MKV, AVI and more, with exact frame steps. The
        built-in player only plays what the web view can (mostly H.264 MP4 and WebM). Quick Look and hover previews always use the
        built-in player.
      </div>
      <ChoiceRow label="Full video viewer" choices={ENGINE_CHOICES} value={engine} onChange={(e) => setVideoEngineSettings({ engine: e })} />
      {note && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{note}</div>}
      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
        mpv and FFmpeg are free software under the LGPL 2.1 or later. Their licences and source links are in the app's lib folder.
      </div>
    </div>
  );
}

// Settings > Sound: the quiet clicks of utils/uiSound.js
function SoundSection() {
  const snd = useSoundSettings();
  return (
    <div data-sec="sound" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-main)' }}>Sound</label>
      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
        Very quiet clicks when you press a button, pick a file, open a viewer, star or delete something, or a copy finishes. Never on
        hover or scroll, and silent while a video or audio file plays.
      </div>
      <ChoiceRow label="UI sounds" choices={ON_OFF} value={snd.enabled} onChange={(enabled) => setSoundSettings({ enabled })} />
      {snd.enabled && (
        <>
          <div className="snd-row">
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', minWidth: 150, flex: 'none' }}>Volume</span>
            <input
              type="range"
              className="snd-vol"
              min={0}
              max={100}
              step={5}
              value={Math.round(snd.volume * 100)}
              onChange={(e) => setSoundSettings({ volume: Number(e.target.value) / 100 })}
              aria-label="Sound volume"
            />
            <span className="num" style={{ fontSize: 11, color: 'var(--faint)', fontFamily: 'var(--f-mono)' }}>
              {Math.round(snd.volume * 100)}%
            </span>
          </div>
          <ChoiceRow
            label="Sound set"
            choices={SOUND_KITS.map((k) => ({ value: k.id, label: k.label }))}
            value={snd.kit}
            onChange={(kit) => {
              setSoundSettings({ kit });
              playSound('tap', { preview: true });
            }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', minWidth: 150 }}>Try them</span>
            <div className="snd-try" data-snd="off">
              {TRY_SOUNDS.map((t) => (
                <button key={t.id} type="button" onClick={() => playSound(t.id, { preview: true })}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// A row of choices where one is on, like the colour scheme buttons
function ChoiceRow({ label, choices, value, onChange }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 12, color: 'var(--text-secondary)', minWidth: 150 }}>{label}</span>
      {choices.map((choice) => (
        <button
          key={String(choice.value)}
          className={value === choice.value ? 'btn-primary' : 'btn-secondary'}
          onClick={() => onChange(choice.value)}
          aria-pressed={value === choice.value}
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
}

const ON_OFF = [
  { value: true, label: 'On' },
  { value: false, label: 'Off' }
];
const DWELL_LABELS = { 0: 'Instant', 250: '250 ms', 600: '600 ms' };

export default function SettingsModal({ isOpen, onClose, theme, onThemeChange, onOpenGuide, onOpenAchievements }) {
  const [blenderPath, setBlenderPath] = useState('');
  const [blenderStatus, setBlenderStatus] = useState(null);
  const [cacheStats, setCacheStats] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');
  const externalApps = useExternalApps();
  const [appPath, setAppPath] = useState('');
  const [appName, setAppName] = useState('');
  const [saving, setSaving] = useState(false);
  const hoverPreview = useHoverPreviewSettings();
  const dailies = useDailiesSettings();

  useEffect(() => {
    if (isOpen) {
      loadSettings();
    }
  }, [isOpen]);

  const loadSettings = async () => {
    if (window.electronAPI) {
      const status = await window.electronAPI.getBlenderStatus();
      setBlenderStatus(status);
      setBlenderPath(status.path || '');

      const stats = await window.electronAPI.getCacheStats();
      setCacheStats(stats);
    }
  };

  const handleBrowseBlenderPath = async () => {
    if (window.electronAPI?.openFileDialog) {
      const filePath = await window.electronAPI.openFileDialog({
        filters: [
          { name: 'Blender Executable (blender.exe)', extensions: ['exe'] },
          { name: 'All Executables (*.exe)', extensions: ['exe'] },
          { name: 'All Files (*.*)', extensions: ['*'] }
        ]
      });
      if (filePath) {
        setBlenderPath(filePath);
      }
    }
  };

  const handleSaveBlenderPath = async () => {
    if (!window.electronAPI) return;
    setSaving(true);
    setStatusMsg('');
    try {
      const res = await window.electronAPI.setBlenderPath(blenderPath);
      if (res && res.success) {
        setStatusMsg('Blender path updated successfully!');
        loadSettings();
      } else {
        setStatusMsg(`Error: ${res?.error || 'Path does not exist'}`);
      }
    } catch (err) {
      setStatusMsg(`Error: ${err?.message || err}`);
    }
    setSaving(false);
  };

  const handleBrowseApp = async () => {
    if (window.electronAPI?.openFileDialog) {
      const filePath = await window.electronAPI.openFileDialog({
        filters: [
          { name: 'Applications (*.exe)', extensions: ['exe'] },
          { name: 'All Files (*.*)', extensions: ['*'] }
        ]
      });
      if (filePath) {
        setAppPath(filePath);
      }
    }
  };

  const handleAddApp = async () => {
    setStatusMsg('');
    try {
      await addExternalApp(appPath.trim(), appName);
      setAppPath('');
      setAppName('');
      setStatusMsg('App added. It now appears in the right-click menu as Send to…');
    } catch (err) {
      setStatusMsg(`Error: ${err?.message || err}`);
    }
  };

  const handleRemoveApp = async (app) => {
    setStatusMsg('');
    try {
      await removeExternalApp(app.path);
    } catch (err) {
      setStatusMsg(`Error: ${err?.message || err}`);
    }
  };

  const handleScanApps = async () => {
    setStatusMsg('');
    try {
      const added = await scanExternalApps();
      setStatusMsg(added ? `Added ${added} app${added === 1 ? '' : 's'} found on this PC.` : 'No new apps found on this PC.');
    } catch (err) {
      setStatusMsg(`Error: ${err?.message || err}`);
    }
  };

  const handleClearCache = async () => {
    if (!window.electronAPI) return;
    try {
      const res = await window.electronAPI.clearCache();
      if (res && (res.success || res === true)) {
        setStatusMsg('Cache cleared successfully!');
        loadSettings();
      } else {
        setStatusMsg(`Error: ${res?.error || 'Failed to clear cache'}`);
      }
    } catch (err) {
      setStatusMsg(`Error: ${err?.message || err}`);
    }
  };

  // The section list follows the scroll, and a click on it scrolls to the section
  const bodyRef = useRef(null);
  const [activeSec, setActiveSec] = useState(SECTIONS[0].id);
  const onBodyScroll = () => {
    const body = bodyRef.current;
    if (!body) return;
    const top = body.getBoundingClientRect().top;
    let current = SECTIONS[0].id;
    for (const el of body.querySelectorAll('[data-sec]')) {
      if (el.getBoundingClientRect().top - top <= 48) current = el.dataset.sec;
    }
    if (body.scrollTop + body.clientHeight >= body.scrollHeight - 2) {
      const all = body.querySelectorAll('[data-sec]');
      if (all.length) current = all[all.length - 1].dataset.sec;
    }
    setActiveSec(current);
  };
  const goToSection = (id) => {
    const body = bodyRef.current;
    const el = body?.querySelector(`[data-sec="${id}"]`);
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const top = el.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 12;
    body.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
    setActiveSec(id);
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card settings-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Settings size={16} color="var(--text-main)" />
            <span>Studio Preferences & Configuration</span>
            <span className="version-badge">{APP_VERSION}</span>
          </div>
          <button
            className="icon-btn"
            style={{ width: 28, height: 28 }}
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="set-layout">
        <nav className="set-nav" aria-label="Settings sections">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`set-nav-btn ${activeSec === id ? 'on' : ''}`}
              onClick={() => goToSection(id)}
              aria-current={activeSec === id ? 'true' : undefined}
            >
              <Icon className="set-nav-ico" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="modal-body" ref={bodyRef} onScroll={onBodyScroll}>
          {/* Appearance: colour scheme, remembered between runs */}
          <div data-sec="appearance" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-main)' }}>
              Appearance
            </label>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Dark, Light or System (follows the Windows setting). Your choice is remembered next time you open it.
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  className={theme === t.id ? 'btn-primary' : 'btn-secondary'}
                  onClick={() => onThemeChange(t.id)}
                  title={t.hint}
                  aria-pressed={theme === t.id}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          {/* Accent: one colour for every signal in the app (utils/accent.js) */}
          <div data-sec="accent" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-main)' }}>Accent</label>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              One colour drives the selection, the dots and numerals, the 3D wire and the app icon inside the app.
            </div>
            <AccentSection />
          </div>

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          {/* Dailies: the slate before a viewer and the burn-ins in its corners (utils/dailies.js) */}
          <div data-sec="dailies" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-main)' }}>Dailies</label>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              A short slate with the file's own details appears before a viewer or Quick Look opens, and burn-ins in the corners show the
              name, version, frame, timecode and size as the file reports them. Click or press any key to skip the slate. The slate is off when
              Windows asks for reduced motion.
            </div>
            <ChoiceRow label="Slate before viewers" choices={ON_OFF} value={dailies.slate} onChange={(slate) => setDailiesSettings({ slate })} />
            <ChoiceRow label="Burn-ins in viewers" choices={ON_OFF} value={dailies.burnIns} onChange={(burnIns) => setDailiesSettings({ burnIns })} />
          </div>

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          {/* Hover preview: rest the pointer on a video, audio file, PDF or sequence tile and it plays in the tile */}
          <div data-sec="hover" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-main)' }}>
              Hover preview
            </label>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Rest the pointer on a video, audio file, PDF, image sequence, animated picture or folder tile and it plays inside the tile. The strip along the bottom scrubs.
            </div>
            <ChoiceRow
              label="Play on hover"
              choices={ON_OFF}
              value={hoverPreview.enabled}
              onChange={(enabled) => setHoverPreviewSettings({ enabled })}
            />
            {hoverPreview.enabled && (
              <>
                <ChoiceRow
                  label="Sound for audio files"
                  choices={ON_OFF}
                  value={hoverPreview.sound}
                  onChange={(sound) => setHoverPreviewSettings({ sound })}
                />
                <ChoiceRow
                  label="Wait before it starts"
                  choices={DWELL_CHOICES.map((value) => ({ value, label: DWELL_LABELS[value] }))}
                  value={hoverPreview.dwell}
                  onChange={(dwell) => setHoverPreviewSettings({ dwell })}
                />
              </>
            )}
          </div>

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          {/* Video engine: mpv or the built-in player for the full video viewer (utils/mpvEngine.js) */}
          <VideoEngineSection />

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          {/* Sound: quiet tactile clicks (utils/uiSound.js) */}
          <SoundSection />

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          {/* Updates: check, see what's new, download and install (docs/UPDATES.md) */}
          <div data-sec="updates">
            <UpdateSection />
          </div>

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          {/* Achievements: pop-ups and the Emulsion bubble's look (docs/ACHIEVEMENTS.md) */}
          <div data-sec="achievements" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-main)' }}>
              Achievements
            </label>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Badges for real work. Nothing is sent anywhere; they are saved on this PC.
            </div>
            <AchievementSettings />
            {onOpenAchievements && (
              <div>
                <button className="btn-secondary" onClick={onOpenAchievements}>
                  Open achievements
                </button>
              </div>
            )}
          </div>

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          {/* Documentation: the user guide that ships inside the app */}
          <div data-sec="help" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-main)' }}>
              Documentation
            </label>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              The user guide is built into the app and works offline. It opens in your default browser.
            </div>
            <div>
              <button className="btn-secondary" onClick={onOpenGuide}>
                <CircleHelp size={13} style={{ marginRight: 6, verticalAlign: -2 }} />
                Open the user guide
              </button>
            </div>
          </div>

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          {/* About: the app mark follows the accent */}
          <div className="about-card" data-sec="about">
            <AppMark size={56} />
            <div className="about-text">
              <div className="about-name">CG Artist File Browser</div>
              <div className="about-sub">Version {APP_VERSION} · for Windows · works offline</div>
              <div className="about-sub">Fonts: Geist and Geist Mono (SIL Open Font License), bundled with the app.</div>
            </div>
          </div>

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          {/* Blender Integration Section */}
          <div data-sec="blender" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-main)' }}>
              Blender Executable Path (for .abc & .usd conversion)
            </label>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Blender is used in background headless mode to import Alembic (.abc) and Universal Scene Description (.usd, .usdc, .usda) and convert them to high-speed GPU GLB previews.
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <input
                type="text"
                className="search-input"
                style={{ paddingLeft: 12, fontFamily: 'var(--font-mono)', fontSize: 12, flex: 1 }}
                placeholder="C:\Program Files\Blender Foundation\Blender\blender.exe"
                value={blenderPath}
                onChange={(e) => setBlenderPath(e.target.value)}
              />
              <button
                className="btn-secondary"
                onClick={handleBrowseBlenderPath}
                title="Browse for blender.exe"
                style={{ whiteSpace: 'nowrap' }}
              >
                Browse...
              </button>
              <button className="btn-primary" onClick={handleSaveBlenderPath} disabled={saving}>
                Save
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
              {blenderStatus?.available ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--accent-emerald)', fontSize: 12 }}>
                  <CheckCircle2 size={14} />
                  <span>Blender is detected and ready for .abc / .usd conversion</span>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--c-crimson)', fontSize: 12 }}>
                  <AlertCircle size={14} />
                  <span>Blender not found. Please provide path to blender.exe</span>
                </div>
              )}
            </div>
          </div>

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          {/* External apps: the Send to… entries of the right-click menu */}
          <div data-sec="apps" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-main)' }}>
              External Apps (Send to…)
            </label>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Files chosen in the right-click menu open in these apps, such as Blender or Maya. Apps found on this PC are added automatically.
            </div>

            {externalApps.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>No apps yet. Add one below or scan this PC.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {externalApps.map((app) => (
                  <div
                    key={app.path}
                    style={{
                      background: 'var(--bg-tertiary)',
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-sm)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      fontSize: 12
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ color: 'var(--text-main)', fontWeight: 600 }}>{app.name}</div>
                      <div
                        title={app.path}
                        style={{
                          color: 'var(--text-secondary)',
                          fontFamily: 'var(--font-mono)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {app.path}
                      </div>
                    </div>
                    <button className="filter-btn" onClick={() => handleRemoveApp(app)} title="Remove from the list" style={{ color: 'var(--c-crimson)' }}>
                      <Trash2 size={13} />
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
              <input
                type="text"
                className="search-input"
                style={{ paddingLeft: 12, fontSize: 12, width: 160 }}
                placeholder="Name, e.g. Maya"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
              />
              <input
                type="text"
                className="search-input"
                style={{ paddingLeft: 12, fontFamily: 'var(--font-mono)', fontSize: 12, flex: 1, minWidth: 220 }}
                placeholder="C:\Program Files\Autodesk\Maya2025\bin\maya.exe"
                value={appPath}
                onChange={(e) => setAppPath(e.target.value)}
              />
              <button className="btn-secondary" onClick={handleBrowseApp} title="Browse for an app" style={{ whiteSpace: 'nowrap' }}>
                Browse...
              </button>
              <button className="btn-primary" onClick={handleAddApp} disabled={!appPath.trim()}>
                Add
              </button>
            </div>

            <div>
              <button className="btn-secondary" onClick={handleScanApps} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <RefreshCw size={13} />
                Scan this PC
              </button>
            </div>
          </div>

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          {/* Cache Management */}
          <div data-sec="cache" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-main)' }}>
              Asset Cache Management
            </label>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              The studio caches converted 3D GLBs and rendered thumbnails to make folder browsing instant.
            </div>

            {cacheStats && (
              <div
                style={{
                  background: 'var(--bg-tertiary)',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-sm)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12
                }}
              >
                <div>
                  <span>Disk Used: </span>
                  <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>{cacheStats.sizeMB} MB</span>
                  <span style={{ margin: '0 8px', color: 'var(--border-medium)' }}>|</span>
                  <span>Cached Items: </span>
                  <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>{cacheStats.fileCount}</span>
                </div>
                <button
                  className="filter-btn"
                  onClick={handleClearCache}
                  style={{ color: 'var(--c-crimson)' }}
                >
                  <Trash2 size={13} />
                  Clear Cache
                </button>
              </div>
            )}
          </div>

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          {/* Supported Formats Info */}
          <div data-sec="formats">
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
              Supported File Formats
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12 }}>
              <div style={{ background: 'var(--bg-tertiary)', padding: 10, borderRadius: 6 }}>
                <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>3D Formats:</span>
                <div style={{ color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>
                  OBJ, FBX, GLTF, GLB, STL, PLY, USDZ, USD, USDC, USDA, ABC (Alembic)
                </div>
              </div>
              <div style={{ background: 'var(--bg-tertiary)', padding: 10, borderRadius: 6 }}>
                <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>HDR & Textures:</span>
                <div style={{ color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>
                  Radiance HDR (.hdr), OpenEXR (.exr), PNG, JPG, WebP, TGA
                </div>
              </div>
            </div>
          </div>

          {statusMsg && (
            <div style={{ fontSize: 12, color: 'var(--text-main)', fontWeight: 500 }}>
              {statusMsg}
            </div>
          )}
        </div>
        </div>

        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
