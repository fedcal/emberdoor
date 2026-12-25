# Consulting-department requirements register (revision 2g, 2026-12-08)

This register lists every `REQ-CONS-…` requirement of the six consulting-firm analyses under
`docs/research/consulting/`, deduplicated into clusters, each with one home in
[`ROADMAP.md`](../../ROADMAP.md): a milestone of §5.15 (M110 to M134), or a decline in §9 that keeps
the verdict its own analysis gave it. It is written by roadmap revision **2g** and is the
traceability table behind it. The parity requirements of revisions 2e and 2f are in
[`parity-register.md`](parity-register.md).

**What is decided** (`ROADMAP.md` §7.2): Emberdoor reproduces the services and departments of the
major business and IT consulting firms (D38); research and construction of all departments start
now (D39); each service line is a complete department (D40); every service line is a priority
(D41); no firm is named in public text, and regulated work states its limits (D42). Revision 2g-a added: industries
are packs, with `emberdoor-industry` and `emberdoor-robotics` as the only two new departments on that
line (D43); eight of the nine plugins the analyses name are approved and `emberdoor-embedded` is not
created now (D44). **What is open** is a numbered question there (Q137 to Q148): the thresholds
the analyses left without a value, and which text governs where two analyses specify one
mechanism, first among them. A home written here is the milestone that carries the requirement.

## 0. Sources and method

| Family | Source (under `docs/research/consulting/`) | Ids |
|---|---|---|
| REQ-CONS-ORG | `operating-model.md` §6 (the firm layer and the engagement office; its §7 is the directory of departments used as the spine of revision 2g) | 47 |
| REQ-CONS-TECH | `technology.md` §6 (ids are not contiguous: they are numbered by department) | 38 |
| REQ-CONS-STRAT | `strategy-management.md` §6 | 40 |
| REQ-CONS-FIN | `finance-compliance.md` §6 | 46 |
| REQ-CONS-MKT | `market-customers.md` §7 | 35 |
| REQ-CONS-IND | `industries.md` §7 and §8 (id 059 was never issued; 060 to 071 are the pack outlines of its §8.3) | 70 |

Method: ids, titles and priorities were extracted by a script from each document's requirement
headings and requirement tables. Priorities are each analysis's own (MoSCoW) and are kept
verbatim; `wont` is the analyses' word for an offering they record as excluded. Each id was placed
in exactly one cluster; a generator checked that every id is unique and clustered, and its output
is §1. **Verdicts are kept:** where an analysis marks an offering OUT OF REACH or outside
personal-project scale, this register gives it no home; the seven `wont` requirements are the
declines of §9. The inventories of offerings (several hundred rows, with their EXISTS, PLANNED,
GAP and OUT OF REACH verdicts) stay in the analyses and are not repeated here.

## 1. Counts (computed by the generator; re-check with the commands in §5)

- Requirement rows: **276**. By family: REQ-CONS-FIN 46, REQ-CONS-IND 70, REQ-CONS-MKT 35, REQ-CONS-ORG 47, REQ-CONS-STRAT 40, REQ-CONS-TECH 38.
- Clusters after deduplication: **52**.
- Landed in a milestone: **269**. Declined in `ROADMAP.md` §9, each with the analysis's own verdict: **7**.
- By priority, as each analysis states it (MoSCoW): could 72, must 88, should 109, wont 7.
- By home: M132 34, M110 29, M111 24, M128 20, M119 17, M112 16, M134 15, M115 14, M133 13, M122 9, M125 9, M114 9, M116 8, §9 7, M130 7, M121 7, M117 6, M118 5, M113 4, M129 4, M131 4, M124 3, M123 3, M127 3, M126 3, M120 3.

## 2. Clusters

A cluster joins requirements that state the same need, or the parts of one department. The
five firm-layer mechanisms that several analyses specified independently are CC-01, CC-02, CC-03,
CC-09 and CC-11, with CC-07 (the independent reviewer) and CC-12 (the calendar); the "Same need, stated
more than once" column names the duplicates. Which text becomes the requirement where two differ is
`ROADMAP.md` Q141.

| Cluster | Need | Home | Rows | Members | Same need, stated more than once |
|---|---|---|---|---|---|
| CC-01 | The record of one piece of work: `mandate.v1`, its lifecycle command, intake, acceptance, state, the term "mandate" | M110 | 9 | ORG-001, ORG-002, ORG-003, ORG-004, ORG-007, ORG-022, ORG-042, FIN-005, STRAT-002 | ORG-001 (mandate) = STRAT-002 (advisory case file) = FIN-005 (mandate with jurisdiction and intended users): name, home and scope differ |
| CC-02 | The directory of departments as data, the staffing it yields, and the rule that a department plugin enters by the runbook | M110 | 5 | ORG-005, ORG-006, STRAT-001, MKT-001, TECH-092 | ORG-005 = STRAT-001 = MKT-001: one file, three field lists |
| CC-03 | A stated reason and a usage signal for every role agent | M110 | 7 | ORG-033, STRAT-005, MKT-002, FIN-008, TECH-090, IND-029, IND-049 | six statements of one requirement, each counting a different event (dispatches, artefacts, blackboard files, git history) |
| CC-04 | Ceremony by scale, a bounded session-start overhead, one source for protocol text, switchboard protection of the operating-model files | M110 | 5 | ORG-031, ORG-032, ORG-035, ORG-047, STRAT-008 | ORG-031 = STRAT-008 (strictness by scale) |
| CC-05 | The engagement office: its role agent, its lifecycle skills, and the office view of mandates | M110 | 3 | ORG-039, ORG-041, ORG-023 | — |
| CC-06 | Cross-department protocol on the existing handoff, blackboard and orchestrator, with measured conformance | M111 | 9 | ORG-008, ORG-009, ORG-010, ORG-011, ORG-012, ORG-034, FIN-011, STRAT-007, TECH-091 | ORG-008 to -011 = FIN-011 = STRAT-007 = TECH-091: a hand-over names its addressee and what is unresolved |
| CC-07 | Review chains and sign-off: the matrix, its check, reviewer independence, the quality reviewer, gate keys, witnessed producers | M111 | 9 | ORG-013, ORG-014, ORG-015, ORG-016, ORG-017, ORG-040, ORG-046, FIN-007, STRAT-006 | ORG-015, -016, -040 = STRAT-006 = FIN-007: an independent reviewer who took no part in the work |
| CC-08 | The human-decision queue: decision points, one queue, decision rows as the only consent, expiring waivers | M111 | 6 | ORG-018, ORG-019, ORG-020, ORG-021, ORG-025, IND-010 | ORG-020 = IND-010: a decision that belongs to a human carries a human name |
| CC-09 | The professional boundary: reserved-acts register, professional-claims gate, stamped notices, a vocabulary with no verdict word, claim classes | M112 | 12 | FIN-001, FIN-002, FIN-009, ORG-036, ORG-037, ORG-038, STRAT-004, IND-008, IND-009, IND-018, MKT-005, STRAT-037 | FIN-001, -002 = ORG-036 to -038 = STRAT-004 = IND-009, -018: one phrase list as data and one gate that reads it; MKT-005 and STRAT-037 add claim classes to it |
| CC-10 | Dated sources for every rate, threshold and citation; practitioner review before a department leaves incubating; the finance configuration surface | M112 | 4 | FIN-003, FIN-012, FIN-013, IND-013 | FIN-003 = IND-013: an undated reference is `unknown` |
| CC-11 | Evidence-bound work: `workpaper.v1` with a professional-review state, an evidence pack with a hash per file, numbers bound to evidence, `evidence-index.v1` | M113 | 4 | FIN-004, FIN-006, STRAT-003, IND-026 | FIN-004, -006 = STRAT-003 = IND-026: a deliverable's figures and files are bound to their evidence |
| CC-12 | One obligations calendar, swept: managed compliance | M114 | 3 | FIN-044, FIN-045, FIN-046 | the tax calendar of FIN-023 and the statutory calendar of FIN-026 feed this one calendar |
| CC-13 | Spend per mandate, delivery indicators, closure with a snapshot, knowledge disposition, review at a later date, recurring causes | M114 | 6 | ORG-024, ORG-026, ORG-027, ORG-028, ORG-029, ORG-030 | — |
| CC-14 | Firm functions with no meaning for one client's personal project: conflict-of-interest register, utilisation targets, commercial pricing of a mandate | §9 (declined) | 3 | ORG-043, ORG-044, ORG-045 | — |
| CC-15 | Technology office and modernisation: roadmap, debt register, landscape, residency, legacy assessment, behaviour baseline | M115 | 6 | TECH-001, TECH-002, TECH-003, TECH-004, TECH-010, TECH-011 | TECH-002 reopens REQ-K410E-023 (declined in revision 2e) under D39 |
| CC-16 | Cloud, platform and delivery engineering: migration waves, cut-over rehearsal, paved path, delivery-metric vocabulary | M115 | 4 | TECH-020, TECH-021, TECH-022, TECH-023 | — |
| CC-17 | Data products: register, quality rules, freshness | M115 | 3 | TECH-030, TECH-031, TECH-032 | — |
| CC-18 | Workplace: the developer's own machine | M115 | 1 | TECH-070 | — |
| CC-19 | Security operations: programme plan, cloud posture, alert queue, escalation, hunts, tabletop exercises, the purple loop, cryptographic inventory | M116 | 8 | TECH-050, TECH-051, TECH-052, TECH-053, TECH-054, TECH-055, TECH-056, TECH-057 | — |
| CC-20 | Service management: service definition, readiness review, service-level report, change record, live verification, problem record | M117 | 6 | TECH-040, TECH-041, TECH-042, TECH-043, TECH-044, TECH-045 | TECH-044 reopens REQ-ECCS-017 (declined in revision 2e) under D39 |
| CC-21 | Enterprise platforms: platform profile, customisation register, access check, release plan, regression pack | M118 | 5 | TECH-060, TECH-061, TECH-062, TECH-063, TECH-064 | — |
| CC-22 | Connected devices and embedded firmware | §9 (declined) | 2 | TECH-080, TECH-081 | overlaps the embedded roles of CC-50 |
| CC-23 | Offerings each analysis marks out of reach or outside personal-project scale, recorded so the boundary is not re-argued | §9 (declined) | 2 | STRAT-009, FIN-010 | — |
| CC-24 | Strategy: the department, a strategy case with options and a choice, issue tree, market entry, scenarios, idea funnel, portfolio review | M119 | 7 | STRAT-010, STRAT-021, STRAT-022, STRAT-023, STRAT-024, STRAT-025, STRAT-026 | — |
| CC-25 | Transformation and programme office: the department, initiative and benefit register, programme health, cost-base review | M119 | 4 | STRAT-011, STRAT-027, STRAT-028, STRAT-029 | — |
| CC-26 | Organisation and operating model, combination and separation, public-sector advisory | M119 | 6 | STRAT-012, STRAT-030, STRAT-018, STRAT-039, STRAT-019, STRAT-040 | — |
| CC-27 | People and change: the department, skills and capacity register, learning plan | M120 | 3 | STRAT-013, STRAT-031, STRAT-032 | — |
| CC-28 | Operations excellence, supply chain and procurement: process map, sourcing event | M121 | 4 | STRAT-014, STRAT-033, STRAT-015, STRAT-034 | — |
| CC-29 | Sustainability and climate: the department, materiality and targets, emissions inventory | M121 | 3 | STRAT-016, STRAT-035, STRAT-036 | — |
| CC-30 | Pricing and commercial strategy | M129 | 2 | STRAT-017, STRAT-038 | — |
| CC-31 | Assurance and internal audit: audit file, control tests, audit plan; role agents; gates | M124 | 3 | FIN-014, FIN-015, FIN-016 | — |
| CC-32 | Accounting and reporting: close file, statements draft; role agents; gates | M122 | 3 | FIN-017, FIN-018, FIN-019 | — |
| CC-33 | Finance: cash forecast and creditor register; grants and public funding | M122 | 6 | FIN-020, FIN-021, FIN-022, FIN-041, FIN-042, FIN-043 | — |
| CC-34 | Tax: calendar and position register, workpapers, cross-border facts | M123 | 3 | FIN-023, FIN-024, FIN-025 | — |
| CC-35 | Legal services: entity register and statutory calendar; role agents; gates | M127 | 3 | FIN-026, FIN-027, FIN-028 | — |
| CC-36 | Risk and regulatory compliance: register, obligations map, programme file | M125 | 3 | FIN-029, FIN-030, FIN-031 | — |
| CC-37 | Forensic and integrity; actuarial and quantitative models | M125 | 6 | FIN-035, FIN-036, FIN-037, FIN-038, FIN-039, FIN-040 | — |
| CC-38 | Deals and transactions: data room, diligence, completion, the valuation boundary | M126 | 3 | FIN-032, FIN-033, FIN-034 | — |
| CC-39 | Marketing strategy, brand and content: brief contract, marketing plan, segments, brand kit, brief before copy, content inventory, asset rights | M128 | 7 | MKT-003, MKT-006, MKT-007, MKT-008, MKT-009, MKT-010, MKT-011 | — |
| CC-40 | Social, communications and public statements: reply drafts, listening digest, partnership register, announcement pack, holding statement | M128 | 5 | MKT-012, MKT-013, MKT-014, MKT-029, MKT-030 | — |
| CC-41 | Performance marketing, search, marketing technology and data: outward action classes, media plan, spend-change gate, search exports, attribution definitions, customer data map, lifecycle messages, contact provenance | M128 | 8 | MKT-004, MKT-015, MKT-016, MKT-017, MKT-018, MKT-019, MKT-020, MKT-031 | — |
| CC-42 | Sales and commerce: storefront catalogue, promotion register | M129 | 2 | MKT-021, MKT-022 | — |
| CC-43 | Customer experience and design: journey map, service blueprint, interface state coverage | M130 | 3 | MKT-023, MKT-024, MKT-026 | — |
| CC-44 | Customer service and loyalty: experience metrics, knowledge base, assistant guardrails, loyalty terms | M130 | 4 | MKT-025, MKT-027, MKT-028, MKT-032 | — |
| CC-45 | Research and insight: research desk, research brief, survey reporting, respondent data | M131 | 4 | STRAT-020, MKT-033, MKT-034, MKT-035 | — |
| CC-46 | The industry-pack mechanism: profile facts, a pack kind, references not contents, questions for unknown facts, role lenses, glossary candidates, expected records, scale notes, authoring skill and lint, init proposal, limits, signals, configuration | M132 | 13 | IND-001, IND-002, IND-003, IND-004, IND-005, IND-006, IND-007, IND-014, IND-015, IND-016, IND-017, IND-019, IND-028 | — |
| CC-47 | Two kernel rules for regulated products: declared health-data paths are not read into context; commands that can move a physical system always ask | M132 | 2 | IND-011, IND-012 | — |
| CC-48 | The `emberdoor-industry` department: plugin, three agents, skills, how it communicates | M132 | 7 | IND-020, IND-021, IND-022, IND-023, IND-024, IND-025, IND-027 | — |
| CC-49 | The healthcare and life-sciences pack | M133 | 13 | IND-030, IND-031, IND-032, IND-033, IND-034, IND-035, IND-036, IND-037, IND-038, IND-039, IND-040, IND-041, IND-042 | — |
| CC-50 | The robotics and embedded department: plugin, agents, skills, configuration, communication, the four-step use-case assessment | M134 | 7 | IND-043, IND-044, IND-045, IND-046, IND-047, IND-048, IND-050 | overlaps `emberdoor-embedded` of the technology analysis (CC-22) |
| CC-51 | The robotics pack: platform release data, simulation before a control-path change, safety functions, package quality, embedded profile, machinery and industrial security indexes, the aerial profile | M134 | 8 | IND-051, IND-052, IND-053, IND-054, IND-055, IND-056, IND-057, IND-058 | — |
| CC-52 | Twelve further industry packs, as data: media, financial services, public sector, energy and utilities, retail and consumer, telecom, automotive, aerospace, transport and logistics, real estate and construction, education, agriculture and food | M132 | 12 | IND-060, IND-061, IND-062, IND-063, IND-064, IND-065, IND-066, IND-067, IND-068, IND-069, IND-070, IND-071 | — |

## 3. Rows

Source paths are under `docs/research/`.

| Id | Title | Source | Priority | Cluster | Home |
|---|---|---|---|---|---|
| REQ-CONS-FIN-001 | Reserved-acts register as dated data | consulting/finance-compliance.md | must | CC-09 | M112 |
| REQ-CONS-FIN-002 | Professional-claims gate on department output | consulting/finance-compliance.md | must | CC-09 | M112 |
| REQ-CONS-FIN-003 | Dated source for every rate, threshold, deadline and citation | consulting/finance-compliance.md | must | CC-10 | M112 |
| REQ-CONS-FIN-004 | `workpaper.v1` contract with a professional-review state | consulting/finance-compliance.md | must | CC-11 | M113 |
| REQ-CONS-FIN-005 | Mandate record with jurisdiction and intended users | consulting/finance-compliance.md | must | CC-01 | M110 |
| REQ-CONS-FIN-006 | Evidence pack with a hash per file, for any department | consulting/finance-compliance.md | must | CC-11 | M113 |
| REQ-CONS-FIN-007 | Separation of preparer and reviewer | consulting/finance-compliance.md | must | CC-07 | M111 |
| REQ-CONS-FIN-008 | Usage signal and stated reason for every role agent | consulting/finance-compliance.md | must | CC-03 | M110 |
| REQ-CONS-FIN-009 | Explicit not-covered result for a jurisdiction without a pack | consulting/finance-compliance.md | must | CC-09 | M112 |
| REQ-CONS-FIN-010 | Recorded exclusions | consulting/finance-compliance.md | wont | CC-23 | §9: deliberately deferred trade, as the strategy and finance analyses record them (`wont`); revisit when the maintainer names one to reopen; they feed the limits page (M89) |
| REQ-CONS-FIN-011 | Cross-department protocol | consulting/finance-compliance.md | should | CC-06 | M111 |
| REQ-CONS-FIN-012 | Configuration surface `finance.` | consulting/finance-compliance.md | should | CC-10 | M112 |
| REQ-CONS-FIN-013 | Practitioner review before a department leaves incubating | consulting/finance-compliance.md | should | CC-10 | M112 |
| REQ-CONS-FIN-014 | Assurance: audit file, control tests and audit plan checks | consulting/finance-compliance.md | must | CC-31 | M124 |
| REQ-CONS-FIN-015 | Assurance: role agents and skills | consulting/finance-compliance.md | should | CC-31 | M124 |
| REQ-CONS-FIN-016 | Assurance: gates and communication | consulting/finance-compliance.md | should | CC-31 | M124 |
| REQ-CONS-FIN-017 | Accounting: close file and statements-draft checks | consulting/finance-compliance.md | must | CC-32 | M122 |
| REQ-CONS-FIN-018 | Accounting: role agents and skills | consulting/finance-compliance.md | should | CC-32 | M122 |
| REQ-CONS-FIN-019 | Accounting: gates and communication | consulting/finance-compliance.md | should | CC-32 | M122 |
| REQ-CONS-FIN-020 | Finance: cash forecast and creditor register checks | consulting/finance-compliance.md | should | CC-33 | M122 |
| REQ-CONS-FIN-021 | Finance: role agent and skills | consulting/finance-compliance.md | should | CC-33 | M122 |
| REQ-CONS-FIN-022 | Finance: gates and communication | consulting/finance-compliance.md | could | CC-33 | M122 |
| REQ-CONS-FIN-023 | Tax: calendar and position register checks | consulting/finance-compliance.md | must | CC-34 | M123 |
| REQ-CONS-FIN-024 | Tax: workpaper checks, role agents and skills | consulting/finance-compliance.md | should | CC-34 | M123 |
| REQ-CONS-FIN-025 | Tax: cross-border facts, position files, gates and communication | consulting/finance-compliance.md | should | CC-34 | M123 |
| REQ-CONS-FIN-026 | Legal: entity register and statutory calendar checks | consulting/finance-compliance.md | must | CC-35 | M127 |
| REQ-CONS-FIN-027 | Legal: role agents and skills | consulting/finance-compliance.md | should | CC-35 | M127 |
| REQ-CONS-FIN-028 | Legal: gates and communication | consulting/finance-compliance.md | should | CC-35 | M127 |
| REQ-CONS-FIN-029 | Risk: register, obligations map and programme-file checks | consulting/finance-compliance.md | must | CC-36 | M125 |
| REQ-CONS-FIN-030 | Risk: role agents and skills | consulting/finance-compliance.md | should | CC-36 | M125 |
| REQ-CONS-FIN-031 | Risk: gates and communication | consulting/finance-compliance.md | could | CC-36 | M125 |
| REQ-CONS-FIN-032 | Deals: data room, diligence and completion checks | consulting/finance-compliance.md | should | CC-38 | M126 |
| REQ-CONS-FIN-033 | Deals: role agents and skills | consulting/finance-compliance.md | should | CC-38 | M126 |
| REQ-CONS-FIN-034 | Deals: valuation boundary, gates and communication | consulting/finance-compliance.md | should | CC-38 | M126 |
| REQ-CONS-FIN-035 | Forensic: evidence log and investigation file checks | consulting/finance-compliance.md | could | CC-37 | M125 |
| REQ-CONS-FIN-036 | Forensic: role agent and skills | consulting/finance-compliance.md | could | CC-37 | M125 |
| REQ-CONS-FIN-037 | Forensic: gates and communication | consulting/finance-compliance.md | could | CC-37 | M125 |
| REQ-CONS-FIN-038 | Models: assumptions register and reproducibility checks | consulting/finance-compliance.md | could | CC-37 | M125 |
| REQ-CONS-FIN-039 | Models: role agent and skills | consulting/finance-compliance.md | could | CC-37 | M125 |
| REQ-CONS-FIN-040 | Models: gates and communication | consulting/finance-compliance.md | could | CC-37 | M125 |
| REQ-CONS-FIN-041 | Grants: call screening and cost-statement checks | consulting/finance-compliance.md | must | CC-33 | M122 |
| REQ-CONS-FIN-042 | Grants: role agent and skills | consulting/finance-compliance.md | should | CC-33 | M122 |
| REQ-CONS-FIN-043 | Grants: gates and communication | consulting/finance-compliance.md | could | CC-33 | M122 |
| REQ-CONS-FIN-044 | Managed compliance: one obligations calendar, swept | consulting/finance-compliance.md | must | CC-12 | M114 |
| REQ-CONS-FIN-045 | Managed compliance: role agent and skills | consulting/finance-compliance.md | should | CC-12 | M114 |
| REQ-CONS-FIN-046 | Managed compliance: gates and communication | consulting/finance-compliance.md | could | CC-12 | M114 |
| REQ-CONS-IND-001 | Industry membership is a profile fact in the existing `sector.` and `product.` namespaces | consulting/industries.md | must | CC-46 | M132 |
| REQ-CONS-IND-002 | A pack kind for industries in a new pack version, with `pack.v2` unchanged | consulting/industries.md | must | CC-46 | M132 |
| REQ-CONS-IND-003 | An industry pack references law and standards and contains neither | consulting/industries.md | must | CC-46 | M132 |
| REQ-CONS-IND-004 | Unknown industry facts produce questions, not assumptions | consulting/industries.md | must | CC-46 | M132 |
| REQ-CONS-IND-005 | Role lenses deliver industry knowledge to existing agents | consulting/industries.md | should | CC-46 | M132 |
| REQ-CONS-IND-006 | The pack's glossary is offered as glossary-fact candidates | consulting/industries.md | could | CC-46 | M132 |
| REQ-CONS-IND-007 | The pack lists the records the industry expects, each with an owner role and an observability class | consulting/industries.md | must | CC-46 | M132 |
| REQ-CONS-IND-008 | Record states come from one closed vocabulary that contains no verdict word | consulting/industries.md | must | CC-09 | M112 |
| REQ-CONS-IND-009 | Forbidden claims are data, checked mechanically | consulting/industries.md | must | CC-09 | M112 |
| REQ-CONS-IND-010 | Decisions that belong to a human are recorded with a human name, and nothing else satisfies them | consulting/industries.md | must | CC-08 | M111 |
| REQ-CONS-IND-011 | Paths declared as real personal health data are not read into context | consulting/industries.md | must | CC-47 | M132 |
| REQ-CONS-IND-012 | Commands that can move a physical system are a named rule class that always asks | consulting/industries.md | must | CC-47 | M132 |
| REQ-CONS-IND-013 | Every reference in a pack is dated, and an undated edition is `unknown` | consulting/industries.md | must | CC-10 | M112 |
| REQ-CONS-IND-014 | Each pack says what applies at personal-project scale | consulting/industries.md | should | CC-46 | M132 |
| REQ-CONS-IND-015 | Packs are authored through one skill and one lint | consulting/industries.md | should | CC-46 | M132 |
| REQ-CONS-IND-016 | `emberdoor init` proposes industry packs from repository evidence and enables none without confirmation | consulting/industries.md | should | CC-46 | M132 |
| REQ-CONS-IND-017 | The limits page lists industries without a pack and standards without a reading | consulting/industries.md | should | CC-46 | M132 |
| REQ-CONS-IND-018 | Every artefact generated under an industry pack carries the same fixed statement | consulting/industries.md | must | CC-09 | M112 |
| REQ-CONS-IND-019 | A change of an industry fact is signalled to the departments | consulting/industries.md | could | CC-46 | M132 |
| REQ-CONS-IND-020 | A plugin `emberdoor-industry` hosts the industry packs and the assurance roles | consulting/industries.md | must | CC-48 | M132 |
| REQ-CONS-IND-021 | Agent `industry-profiler` | consulting/industries.md | should | CC-48 | M132 |
| REQ-CONS-IND-022 | Agent `regulatory-evidence-analyst` | consulting/industries.md | should | CC-48 | M132 |
| REQ-CONS-IND-023 | Agent `product-assurance-engineer` | consulting/industries.md | must | CC-48 | M132 |
| REQ-CONS-IND-024 | Skill `/emberdoor-industry:index-evidence` | consulting/industries.md | must | CC-48 | M132 |
| REQ-CONS-IND-025 | Skills for traces, decisions and packs | consulting/industries.md | must | CC-48 | M132 |
| REQ-CONS-IND-026 | Contract `evidence-index.v1` | consulting/industries.md | must | CC-11 | M113 |
| REQ-CONS-IND-027 | How `emberdoor-industry` communicates with the other departments | consulting/industries.md | should | CC-48 | M132 |
| REQ-CONS-IND-028 | Configuration surface of the mechanism | consulting/industries.md | should | CC-46 | M132 |
| REQ-CONS-IND-029 | Each proposed agent carries a usage signal and a retire rule in data | consulting/industries.md | must | CC-03 | M110 |
| REQ-CONS-IND-030 | The healthcare pack links the health-data law controls and adds fixture provenance | consulting/industries.md | should | CC-49 | M133 |
| REQ-CONS-IND-031 | The exchange standard is recorded per regulatory context | consulting/industries.md | could | CC-49 | M133 |
| REQ-CONS-IND-032 | Code systems carry version and licence provenance | consulting/industries.md | could | CC-49 | M133 |
| REQ-CONS-IND-033 | Interface conformance evidence comes from the user's validator, recorded as-is | consulting/industries.md | could | CC-49 | M133 |
| REQ-CONS-IND-034 | No release is prepared while the intended-purpose question is open | consulting/industries.md | must | CC-49 | M133 |
| REQ-CONS-IND-035 | The software-lifecycle records are indexed for every release | consulting/industries.md | must | CC-49 | M133 |
| REQ-CONS-IND-036 | Each hazard links to a control and each control to a verification | consulting/industries.md | must | CC-49 | M133 |
| REQ-CONS-IND-037 | Requirement, design, test and release are linked by identifiers that a command checks | consulting/industries.md | must | CC-49 | M133 |
| REQ-CONS-IND-038 | A learning component has dated data, evaluation and change records | consulting/industries.md | should | CC-49 | M133 |
| REQ-CONS-IND-039 | Security lifecycle records are part of the release index | consulting/industries.md | should | CC-49 | M133 |
| REQ-CONS-IND-040 | A route's expected documents are listed from dated data, and Emberdoor authors none of the regulated ones | consulting/industries.md | should | CC-49 | M133 |
| REQ-CONS-IND-041 | Device quality-system records reuse the management-system core | consulting/industries.md | could | CC-49 | M133 |
| REQ-CONS-IND-042 | Validation evidence for a regulated computerised system is indexed | consulting/industries.md | could | CC-49 | M133 |
| REQ-CONS-IND-043 | A plugin `emberdoor-robotics` hosts robot and embedded engineering roles | consulting/industries.md | should | CC-50 | M134 |
| REQ-CONS-IND-044 | Agent `robotics-engineer` | consulting/industries.md | should | CC-50 | M134 |
| REQ-CONS-IND-045 | Agent `embedded-engineer` | consulting/industries.md | could | CC-50 | M134 |
| REQ-CONS-IND-046 | Skills of `emberdoor-robotics` | consulting/industries.md | should | CC-50 | M134 |
| REQ-CONS-IND-047 | Configuration surface of `emberdoor-robotics` | consulting/industries.md | could | CC-50 | M134 |
| REQ-CONS-IND-048 | How `emberdoor-robotics` communicates | consulting/industries.md | should | CC-50 | M134 |
| REQ-CONS-IND-049 | Usage signals for the `emberdoor-robotics` agents | consulting/industries.md | must | CC-03 | M110 |
| REQ-CONS-IND-050 | A robot use case is assessed in four gated steps | consulting/industries.md | should | CC-50 | M134 |
| REQ-CONS-IND-051 | The robot platform's release status is dated data | consulting/industries.md | should | CC-51 | M134 |
| REQ-CONS-IND-052 | A change to the control path needs a simulation result newer than the change before any hardware command | consulting/industries.md | must | CC-51 | M134 |
| REQ-CONS-IND-053 | Safety functions are declared by a human and traced to verification | consulting/industries.md | must | CC-51 | M134 |
| REQ-CONS-IND-054 | Each robot package declares its quality category | consulting/industries.md | could | CC-51 | M134 |
| REQ-CONS-IND-055 | The embedded profile records toolchain, configuration and tool findings | consulting/industries.md | could | CC-51 | M134 |
| REQ-CONS-IND-056 | A machinery-safety evidence index exists once a person has recorded that machinery law applies | consulting/industries.md | should | CC-51 | M134 |
| REQ-CONS-IND-057 | Industrial-security references are linked, with no check until a control is repository-observable | consulting/industries.md | could | CC-51 | M134 |
| REQ-CONS-IND-058 | The aerial profile is a link to law and an `ask:` | consulting/industries.md | could | CC-51 | M134 |
| REQ-CONS-IND-060 | `industry/media` — `sector.media`, `product.ad-tech` | consulting/industries.md | could | CC-52 | M132 |
| REQ-CONS-IND-061 | `industry/financial-services` — `sector.finance`, `sector.insurance`, `org.financial-entity`, `product.payments`, `product.credit-scoring` | consulting/industries.md | could | CC-52 | M132 |
| REQ-CONS-IND-062 | `industry/public-sector` — `sector.public`, `org.public-body`, `org.sells-to-eu-public-sector`, `org.sells-to-us-federal` | consulting/industries.md | could | CC-52 | M132 |
| REQ-CONS-IND-063 | `industry/energy-utilities` — `sector.energy`, `sector.water` | consulting/industries.md | could | CC-52 | M132 |
| REQ-CONS-IND-064 | `industry/retail-consumer` — `sector.retail`, `sector.consumer-goods`, `users.consumer`, `product.payments` | consulting/industries.md | could | CC-52 | M132 |
| REQ-CONS-IND-065 | `industry/telecom` — `sector.telecom`, `sector.digital-infrastructure` | consulting/industries.md | could | CC-52 | M132 |
| REQ-CONS-IND-066 | `industry/automotive` — `sector.automotive`, `product.physical-actuation`, `product.safety-function` | consulting/industries.md | could | CC-52 | M132 |
| REQ-CONS-IND-067 | `industry/aerospace` — `sector.aerospace`, `product.aerial` | consulting/industries.md | could | CC-52 | M132 |
| REQ-CONS-IND-068 | `industry/transport-logistics` — `sector.transport`, `sector.logistics` | consulting/industries.md | could | CC-52 | M132 |
| REQ-CONS-IND-069 | `industry/real-estate-construction` — `sector.real-estate`, `sector.construction` | consulting/industries.md | could | CC-52 | M132 |
| REQ-CONS-IND-070 | `industry/education` — `sector.education`, `users.minors`, `data.children` | consulting/industries.md | could | CC-52 | M132 |
| REQ-CONS-IND-071 | `industry/agriculture-food` — `sector.agriculture`, `sector.food` | consulting/industries.md | could | CC-52 | M132 |
| REQ-CONS-MKT-001 | Department register with catalogue-before-agent rule | consulting/market-customers.md | must | CC-02 | M110 |
| REQ-CONS-MKT-002 | Usage signal and stated reason per role agent | consulting/market-customers.md | must | CC-03 | M110 |
| REQ-CONS-MKT-003 | `brief.v1` contract | consulting/market-customers.md | should | CC-39 | M128 |
| REQ-CONS-MKT-004 | Outward action classes for market-facing connectors | consulting/market-customers.md | must | CC-41 | M128 |
| REQ-CONS-MKT-005 | Claim classes with class-specific evidence | consulting/market-customers.md | must | CC-09 | M112 |
| REQ-CONS-MKT-006 | Marketing plan as data | consulting/market-customers.md | should | CC-39 | M128 |
| REQ-CONS-MKT-007 | Segment register with evidence grade | consulting/market-customers.md | should | CC-39 | M128 |
| REQ-CONS-MKT-008 | Brand kit as data | consulting/market-customers.md | could | CC-39 | M128 |
| REQ-CONS-MKT-009 | Brief before copy | consulting/market-customers.md | should | CC-39 | M128 |
| REQ-CONS-MKT-010 | Content inventory with provenance | consulting/market-customers.md | could | CC-39 | M128 |
| REQ-CONS-MKT-011 | Asset rights register | consulting/market-customers.md | should | CC-39 | M128 |
| REQ-CONS-MKT-012 | Public reply drafts with source and confirmation | consulting/market-customers.md | should | CC-40 | M128 |
| REQ-CONS-MKT-013 | Social listening digest in counts | consulting/market-customers.md | could | CC-40 | M128 |
| REQ-CONS-MKT-014 | Partnership and endorsement register | consulting/market-customers.md | should | CC-40 | M128 |
| REQ-CONS-MKT-015 | Media plan and pacing check | consulting/market-customers.md | should | CC-41 | M128 |
| REQ-CONS-MKT-016 | Spend-change gate with ceiling | consulting/market-customers.md | must | CC-41 | M128 |
| REQ-CONS-MKT-017 | Paid-search export checks | consulting/market-customers.md | could | CC-41 | M128 |
| REQ-CONS-MKT-018 | Conversion and attribution definitions as data | consulting/market-customers.md | should | CC-41 | M128 |
| REQ-CONS-MKT-019 | Customer data map | consulting/market-customers.md | should | CC-41 | M128 |
| REQ-CONS-MKT-020 | Lifecycle message register | consulting/market-customers.md | should | CC-41 | M128 |
| REQ-CONS-MKT-021 | Storefront catalogue check | consulting/market-customers.md | could | CC-42 | M129 |
| REQ-CONS-MKT-022 | Promotion register | consulting/market-customers.md | should | CC-42 | M129 |
| REQ-CONS-MKT-023 | Journey map as data | consulting/market-customers.md | should | CC-43 | M130 |
| REQ-CONS-MKT-024 | Service blueprint check | consulting/market-customers.md | could | CC-43 | M130 |
| REQ-CONS-MKT-025 | Experience metrics with n, window and response rate | consulting/market-customers.md | could | CC-44 | M130 |
| REQ-CONS-MKT-026 | Interface state coverage check | consulting/market-customers.md | could | CC-43 | M130 |
| REQ-CONS-MKT-027 | Knowledge-base freshness and coverage | consulting/market-customers.md | could | CC-44 | M130 |
| REQ-CONS-MKT-028 | Customer-facing assistant guardrails with eval gate | consulting/market-customers.md | must | CC-44 | M130 |
| REQ-CONS-MKT-029 | Announcement pack with ledger, approver and embargo | consulting/market-customers.md | should | CC-40 | M128 |
| REQ-CONS-MKT-030 | Holding statement bound to an incident record | consulting/market-customers.md | should | CC-40 | M128 |
| REQ-CONS-MKT-031 | Contact list provenance | consulting/market-customers.md | should | CC-41 | M128 |
| REQ-CONS-MKT-032 | Loyalty programme terms as data | consulting/market-customers.md | should | CC-44 | M130 |
| REQ-CONS-MKT-033 | Research brief and questionnaire check | consulting/market-customers.md | should | CC-45 | M131 |
| REQ-CONS-MKT-034 | Survey reporting rules with synthetic exclusion | consulting/market-customers.md | must | CC-45 | M131 |
| REQ-CONS-MKT-035 | Respondent data handling | consulting/market-customers.md | should | CC-45 | M131 |
| REQ-CONS-ORG-001 | A mandate record with eight required fields | consulting/operating-model.md | must | CC-01 | M110 |
| REQ-CONS-ORG-002 | Mandate status changes only through `emberdoor mandate`, with the human verbs gated | consulting/operating-model.md | must | CC-01 | M110 |
| REQ-CONS-ORG-003 | Intake conditions decide whether a request is proposed as a mandate | consulting/operating-model.md | should | CC-01 | M110 |
| REQ-CONS-ORG-004 | Acceptance is checked against what Emberdoor can actually do | consulting/operating-model.md | should | CC-01 | M110 |
| REQ-CONS-ORG-005 | A directory of departments as data | consulting/operating-model.md | must | CC-02 | M110 |
| REQ-CONS-ORG-006 | A staffing proposal is computed from the existing registries | consulting/operating-model.md | should | CC-02 | M110 |
| REQ-CONS-ORG-007 | A mandate's waves are found by name | consulting/operating-model.md | must | CC-01 | M110 |
| REQ-CONS-ORG-008 | The operating model adds no required field to any message contract | consulting/operating-model.md | must | CC-06 | M111 |
| REQ-CONS-ORG-009 | Addressees that resolve to nothing are reported | consulting/operating-model.md | should | CC-06 | M111 |
| REQ-CONS-ORG-010 | Overdue parked handoffs are reported per mandate at session start | consulting/operating-model.md | must | CC-06 | M111 |
| REQ-CONS-ORG-011 | A reply is recognised from its producer | consulting/operating-model.md | should | CC-06 | M111 |
| REQ-CONS-ORG-012 | Signals raised inside a mandate are dispositioned before it closes | consulting/operating-model.md | could | CC-06 | M111 |
| REQ-CONS-ORG-013 | The sign-off matrix is data | consulting/operating-model.md | must | CC-07 | M111 |
| REQ-CONS-ORG-014 | One command reports the state of each required sign-off | consulting/operating-model.md | must | CC-07 | M111 |
| REQ-CONS-ORG-015 | A reviewer that took part in the work does not count | consulting/operating-model.md | should | CC-07 | M111 |
| REQ-CONS-ORG-016 | A mandate that triggers the quality-review rule closes only after an independent review | consulting/operating-model.md | should | CC-07 | M111 |
| REQ-CONS-ORG-017 | Each playbook gate key has a registered evaluation kind | consulting/operating-model.md | should | CC-07 | M111 |
| REQ-CONS-ORG-018 | Decision points are a register keyed to observable triggers | consulting/operating-model.md | must | CC-08 | M111 |
| REQ-CONS-ORG-019 | One queue of what waits for the client | consulting/operating-model.md | must | CC-08 | M111 |
| REQ-CONS-ORG-020 | Only a decision row counts as the client's decision | consulting/operating-model.md | must | CC-08 | M111 |
| REQ-CONS-ORG-021 | A waiver is a dated decision that expires | consulting/operating-model.md | should | CC-08 | M111 |
| REQ-CONS-ORG-022 | Mandate state is printed by one kernel command | consulting/operating-model.md | must | CC-01 | M110 |
| REQ-CONS-ORG-023 | The office shows mandates through the same reducer | consulting/operating-model.md | could | CC-05 | M110 |
| REQ-CONS-ORG-024 | Spend is attributed to a mandate by the machine | consulting/operating-model.md | should | CC-13 | M114 |
| REQ-CONS-ORG-025 | A budget overrun becomes a client decision | consulting/operating-model.md | should | CC-08 | M111 |
| REQ-CONS-ORG-026 | Delivery indicators are computed per mandate with their sample sizes | consulting/operating-model.md | could | CC-13 | M114 |
| REQ-CONS-ORG-027 | A mandate closes only through its closure check, leaving a snapshot | consulting/operating-model.md | must | CC-13 | M114 |
| REQ-CONS-ORG-028 | Closure records the knowledge disposition of the mandate | consulting/operating-model.md | must | CC-13 | M114 |
| REQ-CONS-ORG-029 | A closed mandate with an expected result comes back at its review date | consulting/operating-model.md | should | CC-13 | M114 |
| REQ-CONS-ORG-030 | Causes that recur across mandates are listed | consulting/operating-model.md | could | CC-13 | M114 |
| REQ-CONS-ORG-031 | The ceremony profile of each scale is data in `scales.json` | consulting/operating-model.md | must | CC-04 | M110 |
| REQ-CONS-ORG-032 | The mandate layer's session-start overhead is bounded | consulting/operating-model.md | should | CC-04 | M110 |
| REQ-CONS-ORG-033 | Each role carries a stated reason with a measured usage signal | consulting/operating-model.md | must | CC-03 | M110 |
| REQ-CONS-ORG-034 | Protocol conformance is measured with sample sizes | consulting/operating-model.md | must | CC-06 | M111 |
| REQ-CONS-ORG-035 | Any protocol text an agent must read has one source | consulting/operating-model.md | should | CC-04 | M110 |
| REQ-CONS-ORG-036 | A mandate declares the regulated classes it touches from a data file | consulting/operating-model.md | must | CC-09 | M112 |
| REQ-CONS-ORG-037 | A regulated deliverable carries its notice, stamped by the tool | consulting/operating-model.md | must | CC-09 | M112 |
| REQ-CONS-ORG-038 | Statements that read as a professional opinion are flagged for a human | consulting/operating-model.md | should | CC-09 | M112 |
| REQ-CONS-ORG-039 | Role agent `engagement-lead` | consulting/operating-model.md | should | CC-05 | M110 |
| REQ-CONS-ORG-040 | Role agent `engagement-quality-reviewer` | consulting/operating-model.md | should | CC-07 | M111 |
| REQ-CONS-ORG-041 | Five skills for the mandate lifecycle | consulting/operating-model.md | should | CC-05 | M110 |
| REQ-CONS-ORG-042 | The term "mandate" names this record, leaving "engagement" to M34 | consulting/operating-model.md | must | CC-01 | M110 |
| REQ-CONS-ORG-043 | A conflict-of-interest register between clients | consulting/operating-model.md | wont | CC-14 | §9: deliberately deferred trade, as the operating-model analysis records them (`wont`); revisit when Emberdoor serves more than one client in one installation |
| REQ-CONS-ORG-044 | Utilisation targets for roles | consulting/operating-model.md | wont | CC-14 | §9: deliberately deferred trade, as the operating-model analysis records them (`wont`); revisit when Emberdoor serves more than one client in one installation |
| REQ-CONS-ORG-045 | Commercial pricing of a mandate | consulting/operating-model.md | wont | CC-14 | §9: deliberately deferred trade, as the operating-model analysis records them (`wont`); revisit when Emberdoor serves more than one client in one installation |
| REQ-CONS-ORG-046 | A sign-off counts only when a hook observed its producer | consulting/operating-model.md | must | CC-07 | M111 |
| REQ-CONS-ORG-047 | The project files that can loosen the operating model are switchboard files | consulting/operating-model.md | must | CC-04 | M110 |
| REQ-CONS-STRAT-001 | Department registry as data | consulting/strategy-management.md | must | CC-02 | M110 |
| REQ-CONS-STRAT-002 | Advisory case file | consulting/strategy-management.md | must | CC-01 | M110 |
| REQ-CONS-STRAT-003 | Evidence binding for numbers in a deliverable | consulting/strategy-management.md | must | CC-11 | M113 |
| REQ-CONS-STRAT-004 | Professional-boundary gate | consulting/strategy-management.md | must | CC-09 | M112 |
| REQ-CONS-STRAT-005 | Usage signal and dormancy contract per department agent | consulting/strategy-management.md | must | CC-03 | M110 |
| REQ-CONS-STRAT-006 | Independent review before release | consulting/strategy-management.md | should | CC-07 | M111 |
| REQ-CONS-STRAT-007 | Hand-offs between departments | consulting/strategy-management.md | should | CC-06 | M111 |
| REQ-CONS-STRAT-008 | Strictness by scale | consulting/strategy-management.md | should | CC-04 | M110 |
| REQ-CONS-STRAT-009 | Offerings recorded as outside personal-project scale | consulting/strategy-management.md | wont | CC-23 | §9: deliberately deferred trade, as the strategy and finance analyses record them (`wont`); revisit when the maintainer names one to reopen; they feed the limits page (M89) |
| REQ-CONS-STRAT-010 | Strategy department | consulting/strategy-management.md | should | CC-24 | M119 |
| REQ-CONS-STRAT-011 | Transformation and programme office department | consulting/strategy-management.md | should | CC-25 | M119 |
| REQ-CONS-STRAT-012 | Organisation and operating-model department | consulting/strategy-management.md | should | CC-26 | M119 |
| REQ-CONS-STRAT-013 | People and change department | consulting/strategy-management.md | could | CC-27 | M120 |
| REQ-CONS-STRAT-014 | Operations excellence department | consulting/strategy-management.md | could | CC-28 | M121 |
| REQ-CONS-STRAT-015 | Supply chain and procurement department | consulting/strategy-management.md | could | CC-28 | M121 |
| REQ-CONS-STRAT-016 | Sustainability and climate department | consulting/strategy-management.md | could | CC-29 | M121 |
| REQ-CONS-STRAT-017 | Pricing and commercial strategy department | consulting/strategy-management.md | could | CC-30 | M129 |
| REQ-CONS-STRAT-018 | Combination and separation department | consulting/strategy-management.md | could | CC-26 | M119 |
| REQ-CONS-STRAT-019 | Public-sector advisory department | consulting/strategy-management.md | could | CC-26 | M119 |
| REQ-CONS-STRAT-020 | Research and benchmarking desk | consulting/strategy-management.md | should | CC-45 | M131 |
| REQ-CONS-STRAT-021 | Strategy case: options and a choice | consulting/strategy-management.md | must | CC-24 | M119 |
| REQ-CONS-STRAT-022 | Issue tree with a hypothesis register | consulting/strategy-management.md | should | CC-24 | M119 |
| REQ-CONS-STRAT-023 | Market-entry assessment | consulting/strategy-management.md | could | CC-24 | M119 |
| REQ-CONS-STRAT-024 | Scenario set with indicators | consulting/strategy-management.md | should | CC-24 | M119 |
| REQ-CONS-STRAT-025 | Idea funnel with stop criteria | consulting/strategy-management.md | could | CC-24 | M119 |
| REQ-CONS-STRAT-026 | Project portfolio review | consulting/strategy-management.md | should | CC-24 | M119 |
| REQ-CONS-STRAT-027 | Initiative and benefit register | consulting/strategy-management.md | must | CC-25 | M119 |
| REQ-CONS-STRAT-028 | Programme health check | consulting/strategy-management.md | should | CC-25 | M119 |
| REQ-CONS-STRAT-029 | Cost-base review | consulting/strategy-management.md | should | CC-25 | M119 |
| REQ-CONS-STRAT-030 | Decision-rights register | consulting/strategy-management.md | should | CC-26 | M119 |
| REQ-CONS-STRAT-031 | Skills and capacity register | consulting/strategy-management.md | should | CC-27 | M120 |
| REQ-CONS-STRAT-032 | Learning plan bound to a skills gap | consulting/strategy-management.md | could | CC-27 | M120 |
| REQ-CONS-STRAT-033 | Process map with a waste check | consulting/strategy-management.md | should | CC-28 | M121 |
| REQ-CONS-STRAT-034 | Sourcing event record | consulting/strategy-management.md | should | CC-28 | M121 |
| REQ-CONS-STRAT-035 | Materiality and target register | consulting/strategy-management.md | could | CC-29 | M121 |
| REQ-CONS-STRAT-036 | Emissions inventory check | consulting/strategy-management.md | could | CC-29 | M121 |
| REQ-CONS-STRAT-037 | Environmental-claim terms in the outbound copy gate | consulting/strategy-management.md | should | CC-09 | M112 |
| REQ-CONS-STRAT-038 | Monetisation options record | consulting/strategy-management.md | should | CC-30 | M129 |
| REQ-CONS-STRAT-039 | Combination and separation readiness | consulting/strategy-management.md | could | CC-26 | M119 |
| REQ-CONS-STRAT-040 | Policy and consultation-response brief | consulting/strategy-management.md | could | CC-26 | M119 |
| REQ-CONS-TECH-001 | Technology roadmap with a dated decision per technology | consulting/technology.md | should | CC-15 | M115 |
| REQ-CONS-TECH-002 | Technical-debt register with evidence and a review date per entry | consulting/technology.md | should | CC-15 | M115 |
| REQ-CONS-TECH-003 | Landscape register with one row per system and a disposition | consulting/technology.md | must | CC-15 | M115 |
| REQ-CONS-TECH-004 | Residency register of where each data class is stored and processed | consulting/technology.md | could | CC-15 | M115 |
| REQ-CONS-TECH-010 | Legacy assessment that assigns one disposition per application, with evidence | consulting/technology.md | must | CC-15 | M115 |
| REQ-CONS-TECH-011 | Behaviour baseline recorded before a modernisation task starts | consulting/technology.md | must | CC-15 | M115 |
| REQ-CONS-TECH-020 | Migration plan in which each wave has a cut-over and a rollback step | consulting/technology.md | must | CC-16 | M115 |
| REQ-CONS-TECH-021 | Cut-over rehearsal recorded with timed steps before the real cut-over | consulting/technology.md | should | CC-16 | M115 |
| REQ-CONS-TECH-022 | Paved path that a second repository adopts without edits | consulting/technology.md | could | CC-16 | M115 |
| REQ-CONS-TECH-023 | Delivery-metric vocabulary verified against the publisher's current model | consulting/technology.md | could | CC-16 | M115 |
| REQ-CONS-TECH-030 | Data product register with an owner, a schema and consumers per product | consulting/technology.md | should | CC-17 | M115 |
| REQ-CONS-TECH-031 | Data quality rules executed against a dataset snapshot | consulting/technology.md | should | CC-17 | M115 |
| REQ-CONS-TECH-032 | Pipeline freshness measured against the product's declared target | consulting/technology.md | could | CC-17 | M115 |
| REQ-CONS-TECH-040 | Service definition per running system | consulting/technology.md | must | CC-20 | M117 |
| REQ-CONS-TECH-041 | Readiness review before a system is declared in service | consulting/technology.md | must | CC-20 | M117 |
| REQ-CONS-TECH-042 | Service-level report computed from tracker timestamps | consulting/technology.md | should | CC-20 | M117 |
| REQ-CONS-TECH-043 | Change record required before a production-category command | consulting/technology.md | should | CC-20 | M117 |
| REQ-CONS-TECH-044 | Live verification of the user's own target after a change | consulting/technology.md | should | CC-20 | M117 |
| REQ-CONS-TECH-045 | Problem record linking recurring incidents to one permanent fix | consulting/technology.md | should | CC-20 | M117 |
| REQ-CONS-TECH-050 | One security programme plan that ranks open risks across departments | consulting/technology.md | must | CC-19 | M116 |
| REQ-CONS-TECH-051 | Cloud posture check from saved plans and exports | consulting/technology.md | should | CC-19 | M116 |
| REQ-CONS-TECH-052 | Alert queue in which each alert reaches one disposition | consulting/technology.md | must | CC-19 | M116 |
| REQ-CONS-TECH-053 | Escalation record carrying what the next responder needs | consulting/technology.md | should | CC-19 | M116 |
| REQ-CONS-TECH-054 | Hunt record over saved logs | consulting/technology.md | could | CC-19 | M116 |
| REQ-CONS-TECH-055 | Tabletop exercise with a scenario, decisions taken and actions | consulting/technology.md | should | CC-19 | M116 |
| REQ-CONS-TECH-056 | Purple loop: each offensive finding joined to a detection result | consulting/technology.md | should | CC-19 | M116 |
| REQ-CONS-TECH-057 | Cryptographic inventory from source and configuration | consulting/technology.md | could | CC-19 | M116 |
| REQ-CONS-TECH-060 | Platform profile declaring which platforms a project touches and how | consulting/technology.md | must | CC-21 | M118 |
| REQ-CONS-TECH-061 | Customisation register with a reason and an upgrade-impact note per entry | consulting/technology.md | must | CC-21 | M118 |
| REQ-CONS-TECH-062 | Platform access check from an exported user and permission list | consulting/technology.md | could | CC-21 | M118 |
| REQ-CONS-TECH-063 | Release plan for the vendor's next platform version | consulting/technology.md | could | CC-21 | M118 |
| REQ-CONS-TECH-064 | Regression pack with one test per customisation | consulting/technology.md | could | CC-21 | M118 |
| REQ-CONS-TECH-070 | Workstation posture check from a saved local report | consulting/technology.md | could | CC-18 | M115 |
| REQ-CONS-TECH-080 | Firmware update manifest declares signature, version and rollback | consulting/technology.md | wont | CC-22 | §9: insufficient evidence of value, as the technology analysis records it (`wont`, "not recommended now"); revisit when a device project exists, or with M134 where robotics covers it |
| REQ-CONS-TECH-081 | No shared secret embedded in a firmware image source tree | consulting/technology.md | wont | CC-22 | §9: insufficient evidence of value, as the technology analysis records it (`wont`, "not recommended now"); revisit when a device project exists, or with M134 where robotics covers it |
| REQ-CONS-TECH-090 | Each role agent carries a counted use event and a retirement rule | consulting/technology.md | must | CC-03 | M110 |
| REQ-CONS-TECH-091 | A hand-over between departments names its addressee and what is unresolved | consulting/technology.md | should | CC-06 | M111 |
| REQ-CONS-TECH-092 | A new department plugin is added only through the plugin runbook | consulting/technology.md | should | CC-02 | M110 |

## 4. Declined, with the analysis's own reason

| Cluster | Rows | Reason (allowed list of the roadmap) | Revisit when |
|---|---|---|---|
| CC-14 | REQ-CONS-ORG-043, -044, -045 | deliberately deferred trade: a conflict-of-interest register between clients, utilisation targets and commercial pricing are functions of a firm with many clients | Emberdoor serves more than one client in one installation |
| CC-22 | REQ-CONS-TECH-080, -081 | insufficient evidence of value: the technology analysis records embedded firmware as "not recommended now" | a device project exists; M134 covers the robot and embedded roles |
| CC-23 | REQ-CONS-STRAT-009, REQ-CONS-FIN-010 | deliberately deferred trade: the offerings those analyses mark out of reach or outside personal-project scale stay excluded, and the two requirements are the record of that | the maintainer names an offering to reopen |

## 5. Re-checking the counts

```bash
grep -c '^| REQ-CONS-[A-Z]*-[0-9]* |' docs/requirements/consulting-register.md      # 276 rows
grep -c '^| CC-[0-9]* |' docs/requirements/consulting-register.md                   # 52 clusters, plus the 3 rows of §4
grep '^| REQ-CONS-' docs/requirements/consulting-register.md | awk -F'|' '{print $7}' | sed 's/:.*//' | sort | uniq -c   # rows per home
for f in docs/research/consulting/*.md; do grep -oE 'REQ-CONS-[A-Z]+-[0-9]{3}' "$f"; done | sort -u | wc -l          # 276 ids in the sources
```
