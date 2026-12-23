---
title: Compare
layer: deep
nav: Compare
summary: Comparing two images, two renders, two videos or two 3D models: picking A and B, the four modes, and the keys.
order: 11
counterpart: quick/tour
---

## Choosing A and B

Each card has an **A** and a **B** button. Press one and the file is put into that slot; a file can be in only one slot. The compare bar at the bottom of the folder shows what is in each slot. **Compare** opens the comparison, and the cross removes a slot. The swap button turns A into B and B into A.

![Two renders in the compare bar](media:compare-dock.webp "Slot A and slot B, with the Compare button")

## The four modes

The modes sit in the top bar of the comparison, and the keys `1` to `4` pick them:

- **Wipe** (`1`): a divider runs down the middle. Drag it to show more of A or B.
- **Side by side** (`2`): both pictures are shown next to each other.
- **A/B toggle** (`3`): the picture switches between A and B in place. `Space` also switches between A and B.
- **Diff** (`4`): shows where the two pictures differ.

![Dragging the wipe divider between two versions](media:compare-wipe.gif "Wipe mode: drag the divider to compare the same spot in A and B")

![The comparison view in wipe mode](media:compare-view.webp "The comparison view in wipe mode. The labels at the top show the file names and sizes.")

## Zoom and pan

Pan and zoom move both pictures together, so the same spot stays in view for each. `R` resets the view. Use it when a comparison has drifted.

When the two pictures have different sizes, **Align Features** (on by default) scales the smaller one up so both cover the same area as the larger one. A picture with a different shape is centred, not stretched. Press the button again for **1:1 Pixels**, which shows every picture at its own size.

## Video and 3D

Two videos compare the same way. `X` switches between A and B, `Space` plays and pauses, and the arrow keys step one frame (`Shift` with an arrow steps one second). Two 3D models compare in the same window, and `F` frames them.

### Sound of two videos

The sound is off at first. Press **A** or **B** next to the speaker to hear only that clip, and press it again to turn the sound off. `M` turns the sound on and off, and `S` switches to the other clip while they play. A clip without sound has its letter greyed out.

The strip above the timeline shows both sounds, A in coral and B in sky. The clip you hear is drawn stronger. Three buttons at the right pick what it shows, and pressing the active one hides the strip:

- **Loudness curve**: how loud each clip is over time, on one scale, so the louder clip sits higher.
- **Waveform**: A above B. With **B offset** you can line up two takes by their peaks.
- **Frequencies at the playhead**: what sounds right now, low notes at the left and high notes at the right. A clip that lost its high end drops off early.

Click or drag in the curve or the waveform to move through both clips.

> **Note:** For 3D models the fourth key (diff) does nothing.
