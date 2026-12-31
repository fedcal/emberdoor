---
name: prepare-post
description: Prepares a post with text for each channel, media, claims and approval. Use for LinkedIn, X or Mastodon, or a release announcement. Not for when to launch (plan-launch); it publishes nothing.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[package folder]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: marketing
  emberdoor.io: "brief and sources -> post package, checked"
license: Apache-2.0
---

# Prepare a post a person can publish

A package is a folder that a script judges before a person reads it. The package never leaves the
machine through this skill: `mcp__*` tools are denied, and the check reaches no network. The person
publishes.

## What it covers and when to use it

Turn a brief and its sources into a post package (one text per channel, media with alternative text, claims with their source, rights rows, who pays, how each file was made, approval) and check it against dated channel limits before a person publishes it by hand. Use for a release announcement, a LinkedIn, X or Mastodon post, or a post with a video or images, and before publishing text someone else drafted. It publishes, sends and schedules nothing. Not for launch timing (emberdoor-growth plan-launch), a publishing cadence (build-audience) or making images and video.

## Before writing

Ask, and do not assume:

1. **Who is paying, or giving anything in kind?** `paid` is `yes`, `no` or `unknown`. `unknown` stays
   `unknown` until the person answers.
2. **Does it promote a product or a service**, even a free one? `commercial: true` or `false`.
3. **Which channels**, out of those with rows in `${CLAUDE_PLUGIN_ROOT}/data/channels.json`.
4. **What may be claimed.** Every number, rating, vague quantity and attributed quotation needs a
   source you opened. Without one, cut the sentence. Never invent a quotation, a user or a result.

## The folder

```text
post-2027-01-12/
  post.json
  asset-rights.json      (or the project's .emberdoor/registers/asset-rights.json)
  text/linkedin.txt
  media/demo.mp4
  media/demo.it.srt
```

`post.json`:

```json
{
  "format": "post.1",
  "commercial": true,
  "paid": "no",
  "posts": [
    { "channel": "linkedin", "textFile": "text/linkedin.txt", "media": ["demo"], "platformSettings": ["do not upload the subtitle file: the captions are burned in"] }
  ],
  "media": [
    { "id": "demo", "file": "media/demo.mp4", "rights": "demo-video", "madeWith": "ai-assisted", "realistic": false,
      "subtitles": ["media/demo.it.srt"], "burnedInSubtitles": true }
  ],
  "claims": [
    { "text": "68 seconds", "source": { "path": "text/measure.txt", "checkedOn": "2026-12-24" } }
  ]
}
```

Also: `alt` on every image; `aiLabel: true` on a post to a channel where you will set the AI label;
`onScreenWording: true` on a paid video once the wording is in its first scenes.

One rights row per file, in the `asset-rights` register: `emberdoor.mjs register example asset-rights`
gives a starting file, `emberdoor.mjs register check asset-rights` checks the register's own rules.
Where the kernel has no `register` command yet, write the rows by hand with the fields of
`${CLAUDE_PLUGIN_ROOT}/registers/asset-rights.json`.

## Check

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/check-post.mjs <folder>
```

| Exit | Meaning | What to do |
|---|---|---|
| 0 | the checks that ran passed, and `publish/<channel>.txt` is written | hand the files to the person, with the `Not covered` line |
| 1 | defects | fix the cause with the person; never change a claim, a date or a declaration to silence a line |
| 2 | something could not be measured and no defect was found; with both, the code is 1 and both lists are printed | say what is missing and ask; never call it ready |

**A limit that is missing or old** (90 days unless `marketing.limitMaxAgeDays` says otherwise): open
the page the check prints, today, and change the row's `value` and `readOn` only to what the page
says. If the page cannot be read, leave the row and say so.

## Approval

The check prints a fingerprint of the package. The person who approves writes
`"approval": { "by": "...", "on": "YYYY-MM-DD", "fingerprint": "..." }` themselves. **Never write
this block, and never copy a fingerprint into it.** Any later change to a text, a file or a rights row
makes the approval stale.

## What a clean result does not say

That the post is true, good or lawful, that the declarations in it are true, or that the platform
will show it. Quote the `Not covered` line to the person. This is not legal or professional advice.

For numbers, quotations, logos and ratings on a web page, use `emberdoor-growth:check-claim-sources`, when that plugin
is installed. It reads its own `claims.json` and accepts a source written in words, which this check does not.

## Names of people

This package names people (who approved it), so it stays out of git unless the user decides otherwise. Say so before
writing it, and give them the line for their ignore file: the package folder itself, for example `release-post/`. Never edit their ignore file unasked.
