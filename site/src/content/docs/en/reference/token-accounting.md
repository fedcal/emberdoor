---
title: Token accounting and budgets
description: "How Emberdoor records measured token usage, labels each figure estimated or measured, reports the cache-read ratio and warns when a wave exceeds budget."
sidebar:
  order: 10
last_reviewed: "2026-12-08"
---

Emberdoor used to print one kind of number: an estimate at about four characters per token. Since M69
every figure is labelled `[estimated]` or `[measured]`, and `emberdoor usage ingest` is how a measured
number gets in. Money is not computed here: it stays in `emberdoor-economics` and `pricing.json`.

## What counts as measured, and from where

| Source | Status on 2026-11-30 | Gives you |
|---|---|---|
| OpenTelemetry metrics `claude_code.token.usage`, written to a file | Documented by Claude Code (monitoring-usage page, read 2026-11-30) and read out of the 2.1.332 binary | input, output, `cacheRead`, `cacheCreation`, per model, agent, skill and plugin |
| Session transcripts under `~/.claude/projects` | **Observed, not documented.** Checked on one machine on 2026-11-30: assistant lines carry `message.usage` with `input_tokens`, `output_tokens`, `cache_read_input_tokens` and `cache_creation_input_tokens`, and one reply spans several lines that repeat the same usage | per session and model, no agent name |
| `/cost` and `/usage` | Interactive only | not machine-readable here |

The transcript shape can change in any release. Prefer the OpenTelemetry source; use transcripts as a
fallback. When both cover a session, Emberdoor counts the OpenTelemetry rows and ignores that
session's transcript rows, so nothing is counted twice.

## Collecting OpenTelemetry metrics to a file

Emberdoor reads files only and has no network listener. You need a collector that writes OTLP/JSON to
disk. The Claude Code variables below are documented; the collector `file` exporter is described in
the OpenTelemetry Collector documentation. **This repository's tests run on fixtures of the OTLP/JSON
shape, not on an export from a live collector**, so check your first export before relying on it.

```bash
export CLAUDE_CODE_ENABLE_TELEMETRY=1
export OTEL_METRICS_EXPORTER=otlp
export OTEL_EXPORTER_OTLP_PROTOCOL=http/json
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
# Counters must arrive as deltas. Cumulative output would be summed again at every interval.
export OTEL_EXPORTER_OTLP_METRICS_TEMPORALITY_PREFERENCE=delta
```

```yaml
# collector.yaml: receive OTLP over HTTP, write one JSON request per line
receivers:
  otlp:
    protocols:
      http: {}
exporters:
  file:
    path: ./otel-metrics.jsonl
service:
  pipelines:
    metrics:
      receivers: [otlp]
      exporters: [file]
```

The console exporter prints a language-specific dump, not OTLP/JSON, and is not parsed.

Names redacted before Claude Code 2.1.273 produce no agent, skill or plugin attribution, and
`plugin_model_*` requests are counted only from 2.1.324, so totals step up at that release.

## Ingesting

```bash
emberdoor usage ingest otel-metrics.jsonl --wave audit-2026-12
emberdoor usage ingest ~/.claude/projects/<project>/<session>.jsonl
emberdoor tokens
```

The format is detected from the content. `--wave` and `--workflow` label the rows so a budget can
find them. Ingesting the same content twice writes nothing the second time.

Ingesting `<session>.jsonl` also reads `<session>/subagents/*.jsonl` beside it. Each row is attributed to
the agent the transcript names (`main` for the session itself, `subagent` when a subagent line names none),
so the `byAgent` block of `emberdoor tokens` adds up to the session. `emberdoor tokens --wave <id>` prints
the total and the agents of the rows ingested with that `--wave` label, and exits 2 when there are none.
To measure the subagents of one wave only, ingest their transcript files with its label.

**Counts, never content.** Each row is a `usage` event in `.emberdoor/metrics/events.jsonl` built from
an allowlist: `session`, `agent`, `skill`, `plugin`, `model`, `source`, `wave`, `workflow`, `input`,
`output`, `cacheRead`, `cacheCreation` and `batch`. Name fields must look like identifiers, so a
sentence in a name field is dropped. The readers never open message text, tool input or tool output.
A test plants prompt text in both fixtures and fails if any of it reaches the file.

### Captured run

The fixture is a synthetic transcript with two assistant replies; its counts are invented, the output is real. `site/scripts/gen-token-accounting.mjs` regenerates it. Ingesting the same file twice prints `Already ingested (same content): ...` and writes nothing. Without a file argument the command prints its usage line and exits `1`.

<!-- gen:ingest -->
```text
$ emberdoor usage ingest session.jsonl --wave audit-2026-12
Recorded 1 usage event(s) from the transcript source. Counts only; no prompt or tool content is read.  [exit 0]

$ emberdoor usage ingest session.jsonl --wave audit-2026-12
Already ingested (no new counts): transcript source, nothing written.  [exit 0]

$ emberdoor usage ingest
usage: emberdoor usage ingest <otlp-metrics.jsonl | transcript.jsonl> [--wave <name>] [--workflow <name>]
       emberdoor usage ingest --rebuild <file>...  [exit 1]
```
<!-- /gen:ingest -->

Each `[measured]` row of `emberdoor tokens` has the form `<group> <name>  in N  out N  cache-read N  cache-write N  cache-read ratio R [measured]`, with one row per session, agent, model, plugin, skill, wave and workflow that appears in the ingested events:

<!-- gen:measured -->
```text
$ emberdoor tokens   (measured section only)
Measured usage (from OpenTelemetry metrics or transcripts you ingested)
  total                          in 1600  out 450  cache-read 17000  cache-write 500  cache-read ratio 0.89 [measured]
  byAgent
  session s1                     in 1600  out 450  cache-read 17000  cache-write 500  cache-read ratio 0.89 [measured]
  agent main                     in 1600  out 450  cache-read 17000  cache-write 500  cache-read ratio 0.89 [measured]
  model claude-sonnet-4-6        in 1600  out 450  cache-read 17000  cache-write 500  cache-read ratio 0.89 [measured]
  wave audit-2026-12             in 1600  out 450  cache-read 17000  cache-write 500  cache-read ratio 0.89 [measured]
  Cost: run the ai-spend-report aggregate script; with no pricing.json it prints <<UNPRICED>>.
```
<!-- /gen:measured -->

A transcript is counted reply by reply, by the message id it carries, so a file ingested again adds only
what is new, however it changed. The ids are kept as hashes in `.emberdoor/metrics/replies.jsonl`. When an
earlier version recorded the session and the file is not an addition to what it read, nothing is counted and the
command says why (exit 2). A metrics export is compared by its beginning only: ingest it as it grows, not rewritten.

Totals recorded before 0.4.1 may be too high. To count again from the start, give every transcript or export
of the sessions recorded:

```bash
emberdoor usage ingest --rebuild <file>...
```

It moves the earlier records into a dated folder, deletes nothing, keeps the gate events in place, and refuses,
changing nothing, when a recorded session or subagent file is not among them. When a recorded reading is held by
none of the files, for instance one rewritten since, add `--accept-loss` to count only what is there. Wave and
workflow names are not carried over: they stay in that folder. While it runs, a second one is refused; after a
killed run `emberdoor tokens` says the totals are incomplete until you run it again.

## Labels and the cache-read ratio

`emberdoor tokens` and the MCP `token_report` mark every figure `estimated` or `measured`
(`"basis": "estimated"` in `token_report`). With nothing ingested, all figures are estimates and the
output says so.

The cache-read ratio is cache-read tokens divided by all input tokens (`input + cacheRead +
cacheCreation`). When a source exposes no cache counts it prints `could-not-measure`, never `0`.

## Cost

```bash
node plugins/emberdoor-economics/skills/ai-spend-report/scripts/aggregate-events.mjs
```

The report adds a measured-usage table: usage times the matching `pricing.json` entry. A model with
no price, or a zero placeholder, shows `<<UNPRICED>>`, never zero. A `pricing.json` whose `asOf` is
older than 90 days is flagged as stale. Cache-write and cache-read use `cacheWritePerMTok` and
`cacheReadPerMTok`; if either is missing and tokens of that kind exist, the model is unpriced.

## Token budgets

```json
{ "tokenBudgets": { "audit-2026-12": { "tokens": 2000000, "scope": "wave" } } }
```

`scope` is `wave` (default) or `workflow`. At `SessionEnd`, Emberdoor compares the measured total of
rows labelled with that name; with none, it estimates from the artifacts under
`.emberdoor/blackboard/<name>/`. Over budget, it prints one line to stderr and records
`budgetWarnings` on the existing `session_end` event, stating `measured` or `estimated`. No third
event kind exists.

**Budgets only warn.** No hook is verified to stop a running wave or workflow in interactive and
headless mode. `"mode": "stop"` is therefore rejected by configuration validation with a message
(`emberdoor doctor` shows it) and the entry is not applied. It is never accepted and then ignored.

## Model switches

`PostModelSwitch` writes one `model_switch` event with `session`, `from`, `to` and the switch source
when Claude Code reports one of `command`, `picker`, `sdk`, `auto` or `resume`. Whether a switch
invalidates the prompt cache is not established, so Emberdoor prints no cache warning.
