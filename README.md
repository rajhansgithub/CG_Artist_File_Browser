# CG Artist File Browser

<div align="center">

<img src="docs/app-mark.svg" width="96" height="96" alt="CG Artist File Browser icon: a clapper slate over two rings, made of dots">

[![Release](https://img.shields.io/github/v/release/rajhansgithub/CG_Artist_File_Browser?include_prereleases&color=5b78fa&style=flat-square)](https://github.com/rajhansgithub/CG_Artist_File_Browser/releases)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64-blue?style=flat-square)](https://github.com/rajhansgithub/CG_Artist_File_Browser)
[![Tauri](https://img.shields.io/badge/Tauri-v2-FFC131?style=flat-square&logo=tauri&logoColor=white)](https://tauri.app/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-r186-black?style=flat-square&logo=three.js)](https://threejs.org/)
[![License](https://img.shields.io/badge/license-MIT-green?style=flat-square)](LICENSE)

**A blazing-fast, GPU-accelerated local 3D model, HDR/EXR panoramic skybox, texture, video, and audio file browser and inspector tailored for CG, VFX, and Game artists.**

[Features](#-key-features) • [Supported Formats](#-supported-formats) • [Installation & Releases](#-installation--releases) • [Building from Source](#-building-from-source) • [Roadmap](#-incremental-versioning-roadmap)

</div>

---

## ⚡ Overview

**CG Artist File Browser** bridges the gap between traditional file managers and specialized 3D DCC tools. Built with **Tauri v2**, **Rust**, **React 19**, and **Three.js**, it delivers instantaneous local directory indexing, GPU-accelerated previews, 32-bit floating point HDR/EXR analysis, side-by-side image comparison (NVIDIA iCAT-style), and seamless background Blender conversions without heavy desktop overhead.

---

## 🚀 Key Features

### 🖥️ Smart Auto-Switching Viewport
- **Universal Drag & Drop**: Drag any file or folder from Windows Explorer directly into the application.
- **Context-Aware Routing**: Dropping a 3D model switches to the 3D Studio; dropping an HDR/EXR opens the 360° inspector; dropping an image or video switches to their respective viewers; dropping a folder instantly navigates into it.
- **Multi-File Compare Drop**: Drop two images or HDR maps simultaneously to automatically launch the side-by-side comparison workspace.
- **In-App Dragging**: Drag asset cards within the browser directly onto the floating Compare Dock slots.
- **Network Drives & Shares**: Mapped network drives (`Z:`) show up next to local drives. Click the empty part of the path bar (or press `Ctrl`+`L`) and type a path such as `\\mypc\library` or `//mypc/library`, just like File Explorer; opened shares are remembered in the sidebar. If Windows blocks a share the app cannot sign in to (error 1272), use the **+** next to NETWORK LOCATIONS to connect with a username and password; the password is kept in Windows Credential Manager and the share reconnects every time the app starts. Slow or offline shares never freeze the app.

### 🎞️ Farm & Dailies Look (v1.28.0)
- **Dark, Light or System** theme with one **accent colour** you pick (HSV picker, hex, eyedropper, ten presets; the Accent button in the top bar). Everything in the app follows it, including the 3D wire and the app icon.
- **Series at a glance**: image sequences, UDIM sets and texture sets show a strip of dots on the tile, one per chunk, with missing frames or tiles left dim. A `v012` in the name shows as a small numeral on the tile, and the Inspector lists the other versions of the file in the folder.
- **Slate and burn-ins**: a short slate with the file's own details before a viewer or Quick Look opens, and burn-ins (name, shot, version, frame, timecode, pixel size) in the corners of pictures and video. Both are switches in Settings > Dailies.
- **Jobs**: copies, moves and batch conversions show in the sidebar while they run.
- Fonts (Geist and Geist Mono, SIL Open Font License) are built into the app, so it never asks the network for them.

### ✨ Clean & Tactile Look (v1.29.0)
- A calmer **studio palette** (graphite and paper, Indigo accent by default) with colour only where it carries meaning: one colour per file type, coral / sky for Compare A / B, amber for stars.
- **Geist** and **Geist Mono** fonts, bundled (SIL Open Font License). Frosted glass toolbar and filter dock.
- **Exploded folder tiles**: real pictures from inside the folder float in layers; move across the tile to bring each to the front.
- **Viewer filmstrip**: a glass pill under every viewer (or `T`) slides up the folder's files; it starts hidden in 3D, video, sequences and audio and remembers your choice per viewer.
- **Hide the sidebar** with `Ctrl` + `B`.
- **Tactile sounds**: very quiet clicks, never on hover or scroll, silent while media plays. Settings > Sound: on / off, volume, three sets and a preview.

### 🧊 3D Studio Viewport (WebGL / Three.js)
- **Interactive Orbit Controls**: Smooth orbit, pan, and zoom with auto-centering and framing bounding boxes.
- **Studio Lighting Presets**: Switch between Studio Three-Point, Neutral Diffuse, Sunset Rim, High-Contrast Key, and Rim-Only lighting presets.
- **Shading & Inspection Modes**: Full Lit PBR, Wireframe, Wireframe Overlay, Normal Map Visualization, and Clay mode.
- **MatCaps**: Clay, Red Wax, Chrome, Zebra and Ceramic MatCap shading (in the Shading Mode list) to read form, dents and surface flow without lights.
- **Camera & Lights**: Focal length presets (18, 35, 50, 85 and 200 mm), an Ortho projection for silhouette checks, Front / Back / Left / Right / Top snap views (numpad `1`, `3`, `7`, `Ctrl` for the opposite side, `5` toggles Ortho) and a Light slider that turns the light rig around the model.
- **Wireframe, Normals & UV View**: The wireframe shows the original quads and n-gons, not the triangulation inside them (real triangle meshes and STL still show triangles). A Normals panel softens or hardens edges by angle, like Maya, without changing the file. A UV button (or `U`) shows the UV layout of the model or the picked object.
- **Smooth Preview & Mesh Colors**: A Smooth button (or `3`, like Maya) shows the meshes subdivided for a smooth look, without changing the file. A Colors button (or `C`) gives every mesh its own colour so parts are easy to spot. Both start off.
- **Turntable & Animation**: 360° turntable rotation with adjustable speed and full playback controls for rigged skeletal animations.
- **Mesh Statistics**: Real-time vertex count, triangle count, geometry bounding size, and draw-call telemetry.

### 🌅 32-Bit Float HDR & EXR Inspector
- **360° Equirectangular Panoramic Skybox**: Opens straight into the interactive spherical dome (switch to the flat view from the toolbar) with smooth horizon locks.
- **Dynamic Exposure EV Controls**: Real-time exposure adjustment spanning EV -10.0 to +10.0.
- **Tone-Mapping Operators**: ACES Filmic, Reinhard, AgX, Linear, and Neutral tone-mapping pipelines.
- **Precision Color Eyedropper**: Inspect raw 32-bit floating-point linear RGB values, normalized hex codes, and luminance per pixel.
- **RGB Channel Soloing**: Isolate Red, Green, Blue, Alpha, or Luminance channels on the fly.

### ⚖️ NVIDIA iCAT-Style Split Comparison Tool
- **Interactive Vertical Wipe Curtain**: Drag the split-screen handle to inspect fine pixel differences between two revisions (Slot A vs Slot B).
- **Synchronized Pan & Zoom**: Pan and zoom both assets in tandem with sub-pixel alignment.
- **Comparison Modes**:
  - `Key 1`: Split-Screen Wipe Slider
  - `Key 2`: Side-by-Side Dual Viewport
  - `Key 3`: Difference Blend Mode
  - `Key 4`: Overlay Blend Mode with opacity slider
  - `Key 5`: Instant A/B Toggle Flips
- **Video sound**: Listen to clip A or clip B alone while both play in step, and see both sounds over the timeline as a loudness curve, a waveform or live frequencies.

### 🧱 Arnold `.tx` & RenderMan `.tex` Texture Viewer
- **Opens render textures directly** (straight onto the "In the render" view, with a Texture tab for browsing levels): the mip levels, tiles and channels of `.tx` and `.tex` files, with grid thumbnails read from a small mip level so big folders stay fast.
- **"Will it be sharp enough?"**: pick the final render size (1K, 2K, 3K, 4K, 8K), slide how much of the frame the object covers (or type a pixel size, e.g. "10 pixels") and see the texture as it lands on the pixels of that render, magnified so single pixels are visible.
- **Plain-words verdict**: *Too soft*, *A little soft*, *Sharp enough*, *More than enough* or *Overkill*, plus the texture size you actually need and which mip level the renderer reads.
- **Where does it hold up?** A colour chart of every shot size and distance for the open texture, and a mip level list where you can click a smaller level to test "is 2K enough?".
- **Texture size is read from your file**: an 8K `.tx` shows as 8K with its real mip levels. A "Texture size" choice also lets you try a bigger size than the file ("what if this were 8K?") for the verdict and chart; it is labelled as a what-if, and the preview keeps showing the file's real pixels.
- Files it cannot read (OpenEXR-based or Pixar-compressed textures, or a `.tex` that is really a LaTeX document) show a clear message instead of failing silently.

### ⚙️ Blender 3D Conversion Engine
- **Automatic Background Asset Converter**: Seamlessly opens non-native formats like Universal Scene Description (`.usd`, `.usda`, `.usdc`, `.usdz`), Alembic (`.abc`), and Blender native files (`.blend`) by converting them on the fly to optimized WebGL `.glb`.
- Auto-detects installed Blender instances across standard program directories.

### ⚡ Blazing Local Performance
- **Rust Backend**: Fast multi-threaded disk indexing via `sysinfo`, `walkdir`, and `rayon`.
- **Persistent Disk Caching**: MD5 hash-keyed thumbnail cache on disk ensures instant loads when reopening large folders.
- **Ctrl + Wheel Grid Resizing**: Dynamically adjust thumbnail sizes from 120px to 500px in real-time (Large icons view).
- **Large icons & Details views**: Switch between the thumbnail grid and a Windows Explorer-style Details list (name, date modified, type, size) from the bar above the files; your choice is remembered.
- **Duplicate finder**: Right-click a folder → **Find duplicates…** to list the folders and files under it that are copies of each other, with a 0–100% similarity score per folder. Fast mode matches name and size; exact mode compares file contents and finds renamed copies. Report only: nothing is moved or deleted.
- **Folder icons**: Folders you customised in File Explorer keep their icon here. Right-click any folder → **Change icon…** to pick one from a library made for CG work (3D, texturing, HDRIs, VFX, animation, media, scripts and more) or import your own PNG/SVG/ICO (software logos, studio marks). Your choices are remembered, including in the portable `.exe`.

---

## 📁 Supported Formats

| Category | Extensions | Features |
| :--- | :--- | :--- |
| **3D Meshes** | `.obj`, `.fbx`, `.gltf`, `.glb`, `.stl`, `.ply`, `.usd`, `.usda`, `.usdc`, `.usdz`, `.abc` | PBR Shading, Normal Maps, Wireframe, Turntable, Animations |
| **Radiance & HDR** | `.hdr`, `.exr` | 360° Spherical Skybox, 32-bit Float Probe, EV Slider, Tone Mapping |
| **2D Images & Textures**| `.png`, `.jpg`, `.jpeg`, `.webp`, `.tif`, `.tiff`, `.tga`, `.dds`, `.psd`, `.bmp` | Pan/Zoom, Channel Solo, Metadata, iCAT Comparison |
| **Render Textures** | `.tx` (Arnold), `.tex` (RenderMan) | Mip level browser, channel solo, "Will it be sharp enough?" render-size check |
| **Video** | `.mp4`, `.mov`, `.webm`, `.mkv`, `.avi` | Frame scrubber, loop playback, speed control |
| **Audio** | `.wav`, `.mp3`, `.ogg`, `.flac`, `.aac`, `.aiff`, `.m4a` | Waveform visualizer, loop playback, audio properties |
| **PDF** | `.pdf` | First-page thumbnails, continuous-scroll viewer, page jump, zoom / fit width / fit page, rotate |
| **Markdown** | `.md`, `.markdown` | Clean reading page with inline pictures and animated GIFs (next to the file or on a network drive), tables, code blocks, task lists, links, heading outline, themes |

---

## 📦 Installation & Releases

Pre-compiled standalone Windows executables and installers are published with every update on GitHub Releases.

1. Navigate to the [Releases](https://github.com/rajhansgithub/CG_Artist_File_Browser/releases) page.
2. Download the latest release:
   - **`CG-Artist-File-Browser-Setup-*.exe`**: Full Windows installer with desktop shortcut and uninstaller.
   - **`CG-Artist-File-Browser-*-Portable.exe`**: Standalone portable executable (runs without installation).

---

## 🛠️ Building from Source

### Prerequisites
- [Node.js](https://nodejs.org/) (v20+ recommended)
- [Rust](https://rustup.rs/) (v1.80+) with `x86_64-pc-windows-msvc` toolchain
- [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) or Visual Studio with Desktop C++
- [WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) (pre-installed on Windows 10/11)

### Setup & Development

```bash
# Clone the repository
git clone https://github.com/rajhansgithub/CG_Artist_File_Browser.git
cd CG_Artist_File_Browser

# Install frontend dependencies
npm install

# Run in development mode (Vite + Tauri)
npm run tauri:dev
```

### Production Build

```bash
# Build production bundle (.exe & installer)
npm run tauri:build
```
Compiled output will be placed in `src-tauri/target/release/bundle/nsis/`.

---

## 🗺️ Incremental Versioning Roadmap

We follow an iterative release cadence with standalone testable builds for each milestone adhering to [Semantic Versioning rules](docs/ARCHITECTURE.md#-release-versioning-rules-semver-standard):

- [x] **v1.0.0-beta**: Initial Tauri v2 desktop release. Full native drag & drop integration, 3D Studio, 32-bit float HDR/EXR inspector, and iCAT comparison dock.
- [x] **v1.0.8**: Viewport wireframe overhaul, dynamic polygonOffset, USD/Alembic embedded converter, and performance tuning.
- [x] **v1.0.9**: Multi-threaded folder indexing (Rayon), native Rust thumbnail pipeline (HDR, EXR, TIFF, TGA, PNG, JPEG, WebP, BMP), raw IPC ArrayBuffer streaming, and Hold-E exposure EV grading in HDR/EXR inspector.
- [x] **v1.0.10**: Seamless viewport lifecycle management — auto-closes any open asset viewer when navigating to folders from sidebar, pinned favorites, drives, or breadcrumbs.
- [x] **v1.28.0**: Farm & dailies look: Dark / Light / System with a picked accent colour, a new app icon, series strips and version numerals on tiles, version stack in the Inspector, slate and burn-ins, and a Jobs list.
- [x] **v1.30.0**: Sound in the video compare: listen to A or B alone, and see both as a loudness curve, a waveform or live frequencies.
- [x] **v1.29.2**: The installer and uninstaller show the app icon, the files carry publisher and copyright details, and the build is ready for code signing (no more "Unknown publisher" once a certificate is added).
- [x] **v1.29.1**: The app icon in Indigo, and Windows now refreshes its cached shortcut icons after an update.
- [x] **v1.29.0**: Clean & tactile look: studio palette with an Indigo accent, Geist fonts, Exploded folder tiles, a filmstrip pill under the viewers, sidebar hide (`Ctrl` + `B`), quiet UI sounds and Settings > Sound.
- [ ] **v1.0.11**: Next patch release (bug fixes, small UI adjustments, dependency updates, and maintenance).
- [ ] **v1.1.0**: Next feature milestone release (features from [`docs/ROADMAP.md`](docs/ROADMAP.md) like USD hierarchy inspection, image sequence playback, batch converter).

---

## ⌨️ Controls & Shortcuts

| Action | Control |
| :--- | :--- |
| **Open Asset** | `Double Click` or `Space` on selected asset card |
| **Quick Look** | `Space` on the selected file opens a small floating window over the grid with its viewer (audio and video start playing), `Space` or `Esc` closes it, the arrow keys move through the folder and the window follows, `Enter` or double-click opens the full viewer |
| **Hover preview** | Rest the pointer on a video, audio, PDF, GIF / WebP or folder tile and it plays inside the tile; the strip along the bottom scrubs (pointer position = time), the mouse wheel over the strip steps one frame. Settings > Hover preview |
| **Shortcut list** | `?` or `F1` shows every shortcut in the app, `Esc` closes it |
| **Grid Resize** | `Ctrl + Mouse Wheel` (Large icons view only) |
| **Move the selection** | `Arrow keys` in the folder view, `Home` / `End` for first / last, `Page Up` / `Page Down` a screen at a time |
| **Select several items** | `Ctrl + Click` to add or remove one, `Shift + Click` for a range, `Shift + Arrow keys` to extend, `Ctrl + A` for all |
| **Box select** | Drag on empty space in the grid or the Details list; clicking empty space clears the selection |
| **Open the selected item** | `Enter` (folders open, files open in their viewer) |
| **Parent folder** | `Backspace` or the up arrow in the address bar |
| **Folder history** | `Alt + Left` / `Alt + Right` or the back / forward buttons (the mouse's back / forward buttons work too) |
| **Sort** | The **Name** button in the address bar (name, date modified, size, type, folders first), or click a column header in Details view; remembered per folder |
| **Orbit 3D Scene** | `Left Click + Drag` |
| **Pan 3D / Image** | `Right Click + Drag` |
| **Zoom** | `Mouse Wheel` |
| **iCAT Wipe Mode** | `1` |
| **Side-by-Side Mode** | `2` |
| **Difference Mode** | `3` |
| **Overlay Mode** | `4` |
| **A/B Instant Flip** | `5` |
| **Reveal in Explorer** | `External Link Icon` on card / Header |
| **Render textures (.tx / .tex)** | `Left` / `Right` arrows switch texture, `Mouse Wheel` zoom and `Left Click + Drag` pan in the Texture tab, drag to move around the preview in the In the render tab, `Esc` closes |
| **PDF: next / previous page** | `Page Down` / `Page Up` (or `Space` / `Shift + Space`), `Home` / `End` for first / last |
| **PDF: zoom** | `Ctrl + Mouse Wheel`, `+` / `-`, `Ctrl + 0` fit width, `F` fit page, `Ctrl + 1` 100% |
| **PDF: rotate / pan** | `R` rotates 90°, `Left Click + Drag` pans, `Left` / `Right` arrows switch PDF |
| **Markdown** | `O` outline, `S` formatted / source, `+` / `-` or `Ctrl + Mouse Wheel` text size, `Backspace` back after a link, `Left` / `Right` arrows switch file |

---

## 📚 Documentation

- [Architecture & Setup](docs/ARCHITECTURE.md): how the React UI, the Tauri bridge and the Rust backend fit together, the IPC command map, build and release steps.
- [Roadmap & Feature Ideas](docs/ROADMAP.md): proposed features and the prioritized plan.
- [User guide](docs/site/index.html): a quick start with pictures, animated clips, a shortcut card and "How do I…?" answers, plus a deep dive page for each feature. It works offline: open `docs/site/index.html` in a browser, and search with `/`.

---

## 📄 License

Distributed under the MIT License. See [LICENSE](LICENSE) for more information.

The sound of video clips is read with [Symphonia](https://github.com/pdeljanov/Symphonia), used unmodified under the [Mozilla Public License 2.0](https://mozilla.org/MPL/2.0/).

---

<div align="center">
  <sub>Maintained by <a href="https://github.com/rajhansgithub">rajhansgithub</a>. Built with ❤️ for the CG & VFX Community.</sub>
</div>
