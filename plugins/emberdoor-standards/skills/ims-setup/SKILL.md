---
name: ims-setup
description: Set up or check the records that ISO management system standards share - scope, policies, risks, objectives, documents, competence, internal audit, management review and nonconformities - once for all the standards an organisation adopted. Use when someone says "we want ISO 9001 or ISO 27001", "set up a management system", "prepare the management review" or "is our audit programme complete". Not for saying that a standard is met, for the text of a standard, or for a control-by-control assessment (emberdoor-legal compliance-scan).
allowed-tools: Read Grep Glob Bash(node *ims-start.mjs *) Bash(node *ims-check.mjs *)
disallowed-tools: mcp__*
argument-hint: "[check]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: standards
  emberdoor.io: "project profile + answers of the person -> records in .emberdoor/ims/ and the list of what is missing"
license: Apache-2.0
---

# Set up one management system

With the argument `check`, do step 4 only.

## 1. Which standards

Read `.emberdoor/compliance/profile.json`. The facts `adopts.*` say what the organisation adopted. If the file is not there or no
management system standard is adopted, ask which ones, and who decided it. Do not choose for the person. Write the facts
only after the person confirmed them, with their name in `confirmedBy`.

## 2. The empty records

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/ims-start.mjs --root .
```

It writes what is missing and never changes a file that is there. The records are read once for every standard: do not
make a second set for the second standard.

## 3. Fill them in with the person

One record at a time, in this order: `ims.json` (scope), policies, objectives, `audit-programme.json`,
`competence.json`, then the first management review. Risks stand in the register `enterprise-risks` of emberdoor-risk.
Take each value from the person or from a file you name. Never invent a name, a day, an approval or an audit. What nobody
knows stays out, and the check reports it.

- An auditor never owns the area they audit.
- Evidence of competence stays where it is. Write the place and the reference, never the certificate or personal data.
- When the project keeps the register `skills-held` of emberdoor-people, do not copy it: write `evidenceIn: skills-register`,
  the id of its row in `skill`, and the day somebody looked in `checkedOn`.
- A nonconformity is closed only after somebody looked whether the action worked.

## 4. Check

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/ims-check.mjs --root .
```

| Result | Do this |
|---|---|
| 0 | Say that no gap was found in the records. List every line "ask:" as a question that is still open. |
| 1 | List each gap with its record and who can close it. |
| 2 | Say what could not be read and why, next to the gaps. A 2 is never a pass. |

Repeat the line "Boundary" of the output. Never write that the organisation is certified, compliant or ready for an
audit: the check reads records, and an auditor judges them.
