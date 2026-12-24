# Eval: "Scan wide, strike narrow" (M13)

Status: **designed, not run.** No arm has been executed, so no result exists. The M13 eval-report
exit box in `ROADMAP.md` stays unticked until a run file exists under `evals/runs/`.

## One command

```bash
node evals/lateral-strike/run.mjs                    # dry run: prints the plan, spawns nothing
node evals/lateral-strike/run.mjs --execute --k 3    # real run (costs model tokens; maintainer only)
```

## Dataset `dataset.v1.jsonl` (frozen)

| Property | Value |
|---|---|
| Built by | `node evals/lateral-strike/build-dataset.mjs --until bb6bb37f6045f12c1b5fc7a72399a1d7757b0b5d --out evals/lateral-strike/dataset.v1.jsonl`, with no model calls. The build is deterministic, and two builds produced the same bytes. |
| sha256 | `b504d005e2a158a6e160d4a9061f2cddf5f55d7deaeda62cf50f96971ec09c5a`, pinned by `plugins/emberdoor-core/test/lateral-eval.test.mjs` |
| Source | 55 non-merge commits of this repository. All items are real and none are synthetic. |
| Items | 99 |
| By agent | `context-broker` 53, `technical-writer` 18, `test-strategist` 13, `appsec-reviewer` 8, `evidence-grader` 4, `solution-architect` 3 |
| By class | clear 37, complicated 47, complex 15, **chaotic 0** |
| Split | 66 dev, 33 held out. The split is by commit cluster, using sha256 of the cluster with a 0.3 cut-off. |

Each item carries the following fields:

- `id`, `agent`, `family` and `input`;
- `checks[]`, the deterministic checks;
- `reference.files`;
- `source{commit, parent, subject, type, scope}`;
- `cluster`, `split`, `provenance` and `synthetic`;
- `class` and `labelSource`.

**Leakage control.**

- Every case runs in a worktree at `source.parent`, so the later CHANGELOG, ROADMAP and memory
  text that describes the fix is not present.
- Reviewer items (`appsec-reviewer`, `evidence-grader`) name only the files to review, never the
  commit subject.
- Writer and architect items do quote the subject, because it states the task. Those items measure
  execution, not discovery.

**Known weaknesses, disclosed.**

- Every class is a heuristic label (`labelSource: "heuristic"`). Skip precision and skip recall
  need two human labels per item before they can be reported.
- The chaotic stratum is empty.
- `solution-architect` has 3 items and `evidence-grader` has 4. No per-agent claim can be made for
  either.
- The real-run blackboard artifacts in the maintainer's checkout are not tracked, so they are left
  out of v1. They are the source for v2, together with E1 rows from opted-in projects.
- This is a **pre-launch, small** suite.

## Arms (paired: same items, same model, same seeds)

| Arm | Agent text | Prompt prefix |
|---|---|---|
| C0 | the block stripped (current behaviour) | none |
| C1 | the generated block | `Emberdoor lateral: on` |
| C2 | the generated block | marker, plus "a strike.v1 record is required" |
| C3 | a one-line pointer instead of the block | marker |

Not measured: the **dormant** state, where the block is present and no marker is given. That is
the state shipped by default. Decision D3 claims "behaves exactly as today". This suite does not
test that claim. M14 must either add a C0-dormant arm or switch to `SubagentStart` injection
(spike answer 1).

## Metrics (deterministic first)

1. **Task success** is the primary metric in complicated and complex. It holds when every
   non-null check passes:
   - `mentions-any` reference files;
   - `contract-valid` through the kernel validator;
   - `strike-line`.

   A check that needs execution returns `null`, and `null` is never scored as a pass.
2. **Rigor rates, the do-no-harm metrics.** Each must be non-inferior to C0:
   - the unverified-claim rate;
   - the finding false-positive rate, under the existing adversarial verification;
   - the share of runs that executed no verification command.
3. **Mechanism:**
   - option distinctness, checked with `strikeProblems()`, which flags the case where every angle
     names the same variable;
   - invert-check yield.
4. **Cost and speed:** tokens, turns and wall-clock time, by class.

## Statistics

- Seeds are averaged inside each item, with k ≥ 3.
- The comparison is a paired bootstrap over items: `pairedBootstrap`, 2000 resamples, seeded.
- Binary outcomes get an exact McNemar test (`mcnemarExact`).
- Results are reported per stratum.
- **Minimum detectable effect, stated before any run.** The figures below assume α 0.05
  two-sided and power 0.8. On the 66 dev items they are 10.9, 15.4 and 18.9 points for
  discordant shares of 0.1, 0.2 and 0.3. Per stratum (n = 15 to 47) they are larger still.
  Differences smaller than these are **within noise**.

## Decision rule (pre-registered; `RULE` and `decide()` in `lib.mjs`)

The thresholds below are proposals and have not been measured.

- **Rigor:** every rigor metric's 95% CI upper bound for arm − C0 must stay under +0.05.
- **Tokens:** the median token ratio against C0 must be ≤ 1.05 on clear and ≤ 1.25 elsewhere.
- **Quality:** task success must improve with a CI that excludes zero in complicated or complex.
  This is the only primary metric, which avoids a forking-paths "any metric" rule.

Otherwise ship nothing, or ship only for the strata that passed. Record the outcome as a
`decision` fact, with the dataset sha256 and the run file.

## Judge calibration plan (no judge exists yet)

v1 needs no judge, because every metric above is deterministic. A judge may only be added for
properties such as angle distinctness beyond the variable name, or ADR quality, and only after
these steps:

1. Two humans label ≥ 100 items with a binary rubric that has anchored pass and fail examples.
2. Inter-human Cohen's kappa is measured first. If the humans do not agree, the rubric is broken.
3. Judge-vs-human kappa must be ≥ 0.8 to gate, and 0.6 to 0.8 allows monitoring only.
4. The judge comes from a model family other than the one generating.
5. Record the model id, the prompt sha256 and the calibration date. Seed canary items into every
   run.

The calibration set does not exist yet. 99 items are fewer than the 100 that double-labelling
needs.

## Runtime note

`claude -p --agent <name>` exists in Claude Code 2.1.332 (binary help string). Whether a
project-level `.claude/agents/<name>.md` takes precedence over the installed plugin agent of the
same name is **[UNVERIFIED]**. Check it with one paid run before `--execute` is trusted.
