---
title: Trace a change through the departments
description: List the files a price, policy or market change must touch in each department, and check with git that each one changed or has a waiver.
sidebar:
  order: 5
last_reviewed: "2026-12-25"
---

Use this page when one decision has to reach several places: a new price in the price list, the sales price book, the
pricing page, the terms and the support macros. You need git, Node.js 22 or later, and the change on a branch of its own.
The check makes no network request and calls no model.

The examples write `emberdoor`; see the [CLI reference](/en/reference/cli/) for the full command.

## 1. See which departments it touches

```bash
emberdoor impact links pricing-change
```

It prints the departments that must act and those to ask. Without a name it lists the changes it knows. The matrix is a
proposal: your project may not have every department.

## 2. Write the manifest

One JSON file, anywhere in the project. List the real files, from the project folder:

```json title="changes/refund-30-days.json"
{
  "schema": "change-impact.v1",
  "producedBy": "Jane Doe",
  "id": "CHG-7",
  "change": { "event": "refund-policy-change", "summary": "Refunds within 30 days, not 14.", "files": ["policies/refunds.md"] },
  "departments": [
    { "department": "support", "artefacts": [{ "path": "support/macros/refunds.md" }] },
    { "department": "legal", "artefacts": [{ "path": "legal/terms.md" }] }
  ]
}
```

`change.files` is optional. It names the files where the change itself is made. When one of them changed, the check also asks
for every file that cites it with a line such as `policy: policies/refunds.md@3`, listed or not.

## 3. Run the check

```bash
emberdoor impact check changes/refund-30-days.json
```

| Exit | Meaning |
|---|---|
| 0 | Every listed file changed on this branch, or carries a waiver that still holds |
| 1 | At least one did not. Each is named |
| 2 | Could not measure: the manifest is not valid, or git has nothing to compare |

It compares the last commit with the point where the branch left `main` or `master`, here or at `origin`, whichever it left last. For another base, add
`--base <branch>`. Commit first: an edit that is not committed does not count. In CI, fetch the whole history.

## 4. Waive what must wait

A file that cannot change yet gets a waiver, with an owner, a reason and the last day it holds:

```json
{ "path": "legal/terms.md", "waiver": { "owner": "Jane Doe", "reason": "The new terms are with the lawyer.", "until": "2027-01-31" } }
```

The day after that date the check fails again.

## What it does not tell you

- That the text is right. It says that a file changed; a person reads what it now says.
- That the list is complete. A department the matrix proposes and the manifest leaves out is named in a `note`, and the exit stays 0.
