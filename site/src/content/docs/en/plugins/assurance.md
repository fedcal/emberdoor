---
title: foundry-assurance
description: "Prepares work for an examination: the documents an examiner asked for, the control tests and the audit plan. It gives no opinion."
sidebar:
  order: 15
last_reviewed: "2026-12-24"
---

`foundry-assurance` is **incubating** and off by default. Use it when somebody is going to examine your
work, or when you want to examine it yourself first. It keeps three lists and checks them.

:::caution[It gives no assurance]
It never issues an audit opinion, a certificate or a conclusion, and it never chooses a sample. Those
belong to the auditor or the person who answers for the test.
:::

Each list is a file in your project, `.foundry/registers/<name>.json`, or a `.csv` from a spreadsheet.
Every check ends the same way: **0** every rule holds, **1** there is something to look at, **2** it could
not be measured. A 2 is never a pass.

The name on your PATH is `foundry.mjs`. [How to run the command](/foundry/en/start/installation/#running-the-foundry-command)
shows the path and the alias.

## The documents an examiner asked for

Skill `/foundry-assurance:prepare-audit-file`, list `audit-requests`.

```bash
foundry register check audit-requests
```

One row for each item of the request list. The check names an item that has no file, an item set aside
without a reason and a name, a day that has passed, and a document that changed after you recorded it (when
the row holds its fingerprint).

```text
.foundry/registers/audit-requests.json:16  pbc-07  file  ready-without-file: is empty. Ready means the file is here.
```

## Did a control really run?

Skill `/foundry-assurance:test-controls`, list `control-tests`. One row is one test of one control over one
period. The check refuses a tester who owns the control, a sample larger than the number of cases, and a
result that does not agree with its count of exceptions. The person who chose the sample is recorded by
name, and the name of an agent is refused.

## What to examine, and when

Skill `/foundry-assurance:plan-internal-audit`, list `audit-units`. One row for each part of the business that
can be examined. The check names a part with no risk rating, an examiner who answers for that part, a
planned day that has passed, and a part left out of the plan without a reason and a name.

## Enable it

<!-- gen:enable:start -->
<!-- gen:enable:end -->

## Skills

<!-- gen:skills:start -->
<!-- gen:skills:end -->

## Agents

<!-- gen:agents:start -->
<!-- gen:agents:end -->

## Hooks

<!-- gen:hooks:start -->
<!-- gen:hooks:end -->

## What it does not do

- It does not judge whether a document is right, a sample large enough or a rating correct.
- It sends nothing to the examiner. You do.
- It has no role agents yet, and it does not write review or workpaper records.
- A file recorded without its fingerprint passes, and later changes to it are not seen.
