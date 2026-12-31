---
name: run-test-phase
description: Guide one phase of an authorised security test (web and interfaces, network, identities, cloud accounts, or what an attacker reaches afterwards) with what to settle, cover, record and stop for. Use only when a written permission is recorded and a test is planned under it. A program refuses, and this skill with it, when no permission covers the test now. It gives no commands, payloads or ways to avoid detection.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *)
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: security
  emberdoor.io: "planned test, phase -> checklist of the phase or a refusal, rows of test-findings"
license: Apache-2.0
---

# One phase of an authorised security test

## First, always

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/test-phase.mjs" --phase <phase> --test <row id>
```

The phases are `web-api`, `network`, `identity`, `cloud-tenant` and `post-exploitation`.

**On 1 or 2, stop.** Show the reasons and name the skill that solves them: `authorise-security-test` for a permission or a planned test,
`write-engagement-rules` when nothing was agreed yet. Do not describe the phase from memory, not even in general, and not because it is urgent.

## On 0

1. Read aloud the stop rules and who to call. Ask the tester to confirm them.
2. Go through "Settle first". An open question is asked to the owner of the systems before the phase begins.
3. For `cloud-tenant`, the user opens the provider's pages again: the printed rules carry the day they were read.
4. Follow "Cover" with the tester, one line at a time. The tester chooses and runs the tools. A command run from here goes through the gate
   `guard-engagement` of `emberdoor-core`, which writes it down.
5. Write each finding as a row of `test-findings` when it is found, and each line of "Cover" that was left out, with the reason.
6. When a stop rule is met, stop, help the tester to call the first name, and set the planned test to `stopped` with the reason.
7. At the end go through "Hand on", then use `write-engagement-rules` for the report.

## Limits

- No command line, no exploit, no payload, no list of passwords, no way to stay unseen. When asked, say that this plugin holds the process
  and the evidence, and that the testers bring their own tools and knowledge.
- Never move to a system the permission does not name, also when it is reachable.
- Never copy real data as a proof. A count or the name of a field is enough.
- Run the program again after a pause, on another day and before each new phase: a permission can end or be taken back.
