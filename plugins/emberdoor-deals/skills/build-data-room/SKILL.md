---
name: build-data-room
description: Build the index of a data room before a sale, a purchase or a funding round. Starts from a list of what the other side will ask, and for every item records the document with its fingerprint or the name of the person who says that none exists, who may open it, and whether it shows personal data. Finds the items nobody answered, the documents that changed after indexing and the files nobody meant to share. Use when someone says "we are selling", "a buyer wants to look at our documents", "prepare the data room" or "are we ready for due diligence".
user-invocable: true
argument-hint: "[sale|purchase|funding]"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: deals
  emberdoor.io: "project documents -> .emberdoor/registers/data-room.json"
license: Apache-2.0
---

# Build a data room

The other side will find the gap. This skill lets the owner find it first.

**You prepare; you do not deal.** Never send a document, open a share, write to the other side, state a
price or a value, or say that the company is ready. A person does each of these.

**First: is this work agreed?** Run the check `engagement ready deals` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## When not to use it

- Raising money and no evidence yet: `/emberdoor-growth:prepare-fundraise` decides whether to raise and what
  is missing. If it has already written `docs/growth/fundraising/data-room.md`, start from its answers.
- What the company is worth, or whether to accept an offer: a professional's work.
- Reading the other side's documents to judge them. This index says what is there, not what it means.

## 1. Ask first

1. What is happening (sale, purchase, funding), and who will look, in groups: for example "buyer, finance"
   and "buyer, lawyers".
2. Is there a signed confidentiality agreement? With none, prepare the room and share nothing.
3. Which folder will others open? Write it as globs in `.emberdoor/config.json`, for example
   `"deals": { "dataRoomFiles": ["data-room/**"] }`. Keep that folder for copies made for this purpose.
4. May git hold these files? Run `git check-ignore data-room .emberdoor/registers/data-room.json`. If a path is not
   printed, say that the next commit would take it, and ask before going on.

## 2. Start from the request list

```bash
emberdoor.mjs register show data-room
```

If `.emberdoor/registers/data-room.json` does not exist, copy
`${CLAUDE_PLUGIN_ROOT}/skills/build-data-room/templates/data-room.json` there. It holds 36 items in six
sections, all `open`. If the other side sent its own list, use that one: one row per question, in their words,
and keep the items of ours they forgot only if the owner wants them.

## 3. Answer every item

| What you find | `state` | Also write |
|---|---|---|
| The document exists | `in-room` | `document` (the path), `mayOpen`, `personalData` |
| The owner looked and there is none | `none-exists` | `confirmedBy`: the person who looked, by name |
| Nobody knows yet | `open` | in `notes`, who will find out |

- Look in the repository and in the folders the owner names. "I did not find it" is `open`, never `none-exists`:
  only a person can say that something does not exist.
- **Personal data.** Open each document before it enters. Names, pay, health, addresses of people outside the deal:
  take them out in the copy (`removed`), or a person decides to show them (`present`, with `releasedBy` and the
  reason). Blacking out text in a viewer often leaves it underneath: check that the words cannot be copied.
- Never write a missing document to fill a gap, and never put a date on one that it did not have.

## 4. Record the fingerprints, then check

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/index-data-room.mjs"
emberdoor.mjs register check data-room
```

The first gives each file its fingerprint. The second judges the whole index. Run both: the second accepts a
document with no fingerprint, and would then not see a later change.

| Result | Meaning | Do |
|---|---|---|
| 0 | every item is answered, nothing changed, no extra file | say so, with the number of items and the boundary sentence it prints |
| 1 | an open item, a changed document, a file nobody indexed | go through them with the owner; never change a state to silence a finding |
| 2 | could not measure, for example a file that cannot be read; it wins over 1 | ask what it asks; an empty list is not a complete room |

A changed document: show the owner both facts (which file, who may have opened it). Only after their answer run the
script with `--accept <row id>`.

## 5. Answer

1. How many items are in the room, how many do not exist, how many are open. Copy the numbers from the output.
2. The open items, the ones a buyer reads first at the top: ownership of the code and the brand, debts, contracts that
   end when the owner changes, disputes.
3. What only a professional can answer, as questions for that professional.
4. Files that must leave the folder before anyone opens it.

## Done when

- [ ] Both commands exit 0, or every finding is listed with the person who will close it.
- [ ] No `none-exists` without a person's name.
- [ ] The owner knows that nothing was sent.

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/data-room.*`. Never edit their ignore file unasked.
