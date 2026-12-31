---
name: review-access
description: Records what joiners get and leavers give back, and reviews who still has access. Use when somebody joins or leaves, or before an audit. Not for access control in code (appsec-reviewer).
argument-hint: "[--campaign <name>] [--check]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: people
  emberdoor.io: "account exports + decisions -> joiners-leavers, access-campaigns and access-decisions, checked"
license: Apache-2.0
---

# Review who can still get in

`--check` runs the two checks and writes nothing.

## What it covers and when to use it

Keep the record of what joiners get and leavers give back, report access still open after the last day, and run an access review in which every account of an export needs a decision and a person who answers for it. Use when somebody joins or leaves, before an audit, or when a review period you set has passed. It opens no system and revokes nothing. Not for file permissions of a server (emberdoor-infra), for access control in code (emberdoor-dev appsec-reviewer), or for rating people.

## 1. Somebody joins or leaves

One row of `joiners-leavers` for each system, object, document or handover, with the day and the person who does it
(`emberdoor.mjs register show joiners-leavers`). Take the list of systems from the last access review, single sign-on and
the vendor list, not from memory. Shared passwords and tokens count: they change on the last day.

```bash
emberdoor.mjs register check joiners-leavers
```

`access-still-open` and `revoked-too-late` go first: name the system and who must act today. The check reads the rows. It
does not know whether the account is really closed, so ask for the evidence.

## 2. A review of the accounts

1. Two periods are the user's, and neither has a default. Ask, never propose one as a rule: after how many days without
   use must somebody write why an account stays (`people.accessInactiveDays`), and how many days may pass between two
   reviews (`people.accessReviewDays`).
2. Each system is one row of `access-campaigns`: the export, its columns for account, owner and last use, the reviewer, the
   day it closes. The user makes the export; you ask for no password and open no system.
3. The reviewer decides on each account. You write their answer in `access-decisions`. Never decide `keep` yourself, and
   never infer an owner from a name.

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/access-review.mjs --campaign 2027-Q1
```

| Finding | Meaning |
|---|---|
| `no-decision` | an account nobody looked at |
| `no-owner` | often a service account. A person must answer for it, or it goes |
| `unused-and-kept` | not used for longer than you allow, and no reason written |
| `access-decisions/decided-and-not-done` | the removal was decided and never recorded as done |
| `review-overdue` | the last review of that system is older than you allow |

`2` means that it could not measure: a period nobody chose, a missing export, or a list that is not one row for each account.
To use the result as evidence for a control, put the ids of the controls in `controls`.

## 3. Files that name people

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/check-names.mjs --root .
```

These files stay out of git unless the user decides otherwise. Give them the lines for their ignore file; never edit it
unasked. Before anybody outside sees one, or a text made from it, `emberdoor-legal:privacy-engineer` reads it. Write
initials or a name, never a role, and no reason for leaving.
