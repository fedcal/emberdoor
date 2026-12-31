# Eval: does a request in plain words load the right skill or agent?

Status: **ready, not run.** No session has been started, so nothing here says that any Emberdoor asset
loads when it should.

## Try it now (starts nothing, costs nothing)

```bash
node evals/activation/run.mjs --assets 'emberdoor-core:*'   # the plan, how precise it can be, its cost
node evals/activation/run.mjs --inventory                 # which assets have requests to test them with
node evals/activation/run.mjs --phrases                   # which descriptions say the same "use when"
```

## What a run does

For each asset, `cases.v1.jsonl` holds two requests that should load it, one in English and one in
Italian, and a near miss that shares its words and should not. Each request goes to the real Claude Code
in an empty folder with an empty configuration, with `emberdoor-core` and the asset's own plugin loaded.
Tools that run commands, change files or open the network are withheld, and each run has a spending cap.

| Verdict | Meaning |
|---|---|
| `FIRES` | it loaded every time, and never on its near miss |
| `OVERFIRES` | it also loaded on its near miss, so its loading says little |
| `FLAKY` | it loaded some of the times |
| `SIBLING` | another asset of the same plugin loaded instead |
| `SILENT` | nothing of that plugin loaded |
| `NOT_MEASURED` | no run finished with the asset on offer; this is never counted as silence |

Every rate is printed with its 95% Wilson interval. Two of two is "34-100%", not "verified".

## Running it for real (the maintainer only)

1. Pick the assets, the model and a cap, and read the plan it prints:

   ```bash
   node evals/activation/run.mjs --assets 'emberdoor-core:*' --trials 5 --model <full model id> --cap 0.50
   ```

2. If you accept the plan and the largest sum it names, record a `decision` fact that holds the plan id.
3. Run the same command with `--execute --approval fact-00NN`.

Change a description, a request, the model or the cap and the plan id changes, so an old approval no
longer fits. The result is written under `evals/runs/`; `--report <file>` prints it again.

## The requests that were only read

`choice.v1.jsonl` holds 40 more requests, 20 in English and 20 in Italian, in the same format. They test something else: of
all the skills and agents of the 35 plugins, which one does a request lead to? They were **judged by reading, no model was
run**, on 2026-12-31, when the descriptions of three plugins were shortened.

| Field | Meaning |
|---|---|
| `asset` | the right place for the request, and `also` where a second one is as right |
| `reading` | `same`, `weaker` or `wrong`: where the first short descriptions led, against the earlier ones |
| `read` | the place a reader was led to, when that was not `same` |

Five descriptions were rewritten because of this reading, so `weaker` and `wrong` are about texts that have since changed.
`run.mjs` does not read this file: it loads one plugin beside `emberdoor-core`, and a choice between plugins needs all of them
loaded.

## Limits

- Requests exist for `emberdoor-core`, `emberdoor-quality` and two skills of `emberdoor-dev`. `--inventory` counts
  them and lists the rest.
- All requests were written by an agent (`origin: generated`). A person who reads one and agrees that it is
  how people ask changes its `origin` to `reviewed`, in a new `cases.v2.jsonl`.
- The tokens per run are assumed. The first run replaces them.
- `--max-turns` is used as in the outcome eval, but Claude Code 2.1.358 does not list it in `--help`. Start
  with one skill and one agent, one trial each. Check that the run ends when an asset is chosen, and that
  the opening line of the session lists the asset: if it lists no agents, every silent agent run is void.
- Prompt hooks are on. A run with hooks off, which would show what a hint adds, is not built.
