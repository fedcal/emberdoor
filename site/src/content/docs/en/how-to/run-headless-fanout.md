---
title: Run a headless fan-out
description: Run one separate Claude Code process per item of a work list with plugins/foundry-core/scripts/fanout.mjs, and read the results file and exit code.
last_reviewed: "2026-12-24"
---

Use this when a list of items is too large for one session's context, or when CI must run the same prompt over many files. Each item gets its own `claude -p` process, its own context and a tool allowlist. Results go to a JSON file, never back into a parent conversation.

## Prerequisites

- Node.js and an authenticated `claude` CLI on `PATH`. Without it each item fails with ``the `claude` CLI was not found on PATH``.
- A JSON file holding a non-empty array of strings or objects (or the array on stdin with `--items -`).

## Steps

1. Create the list.

   ```bash
   echo '["src/a.js","src/b.js"]' > files.json
   ```

2. Check the commands without running them. `--dry-run` prints each `claude` call to stderr and still writes the results file.

   ```bash test=true
   node plugins/foundry-core/scripts/fanout.mjs --items files.json \
     --prompt "Audit {{item}} for missing auth checks" --concurrency 2 --dry-run
   ```

   Real output, run on a clean directory:

   ```text
   fanout: 2 items, concurrency 2, tools "Read,Grep,Glob"
   [dry-run] claude -p "Audit src/a.js for missing auth checks" --output-format json --allowedTools Read,Grep,Glob
   [dry-run] claude -p "Audit src/b.js for missing auth checks" --output-format json --allowedTools Read,Grep,Glob
   fanout: wrote fanout-results.json — 2 succeeded, 0 failed
   ```

3. Run it for real: drop `--dry-run`. Each process runs with `--output-format json` and the allowlist you gave.

4. Read `fanout-results.json` and check the exit code.

## Options

| Flag | Default | Meaning |
|---|---|---|
| `--items <file\|->` | required | JSON array of strings or objects; `-` reads stdin |
| `--prompt "<template>"` | required | `{{item}}` becomes the string, or the JSON of an object; `{{index}}` becomes the zero-based position |
| `--concurrency <n>` | `4` | Parallel processes. A value that is not a positive integer prints a warning and uses 4 |
| `--allowed-tools "<list>"` | `Read,Grep,Glob` | Passed to `claude --allowedTools` |
| `--mcp-config <file>` | none | Passed to `claude --mcp-config` |
| `--model <model>` | none | Passed to `claude --model` |
| `--out <file>` | `fanout-results.json` | Where to write the results |
| `--dry-run` | off | Print the commands, run nothing |
| `--help` | | Print usage and exit 0. Missing `--prompt` or `--items` prints usage and exits 1 |

## Results file and exit code

The file is `{ "items": <n>, "failures": <n>, "results": [...] }`. Each result is, in input order:

- success: `{ "item": <label>, "ok": true, "result": ... }`, where `result` is the `result` field of the CLI's JSON, or the whole payload when it has none, or `{ "raw": <text> }` when stdout is not JSON;
- failure: `{ "item": <label>, "ok": false, "error": <first 2000 characters of stderr, or "exit <code>"> }`.

The label of an object item is its `id`, else its `name`, else `item-<index>`.

The script exits 1 if any item failed, otherwise 0. A dry run exits 0 and writes `{ "item", "dryRun": true }` entries.

## Limits

- Items are independent. There is no retry, no timeout and no shared state between processes.
- Foundry's gates run inside each child process the same way they do in a session, but there is nobody to answer an `ask`: in `claude -p` the connector gate's confirmation becomes a denial (measured on Claude Code 2.1.337, `default` and `dontAsk` permission modes; see [connector](/foundry/en/reference/gates/connector/)).
- Keep the allowlist minimal. The default is read-only; add `Write` or `Bash` only for items you trust.
