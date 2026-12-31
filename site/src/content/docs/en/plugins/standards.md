---
title: emberdoor-standards
description: "Find the files that still cite a withdrawn edition of a standard, with a list of standards and EU acts that says when each entry was last read."
sidebar:
  order: 16
last_reviewed: "2026-12-25"
---

`emberdoor-standards` is **incubating** and off by default. It answers two questions: which of your files still
cite an edition that its publisher has withdrawn, and which entries of the list must be read again.

Both checks end the same way: **0** nothing to report, **1** there is something to look at, **2** it could not
be measured. A 2 is never a pass.

## Find old editions in your files

Skill `/emberdoor-standards:check-editions`, or the script alone, from the root of your project:

```bash
node <plugin folder>/scripts/find-old-editions.mjs --root . docs
```

It prints the file, the line and the newer edition. A folder you name is read whole. With no folder it reads
the files git knows in the project; the last line names what git ignores, which is outside that scope.

Only plain text is read, in UTF-8 or UTF-16. Every other file is named and the answer is 2: Word, PDF and image
files, files above 16 MB, a repository inside the project, a link that leads out of it, a file that is gone.

Add `--allow images` when you have looked at the images, or know that they cite nothing. The answer can then be 0,
and the last line still says how many were not read. An image is recognised by its whole content, not by its name:
a file cut short, or with something after its end, is not one. TIFF stays a 2.

Every citation of a withdrawn edition is a finding, also when the line says that it was withdrawn or replaced:
the words may mean something else, such as a certificate. Those lines are printed as a second group, to be read.

One group is printed and is not a finding:

- **A newer edition exists.** The publisher has not withdrawn the older one, and a law or a contract may name
  it. EN 301 549 V3.2.1 is an example: V4.1.1 is published, and on 24 December 2026 the Official Journal
  named V3.2.1 for the Web Accessibility Directive.

Add `--all` to see who cites each entry of the list, the current editions too.

A newer edition is another document. Clause numbers move, so changing the year alone can make a text wrong.

### Keep a citation on purpose

Write an exception by hand in `.emberdoor/overrides.json`, where the overrides of the gates are:

```json
{"overrides":[{"gate":"old-edition:iso-27001-2013","reason":"the contract of 2016 names it","expires":"2027-06-30"}]}
```

After `old-edition:` comes the `id` of the entry in the list. The exception holds for every citation of that
edition in the project, until its last day. Without a reason or a last day it excuses nothing. What it excuses
is still printed, and the last line counts it: `excused by hand: 1`.

Whether it has ended is judged on the real day. `--on` only chooses the day the editions are judged on, and when
that is not today the last line says so.

When a run has both findings and something it could not measure, it exits 2 and the findings are still printed.

## The list

The list is `data/standards.json` in the plugin. Each entry has the number, the edition, the title, the
publisher, the status, the publisher's address, the day it was read and the day it must be read again.
`withdrawn` is written only when the publisher says so.

```bash
emberdoor.mjs register check standards --file <plugin folder>/data/standards.json
```

This names an entry with no source, an entry past its day, two current editions of one standard, and a law
that points at no control. A law is held by a jurisdiction pack of
[emberdoor-legal](/en/plugins/legal/); the list only points at it.

To keep your own list, copy the file to `.emberdoor/registers/standards.json`, edit it, and pass it to the
search with `--catalogue`.

| What is read | Where |
|---|---|
| Editions and status of ISO standards | ISO Open Data, deliverables metadata, under the [ODC Attribution License](https://opendatacommons.org/licenses/by/1-0/) |
| Titles and dates of EU acts | the Publications Office of the European Union |
| Everything else | the publisher's own page, linked in each entry |

Contains information from ISO Open Data, which is made available under the
[ODC Attribution License](https://opendatacommons.org/licenses/by/1-0/). The ISO rows stay under that licence and are not
covered by the Apache License 2.0.

Standards are protected works. The list holds numbers, titles and our own short words, never the text of a
clause or a table of controls.

## Standard packs

The plugin also ships 25 packs, one for each standard or family: information security (ISO/IEC 27001, 27002, 27005,
27017, 27018, 27035, 27701), assurance (SOC 2, PCI DSS, NIST CSF), quality and engineering (ISO 9001, ISO/IEC 25010,
25012, 29119, 12207, 15288, 20000-1), continuity and risk (ISO 22301, 31000), artificial intelligence (`std-ai`),
environment, safety, energy and integrity (ISO 14001, 45001, 50001, 37001, 37301).

A pack applies only when you say that the standard is adopted, with a fact such as `adopts.iso27001` in the profile of
[emberdoor-legal](/en/plugins/legal/), whose engine reads the packs. The list of what is loaded:

```bash
emberdoor.mjs packs list
```

Two packs carry a check you can also run alone:

| Script | 1 when | 2 when |
|---|---|---|
| `scripts/check-card-numbers.mjs` | a number like a payment card number passes the Luhn check digit; only its last four digits are printed | a file was not read |
| `scripts/check-nfr-targets.mjs` | a non-functional `requirement.v1` has no measurable target | there is none to judge, or a file was not read |

- The texts of the ISO standards are sold and were not read. Every such control says so and is marked
  `unverifiedCitation`: it is our own check, not what a clause says.
- No person with a qualification has confirmed a pack, and none leads to a certificate.
- What a repository cannot show, such as accidents at work or the use of energy, stays `undetermined` with a question for
  a person. ISO 14001, 45001 and 50001 also need a fact about the site: `site.operates-premises` or `site.has-employees`.

## Records, flows and the set for an auditor

One set of records in `.emberdoor/ims/` serves every management system standard you adopted: scope, policies, objectives,
competence, audit programme, management reviews and nonconformities. `/emberdoor-standards:ims-setup` writes the empty
files and fills them in with you. The scripts below read them, and the registers of the other plugins. Run each one with
`node <plugin folder>/scripts/<name> --root .`.

A competence that already stands in the skills register of [`emberdoor-people`](/en/plugins/people/) is not written twice: the row of
`competence.json` has `evidenceIn: skills-register` and the id of the row in `skill`. A row held by an agent does not count.

| Script | What it answers |
|---|---|
| `ims-check.mjs` | Are the nine shared records there, complete and in date? |
| `flow-map-check.mjs --all` | Did the work leave its records? It prints a state for each of the 41 flows and the nine shared records. For one part, `--domain infra`: sdlc, product, infra, finance, customers, people, leadership. |
| `evidence-index.mjs --period 2026-01-01..2026-12-31` | For each control, which records does the period hold? Merged pull requests and releases come from exports that you save. |
| `gap-analysis.mjs` | For each control of the adopted standards: a record, a gap, a statement of a person, or an open question. |
| `soa-build.mjs --check` | Is every control of Annex A of ISO/IEC 27001 decided, and every one left out explained? |
| `evidence-pack.mjs --out <new folder>` | Five documents, copies of the records, and an index with a SHA-256 for each file. |

Each one ends with 0 when it finds no gap, 1 when it finds one, and 2 when something could not be read or when nothing was
measured: the report then begins with "NOTHING MEASURED". A question for a person is always printed, and beside something that
was measured it ends with 0: a 0 does not mean that a standard is met. When nobody confirmed the project profile, the report
begins with "DRAFT PROFILE".

The flow of a build looks for the results of four checks: the tests, weak code, weak dependencies and secrets. It knows the
exact names of the usual tools, such as `vitest`, `codeql`, `npm-audit` and `gitleaks`. It never guesses from the words of
another name: it asks, and you answer in `.emberdoor/config.json`. An empty list says that there is none:

```json
{ "standards": { "buildChecks": { "tests": ["shop-tests"], "weakCode": [], "weakDependencies": ["parts-watch"], "secrets": ["key-search"] } } }
```

The statement of a person about something a repository cannot show counts for one year at most. That is a default of Emberdoor,
not a rule of a standard.

For people who left, write their initials or their name in `joiners-leavers`, never a role: a role with two capitals, such as
"Sales Manager", is taken for a name. A login that is not in an export was removed or was written wrong, and flow F21 cannot tell
which: it asks when a line could be this person, and otherwise answers `evidence-complete`.

**No auditor has checked this material.** The five documents were written from the records and from public pages. No lead
auditor of ISO/IEC 27001 has looked at them, on a real organisation or on an invented one.

Emberdoor does not hold Annex A, because the text of the standard is sold. It knows the 91 numbers that a public file of NIST
names, which are not all. Write those of your own copy in `.emberdoor/ims/annex-controls.csv`, with the columns `id`,
`control` and `edition`. A number that no public file confirms is asked about every time. The folder for the auditor can name
people: look at it before you send it.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-standards@emberdoor
/plugin enable emberdoor-standards@emberdoor
```
<!-- gen:enable:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `check-editions` | `/emberdoor-standards:check-editions [folder or file]` | `/emberdoor-standards:check-editions docs` |
| `ims-setup` | `/emberdoor-standards:ims-setup [check]` | `/emberdoor-standards:ims-setup check` |

| Skill | Use it when | Input → output |
|---|---|---|
| `check-editions` | Use when someone asks "do our documents cite old standards", before a tender, a policy or a contract that names standards goes out, or when an entry of the list is past its day. Not for deciding whether a standard or a law applies, for assessing a project against one (emberdoor-legal compliance-scan), or for the text of a standard, which is a protected work. | project files + the dated standards list -> files that cite a withdrawn edition, entries to read again |
| `ims-setup` | Use when someone says "we want ISO 9001 or ISO 27001", "set up a management system", "prepare the management review" or "is our audit programme complete". Not for saying that a standard is met, for the text of a standard, or for a control-by-control assessment (emberdoor-legal compliance-scan). | project profile + answers of the person -> records in .emberdoor/ims/ and the list of what is missing |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `check-editions` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |
| `ims-setup` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(node *ims-start.mjs *)`, `Bash(node *ims-check.mjs *)`; Disallowed tools: `mcp__*` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Agents

<!-- gen:agents:start -->
This plugin has no agents.
<!-- gen:agents:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## What it does not do

- It does not say that a standard applies to you, that you meet one, or that you are certified.
- It does not see an edition cited without its year, a standard the list does not hold, or text packed inside
  another format.
- It does not read the publishers' pages by itself, because the terms of several forbid it: a person reads each one by the
  day in its entry. Only ISO Open Data and the version tags of eight public repositories are compared by a program.
- The list starts from the standards Emberdoor itself cites. It is not a complete list for any field.
