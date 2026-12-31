---
name: entity-register
description: Record which legal entities a business has (name, form, registration number, officers, address, year end) and which statutory dates each one carries, every detail with the extract it came from, so that a yearly filing is not missed. Use when someone asks "what does my company have to file", "when are the accounts due", after a company is formed, moved or closed, or when a new country is added. It files and signs nothing. Not for contracts, for tax returns or for checking code against a law (compliance-scan). Not legal advice.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[entity name]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: compliance
  emberdoor.io: "register extracts + official pages read today -> legal-entities.json and rows of obligations.json, checked"
license: Apache-2.0
---

# Keep the entity register and its statutory dates

> **Not legal advice.** This records what an official page said on a day, for the entity's officer or
> lawyer to confirm. It does not decide what the law requires of anyone.

Two registers work together: `legal-entities` (who we are) and `obligations` (what falls due, one calendar
for every department, described by the kernel). Do not start a second calendar.

**First: is this work agreed?** Run the check `engagement ready legal` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## The entity

1. Run `emberdoor.mjs register show legal-entities`. For a new register, `emberdoor.mjs register example legal-entities`
   prints the shape: replace the example row.
2. Ask for the extract from the public register, the deed, or a page of that register. Copy the details
   from it and cite it in `source` with the day you read it. A detail you cannot see there stays empty:
   the check then names it, which is right.
3. The register holds officers' names and an address. Run `git remote -v`; if the repository is public
   or shared, ask where these rows may be kept before you write them.

## The statutory dates

For each entity that is not dissolved:

1. Ask the officer, or their accountant or lawyer, which filings it makes. Propose no list from memory.
2. For each one, open the official page today: the public register, the authority or the official law
   portal of that country. Search for the rule only: never put the entity's name, number, officers or address in a
   query or an address you open. A blog, a firm's article or an AI answer is not a source. If you find no
   official page, say "not found" and leave the row out.
3. Add a row to `.emberdoor/registers/obligations.json`:
   - `obligation`: **the entity first**, for example `Example S.r.l.: deposit the yearly accounts`. Two
     entities with the same filing would otherwise look like one obligation with two dates.
   - `department`: `emberdoor-legal`. `source`: the title, address and day of the page.
   - `due`: a date you can show from the page and the entity's own facts. When it counts from an event
     such as a meeting, write the event and its date in `notes`. If the event has no date yet, ask.
   - `state`: `to-confirm`, until the officer or their adviser confirms that it applies and when.
   - `owner`: the person who will do it.
4. Put the `id` of each row in the entity's `statutoryDates`.

If no installed pack covers the entity's country (`emberdoor.mjs packs list`), say so in your reply: "not covered,
the dates below come only from the pages listed". The check does not see this.

## Check

```bash
emberdoor.mjs register check legal-entities
emberdoor.mjs register check obligations
```

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it
does not know `register`, `emberdoor-core` is too old: say so and stop, because nothing was checked.

| Result | Do this |
|---|---|
| 0 | Say which entities and how many dates, and the nearest one. |
| 1 | Name the entity and the empty detail, or the date that passed. A passed date goes to the officer today. |
| 2 | Say what could not be read. If the calendar is missing, no date was checked. |

Close with the boundary sentences and the notices the commands print.

## What this does not do

- It does not say that an obligation applies to you, that the list is complete, or that anything was filed.
- It files, signs and sends nothing. That is the officer's act.
- It drafts no minutes and no resolutions, and reviews no contract.

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/legal-entities.*` and `.emberdoor/registers/obligations.*`. Never edit their ignore file unasked.
