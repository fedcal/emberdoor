# Parity analysis: alirezarezvani/claude-skills, non-engineering slice

## 1. Header

| Field | Value |
|---|---|
| Source | `alirezarezvani/claude-skills` (the catalogue the maintainer calls "the 410") |
| Local copy read | `~/.claude/plugins/marketplaces/claude-code-skills` |
| Commit | `ea7b5ab8da93bbba8880152d9ccb8c9979f12252` (commit date 2026-11-23), read with `git log -1` |
| Marketplace version | `2.14.16`, the `metadata.version` field of `.claude-plugin/marketplace.json` at that commit (each plugin entry carries its own version) |
| Licence | MIT, "Copyright (c) 2025 Alireza Rezvani", read from `LICENSE` |
| Skill count claimed by the source | the README says 434 skills across 21 domains. That is the source's claim and was not recounted here; this document counts only its own inventory file. |
| This slice | every `SKILL.md` outside `engineering/` and `engineering-team/`, `.gemini/` copies excluded: the inventory file `k410-skills.biz.tsv` of the parity brief |
| Items analysed | **270 rows** (`wc -l`), **253 distinct skill names** (`cut -f2 \| sort -u \| wc -l`). The 17 names that appear twice are byte-identical copies (one MD5 per pair, all 17 pairs hashed), shipped once in a bundle plugin and once as a standalone plugin. |
| Verdicts over 270 rows | EXISTS **70** · PLANNED **30** · GAP **102** · DECLINE **68** |
| Verdicts over 253 names | EXISTS **65** · PLANNED **25** · GAP **97** · DECLINE **66** |
| Requirements raised | 33, `REQ-K410B-001` to `REQ-K410B-033` (§4) |
| Emberdoor baseline | worktree branch `research/parity-k410-biz`, based on `phase1/integration` at `8faf139`; roadmap read: `ROADMAP.integration.md` of the same branch |
| Date | 2026-12-08 |
| Author role | `requirements-analyst` (emberdoor-pmo) |
| Status | proposed, not decided. Track V (§5.13, decision D24) gates Phase 2 to Phase 5, which is where almost everything in this slice would land. |

**What was not copied.** No sentence, table, template, script or reference file of the source is
reproduced here. Behaviour is described in this document's own words; skill names are kept as
identifiers so each verdict can be traced back.

**How the verdicts were counted.** The per-item verdicts live in a tab-separated mapping
(row number, verdict, citation or requirement id, note), and the appendix and every total in this
document are generated from it by command. Each of the 270 rows has exactly one verdict.

**Rule for partly covered items.** An item's verdict follows its **primary job**, which is the first
job its own description names. When an Emberdoor asset already does that job, the verdict is EXISTS;
when a milestone's scope or exit criteria cover it, PLANNED; otherwise GAP. Secondary jobs that are
not covered are recorded in the note column and, where they matter, absorbed by a requirement.
A copy row always takes the verdict of its twin.

**What "GAP" means here.** 102 rows are GAP, but most of them do not ask for a new department.
Of the 33 requirements, 20 **extend a named milestone** and 6 more extend a shipped asset (column "Extends" in §4.0):
they add a check, a computed metric or a data file to something the roadmap already plans. The
GAP count is high because the source spreads one capability over many skills (sixteen routers
map to one requirement, six channel-analytics skills to another).

---

## 2. How the source works

### 2.1 Packaging

The repository is a Claude Code marketplace. `marketplace.json` lists **121 plugins** at this
commit. A domain folder (for example `marketing-skill/`, `ra-qm-team/`, `c-level-advisor/`) is
published twice in several cases: once as a bundle plugin holding many skills, and once as a
standalone plugin holding one skill. That is the origin of the 17 byte-identical pairs in this
slice. Each skill is a folder with a `SKILL.md` (frontmatter `name` and `description`, then the
procedure), and usually `scripts/`, `references/`, `assets/` or `templates/`.

Counted over the 19 top-level folders this slice draws from (`find … | wc -l`):

| Asset kind | Count | Note |
|---|---|---|
| Python scripts | 494 | almost all standard library: the most frequent imports are `json`, `sys`, `argparse`, `typing`, `csv`, `re` |
| Test files named `test_*.py` or `*_test.py` | 0 | the scripts ship without unit tests in these folders |
| `hooks.json` files | 7 | five prompt routers, one session hand-off pair, one opt-in launch-goal pair |
| Agent definitions (`agents/*.md`) | 66 | the virtual C-suite (13), research and productivity agents, and one per department plugin |
| Command definitions (`commands/*.md`) | 101 | slash commands that call the skills |
| `SKILL.md` files declaring a `build_pattern` | 42 | a provenance note; it marks both script-first skills and prompt conversions |
| `SKILL.md` files describing script exit codes | 25 | a `grep` heuristic for wording such as "blocking exit codes", "0 on time" or "0 ready"; these are the script-first skills of §2.4 |

### 2.2 Activation

- **By description.** Most descriptions start with "Use when…" and list the phrases a user would
  type. The repository's own `VERIFIED.md` states that it tests whether each skill loads for
  plain-language prompts and stays silent on an unrelated one, and that 152 of 389 tested skills
  passed every prompt; it also states that CI blocks a new skill that triggers on fewer than half
  its prompts. Those figures are the source's own and were not re-run here.
- **By router skill.** Sixteen skills in this slice do no domain work: they list the department's
  other skills and point the user at one (`marketing-skills`, `c-level-skills`, `pm-skills`,
  `ra-qm-skills`, `research`, `finance-skills` and others; full list under `REQ-K410B-001`).
- **By prompt hook.** Five plugins (marketing, C-level advisor, product, business growth, support
  ops) register a `UserPromptSubmit` hook that matches the prompt against a pattern file and adds
  one line naming a fitting skill. As the hook descriptions state: one hint per plugin per prompt,
  each skill hinted once per session, never blocking, failing open, switched off by an
  environment variable.
- **By slash command.** The C-suite (`/c-level-agents:*`), compliance (`/compliance-os:*`) and most
  department plugins expose commands.

### 2.3 Shared state

The C-suite plugins keep their state **in the user's home directory, outside any project and
outside version control**: a company-context file, a two-layer decision store (raw transcripts
that are never loaded automatically, and founder-approved decisions that are loaded at the start of
every deliberation), an active-freezes index, and cross-model review outputs. The context file has
a staleness rule that prompts for a refresh after a fixed number of days. The marketing plugin keeps
a separate product-marketing context file in the project's `.claude/` folder, and its skills read it
first.

### 2.4 Two generations of skill

1. **Prompt-first skills** (most of `marketing-skill`, `c-level-advisor`, `product-team`): a
   procedure written for the model, with an optional calculator script (a scorer, a calculator, a
   generator) whose output the model interprets.
2. **Script-first skills** (`nis2-readiness`, `cra-readiness`, `dora-readiness`,
   `access-lifecycle`, `support-ops`, `video-conform` and the others among the 25 counted in §2.1): deterministic standard-library scripts with **blocking exit codes**
   (0 ready, 2 gaps, 3 or 4 blocked or overdue), inputs taken from exports the user saved, and a
   rule that policy periods must be passed as flags with no default. These are the closest in
   spirit to Emberdoor's checks.

### 2.5 The virtual C-suite

`c-level-advisor` and `c-level-agents` together model fourteen executive roles. A chief-of-staff
skill routes a question to one role or convenes a board meeting. The meeting runs six phases:
context loading, isolated role contributions written before any role sees another's, a critic
pass, a synthesis, a founder review, and extraction of the approved decision into the approved
layer. Roles call each other through a **text convention** (an invocation tag and a fixed response
block) with loop-prevention rules written in prose. Further commands freeze an approved decision
for a cooling-off period, turn it into a 90-day plan, score it at its review date, and send a memo
to other model providers for a cross-model vote.

### 2.6 Compliance

Two layers exist. `ra-qm-team` holds per-framework specialists (ISO 13485, EU MDR, FDA, ISO 14971,
IEC 62304, ISO 27001, ISO 42001, EU AI Act, GDPR, SOC 2, CMMC, NIS2, DORA, CRA, access reviews,
CAPA, document control, decision receipts). `compliance-os` sits above them: it ranks which
frameworks apply to a company profile, maps overlapping controls, simulates an audit and produces
one evidence checklist. The newer regulatory skills compute **reporting clocks** from an awareness
or classification timestamp, and classify scope from company size and sector. The **durations, dates
and thresholds are literals inside the scripts** (for example the hour-based clocks in the NIS2 and
CRA scripts are module-level constants), with article citations in the prose.

### 2.7 What is enforced and what is advisory

| Mechanism | Enforced? |
|---|---|
| Prompt routers | advisory: a hint line, fails open, never blocks |
| Session hooks (hand-off, launch goal) | advisory reminders; opt-in by environment variable |
| Script exit codes | enforced only if the user wires a script into CI; nothing in the plugins does so |
| "Never sends", "never auto-approves", "drafts only" (inbox, deal desk, outreach) | stated in prose; no hook or permission rule backs it |
| Decision freeze | a field written into a decision file; the router is told in prose to respect it |
| Inter-agent invocation and loop prevention | prose convention; no runtime check |
| Skill-trigger quality | enforced **in the source's own CI** on the source repository, not in the user's project |

In short, the source's strength is **breadth and domain content**, and its newer skills show a
move towards deterministic scripts. Nothing in this slice gates an agent's action at runtime.

---

## 3. Inventory and verdicts

### 3.1 Verdicts by source domain (270 rows)

| Source folder | Rows | EXISTS | PLANNED | GAP | DECLINE |
|---|---|---|---|---|---|
| `marketing-skill` | 52 | 13 | 3 | 21 | 15 |
| `c-level-advisor` | 46 | 13 | 7 | 18 | 8 |
| `ra-qm-team` | 31 | 3 | 10 | 10 | 8 |
| `c-level-agents` | 22 | 11 | 0 | 8 | 3 |
| `product-team` | 19 | 9 | 0 | 7 | 3 |
| `productivity` | 13 | 2 | 0 | 0 | 11 |
| `research` | 10 | 2 | 0 | 2 | 6 |
| `compliance-os` | 9 | 2 | 5 | 0 | 2 |
| `project-management` | 9 | 6 | 0 | 2 | 1 |
| `commercial` | 8 | 0 | 0 | 8 | 0 |
| `finance` | 8 | 2 | 2 | 2 | 2 |
| `business-growth` | 7 | 0 | 2 | 5 | 0 |
| `business-operations` | 7 | 1 | 1 | 5 | 0 |
| `marketing` (landing, LinkedIn) | 7 | 2 | 0 | 2 | 3 |
| `agent-launcher` | 6 | 2 | 0 | 4 | 0 |
| `research-ops` | 6 | 1 | 0 | 3 | 2 |
| `markdown-html` | 5 | 0 | 0 | 5 | 0 |
| `video` | 4 | 0 | 0 | 0 | 4 |
| `loop-library` | 1 | 1 | 0 | 0 | 0 |
| **Total** | **270** | **70** | **30** | **102** | **68** |

### 3.2 Where the PLANNED verdicts land

Counted by the **first** milestone each PLANNED row cites (several rows cite more than one).

| First milestone cited | Rows | What it already plans for these items |
|---|---|---|
| M18 | 2 | period close: journals balance, period lock, dated reconciliations; accruals and cut-off in M23 |
| M25 | 2 | marketing: campaign links, built pages, consent basis |
| M26 | 1 | social content-calendar checks |
| M27 | 2 | support SLA computed on the M10 business calendar |
| M32 | 3 | OKR and board-pack lint |
| M33 | 1 | process register; a runbook is the SOP |
| M39 | 2 | the NIS2 incident clock in check A6; re-read of NIS2, DORA and CRA controls (M62) |
| M54 | 1 | store listing limits |
| M56 | 3 | ISO/IEC 27001 family pack |
| M57 | 2 | SOC 2 scheme language and evidence |
| M60 | 3 | ISO/IEC 42001 and AI Act dates as data |
| M71 | 1 | the standards catalogue |
| M72 | 7 | one integrated management system: documents (I5), audit programme (I7), management review (I8), nonconformity (I9), `.emberdoor/ims/` in git |
| **Total** | **30** | |

### 3.3 Where the DECLINE verdicts come from

Each DECLINE row is classed by the reason its citation gives first.

| Reason | Rows |
|---|---|
| ROADMAP §9: the sector-specific standards row (medical-device software and quality systems), or the jurisdiction-pack row | 11 |
| Out of mission: personal productivity, coaching, learning, education, clinical study design | 15 |
| Legal or investment advice, legal interpretation, M&A | 7 |
| Media production | 6 |
| Unsafe: data egress to other model providers, profiling of private individuals, per-person behaviour measurement, unpublished platform limits, third-party downloaders, hiding model authorship, driving a third-party UI behind a login | 7 |
| Low value, native model capability or covered elsewhere: persona verdicts, idea lists, composite scores from self-reported input, a deprecated alias, prose writing and editing (copy, posts, emails, articles), a market size Emberdoor deliberately does not produce, stack scaffolds, vendor design guidance | 22 |
| **Total** | **68** |

A DECLINE is not silence. Every DECLINE that a user could reasonably expect Emberdoor to cover has a
line in the weakness register (§6) with either a requirement or a published limit.

The full per-item table is in the [appendix](#appendix-a-per-item-verdicts).

---

## 4. Requirements

### 4.0 Conventions and index

- Ids continue from nothing: no `REQ-K410B-*` existed before this document.
- **Owner** of every requirement is the Emberdoor maintainer, the one person who decides whether it is
  satisfied. Ordering is "proposed, not decided" (brief); each requirement names the phase or track
  it would naturally join.
- **Priority** uses the brief's scale. No requirement is P0: with Track V gating Phase 2 to
  Phase 5 (D24), no release is cancelled for lack of any of them. P1 = 10 of 33 (30%), inside the
  60% cap of `write-requirements`.
- **No legal value appears in a requirement or criterion.** Durations, dates and thresholds are
  pack or config data with `source` and `checkedOn`; fixtures use invented values. The legal
  values the source states are listed in §6.3 as items for runtime verification.
- Acceptance criteria name a command. Where the script does not exist yet, the command names the
  file the requirement creates; "exits 0/1/2" follows Emberdoor's check convention (pass, finding,
  could-not-measure).

| REQ | Title | Kind | Extends | Phase / track | Priority |
|---|---|---|---|---|---|
| 001 | Measured department routing | functional | shipped `prompt-context.mjs` | Phase 1 kernel, after Track V | P1 |
| 002 | Organisation profile with freshness and outbound redaction | functional | M16 profile facts | Phase 2 opener | P1 |
| 003 | Isolated multi-role deliberation | functional | shipped `decision-steward` | Phase 2 (M32 neighbour) | P1 |
| 004 | Pre-mortem and assumption register | functional | shipped `decision-steward`, `risk.v1` | Phase 2 | P1 |
| 005 | Decision cooling-off lock | functional | shipped `review-decisions` | Phase 2 | P2 |
| 006 | Metric registry | functional | M32 (KR measurement source) | Phase 2 | P1 |
| 007 | Objective cascade and cadence | functional | M32 | Phase 2 | P2 |
| 008 | Revenue metrics and forecast backtest | functional | M24 | Phase 2 | P2 |
| 009 | Commercial policy, deal check and proposal trace | functional | M24 | Phase 2 | P2 |
| 010 | Pricing analysis and versioned price book | functional | M24, M15 | Phase 2 | P2 |
| 011 | Evidence-backed questionnaire and RFP answers | functional | M24, compliance-scan | Phase 2 | P1 |
| 012 | Customer health and retention signals | functional | M27 | Phase 2 | P2 |
| 013 | Queue staffing model | functional | M27 | Phase 2 | P2 |
| 014 | Experiment pre-registration and readout | functional | new (emberdoor-data) | Phase 2 | P1 |
| 015 | Campaign and channel performance from exports | functional | M25, M26 | Phase 2 | P2 |
| 016 | Tracking plan as data | functional | M25 | Phase 2 | P2 |
| 017 | Built-site structure checks | functional | M25 | Phase 2 | P2 |
| 018 | Outbound copy gate for company marketing | functional | M25, growth `guard-claims` | Phase 2 | P1 |
| 019 | Manipulative-design tripwire | regulatory | new (legal + ux) | Phase 2 | P2 |
| 020 | Channel copy limits as dated data | constraint | M26, M54 | Phase 2 | P2 |
| 021 | Competitor evidence register | functional | new | Phase 2 | P2 |
| 022 | User research plan and synthesis | functional | new | Phase 2 | P2 |
| 023 | As-built requirement inventory from code | functional | shipped `write-requirements` | Phase 1 or 2 | P2 |
| 024 | Change-communication consistency | functional | new | Phase 2 (M33 neighbour) | P2 |
| 025 | Regulatory clocks beyond M39 | regulatory | M39, M62 | Phase 3 | P1 |
| 026 | Tamper-evident action ledger | non-functional | M17 | Track V or Phase 1 hardening | P1 |
| 027 | Access review campaigns | functional | M28, M75 F21 | Phase 2 / 5 | P2 |
| 028 | Catalogue rows for unlisted sector schemes | constraint | M71 seed | Phase 5 | P2 |
| 029 | Governed unattended runs | functional | new (M17, M69 inputs) | after Track V | P2 |
| 030 | Offline single-file rendering of artefacts | functional | new | Phase 2 | P2 |
| 031 | Systematic literature review mode | functional | shipped `research-domain` | any | P2 |
| 032 | Pay band register | functional | M28 | Phase 2 | P2 |
| 033 | Spend aggregation and vendor scorecards | functional | M29 | Phase 2 | P2 |

Counted from the table: 20 requirements extend a named milestone, 6 extend a shipped asset only,
7 are new.

### 4.1 Discovery and shared context

#### REQ-K410B-001 · Measured department routing

- **Source items.** The sixteen router skills: rows 7, 14, 36, 43, 69, 82, 92, 108, 147, 149, 177,
  191, 216, 247, 256, 265; and the five `UserPromptSubmit` router hooks (§2.2).
- **User problem.** With up to 24 plugins (plugin map §3.3), a user who types a plain request
  cannot tell which plugin, skill or agent owns it, and a wrong pick wastes a session.
- **Requirement.** Emberdoor adds a routing index as data (`plugins/emberdoor-core/data/routes.json`:
  pattern, target skill or agent, owning plugin, `checkedOn`), read by the existing
  `prompt-context.mjs` hook, which already matches prompts against runbook triggers. It emits at
  most one hint per prompt, names only installed and enabled plugins, and never blocks. Difference from
  the source: one index instead of sixteen router skills that each cost context; routes for disabled
  plugins are never suggested; and **routing precision and recall are measured** on a frozen,
  labelled prompt set in CI, with the figures published rather than asserted. The same index maps
  each C-suite role of the source to the Emberdoor owner plugin, so a user asking "the CFO view"
  reaches `emberdoor-economics`.
- **Configuration surface.** `routing.hints` on/off (default on after `emberdoor init`), per-plugin
  opt-out, maximum hints per session.
- **Acceptance criteria.**
  1. Given the labelled prompt set `plugins/emberdoor-core/test/fixtures/routing-prompts.json`, when
     `node --test plugins/emberdoor-core/test/routing.test.mjs` runs, then it prints precision and
     recall and fails when either is below the threshold stored in the test's fixture header (the
     threshold value is an open question, §7 Q1).
  2. Given a route whose target plugin is disabled in `.emberdoor/config.json`, when a matching prompt
     is piped into the hook, then no hint names that plugin.
  3. Given `routing.hints: false`, when any prompt is piped in, then the hook adds no routing line.
  4. Given an unparseable `routes.json`, when the hook runs, then the prompt proceeds, and `doctor`
     reports the routing index as unreadable.
- **Home.** `emberdoor-core` (data plus the existing hook). **Depends on:** none. **Priority:** P1;
  discovery cost grows with every Phase 2 plugin, and the mechanism already exists.

#### REQ-K410B-002 · Organisation profile with freshness and outbound redaction

- **Source items.** Rows 49 (`context-engine`), 53 (`cs-onboard`), 86 (`onboard`),
  144 (`marketing-context`).
- **User problem.** Every business skill asks the same questions (stage, size, markets, ICP,
  voice), and an answer given months ago is silently treated as current.
- **Requirement.** The organisation profile is a set of `fact.v1` entries (types already used by
  the profile derivation of `compliance-scan` and the M16 `scale` key) written through
  `memory_write`, each carrying `checkedOn` and an `expires`. An onboarding skill asks only for
  missing or expired fields. Difference from the source: the profile lives in the project, under git,
  next to the evidence it qualifies, not in a home-directory file; staleness is per field, not per
  file; a fact tagged `sensitive` in its existing `tags` field (runway, revenue, headcount plans) is never included in a
  payload that leaves the machine through a Tier 2 connector without an `ask`.
- **Configuration surface.** Expiry per field (default is an open question, §7 Q2); the list of
  sensitive fields.
- **Acceptance criteria.**
  1. Given a profile fact whose `expires` is past, when the onboarding skill's check script runs,
     then it lists that field as expired and exits 1.
  2. Given a complete, unexpired profile, when the check runs, then it exits 0 and asks nothing.
  3. Given a fixture Tier 2 connector call whose input contains the value of a fact tagged `sensitive`,
     when the connector gate runs, then it returns `ask` with a reason naming the field.
  4. Given no profile at all, when the check runs, then it exits 2 and names the onboarding skill.
- **Home.** `emberdoor-core` facts plus an `emberdoor-business` onboarding skill. **Depends on:** M16.
  **Priority:** P1; every Phase 2 department reads it.

### 4.2 Decisions and strategy

#### REQ-K410B-003 · Isolated multi-role deliberation

- **Source items.** Rows 28 (`hard-call`), 35 (`board-meeting`), 67 (`boardroom`), 68 (`brief`).
- **User problem.** A founder facing a cross-functional decision gets one blended answer in which
  the loudest consideration wins and dissent disappears.
- **Requirement.** An `emberdoor-business` skill runs a deliberation in four steps: a one-page brief
  (question, options including doing nothing, reversibility, success measure); **independent role
  views, each produced by a separate subagent that receives the brief and the evidence but not the
  other views**; an adversarial critique by a different agent; a synthesis that keeps every
  dissent with its reason. The human decides; `decision-steward` records the decision with its
  expected result, review date and the dissent list. Difference from the source: isolation is
  structural (separate contexts) instead of an instruction to "not look"; role views are the real
  Emberdoor owner agents (`business-case-analyst`, `positioning-strategist`, `security-architect`,
  `privacy-engineer`…), not personas; every claim in a view carries an evidence grade from
  `grade-evidence`, and synthetic input cannot carry a grade.
- **Configuration surface.** Roles per decision type (data); minimum number of views; whether the
  critique step may be skipped for reversible decisions.
- **Acceptance criteria.**
  1. Given a fixture deliberation record, when `node plugins/emberdoor-business/scripts/deliberation-lint.mjs <file>`
     runs, then it exits 1 if any role view references another role view's text, if a dissent in a
     view is absent from the synthesis, or if no human decision field is filled.
  2. Given a record whose views each cite graded evidence and whose synthesis lists the dissents,
     when the lint runs, then it exits 0.
  3. Given a completed deliberation, when `review-due.mjs` runs after the review date, then the
     decision appears as overdue.
- **Home.** `emberdoor-business`. **Depends on:** REQ-002 (context), `grade-evidence`.
  **Priority:** P1; it is the source's signature feature and Emberdoor already owns both ends of it.

#### REQ-K410B-004 · Pre-mortem and assumption register

- **Source items.** Rows 26 (`challenge`), 27 (`executive-mentor`), 30 (`stress-test`).
- **User problem.** Plans are committed on assumptions nobody wrote down, so nobody notices when
  one fails.
- **Requirement.** A pre-mortem skill assumes the plan failed at a stated horizon, derives the
  assumptions that would explain the failure, and writes each as an assumption row: statement,
  evidence grade, the observation that would falsify it, the command or source that measures it,
  and a check date. Rows with grade D or E and no falsifying observation are emitted as `risk.v1`
  and as kill criteria on the decision. Difference from the source: the output is a register that
  `review-due.mjs` sweeps, not a conversation; untestable assumptions are flagged rather than
  narrated.
- **Configuration surface.** Horizon; maximum assumptions per plan; which grades force a kill
  criterion.
- **Acceptance criteria.**
  1. Given a fixture assumption register with a row lacking a falsifying observation, when
     `node plugins/emberdoor-business/scripts/assumption-lint.mjs` runs, then it exits 1 naming the row.
  2. Given a row past its check date with no measurement recorded, when `review-due.mjs` runs, then
     the row is listed as overdue.
  3. Given a valid register, when the skill finishes, then each grade-E row has a matching
     `risk.v1` that validates with `contract_validate`.
- **Home.** `emberdoor-business`. **Depends on:** REQ-003 (shares the brief), `risk.v1`.
  **Priority:** P1; it turns the source's adversarial persona panels (rows 198, 208 declined) into
  a checkable artefact.

#### REQ-K410B-005 · Decision cooling-off lock

- **Source items.** Row 83 (`freeze`).
- **User problem.** After a hard decision, the same question is reopened under pressure before
  the decision had a chance to produce its result.
- **Requirement.** A decision record may carry a `lockedUntil:` line beside its four review lines,
  and named release triggers (verify clauses).
  `decision-steward` refuses to open a superseding decision before `lockedUntil` unless a trigger's
  verify command reports it fired, or the human records a release reason. Difference from the source:
  the lock is checked by the agent that writes decisions, and a release leaves a record.
- **Configuration surface.** Lock length per decision type (no default shipped; §7 Q4).
- **Acceptance criteria.**
  1. Given a locked fixture decision, when a superseding decision is proposed with no fired trigger
     and no release reason, then `node plugins/emberdoor-business/scripts/review-due.mjs --check-locks` exits 1.
  2. Given the same with a recorded release reason, then it exits 0 and the reason is in the record.
- **Home.** `emberdoor-business`. **Depends on:** REQ-004 for triggers. **Priority:** P2.

#### REQ-K410B-006 · Metric registry

- **Source items.** Row 188 (`product-analytics`); metric definitions used across rows 10, 112, 128.
- **User problem.** "Churn", "activation" or "ARR" means something different in each report, and
  a key result cannot be measured the same way twice.
- **Requirement.** A registry file (`metrics.json` in the project) defines each metric: id, formula
  over named export columns, unit, window, owner, source export, `checkedOn`. A metric is computed
  by a stdlib script from the raw export; a typed figure without a registry id is a finding. M32's
  key results, REQ-008, REQ-012, REQ-014 and REQ-015 reference metric ids instead of redefining
  them. Difference from the source: one definition, computed, owned; benchmark values may appear only
  with a source and a date.
- **Configuration surface.** Location of the registry; allowed formula operators.
- **Acceptance criteria.**
  1. Given a fixture key result whose measurement names an unknown metric id, when `okr-lint.mjs`
     (M32) runs, then it exits 1.
  2. Given a fixture export and a registry formula, when `node plugins/emberdoor-business/scripts/metric-compute.mjs --metric <id>`
     runs, then it prints the value with its window and source file, and exits 2 when a named
     column is missing.
  3. Given a report fixture that states a metric value not produced by the script, when the lint
     runs, then it exits 1.
- **Home.** `emberdoor-business`. **Depends on:** M32. **Priority:** P1; five other requirements reuse it.

#### REQ-K410B-007 · Objective cascade and cadence

- **Source items.** Rows 47 (`company-os`), 64 (`strategic-alignment`), 192 (`product-strategist`).
- **User problem.** Team objectives are written without a parent, and the review rhythm exists only
  in someone's calendar.
- **Requirement.** Extend M32's `okr-lint.mjs`: every non-top objective names a parent id; orphan
  objectives and parents with no children are reported; each objective set carries a review date
  swept by `review-due.mjs`. Difference from the source: alignment is a lint result, not a diagram.
- **Configuration surface.** Cascade depth; whether orphans are `fail` or `review`.
- **Acceptance criteria.**
  1. Given a fixture with one objective whose parent id does not exist, when `okr-lint.mjs` runs,
     then it exits 1 naming it.
  2. Given a set past its review date, when `review-due.mjs` runs, then it is listed.
- **Home.** `emberdoor-business`. **Depends on:** M32, REQ-006. **Priority:** P2.

### 4.3 Revenue, commercial and customer

#### REQ-K410B-008 · Revenue metrics and forecast backtest

- **Source items.** Rows 10 (`revenue-operations`), 52 (`cro-advisor`), 77 (`cro-review`),
  90 (`commercial-forecaster`), 112 (`saas-metrics-coach`).
- **User problem.** Recurring-revenue figures and forecasts are typed into decks, and nobody knows
  how accurate last quarter's forecast was.
- **Requirement.** `emberdoor-sales` (M24) computes recurring-revenue metrics from a subscription
  export through REQ-006 ids, and produces a forecast by category (categories as config), then
  **backtests**: each closed period's forecast is compared with the actual from the export, and the
  error is reported with the forecast. Difference from the source: the accuracy of the method is
  measured on the user's own history before the number is used; industry benchmarks appear only
  with source and date.
- **Configuration surface.** Forecast categories; stage-to-category mapping; backtest window.
- **Acceptance criteria.**
  1. Given fixture exports for four closed periods, when `node plugins/emberdoor-sales/scripts/forecast.mjs --backtest`
     runs, then it prints the per-period error and exits 0.
  2. Given an export with a deal lacking a currency code, then it exits 1 (reuses M24's check).
  3. Given fewer closed periods than the configured minimum, then it exits 2 and prints no forecast.
- **Home.** `emberdoor-sales`. **Depends on:** M24, REQ-006. **Priority:** P2.

#### REQ-K410B-009 · Commercial policy, deal check and proposal trace

- **Source items.** Rows 8 (`contract-and-proposal-writer`, proposal part), 89, 91, 93, 94.
- **User problem.** Discounts are granted outside anyone's authority, and proposal figures drift
  from the estimate and the price book.
- **Requirement.** A discount policy file (bands, approver role per band, partner terms) is data.
  A deal check reads a deal export and fails a discount above the preparer's band without a
  recorded approver distinct from the preparer (the M18 segregation pattern). A proposal or SOW
  check fails any amount not traceable to an `estimate.v1` or a price-book version. Contract
  clauses are out of scope and are routed to `emberdoor-legal` as a `signal.v1`. Difference from the
  source: authority is checked, not scored; Emberdoor never "approves".
- **Configuration surface.** Bands, roles, approval evidence file.
- **Acceptance criteria.**
  1. Given a fixture deal over its band with approver equal to preparer, when
     `node plugins/emberdoor-sales/scripts/deal-check.mjs` runs, then it exits 1.
  2. Given a proposal fixture with a figure absent from the referenced `estimate.v1`, then
     `proposal-trace.mjs` exits 1 and names the figure.
  3. Given a missing policy file, then `deal-check.mjs` exits 2.
- **Home.** `emberdoor-sales`. **Depends on:** M24, M18 pattern. **Priority:** P2.

#### REQ-K410B-010 · Pricing analysis and versioned price book

- **Source items.** Rows 95 (`pricing-strategist`), 156 (`pricing-strategy`).
- **User problem.** Prices are chosen from intuition, and the analysis behind a price cannot be
  re-run.
- **Requirement.** The price book is versioned data; a willingness-to-pay analysis is computed only
  from raw survey responses (never from summarised percentages); a price change goes through M15's
  `change-impact.v1`. Difference from the source: the analysis is reproducible from raw input, and the
  Phase 2 gate's end-to-end pricing fixture covers its effects.
- **Configuration surface.** Survey column mapping; analysis method from a declared list.
- **Acceptance criteria.**
  1. Given a fixture with summary percentages and no raw responses, when
     `node plugins/emberdoor-sales/scripts/wtp.mjs` runs, then it exits 2.
  2. Given a price-book change with no `change-impact.v1`, when `check-change-impact.mjs` runs,
     then it exits 1.
- **Home.** `emberdoor-sales`. **Depends on:** M15, M24. **Priority:** P2.

#### REQ-K410B-011 · Evidence-backed questionnaire and RFP answers

- **Source items.** Rows 11 (`sales-engineer`), 96 (`rfp-responder`).
- **User problem.** Security questionnaires and tenders are answered "yes" from memory, which
  creates contractual claims nobody can back.
- **Requirement.** A skill parses a questionnaire into rows (mandatory, weighted, informational).
  Each answer cites a `compliance-check.v1`, a `check-result.v1` or a file path with a date. A row
  with no evidence is answered "not evidenced" and listed for a human; it is **never** answered
  "yes" (`fact-0006`: absence of evidence is not compliance). Sending the answers is a Tier 2 action
  (M17). Difference from the source: answers are bound to Emberdoor's own evidence records, and a
  win-probability score is not produced.
- **Configuration surface.** Input formats (CSV, XLSX exported to CSV); evidence age limit.
- **Acceptance criteria.**
  1. Given a fixture questionnaire row answered "yes" with no evidence reference, when
     `node plugins/emberdoor-sales/scripts/answers-lint.mjs` runs, then it exits 1.
  2. Given evidence older than the configured age, then the row is reported `review`.
  3. Given every answered row cites an existing record, then it exits 0.
- **Home.** `emberdoor-sales` with `emberdoor-legal` (read-only `compliance-engine`). **Depends on:**
  M24, compliance-scan. **Priority:** P1; it is where a false compliance claim does the most harm.

#### REQ-K410B-012 · Customer health and retention signals

- **Source items.** Rows 9, 23, 41, 71, 129.
- **User problem.** Churn is noticed at renewal, and health scores are opaque weightings.
- **Requirement.** `emberdoor-support` (M27) computes a health score whose components and weights
  are declared data, each component a REQ-006 metric; the output lists each account's components,
  not only the total. A cancel-flow description is passed to REQ-019. Difference from the source: the
  formula is visible and versioned, and a weighting change is a recorded decision.
- **Configuration surface.** Components, weights, thresholds.
- **Acceptance criteria.**
  1. Given a fixture account export and a weight file whose weights do not sum to the configured
     total, when `health.mjs` runs, then it exits 2.
  2. Given a valid fixture, then each output row lists every component value.
- **Home.** `emberdoor-support`. **Depends on:** M27, REQ-006. **Priority:** P2.

#### REQ-K410B-013 · Queue staffing model

- **Source items.** Row 15 (`capacity-planner`); staffing part of rows 12–13.
- **User problem.** Support headcount is argued from tickets per agent rather than from arrival
  rates and service targets.
- **Requirement.** A stdlib script computes staffing per interval with a standard queueing model
  from an arrival export, handle time, target service level, shrinkage and an occupancy cap, all
  from config; it prints every assumption next to the result. The model's name and its source are
  recorded in the script's reference file. Difference from the source: no assumption has a default.
- **Configuration surface.** All model inputs.
- **Acceptance criteria.**
  1. Given a missing occupancy cap, when `staffing.mjs` runs, then it exits 2.
  2. Given a fixture whose expected staffing was computed independently and stored with the fixture,
     then the script's output matches it.
- **Home.** `emberdoor-support`. **Depends on:** M27. **Priority:** P2.

### 4.4 Marketing and growth measurement

#### REQ-K410B-014 · Experiment pre-registration and readout

- **Source items.** Rows 120 (`ab-test-setup`), 186 (`experiment-designer`).
- **User problem.** Tests are stopped when the chart looks good, and the "winning" variant is noise.
- **Requirement.** Before a test starts, a pre-registration file states hypothesis, primary metric
  (REQ-006 id), minimum detectable effect, computed sample size and stop rule; it is committed
  before the start date. The readout script refuses to report before the registered sample is
  reached, and reports effect size with a confidence interval, never a bare p-value (the
  `data-analyst` rule). Difference from the source: peeking is blocked by the script, not discouraged.
- **Configuration surface.** Significance level and power (no default; §7 Q5).
- **Acceptance criteria.**
  1. Given a registration committed after the start date (git log), when `readout.mjs` runs, then it
     exits 1.
  2. Given an export below the registered sample, then it exits 2 and prints no verdict.
  3. Given a complete export, then it prints effect size and interval and exits 0.
- **Home.** `emberdoor-data`, consumed by marketing and product. **Depends on:** REQ-006.
  **Priority:** P1; every conversion recommendation in this slice relies on it.

#### REQ-K410B-015 · Campaign and channel performance from exports

- **Source items.** Rows 128, 145, 153, 165, 168, 173.
- **User problem.** Channel performance is quoted from platform dashboards that define metrics
  differently and cannot be re-run.
- **Requirement.** `emberdoor-marketing` computes spend-efficiency and engagement metrics from saved
  exports or Tier 1 reads (M70), through REQ-006; the attribution model is named in every output
  and never implicit. Difference from the source: the metric source and the attribution model travel
  with the number.
- **Configuration surface.** Attribution model from a declared list; export column maps.
- **Acceptance criteria.**
  1. Given a report fixture with no attribution model named, when `campaign-report.mjs --check`
     runs, then it exits 1.
  2. Given an export missing spend, then it exits 2.
- **Home.** `emberdoor-marketing`. **Depends on:** M25, M26, M70, REQ-006. **Priority:** P2.

#### REQ-K410B-016 · Tracking plan as data

- **Source items.** Row 124 (`analytics-tracking`).
- **User problem.** Event names drift between the plan, the code and the analytics property, and
  personal data leaks into event properties.
- **Requirement.** A tracking plan file lists events, properties, consent category and owner. A
  check scans built pages and source for analytics calls and reports events absent from the plan,
  plan events never emitted, and property names on a configured personal-data list. Difference from
  the source: the plan is checked against the code instead of documented beside it.
- **Configuration surface.** Call patterns to scan; personal-data property names.
- **Acceptance criteria.**
  1. Given a fixture page emitting an unplanned event, when `tracking-check.mjs` runs, then it
     exits 1.
  2. Given an event property on the personal-data list, then it exits 1.
  3. Given no plan file, then it exits 2.
- **Home.** `emberdoor-marketing`. **Depends on:** M25. **Priority:** P2.

#### REQ-K410B-017 · Built-site structure checks

- **Source items.** Rows 143, 157, 160, 163.
- **User problem.** Pages exist that nothing links to, templated pages duplicate each other, and
  structured data does not parse.
- **Requirement.** Extend M25's SEO lint on built HTML with: orphan pages (no internal inbound
  link), link depth above a configured value, duplicate titles across templated pages, JSON-LD
  blocks that fail `JSON.parse`, and organisation contact details that differ between pages.
  Vocabulary validation against schema.org is out of scope until a stdlib-readable source is
  verified. Difference from the source: one implementation inside M25 (its exit criterion already
  demands a single owner).
- **Configuration surface.** Depth limit; contact fields to compare; page globs.
- **Acceptance criteria.**
  1. Given a fixture site with an orphan page, when the M25 lint runs, then it exits 1 naming it.
  2. Given a malformed JSON-LD block, then it exits 1.
  3. Given an empty build directory, then it exits 2.
- **Home.** `emberdoor-marketing`. **Depends on:** M25. **Priority:** P2.

#### REQ-K410B-018 · Outbound copy gate for company marketing

- **Source items.** Rows 126 (`brand-guidelines`), 167 (`source-audit`: `evidence-verifier` checks
  one claim at a time and is not for whole documents, so the draft-wide mode is new here).
- **User problem.** Marketing copy ships with numbers and superiority claims nobody can back, links
  that do not say what the sentence says, and off-brand terms.
- **Requirement.** `emberdoor-marketing` gets a `PreToolUse(Write|Edit)` gate of the same shape as
  `emberdoor-growth/hooks/guard-claims.mjs` (self-contained, never imported across plugins): it asks
  (never denies on content) when outbound marketing copy contains a number or a superiority word
  without a claim-ledger entry, a banned term from config, or a comparative statement naming a
  competitor (the latter also raises a `signal.v1` to `emberdoor-legal`). A batch command runs
  `evidence-verifier` over every cited link in a draft. Difference from the source: it is a gate at the
  moment of writing, with the same opt-in and off-switch rules as the growth gate.
- **Configuration surface.** `marketing.copyGuard` on/off; banned and preferred term lists; copy
  path globs.
- **Acceptance criteria.**
  1. Given a fixture Write to a marketing path containing "the only" with no ledger entry, when the
     hook receives it, then it returns `ask`.
  2. Given the same text in a test fixture path, then it stays silent.
  3. Given an unparseable hook payload, then it exits 2 (fail closed, as `guard-claims.mjs` does).
  4. Given `marketing.copyGuard: false`, then it stays silent.
- **Home.** `emberdoor-marketing`. **Depends on:** M25, REQ-021. **Priority:** P1; this is the
  department-level version of a gate Emberdoor already trusts.

#### REQ-K410B-019 · Manipulative-design tripwire

- **Source items.** Row 155 (`popup-cro`); cancel-flow part of row 129; patterns named in rows 148
  and 154.
- **User problem.** Conversion work drifts into patterns (pre-ticked consent, a cancel path longer
  than the signup path, confirm-shaming) that regulators and customers treat as deceptive.
- **Requirement.** A check reads a declared flow description (steps per path, default states of
  consent controls, button labels) and raises a `signal.v1` to `emberdoor-legal` for each configured
  pattern found. It never states a legal conclusion; the legal pack controls it points to carry
  their own verification status. Difference from the source: the source teaches persuasion; Emberdoor
  checks for the failure.
- **Configuration surface.** Pattern list as data; path names to compare.
- **Acceptance criteria.**
  1. Given a fixture flow whose cancel path has more steps than its signup path, when
     `dark-pattern-check.mjs` runs, then it emits one `signal.v1` and exits 1.
  2. Given a pre-checked consent control, then it exits 1.
  3. Given the report text, when grepped for "illegal" or "non-compliant", then nothing is found.
- **Home.** `emberdoor-legal` data, run from `emberdoor-marketing`. **Depends on:** M15 (`signal.v1`),
  M30 (UCPD controls). **Priority:** P2.

#### REQ-K410B-020 · Channel copy limits as dated data

- **Source items.** Row 121 (`ad-creative`).
- **User problem.** Ad copy is rejected because a length limit changed since it was written.
- **Requirement.** Extend the M26 per-channel limit data (and reuse the M54 byte-versus-character
  rule) to ad formats; every limit carries `source`, `checkedOn` and `expires`, and an expired limit
  makes the check report `review`, not `pass`. Difference from the source: limits are dated data, not
  numbers inside a script.
- **Configuration surface.** Channel list; limit file path.
- **Acceptance criteria.**
  1. Given a headline over its configured limit, when the M26 check runs, then it exits 1.
  2. Given an expired limit row, then the affected rows report `review`.
- **Home.** `emberdoor-marketing`. **Depends on:** M26, M54. **Priority:** P2.

#### REQ-K410B-021 · Competitor evidence register

- **Source items.** Rows 48 (`competitive-intel`), 132 (`competitor-alternatives`), 184
  (`competitive-teardown`).
- **User problem.** Claims about competitors are repeated long after they stopped being true.
- **Requirement.** A register of competitor claims: competitor, claim, source URL, retrieval date,
  evidence grade (`grade-evidence`), expiry. Positioning (`position-project`) and REQ-018 read it;
  an expired row cannot back a published claim. `domain-researcher` keeps its stated exclusion of
  competitor pricing; this register is owned by marketing. Difference from the source: claims about
  competitors carry a retrieval date, a grade and an expiry, instead of a teardown that ages unseen.
- **Configuration surface.** Expiry per claim type.
- **Acceptance criteria.**
  1. Given a row with no retrieval date, when `competitor-lint.mjs` runs, then it exits 1.
  2. Given a published-copy fixture citing an expired row, then REQ-018's gate returns `ask`.
- **Home.** `emberdoor-marketing`. **Depends on:** `grade-evidence`. **Priority:** P2.

### 4.5 Product, research and operations

#### REQ-K410B-022 · User research plan and synthesis

- **Source items.** Rows 197 (`ux-researcher-designer`), 252 (`interview-mapper`),
  254 (`product-research`).
- **User problem.** Insights are reported without the quotes and participants behind them.
- **Requirement.** A study plan (question, method, participant count with its rationale, consent
  record location) precedes sessions. Each insight cites at least a configured number of verbatim
  excerpts from at least a configured number of participants, located by transcript and timestamp
  or line. Transcripts with personal data follow `privacy-review`. Difference from the source: an
  insight without located verbatims fails a lint.
- **Configuration surface.** Minimum excerpts and participants per insight (§7 Q6).
- **Acceptance criteria.**
  1. Given an insight citing one participant when the minimum is two, when `insight-lint.mjs` runs,
     then it exits 1.
  2. Given an excerpt whose locator does not match the transcript text, then it exits 1.
- **Home.** `emberdoor-research`. **Depends on:** `grade-evidence`, `privacy-review`. **Priority:** P2.

#### REQ-K410B-023 · As-built requirement inventory from code

- **Source items.** Row 181 (`code-to-prd`).
- **User problem.** A legacy product has no written requirements, and rewriting it risks dropping
  behaviour nobody listed.
- **Requirement.** `write-requirements` gains an inventory mode that lists observed behaviours
  (routes, forms, validation messages, states) each with a source locator, as candidates labelled
  `observed` in an inventory file (not in `requirement.v1`, whose schema has no status field). A
  candidate is promoted to a `requirement.v1` only with an owner's confirmation,
  and the ambiguity checklist still applies. Difference from the source: observed behaviour is never
  presented as intended behaviour.
- **Configuration surface.** Stacks to scan (detected, not assumed).
- **Acceptance criteria.**
  1. Given an inventory fixture with a candidate marked promoted and no owner recorded, when
     `node plugins/emberdoor-pmo/scripts/inventory-lint.mjs` runs, then it exits 1.
  2. Given a candidate whose locator file does not exist, then the inventory check exits 1.
- **Home.** `emberdoor-pmo`. **Depends on:** none. **Priority:** P2.

#### REQ-K410B-024 · Change-communication consistency

- **Source items.** Rows 16 (`internal-comms`), 39 (`change-management`), 59 (`internal-narrative`).
- **User problem.** Different audiences hear different numbers and dates about the same change.
- **Requirement.** A change has one fact sheet (numbers, dates, decisions, owners). Audience variants
  are checked against it: any number or date in a variant that is absent from the fact sheet is a
  finding. Sending is Tier 2. Difference from the source: consistency is checked, not hoped for.
- **Configuration surface.** Variant file globs.
- **Acceptance criteria.**
  1. Given a variant stating a date absent from the fact sheet, when `comms-check.mjs` runs, then it
     exits 1.
  2. Given no fact sheet, then it exits 2.
- **Home.** `emberdoor-business`. **Depends on:** M17. **Priority:** P2.

### 4.6 Regulation, evidence and access

#### REQ-K410B-025 · Regulatory clocks beyond M39

- **Source items.** Rows 224/232 (`cra-readiness`), 225/233 (`dora-readiness`); the subject-request
  clock of row 236.
- **User problem.** M39 computes NIS2, GDPR breach and SEC clocks; a software maker under the CRA,
  a financial entity under DORA, or a team answering a data-subject request has no clock.
- **Requirement.** Extend M39's check A6 so that each regime is a data entry in the owning legal
  pack (trigger event, recipient, steps with durations and units, calendar or business-day basis,
  `source`, `checkedOn`, `verificationRequired`), and add entries for CRA vulnerability reporting,
  DORA major-incident reporting and GDPR subject-request responses, each **only after** its values
  are read at S1 by `evidence-verifier` (§6.3 lists what the source states). The calculator never
  decides whether an event is reportable; it prints "if reportable" and the human records that
  determination with a timestamp. Difference from the source: durations are pack data with
  provenance, not script constants; several regimes run side by side with separate deadlines.
- **Configuration surface.** Enabled regimes (from profile facts); warning lead time.
- **Acceptance criteria.**
  1. Given a fixture regime entry without `source` or `checkedOn`, when the pack loads through the
     M12 loader, then loading fails.
  2. Given a fixture incident with awareness and determination timestamps and two enabled fixture
     regimes, when the A6 calculator runs, then it prints separate deadlines with units per regime.
  3. Given `grep -nE '[0-9]+ ?(h|hours|days)' ` over the calculator script, then no duration literal
     is found outside comments and tests.
  4. Given an incident past a fixture deadline with no recorded submission, then it exits 1.
- **Home.** `emberdoor-legal` pack data; calculator in `emberdoor-security` (M39). **Depends on:** M39,
  M62, M12. **Priority:** P1; a missed statutory report is the costliest failure in this slice.

#### REQ-K410B-026 · Tamper-evident action ledger

- **Source items.** Row 229 (`agent-decision-receipts`).
- **User problem.** The action ledger is an append-only file that anyone can edit afterwards, so it
  proves little to an auditor or a customer.
- **Requirement.** Each ledger row carries the SHA-256 of the previous row (`node:crypto`), and a
  verify command recomputes the chain. Optionally, a checkpoint row is signed with an Ed25519 key
  held outside the repository (`node:crypto` signs and verifies Ed25519 with no dependency; checked
  on Node v26.13.1 here, to be checked on the M04 matrix floor). Difference from the source: no external
  package, and the chain covers every ledgered action, not only those someone chose to receipt.
  Whether this evidences any specific record-keeping article is left to `emberdoor-legal`
  (`[UNVERIFIED]`).
- **Configuration surface.** `ledger.chain` on/off; signing key path; checkpoint interval.
- **Acceptance criteria.**
  1. Given a fixture ledger with one row edited, when `node plugins/emberdoor-business/scripts/ledger-verify.mjs`
     runs, then it exits 1 naming the first broken row.
  2. Given an intact ledger, then it exits 0.
  3. Given a signed checkpoint and the wrong public key, then it exits 1.
- **Home.** `emberdoor-business` hook plus kernel verify script. **Depends on:** M17. **Priority:** P1.

#### REQ-K410B-027 · Access review campaigns

- **Source items.** Rows 211 (`atlassian-admin`), 220/228 (`access-lifecycle`).
- **User problem.** M75's F21 catches leavers still present; nobody re-certifies the access of people
  who stayed, and service accounts without an owner accumulate.
- **Requirement.** A campaign file lists systems, the export used, reviewer, decisions per account
  and a close date. Checks: every account in an export has a decision; accounts without a human
  owner are listed; review and inactivity periods are required inputs with no default (the
  source's own rule, kept). Findings map to controls through `mapsTo`. Difference from the source:
  the campaign reuses M75's F21 exports and the integrated audit evidence instead of a separate
  framework mapper.
- **Configuration surface.** Periods; systems; owner attribute names.
- **Acceptance criteria.**
  1. Given an export account with no decision, when `access-review.mjs` runs, then it exits 1.
  2. Given no inactivity period supplied, then it exits 2.
- **Home.** `emberdoor-people` (with `emberdoor-infra` exports). **Depends on:** M28, M75. **Priority:** P2.

#### REQ-K410B-028 · Catalogue rows for unlisted sector schemes

- **Source items.** Rows 221/231 (`cmmc-readiness`); visibility for the declined medical-device
  rows (101, 103, 226/241, 235, 240, 243, 246, 248, 249).
- **User problem.** A user in a regulated sector cannot tell whether Emberdoor ignores their scheme
  or has not looked at it.
- **Requirement.** Add catalogue rows (`pack: none`, with the §9 revisit trigger as the reason) for
  the schemes the source covers and the M71 seed lacks, so `standards-list.mjs` prints them as
  "catalogued, no checks". Each row follows the §4.14.1 evidence rule. Adding a domain changes M71's
  "25 of 25" measure, so the domain question is §7 Q8. Difference from the source: Emberdoor lists
  these schemes as visible limits with a revisit trigger instead of shipping unreviewed
  assessments for them.
- **Configuration surface.** None.
- **Acceptance criteria.**
  1. Given the catalogue, when `standards-list.mjs --domain <new>` runs, then each added row prints
     with "catalogued, no checks".
  2. Given an added row without `searched[]` or `source`, then `catalogue-lint.mjs` exits 1.
- **Home.** `emberdoor-standards`. **Depends on:** M71. **Priority:** P2.

### 4.7 Execution and output

#### REQ-K410B-029 · Governed unattended runs

- **Source items.** Rows 1, 4, 5, 6 (`agent-launcher` family).
- **User problem.** A useful workflow (a weekly decision review, a renewal sweep) has to be started
  by hand, and an unattended run has no budget or post-run account.
- **Requirement.** A run sheet (goal, workflow or skill, inputs, token budget from M69, allowed
  tools, schedule expression) is validated before use; the run happens in headless mode where M17's
  gate turns `ask` into deny; at the end, a wrap-up lists created files, ledger rows, tokens and
  unresolved items. The scheduler is the user's (cron, CI); Emberdoor ships no daemon. Difference from the
  source: vendor-neutral, and outward actions fail closed when nobody is watching.
- **Configuration surface.** Budget, tool allowlist, schedule.
- **Acceptance criteria.**
  1. Given a run sheet with no budget, when `run-sheet-lint.mjs` runs, then it exits 1.
  2. Given a headless fixture run attempting a Tier 2 call, then the call is denied and the wrap-up
     lists it.
- **Home.** `emberdoor-core`. **Depends on:** M17, M69. **Priority:** P2; Track V decides whether
  unattended use is a validated need (§7 Q9).

#### REQ-K410B-030 · Offline single-file rendering of artefacts

- **Source items.** Rows 115–119 (`markdown-html` family).
- **User problem.** Status reports, decision records and readiness packs are markdown, which many
  stakeholders will not open.
- **Requirement.** A stdlib script renders an Emberdoor markdown artefact to one HTML file with
  embedded styles, no external request (CSP `default-src 'none'` plus inline hashes), a table of
  contents and print styles. Difference from the source: rendered output is checked with
  `audit-accessibility` and network-free by test.
- **Configuration surface.** Theme tokens (from `design-tokens` if present).
- **Acceptance criteria.**
  1. Given a rendered fixture, when a test scans it for `http://` or `https://` resource loads, then
     none is found.
  2. Given the rendered fixture, when the automated pass of `audit-accessibility` runs, then it
     reports zero violations of serious or critical impact.
- **Home.** `emberdoor-research`. **Depends on:** none. **Priority:** P2.

#### REQ-K410B-031 · Systematic literature review mode

- **Source items.** Row 260 (`litreview`).
- **User problem.** A literature search cannot be repeated because its strings, sources and
  exclusions were never written down.
- **Requirement.** `research-domain` gains a protocol mode: search strings per source, run dates,
  inclusion and exclusion criteria, and counts at each screening stage, recorded before synthesis.
  Difference from the source: the protocol is a lint-checked file that reconciles its counts, not
  only a search plan, and it is source-neutral.
- **Configuration surface.** Sources list.
- **Acceptance criteria.**
  1. Given a synthesis whose stage counts do not reconcile, when `review-protocol-lint.mjs` runs,
     then it exits 1.
- **Home.** `emberdoor-research`. **Depends on:** none. **Priority:** P2.

#### REQ-K410B-032 · Pay band register

- **Source items.** Row 44 (`chro-advisor`).
- **User problem.** A job ad's pay range is chosen without reference to the internal band.
- **Requirement.** A band register (role, level, range, currency, `approvedOn`) is data; M28's
  job-ad check additionally fails a range outside the band for the role. Difference from the
  source: pay bands become data that a check reads, instead of advice in a conversation.
- **Configuration surface.** Register path.
- **Acceptance criteria.**
  1. Given an ad range above its band, when the M28 check runs, then it exits 1.
  2. Given a role absent from the register, then it reports `review`.
- **Home.** `emberdoor-people`. **Depends on:** M28. **Priority:** P2.

#### REQ-K410B-033 · Spend aggregation and vendor scorecards

- **Source items.** Rows 19 (`procurement-optimizer`), 20 (`vendor-management`).
- **User problem.** Overlapping tools and missed service credits stay invisible inside the vendor
  list.
- **Requirement.** Extend M29: aggregate a spend export by vendor and category from
  `vendors.csv`; list vendors sharing a category; compute service credits from SLA terms stored as
  data against an availability export. Difference from the source: credits are computed from the
  contract data, not estimated.
- **Configuration surface.** Category taxonomy; SLA term files.
- **Acceptance criteria.**
  1. Given an availability export below a fixture SLA term, when `vendor-score.mjs` runs, then it
     prints the credit and exits 1.
  2. Given a vendor in the spend export absent from `vendors.csv`, then it exits 1.
- **Home.** `emberdoor-procurement`. **Depends on:** M29. **Priority:** P2.

---

## 5. Puzzle fit

### 5.1 How the requirements attach to the kernel

| Kernel mechanism | Requirements that use it | How |
|---|---|---|
| Memory (`fact.v1`, `memory_write`, index-first retrieval) | 002, 003, 005 | the organisation profile and every decision are facts; nothing lives in a home-directory file |
| `prompt-context.mjs` (UserPromptSubmit) | 001 | routing reuses the hook that already flags runbooks, so no second prompt hook is added |
| Contracts | 004 (`risk.v1`), 011 (`compliance-check.v1`, `check-result.v1`), 019 (`signal.v1`), 010 (`change-impact.v1`), 023 (`requirement.v1` on promotion only) | no published schema is edited. Four requirements carry new fields, and each puts them where a schema already allows or outside any schema: REQ-002 uses the existing `expires` field of `fact.v1` and a `sensitive` entry in its `tags`; REQ-005 adds a `lockedUntil:` line to the plain review lines of the decision record (`review-decisions/references/decision-fields.md`), as the four review fields already do because `adr.v1` forbids extra properties; REQ-003 keeps dissent in its own deliberation file and a `dissent:` line in the decision record; REQ-023 keeps `observed` candidates in an inventory file, because `requirement.v1` has `additionalProperties: false` and no status field. A deliberation record becomes a contract only if a second plugin consumes it (the M66 rule) |
| Check runner and exit convention 0/1/2 | 006–010, 012–017, 020–022, 024–028, 031–033 | every computed metric or register is a check with fixtures, so it can join M73–M79 flows as evidence |
| Connector tiers and action ledger (M17) | 002, 011, 024, 026, 029 | sensitive profile fields raise `ask`; sends stay Tier 2; the ledger gains a hash chain; headless runs fail closed |
| `review-due.mjs` sweep | 004, 005, 007 | assumptions, locks and objective reviews are dated rows swept by the existing script |
| Pack data (`pack.v2`, `sources[]`, `checkedOn`) | 020, 025, 028 | limits, clocks and catalogue rows are data with provenance, never literals |
| Claim guard pattern (`guard-claims.mjs`) | 018, 021 | a second self-contained gate of the same shape, fed by a competitor register |
| Runbooks | 029 | a scheduled run is a runbook with a run sheet |
| Integrated management system (M72) | 004, 007, 026, 027 | assumption and objective reviews feed management review (I8); ledger integrity and access reviews are evidence for I7 and F21 |

### 5.2 How the requirements depend on each other

```
REQ-002 profile ──► REQ-001 routing (role → owner map uses profile scale)
   │
   ├──► REQ-003 deliberation ──► REQ-004 pre-mortem ──► REQ-005 lock
   │            └──────────────► decision-steward (shipped)
   │
REQ-006 metric registry ──► 007 objectives · 008 revenue · 012 health · 014 experiments · 015 channels
                                     │                          │
                                     └──► M32 okr-lint          └──► REQ-018 copy gate ◄── REQ-021 competitors
REQ-009 deal check ◄── M18 segregation pattern      REQ-019 tripwire ◄── REQ-012 cancel flows
REQ-011 answers ◄── compliance-scan, REQ-025 clocks, REQ-027 access reviews (evidence they can cite)
REQ-026 ledger chain ◄── M17 ;  REQ-029 unattended runs ◄── M17 + M69 + REQ-026
REQ-028 catalogue rows ◄── M71 ;  REQ-030 rendering ◄── every artefact above
```

The two keystones are **REQ-006** (five requirements compute through it) and **REQ-002** (every
business skill reads it). If only two of the 33 were accepted, those two would make the planned
M24–M32 checks agree with each other.

### 5.3 Order inside the roadmap (proposed, not decided)

1. Before Phase 2, inside the kernel work that Track V allows: 001, 026 (both extend shipped hooks).
2. Phase 2 opener, before M24: 002, 006.
3. With M24–M33: 003–005, 007–018, 020–024, 027, 030–033, each attached to the milestone in §4.0.
4. Phase 3 with M39: 025. Phase 5 with M71: 028.
5. After Track V shows the need: 029.

---

## 6. Weakness register ("no weak points")

The maintainer asked for a product with "no limits and no weak points". That is not a claim this
document can make. What it can do is list each weakness and pair it with a requirement or a
published limit.

### 6.1 Weaknesses of the source

| # | Weakness | Evidence | Emberdoor's answer |
|---|---|---|---|
| S1 | Nothing in the slice gates an action at runtime; "never sends" and "never approves" are prose | §2.7 | M17 gate (shipped), REQ-026, REQ-029 |
| S2 | Legal durations and dates are constants in scripts | §2.6; the NIS2 and CRA clock scripts | REQ-025 (pack data with `checkedOn`) |
| S3 | State in the home directory, outside version control and outside the project | §2.3 | REQ-002 (facts in the project) |
| S4 | Isolation of role views is an instruction, not a separate context | §2.5 | REQ-003 |
| S5 | Composite scores (health, deals, organisation health, win rate) hide their weights | rows 9, 62, 93, 96 | REQ-012 (declared weights); win rate not produced (REQ-011) |
| S6 | Benchmarks quoted without source or date in several finance and marketing skills | rows 112, 128 | REQ-006, REQ-008 (benchmarks need source and date) |
| S7 | 17 duplicated skills and 16 router skills spend context on discovery | §1, §2.2 | REQ-001 (one index) |
| S8 | Cross-model review sends company memos to other providers found in the environment | row 78 | declined; REQ-003 plus `grade-evidence` |
| S9 | No unit tests next to 494 scripts in this slice | §2.1 | every Emberdoor check ships fixtures for exit 0, 1 and 2 |
| S10 | Several skills rely on unpublished platform behaviour (observed limits) | row 175 | declined; REQ-020 accepts only dated, sourced limits |

### 6.2 Weaknesses of Emberdoor in this area

| # | Weakness | Requirement or published limit |
|---|---|---|
| F1 | Today Emberdoor ships **no** marketing, sales, support, HR or procurement asset; all of them wait behind Track V (D24) | published limit: ROADMAP §9 row "Phase 2 department expansion"; the order of §5.3 is ready when the gate passes |
| F2 | No routing across a growing plugin set | REQ-001 |
| F3 | No shared organisation profile with freshness | REQ-002 |
| F4 | Decisions are recorded, but not deliberated with preserved dissent | REQ-003, REQ-004, REQ-005 |
| F5 | Metrics are defined separately in each planned check | REQ-006 |
| F6 | Questionnaire and tender answers have no evidence binding | REQ-011 |
| F7 | Experiments have no pre-registration discipline | REQ-014 |
| F8 | Claim guarding exists for the founder (growth) but not for a company's marketing department | REQ-018 |
| F9 | Incident clocks cover three regimes; CRA, DORA and subject requests have none | REQ-025 |
| F10 | The action ledger can be edited after the fact without detection | REQ-026 |
| F11 | Medical-device, defence-contracting and other sector schemes are not covered | published limit: ROADMAP §9 sector row; visibility through REQ-028 |
| F12 | No "virtual C-suite" personas; a user who expects one finds role owners instead | published limit, proposed for the M89 limits page: Emberdoor maps each executive question to the owning agent (REQ-001) and does not role-play executives |
| F13 | No legal advice, contract drafting, patent opinions or investment screening | published limit (proposed for M89): `compliance-engine` and `licence-analyst` exclusions; ROADMAP §10 and `fact-0006` |
| F14 | No personal-productivity, email, learning, media-production or copy-writing assets | published limit: out of mission or native model capability (§3.3); proposed for the M89 limits page |
| F15 | Artefacts are markdown only, unreadable for many business stakeholders | REQ-030 |
| F16 | No governed way to run a workflow without a human present | REQ-029 |
| F17 | Every computed business metric depends on exports the user saves; with no connector, figures can be stale | published limit: Tier 0 states its read time (M17, M70); REQ-002 expiry rules |

### 6.3 Legal values the source states, for runtime verification

None of these is asserted here. Each must be read at S1 by `evidence-verifier` before any of it
becomes pack data (REQ-025). Where the roadmap already records a value, the roadmap's tier is given.

| Instrument | What the source states | Emberdoor status |
|---|---|---|
| NIS2 Art. 23 | early warning, notification and final-report steps measured in hours and one month | roadmap M39 records the steps (C06, `high`) |
| NIS2, German transposition | an application date and a registration period with the national authority | not examined ("national NIS2 variations are not examined", M39); verify |
| CRA Art. 14 | a reporting date in 2026, application of the rest in December 2027, steps in hours, days and one month, a fine exemption for small enterprises, an implementing regulation | M62 records the Art. 14 and application dates (R-CRA, `high`); exemption and implementing regulation unverified |
| DORA | application since January 2025; a classification-based clock with steps in hours and one month, under two regulatory technical standards; a recurrence rule | M62 records the application date; clock, RTS numbers and recurrence rule unverified |
| EU AI Act as amended | Art. 50 from August 2026, Annex III from December 2027, Annex I from August 2028 | M60 records Art. 50(2) from 2 December 2026 for generative systems placed before 2 August 2026 (R-OMNI, `high`). **The source's Art. 50 date and the roadmap's differ in scope; verify before either is used.** |
| GDPR Art. 12(3) | a response period of one month, extendable | not in the roadmap's clock list; verify for REQ-025 |
| PCI DSS 8.2.6 | an inactivity period for accounts | not verified; REQ-027 keeps periods as required user input |
| CMMC (32 CFR 170, a DFARS class deviation, NIST SP 800-171 revision choice, a POA&M period) | as listed | none of it read; REQ-028 adds a catalogue row only |
| PCAOB AS 1105 | cited as the basis for keeping export metadata | not read |
| LinkedIn invitation limit | an observed weekly figure | not a published limit; declined (row 175) |

---

## 7. Open questions for the maintainer

Each question blocks a value that this document refused to invent.

| # | Question | Blocks | Awaiting |
|---|---|---|---|
| Q1 | What minimum precision and recall must routing reach on the labelled prompt set before hints ship on by default? | REQ-001 criterion 1 | maintainer |
| Q2 | How long is an organisation-profile field valid before it is treated as expired, and does it differ by field? | REQ-002 | maintainer |
| Q3 | Which business plugin owns the metric registry: `emberdoor-business` (proposed) or the kernel? | REQ-006 | maintainer |
| Q4 | Should Emberdoor ship any default cooling-off length, or require one per decision? | REQ-005 | maintainer |
| Q5 | Which significance level and power are defaults for experiments, or must each test state them? | REQ-014 | maintainer |
| Q6 | How many verbatim excerpts and distinct participants must back one research insight? | REQ-022 | maintainer |
| Q7 | Is ledger signing (Ed25519 key outside the repository) in scope for 1.0, or only the hash chain? | REQ-026 | maintainer |
| Q8 | May M71 gain domains (medical devices, defence contracting), changing its "25 of 25" measure, or must the rows sit in existing domains? | REQ-028 | maintainer |
| Q9 | Are unattended runs inside Emberdoor's mission, and should Track V test the need? | REQ-029 | maintainer |
| Q10 | Should the site publish the F12–F14 limits ("no personas, no legal advice, no personal productivity") on the first screen or on a limits page (M89)? | §6.2 | maintainer |
| Q11 | Does the competitor register belong to `emberdoor-marketing` or `emberdoor-growth`, given that `position-project` reads it? | REQ-021 | maintainer |
| Q12 | REQ-030 adds a markdown renderer under the zero-dependency rule. Is a markdown subset acceptable, and which constructs are required? | REQ-030 | maintainer |

### 7.1 Checks run on this document

- Inventory rows with exactly one verdict: 270 of 270 (asserted by the generator script).
- Every `REQ-K410B-NNN` cited in the appendix exists as a heading in §4 (checked by `grep`).
- Ambiguity scan: the `write-requirements` blocked-word grep was run over §4. Its only hits were
  the label "Better than the source", a dangling comparative; it was renamed "Difference from the
  source", and each requirement states the concrete difference. A rerun finds no blocked word in §4.
  Thresholds that would otherwise have been invented are open questions Q1–Q12.
- Traceability to tests: none of these requirements has a test yet; coverage gaps = 33,
  orphan tests = 0. The matrix becomes verifiable only when the requirements are accepted and
  implemented.

---

## Appendix A. Per-item verdicts

Generated from the verdict mapping by script. `#` is the row number in `k410-skills.biz.tsv`. Paths are relative to the source repository root.

| # | Skill | Path | Verdict | Citation or requirement | Note |
|---|---|---|---|---|---|
| 1 | `agent-launcher-orchestrator` | `agent-launcher/skills/agent-launcher-orchestrator/SKILL.md` | GAP | REQ-K410B-029 | no unattended-run governance in Emberdoor; vendor-specific launch is one target only |
| 2 | `grade-iterate` | `agent-launcher/skills/grade-iterate/SKILL.md` | EXISTS | emberdoor-ai/skills/build-eval-suite; agents/llm-evaluator.md | graded eval with calibrated judge |
| 3 | `interview` | `agent-launcher/skills/interview/SKILL.md` | EXISTS | emberdoor-ai/agents/agent-architect.md | decides first whether an agent is warranted, then scopes it |
| 4 | `run-without-you` | `agent-launcher/skills/run-without-you/SKILL.md` | GAP | REQ-K410B-029 | scheduled or event-triggered runs |
| 5 | `stage-launch` | `agent-launcher/skills/stage-launch/SKILL.md` | GAP | REQ-K410B-029 | launch artefacts for an unattended run |
| 6 | `wrap-up` | `agent-launcher/skills/wrap-up/SKILL.md` | GAP | REQ-K410B-029 | post-run inventory of what was created and what it cost |
| 7 | `business-growth-skills` | `business-growth/skills/business-growth-skills/SKILL.md` | GAP | REQ-K410B-001 | router skill |
| 8 | `contract-and-proposal-writer` | `business-growth/skills/contract-and-proposal-writer/SKILL.md` | GAP | REQ-K410B-009 | proposal and SOW part only; contract-clause drafting declined inside the REQ |
| 9 | `customer-success-manager` | `business-growth/skills/customer-success-manager/SKILL.md` | GAP | REQ-K410B-012 | health score, churn risk, expansion |
| 10 | `revenue-operations` | `business-growth/skills/revenue-operations/SKILL.md` | GAP | REQ-K410B-008 | pipeline coverage and forecast accuracy; M24 lints the pipeline but does not forecast |
| 11 | `sales-engineer` | `business-growth/skills/sales-engineer/SKILL.md` | GAP | REQ-K410B-011 | RFP coverage and questionnaire answers |
| 12 | `support-ops` | `business-growth/skills/support-ops/SKILL.md` | PLANNED | M27 scope "the SLA calculator, which uses the M10 business calendar" | staffing part extends via REQ-K410B-013 |
| 13 | `support-ops` | `business-growth/support-ops/skills/support-ops/SKILL.md` | PLANNED | M27 scope "the SLA calculator, which uses the M10 business calendar" (as row 12) | byte-identical copy of row 12 |
| 14 | `business-operations-skills` | `business-operations/skills/business-operations-skills/SKILL.md` | GAP | REQ-K410B-001 | router skill |
| 15 | `capacity-planner` | `business-operations/skills/capacity-planner/SKILL.md` | GAP | REQ-K410B-013 | queue staffing model |
| 16 | `internal-comms` | `business-operations/skills/internal-comms/SKILL.md` | GAP | REQ-K410B-024 | change announcement consistency |
| 17 | `knowledge-ops` | `business-operations/skills/knowledge-ops/SKILL.md` | EXISTS | emberdoor-core/skills/runbook; agents/runbook-author.md | M33 settles that a runbook is the SOP |
| 18 | `process-mapper` | `business-operations/skills/process-mapper/SKILL.md` | PLANNED | M33 scope "process/SOP register check in emberdoor-business" | process register |
| 19 | `procurement-optimizer` | `business-operations/skills/procurement-optimizer/SKILL.md` | GAP | REQ-K410B-033 | spend aggregation is not in M29 scope |
| 20 | `vendor-management` | `business-operations/skills/vendor-management/SKILL.md` | GAP | REQ-K410B-033 | vendor scorecards and service credits; the register itself is M29 |
| 21 | `arquiteto-de-empresa` | `c-level-advisor/arquiteto-de-empresa/skills/arquiteto-de-empresa/SKILL.md` | PLANNED | M72 scope ".emberdoor/ims/ (new, D19; tracked in git)"; Phase 2 registers (M29, M30, M32, M33) | byte-identical copy of row 33 |
| 22 | `chief-ai-officer-advisor` | `c-level-advisor/chief-ai-officer-advisor/skills/chief-ai-officer-advisor/SKILL.md` | EXISTS | emberdoor-legal/agents/ai-governance-analyst.md; emberdoor-ai/agents/agent-architect.md; emberdoor-economics/agents/ai-cost-controller.md | byte-identical copy of row 40 |
| 23 | `chief-customer-officer-advisor` | `c-level-advisor/chief-customer-officer-advisor/skills/chief-customer-officer-advisor/SKILL.md` | GAP | REQ-K410B-012 | byte-identical copy of row 41 |
| 24 | `chief-data-officer-advisor` | `c-level-advisor/chief-data-officer-advisor/skills/chief-data-officer-advisor/SKILL.md` | EXISTS | emberdoor-legal/agents/privacy-engineer.md; emberdoor-dev/agents/solution-architect.md; emberdoor-research/agents/tech-scout.md | byte-identical copy of row 42 |
| 25 | `board-prep` | `c-level-advisor/executive-mentor/skills/board-prep/SKILL.md` | PLANNED | M32 outcome "lint OKRs and a board pack" | board pack |
| 26 | `challenge` | `c-level-advisor/executive-mentor/skills/challenge/SKILL.md` | GAP | REQ-K410B-004 | pre-mortem |
| 27 | `executive-mentor` | `c-level-advisor/executive-mentor/skills/executive-mentor/SKILL.md` | GAP | REQ-K410B-004 | adversarial stress test of a plan |
| 28 | `hard-call` | `c-level-advisor/executive-mentor/skills/hard-call/SKILL.md` | GAP | REQ-K410B-003 | option comparison when every option hurts |
| 29 | `postmortem` | `c-level-advisor/executive-mentor/skills/postmortem/SKILL.md` | EXISTS | emberdoor-quality/skills/postmortem; emberdoor-business/skills/review-decisions | blameless root cause plus decision review |
| 30 | `stress-test` | `c-level-advisor/executive-mentor/skills/stress-test/SKILL.md` | GAP | REQ-K410B-004 | assumption stress test |
| 31 | `general-counsel-advisor` | `c-level-advisor/general-counsel-advisor/skills/general-counsel-advisor/SKILL.md` | DECLINE | legal advice: emberdoor-legal compliance-engine excludes drafting contracts and giving legal advice | contract register is PLANNED in M30; byte-identical copy of row 58 |
| 32 | `agent-protocol` | `c-level-advisor/skills/agent-protocol/SKILL.md` | EXISTS | emberdoor-core/skills/orchestrate; skills/handoff; blackboard contracts (handoff.v2) | text-level invocation syntax replaced by contracts |
| 33 | `arquiteto-de-empresa` | `c-level-advisor/skills/arquiteto-de-empresa/SKILL.md` | PLANNED | M72 scope ".emberdoor/ims/ (new, D19; tracked in git)"; Phase 2 registers (M29, M30, M32, M33) | company as versioned files |
| 34 | `board-deck-builder` | `c-level-advisor/skills/board-deck-builder/SKILL.md` | PLANNED | M32 outcome "leadership can lint OKRs and a board pack" | board deck |
| 35 | `board-meeting` | `c-level-advisor/skills/board-meeting/SKILL.md` | GAP | REQ-K410B-003 | multi-role deliberation |
| 36 | `c-level-skills` | `c-level-advisor/skills/c-level-skills/SKILL.md` | GAP | REQ-K410B-001 | router skill |
| 37 | `ceo-advisor` | `c-level-advisor/skills/ceo-advisor/SKILL.md` | DECLINE | persona advisor with no artefact; its checkable parts exist in decision-steward, business-case-analyst, fundraising-strategist | duplicate of better items |
| 38 | `cfo-advisor` | `c-level-advisor/skills/cfo-advisor/SKILL.md` | EXISTS | emberdoor-economics/agents/business-case-analyst.md; emberdoor-growth/agents/fundraising-strategist.md | runway, unit economics, raise decision |
| 39 | `change-management` | `c-level-advisor/skills/change-management/SKILL.md` | GAP | REQ-K410B-024 | change rollout communications |
| 40 | `chief-ai-officer-advisor` | `c-level-advisor/skills/chief-ai-officer-advisor/SKILL.md` | EXISTS | emberdoor-legal/agents/ai-governance-analyst.md; emberdoor-ai/agents/agent-architect.md; emberdoor-economics/agents/ai-cost-controller.md | AI strategy split across owners |
| 41 | `chief-customer-officer-advisor` | `c-level-advisor/skills/chief-customer-officer-advisor/SKILL.md` | GAP | REQ-K410B-012 | retention, segmentation |
| 42 | `chief-data-officer-advisor` | `c-level-advisor/skills/chief-data-officer-advisor/SKILL.md` | EXISTS | emberdoor-legal/agents/privacy-engineer.md; emberdoor-dev/agents/solution-architect.md; emberdoor-research/agents/tech-scout.md | training-data rights and data architecture |
| 43 | `chief-of-staff` | `c-level-advisor/skills/chief-of-staff/SKILL.md` | GAP | REQ-K410B-001 | routing plus convening deliberation (REQ-K410B-003) |
| 44 | `chro-advisor` | `c-level-advisor/skills/chro-advisor/SKILL.md` | GAP | REQ-K410B-032 | comp bands and headcount plan; job-ad pay check is M28 |
| 45 | `ciso-advisor` | `c-level-advisor/skills/ciso-advisor/SKILL.md` | PLANNED | M56 outcome "edition-pinned ISO/IEC 27001-family controls"; M57 outcome "an attestation is not a certificate"; M80 readiness set | security programme roadmap |
| 46 | `cmo-advisor` | `c-level-advisor/skills/cmo-advisor/SKILL.md` | PLANNED | M25 outcome "lint its campaign links and built pages, and prove a consent basis"; positioning EXISTS in emberdoor-growth/skills/position-project | marketing department owner |
| 47 | `company-os` | `c-level-advisor/skills/company-os/SKILL.md` | GAP | REQ-K410B-007 | operating cadence and objective cascade |
| 48 | `competitive-intel` | `c-level-advisor/skills/competitive-intel/SKILL.md` | GAP | REQ-K410B-021 | competitor tracking |
| 49 | `context-engine` | `c-level-advisor/skills/context-engine/SKILL.md` | GAP | REQ-K410B-002 | company context with staleness |
| 50 | `coo-advisor` | `c-level-advisor/skills/coo-advisor/SKILL.md` | PLANNED | M32 scope okr-lint.mjs (KR fields, measurement command); M33 exit "a register check with fixtures ships, or a §9 entry records the reason" | operations leadership |
| 51 | `cpo-advisor` | `c-level-advisor/skills/cpo-advisor/SKILL.md` | EXISTS | emberdoor-pmo/agents/roadmap-planner.md; emberdoor-business/agents/evidence-grader.md | PMF claims graded, roadmap outcomes |
| 52 | `cro-advisor` | `c-level-advisor/skills/cro-advisor/SKILL.md` | GAP | REQ-K410B-008 | forecasting and quotas |
| 53 | `cs-onboard` | `c-level-advisor/skills/cs-onboard/SKILL.md` | GAP | REQ-K410B-002 | first-run interview for context |
| 54 | `cto-advisor` | `c-level-advisor/skills/cto-advisor/SKILL.md` | EXISTS | emberdoor-dev/agents/solution-architect.md; emberdoor-research/agents/tech-scout.md; emberdoor-pmo/agents/flow-analyst.md | architecture, technology choice, DORA keys |
| 55 | `culture-architect` | `c-level-advisor/skills/culture-architect/SKILL.md` | DECLINE | values and rituals produce no checkable artefact; out of mission |  |
| 56 | `decision-logger` | `c-level-advisor/skills/decision-logger/SKILL.md` | EXISTS | emberdoor-business/agents/decision-steward.md; skills/review-decisions; scripts/review-due.mjs | decision log with review dates and superseding |
| 57 | `founder-coach` | `c-level-advisor/skills/founder-coach/SKILL.md` | DECLINE | personal coaching; out of mission |  |
| 58 | `general-counsel-advisor` | `c-level-advisor/skills/general-counsel-advisor/SKILL.md` | DECLINE | legal advice (as row 31) | byte-identical copy of row 31 |
| 59 | `internal-narrative` | `c-level-advisor/skills/internal-narrative/SKILL.md` | GAP | REQ-K410B-024 | one narrative, several audiences |
| 60 | `intl-expansion` | `c-level-advisor/skills/intl-expansion/SKILL.md` | DECLINE | ROADMAP §9 row "Jurisdiction packs beyond IT, EU, UK and US" (beyond planning horizon) | market entry regulation per country |
| 61 | `ma-playbook` | `c-level-advisor/skills/ma-playbook/SKILL.md` | DECLINE | M&A valuation and terms are out of mission; diligence inputs exist (licence-audit, M80 evidence pack) |  |
| 62 | `org-health-diagnostic` | `c-level-advisor/skills/org-health-diagnostic/SKILL.md` | DECLINE | composite traffic-light score from self-reported inputs; evidence-backed alternative is M72 management review (I8) plus grade-evidence | false precision |
| 63 | `scenario-war-room` | `c-level-advisor/skills/scenario-war-room/SKILL.md` | EXISTS | emberdoor-economics/agents/business-case-analyst.md | scenarios and sensitivity table |
| 64 | `strategic-alignment` | `c-level-advisor/skills/strategic-alignment/SKILL.md` | GAP | REQ-K410B-007 | orphan goals in the cascade |
| 65 | `vpe-advisor` | `c-level-advisor/skills/vpe-advisor/SKILL.md` | EXISTS | emberdoor-pmo/agents/flow-analyst.md; agents/scrum-facilitator.md | delivery throughput, DORA keys |
| 66 | `vpe-advisor` | `c-level-advisor/vpe-advisor/skills/vpe-advisor/SKILL.md` | EXISTS | emberdoor-pmo/agents/flow-analyst.md; agents/scrum-facilitator.md | byte-identical copy of row 65 |
| 67 | `boardroom` | `c-level-agents/skills/boardroom/SKILL.md` | GAP | REQ-K410B-003 | deliberation command |
| 68 | `brief` | `c-level-agents/skills/brief/SKILL.md` | GAP | REQ-K410B-003 | question framing before deliberation |
| 69 | `c-level-agents` | `c-level-agents/skills/c-level-agents/SKILL.md` | GAP | REQ-K410B-001 | router skill |
| 70 | `caio-review` | `c-level-agents/skills/caio-review/SKILL.md` | EXISTS | emberdoor-legal/agents/ai-governance-analyst.md; emberdoor-ai/agents/llm-evaluator.md | challenge an AI plan (eval set, role) |
| 71 | `cco-review` | `c-level-agents/skills/cco-review/SKILL.md` | GAP | REQ-K410B-012 | challenge a retention plan |
| 72 | `cdo-review` | `c-level-agents/skills/cdo-review/SKILL.md` | EXISTS | emberdoor-legal/agents/privacy-engineer.md | challenge a data plan |
| 73 | `cfo-review` | `c-level-agents/skills/cfo-review/SKILL.md` | EXISTS | emberdoor-economics/agents/business-case-analyst.md | challenge a spending plan |
| 74 | `ciso-review` | `c-level-agents/skills/ciso-review/SKILL.md` | EXISTS | emberdoor-dev/agents/security-architect.md; emberdoor-legal/agents/privacy-engineer.md | challenge a plan touching customer data or production access |
| 75 | `cmo-review` | `c-level-agents/skills/cmo-review/SKILL.md` | EXISTS | emberdoor-growth/agents/positioning-strategist.md | challenge positioning and ICP |
| 76 | `cpo-review` | `c-level-agents/skills/cpo-review/SKILL.md` | EXISTS | emberdoor-business/agents/evidence-grader.md; emberdoor-pmo/agents/roadmap-planner.md | challenge a PMF claim or roadmap |
| 77 | `cro-review` | `c-level-agents/skills/cro-review/SKILL.md` | GAP | REQ-K410B-008 | challenge a forecast |
| 78 | `cross-eval` | `c-level-agents/skills/cross-eval/SKILL.md` | DECLINE | data egress: sends company memos to other model providers discovered from environment keys; multi-harness work is also deferred (ROADMAP §9, D24) | single-model bias handled by REQ-K410B-003 isolation and grade-evidence |
| 79 | `cto-review` | `c-level-agents/skills/cto-review/SKILL.md` | EXISTS | emberdoor-dev/agents/solution-architect.md | at least two options, ADR with fitness function |
| 80 | `decide` | `c-level-agents/skills/decide/SKILL.md` | EXISTS | emberdoor-business/agents/decision-steward.md | log a decision as durable |
| 81 | `execute` | `c-level-agents/skills/execute/SKILL.md` | EXISTS | emberdoor-pmo/agents/roadmap-planner.md | approved decision to plan.v1 with owners |
| 82 | `founder-mode` | `c-level-agents/skills/founder-mode/SKILL.md` | GAP | REQ-K410B-001 | router skill |
| 83 | `freeze` | `c-level-agents/skills/freeze/SKILL.md` | GAP | REQ-K410B-005 | cooling-off lock |
| 84 | `gc-review` | `c-level-agents/skills/gc-review/SKILL.md` | DECLINE | legal advice (as row 31) | term sheet and MSA review |
| 85 | `office-hours` | `c-level-agents/skills/office-hours/SKILL.md` | DECLINE | generic question script; persona coaching |  |
| 86 | `onboard` | `c-level-agents/skills/onboard/SKILL.md` | GAP | REQ-K410B-002 | context interview |
| 87 | `post-mortem` | `c-level-agents/skills/post-mortem/SKILL.md` | EXISTS | emberdoor-business/skills/review-decisions | decision scored against its expected result at review date |
| 88 | `vpe-review` | `c-level-agents/skills/vpe-review/SKILL.md` | EXISTS | emberdoor-pmo/agents/flow-analyst.md | challenge a delivery plan |
| 89 | `channel-economics` | `commercial/skills/channel-economics/SKILL.md` | GAP | REQ-K410B-009 | channel cost to serve |
| 90 | `commercial-forecaster` | `commercial/skills/commercial-forecaster/SKILL.md` | GAP | REQ-K410B-008 | bookings and ARR forecast |
| 91 | `commercial-policy` | `commercial/skills/commercial-policy/SKILL.md` | GAP | REQ-K410B-009 | discount matrix and approvers |
| 92 | `commercial-skills` | `commercial/skills/commercial-skills/SKILL.md` | GAP | REQ-K410B-001 | router skill |
| 93 | `deal-desk` | `commercial/skills/deal-desk/SKILL.md` | GAP | REQ-K410B-009 | deal review and discount approval |
| 94 | `partnerships-architect` | `commercial/skills/partnerships-architect/SKILL.md` | GAP | REQ-K410B-009 | partner terms as data |
| 95 | `pricing-strategist` | `commercial/skills/pricing-strategist/SKILL.md` | GAP | REQ-K410B-010 | pricing model choice and willingness to pay |
| 96 | `rfp-responder` | `commercial/skills/rfp-responder/SKILL.md` | GAP | REQ-K410B-011 | RFP and questionnaire answering |
| 97 | `ai-act-readiness` | `compliance-os/skills/ai-act-readiness/SKILL.md` | EXISTS | emberdoor-legal/packs/eu.json (9 eu-aiact-* controls); skills/compliance-scan; agents/ai-governance-analyst.md | dates as data are PLANNED in M60 |
| 98 | `aims-audit` | `compliance-os/skills/aims-audit/SKILL.md` | PLANNED | M60 outcome (ISO/IEC 42001, 23894, 22989 packs); M72 I7 audit programme |  |
| 99 | `compliance-os` | `compliance-os/skills/compliance-os/SKILL.md` | PLANNED | M71 outcome "see every standard Emberdoor knows of"; M72 outcome "one scope, one policy set, one risk register" | mock audit part declined: ROADMAP §9 "Acting as, or replacing, the auditor" |
| 100 | `compliance-readiness` | `compliance-os/skills/compliance-readiness/SKILL.md` | PLANNED | M72 I7 audit-programme.json; M80 readiness "audit programme results" | annual audit calendar |
| 101 | `fda-qsr-audit-prep` | `compliance-os/skills/fda-qsr-audit-prep/SKILL.md` | DECLINE | ROADMAP §9 row "Sector-specific standards: medical-device software ... medical-device quality systems" | visibility via REQ-K410B-028 |
| 102 | `gdpr-audit-prep` | `compliance-os/skills/gdpr-audit-prep/SKILL.md` | EXISTS | emberdoor-legal/skills/privacy-review; skills/compliance-scan; eu.json eu-gdpr-* controls |  |
| 103 | `iso13485-audit-prep` | `compliance-os/skills/iso13485-audit-prep/SKILL.md` | DECLINE | ROADMAP §9 sector-specific row (medical-device quality systems) | visibility via REQ-K410B-028 |
| 104 | `iso27001-audit-prep` | `compliance-os/skills/iso27001-audit-prep/SKILL.md` | PLANNED | M56 outcome "edition-pinned ISO/IEC 27001-family controls"; M80 SoA and readiness set |  |
| 105 | `soc2-audit-prep` | `compliance-os/skills/soc2-audit-prep/SKILL.md` | PLANNED | M57 scope "SOC 2 TSC, 2017 with revised points of focus 2022"; M80 |  |
| 106 | `business-investment-advisor` | `finance/business-investment-advisor/skills/business-investment-advisor/SKILL.md` | EXISTS | emberdoor-economics/agents/business-case-analyst.md; skills/tco-model | NPV, IRR, payback, build vs buy |
| 107 | `month-end-close` | `finance/month-end-close/skills/month-end-close/SKILL.md` | PLANNED | M18 scope "period lock" and "every balance-sheet account has a dated reconciliation"; M23 "accrual and cut-off check"; M76 F22 | byte-identical copy of row 110 |
| 108 | `finance-skills` | `finance/skills/finance-skills/SKILL.md` | GAP | REQ-K410B-001 | router skill |
| 109 | `financial-analyst` | `finance/skills/financial-analyst/SKILL.md` | EXISTS | emberdoor-economics/agents/business-case-analyst.md; skills/budget-tracking | valuation, variance |
| 110 | `month-end-close` | `finance/skills/month-end-close/SKILL.md` | PLANNED | M18 scope "period lock" and "every balance-sheet account has a dated reconciliation"; M23 "accrual and cut-off check"; M76 F22 | period close |
| 111 | `passive-deal-screener` | `finance/skills/passive-deal-screener/SKILL.md` | DECLINE | investment screening for a limited partner; out of mission |  |
| 112 | `saas-metrics-coach` | `finance/skills/saas-metrics-coach/SKILL.md` | GAP | REQ-K410B-008 | metrics computed from raw exports through REQ-K410B-006 |
| 113 | `stock-analysis` | `finance/skills/stock-analysis/SKILL.md` | DECLINE | securities valuation; out of mission |  |
| 114 | `loop-library` | `loop-library/SKILL.md` | EXISTS | emberdoor-ai/agents/agent-architect.md | loop termination, budgets, idempotency |
| 115 | `design-system` | `markdown-html/skills/design-system/SKILL.md` | GAP | REQ-K410B-030 | brand settings for the renderer |
| 116 | `markdown-html-orchestrator` | `markdown-html/skills/markdown-html-orchestrator/SKILL.md` | GAP | REQ-K410B-030 | router into renderers |
| 117 | `md-document` | `markdown-html/skills/md-document/SKILL.md` | GAP | REQ-K410B-030 | long document page |
| 118 | `md-review` | `markdown-html/skills/md-review/SKILL.md` | GAP | REQ-K410B-030 | review page |
| 119 | `md-slides` | `markdown-html/skills/md-slides/SKILL.md` | GAP | REQ-K410B-030 | slides |
| 120 | `ab-test-setup` | `marketing-skill/skills/ab-test-setup/SKILL.md` | GAP | REQ-K410B-014 | test sizing and stop rule |
| 121 | `ad-creative` | `marketing-skill/skills/ad-creative/SKILL.md` | GAP | REQ-K410B-020 | ad copy limits as dated data |
| 122 | `aeo` | `marketing-skill/skills/aeo/SKILL.md` | DECLINE | no published, verifiable ranking mechanism for answer engines; checkable parts (crawlability, structured data) are in REQ-K410B-017 |  |
| 123 | `ai-decision-authority` | `marketing-skill/skills/ai-decision-authority/SKILL.md` | EXISTS | emberdoor-core/hooks/connector-gate.mjs; data/outward-tools.json; emberdoor-business/hooks/action-ledger.mjs | enforced, not advised (M17 shipped) |
| 124 | `analytics-tracking` | `marketing-skill/skills/analytics-tracking/SKILL.md` | GAP | REQ-K410B-016 | tracking plan |
| 125 | `app-store-optimization` | `marketing-skill/skills/app-store-optimization/SKILL.md` | PLANNED | M54 exit "A CJK keyword fixture over 100 bytes but under 100 characters exits 1" |  |
| 126 | `brand-guidelines` | `marketing-skill/skills/brand-guidelines/SKILL.md` | GAP | REQ-K410B-018 | brand terms checked on outbound copy |
| 127 | `business-name-fit` | `marketing-skill/skills/business-name-fit/SKILL.md` | EXISTS | emberdoor-growth/agents/positioning-strategist.md | name checks verified at runtime against registries |
| 128 | `campaign-analytics` | `marketing-skill/skills/campaign-analytics/SKILL.md` | GAP | REQ-K410B-015 | ROAS, CPA, attribution |
| 129 | `churn-prevention` | `marketing-skill/skills/churn-prevention/SKILL.md` | GAP | REQ-K410B-012 | cancel flow and dunning; cancel-flow patterns also feed REQ-K410B-019 |
| 130 | `cinematic-shot-prompting` | `marketing-skill/skills/cinematic-shot-prompting/SKILL.md` | DECLINE | prompting for AI video generators; out of mission |  |
| 131 | `cold-email` | `marketing-skill/skills/cold-email/SKILL.md` | DECLINE | writing the copy is a native model capability, treated as row 138; the checkable parts are PLANNED: M25 consent basis per EU segment, sends Tier 2 (M17) |  |
| 132 | `competitor-alternatives` | `marketing-skill/skills/competitor-alternatives/SKILL.md` | GAP | REQ-K410B-021 | comparison pages need a dated competitor evidence register |
| 133 | `content-creator` | `marketing-skill/skills/content-creator/SKILL.md` | DECLINE | deprecated alias in the source itself |  |
| 134 | `content-humanizer` | `marketing-skill/skills/content-humanizer/SKILL.md` | DECLINE | purpose is removing the markers of model-written text; Emberdoor does not optimise copy to hide model authorship | disclosure duties flagged, not ruled (eu-aiact-transparency-users) |
| 135 | `content-production` | `marketing-skill/skills/content-production/SKILL.md` | DECLINE | end-to-end article writing is prose generation, treated as row 138; M25 plans the SEO lint on built HTML and REQ-K410B-018 the claim gate |  |
| 136 | `content-strategy` | `marketing-skill/skills/content-strategy/SKILL.md` | EXISTS | emberdoor-growth/skills/build-audience | editorial backlog from real artefacts |
| 137 | `copy-editing` | `marketing-skill/skills/copy-editing/SKILL.md` | DECLINE | editing prose is a native model capability, treated as row 138; the checkable part is the gate in REQ-K410B-018 |  |
| 138 | `copywriting` | `marketing-skill/skills/copywriting/SKILL.md` | DECLINE | prose generation is a native model capability; the value Emberdoor adds is the gate (REQ-K410B-018) and the messaging hierarchy (position-project) |  |
| 139 | `email-sequence` | `marketing-skill/skills/email-sequence/SKILL.md` | DECLINE | writing the copy is a native model capability, treated as row 138; M25 scope plans the consent basis per segment and the soft opt-in objection right (C-24) |  |
| 140 | `form-cro` | `marketing-skill/skills/form-cro/SKILL.md` | EXISTS | emberdoor-dev/skills/ux-review; agents/ux-architect.md | form design and abandonment |
| 141 | `free-tool-strategy` | `marketing-skill/skills/free-tool-strategy/SKILL.md` | DECLINE | traffic and lead estimates with no evidence source; ROI on given inputs exists in business-case-analyst |  |
| 142 | `launch-strategy` | `marketing-skill/skills/launch-strategy/SKILL.md` | EXISTS | emberdoor-growth/skills/plan-launch |  |
| 143 | `local-seo-manager` | `marketing-skill/skills/local-seo-manager/SKILL.md` | GAP | REQ-K410B-017 | name, address, phone consistency on built pages |
| 144 | `marketing-context` | `marketing-skill/skills/marketing-context/SKILL.md` | GAP | REQ-K410B-002 | shared marketing context |
| 145 | `marketing-demand-acquisition` | `marketing-skill/skills/marketing-demand-acquisition/SKILL.md` | GAP | REQ-K410B-015 | blended budget and channel performance |
| 146 | `marketing-ideas` | `marketing-skill/skills/marketing-ideas/SKILL.md` | DECLINE | idea list with no artefact or check |  |
| 147 | `marketing-ops` | `marketing-skill/skills/marketing-ops/SKILL.md` | GAP | REQ-K410B-001 | router skill |
| 148 | `marketing-psychology` | `marketing-skill/skills/marketing-psychology/SKILL.md` | DECLINE | persuasion-technique catalogue; Emberdoor's contribution is the tripwire REQ-K410B-019 |  |
| 149 | `marketing-skills` | `marketing-skill/skills/marketing-skills/SKILL.md` | GAP | REQ-K410B-001 | router skill |
| 150 | `marketing-strategy-pmm` | `marketing-skill/skills/marketing-strategy-pmm/SKILL.md` | EXISTS | emberdoor-growth/skills/position-project | positioning, ICP, alternatives |
| 151 | `onboarding-cro` | `marketing-skill/skills/onboarding-cro/SKILL.md` | EXISTS | emberdoor-dev/skills/ux-review; emberdoor-data/agents/data-analyst.md | activation drop-off |
| 152 | `page-cro` | `marketing-skill/skills/page-cro/SKILL.md` | EXISTS | emberdoor-dev/skills/ux-review |  |
| 153 | `paid-ads` | `marketing-skill/skills/paid-ads/SKILL.md` | GAP | REQ-K410B-015 | paid campaign performance from exports |
| 154 | `paywall-upgrade-cro` | `marketing-skill/skills/paywall-upgrade-cro/SKILL.md` | EXISTS | emberdoor-dev/skills/ux-review | paywall patterns also screened by REQ-K410B-019 |
| 155 | `popup-cro` | `marketing-skill/skills/popup-cro/SKILL.md` | GAP | REQ-K410B-019 | interruption and consent patterns |
| 156 | `pricing-strategy` | `marketing-skill/skills/pricing-strategy/SKILL.md` | GAP | REQ-K410B-010 | tiers and value metric |
| 157 | `programmatic-seo` | `marketing-skill/skills/programmatic-seo/SKILL.md` | GAP | REQ-K410B-017 | templated pages |
| 158 | `prompt-engineer-toolkit` | `marketing-skill/skills/prompt-engineer-toolkit/SKILL.md` | EXISTS | emberdoor-ai/agents/prompt-engineer.md; skills/harden-prompt | eval diff before a prompt ships |
| 159 | `referral-program` | `marketing-skill/skills/referral-program/SKILL.md` | EXISTS | emberdoor-economics/agents/business-case-analyst.md | payout and ROI on given inputs |
| 160 | `schema-markup` | `marketing-skill/skills/schema-markup/SKILL.md` | GAP | REQ-K410B-017 | JSON-LD parse validity |
| 161 | `seo-audit` | `marketing-skill/skills/seo-audit/SKILL.md` | PLANNED | M25 scope "the SEO lint on built HTML (title, meta description, canonical, robots, sitemap)" |  |
| 162 | `signup-flow-cro` | `marketing-skill/skills/signup-flow-cro/SKILL.md` | EXISTS | emberdoor-dev/skills/ux-review |  |
| 163 | `site-architecture` | `marketing-skill/skills/site-architecture/SKILL.md` | GAP | REQ-K410B-017 | orphan pages, link depth |
| 164 | `social-content` | `marketing-skill/skills/social-content/SKILL.md` | DECLINE | writing the copy is a native model capability, treated as row 138; M26 scope plans the calendar checks and per-channel limits from config |  |
| 165 | `social-media-analyzer` | `marketing-skill/skills/social-media-analyzer/SKILL.md` | GAP | REQ-K410B-015 | engagement computed from exports |
| 166 | `social-media-manager` | `marketing-skill/skills/social-media-manager/SKILL.md` | PLANNED | M26 scope checks on content-calendar.csv (date, channel, owner, status, asset link; disclosure flag) |  |
| 167 | `source-audit` | `marketing-skill/skills/source-audit/SKILL.md` | GAP | REQ-K410B-018 | evidence-verifier checks one claim at a time and is not for whole documents; the draft-wide batch mode is part of REQ-018 |
| 168 | `webinar-marketing` | `marketing-skill/skills/webinar-marketing/SKILL.md` | GAP | REQ-K410B-015 | event funnel stages |
| 169 | `x-twitter-growth` | `marketing-skill/skills/x-twitter-growth/SKILL.md` | EXISTS | emberdoor-growth/skills/build-audience | channel matching and signal metric |
| 170 | `youtube-full` | `marketing-skill/skills/youtube-full/SKILL.md` | DECLINE | needs third-party download tools outside the zero-dependency rule, and the platform terms were not reviewed; any platform read belongs in the M70 connector catalogue |  |
| 171 | `video-content-strategist` | `marketing-skill/video-content-strategist/skills/video-content-strategist/SKILL.md` | DECLINE | video production is out of mission | captions on published video are covered by emberdoor-dev/skills/audit-accessibility |
| 172 | `landing` | `marketing/landing/skills/landing/SKILL.md` | DECLINE | generates a stack-specific animated page; positioning and front-end engineering exist elsewhere |  |
| 173 | `linkedin-analytics` | `marketing/linkedin/skills/linkedin-analytics/SKILL.md` | GAP | REQ-K410B-015 | post performance from exports |
| 174 | `linkedin-content` | `marketing/linkedin/skills/linkedin-content/SKILL.md` | DECLINE | writing the copy is a native model capability, treated as row 138; M26 plans the calendar checks |  |
| 175 | `linkedin-engagement` | `marketing/linkedin/skills/linkedin-engagement/SKILL.md` | DECLINE | relies on an observed, unpublished platform limit for outreach volume; outreach is governed by consent (M25) and Tier 2 (M17) |  |
| 176 | `linkedin-profile` | `marketing/linkedin/skills/linkedin-profile/SKILL.md` | EXISTS | emberdoor-growth/skills/audit-personal-brand |  |
| 177 | `linkedin-skills` | `marketing/linkedin/skills/linkedin-skills/SKILL.md` | GAP | REQ-K410B-001 | router skill |
| 178 | `linkedin-strategy` | `marketing/linkedin/skills/linkedin-strategy/SKILL.md` | EXISTS | emberdoor-growth/skills/build-audience |  |
| 179 | `agile-product-owner` | `product-team/agile-product-owner/skills/agile-product-owner/SKILL.md` | EXISTS | emberdoor-pmo/skills/write-requirements; skills/groom-backlog |  |
| 180 | `apple-hig-expert` | `product-team/apple-hig-expert/skills/apple-hig-expert/SKILL.md` | DECLINE | vendor design guidance changes per OS release; its falsifiable parts (contrast, target size) are in audit-accessibility and ux-review |  |
| 181 | `code-to-prd` | `product-team/code-to-prd/skills/code-to-prd/SKILL.md` | GAP | REQ-K410B-023 | as-built inventory from code |
| 182 | `design-qa` | `product-team/design-qa/skills/design-qa/SKILL.md` | EXISTS | emberdoor-dev/skills/ux-review; skills/audit-accessibility; skills/design-tokens | byte-identical copy of row 185 |
| 183 | `research-summarizer` | `product-team/research-summarizer/skills/research-summarizer/SKILL.md` | EXISTS | emberdoor-research/agents/domain-researcher.md; agents/evidence-verifier.md |  |
| 184 | `competitive-teardown` | `product-team/skills/competitive-teardown/SKILL.md` | GAP | REQ-K410B-021 | teardown needs dated evidence rows |
| 185 | `design-qa` | `product-team/skills/design-qa/SKILL.md` | EXISTS | emberdoor-dev/skills/ux-review; skills/audit-accessibility; skills/design-tokens |  |
| 186 | `experiment-designer` | `product-team/skills/experiment-designer/SKILL.md` | GAP | REQ-K410B-014 | experiment design and readout |
| 187 | `landing-page-generator` | `product-team/skills/landing-page-generator/SKILL.md` | DECLINE | stack scaffold for one framework; stack checks for React and Next.js are PLANNED in M45 |  |
| 188 | `product-analytics` | `product-team/skills/product-analytics/SKILL.md` | GAP | REQ-K410B-006 | KPI definitions |
| 189 | `product-discovery` | `product-team/skills/product-discovery/SKILL.md` | EXISTS | emberdoor-business/skills/grade-evidence; emberdoor-research/skills/research-domain | assumptions graded A to E |
| 190 | `product-manager-toolkit` | `product-team/skills/product-manager-toolkit/SKILL.md` | EXISTS | emberdoor-pmo/skills/groom-backlog; skills/write-requirements | value density ordering, PRD as requirement.v1 |
| 191 | `product-skills` | `product-team/skills/product-skills/SKILL.md` | GAP | REQ-K410B-001 | router skill |
| 192 | `product-strategist` | `product-team/skills/product-strategist/SKILL.md` | GAP | REQ-K410B-007 | cascaded OKRs |
| 193 | `roadmap-communicator` | `product-team/skills/roadmap-communicator/SKILL.md` | EXISTS | emberdoor-oss/agents/release-communicator.md; emberdoor-pmo/skills/status-report |  |
| 194 | `saas-scaffolder` | `product-team/skills/saas-scaffolder/SKILL.md` | DECLINE | stack scaffold with named vendors; out of this slice's mission |  |
| 195 | `spec-to-repo` | `product-team/skills/spec-to-repo/SKILL.md` | EXISTS | emberdoor-core/workflows/feature-delivery.js; emberdoor-oss/skills/bootstrap-oss | spec to waves; new repository bootstrap |
| 196 | `ui-design-system` | `product-team/skills/ui-design-system/SKILL.md` | EXISTS | emberdoor-dev/skills/design-tokens |  |
| 197 | `ux-researcher-designer` | `product-team/skills/ux-researcher-designer/SKILL.md` | GAP | REQ-K410B-022 | research plan and synthesis |
| 198 | `andreessen` | `productivity/andreessen/skills/andreessen/SKILL.md` | DECLINE | persona verdict; counter-argument-first review is REQ-K410B-004 |  |
| 199 | `capture` | `productivity/capture/skills/capture/SKILL.md` | DECLINE | personal productivity; out of mission |  |
| 200 | `deep-work` | `productivity/deep-work/skills/deep-work/SKILL.md` | DECLINE | personal productivity; out of mission |  |
| 201 | `inbox-setup` | `productivity/email/skills/inbox-setup/SKILL.md` | DECLINE | reads a personal mailbox; personal productivity is out of mission |  |
| 202 | `inbox-triage` | `productivity/email/skills/inbox-triage/SKILL.md` | DECLINE | reads a personal mailbox; personal productivity is out of mission | sends would be Tier 2 under M17 anyway |
| 203 | `fable-goal` | `productivity/fable-goal/skills/fable-goal/SKILL.md` | DECLINE | writes a prompt for another tool's goal mode; out of mission |  |
| 204 | `session-handoff` | `productivity/handoff/skills/session-handoff/SKILL.md` | EXISTS | emberdoor-core/skills/handoff |  |
| 205 | `meetings` | `productivity/meetings/skills/meetings/SKILL.md` | DECLINE | personal meeting economics; team ceremonies exist in scrum-facilitator |  |
| 206 | `monetize` | `productivity/monetize/SKILL.md` | DECLINE | personal income advice; out of mission |  |
| 207 | `reflect` | `productivity/reflect/skills/reflect/SKILL.md` | EXISTS | emberdoor-pmo/agents/delivery-reporter.md | progress against plan.v1 |
| 208 | `roast` | `productivity/roast/skills/roast/SKILL.md` | DECLINE | persona panel verdict; the evidence-backed version is REQ-K410B-004 |  |
| 209 | `swedish-mentor` | `productivity/swedish-mentor/SKILL.md` | DECLINE | language learning; out of mission |  |
| 210 | `weekly-review` | `productivity/weekly-review/skills/weekly-review/SKILL.md` | DECLINE | personal weekly review; the business weekly review is emberdoor-business/skills/review-decisions |  |
| 211 | `atlassian-admin` | `project-management/skills/atlassian-admin/SKILL.md` | GAP | REQ-K410B-027 | permission audit is an access review |
| 212 | `atlassian-templates` | `project-management/skills/atlassian-templates/SKILL.md` | EXISTS | emberdoor-pmo/skills/jira-setup | Confluence blueprints not covered; low value |
| 213 | `confluence-expert` | `project-management/skills/confluence-expert/SKILL.md` | EXISTS | emberdoor-research/agents/docs-architect.md | information architecture and ownership on any toolchain |
| 214 | `jira-expert` | `project-management/skills/jira-expert/SKILL.md` | EXISTS | emberdoor-pmo/skills/jira-setup; agents/tracker-operator.md | JQL, workflows, fields |
| 215 | `meeting-analyzer` | `project-management/skills/meeting-analyzer/SKILL.md` | DECLINE | measures individual participants' behaviour from transcripts; Emberdoor refuses per-person metrics (groom-backlog, "Evaluating individuals") | other participants did not consent |
| 216 | `pm-skills` | `project-management/skills/pm-skills/SKILL.md` | GAP | REQ-K410B-001 | router skill |
| 217 | `scrum-master` | `project-management/skills/scrum-master/SKILL.md` | EXISTS | emberdoor-pmo/agents/flow-analyst.md; skills/run-retrospective; agents/scrum-facilitator.md | Monte Carlo from throughput |
| 218 | `senior-pm` | `project-management/skills/senior-pm/SKILL.md` | EXISTS | emberdoor-pmo/agents/roadmap-planner.md; skills/status-report; agents/risk-manager.md |  |
| 219 | `team-communications` | `project-management/skills/team-communications/SKILL.md` | EXISTS | emberdoor-pmo/skills/status-report; emberdoor-quality/skills/postmortem |  |
| 220 | `access-lifecycle` | `ra-qm-team/access-lifecycle/skills/access-lifecycle/SKILL.md` | GAP | REQ-K410B-027 | byte-identical copy of row 228 |
| 221 | `cmmc-readiness` | `ra-qm-team/cmmc-readiness/skills/cmmc-readiness/SKILL.md` | GAP | REQ-K410B-028 | byte-identical copy of row 231 |
| 222 | `eu-ai-act-specialist` | `ra-qm-team/compliance-team-eu-ai-act/skills/eu-ai-act-specialist/SKILL.md` | EXISTS | emberdoor-legal/packs/eu.json eu-aiact-*; agents/ai-governance-analyst.md | byte-identical copy of row 234 |
| 223 | `iso42001-specialist` | `ra-qm-team/compliance-team-iso42001/skills/iso42001-specialist/SKILL.md` | PLANNED | M60 outcome (ISO/IEC 42001, 23894, 22989 packs) | byte-identical copy of row 239 |
| 224 | `cra-readiness` | `ra-qm-team/cra-readiness/skills/cra-readiness/SKILL.md` | GAP | REQ-K410B-025 | byte-identical copy of row 232 |
| 225 | `dora-readiness` | `ra-qm-team/dora-readiness/skills/dora-readiness/SKILL.md` | GAP | REQ-K410B-025 | byte-identical copy of row 233 |
| 226 | `medical-device-software` | `ra-qm-team/medical-device-software/skills/medical-device-software/SKILL.md` | DECLINE | ROADMAP §9 sector-specific row (medical-device software) | byte-identical copy of row 241 |
| 227 | `nis2-readiness` | `ra-qm-team/nis2-readiness/skills/nis2-readiness/SKILL.md` | PLANNED | M39 scope check A6 "NIS2 Art. 23(4)" clock; M62 re-read of NIS2 Art. 21 and 23 | byte-identical copy of row 242 |
| 228 | `access-lifecycle` | `ra-qm-team/skills/access-lifecycle/SKILL.md` | GAP | REQ-K410B-027 | review campaigns and orphan accounts beyond M75 F21 |
| 229 | `agent-decision-receipts` | `ra-qm-team/skills/agent-decision-receipts/SKILL.md` | GAP | REQ-K410B-026 | tamper evidence for the action ledger |
| 230 | `capa-officer` | `ra-qm-team/skills/capa-officer/SKILL.md` | PLANNED | M72 I9 (nonconformity with root cause and effectiveness-check date) |  |
| 231 | `cmmc-readiness` | `ra-qm-team/skills/cmmc-readiness/SKILL.md` | GAP | REQ-K410B-028 | scheme not in the M71 seed |
| 232 | `cra-readiness` | `ra-qm-team/skills/cra-readiness/SKILL.md` | GAP | REQ-K410B-025 | CRA Art. 14 clock not in M39's three regimes |
| 233 | `dora-readiness` | `ra-qm-team/skills/dora-readiness/SKILL.md` | GAP | REQ-K410B-025 | DORA incident clock not in M39; register fields are M29 |
| 234 | `eu-ai-act-specialist` | `ra-qm-team/skills/eu-ai-act-specialist/SKILL.md` | EXISTS | emberdoor-legal/packs/eu.json eu-aiact-*; agents/ai-governance-analyst.md | risk-class ruling deliberately left to a human |
| 235 | `fda-consultant-specialist` | `ra-qm-team/skills/fda-consultant-specialist/SKILL.md` | DECLINE | ROADMAP §9 sector-specific row | visibility via REQ-K410B-028 |
| 236 | `gdpr-dsgvo-expert` | `ra-qm-team/skills/gdpr-dsgvo-expert/SKILL.md` | EXISTS | emberdoor-legal/skills/privacy-review; agents/privacy-engineer.md | subject-request clock added by REQ-K410B-025 |
| 237 | `information-security-manager-iso27001` | `ra-qm-team/skills/information-security-manager-iso27001/SKILL.md` | PLANNED | M56 scope "27001:2022 with Amd 1:2024" and the missing Annex A controls |  |
| 238 | `isms-audit-expert` | `ra-qm-team/skills/isms-audit-expert/SKILL.md` | PLANNED | M72 I7, M80 SoA |  |
| 239 | `iso42001-specialist` | `ra-qm-team/skills/iso42001-specialist/SKILL.md` | PLANNED | M60 outcome (ISO/IEC 42001, 23894, 22989 packs) |  |
| 240 | `mdr-745-specialist` | `ra-qm-team/skills/mdr-745-specialist/SKILL.md` | DECLINE | ROADMAP §9 sector-specific row | visibility via REQ-K410B-028 |
| 241 | `medical-device-software` | `ra-qm-team/skills/medical-device-software/SKILL.md` | DECLINE | ROADMAP §9 sector-specific row (medical-device software) | visibility via REQ-K410B-028 |
| 242 | `nis2-readiness` | `ra-qm-team/skills/nis2-readiness/SKILL.md` | PLANNED | M39 scope check A6 "NIS2 Art. 23(4)" clock; M62 re-read of NIS2 Art. 21 and 23 |  |
| 243 | `qms-audit-expert` | `ra-qm-team/skills/qms-audit-expert/SKILL.md` | DECLINE | ROADMAP §9 sector-specific row (medical-device quality systems) | internal audit mechanics for any mss are PLANNED in M72 I7 |
| 244 | `quality-documentation-manager` | `ra-qm-team/skills/quality-documentation-manager/SKILL.md` | PLANNED | M72 I5 (documented information and its control) | e-signature regulation part falls under the §9 sector row |
| 245 | `quality-manager-qmr` | `ra-qm-team/skills/quality-manager-qmr/SKILL.md` | PLANNED | M72 I8 (management review), M58 |  |
| 246 | `quality-manager-qms-iso13485` | `ra-qm-team/skills/quality-manager-qms-iso13485/SKILL.md` | DECLINE | ROADMAP §9 sector-specific row |  |
| 247 | `ra-qm-skills` | `ra-qm-team/skills/ra-qm-skills/SKILL.md` | GAP | REQ-K410B-001 | router skill |
| 248 | `regulatory-affairs-head` | `ra-qm-team/skills/regulatory-affairs-head/SKILL.md` | DECLINE | ROADMAP §9 sector-specific row |  |
| 249 | `risk-management-specialist` | `ra-qm-team/skills/risk-management-specialist/SKILL.md` | DECLINE | ROADMAP §9 sector-specific row (device risk management); generic risk register EXISTS in emberdoor-pmo/agents/risk-manager.md |  |
| 250 | `soc2-compliance` | `ra-qm-team/skills/soc2-compliance/SKILL.md` | PLANNED | M57 scope "SOC 2 TSC"; M80 exit "the six artefacts are generated" |  |
| 251 | `clinical-research` | `research-ops/skills/clinical-research/SKILL.md` | DECLINE | clinical study design; out of mission |  |
| 252 | `interview-mapper` | `research-ops/skills/interview-mapper/SKILL.md` | GAP | REQ-K410B-022 | verbatim-grounded coding |
| 253 | `market-research` | `research-ops/skills/market-research/SKILL.md` | DECLINE | deliberately not produced: emberdoor-economics/skills/business-plan will not produce a market size it was not given; inputs are graded by grade-evidence |  |
| 254 | `product-research` | `research-ops/skills/product-research/SKILL.md` | GAP | REQ-K410B-022 | method and participant count |
| 255 | `research-finance` | `research-ops/skills/research-finance/SKILL.md` | EXISTS | emberdoor-economics/agents/funding-analyst.md; skills/budget-tracking | capitalise vs expense is an accounting-policy pointer (M18) |
| 256 | `research-ops-skills` | `research-ops/skills/research-ops-skills/SKILL.md` | GAP | REQ-K410B-001 | router skill |
| 257 | `deepread` | `research/deepread/SKILL.md` | DECLINE | personal learning; out of mission |  |
| 258 | `dossier` | `research/dossier/skills/dossier/SKILL.md` | DECLINE | profiles named private individuals, including personal vetting; company-claim checks exist in evidence-verifier |  |
| 259 | `grants` | `research/grants/skills/grants/SKILL.md` | EXISTS | emberdoor-economics/agents/funding-analyst.md; emberdoor-growth/skills/prepare-fundraise | programme facts verified live, never from memory |
| 260 | `litreview` | `research/litreview/skills/litreview/SKILL.md` | GAP | REQ-K410B-031 | systematic review protocol |
| 261 | `meta-research` | `research/meta-research/skills/meta-research/SKILL.md` | EXISTS | emberdoor-research/skills/research-domain; agents/evidence-verifier.md | several angles, source tiers, contradiction rules |
| 262 | `notebooklm` | `research/notebooklm/skills/notebooklm/SKILL.md` | DECLINE | drives a third-party web UI through browser automation behind a login; out of mission |  |
| 263 | `patent` | `research/patent/skills/patent/SKILL.md` | DECLINE | freedom-to-operate is legal interpretation; licence-analyst excludes infringement opinions |  |
| 264 | `pulse` | `research/pulse/skills/pulse/SKILL.md` | DECLINE | public-post sentiment is opinion-grade evidence (D on the grade-evidence scale); claims route through grade-evidence instead |  |
| 265 | `research` | `research/research/skills/research/SKILL.md` | GAP | REQ-K410B-001 | router skill |
| 266 | `syllabus` | `research/syllabus/skills/syllabus/SKILL.md` | DECLINE | education support; out of mission |  |
| 267 | `video-animatic` | `video/skills/video-animatic/SKILL.md` | DECLINE | media production toolchain; out of mission |  |
| 268 | `video-beat-board` | `video/skills/video-beat-board/SKILL.md` | DECLINE | media production; out of mission |  |
| 269 | `video-conform` | `video/skills/video-conform/SKILL.md` | DECLINE | media production; out of mission | captions covered by audit-accessibility for published pages |
| 270 | `video-director` | `video/skills/video-director/SKILL.md` | DECLINE | media production; out of mission |  |
