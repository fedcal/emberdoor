---
name: prepare-video
description: Prepares script, storyboard and subtitles of a video, and checks the finished file. Use for a demo or vertical video, or to check SRT and VTT files. It renders nothing.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[video folder or subtitle file]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: marketing
  emberdoor.io: "brief and finished file -> script, storyboard, subtitles, delivery checks"
license: Apache-2.0
---

# Prepare and check a video

Write the brief, the script, a storyboard table and the subtitles. The person films, records voices,
gets consent and watches the result. Never imitate a real person's face or voice.

## What it covers and when to use it

Take a video from brief to delivery (script, storyboard table, subtitles) and check the finished file whatever tool made it, for duration and size against the channel, subtitles present and readable, words and numbers against the approved script, rights of each asset, consent for each recognisable person, loudness if the user's ffmpeg is there, and disclosures. Use for a demo, a release or vertical video, or to check SRT and VTT files. It renders, generates and publishes nothing. Not for a post's text (prepare-post) or images (design-image-set).

## Before choosing a tool

Choose none for the person. Ask how many people the organisation has, who will run the project (a
client's headcount may count) and in which country, then read the tool's licence page today and
quote it with its address. Some tools that turn code into video are free only for small
organisations, and ffmpeg's licence depends on how it was built: ship no build of anything.

## Subtitles alone

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/check-subtitles.mjs demo.it.srt --language it --script script.txt --duration 68
```

Add `--language it` (in `video.json`, each subtitle file's `language`). The starting values are
English figures and apply only to `en`: for another language the answer is 2 until the person sets
`marketing.maxLineChars`, `maxLines` and `maxCps`. Never choose them for the person. A number
that differs from the approved script is a defect; other words that differ are listed.

## The finished file

`video.json` beside it:

```json
{
  "format": "video.1",
  "file": "demo.mp4", "channel": "linkedin", "rights": "demo-video",
  "commercial": true, "paid": "no", "madeWith": "ai-assisted", "realistic": false,
  "script": "script.txt", "description": "description.txt", "burnedIn": true,
  "subtitles": [ { "file": "demo.it.srt", "language": "it" } ],
  "storyboard": [ { "time": "0-4", "picture": "opening card", "words": "...", "assets": ["font"], "people": [] } ],
  "people": [ { "who": "name", "consent": "where the signed consent is kept" } ],
  "claims": []
}
```

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/check-video.mjs <folder>
```

Content a model made (`ai-generated`, or `ai-assisted` and `realistic`) says so in the words of the
first scene and in the description, with one of the words in `data/disclosure.json` (`aiWording`,
proposed by the plugin). Never add them to a video nobody has changed to carry them.

Exit 0 passed, 1 defects, 2 not measured and no
defect found. With both, the code is 1 and both lists are printed: read the two. Loudness has no default target: with
`marketing.loudnessTarget` set and no ffmpeg on the machine the answer is 2, and installing it is the
person's choice. Quote the `Not covered` line. This is not legal or professional advice.

## Names of people

This package names people (who appears in it, where each consent is kept, and who approved it), so it stays out of git unless the user decides otherwise. Say so before
writing it, and give them the line for their ignore file: the video folder itself, for example `release-video/`. Never edit their ignore file unasked.
