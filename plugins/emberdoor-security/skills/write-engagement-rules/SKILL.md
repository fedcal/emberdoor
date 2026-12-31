---
name: write-engagement-rules
description: Draft the rules of engagement of a security test for two sides to sign (scope, days and hours, people, stop rules, what happens to the data), check that nothing is missing, then write the report with the command, time and system of each finding and close the work. Use before a penetration test or a red-team exercise is agreed, when somebody asks for rules of engagement, and when a test ends. It signs nothing, permits nothing and runs no test.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: security
  emberdoor.io: "answers of the two sides, record of the runs -> engagement-rules and test-findings registers, document to sign, report"
license: Apache-2.0
---

# Rules of engagement, report and closing of a security test

The sections follow the template in Appendix B of NIST SP 800-115 (2008). The source calls it illustrative: the two sides may
add to it. Whether the signed text is legally sufficient is for a lawyer, and you say so.

## Limits

- Every value comes from a person of one of the two sides. Ask for what is missing, one section at a time. Never fill a gap
  with what is usual, and never widen a scope to make a check pass.
- A draft permits nothing. Only a signed document, recorded with the skill `authorise-security-test`, does.
- You prepare no test, write no command for one, and suggest none.

## Before: the document

1. `emberdoor.mjs register show engagement-rules` lists every part. Write one row in
   `.emberdoor/registers/engagement-rules.json` with `state` `draft`.
   - Systems go in `inScope` and `outOfScope`, one by one, in the forms the register describes. "All our servers" is a
     question for the owner.
   - On the machines of a provider, `hosting` is `third-party`. Read its rules on testing:
     `${CLAUDE_PLUGIN_ROOT}/data/provider-testing-rules.json` says where those of AWS, Microsoft and Google are.
2. Check it, then print the text to sign:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement-rules.mjs" --engagement <row id>
   node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement-rules.mjs" --engagement <row id> --document
   ```

3. Give the text to the two people it names. They read it, have it read by a lawyer where needed, and sign it.
4. With the signed file, use `authorise-security-test` to record the permission. Then set `state` to `signed`, write the id of
   the permission in `authorisation`, and run the check again. `permission-differs` names each part in which the permission and the rules
   say different things: read the signed document, and correct the row that is wrong.

## During and after: the report

Each finding is a row of `.emberdoor/registers/test-findings.json`.

- `gate-record`: a command that the gate `guard-active-tests` let through. `runAt` is the `ts` of its line in
  `.emberdoor/audit/actions.jsonl`. The command and the system are taken from that line, so do not write the command.
- `by-hand`: work in a browser or in another tool. It needs the steps, the system and a saved proof.
- `failureScenario` says who does what and what goes wrong. Without it, it is a guess: leave it out of the report.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement-rules.mjs" --engagement <row id> --report
```

No report is printed while one finding lacks a command, a time or a system. It names what is missing.

## The end

The people named in the rules destroy the data of the test and confirm it. You do not delete anything. Record who did it, who
confirmed it and when, the kept file with its `sha256`, until when it is kept, and set `state` to `closed`. The check finds data kept
past the agreed day, and a closing with a part missing.

## Read the result

| Exit | Meaning | What to do |
|---|---|---|
| 0 | every part is written; the document or the report is printed | give it to the people it is for |
| 1 | a part is missing, cannot be read or differs, one line each | ask the person who knows |
| 2 | could not tell: no row, an unreadable file, or nothing was recorded | say what is missing. It is not a clean result |

These rows name people, systems and weaknesses: keep them, the document and the report out of git unless the user decides otherwise.
The lines for their ignore file are `.emberdoor/registers/engagement-rules.*` and `.emberdoor/registers/test-findings.*`.
