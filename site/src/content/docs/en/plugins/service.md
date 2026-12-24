---
title: foundry-service
description: "Service management: what each running service promises, and a readiness review before it is declared in service."
sidebar:
  order: 12
last_reviewed: "2026-12-24"
---

`foundry-service` is `incubating` and off by default. It needs the `landscape` register of `foundry-dev`, which it
installs as a dependency.

```text
/plugin install foundry-service@foundry
/plugin enable foundry-service@foundry
```

## Take a system into operation

Run `/foundry-service:transition-to-run`. It keeps two registers.

| Register | One row is |
|---|---|
| `services` | a service: its system, owner, hours, objectives, support path, restore runbook, dependencies |
| `readiness` | one of seven things a service needs: objectives, alert route, tested restore, rehearsed rollback, runbook, reachable owner, known errors |

```bash
foundry register check services
foundry register check readiness
```

A system marked `run` in the landscape with no service entry is a finding. In the readiness review a line is either
`evidence-present`, with a file or a command output, or a `gap`. A gap is a finding until a person accepts it with a
reason and an end date. A service declared `in-service` with no review is a finding too.

The checks exit 0 when clean, 1 with findings and 2 when they cannot measure.

## Never

It never states an availability figure it did not compute from your own records, and it operates nothing while you
are away. A clean check does not say the evidence is good enough.

Not there yet: the service-level report, the change record gate, live verification and the problem record.
