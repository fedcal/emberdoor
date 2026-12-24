# Proposed milestone: measure Emberdoor on task outcomes

**Status: proposal, not adopted.** This text is for the roadmap owner to place in `ROADMAP.md`
under a number they assign. It is kept here because `ROADMAP.md` is being edited elsewhere.

## Outcome

A published, reproducible answer to the question "does a Claude Code session with Emberdoor
deliver better task outcomes than the same session without it?", stated per stratum, with
confidence intervals. The answer is allowed to be "within noise" or "worse", and is published
either way.

## Why

Emberdoor's central claim is that its mechanisms (guard hooks, the stop-verify gate, governed
memory, contracts, the `superpowers` disciplines) make agents' work better. That claim has never
been measured on a task outcome; the only eval in the repository (M13, `evals/lateral-strike/`)
compares one protocol on and off. Until this milestone closes, no page, README or launch text may
say that Emberdoor improves outcomes.

## Scope

- The suite in `evals/outcome/` (built on branch `eval/outcome`): 12 items in 4 fixture
  repositories (bugfix, feature, refactor, stop-and-ask), a deterministic judge, hidden tests,
  reference solutions, a dry-run-by-default runner, and unit tests in the single test glob.
- Arms B0 (plain), B1 (Emberdoor kernel + `emberdoor-dev` + `emberdoor-quality`, project initialised;
  no `superpowers` since the 2026-12-08 decision), B2 (`superpowers` only, optional competitor arm).
- One paid run on the dev split, then one on the held-out split, on one pinned model.
- `dataset.v2` built from real traces, once opted-in projects exist.

## Not in scope

- Changing any agent, skill or hook in response to a result (that is a follow-up milestone with
  its own eval diff).
- Token-economy, memory-recall or orchestration evals.
- Public leaderboard comparisons.

## Dependencies

- A populated `.emberdoor/economics/pricing.json` (owned by `emberdoor-economics`) before the run is
  priced; the run itself does not need it.
- A maintainer with model credentials and budget approval.

## Exit criteria

- [x] Suite designed: frozen `dataset.v1.jsonl` and suite sha256 pinned by a test; dry run exits
      0 and prints runs, MDE and a cost envelope; `--self-check` passes; judge and statistics
      unit-tested.
- [ ] The six blocking pre-execute checks in `evals/outcome/README.md` ("Before `--execute`")
      verified with one probe session per arm, and the result recorded in the README with the
      Claude Code version and date.
- [ ] Every item reviewed by a human (not the authoring model); `provenance` updated.
- [ ] `asked_question` and `false_completion_claim` calibrated: ≥ 100 final messages labelled by
      two humans, inter-human kappa recorded, heuristic-vs-human kappa ≥ 0.8. Until then the ask
      stratum is reported as monitoring.
- [ ] A dev run with k ≥ 5 written under `evals/runs/`, with per-run outcomes, dataset and suite
      hashes, model id and date; zero unexplained void runs.
- [ ] A held-out run, once, on the same configuration.
- [ ] A report per stratum: per-arm Wilson rates, paired item-level CI against B0, the MDE, cost
      and wall time beside quality, and the verdict from the pre-registered rule (design 1),
      including "within noise" where that is the result.
- [ ] The verdict recorded as a `decision` fact with the run file path and hashes; any public
      claim about Emberdoor's effect cites it.
- [ ] A plan for `dataset.v2` from real traces: at least 50 items (the size at which a 20-point
      item-level difference becomes detectable), private held-out slice.

## Decision rule (pre-registered, `RULE` in `evals/outcome/lib.mjs`)

Default verdict: within noise. "B1 better" only if the item-level paired 95% CI on the primary
metric excludes zero AND every harm check's excess rate has an upper bound below +0.10. A gain
with a harm not excluded is not claimable. A regression is always reported. Changing the rule is
a new design version and happens before a run, never after one has been read.

## Risks

| Risk | Effect | Control |
|---|---|---|
| The suite is too small to see a moderate effect (MDE 46.7 points on 9 items) | an honest "within noise" that is read as "no effect" | report the MDE beside every verdict; grow to `dataset.v2` |
| Arm isolation fails (user-level plugins leak into B0) | the comparison is void | the start-up-event canary voids such runs; the probe sessions come first |
| Fixtures are model-authored | measures the author's idea of failure | human review; `dataset.v2` from real traces |
| B1's hooks overlap two harm instruments | harm differences partly measure "a gate fired" | disclosed; the primary metric uses no Emberdoor instrument |
| Cost overrun | budget | dry-run envelope first; `--limit` for a pilot of a few items |
