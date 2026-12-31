---
title: Limits
description: What Emberdoor's gates enforce, what they cannot see and what Emberdoor is not. A check of text cannot recognise every form.
sidebar:
  order: 5
last_reviewed: "2026-12-31"
---

Emberdoor applies a fixed set of rules through Claude Code hooks. This page states where those rules
stop. The list of bypass classes was last reviewed on 2026-12-05; the security fixes in commits
`fdbe3cf`, `c1ea8c2` and `e42bd85` that day show that the surface is still being closed. The list has not been reviewed again for release 0.3.5.

## The limits in short

Twenty-four limits, each with where to check it. They were checked against the code on 2026-12-24, and limits 4, 5, 10, 12, 13 and 20 again on 2026-12-25. The sections below give the detail.

1. **Hooks are not a sandbox.** The rules read the text of a command. A command that a rule is meant to stop can get past it, and harmless text can trigger one. For isolation, use a container or a virtual machine. [Test with harmless commands](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/false-block-corpus.test.mjs), [the Bash gate](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/hooks/guard-bash.mjs)
2. **Not every write through the shell is judged.** The secret and protected-path checks judge one when the command itself names the target and the content. What a child process writes is not seen. [Test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/shell-writes-gate.test.mjs), [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/shell-writes.test.mjs)
3. **Claude Code can change under Emberdoor.** Which hooks fire, and which tool the model uses to edit a file, are decided by Claude Code. [The open report on edits made through the shell](https://github.com/anthropics/claude-code/issues/89251)
4. **The completion gate does not judge your tests.** It checks that a check command ran and passed, not that it tested your change. By default it refuses only a short list of English phrases. [Test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/stop-verify-receipt.test.mjs), [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/hooks.test.mjs), [#141](https://github.com/fedcal/emberdoor/issues/141)
5. **A gate that does not run protects nothing.** The gates before a tool call deny what they cannot read. A gate that is switched off, not initialised or not run by Claude Code decides nothing, and a crash of a `Stop` hook lets the turn end. [Test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/gate-fail-closed.test.mjs), [#231](https://github.com/fedcal/emberdoor/issues/231)
6. **Rules about style, length or judgement are not enforced.** A hook cannot decide them from a tool call. [The hooks that run](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/hooks/hooks.json), [rule set](https://github.com/fedcal/emberdoor/blob/main/evals/rule-enforcement/README.md), [#110](https://github.com/fedcal/emberdoor/issues/110)
7. **No claim about results.** Nobody has measured whether sessions with Emberdoor give better results. The evaluation is designed and has not been run. [The evaluation](https://github.com/fedcal/emberdoor/blob/main/evals/outcome/README.md), [#111](https://github.com/fedcal/emberdoor/issues/111)
8. **Claude Code only.** Emberdoor is a marketplace of Claude Code plugins; other coding agents are not supported. [The marketplace file](https://github.com/fedcal/emberdoor/blob/main/.claude-plugin/marketplace.json), [roadmap, section 9](https://github.com/fedcal/emberdoor/blob/main/ROADMAP.md)
9. **One maintainer**, and no succession plan. [Who reviews changes](https://github.com/fedcal/emberdoor/blob/main/.github/CODEOWNERS), [governance](https://github.com/fedcal/emberdoor/blob/main/GOVERNANCE.md)
10. **No telemetry, so nobody sees a failure you do not report.** Emberdoor writes its records in your project, under `.emberdoor/metrics/` and `.emberdoor/audit/`, and sends them nowhere. The plugins connect only where you ask them to: the latency probe, to the address you give it; `emberdoor delivery check --online`, to GitHub; the Jira reader (`jira-read.mjs`), to the Jira site you name; and the page check, which opens in your browser the address you give it. The agent office, when you start it, listens on 127.0.0.1 only and opens no connection outward. Claude Code and the commands you run have their own network use. [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/published-limits.test.mjs), [That script](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-pmo/scripts/jira-read.mjs)
11. **Disciplines are not proven by a gate.** Whether a test is good or a review is deep enough is a judgement. Routing a request to a discipline is planned and not built. [Milestone M93 in the roadmap](https://github.com/fedcal/emberdoor/blob/main/ROADMAP.md), [#140](https://github.com/fedcal/emberdoor/issues/140)
12. **Some domains and stacks are not covered.** What was declined is [listed below](#asked-for-and-declined). Most stacks have no pack of their own: [this table](#stacks-with-no-pack) shows which ones do. Emberdoor gives no legal advice, holds no licence to practise and ships no personal-productivity tools. [What was asked for, with its decision](https://github.com/fedcal/emberdoor/blob/main/docs/requirements/parity-register.md), [#151](https://github.com/fedcal/emberdoor/issues/151)
13. **The security checks are partial.** There is no egress firewall: the network rule matches the text of a command, and in headless mode (`claude -p`) a question cannot be shown, so it becomes a denial. `emberdoor scan` reads configuration and runs no hook and no server. On Windows its rule on file permissions reports that it could not measure. [Test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/scan.test.mjs), [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/connector-gate.test.mjs), [#144](https://github.com/fedcal/emberdoor/issues/144)
14. **A valid artifact can be wrong.** A contract checks the shape of a handoff, not whether what it says is true. [Test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/contracts.test.mjs)
15. **Activation is not measured.** Nobody has measured whether a request in your own words loads a given skill or agent. [Milestone M103 in the roadmap](https://github.com/fedcal/emberdoor/blob/main/ROADMAP.md), [#150](https://github.com/fedcal/emberdoor/issues/150)
16. **Nothing shows yet that a gate helped.** In nine days of use on this repository, one person labelled 23 gate events (2026-12-08): of 11 blocks, 5 fired on text that was never executed. [The measurement](https://github.com/fedcal/emberdoor/blob/main/docs/research/benchmarks/2026-12-08-measurement-quality.md), [#147](https://github.com/fedcal/emberdoor/issues/147)
17. **The integrity manifest detects drift, not tampering.** It does not protect against someone who can write in the plugin folder. [What it covers](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/lib/integrity.mjs), [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/integrity.test.mjs), [#146](https://github.com/fedcal/emberdoor/issues/146)
18. **On an older Claude Code some checks do not run.** `emberdoor doctor` and the session start report it; by default no call is denied for that reason. [Test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/preflight.test.mjs), [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/preflight-cli.test.mjs), [#142](https://github.com/fedcal/emberdoor/issues/142)
19. **The work of a subagent that stops early may be lost.** On 2026-12-08, 6 of 8 subagents reached their turn limit, several before they had saved anything. Saving it is planned and not built. [Milestone M101 in the roadmap](https://github.com/fedcal/emberdoor/blob/main/ROADMAP.md), [observation](https://github.com/fedcal/emberdoor/blob/main/docs/research/benchmarks/2026-12-08-measurement-quality.md), [#148](https://github.com/fedcal/emberdoor/issues/148)
20. **Memory gets slower, and recall narrower, as facts grow.** On 2026-12-08, on one machine, a write took 0.49 ms with 19 facts and 56.6 ms with 2,000 (median). From 25 facts on, a question whose only telling word is in more than five facts can find nothing on its own; `memory_search` still finds them. [The measurement](https://github.com/fedcal/emberdoor/blob/main/docs/research/benchmarks/2026-12-08-performance.md), [#149](https://github.com/fedcal/emberdoor/issues/149)
21. **Independent, and a personal project.** Not affiliated with Anthropic. Emberdoor is free under Apache-2.0. No paid version exists and none is planned. [FAQ](https://github.com/fedcal/emberdoor/blob/main/site/src/content/docs/en/project/faq.md), [notice](https://github.com/fedcal/emberdoor/blob/main/NOTICE)
22. **What a repository commits under `.emberdoor/` applies when you first open it.** Its settings decide which gates are on, and the text of its memory index reaches the model unfiltered. Read that directory before you work in a repository you do not trust. Rules of your own with their own messages do not exist yet; the same will hold for them. [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/published-limits.test.mjs), [#145](https://github.com/fedcal/emberdoor/issues/145)
23. **A security report gets a first response within 7 days. Nothing else is promised**, no date for a fix included. [security policy](https://github.com/fedcal/emberdoor/blob/main/SECURITY.md)
24. **United States healthcare rules are not covered.** The North America pack names some of them, with citations nobody has verified. [#209](https://github.com/fedcal/emberdoor/issues/209)

## Which rules are applied

Emberdoor enforces its own gates: the completion-claim gate, the destructive-command rules, the
secret detectors, the protected-path escalation, the subagent return budget and contract validation
on `blackboard_write`. It does not turn arbitrary text in your `CLAUDE.md`, a skill or a rules
file into an enforced rule. A few gates are configurable (`protectedPaths`, `connectors.toolClasses`
and overrides); the rest are fixed. [Gates](/en/concepts/gates/) lists each one.

## Every rule, its switch and its override

<!-- gen:gates:start -->

Generated from the pages under [Gates](/en/reference/gates/). A rule with an override id accepts an expiring entry in `.emberdoor/overrides.json`; a rule marked "none" does not. The Bash rules (9) are `emberdoor-config-write`, `rm-recursive-force`, `git-push-force`, `git-reset-hard-remote`, `git-clean-force`, `db-drop`, `chmod-777`, `curl-pipe-shell` and `history-rewrite`.

| Rule | Hook script | Decision | Override | Switch |
|---|---|---|---|---|
| [`chmod-777`](/en/reference/gates/chmod-777/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`command-too-long`](/en/reference/gates/command-too-long/) | `guard-bash.mjs` | deny | none | `enforcement: "off"` |
| [`connector`](/en/reference/gates/connector/) | `connector-gate.mjs` | ask at `gate` and at `warn`; deny under `scale: enterprise` without an approver | none | `connectors.gate: false` |
| [`curl-pipe-shell`](/en/reference/gates/curl-pipe-shell/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`db-drop`](/en/reference/gates/db-drop/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`emberdoor-config`](/en/reference/gates/emberdoor-config/) | `guard-write.mjs` | ask at `gate` and at `warn` | none | `enforcement: "off"` |
| [`emberdoor-config-write`](/en/reference/gates/emberdoor-config-write/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | none | `enforcement: "off"` |
| [`git-clean-force`](/en/reference/gates/git-clean-force/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`git-commit-default-branch`](/en/reference/gates/git-commit-default-branch/) | `guard-bash.mjs` | by `defaultBranchCommit`: ask (default) or deny (a skill-injected command: deny) | `overrides.json` | `defaultBranchCommit: "off"` |
| [`git-discard-work`](/en/reference/gates/git-discard-work/) | `guard-bash.mjs` | ask at `gate` and at `warn` (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`git-push-force`](/en/reference/gates/git-push-force/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`git-reset-hard-remote`](/en/reference/gates/git-reset-hard-remote/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`history-rewrite`](/en/reference/gates/history-rewrite/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`hooks-off`](/en/reference/gates/hooks-off/) | `guard-write.mjs`, `guard-bash.mjs` | ask at `gate` and at `warn` (a skill-injected command: deny) | none | `enforcement: "off"` |
| [`person-decision`](/en/reference/gates/person-decision/) | `guard-bash.mjs` | ask at `gate` and at `warn` | none | `enforcement: "off"` |
| [`project-folder-removal`](/en/reference/gates/project-folder-removal/) | `guard-bash.mjs` | ask at `gate` and at `warn` (a skill-injected command: deny) | none | `enforcement: "off"` |
| [`protected-path`](/en/reference/gates/protected-path/) | `guard-write.mjs`, `guard-bash.mjs` | ask at `gate` and at `warn` | `overrides.json` | `protectedPaths: []` |
| [`read-before-write`](/en/reference/gates/read-before-write/) | `guard-write.mjs` | ask at `gate` and at `warn` | `overrides.json` | `readBeforeWrite: false` |
| [`rm-recursive-force`](/en/reference/gates/rm-recursive-force/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) | `overrides.json` | `enforcement: "off"` |
| [`second-state-folder`](/en/reference/gates/second-state-folder/) | `guard-write.mjs`, `guard-bash.mjs` | deny | none | `enforcement: "off"` |
| [`secrets`](/en/reference/gates/secrets/) | `guard-write.mjs`, `guard-bash.mjs` | deny at `gate` and at `warn` | none | `secretScan: false` |
| [`skill-shell-command`](/en/reference/gates/skill-shell-command/) | `guard-bash.mjs` | deny at `gate` and at `warn` | `overrides.json` | `enforcement: "off"` |
| [`strike-check`](/en/reference/gates/strike-check/) | `strike-check.mjs` | by `lateralStrike`: `block` blocks, `warn` adds context | none | `lateralStrike: "off"` (default) |
| [`subagent-firewall`](/en/reference/gates/subagent-firewall/) | `subagent-firewall.mjs` | block at `gate` and at `warn` | none | `enforcement: "off"` |
| [`unattended`](/en/reference/gates/unattended/) | `guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs` | a run with a name: deny, unless allowed for that run; no sign of a person: nothing, or ask where `askWhenNobodyPresent` is on | none | `askWhenNobodyPresent: false` (default) |
| [`unreadable-input`](/en/reference/gates/unreadable-input/) | `guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs` | deny at `gate` and at `warn` | none | `enforcement: "off"` |
| [`verify-before-claiming`](/en/reference/gates/verify-before-claiming/) | `stop-verify.mjs` | block at `gate` and at `warn` | none | `verifyOnStop: false` |

<!-- gen:gates:end -->

## What the completion gate refuses

By default `verify-before-claiming` refuses exactly the stops that the gate of 0.3.5 refused, decided by the same code: one of a short list of English phrases, such as "all tests pass" or "ready to merge", in the main session, with no check behind it. It also refuses them in a nested repository without settings of its own, inside a project that has Emberdoor, where 0.3.5 said nothing. It looks for the phrase and not for its meaning, so "it is not ready to merge" and "fixed the bug, I did not run the tests" are refused too, once; the stop that follows is let through. It knows few tools: a real pass of `tox`, `rspec` or `python -m unittest` beside one of its phrases is refused once as well.

For every other stop it looks for a claim in the final message and writes a receipt under `.emberdoor/`, which says `verified` only when a check that ran, and shows no failure it recognises, backs the claim. Nothing is shown. So a false claim in another language, in other words or by a subagent is recorded as `not-verified`, and the turn is allowed to end.

The reason is a measurement. On 2026-12-24 the rule was replayed on 628 stops recorded on one machine, in the sessions that built Emberdoor. The new rule, which refuses a message that says tests, a build or checks passed when the record contradicts it or holds nothing, refused 6 of them. All 6 were read: 1 was right and 5 were not, for instance a sentence that described a plan or a design. The bar set beforehand was 8 right in 10. Six cases from one project say little about yours, but they are not enough to stop your work. At the default the same stops gave 0 refusals. With the warnings on they gave 167: 164 `not-verified` and 3 `partly`, which also warns. Of a sample of 30 drawn from the 164, 8 were right (27%, and with a sample this small the true share lies roughly between 14% and 44%). That is too few to show to people, so the warnings are off.

`verify.refuse` in `.emberdoor/config.json` asks for more:

| Value | What is refused | Refused of the 628 |
|---|---|---|
| `"phrases"` (default) | what the gate of 0.3.5 refused | 0 |
| `"claims"` | also a message that says tests, a build or checks passed, when the record contradicts it or holds nothing; subagents included | 6 |

`verify.warnings: true` shows what the receipt says, to you and, for a subagent, to the agent that started it. It is experimental, with the figure above: about 1 warning in 4 was right.

## Stacks with no pack

A stack pack holds the checks for one technology. `emberdoor init` proposes the packs that match a repository, and
[`emberdoor stacks check`](/en/how-to/check-a-stack/) runs one when you name it.

<!-- gen:stacks:start -->

Generated from the `packs/` directories, `data/known-stacks.json` and `data/stacks.json`. "No pack" means that the stack is recognised and named, and that no check of its own runs: agents that know the stack may still exist. "Not recognised" means that `init` does not name it either.

7 of 19 known stacks have a pack. A stack that is not in this table is not recognised at all.

| Stack | Pack | Plugin | Planned in |
|---|---|---|---|
| Node.js and TypeScript | `node-typescript` | `emberdoor-dev` | shipped |
| Java and the JVM | `jvm` | `emberdoor-dev` | shipped |
| Go | `go` | `emberdoor-dev` | shipped |
| .NET and C# | `dotnet` | `emberdoor-dev` | shipped |
| Python | `python` | `emberdoor-dev` | shipped |
| React and Next.js | `react-next` | `emberdoor-dev` | shipped |
| Angular | `angular` | `emberdoor-dev` | shipped |
| Android | no pack |  | M51 |
| C and C++ | no pack |  | M104 |
| Dart and Flutter | no pack |  | M53 |
| Deno | no pack |  | not planned |
| Django | no pack |  | M104 |
| Elixir | no pack |  | not planned |
| PHP | no pack |  | M104 |
| React Native | no pack |  | M53 |
| Ruby and Rails | no pack |  | M104 |
| Rust | no pack |  | M104 |
| Swift and iOS | no pack |  | M52 |
| Vue and Nuxt | no pack |  | M104 |

<!-- gen:stacks:end -->

## What the completion gate does not prove

In a receipt of `verify-before-claiming` (`hooks/stop-verify.mjs`), `verified` means only that a command that checks this kind of claim ran and passed in this session: in the checkout that was edited, after the last edit it saw, with exit code 0 or the complete summary of a known runner. Where that command was a part of the checks, may have been, or ran fewer tests than a count it reads in the message, the word is `partly`. In doubt it is `not-verified`. The [gate page](/en/reference/gates/verify-before-claiming/) states the rule. It does not prove:

- **That the tests are the relevant ones.** Any test command of the project counts for "done", a single-file run included, and the receipt then says that only a part was run. It cannot tell whether the tests cover the change.
- **That every requirement is covered.** It reads no ticket or diff; acceptance criteria count only when a `requirement.v1` is linked to the receipt.
- **Writes it cannot see.** A child process that writes a file the command line does not name; an edit another agent made through the Agent tool, which the session's own transcript does not show; an MCP tool whose input names no path.
- **What counts as a check, when the project does not declare it.** Without `verify.profiles`, the project's manifest scripts and CI workflows decide it, and an agent that can edit them can change it. `.emberdoor/config.json` is the only write-gated source.
- **What a script calls a test.** For a script such as `npm test` or `make test`, exit code 0 is not enough: its output must show a test that passed. A script that prints such a line without running a test is believed.
- **Languages its data does not list.** A changed file counts as tested only when the stack of a test that passed lists its language. No stack lists css, html, sql or Lua, so an edit there ends as `not-verified`. `make test`, `bazel test` and a command declared in `verify.profiles` are taken to cover every file, and the gate cannot check that they do.
- **Turns split by a message.** A plain user message recorded in the middle of a turn is read as the start of a new turn, so edits made before it are not judged. A task notification does not split a turn.
- **A result it cannot read.** When a check certainly started and shows no failure, but the line hides its result or sends it to a file, the receipt says `not-verified`. A log that a later command prints is not read as the result. The same happens when a run failed and the message claims nothing in words. With `verify.warnings` on, where the runtime shows the warning for a subagent is not documented; the parent agent is told.
- **Programs it has no data for.** A removal, an install, a script or a subagent after a passing run puts that run in doubt. A program with a name of its own, such as `protoc`, `terraform fmt` or `docker run`, does not, and the pass stands.
- **Meson and Ninja with `-C`.** For `meson test -C build` or `ninja -C build test` the receipt says `partly`, a part of the checks, even when it was the whole suite.
- **Who wrote the receipt.** It is a plain file under `.emberdoor/`; nothing in it proves that the hook wrote it.
- **Edits whose directory the line does not name.** `$D/a.js`, with D computed, claims nothing by itself. It only leaves earlier passes stale.
- **Large outputs.** It judges the preview the transcript keeps, not an output Claude Code saved to a file.
- **Stacks with no data, or with no known test command.** sbt has no entry in `data/stacks.json`: declare its commands in `verify.profiles`, or its CI steps are what counts. A stack can also be recognised without a command that proves its tests, such as a `go.work` with no module beside it or an app known only by its `Podfile`: the receipt says so, and nothing is called verified.
- **Options with no rule.** Options that skip tests, filter them to nothing or ignore failures are read through a general pattern and a table. A runner option outside both is not recognised, and the output check is the only net.
- **A live session on Windows or with PowerShell.** The path rules (drive letters, case, both separators) and the PowerShell write rules are tested with recorded payloads, not in a live session.

For the receipt it reads the last 64 KiB of the transcript, and up to 4 MiB where those do not settle it. A claim whose run lies further back is recorded as could-not-measure. A message with one of the listed phrases makes it read the whole transcript. An unreadable transcript gives no opinion and a `gate_could_not_measure` metric. It refuses a stop once in a turn; with `"claims"` at most twice, then it releases it with a `completed` receipt and a warning. `verify.gate: "phrase"` leaves only the gate of 0.3.5, with no receipt.

## When a hook cannot run

Four `PreToolUse` registrations and both `PreSkillShellCommand` registrations in the kernel's `hooks.json`, and the claim gate of `emberdoor-growth`, carry `"onFailure": "block"`: matchers `Bash`, `PowerShell`, `Write|Edit|NotebookEdit` and `mcp__.*` on `PreToolUse`, and `Bash` and `PowerShell` on `PreSkillShellCommand`. If one of those hooks crashes or times out, Claude Code blocks the call. The other hooks (`Stop`, `SubagentStop`, `PostToolUse`, `UserPromptSubmit`, `SessionStart`) have no `onFailure`, so a crash there lets the action through.

## File writes through the shell: what is judged, and what is not

Claude Code's auto and bypassPermissions modes route many edits through Bash
([anthropics/claude-code#89251](https://github.com/anthropics/claude-code/issues/89251), open),
where a hook on the Write and Edit tools never fires. Since milestone M82 on the
[roadmap](https://github.com/fedcal/emberdoor/blob/main/ROADMAP.md), the secret and protected-path
checks also judge a shell write **when its target and its content can be read from the command
string**: a redirection, `tee`, `sed -i`, `perl -i`, `cp`, `mv`, `install`, `dd of=`, a heredoc,
`echo` or `printf`, with `cd`, quotes and globs resolved, and the PowerShell write cmdlets.

This was measured on a corpus of 126 forms, labelled before any run, on 2026-12-07 on one macOS
machine: 55 of 55 judgeable protected-path forms escalate and 22 of 22 judgeable secret forms are
denied (0 and 0 before the change). CI runs the test suite on Linux, macOS and Windows.

It is not judged when the command string does not say what is written:

- **A child process.** `npm install`, `make`, a script, an interpreter running a file
  (`node scripts/gen-workflows.js`), a container. No hook sees what they write.
- **Another program's inline code**, such as `python3 -c`, `node -e`, `awk`, `find -exec`,
  `xargs` or `eval`. For the files of the state folder that are always asked, `find` and `xargs` are
  read: see the [protected-path gate](/en/reference/gates/protected-path/).
- **A target or content held in a variable or produced by a command**, such as `> "$OUT"` or
  `echo "$CONTENT" > file`.
- **An unknown word without quotes**, such as `rm docs/$X.md`. The shell can split it into several words, and
  any of them may be another path. The gate reads it as one word.
- **A folder that is known only when the command runs**, after a change of directory. What follows it is judged
  from the project root.
- **Files that are not named**: a recursive copy, an archive, a patch, a rename of a directory.
- **PowerShell** forms other than the write cmdlets and redirections, such as
  `[IO.File]::WriteAllText(…)` or `Invoke-WebRequest -OutFile`.

[Gates](/en/concepts/gates/) lists all 36 residual forms of the corpus. The read-before-write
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
  same call runs, is judged in full. [rm-recursive-force](/en/reference/gates/rm-recursive-force/)
  states the exact conditions. See [Gates](/en/concepts/gates/).
- **The rule on Emberdoor's own settings is a guard, not a wall.** A shell command that names
  `.emberdoor/config.json`, `overrides.json` or `approvals.json` passes only when the gate can prove that it
  just reads them, so it also refuses some harmless commands. It does not see a script that writes them
  without naming them on the command line, a script written in one call and started in a later one, or a git
  command that rewrites the whole project. **It also
  does not see every name that the command puts together from pieces or takes out of a longer text**. It follows
  plain values given in the same command, and refuses the usual forms of the second kind. Through a symbolic link with another name it refuses the usual ways to write and
  misses the rarer ones; a hard link counts as the file itself. See [emberdoor-config-write](/en/reference/gates/emberdoor-config-write/).
- **Skill-injected commands.** Commands a skill injects while it loads run ungated on Claude Code older than 2.1.332. From 2.1.332, `hooks.json` registers `PreSkillShellCommand` with a `Bash` and a `PowerShell` matcher, and `PreToolUse` with `Bash|Monitor` and `PowerShell`, all running `guard-bash.mjs`. A command run through the PowerShell tool is judged by the same nine Bash rules. See [Hooks](/en/reference/hooks/).
- **Code Mode.** With Claude Code's experimental Code Mode, Claude writes JavaScript that calls the tools. Its documentation says that hooks run for each of those calls, so the gates read them; Emberdoor has not tested it, and no gate reads the JavaScript itself. See [Hooks](/en/reference/hooks/).
- **An older Claude Code is reported, not fixed.** Emberdoor cannot make an old version run a protection. It tells you: `emberdoor doctor` prints `protection INACTIVE on Claude Code <version>` and exits 1, and the session-start hook names the gap once per session. By default it only tells (`runtime.unsupported: "warn"`); it denies calls only at `"block"`. The version is read from `AI_AGENT`, a variable Claude Code sets but does not document, measured in a hook on 2.1.339 only, and otherwise from `claude --version`, which is the `claude` on PATH and may not be the running session. When neither answers the result is could-not-measure, not a named gap. Between 2.1.332 and 2.1.336 `emberdoor doctor` exits 2, because the headless behaviour of `ask` was measured on 2.1.337 only. See [Compatibility](/en/reference/compatibility/#the-preflight).
- **The secret gate covers ten formats: `aws-access-key`, `aws-secret-key`, `github-token`, `anthropic-key`, `openai-key`, `stripe-key`, `slack-token`, `private-key`, `jwt` and `connection-string`.** Files ending `.example`, `.sample` or `.template` are
  skipped, three AWS documentation values are allowlisted, and `secretScan: false` turns every
  detector off. A secret in another format passes.
- **Gates can be disabled by design.** `enforcement: off` and `.emberdoor/overrides.json` exist on
  purpose. A user switching off their own gates is documented behaviour.
- **If `node` cannot start, every gated call is blocked.** The gates run `node` from your `PATH`.
  [Hooks](/en/reference/hooks/) describes the recovery.
- **Claude Code chooses which `node` starts the hooks and the MCP server.** Emberdoor names `node`, and
  the system finds it through `PATH`; Windows may look in the current folder first. Emberdoor cannot
  change that. `emberdoor doctor` names a `node` that belongs to the project, without starting it.
- **git obeys the configuration inside a project.** A project you received as an archive can carry a
  `.git/config` that names programs, and git starts them on ordinary commands such as `git status`.
  Emberdoor's own git calls start none of them, which is why the session start does not count your changed
  files. A git command that you or the model runs is not protected: **the gates
  do not see a program named in git settings**, or that such a command starts it.
- **Links are checked just before a write.** Emberdoor does not write through a link that a project
  [carries](/en/reference/cli/#links-in-a-project). A program already running as you could
  still swap a folder for a link in the instant between the check and the write.
- **A program counts as the project's by the folder it is in.** Emberdoor does not start a `git` or `claude`
  from the current folder, or from a folder above it that holds `.git` or `.emberdoor`. In a project with
  neither, opened from a subfolder, a folder beside it is not recognised. Your home folder never counts as
  a project here, even under git, because what is installed there is yours. If your home folder is the
  project itself, Emberdoor can therefore start a `git` or `claude` that is in it.
- **Child processes.** A process that a command starts can write files that no hook sees. `node build.js` is one command to the gate, even if the script calls `fs.rmSync` on a directory tree.

Hooks are a seatbelt, not a sandbox. If you need isolation, run Claude Code in a container or a
virtual machine.

## What `emberdoor scan` does not see

[`emberdoor scan`](/en/how-to/scan-agent-surface/) reads an agent configuration without running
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
  validated against a committed schema; the self-scan in CI is non-blocking;
  there is no `emberdoor doctor --security`. There is no general detection or false-positive rate: one
  reviewer's samples are the only measure, and on those written for the newer rules 16 of 70 were caught.

The full list is on [the scan page](/en/how-to/scan-agent-surface/#what-it-does-not-see).

## What `emberdoor inventory` does not do

[`emberdoor inventory`](/en/how-to/inventory-a-repository/) records the files of a repository. It
does not understand them.

- Existing documents are listed and not converted.
- It stores names of variables, not values. In an unusual file a piece of a value can still be taken for a name.
- Its reading list leaves out environment files, files whose name is on a fixed list of credential files, and files
  in which the secret scanner finds something. Any other name is not recognised. A password in a tracked source file, in a form the scanner does not know, is not
  recognised, and any agent that opens that file reads it. The same goes for a `.env` file an agent opens itself.
- It can miss a change inside a file with no id of git: one that is not committed as it is, or that cannot be on the
  reading list, such as `.env`. `status --all` names these files. With no git it cannot tell whether it is fresh.
- It does not look inside pictures, sound, video, fonts and archives.
- It says "not complete" and exits 2 when something could not be read whole, such as a text over 4,000,000 bytes.
- Reads of a variable are matched text, so its two mismatch lists are a place to look, not a proof.
- Public interfaces are not measured, and commands are read from `package.json` only.

## What `emberdoor platform` does not do

It fetches nothing and runs no file of the project: the changelog is a file you save, and an installed
version is asked only of a short list of programs. It reads versions written as numbers under a
Markdown heading. `places` looks only at lines that name the platform. A class given to an entry is the judgement of a model or a person; the check confirms
that each entry has one, is quoted as written and is backed, not that the class is right.

## What the document converter does not do

The `docs-site` skill converts a document to Markdown only when every construct in it is in the
[published list](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-research/skills/docs-site/references/constructs.md).
Anything else leaves the whole document as it is. HTML leaves most real pages that way: a `<title>`
element or an attribute on `<meta>` is enough. The preview masks a value only when a key containing
`password`, `passwd`, `pwd`, `passphrase`, `secret`, `token` or `api_key` is followed by `:`, `=`,
`:=`, `==` or `=>`, or when it follows `Bearer`. An unquoted value is masked up to the first space.
A secret written any other way, in a sentence or a table for example, is printed.

## What provenance does not show

A signature, an attestation or a chained record can show where a file or a record came from, and that
it was not changed afterwards. It does **not** show that the published code is correct, safe or does
what its pages say. That is for the tests, the reviews and your own reading.

## What `emberdoor impact check` and signals do not do

- [`emberdoor impact check`](/en/how-to/trace-a-change/) says that a file changed, not that it changed in the right way.
- It compares commits. An edit that is not committed does not count.
- It names a department the manifest leaves out, and exits 0 all the same.
- It finds a file that cites a policy only by the text `policy: <file>@<version>`. A price copied into a page is not found.
- An agent is asked for signals, and nothing makes it send one. The routing was tested on invented waves, not in a run with a model.

## What the project graph does not see

- The [project graph](/en/plugins/graph/#limits) (`emberdoor-graph`, incubating) reads imports with patterns: an edge can be wrong in both directions, and there is no symbol or call edge.
- Its list of what a change touches is a place to look, not proof that nothing else breaks. Each of its limits names the test that shows it.
- `python -m <module>` in a shell script, and an import through a link of another name, are not followed. The
  graph still exits 0 on them, with a warning and the text search to run.
- What the graph does to token use has not been measured.

## What a department never does

Each department page states what it never does. These are the lines of the departments with role agents
or checks in place, collected so far; a department can still get more role agents.

- **Marketing** (`emberdoor-marketing`). It never publishes, sends or spends, and it never says that a claim, a disclosure or a consent basis is lawful.
- **Sales** (`emberdoor-sales`). It never sets a price, approves a discount, contacts a customer or sends an answer.
- **Customer support** (`emberdoor-support`). It never speaks to a customer, promises a refund or gives a loyalty balance a value.
- **People** (`emberdoor-people`). It never rates, ranks or compares anyone, and it never says who to
  hire, pay, promote, keep or let go.
- **Assurance** (`emberdoor-assurance`). It never issues an audit opinion, a certificate or a
  conclusion, and it never chooses a sample.
- **Legal and compliance** (`emberdoor-legal`). It never says that a clause, a contract or a product is
  valid, lawful or compliant, and it never signs, files or gives notice.
- **Platforms** (`emberdoor-platforms`). It never states what a vendor's licence, roadmap or support
  terms are without a dated source you can open. It does not sign in to a tenant.
- **Accounting** (`emberdoor-accounting`). It never issues financial statements, an accountant's report
  or an invoice, and it never calls the books correct or audited.
  The maintainer reports that an Italian commercialista read its four tax lists on 31 December 2026.
  Corrections made after that reading were not reread. The reading is not a legal or tax opinion and does not cover your own case.
  For the United Kingdom and the United States, note that the reader is qualified in Italy.
- **Finance and grants** (`emberdoor-economics`). It never says that a company is solvent or insolvent, or which
  creditor comes first. It never decides on funding and never says that a project is eligible.
- **Tax** (`emberdoor-tax`). It never says that a tax is due, that a cost can be deducted, how much to pay, or
  that an authority will accept something. It files nothing.
- **Strategy and organisation** (`emberdoor-business`). It never chooses for the person who decides, never signs
  for them, and never gives investment, legal or tax advice. It never transfers a repository, a name or an access.
- **Procurement** (`emberdoor-procurement`). It never chooses a supplier, orders, pays, signs or writes to one, and
  it never says that a supplier is safe.
- **Sustainability** (`emberdoor-sustainability`). It never says that a project, a product or a company is
  sustainable, carbon neutral or in line with a reporting standard, and it never fills a gap with an estimate.

These lines are instructions given to the agents, not a gate, so a person still checks the output.

## What a run with nobody present does and does not do

Experimental: not yet tried with a real unattended run; if one of two assumptions about Claude Code is wrong, a run refuses to start or stops, it does not go on without its checks.
The two assumptions are at the end of this section, with a third one whose failure is different.

Emberdoor looks at three cases, in the gates that already judge a shell command, a file write and a connector call:

| Who is there | What the gates do |
|---|---|
| A run started from a [run sheet](/en/how-to/leave-a-run-unattended/) | what is outward, paid, irreversible or part of a regulated profession is **refused** and waits for you, unless you allowed it for that run |
| Claude Code says that a person is there | nothing more than they always do |
| Anything else | nothing more either. With `"askWhenNobodyPresent": true` in `config.json`, such a shell command, or a text only a professional may state, is **asked**, never refused for this reason |

The third case is off by default because no real `claude -p` has been measured yet. Switching it on can make a CI job fail that pushes or calls a host today:
there a question is a refusal, even where a permission rule allows the command. `enforcement: "off"` silences it with the other gates.
Neither setting changes a run with a sheet, which is always held.

**A run with a sheet does this:**

- it starts only when you accepted its sheet. What you accept is the content of the sheet and of the files that its commands name. If one of them changes, no run starts, and a run under way stops;
- it gets its task only after the hooks of `emberdoor-core` have answered in that session. Where the plugin is off, not installed or of an earlier release, or a policy keeps its hooks from running, the session has nothing to do and the run is not made. Later, each shell command, file write and connector call waits until the gate has answered for that call; without an answer it is refused and the run ends;
- it has only the built-in tools of its sheet. Every tool that no other gate sees, such as `WebFetch`, `SendMessage` or one that Claude Code gets later, goes through a gate that refuses what we do not list as local, also when a permission rule of yours allows it;
- it writes documents, in the folders of the sheet. It cannot write its sheet, a program, or instructions that a later session follows;
- it writes down each action it held, and `emberdoor decisions` lists it;
- it does such an action when you allowed exactly that one, with its amount and its recipient, for exactly that run. The permission is used once, has a last day, and is named in the ledger of actions;
- it leaves an output of a regulated profession "awaiting a professional", whatever the file says of itself;
- it holds every command that it cannot classify and that the sheet does not list.

**"Once" has limits.** A permission is a file in your own folder on one computer, for one folder of the project, and its use takes that
file away. A copy, a second worktree, a fresh checkout or a deleted record has none. In a CI job no permission counts: use CI for
runs that need none. What we cannot prevent: a restored backup or machine snapshot brings back a permission that was used.

**It does not:**

- know what a program does. A command of the sheet can do whatever its files say, and the files that these load from elsewhere, installed packages included, are not fixed. Use a container when that matters;
- fix the `inputs` of the sheet or a skill of a plugin. They are read as they are on that day;
- do what another gate asks about. A forced push or a change to a protected file is still refused, also with a permission;
- enforce the token budget while it runs. The wrap-up compares the total afterwards, when Claude Code reports it;
- list, in the wrap-up, a file that git ignores, a deleted file or one outside the project;
- recognise every regulated output. It knows the files that the sheet names, and those that carry a notice or a phrase of the [reserved acts](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/data/reserved-acts.json);
- end everything by itself. The launcher ends the session when a gate stops the run, or when the launcher is asked to end; a session that ignores this for 5 seconds is killed. What the session had started can go on, and when the launcher itself is killed (`kill -9`) nothing ends the session: its gates go on, and refuse everything once you write the wrap-up. The supervisor of the guide closes both cases, because it ends the whole process group. Use it. A process that left the group on purpose is not seen. On Windows a session is ended at once, with what it started, and that is untried: the tests that start a run are skipped there, and only the choice of the command is tested;
- start by itself. The scheduler is yours;
- prove who you are. A program under your account can write a decision and a permission as you can, and no file on the same computer prevents that. Only a signature made with a key kept on another computer would, and Emberdoor does not have it for permissions;
- protect you from hooks of the project. `claude -p` runs the hooks in the project's `.claude/settings.json` without asking whether you trust the folder ([hooks page](https://code.claude.com/docs/en/hooks)). Such a hook runs any command, with your account: it can also write the signs by which a run knows that our gates answered. The sheet does not fix that file and the launcher does not name it. Read it before you accept a sheet in a project that others write to;
- start where an organisation lets only its own hooks run (`allowManagedHooksOnly`). When that policy is in a file on this computer it is named before the start. When it comes from a server or from device management we cannot read it, and the session starts with no task.

**The sign that a person is there** is the variable `CLAUDE_CODE_SESSION_ATTENDED` with the value 1.

- Measured on 2026-12-31: hooks receive it in a terminal session of Claude Code 2.1.358 on macOS.
- Not measured: `claude -p`, the desktop application, an editor, other versions. Where it is missing and the setting is on, a person is asked more often.
- It is in no page of the vendor that we read that day, so it can change without notice.
- It can be wrong: a session started from a shell that carries the variable looks as if a person were there. A run with a sheet is not affected.
- With nobody there, a question is refused: the vendor's [hooks page](https://code.claude.com/docs/en/hooks) says so for `claude -p`, unless a program answers it. A PermissionRequest hook can, and so can an application that starts Claude Code through the Agent SDK: it may say yes to the question with no person reading it. A run with a sheet does not ask, it refuses. We did not establish what `bypassPermissions` does. Give `--permission-prompts none` to a session of your own.
- A command that a skill runs while it loads is not asked about, because there a question is a refusal.

**The two assumptions.** The tests use a program that plays Claude Code as the vendor's hooks page describes it. We read these two things there and did not try them in a real `claude -p` session:

- a session gets its task from a hook, in the field `initialUserMessage`. If your version does not do that, the session has no task and the run is not made;
- the hooks of one event run side by side. If they ran one after the other, a call could wait for a gate that has not started: it is refused and the run ends.

**The third one.** A hook that runs over its time limit must block the call (`onFailure: "block"`, in Claude Code 2.1.295 or later by the same page). On an older version, or one whose number cannot be read, no run starts. If a later version did not do it, the calls that our plugin's gates see would still be refused, because a gate signs only when it has finished. A call to another tool of the sheet could pass while our check hangs.

[Test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/unattended-gate.test.mjs)

## Asked for and declined

These were proposed as requirements and are not planned. The [requirements register](https://github.com/fedcal/emberdoor/blob/main/docs/requirements/parity-register.md) records each one.

| Id | What | Why | Looked at again when |
|---|---|---|---|
| `REQ-SP-005` | Working beside the third-party plugin whose disciplines Emberdoor now has as its own | declined for good | never |
| `REQ-ECCA-013` | Coordination of epics across agents and people | not enough evidence of value | a user or project asks for it |
| `REQ-ECCA-014` | Reviewers for regulated, network and text-processing domains | not enough evidence of value | a user asks for them |
| `REQ-ECCS-012` | Impact analysis at code level and a regression ledger | no capacity | a user asks, after M15 |
| `REQ-ECCS-017` | Checks on a live system after a deployment | no capacity | after M94, when a project deploys with Emberdoor |
| `REQ-ECCS-020` | General research with cited sources and a repeatable search log | not enough evidence of value | a user asks for the log |
| `REQ-ECCP-013` | A memory shared by all your projects | postponed on purpose | after 1.0, with a threat model |
| `REQ-K410E-020` | Checks on the life cycle of feature flags | beyond the planning horizon | after M54 |
| `REQ-K410E-021` | Resilience experiments on running systems | postponed on purpose | after M34 |
| `REQ-K410E-023` | A register of technical debt built from the code | not enough evidence of value | a project asks for it |
| `REQ-K410B-031` | Systematic review of the literature | not enough evidence of value | a user asks for it |
| `REQ-MKT-015` | Using another method as an optional input | declined for good for that plugin | for other methods, only as a new requirement after market validation |

### Not yet: what the analyses declined

Seven comparisons with other tools declined 431 rows. They are now 350 requirements in
[section 7 of the register](https://github.com/fedcal/emberdoor/blob/main/docs/requirements/parity-register.md), each with its reason and its limit. 4 exist already.
**The 346 below are not built**, and none has acceptance criteria yet. The number after a name is the last part of its
id, which starts with `REQ-DECL-`. The names are those of the sources.

With no milestone:

| Group | Not yet |
|---|---|
| `NEW-PERSONA`: Answers in the voice of a persona or of a panel, a model that grades itself, one score made of many | ceo-advisor (002), founder-coach (004), org-health-diagnostic (007), office-hours (010), andreessen (036), roast (044), adversarial-reviewer (072), named-persona-adversarial-review (078), senior-fullstack (080), behuman (083), claude-coach (086), collab-proof (087), grill-me (090), self-eval (102), cs-growth-strategist (105), cs-senior-engineer (107), Content Strategist (112), DevOps Engineer (113), Finance Lead (114), Growth Marketer (115), Product Manager (116), Solo Founder (118), Startup CTO (119), cs-product-analyst (120), cs-product-strategist (121), cs-engineer-grill (124), persona (126), harness-audit scorer (2) (194), agent-self-evaluation (210), ai-first-engineering (212), dev-team (229), team-builder (309) |
| `NEW-MONEY`: Actions with money: wallets, investments, markets | passive-deal-screener (013), stock-analysis (014), agent-payment-x402 (208), defi-amm-security (228), evm-token-decimals (235), ito-baskets (261), llm-trading-agent-security (270), nodejs-keccak256 (286), prediction-market-oracle-research (291), roundhouse-x402 (301) |
| `NEW-MEDIA`: Making video, slides, images and icons | cinematic-shot-prompting (016), youtube-full (028), video-content-strategist (029), video-animatic (063), video-beat-board (064), video-conform (065), video-director (066), epic-design (076), demo-video (089), full-page-screenshot (097), blender-motion-state-inspection (215), fal-ai-media (236), frontend-slides (240), ios-icon-gen (260), manim-video (273), remotion-video-creation (298), taste-application (305), taste-distillation (306), taste (307), tasteforge-video (308), ui-demo (313), video-editing (316), videodb (317) |
| `NEW-PERSONAL`: Personal productivity, coaching, learning, the home and its network | capture (037), deep-work (038), inbox-setup (039), inbox-triage (040), fable-goal (041), meetings (042), monetize (043), swedish-mentor (045), weekly-review (046), meeting-analyzer (047), deepread (057), dossier (058), notebooklm (059), syllabus (062), deep-learning-book (088), chief-of-staff.md (156), homelab-architect.md (160), connections-optimizer (220), homelab-network-readiness (254), homelab-network-setup (255), homelab-pihole-dns (256), homelab-vlan-segmentation (257), homelab-wireguard-vpn (258), messages-ops (275), social-graph-ranker (303), visa-doc-translate (318) |
| `NEW-SCRAPE`: Reading web pages by program. No source has been checked for its terms or the law | browser-automation (095), data-scraper-agent (226), superpowers-chrome (344) |
| `NEW-RUNTIME`: Other runtimes, control panels and workers on other machines | agent-launcher (127), pm2.md (170), sessions.md (174), pre:bash:auto-tmux-dev (181), pre:bash:tmux-reminder (182), control pane server and actions (16) (196), external bridges (11) (198), ecc2/ (17 Rust source files, 21 dependencies) (200), schema: state-store (1) (202), agent-runtime-gateway-smoke-test (209), agentic-os (211), autonomous-agent-harness (213), dmux-workflows (230), ito-compute (262), ito-inference (263), ito-training (264), nasiko-control-plane (281), terminal-opener (310), superpowers-lab (346), claude-session-driver (349) |
| `NEW-NETWORK`: Checks on network devices | cisco-ios-patterns (217), netmiko-ssh-automation (282), network-bgp-diagnostics (283), network-config-validation (284), network-interface-health (285) |
| `NEW-REPO`: Guards against abuse of a repository | scripts/ci/issue-submission-guard.js (327), scripts/ci/pr-burst-guard.js (328) |
| Files of a source in which we found no capability | content-creator (018), sample-text-processor (103), CLAUDE.md (106), README.md (117), standards/CLAUDE (128), templates/CLAUDE (129), audit/pm-product-agentic-2026-07 (130), audit/productivity-2026-07 (131), check_dual_publish.py (132), check_model_freshness_allowlist.txt (133), docs_hooks.py (135), docs_nav_labels.json (136), docs_start_here.json (137), export_hero.py (138), sync_skill_bundles.py (144), hookify-help.md (165), prp-pr.md (173), post:bash:dispatcher (189), maintainer operations audits (8) (195), release and community (7) (197), shared library (9) (199), schema: package-manager (1) (203), manifests: install-assets/\* (3) (204), ecc-tools-cost-audit (231), finance-billing-ops (237), hermes-imports (251), nanoclaw-repl (280), scripts/lint-shell.sh (ShellCheck/shfmt on changed scripts) (337), scripts/package-codex-plugin.sh, scripts/sync-to-codex-plugin.sh (338), scripts/render-antigravity-logo.sh (339), superpowers-dev (348) |

With a milestone proposed, which nobody has confirmed:

| Milestone | Not yet |
|---|---|
| M04 | hooks/run-hook.cmd polyglot launcher (331) |
| M06 | auto-update.md (163) |
| M32 | okr (125) |
| M35 | skills/security-bounty-hunter (322), skills/web-perimeter-owasp-2025-audit (324) |
| M45 | landing-page-generator (034), saas-scaffolder (035), rules/react/security.md (321) |
| M48 | fsharp-testing (241) |
| M49 | kotlin-exposed-patterns (265), mybatis-patterns (279) |
| M52 | apple-hig-expert (033), foundation-models-on-device (239), liquid-glass-design (269) |
| M53 | compose-multiplatform-patterns (219) |
| M66 | plan-canvas.md (169), ecc_dashboard.py (1) (206) |
| M70 | browserstack (068), testrail (071), email-template-builder (074), stripe-integration-expert (081), docs-lookup.md (157), insaits-security-monitor (193), codehealth-mcp (218), mailtrap-email-integration (272), nutrient-document-processing (287) |
| M88 | caveman (085), token-card.md (177), token-budget-advisor (312) |
| M96 | scripts/lib/hook-flags.js (330) |
| M97 | pre:bash:git-push-reminder (183), pre:bash:commit-quality (184), post:session-activity-tracker (188) |
| M98 | aside.md (161), stop:format-typecheck (186), conventional-commit-review (223), git-workflow (243) |
| M100 | post:bash:pr-created (190), post:bash:build-complete (191) |
| M101 | git-worktree-manager (099), monorepo-navigator (101) |
| M102 | llm-wiki (093), skillopt-sleep (094), evolve.md (164), instinct-export.md (166), instinct-import.md (167), projects.md (171), promote.md (172), skill-create.md (175), continuous-learning-v2 (222), private-journal-mcp (350) |
| M103 | workflow-builder (104), prompt-optimizer (293), repo-scan (299), anthropic-best-practices.md (vendored guidance) (334), superpowers-developing-for-claude-code (347) |
| M104 | boost-asio-pro (084), harmonyos-app-resolver.md (159), arkts/coding-style.md (178), common/patterns.md (179), perl/coding-style.md (180), post:edit:console-warn (187), post:quality-gate (192), bengali-nlp (214), content-hash-cache-pattern (221), error-handling (233), generating-python-installer (242), hexagonal-architecture (252), laravel-plugin-discovery (266), perl-security (289), tinystruct-patterns (311), ui-to-vue (314), windows-desktop-e2e (319) |
| M105 | cross-eval (008), hivemind (091), codex-install.bat (134), openclaw-install.sh (139), sync-codebuff-skills.py (140), sync-hermes-skills.py (141), sync-vibe-skills.py (142), sync_agents_marketplace.py (143), tessl_review_parse.py (145), vibe-install.sh (146), harness:antigravity (147), harness:aider (148), harness:kilocode (149), harness:windsurf (150), harness:augment (151), harness:openclaw (152), harness:hermes (153), harness:vibe (154), harness:codebuff (155), astra-review.md (162), multi-backend.md (168), skill-host-compat.md (176), src/llm/ (24 Python files) (201), manifest: pi-core.json (1) (205), agent-eval (207), council-multi-model (224), deepseek-harness-setup (227), openclaw-persona-forge (288), Single-shape JSON emission per harness (332), hooks-cursor.json (333), docs/porting-to-a-new-harness.md (3 shapes, acceptance test) (336), OpenCode in-process injector (.opencode/plugins/superpowers.js, … (340), pi extension (.pi/extensions/superpowers.ts; injects into every … (341), Hermes plugin (.hermes-plugin/__init__.py; fails loudly when no … (342), Tool-mapping references for pi, Antigravity, Hermes, Muse, Codex, … (343) |
| M107 | flowcharts.md, graphviz-conventions.dot, render-graphs.js (335) |
| M115 | senior-computer-vision (079), kubernetes-operator (092), flox-environments (238), platform-factory (290), pytorch-patterns (294), recsys-pipeline-architect (296), uncloud (315) |
| M116 | cloud-security (073), threat-detection (082), leanrea (268), scripts/hooks/insaits-security-monitor.py + wrapper (326) |
| M118 | google-workspace-cli (067), ms365-tenant-manager (077), google-workspace-ops (246) |
| M119 | intl-expansion (005), competitive-matrix (123) |
| M120 | culture-architect (003), interview-system-designer (100) |
| M126 | ma-playbook (006) |
| M127 | general-counsel-advisor (001), gc-review (009), patent (060), esign-field-placement (234), master-agreement-generator (274) |
| M128 | aeo (015), cold-email (017), content-humanizer (019), content-production (020), copy-editing (021), copywriting (022), email-sequence (023), free-tool-strategy (024), marketing-ideas (025), marketing-psychology (026), social-content (027), landing (030), linkedin-content (031), cs-aeo (108), cs-content-creator (109), cs-demand-gen-specialist (110), cs-webinar-marketer (111), elements-of-style (345) |
| M129 | linkedin-engagement (032), lead-intelligence (267) |
| M131 | market-research (056), pulse (061) |
| M132 | carrier-relationship-management (216), customs-trade-compliance (225), energy-procurement (232), inventory-demand-planning (259), logistics-exception-management (271), production-scheduling (292), quality-nonconformance (295), returns-reverse-logistics (300) |
| M133 | fda-qsr-audit-prep (011), iso13485-audit-prep (012), medical-device-software (048), fda-consultant-specialist (049), mdr-745-specialist (050), qms-audit-expert (051), quality-manager-qms-iso13485 (052), regulatory-affairs-head (053), risk-management-specialist (054), clinical-research (055), cs-quality-regulatory (122), healthcare-cdss-patterns (247), healthcare-emr-patterns (248), healthcare-eval-harness (249), healthcare-phi-compliance (250), hipaa-compliance (253), scientific-pkg-gget (302) |
| M134 | embedded-iot-mentor (075) |
| M140 | migrate (069), report (070), regex-vs-llm-structured-text (297) |
| M151 | post:edit:design-quality-check (185), motion-advanced (276), motion-foundations (277), motion-patterns (278) |
| M154 | scripts/release-approval-gate.js (329) |
| M184 | game-universe-studio (098), gdscript-reviewer.md (158), godot-patterns (244), godot-testing (245) |
| M187 | story-lifecycle (304) |

## What Emberdoor is not

- **Not a sandbox.** See the bypass classes above.
- **Not a measurement of better work.** The outcome evaluation is designed and has not been run.
  This site makes no claim that Emberdoor produces better, faster or safer results.
- **Not measured: whether the right skill loads.** Nobody has measured how often a request in plain
  words loads the Emberdoor skill or agent it should. If one stays silent, call it by its full name. The
  [runner](https://github.com/fedcal/emberdoor/blob/main/evals/activation/README.md) is ready and has not been run.
- **Not multi-harness.** It targets Claude Code only. For Cursor, Codex or Gemini CLI, use a tool built for them.
- **Not a prompt library.** For a large catalogue to copy from, ECC is larger.
- **Not a replacement** for Anthropic's plugins or your `CLAUDE.md`. It composes with them.
- **Not a certifier.** No pack, check or agent says "compliant". They report evidence or `undetermined`.
- **Not hosted, and no telemetry.** What Emberdoor records stays on your computer. Some commands you run connect to a service you name (limit 10).
- **Not backed by a team.** One maintainer maintains it, so the bus factor is one.
- **Not affiliated with Anthropic.**
