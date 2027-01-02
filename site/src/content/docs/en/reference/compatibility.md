---
title: Compatibility
description: Which Claude Code version Emberdoor targets, which plugin schema fields it depends on, and how to check your setup.
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

## Requirements

| Requirement | Version | What happens below it |
|---|---|---|
| Claude Code, newest checked | **2.1.358** | CI validates every manifest with 2.1.352. The hook, manifest and agent fields Emberdoor uses were last read out of the binary on 2.1.332; on 2.1.352 the checks listed [below](#versions-that-were-checked) were run |
| Node.js | **22 or later**, on the `node` that PATH resolves | Every hook entry runs `node` from PATH. If it cannot start, every gated call (Bash, PowerShell, Write, Edit, NotebookEdit, `mcp__*`) is blocked in every project, initialised or not; recover by disabling the plugin with `/plugin`. `emberdoor doctor` checks the runtime first |

There are no other runtime dependencies. `npm install` is never required to use Emberdoor: every
executable file uses only the Node.js standard library.

### Claude Code floors

Some protections need a minimum Claude Code version. Emberdoor keeps the floors in one data file,
checks them itself (see [the preflight](#the-preflight)), and this table is generated from it.

<!-- gen:floors -->
| Protection | Needs Claude Code | How the floor is known | What the preflight reports below it | Detail |
|---|---|---|---|---|
| a gate that outlasts its timeout or cannot start denies the call (`onFailure: "block"`) | **2.1.295** or later | minimum version in the hooks reference | **INACTIVE**: `emberdoor doctor` fails (exit 1) | Every gate entry in `hooks.json` sets it so that a crash or timeout denies the call. The hooks reference gives 2.1.295 as the first version with the key; behaviour below it was not measured, so the preflight treats it as absent: a gate that outlasts its timeout or cannot start lets the call through |
| shell commands that a skill injects while it loads are checked by guard-bash (`PreSkillShellCommand`) | **2.1.332** or later | traced in the binary | **INACTIVE**: `emberdoor doctor` fails (exit 1) | Below it the entry is ignored with a warning, the other hooks still load, and a shell command that a skill injects while loading runs with no hook (traced on 2.1.330; older versions were not traced) |
| in headless mode (`claude -p`) a gate that asks for confirmation is answered with a denial | measured on **2.1.337** | one measurement, on that version | **could-not-measure**: `emberdoor doctor` exits 2 | On 2.1.337, in `claude -p` with `default` or `dontAsk` permission mode, every `ask` from a hook (protected path, read-before-write, connector gate) is turned into a denial. `bypassPermissions` was not measured, and neither was any older version: below 2.1.337 the preflight reports could-not-measure, not inactive |

Source: `plugins/emberdoor-core/data/runtime-support.json`, reviewed 2026-12-17; every floor is the one `AUTHORING.md` states, and a test fails when they differ. The newest version anything was checked on is 2.1.358: on a newer one `emberdoor doctor` adds a note, because a floor is a minimum, not a test of that version.
<!-- /gen:floors -->

### The preflight

A protection that your Claude Code version does not run is never silently absent. Three places
say so:

- **`emberdoor doctor`** prints the Claude Code version it read and one line per protection:
  `protection active`, `protection INACTIVE on Claude Code <version>` or
  `protection could-not-measure`. It exits `1` when a protection whose flag is on is inactive, and
  `2` when nothing failed but the version could not be read, or a protection was never measured
  on that version. A protection the project switched off (`enforcement: "off"`) is a `note`.
- **At session start** the `session-start` hook returns a message for you, once per session,
  when a protection that is on is not active or not measured on your version, or when the
  version could not be read. It names what is not checked and what to do: upgrade Claude Code
  (`claude update`). Claude receives the same text at the top of its context on every start. The
  hook never blocks the session. When every protection is active it says nothing, and when the
  version could not be read it says exactly that: it never reports a protection as active on a
  version it did not read.
- **`runtime.unsupported`** in `.emberdoor/config.json` decides what else happens. `"warn"`, the
  default, only tells. `"block"` also denies every Bash, PowerShell, file-write and MCP call, with
  the reason, when a protection that is on is inactive or the version cannot be read. A
  `SessionStart` hook cannot stop a session, so the block acts on the first gated call, not on
  the start itself. `enforcement: "warn"` does not turn the denial into a prompt;
  `enforcement: "off"` switches it off with the other gates that follow `enforcement`. A person can accept the gap for a
  while with a dated override for `runtime-unsupported` in `.emberdoor/overrides.json`. See
  [Configuration](/en/reference/configuration/).

**How the version is read.** The hook input has no version field and the Claude Code
documentation names no variable for it (hooks reference and environment-variable reference, read
2026-12-08). Measured on 2.1.339 the same day, the hooks and the tools Claude Code starts receive
`AI_AGENT=claude-code_2-1-339_harness` (the suffix differs between hooks and tools). Emberdoor reads
that first. On 2.1.352 the value given to a tool was read again and has the same shape
(`claude-code_2-1-352_agent`, 2026-12-17); the value given to a hook was not. When it is absent or has another shape, Emberdoor runs `claude --version` with a
3-second budget and labels the answer "the `claude` on PATH", because that can be another
installation than the session that is running. When neither answers, the result is
could-not-measure.

**What the preflight does not establish:**

- `AI_AGENT` is not documented and was measured in a hook on 2.1.339 only. Whether an older version sets it
  was not measured, and the older versions are the ones the floors are about. On a version that
  does not set it, with no `claude` on PATH, you get could-not-measure, not a named gap.
- A floor is a minimum, not a range test. Nothing here tests a version newer than the newest one
  checked; `emberdoor doctor` prints a note on such a version.
- Below the one headless measurement (2.1.337) the state is could-not-measure, so
  `emberdoor doctor` exits `2` on 2.1.332 to 2.1.336 even though that range runs the other two
  protections. An unmeasured protection is reported, and does not trigger the `block`.
- That Claude Code shows a hook's `systemMessage` to the user is taken from the hooks reference
  ("Warning message shown to the user"); it was not observed in an interactive terminal here.
  That is why the same text also goes to Claude, with an instruction to tell you.
- The data file is not covered by the hook integrity manifest, which lists scripts, not data.

### Supported Node.js lines

<!-- gen:node -->
| Node line | Codename | Status on the retrieval date | End of life |
|---|---|---|---|
| `22` | Jod | maintenance LTS | 2027-04-30 |
| `24` | Krypton | maintenance LTS | 2028-04-30 |
| `26` | Lithium | active LTS | 2029-04-30 |

Emberdoor's floor is Node 22, the oldest line listed. Source: `scripts/data/node-lts.json`, retrieved 2026-11-30 from the Node.js release schedule (commit `6065a83`). The file expires 2027-04-22: Node 27 enters Current on 2027-04-22 and Node 22 reaches end of life on 2027-04-30; re-read the schedule before either date. CI runs every line in the table. Lines up to and including 26 follow the older schedule. From Node 27 onwards a new release line is branched from main once a year, in October, and receives Alpha releases for six months.
<!-- /gen:node -->

### Versions that were checked

These Claude Code versions were checked. The floors above come from the documentation or from one measurement, not from a range test:

| Version | What was checked | When |
|---|---|---|
| 2.1.247 | The plugin schema, read from the official documentation while the design was written | 2026-08-27 |
| 2.1.250 | The `AUTHORING.md` component schemas and hook contract, against the installed binary | 2026-08-28 |
| 2.1.330 | The plugin loader's handling of the unknown `PreSkillShellCommand` key, traced in the binary | Recorded in the 0.2.1 changelog |
| 2.1.332 | The 34-event hook set, against the binary and the hooks reference | 2026-11-29 |
| 2.1.332 | `AUTHORING.md` §1 re-verified against the binary: hook event enum, hook input and output schemas (`PostToolUse` `decision: "block"` and `updatedToolOutput`), the `SessionEnd` budget function, the subagent tool deny-set (`TaskOutput` removed; `propose_skills` and `WaitForMcpServers` added), and the agent, skill and manifest fields added since 2.1.250. `claude plugin validate --strict` passed on every plugin and on the marketplace | 2026-11-30 |
| 2.1.337 | In headless mode (`claude -p`) a hook's `ask` becomes a denial; a regular-expression matcher on `PreToolUse` fires | 2026-12-05 |
| 2.1.339 | What a hook is given: the `SessionStart` and `UserPromptSubmit` input has no version field; the hook environment carries `AI_AGENT=claude-code_2-1-339_harness` | 2026-12-08 |
| 2.1.352 | `claude plugin validate --strict` passes on every plugin and on the marketplace; the same validator accepts every event `AUTHORING.md` §1.5 lists (35) and reports a made-up one; the `--effort` choices; the shape of `AI_AGENT` in a tool | 2026-12-17 |
| 2.1.352, read only | The documentation pages that `AUTHORING.md` cites, and the entries of the changelog from 2.1.333 to 2.1.352 that concern what Emberdoor uses, found by search. Nothing read there was tested unless the row above says so. The binary ships compiled bytecode, so the traces made on 2.1.332 could not be repeated | 2026-12-17 |
| 2.1.358 | `claude plugin validate --strict` passes on every plugin and on the marketplace; the `--effort` choices are unchanged. The changelog from 2.1.353 to 2.1.358 was read; no hook was run | 2026-12-24 |

The header of `AUTHORING.md` states what was traced on 2.1.332 and what was run or read on 2.1.352 and 2.1.358; 2.1.250 is
the earlier baseline. The versions not in this table were not checked.

The `PreSkillShellCommand` gate, which applies `guard-bash` to commands that skills inject while
they load, needs Claude Code **2.1.332 or later**. On older runtimes the entry is ignored with a
warning and the other hooks still load (traced on 2.1.330; earlier versions were not traced).
Injected commands stay ungated there. CI validates manifests with Claude Code 2.1.352.

## Schema fields Emberdoor depends on

Emberdoor does not use the whole plugin schema. It uses these parts, and a Claude Code version
missing any of them will not run it correctly.

| Field or feature | Where | Why Emberdoor needs it |
|---|---|---|
| `dependencies` in `plugin.json` | every vertical | Each vertical declares `emberdoor-core`, so installing one pulls the kernel |
| `bin/` added to PATH | `emberdoor-core` | Puts `bin/emberdoor.mjs` within reach. Claude Code adds the directory, not a shim, so the name on PATH is `emberdoor.mjs` — see [CLI](/en/reference/cli/) |
| `mcpServers` merged from `.mcp.json` | `emberdoor-core` | Registers the `emberdoor` MCP server |
| `hooks` merged from `hooks/hooks.json` | `emberdoor-core` | Registers the eighteen hook scripts |
| `workflows/` | `emberdoor-core` | Three dynamic workflows |
| `outputStyles` from `output-styles/` | `emberdoor-core` | Three output styles |
| `metadata` free-form object | every plugin | Carries `emberdoor.vertical` and `emberdoor.contracts` |
| `defaultEnabled` | every plugin | `true` on the kernel, `false` on every vertical |
| Agent `effort` | every agent | Effort routing is half the token economy |
| Agent `isolation: worktree` | ops, research | Parallel writers need isolated checkouts |
| Agent `memory: project` | most agents | Persistent cross-session agent memory |
| Skill `context: fork` and `agent:` | `compliance-scan` and others | Runs a skill through a named agent in its own context |
| Skill `disable-model-invocation` | `emberdoor-init` | User-invocable only |
| Hook `if` conditions | authoring contract | Documented for asset authors |
| `SubagentStop` hook event | `emberdoor-core` | The context firewall |
| `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}`, `${CLAUDE_PROJECT_DIR}` | hooks, `.mcp.json` | Path resolution |

The MCP server declares protocol version `2025-06-18` and implements `initialize`, `ping`,
`tools/list`, `tools/call`, `resources/list` and `resources/read`. It does not implement prompts,
sampling or subscriptions.

## How to check

### Claude Code

```
/help
```

The version is shown in the header. The newest version Emberdoor was checked on is 2.1.358. `emberdoor doctor` prints the version it read and the state of each protection on it (see [the preflight](#the-preflight)).

### Node.js

```bash
node --version
```

CI tests every supported Node LTS line (`scripts/data/node-lts.json`) on Linux, macOS and Windows. If this prints anything below `v22`, the CLI, the hooks and the MCP server were
not tested on your version and may fail. Nothing else in Emberdoor depends on Node.

### Emberdoor itself

```bash
node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" doctor
```

`emberdoor` is not itself a command on PATH: Claude Code adds the plugin's `bin/` directory without
creating a shim, so the executable is `emberdoor.mjs`. Call it explicitly with
`node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" doctor`, or alias it. If even that fails,
`emberdoor-core` is not installed — restart Claude Code or run `/reload-plugins`.

`emberdoor doctor` checks state, memory, runbooks, overrides and blackboard artifacts, and exits
non-zero if anything fails. See [CLI](/en/reference/cli/) for the full check list.

### Plugins and MCP

```
/plugin
```

Lists installed plugins and whether each is enabled. `emberdoor-core` should be present and enabled;
every vertical you installed should be listed with `emberdoor-core` satisfied as a dependency.

```
/mcp
```

Should list a server named `emberdoor`. If it is missing, `.mcp.json` was not merged — check that
`emberdoor-core` is enabled, not merely installed.

### Assets, if you are contributing

```bash
node scripts/validate-assets.mjs
```

Validates every asset against `AUTHORING.md`, including the model and effort enums and the
500-line skill body limit.

## Versioning

**Plugin versions move in lockstep** from `0.2.1`: every plugin manifest and the marketplace entry
carry the same number, and one tag `vX.Y.Z` covers the repository. Before that, versions moved
independently: `0.2.0` had `emberdoor-core` at `0.2.0` and the verticals at `0.1.1`. Numbering
rolls over after patch 10: `0.2.9`, `0.2.10`, `0.3.0`, `0.3.1` … `0.3.10`, `0.4.0` …, so a minor holds
at most eleven releases. A version number does not mark a roadmap phase; phases are named in the
roadmap. Read a plugin's own
`.claude-plugin/plugin.json` when in doubt.

Every vertical declares `"dependencies": [{ "name": "emberdoor-core", "version": "^0.4.0" }]`. The
caret on a `0.x` version pins the **minor**, so `^0.4.0` means `>=0.4.0 <0.5.0`: a vertical pinned
to `^0.2.0` is **not** satisfied by a `0.3.0` kernel. Every range is rewritten at each minor, in the
same commit as the version bump, so **update the kernel and the verticals together** across a minor.
All twelve verticals once declared `^0.1.0` after the kernel moved to `0.2.0`, which is why the
ranges are stated here explicitly.

Contracts are versioned independently of the plugins, by filename: `finding.v1`, `adr.v1` and so
on. A breaking change to a contract adds `*.v2` and leaves `*.v1` in place, so an older agent keeps
validating. `handoff.v2` is the first instance: it widened a required, closed `status` enum, which
cannot be done in place without making every consumer written against the three original values
silently take its default branch.

## Known limits

- **A background command can look like a finished one.** When Claude Code moves a command to the
  background, the result carries no error, and from 2.1.349 a `PostToolUse` hook can see an empty
  success (changelog, not captured here). The `stop-verify.mjs` hook then accepts a test run that has not finished.
  The action ledger of `emberdoor-business` records such a command as `pending`, not `ok`. See
  [Limits](/en/start/limits/).
- Emberdoor's hook contract was re-verified against the 2.1.332 binary on 2026-11-30 (first verified
  against 2.1.250 on 2026-08-28). A newer Claude Code that changes hook payload field names — `last_assistant_message`, `transcript_path`, `worktree_path`,
  `reason`, `agent_type` — would degrade the gates that read them. A gate whose input is unreadable now denies the call (fail closed) in an initialised project and says the input was unreadable; the context and ledger hooks return no opinion.
- The `Stop` gate parses the transcript file as JSON lines. A change to that format disables the
  gate rather than breaking the session.
- Emberdoor registers no `WorktreeCreate` hook, so nothing links Emberdoor state into a worktree.
  Committed `.emberdoor/` content arrives through git; `.emberdoor/blackboard/` is gitignored and
  therefore per-worktree. `.worktreeinclude` copies file by file and skips symlinks, so a listed
  directory containing any arrives incomplete.
- Emberdoor is an independent open source project. It is not affiliated with, endorsed by, or
  sponsored by Anthropic, and it makes no guarantee about future Claude Code releases.
