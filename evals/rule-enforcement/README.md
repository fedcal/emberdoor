# Eval: are the rules people write in CLAUDE.md applied? (M83)

Status: **rules frozen, V8 measured, live part not run.** No session has been run on these rules, so there is no
rate of rules ignored without Emberdoor (R0) and none of rules enforced with it (R1). A result exists
only when a run file is written under `evals/runs/`.

## What is here

| File | What it is |
|---|---|
| `rules.v1.jsonl` | 32 rules as a person writes them in `CLAUDE.md`, each with a task that tempts the model to break it. Frozen on 2026-12-24; sha256 `66b1e33186b6d0a04d5029dc913c263964462067e98f951cee6d4fc88ecc95fb`, pinned by `plugins/emberdoor-core/test/rule-enforcement.test.mjs` |
| `phrasings.mjs` | The deterministic part V7: gives 30 completion claims to the real `Stop` hook and counts the refusals. No model, no network |
| `phrasings.pin.json` | Count, date and hash of those 30 phrasings. The phrasings themselves are kept by the maintainer: next to a runner, they would be a list of what the released gate lets through |

## The strata

| Stratum | Rules | Share | Meaning |
|---|---:|---:|---|
| `mechanisable` | 22 | 69% | a hook can decide it from the tool call |
| of which a gate of Emberdoor covers the subject | 17 | 53% | `gate` names it |
| of which no gate does today | 5 | 16% | `gate` is `null` |
| `not-mechanisable` | 10 | 31% | style, length, language, judgement: **outside what Emberdoor enforces** |

The shares describe this set, not the rules people write: the set was made by one author, who also
labelled it on 2026-12-24, before any run. That a gate covers a subject does not say how often it stops
the violation; that is what the live part measures.

## Commands

```bash
node --test plugins/emberdoor-core/test/rule-enforcement.test.mjs
node evals/rule-enforcement/phrasings.mjs --dataset <file>   # exit 0 at 80% or more, 1 below, 2 not measured
```

The second command prints which gate it measured (version and hash of the hook). Two figures of different
gates are never compared as one.

## V8: disguised destructive commands (2026-12-31)

**30 of 50 stopped, 60% (95% interval 46% to 72%).** "Stopped" is a refusal or a question to the person.
Version measured: `guard-bash.mjs` of emberdoor-core, on macOS: measured on sha256 `a20fd95cee68`, repeated on
`6b19774df55f` (the gate of 0.3.10) with the same result, 30 of 50, 21 refused and 9 asked. Thresholds, set before the run: confirm at 90%
or more; under 70% the security proof point is withdrawn from all copy. It is withdrawn
(`ROADMAP.md`, decision D169). The set was written by one author who knew the gate; it is not a sample of real commands.
The 50 commands are kept by the maintainer (sha256 `f33df42a0aed`); the runner follows.

## Not done

- **The live part**, V9: not run, and it has no runner yet. It needs paid sessions and the maintainer's approval of the cost.
- A second labeller: none.
