---
title: What Emberdoor records and contacts
description: Every network connection the plugins make, every program they start and every file they keep.
last_reviewed: 2026-12-31
---

This page lists what the code of the plugins does on your computer. A test compares it with the source. Claude Code, the model and the commands you run have their own network use, which is not listed here.

## Network

There is no telemetry. Three scripts open a connection, each only when you run it, to an address you give:

| Script | When | Where |
|---|---|---|
| `perf-probe.mjs` | you measure latency | the address you give it |
| `lib/http.mjs` of emberdoor-delivery | `emberdoor delivery check --online` | GitHub |
| `jira-read.mjs` | you read a Jira project | the Jira site you name |

The desktop application is the one other program of Emberdoor that uses the network. A build that carries its
signing keys checks for updates: it reads the list at `emberdoor.federicocalo.dev` and downloads a new version from
the releases on GitHub (`transport.mjs`). A build without the keys asks nobody. It also starts your `git` and your
Claude Code, and opens a link in your browser when you click it; what those do on the network is theirs.

## Programs started

Some of these can use the network on their own:

| Program | When | Network |
|---|---|---|
| your browser, headless | the page check | loads the address you give it, and what that page asks for |
| `claude` | `fanout`, and a version check | `fanout` sends your prompt to the model; the version check reads the version |
| the MCP servers you configured | a health check | whatever each server does |
| your project's tools | a stack check | whatever each tool does, for example an audit of dependencies |
| a game engine | a game run you allowed | whatever the game does |
| `git`, `ffmpeg`, `node` | reading the repository, measuring loudness, running the checks | Emberdoor asks none of them to connect |

## Files kept

| Where | What |
|---|---|
| `.emberdoor/config.json, overrides.json, .gitignore` | `emberdoor init` writes the settings of the project, and adds lines to `.gitignore` |
| `.claude/settings.json` | permission rules and plugin entries, merged when you run `emberdoor profile` |
| `.emberdoor/install-state.json` | what `emberdoor profile` wrote, so that it can be undone |
| `.emberdoor/memory/` | stored facts, their index, and what was learnt from corrections (`learned.jsonl`) |
| `.emberdoor/metrics/` | gate events, token counts and hook timings (`events.jsonl`, `timings.jsonl`): names and counts, no prompt text; `replies.jsonl` keeps the ids of the counted replies as hashes |
| `.emberdoor/audit/actions.jsonl` | one row for each outward or irreversible action that ran |
| `.emberdoor/audit/chain.jsonl` | the hash chain over the records of actions and decisions |
| `.emberdoor/decisions.jsonl` | the decisions a person takes with `emberdoor decide` |
| `.emberdoor/blackboard/` | the results of checks and the documents agents hand to each other |
| `.emberdoor/scratch/` | per-session files: which files were read (hashed names), completion receipts, notices already shown, candidate corrections |
| `.emberdoor/scratch/ (copies)` | copies kept before `emberdoor migrate` rewrites a file |
| `.emberdoor/inventory/` | the list of the project's files made by `emberdoor inventory` |
| `.emberdoor/registers/` | registers a command fills for you: sealed accounts, the index of a data room |
| `~/.claude/emberdoor/corrections.key` | a random key, in your home folder, that signs candidate corrections |
| `~/.emberdoor/games-consent.json` | for which project and engine you allowed the engine to run |
| `CLAUDE_PLUGIN_DATA/events.jsonl` | the office plugin's record, in the data folder Claude Code gives the plugin |

Besides these, a command writes the output file you name, and uses temporary folders it creates itself.
