---
title: emberdoor-legal
description: A compliance engine driven by pluggable jurisdiction packs, plus privacy, AI governance, accessibility conformance and licensing analysis.
sidebar:
  order: 8
last_reviewed: "2026-12-08"
---

:::caution[Automated technical assessment. Not legal advice.]
A jurisdiction pack is a machine-readable checklist written by engineers. It is not a statement of
law, it is not exhaustive, and it is not a substitute for a qualified lawyer or a data protection
officer. Every pack in this repository ships with `lastReviewed: null`: no qualified person has confirmed
its controls against the official texts. Software read some of those texts, as the tables below say. The
engine is required to surface this in every report.
:::

`emberdoor-legal` separates **data** from **reasoning**. The controls live in JSON packs; the
judgement lives in the agents. Adding a country means dropping one JSON file into `packs/` — no
agent, skill or code change.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-legal@emberdoor
/plugin enable emberdoor-legal@emberdoor
```
<!-- gen:enable:end -->

With `emberdoor-business` enabled, the skill `entity-register` starts only on work that a person accepted: `/emberdoor-business:open-engagement`
writes down who asked, what for and until when. Without it it goes on, and says in one line that the work is not tied to an engagement.

## When to install it

- The product processes personal data and nobody has traced where it enters, flows, is stored,
  replicated, logged and deleted.
- An AI feature is being shipped and the organisation's role — provider, deployer, integrator —
  has never been classified.
- An accessibility conformance claim has to be made publicly and someone needs to decide what can
  honestly be claimed from the evidence available.
- Dependency licences have never been inventoried, or a copyleft term may have been triggered.
- You are building for the Italian or European public sector, where the obligations are explicit.

## When not to use it

- Do not use it as a substitute for legal counsel. It produces evidence and gaps, not opinions of
  law.
- Do not use it to claim compliance. Packs only state what must be *shown*; no pack asserts that
  something *is* compliant.
- Technical accessibility testing and fixing belong to `accessibility-engineer` in `emberdoor-dev`.
  This plugin handles the conformance claim, its scope and its honesty.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `accessibility-compliance-analyst` | `opus` | `high` | 90 | all tools except `Write`, `Edit`, `NotebookEdit` | memory: project |
| `ai-governance-analyst` | `opus` | `high` | 100 | all tools except `Write`, `Edit`, `NotebookEdit` | memory: project |
| `compliance-engine` | `opus` | `high` | 120 | all tools except `Write`, `Edit`, `NotebookEdit` | memory: project |
| `contract-reviewer` | `opus` | `high` | 40 | all tools |  |
| `entity-records-preparer` | `sonnet` | `medium` | 40 | all tools |  |
| `licence-analyst` | `opus` | `high` | 100 | all tools except `Write`, `Edit`, `NotebookEdit` | memory: project |
| `privacy-engineer` | `opus` | `high` | 100 | all tools except `Write`, `Edit`, `NotebookEdit` | memory: project |

| Agent | Use it when | Writes |
|---|---|---|
| `accessibility-compliance-analyst` | Use for the legal side of accessibility as distinct from technical testing — determine the scope of a conformance claim, decide what may honestly be claimed from the evidence available, draft accessibility statements and conformance reports for procurement (EN 301 549, Section 508 style reports), map WCAG success criteria to the instruments that reference them, and identify where a claim would overstate what was tested. Use before publishing an accessibility statement, before answering a tender accessibility section, or when a complaint or enforcement contact arrives. Do not use to run an accessibility audit, to fix markup, or to substitute for testing with disabled users. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/accessibility-compliance-analyst.json` |
| `ai-governance-analyst` | Use to govern AI features inside a product — classify the system and the organisation's role (provider, deployer, integrator), determine transparency and disclosure duties, verify human oversight is real rather than nominal, check data governance for training data and prompts, confirm evaluation and monitoring records exist and are current, and assemble the documentation trail a regulator, an enterprise customer or an insurer will ask for. Use before shipping an AI feature, before answering an AI section in a security questionnaire, or when an AI output causes a complaint. Do not use to evaluate model quality, to tune prompts, or to decide whether a system is legally high-risk. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/ai-governance-analyst.json` |
| `compliance-engine` | Use to assess a codebase against jurisdiction packs and emit one compliance-check.v1 per control. Determines which packs apply from project characteristics, evaluates each control's appliesWhen predicate against a project profile, gathers evidence from the repository, and returns compliant/partial/non-compliant/not-applicable/undetermined with citable evidence. Use when someone asks "are we GDPR/AI Act/SOC 2/WCAG compliant", before a security questionnaire, before a tender, or after a material architecture change. Do not use to draft contracts, to give legal advice, or to decide whether a legal threshold is met. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/compliance-engine.json` |
| `contract-reviewer` | Use to read one contract draft against the user's own playbook and return a review.v1 whose findings each quote the clause and name the playbook topic. Do not use without a playbook, for the dates of signed contracts (keep-contracts), for code against a law (compliance-engine), or for a legal opinion. | `review.v1` → `.emberdoor/blackboard/<wave>/contract-reviewer.json` |
| `entity-records-preparer` | Use to record a business's legal entities, officers, addresses and statutory dates, each from the extract it came from. Do not use for contracts, tax returns, filing or signing, or to check code against a law (compliance-engine). | `handoff.v2` → `.emberdoor/blackboard/<wave>/entity-records-preparer.json` |
| `licence-analyst` | Use for open-source licence and IP hygiene — build the dependency licence inventory, reason about compatibility between permissive, weak copyleft, strong copyleft and network copyleft terms, determine which obligations are actually triggered by how the software is conveyed (distributed binary, container image, SaaS, embedded device), produce attribution and NOTICE output, use the SBOM as evidence, and check contributor IP through CLA or DCO. Use before a release, before a funding or acquisition diligence, when adding a dependency with an unfamiliar licence, or when a customer asks for a licence report. Do not use to opine on infringement, to interpret a licence in a dispute, or to choose a licence for a business. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/licence-analyst.json` |
| `privacy-engineer` | Use for data protection by design in the code, not on paper — trace where personal data enters, flows, is stored, replicated, logged and deleted; map each purpose to a lawful basis; check that retention and erasure are executed by a mechanism rather than described in a document; verify subject-rights endpoints for access, erasure and portability actually cover every store; check consent capture and withdrawal, legitimate interest assessments, international transfers and logging that leaks personal data. Use before a launch that touches personal data, when writing a DPIA, or when a data subject request cannot be fulfilled. Do not use to draft a privacy policy for publication or to decide whether a legal basis is legally sound. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/privacy-engineer.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `accessibility-statement` | `/emberdoor-legal:accessibility-statement [--instrument en301549\|section508\|wcag] [--scope path-or-url-pattern] [--audit-existing]` | `/emberdoor-legal:accessibility-statement --instrument en301549 --scope https://example.com/app/*` |
| `compliance-scan` | `/emberdoor-legal:compliance-scan [--packs eu,it,global-baseline] [--profile path] [--theme privacy\|ai\|accessibility\|licensing] [--dry-run]` | `/emberdoor-legal:compliance-scan --packs eu,it,global-baseline --theme privacy` |
| `entity-register` | `/emberdoor-legal:entity-register [entity name]` | `/emberdoor-legal:entity-register "Example S.r.l."` |
| `keep-contracts` | `/emberdoor-legal:keep-contracts [contract file] [--check]` | `/emberdoor-legal:keep-contracts contracts/hosting.md` |
| `licence-audit` | `/emberdoor-legal:licence-audit [--conveyance saas\|binary\|container\|onprem\|library] [--notice-only] [--fail-on copyleft\|unknown]` | `/emberdoor-legal:licence-audit --conveyance saas --fail-on copyleft` |
| `privacy-review` | `/emberdoor-legal:privacy-review [path] [--flow entry\|storage\|logs\|deletion\|rights\|transfers] [--store-inventory-only]` | `/emberdoor-legal:privacy-review src --flow deletion` |
| `review-contract` | `/emberdoor-legal:review-contract <contract file> [--buying\|--selling]` | `/emberdoor-legal:review-contract drafts/supplier-agreement.md --buying` |

| Skill | Use it when | Input → output |
|---|---|---|
| `accessibility-statement` | Use before publishing or refreshing a statement, before a tender accessibility section, or after an accessibility complaint. Not legal advice. | audit evidence -> conformance claim + accessibility statement draft |
| `compliance-scan` | Use when asked whether a project is compliant with GDPR, the EU AI Act, SOC 2, WCAG or any packaged framework, before a tender or a security questionnaire, or after a material architecture change. Not legal advice. | project + packs/*.json -> compliance-check.v1[] + gap report |
| `entity-register` | Use when someone asks "what does my company have to file", "when are the accounts due", after a company is formed, moved or closed, or when a new country is added. It files and signs nothing. Not for contracts, for tax returns or for checking code against a law (compliance-scan). Not legal advice. | register extracts + official pages read today -> legal-entities.json and rows of obligations.json, checked |
| `keep-contracts` | Use when a contract is signed, when someone asks "what renews soon", "can we still cancel this" or "which law applies", and once a month as a sweep. It gives no notice, signs nothing and does not say what a clause means. Not for reading a draft against your positions (review-contract), for suppliers' data and prices (emberdoor-procurement keep-vendors), or for company filings (entity-register). Not legal advice. | signed contracts -> contracts.json and rows of obligations.json, checked |
| `licence-audit` | Use before a release, before funding or acquisition diligence, when adding a dependency with an unfamiliar licence, or when a customer asks for a licence report. Not legal advice. | lockfiles + artefact -> SBOM + licence inventory + conflicts + NOTICE draft |
| `privacy-review` | Use before launching a feature that touches personal data, when writing or updating a DPIA, when a data subject request cannot be fulfilled, or when preparing a record of processing activities. Not legal advice. | codebase -> store inventory + data flow map + compliance-check.v1[] |
| `review-contract` | Use before signing a supplier or customer agreement, or when a counterparty sends its own paper. Stops when there is no playbook. It never says a clause is valid, lawful or enforceable, and it drafts nothing to sign. Not for the dates of signed contracts (keep-contracts) or for checking code against a law (compliance-scan). Not legal advice. | contract text + contract-playbook register -> review.v1, checked |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `accessibility-statement` | `opus` | `high` | you or Claude | Disallowed tools: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:accessibility-compliance-analyst` | yes |
| `compliance-scan` | `opus` | `high` | you or Claude | Disallowed tools: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:compliance-engine` | yes |
| `entity-register` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |
| `keep-contracts` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |
| `licence-audit` | `opus` | `high` | you or Claude | Disallowed tools: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:licence-analyst` | yes |
| `privacy-review` | `opus` | `high` | you or Claude | Disallowed tools: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:privacy-engineer` | yes |
| `review-contract` | `opus` | `high` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs notice check *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/contract-review-check.mjs *)`, `mcp:blackboard_write` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Skill flags worth knowing

`compliance-scan` forks into the `compliance-engine` agent (`context: fork`). `--dry-run` validates
the packs themselves: `controlId` uniqueness, the `theme` and `severity` enums, and any profile fact a
pack references that is not in the published vocabulary. `--packs` takes pack ids (`eu,it,global-baseline`),
`--profile` a project profile file. `accessibility-statement --audit-existing` assesses a statement that
already exists instead of drafting one; `licence-audit --notice-only` produces only the attribution and
NOTICE output. The exact argument hints are in the Skills table above.

## Entities and their statutory dates

Skill `/emberdoor-legal:entity-register`, list `legal-entities` in `.emberdoor/registers/`. One row for each legal
entity: form, registration number, officers, address, year end, and the extract they come from. Each entity
points at its rows in the one obligations calendar, which `emberdoor-core` ships.

```bash
emberdoor.mjs register check legal-entities
emberdoor.mjs register check obligations
```

**0** every rule holds, **1** something is missing or a date has passed, **2** it could not be measured, for
example because there is no calendar. The check does not notice a country that no pack covers: the skill tells
you. Emberdoor ships no filing dates. Each date comes from an official page read that day and waits for the officer or an
adviser to confirm it. Nothing is filed or signed.

For `register check`, 2 wins over 1 when both apply. For `emberdoor.mjs packs check` it is the other way round: a failed control gives 1, also when another could not be measured.

## Contracts

Skill `/emberdoor-legal:keep-contracts`, list `contracts`: one row for each contract, with its term, what happens at the
end, the last day to give notice, the governing law, the owner and the decision. Dated duties go in the same obligations calendar.

```bash
emberdoor.mjs register check contracts
```

It exits **1** when the last day to give notice has passed, or comes within `legal.noticeWindowDays`, and nobody has
decided. A decision counts only for the notice day written in `decisionFor`: one for an earlier term is reported, never used. You choose that number of days: without it the answer is **2**. A person works out the notice day from the clause; the check only counts.

Skill `/emberdoor-legal:review-contract` reads a draft against your own positions, kept in the list `contract-playbook`:
what you ask for, what you accept, and where you walk away. Without a playbook it stops. Each finding quotes the clause
and ends with a question for your lawyer. A script checks that the quoted words are really on that line of the text, and
`emberdoor.mjs notice check` looks for sentences only a lawyer may write. Both look for text: they do not say whether a finding is right.

## The list of your AI systems

```bash
node <plugin>/scripts/check-ai-systems.mjs docs/ai/systems.json
```

It names a file that calls a model and is in no system of the list, a system with no owner, an evaluation made on another version than the one in use, and
reviewers who have less time than the reviews need. A system can name a folder for all the files in it. It knows the usual client libraries of JavaScript and Python: a call over plain HTTP is not seen. It never says which duties
apply or which risk class a system has. The head of the script shows the fields.

## What it never does

It never says that a clause, a contract or a product is valid, lawful or compliant, and it never signs, files or gives notice.

Sending a contract to a signature service, or a document to a company register, through a connector asks you first, as every
outward call does when the project has been set up with `emberdoor init` and the connector gate is on. An upload you do in the browser is not seen.

## Jurisdiction packs

Five packs ship, 157 controls in total. The list, each pack's scope, its control count and every
control with its theme, severity and applicability predicate are in the generated
[compliance packs reference](/en/reference/packs/). To list what the kernel loader actually
read, run `node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" packs list`.

The Italian pack is a national layer on top of the EU pack, covering instruments such as the
Codice Privacy (D.Lgs. 196/2003), Garante measures, Legge 4/2004 (Stanca) and the AgID
accessibility guidelines, the Codice dell'Amministrazione Digitale (D.Lgs. 82/2005), the Codice dei
contratti pubblici (D.Lgs. 36/2023) and the Italian NIS2 transposition supervised by ACN.

### EU duties: who, from when, except

A duty with a later start date is not applicable before that date, and nothing missing for it is a
gap until then: the scan reports it as "applies from" that day, apart from the gaps. A pack has no field for a start date, so each control says it in `requirement`.
Software read these articles in the official texts on 2026-12-24, so their controls no longer carry
`unverifiedCitation`; EN 301 549 keeps it, because its clauses were not read. This is not legal advice.

| Duty | Who | From when | Main exceptions and limits |
|---|---|---|---|
| AI Act, prohibited practices (Art. 5) | whoever places on the market, puts into service or uses the system | 2 February 2025; points (ba) and (bb) 2 December 2026 (Art. 113) | the exceptions written in Art. 5 |
| AI Act, AI literacy (Art. 4) | providers and deployers | 2 February 2025 (Art. 113) | open-source systems, unless high-risk or under Art. 5 or 50 (Art. 2(12)) |
| AI Act, high-risk systems (Art. 6, 9 to 15, 18, 19) | mainly providers | from 2 December 2027 for Annex III, from 2 August 2028 for Annex I (Art. 113) | Annex I, Section B (Art. 2(2)); Art. 6(3); systems already on the market, unless their design changes significantly, and by 2 August 2030 those for public authorities (Art. 111(2)) |
| AI Act, transparency (Art. 50) | providers for (1) and (2), deployers for (3) and (4) | 2 August 2026; marking on older systems 2 December 2026 (Art. 111(4)) | assistive editing, text under editorial responsibility, uses authorised by law against crime |
| AI Act, general-purpose models (Art. 53, 55) | providers of the model | 2 August 2025; older models by 2 August 2027 (Art. 111(3)) | open-source models without systemic risk: Art. 53(1), points (a) and (b), do not bind them; points (c) and (d) still do (Art. 53(2)) |
| NIS2, measures and reports (Art. 20, 21, 23) | essential and important entities, mostly medium-sized or larger (Art. 2) | through national law, which Member States were to apply from 18 October 2024 (Art. 41) | reports: 24 h and 72 h from awareness, final report one month after the notification; trust service providers 24 h (Art. 23(4)) |
| DORA (Art. 5 to 16, 24 to 30) | financial entities (Art. 2) | 17 January 2025 (Art. 64) | simplified framework (Art. 16); microenterprises test without a programme (Art. 25(3)); audit rights and exit strategies only for critical or important functions (Art. 30(3)) |
| Cyber Resilience Act, reports (Art. 14) | manufacturers | 11 September 2026, older products included (Art. 69(3), 71) | without undue delay, and within 24 h and 72 h from awareness; final report 14 days after a corrective or mitigating measure, or one month after the incident notification |
| Cyber Resilience Act, other duties (Art. 13, Annex I) | manufacturers | from 11 December 2027 (Art. 71) | older products, unless substantially modified (Art. 69(2)); software outside a commercial activity (Art. 3, point (22)); products excluded by Art. 2(2) to (4), (6) and (7) |
| European Accessibility Act (Art. 4, 7, 13) | operators of the listed products, and of the listed services provided to consumers (Art. 2) | through national law, after 28 June 2025 (Art. 2, 31) | microenterprises providing services (Art. 4(5)); fundamental alteration and disproportionate burden (Art. 14); transitional periods (Art. 32) |
| Web Accessibility Directive (Art. 4, 7) | public sector bodies; the enforcement procedure is the Member State's (Art. 9(1)) | through national law: new sites 23 September 2019, other sites 23 September 2020, apps 23 June 2021 (Art. 12(3)) | Art. 1(3) to (5); disproportionate burden (Art. 5) |
| EN 301 549 | whom a contract, a tender or a national law makes it bind | no date of its own | voluntary; the version cited in the Official Journal (V3.2.1) gives a presumption under the Web Accessibility Directive (Art. 6(1)) |

### Italian duties and global standards: who, from when, except

Software read the texts named here on 2026-12-24, and the source notes in each pack say which parts.
The two ISO/IEC 27701:2025 controls keep `unverifiedCitation` and say "Not verified: the text is sold"; what
they check is ours, not the content of a clause. This is not legal advice.

| Duty or standard | Who | From when | Main exceptions and limits |
|---|---|---|---|
| Garante, cookies (10 June 2021) | whoever runs a site that uses trackers | in force | no new request for consent except in stated cases, such as after six months |
| Garante, system administrators (27 November 2008) | controllers | still treated as a guideline, as far as the GDPR allows | ordinary administrative and accounting processing |
| Garante, employee email logs (6 June 2024) | employers | non-binding guidance | 21 days as an orientation; longer with documented special conditions |
| Law 300/1970, Art. 4, remote monitoring | employers | in force | work tools and access recorders need no agreement (Art. 4(2)), but information is still due (Art. 4(3)) |
| Law 4/2004 and AgID guidelines, accessibility | public bodies, the other bodies in Art. 3(1), and private entities above EUR 500 million of average turnover | in force; declaration reviewed by 23 September each year | since 28 June 2025 the technical rules, the declaration and the contract clauses do not apply to providers of services covered by Legislative Decree 82/2022 (its Art. 25(3)); disproportionate burden (Art. 3-ter) |
| AgID, acquiring and sharing software (9 May 2019) | public administrations, not their suppliers | in force | public order and security, national defence, elections (CAD Art. 69) |
| CAD Art. 50-ter, interoperability | bodies subject to the CAD | in force | systems already active may stay (Art. 50-ter(7)) |
| Public contracts (Legislative Decree 36/2023; Law 136/2010) | bidders and contractors | in force | checking performance is the authority's task |
| ACN, cloud for public administrations (27 June 2024) | public administrations; private providers are qualified | in force | data in the EU, with documented exceptions |
| NIS2 in Italy (Legislative Decree 138/2024) | essential and important entities | entities first listed in 2026: reports from 1 January 2027 and measures by 31 July 2027; registration, or its update if the data changed, from 1 January to 28 February each year | outside the decree: Art. 3(15); exempt from measures and reports, not from registration: Art. 3(14) and 32(3), the latter with a consistent level of security |
| AgID, digital preservation (May 2021) | whoever must keep documents and keeps them in digital form, private parties included | in force | an outside service is optional |
| OWASP ASVS 5.0.0 | whoever chooses it or accepts it in a contract | no date of its own | web applications and services; what is asked depends on the level |
| WCAG 2.2 Level AA | whom a law or a contract makes it bind | no date of its own | ISO/IEC 40500:2025 is the October 2023 version; exceptions are in each criterion |
| CISA minimum elements for an SBOM (2026) | nobody by itself | voluntary guidance | a contract or a law may ask for an SBOM |
| SLSA v1.2, Build L2 | whoever chooses it | no date of its own | a signature without provenance does not reach a build level |

### Other countries: who, from when, except

The same reading covered 35 controls of the two packs for the other countries. Sixteen keep
`unverifiedCitation`, because they rest on at least one text that was not opened, and a step of each control
names it. Ten of them are in the rows marked \*. Six have no row: Quebec's Law 25, transfers from the United
Kingdom, disability discrimination in Australia, and in China consent, impact assessment and data security.
The Brazilian, Japanese and Chinese texts were read in their own language: the English words are ours.

| Duty | Who | From when | Main exceptions and limits |
|---|---|---|---|
| US, Colorado SB26-189, automated decisions | developers and deployers | decisions made from 1 January 2027 | replaces from that day the 2024 text, which started on 30 June 2026; whether that text was being enforced on 24 December 2026 was not established; insurers and HIPAA entities (6-1-1708) |
| US, ADA Title II web rule \* | state and local government | from 26 April 2027, or from 26 April 2028 for entities with a population of less than 50,000 and special districts | 28 CFR 35.201 and 35.204; Title III has no web wording |
| US, Section 508 | federal agencies, not state and local bodies | in force | undue burden, unaltered legacy ICT, national security systems |
| US, retention of audit records | auditors of issuers | in force, seven years | sets no general retention period for the issuer |
| US, FTC Safeguards Rule | financial institutions under FTC jurisdiction | in force | fewer than 5,000 consumers: no written risk assessment, incident plan or board report |
| US, calls, texts and commercial email | senders | in force | prior consent for autodialers and artificial or prerecorded voices, not for every call |
| US, state privacy, health, biometric and breach laws \* | whoever falls within each state's own scope, which is not always a number of people | state by state | duties differ: Utah has no appeal and no assessments, Texas asks for no written biometric consent |
| New York City, Local Law 144 \* | employers and employment agencies | in force; later amendments not established | only tools that substantially assist or replace the decision |
| Canada, federal digital accessibility \* | federally regulated entities | from 5 December 2027 for federal public sector web pages and for training the staff who develop, maintain or procure ICT; from 5 December 2028 for private entities' web pages and for new public apps and documents | private entities below 100 employees (web and training) or 500 (new apps and documents); broadcasting, telecommunications and transport providers (public web pages, apps and documents); band councils until 31 December 2033; web pages neither created nor updated from those dates on |
| United Kingdom, Data (Use and Access) Act 2025 | controllers and processors | 5 February 2026; complaints to the controller since 19 June 2026 | records of processing (Art. 30) did not change |
| United Kingdom, PECR | whoever stores or reads information on a device, or sends direct marketing | Schedule A1 since 5 February 2026 | strict necessity, transmission, statistics, appearance, emergency help |
| Brazil, LGPD \* | controllers; the security measures also bind operators (Art. 46) | in force | small agents may offer a contact channel instead of an encarregado |
| India, Digital Personal Data Protection Act | Data Fiduciaries | from 13 May 2027, the government's reading of an eighteen-month term | section 17; extra duties only for entities the government notifies |
| Japan, APPI \* | handlers of personal information | in force; penalties changed by Act 56 of 2026 from 17 January 2027; its other changes start on a date set by cabinet order, at the latest 16 July 2028 | listed exceptions to consent; countries designated as equivalent |
| Australia, automated decisions in the privacy policy | APP entities | 10 December 2026 | many businesses with turnover of AUD 3 million or less |
| Australia, overseas disclosure | APP entities | in force | APP 8.2 and 8.3 |
| China, PIPL cross-border provision \* | handlers | in force, eased since 22 March 2024 | contract, HR management, emergency, fewer than 100,000 people without sensitive data; not for important data |

Health data alone does not bring a project under HIPAA. Its three controls apply when the profile says that the
organisation is a covered entity or a business associate (`org.us-hipaa-regulated`), and the control for the FTC
Health Breach Notification Rule when it says that the organisation works with personal health records outside
HIPAA (`org.us-health-records-vendor`). While a fact is missing, the result is `undetermined`, with the question
to ask. A supplier that only stores the data, without looking at it, counts too, even for one customer. For these four
controls only, a yes wins over the other facts: if the profile says that there is no health data or no market in the
United States, they still apply, and `applicability.implied` shows it. A yes changes no other control, such as the CCPA or
NIS2 ones.

| Rule | Limits | Exceptions |
|---|---|---|
| HIPAA, request for access | 30 days until 18 July 2027, 15 calendar days from 19 July 2027 | one extension of at most 30 days, with the reason and the date in writing; from 19 July 2027 a shorter period in another federal or state law prevails |
| HIPAA, breach | 60 calendar days to the people affected, and 60 calendar days from a business associate to the covered entity | information made unreadable, for example encrypted; a delay that a law enforcement official asks for, at most 30 days when only spoken |
| FTC, breach of health records | 60 calendar days to the people affected | information made unreadable, for example encrypted; access counts as acquisition unless there is reliable evidence that there was none; a delay that a law enforcement official asks for |

Software read these texts on 2026-12-31.

### Pack format

Packs are read by the kernel loader in `emberdoor-core` (`emberdoor.mjs packs`), so any enabled plugin can
ship them. Several formats load side by side (ADR-0003): `pack.v1`, the format of a pack file with no `schema` marker (there is no
`pack.v1` JSON Schema file; the loader and `packs/PACK-FORMAT.md` define it), and `pack.v2`
(`packs/PACK-FORMAT.v2.md`), which adds `kind` (`jurisdiction`, `tax`, `standard`), a `parent` chain,
`subdivisions`, editions, normative force (`guidance` never yields `non-compliant`), owners,
crosswalks with sources, runnable `checks[]`, evidence scope, validator `data`, dated `changes` and a
`rateTableSource` pointer. No rate value is ever shipped. The five shipped packs use `pack.v4`
(`packs/PACK-FORMAT.v4.md`): `pack.v2` plus, on a control, the day it was last read against an official text and the address of that text. A control nobody has read has no day.

`packs/PACK-FORMAT.md` is the normative description of `pack.v1`. In summary:

| Header field | Rule |
|---|---|
| `id` | lowercase kebab, equal to the filename without `.json`; becomes `compliance-check.v1.jurisdiction` |
| `name` | human label |
| `scope` | who it applies to **and** what it deliberately excludes |
| `lastReviewed` | `null` in this repository; a fork that verifies against official texts sets the date and fills `sources` |
| `sources` | entry points for a verifier, `{ instrument, url, checkedOn, note }`; `checkedOn` is the day the URL was opened, and a `note` names the controls and the parts software read that day; neither is a confirmation by a qualified person |
| `verificationRequired` | mandatory warning sentence, present in every pack |

| Control field | Required | Notes |
|---|---|---|
| `controlId` | yes | `<packId>-<instrument-slug>-<short-name>`, unique across all packs |
| `theme` | yes | one of `governance` `privacy` `security` `ai` `accessibility` `licensing` `records` `resilience` `consumer` |
| `instrument` | yes | copied verbatim into `compliance-check.v1.instrument` |
| `requirement` | yes | the obligation in general terms, one or two sentences, no invented thresholds |
| `appliesWhen` | yes | predicate: `always`, `allOf`, `anyOf`, `noneOf` |
| `evidenceHints` | yes | at least two, each prefixed `code:` `doc:` `cmd:` `config:` `ask:` |
| `severity` | yes | `critical` \| `high` \| `medium` \| `low` — exposure if unaddressed, not effort |
| `unverifiedCitation` | no | `true` when at least one text the control cites was not opened and compared with it |

### How unknowns are handled

The `appliesWhen` predicate is evaluated over a project profile of dot-namespaced booleans
(`data.personal`, `markets.eu`, `product.genai-feature`, `org.controller`, and so on) with three
possible values: `true`, `false` and `"unknown"`. Anything absent from the profile is `"unknown"`.

1. If a referenced fact is `"unknown"` and the predicate cannot already be decided from the known
   facts, the control is emitted with `status: "undetermined"` and a rationale naming the missing
   profile fact. It is never silently dropped.
2. If the predicate is decidably false, the control is emitted as `not-applicable` with the
   deciding fact.
3. If every duty of the control starts after today, the control is emitted as `not-applicable` with a rationale
   that begins "Applies from" and the day. The report lists it apart, by day, and not among the gaps.
   `emberdoor packs show` does not decide this: it says `in-scope` and adds `scope only; from` the day.
4. Otherwise it is assessed against evidence.

"Unknown" is never collapsed into "false". That collapse is the single most common way an
automated compliance tool produces a confident wrong answer.

## Secondary outputs

`compliance-engine` also writes one `risk.v1` (`category: "compliance"`) for each control it assesses `non-compliant` at
severity `critical` or `high`, and a `handoff.v1`. `accessibility-statement` raises a `risk.v1` when a statement overstates
conformance. The primary contract of every legal agent is `compliance-check.v1`, listed in the Agents table.

## Adding a jurisdiction

1. Copy an existing pack, keep the header shape, set `lastReviewed: null` and `sources: []`.
2. Write controls using the published profile vocabulary; do not add facts unless genuinely needed.
3. Run `/emberdoor-legal:compliance-scan --packs <new-id> --dry-run`.
4. Open a PR stating, per control, whether the citation was confirmed against an official text.
   Anything unconfirmed keeps `unverifiedCitation: true`.

Never invent an article number, a deadline, a monetary threshold or a penalty amount. If you are
not certain, name the instrument only and set `unverifiedCitation: true`.

## Limits

- Treat every pack shipped here as **unverified**: `lastReviewed` is `null`. The `sources` arrays say where
  to check; a `note` there says which parts software read, and `checkedOn` on which day. Citations may be wrong or out of date, and the engine says so in every report.
- Coverage is uneven by design. The EU and global baseline packs are the deepest; APAC and LATAM
  are grouped into a single pack of 26 controls and are not comprehensive.
- The engine assesses evidence in the repository. Obligations discharged outside the codebase —
  a signed DPA, a completed DPIA, a register maintained in a separate system — appear as
  `undetermined` unless you point the profile at them.
