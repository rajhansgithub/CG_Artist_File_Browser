---
title: Settings and themes
layer: deep
nav: Settings and themes
summary: The settings window: the theme and accent colour, dailies (slate and burn-ins), hover preview, sound, updates, the user guide link, the Blender path, the send-to apps and the asset cache.
order: 16
counterpart: quick/how-do-i
---

## Opening Settings

Click the gear at the top right, or **Studio Preferences & Configuration**. The window has these parts: appearance and accent, dailies, hover preview, sound, updates, achievements, documentation, About, Blender, external apps, the asset cache and the file formats. The list on the left, with an icon for each part, jumps to it and shows where you are as you scroll.

![The settings window with the appearance and Blender options](media:settings-themes.webp "Appearance at the top, then Blender, External apps and the asset cache")

## Appearance

Three themes are available: **Dark** (graphite), **Light** (paper) and **System**, which follows the Windows setting and changes with it. The choice is remembered and applies at once. If an older version saved Obsidian Dark, Dark Gray or True Black, you get Dark; Light stays Light.

## Accent colour

One colour drives the selection, the dots and numerals on the tiles, the 3D wire and the app icon inside the app. Pick it in Settings, or with the **Accent** button in the top bar.

- Click or drag in the colour square (saturation and value) and the strip under it (hue), or type into the **H**, **S**, **V** and **HEX** boxes. Drag a letter sideways to scrub that value: hold **Shift** for fine steps, **Ctrl** for coarse ones.
- **Eyedropper** picks a colour from anywhere on the screen.
- Ten presets from the studio palette are tuned for both themes: Indigo, Sky, Coral, Amber, Sage, Crimson, Slate, Stone, Paper white and Lime. Hover one to see how its dots look.
- Where a colour would be hard to read on Dark or Light, the app uses a slightly adjusted shade for text and dots, and a note under the picker says so.
- **Reset to Indigo** goes back to the default (`#5b78fa`). Lime, the 1.28.0 colour, is still a preset.

The colour is remembered, and pictures drawn by the app (the 3D wire, the UV view) follow a change at once.

## Dailies

- **Slate before viewers** shows the file's name, shot, version, size, date and (when the file says so) pixel size, frame rate and duration for about half a second before a viewer or Quick Look opens. Click or press any key to skip it. It is not shown when Windows asks for reduced motion.
- **Burn-ins in viewers** puts the name with its SEQ and SH codes, the version, the frame number, the timecode and the pixel size in the corners of pictures, sequences, videos, textures and models. Only what the file name, the file header or the player knows is shown.

## Hover preview

Rest the pointer on a video, audio file, PDF, animated GIF or WebP, or a folder with pictures in it, and the tile plays by itself. The choices are remembered.

- **Play on hover** turns the feature on or off. It is on by default.
- **Sound for audio files** decides whether audio tiles make sound. Videos always play silently.
- **Wait before it starts** is how long the pointer must rest on a tile: instant, 250 ms (the default) or 600 ms. A longer wait is calmer when you sweep the pointer across a busy folder.

How the strip, the mouse wheel and the hover bar work is in [Quick Look](@deep/quick-look#hover-preview).

## Sound

Very quiet clicks, made by the app itself (there are no sound files), follow what you do: a button press, a toggle, picking a file, a viewer opening or closing, a star, a delete, a finished copy and a step of the tile size slider. There is never a sound on hover or scroll, and the app stays silent while a video or audio file plays.

- **UI sounds** turns them on or off. They are on by default.
- **Volume** sets how loud they are (40 % by default).
- **Sound set**: **Soft** (paper and felt clicks), **Click** (crisp switches) or **Felt** (low, round taps).
- **Try them** plays each sound once, even while they are off.

## Updates

**Check for updates** asks for the newest version. When there is one, you see its number, the date and what is new, with **Download and install** and **Skip this version**.

- The installed app closes, installs the update with a small progress bar and opens again. Settings and files stay as they are.
- The portable exe replaces itself in the same folder. The old exe is kept until the new one opens, and put back if it does not. A portable exe in a folder you cannot write to (such as Program Files) cannot update itself: move it, or use **Open the download page**.
- Every download is checked against the app's signature before anything changes. A file that fails the check is not installed.
- **Check once a day** looks quietly in the background. When a new version is out, a dot appears on the Settings button and a small notice in the corner. Without internet nothing is shown; it tries again later. Only the version information is fetched; nothing about you or your files is sent.

## Documentation

**Open the user guide** opens this guide in your default browser. It is the same as the question-mark **Help** button in the top bar. The guide is built into the app and works without the internet; the first time you open it, the app saves a copy in its data folder and opens that copy.

## Blender

The **Blender Executable Path** box shows the Blender the app will use for USD, Alembic and Blender files. The status line under it says whether Blender was found. Use **Browse** to choose the `blender.exe` yourself and **Save** to keep it. See [USD, Alembic and Blender](@deep/usd-outliner).

## External apps

The list of apps for the Send to menu, with **Browse**, **Add** and **Scan**. See [Send to apps](@deep/send-to-apps).

## Asset cache

The cache keeps thumbnails and converted models so folders open fast. The section shows how much space it uses and has a **Clear Cache** button. Clearing it is safe: the thumbnails and conversions are made again when needed.
