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

## Stacks with no pack

A stack pack holds the checks for one technology. `foundry init` proposes the packs that match a repository, and
[`foundry stacks check`](/foundry/en/how-to/check-a-stack/) runs one when you name it.

<!-- gen:stacks:start -->

Generated from the `packs/` directories, `data/known-stacks.json` and `data/stacks.json`. "No pack" means that the stack is recognised and named, and that no check of its own runs: agents that know the stack may still exist. "Not recognised" means that `init` does not name it either.

1 of 19 known stacks has a pack. A stack that is not in this table is not recognised at all.

| Stack | Pack | Plugin | Planned in |
|---|---|---|---|
| Node.js and TypeScript | `node-typescript` | `foundry-dev` | shipped |
| .NET and C# | no pack |  | M48 |
| Android | no pack |  | M51 |
| Angular | no pack |  | not planned |
| C and C++ | no pack, not recognised |  | M104 |
| Dart and Flutter | no pack, not recognised |  | M53 |
| Deno | no pack |  | not planned |
| Django | no pack |  | M104 |
| Elixir | no pack |  | not planned |
| Go | no pack |  | M47 |
| Java and the JVM | no pack |  | M49 |
| PHP | no pack |  | M104 |
| Python | no pack |  | M50 |
| React Native | no pack |  | M53 |
| React and Next.js | no pack |  | M45 |
| Ruby and Rails | no pack |  | M104 |
| Rust | no pack |  | M104 |
| Swift and iOS | no pack |  | M52 |
| Vue and Nuxt | no pack |  | M104 |

<!-- gen:stacks:end -->

## What the completion gate does not prove

`verify-before-claiming` (`hooks/stop-verify.mjs`) proves one thing: a Bash command shaped like a test, build or lint run completed without an error result earlier in the same turn. It does not prove:

- **That the tests are the relevant ones.** Any matching command counts, so `npm run lint` satisfies a claim about a bug fix. It cannot tell whether the tests cover the change.
- **That the full suite ran.** A single-file run counts.
- **That every requirement is covered.** It reads no requirement, ticket or diff.
- **That the run came after the last edit.** The gate walks back to the user message that opened the turn and accepts any successful verification command in it, including one that ran before later edits.
- **Claims in other languages.** The claim pattern is an English regular expression, case-insensitive, over these phrases: `all tests pass`, `tests are passing`, `everything works`, `it works now`, `fixed the bug`, `fixed the issue`, `build is green`, `build green`, `build is passing`, `build passing`, `verified and working`, `verified and passing`, `verified that it works`, `verified that they pass`, `verified that everything works`, `ready to merge`, `ready to ship`, `ready to deploy`, `fully working` and `done and tested`. "Done." and a claim written in Italian do not trigger it.
- **Runners it does not recognise.** It matches `npm`, `pnpm`, `yarn`, `mvn`, `gradle`, `cargo` and `make` followed by `test`, `verify`, `check`, `build`, `lint`, `e2e` or `ci`, plus `pytest`, `go test`, `dotnet test`, `ng test`, `bun test`, `node --test`, `./gradlew`, `./mvnw`, `npx jest`, `npx vitest` and `npx playwright`. A bare `jest`, `vitest` or `playwright`, or a `bazel`, `tox`, `rspec` or `swift test` run does not count. A command that starts with `echo`, `grep`, `cat` or a read-only `git` subcommand never counts.

It reads the last 400 transcript lines, abstains when the transcript cannot be read, and steps aside on a turn that is already a continuation of an earlier block.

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
- **A command in the background can pass for a finished one.** Claude Code moves a command to the background
  when it reaches its timeout, when you ask, or to deliver a message, and the result carries no error.
  The completion-claim gate accepts such a test run as if it had passed, as reproduced on 2026-12-17
  with a hand-written payload. If a claim of passing tests matters, look at the test output itself.
- **The completion-claim gate is narrow.** It fires only on a fixed list of claim phrases, so a
  bare "Done." passes. It accepts any test, build or lint command that did not return an error in
  that turn, so a passing lint satisfies it. It reads at most the last 400 transcript lines, and it
  abstains when the transcript cannot be read. It cannot tell whether the tests that ran cover the
  change. See [Gates](/foundry/en/concepts/gates/).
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

## What `foundry scan` does not see

[`foundry scan`](/foundry/en/how-to/scan-agent-surface/) reads an agent configuration without running
it. Exit 0 means that no known pattern was found and nothing met was left unread. It does not mean the
code is harmless: on one reviewer's set of 127 malicious samples, an earlier build let 70 exit 0.

- It matches what a command does after taking it apart, not what it computes: a command or address built
  from parts or held in a variable, a library no rule names, and a download run by another file escape it.
- It does not read the code of packaged, remote or installed MCP servers, installed programs a hook
  names, managed settings or other harnesses, and it does not test whether a deny rule is enforced.
- Steps described in words escape it; the phrase rules are English only. Its rules for persistence,
  destruction and weakened settings cover a few shapes only.
- An acceptance is bound to the file or value it names, not to what that file imports.
- What it cannot read it names, with exit 2; files it identifies and does not judge are counted, and
  give exit 0 when nothing names them and they are data, documents or outside the agent folders.
- The first slice is not finished (M96): the exit-code box awaits an independent review; SARIF is not
  validated against a committed schema; the self-scan in CI is non-blocking; nothing has run on Windows;
  there is no `foundry doctor --security`. There is no general detection or false-positive rate: one
  reviewer's samples are the only measure, and on those written for the newer rules 16 of 70 were caught.

The full list is on [the scan page](/foundry/en/how-to/scan-agent-surface/#what-it-does-not-see).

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
