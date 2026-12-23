---
title: Release notes
layer: shared
nav: Release notes
summary: What has been added and fixed, grouped by area, in plain words. The current version is 1.30.0.
order: 2
---

The current version is **1.30.0**. This list groups the changes by what you see in the app. Version numbers for each release are in the project's history on GitHub.

## Sound in the video compare (1.30.0)

- When you compare two videos you can now listen to either one: press **A** or **B** next to the speaker to hear only that clip. `M` turns the sound on and off, `S` switches to the other clip, and there is a volume slider. The sound is off until you turn it on.
- The sound of both clips shows above the timeline, A in coral and B in sky, with the clip you hear drawn stronger. Pick a loudness curve, the waveform, or the frequencies at the playhead. Click or drag in the curve or the waveform to move through the clips.
- **B offset** moves B's sound along with its picture, so two takes can be lined up by their waveforms.
- Fixed: with a negative B offset, playback jumped past the start and got stuck.

## A trusted-looking installer (1.29.2)

- The installer and the uninstaller now show the app icon instead of the generic installer icon, and the installer's Welcome and Finish pages show the app mark.
- The program files carry full details: publisher Emulsion Labs, a copyright line, a description and a home page. Windows shows them in the file's Properties and in Settings > Apps.
- The build can now sign the app, the installer and the uninstaller with a code signing certificate, so Windows names the publisher instead of "Unknown publisher". It switches on once a certificate is set up.

## App icon in Indigo (1.29.1)

- The app icon (window, taskbar, installer, desktop and Start menu shortcuts) now uses the Indigo of the new look on a graphite plate, instead of Lime.
- Windows keeps its own copy of program icons, so a shortcut could go on showing an old icon after an update. On the first start of each new version the app now asks Windows to refresh that copy once.

## A cleaner, quieter look (1.29.0)

- A calmer look built on a studio palette: graphite and paper surfaces, with colour only where it means something. Indigo is the new default accent (Lime is still a preset), and the ten accent presets are Indigo, Sky, Coral, Amber, Sage, Crimson, Slate, Stone, Paper white and Lime.
- New fonts: Geist for words and Geist Mono for numbers, sizes, paths and keys. Both are built into the app.
- The toolbar and the filter dock are frosted glass capsules. Each tile's file type chip has a small dot in that type's colour, versions show as a quiet `v012` chip, and colour labels show as a dot on the tile (with the label's name elsewhere). Compare A is coral, B is sky, and stars are amber.
- Folder tiles are **Exploded**: up to four real pictures from inside the folder float in layers over a tilted plate. Move the pointer across the tile to bring each picture to the front.
- A **filmstrip** under every viewer: a glass pill shows the open file and where it is in the folder. Click it (or press `T`) to slide up a row of the files around it, and click one to open it. It starts hidden in the 3D viewer, video, image sequences and audio, where the room matters most, and remembers what you chose for each kind of viewer.
- The sidebar can be hidden for more room: `Ctrl` + `B`, the button at the bottom of the rail (or next to the name in Pro mode), and the button at the left of the toolbar brings it back. It is remembered.
- Very quiet tactile sounds for clicks, toggles, opening a viewer, stars, deletes and finished copies, never on hover or scroll and silent while media plays. Settings > **Sound** turns them on or off, sets the volume, picks one of three sets and lets you try each one.
- Settings has a list on the left with an icon for each part that jumps to it.

## A new look: farm and dailies (1.28.0)

- The whole app has a new look: charcoal and eggshell surfaces, mono labels, rounded tiles and one accent colour. The theme is **Dark**, **Light** or **System**. Older saved themes (Obsidian Dark, Dark Gray, True Black) become Dark, and Light stays Light.
- Pick the accent colour yourself: a colour square, a hue strip, H, S and V fields (drag a label to scrub, Shift for fine steps, Ctrl for coarse ones), a hex box, an eyedropper and ten presets. The Accent button in the top bar opens a small picker; Settings has the full one. The app nudges the colour where it would be hard to read on charcoal or eggshell and tells you so.
- A new app icon, a clapper slate over two rings made of dots, in the window, the installer files, the sidebar, the About card, Quick Look and the guide. The mark follows the accent colour inside the app.
- Number series show what they hold: a strip of dots above the name of an image sequence, a UDIM set or a texture set, one dot per chunk, with missing frames or tiles left dim. A version from the name (`v012`) shows as a small numeral on the tile, and the Inspector lists the other versions of the same file in the folder (**Version stack**); click one to select it.
- A colour label also shows on the tile as a stamp with the label's name.
- A short slate with the file's details appears before a viewer or Quick Look opens (click or press any key to skip it), and burn-ins in the corners of pictures and video show the name, shot, version, frame, timecode and pixel size. Both can be turned off in Settings > Dailies. The slate is skipped when Windows asks for reduced motion.
- The strip on a playing hover preview is a row of dots (played ones in the accent colour, the playhead as a ringed dot) with the shot and the frame or time over it.
- A **Jobs** list in the sidebar shows copies, moves and a running batch convert while they work, with one dot per file. The batch converter shows each file's own time.

## Folders, network and navigation

- The sidebar always fits its width. Drive and network drive cards shrink, long names are cut with an ellipsis (hover shows the full name), and there is no bottom scroll bar.
- Folder navigation with a history, back and forward, and the mouse side buttons.
- Mapped and typed network shares in the sidebar, with sign-in for shares that refuse guest access. Saved sign-ins reconnect when the app starts.
- Recent folders, pinned folders and starred files in the sidebar.
- A details view like File Explorer's, with sortable columns.
- In-place refresh with `F5`, `Ctrl` + `R` and the header button; the selection and view stay.

## Viewers

- 3D viewer with lighting presets, shading modes, matcaps, wireframe, cameras and turntable.
- 3D viewer wireframe now shows the original quads and n-gons instead of triangles. A Normals panel softens or hardens edges by angle, like Maya, and a UV view (button or `U`) shows the UV layout.
- Smooth preview in the 3D viewer (button or `3`, like Maya) shows the meshes smoothed, with the wireframe staying on the original lines. A Colors button (or `C`) gives each mesh its own colour so parts are easy to tell apart. Both start off.
- USD, Alembic and Blender files converted in the background with Blender, plus a 3D model outliner.
- HDR and EXR inspector with a 360° view, exposure, tone mapping, channel solo, eyedropper and probes.
- Render textures (`.tx`, `.tex`) with mip levels and a "sharp enough?" check.
- Image sequences that play as one sequence, PDF viewing, video and audio players.
- Markdown (`.md`) documents in a clean reading page, with pictures and animated GIFs from next to the file or from a network drive, tables, code blocks, task lists, links and a heading outline.
- Compare with wipe, side-by-side, A/B toggle and diff, for pictures, videos and 3D models. Align Features scales a smaller picture up to match the larger one.

## Browsing and working with files

- Multi-select with `Ctrl` and `Shift`, box selection, and a right-click menu.
- Quick Look with `Space`: a floating preview that follows the arrow keys and can scrub video.
- Hover preview: rest the pointer on a tile and it plays inside the tile. Videos, audio files (with sound), PDFs (page by page), animated GIF and WebP files, and folders (cycling through the pictures inside) all play, and so do image sequences wherever one is shown as a single tile. A thin line at the top fills while it waits to start.
- Scrub with the strip along the bottom of a playing tile: the pointer's position is the time, and the mouse wheel steps one frame, page or picture. Move the pointer back up and it plays on from there. Settings > Hover preview turns it off, turns the sound off and sets how long it waits (instant, 250 ms or 600 ms). Only one tile plays at a time, and nothing starts while you click, drag or box select.
- Colour labels and tags for files and folders, with a label filter.
- Custom folder icons from a CG library, plus your own PNG, SVG, ICO, WebP and JPG files.
- Send to apps from the right-click menu.
- Batch conversion of images to PNG, JPG, TIFF, BMP, TGA and WebP, without overwriting files.
- A duplicate finder: right-click a folder and choose **Find duplicates…** to list the folders and files under it that are copies of each other, with a 0 to 100% similarity score. It checks by name and size, or by file contents, and never moves or deletes anything.
- Delete to the Recycle Bin, with a confirmation; permanent delete only on `Shift` + `Delete`.
- Keyboard shortcut card on `?` and `F1`.
- A Help button in the top bar (and a Documentation entry in Settings) that opens this guide in your browser. The guide is built into the app and works offline.

## Speed and stability

- Faster and non-freezing thumbnails for large multi-layer EXR files.
- Grid virtualisation for large folders.
- The 3D view no longer turns black after the window or a side panel changes size.
- Thumbnail cache with a clear button in Settings.

## Updates

- Check for updates from inside the app: Settings > Updates shows what is new and installs it with one click. The installed app updates itself and opens again; the portable exe replaces itself where it is.
- Every update is checked against our signature first, so a broken, changed or older file is never installed. If the new portable version does not start, the old one is put back.
- A quiet check once a day (can be turned off) puts a small dot on the Settings button when a new version is out. Nothing installs without a click.

## Achievements

- Achievements: badges for real work, like opening models and HDRs, organising files and finishing batch jobs. Each badge climbs from Bronze to Ruby as lens iris medals, with Diamond and Ruby as real cut stones. Sets of four make certified showreels.
- Levels and ranks, a pop-up when you earn something (it waits until no viewer, window or job is open), and a full view where you can tilt a medal and turn it over to its certificate.
- Emulsion, the rarest tier, opens only after a long stretch of real work. Nothing can be bought, nothing is sent anywhere, and idle time never counts.
- Open an earned medal to see it as a real 3D object in its iris housing. Drag to turn it any way, flick to spin it, click to turn it over to its certificate. Diamond and Ruby are real cut stones, and the Emulsion bubble sits in the ring.
- Medals gather dust and, after a few weeks, a cobweb on the shelf. Polish them in the full view. It is only a look: no XP is ever taken away.
- The trophy button in the side rail (or the Pro sidebar) opens it. Settings has an Achievements section for the pop-ups and the Emulsion bubble's look.

## Looks

- The frosted-glass blur behind toolbars, docks and windows works again in the built app.

- A new cleaner look with a Simple and Pro mode.
- Edge-to-edge tiles with the file name always shown, small pictures from inside each folder, and Compare A/B and stars that stay on the tile.
- Drives in the Simple side rail, the folder path and free space under the folder name, and the file filters in a dock at the bottom with a tile size slider.
- A richer Inspector: colour channel buttons, the texture set, colour labels and tags, and Send to apps.
- Tiles are sized to their pictures, like a photo gallery. Each row is as tall as its pictures and fills the width, so wide renders, videos and HDRs leave no empty space under them. The tile size slider and `Ctrl` + wheel set the row height.
- A new 3D viewer layout: the controls sit in a dock at the bottom, with Close in the top right. Pro mode adds a Model panel on the right with the counts, size, materials, snap views, light angle and display switches, and the outliner opens on the left.
- Four colour themes: Obsidian Dark, Dark Gray, True Black and Light.
- Inspector drawer that can be resized by dragging its edge.
