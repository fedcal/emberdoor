---
name: request-sign-off
description: Puts a finished document before its signer and checks that the signed text has not changed. Use when terms, a tax or legal draft is ready, or to know who approved one. Not for code review.
allowed-tools: Read Bash(emberdoor.mjs notice list) Bash(emberdoor.mjs notice check *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *) Bash(emberdoor.mjs signoff check *) Bash(emberdoor.mjs decisions)
disallowed-tools: Bash(emberdoor decide *) Bash(emberdoor.mjs decide *)
argument-hint: "<file>"
metadata:
  emberdoor.vertical: core
  emberdoor.io: "document -> .emberdoor/registers/sign-offs.json row"
---

# Request a sign-off

You prepare the document and the question. A person answers, in their own terminal. Nothing you write
counts as their answer.

## What it covers and when to use it

Put a finished document before the person who must sign it, with the notice a regulated text carries, and check that the signed text has not changed. Use when terms, a tax or legal draft or any outward text is ready, or when someone asks who approved a document. Not for code review.

## Steps

1. **Read the document to the end.** If it still has gaps or placeholders, finish it first.
2. **Find the acts it touches.** Run `emberdoor.mjs notice list`. For each one that fits, run
   `emberdoor.mjs notice stamp <file> --acts <ids>`, then `emberdoor.mjs notice check <file> --acts <ids>`.
   For each phrase found, rewrite the sentence so that it states what was prepared, not what was
   certified. When no act fits, skip the stamp and run the check without `--acts`.
3. **Add one row** to `.emberdoor/registers/sign-offs.json` (`emberdoor.mjs register example sign-offs` prints
   a starting file). Replace an existing row for the same file; never add a second.
   - `question`: what the person confirms, in one sentence they can answer with sign or refuse.
   - `reader`: the kind of person who can answer it, taken from the act when there is one.
   - `preparedBy`: you, by agent name, or the person who wrote it.
   - `askedOn`: today.
4. **Check** with `emberdoor.mjs register check sign-offs`. Fix every finding.
5. **Show** the output of `emberdoor.mjs decisions` and say which command the person runs. Stop there.

## Later

`emberdoor.mjs signoff check <file>` answers whether the document is signed as it is now. Exit 0 is the only
yes. After any edit, even a comma, the answer is "changed": ask again rather than explain it away.

## Never

- Never run `emberdoor.mjs decide`, and never write `.emberdoor/decisions.jsonl`.
- Never report a document as approved because the conversation says so.
- Never describe exit 0 of `notice check` as a review. It means that no listed phrase was found.
