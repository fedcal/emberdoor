---
name: show-industry
description: Show what an industry expects a project to keep - whether an industry pack applies, the questions still open, each expected record with its owner role, and the dated law controls and standards it points at. Use when a project sells to consumers or belongs to a named industry, or when asking what records a shop should have. It looks for no record, classifies no product and never says a project meets anything. Retail and consumer is the one pack shipped. Not for assessing a law control (foundry-legal).
allowed-tools: Read Grep Glob Bash Write Edit
disallowed-tools: mcp__*
argument-hint: "[industry id]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  foundry.vertical: industry
  foundry.io: "project facts -> questions and expected records"
license: Apache-2.0
---

# What this industry will ask you for

## When not to use

Deciding whether a product, a price or a practice is lawful, or auditing a control. This lists; a
qualified person judges.

## Facts first

The facts live in `.foundry/compliance/profile.json`, one key per fact with `true` or `false`, for
example `"sector.retail": true`. A missing fact is unknown.

1. Show the pack with what is known.
2. Put each question it prints to the user, in their words.
3. Write only the answers the user gave. Never infer a fact from the code and never set `false`
   because nothing suggests otherwise. Unanswered stays absent.

```bash
node <foundry-core>/bin/foundry.mjs packs show industry/retail --profile .foundry/compliance/profile.json
```

`<foundry-core>` is the installed kernel plugin; in this repository it is `plugins/foundry-core`.
With no profile file, leave `--profile` out: every fact is then unknown.

## Report

Say whether the pack applies and which fact decided it, the open questions, each record with its
owner role and where it is looked for, how many records the scale hid, each reference, and then the
pack's scale notes and boundary as printed. A reference marked unresolved means the law pack is not
enabled: say so. Do not say a record exists or is missing: this command does not look.
