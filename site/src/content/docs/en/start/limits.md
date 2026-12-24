---
title: Limits
description: What Foundry's gates enforce, what they cannot see, the known ways around them, and what Foundry is not. Read it before you rely on a gate.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Foundry applies a fixed set of rules through Claude Code hooks. This page states where those rules
stop. The list of bypass classes was last reviewed on 2026-12-05; the security fixes in commits
`fdbe3cf`, `c1ea8c2` and `e42bd85` that day show that the surface is still being closed.

## Which rules are applied

Foundry enforces its own gates: the completion-claim gate, the destructive-command rules, the
secret detectors, the protected-path escalation, the subagent return budget and contract validation
on `blackboard_write`. It does not turn arbitrary text in your `CLAUDE.md`, a skill or a rules
file into an enforced rule. A few gates are configurable (`protectedPaths`, `connectors.toolClasses`
and overrides); the rest are fixed. [Gates](/foundry/en/concepts/gates/) lists each one.

## Every rule, its switch and its override

<!-- gen:gates:start -->

Generated from the pages under [Gates](/foundry/en/reference/gates/). A rule with an override id accepts an expiring entry in `.foundry/overrides.json`; a rule marked "none" does not. The Bash rules (9) are `foundry-config-write`, `rm-recursive-force`, `git-push-force`, `git-reset-hard-remote`, `git-clean-force`, `db-drop`, `chmod-777`, `curl-pipe-shell` and `history-rewrite`.

| Rule | Hook script | Decision | Override | Switch |
|---|---|---|---|---|
| [`chmod-777`](/foundry/en/reference/gates/chmod-777/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`command-too-long`](/foundry/en/reference/gates/command-too-long/) | `guard-bash.mjs` | deny | none | `enforcement: "off"` |
| [`connector`](/foundry/en/reference/gates/connector/) | `connector-gate.mjs` | ask at `gate` and at `warn`; deny under `scale: enterprise` without an approver | none | `connectors.gate: false` |
| [`curl-pipe-shell`](/foundry/en/reference/gates/curl-pipe-shell/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`db-drop`](/foundry/en/reference/gates/db-drop/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`foundry-config`](/foundry/en/reference/gates/foundry-config/) | `guard-write.mjs` | ask at `gate` and at `warn` | none | `enforcement: "off"` |
| [`foundry-config-write`](/foundry/en/reference/gates/foundry-config-write/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | none | `enforcement: "off"` |
| [`git-clean-force`](/foundry/en/reference/gates/git-clean-force/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`git-push-force`](/foundry/en/reference/gates/git-push-force/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`git-reset-hard-remote`](/foundry/en/reference/gates/git-reset-hard-remote/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`history-rewrite`](/foundry/en/reference/gates/history-rewrite/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`protected-path`](/foundry/en/reference/gates/protected-path/) | `guard-write.mjs`, `guard-bash.mjs` | ask at `gate` and at `warn` | `overrides.json` | `protectedPaths: []` |
| [`read-before-write`](/foundry/en/reference/gates/read-before-write/) | `guard-write.mjs` | ask at `gate` and at `warn` | `overrides.json` | `readBeforeWrite: false` |
| [`rm-recursive-force`](/foundry/en/reference/gates/rm-recursive-force/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`second-state-folder`](/foundry/en/reference/gates/second-state-folder/) | `guard-write.mjs`, `guard-bash.mjs` | deny | none | `enforcement: "off"` |
| [`secrets`](/foundry/en/reference/gates/secrets/) | `guard-write.mjs`, `guard-bash.mjs` | deny at `gate` and at `warn` | none | `secretScan: false` |
| [`skill-shell-command`](/foundry/en/reference/gates/skill-shell-command/) | `guard-bash.mjs` | deny at `gate` and at `warn` | `overrides.json` | `enforcement: "off"` |
| [`strike-check`](/foundry/en/reference/gates/strike-check/) | `strike-check.mjs` | by `lateralStrike`: `block` blocks, `warn` adds context | none | `lateralStrike: "off"` (default) |
| [`subagent-firewall`](/foundry/en/reference/gates/subagent-firewall/) | `subagent-firewall.mjs` | block at `gate` and at `warn` | none | `enforcement: "off"` |
| [`unreadable-input`](/foundry/en/reference/gates/unreadable-input/) | `guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs` | deny at `gate` and at `warn` | none | `enforcement: "off"` |
| [`verify-before-claiming`](/foundry/en/reference/gates/verify-before-claiming/) | `stop-verify.mjs` | block at `gate` and at `warn` | none | `verifyOnStop: false` |

<!-- gen:gates:end -->

## What the completion gate refuses

By default `verify-before-claiming` refuses little. It reads every claim, writes `verified` only on proof, and warns you about the rest; it refuses only a stop that the gate of 0.3.4 refused: one of a short list of English phrases, such as "all tests pass" or "ready to merge", in the main session, with no check behind it. So a false claim in another language, in other words or by a subagent ends as `not-verified` with a warning, and the turn is allowed to end.

The reason is a measurement. On 2026-12-24 the rule was replayed on 628 stops recorded on one machine, in the sessions that built Foundry. The new rule, which refuses a message that says tests, a build or checks passed when the record contradicts it or holds nothing, refused 6 of them. All 6 were read: 1 was right and 5 were not, for instance a sentence that described a plan or a design. The bar set beforehand was 8 right in 10. Six cases from one project say little about yours, but they are not enough to stop your work. At the default the same stops gave 0 refusals and 164 warnings; the warnings were not judged one by one.

`verify.refuse` in `.foundry/config.json` asks for more:

| Value | What is refused | Refused of the 628 |
|---|---|---|
| `"phrases"` (default) | what the gate of 0.3.4 refused | 0 |
| `"claims"` | also a message that says tests, a build or checks passed, when the record contradicts it or holds nothing; subagents included | 6 |
| `"edits"` | also a turn that edited code and started no check after it, whatever the message says | 20 |

## What the completion gate does not prove

`verify-before-claiming` (`hooks/stop-verify.mjs`) proves one thing: for each kind of claim, a command of the kind it needs ran in the checkout that was edited, after the last edit of the turn, finished, and passed: exit code 0, or the complete summary of a known runner that no other command of the line may have printed. In doubt it says `not-verified`. The [gate page](/foundry/en/reference/gates/verify-before-claiming/) states the rule. It does not prove:

- **That the tests are the relevant ones.** Any test command of the project counts for "done", a single-file run included, and the receipt then says that only a part was run. It cannot tell whether the tests cover the change.
- **That every requirement is covered.** It reads no ticket or diff; acceptance criteria count only when a `requirement.v1` is linked to the receipt.
- **Writes it cannot see.** A child process that writes a file the command line does not name; an edit another agent made through the Agent tool, which the session's own transcript does not show; an MCP tool whose input names no path.
- **What counts as a check, when the project does not declare it.** Without `verify.profiles`, the project's manifest scripts and CI workflows decide it, and an agent that can edit them can change it. `.foundry/config.json` is the only write-gated source.
- **What a script calls a test.** For a script such as `npm test` or `make test`, exit code 0 is not enough: its output must show a test that passed. A script that prints such a line without running a test is believed.
- **Languages its data does not list.** A changed file counts as tested only when the stack of a test that passed lists its language. No stack lists css, html, sql or Lua, so an edit there ends as `not-verified` with a warning. `make test`, `bazel test` and a command declared in `verify.profiles` are taken to cover every file, and the gate cannot check that they do.
- **Turns split by a message.** A plain user message recorded in the middle of a turn is read as the start of a new turn, so edits made before it are not judged. A task notification does not split a turn.
- **A result it cannot read.** When a check certainly started and shows no failure, but the line hides its result or sends it to a file, the stop is not refused: you see a warning and the receipt says `not-verified`. A log that a later command prints is not read as the result. The same happens when a run failed and the message claims nothing in words. A stop that the gate of 0.3.4 refused is the exception: it stays refused unless a run proves the claim. Where the runtime shows that warning for a subagent is not documented; the parent agent is told.
- **Programs it has no data for.** A removal, an install, a script or a subagent after a passing run puts that run in doubt. A program with a name of its own, such as `protoc`, `terraform fmt` or `docker run`, does not, and the pass stands.
- **Who wrote the receipt.** It is a plain file under `.foundry/`; nothing in it proves that the hook wrote it.
- **Edits whose directory the line does not name.** `$D/a.js`, with D computed, claims nothing by itself. It only leaves earlier passes stale.
- **Large outputs.** It judges the preview the transcript keeps, not an output Claude Code saved to a file.
- **Stacks with no data, or with no known test command.** sbt has no entry in `data/stacks.json`: declare its commands in `verify.profiles`, or its CI steps are what counts. A stack can also be recognised without a command that proves its tests, such as a `go.work` with no module beside it or an app known only by its `Podfile`: you see a warning that says so, and nothing is called verified.
- **Options with no rule.** Options that skip tests, filter them to nothing or ignore failures are read through a general pattern and a table. A runner option outside both is not recognised, and the output check is the only net.
- **A live session on Windows or with PowerShell.** The path rules (drive letters, case, both separators) and the PowerShell write rules are tested with recorded payloads, not in a live session.

It reads the last 64 KiB of the transcript, and up to 4 MiB before it blocks. A claim whose run lies further back is recorded as could-not-measure, not blocked. An unreadable transcript gives no opinion and a `gate_could_not_measure` metric. It refuses a stop at most twice in a turn, then releases it with a `completed` receipt and a warning. `verify.gate: "phrase"` selects the gate this one replaced, which has none of these rules.

## When a hook cannot run

Four `PreToolUse` registrations and both `PreSkillShellCommand` registrations in the kernel's `hooks.json`, and the claim gate of `foundry-growth`, carry `"onFailure": "block"`: matchers `Bash`, `PowerShell`, `Write|Edit|NotebookEdit` and `mcp__.*` on `PreToolUse`, and `Bash` and `PowerShell` on `PreSkillShellCommand`. If one of those hooks crashes or times out, Claude Code blocks the call. The other hooks (`Stop`, `SubagentStop`, `PostToolUse`, `UserPromptSubmit`, `SessionStart`) have no `onFailure`, so a crash there lets the action through.

## File writes through the shell: what is judged, and what is not

Claude Code's auto and bypassPermissions modes route many edits through Bash
([anthropics/claude-code#89251](https://github.com/anthropics/claude-code/issues/89251), open),
where a hook on the Write and Edit tools never fires. Since milestone M82 on the
[roadmap](https://github.com/fedcal/foundry/blob/main/ROADMAP.md), the secret and protected-path
checks also judge a shell write **when its target and its content can be read from the command
string**: a redirection, `tee`, `sed -i`, `perl -i`, `cp`, `mv`, `install`, `dd of=`, a heredoc,
`echo` or `printf`, with `cd`, quotes and globs resolved, and the PowerShell write cmdlets.

This was measured on a corpus of 126 forms, labelled before any run, on 2026-12-07 on one macOS
machine: 55 of 55 judgeable protected-path forms escalate and 22 of 22 judgeable secret forms are
denied (0 and 0 before the change). The Linux and Windows legs of the test matrix had not run when
this was written.

It is not judged when the command string does not say what is written:

- **A child process.** `npm install`, `make`, a script, an interpreter running a file
  (`node scripts/gen-workflows.js`), a container. No hook sees what they write.
- **Another program's inline code**, such as `python3 -c`, `node -e`, `awk`, `find -exec`,
  `xargs` or `eval`.
- **A target or content held in a variable or produced by a command**, such as `> "$OUT"` or
  `echo "$CONTENT" > file`.
- **Files that are not named**: a recursive copy, an archive, a patch, a rename of a directory.
- **PowerShell** forms other than the write cmdlets and redirections, such as
  `[IO.File]::WriteAllText(…)` or `Invoke-WebRequest -OutFile`.

[Gates](/foundry/en/concepts/gates/) lists all 36 residual forms of the corpus. The read-before-write
rule is not applied to shell writes.

## Known bypass classes

Each limit below names where the behaviour is documented.

- **A program can start another one in ways the gate does not know.** The rules read the commands inside a command and those in the options that most programs use for it. An option in another form, or a command that a program reads from a file, is not seen.
- **Pattern matching on raw text.** The Bash rules match patterns on the command string, not a
  parsed shell. A variable, an alias or other indirection can evade a rule, and prose
  that looks like a command can trigger one: `python3 -c "print('chmod 777 x')"` is denied by
  `chmod-777`. A heredoc body that is only written to a file (`cat > notes.md <<'EOF'`) is not
  read as commands, provided every other command of the same call is one that cannot run text or
  a file; a heredoc fed to a shell or any other program, piped onward, or written to a script the
  same call runs, is judged in full. [rm-recursive-force](/foundry/en/reference/gates/rm-recursive-force/)
  states the exact conditions. See [Gates](/foundry/en/concepts/gates/).
- **The rule on Foundry's own settings is a guard, not a wall.** A shell command that names
  `.foundry/config.json`, `overrides.json` or `approvals.json` passes only when the gate can prove that it
  just reads them, so it also refuses some harmless commands. It does not see a script that writes them
  without naming them on the command line, or a git command that rewrites the whole project. **It also
  does not see a file name that the command puts together from pieces**, except when the pieces are plain
  values given in the same command. Through a symbolic link with another name it refuses the usual ways to write and
  misses the rarer ones; a hard link counts as the file itself. See [foundry-config-write](/foundry/en/reference/gates/foundry-config-write/).
- **Skill-injected commands.** Commands a skill injects while it loads run ungated on Claude Code older than 2.1.332. From 2.1.332, `hooks.json` registers `PreSkillShellCommand` with a `Bash` and a `PowerShell` matcher, and `PreToolUse` with `Bash|Monitor` and `PowerShell`, all running `guard-bash.mjs`. A command run through the PowerShell tool is judged by the same nine Bash rules. See [Hooks](/foundry/en/reference/hooks/).
- **Code Mode.** With Claude Code's experimental Code Mode, Claude writes JavaScript that calls the tools. Its documentation says that hooks run for each of those calls, so the gates read them; Foundry has not tested it, and no gate reads the JavaScript itself. See [Hooks](/foundry/en/reference/hooks/).
- **An older Claude Code is reported, not fixed.** Foundry cannot make an old version run a protection. It tells you: `foundry doctor` prints `protection INACTIVE on Claude Code <version>` and exits 1, and the session-start hook names the gap once per session. By default it only tells (`runtime.unsupported: "warn"`); it denies calls only at `"block"`. The version is read from `AI_AGENT`, a variable Claude Code sets but does not document, measured in a hook on 2.1.339 only, and otherwise from `claude --version`, which is the `claude` on PATH and may not be the running session. When neither answers the result is could-not-measure, not a named gap. Between 2.1.332 and 2.1.336 `foundry doctor` exits 2, because the headless behaviour of `ask` was measured on 2.1.337 only. See [Compatibility](/foundry/en/reference/compatibility/#the-preflight).
- **The secret gate covers ten formats: `aws-access-key`, `aws-secret-key`, `github-token`, `anthropic-key`, `openai-key`, `stripe-key`, `slack-token`, `private-key`, `jwt` and `connection-string`.** Files ending `.example`, `.sample` or `.template` are
  skipped, three AWS documentation values are allowlisted, and `secretScan: false` turns every
  detector off. A secret in another format passes.
- **Gates can be disabled by design.** `enforcement: off` and `.foundry/overrides.json` exist on
  purpose. A user switching off their own gates is documented behaviour.
- **If `node` cannot start, every gated call is blocked.** The gates run `node` from your `PATH`.
  [Hooks](/foundry/en/reference/hooks/) describes the recovery.
- **Claude Code chooses which `node` starts the hooks and the MCP server.** Foundry names `node`, and
  the system finds it through `PATH`; Windows may look in the current folder first. Foundry cannot
  change that. `foundry doctor` names a `node` that belongs to the project, without starting it.
- **git obeys the configuration inside a project.** A project you received as an archive can carry a
  `.git/config` that names programs, and git starts them on ordinary commands such as `git status`.
  Foundry's own git calls start none of them, which is why the session start does not count your changed
  files. A git command that you or the model runs is not protected: **the gates
  do not see a program named in git settings**, or that such a command starts it.
- **Links are checked just before a write.** Foundry does not write through a link that a project
  [carries](/foundry/en/reference/cli/#links-in-a-project). A program already running as you could
  still swap a folder for a link in the instant between the check and the write.
- **A program counts as the project's by the folder it is in.** Foundry does not start a `git` or `claude`
  from the current folder, or from a folder above it that holds `.git` or `.foundry`. In a project with
  neither, opened from a subfolder, a folder beside it is not recognised. Your home folder never counts as
  a project here, even under git, because what is installed there is yours. If your home folder is the
  project itself, Foundry can therefore start a `git` or `claude` that is in it.
- **Child processes.** A process that a command starts can write files that no hook sees. `node build.js` is one command to the gate, even if the script calls `fs.rmSync` on a directory tree.

Hooks are a seatbelt, not a sandbox. If you need isolation, run Claude Code in a container or a
virtual machine.

## What Foundry is not

- **Not a sandbox.** See the bypass classes above.
- **Not a measurement of better work.** The outcome evaluation is designed and has not been run.
  This site makes no claim that Foundry produces better, faster or safer results.
- **Not multi-harness.** It targets Claude Code only. For Cursor, Codex or Gemini CLI, use a tool built for them.
- **Not a prompt library.** For a large catalogue to copy from, ECC is larger.
- **Not a replacement** for Anthropic's plugins or your `CLAUDE.md`. It composes with them.
- **Not a certifier.** No pack, check or agent says "compliant". They report evidence or `undetermined`.
- **Not hosted, and no telemetry.** Nothing leaves your machine.
- **Not backed by a team.** One maintainer maintains it, so the bus factor is one.
- **Not affiliated with Anthropic.**
