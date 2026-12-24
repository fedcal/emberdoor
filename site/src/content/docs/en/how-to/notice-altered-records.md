---
title: Notice an altered record
description: Chain the action ledger, approvals and receipts with emberdoor records, check where the chain breaks, keep an anchor outside, and know what none of it proves.
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

A record that anyone can edit afterwards is weak evidence. `emberdoor records` keeps a hash chain over
your records in `.emberdoor/audit/chain.jsonl`, and one command says whether, and where, they no longer
match it.

It does not sign anything by itself and it does not prevent a change. It makes a change visible.

## Seal and check

```bash
emberdoor records seal      # chain everything that is not covered yet
emberdoor records check     # compare the records with the chain
```

A record is covered from the moment you seal it. Nothing seals on its own: run `seal` after the work
you want to keep, for example before a commit.

| Record | How it is chained |
|---|---|
| `.emberdoor/audit/actions.jsonl`, `.emberdoor/decisions.jsonl` | one link for each complete line |
| `.emberdoor/approvals.json`, receipts in `.emberdoor/scratch/receipts/` | one link for the whole file, when the file exists |
| Any other file you name with `--include <file>` | by line if it ends in `.jsonl`, otherwise whole; once sealed it is checked without naming it again |

| Exit | Meaning |
|---|---|
| 0 | every link holds and every sealed record is as it was |
| 1 | something does not hold; the line `BREAKS` names the first link, the file and the line |
| 2 | it could not be measured: no chain, an unreadable file, a bad argument |

Records with no link are listed as `not covered`. That is not a failure: an existing project stays
valid, and with no chain at all the check answers 2, never 0.

## When a file changed for a good reason

Approvals and receipts are rewritten in place: you edit an approval, or a session stops again and its
receipt is replaced. The check reports this as a changed file, and `seal` refuses to go on until you
say the change is expected:

```bash
emberdoor records seal --accept-changed
```

The earlier digest stays in the chain. An altered or removed **line** of a ledger is never accepted
this way. If you find one, find out what happened; to start over, you have to move the chain file away
yourself, and an anchor you kept will show that you did.

## Keep an anchor outside

The chain sits next to the records. Somebody who can write both can change a record, delete the chain
and seal again, or cut the last links of the chain: a plain `check` passes. Only a copy kept where that
person cannot write shows it.

```bash
emberdoor records anchor                       # prints <link number>:<hash>
emberdoor records check --anchor 12:9f2c...    # the line you kept
```

Or commit the chain and compare with a commit. Git is read only when you ask:

```bash
git add .emberdoor/audit/chain.jsonl && git commit -m "record anchor"
emberdoor records check --anchor-commit HEAD
```

A local commit can be rewritten by whoever can write the repository. A commit already pushed to a
branch that refuses force pushes, or the printed line stored in another system, is a stronger anchor.

## Signature: verification only

An Ed25519 signature over one link covers that link and every link before it. Emberdoor holds the
verifying half:

```bash
emberdoor records check --signature head.sig.json --public-key /somewhere/outside/records.pub.pem
```

The statement is `{"v":1,"seq":12,"head":"<link hash>","algorithm":"ed25519","signature":"<base64>"}`,
and the signed bytes are the three lines `record-chain.1 head`, the link number and the link hash,
each ended by a line feed. The private key must stay outside the project and is never given to
Emberdoor. **Emberdoor does not sign and does not create keys**, and no signed release of a chain exists
yet. The command warns when the public key is inside the project.

## What this does not prove

- That a record was true. A line written falsely is chained as faithfully as a true one.
- Anything about a change made before the record was sealed.
- Anything about lines added after the last seal: they are reported as not covered.
- Without an anchor, that the chain was not rewritten or cut.
- That something happened at all if no record of it was written.
- Anything about the hooks or the release you installed. For that see [Limits](/en/start/limits/).
