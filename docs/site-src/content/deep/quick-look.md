---
title: Quick Look
layer: deep
nav: Quick Look
summary: The floating preview window opened with Space: arrow keys, scrubbing video and audio, moving the window, and what it can show.
order: 7
counterpart: quick/tour
---

## Opening and closing

Select a file in the folder view and press `Space`. A window opens over the grid and shows the file in the viewer it would normally get: an image, a 3D model, an HDR map, a video, an audio file, a PDF, a Markdown document, a render texture or an image sequence. Press `Space` or `Esc` to close it. `Enter` closes the window and opens the file in its full viewer, and double-clicking the picture does the same.

Files without a viewer, such as text or archives, are skipped. Quick Look only works in the folder view, not inside a viewer.

![Quick Look over a folder](media:quick-look.webp "The window shows the selected texture at a size that fits")

## The slate and the burn-ins

Quick Look and the full viewers open on a short slate (about half a second) with the file's name, shot, version, size, date and, when the file says so, its pixel size, frame rate and duration. Click or press any key to skip it. Pictures, sequences, videos, textures and models then carry burn-ins in the corners: the name with its SEQ and SH codes, the version, the frame number, the timecode and the pixel size. Only what the file name, the file header or the player knows is shown. Both are switches in [Settings](@deep/settings-themes#dailies), and the slate does not appear when Windows asks for reduced motion.

## Moving through the folder

The arrow keys move the selection in the grid, and the window follows the selection. Nothing opens until you press `Enter`, so you can look through a folder without leaving it.

![Moving through a folder with Quick Look open](media:quick-look.gif "Arrow keys move the selection and the preview follows it")

## Moving the window

Drag the title bar to move the window. It stays on top of the folder and does not block the rest of the grid.

## Scrubbing video and audio

Quick Look is also a quick way to check a clip. Drag along the scrubber under a video and the picture follows your pointer. The video keeps playing while you scrub, so you can find the right moment without opening the full player.

![Dragging the scrubber in a Quick Look video](media:quick-look-scrub.gif "Drag the scrubber to move through the clip")

Audio files can be scrubbed by dragging as well.

## Hover preview

You do not need `Space` for a quick check. Rest the pointer on a video, audio file, PDF, animated GIF or WebP, or a folder with pictures in it, and the tile plays by itself after a short wait. A thin line at the top of the tile fills while it waits. Move off the tile and it stops and shows its picture again. The window and the tiles never play at the same time: opening Quick Look stops the tile.

- **Scrub strip**: the bottom of a playing tile is the scrub strip, a row of small ticks. Put the pointer in it and the playback pauses; the pointer's position along the strip is the time, and a small bubble shows the timecode. Move the pointer back up and the tile plays on from there.
- **Mouse wheel**: turn the wheel over the strip to step one frame (a page or a picture for PDFs and folders). Anywhere else on the tile the wheel scrolls the folder as usual.
- **Hover bar**: while a tile plays, its row of buttons (open, A, B, star and so on) moves up to sit just above the strip, and the file name steps aside. Every button still works.
- **Arrow keys** are not used by the preview. They keep moving the selection in the folder.

Pressing the mouse button on a tile stops its preview, so clicking, double-clicking, dragging a file out and the right-click menu work as they always did. Nothing starts while you box-select. Settings > Hover preview turns the feature off, turns the sound off for audio files and sets the wait. See [Settings and themes](@deep/settings-themes#hover-preview).
