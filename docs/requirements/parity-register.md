# Parity requirements register (revisions 2e and 2f, 2026-12-08; extended by revision 2l, 2026-12-17)

This register lists every requirement id raised on 2026-12-08 by the parity analyses, the competitor
analysis, the measurement benchmark, the external review and the docs and orchestration findings.
Each id is deduplicated into a cluster and given exactly one home in [`ROADMAP.md`](../../ROADMAP.md):
an existing milestone that is extended, a new milestone (M92–M109, §5.14 of the roadmap), or an
explicit decline in §9 with an allowed reason and a revisit condition. It is written by roadmap
revision **2e** (`ROADMAP.md` §11) and is the traceability table behind it.

**What is decided.** The maintainer's decisions of 2026-12-08 are in `ROADMAP.md` §7.2:
**D26** (the P0 parity work starts now, alongside Track V; catalogue breadth waits for the Track V
gate), **D27** and **D35** (the paid outcome-eval pilot is approved, and waits for M82 and six
security preconditions), **D28** and **D33** (superpowers is removed totally; no Emberdoor asset may
invoke or require it; the name appears only on comparison pages, as the comparison arm of the
outcome eval and in the `NOTICE` attribution), **D29** and **D34** (configuration in global, team
and local layers; local wins except for keys the team locks), **D31** (M96, M97, M98, M99, M101,
M102, M103 and M107 start now, in parallel with the P0 set; M108 after M107's token measurement),
**D39** (research and construction of all departments start now: Phases 2–5, M104 and M106 no
longer wait for the Track V gate) and **D32** (all 29 graphify capabilities the analysis declined are
requirements; the ten that send content off the machine must make the sending explicit and
consented). The home of each row is the home written here. A threshold that a source left without
a value is an open question in `ROADMAP.md` §7.2, never a value assumed in this file. Row
priorities are kept verbatim from their sources; a milestone that D26 or D31 starts now is current
work whatever the priority of one of its rows says. Nothing here is a commitment to a date.

**Revision 2l (2026-12-17)** added the 14 rows `REQ-CMP-001` to `-014`, with their full text in
[`2026-12-17-refresh.md`](../research/parity/2026-12-17-refresh.md) §9.1, and corrected five homes that
revision 2i had moved out of §9.

**On 2026-12-31** the 12 rows `REQ-SP-035` to `-046` were added for D59. `ROADMAP.md` §5.14.3 names, for each, the
asset that replaces it and what is still missing.

**The consulting-department requirements (D38)** are not in this register. Their research merged
in revision 2g, and the 276 `REQ-CONS-…` requirements are in
[`consulting-register.md`](consulting-register.md), with homes on M110 to M134.

## 0. Sources and method

| Family | Source (path under `docs/research/` unless stated) | Ids |
|---|---|---|
| REQ-SP | `parity/superpowers.md` §4 (ids 007–009 were never issued). Ids 035–046 were issued by this register on 2026-12-31 for the supporting files and sister plugins that the analysis declined and D59 made requirements | 43 |
| REQ-ECCA | `parity/ecc-agents-commands-rules.md` §4 | 17 |
| REQ-ECCS | `parity/ecc-skills.md` §4 (ids 009, 013, 027, 028 were never issued) | 25 |
| REQ-ECCP | `parity/ecc-platform.md` §4 | 36 |
| REQ-ECCX | `parity/ecc-security-scanner.md` §4 | 32 |
| REQ-K410E | `parity/claude-skills-engineering.md` §4 | 27 |
| REQ-K410B | `parity/claude-skills-business.md` §4 | 33 |
| REQ-MKT | `parity/competitors-and-communication.md` §6 and §11 | 15 |
| REQ-BENCH-E | `benchmarks/2026-12-08-measurement-quality.md` §7 | 18 |
| REQ-BENCH-P | `benchmarks/2026-12-08-performance.md` §Requirements (merged as `867f7d3`) | 8 |
| REQ-GRAPH | `parity/graphify.md` §4: the project-graph plugin `emberdoor-graph` (ids 001–033). Ids 034–062 were issued by this register on 2026-12-08, one for each of the 29 capabilities that analysis declined (its Appendix A, verdict DECLINE) and the maintainer accepted as requirements (D32) | 62 |
| REQ-EXT | the external LLM review supplied by the maintainer (a digest kept outside the repository, in the session scratchpad); its claims about third parties are the reviewer's and unverified unless `competitors-and-communication.md` §11.2 verified them. REQ-EXT-CFG-001 is the maintainer's configuration-for-teams requirement of 2026-12-08 (amended the same day to three user-facing layers) | 14 |
| REQ-DOC | the 2026-12-08 docs audit; each defect was verified in code by this revision (file and line in the row) | 3 |
| REQ-ORCH | the 2026-12-08 orchestration finding (turn limits, ignored worktrees, network errors); branch `chore/agent-turn-limits`, commit `f32385c`, not merged | 3 |
| REQ-CMP | `parity/2026-12-17-refresh.md` §9.1: the second comparison (revision 2l, 2026-12-17) | 14 |

Method:

1. Ids, titles and source priorities were extracted by a script from the `REQ-…` headings of each
   source (`#### REQ-X-NNN · Title`, and `**REQ-BENCH-E-NNN — Title.**` in the benchmark). Source
   priorities are kept verbatim. The benchmark, the external review, the docs audit and the
   orchestration finding give no P-level per id, so this revision assigned one and marks it
   "planner-assigned".
2. Each id was placed in one cluster. A cluster joins ids that state the same need (for example
   REQ-ECCX-017 and REQ-ECCP-003 both gate `git commit --no-verify`) or that are interlocking parts
   of one mechanism (the receipt, the stack's verify commands and the completion gate). The
   "Deduplicated statements" column says which ids repeat which.
3. Each cluster has a home. A row may override its cluster's home (business rows that belong to a
   sibling department milestone, and the §9 declines).
4. A generator checked that every id is unique, that every id is in exactly one cluster, and that
   every §9 home carries a reason and a revisit condition. The counts in §1 are its output.

Home types:

- **existing milestone extended**: the milestone's section in `ROADMAP.md` gains boxes marked
  "Added by revision 2e". Milestones where work has started (M82, M87) were not extended (trigger T2);
- **new milestone**: M92–M109, in `ROADMAP.md` §5.14. Which of them are current work is the
  start-now table of `ROADMAP.md` §5.14.1 (D26, D31); M109's order is an open question there (Q121);
- **declined (§9)**: a row in `ROADMAP.md` §9 with one of the allowed reasons and a revisit
  condition. A decline is never silent.

## 1. Counts (computed by the generator; re-check with the commands in §6)

- Requirement rows: **350** (12 for the supporting files and sister plugins of superpowers (D59, 2026-12-31), 14 from the second comparison of 2026-12-17 (revision 2l), and the 324 of revisions 2e and 2f: 234 from the eight parity and competitor documents and the measurement benchmark, 8 from the performance benchmark, 33 from the graphify analysis and 29 issued by this register for the capabilities that analysis declined and the maintainer accepted (D32), 14 REQ-EXT including REQ-EXT-CFG-001, 3 REQ-DOC and 3 REQ-ORCH).
- Clusters after deduplication: **75**.
- By home type: new milestone **264** (added since revision 2e), existing milestone extended **74**, declined (§9) **12**. Revision 2o moved REQ-ECCS-029 from §9 to M148.
- By priority: P0 59, P1 148, P2 143 (source priorities kept verbatim; "planner-assigned" marks the ones the roadmap revisions set).
- By id family: REQ-SP 43, REQ-ECCA 17, REQ-ECCS 25, REQ-ECCP 36, REQ-ECCX 32, REQ-K410E 27, REQ-K410B 33, REQ-MKT 15, REQ-BENCH-E 18, REQ-GRAPH 62, REQ-EXT 13, REQ-DOC 3, REQ-ORCH 3, REQ-BENCH-P 8, REQ-EXT-CFG 1, REQ-CMP 14.
- By home: M93 39, M109 29, M103 20, M108 19, M96 19, M101 17, M100 16, M107 14, M97 13, §9 12, M94 12, M95 11, M25 10, M84 10, M102 10, M66 9, M105 8, M98 8, M88 7, M104 6, M89 6, M106 5, M92 5, M140 4, M24 4, M32 4, M90 3, M91 3, M99 3, M115 2, M136 2, M27 2, M28 2, M31 2, M83 2, M85 2, E1 1, E2 1, M112 1, M148 1, M26 1, M29 1, M33 1, M39 1, M60 1, M71 1.

## 2. Clusters

A cluster groups requirements that state the same need, or interlocking parts of one mechanism. The home is where the cluster's exit criteria live in `ROADMAP.md`; a row may override it (§3, "Home").

| Cluster | Need | Home | Rows | Members | Deduplicated statements |
|---|---|---|---|---|---|
| CL-01 | Independence from superpowers: normative texts, asset references, fallbacks, contribution policy (its coexistence row, SP-005, is declined by D28) | M92 | 6 | SP-001, SP-002, SP-003, SP-005, SP-006, SP-033 | SP-002 and SP-003 are the asset-level half of SP-001; SP-005 (coexistence) is declined by D28: no coexistence testing |
| CL-02 | Discipline configuration (`disciplines` key, profiles) and discipline routing | M93 | 2 | SP-027, SP-010 | SP-010 routing is the discipline-scale case of CL-29 |
| CL-03 | Design record before code, plans as a validated contract, execution ledger, reuse search, plan lint against decisions | M93 | 5 | SP-011, SP-012, SP-013, ECCS-008, K410E-014 | K410E-014 (plan lint against decisions) and ECCS-008 (reuse search) are fields of the SP-012 plan gate |
| CL-04 | Lifecycle playbooks per change type, plan executor, evidence-gated finish and release readiness | M93 | 5 | SP-020, SP-023, ECCA-004, ECCS-010, K410E-027 | ECCA-004 = SP-020 + SP-023 at playbook level; ECCS-010 adds right-sized ceremony per change type; K410E-027 is the finish verdict |
| CL-05 | General spec-and-quality review with dispositions, deduplication, adversarial verification and capped fix loops | M93 | 5 | SP-017, SP-018, SP-019, ECCA-003, K410E-012 | ECCA-003 = SP-017 (one reviewer, several dimensions, adversarial verification); SP-018 dispositions and SP-019 fix-loop cap close it; K410E-012 supplies its diff measurements |
| CL-06 | Root-cause debugging and bounded, stack-aware build repair | M93 | 2 | SP-016, ECCA-002 | ECCA-002 is the build-error case of SP-016's failed-fix counter |
| CL-07 | Rulings and sign-offs made on the human's behalf, recorded and surfaced | M93 | 2 | SP-028, K410E-025 | K410E-025 (sign-off record) and SP-028 (rulings) are one decision-fact pipeline |
| CL-08 | Rationalisations as a data file read by assets and gates | M93 | 1 | SP-025 | — |
| CL-09 | Brownfield comprehension: as-built behaviour inventory, never presented as intent | M93 | 3 | ECCA-015, K410E-026, K410B-023 | ECCA-015, K410E-026 and K410B-023 state one requirement three times: infer behaviour from code, label it observed, never intent |
| CL-10 | Verification receipts and the stack-aware completion gate (receipt.v1, verify profiles, stack detection, subagent coverage, evidence classes; its optional-interop row, MKT-015, is declined by D28) | M94 | 9 | SP-015, ECCS-011, ECCA-005, BENCH-E-016, EXT-002, EXT-009, K410E-013, K410E-011, MKT-015 | SP-015 = ECCS-011 = BENCH-E-016 = EXT-002 + EXT-009 (one gate: a completion claim needs a verified receipt); ECCA-005 supplies the stack's verify commands; K410E-011 and K410E-013 are evidence classes of the same receipt; MKT-015 (reading another method's artefacts as an optional input) is declined by D28 |
| CL-11 | Test-first and fail-first evidence, test-quality checks, defects linked to test ids | M94 | 4 | SP-014, K410E-010, SP-032, ECCS-026 | K410E-010 (fail-first for bug fixes) is the bug-fix case of SP-014 (test-first order); ECCS-026 links the failing test id to the defect |
| CL-12 | Compatibility preflight: no gate silently inactive | M95 | 2 | ECCX-032, EXT-006 | ECCX-032 = EXT-006 |
| CL-13 | Hook and configuration registry: effective state, failure policy, input bounds, MCP health, doctor surface, install preview, docs drift | M95 | 8 | ECCP-001, ECCP-004, ECCP-006, ECCP-016, ECCP-018, ECCP-019, DOC-002, DOC-003 | DOC-002 and DOC-003 are instances of ECCP-001's "one registry, docs generated from data" |
| CL-14 | Agent-surface scanner core: `emberdoor scan`, rule catalogue as data, source kind, severity, contracts, exit codes 0/1/2, baseline and suppressions, SARIF, false-positive corpus, CI and doctor | M96 | 11 | ECCX-001, ECCX-002, ECCX-003, ECCX-004, ECCX-005, ECCX-006, ECCX-007, ECCX-008, ECCX-009, ECCX-015, ECCX-016 | ECCX-001..009 are one scanner; ECCX-015 and -016 are its quality and CI halves |
| CL-15 | Scanner extensions: plugin/MCP provenance offline, leak sweep, fix proposals, hook-script writability, hidden content, CI workflow rules, pre-install audit | M96 | 8 | ECCX-010, ECCX-011, ECCX-012, ECCX-013, ECCX-014, ECCX-024, ECCA-016, K410E-007 | ECCA-016 = ECCX-011 (pre-publication leak sweep); K410E-007 is ECCX-010 run before install instead of after |
| CL-16 | Security levels per category (ADR-0005): four levels, presets, merge and floors, disclosure, enforced/partial/advisory labels | M97 | 5 | ECCX-022, ECCX-025, ECCX-027, ECCX-028, ECCX-029 | — |
| CL-17 | New runtime gates: git hook bypass, secret-bearing path reads, outbound network commands, untrusted-content quarantine, write-time insecure patterns | M97 | 6 | ECCX-017, ECCP-003, ECCX-018, ECCX-019, ECCX-023, K410E-019 | ECCX-017 = ECCP-003 (gate `--no-verify` and `core.hooksPath`) |
| CL-18 | The user's own rules, enforced: rules as data, fail-closed user gates, conventions, mechanisable-rule conversion, rule packs, correction-to-rule ladder, CLAUDE.md enforcement audit, work modes | M98 | 8 | ECCP-002, ECCX-026, ECCS-014, ECCA-007, ECCA-006, K410E-015, MKT-005, ECCA-017 | ECCP-002 = ECCX-026 = ECCS-014 (user rules as data, enforced by the existing guards); ECCA-007 and K410E-015 are the two routes into it (rule text, remembered correction); MKT-005 is its audit report; ECCA-006 packages rules; ECCA-017 is a rule kind (mode policy) |
| CL-19 | Signed provenance and tamper-evident records: release anchor outside the plugin directory, hash-chained action ledger | M99 | 3 | ECCX-031, EXT-003, K410B-026 | ECCX-031 = EXT-003; K410B-026 applies the same anchor idea to the action ledger |
| CL-20 | Gate telemetry that can answer "did the gate help": joinable events, match context, escalation outcomes, precision with intervals, false-block corpora, security decision log, tracked-over-time metrics | M100 | 8 | BENCH-E-001, BENCH-E-002, BENCH-E-003, BENCH-E-004, BENCH-E-005, ECCP-033, ECCX-021, EXT-012 | ECCP-033 (false-block corpus) and BENCH-E-001..005 produce the numbers EXT-012 asks to track; ECCX-021 is the security subset |
| CL-21 | Run diagnosis with cited evidence and redaction | M100 | 2 | SP-026, ECCS-024 | SP-026 = ECCS-024 (diagnose a run from its record, cite, redact) |
| CL-22 | Measured token overhead: structural format detection, per-subagent attribution, golden-fixture ingest, cost per wave, published context cost, recall threshold honoured | M88 | 7 | BENCH-E-006, BENCH-E-007, BENCH-E-008, BENCH-E-009, MKT-006, DOC-001, BENCH-P-006 | BENCH-E-006..008 and BENCH-P-006 are the defects that keep M88's "measured" figure from being measured; DOC-001 sets the recall figure M88 budgets |
| CL-23 | Orchestration resilience: turn budgets, stop reasons, checkpoint before the cap, salvage of partial work, delegation completion, context pressure, overlap and isolation proof, network-failure recovery | M101 | 11 | BENCH-E-010, BENCH-E-011, BENCH-E-012, ECCA-010, ECCP-027, ECCP-035, SP-021, SP-022, ORCH-001, ORCH-002, ORCH-003 | BENCH-E-010..012 = ORCH-001..003 measured; ECCA-010 is the completion half; ECCP-027 is the single-session checkpoint; SP-021 = ECCP-035 (overlap) and SP-022 = ORCH-002 (isolation proof) |
| CL-24 | Bounded loops and measured improvement: loop contract, keep/revert, parallel attempts, verified checkpoints | M101 | 6 | ECCA-011, ECCA-012, ECCS-015, ECCS-016, K410E-016, K410E-017 | ECCA-011 = ECCS-015 (bounded loop contract); K410E-017 = ECCS-016 (keep/revert loop); K410E-016 and ECCA-012 are its variants |
| CL-25 | Learning within the one memory model: event-derived candidates, fact usage, session recap, episodic recall over Emberdoor records, export/import as candidates, evolution proposals | M102 | 6 | ECCP-007, ECCP-008, ECCP-009, ECCP-010, ECCP-012, ECCP-014 | one memory model: every ECCP input enters as a candidate for memory-curator |
| CL-26 | Raw-transcript recall and a user-scope fact root | M102 (ECCP-013: §9) | 3 | SP-030, ECCP-011, ECCP-013 | — |
| CL-27 | Activation (trigger) testing and behavioural compliance per asset | M103 | 5 | K410E-001, K410E-002, K410E-003, ECCS-005, SP-024 | K410E-001..003 = ECCS-005 + SP-024 at different granularity (activation vs behaviour under pressure); one runner |
| CL-28 | Catalogue hygiene: collisions, freshness, lifecycle, lint, dependency declaration, self-test, authoring skill, declaration audit, command index, invisible Unicode | M103 | 10 | ECCS-001, ECCS-002, ECCS-003, ECCS-006, ECCS-007, K410E-006, K410E-008, ECCA-008, ECCA-009, ECCP-036 | ECCS-006 lint, ECCA-009 declaration audit and ECCP-036 hygiene are one validate-assets extension; ECCS-001 adds collisions |
| CL-29 | Catalogue-scale routing, listing budget, department routing and asset health | M103 | 6 | K410E-004, K410E-005, ECCP-028, K410B-001, ECCP-015, K410E-009 | K410E-004 = ECCP-028 (route instead of loading eagerly); K410B-001 is the department case; ECCP-015 = K410E-009 (asset health from use) |
| CL-30 | Stack packs as data, per-project selection, language review packs, locale and i18n checks | M104 | 6 | ECCS-018, ECCS-004, ECCP-017, ECCA-001, ECCS-019, K410E-022 | ECCS-019 = K410E-022 (locale and i18n completeness); ECCS-004 = ECCP-017 (select from repository evidence) |
| CL-31 | Pilot harness and the portability decision | M105 | 8 | ECCP-029, ECCP-030, ECCP-031, ECCP-032, K410E-018, SP-031, MKT-011, EXT-007 | ECCP-029 = K410E-018 capability matrix; MKT-011 = EXT-007 (portability decided with evidence) |
| CL-32 | Outcome evaluation redesign: Emberdoor-only B1, arm hashes, measured envelope, pilot, two-level scoring, eval receipts, platform eval reproduction | M84 | 10 | SP-004, BENCH-E-013, BENCH-E-014, BENCH-E-015, BENCH-E-017, BENCH-E-018, MKT-003, ECCP-034, EXT-004, EXT-011 | SP-004 = BENCH-E-013 (B1 is Emberdoor only); ECCP-034 = BENCH-E-018 (run receipts); EXT-011 = BENCH-E-017; EXT-004 is already an M84 box |
| CL-33 | Rule-enforcement proof: first-party comparator arm and the enforceability dataset page | M83 | 2 | MKT-002, MKT-009 | — |
| CL-34 | Published limits: disciplines, declined domains, security cells, network and telemetry inventory, affiliation, schema-valid is not correct | M89 | 6 | SP-034, ECCS-025, ECCX-030, MKT-010, MKT-013, EXT-001 | each is a line on the M89 limits page |
| CL-35 | Category-honest first screen and positioning | M90 | 3 | MKT-001, EXT-008, EXT-013 | EXT-008 is tested against MKT-001's substitution test (competitors §11.3) |
| CL-36 | Install friction against the competitor set | M85 | 1 | MKT-004 | — |
| CL-37 | Launch artefact, directory presence and competitor watch | M91 | 3 | MKT-007, MKT-008, MKT-014 | — |
| CL-38 | Agent office extensions: gate stops, cost and context, memory and handoffs, integrity, replay, notifications, statusline, prior art, visual companion | M66 | 9 | ECCP-020, ECCP-021, ECCP-022, ECCP-023, ECCP-024, ECCP-025, ECCP-026, MKT-012, SP-029 | MKT-012 sets the stop condition for the whole extension set |
| CL-39 | Real-world validation evidence: external installs, contracts stressed by real runs | E1 | 2 | EXT-005, EXT-010 | EXT-005 restates E1 and issue #11; EXT-010 restates E2 and issue #12 |
| CL-40 | Business shared context: organisation profile, metric registry, offline readable artefacts | M106 | 3 | K410B-002, K410B-006, K410B-030 | — |
| CL-41 | Decision quality: isolated deliberation, pre-mortem, cooling-off lock, objective cascade | M32 | 4 | K410B-003, K410B-004, K410B-005, K410B-007 | — |
| CL-42 | Commercial: revenue metrics, deal check, price book, evidence-backed questionnaire answers | M24 | 4 | K410B-008, K410B-009, K410B-010, K410B-011 | — |
| CL-43 | Support: customer health and queue staffing | M27 | 2 | K410B-012, K410B-013 | — |
| CL-44 | Product research and experiments | M31 | 2 | K410B-014, K410B-022 | — |
| CL-45 | Marketing measurement and built-site checks | M25 | 3 | K410B-015, K410B-016, K410B-017 | — |
| CL-46 | Outbound copy gate, approval ledger, voice profile, manipulative-design tripwire, channel limits, competitor evidence | M25 | 8 | K410B-018, K410B-019, K410B-020, K410B-021, ECCS-021, ECCS-022, ECCS-023, CMP-013 | ECCS-022 = K410B-018 (outbound copy gate); ECCS-023 is its approval ledger; ECCS-021 = K410B-021 (competitor evidence); CMP-013 adds versions, differences and stored queries, and generalises MKT-014 (CL-37) |
| CL-47 | People and procurement registers: access reviews, pay bands, spend and vendor scorecards | M28 | 3 | K410B-027, K410B-032, K410B-033 | — |
| CL-48 | Change-communication consistency | M33 | 1 | K410B-024 | — |
| CL-49 | Regulatory clocks beyond M39 | M39 | 1 | K410B-025 | — |
| CL-50 | Catalogue rows for unlisted sector schemes | M71 | 1 | K410B-028 | — |
| CL-51 | Unattended runs: governed scheduling, stop path and heartbeat | M136 | 2 | K410B-029, ECCX-020 | ECCX-020 is the supervision half of K410B-029 |
| CL-52 | Engineering and research breadth deferred: epic coordination, regulated-domain reviewers, code-level impact ledger, post-deploy checks, cited research and literature review, visual UI review, feature flags, chaos, tech debt, data pipelines | §9 (ECCS-029: M148) | 11 | ECCA-013, ECCA-014, ECCS-012, ECCS-017, ECCS-020, ECCS-029, K410E-020, K410E-021, K410E-023, K410E-024, K410B-031 | — |
| CL-53 | Runtime cost, measured and gated: hook timing, a bench command, a latency budget on three OSes, regression history, MCP latency, cold start | M100 | 7 | ECCP-005, BENCH-P-001, BENCH-P-002, BENCH-P-003, BENCH-P-004, BENCH-P-007, BENCH-P-008 | ECCP-005 = BENCH-P-003 (one hook latency budget on three operating systems); the performance benchmark proposed these as "M92 · Runtime cost, measured and gated" — M92 is the independence milestone in revision 2e, so they land in M100 |
| CL-54 | Memory that stays fast as it grows (recall and writes not linear in fact count) | M102 | 1 | BENCH-P-005 | BENCH-P-005 fixes defects D1-D3 of the performance benchmark |
| CL-55 | Configuration for teams: defaults, global, team (tracked) and local (untracked) layers, team locks, visible loosening | M95 | 1 | EXT-CFG-001 | keeps fact-0026 ("strictest wins") through team locks and fact-0025 (the CLI never widens permissions automatically); it changes fact-0026's scope, so it needs an ADR |
| CL-56 | Project graph, the contract and the deterministic build: graph.v1, standard-library extractors with stated blind spots, incremental rebuild by content hash, scope and sensitive-file rules, edge basis and evidence, a derived and canonical artefact | M107 | 6 | GRAPH-001, GRAPH-002, GRAPH-004, GRAPH-005, GRAPH-006, GRAPH-028 | the graph is a derived cache, not a fifth memory tier; graph.v1 lives in the kernel schemas directory because it has consumers outside its producer |
| CL-57 | Project graph, asking it safely: a command-line query surface with exit codes and a token budget; a stale or missing graph is could-not-measure | M107 | 2 | GRAPH-007, GRAPH-009 | — |
| CL-58 | Project graph as orientation, measured: context-broker uses the graph when fresh; the token effect is measured before any claim | M107 | 2 | GRAPH-010, GRAPH-011 | GRAPH-011 is the claim rule for GRAPH-010: no sentence about tokens before a run file exists |
| CL-59 | Project graph, trust and packaging: nothing leaves the machine, published limits, packaging by the runbook, the clean-room rule | M107 | 4 | GRAPH-029, GRAPH-031, GRAPH-032, GRAPH-033 | GRAPH-029 and GRAPH-031 add entries to the M89 limits page; GRAPH-033 answers the source's licence change (MIT at 0.8.25, Apache-2.0 at 0.9.128) |
| CL-60 | Project graph, depth and reach: symbol tier, external-index importers, Emberdoor records as nodes, deterministic grouping, several roots, the opt-in reading pass, non-code inputs | M108 | 7 | GRAPH-003, GRAPH-022, GRAPH-012, GRAPH-020, GRAPH-025, GRAPH-023, GRAPH-024 | GRAPH-022 is the route to languages the zero-dependency rule keeps out of the standard-library tier |
| CL-61 | Project graph, consumers: MCP tools, impact of a change, the kernel blast-radius gate, the lateral probe, review scope, tests and traceability | M108 | 6 | GRAPH-008, GRAPH-013, GRAPH-014, GRAPH-015, GRAPH-016, GRAPH-017 | GRAPH-013 is the structural half of ECCS-012 (declined in CL-52); GRAPH-014 is a kernel gate and depends on M82; GRAPH-015 extends the lateral eval (M13, M14) |
| CL-62 | Project graph, outputs for people: a local viewer, a report and a token-bounded map, text exports | M108 | 3 | GRAPH-018, GRAPH-019, GRAPH-021 | GRAPH-019 implements the token-bounded map of ECCA-015(b) (CL-09); GRAPH-018 adds one panel to CL-38 (M66) |
| CL-63 | Project graph, operating it: freshness without a daemon, settings in the three layers, measured size and time | M108 | 3 | GRAPH-026, GRAPH-027, GRAPH-030 | GRAPH-027 places its keys in the layers of EXT-CFG-001 (CL-55) and adds nothing to the layer model; GRAPH-030 uses the bench surface of CL-53 |
| CL-64 | Project graph, capabilities that send content or a request off the machine, each explicit and consented (D32): URL fetcher and its guard, model backends and their settings, graph-database push and export, workspace export, live database introspection, update check, hosted graphs | M109 | 11 | GRAPH-034, GRAPH-035, GRAPH-036, GRAPH-037, GRAPH-038, GRAPH-039, GRAPH-040, GRAPH-042, GRAPH-043, GRAPH-044, GRAPH-045 | the ten capabilities the analysis declined because they send content or a request off the machine, plus the fetch guard that exists only with a fetcher; D32 accepts them on the condition that the sending is explicit and consented, which amends GRAPH-029 to cover the default path |
| CL-65 | Project graph, memory and activation channels of the source: saved answers and lessons, a query log, a CLAUDE.md section, a read guard, a compatibility no-op, installers for other assistants | M109 | 7 | GRAPH-046, GRAPH-047, GRAPH-048, GRAPH-049, GRAPH-050, GRAPH-051, GRAPH-052 | GRAPH-046 and -047 meet the source's capability through CL-25's candidates, not a fifth memory tier; GRAPH-052 depends on CL-31 (pilot harness) |
| CL-66 | Project graph, the source's formats, scores and inputs: Cypher file, numeric confidence, note vault, merge driver, non-Latin tokenisation, the no-op flag, transcription model choice, branch selection | M109 | 8 | GRAPH-041, GRAPH-053, GRAPH-054, GRAPH-055, GRAPH-056, GRAPH-057, GRAPH-058, GRAPH-059 | GRAPH-041 and -054 are additional formats beside GRAPH-021's neutral exports; GRAPH-053 is added beside, not instead of, GRAPH-006's basis and evidence; GRAPH-055 complements GRAPH-028 |
| CL-67 | Project graph, external tools: consented installation, discovery and persistence, a support link | M109 | 3 | GRAPH-060, GRAPH-061, GRAPH-062 | GRAPH-060 and -061 concern only the external tools of GRAPH-022 and GRAPH-024; the plugin itself stays Node standard library |
| CL-68 | Proof that a passing run means something: no test ran, a test cannot fail, tests removed or skipped, rules loosened by the change itself | M140 | 4 | CMP-001, CMP-010, CMP-011, CMP-012 | CMP-010 complements SP-014 and K410E-010 (a bug that existed); CMP-011 brings the outcome judge's checks into a session |
| CL-69 | Git actions that lose or misplace work: files never committed, commits on the default branch | M93 | 2 | CMP-003, CMP-004 | CMP-003 extends SP-023 to ignored files |
| CL-70 | Gates on keys in a commit and on switching the hooks off | M97 | 2 | CMP-009, CMP-014 | CMP-009 is the commit-time case of ECCX-011 (repository sweep) |
| CL-71 | Business data read safely: the right account, missing is not zero, a rate on its own total | M106 | 2 | CMP-006, CMP-008 | CMP-008 adds a check to the metric registry of K410B-006 |
| CL-72 | A change of payment details is held for a person | M112 | 1 | CMP-007 | — |
| CL-73 | Old and new code compared on the same inputs | M115 | 1 | CMP-002 | extends REQ-CONS-TECH-011 of the consulting register |
| CL-74 | Prohibited AI practices listed with their dates | M60 | 1 | CMP-005 | the missing text is a defect, fixed without waiting for M60 |
| CL-75 | The supporting files and the sister plugins of superpowers that the analysis declined (D59) | M93 (SP-046: M102) | 12 | SP-035 to SP-046 | the two sister plugins it did not decline have their rows already: SP-030 (transcript recall) and SP-020 (when to go on without asking) |

## 3. Rows

Source paths are under `docs/research/` unless stated. "§9" homes carry the allowed reason and the revisit condition of `ROADMAP.md` §9.

| Id | Title | Source | Priority | Cluster | Home |
|---|---|---|---|---|---|
| REQ-SP-001 | Normative texts no longer declare a superpowers dependency | parity/superpowers.md | P0 | CL-01 | M92 |
| REQ-SP-002 | No asset invokes a `superpowers:` skill | parity/superpowers.md | P0 | CL-01 | M92 |
| REQ-SP-003 | Fallback files are retired once owned skills exist | parity/superpowers.md | P0 | CL-01 | M92 |
| REQ-SP-004 | Outcome-eval arms measure Emberdoor without superpowers | parity/superpowers.md | P0 | CL-32 | M84 |
| REQ-SP-005 | Coexistence with an installed superpowers is detected and configurable | parity/superpowers.md | P0 | CL-01 | §9: deliberately deferred trade, permanently (D28: total removal of superpowers, no coexistence testing); revisit never — third-party name collisions in general are reported by REQ-ECCS-001 |
| REQ-SP-006 | Bilingual site, README and NOTICE describe Emberdoor as self-contained | parity/superpowers.md | P0 | CL-01 | M92 |
| REQ-SP-010 | Discipline routing is injected, budgeted and measured | parity/superpowers.md | P0 | CL-02 | M93 |
| REQ-SP-011 | A change needing design cannot reach code before an approved design record | parity/superpowers.md | P1 | CL-03 | M93 |
| REQ-SP-012 | Plans are a validated contract (`plan.v2`) with task interfaces and test steps | parity/superpowers.md | P1 | CL-03 | M93 |
| REQ-SP-013 | Plan execution keeps a machine ledger that survives compaction | parity/superpowers.md | P1 | CL-03 | M93 |
| REQ-SP-014 | Test-first evidence is checked by a gate, per project | parity/superpowers.md | P0 | CL-11 | M94 |
| REQ-SP-015 | The completion gate is fresh, configurable and covers subagents | parity/superpowers.md | P1 | CL-10 | M94 |
| REQ-SP-016 | Debugging sessions record hypotheses and stop after N failed fixes | parity/superpowers.md | P1 | CL-06 | M93 |
| REQ-SP-017 | A general spec-and-quality reviewer works from a range-guarded review package | parity/superpowers.md | P1 | CL-05 | M93 |
| REQ-SP-018 | Every review finding gets a recorded disposition | parity/superpowers.md | P1 | CL-05 | M93 |
| REQ-SP-019 | Fix loops are capped, escalate by model tier, and end in recorded adjudication | parity/superpowers.md | P1 | CL-05 | M93 |
| REQ-SP-020 | A plan executor runs tasks with per-task review and deterministic stop conditions | parity/superpowers.md | P1 | CL-04 | M93 |
| REQ-SP-021 | Parallel fan-out is refused when declared file sets overlap | parity/superpowers.md | P2 | CL-23 | M101 |
| REQ-SP-022 | Worktree creation records isolation proof and a baseline test run | parity/superpowers.md | P2 | CL-23 | M101 |
| REQ-SP-023 | Finishing a branch is a fixed, evidence-gated decision | parity/superpowers.md | P1 | CL-04 | M93 |
| REQ-SP-024 | Discipline assets ship with behavioural pressure tests | parity/superpowers.md | P1 | CL-27 | M93 |
| REQ-SP-025 | Rationalisations are a data file used by assets and by gates | parity/superpowers.md | P1 | CL-08 | M93 |
| REQ-SP-026 | Session diagnosis with cited evidence and redaction | parity/superpowers.md | P2 | CL-21 | M100 |
| REQ-SP-027 | Discipline settings live in `.emberdoor/config.json` with profiles | parity/superpowers.md | P0 | CL-02 | M93 |
| REQ-SP-028 | Rulings made on the human's behalf reach the human and memory | parity/superpowers.md | P1 | CL-07 | M93 |
| REQ-SP-029 | Visual companion for design decisions | parity/superpowers.md | P2 | CL-38 | M66 |
| REQ-SP-030 | Optional transcript recall without runtime dependencies | parity/superpowers.md | P2 | CL-26 | M102 (D74, revision 2i; §9 until then) |
| REQ-SP-031 | Discipline assets are harness-neutral in wording | parity/superpowers.md | P2 | CL-31 | M105 |
| REQ-SP-032 | Test-quality checks (mirror assertions, mock assertions) | parity/superpowers.md | P2 | CL-11 | M94 |
| REQ-SP-033 | Contribution policy for agent-authored PRs to Emberdoor | parity/superpowers.md | P2 | CL-01 | M92 |
| REQ-SP-034 | Published limits name what the disciplines cannot enforce | parity/superpowers.md | P0 | CL-34 | M89 |
| REQ-SP-035 | What a discipline says is tested under pressure, not made persuasive | `parity/superpowers.md` §3.2 row 21; declined there, a requirement by D59 (revision 2i); id issued by this register | P2 (planner-assigned) | CL-75 | M93 |
| REQ-SP-036 | Guidance of a vendor is cited with its address and the day it was read, never copied | `parity/superpowers.md` §3.2 row 22; declined there, a requirement by D59 (revision 2i); id issued by this register | P2 (planner-assigned) | CL-75 | M93 |
| REQ-SP-037 | The flow of a skill can be read as a diagram that needs no program to draw | `parity/superpowers.md` §3.2 row 24; declined there, a requirement by D59 (revision 2i); id issued by this register | P2 (planner-assigned) | CL-75 | M93 |
| REQ-SP-038 | A shell script that a change touches is checked before the change is called done | `parity/superpowers.md` §3.2 row 32; declined there, a requirement by D59 (revision 2i); id issued by this register | P2 (planner-assigned) | CL-75 | M93 |
| REQ-SP-039 | A logo or an icon is exported from its source and has its rights written down | `parity/superpowers.md` §3.2 row 34; declined there, a requirement by D59 (revision 2i); id issued by this register | P2 (planner-assigned) | CL-75 | M93 |
| REQ-SP-040 | A page is looked at in a real browser before it is called done | `parity/superpowers.md` §3.4, read from the marketplace description only; declined there, a requirement by D59 (revision 2i); id issued by this register | P2 (planner-assigned) | CL-75 | M93 |
| REQ-SP-041 | Prose follows a stated house style | `parity/superpowers.md` §3.4, read from the marketplace description only; declined there, a requirement by D59 (revision 2i); id issued by this register | P2 (planner-assigned) | CL-75 | M93 |
| REQ-SP-042 | Code that does the same job twice is found, even under other names | `parity/superpowers.md` §3.4, read from the marketplace description only; declined there, a requirement by D59 (revision 2i); id issued by this register | P2 (planner-assigned) | CL-75 | M93 |
| REQ-SP-043 | A person who writes a plugin or a skill has current rules and a procedure to follow | `parity/superpowers.md` §3.4, read from the marketplace description only; declined there, a requirement by D59 (revision 2i); id issued by this register | P2 (planner-assigned) | CL-75 | M93 |
| REQ-SP-044 | A version that is not released yet can be installed on purpose | `parity/superpowers.md` §3.4, read from the marketplace description only; declined there, a requirement by D59 (revision 2i); id issued by this register | P2 (planner-assigned) | CL-75 | M93 |
| REQ-SP-045 | Several agents work on one task and somebody sees how each is doing | `parity/superpowers.md` §3.4, read from the marketplace description only; declined there, a requirement by D59 (revision 2i); id issued by this register | P2 (planner-assigned) | CL-75 | M93 |
| REQ-SP-046 | What an agent learns in a project is kept, on the machine, and can be read back | `parity/superpowers.md` §3.4, read from the marketplace description only; declined there, a requirement by D59 (revision 2i); id issued by this register | P2 (planner-assigned) | CL-75 | M102 |
| REQ-ECCA-001 | Language review packs on one review engine | parity/ecc-agents-commands-rules.md | P1 | CL-30 | M104 |
| REQ-ECCA-002 | Bounded, stack-aware build and type-error repair | parity/ecc-agents-commands-rules.md | P1 | CL-06 | M93 |
| REQ-ECCA-003 | Multi-dimension diff review with dedup and adversarial verification | parity/ecc-agents-commands-rules.md | P0 | CL-05 | M93 |
| REQ-ECCA-004 | Gated lifecycle playbooks: plan, test-first, change, fix, refine, finish | parity/ecc-agents-commands-rules.md | P0 | CL-04 | M93 |
| REQ-ECCA-015 | Brownfield comprehension: behaviour specs and codemaps | parity/ecc-agents-commands-rules.md | P1 | CL-09 | M93 |
| REQ-ECCA-005 | Deterministic stack detection that drives selection and verification | parity/ecc-agents-commands-rules.md | P1 | CL-10 | M94 |
| REQ-ECCA-006 | Installable, path-scoped rule packs with collision and drift checks | parity/ecc-agents-commands-rules.md | P1 | CL-18 | M98 |
| REQ-ECCA-007 | Every mechanisable rule becomes an enforced, tested check | parity/ecc-agents-commands-rules.md | P0 | CL-18 | M98 |
| REQ-ECCA-017 | Work modes enforced by tool policy | parity/ecc-agents-commands-rules.md | P2 | CL-18 | M98 |
| REQ-ECCA-008 | Skills are the command layer; a generated, collision-checked command index | parity/ecc-agents-commands-rules.md | P2 | CL-28 | M103 |
| REQ-ECCA-009 | Agent declaration audit: tools, triggers and harness changes | parity/ecc-agents-commands-rules.md | P1 | CL-28 | M103 |
| REQ-ECCA-010 | Delegation completion contract, enforced | parity/ecc-agents-commands-rules.md | P1 | CL-23 | M101 |
| REQ-ECCA-011 | Bounded autonomous loops with a scored evaluator | parity/ecc-agents-commands-rules.md | P2 | CL-24 | M101 |
| REQ-ECCA-012 | Verified checkpoints | parity/ecc-agents-commands-rules.md | P2 | CL-24 | M101 |
| REQ-ECCA-013 | Epic coordination across agents and people | parity/ecc-agents-commands-rules.md | P2 | CL-52 | §9: insufficient evidence of value; revisit when a Track V interview or E1 project names cross-agent epic coordination |
| REQ-ECCA-014 | Specialist reviewers for regulated, network and text-processing domains | parity/ecc-agents-commands-rules.md | P2 | CL-52 | §9: insufficient evidence of value (ECCA Q6); revisit when a user or interview asks for clinical, network-device or script-aware review |
| REQ-ECCA-016 | Pre-publication sanitisation gate for open-sourcing a private codebase | parity/ecc-agents-commands-rules.md | P2 | CL-15 | M96 |
| REQ-ECCS-001 | Trigger-collision detection across the installed catalogue | parity/ecc-skills.md | P1 | CL-28 | M103 |
| REQ-ECCS-002 | Freshness of version-sensitive facts inside assets | parity/ecc-skills.md | P1 | CL-28 | M103 |
| REQ-ECCS-003 | Asset lifecycle states and supersession | parity/ecc-skills.md | P2 | CL-28 | M103 |
| REQ-ECCS-004 | Per-project asset selection from repository evidence | parity/ecc-skills.md | P1 | CL-30 | M104 |
| REQ-ECCS-005 | Behavioural compliance measurement per asset | parity/ecc-skills.md | P1 | CL-27 | M103 |
| REQ-ECCS-006 | Authoring lint extensions for catalogue hygiene | parity/ecc-skills.md | P1 | CL-28 | M103 |
| REQ-ECCS-007 | Machine-readable external-dependency declaration | parity/ecc-skills.md | P1 | CL-28 | M103 |
| REQ-ECCS-008 | Reuse-before-build search | parity/ecc-skills.md | P2 | CL-03 | M93 |
| REQ-ECCS-010 | Change-type delivery playbooks with right-sized ceremony | parity/ecc-skills.md | P1 | CL-04 | M93 |
| REQ-ECCS-011 | Stack-aware verification runner that feeds the Stop gate | parity/ecc-skills.md | P0 | CL-10 | M94 |
| REQ-ECCS-012 | Code-level impact analysis and downstream regression ledger | parity/ecc-skills.md | P2 | CL-52 | §9: no capacity in horizon; revisit when M15 is released and a user asks for code-level impact |
| REQ-ECCS-015 | Bounded loop contract | parity/ecc-skills.md | P1 | CL-24 | M101 |
| REQ-ECCS-016 | Measured improvement loop | parity/ecc-skills.md | P2 | CL-24 | M101 |
| REQ-ECCS-017 | Post-deploy verification of a live target | parity/ecc-skills.md | P2 | CL-52 | §9: no capacity in horizon; revisit when M94 receipts ship and an E1 project deploys with Emberdoor |
| REQ-ECCS-026 | Defects and requirements linked to fixed test ids | parity/ecc-skills.md | P1 | CL-11 | M94 |
| REQ-ECCS-014 | Project conventions captured and enforced | parity/ecc-skills.md | P1 | CL-18 | M98 |
| REQ-ECCS-018 | Stack packs: extending stacks as data, with a published boundary | parity/ecc-skills.md | P1 | CL-30 | M104 |
| REQ-ECCS-019 | Locale-file consistency check | parity/ecc-skills.md | P2 | CL-30 | M104 |
| REQ-ECCS-020 | General cited research with a reproducible search log | parity/ecc-skills.md | P2 | CL-52 | §9: insufficient evidence of value (research-domain ships today); revisit when a user asks for a reproducible search log |
| REQ-ECCS-021 | Competitive landscape analysis with bias controls | parity/ecc-skills.md | P2 | CL-46 | M25 |
| REQ-ECCS-022 | Voice profile as data, plus outbound-copy lint | parity/ecc-skills.md | P2 | CL-46 | M25 |
| REQ-ECCS-023 | Approval ledger for agent-drafted outbound messages | parity/ecc-skills.md | P2 | CL-46 | M25 |
| REQ-ECCS-024 | Evidence-based failure report for an agent run | parity/ecc-skills.md | P2 | CL-21 | M100 |
| REQ-ECCS-029 | Visual UI review with screenshot evidence | parity/ecc-skills.md | P2 | CL-52 | M148 (D130, revision 2o; §9 until then) |
| REQ-ECCS-025 | Published limits for every declined domain | parity/ecc-skills.md | P0 | CL-34 | M89 |
| REQ-ECCP-001 | Every hook and gate is listed from one registry with its effective state | parity/ecc-platform.md | P1 | CL-13 | M95 |
| REQ-ECCP-002 | Users add their own mechanical rules as data, enforced by the kernel | parity/ecc-platform.md | P1 | CL-18 | M98 |
| REQ-ECCP-003 | Commands that bypass the project's own checks are gated | parity/ecc-platform.md | P1 | CL-17 | M97 |
| REQ-ECCP-004 | Each hook's failure policy and input bounds are declared, tested and stated consistently | parity/ecc-platform.md | P1 | CL-13 | M95 |
| REQ-ECCP-005 | Hook latency has a budget, measured on three operating systems | parity/ecc-platform.md | P1 | CL-53 | M100 |
| REQ-ECCP-006 | MCP servers that keep failing are visible, and calls to them can be held | parity/ecc-platform.md | P2 | CL-13 | M95 |
| REQ-ECCP-007 | Repeated friction becomes a reviewable learning candidate, derived from Emberdoor's own events | parity/ecc-platform.md | P1 | CL-25 | M102 |
| REQ-ECCP-008 | Fact usefulness is measured, and confidence changes only through the curator with that evidence | parity/ecc-platform.md | P1 | CL-25 | M102 |
| REQ-ECCP-009 | The next session knows what the last one did, from a mechanical recap | parity/ecc-platform.md | P1 | CL-25 | M102 |
| REQ-ECCP-010 | Episodic recall: search what earlier sessions did, with citations | parity/ecc-platform.md | P1 | CL-25 | M102 |
| REQ-ECCP-011 | Opt-in recall over raw local transcripts | parity/ecc-platform.md | P2 | CL-26 | M102 (D74, revision 2i; §9 until then) |
| REQ-ECCP-012 | Memory can be exported and imported between projects, landing as candidates | parity/ecc-platform.md | P2 | CL-25 | M102 |
| REQ-ECCP-013 | A user-scope fact root, read into projects only by opt-in | parity/ecc-platform.md | P2 | CL-26 | §9: deliberately deferred trade (home-directory memory root); revisit after 1.0 with a threat model |
| REQ-ECCP-014 | Recurring memory can be turned into an asset proposal, never installed automatically | parity/ecc-platform.md | P2 | CL-25 | M102 |
| REQ-ECCP-015 | Skill and agent health is measured from their outcomes | parity/ecc-platform.md | P2 | CL-29 | M103 |
| REQ-ECCP-016 | The install shows its full plan, including hooks, settings edits and token cost, before writing anything | parity/ecc-platform.md | P1 | CL-13 | M95 |
| REQ-ECCP-017 | Emberdoor recommends plugins and a profile from what the repository shows | parity/ecc-platform.md | P2 | CL-30 | M104 |
| REQ-ECCP-018 | Doctor checks the user's whole instruction surface, not only Emberdoor's | parity/ecc-platform.md | P1 | CL-13 | M95 |
| REQ-ECCP-019 | Doctor output is machine-readable, as check results, without a composite score | parity/ecc-platform.md | P2 | CL-13 | M95 |
| REQ-ECCP-020 | The office shows which gates stopped whom, and why | parity/ecc-platform.md | P1 | CL-38 | M66 |
| REQ-ECCP-021 | The office shows tokens, cost and context pressure per session and per agent, labelled | parity/ecc-platform.md | P1 | CL-38 | M66 |
| REQ-ECCP-022 | The office shows memory and handoff state | parity/ecc-platform.md | P2 | CL-38 | M66 |
| REQ-ECCP-023 | The office shows what is installed and whether it is intact | parity/ecc-platform.md | P2 | CL-38 | M66 |
| REQ-ECCP-024 | The office can replay a past session and export a redacted snapshot | parity/ecc-platform.md | P2 | CL-38 | M66 |
| REQ-ECCP-025 | The user is told when an agent needs them | parity/ecc-platform.md | P2 | CL-38 | M66 |
| REQ-ECCP-026 | An optional Emberdoor statusline | parity/ecc-platform.md | P2 | CL-38 | M66 |
| REQ-ECCP-027 | Context pressure is signalled, and a checkpoint can be required at a threshold | parity/ecc-platform.md | P1 | CL-23 | M101 |
| REQ-ECCP-028 | Skill discovery stays within the eager-token budget at catalogue scale | parity/ecc-platform.md | P1 | CL-29 | M103 |
| REQ-ECCP-029 | A harness capability matrix and adapter record exist before any pilot harness | parity/ecc-platform.md | P1 | CL-31 | M105 |
| REQ-ECCP-030 | Emberdoor assets are emitted for a pilot harness from a neutral form, with degradation stated | parity/ecc-platform.md | P2 | CL-31 | M105 |
| REQ-ECCP-031 | The kernel MCP server works from any MCP-capable harness | parity/ecc-platform.md | P2 | CL-31 | M105 |
| REQ-ECCP-032 | The agent-surface audit covers other harnesses' configuration | parity/ecc-platform.md | P2 | CL-31 | M105 |
| REQ-ECCP-033 | Every blocking gate has a measured false-block rate and a regression corpus | parity/ecc-platform.md | P1 | CL-20 | M100 |
| REQ-ECCP-034 | Eval runs carry receipts and can be re-scored offline | parity/ecc-platform.md | P2 | CL-32 | M84 |
| REQ-ECCP-035 | Parallel agents are warned before they edit the same code | parity/ecc-platform.md | P2 | CL-23 | M101 |
| REQ-ECCP-036 | Shipped assets contain no invisible Unicode, no personal paths and no unknown hook keys | parity/ecc-platform.md | P1 | CL-28 | M103 |
| REQ-ECCX-001 | `emberdoor scan`: a deterministic, zero-dependency agent-surface scanner | parity/ecc-security-scanner.md | P0 | CL-14 | M96 |
| REQ-ECCX-002 | Surface coverage: every place that executes, grants or instructs | parity/ecc-security-scanner.md | P0 | CL-14 | M96 |
| REQ-ECCX-003 | Rule catalogue as data, with configurable rule sets | parity/ecc-security-scanner.md | P1 | CL-14 | M96 |
| REQ-ECCX-004 | Source kind: separate "running now" from "shipped as an example" | parity/ecc-security-scanner.md | P0 | CL-14 | M96 |
| REQ-ECCX-005 | Severity by what the finding enables; no grade as a gate | parity/ecc-security-scanner.md | P1 | CL-14 | M96 |
| REQ-ECCX-006 | Output contracts: `finding` with rule identity, `check-result.v1`, `review.v1` | parity/ecc-security-scanner.md | P0 | CL-14 | M96 |
| REQ-ECCX-007 | Exit codes 0 / 1 / 2 with an explicit precedence and threshold | parity/ecc-security-scanner.md | P0 | CL-14 | M96 |
| REQ-ECCX-008 | Baseline and suppression file, owned, reasoned and expiring | parity/ecc-security-scanner.md | P0 | CL-14 | M96 |
| REQ-ECCX-009 | SARIF 2.1.0 for GitHub code scanning | parity/ecc-security-scanner.md | P1 | CL-14 | M96 |
| REQ-ECCX-010 | Provenance of plugins, marketplaces and MCP packages — offline first | parity/ecc-security-scanner.md | P1 | CL-15 | M96 |
| REQ-ECCX-011 | Repository leak sweep (pre-release sanitisation) | parity/ecc-security-scanner.md | P2 | CL-15 | M96 |
| REQ-ECCX-012 | Fix proposals with verify-after-fix; never apply permission changes unasked | parity/ecc-security-scanner.md | P2 | CL-15 | M96 |
| REQ-ECCX-013 | Hook-script writability and a trust anchor for third-party hooks | parity/ecc-security-scanner.md | P1 | CL-15 | M96 |
| REQ-ECCX-014 | Hidden content and instruction-shaped text in every instruction surface | parity/ecc-security-scanner.md | P1 | CL-15 | M96 |
| REQ-ECCX-015 | False-positive discipline and a detection corpus with measured rates | parity/ecc-security-scanner.md | P1 | CL-14 | M96 |
| REQ-ECCX-016 | CI and `doctor` integration | parity/ecc-security-scanner.md | P1 | CL-14 | M96 |
| REQ-ECCX-017 | Git hook-bypass gate | parity/ecc-security-scanner.md | P1 | CL-17 | M97 |
| REQ-ECCX-018 | Secret-bearing path reads | parity/ecc-security-scanner.md | P1 | CL-17 | M97 |
| REQ-ECCX-019 | Outbound network commands from the shell | parity/ecc-security-scanner.md | P1 | CL-17 | M97 |
| REQ-ECCX-020 | Unattended-run supervision: stop path and heartbeat | parity/ecc-security-scanner.md | P2 | CL-51 | M136 (D81, revision 2i; §9 until then) |
| REQ-ECCX-021 | Security event log: decisions, not only blocks | parity/ecc-security-scanner.md | P2 | CL-20 | M100 |
| REQ-ECCX-023 | Untrusted-content quarantine (extract, then act) | parity/ecc-security-scanner.md | P2 | CL-17 | M97 |
| REQ-ECCX-024 | CI workflow security rules | parity/ecc-security-scanner.md | P1 | CL-15 | M96 |
| REQ-ECCX-026 | User-defined gate rules, fail closed | parity/ecc-security-scanner.md | P2 | CL-18 | M98 |
| REQ-ECCX-022 | One decision per category, four named levels, default = today | parity/ecc-security-scanner.md | P0 | CL-16 | M97 |
| REQ-ECCX-025 | Presets and an at-a-glance view | parity/ecc-security-scanner.md | P0 | CL-16 | M97 |
| REQ-ECCX-027 | Merge, floors and compatibility rules for levels | parity/ecc-security-scanner.md | P0 | CL-16 | M97 |
| REQ-ECCX-028 | Disclosure at install and an audit trail of level changes | parity/ecc-security-scanner.md | P1 | CL-16 | M97 |
| REQ-ECCX-029 | Every cell labelled enforced, partial or advisory — with its limit | parity/ecc-security-scanner.md | P1 | CL-16 | M97 |
| REQ-ECCX-030 | Additions to the published limits (M89) | parity/ecc-security-scanner.md | P1 | CL-34 | M89 |
| REQ-ECCX-031 | Release provenance for Emberdoor's own hooks: an anchor outside the plugin directory | parity/ecc-security-scanner.md | P1 | CL-19 | M99 |
| REQ-ECCX-032 | Compatibility preflight: no gate silently inactive | parity/ecc-security-scanner.md | P0 | CL-12 | M95 |
| REQ-K410E-001 | Activation eval runner for Emberdoor skills and agents | parity/claude-skills-engineering.md | P0 | CL-27 | M103 |
| REQ-K410E-002 | Description-change gate on pull requests | parity/claude-skills-engineering.md | P1 | CL-27 | M103 |
| REQ-K410E-003 | Published activation register | parity/claude-skills-engineering.md | P0 | CL-27 | M103 |
| REQ-K410E-004 | Prompt-time routing hint for assets measured as silent | parity/claude-skills-engineering.md | P1 | CL-29 | M103 |
| REQ-K410E-005 | Listing and description budget gate | parity/claude-skills-engineering.md | P1 | CL-29 | M103 |
| REQ-K410E-006 | Asset self-test: bundled scripts, declared outputs and a periodic claims sweep | parity/claude-skills-engineering.md | P1 | CL-28 | M103 |
| REQ-K410E-007 | Pre-install audit of third-party skills and plugins | parity/claude-skills-engineering.md | P1 | CL-15 | M96 |
| REQ-K410E-008 | Authoring skill for Emberdoor assets, activation cases first | parity/claude-skills-engineering.md | P1 | CL-28 | M103 |
| REQ-K410E-009 | Local asset usage ledger and evidence-backed retro | parity/claude-skills-engineering.md | P2 | CL-29 | M103 |
| REQ-K410E-010 | Fail-first proof for bug fixes | parity/claude-skills-engineering.md | P0 | CL-11 | M94 |
| REQ-K410E-011 | Session forensics: check a summary against the record | parity/claude-skills-engineering.md | P1 | CL-10 | M94 |
| REQ-K410E-012 | Diff-discipline measurements for change review | parity/claude-skills-engineering.md | P1 | CL-05 | M93 |
| REQ-K410E-013 | External API claims backed by the installed version | parity/claude-skills-engineering.md | P1 | CL-10 | M94 |
| REQ-K410E-014 | Plans checked against accepted decisions and the glossary | parity/claude-skills-engineering.md | P2 | CL-03 | M93 |
| REQ-K410E-025 | Enforced human sign-off record | parity/claude-skills-engineering.md | P1 | CL-07 | M93 |
| REQ-K410E-027 | Release-readiness verdict from the checks that already exist | parity/claude-skills-engineering.md | P2 | CL-04 | M93 |
| REQ-K410E-015 | Ladder from a correction to an enforced rule, with provenance | parity/claude-skills-engineering.md | P0 | CL-18 | M98 |
| REQ-K410E-016 | Parallel attempts selected by an executable check | parity/claude-skills-engineering.md | P2 | CL-24 | M101 |
| REQ-K410E-017 | Measured keep/revert loop with named end states | parity/claude-skills-engineering.md | P1 | CL-24 | M101 |
| REQ-K410E-018 | Pilot-harness export with a published capability-loss matrix | parity/claude-skills-engineering.md | P1 | CL-31 | M105 |
| REQ-K410E-019 | Write-time warning for insecure code patterns | parity/claude-skills-engineering.md | P1 | CL-17 | M97 |
| REQ-K410E-020 | Feature-flag lifecycle check | parity/claude-skills-engineering.md | P2 | CL-52 | §9: beyond planning horizon; revisit when M54 (kill switch) is released |
| REQ-K410E-021 | Resilience experiments with abort criteria and authorisation | parity/claude-skills-engineering.md | P2 | CL-52 | §9: deliberately deferred trade (production-affecting experiments need the authorization model of M34); revisit when M34 is released |
| REQ-K410E-022 | Internationalisation completeness checks | parity/claude-skills-engineering.md | P2 | CL-30 | M104 |
| REQ-K410E-023 | Technical-debt register from code signals | parity/claude-skills-engineering.md | P2 | CL-52 | §9: insufficient evidence of value; revisit when an E1 project asks for a debt register |
| REQ-K410E-024 | Data-pipeline engineering: research first, then an owner | parity/claude-skills-engineering.md | P2 | CL-52 | M115 (D86, revision 2i; §9 until then) |
| REQ-K410E-026 | Behaviour inventory from existing code, never presented as intent | parity/claude-skills-engineering.md | P2 | CL-09 | M93 |
| REQ-K410B-001 | Measured department routing | parity/claude-skills-business.md | P1 | CL-29 | M103 |
| REQ-K410B-002 | Organisation profile with freshness and outbound redaction | parity/claude-skills-business.md | P1 | CL-40 | M106 |
| REQ-K410B-003 | Isolated multi-role deliberation | parity/claude-skills-business.md | P1 | CL-41 | M32 |
| REQ-K410B-004 | Pre-mortem and assumption register | parity/claude-skills-business.md | P1 | CL-41 | M32 |
| REQ-K410B-005 | Decision cooling-off lock | parity/claude-skills-business.md | P2 | CL-41 | M32 |
| REQ-K410B-006 | Metric registry | parity/claude-skills-business.md | P1 | CL-40 | M106 |
| REQ-K410B-007 | Objective cascade and cadence | parity/claude-skills-business.md | P2 | CL-41 | M32 |
| REQ-K410B-008 | Revenue metrics and forecast backtest | parity/claude-skills-business.md | P2 | CL-42 | M24 |
| REQ-K410B-009 | Commercial policy, deal check and proposal trace | parity/claude-skills-business.md | P2 | CL-42 | M24 |
| REQ-K410B-010 | Pricing analysis and versioned price book | parity/claude-skills-business.md | P2 | CL-42 | M24 |
| REQ-K410B-011 | Evidence-backed questionnaire and RFP answers | parity/claude-skills-business.md | P1 | CL-42 | M24 |
| REQ-K410B-012 | Customer health and retention signals | parity/claude-skills-business.md | P2 | CL-43 | M27 |
| REQ-K410B-013 | Queue staffing model | parity/claude-skills-business.md | P2 | CL-43 | M27 |
| REQ-K410B-014 | Experiment pre-registration and readout | parity/claude-skills-business.md | P1 | CL-44 | M31 |
| REQ-K410B-015 | Campaign and channel performance from exports | parity/claude-skills-business.md | P2 | CL-45 | M25 |
| REQ-K410B-016 | Tracking plan as data | parity/claude-skills-business.md | P2 | CL-45 | M25 |
| REQ-K410B-017 | Built-site structure checks | parity/claude-skills-business.md | P2 | CL-45 | M25 |
| REQ-K410B-018 | Outbound copy gate for company marketing | parity/claude-skills-business.md | P1 | CL-46 | M25 |
| REQ-K410B-019 | Manipulative-design tripwire | parity/claude-skills-business.md | P2 | CL-46 | M25 |
| REQ-K410B-020 | Channel copy limits as dated data | parity/claude-skills-business.md | P2 | CL-46 | M26 |
| REQ-K410B-021 | Competitor evidence register | parity/claude-skills-business.md | P2 | CL-46 | M25 |
| REQ-K410B-022 | User research plan and synthesis | parity/claude-skills-business.md | P2 | CL-44 | M31 |
| REQ-K410B-023 | As-built requirement inventory from code | parity/claude-skills-business.md | P2 | CL-09 | M93 |
| REQ-K410B-024 | Change-communication consistency | parity/claude-skills-business.md | P2 | CL-48 | M33 |
| REQ-K410B-025 | Regulatory clocks beyond M39 | parity/claude-skills-business.md | P1 | CL-49 | M39 |
| REQ-K410B-026 | Tamper-evident action ledger | parity/claude-skills-business.md | P1 | CL-19 | M99 |
| REQ-K410B-027 | Access review campaigns | parity/claude-skills-business.md | P2 | CL-47 | M28 |
| REQ-K410B-028 | Catalogue rows for unlisted sector schemes | parity/claude-skills-business.md | P2 | CL-50 | M71 |
| REQ-K410B-029 | Governed unattended runs | parity/claude-skills-business.md | P2 | CL-51 | M136 (D81, revision 2i; §9 until then) |
| REQ-K410B-030 | Offline single-file rendering of artefacts | parity/claude-skills-business.md | P2 | CL-40 | M106 |
| REQ-K410B-031 | Systematic literature review mode | parity/claude-skills-business.md | P2 | CL-52 | §9: insufficient evidence of value (research-domain ships today); revisit when a user asks for a systematic review |
| REQ-K410B-032 | Pay band register | parity/claude-skills-business.md | P2 | CL-47 | M28 |
| REQ-K410B-033 | Spend aggregation and vendor scorecards | parity/claude-skills-business.md | P2 | CL-47 | M29 |
| REQ-MKT-001 | Category-honest first screen against the nearest three alternatives | parity/competitors-and-communication.md | P0 | CL-35 | M90 |
| REQ-MKT-002 | Comparator arm for first-party hookify-style completion rules in the M83 corpus | parity/competitors-and-communication.md | P0 | CL-33 | M83 |
| REQ-MKT-003 | Evaluation reproducible with the platform's own `claude plugin eval` | parity/competitors-and-communication.md | P1 | CL-32 | M84 |
| REQ-MKT-004 | Install friction measured against the competitor set, reduced to the measured minimum | parity/competitors-and-communication.md | P1 | CL-36 | M85 |
| REQ-MKT-005 | A deterministic "which of my CLAUDE.md rules are enforced" audit | parity/competitors-and-communication.md | P1 | CL-18 | M98 |
| REQ-MKT-006 | Published context cost, matching what the platform shows for official-marketplace plugins | parity/competitors-and-communication.md | P0 | CL-22 | M88 |
| REQ-MKT-007 | Directory and list presence plan with preconditions | parity/competitors-and-communication.md | P1 | CL-37 | M91 |
| REQ-MKT-008 | Launch artefact built around one falsifiable, numbered claim from Emberdoor's own run file | parity/competitors-and-communication.md | P0 | CL-37 | M91 |
| REQ-MKT-009 | A dataset page about rule enforceability, from the M83 corpus | parity/competitors-and-communication.md | P2 | CL-33 | M83 |
| REQ-MKT-010 | Published, testable no-network and no-telemetry inventory | parity/competitors-and-communication.md | P1 | CL-34 | M89 |
| REQ-MKT-011 | Multi-harness stance decided with evidence, not promised | parity/competitors-and-communication.md | P2 | CL-31 | M105 |
| REQ-MKT-012 | M66 agent office: prior-art table and a differentiated scope, with a stop condition | parity/competitors-and-communication.md | P2 | CL-38 | M66 |
| REQ-MKT-013 | Affiliation, funding and commercial-layer disclosure rule | parity/competitors-and-communication.md | P2 | CL-34 | M89 |
| REQ-MKT-014 | Quarterly competitor and communication watch as a repeatable script | parity/competitors-and-communication.md | P2 | CL-37 | M91 |
| REQ-MKT-015 | Interoperate with other methods as an optional input, never a dependency | parity/competitors-and-communication.md | P1 | CL-10 | §9: deliberately deferred trade, permanently (D28: superpowers is removed totally, not kept as an optional interop input); revisit never for superpowers — reading other methods' artefacts may be proposed again only as a new requirement after the Track V gate |
| REQ-BENCH-E-001 | Gate events are joinable | benchmarks/2026-12-08-measurement-quality.md | P1 (planner-assigned) | CL-20 | M100 |
| REQ-BENCH-E-002 | Match context is recorded and text is not executed code | benchmarks/2026-12-08-measurement-quality.md | P1 (planner-assigned) | CL-20 | M100 |
| REQ-BENCH-E-003 | Escalation outcomes are recorded | benchmarks/2026-12-08-measurement-quality.md | P1 (planner-assigned) | CL-20 | M100 |
| REQ-BENCH-E-004 | `gates report` prints precision | benchmarks/2026-12-08-measurement-quality.md | P1 (planner-assigned) | CL-20 | M100 |
| REQ-BENCH-E-005 | read-before-write agrees with the harness | benchmarks/2026-12-08-measurement-quality.md | P1 (planner-assigned) | CL-20 | M100 |
| REQ-BENCH-E-006 | Format detection is structural | benchmarks/2026-12-08-measurement-quality.md | P1 (planner-assigned) | CL-22 | M88 |
| REQ-BENCH-E-007 | Usage is attributed per subagent | benchmarks/2026-12-08-measurement-quality.md | P1 (planner-assigned) | CL-22 | M88 |
| REQ-BENCH-E-008 | Ingest totals match a golden fixture and are idempotent | benchmarks/2026-12-08-measurement-quality.md | P1 (planner-assigned) | CL-22 | M88 |
| REQ-BENCH-E-009 | Measured cost per wave | benchmarks/2026-12-08-measurement-quality.md | P2 (planner-assigned) | CL-22 | M88 |
| REQ-BENCH-E-010 | Stop reason is recorded | benchmarks/2026-12-08-measurement-quality.md | P1 (planner-assigned) | CL-23 | M101 |
| REQ-BENCH-E-011 | Checkpoint warning before the cap | benchmarks/2026-12-08-measurement-quality.md | P1 (planner-assigned) | CL-23 | M101 |
| REQ-BENCH-E-012 | Partial results are salvageable | benchmarks/2026-12-08-measurement-quality.md | P1 (planner-assigned) | CL-23 | M101 |
| REQ-BENCH-E-013 | B1 is Emberdoor only | benchmarks/2026-12-08-measurement-quality.md | P0 (planner-assigned) | CL-32 | M84 |
| REQ-BENCH-E-014 | Envelope from measured tokens | benchmarks/2026-12-08-measurement-quality.md | P1 (planner-assigned) | CL-32 | M84 |
| REQ-BENCH-E-015 | Pilot before M84 | benchmarks/2026-12-08-measurement-quality.md | P1 (planner-assigned) | CL-32 | M84 |
| REQ-BENCH-E-016 | `receipt.v1` re-derived from the transcript | benchmarks/2026-12-08-measurement-quality.md | P0 (planner-assigned) | CL-10 | M94 |
| REQ-BENCH-E-018 | Run records identify the arms | benchmarks/2026-12-08-measurement-quality.md | P1 (planner-assigned) | CL-32 | M84 |
| REQ-BENCH-E-017 | Two-level scoring in eval reports | benchmarks/2026-12-08-measurement-quality.md | P1 (planner-assigned) | CL-32 | M84 |
| REQ-GRAPH-001 | One versioned contract for a project graph | parity/graphify.md | P0 | CL-56 | M107 |
| REQ-GRAPH-002 | Standard-library extractors, each with a statement of what it cannot see | parity/graphify.md | P0 | CL-56 | M107 |
| REQ-GRAPH-003 | Symbol tier: definitions, exports and labelled heuristic call edges | parity/graphify.md | P1 | CL-60 | M108 |
| REQ-GRAPH-004 | Incremental rebuild keyed by content hash, identical to a full build | parity/graphify.md | P0 | CL-56 | M107 |
| REQ-GRAPH-005 | Scope, ignore and sensitive-file rules | parity/graphify.md | P0 | CL-56 | M107 |
| REQ-GRAPH-006 | Each edge says how it was obtained and where; no model-assigned score | parity/graphify.md | P0 | CL-56 | M107 |
| REQ-GRAPH-007 | A command-line query surface with exit codes, a token budget and no invented matches | parity/graphify.md | P0 | CL-57 | M107 |
| REQ-GRAPH-008 | MCP tools in a plugin-local server, with their description cost measured | parity/graphify.md | P1 | CL-61 | M108 |
| REQ-GRAPH-009 | A stale or missing graph is "could not measure", never an answer | parity/graphify.md | P0 | CL-57 | M107 |
| REQ-GRAPH-010 | `context-broker` orients through the graph when it is fresh, and says which path it took | parity/graphify.md | P0 | CL-58 | M107 |
| REQ-GRAPH-011 | The token effect is measured against the real alternative, and no claim precedes a run | parity/graphify.md | P0 | CL-58 | M107 |
| REQ-GRAPH-012 | Emberdoor's own records are nodes: facts, runbooks, ADRs, requirements, assets | parity/graphify.md | P1 | CL-60 | M108 |
| REQ-GRAPH-013 | Impact of a change: the files, tests and records that depend on it | parity/graphify.md | P1 | CL-61 | M108 |
| REQ-GRAPH-014 | A kernel gate escalates a write whose blast radius reaches a protected path | parity/graphify.md | P1 | CL-61 | M108 |
| REQ-GRAPH-015 | The lateral protocol may use one graph lookup as its probe | parity/graphify.md | P2 | CL-61 | M108 |
| REQ-GRAPH-016 | Review scope computed from the diff | parity/graphify.md | P1 | CL-61 | M108 |
| REQ-GRAPH-017 | Tests and requirement ids are in the graph, so traceability is computed | parity/graphify.md | P1 | CL-61 | M108 |
| REQ-GRAPH-018 | A local viewer that makes no request and has a text equivalent | parity/graphify.md | P2 | CL-62 | M108 |
| REQ-GRAPH-019 | A report and a token-bounded map, computed and cited | parity/graphify.md | P1 | CL-62 | M108 |
| REQ-GRAPH-020 | Grouping into subsystems that is the same on each run | parity/graphify.md | P2 | CL-60 | M108 |
| REQ-GRAPH-021 | Text exports: GraphML, DOT, Mermaid, SVG | parity/graphify.md | P2 | CL-62 | M108 |
| REQ-GRAPH-022 | Other languages and parser-grade edges through indexes the user's tools produce | parity/graphify.md | P1 | CL-60 | M108 |
| REQ-GRAPH-023 | An opt-in reading pass by the host session: concepts and inferred edges | parity/graphify.md | P2 | CL-60 | M108 |
| REQ-GRAPH-024 | Papers, images, office files, audio and video through the host's reading and text sidecars | parity/graphify.md | P2 | CL-60 | M108 |
| REQ-GRAPH-025 | Several roots and several repositories in one graph | parity/graphify.md | P2 | CL-60 | M108 |
| REQ-GRAPH-026 | Freshness without a daemon and without touching the user's git hooks | parity/graphify.md | P1 | CL-63 | M108 |
| REQ-GRAPH-027 | Graph settings live in the global, team and local layers, with team locks | parity/graphify.md | P1 | CL-63 | M108 |
| REQ-GRAPH-028 | The graph artefact is derived, canonical, untracked by default and checkable when tracked | parity/graphify.md | P0 | CL-56 | M107 |
| REQ-GRAPH-029 | Nothing leaves the machine, and the graph holds names, not contents | parity/graphify.md | P0 | CL-59 | M107 |
| REQ-GRAPH-030 | Size and time are measured on three operating systems, with a stated behaviour past the limit | parity/graphify.md | P1 | CL-63 | M108 |
| REQ-GRAPH-031 | The graph's limits are published, each tied to a test | parity/graphify.md | P0 | CL-59 | M107 |
| REQ-GRAPH-032 | The plugin is added by the author-new-plugin runbook, opt-in and incubating | parity/graphify.md | P0 | CL-59 | M107 |
| REQ-GRAPH-033 | Clean-room rule: no text, code or data structure is taken from graphify | parity/graphify.md | P0 | CL-59 | M107 |
| REQ-EXT-001 | A guardrail is not a sandbox, and a schema-valid artifact is not a correct artifact: publish both | external review (ChatGPT, 2026-12-08) item 1 | P1 (planner-assigned) | CL-34 | M89 |
| REQ-EXT-002 | stop-verify must prove relevance, ordering and kind, not a phrase plus any verify-class command | external review item 2; benchmark §6.1 | P0 (planner-assigned) | CL-10 | M94 |
| REQ-EXT-003 | The integrity manifest needs a root of trust outside the directory it protects | external review item 3 | P1 (planner-assigned) | CL-19 | M99 |
| REQ-EXT-004 | The outcome-eval cost must be priced before any run (pricing.json) | external review item 4 | P1 (planner-assigned) | CL-32 | M84 |
| REQ-EXT-005 | Empirical validation: run the evals and complete three external installs (#11), with the compatibility promise (#13) | external review item 5, recommendation "P0 Real validation" | P0 (planner-assigned) | CL-39 | E1 |
| REQ-EXT-006 | Compatibility preflight: refuse or warn loudly on unsupported Claude Code versions | external review item 6, recommendation P0 | P0 (planner-assigned) | CL-12 | M95 |
| REQ-EXT-007 | Portability decision: Claude-Code-specific, or a runtime-independent governance layer | external review item 7, recommendation P1 | P1 (planner-assigned) | CL-31 | M105 |
| REQ-EXT-008 | Position as governance and verification for agentic engineering; never compete on asset counts | external review, positioning recommendation | P1 (planner-assigned) | CL-35 | M90 |
| REQ-EXT-009 | Verification receipts per completed task, with states completed, verified, accepted, blocked | external review, recommendation P0 | P0 (planner-assigned) | CL-10 | M94 |
| REQ-EXT-010 | Every contract validated against artifacts from real runs, with compatibility rules (#12) | external review, recommendation P1 | P1 (planner-assigned) | CL-39 | E2 |
| REQ-EXT-011 | Two-level evaluation: hard gates without compensation, then a criteria vector; per-agent rubrics; humans before judges | external review, evaluation framework | P1 (planner-assigned) | CL-32 | M84 |
| REQ-EXT-012 | Track over time: task success, failed verification, reviewer FP/FN, interventions, rework, cost per accepted task, p50/p90 time, bypass and false-block frequency | external review, "track over time" | P1 (planner-assigned) | CL-20 | M100 |
| REQ-EXT-013 | Ruflo added to the competitor analysis and the Compared-with page | external review, competitor list | P2 (planner-assigned) | CL-35 | M90 |
| REQ-DOC-001 | prompt-context.mjs hard-codes minScore 3 and ignores memoryRetrieval.minScore (config default 1) | docs audit 2026-12-08, verified: plugins/emberdoor-core/hooks/prompt-context.mjs:23, lib/emberdoor.mjs:185 | P1 (planner-assigned) | CL-22 | M88 |
| REQ-DOC-002 | `business.*` keys are absent from CONFIG_RULES, so doctor reports them as unknown settings while emberdoor-business reads them | docs audit, verified: lib/emberdoor.mjs:208-233 and :279; emberdoor-business/hooks/action-ledger.mjs:515,615,643 | P1 (planner-assigned) | CL-13 | M95 |
| REQ-DOC-003 | CI has no documentation link check and no docs-versus-config-keys drift check (the M02 counts gate exists) | docs audit, verified: .github/workflows/docs.yml runs npm ci and build only | P2 (planner-assigned) | CL-13 | M95 |
| REQ-ORCH-001 | Specialist turn budgets too small: 6 of 8 stopped at 30-40 turns before writing; f32385c (doubles maxTurns, floor 60, unmerged) is a stopgap below the measured p90 of 55 and max of 327 calls | orchestration finding 2026-12-08; benchmark §4.1; branch chore/agent-turn-limits | P1 (planner-assigned) | CL-23 | M101 |
| REQ-ORCH-002 | Agents dispatched with isolation: worktree ignored their assigned worktree | orchestration finding 2026-12-08 | P1 (planner-assigned) | CL-23 | M101 |
| REQ-ORCH-003 | Network errors (ENOTFOUND) killed whole batches with nothing durable | orchestration finding 2026-12-08; benchmark §4.1 | P1 (planner-assigned) | CL-23 | M101 |
| REQ-BENCH-P-001 | Hooks time themselves (hook_timing event, in-process time, allowlisted) | benchmarks/2026-12-08-performance.md (G1) | P1 (planner-assigned) | CL-53 | M100 |
| REQ-BENCH-P-002 | A benchmark command: emberdoor bench hooks [--n N] [--json] | benchmarks/2026-12-08-performance.md (G2) | P1 (planner-assigned) | CL-53 | M100 |
| REQ-BENCH-P-003 | A hook latency budget (spawn to exit), gated in CI on all three operating systems | benchmarks/2026-12-08-performance.md (G3, G6, G7) | P1 (planner-assigned) | CL-53 | M100 |
| REQ-BENCH-P-004 | Regression gate with history by commit SHA and a stated noise floor | benchmarks/2026-12-08-performance.md (G3) | P2 (planner-assigned) | CL-53 | M100 |
| REQ-BENCH-P-005 | Memory recall and memory_write do not scale with fact count (defects D1-D3: 56.6 ms p50 per write at 2,000 facts) | benchmarks/2026-12-08-performance.md (D1, D2, D3) | P1 (planner-assigned) | CL-54 | M102 |
| REQ-BENCH-P-006 | Measured, not estimated, plugin surface; folded descriptions counted (defect D4) | benchmarks/2026-12-08-performance.md (G4, D4) | P1 (planner-assigned) | CL-22 | M88 |
| REQ-BENCH-P-007 | MCP tool latency is visible (p50/p95 per tool, measured) | benchmarks/2026-12-08-performance.md (G5) | P2 (planner-assigned) | CL-53 | M100 |
| REQ-BENCH-P-008 | Cold start measured on Windows, apart from warm figures | benchmarks/2026-12-08-performance.md (G7) | P2 (planner-assigned) | CL-53 | M85 |
| REQ-EXT-CFG-001 | Configuration for teams: framework defaults < global (per machine) < team (per project, tracked) < local (per user, untracked); team locks that no personal layer loosens; loosening is a human action; emberdoor config show --origin; an ADR, and migration of today's single project config file to the team layer | maintainer decision 2026-12-08, amended the same day (relayed by the coordinator) | P0 (planner-assigned) | CL-55 | M95 |
| REQ-GRAPH-034 | Add a URL to the corpus: fetch a web page, post, abstract, PDF, image or video. Sends content or a request off the machine: off by default, and every send is explicit and consented (D32) | parity/graphify.md Appendix A row G011; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-64 | M109 |
| REQ-GRAPH-035 | A fetch guard that refuses private addresses and file redirects, shipped with every fetcher | parity/graphify.md Appendix A row G127; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-64 | M109 |
| REQ-GRAPH-036 | Semantic extraction through a model backend chosen by API key (the source names Gemini). Sends content or a request off the machine: off by default, and every send is explicit and consented (D32) | parity/graphify.md Appendix A row G033; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-64 | M109 |
| REQ-GRAPH-037 | Other model backends and a provider registry. Sends content or a request off the machine: off by default, and every send is explicit and consented (D32) | parity/graphify.md Appendix A row G034; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-64 | M109 |
| REQ-GRAPH-038 | Prompt-caching and model-selection settings of those backends. Sends content or a request off the machine: off by default, and every send is explicit and consented (D32) | parity/graphify.md Appendix A row G143; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-64 | M109 |
| REQ-GRAPH-039 | Direct push of the graph to a running graph database (the source names Neo4j). Sends content or a request off the machine: off by default, and every send is explicit and consented (D32) | parity/graphify.md Appendix A row G074; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-64 | M109 |
| REQ-GRAPH-040 | Export to a second graph database (the source names FalkorDB). Sends content or a request off the machine: off by default, and every send is explicit and consented (D32) | parity/graphify.md Appendix A row G075; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-64 | M109 |
| REQ-GRAPH-041 | A Cypher file export | parity/graphify.md Appendix A row G073; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-66 | M109 |
| REQ-GRAPH-042 | Workspace shortcut files exported through an external command-line tool (the source names Google Workspace). Sends content or a request off the machine: off by default, and every send is explicit and consented (D32) | parity/graphify.md Appendix A row G014; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-64 | M109 |
| REQ-GRAPH-043 | Live database schema introspection (the source names PostgreSQL). Sends content or a request off the machine: off by default, and every send is explicit and consented (D32) | parity/graphify.md Appendix A row G017; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-64 | M109 |
| REQ-GRAPH-044 | An update check. Sends content or a request off the machine: off by default, and every send is explicit and consented (D32) | parity/graphify.md Appendix A row G116; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-64 | M109 |
| REQ-GRAPH-045 | Continuous multi-repository graphs as a hosted product. Sends content or a request off the machine: off by default, and every send is explicit and consented (D32); whether Emberdoor operates a service is Q124 | parity/graphify.md Appendix A row G129; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-64 | M109 |
| REQ-GRAPH-046 | save-result: answers written back into the corpus, through Emberdoor's one memory model (Q125) | parity/graphify.md Appendix A row G084; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-65 | M109 |
| REQ-GRAPH-047 | reflect: a lessons file built from saved answers, through Emberdoor's one memory model (Q125) | parity/graphify.md Appendix A row G085; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-65 | M109 |
| REQ-GRAPH-048 | A query log, disclosed when the plugin is enabled (the source keeps it under the user's cache directory, on by default) | parity/graphify.md Appendix A row G092; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-65 | M109 |
| REQ-GRAPH-049 | A section written into CLAUDE.md on install, as a human action with the diff shown | parity/graphify.md Appendix A row G107; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-65 | M109 |
| REQ-GRAPH-050 | hook-guard: a reminder, and an opt-in one-time block, before raw reads, registered in the hook registry | parity/graphify.md Appendix A row G108; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-65 | M109 |
| REQ-GRAPH-051 | hook-check: a compatibility no-op that says it does nothing | parity/graphify.md Appendix A row G133; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-65 | M109 |
| REQ-GRAPH-052 | Installers for other assistants (the source names sixteen); D24 and M105 govern the harness work (Q126) | parity/graphify.md Appendix A row G109; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-65 | M109 |
| REQ-GRAPH-053 | A numeric confidence score on every edge, labelled as model-assigned where a model assigned it | parity/graphify.md Appendix A row G046; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-66 | M109 |
| REQ-GRAPH-054 | A note-vault export with one file per node (the source names Obsidian) | parity/graphify.md Appendix A row G071; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-66 | M109 |
| REQ-GRAPH-055 | A git merge driver for a committed graph, installed only by the user's own command | parity/graphify.md Appendix A row G105; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-66 | M109 |
| REQ-GRAPH-056 | Non-Latin tokenisation for queries (Q127: the zero-dependency rule) | parity/graphify.md Appendix A row G130; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-66 | M109 |
| REQ-GRAPH-057 | The --html flag, accepted and documented as a no-op | parity/graphify.md Appendix A row G138; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-66 | M109 |
| REQ-GRAPH-058 | Transcription model size selection, passed to the external transcription tool | parity/graphify.md Appendix A row G006; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-66 | M109 |
| REQ-GRAPH-059 | Branch selection for a cloned repository | parity/graphify.md Appendix A row G008; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-66 | M109 |
| REQ-GRAPH-060 | Installation of the external tools the plugin uses, on consent, with the command shown first (the source also overrides the system package manager's protection: a second, separate consent) | parity/graphify.md Appendix A row G110; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-67 | M109 |
| REQ-GRAPH-061 | Discovery and persistence of the external interpreter and tools | parity/graphify.md Appendix A row G111; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-67 | M109 |
| REQ-GRAPH-062 | A support link (the source appends a sponsorship link to the final message) | parity/graphify.md Appendix A row G114; declined there, accepted by the maintainer as a requirement (D32); id issued by this register | P2 (planner-assigned) | CL-67 | M109 |
| REQ-CMP-001 | A run that executed no test backs no claim | parity/2026-12-17-refresh.md | P0 (planner-assigned) | CL-68 | M140 |
| REQ-CMP-002 | A rewrite is compared with the old code on the same inputs | parity/2026-12-17-refresh.md | P1 (planner-assigned) | CL-73 | M115 |
| REQ-CMP-003 | Files that were never committed survive the removal of a worktree | parity/2026-12-17-refresh.md | P1 (planner-assigned) | CL-69 | M93 |
| REQ-CMP-004 | The agent does not commit on the default branch without being asked | parity/2026-12-17-refresh.md | P1 (planner-assigned) | CL-69 | M93 |
| REQ-CMP-005 | Each prohibited AI practice is listed with the date it applies from | parity/2026-12-17-refresh.md | P0 (planner-assigned) | CL-74 | M60 |
| REQ-CMP-006 | A connected account is matched to the organisation before it is read | parity/2026-12-17-refresh.md | P1 (planner-assigned) | CL-71 | M106 |
| REQ-CMP-007 | A request to change who gets paid is held for a person | parity/2026-12-17-refresh.md | P0 (planner-assigned) | CL-72 | M112 |
| REQ-CMP-008 | Missing business data is never read as zero, and a rate uses its own total | parity/2026-12-17-refresh.md | P1 (planner-assigned) | CL-71 | M106 |
| REQ-CMP-009 | Lines a commit adds are searched for live keys before the commit | parity/2026-12-17-refresh.md | P1 (planner-assigned) | CL-70 | M97 |
| REQ-CMP-010 | A test can be shown to fail | parity/2026-12-17-refresh.md | P1 (planner-assigned) | CL-68 | M140 |
| REQ-CMP-011 | Tests that were deleted or skipped appear in the receipt | parity/2026-12-17-refresh.md | P0 (planner-assigned) | CL-68 | M140 |
| REQ-CMP-012 | A change cannot loosen the rules that judge it | parity/2026-12-17-refresh.md | P0 (planner-assigned) | CL-68 | M140 |
| REQ-CMP-013 | Competitive watch, for any project | parity/2026-12-17-refresh.md | P1 (planner-assigned) | CL-46 | M25 |
| REQ-CMP-014 | An agent switching Emberdoor's hooks off is noticed and recorded | parity/2026-12-17-refresh.md | P1 (planner-assigned) | CL-70 | M97 |

## 4. Id gaps (not missing rows)

- REQ-SP-007, -008 and -009 were never issued by `superpowers.md` (its numbering jumps from 006 to 010).
- REQ-ECCS-009, -013, -027 and -028 were never issued by `ecc-skills.md`.
- REQ-BENCH-E-017 is listed after -018 in the benchmark; both exist.

## 5. The performance benchmark

The performance benchmark (`docs/research/benchmarks/2026-12-08-performance.md`) was merged into this
branch as `867f7d3` while the revision was being written. Its eight requirements REQ-BENCH-P-001…008
are rows above. That benchmark named its work **"M92 · Runtime cost, measured and gated"**; in revision
2e the id M92 is the independence milestone, so its content lands in **M100** (cluster CL-53), with
REQ-BENCH-P-005 in M102, REQ-BENCH-P-006 in M88 and REQ-BENCH-P-008 in M85. No requirement of that
benchmark was dropped.

## 6. Re-checking the counts

```bash
grep -c '^| REQ-[A-Z0-9-]*[0-9] |' docs/requirements/parity-register.md          # 350 rows
grep '^| REQ-' docs/requirements/parity-register.md | awk -F'|' '{print $6}' | sort | uniq -c   # rows per cluster
grep '^| REQ-' docs/requirements/parity-register.md | awk -F'|' '{print $7}' | sed 's/:.*//' | sort | uniq -c   # rows per home
grep '^| CL-' docs/requirements/parity-register.md | wc -l                                         # 75 clusters
```
