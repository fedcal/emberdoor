---
name: open-investigation-file
description: Open and keep the file of an internal investigation about money or records: the allegation as it was made, a log of the evidence with a chain of fingerprints, and findings somebody tried to refute. Use when someone says "a supplier was paid twice", "money is missing", "somebody changed the records" or "keep the evidence safe". Not for a security incident in a system.
user-invocable: true
argument-hint: "<case folder>"
model: sonnet
effort: high
metadata:
  emberdoor.vertical: risk
  emberdoor.io: "allegation + records -> evidence log + .emberdoor/registers/investigation-findings.json"
license: Apache-2.0
---

# Open an investigation file

Three things stay apart: what was alleged, what was collected, what was found.

**First: is this work agreed?** Run the check `engagement ready risk` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.
That record is an ordinary file of the project: no name and no allegation in its title or purpose.

## 1. Before anything is copied

1. Who asked for this, and who may know about it? If the person who asked could be involved, say that somebody else
   must lead.
2. Has a lawyer been asked? An investigation can touch employment, privacy and criminal law. That is a person's
   decision, and it comes before reading anybody's messages.
3. Which records could disappear, and who can keep them from being deleted?
4. Where is the case folder? Outside git, readable only by the people named. Run `git check-ignore <case folder>`, and stop
   if it is not printed.

## 2. Collect

Copy each record into the case folder, never move it, and log it at once:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/evidence-log.mjs" add <case folder> <file> --collector "<person>" --source "<system, export, filter, day>" --last <fingerprint>
node "${CLAUDE_PLUGIN_ROOT}/scripts/evidence-log.mjs" check <case folder> --last <fingerprint>
```

Both print the last fingerprint. Ask the owner to note it outside this computer after each `add`: whoever can change the log
can rebuild it, and only that note shows a change in the last line. The first file has no `--last`; after it, both commands need
the note, and without it answer 2. Never take the fingerprint from the log itself: ask the owner. It also names the
files of the folder that nobody logged.
Collect what the allegation needs and nothing more about people.

## 3. Find, and try to refute

`emberdoor.mjs register show investigation-findings` prints the fields. For each finding write which innocent explanation
was tried and what the records said. One that turned out innocent stays, as `refuted`. For a second pair of eyes, hand
the folder to the `investigation-analyst` agent.

```bash
emberdoor.mjs register check investigation-findings
```

| Result | Meaning | Do |
|---|---|---|
| 0 | what the check looks at is in order | say so with the boundary sentence it prints |
| 1 | findings; a line "could not measure" beside them says what was not looked at | go through them with the owner; never change a state to silence one; do not call the rest clean |
| 2 | nothing was found and something could not be measured; `register check` gives 2 also when it has findings | supply what it asks for; never report it as clean |

A row marked `present` holds personal data. Before anybody outside reads it, a person decides with a reason, and
`/emberdoor-legal:privacy-review` looks at the file.

## 4. Answer

What the records show, by line of the log; what they do not settle; which control would have stopped it. Never that a
person committed an offence: whoever concludes is named in `concludedBy`, with their role.

## Done when

- [ ] Both checks exit 0, or each finding is listed.
- [ ] The last fingerprint was given to a person.
- [ ] `claims-lint.mjs` over any report exits 0. It ships with the kernel: `/emberdoor-core:contracts` gives the command.

## Names of people

These rows name people, so the files stay out of git unless the user decides otherwise. Say so before writing them, and
give the line for their ignore file. Never edit that file unasked.
