# 0006. Resolve configuration from global, team and local layers; local wins unless the team locks the key

<!-- adr.v1: number + title -->

- **Status:** accepted; four statements are superseded by ADR-0008 (no managed layer, no environment variable finds the global file, a tracked local file is read, the switchboard files are ungated under `enforcement: off`)
- **Date:** 2026-12-08
- **Deciders:** maintainer (decision D29 in `ROADMAP.md` §7.2, and the four decisions of 2026-12-08 listed under "Decisions taken", relayed by the coordinator)
- **Decision class:** one-way door (file names, the `locks` syntax and the open default become things users write into tracked and personal files; closing a default later breaks working setups)
- **Supersedes:** —
- **Superseded by:** ADR-0008, in part (2026-12-08): a managed layer exists above the team's locks, `XDG_CONFIG_HOME` and `%APPDATA%` find the global file, a tracked local file is ignored, and every layer file is gated ahead of both off-switches; the rest of this record stands
- **Review by:** M97 (security levels), which reads this model and settles open point 4

## Context

<!-- adr.v1: context -->

An Emberdoor project has one configuration file, `.emberdoor/config.json`, tracked by git and read by
`readConfig` (`plugins/emberdoor-core/lib/emberdoor.mjs:247`) over the built-in defaults
(`configDefaults`, `:176`; validation in `CONFIG_RULES`, `:208`). Nothing personal exists: a
preference one person wants is a commit everyone receives. On 2026-12-08 the maintainer decided
(D29, memory fact-0036) that Emberdoor must work for teams, with three user-facing layers over the
framework defaults, and M95 requires this record before any code. In the maintainer's words, local
configurations "serve to override the framework's and must not be tracked", and Emberdoor "must also
carry global, team and local-per-user configurations".

What the code does today, read on 2026-12-08:

- **Governing directories.** `policyChain` (`emberdoor.mjs:41`) returns every `.emberdoor/` from the
  working directory up to the outermost repository; `gatePolicy` (`:86`) lets each one vote and takes
  the strictest value (memory fact-0026). It joins six settings: `enforcement`, `protectedPaths`,
  `secretScan`, `readBeforeWrite`, `connectors` and `scale`. `guard-bash`, `guard-write` and
  `connector-gate` use it. Running `policyChain` inside this record's own worktree returns two
  directories, the worktree and the main checkout above it.
- **Other readers.** `stop-verify` (`hooks/stop-verify.mjs:37`), `subagent-firewall` (`:21`),
  `strike-check` (`:39`), `session-start`, `prompt-context`, `lateral-inject`, `session-end` and the
  MCP server read `config(projectRoot(cwd))`: the nearest root alone, with no join. Two plugin hooks
  carry their own copy of the reader (`emberdoor-growth/hooks/guard-claims.mjs:399`,
  `emberdoor-business/hooks/action-ledger.mjs:163`).
- **Writes to the switchboard.** `guard-write` always asks for a write to `.emberdoor/config.json`,
  `overrides.json` or `approvals.json`, with no override (`hooks/guard-write.mjs:110`). `guard-bash`
  denies shell writes to them (`lib/switchboard-write.mjs:61`, whose header lists the forms it
  cannot see), but honours an override for that very rule (`hooks/guard-bash.mjs:256`, issue #169).
  Both run after two early exits: no governing `.emberdoor/`, and `enforcement: "off"`
  (`guard-write.mjs:65`, `:67`). The hooks are registered for `Bash`, `PowerShell`,
  `Write|Edit|NotebookEdit` and `mcp__.*` (`hooks/hooks.json`) and start in every session in which
  the plugin is enabled, initialised project or not.
- **Writers.** `emberdoor init` writes the file and four `.gitignore` entries (`bin/emberdoor.mjs:96`,
  `:117`). `emberdoor profile` reads `config(ROOT)`, merges what tightens (`lib/profile-guard.mjs:160`)
  and writes the whole result back (`bin/emberdoor.mjs:779`, `:783`).
- **Metrics.** Gates append events to `.emberdoor/metrics/events.jsonl`; a gate that exits because
  `enforcement` is `off` records nothing, and `emberdoor gates report` reads only `kind` and `gate`
  (`lib/gates-report.mjs`).
- **Strictness orders** live in three places: `STRICTNESS` (`emberdoor.mjs:58`), `ORDERS` and the
  allow-list in `profile-guard.mjs` (`:88`), and `profiles/scales.json`.

Claude Code's own layering, read from the official documentation on 2026-12-08
(`https://code.claude.com/docs/en/settings.md`, `permissions.md`, `managed-settings.md`):

| Claude Code scope | File | Emberdoor layer in this record |
|---|---|---|
| User | `~/.claude/settings.json` | global |
| Shared project | `.claude/settings.json`, committed | team |
| Project local | `.claude/settings.local.json`, kept out of git | local |
| Managed | `managed-settings.json` in a system directory, MDM, or server-managed | none |

Its precedence, highest first, is managed, command line, project local, shared project, user. Lists
merge instead of overriding. A permission denied at any scope cannot be allowed by another.
`permissions.allow` rules from the committed file wait for workspace trust. A local settings file
that is tracked in git, or whose `.claude` is a symbolic link, is treated as supplied by the
repository. Claude Code keeps the local file out of git through the user's global git excludes, and
in a worktree it uses the file at the main checkout's root.

Constraints treated as fixed (not decided here):

- The CLI never widens permissions automatically, and no trust is placed in a TTY, a flag or an
  environment marker (fact-0025).
- An enforcement level never disables a gate whose own flag says it is on (fact-0009).
- The kernel has no runtime dependency (fact-0002). Gates fail closed.
- No Emberdoor gate is armed by installing the plugin: a project that never ran `emberdoor init` has no
  gate on its own work (`emberdoorInitialised`, `emberdoor.mjs:1154`).
- Shell-write coverage of the configuration files is M82's corpus.

## Decision drivers

<!-- adr.v1: drivers[] -->

Weights are the author's assessment (solution-architect, 2026-12-08). The maintainer did not set
weights; the maintainer chose the option directly, and the choice shows that D3 weighs more for the
project than the author assumed.

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | An agent, or a person by accident, creates or edits the untracked local file or the machine-level global file, in a project whose team file says nothing about locks → no gate setting ends below the team layer's position → gate keys loosened without a tracked act: 0 keys | Security | 30 |
| D2 | A team lead shares policy and bounds personal change → the six statements of D29 (three layers; local untracked; nearest layer wins; per-key team locks; loosening only by a person; origin inspection) hold with no further component → statements satisfied: 6 of 6 | Functional suitability | 20 |
| D3 | One person changes a setting for themselves in one project → tracked files they must edit: 0 files for a preference key, at most 1 one-off team edit per released gate key | Interaction capability | 15 |
| D4 | A person or a lead asks why a value is in effect → one command shows the origin of 100% of effective keys and 100% of refused personal values with the reason, and the rules needed to predict a value number at most 4 rules | Interaction capability | 10 |
| D5 | A project holding only today's `.emberdoor/config.json` upgrades → keys whose effective value differs before and after, over the fixture corpus: 0 keys | Compatibility | 10 |
| D6 | The change lands in the reader every gate depends on → existing tests whose expectations must change: 0 tests; kernel modules that parse a layer file afterwards: 1 module | Maintainability | 10 |
| D7 | A gated tool call resolves its configuration → added wall time for reading the layer files: at most 5 ms at p95 | Performance efficiency | 5 |
| | | **Total** | **100** |

By characteristic: Security 30, Interaction capability 25, Functional suitability 20 (the three
above 15), Compatibility 10, Maintainability 10, Performance efficiency 5. Reliability, Flexibility
and Safety carry 0.

## Considered options

<!-- adr.v1: options[] -->

The options differ on two structural axes: the consistency rule between layers (strictest vote, or
nearest layer wins) and the failure mode (what a new, unreviewed personal file can do in a project
that changed nothing).

### Option A — Keep one tracked file and "strictest wins" (extend what exists)

No global or local file. Everything stays in `.emberdoor/config.json`; personal needs are commits or
entries in the tracked, expiring `overrides.json`.

- **Pros:**
  - No new file an agent could write and nobody would review: the untracked surface stays at 0 files.
  - Nothing to build, migrate or explain; fact-0026 stays as written.
- **Cons:**
  - Structurally cannot satisfy D29: there is no personal layer, so 3 of its 6 statements fail.
  - Every personal preference is a commit for the whole team, or is not possible.
- **Cost:** build: none · run: none · reverse in 12 months: none. Person-days are not estimated in the
  repository.

### Option B — Three layers that all vote; the strictest wins; no locks

Global, team and local are read for every governing directory. For a gate setting the strictest of
the three wins; for a preference the nearest layer wins. There is no lock syntax: a personal layer
can tighten a gate and can never loosen one.

- **Pros:**
  - Fail-closed by construction: no personal file can lower a gate, so D1 holds with no lock to forget.
  - The smallest build: the join `gatePolicy` already has, applied to two more files.
- **Cons:**
  - A team cannot leave a gate to its members and cannot pin a preference: no per-key lock.
  - The local layer cannot "override the framework's" for any gate setting, which is the maintainer's stated purpose for it.
- **Cost:** build: resolver, write gates, `init`, `doctor`, inspection command, without the lock
  logic · run: 3 file reads per session per hook call · reverse: low; adding locks later is additive.

### Option C — The nearest layer wins for every key; only a team lock binds a personal layer (decided)

The order is defaults, global, team, local, key by key, for gate keys and preferences alike. The
team file may carry `locks`. A key the team did not lock is the person's to set: the local layer
may lower any such gate, `enforcement: "off"` included. "The model as decided" specifies it.

- **Pros:**
  - The local layer does what the maintainer asked of it: any unlocked setting changes for one person with 0 tracked edits.
  - One rule for every key, and one way to bind it (a lock), which is the model D29 recorded.
- **Cons:**
  - On the day it ships, every existing project gains an untracked file that can lower every gate the team has not locked, and nothing in git shows it (D1 holds only where a team writes locks).
  - A gate key added by a later Emberdoor release is unlocked in every project until each team locks it.
- **Cost:** build: slices S1 to S10 below, about nine kernel modules touched and two new ones · run: 3
  file reads per session per hook call, measured at 0.08 ms p95 · reverse: high; closing the default
  later breaks every local file that relied on it.

### Option D — Nearest layer wins for preferences; gate keys bind unless the team releases them (ranked first by the author; not chosen)

Same files and order as Option C, with the default reversed for gate keys: a gate key is held at
the strictest of the layers unless the team file releases it to the local layer; the global layer
never lowers a gate; no personal layer can set `enforcement: "off"`.

- **Pros:**
  - A project that changes nothing is exactly as hard to loosen after the upgrade as before: the right to loosen personally is itself granted by a tracked, reviewable edit (D1).
  - One compromised or mistaken global file lowers 0 gate keys in any project.
- **Cons:**
  - A person cannot lower a gate for themselves until the team file releases that key: one tracked edit per key, which is not what the maintainer wants from a local layer (D3).
  - Two defaults to learn, one per key class (D4).
- **Cost:** build: as Option C · run: as Option C · reverse: low; opening the default later is one
  constant and breaks no file.

## Scoring

Scores 0–5 are the author's assessment. 4 and 5 carry an evidence pointer.

| Driver | Weight | A | B | C | D |
|---|---|---|---|---|---|
| D1 | 30 | 5 | 3 | 1 | 3 |
| D2 | 20 | 0 | 1 | 3 | 3 |
| D3 | 15 | 0 | 1 | 3 | 2 |
| D4 | 10 | 3 | 3 | 3 | 2 |
| D5 | 10 | 5 | 3 | 3 | 3 |
| D6 | 10 | 5 | 3 | 2 | 2 |
| D7 | 5 | 5 | 4 | 4 | 4 |
| **Weighted total** | **100** | **305** | **235** | **235** | **270** |

Evidence: D1/A, D5/A, D6/A, D7/A: the tree as it is; `readConfig` opens one path
(`emberdoor.mjs:247`) and no file under `plugins/` names a local or global layer (the first line of
the fitness function below prints nothing). D7/B, C, D: reading, `lstat` and parsing three copies
of this repository's `config.json` 2,000 times took 0.037 ms at p50, 0.081 ms at p95 and 0.196 ms
at p99 (Node v26.13.1, macOS, 2026-12-08; a `process.hrtime.bigint()` loop over
`fs.lstatSync` + `fs.readFileSync` + `JSON.parse`); not measured on Windows or Linux, hence 4 and
not 5. Every 1, 2 and 3 is unevidenced: nothing of B, C or D is built, and the tests of slices S1
to S5 are the spike. C scores 1 on D1 because it meets the measure only where a team adds locks,
which is not part of the option.

**The decided option is not the one with the highest total.** Option A leads (305) because it is the
only option already built and because not adding files adds no surface; it cannot provide the
layers D29 decided and is disqualified. Among the options that satisfy D29 the author's weights
rank D (270) above C (235). The maintainer chose C on 2026-12-08: a local layer that needs the
team's permission to change a gate is not the local layer the project wants. The 35 points between
C and D are the security the decision trades for that, and "Consequences" states it plainly.

**Sensitivity**, on C against D:

- Top-weight flip by characteristic (Security 30 and Interaction capability 25 exchanged, so D1
  weighs 25, D3 18 and D4 12): D 265, C 245, B 229, with A at 286. C is at 92% of D, inside the
  10% tie band.
- Top-weight flip by driver, as ADR-0004 computed it (D1 at 20, D2 at 30): D 270, C 255, B 215,
  with A at 255. C is at 94% of D, again inside the tie band.
- Score haircut (every unevidenced non-zero score lowered by one): A 295, D 175, B 140, C 140.
- The two flips put C and D inside the tie band, so the choice between them is a **values
  decision**, not a technical one, and it was taken by the person who owns the values. C overtakes
  D outright when D3 and D4 together weigh more than twice D1.

## Decision outcome

<!-- adr.v1: decision -->

We will resolve Emberdoor configuration from four layers (built-in defaults, a global file per machine, the tracked team file `.emberdoor/config.json` and an untracked local file `.emberdoor/config.local.json`), the nearest layer that sets a key winning for every key, with a lock in the team file as the only thing that binds a personal layer, because one person must be able to change any setting the team did not lock with 0 tracked edits (D3).

### Decisions taken

Taken by the maintainer on 2026-12-08, after reading the first version of this record:

1. For gate keys the local layer always wins, except for keys the team explicitly locks.
2. A gate key the team file does not mention is free: a person may loosen it locally. The team locks
   what it wants to impose.
3. A personal layer, local or global, may always set `enforcement: "off"`, unless the team locks
   `enforcement`. A lock is the only thing that binds a personal layer.
4. The global file is `~/.config/emberdoor/config.json` under the operating system's account home,
   with no environment override.

Also decided the same day: the file names of K1; preferences resolve nearest layer first; the lock
syntax lives in the team file only; `overrides.json` and `approvals.json` stay team-only; a tracked
local file makes `emberdoor doctor` exit 1; Emberdoor has no managed layer; the local layer is one per
working tree.

Two things follow from the order of D29 and are stated where they apply. Decision 3 acts through
K2: a global `off` takes effect only where no team file sets `enforcement`. And K5 departs from
"one local layer per working tree" in one case, a directory nested inside another governing
directory, for the reason K5 gives; open point 8 puts that departure before the maintainer.

### The model as decided

**K1. Files.**

| Layer | Path | Tracked | Written by |
|---|---|---|---|
| defaults | `configDefaults()` in the kernel | n/a | Emberdoor releases |
| global | `HOME/.config/emberdoor/config.json` | no (outside every repository) | the person |
| team | `.emberdoor/config.json` (today's file, unchanged) | yes | the team, by commit; `emberdoor init`; `emberdoor profile` |
| local | `.emberdoor/config.local.json` | never | the person |

`HOME` is the account's home directory as the operating system reports it
(`os.userInfo().homedir`), on macOS, Linux and Windows alike; on Windows the path is
`C:\Users\NAME\.config\emberdoor\config.json`. No environment variable moves it (not `HOME`,
`USERPROFILE`, `XDG_CONFIG_HOME`, `APPDATA` or `CLAUDE_CONFIG_DIR`): the Node documentation states
that `os.homedir()` reads `HOME` or `USERPROFILE` first while `os.userInfo().homedir` "is provided
by the operating system" (`https://nodejs.org/api/os.html`, read 2026-12-08), and
`profile-guard.mjs:53` already relies on that difference. If the account has no home entry
(`os.userInfo()` throws), no global layer is read and the inspection command says so. Under WSL the
Linux account and the Windows account have different global files. The global directory is never
named `.emberdoor`: `policyChain` would take `HOME/.emberdoor/` for the governing directory of every
directory under the home directory that is outside a repository. All four are strict JSON.

**K2. Precedence.** For every key, gate or preference, the value in effect is the one from the
nearest layer that sets it: local, else team, else global, else the default. The global layer sits
below the team layer, as D29 orders them: a global value takes effect only for a key no governing
team file sets. So a global `enforcement: "off"` switches gates off in a project whose team file
does not set `enforcement`, and does nothing in a project whose team file sets it (the file
`emberdoor init` writes does); the local file switches them off in either. A global value stricter
than the team's is shadowed by the team's as well: a person who wants a tightening to hold in one
project writes it in that project's local file.

**K3. Locks.** One reserved key, `locks`, valid in the team file only, maps a dotted key to one of
two values:

```json
{
  "enforcement": "gate",
  "secretScan": true,
  "indexTokenBudget": 4000,
  "locks": {
    "enforcement": { "min": "warn" },
    "secretScan": "locked",
    "indexTokenBudget": "locked"
  }
}
```

- `"locked"`: the key is held at the team's position (its value, or the default when it sets
  none). For a key with a strictness order that is a minimum: a personal layer may be stricter,
  never looser. For a key without an order it is a fixed value.
- `{ "min": VALUE }`: only for a key with a strictness order; a personal layer may go down to
  `VALUE` and no further. In the example the team runs at `gate` and a member may choose `warn`,
  never `off`.

A key absent from `locks` is free. Which of "minimum" and "fixed" applies is decided by the key
registry, not by the lock's author. An unknown key or an unknown lock value is reported and reads
as `"locked"`. `locks` in a personal layer is ignored and reported. No syntax forbids tightening a
gate ("a stricter personal value is always accepted", D29). **Interaction with decision 3:** with
`"enforcement": "locked"` on a team value of `gate`, no personal file can produce `warn` or `off`;
with `{ "min": "warn" }`, none can produce `off`; with no lock on `enforcement`, a personal layer
switches off, under K2, every gate that reads `enforcement`. For those gates nothing else stands
between a personal layer and the gate: not the key's kind, not the layer it sits in. Two gates do
not read `enforcement` and are outside this sentence: `strike-check`, governed by `lateralStrike`
(itself an unlocked gate key unless the team locks it), and the engagement gate of ADR-0004, which
ignores every enforcement level (open point 5).

**K4. Lists.** A list key follows K2 like any other: the nearest layer that sets it supplies the
whole list, exactly as a team list replaces the default list today. A local `protectedPaths` can
therefore drop entries. Under a lock, a restricting list (`protectedPaths`,
`connectors.toolClasses.outward` and `.irreversible`) only grows: the team's list plus the
personal entries; an exempting list (`connectors.toolClasses.read` and `.local`) stays the team's.
This differs from Claude Code, whose lists always merge, because a merged list could never be
loosened and decision 2 says an unlocked gate key can be.

**Key registry** (from `CONFIG_RULES`, `profile-guard.mjs` and `gatePolicy`, held in one module):

| Key | Kind | Stricter means |
|---|---|---|
| `enforcement` | gate | `off`, then `warn`, then `gate` |
| `lateralStrike` | gate | `off`, then `warn`, then `block` |
| `secretScan`, `readBeforeWrite`, `verifyOnStop`, `connectors.gate`, `lateral.enabled`, `growth.claimGuard`, `business.actionLedger` | gate | `true` |
| `handoffSummaryTokenBudget` | gate | a smaller number |
| `scale` | gate | later in `profiles/scales.json` `order`; an unknown id ranks strictest |
| `protectedPaths`, `connectors.toolClasses.outward`, `.irreversible` | gate, restricting list | more entries |
| `connectors.toolClasses.read`, `.local` | gate, exempting list | fewer entries |
| `indexTokenBudget`, `memoryRetrieval.*`, `tokenBudgets` | preference | no order; a lock fixes the value |

The kind decides only what a lock means and what the inspection command calls "loosened". It does
not change precedence.

**K5. Nested governing directories (fact-0026, restated).** "Strictest wins" now describes how the
**team layers** of nested governing directories combine, and their locks. A session resolves in
this order:

1. *Team position.* For each of the six settings `gatePolicy` joins today, the team position is
   the strictest of every governing directory's vote, where a directory votes its team value or,
   when its team file does not set the key (or does not exist), the default. Union for
   `protectedPaths`, as today. For any other key it is the nearest root's team value or the
   default, as today.
2. *Locks.* A lock in any governing directory's team file binds. `"locked"` puts the floor at the
   team position of step 1; `{ "min": VALUE }` puts it at `VALUE`; several locks on one key give
   the strictest floor.
3. *Personal layers.* One local file is read, the one of the **outermost** governing directory,
   and the one global file. The candidate value is the local value if the local file sets the key;
   else the team position if any governing team file sets the key; else the global value; else the
   default.
4. *Bound.* With no lock the candidate is the value in effect. With a lock it is the stricter of
   the candidate and the floor (for a key without an order, the team position).

An override or approval still counts only when every governing directory carries it. Worked
example: in this record's worktree `policyChain` returns the worktree and the main checkout. Their
two team files are joined strictest-wins; the local file read is the main checkout's; a local file
inside the worktree is not read.

Step 3 reads the outermost directory's local file, and no other, because fact-0026 exists for the
case that "anything below an initialised project could have been planted" (`emberdoor.mjs`,
`gatePolicy`). A cloned repository, a submodule or an extracted archive can carry a
`.emberdoor/config.local.json`; if the nearest one were read, `git clone` followed by `cd` would
switch every unlocked gate off without one gated write. A local file below the outermost governing
directory is reported by `emberdoor doctor` as not read. For git worktrees this means: a worktree
created inside the main checkout (Claude Code's own `.claude/worktrees/`) uses the main checkout's
local file, as Claude Code does with its local settings; a worktree created elsewhere has its own
and starts without one. The hooks that read `config(projectRoot(cwd))` take the team value of
their own root, as today, and then the same single local file and global file as step 3; that
they do not join team layers across directories is today's behaviour (see "Defects found").

**K6. Binding requirements on configuration writes.** Under K2 and K3 any unlocked gate is one
file edit away from off, so the write gate on the configuration files is the only barrier between
an agent and switched-off gates. These are requirements, each with a test in the fitness table:

- **R1. Every layer, every session.** An agent write to the local file or the global file is gated
  in every session in which the plugin's hooks run: `guard-write` asks for `Write`, `Edit` and
  `NotebookEdit`; `guard-bash` denies every shell and PowerShell write form of M82's corpus. The
  check runs before both early exits, so it applies with no governing `.emberdoor/` and with
  `enforcement` at `off`, whatever layer set it. The team file, `overrides.json` and
  `approvals.json` keep today's gate and additionally stay gated when `off` comes from a personal
  layer.
- **R2. Creating is editing.** The match is on the path, so writing a local or global file that
  does not exist yet is gated exactly like changing one. Both files are also matched by identity
  (resolved path, device and inode), so a link to one, or a link in its place, is the file.
- **R3. No override reaches a configuration write.** Issue #169 is fixed before any layer is read:
  an entry in `overrides.json` for `emberdoor-config-write` opens nothing, and the deny message no
  longer suggests one. No override and no approval applies to a write to any configuration file,
  in either guard. The one switch left is the one R1 names: the team file, `overrides.json` and
  `approvals.json` are ungated while the team file itself sets `enforcement` to `off` (open
  point 4).
- **R4. Loosening is printed on every run.** `emberdoor doctor` and `emberdoor config show --origin`
  print one line for every gate key a personal layer set below the team position, on every run,
  naming the layer.
- **R5. The session says so.** At each session start the person is told when a personal layer has
  lowered any gate key, and in a separate, first line when the effective `enforcement` is `off` or
  `warn` because of a personal layer. `session-start` prints this even when gates are off.
- **R6. The log cannot be read as "gates were on".** `session-start` appends one event per session
  with the effective `enforcement` (`gate`, `warn` or `off`) and the layer that supplied it
  (`default`, `global`, `team` or `local`), a closed vocabulary. `emberdoor gates report` prints the
  number of sessions at each level above its counts, says "not recorded" for a log that carries no
  such event, and never prints block counts without that line.
- **R7. Writers read the team layer alone.** `emberdoor profile` and every other writer read and
  write the team file only, so a personal value is never copied into the tracked file. No CLI
  command writes a personal layer (fact-0025).
- **R8. No environment variable finds a layer.** Tests supply a global file to a hook subprocess
  with a test-only `node --import` preload that replaces `os.userInfo`.

What a hook can and cannot enforce for the global file. The hooks start in every session where
the plugin is enabled, so R1 holds in a project that never ran `emberdoor init`: the hook gives an
opinion on that one path and stays silent on everything else there. In such a project it records
no metric, because recording would create a `.emberdoor/` directory. A hook cannot enforce R1:

- in a session where emberdoor-core is not enabled, where hooks are disabled, or on a Claude Code
  version or another harness in which the event does not fire (the M95 preflight reports the
  version case);
- on a write that is not a tool call of the session: the person's editor, a program started
  outside the session, another agent;
- on a file write made through an MCP tool: `mcp__.*` calls reach `connector-gate`, which
  classifies tools and does not read file paths;
- on a shell form outside M82's corpus, which `switchboard-write.mjs` lists: a name assembled
  inside an interpreter, a script file or Makefile, an archive whose members name the file, a git
  command that rewrites files wholesale;
- when the hook exceeds its 15 s timeout (`hooks.json`; `guard-bash.mjs` notes that a gate which
  outlasts it lets the call through).

**K7. Git.** `emberdoor init` adds `.emberdoor/config.local.json` to the project's `.gitignore`
(tracked, so every clone is covered; Claude Code uses the user's global excludes instead) and
never creates the local file. `emberdoor doctor` fails (exit 1) when the local file exists and is
tracked or not ignored, with the fix `git rm --cached .emberdoor/config.local.json`; it reports
could-not-measure (exit 2) when git cannot answer in a repository. `session-start`, which already
runs git, prints the same line. Gates do not run git, so a tracked local file is read like any
other until someone runs `doctor`.

**K8. Inspection.** `emberdoor config show [--origin] [--strict] [--json] [--global-file PATH]`:

```text
layers
  global  /home/ada/.config/emberdoor/config.json   ok
  team    .emberdoor/config.json                    ok
  local   .emberdoor/config.local.json              ok
governing directories: 1

key                       value    origin  lock        note
enforcement               "warn"   local   min "warn"  loosened: team "gate"
readBeforeWrite           false    local   free        loosened: team true (default)
secretScan                true     team    locked      refused: local false (locked by the team file)
protectedPaths            5 globs  local   free        loosened: 2 team entries dropped
indexTokenBudget          4000     team    locked      refused: local 9000 (locked by the team file)
memoryRetrieval.maxFacts  12       local   free        shadowed: global 20

loosened: 3   refused: 2   shadowed: 1   unreadable layers: 0
```

One line per registry key. Three words describe a personal value:

- **loosened**: a gate key whose value in effect is less strict than the team position, because a
  personal layer set it. Allowed for an unlocked key; always printed (R4).
- **refused**: a personal value Emberdoor does not apply: below the floor of a lock, a locked
  preference, `locks` in a personal layer, a wrong type, an unknown key. The file disagrees with
  the policy, so the command fails.
- **shadowed**: a value that loses by K2 and needs no action, such as a global value for a key the
  team or the local file also sets. Shown, never a failure.

`origin` is `default`, `global`, `team` or `local`; with more than one governing directory the
directory is appended after `@`. `--json` prints `{ "format": 1, "layers": [], "governing": [],
"keys": [], "summary": {} }`, each key carrying `key`, `kind`, `value`, `origin`, `lock`,
`loosened`, `refused[]` and `shadowed[]`; it is a CLI output with a format number, not a contract
schema. `--global-file` inspects a named file as the global layer and says so in the first line;
no hook honours it. Exit codes:

| Code | Meaning |
|---|---|
| 0 | every layer file that exists was read and no personal value was refused; loosened keys are printed and do not change this without `--strict` |
| 1 | a personal value was refused, or `--strict` and at least one key is loosened; a shadowed value never causes 1 |
| 2 | a layer file exists and could not be read (invalid JSON, not an object, a linked local file, a permission error); 2 wins over 1, and missing input never yields 0 |

`emberdoor doctor` prints the loosened lines (R4) without failing on them, fails on every refused
value, and reports an unreadable layer as could-not-measure.

**K9. Overrides, approvals, profiles, scales.** `overrides.json` and `approvals.json` are not
layered: both stay single, tracked team files, and no personal variant is read. An override is
the reviewed, expiring exception to one rule; an untracked approval would let one person attest
alone. `emberdoor profile` keeps writing only what tightens, to the team file, and never writes or
removes a lock. `scale` is a gate key ranked by `scales.json`. Security levels (M97, ADR-0005)
will be gate keys in the same registry.

**K10. Unreadable and linked files.** An unreadable team file falls back to the defaults, as
today. An unreadable personal file contributes nothing and is reported. A local file that is a
symbolic link is not read and is reported as unreadable: its target is a path the write gate
would have to know. The global file may be a link (dotfile managers) and is gated at its resolved
target as well (R2).

**K11. Migration.** `.emberdoor/config.json` is the team layer, at the same path, unchanged. A project
with no local file, on a machine with no global file, resolves to the configuration it has today,
key for key, including the issues `emberdoor doctor` prints: steps 1 and 2 of K5 are today's
`gatePolicy`, and steps 3 and 4 have nothing to apply. A team value below the framework default is
allowed, as it is today. An older Emberdoor reading a team file with `locks` reports one unknown
setting and ignores personal files.

**Where Emberdoor differs from Claude Code, and why.**

| Claude Code | Emberdoor | Why |
|---|---|---|
| Names: user, shared project, project local | global, team, local, in the same order and with the same tracked or untracked status | the maintainer's words in D29; "project" in Emberdoor already means a governing directory |
| Managed layer above everything | none; a lock in the team file is the only bound | no administrator channel exists for a plugin |
| Lists merge across scopes | the nearest layer's list wins, unless locked | decision 2: an unlocked gate key can be loosened |
| A denial at any scope cannot be undone by another | a local value undoes a team gate unless locked | decision 1 |
| Capability from the repository waits for a trust dialog | no dialog; a repository's team file applies | a hook cannot show one; an uninitialised repository has no gates either |
| Local file ignored through the user's global git excludes | entry in the project's `.gitignore` | covers every clone, including people who never ran `init` |
| `CLAUDE_CONFIG_DIR` moves the user directory | no environment variable moves the global file | an environment a repository can set must not hide a layer |

### Threat model of the decided model

| Threat | What it can do | What stops or shows it |
|---|---|---|
| An agent writes or creates the local file | switch off every gate the team did not lock, for that checkout | R1 to R3 are the only barrier; R4 to R6 show it afterwards. A team lock is the only bound |
| An agent writes the global file, from any project | lower every gate a project's team file neither sets nor locks, in every such project on the machine | R1 in every session; the origin column; K2 limits it to keys no team file sets |
| A shell form outside M82's corpus, or an MCP file tool, writes either file | the two rows above, ungated | nothing stops it; R5 tells the person at the next session start, R6 records the level |
| A repository ships a team file that is loose (`enforcement: "off"`, no locks) | run that repository with gates off for whoever clones it | this is today's behaviour and is not new: the team file sets team values, and a value below the default is allowed. A cloned repository with no `.emberdoor/` has no gates either. `session-start` states the level; a person who wants gates there sets them in the local file. A team file cannot lower another project, and it cannot lower below a lock an enclosing governing directory holds |
| A repository ships a team file to shadow a person's global tightening | make a stricter global value ineffective in that repository (K2) | printed as shadowed; the local file is the place for a tightening that must hold |
| A cloned repository, submodule or archive below the project carries a local file | nothing: only the outermost governing directory's local file is read (K5) | `doctor` reports the unread file |
| The repository that is itself the outermost directory ships a tracked local file | what its own team file could do anyway, minus what it locks | K7: `doctor` exit 1 and the `session-start` line; gates cannot tell |
| A local file tracked by mistake | one person's loosening applies to everyone who pulls, labelled "local" | K7; `doctor` in CI on a clean checkout catches it |
| A symbolic link in place of the local file | nothing: not read (K10) | reported as unreadable, exit 2 |
| An environment variable redirects a layer | nothing: none is read | K1, R8 |
| Path aliases on Windows (8.3 short names, alternate data streams, junctions) | not verified | open point 2 |

## Consequences

<!-- adr.v1: consequences.positive / .negative / .risks -->

**Positive**

- D3: one person changes any setting the team did not lock, gate or preference, with 0 tracked edits.
- D2: all 6 statements of D29 hold as recorded.
- D4: one command prints the origin of every effective key and every refused value; four rules
  predict a value (K2, K3, K4, K5).
- D5: a single-file project resolves to the same configuration as today (0 keys differ), checked by
  an oracle test.
- D6: one kernel module parses layer files, and one key registry replaces the three places that
  hold a strictness order today.

**Negative**

- We accept Security at "any person, and any agent that gets one ungated write to a personal file,
  can lower or switch off every gate the team did not lock, with nothing in git to show it" in
  exchange for Interaction capability at "0 tracked edits to change any unlocked setting".
- The only barrier between an agent and switched-off gates is the write gate on the configuration
  files (K6). That gate has documented blind spots, and for an untracked file git no longer shows
  what slipped through; R4 to R6 detect, they do not prevent.
- A team that writes no locks imposes nothing. After this ships, "the team file says `gate`" means
  "gates are on for people who did not choose otherwise".
- The author's matrix ranks this option below Option D (235 against 270) and below doing nothing
  (305); the difference is the measured price of the decision.
- A global tightening does not hold against a team file that sets the same key (K2).
- A loosening in the main checkout's local file applies in every worktree nested inside it,
  agent-created `.claude/worktrees/` included (K5).
- An unreadable personal file is ignored and reported, in both directions.
- Gates cannot tell a tracked local file from an untracked one; only `doctor` and `session-start` can.

**Risks**

| Risk | Detection signal | Mitigation | Owner |
|---|---|---|---|
| An agent lowers gates through a write the gate does not see | a loosened or `off` line at session start that the person did not make (R5); sessions at `off` in `emberdoor gates report` (R6) | team locks; M82's corpus; the limit is published with M89 | maintainer |
| A member lowers gates and the team never learns (R33) | only on the member's machine: R4 and R5. A clean CI checkout has no local file and cannot see it | lock what must hold; nothing reports one member's choice to the team | maintainer |
| The plugin hooks with their own reader read the team file while the kernel reads layers | the parity test of slice S9 fails | S4 to S9 ship in one release | maintainer |
| `emberdoor profile` copies a personal value into the tracked file | the R7 test fails | writers read the team layer alone | maintainer |
| A new gate key ships and no team has locked it | the release notes list it; `config show` prints its lock as `free` | the changelog names every new gate key under a fixed heading | maintainer |
| The session-start line is not seen by the person | open point 3 | the slice verifies the user-visible hook field before S7 merges | maintainer |

## Fitness function

The check that fails when this decision is silently violated (run from the repository root). It
exits 0 on today's tree (run on 2026-12-08):

```bash
test -z "$(grep -rlE 'config\.local\.json' plugins scripts --include='*.mjs' | grep -v '/test/' | grep -vE '^plugins/[^/]+/lib/config-layers\.mjs$')" \
  && ! grep -nE 'process\.env' plugins/emberdoor-core/lib/config-layers.mjs 2>/dev/null \
  && node --test --test-name-pattern='config layers' 'plugins/*/test/*.test.mjs'
```

The first line fails if any module other than the resolver names the local file (the guards import
the name). The second fails if the resolver reads an environment variable. The third runs every
test whose name starts with `config layers`. Until M95 builds the resolver, lines two and three
pass because nothing matches; the decision is implemented when the tests below exist and pass.
One named test per decision, each written before its code:

| Decision | Test (name starts with `config layers:`) | It fails when |
|---|---|---|
| K1 | `layer paths on posix and win32; never under .emberdoor; no environment variable` | a layer moves, or `policyChain` can return the global directory |
| K2 | `every key: local, then team, then global, then default` (loops over the registry) | a key resolves in another order |
| K2, decision 3 | `enforcement off from local, and from global when no team file sets it, takes effect without a lock` | a personal layer is bound by anything but a lock |
| K3 | `locked and min: no personal value goes below the floor; invalid entries read as locked; locks outside the team file ignored` | a lock is misread open |
| K4 | `an unlocked list is replaced by the nearest layer; a locked restricting list only grows` | list handling drifts |
| K5 | `nested directories: team values and locks join strictest; only the outermost local file is read` (generated cases) | a nested team file or a planted local file lowers a gate |
| R1 | `Write, Edit, NotebookEdit and the M82 shell corpus on the local and the global file: with no .emberdoor, with enforcement off from each layer` | an agent write goes ungated |
| R2 | `creating either file, and writing through a link to it, is gated` | creation or an alias slips through |
| R3 | `an override for emberdoor-config-write opens nothing in guard-bash and guard-write` (#169) | an override reaches a configuration write |
| R4 | `doctor and config show print one line per loosened gate key on every run` | a loosening is silent |
| R5 | `session-start prints the loosened line and the enforcement line, also at off` | the person is not told |
| R6 | `session-start records the effective level; gates report prints levels and never counts without them` | the log reads as "gates were on" |
| R7 | `emberdoor profile with global and local present writes neither into config.json` | a writer reads the layered value |
| K7 | `init ignores the local file; git status never lists it; doctor exits 1 when it is tracked` | the local file can be committed unnoticed |
| K8 | `config show: exit 0, 1 and 2; origin of every registry key; --strict; --json format 1` | the output contract drifts |
| K9 | `a personal overrides or approvals file opens nothing` | overrides become layered |
| K10 | `a linked local file is not read and exits 2` | a link is followed |
| K11 | `single-file corpus: resolved configuration and issues equal the frozen legacy reader` | an existing project changes behaviour |

Wired into: `node --test 'plugins/*/test/*.test.mjs'` in CI as each test lands. Failure means:
restore the violated rule, or supersede this record.

## Implementation notes

- Affected components: new `plugins/emberdoor-core/lib/config-keys.mjs` (registry) and
  `lib/config-layers.mjs` (resolver); `lib/emberdoor.mjs` (`config`, `readConfig`, `gatePolicy`,
  `DEFAULT_PROTECTED_PATHS`); `lib/profile-guard.mjs`; `lib/switchboard-write.mjs`;
  `lib/gates-report.mjs`; `hooks/guard-write.mjs`, `guard-bash.mjs`, `session-start.mjs`;
  `bin/emberdoor.mjs` (`init`, `doctor`, `profile`, new `config show`); the two plugin hooks with
  their own reader; `hooks/integrity.json`; docs and `CHANGELOG.md`.
- Slice plan. Each slice is test first (write the named test, see it fail for the stated reason,
  then implement) and one commit that leaves the suite green. The write gates land before any
  layer is read:

  | Slice | Tests first | Then | Done when |
  |---|---|---|---|
  | S1 | R3 (fails today: the hook exits 0 with the override entry) | remove the override path from the configuration rule; fix the deny message | #169 closed |
  | S2 | R1, R2 (fail today: `SWITCHBOARD` matches neither file, and both guards exit before the check) | layer-file names in one module; both guards check them ahead of the early exits; no metric in an uninitialised project; regenerate `integrity.json` | nothing later reads a file the guards do not gate |
  | S3 | the registry covers every key `CONFIG_RULES` accepts plus `business.*` and `growth.*`; each gate key has an order | `config-keys.mjs`; `gatePolicy` and `profile-guard` consume it | the existing suite passes with 0 changed expectations |
  | S4 | K11 oracle (a frozen copy of today's `readConfig` in `test/fixtures`), then K1, K2, K3, K4, K10 | `config-layers.mjs`; `config()` delegates to it | K11 passes with no personal file present |
  | S5 | K5 generated cases over two and three governing directories | `gatePolicy` applies steps 1 to 4 | the fact-0026 tests pass unchanged |
  | S6 | R7 | `profile` and every writer read the team layer alone | the profile tests pass unchanged |
  | S7 | R4, R5, R6, K7 | `session-start` lines and event; `gates report` level line; `doctor` lines; `init` ignore entry | on the three operating systems in CI |
  | S8 | K8 | `emberdoor config show` | exit codes proven on fixtures with all four layers |
  | S9 | parity: both plugin hooks agree with the kernel on every layer fixture | give them the shared resolver | `growth.claimGuard` and `business.actionLedger` resolve like any gate key |
  | S10 | docs-versus-registry check | docs pages, `CHANGELOG.md`, site generation; the limits page states K6's uncovered cases | fact-0026 and fact-0036 superseded through `memory-curator` by the lead |

  S4 to S9 land in one release: between S4 and S9 the two plugin hooks read the team file while
  the kernel reads the layers, so no release is cut in that interval. S1 and S2 can ship earlier.
- Exit path if we are wrong: with no personal file present the resolver is today's reader (K11), so
  reversal is deleting the handling of the two personal files; team files that carry `locks` would
  then report one unknown setting. Closing the default (Option D) needs a superseding record and
  breaks local files that lower a gate.

### Open points

1. What a `PreToolUse` `ask` does where nobody can answer it (`auto`, `bypassPermissions`,
   `dontAsk`, `claude -p`) on the supported Claude Code versions is not measured. R1 relies on
   `ask` for `Write` and `Edit`. Owner: `appsec-reviewer`, measured before S2 merges.
2. Windows path aliases of the two new files (8.3 short names, alternate data streams, junctions)
   are not verified against the write gate. Owner: `appsec-reviewer`, with S2.
3. `session-start` writes to the model's context today (`addContext`); which hook output field
   reaches the person on the supported versions is not verified. Owner: the implementer of S7,
   against the hooks reference.
4. Whether a write to the team file is asked when the team itself sets `enforcement: "off"` is
   Q44, decided with the security levels. Owner: maintainer, M97.
5. Whether `engagementGate` (ADR-0004, built in M34) can be set from a personal layer. ADR-0004
   says "in `.emberdoor/config.json`"; decision 3 says only a lock binds a personal layer. Owner:
   maintainer, before M34.
6. File writes through MCP tools are outside the write gate (K6). Owner: `security-architect`,
   in the M96 surface scan.
7. D7 is measured on macOS only. Owner: the implementer of S4, on Windows and Linux in CI.
8. K5 reads the local file of the outermost governing directory only, so a worktree or sub-project
   nested inside another governing directory has no local layer of its own. The alternative, the
   nearest directory's file, lets a cloned or extracted `.emberdoor/config.local.json` win over the
   joined team values. Owner: maintainer, to confirm or reverse before S5.

### Defects found while reading the code (not fixed here)

- fact-0026 says `lateralStrike` is joined strictest-wins across governing directories; `gatePolicy`
  does not join it, and `strike-check`, `stop-verify` and `subagent-firewall` read the nearest
  `projectRoot` alone, so `verifyOnStop`, `handoffSummaryTokenBudget` and `lateralStrike` are not
  protected by the join. `projectRoot` also stops at the first `.git`, the case `policyChain` was
  written to close for the three gates.
- `emberdoor profile` writes the whole effective configuration, defaults included, back into
  `.emberdoor/config.json` (`bin/emberdoor.mjs:779`); R7 changes it before a second layer exists.
- Issue #169, confirmed at `hooks/guard-bash.mjs:256`; S1 fixes it.

## Related

- Supersedes / superseded by: —
- Depends on: M82 (shell-write corpus); issue #169 (S1). ADR-0005 (reserved for security levels, M97) reads this model; ADR-0004 is touched by open point 5
- Requirements: REQ-EXT-CFG-001; `ROADMAP.md` §5.14 M95, D29 in §7.2, R33, Q38 (answered: no managed layer) and Q44
- Memory fact: fact-0026 and fact-0036 are superseded through `memory-curator` by the lead (memory writes go to the main checkout, which this branch does not touch)
