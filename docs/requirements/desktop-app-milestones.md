# The milestones of the desktop app, and which requirement each one carries

The milestones, their boxes and their order are in [`ROADMAP.md`](../../ROADMAP.md), §5.22, and nowhere else. This page is the
link between them and the requirements in [`desktop-app.md`](desktop-app.md), cited as `-001` for `REQ-DESK-001`.

On 2026-12-24 the work was proposed in six slices with placeholder names, `DA-1` to `DA-6`. The roadmap gave each a milestone and
new boxes, so the boxes of that proposal are not repeated here. **Where an old text says `DA-n`, read the milestone.**

| Slice | Milestone | What a person can see | Requirements | Depends on |
|---|---|---|---|---|
| `DA-1` | M165 | a project, its checks and its configuration, and an example of an approval | -001 to -012, -014 to -020, -038 to -042 | M173 for its screens |
| `DA-2` | M167 | how to connect each platform, and what is connected | -009, -021 to -025 | M165, M166 |
| `DA-3` | M168 | the project's own file, the same as the command line's | -013, -026, -027, -044 | M165, M152 |
| `DA-4` | M169 | the real cycle, and the page where an approval counts | -028, -029, -037 | M168, M153, M162 |
| `DA-5` | M170 | a download that opens without a warning, and updates | -031 to -036 | M165, M167, M174 |
| `DA-6` | M171 | which agents are working, in sessions started outside the app | -030 | M165, M66 |

M166 carries the file's side of -023, and M174 is the nearest to -043: its last box is the app's page of the contributors.

**Not named in the roadmap yet.** The lines *Carries* of `ROADMAP.md` stop at -038. The table above puts -039 to -042 in M165 and -044 in
M168 as the proposal did; whoever keeps the roadmap confirms it. -044, a project created from the app, has no box anywhere.

## What the proposal said, and holds no longer

| The proposal | Now |
|---|---|
| ADR-0010 has to be accepted, and Electron is open | the route is confirmed (D149). The record is still to be marked accepted, a box of M165 |
| the maintainer allows npm packages under `desktop/` | allowed (D137) |
| the approval that counts is given on the platform only | until M190. Then also in the app, sent with the person's account (D163) |
| no public download of any kind before signing | a first preview for Linux comes before (M175, D150). macOS and Windows wait for M170 |
| the app opens Claude Code and shows nothing of it | Claude also works in the window, after the preview and after Anthropic's answer (D159, D165; M177, M189, M192) |

The journey of a task, M187 to M193, came later and has requirements of its own: see the numbers in [`desktop-app.md`](desktop-app.md).

## Not scheduled

A native app for Windows or macOS, and an app for a phone. The screens and the logic are ready to be tried
there, and nobody has tried. Until one is dated, React Native gives only the possibility.

## Upkeep, for as long as the app is distributed

A new major of Electron every 8 weeks, three supported (read on 2026-12-24): at least one update every 24 weeks, and one
for each security fix that concerns the app. If nobody can do this, withdraw the download.
