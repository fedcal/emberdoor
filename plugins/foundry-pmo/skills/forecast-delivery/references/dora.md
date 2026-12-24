# DORA's five metrics — source and misuses

Source: DORA, [software delivery performance metrics](https://dora.dev/guides/dora-metrics/), last
updated 2026-01-05, accessed 2026-12-24. The guide groups five metrics into throughput (how many
changes move through) and instability (how well deployments go). The fifth, deployment rework rate,
was added in 2024 ([history](https://dora.dev/insights/dora-metrics-history/), accessed 2026-12-24).

## The five

| Metric | Group | DORA's definition |
|---|---|---|
| Change lead time | throughput | time for a change to go from committed to version control to deployed in production |
| Deployment frequency | throughput | number of deployments over a period, or the time between deployments |
| Failed deployment recovery time | throughput | time to recover from a deployment that fails and requires immediate intervention |
| Change fail rate | instability | ratio of deployments that require immediate intervention following a deployment |
| Deployment rework rate | instability | ratio of deployments that are unplanned but happen as a result of an incident in production |

## Rules

**Report all five or state which are missing.** Reporting only deployment frequency and lead time
rewards shipping breakage — the two instability metrics exist to make that impossible to hide.

**Never estimate a metric.** If the data does not exist, mark it `unmeasured` and name what would
have to be instrumented. An estimated DORA number is worse than an absent one, because it enters
a comparison table and stays there.

**Change lead time is not lead time for work.** DORA's version starts when the change is committed,
not at the request. It measures the delivery pipeline, not the queue in front of it. Reporting the
board's lead time as a DORA metric is a category error that makes pipelines look far worse than they
are.

## Where the data actually comes from

| Key | Practical source |
|---|---|
| Deployment frequency | CD pipeline run history, GitHub deployment API, release tags |
| Change lead time | commit timestamp joined to the deployment carrying it |
| Recovery time | incident tracker with honest start and resolve timestamps |
| Change fail rate | needs a convention: an incident, rollback or hotfix linked to a deployment id |
| Deployment rework rate | needs a convention: a deployment marked as unplanned, linked to the incident that caused it |

The last three require the team to have decided, in advance, how a failure is recorded.
Without that convention the change fail rate and rework rate are unmeasurable, and a team reporting
0% almost always has no convention rather than no failures.

## Misuses

- **Comparing organisations.** The performance bands in the reports describe a survey population,
  not a target for a specific team. Use them to see direction, not to grade.
- **Setting a deployment frequency target.** Frequency is an outcome of batch size and pipeline
  confidence. Targeting it directly produces trivial deploys that raise the number and change
  nothing.
- **Attributing to individuals.** All five describe a delivery system.
- **Treating change fail rate as a quality score.** It measures deployment-time failures, not
  defects the users find later.

## Relationship to the flow metrics

Flow metrics measure the board — the work as tracked. DORA measures the pipeline — the change as
shipped. A team can have excellent cycle time and dreadful change lead time, which localises
the problem precisely: work finishes fast and then waits to be released.

Reporting them together is what makes that visible. Reporting either alone hides one half of the
system.
