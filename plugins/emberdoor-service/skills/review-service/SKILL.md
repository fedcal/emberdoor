---
name: review-service
description: Look back at a running service. Three uses, a service-level report from a saved tracker export with the number of cases behind each figure, a look at your own pages after a change when you turned it on, and a problem record that ties repeated incidents to one permanent fix. Use for a monthly service review, after a deployment, or when the same thing broke twice. It deploys and repairs nothing.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: service
  emberdoor.io: "tracker-item.v1 export, incident rows, addresses to look at -> report, live check, problems register, exit codes"
license: Apache-2.0
---

# Review a running service

Every limit is the user's choice. Ask for one that is missing and never suggest that a common value is a rule.

## The report

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/service-level-report.mjs" --file <items.json>
```

The file holds `tracker-item.v1` items saved from the tracker. Repeat each figure with its number of cases, and what was left out. Three cases
are three cases: draw no trend from them. `no-occurrence` is never "100 %". The times are minutes
inside `service.hours` (`"always"`, or an object with `timeZone`, `days`, `from`, `to` and `closedOn`). Public holidays count unless they are in
`closedOn`. An objective of `service.review.objectives` is reported as met or missed with its measured value; an SLO document of the register
`services` is named as not measured, because a tracker does not show it.

## After a change

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/live-verify.mjs" --service <id>
```

It sends requests, so it works only when the user wrote `service.liveVerify.enabled` and their own hosts in `service.targets.production`. Never write
these two keys yourself. An address goes in the register `live-probes`, with no password or key in it. When it answers 1, tell the user, who decides whether
to go back, and name each address that was not measured. When it answers 2, the service was not seen.

## The same thing broke twice

Write each incident in `service-incidents`, with the same words for the same cause, and one row of `problems` for a cause that came back: what
happens, what to do meanwhile, the task of the permanent fix, who answers for it and when somebody looks again.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/problem-check.mjs"
```

`fix-did-not-hold` means that the cause came back after the fix: open the problem again and look for another cause.

Exit 0 means nothing to correct, 1 findings, 2 no finding and something not measured. Beside findings, name what was not measured. Never report a 2 as clean.
