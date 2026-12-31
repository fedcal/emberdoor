---
name: design-image-set
description: Makes one message into images for release, social card, chart or poster, and measures each. Use when images leave the project. Not for interfaces, logos or video; it generates no image.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[image set folder]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: marketing
  emberdoor.io: "message and formats -> SVG sources, exports, measurements"
license: Apache-2.0
---

# Design a set of images and measure it

Draw each format again. Do not stretch one drawing into another shape. Reuse the project's tokens,
logo and chart colours where they exist. Never call a service that generates pictures.

## What it covers and when to use it

Make one message into a set of images, one SVG per format (release cover, social card, chart, poster, announcement), then measure each from its source for size, text readable on a phone, contrast, safe area, rights of embedded pictures and fonts, figures with a source, and export up to date. Use when images leave the project to be looked at. It calls no image generator. Not for interface design (emberdoor-dev), a logo or brand direction, video, or print colour.

## The folder

`image-set.json` beside the SVG files and their exports:

```json
{
  "format": "image-set.1",
  "commercial": true,
  "formats": [
    { "id": "card", "width": 1080, "height": 1350, "channel": "linkedin",
      "source": "card.svg", "export": "card.png",
      "safeArea": { "top": 60, "right": 60, "bottom": 60, "left": 60 },
      "texts": [ { "id": "title", "box": [60, 120, 960, 200], "plate": "#0b1220" } ],
      "assets": [ { "ref": "logo.png", "rights": "logo" } ] }
  ],
  "claims": [],
  "data": []
}
```

- Every `<text>` has an `id` with an entry in `texts`: its box, and the solid colour behind it. Leave
  `plate` out over a photo or gradient: the check then answers 2, not 0.
- A `safeArea` with a `source` address was read there; without one it is printed as chosen by you.
  Never call it a platform's figure unless you opened the platform's page today.
- Use attributes or `style=""`, not a `<style>` block, so that sizes and colours can be read.
- Each embedded picture and each named font family has an `assets` entry pointing at a row of the
  `asset-rights` register. Every number drawn is in `claims` or in a `data` file.

## Export and check

Export with a browser or a program the person already has; install nothing. Keep headless: open no
window. Then:

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/check-image-set.mjs <folder> --stamp
node ${CLAUDE_PLUGIN_ROOT}/scripts/check-image-set.mjs <folder>
```

`--stamp` records which source each export came from: run it only right after exporting. Exit 0
passed, 1 defects (fix the drawing, not the declaration), 2 not measured and no
defect found. With both, the code is 1 and both lists are printed: read the two.

**Then look at each picture** and write what you saw, apart from what was measured: overlap, cut
words, a subject under a caption. If you cannot view it, say so. A person chooses the direction and
judges the result. Phone width and smallest size are proposals (`marketing.phoneWidth`,
`marketing.minTextPx`), not anyone's rule.
