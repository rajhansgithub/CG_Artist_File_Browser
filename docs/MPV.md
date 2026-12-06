# mpv video engine

The full video viewer can play through [mpv](https://mpv.io) instead of the web view's `<video>`. It is **off by
default**: Settings > Video engine > mpv turns it on. With mpv the viewer plays ProRes, DNxHR, HEVC, AV1, MKV, AVI and
anything else FFmpeg decodes, with exact frame steps. Quick Look, the inspector, Compare and hover previews keep the
built-in player.

## Licences (why this is allowed in an MIT app)

- mpv is GPLv2+ by default but **LGPLv2.1+ when built with `-Dgpl=false`**. We ship only that build:
  `mpv-dev-lgpl-x86_64` from [zhongfly/mpv-winbuild](https://github.com/zhongfly/mpv-winbuild), whose FFmpeg is also
  built as LGPL (no x264/x265 or other GPL parts). `scripts/mpv-setup.mjs` refuses a non-LGPL archive.
- [libmpv-wrapper](https://github.com/nini22P/libmpv-wrapper): LGPL 2.1. [tauri-plugin-libmpv](https://github.com/nini22P/tauri-plugin-libmpv): MPL 2.0.
- Both DLLs are loaded at run time from `lib\` next to the exe, never linked statically, so users can swap them.
- `src-tauri/lib/THIRD-PARTY-NOTICES.md`, `LICENSE-LGPL-2.1.txt`, `LICENSE-MPL-2.0.txt` and the generated
  `MPV-BUILD.txt` ship in the installer's `lib\` folder.
- The app's own code stays MIT. Never switch to a GPL mpv or FFmpeg build without relicensing the bundle as GPL.

## Getting the DLLs

They are not in git (about 100 MB unpacked). `tauri dev` and `tauri build` fetch them on Windows through
`scripts/mpv-setup.mjs` when missing; `tauri build` stops if it can't. `npm run mpv:setup` fetches the latest again.
The installer grows by about 30 MB. The portable exe has no `lib\` folder, so it always uses the built-in player.

## How the video is drawn

- `tauri-plugin-libmpv` starts libmpv with `wid` = the main window, so mpv draws in a child window under the WebView2
  page. The main window is `transparent: true` in `tauri.conf.json`; the page stays opaque except while mpv plays.
- `src/utils/mpvEngine.js` `punchHole()` makes the viewer's stage and every layer behind it transparent, and paints the
  page colour back everywhere else through one masked `.mpv-backdrop` layer. `video-margin-ratio` keeps mpv's video on
  the stage's box (ResizeObserver, window resize, full screen).
- `MpvMedia` mimics the bits of `HTMLVideoElement` that `VideoPlayer.jsx` uses, so transport, loops, frame steps and
  shortcuts are shared. Exposure and channel solo become FFmpeg filters (`colorchannelmixer`, `lutrgb`); fit mode and
  zoom become `video-zoom`, `video-unscaled` and `keepaspect`; frame grabs use `screenshot-to-file`.
- If mpv fails to start, the viewer falls back to the built-in player for the rest of the run and Settings says why.

## Known limits

- Fit modes larger than the stage crop instead of scrolling.
- Only one mpv per window, so Compare can't use it yet.
