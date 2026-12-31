---
name: verify-game
description: Check a Godot 4 game before saying it works or releasing it. One check starts it without a window and reads the log instead of the exit code, so that a script error, a lost resource, an empty test run, an early end or a hang is not reported as success. The other asks that every image, sound, font and model has an author, a source and a licence, finds res:// paths that are missing or differ in capital letters, and writes the credits page. Godot only; not for Unity, Unreal or web games, and it does not judge whether a game is good.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[Godot project folder]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: games
  emberdoor.io: "Godot project folder -> run result and asset result (0/1/2), credits page"
license: Apache-2.0
---

# Check a Godot game

Two checks. Each answers **0** (what was checked is clean), **1** (defects) or **2** (could not
measure). A 2 is never reported as success, and no setting below is chosen for the user.

The messages this plugin recognises were read in Godot's and the test runners' source on 2026-12-24
(`data/godot.json`), and compared on 2026-12-31 with the real Godot 4.8, GUT 9.7.1 and gdUnit4 6.2.3 on **Linux
arm64 only, on small invented projects**. On macOS, Windows and other versions it was never tried: say so when you
report a result. gdUnit4 counts a test that asserts nothing as passed, and its output does not show it.

## When not to use

To judge fun, difficulty, controls or anything drawn on screen; to play a level; for online play; for
engines other than Godot 4. A person has to play the game.

## 1. The run

Ask the user for what is missing and write it in `.emberdoor/config.json`:

```json
{ "games": {
    "engine": "/path/to/godot",
    "run": { "frames": 600, "endMarker": "GAME REACHED END", "scene": "res://main.tscn",
             "allowedErrors": [ { "line": "part of the line", "reason": "why it is harmless" } ] },
    "tests": { "runner": "gut", "dir": "res://test" }
} }
```

- `frames`: how long the game runs. No default.
- `endMarker`: a line **their** game prints once it has reached the point they care about, late enough
  that an early end loses it. Without it the answer is 2: Godot prints no line of its own when it stops
  at the requested frame (seen with 4.8 on Linux). It is one `print` that the user adds; see below.
- `scene` defaults to the main scene, `timeoutSeconds` (600) stops a hang, `fps` adds `--fixed-fps`.
- `tests`: GUT or gdUnit4, already installed in the project. Emberdoor installs neither.

Show the user where the line goes: after the first level has loaded and has run for a while, in the script of the
scene that starts. Emberdoor puts no file of its own in their game, and you do not add the line without a yes.

```gdscript
extends Node

func _ready() -> void:
	# your own lines, for example the ones that load the first level
	await get_tree().create_timer(5.0).timeout
	print("GAME REACHED END")
```

With `"fps": 60` five seconds are 300 frames, so 600 are enough.

Opening a project runs its code, so the first run is a person's decision. Never do this step
yourself, and never write the consent file: give the user the command to run in their own terminal.

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/run-game.mjs <project> --allow-this-project
```

Then:

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/run-game.mjs <project>            # run and tests
node ${CLAUDE_PLUGIN_ROOT}/scripts/run-game.mjs <project> --run-only # the run alone; no test is run
```

The engine gets a temporary home folder and few environment variables, so `user://` does not lead to the saved games
of the person. **A game that writes to a full path still reaches them, and nothing here can stop it**: say so before the
first run, and suggest a copy. The check compares names, sizes and times of this game's saves before and after, and a
difference is a defect, also when a cloud folder or a backup made it. A folder it cannot compare is exit 2. It looks in no
other folder of the computer. Files behind a link that leaves the project are compared by size and time, never read,
except the `.import` files of the engine.

The engine writes import files in the project, and gdUnit4 leaves its report in `reports/`. The result names every file that changed; above ten of one kind it gives
the number and the path of a list that holds them all. Show the names, or read that list and show it.

## 2. The assets

Files only; no engine and no permission needed. The user chooses the refused licences (`[]` refuses
none):

```json
{ "games": { "assets": {
    "refusedLicences": ["CC-BY-NC-4.0"],
    "exclude": [ { "path": "addons/gut/**", "reason": "test tool, not exported" } ]
} } }
```

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/check-assets.mjs <project> [--credits CREDITS.md]
```

An asset is declared in one of two places, and nothing here invents a third. In a register row
`licence.title` is read as a licence only when it is an SPDX identifier (`CC-BY-4.0`, `MIT OR Apache-2.0`);
any other title needs a `.license` file for the identifier. The identifier must be in the SPDX list that ships
with the plugin, or be a `LicenseRef-` of your own, and `expires` is a day written `YYYY-MM-DD`:

- A row of `.emberdoor/registers/asset-rights.json` (or `.csv`), the register of `emberdoor-marketing`:
  `file`, `origin`, `holder`, `licence` (`title`, `url` or `path`, `checkedOn`), `attribution`,
  `expires`. Without that plugin write the same fields; with it, its register check reads the same file.
- REUSE files: `name.ext.license` beside the asset, or `REUSE.toml`
  (<https://reuse.software/spec-3.3/>). They state no source.

Whether AI made an asset is `yes`, `no` or `not stated`: `origin: "generated"` means yes, and a line
`AI-Made: yes` or `no` in a `.license` file says it too. That line is Emberdoor's, not part of REUSE.

**Never fill in an author, a source or a licence you did not read** on the file or on the page it came
from. If the user does not know, the defect stays.

## Report

Each command exits 0, 1 (defects) or 2 (something not measured); with defects and something not measured the
code is 1 and both lists are printed. Give both results, the defects as printed, what was not measured, and the `Not looked at` line. Never
write that the game works, is correct or is cleared for release: write what ran and what was declared.
