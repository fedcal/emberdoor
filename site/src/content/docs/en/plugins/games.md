---
title: emberdoor-games
description: "Checks for a Godot game: a run judged by what the engine prints and not by its exit code, and a source and a licence for every asset."
sidebar:
  order: 15
last_reviewed: "2026-12-31"
---

`emberdoor-games` is **incubating** and off by default. It does not teach how to write a game. It answers
whether a Godot 4 project really ran and really was tested, and whether each asset is accounted for.

:::caution
The run check was tried with the real Godot 4.8, GUT 9.7.1 and gdUnit4 6.2.3 on 2026-12-31, on **Linux arm64
only** and on small invented projects. On macOS, on Windows and with other versions it has never been tried.
gdUnit4 counts a test that asserts nothing as passed, and nothing in its output shows it. The asset check
reads files only and needs no engine.
:::

Each check ends the same way: **0** what was checked is clean, **1** there are defects, **2**
something could not be measured. With defects and something not measured it is **1**, and both
lists are printed. The skill is `emberdoor-games:verify-game`.

## A game run that can be believed

```bash
node <plugin>/scripts/run-game.mjs my-game
```

It asks the engine for its version, imports the project, runs it without a window for the number of
frames you chose, then runs the tests with GUT or gdUnit4 if the addon is in the project. A script
error gives 1 even when the engine ends with exit code 0. These give 2 and never 0: no engine,
another major version, a time limit reached, a runner that found no test or printed no summary, and
a run whose end marker is missing. When a run has both a defect and something not measured, the result is 1
and both lists are printed.

Godot reports a file it cannot import only once: the next time it prints nothing (seen with 4.8 on Linux, for
an image and a model). The check reads the mark the engine leaves in the `.import` file and reports it every time.

You choose, in `.emberdoor/config.json`:

```json
{ "games": {
    "engine": "/path/to/godot",
    "run": { "frames": 600, "fps": 60, "endMarker": "GAME REACHED END" }
} }
```

The **end marker** is a line your game prints when it has reached the point you care about. There is
no default, because Godot prints no line of its own when it stops at the requested frame (seen with 4.8 on
Linux).

You add that line yourself: Emberdoor puts no file in your game. A good place is after the first level has loaded
and has run for a while, in the script of the scene that starts:

```gdscript
extends Node

func _ready() -> void:
	# your own lines, for example the ones that load the first level
	await get_tree().create_timer(5.0).timeout
	print("GAME REACHED END")
```

With `fps` at 60, five seconds are 300 frames, so 600 are enough. If the game ends before the line, the result is 2.

**The first run needs a person.** Opening a project runs its code. In your own terminal:

```bash
node <plugin>/scripts/run-game.mjs my-game --allow-this-project
```

The answer is kept in your home folder, for that project and that engine path. It is a record of your
decision, not a sandbox. The engine is given a temporary home folder and few environment variables, so a game that
saves in the usual way (`user://`) does not touch your saved games.

**A game that writes to a full path still reaches them, and this check cannot stop it.** It compares the
names, sizes and times of this game's saved files before and after, and reports a difference as a defect, after it has
happened. A cloud folder that syncs, a backup or another copy of the game can make a difference too. When the folder cannot
be compared, the answer is "not measured" (exit 2) with the reason. It looks in the folder where Godot keeps the saves of this game and nowhere else on your computer. If you care about
your saves, copy them first. All this was measured with Godot 4.8 on Linux only.

The import writes files in the project (`.import` and `.uid`), and gdUnit4 leaves its report in `reports/`. The result names every file that was changed, created or
deleted; above ten of one kind it gives the number and the path of a list, outside the project, that holds them all. Links are followed, as Godot does. What lies outside the project behind a link is compared by size and time
and not read, except the `.import` files of the engine. Above 20,000 folders the files are not measured (exit 2).

## Every asset has a right to be there

```bash
node <plugin>/scripts/check-assets.mjs my-game --credits CREDITS.md
```

Each image, sound, font, model and video needs an author, a licence and, in the register, a source.
Declarations are read from `.emberdoor/registers/asset-rights.json` or `.csv` (the rights register of
`emberdoor-marketing`) and from [REUSE](https://reuse.software/spec-3.3/) files (`name.ext.license`,
`REUSE.toml`). It also reports a licence you refused, a `res://` path that does not exist or differs
in capital letters, and answers 2 for a file type it does not know.

In a register row, `licence.title` counts as the licence only when it is an SPDX identifier such as
`CC-BY-4.0`. With any other title, the identifier has to be in a `.license` file. Identifiers are checked
against the SPDX list that ships with the plugin, so a word such as `unknown` or `NOASSERTION` is a defect; an
end date that is not written `YYYY-MM-DD` answers 2.

The credits page is written only when the answer is 0. Whether AI made an asset is `yes`, `no` or
`not stated`, for the person who answers a store's questionnaire.

## What it does not do

It plays no level, looks at no picture, says nothing about fun, fairness or accessibility, installs
no engine or test addon, and publishes nothing. A clean result does not mean the game is correct or
that a declared licence is true. This is not legal advice.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-games@emberdoor
/plugin enable emberdoor-games@emberdoor
```
<!-- gen:enable:end -->

## Agents

<!-- gen:agents:start -->
This plugin has no agents.
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `verify-game` | `/emberdoor-games:verify-game [Godot project folder]` | `/emberdoor-games:verify-game ./my-game` |

| Skill | Use it when | Input → output |
|---|---|---|
| `verify-game` | Check a Godot 4 game before saying it works or releasing it. One check starts it without a window and reads the log instead of the exit code, so that a script error, a lost resource, an empty test run, an early end or a hang is not reported as success. The other asks that every image, sound, font and model has an author, a source and a licence, finds res:// paths that are missing or differ in capital letters, and writes the credits page. Godot only; not for Unity, Unreal or web games, and it does not judge whether a game is good. | Godot project folder -> run result and asset result (0/1/2), credits page |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `verify-game` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->
