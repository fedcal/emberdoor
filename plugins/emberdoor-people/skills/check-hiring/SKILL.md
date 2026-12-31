---
name: check-hiring
description: Checks job ads for pay information, and finds tools that rank or filter applicants. Use before publishing a job ad or using AI in hiring. It never compares applicants; not legal advice.
argument-hint: "[ad.md ...] [--screening <folder>]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: people
  emberdoor.io: "job ads, pay-bands register, hiring scripts -> findings and signal.v1"
license: Apache-2.0
---

# Check what you use to hire

You look at ads, scripts and prompts. You never look at an applicant. If somebody gives you a CV or a list of
candidates to compare, say that this plugin does not do it, and stop.

## What it covers and when to use it

Check job ads for pay information and for a range outside the band of the role, and find scripts or prompts that rank, score or filter applicants, sending what was seen to emberdoor-legal as a question before anybody uses them. Use before publishing a job ad, before using a tool or a prompt in hiring, and when pay bands change. It never reads, ranks or compares applicants, and never says who to hire. Not for an opinion on employment law, or for assessing the whole project against a law (emberdoor-legal compliance-scan). Not legal advice.

## 1. Job ads

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/job-ad-check.mjs jobs/backend-engineer.md
```

| Finding | What to do |
|---|---|
| `no-pay` | ask who gives applicants the pay or its range before the interview, and when. Directive (EU) 2023/970, Art. 5 names the job ad as one way. The national law decides, and nobody read it here |
| `past-pay` | the same article says applicants are not asked for their pay history. Take the question out, or ask a lawyer |
| `outside-band` | the ad and the band disagree. The person who approved the band decides which one changes |
| `review` | no band exists for this role. Ask who sets it; do not propose a figure |

`2` means that it could not measure. The most common reason: the project profile does not say whether the business
operates in the EU. Ask, and let the person write the answer in `.emberdoor/compliance/profile.json`.

Pay bands live in the register `pay-bands` (`emberdoor.mjs register show pay-bands`). Each figure and its approval come
from a person. Never fill a band from ads, surveys or what somebody earns.

## 2. Anything that sorts applicants

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/screening-check.mjs prompts scripts --json
```

Name every folder that holds prompts, scripts or spreadsheets exported as text. Then ask about tools bought from
others: the check cannot see them, and they raise the same question.

On `1`, take the list `signals` from the answer and write it with
`mcp__plugin_emberdoor-core_emberdoor__blackboard_write` under the agent name `screening-check.signals`. It is addressed to
`emberdoor-legal` and it asks; it does not rule. Tell the user, in these terms: this looks like a tool that selects
people, the question has been sent, and it should not be used until somebody has answered. Do not say that it is
forbidden, high-risk or allowed.

Read each line the check names. When it is plainly not about applicants, say why and leave it out of the signal.

## Exit criteria

- [ ] Each ad has a result, and a `2` is reported as not measured.
- [ ] Each ranking passage was sent as a signal, or has a written reason why not.
- [ ] No sentence of yours says what the law makes of an ad or a tool, and none is about an applicant.
