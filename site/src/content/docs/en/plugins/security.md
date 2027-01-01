---
title: emberdoor-security
description: "Defensive security operations: the alert queue, vulnerability triage, the record of an incident and the permission for an active test."
sidebar:
  order: 11
last_reviewed: "2026-12-24"
---

`emberdoor-security` is `incubating` and off by default. It holds the alert queue, the triage of reported
vulnerabilities, the record of an incident, the permission for an active test with a gate that reads it, and the records of a
security department. It contains no offensive tool and no exploit.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-security@emberdoor
/plugin enable emberdoor-security@emberdoor
```
<!-- gen:enable:end -->

## Triage your alerts

Run `/emberdoor-security:triage-alerts` with the alerts you saved or pasted. Each alert ends as `true-positive`,
`benign-true-positive`, `false-positive`, `duplicate` or `escalated`, with one line saying what was looked at.

First choose three limits under `security.alertQueue` in your project configuration: `maxOpenAgeHours`,
`maxFalsePositives` and `escalationMaxHours`. There is no default. Then:

```bash
emberdoor.mjs register check alert-queue
```

| Finding | Meaning |
|---|---|
| `open-too-long` | no disposition within your limit |
| `disposed-without-evidence` | closed with nothing that says why |
| `rule-needs-tuning` | the same rule was a false positive more often than your limit, with no change recorded |
| `escalation-incomplete` | missing who has it, what is affected, what was collected or what was not done |
| `escalation-unanswered` | escalated longer ago than your limit, with no incident record and not closed |

The check exits 0 when clean, 1 with findings and 2 when it cannot measure.

For every check of this plugin: when a run has both findings and something it could not measure, it exits 2 and the findings are still printed.

## Sort reported vulnerabilities

A scanner report or a provider notice lists many entries. `/emberdoor-security:triage-vulnerabilities` puts each one in one
of three groups: can be reached, nobody knows yet, cannot be reached. The last one needs evidence, a reason and a day to
look again; when the evidence is gone or the day has passed, the row counts as "nobody knows yet".

It covers hosts, operating-system packages and edge devices. Dependencies of your own code belong to the
`supply-chain-guardian` agent of `emberdoor-dev`.

You download two public lists and record each copy, with the last day you trust it, in the register
`vulnerability-snapshots`. Nothing is downloaded for you:

- [KEV](https://www.cisa.gov/known-exploited-vulnerabilities-catalog), the CISA catalogue of vulnerabilities known to be
  exploited, as JSON;
- [EPSS](https://www.first.org/epss/data), the FIRST estimate of the probability of exploitation in the next 30 days, as
  CSV. Keep the `.csv.gz` file as it is: a cut one does not open, while a cut plain file looks like a shorter list.

The date written inside each list counts, not the day you downloaded it. A list older than 7 days gives exit 2, whatever
last day you recorded. Change the limit with `maxKevAgeDays` and `maxEpssAgeDays` under `security.vulnerabilityLists`;
the answer prints the limit in use. When CISA publishes nothing for more than 7 days, a copy downloaded today gives 2 as
well: raise the limit if you accept that.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/triage-vulnerabilities.mjs"
```

| Exit | Meaning |
|---|---|
| `0` | each row has an answer with evidence, or a person and a day for finding it |
| `1` | findings, for example `answer-without-evidence`, `nobody-has-it`, `exploited-and-nobody-looked` |
| `2` | could not measure: no rows, or a list that is absent, too old, undated, cut or unreadable |

Rows are ordered by known exploitation, public exposure and EPSS probability; one with no EPSS score stands before those
that have one. Every row says whether the machine is publicly exposed, also when the answer is "not reachable": read that
answer twice on an exposed machine. The CVSS score is printed with its suffix
(`CVSS-B` when it has none) and changes neither the order nor the severity: a person writes the severity and says what
it rests on. With `--json` you also get a `finding.v1` for each reachable row still open.

## Keep the record of an incident

`/emberdoor-security:record-incident` writes while people act: when the first sign was seen and when a person knew, who
leads, a timeline of facts with their source, the decisions with a name and a reason, the evidence with its `sha256` and
the hands it passed through, and who has to be told. It changes no system and sends nothing.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-incident.mjs" --incident inc-1
```

| Exit | Meaning |
|---|---|
| `0` | nothing to look at in what was recorded. It prints how long is left for each notification |
| `1` | findings, listed below |
| `2` | could not measure: a register, a limit, the file of closed days or the moment somebody knew is absent, or a date cannot be right. The deadlines are still printed |

| Finding | Meaning |
|---|---|
| `gap-in-timeline` | longer than your limit with nothing recorded, from the first sign to the closing or to now |
| `evidence-without-hash`, `evidence-changed` | no fingerprint, or a copy that no longer has it |
| `custody-broken` | somebody handled an item while another person had it |
| `erased-before-saved` | a restart, a reinstall or a wipe before memory and processes were saved |
| `not-judged-by-a-person` | nobody has said whether a notification applies. It prints when its period would end |
| `deadline-missed`, `sent-late` | past its moment and not sent, or sent late with no reason |
| `later-than-the-text` | `dueBy` is later than the moment counted from the law. The earlier one is used until a person settles it |

Choose two values under `security.incidents` in your project configuration, neither has a default:
`maxTimelineGapMinutes`, and `regimes`, the rules that could concern you:

| Value | Periods | Read on 24 December 2026 in |
|---|---|---|
| `gdpr` | 72 hours after becoming aware, to the supervisory authority; without undue delay to the people concerned, when the risk to them is likely to be high, and to the controller, when you process the data for somebody else | [Regulation (EU) 2016/679, Articles 33 and 34](http://publications.europa.eu/resource/celex/32016R0679) |
| `nis2` | 24 hours after becoming aware for the early warning and 72 hours for the notification; one month after the notification for the final report. If the incident is still going on then: a progress report by that day, and the final report within one month of handling it | [Directive (EU) 2022/2555, Article 23(4)](http://publications.europa.eu/resource/celex/32022L2555) |
| `sec` | four business days after the incident is determined to be material, counted in New York and ending at 17:30 there. Needs `businessHolidays`, a file of the days the office is closed | [Form 8-K, General Instruction B.1](https://www.sec.gov/files/form8-k.pdf) and the [SEC's page on filing dates](https://www.sec.gov/submit-filings/filer-support-resources/how-do-i-guides/determine-status-my-filing) |
| `none` | no rule could concern you | |

A period is counted from the moment itself, in the time zone of the rule: writing the same moment in UTC or in your own
time gives the same deadline. A month with no known time zone takes the earliest day it can fall on. Each notice closes
only its own kind. One dated before the moment it counts from, or more than 300 days after it, gives exit 2. The same
holds for a `dueBy` more than 300 days after somebody knew: a wrong year is the likeliest slip.

The check computes and never rules. Whether a period applies is judged by a person, with a lawyer where needed. National
law was not read: another moment, from a law, a contract or an insurer, goes in `dueBy` with its source.

If you already have a written procedure for incidents, check that it saves memory before a step that erases it, such as a
reinstall, a restart or a new image of the disk. The order follows
[RFC 3227, sections 2.1 and 2.2](https://www.rfc-editor.org/rfc/rfc3227.txt):

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-ir-runbook.mjs" runbooks/incident.md
```

`0` means that memory is saved first or that nothing erases it, `1` names each step that erases it too early, `2` means that
no step was recognised, that one step says both, or that the file could not be read. It knows English words, and it does
not know which machine a step is about.

To see a whole incident go by before you have one, run the rehearsal from a copy of the repository. It is invented, from
the first sign to the final report, and prints what the check answers at each step:

```bash
REHEARSAL=show node --test plugins/emberdoor-security/test/incident-rehearsal.test.mjs
```

While the incident may still be going on, do not restart or reinstall a machine: that erases what shows who was there
([RFC 3227](https://www.rfc-editor.org/rfc/rfc3227.txt), sections 2.1 and 2.2). The review afterwards is
`/emberdoor-quality:postmortem`.

## Record the permission for an active test

Before anybody prepares a scan or a penetration test, run `/emberdoor-security:authorise-security-test`. It copies the
signed document into the register `test-authorisations` and the planned test into `security-tests`, then compares them:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-test-authorisation.mjs" --test test-1
```

| Exit | Meaning |
|---|---|
| `0` | the permission covers this test. It prints, also with `--json`, when to stop, whom to call and what is forbidden |
| `1` | not covered, with every reason |
| `2` | could not tell: no permission, no planned test, an unreadable file, or a doubt only the owner can settle. It is not a permission |

A test is covered only when all of this holds:

- the permission is in force and was not withdrawn, here or in another row for the same document. A withdrawal with no
  `sha256` withdraws every row of that file;
- its window is at most 366 days long (a longer one gives exit 2), is not over, and the whole test is inside the window, the allowed days and the allowed hours of the place;
- the signed file is there and has the recorded `sha256`;
- the activity is one the document names;
- every target is inside something written in scope and touches nothing written out of scope;
- the owner, the tester and the emergency contact are recorded, with the rule that stops the test and, for hosted
  systems, what the provider said.

Targets are addresses, blocks, full host names or web addresses. What can be read in two ways gives exit 2: a wildcard, a
range such as `192.0.2.1-20`, a host written as a number, a path with `..`, a time zone such as `BST` instead of
`Europe/London`. An exclusion begins with what it is:

| Exclusion | What it keeps out |
|---|---|
| `host:pay.example.com` | that name and the names below it |
| `address:192.0.2.10` | that address |
| `range:192.0.2.8/29` | the block |
| `path:/payments` | that path on any web target |
| `path:https://shop.example.com/payments` | that path on that host |

Names are never looked up. When a target is a name and an exclusion is an address, or one is version 4 and the other
version 6, the check answers 2 until the owner's reply is recorded in `addresses`, for example
`shop.example.com = 192.0.2.3`, with who gave it. Replies are followed from one to the next, so an excluded machine stays
excluded under its other names and addresses. Two different names are taken as two systems, with a note: ask the owner
when they may be one machine.

An exclusion wins wherever it is written, also in another row of the same document. The words of `prohibited` can refuse a
target and never clear one:

- a target named there is refused;
- any other system, range, pattern or path named there gives exit 2, unless it is also in `outOfScope` and the sentence
  can be read in one way only. "198.51.100.5 to 198.51.100.9" cannot: write a range as blocks in `outOfScope`;
- a name of one word or a description, such as "the staging server" or "the first eight addresses", is not recognised. A person reads the sentence, which is printed with
  every clean answer.

The time is that of your computer, and there is no option to judge at another time.

The check runs when you or the skill call it. It does not say that
the signature is genuine, that the signer had the right to sign, or that a test is lawful: a person reads the document,
and a lawyer where needed.

These registers name people and say where systems are weak: keep `.emberdoor/registers/` out of git, as
[Registers](/en/reference/registers/) explains.

## The gate on active tests

The gate is part of the kernel, `emberdoor-core`: it works also when this plugin is off. Its hook reads each shell command in a session. A command that starts a known testing program is refused, unless a
planned test, covered by its permission, has begun, is not over and holds every target in the command. Each covered run is written in
`.emberdoor/audit/actions.jsonl` with the id of the permission. The line holds the words of the testing program only, with `***` in the place of
a password, a cookie, a header or a value of a web address.

It judges what a command runs, not what it mentions:

1. It finds the program that is really started, behind the wrappers it knows, such as `sudo`, `timeout`, `docker run` or `npx`.
2. A text handed to something that runs it, such as `sh -c`, `ssh host "…"` or a pipe into a shell, is read the same way. So is the input of a shell
   or an interpreter opened with no command, by `sudo -s`, `su`, `wsl`, `docker run -i` or `ssh host` as well. A variable is read
   when the same command gives its value once. A text that cannot be read is refused when the command names a testing program.
3. A name that is only a file, an argument or a text is no reason to refuse: `pytest -k nmap -x` and `npx eslint src/nmap --fix` pass.

For a testing program, what the gate cannot read is refused: an option it does not know, a variable, targets from a file, an `nmap` script that
is not on its short list, and a run after `sleep`, `at` or `watch`. Every run of
`nuclei` needs a permission for `exploitation`, whatever it selects, unless it only updates itself (`nuclei -update-templates`): its documentation, read on 31 December 2026
([running](https://docs.projectdiscovery.io/opensource/nuclei/running), [FAQ](https://docs.projectdiscovery.io/opensource/nuclei/faq)), calls no tag, severity
or folder of templates harmless. So a client who allows only a look cannot be served with `nuclei`: the signed document has to allow
`exploitation`, or another program does the look.

A command that names a testing program is also refused when it is longer than 64,000 characters, starts more than 50 different runs, or takes too much work
to read. The message says which. This holds also when the permission is there: split the command, and write a long
text to a file with the Write tool.

A script that has the name of a testing program gets the same answer whether it is given to its interpreter or started by its path: `python3 sqlmap.py`
and `./sqlmap.py`. So a script of your own called `tools/hydra.py` is refused too, with the reason: if it is not the testing program, give it a name of its own; if it is, write the permission.

It has no override, and `enforcement` does not change it. For an exercise lab on an isolated network, write
`"testAuthorizationGate": {"disabled": true, "reason": "…", "since": "YYYY-MM-DD"}` in `.emberdoor/config.json`: each run is then recorded
with that reason, a command too long or too much work to read gets one line that says so, nothing is refused as long as the line can be written, and each session and `emberdoor doctor` say that the gate is off, since when, and how many runs were recorded.

It is a seatbelt. It does not see:

- a renamed program, a script file or a make target that starts one, a name put together from pieces, or an image or service under another
  name;
- a wrapper that is not in its list, and the words a project hands to its own program, such as `cargo run -- nmap …`;
- a program started by code in a language it does not read, or through a library of one it does;
- a program started from inside another one that has a shell of its own, such as `psql` or `less`, or in a new terminal window;
- a difference between shells: a text for another system, as in `ssh host "…"`, is read as `sh` reads it, also when Windows or `fish`
  answers there;
- a general program such as `curl`, and what you type outside Claude Code;
- the end of a run: the hours are judged when the command is given, and a long run, or one that waits in a way the gate does not know, can go
  on after them;
- a redirection that leads a covered program to another system. Options that switch it on are refused, defaults are not known;
- a permission somebody wrote by hand: whoever can write in the project can write the register.

## Agreeing on a test, and reporting it

- `/emberdoor-security:write-test-rules` drafts the document two sides sign, with every section of NIST SP 800-115 Appendix B. A draft
  permits nothing. Afterwards it writes the report, with the command, the time and the system of each finding.
- `/emberdoor-security:run-test-phase` guides one of five phases with what to settle, cover, record and stop for. It says nothing while no
  permission covers the test. It holds no commands and no payloads.

## The work of the department

| Skill | What it does |
|---|---|
| `plan-security-programme` | puts the open security risks and serious findings of every department in one order, with a decision and a person |
| `check-cloud-and-cryptography` | compares a saved plan or export with what you forbid, and lists every algorithm your source names |
| `check-detection-rules` | checks Sigma rules and their ATT&CK tags against a copy you saved |
| `rehearse-an-attack` | records a hunt in saved logs, a tabletop exercise (also as a `review.v1`, with a `plan.v1` for the missing steps), and what detection saw of an authorised test |

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `alert-triager` | `haiku` | `low` | 40 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `alert-triager` | Use when saved security alerts from a host, pipeline or provider have no disposition. Each gets one, with the line of evidence, and real ones are escalated. Do not use to write detection rules, run an incident, or probe a system. | `handoff.v2` → `.emberdoor/blackboard/<wave>/alert-triager.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `authorise-security-test` | `/emberdoor-security:authorise-security-test` (no arguments) | `/emberdoor-security:authorise-security-test` |
| `check-cloud-and-cryptography` | `/emberdoor-security:check-cloud-and-cryptography` (no arguments) | `/emberdoor-security:check-cloud-and-cryptography` |
| `check-detection-rules` | `/emberdoor-security:check-detection-rules` (no arguments) | `/emberdoor-security:check-detection-rules` |
| `plan-security-programme` | `/emberdoor-security:plan-security-programme` (no arguments) | `/emberdoor-security:plan-security-programme` |
| `record-incident` | `/emberdoor-security:record-incident [incident-id]` | `/emberdoor-security:record-incident inc-1` |
| `rehearse-an-attack` | `/emberdoor-security:rehearse-an-attack` (no arguments) | `/emberdoor-security:rehearse-an-attack` |
| `run-test-phase` | `/emberdoor-security:run-test-phase` (no arguments) | `/emberdoor-security:run-test-phase` |
| `triage-alerts` | `/emberdoor-security:triage-alerts` (no arguments) | `/emberdoor-security:triage-alerts` |
| `triage-vulnerabilities` | `/emberdoor-security:triage-vulnerabilities` (no arguments) | `/emberdoor-security:triage-vulnerabilities` |
| `write-test-rules` | `/emberdoor-security:write-test-rules` (no arguments) | `/emberdoor-security:write-test-rules` |

| Skill | Use it when | Input → output |
|---|---|---|
| `authorise-security-test` | Use before anybody prepares a scan, a penetration test or any test that touches a running system, and when someone asks "may we test this". Without a covered test it stops. It prepares no test, runs none and contacts nothing. Not for reviewing source code or saved files, which need no permission. | signed document, planned test -> test-authorisations and security-tests registers, covered or not with reasons |
| `check-cloud-and-cryptography` | Use for a cloud posture review, before applying a plan, or when somebody asks which cryptography a project uses. It reads files only, never an account. | saved plan or export, source tree -> forbidden settings, inventory of cryptography, exit codes |
| `check-detection-rules` | Use when detection rules are written, imported or changed, or when a new ATT&CK release comes out. It reads files only, downloads nothing and runs no rule. Not for judging whether a rule catches what it promises, and not for triaging the alerts it fires. | Sigma rules, saved ATT&CK release -> findings per rule file |
| `plan-security-programme` | Use when security work is spread over several reviews, when somebody asks what to fix first or which risks we accept, and before a planning meeting. It decides nothing for the user and does not look for new problems. | risk.v1, finding.v1, review.v1 on the blackboard -> register security-programme, ordered list with exit code, plan.v1 |
| `record-incident` | Use when an account, a machine or data may be in the wrong hands, when somebody asks "do we have to report this", or to put a finished incident in order. It changes no system, sends nothing and never decides whether a notification is due. Not for an outage with no sign of an intruder, and not for the review afterwards, which emberdoor-quality's postmortem does. | what people saw, decided and collected -> incidents, incident-timeline, incident-evidence, evidence-handling and incident-notices registers, gaps and deadlines |
| `rehearse-an-attack` | Use for threat hunting, incident exercises and purple teaming. It attacks nothing and replays nothing on a system. | saved logs, incident runbook, findings and alerts -> hunt, exercise and detection records with exit codes, review.v1 and plan.v1 of an exercise |
| `run-test-phase` | Use only when a written permission is recorded and a test is planned under it. A program refuses, and this skill with it, when no permission covers the test now. It gives no commands, payloads or ways to avoid detection. | planned test, phase -> checklist of the phase or a refusal, rows of test-findings |
| `triage-alerts` | Use when alerts arrive and nobody can tell the ignored ones from the judged ones. Defensive only, it reads saved alerts and logs, changes nothing and probes nothing. Not for writing detection rules or running an incident. | saved alerts -> alert-queue register, escalations as handoffs |
| `triage-vulnerabilities` | Use when a scanner report, a provider notice or an advisory arrives and nobody can tell which entries matter. It scans nothing, downloads nothing and changes no machine. Not for dependencies of your own code, which emberdoor-dev's supply-chain-guardian triages. | saved vulnerability report, saved KEV and EPSS lists -> vulnerabilities register, three groups, finding.v1 for what can be reached |
| `write-test-rules` | Use before a penetration test or a red-team exercise is agreed, when somebody asks for rules of engagement, and when a test ends. It signs nothing, permits nothing and runs no test. | answers of the two sides, record of the runs -> test-rules and test-findings registers, document to sign, report |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `authorise-security-test` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `check-cloud-and-cryptography` | `sonnet` | `low` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `check-detection-rules` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `plan-security-programme` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`, `mcp:blackboard_write` |  | no |
| `record-incident` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `rehearse-an-attack` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`, `mcp:blackboard_write` |  | no |
| `run-test-phase` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)` |  | no |
| `triage-alerts` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `mcp:blackboard_write`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `triage-vulnerabilities` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `write-test-rules` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Never

It never claims that a system is secure, monitored or free of compromise. A clean check does not say a disposition
is correct or that every alert reached the queue. It never scans, tests or contacts a machine, and never writes or signs
a permission.

Not there yet: proof of the day a KEV or EPSS copy was downloaded, and detection rules of its own.
