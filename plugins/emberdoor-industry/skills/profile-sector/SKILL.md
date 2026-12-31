---
name: profile-sector
description: Find which industry packs fit a project from its files and get the open questions answered by a person, with their name, the day and the reason. Use at the start of a project in health care, robotics, food, retail, finance or another regulated field, or when facts are unknown. Not for assessing a law (emberdoor-legal compliance-scan) or listing records (index-evidence).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs industry profile *) Bash(emberdoor.mjs industry packs)
disallowed-tools: mcp__*
argument-hint: "[--pack <id>] [--apply]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: industry
  emberdoor.io: "project files + a person's answers -> .emberdoor/compliance/profile.json"
license: Apache-2.0
---

# Profile the industry of a project

A file can suggest an industry. Only a person knows what the product is for.

1. Run `emberdoor.mjs industry profile`. It names the packs the files suggest, each unknown fact, the question behind
   it and who can answer.
2. Show the questions to the person, the ones with evidence first. Say what you saw: "package.json names a FHIR
   library", not "this is a health product".
3. If a pack fits, give the line for `industry.packs` in the project's configuration. The person adds it.
4. Run it with `--apply`. The first time it makes a form, `industry/decisions/answers.json` in the state folder, with
   every answer empty. The person writes true or false, their own name, the day and, for a false, the reason
   in a few words. Do not fill it in for them, even when they said the answer in the chat: ask them to write it.
5. Run it with `--apply` again. Complete answers move into the profile.

| Result | Do this |
|---|---|
| 0 | Every fact has a value. Offer `index-evidence`. |
| 1 | List what is still open and who can answer. An unknown fact is not a "no". |
| 2 | Say what could not be read, or that no pack was chosen or suggested. |

## What this does not do

It never sets a fact by itself, and no pack found does not mean that no rule applies.

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it does not know `industry`, or says
that the plugin is not enabled, say so and stop: nothing was checked.
