---
name: set-decision-rights
description: Write down who takes each type of decision, who is asked first, who steps in when that person is away and what an agent may decide alone, then compare it with the recorded decisions. Use when two people think a decision is theirs, when nobody does, when everything waits for one person, or before agents get more freedom. Never gives a right to anybody by itself. Not for permissions in software (emberdoor-dev identity-engineer), for open source governance (emberdoor-oss governance-architect), or for designing agent roles (design-role-fleet).
argument-hint: "[--check]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: business
  emberdoor.io: "types of decision -> decision-rights register, compared with docs/adr"
license: Apache-2.0
---

# Who decides what

`--check` runs step 3 only.

Where the documents of the project are reStructuredText, write the document as a Markdown draft and put it in place
with `doc-write.mjs` of the `docs-site` skill (`emberdoor-research`). Without that plugin, say that it is in Markdown.

## 1. Start from real decisions

Take the last ten decisions from `docs/adr/`, the tracker and the user. Group them into types: price, hiring, a new supplier, a
public statement, a release. Ten types are plenty.

## 2. One person each

One row of `decision-rights` for each type (`emberdoor.mjs register show decision-rights`). One accountable person: with two names,
nobody answers. The deputy is somebody else. `agentMayDecide` is `true` only when the user says so for that type, after you said
in one sentence what an agent could then do without asking. When there is no deputy, leave the field out, and say that the
decision waits when that person is away.

## 3. Compare with what happened

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/decision-rights-lint.mjs
```

A decision record joins in with one line, `decisionType: price`. `agent-decided` names an accepted record with no person behind it.
`somebody-else-decided` may mean that the register is wrong: ask before saying that a person was. A record with no type is counted
and not judged.

These rows name people. The file stays out of git unless the user decides otherwise. Give them the line for their ignore file, and
never edit it unasked.
