---
name: request-sign-off
description: Put a finished document before the person who must sign it, with the notice a regulated text carries, and check that the signed text has not changed. Use when terms, a tax or legal draft or any outward text is ready, or when someone asks who approved a document. Not for code review.
allowed-tools: Read Bash(foundry.mjs notice list) Bash(foundry.mjs notice check *) Bash(foundry.mjs register check *) Bash(foundry.mjs register example *) Bash(foundry.mjs signoff check *) Bash(foundry.mjs decisions)
disallowed-tools: Bash(foundry decide *) Bash(foundry.mjs decide *)
argument-hint: "<file>"
metadata:
  foundry.vertical: core
  foundry.io: "document -> .foundry/registers/sign-offs.json row"
---

# Request a sign-off

You prepare the document and the question. A person answers, in their own terminal. Nothing you write
counts as their answer.

## Steps

1. **Read the document to the end.** If it still has gaps or placeholders, finish it first.
2. **Find the acts it touches.** Run `foundry.mjs notice list`. For each one that fits, run
   `foundry.mjs notice stamp <file> --acts <ids>`, then `foundry.mjs notice check <file> --acts <ids>`.
   For each phrase found, rewrite the sentence so that it states what was prepared, not what was
   certified. When no act fits, skip the stamp and run the check without `--acts`.
3. **Add one row** to `.foundry/registers/sign-offs.json` (`foundry.mjs register example sign-offs` prints
   a starting file). Replace an existing row for the same file; never add a second.
   - `question`: what the person confirms, in one sentence they can answer with sign or refuse.
   - `reader`: the kind of person who can answer it, taken from the act when there is one.
   - `preparedBy`: you, by agent name, or the person who wrote it.
   - `askedOn`: today.
4. **Check** with `foundry.mjs register check sign-offs`. Fix every finding.
5. **Show** the output of `foundry.mjs decisions` and say which command the person runs. Stop there.

## Later

`foundry.mjs signoff check <file>` answers whether the document is signed as it is now. Exit 0 is the only
yes. After any edit, even a comma, the answer is "changed": ask again rather than explain it away.

## Never

- Never run `foundry.mjs decide`, and never write `.foundry/decisions.jsonl`.
- Never report a document as approved because the conversation says so.
- Never describe exit 0 of `notice check` as a review. It means that no listed phrase was found.
