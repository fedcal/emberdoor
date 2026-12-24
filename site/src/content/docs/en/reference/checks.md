---
title: Checks and task coverage
description: The kernel check runner, the check-result.v1 contract it writes, real-task coverage per plugin, and the stable or incubating status every plugin declares.
sidebar:
  order: 8
last_reviewed: "2026-12-08"
---

An Emberdoor check is a Node standard-library script that exits with one of three codes. The kernel
runs it, records what happened as `check-result.v1`, and never turns "could not look" into "looked
and found nothing". This page covers the runner, the contract, the task catalogue that measures
progress, and the status marker on each plugin.

## Exit codes

| Exit | Meaning | `status` |
|---|---|---|
| `0` | clean | `pass`, or `review` for a heuristic check |
| `1` | violations found | `fail` |
| `2` | could not measure: input missing, unparseable or out of reach | `could-not-measure` |

Any other ending is `could-not-measure` too, with a `reason`. None of them is ever `pass`.

### Heuristic checks

A heuristic check infers "absent, therefore clean", so its exit 0 cannot be trusted as `pass`
(ROADMAP §2.3). A check is heuristic when its catalogue or pack entry sets `heuristic: true`, or
when it prints one JSON object on stdout with `"heuristic": true`. Stdout can only raise a check to
heuristic: it never lowers an entry that says it is one. For a heuristic check:

| Exit | `status` | `reason` |
|---|---|---|
| `0` | `review`: a human must judge the result | `heuristic` |
| `1` | `fail` | `null` |
| `2` | `could-not-measure` | `exit-2` |

No code path turns `review` into `pass`. The result records `heuristic: true`.

## The runner

`plugins/emberdoor-core/lib/checks.mjs` runs a check and returns a `check-result.v1` object:

```js
import { runCheck, writeCheckResult } from './lib/checks.mjs';

const result = await runCheck(
  { plugin: 'emberdoor-business', checkId: 'review-due', kind: 'script',
    target: 'scripts/review-due.mjs', args: ['--root', projectDir] },
  { pluginDir, timeoutMs: 60000 },
);
writeCheckResult(projectDir, result); // .emberdoor/blackboard/checks/emberdoor-business.review-due.json
```

- The check runs as `node --import lib/check-preload.mjs <target> <args>`, through `execFile` with
  no shell. Arguments are argv entries, so `$(...)`, `;` or `%PATH%` reach the check verbatim. The
  command is the running `node` binary, so Windows needs no `PATHEXT` lookup.
- Node exits 1 on an uncaught exception, which looks exactly like "violations found". The preload
  turns an uncaught error, an unhandled rejection, a syntax error or a failed import into exit `70`
  plus a marker on stderr, and the runner reports it as `crash`.
- `target` must be a `.mjs`, `.js` or `.cjs` file inside the plugin. An absolute path, a path that
  leaves the plugin, or a missing file is reported without spawning anything.
- `writeCheckResult` validates the result against the schema and the cross-field rules below, and
  refuses to write an invalid one.

The spec shape is the one `pack.v2` `checks[]` uses: `kind` is `script`, `glob`, `regex` or
`json-path`. All four run (M12). `glob`, `regex` and `json-path` run in process
(`lib/check-kinds.mjs`) against the project root, with the same three codes: the expectation holds
`0`, it does not `1`, the input is missing or unparseable `2`.

| Kind | Fields | `0` | `1` | `2` |
|---|---|---|---|---|
| `glob` | `target` (a glob: `*` `?` `**` `{a,b}`), `expect` | a file matches | none matches | the project root is missing |
| `regex` | `target` (a glob of files), `pattern`, `flags` (`i` `m` `s` `u`), `expect` | the pattern matches | it does not | no file matches or none is readable |
| `json-path` | `target` (one file), `path` (`$` `.key` `['key']` `[n]`), `equals` or `expect` | the path holds (the value) | it does not | the file is missing or not JSON |

`expect: "absent"` that finds nothing infers "absent, therefore clean", so it is heuristic: `review`,
never `pass`. Targets are relative, forward-slash and confined to the project root; the walk skips
`.git` and `node_modules`, never follows a symbolic link, and past 50 000 entries reports
`output-overflow`. Each result is evidence for a control, never a verdict on it.

### Reason codes

| `reason` | When |
|---|---|
| `heuristic` | a heuristic check exited 0; the status is `review` |
| `exit-2` | the check exited 2 |
| `unexpected-exit-code` | an exit code other than 0, 1 and 2 |
| `crash` | an uncaught error, caught by the preload |
| `timeout` | the check outlived `timeoutMs` (default 60 000 ms) and was stopped |
| `signal` | a signal ended the process, or it ended without an exit code |
| `output-overflow` | more output than the runner buffers (default 16 MiB) |
| `spawn-error` | the process could not start, for example a missing working directory |
| `script-missing` | the target is not a file under the plugin |
| `unsupported-kind` | a check kind this runner does not execute; none today, kept for a kind a later contract adds |
| `invalid-spec` | a malformed target, non-string arguments or an unknown kind |

## `check-result.v1`

Required fields: `schema`, `producedBy`, `checkId`, `plugin`, `kind`, `target`, `status`, `exitCode`,
`reason`, `evidence`, `startedAt`, `finishedAt`, `durationMs`, `tool`. Optional: `args`, `signal`,
`heuristic`, `reasonDetail`, `timeoutMs`, `runtime`. `status` is `pass`, `review`, `fail` or
`could-not-measure`. Every enum is closed. The field list is in
[Contracts](/en/reference/contracts/).

`tool.version` is read from the `emberdoor-core` manifest at run time. `evidence` holds the command
that ran and the last 600 characters of stdout and stderr. The tail is kept because a check prints
its verdict last.

The validator subset has no conditional keywords, so `checkResultProblems()` enforces the rules
that tie fields together:

- `pass` requires `exitCode` 0, and `fail` requires `exitCode` 1. Both require `reason: null`.
- `review` requires `exitCode` 0 and `reason: "heuristic"`, and `heuristic` is never `pass`.
- `could-not-measure` requires a `reason`, and never carries `exitCode` 0 or 1.
- `exitCode` 2 and `reason: "exit-2"` always appear together.
- `finishedAt` is never before `startedAt`.

`review` was added before `check-result.v1` was first published, so the published contract has
four statuses. `check-result.v1` has shipped, so a change to its statuses needs `check-result.v2`.

## Pack checks from the CLI

`checks[]` of a pack control run through the same runner:

```bash
node plugins/emberdoor-core/bin/emberdoor.mjs packs check <ref> [--control <id>] [--plugins-dir <dir>]
```

It prints a JSON array of `check-result.v1`. Exit `0` clean, `1` when a check failed, `2` when one could not measure or the pack is unknown (`no loaded pack "jurisdiction/nope"`). No shipped pack declares `checks[]` yet, so `packs check jurisdiction/it` prints `[]` and exits `0`.

## Task coverage

Coverage is measured per real task, not per asset. See [How task coverage is measured](/en/concepts/task-coverage/).

## Stable and incubating

Every plugin manifest declares its status (ROADMAP §2.5):

```json
"metadata": { "emberdoor": { "status": "stable" } }
```

`scripts/validate-assets.mjs` fails when:

- a plugin has no `metadata.emberdoor.status`, or a value other than `stable` or `incubating`;
- an incubating plugin's marketplace description does not start with `[incubating]`;
- an incubating plugin does not keep `defaultEnabled: false`;
- a stable plugin's description starts with `[incubating]`.

Every plugin but `emberdoor-delivery` and `emberdoor-workflow` is `stable`, as §2.5 decides; those two are `incubating`. Before `1.0.0`, "stable" means
*inside the freeze scope*, not *proven*. Every plugin the roadmap adds starts `incubating`.
