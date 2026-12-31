---
title: Gates
description: How Emberdoor gates decide (deny, ask, block), what each enforcement level changes, how overrides expire, and where each gate's own reference page is.
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

A gate is a hook that inspects an action and returns a decision. Every blocking gate names the rule that fired and what to do instead, because a block with no way forward is just an obstacle. The details of each gate (hook event, exact message, override id, what it does not catch) are on [one reference page per gate](/en/reference/gates/); this page explains how they fit together.

## The gates

| Gate | Hook event | Decision | Page |
|---|---|---|---|
| Nine Bash rules: `emberdoor-config-write`, `rm-recursive-force`, `git-push-force`, `git-reset-hard-remote`, `git-clean-force`, `db-drop`, `chmod-777`, `curl-pipe-shell`, `history-rewrite` | `PreToolUse` on `Bash` and `PowerShell`; `PreSkillShellCommand` | deny (ask at `warn`, except skill-injected: deny) | [index](/en/reference/gates/) |
| Work git can throw away, a commit on the default branch, removal of the project folder | `PreToolUse` on `Bash` and `PowerShell`; `PreSkillShellCommand` | ask, also at `warn`; the project can set `defaultBranchCommit` to `deny` or `off` | [git-discard-work](/en/reference/gates/git-discard-work/), [git-commit-default-branch](/en/reference/gates/git-commit-default-branch/), [project-folder-removal](/en/reference/gates/project-folder-removal/) |
| Secret detectors (ten formats) | `PreToolUse` on `Write`, `Edit`, `NotebookEdit`; on `Bash` and `PowerShell` for content a command writes inline ([Shell writes](#shell-writes-pretooluse-and-preskillshellcommand-on-bash-and-powershell)) | deny | [secrets](/en/reference/gates/secrets/) |
| Protected paths | same, for the write targets a shell command names | ask | [protected-path](/en/reference/gates/protected-path/) |
| Emberdoor's own config files | `PreToolUse` on `Write`, `Edit`, `NotebookEdit` | ask, always | [emberdoor-config](/en/reference/gates/emberdoor-config/) |
| Settings of Claude Code that switch the hooks off | `PreToolUse` on `Write`, `Edit`, `Bash` and `PowerShell` | ask, always | [hooks-off](/en/reference/gates/hooks-off/) |
| Read before write | same | ask | [read-before-write](/en/reference/gates/read-before-write/) |
| Connector gate | `PreToolUse` on `mcp__.*` | ask; deny under `scale: enterprise` without an approver | [connector](/en/reference/gates/connector/) |
| Completion claims | `Stop`, `SubagentStop` | block for a short list of phrases, else a receipt | [verify-before-claiming](/en/reference/gates/verify-before-claiming/) |
| Subagent returns | `SubagentStop` | block | [subagent-firewall](/en/reference/gates/subagent-firewall/) |
| Strike trace | `SubagentStop` | context or block; ships off | [strike-check](/en/reference/gates/strike-check/) |
| Unreadable input, oversized command | `PreToolUse` | deny | [unreadable-input](/en/reference/gates/unreadable-input/), [command-too-long](/en/reference/gates/command-too-long/) |

The Bash rules are pattern matches on the command text, with a shell-aware tokenizer for `rm`, `git push`, `git reset` and `git clean`; they are not a sandbox. A destructive command hidden behind a variable or a script file is not seen. A heredoc body that is only written to a file (`cat > notes.md <<'EOF'`) is not read as commands, while a heredoc fed to a shell or any other program is; each rule's page, for example [rm-recursive-force](/en/reference/gates/rm-recursive-force/), states the exact conditions. The same script also judges the files a command writes, by the rules a Write meets: see [Shell writes](#shell-writes-pretooluse-and-preskillshellcommand-on-bash-and-powershell). Commands that only read or print text (`grep`, `cat`, `echo`, `git log`, `git commit -m`) are exempt, unless a stage of the same pipeline is destructive.

`validate-contract.mjs` (`PostToolUse` on `Write` and `Edit`) is **not a gate**: it runs after the write and returns violations as context. The blocking path for contracts is `blackboard_write`, which validates before writing. See [Contracts](/en/concepts/contracts/).

## Shell writes: `PreToolUse` and `PreSkillShellCommand` on `Bash` and `PowerShell`

Claude Code's auto and bypassPermissions modes route many edits through the shell
([anthropics/claude-code#89251](https://github.com/anthropics/claude-code/issues/89251), open),
where the `Write|Edit|NotebookEdit` matcher never fires. So `guard-bash.mjs` also finds the files a
command writes and applies the secret and protected-path rules to them, from the same rule list
(`lib/write-rules.mjs`, shared with `guard-write.mjs`):

- **Secrets.** Content the command writes inline is scanned by the same detectors: the arguments
  of `echo` and `printf`, a heredoc or here-string fed to `cat`, `tee` or a bare redirection, and
  the script of `sed -i` or `perl -i`; in PowerShell, the arguments of the write cmdlets and a
  string or here-string at the head of a pipeline. A match is **denied, with no override**, at
  every enforcement level. The `.example`, `.sample` and `.template` exemption and the three AWS
  documentation values apply as they do to a Write. A credential on the command line of a program
  (`psql "postgres://…" > out.txt`) is not content written to a file and is not scanned.
- **Protected paths.** A target that matches `protectedPaths` **escalates** under the gate id
  `protected-path`, with the same override, as a Write to that path does. Targets are the
  destinations of redirections (`>`, `>>`, `>|`, `&>`), `tee`, `cp`, `mv`, `install`, `dd of=`,
  `sed -i`, `perl -i`, `truncate`, `rm`, `touch`, `curl -o` and the PowerShell write cmdlets. A
  relative target is resolved against the session's working directory and every `cd` before it;
  globs are expanded against the files on disk and brace groups textually; quotes, symlinks and
  letter case are resolved as for a Write. A command a skill injects while loading cannot prompt,
  so there the escalation is a deny that says so and prints the override.

The read-before-write rule is **not** applied to shell writes. `mkdir` and `rmdir` are not judged.

**What was measured.** A corpus of 126 shell-write forms
(`plugins/emberdoor-core/test/fixtures/shell-writes.jsonl`) was labelled `judgeable` or `residual`
before any run. Measured on 2026-12-07 on one macOS machine, by
`plugins/emberdoor-core/test/shell-writes.test.mjs`: before the change, 0 of 55 judgeable
protected-path forms escalated and 0 of 22 judgeable secret forms were denied; after it, 55 of 55
escalate and 22 of 22 are denied, and 13 of 13 negative controls get no decision. The second corpus
(`plugins/emberdoor-core/test/fixtures/shell-readonly.jsonl`) holds 68 commands that should get no
decision: 57 read-only ones (`cat`, `grep`, `sed -n`, `git diff`, `2>/dev/null` and others) and 11
added on 2026-12-08 from false positives measured on real sessions, where a gate fired on text that
is never executed (a heredoc body written to a file, a JavaScript string, a look-alike path).
Measured on 2026-12-08 on one macOS machine: with M82 alone, 60 of the 68 got no decision and the
other 8 were denied by older rules that read never-executed text as commands (a phrase inside a
heredoc body being written to a file, a property named `emberdoor` in `node -e` code). Since the
heredoc fix (issue #166) all 68 get no decision. These are counts on that
corpus, not a guarantee about commands outside it.

**What is not judged (the residual).** The hook receives the command string and nothing else. The
36 residual forms of the corpus, all of them:

- The target is not on the command line:
  `> "$OUT"`, `> "$DIR/package-lock.json"`, `cd "$REPO" && echo x > file`,
  `F=package-lock.json; echo x > $F`, `> $(git rev-parse --show-toplevel)/file`,
  `sed -i … $(git ls-files '*.yml')`, `> .github/workflows/$NAME.yml`,
  `while read f; do echo x > "$f"; done`, `w() { cat > "$1"; }; w file`, `sed -i … **/*.lock`.
  Four of these are still asked, conservatively and without any claim: a leading variable directory
  and a `cd` to a variable are judged as if the file sat in the project root, a variable inside a
  file name keeps its literal directory, and `**` is walked up to 256 directories and asked past
  that.
- The content is not on the command line, so the secret scan cannot read it (the target is still
  judged): `echo "$CONTENT" > file`, `cat secrets.txt > file`.
- The write happens inside another program's code:
  `python3 -c "open(…, 'w')"`, `node -e "fs.writeFileSync(…)"`, `python3 - <<'EOF'`,
  `awk '{ print > "file" }'`, `find … -exec sed -i … {} +`, `… | xargs sed -i …`, `eval "…"`.
- The files written are not named: `cp -r staging/. .github/`,
  `mv .github/workflows .github/workflows.off`, `tar -xf ci.tar -C .github/workflows`,
  `git apply ci.patch`. The `tar` form is asked on this corpus only because the archive's own name
  resolves inside the protected directory; the members are never read.
- **A child process writes the file.** `npm install`, `make lockfile`, `./scripts/update-ci.sh`,
  `node scripts/gen-workflows.js`, `docker run -v "$PWD":/w …`. A script, `npm run`, `make` or an
  interpreter running a file writes whatever its code says, and no hook sees it. This is a limit
  of hooks, not a gap to be closed.
- PowerShell, where the parser yields no write target:
  `[IO.File]::WriteAllText(…)`, `$p = 'package-lock.json'; Set-Content $p`,
  `Set-Content -Path (Join-Path $PWD 'file')`, `ForEach-Object { Set-Content $_ }`,
  `Invoke-WebRequest -OutFile`, `Export-Csv`, `pwsh -File update-ci.ps1`, and content from a
  variable (`Set-Content file $content`).

**Where it asks about ordinary work.** The rule is the Write rule, so it asks wherever a Write
would: `rm package-lock.json`, `touch yarn.lock`, `git checkout -- package-lock.json` and
`git restore` of a protected file, and a copy to a protected name outside the project
(`cp yarn.lock /tmp/copy.lock`) are all asked. An expiring `protected-path` override silences them.

## Fail closed, and when a gate stays silent

A gate is silent (no opinion) until the project ran `emberdoor init`, and under `enforcement: "off"` (`strike-check` follows its own two settings instead), with one exception: a write to a configuration layer file is judged ahead of both switches ([below](#configuration-layer-files-are-always-gated)). Past those switches, a payload the gate cannot read is a deny, not a pass, and a gate that throws is a deny: [unreadable-input](/en/reference/gates/unreadable-input/). Nested `.git` directories and planted `.emberdoor/` directories cannot weaken a gate: every governing `.emberdoor/` votes and the strictest setting wins.

With `runtime.unsupported: "block"` in the configuration (default `"warn"`), a Claude Code version too old to run a protection the project switched on turns every gated call into a deny.

## What each enforcement level does

`enforcement` in `.emberdoor/config.json` is `gate` (default), `warn` or `off`.

| Gate | `gate` | `warn` | `off` |
|---|---|---|---|
| Bash rules | deny | ask (skill-injected: deny) | no opinion |
| Secret detectors | deny | deny | no opinion |
| `emberdoor-config-write` (a shell write to a configuration file) | deny | ask (skill-injected: deny) | deny |
| `emberdoor-config` (a Write or Edit of a configuration file) | ask | ask | ask |
| Protected paths, `read-before-write` | ask | ask | no opinion |
| Connector gate | ask | ask | no opinion (also off with `connectors.gate: false`) |
| `verify-before-claiming` | block for a short list of phrases, else a receipt | the same (needs `verifyOnStop`) | not run |
| Subagent firewall | block | block | not run |
| `strike-check` | by `lateralStrike` | by `lateralStrike` | by `lateralStrike` (`enforcement` is not read) |

`strike-check` also needs `lateral.enabled: true`; with the shipped values it does nothing.

At `warn` the secret detectors still deny, because a leaked credential has to be rotated, not retried. A skill-injected command cannot be asked about: Claude Code treats `ask` on `PreSkillShellCommand` as deny, and the message says so.

## Configuration layer files are always gated

Emberdoor's configuration has layers: a global file for one person across every project, the team file tracked in the project, a local file for one person in one project, and a managed file an administrator installs. For each key the value in effect comes from the nearest layer that sets it (local, then team, then global, then the default), a team lock bounds what a personal layer may do, and the managed file is above everything: [Configuration layers](/en/reference/configuration/#layers). A personal layer is allowed to switch gates off, `enforcement: "off"` included, unless the team locks the key. So the gate on writes to these files is the only thing between an agent and switched-off gates, and it does not depend on any of them.

| Layer | File | Who writes it |
|---|---|---|
| global | `$XDG_CONFIG_HOME/emberdoor/config.json` when that variable holds an absolute path, otherwise `~/.config/emberdoor/config.json`; on Windows `%APPDATA%\emberdoor\config.json`, otherwise `%USERPROFILE%\AppData\Roaming\emberdoor\config.json` | you, for every project on the machine |
| team | `.emberdoor/config.json`, with `overrides.json` and `approvals.json` | the team, in a reviewed commit |
| local | `.emberdoor/config.local.json` | you, for one project; never tracked |
| managed | macOS `/Library/Application Support/Emberdoor/managed-config.json`; Linux and WSL `/etc/emberdoor/managed-config.json`; Windows `C:\Program Files\Emberdoor\managed-config.json` | an administrator |

The managed path follows Claude Code's managed settings, which live in the sibling directories `/Library/Application Support/ClaudeCode/`, `/etc/claude-code/` and `C:\Program Files\ClaudeCode\`. No environment variable moves it, and the Windows path is the literal drive `C:`, because a session able to point it elsewhere could remove the one layer nobody is meant to override. The global file is gated at the location the environment names and at the default location under the home directory, both of them, so setting `XDG_CONFIG_HOME` or `HOME` in a session does not leave the other location writable unseen.

What the gate does, in every session:

- A Write, Edit or NotebookEdit of any of these files is asked ([emberdoor-config](/en/reference/gates/emberdoor-config/)); a shell command that writes the team file, `overrides.json`, `approvals.json` or `decisions.jsonl` is denied, and one that writes only the local, the global or the managed file or `rules.json` is asked ([emberdoor-config-write](/en/reference/gates/emberdoor-config-write/)); a connector call whose arguments name one, by path or in a command, is asked, and so is a call with more paths or commands than the gate checks. None has an override.
- `enforcement: "off"` does not silence it, whichever layer set it: every case is then a question. Everything else that `off` silences stays silent.
- The global, the local and the managed file are gated also in a project that never ran `emberdoor init`. Nothing is recorded there, because recording would create `.emberdoor/`. The team files of such a project are not gated: there is no Emberdoor project to protect yet.
- A symbolic link to one of these files, a link in its place, a hard link (to the team and the local file too), and the directory that holds only the global or the managed file are the file. A name that differs only in ways a file system may ignore (upper and lower case, a letter with the same capital, a ligature, how an accent is composed) is the same name on every system; on Windows so is one that differs by trailing dots or spaces, or by `::$DATA`.

How the shell gate decides. It does not look for the commands that write, because that list never ends. It asks the opposite question. A command that names a layer file, runs in a directory that could hold one, or receives a layer's name from another command (`echo FILE | xargs cp e`) is stopped, with a refusal or a question as said above, unless what it runs only reads (`cat`, `jq`, `grep`, `head`, `ls`, `diff`, `git diff`, `git log`, `git show`, `git add`, `git commit`, `gh` and a few dozen more), or is a writer such as `cp`, `mv` or `tee` whose targets can all be read and none is a layer. To look at a layer file, use one of those, or the Read tool. In more detail:

- Variables assigned in the same command, `${VAR:-default}`, `$PWD` and `$(pwd)` are expanded; a part that cannot be known counts as anything.
- A target that holds a variable the command does not settle itself counts as a layer when the same command names one, even where the name around the variable looks harmless: `cat .emberdoor/config.json; cp a "dist-$v"` is denied, and passes with `v=1.2;` before it ([#294](https://github.com/fedcal/emberdoor/issues/294)). Run the read and the write as two commands, write the target out in full, or use the Read and Write tools.
- After a `cd` whose directory the gate cannot tell, a command that only prints passes (`cd "$(git rev-parse --show-toplevel)" && cat .emberdoor/config.json`). With a variable, a redirection or any other program in it, `git diff` included, it is denied; so is arithmetic on a name, such as `$((i + 1))`, inside quotes beside a layer ([#230](https://github.com/fedcal/emberdoor/issues/230)). Run the read on its own, or give its directory by name.
- Every directory the command could be in is tried: a `cd` that may have failed, sits in a pipeline, a subshell or a loop adds a directory, it does not replace one.
- Wrappers are looked through (`timeout`, `nice`, `sudo`, `env`, `stdbuf`, `command`, `exec`), and a command word that is redefined in the command, comes from a variable or a substitution, or is found through a changed `PATH` is not a reader.
- What a copy (`cp -R`, `rsync`, `ditto`, `mv`, `ln`), a tar or zip archive (gzip included) or a patch (`git apply`, `patch`) would put in place is read from the disk, so `cp -R evil/. .` is asked about when `evil/` holds a layer file and `cp -R . /tmp/backup` passes.
- With a local file present, the git commands that change what git tracks without naming it are asked about: `git read-tree`, `git update-index --force-remove`, `git add -f` of everything, `rm .git/index`.
- A heredoc body is data unless the command can run it: fed to a shell, written to a script the command then runs, or holding `$( … )` under an unquoted delimiter. A commit or pull-request message built with `"$(cat <<'EOF' … )"` is not read. Text stored in a data file (`.json`, `.md`, `.txt`, `.log` and similar) beside `node script.mjs`, `node --test FILE` or `gh issue create` is not read either; next to a command the gate does not know, it is. To create a file whose text mentions a layer file, the Write tool always works.
- A command over 100,000 characters is denied unread ([command-too-long](/en/reference/gates/command-too-long/)); under `enforcement: "off"`, and in a project that never ran `emberdoor init`, it is asked. One that names more paths than the gate can compare is asked everywhere, and so is a write larger than the hook may read.

What the command line does not show: a script file or a Makefile run by name, a program that builds the path itself, an archive or a copy whose content cannot be read when the command is judged (a pipe, a remote source, bzip2, xz, 7z). Some spellings of the shells themselves are not followed either: zsh and PowerShell have forms of their own for a variable or a file name that the gate does not read. For a personal layer put in place this way, the session record holds. The team file, `overrides.json` and `approvals.json` have no second net ([#293](https://github.com/fedcal/emberdoor/issues/293)): a change to one of them applies at once, and shows in `git diff`. The text gate is a help against mistakes, not a sandbox; to confine what a command can write, use the sandbox of Claude Code or the permissions of the operating system.

Git commands that rewrite files of the working tree are judged by what they would do to a layer: `git checkout` and `git restore` of paths, `git reset --hard`, `git checkout -f`, `git switch --discard-changes`, `git stash` in every form that writes, `git clean -f`, `git rm` and `git checkout-index`. When their paths cannot cover a layer file, read with git's rules (globs, `:/`, exclusions), they pass at once. When they can, the gate asks git what the layer would become, from the index, the commit or the stash, and asks you only about a change. So `git reset --hard` and `git checkout -- .` pass when no layer has an uncommitted edit, and are asked about when they would discard one; `git stash -a` and `git clean -fdx` are asked about while a local file exists. To keep a layer out, name the other paths or exclude it: `git checkout -- . ':!.emberdoor'`. Several git commands in one call are followed one after the other: `add`, `commit`, `stash`, `fetch`, `switch`, `reset`, `merge` and their like, so `git stash && git stash pop` passes when no layer has an edit. The gate asks you when it cannot follow them (a loop, `bash -c`, `git update-ref`, an archive unpacked before), when git is pointed elsewhere (`GIT_DIR`, `--git-dir`, `-c core.…`) and when git fails. A program that is not git (`npm test && git stash`) is no reason to ask. Switching branches without force stays allowed, as do `git pull` and `git merge`: the team file of the other branch applies, because the team file is reviewed in commits, and a gate that denies `git switch` gets switched off.

**The session record.** At its start a session records, for its id, a digest and the gate values of each personal layer file it finds, in `~/.local/state/emberdoor/layer-records/` (`AppData\Local\emberdoor\layer-records` under the home directory on Windows), which is gated like a layer file. From then on every gate key has the stricter of two values: the one the files give now and the one they gave when the session started. A tightening applies at once. A loosening from a file that is new or changed waits for the next session start, which names it. Every start of a session, except after a compaction, tells you each gate key a personal or the managed layer loosens, with its file and value, each key held back, and each gate setting of a personal file that does not apply, with the reason. A record is written only when a personal file exists, only by a session that starts (`startup`, `clear`, `fork`), once per id, and never refreshed by a resume or a compaction; no record means the team's value. `emberdoor config show` and `emberdoor doctor` answer for a session that starts now.

What it cannot do:

- **It sees only what a Claude Code session does.** A file changed from another terminal, in an editor, by a script run outside a session or by another program is not seen by any hook. The managed file is protected from that by the operating system's permissions on its directory, the global and the local file by nothing but your account.
- **It is not a boundary against a program that runs as you.** Such a program can write a layer file and its record, start a new session (`claude -p`) that trusts the file, change the environment Claude Code starts hooks with, switch hooks off in `.claude/settings.json`, or edit the plugin. That new session's start names the loosened key.
- A read-only command the list does not know is denied when it names a layer file (`npx prettier --check .emberdoor/config.json`). Use `cat` or `jq`, or ask for the command to be added.
- A directory above the configuration directory can be moved or replaced without naming the file (`mv ~/.config ~/.config.old`); a removal of a directory that holds a layer file is denied when the command names it, and `rsync --delete` and `git clean` are not followed.
- On WSL `/etc/emberdoor` may be writable by the user, as Claude Code's documentation notes for `/etc/claude-code`; an administrator of the machine can always edit the managed file.

## Overrides

`emberdoor init` creates `.emberdoor/overrides.json`:

```json
{
  "_comment": "Each override must state why it exists and when it expires. Expired overrides stop applying.",
  "overrides": []
}
```

An entry names the gate id, a reason and an expiry date:

```json
{ "overrides": [ { "gate": "git-push-force", "reason": "Rewriting release/2.3; not shared yet", "expires": "2026-09-10" } ] }
```

- Overridable ids: eight of the nine Bash rule ids (all but `emberdoor-config-write`), `git-discard-work`, `git-commit-default-branch`, `protected-path` (one id for the whole list) and `read-before-write`. `emberdoor-config-write`, secrets, `emberdoor-config`, `hooks-off`, `verify-before-claiming`, `subagent-firewall`, the connector gate, `command-too-long` and `unreadable-input` have no override id; each page names its config switch.
- The first entry for an id wins. An entry whose `expires` is past, missing, or not a `YYYY-MM-DD` date does not apply: a permanent override is not expressible.
- An override counts only when every governing `.emberdoor/` has it active.
- Using one for a Bash rule records `gate_override_used` with the length and a hash of your reason, never its text. `emberdoor doctor` fails on expired entries still in the file.
- `overrides.json` is itself guarded: a Bash write to it is denied by `emberdoor-config-write` and an Edit asks via `emberdoor-config`, so an agent cannot grant itself an override. Edit it yourself or in a reviewed commit.

## What is recorded

Each decision appends one line to `.emberdoor/metrics/events.jsonl` (gitignored; nothing leaves the machine): `gate_blocked` with the gate id and tool, `gate_escalated` and `gate_warned` with a hash of the file path or the tool, `gate_override_used` with the reason's length and hash, and `gate_decision` when the auto-mode classifier denies a call. Tool and agent names keep letters, digits and `_.:-` only. Hook timings go to `timings.jsonl` beside it, so they never push gate events out of the log. If `events.jsonl` is not a regular file (a link, a FIFO), nothing is written to it and no hook waits. Count them per gate:

```bash
node plugins/emberdoor-core/bin/emberdoor.mjs gates report [--json]
```

Exit `0` when measured, `2` when the log cannot be read. A gate that fires constantly is telling you something about the work or about a rule that is wrong for this project.

## Non-blocking hooks

| Hook | Event | What it does |
|---|---|---|
| `session-start.mjs` | `SessionStart` on `startup`, `resume`, `clear`, `compact`, `fork` | Injects the memory index (cut past `indexTokenBudget`), the runbook list and a one-line git summary |
| `prompt-context.mjs` | `UserPromptSubmit` | Injects up to 5 matching facts and any triggered runbook |
| `track-read.mjs` | `PostToolUse` | Fills the read ledger for `read-before-write` |
| `lateral-inject.mjs` | `SubagentStart` | Sends the lateral protocol card to pilot agents when `lateral.enabled` is `true` |
| `precompact-persist.mjs` | `PreCompact` | Asks for unrecorded decisions to be written to memory |
| `model-switch.mjs` | `PostModelSwitch` | Records a `model_switch` metric |
| `session-end.mjs` | `SessionEnd` | Records one telemetry line (budget 1.5 s) |

## Every registered hook

One row per entry of every plugin's `hooks.json`. Each plugin declares its hooks in `data/hook-registry.json`; the table below is generated from those declarations, and `emberdoor hooks list` prints the same rows with each hook's state in your project (`on`, `off` with the key and value that switched it off, or `inactive` before `emberdoor init`). A test fails when a `hooks.json` entry has no declaration.

The class says what a hook can do, and what it does when it cannot do its job:

- `gate`: decides before a call runs. A crash and unreadable input both deny the call.
- `stop-gate`: can send a turn back (`Stop`, `SubagentStop`). On a crash or unreadable input it blocks once, saying that the check did not run, and passes the next time (`block-once`). It blocks only after it has created a marker in `.emberdoor/scratch/`, named after the gate and the session; a marker already there makes it pass. For failures whose payload it can read, a gate therefore never sends the same session back twice in a row. A payload it cannot read names no session and has one marker per gate and project, so the bound is two blocks in a row; in every case there is no loop. It blocks only in an initialised project in which the gate is switched on, never on a continuation the runtime marks `stop_hook_active`; each failure is recorded as `gate_could_not_measure`. A payload at a stdin limit, and a transcript `stop-verify` cannot read, give no opinion and are recorded the same way; `emberdoor gates report` prints the count.
- `context`: adds text to the session. Never an opinion.
- `record`: writes a ledger or a metric. Never an opinion.

The last two columns are proved by one test per hook against the real script.

Every hook also stops reading its input at two limits, declared per hook in the same file: an idle deadline (no byte arrives for that long and the pipe is still open) and a payload cap. At either limit a `gate` denies the call, with a reason saying its input was unreadable, and every other hook gives no opinion. The deadline is at most half of the timeout `hooks.json` gives the hook, so a hook answers before Claude Code would stop it. These limits are fixed in the plugin: no configuration key changes them yet, so you cannot lower them for your project.

<!-- gen:hook-registry -->
| Hook | Plugin | Class | Registered on | Switch key | Input deadline and cap | On a crash | On unreadable input |
|---|---|---|---|---|---|---|---|
| `action-ledger` | `emberdoor-business` | `record` | `PostToolUse`, `Bash\|PowerShell\|Monitor\|Write\|Edit\|WebFetch` | `enforcement`, `business.actionLedger` | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `action-ledger` | `emberdoor-business` | `record` | `PostToolUse`, `mcp__.*` | `enforcement`, `business.actionLedger` | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `action-ledger` | `emberdoor-business` | `record` | `PostToolUseFailure`, `Bash\|PowerShell\|Monitor\|Write\|Edit\|WebFetch` | `enforcement`, `business.actionLedger` | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `action-ledger` | `emberdoor-business` | `record` | `PostToolUseFailure`, `mcp__.*` | `enforcement`, `business.actionLedger` | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `action-ledger` | `emberdoor-business` | `record` | `PreSkillShellCommand`, `Bash\|PowerShell` | `enforcement`, `business.actionLedger` | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `session-start` | `emberdoor-core` | `context` | `SessionStart`, `startup\|resume\|clear\|compact\|fork` | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `prompt-context` | `emberdoor-core` | `context` | `UserPromptSubmit`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `guard-bash` | `emberdoor-core` | `gate` | `PreToolUse`, `Bash\|Monitor` | `enforcement` | 2000 ms, 4 MiB | `deny` | `deny` |
| `guard-bash` | `emberdoor-core` | `gate` | `PreToolUse`, `PowerShell` | `enforcement` | 2000 ms, 4 MiB | `deny` | `deny` |
| `guard-write` | `emberdoor-core` | `gate` | `PreToolUse`, `Write\|Edit\|NotebookEdit` | `enforcement` | 2000 ms, 32 MiB | `deny` | `deny` |
| `guard-read` | `emberdoor-core` | `gate` | `PreToolUse`, `Read\|Grep` | `enforcement` | 2000 ms, 32 MiB | `deny` | `deny` |
| `connector-gate` | `emberdoor-core` | `gate` | `PreToolUse`, `mcp__.*` | `enforcement`, `connectors.gate` | 2000 ms, 32 MiB | `deny` | `deny` |
| `guard-bash` | `emberdoor-core` | `gate` | `PreSkillShellCommand`, `Bash` | `enforcement` | 2000 ms, 4 MiB | `deny` | `deny` |
| `guard-bash` | `emberdoor-core` | `gate` | `PreSkillShellCommand`, `PowerShell` | `enforcement` | 2000 ms, 4 MiB | `deny` | `deny` |
| `validate-contract` | `emberdoor-core` | `context` | `PostToolUse`, `Write\|Edit` | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `track-read` | `emberdoor-core` | `record` | `PostToolUse`, `Read\|Grep\|Write\|Edit\|NotebookEdit` | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `receipt-relay` | `emberdoor-core` | `context` | `PostToolUse`, `Agent\|Task` | `enforcement`, `verifyOnStop`, `verify.gate`, `verify.subagents` | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `lateral-inject` | `emberdoor-core` | `context` | `SubagentStart`, every call | `lateral.enabled` | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `subagent-firewall` | `emberdoor-core` | `stop-gate` | `SubagentStop`, every call | `enforcement` | 2000 ms, 32 MiB | `block-once` | `block-once` |
| `strike-check` | `emberdoor-core` | `stop-gate` | `SubagentStop`, every call | `lateralStrike`, `lateral.enabled` | 2000 ms, 32 MiB | `block-once` | `block-once` |
| `stop-verify` | `emberdoor-core` | `stop-gate` | `SubagentStop`, every call | `enforcement`, `verifyOnStop` | 2000 ms, 32 MiB | `block-once` | `block-once` |
| `stop-verify` | `emberdoor-core` | `stop-gate` | `Stop`, every call | `enforcement`, `verifyOnStop` | 2000 ms, 32 MiB | `block-once` | `block-once` |
| `precompact-persist` | `emberdoor-core` | `context` | `PreCompact`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `session-end` | `emberdoor-core` | `record` | `SessionEnd`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `model-switch` | `emberdoor-core` | `record` | `PostModelSwitch`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `permission-denied` | `emberdoor-core` | `record` | `PermissionDenied`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `guard-claims` | `emberdoor-growth` | `gate` | `PreToolUse`, `Write\|Edit` | `enforcement`, `growth.claimGuard` | 2000 ms, 32 MiB | `deny` | `deny` |
| `office-record` | `emberdoor-office` | `record` | `SessionStart`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `UserPromptSubmit`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `SubagentStart`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `SubagentStop`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `PreToolUse`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `PostToolUse`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `PostToolUseFailure`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `PostToolBatch`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `PermissionRequest`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `PermissionDenied`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `TaskCreated`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `TaskCompleted`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `Stop`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `StopFailure`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
| `office-record` | `emberdoor-office` | `record` | `SessionEnd`, every call | none | 2000 ms, 32 MiB | `no-opinion` | `no-opinion` |
<!-- /gen:hook-registry -->
