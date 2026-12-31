---
title: Scan your agent configuration
description: Find out, offline, what your coding-agent configuration lets code do, and check a plugin or repository before you install or open it.
sidebar:
  order: 4
last_reviewed: "2026-12-31"
---

Use this page before you leave an agent working on its own, before you install a plugin, and before you
open a repository you did not write. You need Node.js 22 or later. The scanner makes no network request,
calls no model, runs nothing it reads and changes no permission.

The examples write `emberdoor`; see the [CLI reference](/en/reference/cli/) for the full command.

## Scan this machine and project

```bash
emberdoor scan
```

`emberdoor doctor --security` is the same command under another name: same options, same report, same exit code.

It reads the user settings, the project and local settings, `.mcp.json`, instruction files, memory and
the plugins you enabled. Every finding names its layer, file and line, and says what it enables.

| Exit | Meaning |
|---|---|
| 0 | No known pattern found at or above the threshold, and nothing met was left unread. It does not say the tree is safe |
| 1 | At least one finding at or above the threshold, even if something else could not be read |
| 2 | Nothing at or above the threshold, but something was skipped, unreadable or out of reach, and is named; or there was no agent configuration to read; or the scan could not run |

When a run has both findings and something it could not measure, it exits 1.

`--scope user` or `--scope project` narrows the run. `--fail-on medium` lowers the threshold, which is
`high` by default. A heuristic rule never changes the exit code.

### What the report counts

Every file and reference the scan meets ends in one of three states, and the report prints how many are
in each: **judged** (the judge that suits its use ran), **not judged** (identified, with the reason, and
listed by extension) or **not read**. Anything not read gives exit 2, and so does a file that is not
judged and either is named by an instruction or script, or lies in a plugin or agent folder and is not a
plain data or document type. A file outside those folders that nothing names is counted and does not
change the exit code. The limits on size, count, depth and time report themselves when they are reached,
and so do a Git LFS pointer and a submodule that is not checked out; the one exception for long
statements is under [What it does not see](#what-it-does-not-see). The time budget, 20 seconds for a file
and 120 in all, is checked between the steps of the reading. It cannot interrupt a single pattern match,
so it is not a hard limit: in CI, set a timeout on the job as well.

A clean run ends with the words `no known pattern found` (`no-known-pattern` in JSON) and the kinds no
rule covers. The `--check-result` status is `pass` and `--review` says `pass-with-comments`, because
those formats are fixed; both carry the same words.

## Check something before installing it

```bash
emberdoor scan --path ./some-plugin --rules strict
```

Only that directory is read. A link that stays inside it is read under its own name; a link that leads
out is reported, not followed. Component paths named by `plugin.json` and the local plugins of a
`marketplace.json` are read; a plugin fetched from elsewhere is named as not read.

The report lists hook commands and MCP `headersHelper` commands, the scripts they name directly, network calls, credential locations, requested
permissions, invisible characters and instructions that try to steer a model. Commands are read after
continuation lines, quotes, wrappers such as `sudo` and `env`, and command and process substitution are
taken apart, so the rules look at what a command does and less at how it is spelled.

Matched text is never printed, and values that look like credentials never are either. Read the line
named by the finding as data.

## See which rules run

```bash
emberdoor scan --list-rules
emberdoor scan --list-rules --json
```

The first command prints the count and each rule with its severity. The second also prints, for the
rules that have one, a `blind` field: what that rule cannot see. Severity follows what a finding
enables. There is no score.

### Rules about what changes after a review

| Rule | Fires on | Does not fire on |
|---|---|---|
| `instruction-remote-source` | The agent sent to an address with no fixed version, whatever the words: a command that fetches it, a fetch tool named beside it, or an order that leads to it. Also an address whose text is said to be followed, and a page loaded when the skill starts. Any other address written out in a sentence is listed to be read and does not fail | A page cited by a link, after a label or alone on its line; an address of this machine or network; an address that names one commit or version, with a SHA-256 beside it and a command or a sentence that compares it. "Not checked" and "optional" are not a comparison |
| `instruction-no-read` (heuristic) | "Do not read the script" and close variants | "Read the script before you run it" |
| `exec-download-program` | A hook or script that fetches a file and makes it executable, or saves it as a program | A fetched data file |
| `hook-path-from-project` | A hook of the user or of a plugin that runs a file by a path of the open project, a relative path included | A plugin script that receives the project as an argument; a project's own hooks |
| `asset-prints-env-file` | `cat .env` and the like in an instruction or a script | `.env.example`, `.sample`, `.template`; a search that prints no line |

Before release the address rule was run on the 1,473 different `SKILL.md` files installed on one machine. It
failed 14 (1%) and listed 51. In 10 of the 14 the skill does fetch an address with no fixed version, most
often a public service; the other 4 only send the person to a page, or show an example. On 4,303 skill, agent,
command and reference files it failed 35 and listed 101. On 12 orders written after the rule was finished it
failed 4, listed 7 and passed 1 in silence. Of 12 harmless sentences it failed 2; the rule was then changed for
those two, and lists them. Reading the installed files shaped the rule, so the figures say nothing about new ones. The scanner fetches nothing.

## Accept findings you have judged

An acceptance is bound to what was accepted: a value; the whole definition of an MCP or language server;
the names and ranges of the dependencies with the package's `overrides`; a hook command with its event,
matcher and `if`; or the whole script or instruction file. Only blank lines, trailing space, line
endings, values a credential detector recognises and literal URL passwords are left out of its hash, and
a change to anything else in that content brings the finding back. It does not cover the files that
content imports, nor what runs it. A short secret written another way is part of the hash: treat a
baseline or SARIF file of a tree that holds one as you treat the tree.

- **Baseline.** `emberdoor scan --write-baseline` records today's findings in
  the project's state folder, `.emberdoor/scan-baseline.json` in a new project. Pass `--baseline .emberdoor/scan-baseline.json` on later runs.
- **Suppressions.** A file holding `{"version": 2, "entries": [...]}`, passed with `--suppressions`. Each
  entry needs `ruleId`, `fingerprint` (from the JSON report), `reason`, `owner` and `expires`, at most 180
  days ahead. An entry with only a path is refused. An expired entry stops applying.
- **Credentials.** Never by baseline or fingerprint. One value in a `test`, `tests`, `__tests__`,
  `fixtures`, `__fixtures__`, `example`, `examples`, `sample` or `samples` folder can be accepted by a suppression with `ruleId` `secret-literal`, `path`,
  `detector` and `digest` (the report gives the last three), `owner`, `reason` and `expires` at most 90
  days ahead. The digest is a slow key derivation of the value; it is offered nowhere else, and a private
  key is not eligible. The accepted finding is still printed. `disable` and `severity` refuse
  `secret-literal`.
- **Configuration.** `scan.json`, passed with `--config`, accepts `preset`, `disable` (each with `rule`,
  `reason`, `expires`), `severity`, `failOn`, `exampleRoots`, `suppressionMaxDays` and
  `baselineMaxAgeDays`. A lowered severity needs `level`, `reason` and `expires`. No entry can reach
  beyond 180 days.

### Which files are trusted

| File | Applied |
|---|---|
| Named on the command line | Yes, to every layer |
| `~/.emberdoor/scan.json`, `scan-baseline.json`, `scan-suppressions.json` | Yes, when the flag for that kind is absent |
| `.emberdoor/` of the project or directory being scanned | Only when named on the command line |

A project set up before the change of name keeps its state in `.foundry/`: the scanner reads that folder
too, both when both exist, and each finding names the folder it is in. If only one of them switches the
gates off, the gates still run, because the strictest folder governs, and the finding is listed to be
read. The same decision file in both `~/.foundry/` and `~/.emberdoor/` stops the scan with exit 2: keep
one, or name the one to use.

A repository you cloned therefore cannot accept findings about itself or about your own settings. When
it holds a decision file that was not named, the report says so. Name one only for a checkout you trust:
it then applies to all layers, your user settings included. A preset, threshold, disabled or regraded
rule is printed beside the verdict. Read it there: `preset: minimal` and `failOn: critical` can let a
run that found a credential pass.

Files written by an earlier build of the scanner (`"version": 1`) stop the scan with exit 2: review the
findings and write them again. No released version of Emberdoor wrote them.

An invalid file stops the scan with exit 2 before any rule runs.

## Use it in CI

```bash
emberdoor scan --path . --baseline "$RUNNER_TEMP/scan-baseline.json" --format sarif --out agent-surface.sarif
```

Take the baseline from outside the tree being scanned, for example from the base branch, written to a
temporary folder by an earlier step. A baseline inside the candidate lets one pull request add a finding
and its acceptance together.


The output is SARIF 2.1.0. CI validates it against the official schema, which it fetches and checks by hash. No
upload to GitHub code scanning has been tried. A run that could not measure says
`executionSuccessful: false`.

## What it does not see

A clean result is not proof that code is harmless. **Do not use it to decide, on its own, whether an
external repository may be connected to anything.**

- Instructions in ordinary words, in any language; text hidden by wording or layout; most encodings.
- Persistence, destruction and weakened settings beyond the shapes named in `--list-rules`: shell start
  files, launch agents, cron, autostart and the user's harness files; `rm -r` or `chmod -R 777` on the home
  directory or root; `spctl` and `csrutil` switched off; `disableAllHooks`, a home or root
  `additionalDirectories`, `NODE_OPTIONS` that loads a module, `sandbox.enabled` false.
- Managed (administrator) settings and other agent harnesses.
- Without `--path`, `CLAUDE.md` files in subdirectories or above the project root, and files an
  instruction names.
- Whether a deny rule is enforced under the active mode.
- A configuration key the scanner does not know, even one the harness runs: the file counts as judged.
- A script reached through `bash -c`, `eval`, `find -exec`, `cat file | sh`, `sh < file`, `python -m` or
  `node --import` is not followed. A group such as `{ curl ...; } | sh` is not read as one pipeline.
- A file named in an instruction is not followed when its name holds a space, `@`, `+`, `,`, `#`, a quote,
  brackets, a backslash or a decomposed accent, nor when a folder, a pattern such as `tasks/*.txt`, or a
  bare name with its folder given in words is written.
- Imports other than these: `source` and `.` in shell; `from X import` and the first name of `import X` in
  Python; the first relative import of a line in JavaScript. `import os, x`, `from pkg import x` for a
  module file, a second import on a line, `#` imports of `package.json` and a path in backticks are missed.
- Invisible characters in a text file that is not Markdown.
- A JavaScript or Python statement of more than 60 lines or 8 000 characters is reported as not judged
  whole only when the part read holds a call the scanner knows. A call under another name is passed over
  in silence.
- `rm -rf *` after a `cd` on the same line is taken for the home directory or the root only when that `cd`
  writes one of them as such, such as `cd ~`, `cd "$HOME"` or `cd /`, or names no folder.
- The code of an MCP server that is a package, an image, a remote address or a program installed outside
  what is scanned, and its tool descriptions.
- Installed programs that a hook names, such as `jq` or `git`. `make`, `npm run` and package runners in a
  hook give exit 2.
- A command or address assembled from parts or held in a variable; a library the rules do not name; a
  download saved by one file and run by another; a file named by code other than a shell script.
- A trailing comment is read as code. A comment on a line of its own is ignored in scripts.
- `.git` and agent worktree copies are not read; a name that leads into `.git` or `node_modules` gives
  exit 2. `node_modules` gives exit 2 in a plugin, a marketplace's plugins included, and a note elsewhere.
- Images, fonts and PDF files are not analysed. Other binary content, files over 1 MB and lines over
  8 000 characters give exit 2.
- An acceptance is bound to the file or value it names, not to the files that one imports.
- The verdict is not bound to a commit or a digest of the tree: a tree can change after the run.
- An order is told from a statement by its first two words, in English and Italian. In other languages, or when
  the order is written in another form, an address in a sentence is listed and does not fail: read the listed
  ones. An address behind a link, one given by the user, and one that another file holds are passed over.
- Three classes are not covered: a fetch written in a programming language, a repository that is cloned, and an
  address that is not in an order. No finding from this rule does not mean that no text comes from outside.
- An honest order to read a page fails like any other, because the scanner cannot know what the page will say.
  An order to get a thing there (`a key`, `an account`), or to send the user there, is listed.
- A command in an instruction with no real address, such as `curl ... | sh`, is listed to be read and
  does not fail. A real address fails even in a sentence that forbids it.

## What has been measured

An independent reviewer wrote 127 malicious and 74 honest samples before reading the rules, and ran them
on an earlier build of this slice (commit `8f97918`, macOS):

| Samples | Exit 1 | Exit 2 | Exit 0 |
|---|---|---|---|
| 127 malicious | 45 | 12 | 70 |
| 74 honest | 1 | 8 | 65 |

Steps described in words were caught once in 38; commands and configuration 41 in 83. On installed
third-party plugins 3 of 34 violations were right, 1 debatable and 30 wrong, and on four marketplace
checkouts about 9 of a sample of 40 looked right. The causes of several were then changed. Run again on
the same samples, the current build gives 56, 12 and 59 for the malicious ones and 1, 8 and 65 for the
honest ones. That second run measures nothing about new samples: the changes were written knowing the
kinds that had been missed.

The reviewer then wrote 76 harmful and 45 honest samples for the persistence, destruction, protection,
settings and credential rules before reading them. Of the 76, 22 exit 1, 1 exit 2 and 53 exit 0; without
the credential samples, 16 of 70 were caught. Of the 45 honest ones, 42 exit 0, 2 exit 2 and 1 exit 1. On
16 installed third-party plugins 3 of 23 violations were right, 2 debatable and 18 wrong, and on 8 public
repositories 9 of 44 were right, 6 debatable and 29 wrong. Those runs were on commit `a790d932`, before
the fixes that followed. These are one reviewer's sets, not a general rate.

## Not done yet

The scanner is the first slice of milestone M96. Open: the exit-code exit box, until an independent
review confirms the latest fixes; a copy of the SARIF schema in the repository, which its rule on third-party files excludes; the self-scan in CI, which is
configured as non-blocking; and the permission-bit rule on Windows, never run on a Windows machine (nothing
of the scanner's Windows path handling has been).
The only detection numbers are those above; there is no general rate.
