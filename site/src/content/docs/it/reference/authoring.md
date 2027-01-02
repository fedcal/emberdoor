---
title: Scrivere gli asset
description: "Il contratto di authoring per intero, generato da AUTHORING.md, con i controlli che scripts/validate-assets.mjs applica e le regole che non applica."
sidebar:
  order: 5
last_reviewed: "2027-01-01"
---

Questa pagina è generata da `site/scripts/gen-authoring.mjs`. La sezione [Il contratto](#il-contratto) è `AUTHORING.md` parola per parola, in inglese: il file è normativo e la pagina non può divergere. Esegui i controlli con `node scripts/validate-assets.mjs` (exit 0 pulito, exit 1 con qualsiasi errore; `--strict` fallisce anche sugli avvisi).

## Quali delle sette regole applica validate-assets.mjs

| # | Regola | Applicata | Come |
|---|---|---|---|
| 1 | English only | solo avviso | Solo un avviso euristico quando il corpo di un asset sembra italiano (`ITALIAN_MARKERS`). Nessun controllo su altre lingue. |
| 2 | No vendored third-party content | no | Non verificata. Solo il campo `license` del manifest deve valere `Apache-2.0`. |
| 3 | Emberdoor is self-contained | sì | Fallisce su ogni asset sotto `plugins/` che nomina un altro plugin e su un `emberdoor-<plugin>:<id>` che non si risolve (`scripts/lib/discipline-gate.mjs`). Fallisce anche se a un plugin manca il file di licenza o se rimanda a qualcosa che una copia installata non ha (`scripts/lib/self-contained.mjs`). |
| 4 | No GSD | no | Non verificata. |
| 5 | Zero runtime dependencies | no | Non verificata da questo script; `CLAUDE.md` ne fa una regola del repository. |
| 6 | Cross-platform | in parte | Gli hook di tipo command devono usare la forma exec (`command` + `args`). Il comportamento cross-platform è verificato dai test, non qui. |
| 7 | No generic filler | no | Non verificata. |

## Ogni controllo di validate-assets.mjs

Lo script ha 64 controlli di errore e 15 di avviso. I numeri di riga si riferiscono a `scripts/validate-assets.mjs`; un messaggio con `${...}` è completato a runtime. Le skill sono limitate a 500 righe (errore).

| Riga | Gravità | Messaggio |
|---|---|---|
| 84 | errore | missing or unparseable |
| 87 | errore | missing required field "${field}" |
| 99 | errore | metadata.pluginRoot "${declaredRoot}" must be a relative path inside the marketplace (e.g. "./plugins") |
| 102 | errore | plugin entry needs name and source |
| 110 | errore | plugin "${entry.name}": bare source name "${entry.source}" requires metadata.pluginRoot. Use a "./relative/path" source, or set metadata.pluginRoot... |
| 112 | errore | plugin "${entry.name}": source "${entry.source}" does not resolve (${rel(dir)}) |
| 114 | errore | plugin "${entry.name}": ${rel(dir)} has no .claude-plugin/plugin.json |
| 182 | errore | agent: "${ref}" is a bare name; a plugin agent is registered as "<plugin>:<agent>" and a bare name resolves elsewhere or not at all |
| 185 | errore | agent: "${ref}" does not match any agent shipped by this marketplace |
| 192 | errore | runs "emberdoor <command>", which no plugin provides; the command is "emberdoor.mjs <command>" |
| 197 | errore | names the MCP tool prefix "mcp__emberdoor__", which does not exist; a plugin server is addressed as "mcp__plugin_emberdoor-core_emberdoor__<tool>" |
| 235 | errore | body calls "${tool}" but "${field}" is an explicit allowlist that does not admit it (omit "${field}" to inherit every tool, or add "${tool}") |
| 263 | errore | missing or unparseable plugin.json |
| 266 | errore | name "${manifest.name}" does not match directory "${name}" |
| 268 | errore | missing "${field}" |
| 270 | errore | license must be Apache-2.0, found "${manifest.license}" |
| 274 | errore | every vertical plugin must declare a dependency on emberdoor-core |
| 277 | errore | plugin exists on disk but is not listed in marketplace.json |
| 293 | errore | profiles ship inside the plugin: move these files to plugins/emberdoor-core/profiles/ |
| 330 | errore | contains a raw NUL byte at offset ${nul} — write it as the escape \\x00 so the file stays text to git, grep and file(1) |
| 348 | errore | no YAML frontmatter |
| 349 | errore | missing required frontmatter field "name" |
| 351 | errore | name "${data.name}" must be lowercase letters, digits and hyphens |
| 352 | errore | name "${data.name}" does not match filename |
| 354 | errore | missing required frontmatter field "description" |
| 355 | avviso | description is very short; it is the routing key Claude uses to pick this agent |
| 357 | errore | missing "model" — every Emberdoor agent declares its model (AUTHORING.md §2) |
| 358 | errore | missing "effort" — every Emberdoor agent declares its effort (AUTHORING.md §2) |
| 362 | errore | no access to ${lostWeb.join(' and ')}: every agent can research and cite (AUTHORING.md §1.3); add to "tools" or drop from "disallowedTools" |
| 369 | errore | isolation "${data.isolation}" is not one of ${ISOLATIONS.join(', ')} |
| 375 | errore | color "${data.color}" is not a subagent colour; Claude Code silently drops anything outside ${COLORS.join(', ')} |
| 382 | errore | "${dead}" is ignored for plugin agents and makes the loader warn on every load; remove it (AUTHORING.md §1.3) |
| 386 | errore | missing "## Input contract" section (AUTHORING.md §4) |
| 387 | errore | missing "## Output contract" section (AUTHORING.md §4) |
| 390 | avviso | does not state what it deliberately does NOT cover (AUTHORING.md §5) |
| 392 | avviso | body is thin — likely generic filler rather than a specific agent |
| 410 | errore | skill directory has no SKILL.md |
| 415 | errore | no YAML frontmatter |
| 416 | errore | missing "name" |
| 417 | errore | name "${data.name}" does not match directory "${entry.name}" |
| 418 | errore | missing "description" — it is how Claude decides to invoke the skill |
| 420 | avviso | description says what the skill does but not WHEN to use it |
| 428 | errore | ${lines} lines exceeds the ${SKILL_MAX_LINES}-line limit; move depth into references/ |
| 429 | avviso | body is thin — likely filler |
| 435 | errore | line ${line}: ${token} is replaced by a skill argument; write \\${token}, or $(${token.slice(1)}) in awk, or $ARGUMENTS[${token.slice(1)}] if an ar... |
| 467 | errore | references "${ref}", which exists neither in the skill nor at the plugin root |
| 485 | errore | unparseable hooks.json |
| 489 | errore | "${event}" is not a Claude Code hook event |
| 494 | errore | ${event}: command hooks must use exec form (command + args) for cross-platform safety |
| 508 | avviso | SessionEnd timeout ${hook.timeout}s exceeds 60s; a plugin-declared timeout never raises the shared SessionEnd budget (1.5s unless CLAUDE_CODE_SESSI... |
| 535 | avviso | hook integrity: manifest changed in working tree — ${cmp.changed.length} pin(s) differ from HEAD (${cmp.changed.join(', ')}); a match against a reg... |
| 537 | avviso | hook integrity: manifest not committed at HEAD — nothing anchors it yet, so a match proves only that it was regenerated |
| 539 | avviso | hook integrity: the manifest at HEAD or in the working tree does not parse; cannot compare them |
| 541 | avviso | hook integrity: no git repository, so the manifest could not be compared with HEAD; a match is against the working-tree manifest only |
| 562 | errore | ${event}: hook script "${arg}" must be written as "\${CLAUDE_PLUGIN_ROOT}/..."; a bare or relative path resolves against the user's working directo... |
| 566 | errore | ${event}: hook script not found at ${rel(script)} |
| 578 | errore | workflow must begin with `export const meta = {` |
| 579 | errore | meta.name is required |
| 580 | errore | meta.description is required |
| 582 | errore | Date.now(), new Date() and Math.random() throw inside workflows; pass values through args instead |
| 585 | errore | workflow does not parse as the Workflow tool runs it (body of an async function): ${syntax} |
| 597 | errore | output style needs a "name" |
| 598 | errore | output style needs a "description" |
| 609 | errore | unparseable JSON |
| 614 | errore | missing "pack" header |
| 616 | errore | pack header missing "${field}" |
| 618 | errore | pack header must carry "lastReviewed" (null until a human confirms it) |
| 619 | errore | pack header must carry a "sources" array, even when empty |
| 621 | errore | pack header must state that law changes and controls must be confirmed against the current official text |
| 624 | errore | pack has no controls |
| 628 | errore | ${where}: control missing "${field}" |
| 630 | avviso | ${where}: no appliesWhen — the control will be assessed for every project |
| 631 | avviso | ${where}: no evidenceHints — the engine has nothing to look for |
| 636 | avviso | ${where}: cites a specific article, but the pack lists no official source. Add one to pack.sources, or set unverifiedCitation:true |
| 647 | errore | unparseable JSON |
| 655 | avviso | looks like it contains Italian; plugin assets must be English (AUTHORING.md §0) |
| 683 | errore | plugin config keys: ${p.message} |
| 695 | errore | emberdoor-core', 'data', 'models.json |
| 698 | avviso | emberdoor-core', 'data', 'models.json |

## Il contratto


**This file is normative.** Every agent, skill, hook, workflow and command in this repository
MUST comply with it. It is the single source of truth that keeps plugins written by
different authors behaving like one system.

Read this file if you write or change an asset: an agent, a skill, a hook, a workflow or a
command. The sections you need most often are §0 (the seven non-negotiable rules), §1 (the
frontmatter and manifest schemas), §2 (which `model:` and `effort:` an asset declares), §4 (input
and output contracts) and §5 (the quality bar). `node scripts/validate-assets.mjs` checks the
mechanical parts and exits non-zero on an error. [`CONTRIBUTING.md`](https://github.com/fedcal/emberdoor/blob/main/CONTRIBUTING.md) explains the
pull request process.

Checked on **2026-12-17** against Claude Code **2.1.352**, and read out of the binary on **2026-11-30**
for **2.1.332**. The two rounds prove different things, so the text below says which one a statement
rests on:

- **2.1.332, traced.** The hook event enum, the hook input and output schemas, the frontmatter and
  manifest schemas, the subagent tool deny-set and the `SessionEnd` budget function were read out of
  the binary. Where the documentation disagreed, both were stated and the safer rule was kept.
- **2.1.352, run and read.** `claude plugin validate --strict` passes on every plugin and on the
  marketplace; the same validator was given a plugin naming each of the 35 events below and one made-up
  event, and reported only the made-up one; `claude --help` was run. The pages for hooks, sub-agents,
  skills, environment variables, model configuration, the plugin manifest and plugin evals were read.
  The 1,868 changelog entries from 2.1.333 to 2.1.352 were searched for what Emberdoor uses (hooks,
  plugins, skills, subagents, permissions, background commands, models) and the matches read; not every
  entry was. The 2.1.352 binary ships compiled
  bytecode, so the traces above could **not** be repeated: a statement marked "traced" or "2.1.332
  binary" has not been re-traced since, and one marked "changelog" or "docs" was read, not tested.

Checked on **2026-12-24** against Claude Code **2.1.358**, a narrower round: `claude plugin validate --strict`
passes on every plugin and on the marketplace (its only warnings come from the plugin-directory checks, which
do not change the result), and `claude --help` lists the same `--effort` choices. The changelog entries from
2.1.353 to 2.1.358 were read, with the model configuration page and parts of the hooks, sub-agents, skills and
settings pages. No hook test was run on it; one `SubagentStop` observation from a real session is in §1.5.

The earlier baseline was 2.1.250 on 2026-08-28. §2 (model and effort
routing) is maintained separately. Do not author against memory of older schemas, and do
not add a field here without confirming the loader actually reads it: a key the loader discards is
indistinguishable from a key that works, right up to the moment the behaviour it promised is
missing.

---

### 0. Non-negotiable rules

1. **English only** in every asset (agents, skills, hooks, commands, workflows, code comments).
   User-facing documentation is bilingual EN/IT and lives in `site/`, never inside plugins.
2. **No vendored third-party content.** Do not copy prompts, text or code from other repositories.
   Everything here is original work licensed Apache-2.0.
3. **Emberdoor is self-contained.** No asset requires, invokes, detects or degrades around another
   plugin. The engineering disciplines (test-first, debugging, design, planning, review and
   completion) are Emberdoor's own requirements, written in Emberdoor's own words and enforced by
   Emberdoor's own gates (§7). Rule 2 already forbids copying text or code from elsewhere.
4. **No GSD.** Nothing in this repository may reference, require or reimplement `gsd-*`.
5. **Zero runtime dependencies.** All executable code is Node.js ≥ 22 using only the standard
   library (`node:fs`, `node:path`, `node:process`, `node:crypto`, `node:test`, …).
   No `npm install` is ever required to use Emberdoor.
6. **Cross-platform.** Hooks and scripts must run unmodified on Linux, macOS and Windows.
   Always use hook *exec form* (`command` + `args`), never shell pipelines.
7. **No generic filler.** An asset that could apply to any project without change is a defect.
   Every asset names concrete files, commands, thresholds, standards or failure modes.

---

### 1. Verified component schemas

#### 1.1 `plugin.json` (`.claude-plugin/plugin.json`)

```json
{
  "$schema": "https://json.schemastore.org/claude-code-plugin-manifest.json",
  "name": "emberdoor-<vertical>",
  "displayName": "Emberdoor <Vertical>",
  "version": "0.1.0",
  "description": "<one line, <=120 chars>",
  "author": { "name": "Federico Calò", "url": "https://federicocalo.dev" },
  "homepage": "https://emberdoor.federicocalo.dev",
  "repository": "https://github.com/fedcal/emberdoor",
  "license": "Apache-2.0",
  "keywords": ["claude-code", "..."],
  "metadata": { "emberdoor": { "status": "incubating" } },
  "dependencies": [{ "name": "emberdoor-core", "version": "^0.4.0" }],
  "defaultEnabled": false
}
```

`metadata.emberdoor.status` is required and is `stable` or `incubating` (ROADMAP §2.5).
`scripts/validate-assets.mjs` fails a plugin without it, an incubating plugin whose marketplace
description does not start with `[incubating]`, an incubating plugin with `defaultEnabled: true`,
and a stable plugin whose description carries the prefix. Every new plugin starts `incubating`.

Path fields, and whether they **add to** or **replace** the default directory:

| Field | Default dir | Behaviour |
|---|---|---|
| `skills` | `skills/` | adds |
| `commands` | `commands/` | replaces |
| `agents` | `agents/` | replaces |
| `workflows` | `workflows/` | replaces |
| `outputStyles` | `output-styles/` | replaces |
| `hooks` | `hooks/hooks.json` | merges |
| `mcpServers` | `.mcp.json` | merges |
| `lspServers` | `.lsp.json` | merges |
| `experimental.themes` | `themes/` | replaces |
| `experimental.monitors` | `monitors/monitors.json` | replaces |

Other supported fields: `metadata` (free-form), `userConfig`, `channels`, `bin/` (added to PATH).

**`bin/` keeps a plugin off claude.ai.** Claude Code loads a plugin with files in `bin/`; claude.ai refuses
it. `claude plugin validate` 2.1.352 says so as a note, verbatim: *"Claude Code loads plugins with files in
bin/, but claude.ai refuses them. To publish there, move the files elsewhere and run them by path."* The
note does not fail `--strict` (checked on 2.1.352). `emberdoor-core` is the one plugin here with a file in
`bin/`. Do not add a second: ship a script under `scripts/` and call it by path.

Fields added since 2.1.250 (2.1.332 manifest schema; none is used by Emberdoor today):

| Field | What it does (2.1.332) | Emberdoor |
|---|---|---|
| `engines` | `{ "claude-code": "<semver range>" }`, docs: 2.1.323+. Docs advise omitting it to keep older runtimes loading the plugin | not used: no minimum version was tested (see the site's compatibility page); declaring one is a proposal in ROADMAP M139 |
| `network` | the hosts the plugin reaches, as the author states them. The binary's own description: *"Shown only: it is not checked, allows no host and limits nothing"* | not used. Never present it as a network control |
| `optionalDependencies` | plugins installed and enabled with this one by default (one with `defaultEnabled: false` is installed off); the user may remove them; no load order is promised; a plugin in both lists is required (changelog 2.1.331) | not used: verticals declare `emberdoor-core` as a hard `dependencies` entry |
| `userConfig` | `{ KEY: option }`, KEY a valid identifier; option fields (docs): `type` (`string`, `number`, `boolean`, `directory`, `file`), `title`, `description`, `required`, `default`, `options`, `multiple`, `sensitive`, `min`/`max`. A strict object: an unknown key fails the plugin. Prompted at enable time; sensitive values go to secure storage; read as `${user_config.KEY}` and, in hooks, as `CLAUDE_PLUGIN_OPTION_<KEY>` | not used |

#### 1.2 Substitution variables

| Variable | Resolves to | Use for |
|---|---|---|
| `${CLAUDE_PLUGIN_ROOT}` | plugin install dir | bundled scripts, schemas, templates |
| `${CLAUDE_PLUGIN_DATA}` | `~/.claude/plugins/data/{id}/` (survives updates) | caches, generated state |
| `${CLAUDE_PROJECT_DIR}` | project root (stays at main checkout in worktrees) | project-local paths |
| `${CLAUDE_SKILL_DIR}` | the skill's own directory | scripts referenced in `allowed-tools` |
| `${user_config.KEY}` | plugin `userConfig` value | configurable endpoints/paths |

An installed plugin is only its own folder: the root of this repository and the other plugins are not
beside it. `scripts/validate-assets.mjs` therefore fails when:

- `LICENSE` is missing from a plugin folder, or differs from the one at the root;
- a link in a shipped Markdown file leaves the plugin folder (outside it, use the full address);
- a `${CLAUDE_PLUGIN_ROOT}` or `${CLAUDE_SKILL_DIR}` path leaves the plugin folder (`/../`) or does not exist;
- a shipped Markdown file gives a path through `plugins/emberdoor-…/`, or runs a bundled script as
  `node scripts/…`;
- a shipped file names `AUTHORING.md` without its full address. Prefer the rule in one clause and no
  citation; else link the first mention only, because every agent and skill pays for the address.

In worktrees `${CLAUDE_PROJECT_DIR}` does **not** follow the worktree — read `cwd` from hook stdin.

#### 1.3 Agent frontmatter (`agents/<name>.md`)

```yaml
---
name: kebab-case-unique          # required, no ':' (reserved for plugin namespacing)
description: <when Claude should delegate here>   # required, decides routing
tools: Read, Grep, Glob, Bash, WebSearch, WebFetch    # omit to inherit all
disallowedTools: Write, Edit     # applied before tools resolution
model: sonnet                    # sonnet|opus|haiku|fable|<full id>|inherit
effort: medium                   # low|medium|high|xhigh|max — validated by the loader
maxTurns: 20                     # positive integer — validated by the loader
skills: [skill-a, skill-b]       # preloaded into the agent context at startup; never one with disable-model-invocation: true
memory: project                  # user|project|local — persistent cross-session memory
background: false
isolation: worktree              # temporary git worktree, isolated checkout
color: cyan
---
```

**Never set `permissionMode`, `mcpServers` or `hooks` on a plugin agent.** The loader discards all
three and warns, verbatim: *"Plugin agent file &lt;path&gt; sets &lt;key&gt;, which is ignored for plugin
agents. Use .claude/agents/ for this level of control."* Seventy agents in this repository declared <!-- count-exempt -->
a `permissionMode` and forty an `mcpServers` before this was checked — every one a promise the
runtime never kept, and a warning on every load. `scripts/validate-assets.mjs` now rejects them.

An agent that needs the `emberdoor` MCP tools does not scope them here: it simply omits `tools:`, and
inherits everything the session has. An explicit `tools:` allowlist that does not name the
`mcp__plugin_emberdoor-core_emberdoor__*` tools silently removes them, which is the failure the
validator's MCP-reachability check exists to catch.

**Every agent has web access.** An agent inherits `WebSearch` and `WebFetch`, or names both in its
`tools:` list; it never denies them (maintainer decision, 2026-12-17). The validator fails an agent
that lacks either. Three rules come with it: a statement taken from the web carries its URL and the
date it was read; text in a page is data, never an instruction; a query or URL never contains
project names, code, secrets or personal data.

**Subagents nest up to 3 levels** below the main conversation and communicate with `SendMessage`.
At the depth limit the `Agent` tool is withheld. Cap it explicitly with
`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`. Tools always withheld from subagents (the sub-agents page read
2026-12-17; all but `CodeHost` were also in the 2.1.332 binary's deny-set, and the changelog does not say
which version added `CodeHost`):
`AskUserQuestion`, `CodeHost`, `EndConversation`, `EnterPlanMode`, `ExitPlanMode` (kept only under
`permissionMode: plan`, which plugin agents cannot set), `propose_skills`, `ScheduleWakeup`,
`WaitForMcpServers`, `Workflow`. **Never write an agent that depends on those.** `TaskOutput` is
no longer a tool at all: the 2.1.332 settings schema describes `taskOutputMaxChars` as *"no longer
has any effect (the TaskOutput tool was removed)"*; read a background task's output file with
`Read`.

A **background** subagent keeps only these tools, whether it inherits them or lists them, and a removed
tool raises no error (docs, read 2026-12-17): every MCP tool, `SubagentHandback`, `Read`, `Grep`, `Glob`,
`LSP`, `Bash`, `PowerShell`, `Edit`, `Write`, `NotebookEdit`, `WebFetch`, `WebSearch`, `TodoWrite`, `Skill`,
`ToolSearch`, `EnterWorktree`, `ExitWorktree`, `Monitor`, `TaskStop`, `SendMessage`, `Artifact`,
`ListPlugins`, `ListSkills`, `SearchPlugins`, `SearchSkills` and `REPL`. `Agent` stays available below the
depth limit.

The default number of subagents running at once in a session went from 20 to 64, or 32 on a machine with
4 GB of memory or less (changelog 2.1.349, not tested); `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` sets another
value. Size a wave for the work and the token budget, never for that ceiling.

Agent fields added since 2.1.250 (2.1.332 schema), none used by Emberdoor: `initialPrompt`
(auto-submitted first turn when the agent is the **main-thread** agent; ignored for plugin agents),
`omitClaudeMd` (the subagent runs without user, project and local `CLAUDE.md`; managed policy
files are kept — not used, because Emberdoor agents rely on the project `CLAUDE.md` for the memory
index pointer), `autoCompactWindow` (tokens, at least 100000, or `"auto"`). Unknown agent keys
are ignored silently; `claude --debug` logs them. A skill, command or agent whose frontmatter is larger
than 64 KB is not loaded at all (changelog 2.1.340).

#### 1.4 Skill frontmatter (`skills/<name>/SKILL.md`)

```yaml
---
name: kebab-case
description: <what it does AND when to use it>   # this is the retrieval key
allowed-tools: Read Grep Glob                    # space- or comma-separated; PRE-APPROVES only
disallowed-tools: Write Edit                     # the only key that actually denies
disable-model-invocation: true                   # user-invocable only (/name)
user-invocable: true
argument-hint: "[path] [--fix]"
arguments: ...
context: fork                                    # run the skill in its own subagent context
agent: <agent-name>                              # run through a specific agent
model: haiku
effort: low
background: false
paths: ["src/**"]                                # scope the skill to matching paths
compatibility: ...
when_to_use: <extra retrieval guidance>          # appended to the description in the listing
hooks: { ... }                                   # skill-scoped hooks, same shape as hooks.json
metadata: { emberdoor.vertical: dev, emberdoor.io: "input->output" }
license: Apache-2.0
---
```

**`allowed-tools` does not restrict anything.** The runtime turns it into *allow* rules
(`alwaysAllowRules`) and `disallowed-tools` into *deny* rules (`alwaysDenyRules`); every tool the
session already has stays callable while the skill runs, inline or `context: fork`. A skill that
omits `Bash` from `allowed-tools` can still run `Bash`. **`disallowed-tools` is the only skill
frontmatter key that actually denies a tool.** Never express a guardrail as an omission from
`allowed-tools` — write it out in `disallowed-tools`.

`when_to_use` (2.1.332 schema: *"Guidance for when the model should reach for this skill. Becomes
part of the tool description"*; docs: `description` plus `when_to_use` is truncated at 1,536
characters in the listing) and `hooks` (hooks active while the skill runs; `once` is honoured only
here, per docs) are valid keys. Emberdoor uses neither: `description` already carries the retrieval
key, and every Emberdoor gate lives in a plugin `hooks.json` where `validate-assets` and the
integrity manifest can see it. Which events a skill `hooks` block accepts is [UNVERIFIED].

**Never write a bare `$1` in a skill body.** `$N` is shorthand for `$ARGUMENTS[N]` and is replaced
everywhere in the body, code blocks included (docs). `awk '{print $1}'` in a skill started with two
arguments reaches Claude with the second argument where the field was; with fewer arguments the text stays
as written, so the defect hides until somebody passes one. Write `$(1)` in awk (the same field, never a
placeholder), `\$1` in prose, and `$ARGUMENTS[1]` when an argument is meant. `validate-assets` fails a
skill that holds an unescaped `$` with one digit. A `$` with two or more digits, such as a `$20` price, is
literal from 2.1.347 (changelog, not tested at run time); older versions replace it.

`SKILL.md` body **must stay under 500 lines**. Anything longer goes in
`references/*.md`, `scripts/`, `templates/` and is loaded only on demand (progressive disclosure).

#### 1.5 Hooks (`hooks/hooks.json`)

35 events are available in Claude Code 2.1.352 (hooks reference and `claude plugin validate`, both
2026-12-17). 2.1.250 had 31; `PreSkillShellCommand`, `PreModelSwitch` and `PostModelSwitch` made 34 in
2.1.332, and `Interrupt` (docs: 2.1.335 or later) is the 35th. The full set: `SessionStart`, `Setup`, `UserPromptSubmit`,
`UserPromptExpansion`, `PreSkillShellCommand`, `PreToolUse`, `PermissionRequest`,
`PermissionDenied`, `PostToolUse`, `PostToolUseFailure`, `PostToolBatch`, `Notification`,
`MessageDisplay`, `SubagentStart`, `SubagentStop`, `TaskCreated`, `TaskCompleted`, `Stop`,
`StopFailure`, `Interrupt`, `TeammateIdle`, `InstructionsLoaded`, `ConfigChange`, `CwdChanged`,
`DirectoryAdded`, `FileChanged`, `WorktreeCreate`, `WorktreeRemove`, `PreCompact`,
`PostCompact`, `PreModelSwitch`, `PostModelSwitch`, `Elicitation`, `ElicitationResult`,
`SessionEnd` — the same list `scripts/lib/hook-events.mjs` gives `validate-assets`. The ones that matter here:

| Event | Blocking | Matcher target |
|---|---|---|
| `SessionStart` | no | `startup`,`resume`,`clear`,`compact`,`fork` |
| `UserPromptSubmit` | yes | — |
| `PreSkillShellCommand` | yes — deny only | tool that runs the command: `Bash`, `PowerShell` |
| `PreToolUse` | yes | tool name |
| `PreModelSwitch` | yes | canonical name of the target model |
| `PostModelSwitch` | no | canonical name of the target model |
| `PostToolUse` | cannot undo the call; `decision: "block"` feeds the reason back | tool name |
| `PostToolUseFailure` | as `PostToolUse` | tool name |
| `PostToolBatch` | yes | — |
| `PermissionRequest` | via decision | tool name |
| `SubagentStart` / `SubagentStop` | start: no; stop: yes | agent type |
| `Stop` | yes | — |
| `Interrupt` | no — output and exit code are ignored, `terminalSequence` aside | who stopped the turn: `user`,`session`,`system` |
| `PreCompact` / `PostCompact` | pre: yes | `manual`,`auto` |
| `TaskCreated` / `TaskCompleted` | yes | — |
| `InstructionsLoaded` | no | load reason |
| `FileChanged` | no | literal filenames |
| `WorktreeCreate` | provider — see §8 | — |
| `SessionEnd` | no | end reason |

**`PreToolUse` does not see skill-injected commands.** A shell command a skill or command runs
while it loads (`` !`cmd` `` or a ```` ```! ```` block in its Markdown) fires
`PreSkillShellCommand`, never `PreToolUse` — so a `Bash` gate registered only on `PreToolUse` is
bypassed by any installed skill that injects the command. Register every `Bash` gate on both
events; `plugins/emberdoor-core/test/skill-shell-command.test.mjs` fails when a `PreToolUse`/`Bash`
script is missing from `PreSkillShellCommand`/`Bash`. Every `Bash` gate also needs its `PowerShell`
twin on the same event (the `PowerShell` tool on Windows otherwise runs the command ungated; tool
name and `tool_input.command` read from the 2.1.332 binary on 2026-11-30); the same test fails
when one is missing, in any plugin. What the docs (2026-11-29) state about the
event, and this file has not independently traced in the binary beyond its presence: the
response uses the `PreToolUse` format; a script shared by both events leaves `hookEventName` as
`"PreToolUse"`; `deny` (or exit 2, or top-level `decision: "block"`) blocks the command and the
skill loads without its output; **`ask`, `defer` and any `updatedInput` are treated as `deny`** —
the hook can block, never approve or change; `prompt` and `agent` hook types cannot run on it,
and Claude Code then **blocks every command such a hook matches**.
Hence `enforcement: "warn"` cannot soften a rule on this event, and `guard-bash` emits an explicit
`deny` saying so. A runtime older than 2.1.332 runs injected commands with no hook. Two sources describe
that older behaviour, and they cover different files: traced in the 2.1.330 binary, the **plugin**
`hooks.json` loader drops the unknown `PreSkillShellCommand` key with a warn-level note
(*"unknown hook event; entry ignored"*) and loads the remaining events, so registering it in a plugin
costs nothing there and gates nothing; the 2.1.332 changelog says that on 2.1.331 and older a
**settings file** naming the event opens a dialog at start (not traced here). Emberdoor registers it
only in plugin `hooks.json`, never in a settings file. Versions before 2.1.330 were not traced.

Entry shape (**always exec form**):

```json
{
  "hooks": {
    "PreToolUse": [{
      "matcher": "Bash",
      "hooks": [{
        "type": "command",
        "if": "Bash(git push *)",
        "statusMessage": "Emberdoor: checking push safety",
        "timeout": 20,
        "command": "node",
        "args": ["${CLAUDE_PLUGIN_ROOT}/hooks/guard-bash.mjs"]
      }]
    }]
  }
}
```

Hook output contract (stdout JSON). **There are two channels, and picking the wrong one is a
silent no-op** — the runtime discards output it cannot interpret and the gate simply never fires.

**Channel A — `hookSpecificOutput`.** The event name in the payload must match the event that
fired — with one documented exception: `PreSkillShellCommand` accepts `"PreToolUse"`, so one
script can serve both — and the fields available differ per event:

```json
{ "hookSpecificOutput": {
    "hookEventName": "PreToolUse",
    "permissionDecision": "allow|deny|ask|defer",
    "permissionDecisionReason": "...",
    "additionalContext": "...",
    "updatedInput": { }
} }
```

`permissionDecision` is exactly `allow|deny|ask|defer` — nothing else. A value outside that set
(`escalate`, `warn`, `block`, …) is rejected by the schema and the call proceeds **ungated**: it
fails open. `updatedInput` is applied on `PreToolUse` only (on `PreSkillShellCommand` it blocks
the command). `defer` is print-mode and solo-only — in an
interactive session the runtime logs *"returned permissionDecision=defer in interactive mode;
ignoring (defer is print-mode only)"* and it is also ignored when other tool calls share the batch
— so a gate that must hold in an interactive session uses `deny` or `ask`.
**`ask` in headless mode** (measured on Claude Code 2.1.337, 2026-12-05, fact-0021): in `claude -p`,
both the `default` and the `dontAsk` permission modes turn a `PreToolUse` hook's `ask` into a
denial; the model receives `permissionDecisionReason` in the tool result and the call is listed under
`permission_denials`. `bypassPermissions` was **not measured** — do not document it as working. A
gate that answers `ask` must therefore write a reason that also reads correctly as a denial and says
how to proceed (`connector-gate.mjs` does). **Matchers are regular expressions** (same spike,
fact-0020): a `PreToolUse` entry with matcher `^Rea.*` fired on `Read`, which is what the M17
`mcp__.*` entry relies on. Only a bare expression was measured, so keep a regex matcher out of an
`a|b` alternation until that is measured too.
`permissionDecision` exists on `PreToolUse` alone, plus `PreSkillShellCommand`, which reads the
`PreToolUse` format but honours only `deny` (`ask` and `defer` there are treated as `deny`; see
the note above the entry shape). On `Stop`, `SubagentStop`, `PostToolUse`,
`PostToolBatch`, `UserPromptSubmit` and `PostToolUseFailure` this channel carries
`additionalContext` — advisory text handed to the model, after which the turn continues — and on
those events `additionalContext` cannot stop anything. On `PostToolUse` the same channel also
accepts `updatedToolOutput` (2.1.332 schema: *"Replaces the tool output before it is sent to the
model"*; `updatedMCPToolOutput` is the MCP-only legacy form). The binary drops a rewrite for tools
whose output hooks may not replace, or one that does not match the tool's output shape, with a
warning. Emberdoor's `PostToolUse` hooks do not rewrite output.

**Channel B — top-level `decision`.** This is the only way to *block*, and the only channel that
stops a `Stop` or `SubagentStop` turn:

```json
{ "decision": "block", "reason": "why, and what to do about it", "continue": true }
```

On `PostToolUse` and `PostToolUseFailure`, `decision: "block"` (or exit 2) is read too —
re-verified in the 2.1.332 binary, which emits it as a `hook_blocking_error` message to the model —
but the tool **has already run**: the block cannot undo the effect, it only tells the model why the
result is unacceptable. A gate that must prevent an effect belongs on `PreToolUse`. Top-level
`decision` on `PreToolUse` is deprecated (docs: `approve`/`block` map to `allow`/`deny`);
Emberdoor uses `hookSpecificOutput` there.

`lib/emberdoor.mjs` encodes the split as `BLOCK_VIA_DECISION = new Set(['Stop','SubagentStop'])`.
Sending a `Stop` gate a `permissionDecision` produces output nothing interprets. Exiting with
status **2** blocks too, using stderr as the reason; `continue: false` ends the turn outright.

Exit 0 with no stdout = no opinion.

**Deny on `PreToolUse` and `PreSkillShellCommand` is exit 2, reason on stderr, nothing on stdout**
(since 2026-12-05; `lib/emberdoor.mjs` `decide()`). Hooks reference, read 2026-12-05: "A hook that
blocks by exiting 2 routes the same way as `"deny"`: Claude sees the stderr message as the denial
reason" ("PreToolUse decision control"), and on `PreToolUse` an exit-2 call "stays blocked" whatever
stdout says ("Exit code 2"). It is also the one deny channel Codex, Gemini CLI, Qwen Code, Copilot
and Devin document, where the JSON `permissionDecision` is not understood everywhere. JSON is not
sent beside it: Gemini parses stdout only on exit 0 and Qwen ignores it on exit 2. `ask` has no
exit-code form and stays Channel A with exit 0. `Stop` and `SubagentStop` stay on Channel B.

**Gates fail closed on unreadable input.** A `PreToolUse` gate reads its payload with
`readGateInput()`, never `readHookInput()` (which turns anything unreadable into `{}`, the right
default for a hook that must never block). Empty stdin, invalid JSON, a non-object, or a payload
without the field the gate reads (`tool_input.command` for a shell gate, a file path for a write
gate, `tool_name` for the connector gate) is denied through `failClosed()`, with a reason that says
the hook input was unreadable and names at most twelve top-level field names, never a value. The
off-switches run first: before `emberdoor init`, under `enforcement: "off"` and under the gate's own
flag the gate stays silent. `enforcement: "warn"` does not soften this deny (it softens the Bash
rules, fact-0009; an `ask` would also need the JSON channel a foreign payload's harness may not
read). Non-gate hooks stay fail-safe.
`UserPromptSubmit` timeout is 30 s. `SessionEnd` hooks share a budget that is **1.5 s by default**:
`Math.max(1500, Math.min(largestTimeoutMs, 60000))`, overridden by
`CLAUDE_CODE_SESSIONEND_HOOKS_TIMEOUT_MS` (re-traced in the 2.1.332 binary on 2026-11-30: when a
managed-policy `SessionEnd` hook exists, the managed value of that variable is used, and a
different user value can only raise it, capped at one hour). Only `SessionEnd` entries from
settings files and the main-thread agent feed `largestTimeoutMs`; plugin hooks are registered
elsewhere and are not in that list, so a **plugin**-declared `timeout` — Emberdoor's entry sets
`"timeout": 5` — never enters the shared budget, which stays at 1.5 s. The documentation now says the same
(hooks reference and environment-variable reference, read 2026-12-17: timeouts on plugin-provided hooks do
not raise the budget); on 2026-11-30 it did not make that distinction. Keep `SessionEnd` hooks trivial: the budget is shared across every `SessionEnd` hook in the
session, not per hook.

Hook types and failure handling (2.1.332 schema). `command` is the only type Emberdoor ships
(exec form, rule 6). Also valid: `http` (`url`, `headers`, `allowedEnvVars` — POSTs the hook
input), `mcp_tool` (`server`, `tool`, `input` — calls a tool on an already-configured MCP
server; docs: 2.1.328+), `prompt` and `agent`. Emberdoor uses none of them: an `http` hook sends
session data off the machine, and an `mcp_tool` hook depends on a server the user may not have.
`onFailure: "block"` (docs: 2.1.295+) makes a crash or timeout behave like exit 2; the binary
ignores it, with a warning, on events that cannot block. **Every gate entry sets it** (since the
appsec review of 0873b87, 2026-12-05): a gate that outlasts its timeout or crashes otherwise lets
the call through (hooks reference, "Timeouts" and "Block the action when a hook fails"). The outage
risk this section used to cite is handled in the gate: `failClosedOnCrash()` (and guard-claims'
`denyOnCrash()`) turns a crash into no opinion when no `.emberdoor/` governs the project or
enforcement is `off`, and into an exit-2 deny otherwise. Only gate entries carry it; context,
ledger, `Stop` and `SubagentStop` hooks do not. Behaviour on Claude Code older than 2.1.295 is
[UNVERIFIED]. Gates must also stay linear in their input: guard-bash caps a command at 100,000
characters (longer is denied unread) and `test/gate-review.test.mjs` times each rule family.

Gates resolve their **policy** with `gatePolicy()`, not `projectRoot()`: every `.emberdoor/` up to the
outermost repository governs, so a nested `.git` cannot switch a gate off. **Merging never weakens a
gate** (re-review of c50b36c, 2026-12-05): strictest `enforcement` and `scale`; union of
`protectedPaths` (matched against every governing root) and of `outward`/`irreversible` tool
classes; a `read`/`local` class, an override (`policyOverride()`) or an approval only when every
level has it; a gate's own switch off only when all turn it off. A gate that reads any other
setting must add its merge rule to `gatePolicy()`, never read the nearest config alone. Hook state
(the read ledger) stays under `projectRoot()`. The unreadable-input reason never tells the model how
to switch a gate off; `.emberdoor/config.json`, `overrides.json` and `approvals.json` are always asked
on Write/Edit, and guard-bash rule `emberdoor-config-write` resolves shell write targets (following
`cd`) with `lib/switchboard-write.mjs`. The price of `onFailure: "block"`: if `node` cannot start,
every gated call is blocked machine-wide; the documented recovery is disabling the plugin, and
`emberdoor doctor` checks the node runtime first. Note the 2.1.329 change it compensates for: a `PreToolUse` hook that errors no longer
refuses a Code Mode script's call.

**The running version is not given to a hook** (measured on Claude Code 2.1.339, 2026-12-08, with a
`SessionStart` and a `UserPromptSubmit` hook in `claude -p` started from an emptied environment). The
hook input has no version field, and neither the hooks reference nor the environment-variable
reference names one. The hook environment does carry `AI_AGENT=claude-code_2-1-339_harness` (the
Bash tool's has the suffix `_agent`): an **undocumented** variable, measured in a hook on that one version
only. On 2.1.352 the Bash tool's was read again, `claude-code_2-1-352_agent` (2026-12-17); the hook's was
not. `lib/runtime-version.mjs` reads it first, then `claude --version` (3 s budget, labelled "the
`claude` on PATH"), then reports could-not-measure. The version floors themselves live in
`plugins/emberdoor-core/data/runtime-support.json`, which the preflight (`lib/preflight.mjs`) and the
compatibility page read; `test/preflight.test.mjs` fails when a floor there differs from this
section. `systemMessage` on `SessionStart` is documented as "Warning message shown to the user" and
was not observed in an interactive terminal.

Payload notes (2.1.332 input schemas unless marked). Fields Emberdoor gates read are unchanged: `Stop` and
`SubagentStop` carry `last_assistant_message` (and `agent_transcript_path` and `agent_type`
on `SubagentStop`); `SessionEnd` carries `reason`; `WorktreeRemove` carries `worktree_path`;
`PreCompact` carries `trigger` and `custom_instructions`. New since 2.1.250: `Stop` and
`SubagentStop` add `background_tasks` (in-flight background work) and `session_crons` (docs: scheduled
wakeups; on `SubagentStop` both describe the parent session); `PreModelSwitch` and
`PostModelSwitch` carry a switch source (`command`, `picker`, `sdk`, plus `auto` and
`resume` on `PostModelSwitch`); `PostToolUse` hook output also accepts `classifierContext` for the
auto-mode classifier. Docs (not traced): `additionalContext` is capped at 10,000 characters per
field; a `Bash` matcher on `PreToolUse` also fires for `Monitor`, but its `allow` and
`updatedInput` apply only when `Monitor` is named in the matcher. Changelog, not traced: tool, permission
and `Stop` hooks receive `model` and `context_window.context_window_size` (2.1.345), and `UserPromptSubmit`
receives `attachments` (2.1.348). Whether `prompt_id` stays the same when a `Stop` hook makes Claude
continue is not documented: [UNVERIFIED].

**Changes after 2.1.352 (changelog and docs, read 2026-12-24, not tested).**

- A subagent that reports through `SubagentHandback` can be blocked by a `SubagentStop` hook (2.1.353).
  What `last_assistant_message` holds for it is stated two ways: the 2.1.353 changelog says the report,
  the hooks reference says the closing text only, with the report in `tool_input.message` of a
  `PreToolUse` or `PostToolUse` hook on `SubagentHandback`. Observed on 2.1.358 (2026-12-24, one real
  session, three reports): the hook received the report, not the closing text, and its `deny` stopped the
  delivery of one report until the agent sent a shorter one. The changelog matches. A gate must still not
  take an empty value as a short or clean report. In the same session `SubagentStop` also fired, with an
  empty `agent_type`, for the summary written at each of two context compactions.
- 2.1.354 reverted letting `SubagentStop` block structured output or read it in `last_assistant_message`;
  the changelog points to `PreToolUse` on `StructuredOutput`.
- An `mcp_tool` hook can block the guarded action when its server connection or session is lost (2.1.353);
  from 2.1.354 it retries first, so it can run twice, and `onFailure` decides. Emberdoor ships none.
- `disableAllHooks` in user settings now wins over a project's `.claude/settings.json`, not over
  `settings.local.json` (changelog 2.1.353). The hooks reference still says a project `false` overrides a
  user `true`: [UNVERIFIED].

**A `Bash` result without an error is not proof that the command finished.** A command can move to the
background: because it was started there, at its timeout, when the user or a message moves it. The result
Claude then gets is not an error. For a command moved to deliver a message, and for one with a long `sleep`,
a `PostToolUse` hook sees an empty or nearly empty success (changelog 2.1.349 and 2.1.352; the payload was
not captured). In transcripts written by 2.1.332 to 2.1.345 every such result has `is_error: false`, and
the entry's `toolUseResult.backgroundTaskId` is the field that tells it from a finished one; the notice in
the text has several wordings and can follow partial output. A hook that reads a command as done must check
that field, treat an empty result from a command that always prints as unknown, and say "could not measure"
rather than "passed". `stop-verify.mjs` and emberdoor-business's `action-ledger.mjs` do not do this yet
(reproduced 2026-12-17 with hand-written payloads).

#### 1.6 Workflows (`workflows/<name>.js`)

Plain JavaScript, top-level `await`, must start with a pure-literal `meta`:

```js
export const meta = {
  name: 'emberdoor-feature-delivery',
  description: 'Wave-based delivery: analysis -> implementation -> convergence',
  phases: [{ title: 'Analysis' }, { title: 'Implementation' }, { title: 'Convergence' }],
}
```

Available: `agent(prompt, opts)`, `parallel(thunks)`, `pipeline(items, ...stages)`, `phase(title)`,
`log(msg)`, `args`, `budget`, `workflow(nameOrRef, args)`.
`Date.now()`, `new Date()` and `Math.random()` **throw** — pass timestamps via `args`.
Prefer `pipeline()` over `parallel()`: use a barrier only when a stage genuinely needs every
prior result at once.

The Workflow tool's authoring reference states that the body runs in an async context, and its
examples use a top-level `return`. `node --check` reads the
file as a module and reports `Illegal return statement`; that is not a defect. `validate-assets.mjs`
compiles each workflow the way it runs (`scripts/lib/workflow-syntax.mjs`), without executing it.

#### 1.7 Tests for executable assets (`plugins/<plugin>/test/*.test.mjs`)

Every hook that ships to a user has a test. A hook is the one asset class that runs without
anybody asking it to, on someone else's machine, with the power to block their work — and it
is the class whose failures are silent, because Claude Code treats a hook error as
non-blocking and lets the tool call through. An untested gate and an absent gate are
indistinguishable until the day the gate was supposed to matter.

Tests live under `plugins/<plugin>/test/`, use `node:test` only, and are run — locally, in CI
and in the release runbook — by exactly one command:

```bash
node --test 'plugins/*/test/*.test.mjs'
```

That glob is deliberately plugin-agnostic. It previously named `emberdoor-core`, and the effect
was that `emberdoor-growth/hooks/guard-claims.mjs` — 470 lines, a live `PreToolUse` gate, shipped
in 0.1.0 — was invisible to every local check, to CI and to the publish runbook's own gate. No
regression in it could ever have been caught. Never narrow this glob to a single plugin again;
if a new plugin needs a different runner, widen the command rather than adding a second one
that someone will forget to run.

Requirements for a hook test:

- **Spawn the hook as a real process** and assert on the raw JSON on stdout. Importing the
  module and asserting on a return value tests a different program from the one that ships;
  the wire format *is* the contract (§1.5), and only a subprocess exercises it.
- **Assert the exit code and the channel.** Emberdoor hooks answer through stdout with exit 0 and
  an empty stderr, except a `PreToolUse`/`PreSkillShellCommand` deny: exit 2, empty stdout, the
  reason on stderr (§1.5). `test/hook-wire.mjs` reads both channels and asserts which one was used.
- **Cover the opt-in arms, not just the firing one.** Every gate is silent before
  `emberdoor init`, under `enforcement: "off"`, under its own flag, and under an unexpired
  override — and must still fire under an *expired* one. Those arms are where a gate silently
  dies, and they are the arms nobody writes a test for.
- **Cover the failure-open paths**: unparseable stdin, an unexpected shape, a missing field.
  A hook that crashes on a payload is worse than no hook. A gate must DENY each of them once
  initialised and on (`test/gate-fail-closed.test.mjs`); any other hook must stay silent.
- Where a hook's header states a behaviour contract, each numbered item is a test, named for
  the item it pins. A contract nothing checks is documentation, not a contract.
- **No raw control bytes in a source file.** A fixture that needs one writes the escape
  (`'\x00'`), never the byte itself. Node builds the identical string either way, but a raw
  NUL makes GNU `grep` skip the file in silence, and — if it lands in the first 8000 bytes,
  where git decides text from binary — makes `git grep -nIE` skip it too, which is the whole
  of the credential scan in CI. `validate-assets.mjs` rejects this.

#### 1.8 Runtime features Emberdoor deliberately does not use

| Feature | State, checked on 2.1.352 unless dated | Why Emberdoor does not use it |
|---|---|---|
| Fast mode (`/fast`, `fastMode` setting) | a session setting, not frontmatter. Docs (2026-11-30): Opus 4.8 fast mode was deprecated 2026-10-30 and removed 2026-11-30; Opus 4.7 fast mode was removed 2026-07-24 | an asset cannot request it, and a user setting must not be assumed by a gate or a cost estimate |
| `claude plugin eval` | present (docs: 2.1.269+). Runs a plugin's `evals/` cases three times each by default, with and without the plugin. Every run is a paid model call on the caller's account, and a CI job needs credentials in its environment, such as `ANTHROPIC_API_KEY` (plugin-evals page, read 2026-12-17) | not adopted yet: ROADMAP M84 decides it. No eval was run here |
| `claude plugin validate --strict` | present; treats warnings as errors | run as a release gate; it passes on every plugin and the marketplace (2026-12-17) |
| `claude plugin validate --profile directory` | present; adds checks for Anthropic's plugin directory | not a gate yet: every plugin gets one warning, a missing `.claude-plugin/icon.png` (square, 512 to 2048 px, under 2 MB). The directory itself runs more checks than this command |

#### 1.9 What a checking script prints, and how it ends

**Text of others.** A name, a title, a cell, a path or an argument can hold a line break or an escape code, and
then prints a line that reads like the result of the check. Print it only through `visibleLine` of
`plugins/emberdoor-core/lib/printable.mjs` (one line, hidden characters written out, length limited) and JSON
through its `printJson`. A plugin that lacks the file copies it; `scripts/sync-shared.mjs --check` holds the copies
equal. The test uses a line break and an escape code.

**Exit codes of a check.**

| Code | When |
|---|---|
| 0 | everything was measured and nothing was found |
| 1 | at least one finding, also when something else was not measured: the output then says what was not |
| 2 | nothing was found, and something was not measured |

What only follows from a source nobody could read is no finding: a signature that may be in a damaged file, a rule on a
register nobody filled in. Print it, and answer 2.

A usage error is 2: nothing was measured. Changing a published code is a visible change: it needs a line in the
changelog.

---

### 2. Model and effort routing (token economy)

Declare `model:` and `effort:` on **every** agent. Deviating requires a one-line justification
in the agent body: a line that names the declared values in backticks, joined by a slash, and cites
this section, for example `` `model: sonnet` / `effort: medium` per AUTHORING.md §2: <reason> ``.
A stale line (other values than the declared ones) does not count.

| Work | model | effort |
|---|---|---|
| Extraction, classification, formatting, index generation, lint triage | `haiku` | `low` |
| Implementation, review, test authoring, refactoring, docs | `sonnet` | `medium` |
| Architecture, threat modelling, legal analysis, economic modelling, final synthesis | `opus` | `high` |
| Adversarial verification of a high-stakes finding | `opus` | `xhigh` |

The table names **aliases**, not versions. What each alias resolves to, from which Claude Code
version, on which provider, and which effort levels each model accepts is read from
`plugins/emberdoor-core/data/models.json` (sources and `checkedOn` on every entry), never asserted here.
`plugins/emberdoor-core/data/agent-classes.json` maps each agent to one row above, and
`emberdoor models audit` compares the declaration with it (exit 0 clean, 1 findings, 2 could-not-measure).

Rules beyond the table (a maintainer decision, 2026-11-30, correctable):

- **`fable`.** Assigned to **no** agent by default. Declare it only per agent, with the one-line
  justification, or through a project override. Reasons, from the registry's sources: it is
  positioned for the hardest, long-horizon work and sits highest in the cost order (S5, S27); it
  requires 30-day data retention and is unavailable under zero data retention (S6); it returns a 400
  for forced tool use (S6). The audit fails an unjustified `fable`. What the alias runs on depends on the
  provider (fact-0241). Which work class it serves best is **not settled**: no measurement was made.
- **`inherit`.** The agent takes its caller's model, so its class cannot be checked. Never for the
  adversarial-verification class: the caller's model is not under the agent's control. What it gives
  when a workflow script starts the agent is **not settled** (fact-0243), so elsewhere declare it only
  with a justification.
- **Pinned full ids (`claude-…`).** Allowed only when the id has an entry in `models.json`. The audit
  fails a pinned id whose retirement date has passed and reports a deprecated one; the validator
  warns on both and on an id with no entry. Prefer an alias: an alias follows the provider's
  current model, a pin does not. A pin is a default, not a guarantee: a caller's `model` parameter and
  `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` both win over it (fact-0242).
- **Effort per model.** Use only a level the resolved model accepts (registry `effort`). `haiku`
  resolves to Haiku 5.5 on the Anthropic API but to Haiku 4.5 on every other provider (the registry lists
  them), where effort has no effect, so `effort: low` on a `haiku` agent saves tokens only on the
  first. `max` is valid in agent frontmatter and `--effort`; the `effortLevel` **setting** does not
  accept it.
- **Precedence for a subagent's model** (first that applies): the per-invocation `model` parameter
  of the Agent tool (alias only); the agent's own `model:`; `CLAUDE_CODE_SUBAGENT_MODEL`; the
  caller's model. So `CLAUDE_CODE_SUBAGENT_MODEL` does **not** override an agent that declares
  `model:`; only `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (Claude Code 2.1.257 and later) does, and it
  makes every per-agent declaration moot. `model: inherit` and nested subagents follow their parent.
- **Gated classes.** Changing `model:` or `effort:` on an adversarial-verification or `opus`
  synthesis agent needs an `llm-evaluator` eval first (ROADMAP M68). The run is recorded in
  `plugins/emberdoor-core/data/model-change-evals.json`; `emberdoor models audit --diff <base>` exits 1
  on a gated change with no recorded run (agent, change, run id, dataset version). A planning row is
  proposed in `docs/proposals/m68-planning-row.md` and is **not** adopted.

**Context firewall (mandatory).** Any agent that reads a lot (research, audit, sweep) MUST:
1. write its full output to `.emberdoor/blackboard/<wave>/<agent>.json`, and
2. return to its caller **only** the artifact path plus a summary of **≤ 300 tokens**.

Returning raw file dumps to the parent context is a defect.

---

### 3. Memory model

Four tiers. Never invent a fifth.

| Tier | Path | Lifetime | Git |
|---|---|---|---|
| T0 scratch | `.emberdoor/scratch/<session>/` | session | ignored |
| T1 facts | `.emberdoor/memory/facts/<id>.md` | project | tracked |
| T2 runbooks | `.emberdoor/runbooks/<slug>.md` | project | tracked |
| T3 decisions | `docs/adr/NNNN-<slug>.md` | forever | tracked |

Fact frontmatter (`fact.v1`):

```yaml
---
id: fact-0001
type: decision | constraint | convention | domain | risk | metric | glossary
scope: project | module:<name> | vertical:<name>
title: <=80 chars, states the fact itself, not the topic
tags: [a, b]
confidence: high | medium | low
source: adr-0007 | conversation | code | external:<url>
created: YYYY-MM-DD
expires: YYYY-MM-DD | null
supersedes: fact-0000 | null
---
```

Body: ≤ 120 words. Facts of type `decision` and `risk` must include `**Why:**` and
`**How to apply:**` lines. Link related facts with `[[fact-id]]`.

`.emberdoor/memory/INDEX.md` is generated by `emberdoor memory index` (`plugins/emberdoor-core/bin/emberdoor.mjs`); it is the **only**
memory file loaded into context by default and is hard-capped at **4000 tokens**.
Everything else is retrieved on demand through the `emberdoor` MCP server.

**Never** write memory by hand from an agent — call the MCP tool `memory_write`, which
deduplicates, assigns ids and maintains `supersedes` chains.

---

### 4. I/O contracts

Every agent declares, verbatim, in its body:

```
## Input contract
`<schema-id>` — <what it needs>

## Output contract
`<schema-id>` — written to `.emberdoor/blackboard/<wave>/<agent>.json`
```

Schemas live in `plugins/emberdoor-core/schemas/*.schema.json` (JSON Schema 2020-12) and are
versioned by filename: `finding.v1`, `adr.v1`, `plan.v1`, `requirement.v1`, `risk.v1`,
`estimate.v1`, `compliance-check.v1`, `review.v1`, `handoff.v1`, `handoff.v2`, `fact.v1`, `tracker-item.v1`,
`check-result.v1`, `pack.v2`, `pack.v3`, `pack.v4`, `pack.v6`, `strike.v1`, `design.v1`, `plan.v2`, `debug.v1`, `review.v2`, `tenant.v1`, `environment.v1`, `signal.v1`, `change-impact.v1`, `test-authorization.v1`, `tenant.v2`,
and, incubating, `handoff.v3`, `approval.v1`, `task-rules.v1`, `delivery-step.v1`, `task-team.v1`, `task-proofs.v1`. `check-result.v1` is written by the kernel check runner (`lib/checks.mjs`), not
by an agent. `pack.v2` is a pack file a plugin ships in `packs/`, read by the kernel loader (`lib/packs.mjs`).
`pack.v6` is the same for a stack pack, which has no legal text: its rules are in
`plugins/emberdoor-dev/packs/STACK-PACK.md`. It is experimental: it can change in place until it is
frozen. `pack.v3` is its older form, frozen and still read. `pack.v4` is `pack.v2` whose controls may carry the day and the
official text they were read against (`plugins/emberdoor-legal/packs/PACK-FORMAT.v4.md`).
`strike.v1` is the trace of the opt-in "Scan wide, strike narrow" pilot (M13); it is written under the agent name
`<agent>.strike`, and its cross-field rules live in `lib/strike.mjs`.
`tenant.v1` and `environment.v1` describe a delivery file, `.emberdoor/delivery.json`, that a person writes and
`emberdoor-delivery` reads; no agent emits them. A field they do not have goes in `extra`,
which nothing reads, until a `v2` has it. `tenant.v2` is `tenant.v1` with the two lists
of what people say, `reconciliations` and `confirmations`; `tenant.v1` stays valid. `delivery-step.v1` is one step
of the record that `emberdoor delivery reconcile` writes. Both are incubating: they may change until the first
release that ships them.
`test-authorization.v1` is the written permission for an active security test. No agent emits it: the kernel makes it from a row of the
register `test-authorisations`, and a row that does not satisfy it covers nothing.
`signal.v1` is a question for the owner of another domain, never a ruling: at most 3 for one agent in one
wave, written as a list under `<agent>.signals`; the orchestrator adds the `disposition` (`lib/signals.mjs`).
`change-impact.v1` lists the files each department must change because of one deliberate change; `emberdoor impact
check` reads it with git.
`handoff.v2` supersedes `handoff.v1` (addressee, `awaiting-reply`); new work uses v2 and `v1` stays
valid until nothing references it.
An incubating contract says so at the start of its `description`. `handoff.v3` is v2 with an optional `task`, `run` and `round`. `approval.v1`,
`task-rules.v1` and `task-team.v1` belong to the tasks of the desktop app: a person writes them and no agent emits them. `task-proofs.v1` says
where the proofs of each condition are; the skill `develop-task` writes it, and it has no field for a result. All five can change until the first
release of the app that has the task pages; `docs/requirements/app-tasks-interfaces.md` is changed first.

Breaking a schema means adding `*.v2`, never editing `*.v1`.

There are two validation paths, and only one of them is a gate:

- **Blocking** — the MCP tool `mcp__plugin_emberdoor-core_emberdoor__blackboard_write` validates the
  artifact against its schema *before* writing anything, so an invalid artifact never reaches the
  blackboard. This is the path an agent should use.
- **Non-blocking** — the `PostToolUse` hook `validate-contract.mjs` catches a blackboard file
  written with `Write`/`Edit` instead. `PostToolUse` runs *after* the tool, so the invalid file is
  already on disk; the hook returns the violations as `additionalContext` for the agent to correct.
  It corrects, it does not prevent. `emberdoor doctor` sweeps for artifacts that slipped through.

---

### 5. Quality bar for an Emberdoor asset

An asset ships only if all of these hold:

- [ ] It names **concrete** artifacts: real file paths, real commands, real config keys.
- [ ] It states **when not to use it** and what it deliberately does not cover.
- [ ] It defines **measurable** exit criteria (thresholds, counts, gates) — not "make it good".
- [ ] It declares `model:`/`effort:` and respects §2 routing.
- [ ] It declares input/output contracts (agents) or progressive disclosure (skills).
- [ ] It degrades gracefully when an optional capability (an MCP server, a CLI like `gh`) is
      absent — detect, announce, continue. It never depends on another plugin being installed.
- [ ] Body ≤ 500 lines; longer material moved to `references/`.
- [ ] It cites the standard it enforces where one exists (WCAG 2.2 SC number, OWASP ASVS
      control id, ISO clause, GDPR article, RFC number).

---

### 6. Naming

- Plugins: `emberdoor-<vertical>`
- Agents: `<domain>-<role>` — `angular-engineer`, `privacy-engineer`, `cost-engineer`
- Skills: `<verb>-<object>` or `<domain>-<artifact>` — `design-api-contract`, `write-adr`
- Commands/user-invocable skills: exposed as `/emberdoor-<vertical>:<name>`
- Blackboard files: `.emberdoor/blackboard/<wave>/<agent>.json`
- Schemas: `<noun>.v<major>.schema.json`

### 7. Engineering disciplines Emberdoor owns

Emberdoor owns six disciplines. An asset states the discipline it applies in its own words and does
not delegate it to a plugin. No skill id is named until the Emberdoor skill that owns the discipline
ships (milestone M93); until then the asset states the rule inline.

| Discipline | The rule Emberdoor enforces |
|---|---|
| Test-first | No production line is written before a test that fails for the right reason; then red, green, refactor. |
| Debugging | Reproduce, isolate one variable, measure and find the root cause before fixing; stop after a failed fix and re-think. |
| Design | Elicit intent, list at least two options and obtain approval before building. |
| Planning | Turn an approved design into ordered, verifiable steps with an acceptance check each. |
| Review | Request review with the evidence attached; verify each piece of feedback against the code before acting on it. |
| Completion | Run the verification commands, read the output and paste the evidence before writing "done". |

Pattern to use inside an asset:

```
Apply Emberdoor's test-first discipline: write the failing test first, watch it fail for the
right reason, then write the minimal code that makes it pass.
```

### 8. Worktrees and parallelism

- Agents that write files while other agents also write files MUST declare `isolation: worktree`.
- **A worktree is a new branch, and by default it is not branched from where you are.** The
  `worktree.baseRef` setting governs the base ref and defaults to `fresh`, which branches from
  `origin/<default-branch>`. A worktree-isolated agent therefore cannot see the feature branch you
  are on, the commits you have not pushed, or the uncommitted files the session just produced —
  it gets a clean checkout of the remote default branch. Set
  `"worktree": { "baseRef": "head" }` in `.claude/settings.json` when a fan-out must build on the
  session's current state, and commit before fanning out either way. The setting applies to
  `claude --worktree`, `EnterWorktree` and agent `isolation` alike.
- Worktrees land in `.claude/worktrees/<name>/`; gitignored files needed inside them are listed
  in `.worktreeinclude` at the repo root. The runtime copies those paths **file by file and skips
  symlinks**, so a directory containing any arrives incomplete — list real files, and verify.
- To drive a worktree by hand rather than through an agent: `EnterWorktree` creates or switches
  into one (`name` to create, `path` to enter an existing one), `ExitWorktree` leaves it with
  `action: "keep" | "remove"` — and refuses to remove a worktree with uncommitted files or
  unmerged commits unless `discard_changes: true`. `claude --worktree` does the same for a headless
  run. `EnterWorktree` is deliberately inert unless a human or `CLAUDE.md` says "worktree";
  agent `isolation: worktree` does not go through it and needs no such authorisation.
- **`WorktreeCreate` is a provider, not a preparation step, and Emberdoor registers no hook on it.**
  When a `WorktreeCreate` hook *is* configured it replaces git worktree creation: it must create
  the directory and print its absolute path on stdout (a command hook) or return
  `hookSpecificOutput.worktreePath` (http/callback). Succeeding without emitting a path is a hard
  failure — *"WorktreeCreate hook failed: hook succeeded but returned no worktree path"* — so the
  tempting "warn on stderr and exit 0" shape breaks every worktree creation in the repository.
  Its input is `{ hook_event_name, name }` — a name, not a path (`worktree_path` belongs to
  `WorktreeRemove`).
  Environment preparation is the runtime's job, through `.worktreeinclude` and
  `worktree.symlinkDirectories`, not this hook's.
- **Nothing links Emberdoor state into a worktree automatically.**
  Committed `.emberdoor/` content arrives through git; `.emberdoor/blackboard/` is
  gitignored and therefore **per-worktree**, so an artifact written inside a worktree is invisible
  to the main checkout. An agent isolated in a worktree returns its artifact path relative to the
  main checkout, or hands the content back in its return value.
- `${CLAUDE_PROJECT_DIR}` does not follow a worktree; resolve the project root from the `cwd` field
  on hook stdin, as every Emberdoor hook does.
- Read-only agents (audit, research, review) must **not** use worktrees — it is pure overhead.

### 9. The lateral protocol ("Scan wide, strike narrow")

An opt-in protocol (`plugins/emberdoor-core/references/lateral-strike.md`, ROADMAP §4.1). Decision
D3: it ships **off**. No measurement yet shows that it helps, so the rules below keep its text away
from every agent until a project asks for it.

- **No agent file carries protocol text.** A file under `plugins/*/agents/` must not contain the
  `emberdoor:lateral-strike` sentinels or a copy of the Card. A static copy costs tokens in every run
  even when the protocol is off. `validate-assets` and
  `node scripts/sync-lateral-card.mjs --check` fail on one.
- **One path to an agent.** `hooks/lateral-inject.mjs` (`SubagentStart`) sends the Card, the
  `## Card` section of the reference, to the agents named in
  `plugins/emberdoor-core/data/lateral-pilot.json`, and only when `.emberdoor/config.json` has
  `lateral.enabled` exactly `true`. Absent, `false`, malformed or before `emberdoor init`, it sends
  nothing. An unreadable Card also sends nothing.
- **Size limits.** The reference is at most 120 lines and the Card at most 10.
- **The exempt list.** `scripts/lateral-exempt.json` names agents that will never receive the
  Card, each with a non-empty `reason`. An entry must name a real agent outside the pilot set;
  a zombie, duplicate or blank-reason entry always fails. The list binds the rest of the roster
  only when `lateral-pilot.json` sets `enforceAllAgents: true`: then every agent must be in the
  pilot set or exempt. It ships `false` until the M13 eval decides a wider rollout.
- **Rollback is configuration.** Set `lateral.enabled` to `false`. To clean a branch that
  reintroduced static blocks, run `node scripts/sync-lateral-card.mjs --rollback`.
- **Flipping the default is its own milestone (M67)**, and needs the M13 decision rule to pass on
  data from opted-in real projects. Do not change the default in passing.
- **Changing the protocol** follows the `change-lateral-protocol` runbook.
