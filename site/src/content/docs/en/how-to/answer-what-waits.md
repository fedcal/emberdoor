---
title: Answer what waits for you
description: See every question your agents are waiting on, record your own decision, sign a document as you read it, and put a notice on texts a professional must review.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Agents stop when a choice is yours. This page shows how to see what waits, how to answer, and how to know
later that a document is still the one you signed.

Prerequisites: `foundry-core`, and a project where `foundry init` has run.

## See what waits

```bash
foundry decisions
```

```text
d-3f9a1c20be  Which budget may we use?
    .foundry/blackboard/w1/risk-manager.json, from risk-manager
    foundry decide d-3f9a1c20be --choose "your answer" --by "Your Name"
```

The list is built from three places: hand-overs addressed to `user` that are blocked or wait for a reply,
architecture decisions still proposed, and documents put forward for a signature. Exit code 0 means
nothing waits, 1 means something does, 2 means a record could not be read.

## Answer

Run the command in **your own terminal**. It shows the question and asks you to type the id back.

```bash
foundry decide d-3f9a1c20be --choose "ten hours a week" --by "Ada Example"
```

- The shell an agent uses has no terminal, so the command refuses it there. This is a guard and not a lock:
  see [Limits](#limits).
- Your answer is one line in `.foundry/decisions.jsonl`. An agent that tries to write that file is stopped
  and you are asked.
- "Approved by the user" in a report counts for nothing. Only that line does.
- Say why with `--reason` when you refuse or reject. Add `--expires 2027-01-31` when the answer should
  come back to you: after that day the question waits again.
- A new question in the same file is a new item. Your old answer does not stretch to it.

## Sign a document

Put the document in the register `sign-offs`, or ask Claude Code to do it:

```text title="Claude Code prompt"
/foundry-core:request-sign-off docs/terms.md
```

Read the document, then answer with `sign` or `refuse`. To see where every document stands:

```bash
foundry signoff check
```

| State | Meaning |
|---|---|
| signed | a named person signed it, and it has not changed by one character since |
| waits for a person | nobody has answered |
| changed after a person answered | it must be read again |
| refused | with the reason |
| the signature has expired | the date you set has passed |

Exit code 0 only when every document is signed as it is now. Whoever prepared a document cannot sign it.

## Documents a professional must read

Some work belongs to a profession: an audit opinion, legal advice, a tax return. Foundry prepares such
work and never performs it. `foundry notice list` names the acts, who they belong to and the notice each
one carries.

```bash
foundry notice stamp docs/terms.md --acts legal-advice   # adds the notice, once
foundry notice check docs/terms.md --acts legal-advice   # 1 when the notice is missing or a phrase claims the act
```

```text
docs/terms.md:12  legal-advice  "this clause is enforceable": only a lawyer admitted where the question arises can say this
```

## Limits

- The check looks for listed phrases, which are in English. Finding none does not make a text safe to rely on, and the notice
  does not replace the person who must read it.
- A signature says that a named person answered. Foundry does not verify who typed the name.
- The protection stops an agent that works in good faith. A program that runs under your account and sets
  out to imitate you can do so, and no file on your machine can prevent it.
- The acts are Foundry's own cautious list. Only the rows that name a country state what an authority says.
