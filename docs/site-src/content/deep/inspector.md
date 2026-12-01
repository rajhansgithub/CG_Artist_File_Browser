---
title: Inspector
layer: deep
nav: Inspector
summary: The details panel beside the grid: what it shows for each file type, how to open it and how to resize it.
order: 13
counterpart: quick/tour
---

## Opening it

Press `I`, or click the info button in the top bar. The Inspector opens on the right of the folder. It shows the details of the selected file and updates as you move the selection. Close it with `I` again or the cross at the top.

![The Inspector beside a folder of models](media:inspector-drawer.webp "The Inspector shows the selected file's details below its name")

## What it shows

The fields depend on the type of file:

- **All files**: type, size, date modified and the full path.
- **Images and textures**: resolution, colour, channels, sample type and compression.
- **EXR**: parts and channels, with the file's layers.
- **Video and audio**: duration and media information.
- **Folders**: the folder's created and modified dates.

## Version stack and series

When a file name carries a version (`v012`, `_v3`) and the same folder holds other versions of that file, the Inspector lists them under **Version stack**, newest first, with the date and size of each. Click a version to select it. An image sequence counts as one version. Nothing is listed when the name has no version or there is only one.

For an image sequence, a UDIM set or a texture set, the Inspector shows one dot per chunk: lit for what is there, dim for what is missing. The same dots appear on the tile.

## Resizing

Drag the left edge of the Inspector to make it wider or narrower.

![Dragging the edge of the Inspector](media:inspector-resize.gif "Drag the left edge to make the Inspector wider or narrower")

> **Tip:** The Inspector and the viewers' own side panels are different. The HDR and EXR viewer, for example, has its own panel with the exposure and tone-mapping controls. See [HDR and EXR maps](@deep/hdr-exr).
