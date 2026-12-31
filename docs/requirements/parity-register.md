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

**The consulting-department requirements (D38)** are not in this register. Their research merged
in revision 2g, and the 276 `REQ-CONS-…` requirements are in
[`consulting-register.md`](consulting-register.md), with homes on M110 to M134.

## 0. Sources and method

| Family | Source (path under `docs/research/` unless stated) | Ids |
|---|---|---|
| REQ-SP | `parity/superpowers.md` §4 (ids 007–009 were never issued) | 31 |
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

- Requirement rows: **338** (14 from the second comparison of 2026-12-17 (revision 2l), and the 324 of revisions 2e and 2f: 234 from the eight parity and competitor documents and the measurement benchmark, 8 from the performance benchmark, 33 from the graphify analysis and 29 issued by this register for the capabilities that analysis declined and the maintainer accepted (D32), 14 REQ-EXT including REQ-EXT-CFG-001, 3 REQ-DOC and 3 REQ-ORCH).
- Clusters after deduplication: **74**.
- By home type: new milestone **252** (added since revision 2e), existing milestone extended **74**, declined (§9) **12**. Revision 2o moved REQ-ECCS-029 from §9 to M148.
- By priority: P0 59, P1 148, P2 131 (source priorities kept verbatim; "planner-assigned" marks the ones the roadmap revisions set).
- By id family: REQ-SP 31, REQ-ECCA 17, REQ-ECCS 25, REQ-ECCP 36, REQ-ECCX 32, REQ-K410E 27, REQ-K410B 33, REQ-MKT 15, REQ-BENCH-E 18, REQ-GRAPH 62, REQ-EXT 13, REQ-DOC 3, REQ-ORCH 3, REQ-BENCH-P 8, REQ-EXT-CFG 1, REQ-CMP 14.
- By home: M109 29, M93 28, M103 20, M108 19, M96 19, M101 17, M100 16, M107 14, M97 13, §9 12, M94 12, M95 11, M25 10, M84 10, M102 9, M66 9, M105 8, M98 8, M88 7, M104 6, M89 6, M106 5, M92 5, M140 4, M24 4, M32 4, M90 3, M91 3, M99 3, M115 2, M136 2, M27 2, M28 2, M31 2, M83 2, M85 2, E1 1, E2 1, M112 1, M148 1, M26 1, M29 1, M33 1, M39 1, M60 1, M71 1.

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
grep -c '^| REQ-[A-Z0-9-]*[0-9] |' docs/requirements/parity-register.md          # 338 rows
grep '^| REQ-' docs/requirements/parity-register.md | awk -F'|' '{print $6}' | sort | uniq -c   # rows per cluster
grep '^| REQ-' docs/requirements/parity-register.md | awk -F'|' '{print $7}' | sed 's/:.*//' | sort | uniq -c   # rows per home
grep '^| CL-' docs/requirements/parity-register.md | wc -l                                         # 74 clusters
```

## 7. What the analyses declined, as requirements (M135, D84)

On 2026-12-08 the maintainer decided that everything the seven analyses declined becomes a requirement (D84). This
section gives each declined row its requirement. It is a reconciliation: it builds nothing, and nothing in it is on.

**431 rows are declined**, counted by the verdict in its own column. The roadmap printed 436 before this reading, a count
of lines with the word. The five lines of difference are two lines of totals, two that speak of a verdict given in another
row, and one row of `ecc-platform.md` that was adopted and uses the word in its text.

| Analysis | Declined rows |
|---|---|
| `claude-skills-business.md` (business) | 68 |
| `claude-skills-engineering.md` (engineering) | 114 |
| `ecc-agents-commands-rules.md` (commands) | 34 |
| `ecc-platform.md` (platform) | 32 |
| `ecc-skills.md` (skills) | 122 |
| `ecc-security-scanner.md` (security) | 40 |
| `superpowers.md` (superpowers) | 21 |
| **Total** | **431** |

- **350 requirements** `REQ-DECL-001` to `REQ-DECL-350`. Rows that list the same thing twice share one.
- **14 rows** are covered by a requirement that existed (§7.2).
- **Criteria.** The analyses state acceptance criteria for what they adopted and none for what they declined: the tables of
  verdicts have no such column. So every row says "none stated" and goes to `requirements-analyst` before any work on it.
- **Homes.** 194 have a milestone that exists, 4 exist already, 121 have none (§7.3), and 31 are files of the
  source with no capability in them. The homes were assigned by this reading on 2026-12-31. Nobody has confirmed them.
- **Pillar** is the reading of this reconciliation; the words after the colon are those of the analysis, cut where "…" stands.
- **State.** All are "not yet", except those whose home says "exists".

A row is named by the analysis, the part of its appendix where there are several, and the number in its first column.

### 7.1 The requirements

| Id | Item | Declined row | Pillar and reason of the analysis | Limit it runs under | Acceptance criteria | Home |
|---|---|---|---|---|---|---|
| REQ-DECL-001 | `general-counsel-advisor` | business 31; business 58 | none of the three: scope, value or timing: legal advice: emberdoor-legal compliance-engine excludes drafting contracts and giving legal advice; contract register is PLANNED in M30; byte-identical copy of row 58 | off by default, on per project | none stated: to `requirements-analyst` | M127 |
| REQ-DECL-002 | `ceo-advisor` | business 37 | evidence over claims: persona advisor with no artefact; its checkable parts exist in decision-steward, business-case-analyst, fundraising-strategist; duplicate of better items | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-003 | `culture-architect` | business 55 | mechanisms over prompts: values and rituals produce no checkable artefact; out of mission | off by default, on per project | none stated: to `requirements-analyst` | M120 |
| REQ-DECL-004 | `founder-coach` | business 57 | none of the three: scope, value or timing: personal coaching; out of mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-005 | `intl-expansion` | business 60 | none of the three: scope, value or timing: ROADMAP §9 row "Jurisdiction packs beyond IT, EU, UK and US" (beyond planning horizon); market entry regulation per country | off by default, on per project | none stated: to `requirements-analyst` | M119 |
| REQ-DECL-006 | `ma-playbook` | business 61 | none of the three: scope, value or timing: M&A valuation and terms are out of mission; diligence inputs exist (licence-audit, M80 evidence pack) | off by default, on per project | none stated: to `requirements-analyst` | M126 |
| REQ-DECL-007 | `org-health-diagnostic` | business 62 | evidence over claims: composite traffic-light score from self-reported inputs; evidence-backed alternative is M72 management review (I8) plus grade-evidence; false precision | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-008 | `cross-eval` | business 78 | no data leaving the machine: data egress: sends company memos to other model providers discovered from environment keys; multi-harness work is also deferred (ROADMAP §9, D24); single-model bias … | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-009 | `gc-review` | business 84 | none of the three: scope, value or timing: legal advice (as row 31); term sheet and MSA review | off by default, on per project | none stated: to `requirements-analyst` | M127 |
| REQ-DECL-010 | `office-hours` | business 85 | evidence over claims: generic question script; persona coaching | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-011 | `fda-qsr-audit-prep` | business 101 | none of the three: scope, value or timing: ROADMAP §9 row "Sector-specific standards: medical-device software ... medical-device quality systems"; visibility via REQ-K410B-028 | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-012 | `iso13485-audit-prep` | business 103 | none of the three: scope, value or timing: ROADMAP §9 sector-specific row (medical-device quality systems); visibility via REQ-K410B-028 | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-013 | `passive-deal-screener` | business 111 | none of the three: scope, value or timing: investment screening for a limited partner; out of mission | off by default, on per project; pays: waits for a confirmation (D51), or for a permission of the one run (M136) | none stated: to `requirements-analyst` | none yet: `NEW-MONEY`, below |
| REQ-DECL-014 | `stock-analysis` | business 113 | none of the three: scope, value or timing: securities valuation; out of mission | off by default, on per project; pays: waits for a confirmation (D51), or for a permission of the one run (M136) | none stated: to `requirements-analyst` | none yet: `NEW-MONEY`, below |
| REQ-DECL-015 | `aeo` | business 122 | evidence over claims: no published, verifiable ranking mechanism for answer engines; checkable parts (crawlability, structured data) are in REQ-K410B-017 | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-016 | `cinematic-shot-prompting` | business 130 | none of the three: scope, value or timing: prompting for AI video generators; out of mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-017 | `cold-email` | business 131 | no data leaving the machine: writing the copy is a native model capability, treated as row 138; the checkable parts are PLANNED: M25 consent basis per EU segment, sends Tier 2 (M17) | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-018 | `content-creator` | business 133 | none of the three: scope, value or timing: deprecated alias in the source itself | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-019 | `content-humanizer` | business 134 | none of the three: scope, value or timing: purpose is removing the markers of model-written text; Emberdoor does not optimise copy to hide model authorship; disclosure duties flagged, not ruled … | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-020 | `content-production` | business 135 | none of the three: scope, value or timing: end-to-end article writing is prose generation, treated as row 138; M25 plans the SEO lint on built HTML and REQ-K410B-018 the claim gate | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-021 | `copy-editing` | business 137 | none of the three: scope, value or timing: editing prose is a native model capability, treated as row 138; the checkable part is the gate in REQ-K410B-018 | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-022 | `copywriting` | business 138 | none of the three: scope, value or timing: prose generation is a native model capability; the value Emberdoor adds is the gate (REQ-K410B-018) and the messaging hierarchy (position-project) | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-023 | `email-sequence` | business 139 | no data leaving the machine: writing the copy is a native model capability, treated as row 138; M25 scope plans the consent basis per segment and the soft opt-in objection right (C-24) | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-024 | `free-tool-strategy` | business 141 | evidence over claims: traffic and lead estimates with no evidence source; ROI on given inputs exists in business-case-analyst | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-025 | `marketing-ideas` | business 146 | mechanisms over prompts: idea list with no artefact or check | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-026 | `marketing-psychology` | business 148 | none of the three: scope, value or timing: persuasion-technique catalogue; Emberdoor's contribution is the tripwire REQ-K410B-019 | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-027 | `social-content` | business 164 | none of the three: scope, value or timing: writing the copy is a native model capability, treated as row 138; M26 scope plans the calendar checks and per-channel limits from config | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-028 | `youtube-full` | business 170 | no data leaving the machine: needs third-party download tools outside the zero-dependency rule, and the platform terms were not reviewed; any platform read belongs in the M70 connector catalogue | off by default, on per project; sends or asks outside: off until consent is recorded (as M109); terms and law: **not checked**, no source is named yet | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-029 | `video-content-strategist` | business 171 | none of the three: scope, value or timing: video production is out of mission; captions on published video are covered by emberdoor-dev/skills/audit-accessibility | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-030 | `landing` | business 172 | none of the three: scope, value or timing: generates a stack-specific animated page; positioning and front-end engineering exist elsewhere | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-031 | `linkedin-content` | business 174 | none of the three: scope, value or timing: writing the copy is a native model capability, treated as row 138; M26 plans the calendar checks | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-032 | `linkedin-engagement` | business 175 | no data leaving the machine: relies on an observed, unpublished platform limit for outreach volume; outreach is governed by consent (M25) and Tier 2 (M17) | off by default, on per project; sends or asks outside: off until consent is recorded (as M109); terms and law: **not checked**, no source is named yet | none stated: to `requirements-analyst` | M129 |
| REQ-DECL-033 | `apple-hig-expert` | business 180 | none of the three: scope, value or timing: vendor design guidance changes per OS release; its falsifiable parts (contrast, target size) are in audit-accessibility and ux-review | off by default, on per project | none stated: to `requirements-analyst` | M52 |
| REQ-DECL-034 | `landing-page-generator` | business 187 | none of the three: scope, value or timing: stack scaffold for one framework; stack checks for React and Next.js are PLANNED in M45 | off by default, on per project | none stated: to `requirements-analyst` | M45 |
| REQ-DECL-035 | `saas-scaffolder` | business 194 | none of the three: scope, value or timing: stack scaffold with named vendors; out of this slice's mission | off by default, on per project | none stated: to `requirements-analyst` | M45 |
| REQ-DECL-036 | `andreessen` | business 198 | evidence over claims: persona verdict; counter-argument-first review is REQ-K410B-004 | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-037 | `capture` | business 199 | none of the three: scope, value or timing: personal productivity; out of mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-038 | `deep-work` | business 200 | none of the three: scope, value or timing: personal productivity; out of mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-039 | `inbox-setup` | business 201 | no data leaving the machine: reads a personal mailbox; personal productivity is out of mission | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-040 | `inbox-triage` | business 202 | no data leaving the machine: reads a personal mailbox; personal productivity is out of mission; sends would be Tier 2 under M17 anyway | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-041 | `fable-goal` | business 203 | none of the three: scope, value or timing: writes a prompt for another tool's goal mode; out of mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-042 | `meetings` | business 205 | none of the three: scope, value or timing: personal meeting economics; team ceremonies exist in scrum-facilitator | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-043 | `monetize` | business 206 | none of the three: scope, value or timing: personal income advice; out of mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-044 | `roast` | business 208 | evidence over claims: persona panel verdict; the evidence-backed version is REQ-K410B-004 | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-045 | `swedish-mentor` | business 209 | none of the three: scope, value or timing: language learning; out of mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-046 | `weekly-review` | business 210 | none of the three: scope, value or timing: personal weekly review; the business weekly review is emberdoor-business/skills/review-decisions | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-047 | `meeting-analyzer` | business 215 | none of the three: scope, value or timing: measures individual participants' behaviour from transcripts; Emberdoor refuses per-person metrics (groom-backlog, "Evaluating individuals"); other participants did not … | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-048 | `medical-device-software` | business 226; business 241 | none of the three: scope, value or timing: ROADMAP §9 sector-specific row (medical-device software); visibility via REQ-K410B-028 | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-049 | `fda-consultant-specialist` | business 235 | none of the three: scope, value or timing: ROADMAP §9 sector-specific row; visibility via REQ-K410B-028 | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-050 | `mdr-745-specialist` | business 240 | none of the three: scope, value or timing: ROADMAP §9 sector-specific row; visibility via REQ-K410B-028 | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-051 | `qms-audit-expert` | business 243 | none of the three: scope, value or timing: ROADMAP §9 sector-specific row (medical-device quality systems); internal audit mechanics for any mss are PLANNED in M72 I7 | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-052 | `quality-manager-qms-iso13485` | business 246 | none of the three: scope, value or timing: ROADMAP §9 sector-specific row | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-053 | `regulatory-affairs-head` | business 248 | none of the three: scope, value or timing: ROADMAP §9 sector-specific row | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-054 | `risk-management-specialist` | business 249 | none of the three: scope, value or timing: ROADMAP §9 sector-specific row (device risk management); generic risk register EXISTS in emberdoor-pmo/agents/risk-manager.md | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-055 | `clinical-research` | business 251 | none of the three: scope, value or timing: clinical study design; out of mission | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-056 | `market-research` | business 253 | evidence over claims: deliberately not produced: emberdoor-economics/skills/business-plan will not produce a market size it was not given; inputs are graded by grade-evidence | off by default, on per project | none stated: to `requirements-analyst` | M131 |
| REQ-DECL-057 | `deepread` | business 257 | none of the three: scope, value or timing: personal learning; out of mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-058 | `dossier` | business 258 | no data leaving the machine: profiles named private individuals, including personal vetting; company-claim checks exist in evidence-verifier | off by default, on per project; sends or asks outside: off until consent is recorded (as M109); terms and law: **not checked**, no source is named yet | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-059 | `notebooklm` | business 262 | no data leaving the machine: drives a third-party web UI through browser automation behind a login; out of mission | off by default, on per project; sends or asks outside: off until consent is recorded (as M109); terms and law: **not checked**, no source is named yet | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-060 | `patent` | business 263 | none of the three: scope, value or timing: freedom-to-operate is legal interpretation; licence-analyst excludes infringement opinions | off by default, on per project | none stated: to `requirements-analyst` | M127 |
| REQ-DECL-061 | `pulse` | business 264 | evidence over claims: public-post sentiment is opinion-grade evidence (D on the grade-evidence scale); claims route through grade-evidence instead | off by default, on per project | none stated: to `requirements-analyst` | M131 |
| REQ-DECL-062 | `syllabus` | business 266 | none of the three: scope, value or timing: education support; out of mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-063 | `video-animatic` | business 267 | none of the three: scope, value or timing: media production toolchain; out of mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-064 | `video-beat-board` | business 268 | none of the three: scope, value or timing: media production; out of mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-065 | `video-conform` | business 269 | none of the three: scope, value or timing: media production; out of mission; captions covered by audit-accessibility for published pages | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-066 | `video-director` | business 270 | none of the three: scope, value or timing: media production; out of mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-067 | `google-workspace-cli` | engineering A.1 2; engineering A.2 6; engineering A.3 15 | no data leaving the machine: Workspace tenant administration is IT operations, not the engineering owner; vendor CLI wrapper; no Emberdoor owner in the plugin map (roadmap §3) | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M118 |
| REQ-DECL-068 | `browserstack` | engineering A.1 3 | no data leaving the machine: Vendor grid (BrowserStack) wrapper; cross-browser matrix is a pipeline parameter owned by e2e-engineer | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M70 |
| REQ-DECL-069 | `migrate` | engineering A.1 7 | none of the three: scope, value or timing: One-off framework migration (Cypress/Selenium to Playwright); low recurring value; e2e-engineer covers the target state | off by default, on per project | none stated: to `requirements-analyst` | M140 |
| REQ-DECL-070 | `report` | engineering A.1 11 | none of the three: scope, value or timing: Summarising a run is the test runner reporter's job; emberdoor-quality e2e-engineer already requires trace/video/console capture on failure, and no Emberdoor gate … | off by default, on per project | none stated: to `requirements-analyst` | M140 |
| REQ-DECL-071 | `testrail` | engineering A.1 12 | no data leaving the machine: Vendor test-management sync (TestRail); connector domain, not in the M70 catalogue request list | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M70 |
| REQ-DECL-072 | `adversarial-reviewer` | engineering A.1 19 | evidence over claims: Hostile reviewer personas: Emberdoor's evidence review discards personas and unanchored self-critique (roadmap §4.1); adversarial verification of findings already exists … | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-073 | `cloud-security` | engineering A.1 23 | none of the three: scope, value or timing: Live cloud-tenant posture scanning needs tenant credentials and a connector tier; IaC-side misconfiguration is covered by emberdoor-ops iac-engineer (policy-as-code). … | off by default, on per project | none stated: to `requirements-analyst` | M116 |
| REQ-DECL-074 | `email-template-builder` | engineering A.1 25 | no data leaving the machine: Transactional e-mail templating is product feature work for one vendor set; no recurring check | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M70 |
| REQ-DECL-075 | `embedded-iot-mentor` | engineering A.1 26 | none of the three: scope, value or timing: Embedded/IoT is beyond the planning horizon (no stack milestone) | off by default, on per project | none stated: to `requirements-analyst` | M134 |
| REQ-DECL-076 | `epic-design` | engineering A.1 28 | none of the three: scope, value or timing: Visual/cinematic landing design is out of mission (Emberdoor critiques interaction, not decoration: ux-architect) | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-077 | `ms365-tenant-manager` | engineering A.1 32 | no data leaving the machine: Microsoft 365 tenant administration: IT operations, no Emberdoor owner; AD hosts are M41 | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M118 |
| REQ-DECL-078 | `named-persona-adversarial-review` | engineering A.1 33 | evidence over claims: Named-person personas (roadmap §4.1 evidence: personas are a strong negative for accuracy) | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-079 | `senior-computer-vision` | engineering A.1 39 | none of the three: scope, value or timing: Computer vision training is beyond horizon; emberdoor-data ml-engineer covers classical ML discipline only | off by default, on per project | none stated: to `requirements-analyst` | M115 |
| REQ-DECL-080 | `senior-fullstack` | engineering A.1 44 | evidence over claims: Umbrella persona duplicating 37/38/43; stack choice is evaluate-technology | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-081 | `stripe-integration-expert` | engineering A.1 50 | no data leaving the machine: Single payment vendor integration; money movement is a Tier 2 connector action (M17) | off by default, on per project; pays: waits for a confirmation (D51), or for a permission of the one run (M136); sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M70 |
| REQ-DECL-082 | `threat-detection` | engineering A.1 53 | none of the three: scope, value or timing: Threat hunting and IOC sweeps over telemetry are SOC operations; M38 (roadmap line 3316) only lints Sigma rules and ATT&CK tags (Check A8). Revisit with … | off by default, on per project | none stated: to `requirements-analyst` | M116 |
| REQ-DECL-083 | `behuman` | engineering A.1 73 | evidence over claims: Conversational tone persona; out of mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-084 | `boost-asio-pro` | engineering A.1 75 | none of the three: scope, value or timing: C++ networking is beyond the planning horizon (no C++ stack milestone) | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-085 | `caveman` | engineering A.1 76 | mechanisms over prompts: Terse output mode: a style, not a check; Emberdoor's lever on cost is M88 (measured overhead), not prose compression of answers | off by default, on per project | none stated: to `requirements-analyst` | M88 |
| REQ-DECL-086 | `claude-coach` | engineering A.1 78 | none of the three: scope, value or timing: Coaching on using Claude; out of mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-087 | `collab-proof` | engineering A.1 82 | none of the three: scope, value or timing: Contribution split narrative: no decision depends on it; REQ-K410E-011 keeps the evidence part | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-088 | `deep-learning-book` | engineering A.1 85; engineering A.1 157 | none of the three: scope, value or timing: Book study guide; out of mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-089 | `demo-video` | engineering A.1 86 | none of the three: scope, value or timing: Demo-video production; M86 covers Emberdoor's own demo, not a user capability | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-090 | `grill-me` | engineering A.1 89 | none of the three: scope, value or timing: Interrogation of the user in a loop; superpowers brainstorming parity owns the elicitation pattern; requirements-analyst already rejects ambiguity with exact questions | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-091 | `hivemind` | engineering A.1 93 | no data leaving the machine: Delegation to another harness's free workers: unbounded third-party executors, credential and data-custody exposure; M68 routing is the sanctioned cost lever | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-092 | `kubernetes-operator` | engineering A.1 97; engineering A.1 134; engineering A.3 18 | none of the three: scope, value or timing: Kubernetes operator/CRD authoring is niche; kubernetes-engineer covers workloads | off by default, on per project | none stated: to `requirements-analyst` | M115 |
| REQ-DECL-093 | `llm-wiki` | engineering A.1 99; engineering A.2 12; engineering A.2 13; engineering A.2 14; engineering A.3 35; engineering A.3 36; engineering A.3 37; engineering A.3 38; engineering A.3 39 | none of the three: scope, value or timing: Personal knowledge vault; Emberdoor memory is project-scoped by design | off by default, on per project | none stated: to `requirements-analyst` | M102 |
| REQ-DECL-094 | `skillopt-sleep` | engineering A.1 107 | no data leaving the machine: Automatic self-modification from logged sessions: roadmap §9 declines automatic instincts (privacy and injection); REQ-K410E-009 keeps the evidence half | off by default, on per project | none stated: to `requirements-analyst` | M102 |
| REQ-DECL-095 | `browser-automation` | engineering A.1 114; engineering A.1 161 | no data leaving the machine: General scraping/form automation: terms-of-service and legal exposure; out of mission | off by default, on per project; sends or asks outside: off until consent is recorded (as M109); terms and law: **not checked**, no source is named yet | none stated: to `requirements-analyst` | none yet: `NEW-SCRAPE`, below |
| REQ-DECL-096 | `codebase-onboarding` | engineering A.1 119 | none of the three: scope, value or timing: Duplicate of ECC codebase-onboarding; owned by the ECC parity analysis; emberdoor-core context-broker covers task-scoped orientation | off by default, on per project | none stated: to `requirements-analyst` | exists: `emberdoor-core` agent `context-broker` |
| REQ-DECL-097 | `full-page-screenshot` | engineering A.1 129 | none of the three: scope, value or timing: Screenshot tooling; a harness/browser capability, not an Emberdoor check | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-098 | `game-universe-studio` | engineering A.1 130 | none of the three: scope, value or timing: Game prototyping and asset generation; out of mission | off by default, on per project | none stated: to `requirements-analyst` | M184 |
| REQ-DECL-099 | `git-worktree-manager` | engineering A.1 131 | none of the three: scope, value or timing: Worktree isolation is native (isolation: worktree, WorktreeCreate); port and env allocation is application-specific | off by default, on per project | none stated: to `requirements-analyst` | M101 |
| REQ-DECL-100 | `interview-system-designer` | engineering A.1 133 | none of the three: scope, value or timing: Hiring-loop design is an HR workflow outside the engineering slice; M28 covers job ads, onboarding/offboarding and AI-screening flags only. Business-slice document … | off by default, on per project | none stated: to `requirements-analyst` | M120 |
| REQ-DECL-101 | `monorepo-navigator` | engineering A.1 139 | none of the three: scope, value or timing: Monorepo tool set-up is low value for Emberdoor's owners; affected-only CI is a pipeline-engineer concern | off by default, on per project | none stated: to `requirements-analyst` | M101 |
| REQ-DECL-102 | `self-eval` | engineering A.1 146 | evidence over claims: Self-grading without an external signal is a strong negative in Emberdoor's evidence review (roadmap §4.1); stop-verify demands a command instead | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-103 | `sample-text-processor` | engineering A.1 149 | none of the three: scope, value or timing: Test fixture for skill-tester, not a capability | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-104 | `workflow-builder` | engineering A.1 162 | none of the three: scope, value or timing: Authoring a Workflow-tool script is covered by the harness's own workflow-authoring reference skill; Emberdoor ships three validated workflows (emberdoor-core/workflows) … | off by default, on per project | none stated: to `requirements-analyst` | M103 |
| REQ-DECL-105 | `cs-growth-strategist` | engineering A.2 1 | evidence over claims: Business-growth orchestrator persona; outside the engineering slice; M24 plans pipeline-export lint only. The business-slice document carries the analysis | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-106 | `CLAUDE.md` | engineering A.2 4 | none of the three: scope, value or timing: Not an agent (directory instructions file) | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-107 | `cs-senior-engineer` | engineering A.2 11 | evidence over claims: Umbrella senior-engineer persona (roadmap §4.1 personas); its parts map to specialists listed in the skills appendix | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-108 | `cs-aeo` | engineering A.2 16; engineering A.3 6 | none of the three: scope, value or timing: Answer-engine optimisation is a marketing workflow, not in M25's lint scope (campaign links, built pages, consent basis); business-slice document carries the analysis | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-109 | `cs-content-creator` | engineering A.2 17 | none of the three: scope, value or timing: Content production; as row 16 | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-110 | `cs-demand-gen-specialist` | engineering A.2 18 | none of the three: scope, value or timing: Demand generation; as row 16 | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-111 | `cs-webinar-marketer` | engineering A.2 19; engineering A.3 11 | none of the three: scope, value or timing: Webinar marketing; as row 16 | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-112 | `Content Strategist` | engineering A.2 20 | evidence over claims: Persona agent; personas discarded by Emberdoor's evidence review (roadmap §4.1) | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-113 | `DevOps Engineer` | engineering A.2 21 | evidence over claims: Persona agent; emberdoor-ops specialists cover the work | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-114 | `Finance Lead` | engineering A.2 22 | evidence over claims: Persona agent; emberdoor-economics covers the work | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-115 | `Growth Marketer` | engineering A.2 23 | evidence over claims: Persona agent; emberdoor-growth covers the work | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-116 | `Product Manager` | engineering A.2 24 | evidence over claims: Persona agent; emberdoor-pmo covers the work | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-117 | `README.md` | engineering A.2 25 | none of the three: scope, value or timing: Not an agent (README) | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-118 | `Solo Founder` | engineering A.2 26 | evidence over claims: Persona agent; emberdoor-growth and emberdoor-business cover the work | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-119 | `Startup CTO` | engineering A.2 27 | evidence over claims: Persona agent; emberdoor-dev solution-architect and tech-scout cover the work | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-120 | `cs-product-analyst` | engineering A.2 30 | evidence over claims: Product analytics persona; experiment reading is emberdoor-data data-analyst (effect size, CI); business-slice document carries the analysis | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-121 | `cs-product-strategist` | engineering A.2 32 | evidence over claims: Strategy persona (vision, competitive landscape) outside the engineering slice; M32 (roadmap line 3101) only lints OKRs and board packs. Business-slice document carries … | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-122 | `cs-quality-regulatory` | engineering A.2 35 | none of the three: scope, value or timing: ISO 13485/MDR/FDA are sector standards declined in roadmap §9 (medical-device row); GDPR is emberdoor-legal privacy-review (EXISTS); business-slice document carries the … | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-123 | `competitive-matrix` | engineering A.3 5 | none of the three: scope, value or timing: Competitive matrices are a marketing/strategy artefact outside the engineering slice; business-slice document carries the analysis | off by default, on per project | none stated: to `requirements-analyst` | M119 |
| REQ-DECL-124 | `cs-engineer-grill` | engineering A.3 8 | none of the three: scope, value or timing: Up to 21 serial forcing questions across three roles: duplicate of 7/9/10 and a known abandonment risk; write-requirements asks only what blocks acceptance | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-125 | `okr` | engineering A.3 17 | none of the three: scope, value or timing: OKR generation is not adopted; M32 (roadmap line 3101) plans the lint that would check generated OKRs (exit criterion: a key result with no number exits 1). … | off by default, on per project | none stated: to `requirements-analyst` | M32 |
| REQ-DECL-126 | `persona` | engineering A.3 19 | evidence over claims: Persona generation; Emberdoor does user research through ux-review and research-domain evidence, not synthetic personas | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-127 | `agent-launcher` | engineering A.4 1 | no data leaving the machine: Scaffolds hosted agents in the vendor's cloud with bring-your-own-key curl scripts; Emberdoor designs agents (emberdoor-ai agent-architect) but does not provision hosted … | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-128 | `standards/CLAUDE` | engineering A.4 9 | none of the three: scope, value or timing: Claims "Required" enforcement with nothing behind it; the anti-pattern recorded in §6 W-S7 | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-129 | `templates/CLAUDE` | engineering A.4 11 | none of the three: scope, value or timing: Directory note; no behaviour | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-130 | `audit/pm-product-agentic-2026-07` | engineering A.4 14 | none of the three: scope, value or timing: Same rubric on the business slice; cross-reference only | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-131 | `audit/productivity-2026-07` | engineering A.4 15 | none of the three: scope, value or timing: Business slice; cross-reference only | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-132 | `check_dual_publish.py` | engineering A.4 26 | none of the three: scope, value or timing: Emberdoor does not publish assets twice; the duplication it polices is a weakness to avoid (§6) | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-133 | `check_model_freshness_allowlist.txt` | engineering A.4 32; engineering A.4 34 | none of the three: scope, value or timing: Data file of the script above | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-134 | `codex-install.bat` | engineering A.4 39 | none of the three: scope, value or timing: Harness installer outside the 1–2 pilot harnesses (D24) | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-135 | `docs_hooks.py` | engineering A.4 43 | none of the three: scope, value or timing: MkDocs build plumbing; Emberdoor's site uses its own build | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-136 | `docs_nav_labels.json` | engineering A.4 44 | none of the three: scope, value or timing: Docs data | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-137 | `docs_start_here.json` | engineering A.4 45 | none of the three: scope, value or timing: Docs data | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-138 | `export_hero.py` | engineering A.4 46 | none of the three: scope, value or timing: Marketing image export | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-139 | `openclaw-install.sh` | engineering A.4 52 | none of the three: scope, value or timing: Outside the pilot harnesses | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-140 | `sync-codebuff-skills.py` | engineering A.4 58 | none of the three: scope, value or timing: Unadvertised, untested harness | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-141 | `sync-hermes-skills.py` | engineering A.4 61 | none of the three: scope, value or timing: Outside the pilot harnesses | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-142 | `sync-vibe-skills.py` | engineering A.4 62 | none of the three: scope, value or timing: Outside the pilot harnesses | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-143 | `sync_agents_marketplace.py` | engineering A.4 63 | none of the three: scope, value or timing: Codex plugin catalogue; outside the pilot harnesses | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-144 | `sync_skill_bundles.py` | engineering A.4 64 | none of the three: scope, value or timing: Maintains duplicate publication; avoided by design | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-145 | `tessl_review_parse.py` | engineering A.4 65 | no data leaving the machine: Third-party scoring service; Emberdoor measures activation and outcomes directly | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-146 | `vibe-install.sh` | engineering A.4 68 | none of the three: scope, value or timing: Outside the pilot harnesses | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-147 | `harness:antigravity` | engineering A.4 78 | none of the three: scope, value or timing: Not a pilot harness (D24) | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-148 | `harness:aider` | engineering A.4 80 | none of the three: scope, value or timing: Always-loaded concatenation contradicts M88 token budgets | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-149 | `harness:kilocode` | engineering A.4 81 | none of the three: scope, value or timing: Rules without descriptions cannot be routed | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-150 | `harness:windsurf` | engineering A.4 82 | none of the three: scope, value or timing: Not a pilot harness | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-151 | `harness:augment` | engineering A.4 84 | none of the three: scope, value or timing: Not a pilot harness; source docs and script disagree | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-152 | `harness:openclaw` | engineering A.4 87 | none of the three: scope, value or timing: Not a pilot harness | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-153 | `harness:hermes` | engineering A.4 88 | none of the three: scope, value or timing: Not a pilot harness | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-154 | `harness:vibe` | engineering A.4 89 | none of the three: scope, value or timing: Not a pilot harness | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-155 | `harness:codebuff` | engineering A.4 90 | none of the three: scope, value or timing: Unadvertised and untested in the source | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-156 | `chief-of-staff.md` | commands A.1 6 | no data leaving the machine: personal inbox triage across email/LINE/Messenger is outside the delivery mission and reads private correspondence; `slack-operator` covers Slack as a delivery surface | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-157 | `docs-lookup.md` | commands A.1 22; skills 95 | no data leaving the machine: hard-wires one third-party MCP (Context7) by tool id without declaring the dependency, and falls back to unsourced model knowledge when it is absent; sourced lookups are … | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M70 |
| REQ-DECL-158 | `gdscript-reviewer.md` | commands A.1 30 | none of the three: scope, value or timing: game-engine code is outside the mission today; the pack format of REQ-ECCA-001 lets a third party add it without kernel work | off by default, on per project | none stated: to `requirements-analyst` | M184 |
| REQ-DECL-159 | `harmonyos-app-resolver.md` | commands A.1 33 | none of the three: scope, value or timing: ArkTS/HarmonyOS: no demand evidence in Emberdoor research; third-party pack possible through REQ-ECCA-001 | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-160 | `homelab-architect.md` | commands A.1 36 | none of the three: scope, value or timing: home and hobby networks are outside the mission; enterprise network design is REQ-ECCA-014 | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-161 | `aside.md` | commands A.2 1 | mechanisms over prompts: a prompt convention with no state or check; nothing to enforce or measure | off by default, on per project | none stated: to `requirements-analyst` | M98 |
| REQ-DECL-162 | `astra-review.md` | commands A.2 2 | no data leaving the machine: sends code to another provider through an external CLI; multi-harness and cross-provider work is deferred (roadmap §9, D24) | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-163 | `auto-update.md` | commands A.2 3 | none of the three: scope, value or timing: updates belong to `claude plugin update`; Emberdoor already records and repairs its install (`emberdoor repair`, M06) | off by default, on per project | none stated: to `requirements-analyst` | M06 |
| REQ-DECL-164 | `evolve.md` | commands A.2 19 | mechanisms over prompts: auto-generating skills/agents from clustered "instincts" contradicts AUTHORING §0.7 and M09 (nothing reaches memory or assets without a curator); platform analysis … | off by default, on per project | none stated: to `requirements-analyst` | M102 |
| REQ-DECL-165 | `hookify-help.md` | commands A.2 33 | none of the three: scope, value or timing: help text; the bilingual site documents the rule catalogue | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-166 | `instinct-export.md` | commands A.2 36 | none of the three: scope, value or timing: Emberdoor memory is committed project state; sharing is `git`, not an export format | off by default, on per project | none stated: to `requirements-analyst` | M102 |
| REQ-DECL-167 | `instinct-import.md` | commands A.2 37 | mechanisms over prompts: importing confidence-scored behaviours from a URL is an unreviewed instruction channel; memory enters only through `memory-curator` | off by default, on per project | none stated: to `requirements-analyst` | M102 |
| REQ-DECL-168 | `multi-backend.md` | commands A.2 50; commands A.2 51; commands A.2 52; commands A.2 53; commands A.2 54 | no data leaving the machine: requires the external ccg-workflow runtime and other providers; deferred (§9, D24) | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-169 | `plan-canvas.md` | commands A.2 61; commands A.2 96; platform H21; platform H43; platform S15; skills 225 | none of the three: scope, value or timing: a browser annotation canvas adds a local server surface for a review the terminal already supports; M66 is the only planned UI and is a viewer | off by default, on per project | none stated: to `requirements-analyst` | M66 |
| REQ-DECL-170 | `pm2.md` | commands A.2 64 | none of the three: scope, value or timing: one process manager's scaffolding; runtime packaging is `containerise`/`deploy-strategy` | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-171 | `projects.md` | commands A.2 67 | mechanisms over prompts: cross-project instinct statistics; Emberdoor state is per project by design | off by default, on per project | none stated: to `requirements-analyst` | M102 |
| REQ-DECL-172 | `promote.md` | commands A.2 68 | none of the three: scope, value or timing: project → global promotion of learned behaviour; Emberdoor keeps memory project-scoped and curated | off by default, on per project | none stated: to `requirements-analyst` | M102 |
| REQ-DECL-173 | `prp-pr.md` | commands A.2 72 | none of the three: scope, value or timing: declared alias of `/pr`; duplicate | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-174 | `sessions.md` | commands A.2 89 | none of the three: scope, value or timing: session alias management is harness platform territory (companion platform analysis) | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-175 | `skill-create.md` | commands A.2 91 | none of the three: scope, value or timing: skills generated from git history fail AUTHORING §5 (concrete, measurable, when-not-to-use); skill authoring discipline is in the superpowers analysis | off by default, on per project | none stated: to `requirements-analyst` | M102 |
| REQ-DECL-176 | `skill-host-compat.md` | commands A.2 93; skills 282 | none of the three: scope, value or timing: multi-harness lint; deferred (§9, D24). Claude Code compatibility is `validate-assets` + `claude plugin validate --strict` | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-177 | `token-card.md` | commands A.2 95; skills 310 | evidence over claims: a vanity stat card committed to the repository; M69/M88 measure the same data without repository noise | off by default, on per project | none stated: to `requirements-analyst` | M88 |
| REQ-DECL-178 | `arkts/coding-style.md` | commands A.3 6; commands A.3 8; commands A.3 10 | none of the three: scope, value or timing: no demand evidence; also its `**/*.ts` glob collides with every TypeScript project (§6) | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-179 | `common/patterns.md` | commands A.3 17 | none of the three: scope, value or timing: generic patterns (repository, response envelope) that apply to any project unchanged — AUTHORING §0.7 "no generic filler" | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-180 | `perl/coding-style.md` | commands A.3 61; commands A.3 63; commands A.3 65; skills 222; skills 224 | none of the three: scope, value or timing: no demand evidence in Emberdoor research; pack format allows a third-party pack | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-181 | `pre:bash:auto-tmux-dev` | platform H03 | none of the three: scope, value or timing: silently rewrites the user's command; environment-specific | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-182 | `pre:bash:tmux-reminder` | platform H04 | none of the three: scope, value or timing: terminal-multiplexer preference, not a rule | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-183 | `pre:bash:git-push-reminder` | platform H05 | mechanisms over prompts: advisory noise; force-push is already gated (`git-push-force` in `guard-bash.mjs`) | off by default, on per project | none stated: to `requirements-analyst` | M97 |
| REQ-DECL-184 | `pre:bash:commit-quality` | platform H06 | none of the three: scope, value or timing: duplicates the project's own pre-commit; REQ-ECCP-003 keeps those from being bypassed, `guard-write` catches secrets at write time | off by default, on per project | none stated: to `requirements-analyst` | M97 |
| REQ-DECL-185 | `post:edit:design-quality-check` | platform H25 | none of the three: scope, value or timing: taste heuristic; `emberdoor-dev:ux-review` and `ux-architect` exist | off by default, on per project | none stated: to `requirements-analyst` | M151 |
| REQ-DECL-186 | `stop:format-typecheck` | platform H26; platform H44 | none of the three: scope, value or timing: silently rewrites source at turn end; project tooling | off by default, on per project | none stated: to `requirements-analyst` | M98 |
| REQ-DECL-187 | `post:edit:console-warn` | platform H27; platform H45 | none of the three: scope, value or timing: language lint belongs to the project's linter | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-188 | `post:session-activity-tracker` | platform H29 | none of the three: scope, value or timing: records tool input; contradicts Emberdoor's allowlist rule (weakness E5) | off by default, on per project | none stated: to `requirements-analyst` | M97 |
| REQ-DECL-189 | `post:bash:dispatcher` | platform H32 | none of the three: scope, value or timing: container; its children are verdicted H33–H36 | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-190 | `post:bash:pr-created` | platform H35 | none of the three: scope, value or timing: low value | off by default, on per project | none stated: to `requirements-analyst` | M100 |
| REQ-DECL-191 | `post:bash:build-complete` | platform H36 | none of the three: scope, value or timing: low value | off by default, on per project | none stated: to `requirements-analyst` | M100 |
| REQ-DECL-192 | `post:quality-gate` | platform H37 | none of the three: scope, value or timing: project tooling; `stop-verify.mjs` already requires evidence before claims | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-193 | `insaits-security-monitor` | platform H51; platform C03 | no data leaving the machine: owned by the security parity analysis; third-party service | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M70 |
| REQ-DECL-194 | harness-audit scorer (2) | platform S05a; security 6 | evidence over claims: composite scores from presence checks are not evidence (weakness E14); the useful checks are absorbed by REQ-ECCP-018 | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-195 | maintainer operations audits (8) | platform S05d | none of the three: scope, value or timing: ECC-internal maintenance; Emberdoor's equivalents are `emberdoor-oss:triage-inbox`, `emberdoor-pmo:status-report` and the `publish-release` runbook | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-196 | control pane server and actions (16) | platform S09a | none of the three: scope, value or timing: M66 is a read-only viewer outside every gate (decision D5); actions-by-default and an unchecked `--host` are weaknesses E9 | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-197 | release and community (7) | platform S17 | none of the three: scope, value or timing: project-internal; Emberdoor has `emberdoor-oss:version-bump` and the `publish-release` runbook | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-198 | external bridges (11) | platform S18 | no data leaving the machine: third-party services outside the mission | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-199 | shared library (9) | platform S19 | none of the three: scope, value or timing: no user-facing capability; Emberdoor's own stdlib helpers live in `plugins/emberdoor-core/lib/` | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-200 | `ecc2/` (17 Rust source files, 21 dependencies) | platform C01 | none of the three: scope, value or timing: Rust toolchain and a mutating daemon break the zero-dependency kernel and the read-only office; its useful ideas are REQ-ECCP-021, 025 and 035 | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-201 | `src/llm/` (24 Python files) | platform C02 | none of the three: scope, value or timing: Emberdoor runs inside the harness; designing such a library is `emberdoor-ai:agent-architect` work, not kernel | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-202 | schema: `state-store` (1) | platform C09 | none of the three: scope, value or timing: no database in the kernel (E16) | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-203 | schema: `package-manager` (1) | platform C13 | none of the three: scope, value or timing: stack detection, not governance | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-204 | manifests: `install-assets/*` (3) | platform C16 | none of the three: scope, value or timing: ECC packaging detail | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-205 | manifest: `pi-core.json` (1) | platform C17 | none of the three: scope, value or timing: harness-specific packaging (revisit with REQ-ECCP-030) | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-206 | `ecc_dashboard.py` (1) | platform C20 | none of the three: scope, value or timing: M66 already ships two renderers (D5); a third adds a Python dependency | off by default, on per project | none stated: to `requirements-analyst` | M66 |
| REQ-DECL-207 | `agent-eval` | skills 3 | none of the three: scope, value or timing: head-to-head comparison of rival coding agents is multi-harness work, deferred (roadmap §9, D24); M84 answers only with versus without Emberdoor | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-208 | `agent-payment-x402` | skills 6 | none of the three: scope, value or timing: gives an agent spending authority over wallets; unsafe and outside mission; published limit via REQ-ECCS-025 | off by default, on per project; pays: waits for a confirmation (D51), or for a permission of the one run (M136) | none stated: to `requirements-analyst` | none yet: `NEW-MONEY`, below |
| REQ-DECL-209 | `agent-runtime-gateway-smoke-test` | skills 7 | none of the three: scope, value or timing: tests one vendor's agent gateway tunnel; no Emberdoor user problem | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-210 | `agent-self-evaluation` | skills 9 | evidence over claims: self-rating by the producing model is the failure mode Emberdoor's evidence-verifier exists to avoid; see REQ-ECCS-024 for evidence-based reports | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-211 | `agentic-os` | skills 12 | none of the three: scope, value or timing: builds a parallel agent operating system on Claude Code; Emberdoor is that kernel already (emberdoor-core) | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-212 | `ai-first-engineering` | skills 13 | mechanisms over prompts: an operating-model essay with no artefact; Emberdoor delivers the equivalent as gates (stop-verify, guard-write) and fleet audit | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-213 | `autonomous-agent-harness` | skills 22 | none of the three: scope, value or timing: persistent autonomous agent with scheduling and computer use; Emberdoor keeps a human at gates; platform side in research/parity-ecc-platform | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-214 | `bengali-nlp` | skills 28 | none of the three: scope, value or timing: single-language NLP guidance; locale structure is covered by REQ-ECCS-019, linguistics is out of mission | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-215 | `blender-motion-state-inspection` | skills 29 | none of the three: scope, value or timing: 3D animation inspection; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-216 | `carrier-relationship-management` | skills 37 | none of the three: scope, value or timing: freight carrier management; sector outside mission (roadmap §9 sector row); REQ-ECCS-025 limit | off by default, on per project | none stated: to `requirements-analyst` | M132 |
| REQ-DECL-217 | `cisco-ios-patterns` | skills 39 | none of the three: scope, value or timing: network device configuration; mission covers servers, not network gear; REQ-ECCS-025 limit | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-NETWORK`, below |
| REQ-DECL-218 | `codehealth-mcp` | skills 45 | no data leaving the machine: depends on a commercial CodeScene MCP server; Emberdoor checks stay vendor-free | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M70 |
| REQ-DECL-219 | `compose-multiplatform-patterns` | skills 49 | none of the three: scope, value or timing: Kotlin Multiplatform is on the roadmap's Not now list (§9) until M49 and M53 are stable | off by default, on per project | none stated: to `requirements-analyst` | M53 |
| REQ-DECL-220 | `connections-optimizer` | skills 53 | no data leaving the machine: pruning and messaging a personal social graph; privacy risk and outside mission | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-221 | `content-hash-cache-pattern` | skills 55 | none of the three: scope, value or timing: a single caching idiom; too narrow for a catalogue asset | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-222 | `continuous-learning-v2` | skills 59; skills 60 | no data leaving the machine: instinct learning from observed sessions; roadmap §9 rejects it as privacy and injection risk; M09 is the reviewed alternative; see REQ-ECCP | off by default, on per project | none stated: to `requirements-analyst` | M102 |
| REQ-DECL-223 | `conventional-commit-review` | skills 62 | mechanisms over prompts: drafting a commit message has no enforceable artefact; Conventional Commits are already consumed by version-bump | off by default, on per project | none stated: to `requirements-analyst` | M98 |
| REQ-DECL-224 | `council-multi-model` | skills 65 | no data leaving the machine: adds an external Codex invocation; multi-harness is deferred (roadmap §9) | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-225 | `customs-trade-compliance` | skills 73 | none of the three: scope, value or timing: customs and tariff classification; sector outside mission | off by default, on per project | none stated: to `requirements-analyst` | M132 |
| REQ-DECL-226 | `data-scraper-agent` | skills 76 | no data leaving the machine: scheduled scraping with a third-party LLM and storage; legal and privacy exposure, outside mission | off by default, on per project; sends or asks outside: off until consent is recorded (as M109); terms and law: **not checked**, no source is named yet | none stated: to `requirements-analyst` | none yet: `NEW-SCRAPE`, below |
| REQ-DECL-227 | `deepseek-harness-setup` | skills 80 | none of the three: scope, value or timing: installs ECC on another harness; multi-harness deferred (roadmap §9, D24) | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-228 | `defi-amm-security` | skills 81; security 30 | none of the three: scope, value or timing: Solidity AMM audit checklist; sector outside mission | off by default, on per project; pays: waits for a confirmation (D51), or for a permission of the one run (M136) | none stated: to `requirements-analyst` | none yet: `NEW-MONEY`, below |
| REQ-DECL-229 | `dev-team` | skills 85 | evidence over claims: role personas answering in one context give the appearance of review without independence; Emberdoor dispatches real specialists | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-230 | `dmux-workflows` | skills 92 | none of the three: scope, value or timing: tmux pane manager across harnesses; Emberdoor uses native worktrees and subagents | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-231 | `ecc-tools-cost-audit` | skills 102 | none of the three: scope, value or timing: audits ECC's own hosted GitHub App billing; not a user problem | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-232 | `energy-procurement` | skills 104 | none of the three: scope, value or timing: energy tariff procurement; sector outside mission | off by default, on per project | none stated: to `requirements-analyst` | M132 |
| REQ-DECL-233 | `error-handling` | skills 106 | none of the three: scope, value or timing: generic multi-language error idioms; the stack agents already carry them (spring RFC 9457, python-engineer) | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-234 | `esign-field-placement` | skills 107 | no data leaving the machine: drives one e-signature web composer by coordinates; brittle, vendor-specific | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M127 |
| REQ-DECL-235 | `evm-token-decimals` | skills 109 | none of the three: scope, value or timing: EVM token precision; sector outside mission | off by default, on per project; pays: waits for a confirmation (D51), or for a permission of the one run (M136) | none stated: to `requirements-analyst` | none yet: `NEW-MONEY`, below |
| REQ-DECL-236 | `fal-ai-media` | skills 111 | none of the three: scope, value or timing: paid media generation API; outside mission | off by default, on per project; pays: waits for a confirmation (D51), or for a permission of the one run (M136) | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-237 | `finance-billing-ops` | skills 113 | none of the three: scope, value or timing: ECC's own revenue and billing truth workflow; Emberdoor finance is M23 controlling | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-238 | `flox-environments` | skills 114 | none of the three: scope, value or timing: one vendor's Nix-based environment manager; low value as a catalogue asset | off by default, on per project | none stated: to `requirements-analyst` | M115 |
| REQ-DECL-239 | `foundation-models-on-device` | skills 116 | none of the three: scope, value or timing: one platform's on-device LLM API; too narrow | off by default, on per project | none stated: to `requirements-analyst` | M52 |
| REQ-DECL-240 | `frontend-slides` | skills 120 | none of the three: scope, value or timing: presentation authoring; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-241 | `fsharp-testing` | skills 121 | none of the three: scope, value or timing: F# is a small share of the .NET stack; revisit through REQ-ECCS-018 on demand | off by default, on per project | none stated: to `requirements-analyst` | M48 |
| REQ-DECL-242 | `generating-python-installer` | skills 124 | none of the three: scope, value or timing: Windows desktop installer packaging, body mostly Chinese; outside mission and fails Emberdoor's English rule | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-243 | `git-workflow` | skills 125 | mechanisms over prompts: generic git guidance; no enforceable artefact | off by default, on per project | none stated: to `requirements-analyst` | M98 |
| REQ-DECL-244 | `godot-patterns` | skills 127 | none of the three: scope, value or timing: game engine; outside the mission's stacks | off by default, on per project | none stated: to `requirements-analyst` | M184 |
| REQ-DECL-245 | `godot-testing` | skills 128 | none of the three: scope, value or timing: game engine; outside the mission's stacks | off by default, on per project | none stated: to `requirements-analyst` | M184 |
| REQ-DECL-246 | `google-workspace-ops` | skills 131 | no data leaving the machine: operating a personal Drive/Docs/Sheets estate is not a project check; M70 names no Workspace connector, exports are read at Tier 0 | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M118 |
| REQ-DECL-247 | `healthcare-cdss-patterns` | skills 133 | none of the three: scope, value or timing: clinical decision support; sector-specific (roadmap §9) and safety-critical | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-248 | `healthcare-emr-patterns` | skills 134 | none of the three: scope, value or timing: EMR development; sector-specific (roadmap §9) | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-249 | `healthcare-eval-harness` | skills 135 | none of the three: scope, value or timing: patient-safety eval gating; sector-specific (roadmap §9) | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-250 | `healthcare-phi-compliance` | skills 136; security 33 | none of the three: scope, value or timing: PHI handling; sector-specific, a US pack would need legal research first | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-251 | `hermes-imports` | skills 137 | none of the three: scope, value or timing: imports one external operator system into ECC; no Emberdoor user problem | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-252 | `hexagonal-architecture` | skills 138 | none of the three: scope, value or timing: a fixed architecture style; solution-architect forces two real options instead of prescribing one | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-253 | `hipaa-compliance` | skills 139; security 34 | none of the three: scope, value or timing: HIPAA is not in the US jurisdiction pack scope; record as published limit (REQ-ECCS-025) | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-254 | `homelab-network-readiness` | skills 140 | none of the three: scope, value or timing: home networks; mission covers servers; REQ-ECCS-025 limit | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-255 | `homelab-network-setup` | skills 141 | none of the three: scope, value or timing: home networks; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-256 | `homelab-pihole-dns` | skills 142 | none of the three: scope, value or timing: home DNS filtering; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-257 | `homelab-vlan-segmentation` | skills 143 | none of the three: scope, value or timing: home VLANs; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-258 | `homelab-wireguard-vpn` | skills 144 | none of the three: scope, value or timing: home VPN; M42 VPS first boot covers single-host hardening only | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-259 | `inventory-demand-planning` | skills 149 | none of the three: scope, value or timing: retail demand planning; sector outside mission | off by default, on per project | none stated: to `requirements-analyst` | M132 |
| REQ-DECL-260 | `ios-icon-gen` | skills 152 | none of the three: scope, value or timing: icon asset generation; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-261 | `ito-baskets` | skills 155 | none of the three: scope, value or timing: prediction-market data product; finance sector, outside mission | off by default, on per project; pays: waits for a confirmation (D51), or for a permission of the one run (M136) | none stated: to `requirements-analyst` | none yet: `NEW-MONEY`, below |
| REQ-DECL-262 | `ito-compute` | skills 156 | none of the three: scope, value or timing: GPU procurement through one vendor; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-263 | `ito-inference` | skills 157 | none of the three: scope, value or timing: vendor serving handoff; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-264 | `ito-training` | skills 158 | none of the three: scope, value or timing: vendor training handoff; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-265 | `kotlin-exposed-patterns` | skills 164 | none of the three: scope, value or timing: one Kotlin ORM; too narrow until M49 lands | off by default, on per project | none stated: to `requirements-analyst` | M49 |
| REQ-DECL-266 | `laravel-plugin-discovery` | skills 170 | none of the three: scope, value or timing: package search through one marketplace MCP | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-267 | `lead-intelligence` | skills 175 | no data leaving the machine: enrichment of people for outreach replaces data brokers; privacy exposure; M24 owns sales pipeline checks | off by default, on per project; sends or asks outside: off until consent is recorded (as M109); terms and law: **not checked**, no source is named yet | none stated: to `requirements-analyst` | M129 |
| REQ-DECL-268 | `leanrea` | skills 176 | none of the three: scope, value or timing: reverse engineering of shipped binaries is not in M35/M36 scope; outside the mission as written | off by default, on per project | none stated: to `requirements-analyst` | M116 |
| REQ-DECL-269 | `liquid-glass-design` | skills 177 | none of the three: scope, value or timing: one platform design material; too narrow | off by default, on per project | none stated: to `requirements-analyst` | M52 |
| REQ-DECL-270 | `llm-trading-agent-security` | skills 179; security 37 | none of the three: scope, value or timing: trading agents with wallet authority; outside mission | off by default, on per project; pays: waits for a confirmation (D51), or for a permission of the one run (M136) | none stated: to `requirements-analyst` | none yet: `NEW-MONEY`, below |
| REQ-DECL-271 | `logistics-exception-management` | skills 180 | none of the three: scope, value or timing: freight exceptions; sector outside mission | off by default, on per project | none stated: to `requirements-analyst` | M132 |
| REQ-DECL-272 | `mailtrap-email-integration` | skills 182 | no data leaving the machine: one email vendor's API | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M70 |
| REQ-DECL-273 | `manim-video` | skills 184 | none of the three: scope, value or timing: animated explainers; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-274 | `master-agreement-generator` | skills 187 | none of the three: scope, value or timing: drafting agreements is legal drafting; M30 builds registers and emberdoor-legal declines to draft contracts | off by default, on per project | none stated: to `requirements-analyst` | M127 |
| REQ-DECL-275 | `messages-ops` | skills 190 | no data leaving the machine: reads personal texts and one-time codes; unsafe | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-276 | `motion-advanced` | skills 195 | none of the three: scope, value or timing: animation library guidance; outside Emberdoor's UI scope | off by default, on per project | none stated: to `requirements-analyst` | M151 |
| REQ-DECL-277 | `motion-foundations` | skills 196 | none of the three: scope, value or timing: animation tokens; reduced-motion is in accessibility-engineer | off by default, on per project | none stated: to `requirements-analyst` | M151 |
| REQ-DECL-278 | `motion-patterns` | skills 197 | none of the three: scope, value or timing: animation recipes; outside scope | off by default, on per project | none stated: to `requirements-analyst` | M151 |
| REQ-DECL-279 | `mybatis-patterns` | skills 198 | none of the three: scope, value or timing: one Java mapper; persistence-engineer covers when to leave JPA for SQL | off by default, on per project | none stated: to `requirements-analyst` | M49 |
| REQ-DECL-280 | `nanoclaw-repl` | skills 200 | none of the three: scope, value or timing: ECC's own REPL product | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-281 | `nasiko-control-plane` | skills 201 | none of the three: scope, value or timing: experimental external CLI lifecycle | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-282 | `netmiko-ssh-automation` | skills 203 | none of the three: scope, value or timing: network device automation; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-NETWORK`, below |
| REQ-DECL-283 | `network-bgp-diagnostics` | skills 204 | none of the three: scope, value or timing: routing diagnostics; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-NETWORK`, below |
| REQ-DECL-284 | `network-config-validation` | skills 205 | none of the three: scope, value or timing: router and switch config lint; outside mission (REQ-ECCS-025 limit) | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-NETWORK`, below |
| REQ-DECL-285 | `network-interface-health` | skills 206 | none of the three: scope, value or timing: interface counters; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-NETWORK`, below |
| REQ-DECL-286 | `nodejs-keccak256` | skills 208 | none of the three: scope, value or timing: Ethereum hashing trap; sector outside mission | off by default, on per project; pays: waits for a confirmation (D51), or for a permission of the one run (M136) | none stated: to `requirements-analyst` | none yet: `NEW-MONEY`, below |
| REQ-DECL-287 | `nutrient-document-processing` | skills 209 | no data leaving the machine: one vendor document API | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M70 |
| REQ-DECL-288 | `openclaw-persona-forge` | skills 211 | evidence over claims: persona generator for another agent product; body in Chinese | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-289 | `perl-security` | skills 223; security 39 | none of the three: scope, value or timing: Perl outside the mission's stacks | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-290 | `platform-factory` | skills 228 | none of the three: scope, value or timing: one vendor CLI for OCI images; SBOM and provenance are in supply-chain-guardian | off by default, on per project | none stated: to `requirements-analyst` | M115 |
| REQ-DECL-291 | `prediction-market-oracle-research` | skills 230; skills 231 | none of the three: scope, value or timing: prediction markets; outside mission | off by default, on per project; pays: waits for a confirmation (D51), or for a permission of the one run (M136) | none stated: to `requirements-analyst` | none yet: `NEW-MONEY`, below |
| REQ-DECL-292 | `production-scheduling` | skills 236 | none of the three: scope, value or timing: manufacturing scheduling; sector outside mission | off by default, on per project | none stated: to `requirements-analyst` | M132 |
| REQ-DECL-293 | `prompt-optimizer` | skills 239 | mechanisms over prompts: rewrites the user's prompt to route to ECC assets; advisory and low value; routing quality is REQ-ECCS-001 | off by default, on per project | none stated: to `requirements-analyst` | M103 |
| REQ-DECL-294 | `pytorch-patterns` | skills 242 | none of the three: scope, value or timing: deep-learning training is outside emberdoor-data, whose ml-engineer is classical ML; published as a limit (REQ-ECCS-025) | off by default, on per project | none stated: to `requirements-analyst` | M115 |
| REQ-DECL-295 | `quality-nonconformance` | skills 243 | none of the three: scope, value or timing: regulated manufacturing CAPA; sector (roadmap §9 medical-device and aerospace rows) | off by default, on per project | none stated: to `requirements-analyst` | M132 |
| REQ-DECL-296 | `recsys-pipeline-architect` | skills 255 | none of the three: scope, value or timing: recommendation pipelines; too specialised | off by default, on per project | none stated: to `requirements-analyst` | M115 |
| REQ-DECL-297 | `regex-vs-llm-structured-text` | skills 258 | none of the three: scope, value or timing: single design heuristic; prompt-engineer covers schema-constrained output | off by default, on per project | none stated: to `requirements-analyst` | M140 |
| REQ-DECL-298 | `remotion-video-creation` | skills 259 | none of the three: scope, value or timing: video in React; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-299 | `repo-scan` | skills 260 | none of the three: scope, value or timing: bootstrap pointer to an external tool installed from a pinned commit | off by default, on per project | none stated: to `requirements-analyst` | M103 |
| REQ-DECL-300 | `returns-reverse-logistics` | skills 262 | none of the three: scope, value or timing: returns operations; sector outside mission | off by default, on per project | none stated: to `requirements-analyst` | M132 |
| REQ-DECL-301 | `roundhouse-x402` | skills 263 | none of the three: scope, value or timing: paid agent services settled on chain; unsafe and outside mission | off by default, on per project; pays: waits for a confirmation (D51), or for a permission of the one run (M136) | none stated: to `requirements-analyst` | none yet: `NEW-MONEY`, below |
| REQ-DECL-302 | `scientific-pkg-gget` | skills 272 | none of the three: scope, value or timing: genomics queries; outside mission | off by default, on per project | none stated: to `requirements-analyst` | M133 |
| REQ-DECL-303 | `social-graph-ranker` | skills 285 | no data leaving the machine: ranks people for warm intros; privacy exposure | off by default, on per project; sends or asks outside: off until consent is recorded (as M109); terms and law: **not checked**, no source is named yet | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-304 | `story-lifecycle` | skills 291 | none of the three: scope, value or timing: a file-based tracker would be a fifth provider; Emberdoor works against the real tracker (tracker-operator, run-sprint) | off by default, on per project | none stated: to `requirements-analyst` | M187 |
| REQ-DECL-305 | `taste-application` | skills 297 | none of the three: scope, value or timing: generative video; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-306 | `taste-distillation` | skills 298 | none of the three: scope, value or timing: style packs from video; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-307 | `taste` | skills 299 | none of the three: scope, value or timing: music-video aesthetics; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-308 | `tasteforge-video` | skills 300 | none of the three: scope, value or timing: multimodal asset workflow; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-309 | `team-builder` | skills 303 | evidence over claims: user picks personas for one prompt; Emberdoor routes by description and playbook | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONA`, below |
| REQ-DECL-310 | `terminal-opener` | skills 304 | none of the three: scope, value or timing: opens terminal windows; harness convenience | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-311 | `tinystruct-patterns` | skills 308 | none of the three: scope, value or timing: one small Java framework | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-312 | `token-budget-advisor` | skills 309 | none of the three: scope, value or timing: asks the user to pick a response length; M88 measures overhead instead | off by default, on per project | none stated: to `requirements-analyst` | M88 |
| REQ-DECL-313 | `ui-demo` | skills 313 | none of the three: scope, value or timing: demo video recording; M86 is Emberdoor's own demo, not a user feature | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-314 | `ui-to-vue` | skills 314 | no data leaving the machine: screenshot to Vue conversion through a third-party API key | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-315 | `uncloud` | skills 315 | none of the three: scope, value or timing: one small cluster tool | off by default, on per project | none stated: to `requirements-analyst` | M115 |
| REQ-DECL-316 | `video-editing` | skills 319 | none of the three: scope, value or timing: video editing pipeline; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-317 | `videodb` | skills 320 | no data leaving the machine: vendor video SDK; outside mission | off by default, on per project; sends or asks outside: off until consent is recorded (as M109) | none stated: to `requirements-analyst` | none yet: `NEW-MEDIA`, below |
| REQ-DECL-318 | `visa-doc-translate` | skills 321 | none of the three: scope, value or timing: personal document OCR and translation; outside mission | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-PERSONAL`, below |
| REQ-DECL-319 | `windows-desktop-e2e` | skills 325 | none of the three: scope, value or timing: native Windows desktop UI automation; no desktop stack in mission | off by default, on per project | none stated: to `requirements-analyst` | M104 |
| REQ-DECL-320 | `rules/angular/security.md` | security 8; security 9; security 10; security 11; security 12; security 13; security 14; security 15; security 16; security 17; security 18; security 19; security 20; security 21; security 23; security 24; security 25; security 26; security 27; security 28 | none of the three: scope, value or timing: routed to ECC rules parity | off by default, on per project | none stated: to `requirements-analyst` | exists: `emberdoor-dev` agent `appsec-reviewer`, skill `security-review` |
| REQ-DECL-321 | `rules/react/security.md` | security 22 | none of the three: scope, value or timing: routed | off by default, on per project | none stated: to `requirements-analyst` | M45 |
| REQ-DECL-322 | `skills/security-bounty-hunter` | security 43 | none of the three: scope, value or timing: offensive work belongs behind the engagement gate (M35 scope line read); not scanner scope | off by default, on per project | none stated: to `requirements-analyst` | M35 |
| REQ-DECL-323 | `skills/springboot-security` | security 46 | none of the three: scope, value or timing: routed | off by default, on per project | none stated: to `requirements-analyst` | exists: `emberdoor-dev` skill `security-review` |
| REQ-DECL-324 | `skills/web-perimeter-owasp-2025-audit` | security 47 | none of the three: scope, value or timing: routed to ECC skills parity; Emberdoor `plugins/emberdoor-dev/skills/harden-headers` covers headers and cookies only, so this is not EXISTS | off by default, on per project | none stated: to `requirements-analyst` | M35 |
| REQ-DECL-325 | `skills/ecc-contribution-review` (security evidence tests) | security 48 | none of the three: scope, value or timing: ECC-internal process | off by default, on per project | none stated: to `requirements-analyst` | exists: `scripts/validate-assets.mjs` |
| REQ-DECL-326 | `scripts/hooks/insaits-security-monitor.py` + wrapper | security 53 | none of the three: scope, value or timing: Python dependency in a zero-dependency kernel; not wired even in ECC | off by default, on per project | none stated: to `requirements-analyst` | M116 |
| REQ-DECL-327 | `scripts/ci/issue-submission-guard.js` | security 60 | none of the three: scope, value or timing: repository-maintenance automation, not agent-surface security | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-REPO`, below |
| REQ-DECL-328 | `scripts/ci/pr-burst-guard.js` | security 61 | none of the three: scope, value or timing: same | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-REPO`, below |
| REQ-DECL-329 | `scripts/release-approval-gate.js` | security 62 | none of the three: scope, value or timing: release-process automation, outside the agent-surface scope; Emberdoor's release authorization is the `Authorization` section of `.foundry/runbooks/publish-release.md` … | off by default, on per project | none stated: to `requirements-analyst` | M154 |
| REQ-DECL-330 | `scripts/lib/hook-flags.js` | security 65 | none of the three: scope, value or timing: environment switches outside a protected file are the weakness REQ-ECCX-022/-027 remove; the useful idea (profiles) is re-specified there | off by default, on per project | none stated: to `requirements-analyst` | M96 |
| REQ-DECL-331 | `hooks/run-hook.cmd` polyglot launcher | superpowers M2 | none of the three: scope, value or timing: Emberdoor hooks are `node` commands with `args` (`emberdoor-core/hooks/hooks.json`); cross-OS already covered by M04/M05 | off by default, on per project | none stated: to `requirements-analyst` | M04 |
| REQ-DECL-332 | Single-shape JSON emission per harness | superpowers M3 | none of the three: scope, value or timing: Multi-harness is a deliberately deferred trade (D24, roadmap §9); the lesson (emit exactly one output shape) is kept for REQ-SP-031 | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-333 | `hooks-cursor.json` | superpowers M4 | none of the three: scope, value or timing: Multi-harness deferred (D24); revisit through REQ-SP-031 | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-334 | `anthropic-best-practices.md` (vendored guidance) | superpowers M22 | none of the three: scope, value or timing: Emberdoor rule: no vendored third-party content (`AUTHORING.md` §0.2); Emberdoor cites, does not copy | off by default, on per project | none stated: to `requirements-analyst` | M103 |
| REQ-DECL-335 | `flowcharts.md`, `graphviz-conventions.dot`, `render-graphs.js` | superpowers M24 | none of the three: scope, value or timing: Requires graphviz (external dependency); Emberdoor docs use the site build | off by default, on per project | none stated: to `requirements-analyst` | M107 |
| REQ-DECL-336 | `docs/porting-to-a-new-harness.md` (3 shapes, acceptance test) | superpowers M29 | none of the three: scope, value or timing: Deliberately deferred trade (D24); the roadmap says no harness milestone exists (integration roadmap lines 5340, 5770); REQ-SP-031 keeps assets port-ready | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-337 | `scripts/lint-shell.sh` (ShellCheck/shfmt on changed scripts) | superpowers M32 | none of the three: scope, value or timing: Emberdoor ships no shell scripts (Node stdlib rule, `AUTHORING.md` §0.5) | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-338 | `scripts/package-codex-plugin.sh`, `scripts/sync-to-codex-plugin.sh` | superpowers M33 | none of the three: scope, value or timing: Codex packaging; multi-harness deferred (D24) | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-339 | `scripts/render-antigravity-logo.sh` | superpowers M34 | none of the three: scope, value or timing: Marketplace branding; needs `rsvg-convert` | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-340 | OpenCode in-process injector (`.opencode/plugins/superpowers.js`, … | superpowers M35 | none of the three: scope, value or timing: Deferred (D24); lesson kept in REQ-SP-010: the routing text must also reach compaction requests | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-341 | pi extension (`.pi/extensions/superpowers.ts`; injects into every … | superpowers M36 | none of the three: scope, value or timing: Deferred (D24); lesson kept in REQ-SP-010: injected text must be byte-stable so prompt caching is not rewritten (7.0.2 notes report 83% of first-to-second-prompt … | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-342 | Hermes plugin (`.hermes-plugin/__init__.py`; fails loudly when no … | superpowers M37 | none of the three: scope, value or timing: Deferred (D24); lesson kept in REQ-SP-010: subagents receive no routing text | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-343 | Tool-mapping references for pi, Antigravity, Hermes, Muse, Codex, … | superpowers M38 | none of the three: scope, value or timing: Deferred (D24); REQ-SP-031 keeps bodies in action vocabulary | off by default, on per project | none stated: to `requirements-analyst` | M105 |
| REQ-DECL-344 | `superpowers-chrome` | superpowers superpowers-chrome | no data leaving the machine: Browser automation is out of the discipline scope; Claude-in-Chrome and Playwright are already available to users | off by default, on per project; sends or asks outside: off until consent is recorded (as M109); terms and law: **not checked**, no source is named yet | none stated: to `requirements-analyst` | none yet: `NEW-SCRAPE`, below |
| REQ-DECL-345 | `elements-of-style` | superpowers elements-of-style | none of the three: scope, value or timing: `technical-writer` house style covers prose; not a discipline gap | off by default, on per project | none stated: to `requirements-analyst` | M128 |
| REQ-DECL-346 | `superpowers-lab` | superpowers superpowers-lab | none of the three: scope, value or timing: Experimental (worth re-checking at a later release); duplicate detection overlaps `refactor`-class tooling outside this scope | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-347 | `superpowers-developing-for-claude-code` | superpowers superpowers-developing-for-claude-code | none of the three: scope, value or timing: Emberdoor's `AUTHORING.md` and `emberdoor-ai:design-agent-tools` are the owned equivalents; vendored official docs violate §0.2 | off by default, on per project | none stated: to `requirements-analyst` | M103 |
| REQ-DECL-348 | `superpowers-dev` | superpowers superpowers-dev | none of the three: scope, value or timing: Distribution channel, not capability | off by default, on per project | none stated: to `requirements-analyst` | none: a file of the source with no capability a user could want; the maintainer decides whether it stays a requirement |
| REQ-DECL-349 | `claude-session-driver` | superpowers claude-session-driver | none of the three: scope, value or timing: Re-check later; Emberdoor orchestrates with subagents and workflows; process-level workers are a harness concern | off by default, on per project | none stated: to `requirements-analyst` | none yet: `NEW-RUNTIME`, below |
| REQ-DECL-350 | `private-journal-mcp` | superpowers private-journal-mcp | none of the three: scope, value or timing: Overlaps memory; embeddings violate kernel zero-deps | off by default, on per project | none stated: to `requirements-analyst` | M102 |

### 7.2 Declined rows that an existing requirement covers

| Item | Declined row | Covered by |
|---|---|---|
| `pw` | engineering A.1 10 | REQ-K410E-004 |
| `engineering-skills` | engineering A.1 27 | REQ-K410E-004 |
| `engineering-advanced-skills` | engineering A.1 125 | REQ-K410E-004 |
| `audit_skills.py` | engineering A.4 21 | REQ-K410E-006 |
| `review-new-skills.sh` | engineering A.4 53 | REQ-K410E-006 |
| `Agent Name` | engineering A.2 28 | REQ-K410E-008 |
| `snowflake-development` | engineering A.1 54 | REQ-K410E-024 |
| `code-tour` | engineering A.1 80 | REQ-ECCS-014 |
| `exa-search` | skills 110 | REQ-ECCS-020 |
| `persuasion-principles.md` | superpowers M21 | REQ-SP-025 |
| `skills/django-security` | security 31 | REQ-ECCS-018 |
| `skills/laravel-security` | security 36 | REQ-ECCS-018 |
| `skills/quarkus-security` | security 40 | REQ-ECCS-018 |
| `skills/rails-security` | security 41 | REQ-ECCS-018 |

### 7.3 Requirements that no existing milestone can hold

Each group needs a milestone, which only a revision of the roadmap can add. The labels are not milestone ids.

| Label | What it groups | Requirements |
|---|---|---|
| `NEW-PERSONA` | Personas, panels, self-grading and composite scores | 32 |
| `NEW-PERSONAL` | Personal productivity, coaching, learning and the home | 26 |
| `NEW-MEDIA` | Making video, slides, images and icons | 23 |
| `NEW-SCRAPE` | Reading web pages by program: scraping and browser automation | 3 |
| `NEW-MONEY` | Actions with money: wallets, investments and markets | 10 |
| `NEW-NETWORK` | Network devices | 5 |
| `NEW-RUNTIME` | Other runtimes, control panels and remote workers | 20 |
| `NEW-REPO` | Guards against abuse of a repository | 2 |
