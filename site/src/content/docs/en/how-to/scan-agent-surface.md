---
title: Scan your agent configuration
description: Find out, offline, what your coding-agent configuration lets code do, and check a plugin or repository before you install or open it.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Use this page before you leave an agent working on its own, before you install a plugin, and before you
open a repository you did not write. You need Node.js 22 or later. The scanner makes no network request,
calls no model, runs nothing it reads and changes no permission.

The examples write `foundry`; see the [CLI reference](/foundry/en/reference/cli/) for the full command.

## Scan this machine and project

```bash
foundry scan
```

It reads the user settings, the project and local settings, `.mcp.json`, instruction files, memory and
the plugins you enabled. Every finding names its layer, file and line, and says what it enables.

| Exit | Meaning |
|---|---|
| 0 | No finding at or above the threshold, and everything in scope was read and judged |
| 1 | At least one finding at or above the threshold, even if something else could not be read |
| 2 | Nothing at or above the threshold, but something was skipped, unreadable or out of reach, and is named; or there was no agent configuration to read; or the scan could not run |

`--scope user` or `--scope project` narrows the run. `--fail-on medium` lowers the threshold, which is
`high` by default. A heuristic rule never changes the exit code.

## Check something before installing it

```bash
foundry scan --path ./some-plugin --rules strict
```

Only that directory is read. A link that stays inside it is read under its own name; a link that leads
out is reported, not followed. Component paths named by `plugin.json` and the local plugins of a
`marketplace.json` are read; a plugin fetched from elsewhere is named as not read.

The report lists hook commands, the scripts they run, network calls, credential locations, requested
permissions, invisible characters and instructions that try to steer a model. Commands are read after
continuation lines, quotes, wrappers such as `sudo` and `env`, and command and process substitution are
taken apart, so the rules look at what a command does and less at how it is spelled.

Matched text is never printed, and values that look like credentials never are either. Read the line
named by the finding as data.

## See which rules run

```bash
foundry scan --list-rules
foundry scan --list-rules --json
```

The first command prints the count and each rule with its severity. The second also prints, for the
rules that have one, a `blind` field: what that rule cannot see. Severity follows what a finding
enables. There is no score.

## Accept findings you have judged

An acceptance is bound to the content that was accepted: a value, a server definition, or the whole
script or instruction file, hashed with recognised secrets removed. Change it and the finding comes
back.

- **Baseline.** `foundry scan --write-baseline` records today's findings in
  `.foundry/scan-baseline.json`. Pass `--baseline .foundry/scan-baseline.json` on later runs.
- **Suppressions.** A file holding `{"version": 2, "entries": [...]}`, passed with `--suppressions`. Each
  entry needs `ruleId`, `fingerprint` (from the JSON report), `reason`, `owner` and `expires`, at most 180
  days ahead. An entry with only a path is refused. An expired entry stops applying.
- **Credentials are never accepted.** A digest of a short secret could be searched back to it, so there
  is nothing safe to bind to. Remove the value and refer to it by variable name.
- **Configuration.** `scan.json`, passed with `--config`, accepts `preset`, `disable` (each with `rule`,
  `reason`, `expires`), `severity`, `failOn`, `exampleRoots`, `suppressionMaxDays` and
  `baselineMaxAgeDays`. A lowered severity needs `level`, `reason` and `expires`. No entry can reach
  beyond 180 days.

### Which files are trusted

| File | Applied |
|---|---|
| Named on the command line | Yes, to every layer |
| `~/.foundry/scan.json`, `scan-baseline.json`, `scan-suppressions.json` | Yes, when the flag for that kind is absent |
| `.foundry/` of the project or directory being scanned | Only when named on the command line |

A repository you cloned therefore cannot accept findings about itself or about your own settings. When
it holds a decision file that was not named, the report says so. Name one only for a checkout you trust:
it then applies to all layers, your user settings included. A preset, threshold, disabled or regraded
rule is printed beside the verdict.

Files written by an earlier build of the scanner (`"version": 1`) stop the scan with exit 2: review the
findings and write them again. No released version of Foundry wrote them.

An invalid file stops the scan with exit 2 before any rule runs.

## Use it in CI

```bash
foundry scan --scope project --baseline .foundry/scan-baseline.json --format sarif --out agent-surface.sarif
```

The output is SARIF 2.1.0. It has not been validated in the tests against the official schema, and no
upload to GitHub code scanning has been tried. A run that could not measure says
`executionSuccessful: false`.

## What it does not see

A clean result is not proof that code is harmless.

- Managed (administrator) settings and other agent harnesses.
- Without `--path`, `CLAUDE.md` files in subdirectories or above the project root. Scan those trees with
  `--path`.
- Whether a deny rule is enforced under the active mode.
- The code of an MCP server that is a package, an image, a remote address or a program installed outside
  what is scanned, and its tool descriptions.
- Installed programs that a hook names, such as `jq` or `git`. `make`, `npm run` and package runners in a
  hook give exit 2.
- A command or address assembled from parts or held in a variable; a library the rules do not name;
  a download saved by one file and run by another; imports other than relative ones written literally.
- Steps described in words without the command. The phrase rules are English only.
- A trailing comment is read as code. A comment on a line of its own is ignored in scripts.
- In a repository, files outside `.claude`, `hooks`, plugin and skill directories are read only when a
  hook, a server, an import or an `@` reference reaches them.
- `.git` is never read. `node_modules` gives exit 2 in a plugin and a note elsewhere. Agent worktree
  copies are noted.
- Recognised images, fonts and PDF files are identified and not analysed. Other binary content, files
  over 1 MB and lines over 8 000 characters give exit 2.
- An acceptance is bound to the file or value it names, not to the files that one imports.
- A command in an instruction with no real address, such as `curl ... | sh`, is listed to be read and
  does not fail. A real address fails even in a sentence that forbids it.

## Not done yet

The scanner is the first slice of milestone M96. Open: the exit-code exit box, until an independent
review confirms the fixes; validation of SARIF against a committed schema; the self-scan in CI, which is
configured as non-blocking; the permission-bit rule on Windows, never run on a Windows machine (nothing
of the scanner's Windows path handling has been); and `foundry doctor --security`, which does not exist.
The rules have no measured detection or false-positive rate on code their authors had not seen.
