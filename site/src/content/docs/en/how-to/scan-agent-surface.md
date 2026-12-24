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
| 0 | No finding at or above the threshold, and everything was read |
| 1 | At least one finding at or above the threshold, even if something else could not be read |
| 2 | Nothing at or above the threshold, but part of the surface could not be measured |

`--scope user` or `--scope project` narrows the run. `--fail-on medium` lowers the threshold, which is
`high` by default. A heuristic rule never changes the exit code.

## Check something before installing it

```bash
foundry scan --path ./some-plugin --rules strict
```

Only that directory is read, and links that lead out of it are reported, not followed. The report lists
hook commands, the scripts they run, network calls, credential locations, requested permissions,
invisible characters and instructions that try to steer a model. Its `scan.json`, baseline and
suppressions are ignored: a candidate cannot accept findings about itself.

Matched text is never printed, and values that look like credentials never are either. Read the line
named by the finding as data.

## See which rules run

```bash
foundry scan --list-rules
```

The command prints the count and each rule with its severity. Severity follows what a finding enables.
There is no score.

## Accept findings you have judged

- **Baseline.** `foundry scan --write-baseline` records today's findings in
  `.foundry/scan-baseline.json`, so that only new ones fail. Credential findings are not written.
- **Suppressions.** `.foundry/scan-suppressions.json` holds `{"version": 1, "entries": [...]}`. Each entry
  needs `ruleId`, `reason`, `owner`, `expires` (at most 180 days ahead) and either a `fingerprint` or a
  `path` pattern. An expired entry stops applying. A credential is accepted by fingerprint only, and
  never in a layer that is running.
- **Configuration.** `.foundry/scan.json` accepts `preset`, `disable` (each with `rule`, `reason`,
  `expires`), `severity`, `failOn` and `exampleRoots`. Lowering a severity needs a reason.

An invalid file stops the scan with exit 2 before any rule runs.

## Use it in CI

```bash
foundry scan --scope project --format sarif --out agent-surface.sarif
```

The output is SARIF 2.1.0. It has not been validated against the official schema, and no upload to
GitHub code scanning has been tried.

## What it does not see

- Managed (administrator) settings and other agent harnesses.
- Whether a deny rule is enforced under the active mode.
- Code that assembles a command from parts, or uses a library the patterns do not name. A clean result
  is not proof that code is harmless.
- A comment or a string that mentions a command is reported like the command.
- Dependencies vendored in `node_modules`: reported as not inspected.
- A project's own committed baseline and suppressions are trusted when you scan without `--path`. For a
  repository you do not trust, use `--path`.
- `foundry doctor` does not run the scan yet.
