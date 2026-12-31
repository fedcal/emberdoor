# Requirements: the records of the flows of work

Each row is one register that `emberdoor-standards` ships because a flow of `ROADMAP.md` 4.14.4 needs a record that no other
plugin keeps. The source of every row is that table, with the milestone in the last column. A row is met when the register
answers its question with a check that ends with 0, 1 or 2, and when the state of the flow follows from it
(`plugins/emberdoor-standards/test/flows.test.mjs`).

| ID | The register answers | Register | Flow | Milestone |
|---|---|---|---|---|
| REQ-STD-001 | What do our statements say about accessibility, and for which pages? | `accessibility-claims` | F11 | M74 |
| REQ-STD-002 | Which pages were tested, against which level, by a program or by hand, and what is still open? | `accessibility-tests` | F11 | M74 |
| REQ-STD-003 | Which AI systems do we build or use, who answers for each one, and what shows that it was tested? | `ai-systems` | F09 | M74 |
| REQ-STD-004 | What was checked before each version went to a store, and is it released in steps? | `app-releases` | F13 | M74 |
| REQ-STD-005 | For each campaign: are its links marked, may we write to these people, and what proves what it says? | `campaigns` | F28 | M77 |
| REQ-STD-006 | When was each complaint received, acknowledged, looked at, answered and closed, and what was the cause? | `complaints` | F30 | M77 |
| REQ-STD-007 | Which control answers for which risk, how often does it run, was it tested, and what was wrong? | `control-matrix` | F24 | M76 |
| REQ-STD-008 | Which datasets do we keep, what checks them, where do they come from, and when is old data removed? | `datasets` | F10 | M74 |
| REQ-STD-009 | Which attack does each detection rule look for, and was it ever seen to fire? | `detection-rules` | F19 | M75 |
| REQ-STD-010 | Does each host still look as our own policy says, and who decided about what differs? | `host-baselines` | F16 | M75 |
| REQ-STD-011 | Which login did each person who left have on each system, so that an export can be searched for it? | `leaver-accounts` | F21 | M75 |
| REQ-STD-012 | For what do we use which personal data, on which basis, for how long, and was the risk for people looked at? | `personal-data-uses` | F12 | M74 |
| REQ-STD-013 | For each sale: on which basis did we contact the customer, where is the contract, and which invoice follows? | `sales-handovers` | F27 | M77 |
| REQ-STD-014 | Which figure did we publish, and from which answers does it come? | `satisfaction-results` | F31 | M77 |
| REQ-STD-015 | Who confirmed each post before it went out, and does a paid one say so? | `social-posts` | F29 | M77 |
