# 0008. Add a managed layer above the team's locks and amend four rules of the configuration layers

<!-- adr.v1: number + title -->

- **Status:** accepted
- **Date:** 2026-12-08
- **Deciders:** maintainer (decisions of 2026-12-08, relayed by the coordinator while M95 was built)
- **Decision class:** one-way door (the managed file's path per operating system and the global file's location become places administrators and users write to; moving them later strands those files)
- **Supersedes:** — (ADR-0006 is superseded in part: its statements that Foundry has no managed layer, that no environment variable finds the global file, that a tracked local file is read like any other, and that the team's switchboard files are ungated while `enforcement` is `off`)
- **Superseded by:** —
- **Review by:** M97 (security levels), which reads the layer model, and the first release that runs the suite on Windows and Linux runners
- **Corrected:** 2026-12-17, after the security review of branch `wave1/m95` found that D2, D3 and their two "Positive" lines claimed more than the code did. Rules 3 and 4 below are rewritten, rule 6 is added, and each claim now names the test that proves it. The decision itself is unchanged.

## Context

<!-- adr.v1: context -->

ADR-0006 was accepted on 2026-12-08 before any layer was read. While M95 built the reader, the
maintainer took five decisions that differ from its text. ADR-0006 is not edited: this record
states each difference, and everything in ADR-0006 that is not named here stands (the four
layers below the managed one, precedence per dotted leaf, the `locks` syntax, the free unlocked
gate key, the personal right to set `enforcement: off`, the vocabulary loosened, refused and
shadowed, the single-file migration).

What forced each decision now:

1. **An administrator has no channel.** ADR-0006 says "Foundry has no managed layer; a lock in the
   team file is the only bound". A lock lives in one repository. An organisation that must keep
   a gate on for every project on a machine would have to write the lock into every repository,
   and a repository that does not carry it is not bound. The maintainer wants the channel now.
2. **The global file ignores the platform.** ADR-0006 fixes the global file at
   `~/.config/foundry/config.json` on every operating system and rules that no environment
   variable moves it. The maintainer's decision names `~/.config/foundry/`, honouring
   `XDG_CONFIG_HOME`, and a Windows equivalent under `%APPDATA%`.
3. **A tracked local file reaches every clone.** ADR-0006 K7: "Gates do not run git, so a tracked
   local file is read like any other until someone runs `doctor`." A local file committed by
   mistake then loosens the gates of everyone who pulls, labelled "local". The maintainer's
   decision: a local file that git tracks is ignored, and `foundry doctor` fails naming it.
4. **A layer file is the off-switch of every gate.** ADR-0006 R3 leaves the team file,
   `overrides.json` and `approvals.json` ungated while the team file sets `enforcement` to `off`
   (its open point 4), and the gates give no opinion before `foundry init`. The global and the
   managed file exist outside any project, so "not initialised" and "off" are exactly the states
   in which an agent could write them unseen.
5. **A stop gate that fails looks like one that passes.** The milestone text gave two failure
   policies: a blocking gate denies, every other hook gives no opinion. `stop-verify`,
   `subagent-firewall` and `strike-check` can send a turn back but were in the second group, so a
   crash or an unreadable payload ended the turn with nothing said (issue #231).

Fixed constraints: the kernel has no runtime dependency (fact-0002); the CLI never widens
permissions automatically (fact-0025); every check separates clean (0), violations (1) and
could-not-measure (2) (fact-0012); the strictest setting wins across governing `.foundry/`
directories, which is the team position the layers are applied to (fact-0026); a published
contract schema is never edited.

## Decision drivers

<!-- adr.v1: drivers[] -->

Weights are the author's reading of the maintainer's decisions. Security 40, Safety 20 and
Reliability 20 are the three characteristics above 15; Flexibility 10; Compatibility 10;
Performance efficiency, Maintainability, Interaction capability and Functional suitability 0
(considered, and traded away where the consequences say so).

| # | Scenario (source → stimulus → artifact → environment → response) | ISO/IEC 25010:2023 | Weight | Measure |
|---|---|---|---|---|
| D1 | An administrator fixes a gate setting for a machine → any user, team file or lock below tries to change it → the layer reader → any project on that machine → the administrator's value is the effective one | Security | 20 | 0 keys of the managed file changeable from a lower layer |
| D2 | A person commits the local file by mistake → another person pulls → the layer reader inside the gates → a clone that never ran `doctor` → the file's values are not applied, and `foundry doctor` fails naming the file | Safety | 20 | 0 values reach a gate from a local file git tracks in the index or in the last commit, under any name the file system may take for the same one or inside a submodule; `doctor` exits 1 within 1 run |
| D3 | An agent writes a layer file → through Write, Edit, a connector or a shell command → the write gates, then the session record → a project with `enforcement: off`, or one that never ran `foundry init` → the write is asked or denied, and a loosening that got past them is not in force before the next session start, which names it | Security | 20 | 0 of the review's bypass commands pass the shell gate; 0 loosening values from a personal file changed during a session apply in that session |
| D4 | A stop gate crashes or cannot read its payload → at the end of a turn → the Stop or SubagentStop hook → an initialised project with the gate on → the failure is said once and the session continues | Reliability | 20 | visible within 1 turn; at most 1 block per failure; 0 loops |
| D5 | A person keeps configuration where the platform puts it → sets `XDG_CONFIG_HOME`, or runs Windows → the global layer lookup → Linux, macOS, Windows → the global file is found there | Flexibility | 10 | 3 of 3 platform conventions honoured |
| D6 | A project holds only today's single team file → any command or hook reads the configuration → the layer reader → no personal or managed file on the machine → the effective configuration is the one before the layers | Compatibility | 10 | 38 of 38 frozen oracle cases identical |

The seven layer files of D3: the managed file, the global file at its environment-resolved and at
its home-default location, and in a project the team file, the local file, `overrides.json` and
`approvals.json`.

## Considered options

<!-- adr.v1: options[] -->

### Option A — Keep ADR-0006 as written (extend what exists)

Four layers, no managed layer; the global file at one fixed path; a tracked local file read until
someone runs `doctor`; write gates that follow `enforcement` and `foundry init`; stop gates that
give no opinion when they fail.

- **Pros:**
  - Nothing to build and nothing to explain: the accepted record is the whole model (D6 holds).
  - No environment variable takes part in finding a layer, so a repository cannot point the reader at a file of its own choosing.
  - No subprocess in a gate: a hook never waits for git.
- **Cons:**
  - No value an administrator sets survives a repository that does not lock it (D1 cannot be met).
  - A local file committed by mistake loosens every clone until `doctor` runs (D2 fails).
  - The global and the managed file are writable by an agent in every project that is not initialised or is switched off (D3 fails).
  - A blinded stop gate is indistinguishable from a passing one (D4 fails).
- **Cost:** build: 0 days · run: none · reverse: nothing to reverse.

### Option B — A managed layer on top, and the four amendments (decided)

A fifth layer, installed by an administrator in a system directory, whose value is final; the
global file found through the platform's convention; a tracked local file ignored by every reader,
gates included; every layer file gated ahead of both off-switches; stop gates that block once on a
failure and then pass.

- **Pros:**
  - One file per machine binds every project on it, whatever the repositories say (D1).
  - A tracked local file changes no gate anywhere, and `doctor` exits 1 naming it (D2).
  - In every state of a project, a write to a layer file that a gate can read is asked or denied, and a loosening that arrives some other way waits for the next session start, which names it (D3).
  - A failing stop gate is seen in the turn in which it fails, and cannot hold a session (D4).
  - The global file is where each platform's tools expect it (D5).
- **Cons:**
  - Two environment variables now take part in finding a layer: a repository that sets `XDG_CONFIG_HOME` through `.claude/settings.json` can supply a "global" file for every key its team file leaves unset.
  - A gate runs one `git` subprocess whenever the project holds a local file.
  - A person cannot change a managed value at all, including to loosen it for one debugging session.
  - A stop gate with a persistent defect sends every turn back once.
- **Cost:** build: about 4 days, spent on branch `wave1/m95` (author's estimate) · run: one `git` process per hook run in a project with a local file · reverse: about 2 days of code, but the files administrators and users wrote at the managed and global paths stay behind, which is what makes this a one-way door.

### Option C — Deliver the administrator's policy as locks in each team file

No new layer. The administrator's policy is a tracked file each repository carries (the team
file's `locks`, kept identical across repositories by a sync job or a template), and the other
four amendments are left for a later record.

- **Pros:**
  - The policy is reviewed in git like every other team setting: who changed what is in the history.
  - No file outside the project, so nothing new for the write gates to find.
- **Cons:**
  - A repository that does not carry the policy is unbound, and a new repository starts unbound (D1 holds per repository, not per machine).
  - The owner of the team file can remove the lock in the same commit that loosens the key.
  - D2, D3 and D4 are untouched.
- **Cost:** build: about 2 days for the sync (author's estimate) · run: one tracked edit per repository for every policy change · reverse: about 1 day.

## Scoring

Scores 0–5 are the author's assessment. Total = Σ (weight × score).

| Driver | Weight | A | B | C |
|---|---|---|---|---|
| D1 | 20 | 0 | 5 | 1 |
| D2 | 20 | 0 | 5 | 0 |
| D3 | 20 | 0 | 5 | 0 |
| D4 | 20 | 0 | 4 | 0 |
| D5 | 10 | 1 | 4 | 1 |
| D6 | 10 | 5 | 5 | 5 |
| **Weighted total** | **100** | **60** | **470** | **80** |

Evidence for every 4 and 5, all on the tree of branch `wave1/m95`:

- D1/B: `plugins/foundry-core/test/config-layers-resolve.test.mjs` (a managed value wins over local, team and a lock) and `config-layers-cli.test.mjs` (the managed file read from disk).
- D2/B: `config-layers-cli.test.mjs`, "tracked local file": the real `guard-bash` ignores it and `foundry doctor` exits 1 naming it; `layer-session.test.mjs`, "F4": staged, committed and then removed from the index only, committed under another case, inside a submodule, behind a `.foundry` that is a symbolic link, with `GIT_DIR` pointing elsewhere.
- D3/B: `plugins/foundry-core/test/layer-command.test.mjs`, every bypass of the review of 2026-12-17 and the commands it found correctly stopped, through the real `guard-bash` with the gates on, off and never initialised, next to the ordinary commands that must still pass; `config-layer-writes.test.mjs` for Write and Edit; `layer-session.test.mjs` for the session record and for connector calls. Scored 5 against the measure above, not against "no way at all": the limits are listed under rule 4.
- D4/B: `plugins/foundry-core/test/hook-failure-policy.test.mjs`, twelve failures in a row for each stop gate and each cause. Scored 4, not 5: a payload at a stdin limit still gives no opinion.
- D5/B: `config-layers-cli.test.mjs` (`XDG_CONFIG_HOME`) and `config-layer-writes.test.mjs` (`APPDATA`). Scored 4, not 5: the suite had run on macOS only when this was written.
- D6/A, B, C: `plugins/foundry-core/test/config-oracle.test.mjs`, 38 cases against an output frozen from the reader before the layers.

Sensitivity. Top-weight flip: moving Security's 40 to Safety and Safety's 20 to Security (D1 and
D3 at 10 each, D2 at 40) leaves the totals at A 60, B 470, C 70: the winner does not change, so
this is not a decision that turns on the weights. Score haircut: no score rests on a guess (there
is no 3); taking one point off each of B's two 4s gives 440, still first. The gap to the second
option is far above 10%, so no tie rule applies.

## Decision outcome

<!-- adr.v1: decision -->

We will add a managed layer above the team's locks whose values are final, find the global file through `XDG_CONFIG_HOME` or `%APPDATA%`, ignore a local file that git tracks, gate every layer file ahead of both off-switches, and make a stop gate that fails block once and then pass, because an administrator's value, a mistaken commit and a blinded gate must each be unable to change a gate unseen (D1 to D4), and ADR-0006 as written meets none of the four.

### The five rules, each against ADR-0006

**1. The managed layer (replaces "Foundry has no managed layer").** Precedence, lowest first:
defaults, global, team, local, with the team's locks bounding global and local as in ADR-0006;
then managed, above everything. A managed value is final: it wins over the local layer, the team
layer and a team lock, and it may loosen as well as tighten, because the administrator owns the
machine. The file is `managed-config.json`, at one fixed path per operating system, on the model
of Claude Code's managed settings (`https://code.claude.com/docs/en/managed-settings.md`, read on
2026-12-08):

| Operating system | Path |
|---|---|
| macOS | `/Library/Application Support/Foundry/managed-config.json` |
| Linux and WSL | `/etc/foundry/managed-config.json` |
| Windows | `C:\Program Files\Foundry\managed-config.json` |

No environment variable and no command-line option moves it, and the Windows path is the literal
drive `C:`. `locks` is read from the team file only; a managed file needs none. `foundry config
show --origin` prints `managed` as the origin of such a key and `managed` as its lock.

**2. The global file (replaces "no environment variable moves it" and ADR-0006 R8).** On Linux and
macOS: `$XDG_CONFIG_HOME/foundry/config.json` when `XDG_CONFIG_HOME` is an absolute path, else
`~/.config/foundry/config.json`. On Windows: `%APPDATA%\foundry\config.json` when `APPDATA` is an
absolute path, else `%USERPROFILE%\AppData\Roaming\foundry\config.json`. The reader reads the
environment-resolved file only. The write gates cover both the environment-resolved and the
home-default location, for the home directory the environment names and the one the operating
system reports, so moving the variable does not move a file out of the gate.

**3. A tracked local file (replaces the last sentence of ADR-0006 K7; corrected 2026-12-17).**
Every reader, the gates included, ignores `.foundry/config.local.json` when git tracks it; `foundry doctor`
and `foundry config show` exit 1 naming it. The advice is to read the file first, because its
values came with the repository, and then either untrack it (`git rm --cached` and a commit) or
delete it. Tracked means in the index OR in the last commit, so taking it out of the index alone
changes nothing, and under any name the file system may take for the same one. Git compares names
by ASCII case at most, so it lists every tracked file at that depth and Foundry compares: by one
folding of names on every platform (`lib/fold-name.mjs`), and by device and inode where the file
exists. A local file whose name on disk is not exactly `config.local.json` is not read (corrected
2026-12-24). Git is asked only when the local file exists, once (`git ls-files --with-tree=HEAD`,
retried without `--with-tree` before the first commit), in
the repository that holds the real `.foundry/` (for a submodule, the submodule), with every `GIT_`
variable but `GIT_CONFIG_*` removed. Its message is never parsed. When git cannot answer inside a
repository, or `.foundry` is a symbolic link, the file is ignored and the result is
could-not-measure (exit 2). A local file that is a symbolic link is not read (exit 2). Only the
local file of the outermost governing directory is read.

**4. Layer files are always gated (replaces ADR-0006 R3's exception and closes its open point
4).** A write to the managed file, the global file, the local file, the team file,
`overrides.json` or `approvals.json` is judged before the gate looks at `enforcement` or at
whether the project ran `foundry init`: asked through Write and Edit, denied through the shell.
No override and no approval opens it. In a project that never ran `foundry init` the gate covers
the managed, global and local files only, and records nothing there.

Corrected 2026-12-17. The shell gate first listed the commands that write; the review walked past
the list in some sixty ways (a wrapper such as `timeout`, `curl -o`, `eval`, a `cd` in a
subshell, a copied directory). It now asks the opposite question: a command that names a layer
file, runs in a directory that could hold one, or receives a layer's name from another command is
denied unless what it runs is on a short list of commands known to only read, or is a writer
whose every target can be read and is not a layer. Variables assigned in the same command are
expanded, every directory the command could be in is tried, and what a copy, a tar or zip archive
or a patch would put in place is read from the disk. A connector call is asked when a path or a
command in its arguments reaches a layer file. A command over the length the gate can check, or
naming more paths than it can compare in its time, is denied unread.

What the gates cannot see: a script file or a Makefile run by name, a program that builds the path
itself (`$(echo … | tr … …)`), an archive or a copy whose content cannot be read when the command
is judged (a pipe, a remote source, a format other than tar, gzip and zip), and a write made
outside a session, by a person or another program. For the global and the local file these rest on
rule 6. For the team file, `overrides.json` and `approvals.json` nothing holds the old value: the
change applies at once. This record said "rests on rule 6" for all of them until 2026-12-24.

Corrected 2026-12-24, after the re-review of 2026-12-18. A command on the read-only list can start
a program or write a file through its environment, a setting or an option, so those are judged too
(`lib/program-environment.mjs`): `EDITOR`, `PAGER` and their kin with anything but a plain program
name, every `GIT_*` variable and every `git -c` setting not known to be harmless, and the options
that run a program, whole or shortened (`--upload-p=`). What the shell itself computes from a value
in the same command (`${p#x}`, `${p/a/b}`, `${p:1}`, `${!p}`, `printf -v`) is computed by the gate
(`lib/shell-parameter.mjs`); an operator it cannot compute counts as a possible layer. A search that
removes or rewrites what it finds is asked whether it can reach a layer
(`lib/find-removals.mjs`, issue #183).

Git commands that rewrite files of the working tree are judged by what they would do to a layer
(`lib/git-tree-writes.mjs`, corrected 2026-12-18): `git checkout` and `git restore` of paths,
from the index or from a commit; `git reset --hard`, `--merge` and `--keep`; `git checkout -f`
and `git switch --discard-changes`; `git stash` in every form that writes (`push`, `save`,
`-u`, `-a`, `pop`, `apply`, `branch`); `git clean -f`; `git rm`; `git checkout-index`. When
their pathspecs, read with git's rules (globs, `:/`, `:(top)`, `:(icase)`, exclusions), cannot
cover a layer file, they pass without asking git. When they can, the gate asks git what the layer
would become: the blob in the index, the commit or the stash against the file as it is now, and
whether an untracked local file is ignored. It denies only a change. So `git reset --hard` and
`git checkout -- .` pass when no layer has an uncommitted edit, and are denied when they would
discard one; `git stash -a` and `git clean -fdx` are denied while a local file exists. To keep a
layer out, name the other paths or exclude it: `git checkout -- . ':!.foundry'`.

Git's answer holds only if nothing changes HEAD, the index or a stash before the command runs. So
the gate denies a covered command, without asking, when another command of the same text could
run first (`git reset --soft HEAD~1 && git reset --hard`), when the text or the environment points
git elsewhere (`GIT_DIR`, `GIT_INDEX_FILE`, `--git-dir`, `--work-tree`, `-c`), when the
directory cannot be known, and when git fails. A command run alone where there is no repository
passes: git fails there and writes nothing.

Switching branches without force stays allowed on purpose: git carries an uncommitted edit across
the switch or refuses, and a gate that denies `git switch` gets switched off. The team file of the
other branch then applies, as after `git pull` or `git merge`, which are not judged either: the
team file is reviewed in commits. A local file that a switch or a merge brings is tracked by git,
so rule 3 ignores it. `test/git-tree-writes.test.mjs` asserts every
case of this rule against a real repository, and the `NOT_SEEN` list in
`test/fixtures/layer-command-corpus.mjs` the cases of the paragraph above.

**5. Stop gates block once (new; ADR-0006 does not cover it, the milestone text did).** The hook
registry has a fourth class, `stop-gate`, for hooks on `Stop` and `SubagentStop`, and a third
failure policy, `block-once`. On a crash or an unreadable payload such a gate sends the turn back
once, saying that the check did not run, and passes the next time. It blocks only after creating
a marker with an exclusive create; a marker already present is removed and the call passes; a
marker that cannot be created passes. The marker is per gate and per session. It never blocks a
continuation the runtime marks `stop_hook_active`, a project that never ran `foundry init`, or a
gate that is switched off. Every such failure is recorded as `gate_could_not_measure`.

**6. The session record (new, 2026-12-17).** Session start records, for its session id, the
digest and the gate values of each personal layer file it finds, in
`~/.local/state/foundry/layer-records/` (`AppData\Local\foundry\layer-records` on Windows),
which the write gates cover as they cover a layer file. From then on every gate key has the
stricter of two values: the one the layers give now and the one they gave at the start. A
tightening applies at once; a loosening from a file that is new or changed waits for the next
session start, which names every loosened gate key to the person, with its file and value, and
every key held back. A record is created only by a session that starts (`startup`, `clear`,
`fork`), once per id, and never refreshed by a resume or a compaction. No record, for whatever
reason, means the team's position. The commands that report (`foundry config show`, `foundry
doctor`) answer for a session that starts now.

The same rule makes uncertainty strict: a managed file that cannot be read or names a setting
Foundry does not know imposes the strictest value of every gate key except the two that switch a
way of working on (`lateral.enabled`, `lateralStrike`); a team file that does not parse, or
whose `locks` is not an object, lets no personal value loosen a gate; a lock covers the keys below
its name, in any case, and a lock on `connectors.gate` also holds the lists that exempt from it;
a global file that `XDG_CONFIG_HOME` or `APPDATA` would put inside the project is not read.

This is not a boundary against arbitrary code. A program that runs as the same user can write a
layer file and its record, start a new session (`claude -p`) that trusts it, change the
environment Claude Code starts hooks with, switch hooks off in `.claude/settings.json`, or edit
the plugin itself. What the record closes is the way that needs none of that: a command whose
text does not show what it writes.

Corrected 2026-12-24, for the false blocks of issues #230 and #272. A heredoc body stored in a data
file is not read when every other command of the call is known not to run it. After a `cd` that
cannot be followed, a command passes only when its whole text is shown to do nothing but print.

A rule for targets that a variable spells in part (issue #294) was written and taken out again on
the same day: an independent review found that what a variable expands to depends on the shell, on
quoting and on the commands before it, in more ways than a list can hold. The same holds for a name
inside arithmetic. From this correction on, **a relaxation of the released rule needs a proof that
nothing new can be written; without one the released rule stays**, and the person runs the read
and the write as two commands. `test/released-refusals.test.mjs` replays what the released gate
refused and fails on a command that passes now without a named reason. Each command is also judged a
second time with only the words the shell hands to its programs (`lib/shell-plain-reading.mjs`). The hooks of
`foundry-growth` and `foundry-business` take `enforcement` from the layers of this record through
`foundry-core` (issue #248).

## Consequences

<!-- adr.v1: consequences.positive / .negative / .risks -->

**Positive**

- D1: one file binds every project on a machine; 0 of its keys can be changed from a lower layer.
- D2: 0 values reach a gate from a local file git tracks in the index or the last commit, under any name the file system may take for the same one or in a submodule, in a clone that never ran `doctor` too (`layer-session.test.mjs`, F4; `fold-name.test.mjs`; `config-layers-cli.test.mjs`).
- D3: in every state of the project, 0 of the review's bypass commands pass the shell gate, Write, Edit and connector calls to a layer file are asked, and a loosening of a personal layer that arrives another way is not in force before the next session start, which names it (`layer-command.test.mjs`, `layer-session.test.mjs`, `config-layer-writes.test.mjs`). Not "0 ways": rule 4 lists what no gate sees, and rule 6 what an arbitrary program can still do.
- D4: a failing stop gate is seen within 1 turn and blocks at most once per failure.
- D5: the global file follows 3 of 3 platform conventions.
- D6: 38 of 38 single-file cases are unchanged; a project with no personal or managed file takes the path it took before.

**Negative**

- We accept Performance efficiency at one `git` subprocess per hook run, with a timeout of up to 5 s, in every project that holds a local file, in exchange for Safety at 0 tracked local values reaching a gate.
- We accept Interaction capability at one more session start before a personal loosening applies, and at a false block for a command that names a layer file and is not on the read-only list (`npx prettier --check .foundry/config.json`), in exchange for Security at 0 of the review's bypasses passing.
- We accept Performance efficiency at a few milliseconds more per shell command (measured on macOS, median of the whole hook process: 30 to 37 ms for a compound command, and 31 to 40 ms when a local file is present, which costs one more git call), and at a denial for a command that names more paths than the gate can compare in its time.
- We accept Interaction capability at 0 ways for a person to override a managed value, and at one sent-back turn per failure of a stop gate, in exchange for Security at 0 managed keys changeable from below and Reliability at a failure seen within 1 turn.
- We accept Security at one more input to the layer lookup (two environment variables a repository's `.claude/settings.json` can set) in exchange for Flexibility at 3 of 3 platform conventions. ADR-0006's fitness line that forbade `process.env` in the layers module no longer holds and is withdrawn.
- ADR-0006's `--global-file PATH` option of `foundry config show` is not built: the reader finds the file by rule 2 only.

**Risks**

| Risk | Detection signal |
|---|---|
| A repository sets `XDG_CONFIG_HOME` in `.claude/settings.json` and ships a file there, which is then read as the global layer for every key its team file leaves unset | `foundry config show --origin` prints `global` as the origin, and `foundry doctor` prints the path of every layer file it read |
| The managed path is writable by an ordinary user (WSL's `/etc/foundry`, a machine where the user is a local administrator) | `foundry config show --origin` shows `managed` on keys nobody in the organisation set; Foundry does not check the file's owner |
| A stop gate with a persistent defect sends every turn back once | the count of `gate_could_not_measure` events in the project's metrics grows by two per turn |
| `git` is missing, slow or fails inside a repository, so the local layer is ignored | `foundry doctor` exits 2 with a could-not-measure line naming the local file |
| A machine that runs the test suite has a real global or managed Foundry file, which changes what every hook test sees | every test file starts from an empty home directory (`test/fixtures/own-home.mjs`), so a global file changes nothing; the managed path does not move, so `own-home.test.mjs` fails naming the file |
| An agent runs a script or a program that writes a layer file and then starts a new session that trusts it | that session's start names the loosened key, with its file and value, to the person |
| A read-only command the list does not know is blocked, and the person switches the gate off | the deny reason names the read commands that pass; the corpus of ordinary commands in `layer-command.test.mjs` grows with every report |
| The suite has run on macOS only: the Windows paths (`%APPDATA%`, `C:\Program Files`) are covered by tests that set the variables, not by a Windows run | the first CI run on Windows and Linux |

## Fitness function

The decision is violated when a managed value stops being final, a tracked local file is applied,
a layer file can be written unasked, a failing stop gate passes unseen or blocks twice, or a
single-file project resolves differently. One command fails on any of them and exits 0 on the
tree this record was written on:

```bash
node --test \
  plugins/foundry-core/test/config-layers-resolve.test.mjs \
  plugins/foundry-core/test/config-layers-cli.test.mjs \
  plugins/foundry-core/test/config-layer-writes.test.mjs \
  plugins/foundry-core/test/config-oracle.test.mjs \
  plugins/foundry-core/test/hook-failure-policy.test.mjs \
  plugins/foundry-core/test/layer-command.test.mjs \
  plugins/foundry-core/test/layer-session.test.mjs
```

It runs in CI with every other test of every plugin (`node --test 'plugins/*/test/*.test.mjs'`).

## Implementation notes

- The layer paths, the loader and the resolver are in `plugins/foundry-core/lib/config-layers.mjs`; the key registry that says which way is stricter is `lib/config-keys.mjs`; `config()` and `gatePolicy()` in `lib/foundry.mjs` apply the layers to the team position, and `teamConfig()` is what every writer reads, so a personal or managed value is never copied into the tracked file (ADR-0006 R7 stands).
- The write gates are `hooks/guard-write.mjs`, `hooks/guard-bash.mjs` and `hooks/connector-gate.mjs`, with `lib/switchboard-write.mjs` and `lib/layer-command.mjs` for shell forms (the read-only list is `lib/read-only-commands.mjs`, what copies, archives and patches hold `lib/bulk-contents.mjs`) and `lib/connector-layer.mjs` for connector calls. The session record is `lib/layer-session.mjs`, applied by `lib/layer-apply.mjs`.
- The stop-gate policy is `lib/stop-gate.mjs`; the declarations are in each plugin's `data/hook-registry.json`.
- User documentation: `site/src/content/docs/en/reference/configuration.md` (section "Layers") and `concepts/gates.md` (sections "Configuration layer files are always gated" and the hook registry), with the Italian pages beside them.
- Not decided here: whether Foundry should check the owner or the permissions of the managed file; whether a payload at a stdin limit should block once as well.

## Related

- ADR-0006, superseded in part by this record on the four points listed under **Supersedes**; the rest of it stands.
- ADR-0005 (security levels as category decisions) and M97, which read the layer model.
- Decisions D29 and D34 in `ROADMAP.md`; milestone M95; issues #169, #183, #229, #230, #231, #232, #247, #249, #253; the security review of 2026-12-17 and its re-review of 2026-12-18.
- Memory: fact-0026 (strictest wins across governing directories), fact-0036 (global, team and local layers), fact-0025, fact-0012, fact-0002.
- Supersedes / superseded by: — (ADR-0006 in part)
