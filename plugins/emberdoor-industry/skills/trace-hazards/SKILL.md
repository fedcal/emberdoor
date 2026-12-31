---
name: trace-hazards
description: Check that each hazard in a risk file has a control, each control a test that exists, and each risk that is left a person who accepted it; for a machine, that safety functions rest on a recorded decision. Use before releasing software that can harm someone. Not for security threats (threat-model) or project risks (risk-review).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs industry hazards *) Bash(emberdoor.mjs industry decisions *) Write Edit
disallowed-tools: mcp__*
argument-hint: "[<hazard file>]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: industry
  emberdoor.io: "hazards.json + tests + decisions -> findings on each broken link"
license: Apache-2.0
---

# Trace hazards to their verification

The file is `hazards.json`, `risk-file.json` or `pericoli.json`, anywhere in the project:

```json
{ "hazards": [{ "id": "H1", "description": "The dose of another patient is shown",
  "source": "two records open at once",
  "controls": [{ "id": "C1", "description": "The name stays on screen", "verifiedBy": ["test/dose.test.js#REQ-014"] }] }] }
```

A control that is a safety function of a machine also has `"safetyFunction": true`, `requirements`, `paths` and a
`review` with `by`, `on` and `commit`. `verifiedBy` holds a test file, `file#name`, an identifier that a test
carries, or the title of a test.

1. If there is no file, ask the risk owner for the hazards. Offer the shape above; do not fill the list yourself.
2. Run `emberdoor.mjs industry hazards`.
3. Mend a link that is a slip: a test that was renamed. Anything else goes to its owner.
4. For the risk that is left, make one empty form per hazard:
   `emberdoor.mjs industry decisions new healthcare d4 --about H1` (or `robotics d4`). The risk owner fills it in.

| Result | Do this |
|---|---|
| 0 | Say how many links were checked. Say nothing about whether the list is complete. |
| 1 | List each broken link with both ends. Propose an entry in the risk register for a hazard with no control, and write it only if the person agrees. |
| 2 | Say what is missing: usually the file itself. |

## What this does not do

It never adds, removes, ranks or accepts a hazard. With a pack for machines, a level such as
"SIL 2" or "category 3", or a stop time, that no person recorded is reported and not judged. It looks in the hazard
files, the requirements, the README and the Markdown files of `docs/`, and nowhere else: a value in the code is not seen.

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it does not know `industry`, or says
that the plugin is not enabled, say so and stop: nothing was checked.
