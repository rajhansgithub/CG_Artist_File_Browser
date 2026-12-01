---
title: Image sequences
layer: deep
nav: Image sequences
summary: Numbered frame files such as beauty.0001.png, how they are found, and how to play them as one sequence.
order: 10
counterpart: quick/tour
---

## What counts as a sequence

A sequence is a set of frames with the same name and a number that goes up, such as `beauty.0001.png`, `beauty.0002.png` and so on. Renders are often written this way. The frames stay separate in the folder view, so you can still see and select each one.

![A folder of numbered frames](media:sequence-folder.webp "Each frame is a card, so you can still pick out a single frame")

## The strip on the tile

A sequence tile shows a strip of dots above its name, one dot per chunk of frames between the first and the last. A lit dot means every frame of that chunk is there; a dim one means a frame is missing. The count beside it (`12/12`) is frames found over frames expected. UDIM sets and texture sets get the same strip.

## Playing a sequence

Right-click any frame and choose **Play as sequence**. The player shows the frames in order. Use it to check motion, flicker and missing frames before you hand a render on.

![The sequence player showing one frame of a render](media:sequence-player.webp "The player shows the frames in order. Its bar shows the frame number.")

> **Tip:** A gap in the numbers is a missing frame. Look for it in the frame counter before you trust a render.
