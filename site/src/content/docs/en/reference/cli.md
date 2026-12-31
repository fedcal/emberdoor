---
title: CLI
description: Every emberdoor subcommand, its flags and arguments, and the exact shape of what it prints.
sidebar:
  order: 1
last_reviewed: "2026-12-08"
---

The CLI is a Node.js script shipped as `plugins/emberdoor-core/bin/emberdoor.mjs`. It has zero runtime
dependencies and every subcommand is safe to re-run.

:::caution[There is no bare emberdoor command]
Claude Code prepends a plugin's `bin/` **directory** to PATH. It creates no name shims and strips
no extension, and the only file in Emberdoor's `bin/` is `emberdoor.mjs` — so what lands on PATH is
`emberdoor.mjs`, never `emberdoor`. The invocation that always works is the explicit one:

```bash
node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" doctor   # from a plugin asset
node plugins/emberdoor-core/bin/emberdoor.mjs doctor      # from a repository checkout
```

Every example on this page is written `emberdoor <command>` for readability. Substitute one of the
two forms above, or define an `emberdoor` alias in your own shell pointing at the installed
`bin/emberdoor.mjs`.
:::

## Project root resolution

Every subcommand resolves the project root the same way: it starts from `CLAUDE_PROJECT_DIR` if
set, otherwise the current working directory, and walks up until it finds a directory containing
`.emberdoor/` or `.git/`. If neither is found it falls back to the starting directory.

`emberdoor help` prints the resolved root, which is the quickest way to check you are operating on
the project you think you are.

## Commands

<!-- gen:help -->
```text
emberdoor — Emberdoor for Claude Code

  emberdoor init                  create or repair .emberdoor state in this project
  emberdoor doctor                check state, memory, runbooks, artifacts, hook integrity,
                                MCP health and coexistence (exit 0 ok, 1 failed, 2 could-not-measure)
  emberdoor memory index          rebuild the memory index
  emberdoor memory search <q>     search stored facts
  emberdoor memory candidates     list pending correction candidates (not memory)
  emberdoor memory prune          list expired, superseded and malformed facts, and the
                                facts that fall outside the index token budget
  emberdoor tokens                report what this project's memory costs per session, each figure
                                labelled estimated or measured
  emberdoor tokens --budget       what Emberdoor itself adds to a session and to a prompt, against the ceilings of
                                overheadBudget (exit 0 within, 1 over, 2 could-not-measure) [--enabled] [--json]
  emberdoor usage ingest <file>   record measured token counts from OTLP metrics or a transcript [--wave n] [--workflow n]
  emberdoor connectors credentials [path]
                                  fail on a .p8 file or a JSON private_key field
  emberdoor models audit          check every agent's declared model and effort against the model
                                registry and its work class (exit 0 clean, 1 findings, 2 could-not-measure)
                                [--agents <dir>]... [--registry <file>] [--classes <file>] [--scales <file>]
                                [--today YYYY-MM-DD] [--json]
  emberdoor records check         say where the chained records (actions, decisions, approvals, named files) no longer match [seal|anchor]
  emberdoor rules check           can the project's own rules (.emberdoor/rules.json) be applied, and does each do what
                                its examples say? exits 0, 1 or 2; an agent's writes are held to them from the first session
  emberdoor rules list            the same rules in words, and which are in force; the ones you keep for every project too
  emberdoor rules example         a valid rules file to start from, on standard output
  emberdoor rules install <pack.json> [--project]   add a pack of rules to the ones you keep for every project, or to this
                                project's; two packs that speak about the same files are refused, with both names
  emberdoor rules promote         the corrections you gave that wait, with their ids; with <id> --rule <rule.json>
                                --accepted-by "<name>" it prints one as a rule with its origin, for a person to put in the file
  emberdoor rules audit           which rules of your CLAUDE.md files a gate enforces here, which a hook could enforce and
                                none does, and which no hook can decide; exits 0, 1 or 2, no model call [--json] [<file.md> ...]
  emberdoor gates report          count blocked, escalated and overridden gate events per built-in gate id
  emberdoor bench hooks [--n 50] [--out f [--force]]  time every hook, print p50/p95/max (measured and published, no budget)
  emberdoor bench compare <a> <b>   exit 1 when a hook's p95 grew past the threshold (local tool, not a CI gate)
  emberdoor bench noise <runs...>   spread across runs of the same code; rejects a tighter --threshold
  emberdoor gates corpus          run the benign corpus through guard-bash: false-block rate per gate, with its denominator
  emberdoor gates report --rules  the same, with one row per own rule by its id: these are your words, read them first
  emberdoor gates report --labels <file> [--labels <file2>]
                                precision per gate with Wilson intervals from human labels; kappa with two labellers
                                from the local metrics log: counts and ids only, nothing is transmitted
                                (exit 0 measured, 2 could-not-measure) [--json]
  emberdoor transcript stats <file>     measure a session transcript before reading it: counts and line numbers, <= 2000 characters
  emberdoor transcript slice <file> <from> [<to>]
                                print the text of up to 50 records, redacted (some credentials may
                                still print) and bounded by diagnose.maxFieldChars
  emberdoor transcript diagnose <file> [--excerpts] [--json] [--out <file>]
                                cited diagnosis of one session (review.v1 with --json), local only: no transcript
                                text unless --excerpts, where some credentials may still print;
                                --out needs "diagnose": { "export": true } (exit 0 produced, 2 could-not-measure)
  emberdoor delivery check        what is configured and missing on the way to production, from .emberdoor/delivery.json
                                (plugin emberdoor-delivery, incubating; exit 0 complete, 1 something to fix, 2 could-not-measure)
                                [--online] asks your forge with your read-only token [--json]
  emberdoor config show           the configuration in effect, one line per key (exit 0 every layer file that
                                exists was read and no personal value was refused, 1 a value was refused or
                                a tracked local file is ignored, 2 a layer file could not be read)
                                [--origin] adds where each value comes from, its lock and what a personal
                                layer did to it  [--strict] exits 1 when a key is loosened  [--json]
  emberdoor security              what Emberdoor blocks, asks and misses, one row per category [--json]
                                [--table] every category at every level  [--explain <category>]
                                (exit 0 printed, 1 a mistake in securityLevels, 2 could-not-measure)
  emberdoor hooks list            every hook the enabled plugins register, from one registry: class, state in
                                this project, the key that switches it off and what a crash does (exit 0
                                every hook is declared, 1 one is not, 2 could-not-measure) [--json]
                                [--plugins-dir <dir>]
  emberdoor packs [list]          every pack the kernel loader reads from enabled plugins
  emberdoor packs show <ref>      one resolved pack as JSON [--profile <file>] [--control <id>]
  emberdoor packs check <ref>     run its checks[] into check-result.v1 (exit 0 clean, 1 failed,
                                2 could-not-measure) [--control <id>] [--plugins-dir <dir>]
  emberdoor register list        every register the enabled plugins describe, and which this project keeps
  emberdoor register show|example <id>   its fields and rules, or a starting file [--csv]
  emberdoor register check [id]   check the rows a project keeps (exit 0 every rule holds, 1 findings,
                                2 could-not-measure) [--file <path>] [--on YYYY-MM-DD] [--json]
  emberdoor brief check <file>    [experimental] does a text name the brief it answers, and is that brief there and
                                valid? (exit 0 each one does, 1 one does not, 2 could-not-measure)
  emberdoor notice check <file>   find phrases only a professional may write, and missing notices
                                [--acts <id>,...]; 'stamp' adds the notices, 'list' names the acts
  emberdoor decisions             what waits for you (exit 0 nothing, 1 something, 2 could-not-measure) [--json]
  emberdoor decide <id>           record your own answer; refused where there is no terminal
                                --choose <answer> --by "Your Name" [--reason "..."] [--expires YYYY-MM-DD]
  emberdoor signoff check [file]  was each document put forward signed by a person, as it is now?
  emberdoor departments           the departments, and which are on in this project [--json]
  emberdoor document check <file> what a Word, Excel or PowerPoint file leaves behind for its reader
                                (exit 0 nothing found, review it; 1 found; 2 could-not-measure)
  emberdoor eol check            is each version this project declares still supported, and until when
                                [--root <dir>] [--only a,b] [--exclude dir,dir] [--json]
  emberdoor eol query <p> <v>     the same for one product and version, for example: node 22
  emberdoor eol list              the products it knows, their source and the day it was read
                                (exit 0 supported, 1 out of support, 2 could-not-measure)
  emberdoor inventory build       one entry for every file git knows, with modules, entry points and the NAMES
                                of environment variables; --budget <tokens> makes a reading list of files git
                                tracks (exit 0 everything was read, 2 something could not be read whole)
  emberdoor inventory status [--all]  is the inventory still true (exit 0 no file git can compare changed, 1 a file
                                changed, 2 no git, none usable or not complete)
  emberdoor inventory show [modules|env|reading|files|ignored]   what was found [--json]
  emberdoor impact check <manifest>   did every file a change-impact.v1 manifest lists change on this branch, or
                                carry a waiver (exit 0 yes, 1 one did not, 2 could-not-measure)
                                [--base <branch or commit>] [--on YYYY-MM-DD]
  emberdoor plan lint <plan.json> what can be computed about a plan.v2: a task with no test, a step that cannot be run, a
                                task against a recorded decision (exit 0 none, 1 findings, 2 could-not-measure)
  emberdoor plan next <plan.json> the first task not done yet, and the line that closes it: plan ran records how each check
                                ended, plan done writes the task in the ledger if all passed (exit 0, 1 stuck or refused, 2 could-not-measure)
  emberdoor impact links [<event>]    which departments a change touches: a price, a market, a policy
  emberdoor stacks [list]         the stacks this repository uses, the files that show it, the pack for each
  emberdoor stacks show <pack>    what a stack pack runs here, and what it leaves to a reader
  emberdoor stacks check [<pack>] run it with the project's own tools; nothing is downloaded (exit 0 clean,
                                1 findings, 2 could-not-measure) [--at <dir>] [--timeout seconds] [--json]
  emberdoor scan                 what the agent configuration lets code do, read offline; --path <dir> for a
                                repository or plugin not yet installed (exit 0 no known pattern found,
                                1 findings, 2 could-not-measure)
  emberdoor runbooks              list available runbooks
  emberdoor validate <id> <file>  validate a JSON artifact against a contract
  emberdoor profile [name]        list or apply a project profile
                                [--scale solo|sme|enterprise] sets the scale axis (profiles/scales.json)
  emberdoor uninstall [--apply]   remove the files install.mjs recorded (dry run unless --apply; --apply only once every gate is off)
  emberdoor repair [--apply]      restore deleted recorded files; modified ones are reported as drift
  emberdoor migrate [--apply]     bring deny and ask rules and local install entries written under a former name
                                or checkout path to the present one, and list the rest (preview unless --apply)

Project root: /home/me/project
```
<!-- /gen:help -->

`runbook` is accepted as an alias for `runbooks`. `help`, `--help` and `-h` all print the usage
block above. An unrecognised command prints `Unknown command "<name>".`, then the usage block, and
exits `1`.

---

## `emberdoor init`

No arguments.

Creates the `.emberdoor/` tree (`scratch/`, `memory/`, `memory/facts/`, `runbooks/`, `blackboard/`,
`metrics/`), writes `.emberdoor/config.json` and `.emberdoor/overrides.json` if they do not exist,
appends `.emberdoor/scratch/`, `.emberdoor/metrics/` and `.emberdoor/blackboard/` to `.gitignore` if
missing, and builds the memory index. Blackboard artifacts are therefore local to the machine and
the session: they hold intermediate output — code excerpts, raw findings — and are not meant to
travel in a pull request.

Existing files are never overwritten, so re-running it repairs rather than resets.

```
Initialised Emberdoor state in .emberdoor
Stacks: none that this tool knows was found here.
Next: seed memory with the `emberdoor-init` skill, then run `emberdoor doctor`.
```

On a project that already had `.emberdoor/`, the first word is `Repaired` instead of `Initialised`.

## Links in a project

A project can arrive with symbolic links in it, so Emberdoor does not write through them.

- `.emberdoor/` itself, or a folder of the project outside it, may be a link to another place **inside**
  the project. One that leads outside is refused.
- A folder below `.emberdoor/`, such as `.emberdoor/memory/`, is refused whenever it is a link: one that
  leads back into the project could turn a write to the blackboard into a change to the settings.
- The file itself, such as `INDEX.md`, `config.json` or `.gitignore`, is refused whenever it is a
  link, wherever it leads.
- A command names the path and exits `1`. A hook does not stop: the gates decide as before, and
  the metric or the action-ledger row is lost. The session start and `emberdoor doctor` say so.
- When the session's own folder under `.emberdoor/scratch/` cannot be written, the read-before-write
  gate asks before every write to an existing file, and says why.

Reading follows a link only inside the project. A fact, a runbook, an artifact or the index whose real
place is outside is left out, as if it were not there. The settings are the exception: `config.json`,
`overrides.json` and `approvals.json` are read through a link, because the gates need them.

**If you linked `.emberdoor/` or a folder in it on purpose** (a memory shared between projects, or a
git worktree that points at the main checkout), put a real folder in place of the link and copy the
files into it. Until then their facts and runbooks do not reach your sessions. To share memory, commit `.emberdoor/memory/`: every clone and worktree then has it.
There is no setting that allows the link, because a project could carry that setting too.

## `emberdoor doctor`

No arguments. It reads and reports: no file or folder of the project is created or changed.

Runs the state checks (directory, `config.json`, setting types, enforcement level, facts, index budget, duplicate titles, reasoning, runbook rollback, expired overrides, blackboard artifacts), then the checks that look outside `.emberdoor`: the `node` runtime on PATH (printed first), hook integrity, MCP server health, connector tiers, hook coexistence, rule files, the scale lines and the model-class lines. It prints one line per check. Each line is prefixed `  ok  `, ` FAIL `, ` CNM  ` (could not measure) or ` note `. A failing check adds an indented second line with the detail. The exact set and wording are in the captured run below; the number of lines depends on how many MCP servers and model overrides the installation declares.

| Check | Fails when |
|---|---|
| project state directory exists | the directory is missing |
| `config.json` present and parses as JSON | the file is missing, or is not valid JSON — in which case every setting in it is being ignored |
| every setting in `config.json` has the right type | a setting parses but has the wrong type, e.g. `"protectedPaths": "**/*.lock"` where an array is expected |
| enforcement level is valid | `enforcement` is not `gate`, `warn` or `off` |
| links under `.emberdoor/` | Emberdoor would have to write through one. See [Links in a project](#links-in-a-project) |
| active fact count | never — informational |
| memory index | never fails: a `note` when `INDEX.md` is missing or old; `emberdoor memory index` rebuilds it |
| index within budget | facts had to be dropped to fit `indexTokenBudget` |
| no duplicate fact titles | two active facts share a title, case-insensitively |
| every decision and risk records its reasoning | a `decision` or `risk` fact has no `**Why:**` line |
| runbooks document rollback | a runbook mentioning deploy, migrate, release, delete or drop has no `## Rollback` section |
| no expired gate overrides still in the file | an override in `.emberdoor/overrides.json` has an `expires` date in the past, or none in the form `YYYY-MM-DD` |
| every blackboard artifact validates against its contract | an artifact is unparseable, has an unknown or missing `schema`, or fails validation |
| signals (M15) | never fails: a `note` names each `signal.v1` on the blackboard with no `disposition`; `CNM` when a file of signals cannot be read |
| hook integrity | a hook script, `hooks.json` entry or library file it imports differs from the SHA-256 in the plugin's `hooks/integrity.json` (`node scripts/hook-integrity.mjs --write` regenerates it after a reviewed change); `CNM` when no manifest can be read |
| MCP server health | a declared MCP server starts but does not answer `tools/list` (`FAIL`); `CNM` when it cannot be probed at all |
| hook coexistence | never fails: a `note` lists hook events that another installed plugin or settings layer also handles. Each runs; the note is the list. A plugin whose folder is missing or closed is `CNM` |
| refused rules | never fails: `CNM` when a line of `.emberdoor/memory/learned.jsonl` cannot be read, a `note` for a refusal with no trace of the rule it refuses. No line when the project has no such file |
| rule files | never fails: a `note` lists agents named in `~/.claude/rules/` or `.claude/rules/` that are not installed |
| `name-collision` | never fails: one `note` for each Emberdoor skill or agent whose name another installed skill, command or agent also has, with the full name that picks Emberdoor's. Commands built into Claude Code are not compared. `CNM` when an installed plugin cannot be read or its folder is missing |
| scale (M16) | `scale` names no scale in `profiles/scales.json` (it is then treated as the strictest). An unset scale is a `note`; a set one is `ok` and lists the eight dimensions it drives |
| action ledger (M16) | only under a scale that makes the ledger mandatory: `business.actionLedger` is `false`, `enforcement` is `off`, or `emberdoor-business` is not enabled |
| adversarial class (M68) | never changes: always shows the class's model and effort from `agent-classes.json` |
| model overrides (M68) | a `scales.json` override for the active scale is invalid or touches the adversarial class; each valid one is a `note` naming the scale profile that set it |

<!-- gen:doctor -->
```text
$ emberdoor doctor
  ok   node runtime vXX.Y.Z on PATH (Node 22 is the tested floor)
         <path to node> — the gate hooks run this binary; if `node` cannot start, every gated call is blocked: disable the plugin with /plugin to recover
  ok   project state directory exists
         /home/me/project/.emberdoor
  ok   config.json present and parses as JSON
  ok   every setting in config.json has the right type
  ok   enforcement level is valid ("gate")
 note  security levels in effect (all of it: emberdoor security)
         emberdoor security | gates ON (enforcement: gate, team)
         category    level    origin  what Emberdoor does                          label    does NOT catch
         shell       standard team    destructive commands: denies                 partial  child processes
         git         standard team    commands that lose history: denies           partial  run-time text
         network     standard team    a download piped to a shell: denies          partial  sockets, DNS
         fileWrites  standard team    protected paths: asks; unread files: asks    enforced child processes
         secrets     standard team    writing a credential: denies                 enforced unknown shapes
         connectors  standard team    MCP calls that send or cannot be undone: asks enforced server behaviour
         last change of a level: none in the log
 note  disciplines
         discipline   level     key                 layer    when
         design       warn      disciplines.design  default  before a source change with no approved design
         tests first  warn      tdd.level           default  at the end of a turn, in the receipt
         debug        warn      disciplines.debug   default  before one more fix after several failed ones
         completion   gate      verifyOnStop        team     at the end of a turn
         plan         no level  -                   -        only when emberdoor plan lint is run
         review       no level  -                   -        only when review-status.mjs is run
         finish       no level  -                   -        only when the finish-branch skill is run
  ok   Claude Code 2.1.337 (read from AI_AGENT, which Claude Code sets for the hooks and tools it starts)
  ok   protection active: a gate that outlasts its timeout or cannot start denies the call (`onFailure: "block"`) — Claude Code 2.1.295 or later
  ok   protection active: shell commands that a skill injects while it loads are checked by guard-bash (`PreSkillShellCommand`) — Claude Code 2.1.332 or later
  ok   protection active: in headless mode (`claude -p`) a gate that asks for confirmation is answered with a denial — Claude Code 2.1.337 or later
 note  verify profile: not detected — no declared command, no known stack and no CI step to go by; a completion claim is recorded as `completed`, never as `verified`; only a phrase such as "all tests pass" is refused
         declare the commands: "verify": { "profiles": { "test": ["<command>"] } } in .emberdoor/config.json (or a whole stack under "verify": { "stacks": [...] })
 note  inventory: none; `emberdoor inventory build` records what is in this repository
 note  scale: not set; resolves to "solo" (run `emberdoor profile <id> --scale solo|sme|enterprise`)
  ok   adversarial-verification: opus/xhigh; no scale override can change it
  ok   nothing under .emberdoor is a link Emberdoor would have to write through
  ok   0 active facts (0 expired or superseded)
  ok   index within budget (~51/4000 tokens)
  ok   no duplicate fact titles
  ok   every decision and risk records its reasoning
  ok   0 runbooks, all mutating ones document rollback
  ok   no expired gate overrides still in the file
  ok   no blackboard artifacts to validate (0 checked — nothing was measured)
  ok   no signals on the blackboard (0 read)
  ok   hook integrity: match (emberdoor-core: 166 files, 21 entries)
  ok   MCP server "emberdoor" answers: 9 tools
         memory_search, memory_write, memory_index, runbook_list, runbook_get, contract_validate, blackboard_write, blackboard_read, token_report
  ok   connector tiers: Tier 1 available through 1 healthy server(s); 0 Tier 2 tool(s), each gated with ask
         emberdoor: Tier 1 reads 0, local 9, Tier 2 outward 0, irreversible 0
 note  connector google-search-console: could-not-measure
 note  connector google-analytics: could-not-measure
 note  connector google-play-console: could-not-measure
 note  connector app-store-connect: could-not-measure
 note  connectors proposed in the catalogue
         google-ads: could-not-measure
         google-merchant-center: could-not-measure
         stripe: could-not-measure
         bing-webmaster-tools: could-not-measure
         hubspot: could-not-measure
         zendesk: could-not-measure
         quickbooks: could-not-measure
  ok   no hook event overlaps another plugin or settings layer (0 other plugins read)
  ok   no rule files found (looked in /tmp/emberdoor-docs/home/.claude/rules, /home/me/project/.claude/rules)
  ok   no other installed skill, command or agent has the name of an Emberdoor one (built-in commands are not compared)

All checks passed.
[exit 0]
```
<!-- /gen:doctor -->

Captured on a freshly initialised project with an empty home directory. The Node path and version in the first line are replaced by placeholders; yours print the real ones.

Exit code is `1` when any check failed, `2` when nothing failed but at least one check could not
measure (`CNM`), and `0` otherwise, in which case the final line is `All checks passed.` A `note`
never changes the exit code.

## `emberdoor scan`

Reports what the agent configuration lets code do, offline and read-only. `--path <dir>` reads a
repository or plugin that is not installed. Options: `--scope user|project|all`, `--format text|json|sarif`,
`--json`, `--fail-on <severity>`, `--fail-on-templates`, `--rules baseline|strict|minimal`, `--config`,
`--baseline`, `--no-baseline`, `--write-baseline`, `--suppressions`, `--out`, `--review` (writes
`review.v1`), `--check-result` (writes `check-result.v1`) and `--list-rules`. Each entry of `findings` wraps
a `finding.v1` with its rule id, fingerprint, layer and source kind.

Exit 0 says no known pattern was found and nothing met was left unread, not that the tree is safe; 1 is a finding at or above the threshold, 2 could not measure: something was skipped or
unreadable, nothing to scan was found, or the command could not run, a usage error included. Decision
files of the scanned project apply only when named with `--config`, `--baseline` or `--suppressions`.
The scanner is a first slice (M96): no `doctor --security`, no tested SARIF schema validation, no run on
Windows, and its exit-code box awaits an independent review. See [Scan your agent configuration](/en/how-to/scan-agent-surface/).

## `emberdoor inventory`

Records what is in a repository, offline: one entry for each file, its modules and entry points, and the
names of environment variables. It makes no hash of a file: it keeps the id git gave to a committed file that nobody changed and that can be on the reading list.

| Command | Does | Exit |
|---|---|---|
| `inventory build [--budget <tokens>]` | writes `.emberdoor/inventory/inventory.json`, which git ignores; with a budget it also makes a reading list | 0 everything was read, 2 something could not be read whole or no inventory was made |
| `inventory status [--all]` | names each file changed, added or removed since the build; `--all` also names every file it could not compare | 0 no file git can compare changed, 1 out of date, 2 no git, none usable or not complete |
| `inventory show [modules\|env\|reading\|files\|ignored] [--json]` | prints what was found | 0 printed, 2 none usable, or printed and not complete |

A usage error exits 2. `build` needs a project where `emberdoor init` has run, and does not create one.
This is a first slice (M137): existing documents are listed and not converted, and public interfaces are
not measured. See [Inventory an existing repository](/en/how-to/inventory-a-repository/).

## `emberdoor plan lint`

Reads one `plan.v2` file and says what can be computed about it before the first task starts: a task with no test step, a
`run` or `verify` step with no command or no expected result, a check whose exit code something else hides, a dependency that is missing or goes in a
circle, and a task that does what a recorded decision rejects. It writes nothing.

| Command | Does | Exit |
|---|---|---|
| `plan lint <plan.json> [--json]` | prints each finding with its task and rule | 0 none, 1 findings, 2 could not measure |

The comparison with the decisions reads the titles of the active facts, and only those that reject something in so many
words, such as "does not depend on X" or "Y, not X". A finding needs a verb such as add or use just before the thing that is
rejected; a task that only shares words with a decision gets a `note`, which does not change the exit code. It does not understand meaning: the last line says how many
decisions were compared and how many need a reader. A task that names the fact id has dealt with it. A task that changes
documents only needs a check, not a test.

## `emberdoor plan next` and `emberdoor plan done`

They keep the place in a `plan.v2`, so a run that was cut short goes on where it stopped.

| Command | Does | Exit |
|---|---|---|
| `plan next <plan.json> [--json]` | prints the first task that is not done and waits for nothing, and the line that closes it | 0 a task, or the plan is complete; 1 stuck; 2 could not measure |
| `plan ran <plan.json> <task id> <check number> <exit code>` | records how one check of the task ended | 0 it passed, 1 it failed or is refused, 2 could not measure |
| `plan done <plan.json> <task id>` | writes the task in the ledger, `.emberdoor/scratch/plans/`, if the last recorded result of each of its checks is 0 | 0 written, 1 refused, 2 could not measure |

The line that closes a task runs each check, passes its exit code to `plan ran`, and then calls `plan done`. It is for a POSIX
shell, and the checks stay in sight of the shell gates. `plan done` by itself is refused when no result is recorded. A check is
refused when something hides its exit code: `;`, `||`, `&`, a second line, a comment or another shell; `&&` and a
pipe are fine. Emberdoor believes the exit code it is given, so the ledger says where a run is and does not prove that the work is
right. A task changed after it was done is to be done again.
The `emberdoor-execute-plan` workflow uses both commands, with a new agent for each task.

## `emberdoor impact`

Compares a `change-impact.v1` manifest with the commits of this branch. It reads git and writes nothing.

| Command | Does | Exit |
|---|---|---|
| `impact check <manifest> [--base <branch or commit>] [--on YYYY-MM-DD]` | says whether every file the manifest lists changed on this branch or carries a waiver | 0 yes, 1 one did not, 2 could not measure |
| `impact links [<event>]` | lists the changes the matrix knows, or the departments one of them touches | 0 printed, 2 no such event |

See [Trace a change through the departments](/en/how-to/trace-a-change/).

## `emberdoor brief`

Reads texts and briefs, and writes nothing. A brief is a `brief.v1` file kept as `.emberdoor/briefs/<id>.json`. The contract is experimental: it can change until a release freezes it.

| Command | Does | Exit |
|---|---|---|
| `brief check <file>...` | says whether each text names the brief it answers, in its front matter (`brief: <id>`) or in the `brief` field of a JSON file, and whether that brief is there, valid and meant for a text | 0 each one does, 1 one does not, 2 could not measure |

It does not say that the text keeps to its brief. An HTML page has no front matter, so it always names none.

## `emberdoor rules`

| Command | Does | Exit |
|---|---|---|
| `rules check` | says whether the project's own rules can be applied and do what their examples say | 0 yes, 1 findings, 2 could not measure |
| `rules list` | prints the same rules in words, and which are in force | 0 printed, 2 could not measure |
| `rules example` | prints a rules file to start from | 0 |
| `rules audit [<file.md>...]` | says which rules of your `CLAUDE.md` files a gate enforces | 0 none is left that a hook could enforce, 1 one is, 2 could not measure |
| `rules install <pack.json> [--project]` | adds a pack of rules | 0 installed or already there, 1 refused, 2 could not measure |
| `rules promote [<id> --rule <rule.json> --accepted-by "<name>"]` | lists the corrections that wait, or prints one as a rule; it writes nothing | 0 printed, 1 the rule is wrong, 2 could not measure |

See [Enforce rules of your own](/en/how-to/keep-your-own-rules/).

## `emberdoor memory`

```
emberdoor memory [index|search <query>|prune]
```

The subcommand defaults to `index` when omitted. Anything else prints
`Usage: emberdoor memory [index|search <query>|prune]` and exits `1`.

### `emberdoor memory index`

Rebuilds `.emberdoor/memory/INDEX.md` and reports how much of the budget it used.

```
12/15 facts listed, ~1840 tokens, 3 omitted.
```

Omitted facts are not deleted; they are simply left out of the always-loaded index and remain
retrievable through `memory_search`.

### `emberdoor memory search <query>`

All remaining arguments are joined with spaces and used as the query. Returns at most 10 hits.

```
fact-0004  [decision/high]  Persistence layer uses Flyway, not Liquibase
fact-0009  [constraint/medium]  The reporting database is read-only for the API
```

Prints `No match.` when nothing scores above the threshold.

### `emberdoor memory prune`

Lists candidates. **Nothing is deleted.**

```
Prune candidates (nothing is deleted automatically):

  expired:
    - fact-0002 — expired 2026-06-30
  superseded:
    - fact-0005 — superseded by a newer fact
  missing reasoning:
    - fact-0011 — add a **Why:** line

Retire a fact by setting `expires`, not by deleting it: the history of a decision is part of its value.
```

Sections with no entries are omitted entirely.

## `emberdoor models audit`

```
emberdoor models audit [--agents <dir>]... [--registry <file>] [--classes <file>] [--scales <file>] [--today YYYY-MM-DD] [--json]
emberdoor models audit --diff <base> [--evals <file>] [--agents <dir>]... [--classes <file>] [--json]
```

Checks each agent's declared `model` and `effort` against the model registry (`data/models.json`) and its work class (`data/agent-classes.json`), and the scale matrix for overrides that touch the adversarial class. Without `--agents` it reads `plugins/*/agents` and `.claude/agents` under the project root. `--json` prints a `check-result.v1` document instead of lines. `--diff <base>` compares the declarations with git ref `<base>` and fails for a change to a gated class that has no recorded eval.

Exit codes: `0` all declared models match their class, `1` findings, `2` could not measure (for example no agent files found, an unreadable registry or an expired one). An unknown option or a malformed `--today` prints a message and exits `1`.

## `emberdoor memory candidates`

Lists pending correction candidates, the sentences `prompt-context` captured from your prompts. They are not memory: the `memory-curator` agent sorts them, and one becomes a fact only after your explicit yes to it. The exception, off until you turn it on with `learning.correctionSessions`: a harmless preference (language, format, naming or tool) you state in that many different sessions [becomes a fact by itself](/en/concepts/memory/#a-correction-you-repeat). Each line says how many sessions it has reached. `0 candidates pending.` when there are none. See the captured output below.

## `emberdoor usage ingest`

```
emberdoor usage ingest <otlp-metrics.jsonl | transcript.jsonl> [--wave <name>] [--workflow <name>]
```

Records measured token counts into `.emberdoor/metrics/` so that `emberdoor tokens` can print a `[measured]` block next to its `[estimated]` figures.

| Argument | Meaning |
|---|---|
| `<file>` | Required. A file the command reads from disk; nothing is read over the network. The format is detected from the shape of the first record, never from a substring: an object with a top-level `resourceMetrics` key is OTLP/JSON metrics, an object with a string `type` is a session transcript line. Anything else is not ingested. |
| `--wave <name>` | Optional label stored on each event and grouped in `emberdoor tokens`. |
| `--workflow <name>` | Optional label, same treatment. |

Sources and limits:

- **OTLP/JSON** (an OpenTelemetry Collector `file` exporter, one request per line): reads the `claude_code.token.usage` metric. Export with DELTA temporality, because data points are summed and cumulative output counts every interval again. Events carry session, agent, skill, plugin and model.
- **Transcript** (`~/.claude/projects/...`): reads `message.id`, `message.model` and `message.usage` of assistant lines. The usage shape is undocumented by Claude Code, so this is a fallback. Subagent transcripts carry no agent name, so per-agent figures need the OTLP source.
- **Counts only.** Every event passes a key allowlist: input, output, cache-read and cache-write counts plus identifier fields. A label that is not an identifier (1 to 128 characters of letters, digits and `._:/[]@-`) is dropped silently.
- **Idempotent.** The first 16 hex characters of the file's sha256 mark a batch. Ingesting the same content again prints `Already ingested (same content)` and writes nothing.

Exit codes: `0` when events were recorded, on a duplicate, and for a transcript that holds no usage records (the line then reads `No usage records in <file> ...: nothing was measured, nothing written.`, never `Recorded 0`); `1` with the usage line when the file argument is missing; `2` (could not measure) with one `could-not-measure:` line on stderr naming the file when it cannot be read (missing, a directory, no permission), when it is neither OTLP/JSON metrics nor a transcript, or when it is OTLP/JSON metrics without a single `claude_code.token.usage` data point. On exit `2` nothing is recorded and nothing is created under `.emberdoor/`.

## `emberdoor tokens`

No arguments. Reports what the project's memory configuration costs per session.

```
Emberdoor token accounting

  memory index (always loaded)   ~1840 tokens  (budget 4000) [estimated]
  facts, retrieved on demand     ~9210 tokens across 15 facts [estimated]
  runbooks, retrieved on demand  ~6400 tokens [estimated]
  blackboard artifacts           ~24800 tokens (never loaded wholesale) [estimated]

  eager loading would cost       ~40410 tokens per session [estimated]
  index-first costs              ~1840 tokens per session [estimated]
  saving                         ~38570 tokens per session (95%) [estimated]

Estimates use ~4 characters per token. For billed usage see /cost and /usage.

Measured usage (from OpenTelemetry metrics or transcripts you ingested)
  none recorded, so every figure above is [estimated]. ...
```

Every figure carries `[estimated]` or `[measured]`. After `emberdoor usage ingest`, a measured block lists
totals per session, agent, model, plugin, skill, wave and workflow with the cache-read ratio
(`could-not-measure` when the source has no cache counts). See
[Token accounting](/en/reference/token-accounting/).

The `saving` line is printed only when there is something to load. The percentage is
`1 - index / eager`, rounded.

## `emberdoor runbooks`

No arguments. Lists every runbook with its slug padded to 28 characters, its title, and its trigger
on a second indented line when one is declared.

```
deploy-production            Deploy to production
                             trigger: deploy, release to prod
rotate-api-keys              Rotate third-party API keys
```

With no runbooks:

```
No runbooks. Create one with the `runbook` skill after any task worth repeating.
```

## `emberdoor gates report`

```
emberdoor gates report [--json]
```

Counts how many times each gate blocked a call, escalated it to you, or was passed under a recorded
override. It reads the local metrics log (`.emberdoor/metrics/events.jsonl` and the one rolled
generation beside it, `events.1.jsonl`) and prints to your terminal. **Nothing is transmitted**: the
command opens no network connection and writes no file. It exists so that a tester can paste the
result into a feedback issue, which is why it prints so little.

```
Emberdoor gates report
Counts and rule ids only. Nothing is transmitted: this reads the local metrics log and prints here.

rule                   blocked  escalated  override-used
protected-path               0          1              0
rm-recursive-force           2          0              1
secret:aws-access-key        1          0              0
other                        1          1              0
total                        4          2              1

gate events: 7
warned: 1
  read-before-write: 1
auto-mode classifier denied: 1, approved: 0, timeout: 0
malformed lines: 1
other: gate events whose id is not a built-in Emberdoor gate id. The id is never printed.
```

**What it prints, and nothing else.** The fixed labels above, built-in gate ids, and whole numbers.
The output is built from an allow-list; it is not the log with fields removed.

| Part of the output | Where it comes from |
|---|---|
| a row per gate | the event's `gate`, only when it is one of Emberdoor's built-in gate ids: the `guard-bash` rule ids and `command-too-long`, `secret:<id>` for each credential shape of the write gate, `emberdoor-config`, `protected-path`, `read-before-write`, `connector`, `connector-approver`, `verify-before-claiming`, `unreadable-input` and `growth-claim-substantiation`. A gate that never fired has no row |
| `blocked`, `escalated`, `override-used` | the event's `kind`: `gate_blocked`, `gate_escalated`, `gate_override_used` |
| `other` | gate events whose `gate` is anything else: a rule name Emberdoor does not ship, a value that is not an id at all. They are counted; the value is never printed |
| `total`, `gate events` | sums of the rows |
| `warned` | `gate_warned` events: a gate that warned and let the call through, one line per built-in gate id. Not part of `gate events` |
| `auto-mode classifier` | `gate_decision` events, by their `decision`: `denied`, `approved` or `timeout`. The decision was Claude Code's, not a gate's |
| `malformed lines` | lines that are not a JSON object. They are counted and never printed |

**What it never prints.** Those fields (`kind`, `gate`, `decision`) are the only ones the command reads from an event, so
nothing else an event carries can reach the output: not the file path (`file`), the tool or MCP
server name (`tool`), the override reason (`reason`), the skill, agent or search query (`skill`,
`agent`, `query`), the command text, or the timestamp (`ts`). The report has no date and no time,
and no project, directory, host or user name, in the report itself and in its error lines alike.
Events that are not gate decisions (memory searches, token usage, blackboard writes) are not counted
and not mentioned. The log is treated as untrusted input: terminal escape sequences in it cannot
reach your terminal, because no text from the log is ever echoed.

`--json` prints the same figures and holds to the same allow-list:

```json
{
  "report": "emberdoor-gates-report",
  "version": 1,
  "status": "measured",
  "rules": [
    { "id": "rm-recursive-force", "blocked": 2, "escalated": 0, "overrideUsed": 1 }
  ],
  "other": { "blocked": 0, "escalated": 0, "overrideUsed": 0 },
  "totals": { "blocked": 2, "escalated": 0, "overrideUsed": 1 },
  "gateEvents": 3,
  "malformedLines": 0,
  "warned": {
    "total": 1,
    "rules": [{ "id": "read-before-write", "warned": 1 }],
    "other": 0
  },
  "classifierDecisions": { "denied": 1, "approved": 0, "timeout": 0 }
}
```

Exit codes follow the check convention. "I could not look" is never reported as "no gate fired":

| Exit | Meaning |
|---|---|
| `0` | measured. A log that exists and is empty is a real zero: every count is `0` |
| `1` | usage error: anything other than `gates report [--json]`. Prints `usage: emberdoor gates report [--json]` on stderr and echoes no argument |
| `2` | could not measure: there is no metrics log, or a generation of it is not a regular file, cannot be read, or is larger than 64 MB. Prints one line, `could-not-measure: <reason>`, and no figure. With `--json`, `status` is `could-not-measure` and `reason` is `no-log`, `unreadable-log`, `log-too-large` or `internal-error` |

Limits. The counts are what the log holds: the command does not verify that an event was written
by a hook, so a log edited by hand yields whatever it contains. A count says how often a gate
fired, not what it fired on. The log is local to one project and one machine, and
`.emberdoor/metrics/` is gitignored by `emberdoor init`. Read the output before you paste it; it is
short enough to check by eye.

## `emberdoor transcript`

```
emberdoor transcript stats <file>
emberdoor transcript slice <file> <from> [<to>]
emberdoor transcript diagnose <file> [--excerpts] [--json] [--out <file>]
```

Reads one local Claude Code transcript. The command transmits nothing; text that Claude reads with `slice` or
`--excerpts` enters its context and goes to the model.

**`stats` and `diagnose` print no text of the transcript.** They print line references, names from
closed lists, and numbers:

```
2. [high] first-failing-step: The first failing tool call is Bash running cd, npm (call at line 1, result at line 2). Computed from the result: error class test-failure, exit code 1, 3 lines, 29 characters, 4.0 s after the call.
   cite: transcript.jsonl:1, transcript.jsonl:2
```

| Printed | Where it comes from |
|---|---|
| file name | the name, when it is the UUID Claude Code gives a transcript; otherwise `transcript.jsonl` |
| tool | a built-in Claude Code tool; `other (MCP)` for a tool of an MCP server; `other` for anything else |
| program | the first word of each part of a shell command, when it is in a closed list; otherwise `other`. Never an argument |
| error class | one of a closed list, chosen by keywords. A hint, not a judgement |
| exit code, sizes, seconds, tokens, counts, compactions | numbers |
| guard rule | a built-in gate id |

When a call reads as refused or interrupted, or its failure matches no known class, the recovery step never
proposes to run it again. **Not verified:** the wordings of a refusal come from the public documentation, a bug
report and, for some, only from knowledge of the product. They were not checked against captured sessions; the
`diagnose-session` skill lists which is which. How close a session came to the context window is listed as not
measured, because a transcript does not say how large the window is.

**`slice` and `diagnose --excerpts` print text.** It is redacted, and **redacted does not mean safe**: a
redactor finds the shapes it knows.

| Made-up credentials | Still printed with `--excerpts` |
|---|---|
| Never used to test or tune it, chosen by its author | 7 of 52 |
| Never used to test or tune it, chosen by an independent reviewer | 10 of 24 |
| Used to build it: a reviewer's cases | 1 of 136 |

Both commands start with a warning, and `--json` carries it in `summary` and `metrics.excerpts`, before the findings. Read the output before
you share it. What still prints includes a value with no name beside it, a plain word after "the password
is", and a name in another language.

`--out` writes a file only when `diagnose.export` is `true` in the configuration, and never replaces one. The file is readable by its owner only (not enforced on Windows).

| Exit | Meaning |
|---|---|
| `0` | produced |
| `1` | usage error |
| `2` | could not measure: unreadable or over-size file, no JSON line, export off, or the finished output still matched a credential check |

## `emberdoor delivery`

```
emberdoor delivery check [--online] [--plans] [--json]
```

Provided by the plugin [`emberdoor-delivery`](/en/plugins/delivery/), which is incubating and off by default. The kernel
starts it only when the plugin is installed and enabled; otherwise it says so and exits `2`. The page
[Check a delivery](/en/how-to/check-a-delivery/) shows how to use it.

## `emberdoor packs`

Reads packs through the kernel loader (`lib/packs.mjs`), over the `packs/` directory of every
enabled plugin. This is how `compliance-engine` reads packs.

| Command | What it does |
|---|---|
| `emberdoor packs [list] [--json]` | every loaded pack (`kind/id`, format, plugin, control count, parent) and every load problem |
| `emberdoor packs show <ref> [--profile <file>] [--control <id>]` | one resolved pack as JSON: parent data merged, inherited and subdivision controls listed, each control with `allowedStatuses` and, with a profile, its `applicability`. `in-scope` means that the profile matches; when a duty starts on a later day, `applicability.start` says so, for example `scope only; from 2027-12-02` |
| `emberdoor packs check <ref> [--control <id>]` | runs the controls' `checks[]` through the check runner and prints `check-result.v1` JSON |

`<ref>` is `kind/id`, or `id` when only one kind has it. `--plugins-dir <dir>` reads a different
plugins directory. Exit codes: `0` clean, `1` a pack not loaded or a check that failed, `2` could not
measure (no pack, with the reason on standard error, an unknown ref, an unreadable profile, a check that could not measure).

## `emberdoor stacks`

Says which stacks a repository uses and runs the pack for one, with the tools the project already has. It
downloads nothing. [How to check a Node.js project](/en/how-to/check-a-stack/) explains the answers.

| Command | What it does |
|---|---|
| `emberdoor stacks [list]` | the stacks found, the files that show it, and the pack for each |
| `emberdoor stacks show <pack>` | what the pack runs in this project, and what it leaves to a reader |
| `emberdoor stacks check [<pack>]` | runs it; without a name, the packs listed in `stacks.packs` of the configuration |

All three accept `--at <dir>`, `--json` and `--plugins-dir <dir>`; `check` also accepts `--timeout <seconds>`. Exit
codes of `check`: `0` nothing found, `1` at least one finding, `2` something could not be measured, no pack chosen
included. `list` exits `1` when a pack could not be loaded.

## `emberdoor register`

Checks the lists a project keeps. The format, the fields and the rules are on
[Registers](/en/reference/registers/).

| Command | What it does |
|---|---|
| `emberdoor register [list]` | every register the enabled plugins describe, and which of them this project keeps |
| `emberdoor register show <id>` | its fields and rules in plain words |
| `emberdoor register example <id> [--csv]` | a starting file, or the header of a spreadsheet |
| `emberdoor register check [<id>] [--file <path>] [--on YYYY-MM-DD] [--json]` | checks one register, or every register this project keeps |

Exit codes: `0` clean, `1` findings, `2` could not measure. An empty or missing register is `2`.

## `emberdoor decisions`, `emberdoor decide` and `emberdoor signoff`

What waits for a person, the person's own answer, and the documents they signed. The steps are on
[Answer what waits for you](/en/how-to/answer-what-waits/).

| Command | Exit codes |
|---|---|
| `emberdoor decisions [--json]` | `0` nothing waits, `1` something waits, `2` something could not be read, and it is named |
| `emberdoor decide <id> --choose <answer> --by "Your Name" [--reason "..."] [--expires YYYY-MM-DD]` | `0` recorded, `1` not confirmed, `2` refused: an unknown id, a missing answer, the name of an agent, no terminal, or a shell opened by Claude Code |
| `emberdoor signoff check [<file>]` | `0` every document is signed as it is now, `1` one is not, `2` nothing was put forward or a record could not be read |

## `emberdoor notice`

Finds sentences that claim an act reserved to a profession, and stamps the notice that such work carries.

| Command | What it does |
|---|---|
| `emberdoor notice [list] [--json]` | the reserved acts, who may perform them, and the notice for each |
| `emberdoor notice check <file> [--acts <id,...>] [--json]` | `1` when a listed phrase is found or a notice is missing |
| `emberdoor notice stamp <file> --acts <id,...>` | adds the notices, once |

Exit code `0` of `check` means that no listed phrase was found. It is not a review.

## `emberdoor departments`

Prints the departments by line of work, each with its owner and whether its plugin is on, installed or
planned. `--json` prints it for a program; `--plugins-dir <dir>` checks a source tree instead. A project
adds its own in `.emberdoor/departments.json`:

```json
{ "departments": [{ "id": "night-shift", "owner": "Ada Example", "line": "people" }] }
```

Exit codes: `0` clean, `1` a problem, such as a row that redefines one of Emberdoor's departments, `2` an
unreadable file.

## `emberdoor eol`

Compares versions with the dated support table in `data/stack-lifecycle.json`. It uses no network.
[How to check a project](/en/how-to/check-runtime-support/) explains the answers.

| Command | What it does |
|---|---|
| `emberdoor eol check [--root <dir>]` | every version the project declares; `--root` replaces the project root |
| `emberdoor eol query <product> <version>` | one version or range, without reading a project |
| `emberdoor eol list` | the products it knows, their source, the day it was read and the day it expires |

`check` and `query` accept `--on <YYYY-MM-DD>` (the day to judge for), `--soon <days>` and `--snapshot <file>`;
`check` also accepts `--only <a,b>` and `--exclude <dir,dir>`. All three accept `--json`. Exit codes: `0` supported, `1` a
version is out of support or below a store minimum, `2` could not measure. `2` wins over `1`.

## `emberdoor validate <schema-id> <path-to-json>`

Both arguments are required. `<schema-id>` is a contract id such as `finding.v1`; `<path-to-json>`
is a path to the artifact.

```
$ emberdoor validate finding.v1 .emberdoor/blackboard/audit/appsec-reviewer.json
VALID against finding.v1
```

When the artifact violates its contract, output goes to stderr and the exit code is `1`:

```
INVALID against finding.v1:
  - missing required property "failureScenario"
  - severity: must be one of critical, high, medium, low, info
```

With a missing argument: `Usage: emberdoor validate <schema-id> <path-to-json>`, exit `1`.
With an unknown contract: `Unknown contract "x". Available: adr.v1, compliance-check.v1, …`,
exit `1`.
A file that was read and is not JSON is a violation too: `INVALID against <id>: <file> is not valid
JSON (...)`, exit `1`. A file that cannot be read (missing, a directory, no permission) was not
validated at all: `could-not-measure: cannot read <file> (...). Nothing was validated.`, exit `2`.

## `emberdoor uninstall` and `emberdoor repair`

`scripts/install.mjs` writes `.emberdoor/install-state.json` at the end of every install. It lists
each file the installer copied into `.claude/` (local mode), as a POSIX path relative to the project
root with its sha256, and what it merged into `.claude/settings.json` and `.mcp.json`. These two
commands act on that record and on nothing else.

```
emberdoor uninstall [--dry-run | --apply]
emberdoor repair    [--dry-run | --apply]
```

`uninstall --apply` switches every Emberdoor gate off, so it runs only once they are already off: it
refuses while any `.emberdoor/config.json` that governs the project (the project's own and any
`.emberdoor/` above it up to the repository root) has an `enforcement` other than `"off"` (a missing
file counts as the default, `"gate"`) or a `lateralStrike` other than `"off"`, and lists each one.
Set those values in your editor first; Claude Code asks before any write to `config.json`. No flag
or terminal bypasses this check. A dry run is never refused.

Both default to `--dry-run`: they print what they would do and change nothing. Passing both flags
is an error (exit `1`). The record is treated as untrusted input: `emberdoor init` gitignores it, and
its paths are checked on every read and again immediately before each delete or copy. An absolute
path, a `..` segment, a path outside `.claude/agents/` or `.claude/skills/`, or a path that reaches
through a symlink or junction is reported as `unsafe` and never touched. A record that is itself
reached through a symlink is unreadable (exit `2`). A modified file is never deleted, and there is
no flag to force it.

Each action prints one line, `  <verb> <path>`:

| Verb | Meaning |
|---|---|
| `remove` | (`uninstall`) recorded, unchanged since install: deleted with `--apply` |
| `keep` | (`uninstall`) the file existed before the install, so it is never deleted |
| `missing` | (`uninstall`) already gone |
| `restore` | (`repair`) deleted since install: copied back from the release the running `emberdoor` CLI belongs to (the record's `repo` field is ignored), only if the source still has the recorded hash |
| `unrestorable` | (`repair`) deleted, but the source is gone or has changed: re-run the installer |
| `drift` | modified since install. **Never deleted and never overwritten.** Review it yourself |
| `unsafe` | the record names a path outside the project or reached through a symlink, or `.claude/settings.json` / `.mcp.json` is a symlink: left untouched. Also a file that the running release of our plugins does not ship |

Both commands also work from an installed plugin. They then use the plugins of the same marketplace
and the same version, and no other copy in the cache. If the project holds files of a plugin that is
not installed in that version, they are `unsafe` and the line says so: install that plugin, or run
the command from the clone the project was set up with.

`uninstall --apply` also reverts exactly what the installer added to `.claude/settings.json` (its
`enabledPlugins` keys, the `emberdoor` marketplace, its hook entries) and `.mcp.json` (its servers),
and deletes either file only if the installer created it and nothing else remains. It leaves
`CLAUDE.md`, permission rules added by a profile and the whole of `.emberdoor/` (memory, runbooks,
config) in place, and lists them under `Left in place:`. It removes the record when nothing remains
recorded, and keeps it while a `drift` file does.

Exit codes follow the check convention:

| Exit | Meaning |
|---|---|
| `0` | clean: every recorded file handled, or the install matches its record |
| `1` | findings: `drift`, `unsafe`, `unrestorable`, or (dry run of `repair`) damage to restore |
| `2` | could not measure: there is no readable `.emberdoor/install-state.json`. Nothing was touched |

A marketplace-mode install copies no files, so its record lists none and `uninstall` only reverts
the settings entries.

---

## `emberdoor migrate`

Brings what a project keeps under an earlier name of the plugin, or under the path of a checkout that
moved, to the present one. It is a preview unless you pass `--apply`.

```
emberdoor migrate [--dry-run | --apply]
```

Written with `--apply`, never through a link:

- each `deny` and `ask` rule on one of our tools, skills, agents or commands gets one equal rule under
  the present name, in the same settings file: the project's `settings.json` and
  `settings.local.json`, and your own `settings.json`. The old rule stays;
- a list there that refuses our server by name, such as `disabledMcpjsonServers`, gets the present name.
  While such a list is in a file the command does not write, or a settings file cannot be read, the
  server in `.mcp.json` keeps its former name;
- hook, MCP and `CLAUDE.md` entries of a local install point at this checkout.

The former content of each changed file is kept where git does not show it, and the command prints
where. With no such place, the file is not changed.

`allow` rules are only printed, as JSON under the present name: nothing is allowed until you add it
yourself.

Listed first, with file and line, for you to change: `deny` and `ask` rules that cannot be translated,
rules in the settings of folders inside the project, and hooks and agents of yours that name one of
our tools under its former name.

Only listed: the memory folders of our agents with both names, never copied; managed settings, names in `config.json`, `overrides.json` and `approvals.json`, and the
state folder, which keeps working under its name.

| Exit | Meaning |
|---|---|
| `0` | nothing left to do |
| `1` | something to do, or something left undone |
| `2` | wrong usage |

---

## `emberdoor profile [name]`

With no argument, lists the profiles found in `profiles/` with the id padded to 26 characters:

```
Available profiles:

  angular-spring-enterprise  Full-stack enterprise product: Angular frontend, Spring Boot services, relational database, strict gates.
  full                       Every stable plugin and emberdoor-workflow; the other incubating ones are enabled one by one. Use to explore Emberdoor; in a real project pick a narrower profile to keep discovery cheap.
  oss-library                A public library or tool: governance, documentation, semantic versioning, contributor workflow.
  pa-italia                  Software for the Italian public sector: AgID guidelines, accessibility obligations, reuse, procurement evidence.
  startup-mvp                Move fast without setting fire to the future: lighter gates, economics on, heavy process off.

Apply one with: emberdoor profile <id>
```

With a name, it merges the profile into `.claude/settings.json` — registering the `emberdoor`
marketplace, unioning `enabledPlugins`, and unioning the `allow`, `ask` and `deny` permission
lists — then merges the profile's `emberdoorConfig` into `.emberdoor/config.json`.

```
Applied profile "angular-spring-enterprise".
  plugins: emberdoor-core, emberdoor-dev, emberdoor-quality, emberdoor-ops, emberdoor-pmo, emberdoor-legal
  settings: .claude/settings.json

Restart Claude Code, or run /reload-plugins, for the change to take effect.
```

An unknown name prints `No profile "<name>".` and exits `1`. If `.claude/settings.json`,
`.claude/settings.local.json` or `config.json` is not a JSON object, the command names the file, writes
nothing and exits `1`. If it cannot tell under which name the marketplace is registered on this
computer, it writes nothing and exits `2`.

`--scale <id>` (or `--scale=<id>`) also writes `scale` into `.emberdoor/config.json` and enables the
plugins that scale lists in `profiles/scales.json` (`sme` and `enterprise` add `emberdoor-business`).
It is validated before anything is written: an unknown scale, or a missing `scales.json`, exits `1`
and leaves both files untouched. Without `--scale`, an existing `scale` is kept. `scales.json` is not
a context profile: the listing skips it and `emberdoor profile scales` exits `1`. See
[Profiles](/en/start/profiles/#scale-solo-sme-enterprise).

**A profile only tightens, in every project.** Fresh or initialised, `emberdoor profile` (and
`scripts/install.mjs --profile`) applies only what it can rank as tightening or neutral: plugins,
`ask` and `deny` rules, a `defaultMode` strictly stricter than the one `settings.json` already
names, a stricter `enforcement`, `lateralStrike` or `scale` (ranked with the
shipped `profiles/scales.json`), more protected paths (the two lists are combined), `outward` and
`irreversible` tool classes, switches turned on, and `indexTokenBudget`, `memoryRetrieval` and
`tokenBudgets`. Everything else is withheld: a lower level or scale, a switch turned off at any
depth (`growth.claimGuard`, `lateral.enabled`, `connectors.gate`, …), `read` or `local` tool
classes, a larger `handoffSummaryTokenBudget`, any key it cannot rank, every `allow` rule and any
other `defaultMode`. A fresh project therefore starts at `enforcement: "gate"` whatever the profile
asks for. It lists them under `Not applied` and prints, for `.emberdoor/config.json` and for
`.claude/settings.json`, the exact top-level keys with the JSON values that would apply them. You
make that edit yourself, in your editor: a Write to `config.json` from Claude Code is always asked
about, and `settings.json` is your own file. No flag, terminal or environment variable makes the
CLI apply them, because a program that drives the CLI can supply all three; there is no `--force`.
In an initialised project `EMBERDOOR_PROFILES_DIR` and a project-local `./profiles/` are ignored, so
the profile is always one Emberdoor shipped. Before writing anything, both refuse a root that is
your home directory (compared as real paths), a root whose `.claude/settings.json` resolves to your
user settings file, and a root with neither `.git` nor `.emberdoor/`: run them inside the repository
you want to configure. Listing the profiles (`emberdoor profile` alone) is never refused.
`guard-bash` rule `emberdoor-config-write` still denies, next to `emberdoor profile` or
`emberdoor uninstall`, a command that unexports `CLAUDECODE`, sets `EMBERDOOR_PROFILES_DIR`, passes
`--force` or wraps the CLI in a pseudo-terminal, as defence in depth only: it does not see a CLI
reached through a symlink, a variable, a glob or an escape, and the CLI does not rely on it.

### Profiles

| Profile | Plugins | `enforcement` |
|---|---|---|
| `angular-spring-enterprise` | core, dev, quality, ops, pmo, legal | `gate` |
| `oss-library` | core, oss, research, quality, dev | `gate` |
| `pa-italia` | core, legal, dev, quality, pmo, oss, economics | `gate` |
| `startup-mvp` | core, dev, economics, research | `warn` |
| `full` | every stable plugin and `emberdoor-workflow` | `gate`, with `indexTokenBudget: 6000` |

## Captured output

Every block below is produced by `site/scripts/gen-cli.mjs`, which runs the CLI in a throwaway project with an empty home directory and pastes stdout, stderr and the exit code. `emberdoor` stands for `node plugins/emberdoor-core/bin/emberdoor.mjs` (see the note at the top of this page). The throwaway directory is shown as `/home/me/project`.

### init, run twice

<!-- gen:init -->
```text
$ emberdoor init
Initialised Emberdoor state in .emberdoor
Stacks: none that this tool knows was found here.
Next: seed memory with the `emberdoor-init` skill, then run `emberdoor doctor`.
[exit 0]

$ emberdoor init
Repaired Emberdoor state in .emberdoor
Stacks: none that this tool knows was found here.
Next: seed memory with the `emberdoor-init` skill, then run `emberdoor doctor`.
[exit 0]
```
<!-- /gen:init -->

### memory

One fact and no correction candidates. `memory bogus` shows the usage line, which lists all four subcommands.

<!-- gen:memory -->
```text
$ emberdoor memory index
1/1 facts listed, ~69 tokens, 0 omitted.
[exit 0]

$ emberdoor memory search flyway
fact-0001  [decision/high]  Persistence layer uses Flyway, not Liquibase
[exit 0]

$ emberdoor memory search kubernetes
No match.
[exit 0]

$ emberdoor memory candidates
0 candidates pending.
[exit 0]

$ emberdoor memory prune
Prune candidates (nothing is deleted automatically):


Retire a fact by setting `expires`, not by deleting it: the history of a decision is part of its value.
[exit 0]

$ emberdoor memory bogus
Usage: emberdoor memory [index|search <query>|prune|candidates]
[exit 1]
```
<!-- /gen:memory -->

### runbooks

<!-- gen:runbooks -->
```text
$ emberdoor runbooks
deploy-production            Deploy to production
                             trigger: deploy, release to prod
[exit 0]
```
<!-- /gen:runbooks -->

### validate

`validate` exits `1` for an invalid artifact and also for a file it cannot read or parse (`Cannot read <path>: ...`) and for an unknown contract; the message tells them apart. A missing argument prints the usage line.

<!-- gen:validate -->
```text
$ emberdoor validate strike.v1 tmp/good.json
VALID against strike.v1
[exit 0]

$ emberdoor validate strike.v1 tmp/bad.json
INVALID against strike.v1:
  - #: missing required property "class"
  - #: missing required property "why"
  - #/mode: must be one of ["skip","scan"]
[exit 1]

$ emberdoor validate strike.v1 tmp/broken.json
INVALID against strike.v1: tmp/broken.json is not valid JSON
[exit 1]

$ emberdoor validate nope.v9 tmp/good.json
Unknown contract "nope.v9". Available: adr.v1, brief.v1, change-impact.v1, check-result.v1, compliance-check.v1, debug.v1, design.v1, engagement.v1, environment.v1, estimate.v1, evidence-index.v1, fact.v1, finding.v1, handoff.v1, handoff.v2, pack.v2, pack.v3, plan.v1, plan.v2, receipt.v1, requirement.v1, review.v1, review.v2, risk.v1, rules.v1, signal.v1, strike.v1, tenant.v1, tracker-item.v1, workpaper.v1
[exit 1]

$ emberdoor validate strike.v1
Usage: emberdoor validate <schema-id> <path-to-json>
[exit 1]
```
<!-- /gen:validate -->

### usage ingest

<!-- gen:usageIngest -->
```text
$ emberdoor usage ingest tmp/metrics.jsonl --wave w1 --workflow delivery
Recorded 1 usage event(s) from the otel source. Counts only; no prompt or tool content is read.
[exit 0]

$ emberdoor usage ingest tmp/metrics.jsonl
Already ingested (same content): otel source, nothing written.
[exit 0]

$ emberdoor usage ingest tmp/session.jsonl
Recorded 1 usage event(s) from the transcript source. Counts only; no prompt or tool content is read.
[exit 0]

$ emberdoor tokens
…
Measured usage (from OpenTelemetry metrics or transcripts you ingested)
  total                          in 2000  out 460  cache-read 13000  cache-write 450  cache-read ratio 0.841 [measured]
  session sess-1                 in 1200  out 340  cache-read 9000  cache-write 450  cache-read ratio 0.845 [measured]
  session sess-2                 in 800  out 120  cache-read 4000  cache-write 0  cache-read ratio 0.833 [measured]
  model claude-sonnet-5          in 2000  out 460  cache-read 13000  cache-write 450  cache-read ratio 0.841 [measured]
  wave w1                        in 1200  out 340  cache-read 9000  cache-write 450  cache-read ratio 0.845 [measured]
  workflow delivery              in 1200  out 340  cache-read 9000  cache-write 450  cache-read ratio 0.845 [measured]
  Cost: run the ai-spend-report aggregate script; with no pricing.json it prints <<UNPRICED>>.
[exit 0]
```
<!-- /gen:usageIngest -->

### Errors and exit codes

<!-- gen:errors -->
```text
$ emberdoor frobnicate
emberdoor — Emberdoor for Claude Code
…
[exit 1]

$ emberdoor usage
usage: emberdoor usage ingest <otlp-metrics.jsonl | transcript.jsonl> [--wave <name>] [--workflow <name>]
[exit 1]

$ emberdoor models
usage: emberdoor models audit [--agents <dir>]... [--registry <file>] [--classes <file>] [--scales <file>] [--today YYYY-MM-DD] [--json] | --diff <base> [--evals <file>]
[exit 1]

$ emberdoor models audit
could-not-measure: no agent files found (looked in plugins/*/agents and .claude/agents; pass --agents <dir>)
[exit 2]

$ emberdoor uninstall
No install record at .emberdoor/install-state.json: nothing to uninstall. Emberdoor cannot tell which files it wrote; none were touched.
[exit 2]
```
<!-- /gen:errors -->

### profile with an unknown name

<!-- gen:profile -->
```text
$ emberdoor profile no-such-profile
No profile "no-such-profile". Available: angular-spring-enterprise, full, oss-library, pa-italia, startup-mvp
[exit 1]
```
<!-- /gen:profile -->

## Limits

- Permission merging is additive. `emberdoor profile` never removes an entry you already had, which
  means applying two profiles in sequence leaves the union of both.
- Token figures are estimates at roughly four characters per token, not tokenizer output.
- `emberdoor profile` writes `.claude/settings.json`; it does not install plugins. Claude Code
  installs them when it next loads the settings.
