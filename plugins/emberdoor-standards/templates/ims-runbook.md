---
title: Hold an internal audit and a management review
trigger: internal audit, management review, audit programme, ims, management system, nonconformity
owner: <who answers for the management system>
lastVerified: null
risk: low
---

# Hold an internal audit and a management review

One audit programme and one review serve every management system standard you adopted. The records stand in
`.emberdoor/ims/` and git keeps them. Nothing here says that a standard is met: a person does, and for a certificate an
accredited body does.

## Internal audit

1. Open `.emberdoor/ims/audit-programme.json` and take the area whose `nextAudit` comes first.
2. Check that the auditor does not own the area. If nobody else can do it, ask someone from outside.
3. Agree on the period, the standards and the records to read. Run the workflow `emberdoor-compliance-sweep` on the packs of
   those standards, and give the auditor the results as a start, not as the answer.
4. The auditor reads the records, speaks with the people who do the work, and writes a report: what was looked at, what
   was found, what could not be seen.
5. Put the report in the project, set `lastAudit`, `report` and `nextAudit`.
6. For every finding, open an item in your tracker with the label `nonconformity`, and add a row to
   `.emberdoor/ims/nonconformities.json`.

## A nonconformity

1. Correct it, and write what you did in `correction`.
2. Find why it happened (`/emberdoor-quality:postmortem` helps) and write `rootCause` and `correctiveAction`.
3. Wait until the change had time to work, look, and write `effectivenessCheckedOn` and `effective`.
4. Close it only now. If it did not work, it stays open.

## Management review

1. Copy the last record in `.emberdoor/ims/management-reviews/` to a new file named after the day.
2. Collect what each heading asks for before the meeting. Read the objectives, the risks, the cases and the audits.
3. In the meeting, decide. Record each decision as a fact of type `decision` in the project memory, and write its number
   under "Decisions".
4. Open an item in the tracker for each action, with one owner and one day, and write it under "Actions".
5. The person who answers for the system approves the record: `approvedBy` and `approvedOn` in the header.

## Check

Run the check of the management system, or ask Claude to run `/emberdoor-standards:ims-setup check`.

| Result | Meaning |
|---|---|
| 0 | No gap in the records. It can still list questions for a person: answer them. |
| 1 | A record is missing or incomplete. |
| 2 | Something could not be read. It is never a pass. |

## When it goes wrong

- "not kept by git": commit the document. Without history nobody can show an older version.
- "names no fact of type decision": the decision was taken and not recorded. Record it, then write its number.
