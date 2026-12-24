---
title: foundry-marketing
description: "Checks for what leaves a project to be looked at: a post package, an image set and a finished video. It publishes and generates nothing."
sidebar:
  order: 14
last_reviewed: "2026-12-24"
---

`foundry-marketing` is **incubating** and off by default. It checks files that leave a project to be
looked at. It does not publish, schedule or send anything, and it contains no generator of images,
video or voice.

Every check ends the same way: **0** the checks that ran passed, **1** there are defects, **2**
something could not be measured. Each run prints what it does not cover. A clean run does not mean
that a piece is lawful, true or good. This is not legal or professional advice.

## A post a person can publish

Skill `prepare-post`. A post is a folder with `post.json`, one text per channel, its media and the
rows that say you may use them.

```bash
node <plugin>/scripts/check-post.mjs post-folder
```

It checks the length per channel against a dated row, the type, weight, size and duration of each
file, alternative text, a source for each number, rating or attributed quotation, placeholders left
in the text, who pays, how each file was made, the rights row of each file, and an approval tied to
the exact content. When everything passes it writes `publish/<channel>.txt`, ready to paste.

Channel limits live in `data/channels.json`, each with the page it was read on and the day. A row
older than 90 days answers 2 and prints the page to read again. Rows exist for LinkedIn, X, Mastodon
and, for the title only, TikTok. Other channels answer 2.

## A set of images

Skill `design-image-set`. One SVG per format, then:

```bash
node <plugin>/scripts/check-image-set.mjs folder
```

It reads the source, not the pixels: size, text size on a phone, contrast over a declared solid
plate, safe area, rights of embedded pictures and fonts, figures with a source, and whether each
export is of the present source. It cannot tell whether text fits its box.

## A finished video

Skill `prepare-video`, for a video made with any tool.

```bash
node <plugin>/scripts/check-subtitles.mjs talk.srt --script script.txt
node <plugin>/scripts/check-video.mjs video-folder
```

It checks duration, size and ratio from the MP4 or MOV index, subtitles (present, overlapping, too
fast, too long, numbers that differ from the approved script), rights and consent for each scene,
disclosures, and loudness if you set a target and already have `ffmpeg`. Subtitle limits start from
an English guide; set your own for other languages.

## Rights of each asset

The `asset-rights` register holds one row per picture, font, track or clip: where it comes from, the
licence and the day you read it, commercial use, permitted channels, expiry. The same rows serve a
game build or a document.

## What it does not do

It reaches no network. It does not verify that a declaration in a file is true, that a consent exists
or that a name is the person who approved. Image sizes and limits of Instagram, YouTube, Threads,
Bluesky and Pinterest are not recorded yet.
