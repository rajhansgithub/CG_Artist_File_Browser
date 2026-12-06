# src-tauri/lib

Files here are bundled next to the app's exe (`bundle.resources` in `tauri.conf.json`).

The mpv DLLs (`libmpv-2.dll`, `libmpv-wrapper.dll`) and `MPV-BUILD.txt` are **not in git**. Get them with:

    npm run mpv:setup

`npm run release` runs it for you and stops if they are missing. See `docs/MPV.md`.
