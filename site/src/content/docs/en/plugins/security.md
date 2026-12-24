---
title: foundry-security
description: "Defensive security operations: every alert ends in one disposition and every escalation is complete."
sidebar:
  order: 11
last_reviewed: "2026-12-24"
---

`foundry-security` is `incubating` and off by default. Its first part is the alert queue. It contains no offensive
tool and no offensive skill.

```text
/plugin install foundry-security@foundry
/plugin enable foundry-security@foundry
```

## Triage your alerts

Run `/foundry-security:triage-alerts` with the alerts you saved or pasted. Each alert ends as `true-positive`,
`benign-true-positive`, `false-positive`, `duplicate` or `escalated`, with one line saying what was looked at.

First choose how many hours an alert may stay open and write it under `security.alertQueue.maxOpenAgeHours` in your
project configuration. There is no default. Then:

```bash
foundry register check alert-queue
```

| Finding | Meaning |
|---|---|
| `open-too-long` | no disposition within your limit |
| `disposed-without-evidence` | closed with nothing that says why |
| `rule-needs-tuning` | the same rule was a false positive three times with no change recorded |
| `escalation-incomplete` | missing who has it, what is affected, what was collected or what was not done |
| `escalation-unanswered` | escalated more than 24 hours ago, with no incident record and not closed |

The check exits 0 when clean, 1 with findings and 2 when it cannot measure.

## Never

It never claims that a system is secure, monitored or free of compromise. A clean check does not say a disposition
is correct or that every alert reached the queue.

Not there yet: the security programme plan, the cloud posture check, hunt and tabletop records, the purple loop and
the cryptographic inventory.
