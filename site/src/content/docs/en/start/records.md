---
title: What Emberdoor records and contacts
description: Every network connection the plugins and the desktop application make, every program they start and every file they keep.
last_reviewed: "2026-12-31"
---

This page lists what the code of the plugins and of the desktop application does on your computer. A test compares it with the source. The test knows the ways to open a connection by their names, from one list, so a call hidden on purpose would escape it. Claude Code, the model and the commands you run have their own network use, which is not listed here.

## Network

There is no telemetry. Four scripts connect to another computer, each only when you run it:

| Script | When | Where |
|---|---|---|
| `perf-probe.mjs` | you measure latency | the address you give it |
| `lib/http.mjs` of emberdoor-delivery | `emberdoor delivery check --online` | GitHub |
| `jira-read.mjs` | you read a Jira project | the Jira site you name |
| `edition-watch.mjs` of emberdoor-standards | you ask for newer editions with `--online` | the open data file of ISO, on Microsoft's storage, and the version tags of public repositories at `api.github.com`; it uses no account and sends nothing about your project |

The page of emberdoor-office stays on this computer. When you open it, `server.mjs` listens on 127.0.0.1 and refuses to
start on another address; the page in your browser (`page.mjs`, `companion.mjs`) asks only that server.

The desktop application is the one other program of Emberdoor that uses the network. A build that carries its
signing keys checks for updates: it reads the list at `emberdoor.federicocalo.dev` and downloads a new version from
the releases on GitHub (`transport.mjs`), through a session that reaches those hosts and no other (`assemble.mjs`).
A build without the keys asks nobody. It opens a link in your browser when you click it, and starts the programs
listed [below](#programs-the-desktop-application-starts).

## Programs started

Some of these can use the network on their own:

| Program | When | Network |
|---|---|---|
| your browser, headless | the page check | loads the address you give it, and what that page asks for |
| `claude` | `fanout`, and a version check | `fanout` sends your prompt to the model; the version check reads the version |
| the MCP servers you configured | a health check, and `emberdoor tokens`, which asks each for its tools | whatever each server does |
| `gh` | `emberdoor doctor --verify-release` | GitHub, with your own sign-in |
| your project's tools | a stack check | whatever each tool does, for example an audit of dependencies |
| a game engine | a game run you allowed | whatever the game does |
| `git`, `ffmpeg`, `node` | reading the repository, measuring loudness, running the checks | Emberdoor asks none of them to connect |
| `claude`, `node`, `npm`, `python3`, `go`, `java`, `rustc`, `ruby`, `php`, `dotnet`, `swift`, `docker` | `emberdoor platform`, for a platform you configured: it asks the program its version | Emberdoor asks none of them to connect |
| `osascript`, `powershell.exe` or `notify-send` | you run `emberdoor notify`, or open the office page with notifications turned on | none |

### Programs the desktop application starts

It starts your own programs, with the sign-in they already have: it gives them no token and asks you for none.

Tasks and Jira come with the version of the application that has them. What a row says of them does not happen in an
earlier version, which starts neither `git`, `ps` nor `taskkill` and no program for Jira.

| Program | When | Network |
|---|---|---|
| `claude` | Claude Code: its version, its list of plugins, whether you are signed in; and the work of a task you start | a task sends its text to the model; Claude Code may renew its sign-in at any start |
| `node` | the checks of the Emberdoor you installed, what is kept of a task, and the Jira reader and writer | the Jira program connects to the Jira site you named |
| `gh` | you ask how a project stands on GitHub, you check your sign-in there, or a task reads or writes there | GitHub, with your own sign-in |
| `glab` | you check your sign-in to GitLab | GitLab, with your own sign-in |
| `git` | a task reads the project, gets its latest branches or sends its own branch | the place where the project is kept |
| your login shell | on macOS and Linux, to read where your programs and your Claude Code folder are | whatever your own shell profile does |
| `ps` | on macOS and Linux, to find what a task has started, so that ending it ends all of it | none |
| `taskkill` | on Windows, to end a task and what it has started | none |

## Files the plugins keep

| Where | What |
|---|---|
| `.emberdoor/config.json, overrides.json, .gitignore` | `emberdoor init` writes the settings of the project, and adds lines to `.gitignore` |
| `.claude/settings.json` | permission rules and plugin entries, merged when you run `emberdoor profile`; the status line, only with `--statusline` |
| `.emberdoor/install-state.json` | what `emberdoor profile` wrote, so that it can be undone |
| `.emberdoor/memory/` | stored facts, their index, and what was learnt from corrections (`learned.jsonl`) |
| `.emberdoor/metrics/` | gate events, token counts and hook timings (`events.jsonl`, `timings.jsonl`): names and counts, no prompt text; `replies.jsonl` keeps the ids of the counted replies as hashes; that a code graph was built, asked or found old, never the question |
| `.emberdoor/audit/actions.jsonl` | one row for each outward or irreversible action that ran |
| `.emberdoor/audit/chain.jsonl` | the hash chain over the records of actions and decisions |
| `.emberdoor/decisions.jsonl` | the decisions a person takes with `emberdoor decide` |
| `.emberdoor/blackboard/` | the results of checks and the documents agents hand to each other |
| `.emberdoor/scratch/` | per-session files: which files were read (hashed names), completion receipts, notices already shown, candidate corrections |
| `.emberdoor/scratch/ (copies)` | copies kept before `emberdoor migrate` rewrites a file |
| `.emberdoor/inventory/` | the list of the project's files made by `emberdoor inventory`, and the last plan of `doc-normalise.mjs` (`doc-plan.json`) |
| `.emberdoor/registers/` | registers a command fills for you: sealed accounts, the index of a data room, what the commands of a plan answered |
| `.emberdoor/graph/` | the code graph made by emberdoor-graph (`graph.json`), its manifest and a `.gitignore` |
| `.emberdoor/platform/` | what changed in a platform between two versions, copied by `emberdoor platform delta` from the changelog file you configured |
| `.emberdoor/ims/, runbooks/ims.md` | the empty records of a management system and its runbook, made by `ims-start.mjs`; a file that is there is left alone |
| `~/.claude/emberdoor/corrections.key` | a random key, in your Claude Code folder, that signs candidate corrections; a `.gitignore` beside it keeps it out of git |
| `~/.emberdoor/games-consent.json` | for which project and engine you allowed the engine to run |
| `CLAUDE_PLUGIN_DATA/events.jsonl` | the office plugin's record, in the data folder Claude Code gives the plugin |

Besides these, a command writes the output file or folder you name, and uses temporary folders it creates itself.
`prove-rule.mjs` leaves its temporary folder, with two copies of the repository, until you run its `record` or `drop`.
`run-game.mjs` leaves a list of the changed files in a temporary folder when a run changed more than ten of one kind, and says where. It also
compares the names, sizes and times of your saved games of that game, and never reads what is in them. Two commands change
files of yours: `doc-normalise.mjs apply` rewrites the documents of the plan you read, and the mockup page of
emberdoor-office writes the approach you choose into the design record you opened. One script,
`collect-host.sh`, is made to be copied to a server: a person runs it there, and it writes one new folder.

## Files the desktop application keeps

They are in one folder of your account. Its name is the identifier of the application:

| System | Folder |
|---|---|
| macOS | `~/Library/Application Support/dev.federicocalo.emberdoor` |
| Windows | `%APPDATA%\dev.federicocalo.emberdoor` |
| Linux | `~/.config/dev.federicocalo.emberdoor`, or the same name under `$XDG_CONFIG_HOME` |

| File | What |
|---|---|
| `settings.json` | your choices about the application, such as its language and its look |
| `window.json` | size, place and zoom of the window |
| `log.json` | the last 200 operations: when, which one, how it ended; no names, folders or values |
| `updates.json, update-name.json` | your choice about updates, and a random name that decides when this copy is offered a new version; it is never sent |
| `updates/` | the last version downloaded, one at a time; only a build that checks for updates makes it |
| `*.kept` | a copy of one of the files above as it was before the application wrote it again: when it could not be read, when a new version changed its form, or when another program had changed it |
| `.emberdoor/delivery.json` | in a project, not in this folder: how the project goes to production. The application asks before it writes it, and writes nothing else in a project |

Chromium, on which the application is built, keeps files of its own in the same folder, such as caches. When the
application installs an update by itself on macOS, the system's installer also keeps a log under `~/Library/Caches`,
in a folder whose name begins with the same identifier.

### To delete them

- The list of operations: open "About Emberdoor" in the application and choose "Delete this list".
- Everything: close the application and delete the folder above. At the next start it begins with its first settings.
- Removing the application leaves the folder where it is. The MSIX package for Windows is the exception: Windows
  [keeps what such a package writes in a private place and removes it with the package](https://learn.microsoft.com/en-us/windows/msix/desktop/desktop-to-uwp-behind-the-scenes).
- A `delivery.json` belongs to its project. Delete it there if you do not want it.
