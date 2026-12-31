---
title: emberdoor-marketing
description: "Checks for what leaves a project to be looked at: a post package, an image set and a finished video. It publishes and generates nothing."
sidebar:
  order: 14
last_reviewed: "2026-12-31"
---

`emberdoor-marketing` is **incubating** and off by default. It checks files that leave a project to be
looked at. It does not publish, schedule or send anything, and it contains no generator of images,
video or voice.

Every check ends the same way: **0** the checks that ran passed, **1** there are defects, **2**
something could not be measured. A setting of the wrong type, an option nobody knows, a file that cannot be
understood or an SVG element the check does not read is in the last group. When there are both, the result is **1** and
both lists are printed, also in the [data checks](#more-checks). Each run prints what it does not cover. A clean run does not mean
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
disclosures, and loudness if you set a target and already have `ffmpeg`. Subtitle limits have an
English starting value only: for another language set your own, or the answer is 2.

A video that a model made must say so in its first scene and in its description. The check knows a fixed list of English
and Italian wordings, such as "Made with AI" or "Realizzato con l'IA", and no setting extends it. Other languages are not
read. It is a list of words, not a reading of the sentence: an unusual denial can still pass.

## Rights of each asset

The `asset-rights` register holds one row per picture, font, track or clip: where it comes from, the
licence and the day you read it, commercial use, permitted channels, expiry. The same rows serve a
game build or a document.

## What it does not do

It reaches no network. It does not verify that a declaration in a file is true, that a consent exists
or that a name is the person who approved. Image sizes and limits of Instagram, YouTube, Threads,
Bluesky and Pinterest are not recorded yet.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-marketing@emberdoor
/plugin enable emberdoor-marketing@emberdoor
```
<!-- gen:enable:end -->

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `communications-lead` | `sonnet` | `medium` | 40 | all tools except `NotebookEdit` |  |
| `content-editor` | `sonnet` | `medium` | 40 | all tools |  |
| `marketing-planner` | `sonnet` | `medium` | 40 | all tools except `NotebookEdit` |  |
| `media-analyst` | `sonnet` | `medium` | 40 | all tools except `Write`, `Edit`, `NotebookEdit` |  |
| `search-analyst` | `haiku` | `low` | 40 | all tools except `Write`, `Edit`, `NotebookEdit` |  |
| `social-manager` | `sonnet` | `medium` | 40 | all tools except `NotebookEdit` |  |
| `tracking-architect` | `sonnet` | `medium` | 40 | all tools except `NotebookEdit` |  |

| Agent | Use it when | Writes |
|---|---|---|
| `communications-lead` | Use when an announcement pack or a holding statement must be prepared, each factual sentence with its source, an approver and any embargo date recorded. Do not use for changelogs, upgrade guides or advisories (release-communicator), a launch plan (launch-strategist), a single post (content-editor) or an incident review (postmortem). | `plan.v1` → `.emberdoor/blackboard/<wave>/communications-lead.json` |
| `content-editor` | Use when outbound copy (a post, a short release announcement) must be drafted or revised from a brief with sourced claims and checked against channel limits. Do not use to set positioning (positioning-strategist), time a launch, fill a calendar or draft replies (social-manager), prepare an announcement pack, embargoed or holding statement (communications-lead), or publish anything. | `handoff.v2` → `.emberdoor/blackboard/<wave>/content-editor.json` |
| `marketing-planner` | Use when a period marketing plan must be built or revised from positioning, segments and a budget split across channels, with a registered metric and a baseline per objective. Do not use for one person's publishing cadence (audience-builder), one launch (launch-strategist) or a delivery roadmap (roadmap-planner). | `plan.v1` → `.emberdoor/blackboard/<wave>/marketing-planner.json` |
| `media-analyst` | Use when an advertising spend or performance export has arrived, or a media plan is drafted, to compare it with the plan and propose a reallocation with its arithmetic. Do not use for cloud or model costs (finops-analyst, ai-cost-controller) or the period marketing plan (marketing-planner). | `review.v1` → `.emberdoor/blackboard/<wave>/media-analyst.json` |
| `search-analyst` | Use when the built-site check or a saved search export has many findings to sort, grouping them by page template and ranking by affected URLs. Do not use to plan what to publish (audience-builder), to fix page speed (frontend-performance-engineer) or to write pages (technical-writer). | `review.v1` → `.emberdoor/blackboard/<wave>/search-analyst.json` |
| `social-manager` | Use when a social content calendar must be filled or checked, public replies drafted from a mentions or comments export, or a listening digest and partnership rows read. Do not use to write one announcement or post package (content-editor), a press or holding statement (communications-lead) or release notes (release-communicator). | `plan.v1` → `.emberdoor/blackboard/<wave>/social-manager.json` |
| `tracking-architect` | Use when a tool that holds customer data is added, or a conversion is defined or redefined, to settle the system of record per customer field and each conversion across tools. Do not use to design a database schema (database-architect) or to review how code handles personal data (privacy-engineer). | `review.v1` → `.emberdoor/blackboard/<wave>/tracking-architect.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `design-image-set` | `/emberdoor-marketing:design-image-set [image set folder]` | `/emberdoor-marketing:design-image-set social/release-card` |
| `prepare-post` | `/emberdoor-marketing:prepare-post [package folder]` | `/emberdoor-marketing:prepare-post social/post-2027-01-12` |
| `prepare-video` | `/emberdoor-marketing:prepare-video [video folder or subtitle file]` | `/emberdoor-marketing:prepare-video social/demo-video` |

| Skill | Use it when | Input → output |
|---|---|---|
| `design-image-set` | Use when images leave the project to be looked at. It calls no image generator. Not for interface design (emberdoor-dev), a logo or brand direction, video, or print colour. | message and formats -> SVG sources, exports, measurements |
| `prepare-post` | Use for a release announcement, a LinkedIn, X or Mastodon post, or a post with a video or images, and before publishing text someone else drafted. It publishes, sends and schedules nothing. Not for launch timing (emberdoor-growth plan-launch), a publishing cadence (build-audience) or making images and video. | brief and sources -> post package, checked |
| `prepare-video` | Use for a demo, a release or vertical video, or to check SRT and VTT files. It renders, generates and publishes nothing. Not for a post's text (prepare-post) or images (design-image-set). | brief and finished file -> script, storyboard, subtitles, delivery checks |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `design-image-set` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |
| `prepare-post` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |
| `prepare-video` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
| Event | Matcher | Script | Timeout | On failure | What it does |
|---|---|---|---|---|---|
| `PreToolUse` | `Write\|Edit` | `guard-copy.mjs` | 10 s | `block` | Where a project declares its copy folders, asks before writing copy with a claim no row settles, a banned phrase or a comparison with a competitor; denies only when it cannot read its own input. |
| `PreToolUse` | `mcp__.*` | `guard-outbound.mjs` | 10 s | `block` | Where a project declares which sends need approval, denies a message no person approved, one already delivered or one with a banned phrase. |
<!-- gen:hooks:end -->

## Copy gate and message approval

Both are off until the project says what they watch, in the `marketing` block of `.emberdoor/config.json`.

**Copy gate.** With `paths.copy` (a list of folders), writing a text there asks for confirmation when it holds a number,
a first place or a quotation with no row in `marketing/claims.json` (the words, a source and the day it was read), a
phrase the voice profile bans, a comparison that names a competitor of the register, or a register row that has expired.
It never refuses a write for what the text says. A comparison is also left as a signal for `emberdoor-legal`.
`copyGuard: false` switches it off. It reads words, not meaning: silence does not say a claim is true. It asks about
plain figures too: on the hand-written corpus of its test, 4 of 20 texts with nothing to settle were asked about.

**Voice profile.** `.emberdoor/voice.json`, with `"format": "voice.v1"`, `traits` (with the samples they come from),
`banned` (`phrase` or `pattern`) and `action`. Only the bans are enforced. `check-copy.mjs` reads every copy file, or one
`--draft`, and names the line and the ban; `--links` lists the addresses cited, to be read one at a time.

**Message approval.** `outbound.requireApproval` names, for each kind of channel, the tools that send:
`{ "chat": ["mcp__slack__slack_send_message"] }`. Such a send is refused until a person has approved that exact text at a
terminal with `approve-message.mjs <draft> --channel chat --to <dest> --by <who> --prepared-by <who>`. The approval binds the text and the recipients (`--to`); a call that carries anything else, such as blocks or
attachments, is refused. A send of a tool not listed here is left to the connector gate, which asks. One approval is one delivery,
with a receipt; a changed text needs a new one; at `enterprise` scale the preparer does not approve. A profile with
`"action": "block"` also refuses a banned phrase. The approval is claimed before the call, so a send that fails needs
another. The ledger is a file of the project: this stops a send made by mistake, not someone who edits the ledger.

## More checks

Each script is in the plugin’s `scripts/` folder, runs with `node`, writes no file and answers 0, 1 or 2. Its header says which files and columns it reads. When one of these has defects and also something it could not measure,
it answers 1 and prints both.

| Script | What it checks |
|---|---|
| `check-campaign-links.mjs --links <file>` | campaign tags, lower case, allowed medium, no personal data |
| `check-segments.mjs` | segments with graded evidence; a consent basis for mailed segments in the EU |
| `check-calendar.mjs` | the content calendar: complete rows, nothing overdue or colliding, disclosure flag, length |
| `check-assets.mjs` | each asset used has an unexpired right for that channel |
| `check-plan.mjs` | the marketing plan: baseline, known metric, budget that adds up |
| `check-brand-kit.mjs` | the files of the brand kit exist and have rights; no second palette file (found by file name: palette, colours or token files, so a palette kept in `theme.css` or in a Tailwind configuration is not seen); every logo variant is named |
| `dark-pattern-check.mjs` | the declared flows hold no longer way out than in, no consent ticked in advance and no shaming words; it gives no legal conclusion |
| `competitor-lint.mjs` | each claim about a competitor is dated, sourced, graded and not expired, and scores follow rules fixed beforehand |
| `check-replies.mjs` | drafted public replies cite a source for prices, refunds and dates |
| `listen.mjs --export <csv>` | what is said, as counts by theme |
| `check-partners.mjs` | sponsored rows resolve to a partner and a dated disclosure rule |
| `check-conversions.mjs <report>` | conversions are defined; returns name model and window |
| `check-data-map.mjs --catalogue <json>` | each customer field: system of record and deletion path |
| `check-lifecycle.mjs` | automated messages have an owner, a stop and a basis |
| `check-contacts.mjs <csv>` | each contact has a source, a date and a basis |
| `check-paid-search.mjs --export <csv> --site <dir>` | ads point at built pages, tagged and planned |
| `campaign-report.mjs --export <csv>` | spend efficiency with the attribution model written beside it |
| `tracking-check.mjs --source <dir>` | analytics calls against the tracking plan |
| `check-site.mjs <dir>` | titles, descriptions, canonical, robots, sitemap, orphans, depth, JSON-LD |

## What the department never does

It never publishes, sends or spends, and it never says that a claim, a disclosure or a consent basis is lawful.
These lines are instructions and the limits of the scripts, not a gate, so a person still checks the output.
