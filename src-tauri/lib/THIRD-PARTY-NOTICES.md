# mpv video engine: third-party notices

CG Artist File Browser is MIT licensed. Its full video viewer can play through **mpv**, which ships in this
folder as separate, dynamically loaded libraries. Each keeps its own licence:

| File | Project | Licence | Source |
| --- | --- | --- | --- |
| `libmpv-2.dll` | mpv (libmpv), built **without GPL parts** (`-Dgpl=false`), with FFmpeg built as LGPL | LGPL 2.1 or later (`LICENSE-LGPL-2.1.txt`) | https://github.com/mpv-player/mpv and https://ffmpeg.org, build scripts at https://github.com/zhongfly/mpv-winbuild (the exact build is named in `MPV-BUILD.txt`) |
| `libmpv-wrapper.dll` | libmpv-wrapper | LGPL 2.1 (`LICENSE-LGPL-2.1.txt`) | https://github.com/nini22P/libmpv-wrapper |
| inside the app's exe | tauri-plugin-libmpv | MPL 2.0 (`LICENSE-MPL-2.0.txt`) | https://github.com/nini22P/tauri-plugin-libmpv |

mpv and FFmpeg are not changed by this app. You may replace `libmpv-2.dll` and `libmpv-wrapper.dll` with your own
builds of the same libraries; the app loads whatever is in this folder. Source code for the exact versions shipped
is available from the links above, or on request through the app's GitHub issues:
https://github.com/rajhansgithub/CG_Artist_File_Browser/issues

This product includes software developed by the mpv and FFmpeg projects.
