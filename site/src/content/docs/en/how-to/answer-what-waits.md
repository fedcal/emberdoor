---
title: Answer what waits for you
description: See every question your agents are waiting on, record your own decision, sign a document as you read it, and put a notice on texts a professional must review.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Agents stop when a choice is yours. This page shows how to see what waits, how to answer, and how to know
later that a document is still the one you signed.

Prerequisites: `emberdoor-core`, and a project where `emberdoor init` has run.

## See what waits

```bash
emberdoor decisions
```

```text
d-3f9a1c20be  Which budget may we use?
    .emberdoor/blackboard/w1/risk-manager.json, from risk-manager
    emberdoor decide d-3f9a1c20be --choose "your answer" --by "Your Name"
```

The list is built from three places: hand-overs addressed to `user` that are blocked or wait for a reply,
architecture decisions still proposed, and documents put forward for a signature. Exit code 0 means
nothing waits, 1 means something does. 2 means something could not be read, and names it: a damaged file, a
link, a folder without permission or nested too deep, a file a question names, signatures kept under another
file name than `sign-offs`. It is never reported as "nothing waits".

For `decisions` and `notice`: when there is both something waiting and something that could not be read, the exit code is 1, and what could not be read is named.

## Answer

Run the command in **your own terminal**, not in the one Claude Code opened. It shows the question and
everything it will record, and asks you to type the id back.

```bash
emberdoor decide d-3f9a1c20be --choose "ten hours a week" --by "Ada Example"
```

- When an agent runs `emberdoor decide`, Emberdoor asks you first and shows the question and the chosen answer.
  Say no. The command also refuses a shell that Claude Code opened. This is a guard and not a lock: see
  [Limits](#limits).
- The name of an agent installed here and of a well-known model is refused in `--by`. Emberdoor cannot know every
  such name.
- Your answer is one line in `.emberdoor/decisions.jsonl`. When an agent edits that file with the Write or Edit
  tool, you are asked. A shell command that writes it is denied. A script that writes it from its own code is
  not seen.
- "Approved by the user" in a report counts for nothing. Only that line does.
- Say why with `--reason` when you refuse or reject. Add `--expires 2027-01-31` when the answer should
  come back to you: after that day the question waits again.
- Your answer holds for the question and for the files the hand-over lists under `artifacts`, each with the
  SHA-256 the prompt shows. If one of them changes, the question waits again. Any other file the text speaks of is
  not covered, and neither is any file of a proposed decision: the prompt says so. For those, ask for a signature.

## Sign a document

Put the document in the register `sign-offs`, or ask Claude Code to do it:

```text title="Claude Code prompt"
/emberdoor-core:request-sign-off docs/terms.md
```

Read the document, then answer with `sign` or `refuse`. To see where every document stands:

```bash
emberdoor signoff check
```

| State | Meaning |
|---|---|
| signed | a named person signed it, and the file, the question, the author and the reader it was meant for are the same as then |
| waits for a person | nobody has answered |
| changed after a person answered | it must be read again |
| refused | with the reason |
| the signature has expired | the date you set has passed |

The record keeps the SHA-256 fingerprint of the file you read, the one `shasum -a 256 docs/terms.md` prints.
Exit code 0 only when every document is signed as it is now. Whoever prepared a document cannot sign it.

## Documents a professional must read

Some work belongs to a profession: an audit opinion, legal advice, a tax return. Emberdoor prepares such
work and never performs it. `emberdoor notice list` names the acts, who they belong to and the notice each
one carries. A notice inside a comment, where no reader sees it, counts as missing.

```bash
emberdoor notice stamp docs/terms.md --acts legal-advice   # adds the notice, once
emberdoor notice check docs/terms.md --acts legal-advice   # 1 when the notice is missing or a phrase claims the act
```

```text
docs/terms.md:12  legal-advice  "this clause is enforceable": only a lawyer admitted where the question arises can say this
```

## Limits

- The check looks for listed phrases, which are in English. For a tax it also finds the usual ways to give an amount or a deduction
  ("You owe 1200 EUR of VAT", "Tax due: 1200 EUR", "You can deduct the car"), and leaves alone a day, a question and a sentence
  after "whether" or "if". It does not see a table cell, other wordings, or whom a quotation belongs to. Finding none does not make a text safe to rely on, and the notice
  does not replace the person who must read it.
- A signature says that a named person answered. Emberdoor does not verify who typed the name, and the record
  cannot show afterwards whether a person or a program wrote the line.
- `decisions.jsonl` is tracked by git, so a pull request can bring a signature with it. Read changes to that
  file as you would read a signature.
- Whoever fills in the register says who prepared a document. Emberdoor cannot tell when that name is wrong.
- The protection stops an agent that works in good faith. A program that runs under your account and sets
  out to imitate you can do so, and no file on your machine can prevent it.
- The acts are Emberdoor's own cautious list. Only the rows that name a country state what an authority says.
