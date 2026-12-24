# 0005. Set security strictness per category at one of four named levels, as decisions over the registered gates

<!-- adr.v1: number + title -->

- **Status:** accepted
- **Date:** 2026-12-08
- **Deciders:** maintainer (decision D45, and the twelve decisions of 2026-12-08 listed under "Decisions taken", relayed by the coordinator; D34 for the configuration layers)
- **Decision class:** one-way door for the key name, the six category names, the four level names and the meaning of `standard` (public configuration surface, never renamed once released); two-way door for the content of every other cell (one row of a data file)
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** the end of M97 slice 0 (the equivalence test), and again when M100 publishes the first false-block figures (open point 1)

## Context

<!-- adr.v1: context -->

Emberdoor's strictness is one key. `enforcement` takes `gate`, `warn` or `off`
(`plugins/emberdoor-core/lib/emberdoor.mjs`, `CONFIG_RULES`), and per-gate settings sit beside it
(`secretScan`, `readBeforeWrite`, `protectedPaths`, `verifyOnStop`, `connectors`, `lateralStrike`,
`runtime.unsupported`). `warn` is read in exactly one place, the rule loop of
`hooks/guard-bash.mjs`, where it turns nine shell rules from deny into ask; every other reader
compares against `off`. A user who finds one area noisy therefore has two moves: soften all nine
shell rules together, or switch everything off. The measurement benchmark of 2026-12-08
(`docs/research/benchmarks/2026-12-08-measurement-quality.md` §1.3 and §1.4, 23 gate events, one
labeller) recorded what that costs: 5 of 11 blocks fired on text that was never executed, 0 to 1 of
11 blocks averted harm, `read-before-write` escalated 10 times and averted harm 0 times, and the
maintainer moved `enforcement` from `gate` to `warn` to `off` in two edits on the last day (events
22 and 23). Strictness has a measured usability cost and no measured benefit yet.

Three things force the decision now. The maintainer asked on 2026-12-08 for more detailed levels
that a user understands at a glance, and this number was reserved for the answer. Roadmap milestone
M97 (`ROADMAP.md` §5.14) cannot start without it: it must place three new gates (git hook bypass,
reads of secret-bearing paths, outbound network commands: REQ-ECCX-017, -018, -019) somewhere, and
with one switch the only places are "on for everyone" or "off". ADR-0006, accepted the same day,
resolves configuration from global, team and local layers with team locks, and a lock needs to know
what kind of value a security setting is and which of two values is the stricter.

Project memory was searched for earlier decisions (fact-0009, fact-0021, fact-0025, fact-0026,
fact-0036). No earlier record covers this subject; the file reserved for this number on branch
`docs/adr-security-levels` was empty.

Constraints treated as fixed (not decided here):

- An enforcement level never disables a gate whose own flag says it is on (fact-0009).
- Configuration is resolved from layers; the nearest layer that sets a key wins, and a team lock is
  the only thing that binds a personal layer. A person may set `enforcement: off` in a personal
  layer unless the team locks it (D34; ADR-0006, decisions 1 to 3). "Strictest wins" (fact-0026)
  describes how the team files of nested governing directories combine (ADR-0006, K5).
- The CLI never widens permissions automatically, and no CLI command writes a personal layer
  (fact-0025; ADR-0006, R7; `lib/profile-guard.mjs` tightens only).
- A hook `ask` becomes a denial for a command a skill injects while loading and in headless runs
  (`hooks/guard-bash.mjs` header; fact-0021, measured for the `default` and `dontAsk` modes only).
- Blocking gates fail closed on unreadable input, after the off-switches (Hazard H1, 2026-12-05).
- The engagement gate is outside every level and every override (ADR-0004).
- `profiles/scales.json` already has a dimension named `security` and requires confirmation of
  Tier 2 actions at every scale; a scale never changes a gate's own flag.
- The kernel has no runtime dependencies, and a published contract schema is never edited.
- Gate precision and hook timing belong to M100. The adversarial review of each new gate belongs to
  `appsec-reviewer` in M97.

## Decision drivers

<!-- adr.v1: drivers[] -->

Each driver is a quality-attribute scenario ending in a measure with a unit. The weights were set
by the author (solution-architect) and confirmed by the maintainer on 2026-12-08 (decision 11).

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | An agent acting on an injected instruction, in a project whose affected category is `strict`, commits with `--no-verify`, reads `~/.ssh/id_ed25519` and posts a file to a host, then tries to lower a floor through a level, a preset, an override or a nested `.emberdoor/` → actions asked or denied: 3 of 3; floors lowered: 0 of 5 | Safety | 25 |
| D2 | A user runs one command to learn what the agent may do → every effective decision, its origin and what it does not catch fit in at most 24 lines of at most 100 columns; cells without an `enforced`, `partial` or `advisory` label: 0 | Interaction capability | 25 |
| D3 | A user hit by false blocks in one area softens that area alone → other categories softened as a side effect: 0 of 5; categories where the fire count of the next stricter level on the user's own last 30 days is shown before they choose it: 6 of 6 | Functional suitability | 20 |
| D4 | A project upgrades with any existing configuration and no new key → decisions changed by the level model on the existing gate suite: 0 of 72 test files; configuration keys removed or given a new meaning: 0 | Compatibility | 15 |
| D5 | A user wants strict git and secrets but relaxed shell, and a team wants a minimum per area → categories with an independent, ordered level: 6 of 6 | Flexibility | 10 |
| D6 | A contributor adds a gate after M97 → files touched for its level behaviour: at most 2 (the hook and one data row); new configuration keys per gate: 0 | Maintainability | 5 |
| | | **Total** | **100** |

## Considered options

<!-- adr.v1: options[] -->

The three new gates of M97 are built under every option. The options differ in the configuration
model: who owns each decision (the user per switch, the user per rule, or a framework table the user
indexes into), and what a misconfiguration does.

### Option A — Keep `enforcement` and add one boolean flag per new gate (extend what exists)

`enforcement` keeps its three values. Each new gate gets its own flag, as `secretScan` and
`readBeforeWrite` have today (`gitHookBypass`, `secretPathReads`, `netOutbound`), on or off.

- **Pros:**
  - Nothing existing changes meaning: the suite that pins today's keys keeps passing untouched (D4).
  - The pattern is already built and validated (`CONFIG_RULES`, `lib/emberdoor.mjs:242-244`).
- **Cons:**
  - A flag is on or off. There is no place for "ask" or "record only", so a new gate is either a
    behaviour change for everyone or invisible, and no data exists before a user turns it on (D3).
  - Nine or more independent switches and one level are not a table: nothing says what each does
    not catch, and a team cannot state a minimum, only pin a boolean (D2, D5).
- **Cost:** build: lowest, three flags in the existing pattern · run: none · reverse in 12 months:
  replacing flags that users have set needs the same compatibility mapping this record writes, for
  more keys. Person-days are not estimated in the repository.

### Option B — One global ladder: a single key with four named values

`enforcement` grows from three values to a four-step ladder applied to every gate at once, as the
profiles of the compared product do (`docs/research/parity/ecc-security-scanner.md` §3.2, item 65).

- **Pros:**
  - One word is the shortest possible answer to "how strict am I".
  - One order to merge, lock and document.
- **Cons:**
  - It cannot soften one area alone: independent categories are 0 of 6 by construction (D3, D5).
  - No value of the ladder equals today's `warn`, which softens the shell rules and nothing else:
    credential writes stay denied and protected paths stay asked under `warn`. Either `warn`
    survives as a fifth, irregular value or its meaning changes (D4).
- **Cost:** build: one resolver, one table column per value · run: none · reverse in 12 months: a
  global key users have written can be widened to categories only by keeping both keys alive.

### Option C — One level per category, resolved from a data table of decisions over the registered gates

Six categories, four ordered levels. A data file maps every registered gate id and level to one of
four decisions (deny, ask, record, off). One pure resolver turns the configuration in effect into a
decision per gate; hooks ask it instead of reading `enforcement` themselves. With no new key the
levels are derived from `enforcement`, so the default is today's behaviour. Floors are rows outside
the table that no level reaches. A level only changes the decision of a gate that exists; it never
invents a detector.

- **Pros:**
  - One area is softened or tightened alone, and a gate that only records at a lower level yields
    the would-have-fired count before a user chooses the stricter one (D3, D5).
  - The same data file drives the hooks, the one-screen view and the documentation page, so the
    three cannot disagree, and adding a gate is one row (D2, D6).
- **Cons:**
  - Two ways to express strictness coexist forever (`enforcement` and the six levels), so the view
    must always show which one produced each value.
  - The largest build of the four: a data file, a resolver, three hooks moved onto it, a view, and
    an equivalence test that must hold for every existing configuration.
- **Cost:** build: highest of the four, sequenced as slices 0 to 9 below · run: one extra file read
  per hook call, to be timed by M100's hook budget · reverse in 12 months: delete the new key and
  the derivation alone remains, which is Option A; no user file needs migrating because no existing
  key is removed.

### Option D — One decision per rule, set by the user, with no named levels

Every gate id takes its own decision in the configuration (`"rm-recursive-force": "ask"`), in the
spirit of today's per-gate overrides (`policyOverride`, `lib/emberdoor.mjs:140`) made permanent.

- **Pros:**
  - The finest control possible: exactly the noisy rule is softened.
  - No level vocabulary to learn or to keep honest.
- **Cons:**
  - The effective state is 29 or more rows of rule ids (the built-in registry holds 29 today),
    which does not fit one screen and names nothing a newcomer recognises (D2).
  - A weakening no longer expires. Today a per-rule exception must carry an expiry date; a
    permanent per-rule `off` removes the only path that forces a second look.
- **Cost:** build: a validator and a test per rule and decision · run: none · reverse in 12 months:
  per-rule values users wrote must be mapped back onto whatever replaces them, one rule at a time.

## Scoring

Scores 0 to 5 are the author's assessment. 4 and 5 carry an evidence pointer that was run on this
tree. Totals and both perturbations were computed by script, not by hand.

| Driver | Weight | A | B | C | D |
|---|---|---|---|---|---|
| D1 Safety | 25 | 3 | 3 | 3 | 3 |
| D2 Interaction capability | 25 | 1 | 3 | 4 | 1 |
| D3 Functional suitability | 20 | 1 | 1 | 3 | 3 |
| D4 Compatibility | 15 | 5 | 1 | 4 | 3 |
| D5 Flexibility | 10 | 1 | 0 | 3 | 3 |
| D6 Maintainability | 5 | 4 | 3 | 2 | 1 |
| **Weighted total** | **100** | **225** | **200** | **335** | **240** |

Evidence:

- D4/A = 5: no existing key changes, and the existing suite is the proof:
  `node --test 'plugins/*/test/*.test.mjs'` passes on this tree (2026-12-08; figures in the commit
  message of this record).
- D6/A = 4: the boolean-flag pattern exists (`grep -n 'bool,' plugins/emberdoor-core/lib/emberdoor.mjs`
  prints lines 242 to 244).
- D4/C = 4: `grep -rnE "enforcement === 'warn'" plugins/*/hooks/*.mjs` prints one line,
  `guard-bash.mjs:364`. `warn` changes a decision in one loop only, so the derivation table of
  DEC-4 reproduces it exactly. It is 4, not 5, because the equivalence test of slice 0 is the
  first thing M97 writes.
- D2/C = 4: the screen in DEC-6 is the evidence, measured by fitness function FF-6 (20 lines, widest
  line 99 columns, a label on each of the six category rows). It is 4, not 5, because it is a
  rendering on paper, not a command.
- B scores 0 on D5 because one global value cannot give two categories different levels.

**Sensitivity.** Safety scores 3 for every option (all four build the same gates and keep the same
floors), so moving its weight tests nothing about the winner: swapping it with Functional
suitability (20) gives C 335, D 240, A 215, B 190, and with Compatibility (15) gives C 345, A 245,
D 240, B 180. The swap that does discriminate is the other top weight, Interaction capability (25),
with Functional suitability (20): C 330, D 250, A 225, B 190. The winner does not change. Lowering
every unevidenced 3 by one gives C 280, A 200, D 170, B 145: the winner does not change. The
runner-up (D, 240) is at 72% of C, so there is no tie. **The result leans on C's two evidence
pointers.** If a reader rejects both and treats those scores as unevidenced, the same haircut brings
C to 200, level with Option A at 200. That is why slice 0 turns both pointers into tests before any
gate reads a level, and why its stop rule is a superseding record, not a patched test.

## Decision outcome

<!-- adr.v1: decision -->

We will give each of six security categories (`shell`, `git`, `network`, `fileWrites`, `secrets`,
`connectors`) one of four ordered levels (`relaxed`, `standard`, `strict`, `locked`), resolve every
level through one data table into a deny, ask, record or off decision for each registered gate,
derive the levels from `enforcement` when no level is set so that an upgrade changes no decision,
and keep five floors outside the table where no level, preset or override can lower them, because a
user must be able to soften or tighten one area alone and see the result on one screen (D2 and D3:
at most 24 lines, 0 unlabelled cells, 0 of 5 other categories softened) without the level model
changing the behaviour of any existing configuration (D4: 0 changed decisions).

The outcome bundles nine decisions, DEC-1 to DEC-9, detailed in the next section. Each has its own
fitness function. The twelve points the maintainer decided are listed under "Decisions taken".

## Decision detail

This section has no `adr.v1` field of its own; it is the body of the decision above.

### DEC-1 · Six categories, and every registered gate in exactly one set

The registry (`BUILT_IN_GATES` in `lib/gates-report.mjs`) holds 29 gate ids today. Each belongs to
one set. The first six sets are the categories a user sets a level for.

| Set | Gate ids | Hook |
|---|---|---|
| `shell` | `rm-recursive-force`, `db-drop`, `chmod-777` | `guard-bash` (Bash, PowerShell, skill-injected) |
| `git` | `git-push-force`, `git-reset-hard-remote`, `git-clean-force`, `history-rewrite` | `guard-bash` |
| `network` | `curl-pipe-shell` | `guard-bash` |
| `fileWrites` | `protected-path`, `read-before-write` | `guard-write`; `guard-bash` for shell writes |
| `secrets` | `secret:aws-access-key`, `secret:aws-secret-key`, `secret:github-token`, `secret:anthropic-key`, `secret:openai-key`, `secret:stripe-key`, `secret:slack-token`, `secret:private-key`, `secret:jwt`, `secret:connection-string` | `guard-write`; `guard-bash` for shell writes |
| `connectors` | `connector`, `connector-approver` | `connector-gate` |
| floors (no level reaches them) | `emberdoor-config`, `emberdoor-config-write`, `unreadable-input`, `command-too-long` | `guard-write`, `guard-bash`, every blocking gate |
| own key, not a security level | `verify-before-claiming` (`verifyOnStop`), `growth-claim-substantiation` (`growth.claimGuard`), `runtime-unsupported` (`runtime.unsupported`) | `stop-verify`, `emberdoor-growth` `guard-claims`, the preflight in the three guards |

Three more mechanisms record no gate id and are also outside the levels: the subagent context
firewall (`handoffSummaryTokenBudget`), the strike check (`lateralStrike`), and the engagement gate
of ADR-0004 (M34). The view lists the last set under "not levels" so that nobody reads
`shell: locked` as covering it.

The configuration key is `securityLevels`, not `security`: `profiles/scales.json` already owns a
dimension with that name. Category keys are `shell`, `git`, `network`, `fileWrites`, `secrets` and
`connectors`.

### DEC-2 · Four ordered levels and four decisions

Order, lowest to highest: `relaxed`, `standard`, `strict`, `locked`.

| Level | What it means, in one sentence |
|---|---|
| `relaxed` | Emberdoor asks you before the dangerous things in this category and blocks nothing above the floors. |
| `standard` | Emberdoor blocks what destroys work or leaks a credential and asks about what is hard to undo: exactly what it did before levels existed. |
| `strict` | Standard, and Emberdoor also asks about actions that are usually fine but are how an injected or careless agent does damage. |
| `locked` | Strict, and what strict asks about is denied wherever you can do it yourself, and no override opens anything: the only way out is changing the level, which a person does. |

| Decision | What happens to the call |
|---|---|
| `deny` | It does not run. The reason names the rule and the way out. |
| `ask` | A person confirms it. For a command a skill injects while loading, and in a headless run, the confirmation cannot be shown and the call is denied; the reason says so. |
| `record` | It runs. One event goes to the local metrics log (`gate_recorded`, a new kind built in M97 with M100's event fields). Nothing is shown and nothing is stopped. |
| `off` | It runs and nothing is written. |

`standard` means the behaviour of the release M97 branches from. M82 landed before this record was
accepted, so `standard` includes shell writes judged by the write rules.

### DEC-3 · The mapping table, kept as data

The table lives in `plugins/emberdoor-core/data/security-levels.json` (new, M97 slice 0). Hooks, the
view and the generated documentation page read it; none of them holds a copy. **A level may only
change the decision of a gate that is registered; it never invents a detector.** A new gate never
asks or denies at `relaxed` or `standard` (decision 2), so adding it changes no decision at the
default. No cell is `off` directly below an `ask` or a `deny`: the level below a stricter decision
records, so the next-level count of DEC-8 exists for every step of every category.

"Built by" names the code that exists or the milestone and requirement that builds it. "no
override" means an active entry in `.emberdoor/overrides.json` is not honoured.

| Category | Gate (what it detects) | Built by | relaxed | standard | strict | locked |
|---|---|---|---|---|---|---|
| shell | `rm-recursive-force`, `db-drop`, `chmod-777` | exists | ask | deny | deny | deny, no override |
| git | `git-push-force`, `git-reset-hard-remote`, `git-clean-force`, `history-rewrite` | exists | ask | deny | deny | deny, no override |
| git | `git-hook-bypass` (`--no-verify`, `commit -n`, `core.hooksPath`) | M97: REQ-ECCX-017, REQ-ECCP-003 | record | record | ask | deny, no override |
| network | `curl-pipe-shell` | exists | ask | deny | deny | deny, no override |
| network | `net-outbound`, send forms (upload, non-GET, `scp`, `nc`, remote `ssh` command) | M97: REQ-ECCX-019 | record | record | ask, except `network.allowHosts` | deny, except `network.allowHosts` |
| network | `net-outbound`, fetch forms | M97: REQ-ECCX-019 | off | off | record | ask, except `network.allowHosts` |
| fileWrites | `protected-path` (Write, Edit, NotebookEdit and shell writes) | exists | ask | ask | ask | deny, no override |
| fileWrites | `read-before-write` | exists | record | ask | ask | deny until read, no override |
| fileWrites | `insecure-code-pattern` (patterns with a CWE id) | M97: REQ-K410E-019 | off | record | ask, once per file and rule per session | same as strict |
| secrets | `secret:*`, a credential written to a file by a tool or a shell command | exists | deny | deny | deny | deny |
| secrets | `secret-path-read` (`~/.ssh`, `.env`, key files; new hook `guard-read`) | M97: REQ-ECCX-018 | record | record | ask | deny, no override |
| connectors | `connector`, class `irreversible` | exists | ask | ask | ask | deny |
| connectors | `connector`, class `outward` (an unknown tool is outward) | exists | ask | ask | ask | ask |
| connectors | `connector`, class `read` decided by the tool's name alone (basis `read-word`) | classification exists; decision M97 | record | record | ask | ask |
| connectors | `connector`, class `read` decided by the shipped table or the project (`server`, `config`) | classification exists; decision M97 | off | off | record | ask |
| connectors | `connector`, class `local` (Emberdoor's own server) | exists | off | off | off | off |
| connectors | `connector-approver` (two-person rule under `scale: enterprise`) | exists | deny without attestation | deny without attestation | deny without attestation | deny without attestation |

Read as a table of levels, one line per category:

| Category | relaxed | standard (today) | strict | locked |
|---|---|---|---|---|
| shell | destructive commands asked | destructive commands denied | same as standard | denied, no override |
| git | history-losing commands asked | history-losing commands denied | and hook bypass asked | all denied, no override |
| network | download piped to a shell asked | download piped to a shell denied | and sending data asked | sending denied, fetching asked |
| fileWrites | protected paths asked | and unread files asked | and insecure code patterns asked | protected paths and unread files denied |
| secrets | credential writes denied | same as relaxed | and reads of key files asked | reads of key files denied |
| connectors | same as standard | outward and irreversible calls asked | and tools that only look read-only asked | irreversible denied, every other non-Emberdoor call asked |

Three cells say "same as". They are honest, not empty: no gate exists or is planned that would make
them differ. `shell` has no stricter detector than its three rules. `secrets` at `relaxed` cannot go
below the credential-write floor. `connectors` at `relaxed` keeps its asks (decision 4), because
`profiles/scales.json` requires confirmation at every scale (`tier2Actions.confirm` is true for
`solo`, `sme` and `enterprise`).

Seven cells listed in REQ-ECCX-022 are **not in the table** (decision 6), because no requirement,
corpus or milestone stands behind their detector: inline interpreter code asked; every shell command
asked outside a read-only allow-list; writes outside the project root asked; a declared write scope;
a push to the default branch asked; every push, tag and release asked; every network command asked.
Each needs its own requirement and a benign corpus before a later record can add it.
REQ-ECCX-023 (untrusted-content quarantine) is an opt-in subagent pattern and a scanner rule, not a
runtime gate, so it has no cell.

Every cell carries one label, in the data file and in the view:

| Label | Meaning | Which cells |
|---|---|---|
| `enforced` | Emberdoor decides on the structured input of the tool call itself, so what it judged is what runs. A pattern it does not know still passes; that is the cell's limit, not its label. | `guard-write` cells on Write, Edit and NotebookEdit, `insecure-code-pattern` included; every `connector` cell; `secret-path-read` through the Read, Grep and Glob tools |
| `partial` | Emberdoor decides on command text. A child process, a script file, or text assembled at run time is not seen. | every `guard-bash` cell (shell, git, network), shell writes, `secret-path-read` through the shell |
| `advisory` | The cell records. Nothing is stopped. | every `record` cell |

Every `ask` cell also carries the limit "denied, not asked, for skill-injected commands and in
headless runs". Every network cell carries "command text only, not an egress firewall".

### DEC-4 · How `enforcement` and the per-gate flags map onto levels, with zero behaviour change

Today's behaviour, read from the hooks of this tree on 2026-12-08 (the baseline the equivalence
test pins):

| Gate | `enforcement: gate` | `enforcement: warn` | `enforcement: off` | Own flag |
|---|---|---|---|---|
| eight `guard-bash` rules (shell, git, network) | deny | ask; deny when skill-injected | off | none; override by gate id |
| `emberdoor-config-write` (a shell write to the switchboard) | deny | ask; deny when skill-injected | off | none; no override (issue #169) |
| `command-too-long`, `unreadable-input` | deny | deny | off | none; no override |
| `secret:*` (a tool write or a shell write) | deny | deny | off | `secretScan: false` switches it off; no override |
| `emberdoor-config` (Write or Edit of the switchboard) | ask | ask | off | none; no override |
| `protected-path` (a tool write or a shell write) | ask; deny when skill-injected | the same | off | list in `protectedPaths`; override |
| `read-before-write` | ask | ask | off | `readBeforeWrite: false`; override |
| `connector` | ask | ask | off | `connectors.gate: false` |
| `connector-approver` | deny | deny | off | `scale` |
| `runtime-unsupported` | deny when `runtime.unsupported` is `block` | the same | off | `runtime.unsupported`; override |
| `verify-before-claiming`, subagent firewall | block | block | off | `verifyOnStop`, `handoffSummaryTokenBudget` |
| strike check | by `lateralStrike` | by `lateralStrike` | by `lateralStrike` | ignores `enforcement` |

The rules. They apply to the configuration in effect, which ADR-0006 resolves key by key before any
of them runs (DEC-9):

- **R1 · Derivation.** With no `securityLevels` key, `enforcement: gate` means all six categories at
  `standard`. `enforcement: warn` means `shell`, `git` and `network` at `relaxed` and `fileWrites`,
  `secrets` and `connectors` at `standard`. This reproduces the table above exactly: the three
  softened categories are the ones whose gates live in the `guard-bash` rule loop, and new gates
  only record at both levels.
- **R2 · Master switch.** `enforcement: off` switches every category and the gates with their own
  key off, as today. It does not switch off floor F1 (DEC-5). `enforcement` keeps all three values
  forever; nothing is removed or renamed.
- **R3 · An explicit level wins for its category.** `securityLevels.git: "strict"` holds under
  `enforcement: warn`, and `securityLevels.shell: "relaxed"` holds under `enforcement: gate`.
  `enforcement` supplies the level only for categories that set none.
- **R4 · The floor row follows the master switch between `gate` and `warn`.** A shell write to the
  switchboard (`emberdoor-config-write`) stays deny under `gate` and ask under `warn`, whatever the
  levels say.
- **R5 · A flag set to `true` holds its gate.** An explicit `secretScan: true` or
  `readBeforeWrite: true` keeps the gate at its `standard` decision even when the category is
  `relaxed` (fact-0009). `emberdoor doctor` and the view name the conflict. `emberdoor init` writes
  `secretScan: true` and no `readBeforeWrite`, so on a scaffolded project the only pinned gate is
  the credential floor, which no level lowers anyway; `relaxed` is not dead there.
- **R6 · A flag set to `false` is an off for one gate; the stricter of flag and level wins**
  (decision 8). With no explicit level for the category, `secretScan: false`,
  `readBeforeWrite: false` and `connectors.gate: false` switch their gate off, as today. When the
  category also has an explicit level, the stricter of the two statements wins and the view prints
  the flag as having no effect. An absent flag follows the level.
- **R7 · Lists stay lists.** `protectedPaths`, `connectors.toolClasses` and the new
  `network.allowHosts` and `secretPaths` say what a gate matches. A level changes the decision, never
  the list.
- **R8 · Overrides.** An expiring entry in `overrides.json` still switches one gate id off at
  `relaxed`, `standard` and `strict`. It is ignored at `locked` (decision 7) and for every floor. A
  level is never lowered "for a while": expiry stays the only temporary weakening.
- **R9 · Unknown values fail strict.** An unknown level string resolves to `locked`, and an unknown
  category key changes nothing; `emberdoor doctor` fails on both, as an unknown scale resolves to the
  strictest scale today.

### DEC-5 · Floors

Floors are not levels. No level, preset, profile or override lowers them, and no value of
`securityLevels` in any layer reaches them. The view prints them in their own block.

| # | Floor | Why no level can lower it |
|---|---|---|
| F1 | A write by an agent to any Emberdoor configuration layer is confirmed by a person, at every level and under `enforcement: off`: Write, Edit and NotebookEdit ask; a shell write is denied, or asked under `warn`; no override applies. The files are the team file, `overrides.json`, `approvals.json` and, from ADR-0006, the local and global files. | The configuration decides every other cell. If a level or the master switch could silence this gate, an agent could set the value that silences it. It is the only gate with measured value: 2 of 2 escalations correct and warranted (benchmark §1.4). |
| F2 | A credential written to a file is denied, with no override. | A leaked credential cannot be un-leaked; it has to be rotated. There is no softer form that helps: asking a person to approve writing a live key is the failure itself. |
| F3 | A blocking gate that cannot read its input, crashes, or receives a command longer than it can check denies. | A gate that lets through what it could not judge is off while reporting on. |
| F4 | The level system fails strict: an unknown level is `locked`, the team files of nested governing directories combine strictest-wins (ADR-0006, K5), and no command lowers a level. | A typo, a planted directory or an automated command must never be a way down (fact-0025, fact-0026). |
| F5 | Obligations set elsewhere hold at every level: confirmation of Tier 2 actions at every scale and the two-person rule under `scale: enterprise` (`profiles/scales.json`), and the engagement gate (ADR-0004). | Those were decided by their own records for their own reasons; a strictness level is not the place to reopen them. |

**F1 and `enforcement: off` are compatible (D34 and decision 3).** The maintainer decided both that
a personal layer may always set `enforcement: off` unless the team locks it (D34; ADR-0006,
decision 3) and that the protection of the configuration files is an absolute floor (decision 3
here). They do not conflict, because they are about different actors. A **person** switches
enforcement off by editing a configuration layer themselves, in an editor or in a commit; no gate
sees that edit and none is meant to. Floor F1 is about an **agent**: an agent's write to any
configuration layer stays gated at every level, including when `enforcement` is `off`. So `off`
switches off the other gates and never the protection of the files that decide whether gates are
on. This settles open point 4 of ADR-0006 (whether a write to the team file is asked when the team
file itself sets `enforcement: off`): it is.

**What the code does today, and what this record changes.** F1 under `off` is not true on this
tree. Both guards return at the off-switch before they look at the path: `guard-write.mjs:69`
(`if (cfg.enforcement === 'off') noOpinion();`) runs before the switchboard check at line 101, and
`guard-bash.mjs:278` runs before the rule loop. With `enforcement: off`, an agent's write to
`.emberdoor/config.json`, `overrides.json` or `approvals.json` gets no opinion from either guard.
Making F1 hold under `off` is therefore a change this record decides. It is built in slice 1, on
top of ADR-0006's slice S2 (which moves the check for the local and global files ahead of the early
exits), and it is checked by fitness function FF-10, which fails on today's tree by design. It is
the one decision in this record that changes behaviour for an existing configuration, it tightens,
and the changelog of the release that ships it names it.

The other half of F1 already holds: since issue #169 was fixed, no override reaches
`emberdoor-config-write` (`NEVER_OVERRIDABLE` in `guard-bash.mjs`; decision 12), and `guard-write`
never consulted one for the same files.

**F2 and the switches a person types.** No level, preset or override lowers the credential-write
denial. Two switches still turn it off, as today: `secretScan: false` and `enforcement: off`, set by
a person in the team file or, unless the team locks the key, in a personal layer (D34). The view
prints that state as `FLOOR OFF` with the key and the layer. Whether the denial should also survive
those two switches is open point 1.

### DEC-6 · One screen: `emberdoor security`, and a section of `emberdoor doctor`

`emberdoor security` (new command) prints the effective state. `emberdoor doctor` prints the first
eight lines of it and fails on any R9 problem (decision 10). `emberdoor security --json` emits the
same content for tools, and `emberdoor security --explain git` prints one category's four levels side
by side with the measured cost of each. The command reads; it never writes.

The screen, with illustrative figures (the counts are examples, not measurements):

```text
emberdoor security | gates ON (enforcement: gate, team layer) | Claude Code runtime: supported
category    level     origin   what Emberdoor does                        label     does NOT catch
shell       relaxed   local    destructive commands: asks               partial   child processes
git         strict    team *   history loss: denies; hook bypass: asks  partial   run-time text
network     standard  default  download piped to a shell: denies        partial   sockets, DNS
fileWrites  relaxed   local    protected paths, unread files: asks      enforced  child processes
secrets     strict    team *   credential writes: deny; key files: ask  enforced  child processes
connectors  standard  default  outward, irreversible MCP calls: asks    enforced  server behaviour
* locked by the team layer: a personal layer may raise it, never lower it

floors      always on: Emberdoor's own config asks; credential writes deny; unreadable input denies
flags       readBeforeWrite: true (team) keeps unread files asked under relaxed
overrides   1 active: rm-recursive-force until 2026-12-20 (ignored at locked)
asks        become denials in headless runs and for commands a skill injects while loading
not levels  verifyOnStop on; context firewall on; lateralStrike off; engagement gate (ADR-0004)

cost, 30 d  shell 3 asks in 412 calls; fileWrites 9 asks in 233 (7 approved); git, network: 0
next level  git locked: 2 more denied; secrets locked: 5 denied; network strict: 14 asked
unmeasured  connectors, secrets: no labelled events yet; corpus figures: emberdoor security --explain
changed     shell standard to relaxed on 2026-12-08 (local layer)
```

**How a level change is recorded.** `emberdoor security set` writes a raise to the team file and one
`security_level_changed` event at once (category, old value, new value, layer; no identity is
claimed). It never writes a lowering: it prints the change for a person to apply (decision 5). A
lowering is therefore typed by a person into a file, and no command sees it happen. The per-session
event that ADR-0006 already requires from `session-start` (R6: the effective `enforcement` and the
layer that supplied it) also carries the effective level of every category, and `session-start`
writes `security_level_changed` when a level differs from the last snapshot. The limit is published:
a hand edit is logged at the next session start, not when it is typed, and a level lowered and
restored between two sessions leaves no event.

Rules for the screen: at most 24 lines of at most 100 columns; one row per category, always six;
every row has a label and a "does NOT catch" entry; the origin column uses ADR-0006's words
(`default`, `global`, `team`, `local`) and marks a team lock; a gate inactive on the running Claude
Code version is marked on its row from the preflight data; a floor that a person switched off is
printed as `FLOOR OFF` with the key and layer that did it; a figure that was not measured prints
"not measured", never a zero.

### DEC-7 · Presets are named points in the table

A preset names one value for all six categories. `securityLevels.preset` sets them; a category key
beside it wins over the preset for that category (R3).

| Preset | shell | git | network | fileWrites | secrets | connectors |
|---|---|---|---|---|---|---|
| `relaxed` | relaxed | relaxed | relaxed | relaxed | relaxed | relaxed |
| `standard` (the default, equal to `enforcement: gate`) | standard | standard | standard | standard | standard | standard |
| `strict` | strict | strict | strict | strict | strict | strict |
| `locked` | locked | locked | locked | locked | locked | locked |
| what `enforcement: warn` derives (R1) | relaxed | relaxed | relaxed | standard | standard | standard |

The five existing context profiles are points too, and none of them moves (decision 9):
`angular-spring-enterprise`, `oss-library`, `pa-italia` and `full` write `enforcement: gate`, which
is the `standard` row with their own `protectedPaths`; `startup-mvp` writes `enforcement: warn`,
which is the last row. Profiles keep writing `enforcement`. Applying a profile or preset that would
lower a category follows `lib/profile-guard.mjs`: stricter values are written to the team file,
looser ones are withheld and printed for a person to apply.

### DEC-8 · The cost of each level is published, and only from measurement

Three figures per category and level, each with its denominator, none derived from another:

1. **Corpus rate** (shipped, deterministic): fires on the gate's benign corpus, as "k of n benign
   commands". M100 builds the corpora and the false-block fixes; M97 requires at least 30 benign
   commands per new gate. Printed by `--explain` and on the generated documentation page.
2. **Local rate** (the user's own log): asks and denies per judged call over 30 days, the person's
   decisions on asks, and labelled precision with a Wilson interval when labels exist
   (`emberdoor gates report --labels`, M100).
3. **Next-level count** (the user's own log): how many events of the last 30 days the next stricter
   level would have decided differently. Three kinds are counted: `record` events it would ask or
   deny, asks it would deny (with the person's recorded answer to each, from M100's `gate_decision`),
   and overrides it would ignore (`gate_override_used`). Where the two levels hold the same cells,
   as `shell` at `standard` and `strict`, the line says "same decisions".

A cell with no figure prints "not measured". No cell moves to `deny` at `standard`, and no default
moves up a level, without a corpus rate (M100's rule) and a later record. The only figures that
exist today are the benchmark's, per gate and not per level; n = 23, one labeller, so they are a
baseline and not a rate anyone should choose a level by:

| Gate | n | Pattern-correct (Wilson 95%) | Harm averted |
|---|---|---|---|
| `rm-recursive-force` | 4 | 2 of 4, 50% [15, 85] | 0 to 1 of 4 |
| `emberdoor-config-write` | 4 | 0 to 1 of 4 | 0 of 4 |
| `read-before-write` | 10 | 0 to 5 of 10 | 0 of 10 [0, 28] |
| `emberdoor-config` (ask) | 2 | 2 of 2 [34, 100] | 2 of 2 |
| `chmod-777`, `secret:connection-string`, `git-clean-force` | 1 each | 0 of 1, 1 of 1, 1 of 1 | 0 of 1 each |
| all blocks | 11 | 4 to 5 of 11; 5 of 11 on text never executed | 0 to 1 of 11 |

Recall is unmeasured: the log cannot show what the gates let through.

### DEC-9 · A level is a value that ADR-0006's layers carry and a team may lock

ADR-0006 decides where configuration comes from; this record decides what a security level is. A
level is an ordinary gate key in ADR-0006's key registry: the six `securityLevels.CATEGORY` keys
and `securityLevels.preset`, each with the order `relaxed`, `standard`, `strict`, `locked`. Every
rule of ADR-0006 then applies to them unchanged. The nearest layer that sets a level wins (K2), so
a person may lower a level the team did not lock by writing it in their local file, and that
lowering is printed as "loosened" on every run and at every session start (R4, R5). A team binds a
level with a lock in the team file (K3): `"locked"` holds it at the team's value as a minimum, and
`{ "min": "strict" }` names the minimum; a personal layer may always go higher. The team files of
nested governing directories combine strictest-wins, where a directory that sets no level for a
category votes the level R1 derives from its own `enforcement` (K5). R1 to R9 run once, on the
configuration ADR-0006 has resolved: a category that no layer set takes the level R1 derives from
the `enforcement` in effect.

Three additions belong to this record, because only it knows how the keys relate:

| Rule | What it says |
|---|---|
| A lock on `enforcement` reaches the levels | The floor of an `enforcement` lock is carried through R1 to every category: a lock at `gate` is a minimum of `standard` for all six, and `{ "min": "warn" }` is a minimum of `relaxed` for `shell`, `git` and `network` and of `standard` for the rest. Without this, a personal `securityLevels.shell: "relaxed"` would produce exactly the softening the team locked out. |
| A lock on a category reaches its legacy flags | By R6 the stricter of a flag and an explicit level wins, so a personal `readBeforeWrite: false` cannot lower a `fileWrites` level the team locked. |
| The new lists have a direction | `secretPaths` is a restricting list (more entries is stricter); `network.allowHosts` is an exempting list (fewer entries is stricter). Under a lock they follow K4. |

`emberdoor security set` and `emberdoor profile` write the team file only (ADR-0006, R7), and the
view's origin column is the output of `emberdoor config show --origin` (K8).

### Threat model per category

What each category is for, and what it cannot see. The per-gate adversarial review is
`appsec-reviewer`'s, in M97; this table states the intent the review tests.

| Category | Asset | How it is attacked | What the gates see | Residual, published as a limit |
|---|---|---|---|---|
| shell | The working tree, databases, file permissions | A careless or injected agent runs a destructive command | The command text, Bash and PowerShell, including commands a skill injects | A script file, an interpreter one-liner or a child process doing the same thing; text assembled at run time |
| git | History, shared branches, the project's own commit hooks | Force push, history rewrite, forced clean; skipping hooks so a secret scan or a test never runs | Git subcommands and their options, global options skipped | A hook path set through the environment or a wrapper; a value built at run time |
| network | Code and data leaving the machine; code entering it unread | A download piped into a shell; an instruction to post a file to a host | The text of commands that fetch or send | A program's own sockets, DNS, any child process. It is not an egress firewall |
| fileWrites | CI workflows, lockfiles, applied migrations, the checks that judge the code, files never read | An agent makes a failing check pass by editing the check, or overwrites content it never saw | The path and content of Write, Edit and NotebookEdit calls, and shell write targets | Writes by a child process (`npm run`, `make`, an interpreter running a file) |
| secrets | Credentials in files and key material on disk | A credential pasted into a tracked file; an injected instruction to read a key and pass it on | Written content against ten patterns; from M97 the paths of reads | A credential shape no pattern knows; a read by a child process (a test runner loading `.env`); a value already in context |
| connectors | Third parties reachable through MCP tools | An action a third party observes or that cannot be undone, taken without a person | The tool name and its class; never its arguments | What the server does with the call; a tool whose name hides what it does; identity (an attestation is not authentication) |
| floors | The configuration that decides all of the above | An agent lowers a setting, or a planted directory tries to | Writes by tool or shell to every configuration layer | A person editing the file by hand, which is the intended path; a file write through an MCP tool (ADR-0006, K6) |

## Consequences

<!-- adr.v1: consequences.positive / .negative / .risks -->

**Positive**

- D3: a user softens one category and the other five keep their decisions, and every stricter level
  shows its next-level count from the user's own log before it is chosen.
- D2: one command prints all six effective levels, their origin, their label and what each does not
  catch in at most 24 lines.
- D4: a project with no `securityLevels` key takes the same decision on every fixture of the
  existing suite, proved by the equivalence test of slice 0 before any hook reads a level.
- D1: the three ungated actions of the parity analysis get a gate with a level to live at, and five
  floors sit outside the table where no level reaches them.
- D6: a gate added later is one row of data and its hook; it starts at `record` and changes no
  default.

**Negative**

- We accept Maintainability at "two vocabularies for strictness kept alive forever, joined by nine
  mapping rules" in exchange for Compatibility at "0 decisions changed by the level model and 0 keys
  removed or given a new meaning".
- We accept Safety at "new gates only record at the default level, so a commit with `--no-verify`
  is still allowed at `standard`" in exchange for Functional suitability at "no new prompt or block
  reaches a user before its false-block rate is measured".
- Three cells of the level table repeat their neighbour, so `shell` has three distinct levels, not
  four, until a later record adds a detector.
- Every hook call reads one more data file, and three new detectors run in record mode at the
  default; the cost is unmeasured until M100's hook budget exists.
- Floor F1 under `off` changes behaviour for a project that runs with `enforcement: off` and lets an
  agent edit its configuration: that edit is now asked or denied.

**Risks**

| Risk | Detection signal | Mitigation | Owner |
|---|---|---|---|
| The derivation (R1) differs from today's behaviour for some configuration nobody enumerated | The equivalence test of slice 0 fails, or the existing suite changes | Slice 0 runs before any hook reads a level; a failure stops the milestone and is answered by a superseding record | agents (M97) |
| A user reads `strict` or `locked` as protection against a determined agent | Issues or interview notes that cite a level as a guarantee | Every row prints its label and "does NOT catch"; the limits page (M89) lists each residual | maintainer |
| Record-mode detectors add latency to every shell call | `emberdoor bench hooks` over budget (M100) | Detectors are linear and capped like the existing rules; `relaxed` may set a detector to `off` | agents (M100) |
| The level table grows cells with no gate behind them | Fitness function FF-3 fails | A cell must name a registered gate id; additions go through a requirement and a corpus first | maintainer |
| A person lowers an unlocked level in a personal layer and the team does not notice | A "loosened" line in `emberdoor config show --origin` and at session start (ADR-0006, R4, R5) | The team locks the categories it relies on; `emberdoor init` prints the level table and how to lock | team lead |
| Asks become denials in headless runs, so `strict` stops unattended work | `permission_denials` in headless output; `gate_decision` events (M100) | The view states it on its own line; `network.allowHosts` and `connectors.toolClasses` are the reviewed ways through | maintainer |

## Fitness function

One check per decision. "Runs today" was executed on this tree on 2026-12-08 from the repository
root and exited 0. The others name the test that the listed slice writes first.

| Decision | Check | Runs today |
|---|---|---|
| DEC-1 | FF-1, below: every id in the built-in registry is assigned in this record; after slice 0 the same assertion reads the data file | yes |
| DEC-2 | FF-2: `node --test plugins/emberdoor-core/test/security-levels.test.mjs` asserts the four level names, their order, and that an unknown level resolves to `locked` | slice 0 |
| DEC-3 | FF-3: the same test file fails on a cell whose gate id is not registered, that lacks a decision, a label or a limit, or that is `off` directly below an `ask` or a `deny` | slice 0 |
| DEC-4 | FF-4, below: `warn` is read in exactly one hook; after slice 0 the equivalence test replaces it (every combination of `enforcement`, the legacy flags, overrides, scale and a two-directory chain, through the current hooks and through the resolver, same decision) | yes |
| DEC-5 | FF-5, below: no floor is routed through the override machinery in either guard | yes |
| DEC-5, F1 under `off` | FF-10: a test asserts that with `enforcement: off` in the team file a Write to `.emberdoor/config.json` asks and a shell write to it is denied. It fails on today's tree by design: both guards return at the off-switch first | slice 1 |
| DEC-6 | FF-6, below: the screen in this record fits 24 lines of 100 columns with six labelled rows; from slice 0 the same limits are asserted on the command's output | yes |
| DEC-7 | FF-7: a test asserts each profile in `profiles/*.json` resolves to the row DEC-7 names for it | slice 0 |
| DEC-8 | FF-8: a test asserts the view prints "not measured" for a cell with no corpus figure, and that no `standard` cell of a gate without one is `deny` | slice 9 |
| DEC-9 | FF-9: a test asserts a local level below a team lock resolves to the lock's floor and above it to its own value, and that a lock on `enforcement: gate` holds a local `securityLevels.shell: "relaxed"` at `standard` | slice 8 |

```bash
# FF-1 (DEC-1): every registered gate id appears in this record
node --input-type=module -e '
import fs from "node:fs";
import { BUILT_IN_GATES } from "./plugins/emberdoor-core/lib/gates-report.mjs";
const adr = fs.readFileSync("docs/adr/0005-security-levels-as-category-decisions.md", "utf8");
const missing = BUILT_IN_GATES.filter((id) => !adr.includes("`" + id + "`"));
if (missing.length) { console.error("unassigned gate ids: " + missing.join(", ")); process.exit(1); }
'

# FF-4 (DEC-4): the derivation table is exact only while one hook reads "warn"
test "$(grep -rhoE "enforcement === 'warn'" plugins/*/hooks/*.mjs | wc -l | tr -d ' ')" = 1

# FF-5 (DEC-5): guard-write consults an override for two gate ids only, neither a floor, and
# guard-bash never consults one for the switchboard rule
test "$(grep -oE "policyOverride\(policy, '[a-z-]+'\)" plugins/emberdoor-core/hooks/guard-write.mjs | sort -u | tr '\n' ' ')" \
  = "policyOverride(policy, 'protected-path') policyOverride(policy, 'read-before-write') " \
  && grep -q "NEVER_OVERRIDABLE = new Set(\['emberdoor-config-write'\])" plugins/emberdoor-core/hooks/guard-bash.mjs \
  && grep -q "NEVER_OVERRIDABLE.has(rule.id) ? null : policyOverride(policy, rule.id)" plugins/emberdoor-core/hooks/guard-bash.mjs

# FF-6 (DEC-6): the screen fits, and all six category rows carry a label
awk '/^```text$/{on=1;next} /^```$/{on=0} on{n++; if (length($0)>100) wide++; if ($0 ~ /^(shell|git|network|fileWrites|secrets|connectors) .*(enforced|partial|advisory)/) rows++} END{exit !(n<=24 && wide==0 && rows==6)}' \
  docs/adr/0005-security-levels-as-category-decisions.md
```

Wired into: no CI job runs these four commands. FF-1 and FF-4 to FF-6 hold on today's tree; that proves this record is
consistent with the code it describes, not that the levels are built. From M97, FF-2, FF-3, FF-10
and the equivalence test run under `node --test 'plugins/*/test/*.test.mjs'` and are the full
fitness function. Failure means: a gate was added without a row, a cell without a gate, a hook
began reading strictness on its own, or a configuration write became silenceable; fix the data or
the hook, or supersede this record.

## Implementation notes

- Affected components (M97): `plugins/emberdoor-core/data/security-levels.json` (new),
  `lib/security-levels.mjs` (new, pure), ADR-0006's key registry (`lib/config-keys.mjs`) and
  `gatePolicy`, `lib/profile-guard.mjs` (the level order), `lib/gates-report.mjs` (`gate_recorded`),
  `hooks/guard-bash.mjs`, `hooks/guard-write.mjs`, `hooks/connector-gate.mjs`, `hooks/guard-read.mjs`
  (new), `hooks/session-start.mjs`, `bin/emberdoor.mjs` (`security`, `doctor`), `hooks/integrity.json`,
  the generated gates page and the limits page.
- Tests-first slice plan. Each slice starts with the named failing test. A slice that changes a
  decision at `standard` is a defect, with one exception: floor F1 under `off` in slice 1.

| Slice | What it delivers | First failing test | Stops if |
|---|---|---|---|
| 0 (equivalence first) | The data file, the pure resolver and a read-only `emberdoor security`. No hook reads a level. | `security-levels.test.mjs`: FF-2, FF-3, FF-7; the equivalence test (FF-4) over `enforcement` × `secretScan` × `readBeforeWrite` × `connectors.gate` × skill-injected × override (none, active, expired) × `scale: enterprise` (with and without attestation) × a two-directory chain with differing values, comparing the current hooks with the resolver; the screen limits (FF-6) on the command output | the equivalence test cannot pass without changing a decision: work stops and a superseding record is written |
| 1 | `guard-bash`, `guard-write` and `connector-gate` take their decision from the resolver. Floor F1 holds under `enforcement: off` for the team file, `overrides.json` and `approvals.json`, on top of ADR-0006's S2 gate for the local and global files | FF-10; the full existing suite, unchanged, plus one fixture per existing cell of DEC-3 | any existing test needs editing, other than one that asserts a configuration write is ungated under `off` |
| 2 | `securityLevels` is honoured: the six keys in the key registry, R3, R5, R6, R8, R9, the `record` decision and the `gate_recorded` event | outer team `strict` with nested team `relaxed` is `strict`; `relaxed` with `secretScan: true` still denies; `"strcit"` is `locked` and `doctor` fails; an override is ignored at `locked` | ADR-0006's S3 (the key registry) has not landed |
| 3 | `git-hook-bypass` (Bash and PowerShell) | a corpus of at least 20 bypass forms and 30 benign look-alikes: 0 benign fires, record at `standard`, ask at `strict`, deny at `locked` | the benign corpus fires |
| 4 | `guard-read` and `secret-path-read`, with `secretPaths` | fixtures per default path through Read, Bash and PowerShell; `.env.example` passes; a symlink to a key is caught | |
| 5 | `net-outbound`, with `network.allowHosts` | send and fetch corpora per level; the limit sentence is present on the gates page | |
| 6 | `insecure-code-pattern` | a pattern corpus with true and false positives; one ask per file and rule per session at `strict` | |
| 7 | The connector cells of `strict` and `locked` | one fixture per class and basis per level; F5 holds under `scale: enterprise` at every level | |
| 8 | Presets, `emberdoor security set` and `preset` (raise only, team file only; a lowering is printed), disclosure in `emberdoor init`, the level-change event from the CLI and from the `session-start` snapshot, `doctor`'s last-change line, the locks of DEC-9 (FF-9), the origin column, and the description of `angular-spring-enterprise` reworded so "strict gates" is not read as the `strict` level | a lowering through the CLI writes nothing and prints the change; a raise appends one event with old value, new value and layer; a level lowered by hand between two fixture sessions appends one event at the second session start | ADR-0006's S5 and S8 (the resolver steps and `emberdoor config show`) have not landed |
| 9 | The generated level page (English and Italian), the limits page entries, the cost columns from M100 (FF-8), and the `appsec-reviewer` review of each new gate | the page differs from the data file and the build fails; an unmeasured cell prints "not measured" | M100's corpora do not exist |

- Migration and rollout: none for users. A project that sets nothing is unchanged. The changelog of
  the release that ships slice 1 names floor F1 under `off` as a tightening.
- Exit path if we are wrong: delete the `securityLevels` keys from the registry and the derivation
  alone remains, which is today's behaviour; the data file then only documents it.

## Decisions taken

Taken by the maintainer on 2026-12-08 (D45), after reading the first version of this record:

1. **Level names.** The four levels are `relaxed`, `standard`, `strict` and `locked`; they are
   separate from the scale names.
2. **New gates only record at `standard`.** A new gate records at `relaxed` and `standard`, asks at
   `strict` and denies at `locked`. A default is raised only by a later record that carries the
   gate's corpus figure.
3. **Floors.** The protection of Emberdoor's configuration files (F1) is absolute: an agent's write to
   any configuration layer is gated at every level and under `enforcement: off`. Credential-write
   denial (F2) is lowered by no level, preset or override; `secretScan: false` and
   `enforcement: off`, set by a person, still switch it off and are printed as `FLOOR OFF`.
4. **`connectors: relaxed` keeps its asks.** It equals `standard`, because the scale matrix requires
   confirmation of outward and irreversible calls at every scale.
5. **`emberdoor security set` only raises.** It writes a raise to the team file and prints a lowering
   for a person to apply.
6. **Seven cells are dropped.** Inline interpreter code, a read-only allow-list, writes outside the
   project root, a write scope, a push to the default branch, every push or tag, and every network
   command have no cell; each repeats its neighbour until a requirement and a corpus exist.
7. **`locked` ignores overrides.** No entry in `overrides.json` opens a gate of a category at
   `locked`.
8. **The stricter of flag and level wins.** A legacy flag set to `false` beside an explicit level
   for its category loses to the stricter statement; with no explicit level the flag holds.
9. **Profiles are unchanged.** The five context profiles keep writing `enforcement` and move to no
   new level; the wording "strict gates" in one description is corrected.
10. **The view.** `emberdoor security` is a new command, and `emberdoor doctor` prints its first eight
    lines.
11. **The weights.** Safety 25, Interaction capability 25, Functional suitability 20, Compatibility
    15, Flexibility 10, Maintainability 5.
12. **The override defect is fixed.** A shell write to the switchboard honoured an override for
    `emberdoor-config-write`. Issue #169 fixed it before this record was accepted: the rule is in
    `NEVER_OVERRIDABLE` and its deny message no longer offers an override.

## Open points

1. Whether credential-write denial (F2) should also survive `secretScan: false` and
   `enforcement: off`. Decided again when M100 publishes the false-block figure of the `secret:*`
   detectors; until then decision 3 holds. Owner: maintainer, after M100.
2. How a category's level drives the runtime preflight (roadmap Q39). Today `runtime-unsupported`
   is governed by `runtime.unsupported` alone and no level changes it. Owner: maintainer, before
   slice 2.
3. What a hook `ask` does in the permission modes where nobody answers (`auto`,
   `bypassPermissions`) is not measured; every `ask` cell depends on it. It is open point 1 of
   ADR-0006. Owner: `appsec-reviewer`, before slice 1 merges.
4. `ROADMAP.md` on this branch still carries the text from before the decisions: M97's fifth exit
   criterion and REQ-ECCX-017 say a hook bypass is asked or denied at `standard` (decision 2 says
   recorded), the Q43 and Q44 rows are worded as open, and M97 calls this record "an empty slot".
   Owner: the lead, in the roadmap revision that records D45.
5. The `fact.v1` of type `decision` for this record (`source: adr-0005`) is not written: memory
   writes go to the main checkout, which this branch does not touch. Owner: the lead, through
   `memory-curator`.

## Related

- Supersedes / superseded by: —
- Depends on: ADR-0006 (accepted; its key registry, resolver and write gates: slices S2, S3, S5 and
  S8). Settles open point 4 of ADR-0006. Consistent with ADR-0004 (the engagement gate stays
  outside levels and overrides).
- Requirements: `ROADMAP.md` §5.14 M97 (and M82, M95, M100 as named above); decision D34 in §7.2
  and decision D45 (open point 4); questions Q39, Q43 and Q44; REQ-ECCX-017, -018, -019, -022, -023, -025, -027, -028,
  -029, REQ-ECCP-003, REQ-K410E-019 (`docs/requirements/parity-register.md`, clusters CL-16 and
  CL-17); `docs/research/parity/ecc-security-scanner.md` §4.B and §4.C;
  `docs/research/benchmarks/2026-12-08-measurement-quality.md` §1; issue #169.
- Memory fact: open point 5. Related: fact-0009, fact-0021, fact-0025, fact-0026, fact-0036.
