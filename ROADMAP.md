# Foundry roadmap

Foundry is at **`0.3.4`**, released on 2026-12-18. This document says what has to be
**true** before each version number moves, and in what order the work is done. It does not say
when. Every criterion below is measured or observed, and none of them is scheduled.

Revision 2, 2026-11-29. Revision 1 ("Roadmap to 1.0.0", 2026-09-03) is mapped criterion by
criterion in [§11 Revision log](#11-revision-log), so nothing it promised is lost or quietly
reinterpreted. Revisions 2a and 2b, the same day, and revisions 2c and 2c-a (2026-12-05, standards
in practice and the maintainer's answers to it) are additive. Revision 2d (2026-12-05) re-sequences
the work behind a market-validation track. Revision 2e (2026-12-08) makes the requirements of
three analysed catalogues, two benchmarks and an external review Foundry's own, and removes the
dependency on `superpowers`. Revision 2g (2026-12-08) turns the six consulting-firm analyses into
the firm layer and the department milestones M110 to M134. Revision 2f (2026-12-08) records the decisions the maintainer took on
what 2e had left open. On 2026-12-17, revision 2j adds the adoption of an existing repository (M137, M138),
revision 2k adapting a project to a platform update (M139) and revision 2l what the second comparison with
other projects found (M140), and revision 2n visual design and engineering craft (M145 to M151). Each is listed in §11.

**Revision 2d, 2026-12-05: validation first, then breadth.** The maintainer's decisions D22–D25
(§7.2) set the headline (**"rules applied, not suggested"**), put three plugins on the first
screen (both superseded by D30, revision 2f), and add **Track V, market validation** (§5.13, milestones M82–M91), which now **gates**
Phases 2–5, the standards milestones (except M73) and multi-harness breadth. The order is: Phase 1
close-out → Track V → Phases 2–5 (**that order is superseded by D39, revision 2f: the phases no
longer wait for Track V**). Nothing was deleted or renumbered; what D24 overrides is kept and
marked superseded (§7.2).

**Revision 2e, 2026-12-08: own the disciplines, prove the work, show the limits.** The
maintainer's decisions D26–D29 (§7.2) remove `superpowers` totally and make every one of its
capabilities Foundry's own (D28); start the P0 parity work **now, alongside Track V**, while
catalogue breadth still waits for the Track V gate (D26, superseding D24 in part; that breadth
clause is itself superseded by D39, revision 2f); approve a paid
outcome-eval pilot (D27); and make Foundry configurable for teams in three layers (D29). The 295
requirements raised that day are deduplicated into 63 clusters in
[`docs/requirements/parity-register.md`](docs/requirements/parity-register.md). They extend
existing milestones or land in §5.14 (M92–M108; M107 and M108 are the project-graph plugin the
maintainer asked for the same day); 18 are declined in §9
with a reason. §7.4 is a **weakness register**: this file does not claim that Foundry has no weak
points. Nothing was deleted or renumbered, and no tick state changed.

**Revision 2f, 2026-12-08: decided, not provisional.** The maintainer's decisions D30–D37 (§7.2)
set Foundry's identity: the **mission** leads (a framework that reproduces the departments of a
large IT consulting company and makes them work together on personal projects), "rules applied,
not suggested" is the **proof**, and the home shows every department (D30, superseding D22 and
D23). M96–M99, M101–M103 and M107 start now, beside the P0 set (D31). All 29 graphify
capabilities the analysis had declined are requirements, with every send off the machine explicit
and consented (D32, M109). No asset may invoke or require superpowers (D33). Local configuration
wins except for keys the team locks (D34). The paid pilot waits for M82 and six security
preconditions (D35). The support policy and the process rules are recorded (D36, D37): **nothing
provisional is published**, and every defect is a tracked issue (§7.5).

The same day the maintainer widened the build: Foundry reproduces the services and departments
of the major business and IT consulting firms, through hooks, agents, skills and contracts (D38);
**research and construction of all departments start now**, so Phases 2–5 no longer wait for the
Track V gate (D39, superseding the breadth clause of D24 and D26); each service line gets a
complete department with its own role agents, skills, hooks and contracts (D40, superseding
`fact-0019`); every service line is a priority (D41); and two limits stay binding: no firm is
named in public text, and regulated work states its limits and never asserts compliance or a
professional opinion from the absence of evidence (D42). Track V still gates the launch (M91) and
every claim about outcomes. The start-now table of §5.14.1 is the one place that says what is
current work.

**Since revision 2e** (each checked by command on 2026-12-08, Input ledger): release `0.2.10` is
tagged on `main`; pull requests #165 (support policy) and #168 (roadmap sync hardening) are
merged. Work exists on branches that are **not merged**: M82 with issue #166 fixed
(`work/m82-land`), bug fixes (`work/fix-bugs`) and M95's version preflight
(`work/m95-preflight`). **No box is ticked for unmerged work**: a box is ticked when its branch is
on `main`.

**Revision 2g, 2026-12-08: the firm layer and the departments.** The six analyses of the services
and departments of the major consulting firms are merged (`docs/research/consulting/`, 276
requirements, `REQ-CONS-…`). They are deduplicated into 52 clusters in
[`docs/requirements/consulting-register.md`](docs/requirements/consulting-register.md): 269 land
in a milestone, 7 are declined with the verdict their own analysis gave them. M110, reserved by
revision 2f, is filled, and **M111 to M134** are added (§5.15): first the firm layer every
department needs (the mandate record, the directory of departments with a stated reason per role (the usage signal was withdrawn by D52),
the cross-department protocol and review chains, the human-decision queue, the professional
boundary, evidence-bound work, one obligations calendar, closure), then one milestone per
department or group, then the industries, healthcare and robotics first. Each department
milestone extends the Phase 2 to 5 milestone that already covers part of it and ends with a
boundary line: what it must never claim (D42). The same day the maintainer answered three of the
questions it raised (revision 2g-a): **industries are packs, with two departments beside them**
(D43, which narrows D40 for industries); **eight new plugins are approved** and `foundry-embedded`
is not created now (D44); and **ADR-0005, security levels, is accepted** with its twelve answers,
so M97 no longer waits on it (D45). What is still open is in §7.2.

**Revision 2j, 2026-12-17: adopting an existing repository.** The maintainer asked that Foundry
format the documentation a repository already has and read its whole context (D100), code,
environment files and, where useful, git history included (D101), and that the public documentation
be kept up to date (D102). M137 is the first slice and M138 the rest (§5.17); the 25 requirements are
in [`docs/requirements/repository-adoption.md`](docs/requirements/repository-adoption.md). When they
start, and how the maintainer's words are read, are questions Q155 to Q163.

**Revision 2k, 2026-12-17: adapting to a platform update.** The maintainer asked that every operation done
here that matters in any project become part of the plugin (D103). Bringing Foundry from Claude Code 2.1.332
to 2.1.352 was such an operation, and it was done by hand. M139 (§5.18) makes it a capability that any
project can use and that Foundry uses on itself. It also records four proposals that came out of that work,
each scoped and none decided (Q167), and one constraint on publishing to claude.ai (Q168).

**Revision 2l, 2026-12-17: the second comparison.** The maintainer asked whether the roadmap held
everything the first comparison found, and for a new search. Every numbered requirement has a home:
580 of 600 in a milestone or a Track E box, 20 in §9. Three things were missing: projects the first
comparison had not read, the 436 declined items that still have no id (M135), and five homes the
register had not updated. The second comparison adds **14 requirements** (`REQ-CMP-001` to `-014`,
[`2026-12-17-refresh.md`](docs/research/parity/2026-12-17-refresh.md)): 10 in seven existing
milestones, 4 in **M140** (§5.19). What is open is in Q170 to Q177.

**Revision 2n, 2026-12-17: visual design and engineering craft.** The maintainer named palettes for logos
and alerts, colour coding, glassmorphism, mobile first, reusable code and advanced patterns (D120), and
asked that the existing assets be strengthened (D121). Seven milestones, M145 to M151, hold them (§5.20),
all inside `foundry-dev`; the 81 requirements are in
[`docs/requirements/design-and-craft.md`](docs/requirements/design-and-craft.md). What the planner assumed
is in questions Q180 to Q185.

**Status by exit-criteria checkboxes** (recounted on 2026-12-08 by command over every `- [x]` and
`- [ ]` in each §5 section, milestone boxes and gate boxes together; the rule is: a line that
starts, after optional spaces, with `- [x]` or `- [ ]`, counted under the `### 5.n` heading it
follows; recount with the same rule at each release). No tick state changed in revision 2f.

| Stage | Boxes ticked | Share | Note |
|---|---|---|---|
| Released (`0.2.0`, `0.2.1`, §5.0) | 5 of 5 | 100% | |
| Phase 1 · Foundation | 66 of 111 | 59% | `0.2.4`–`0.2.10` and `0.3.0` were released on `main` (see `CHANGELOG.md` for what each carried); an unticked box is not met |
| **Track V · Market validation** (§5.13) | 8 of 93 | 9% | current work. Since D39 it gates the launch (M91) and every claim about outcomes, not the phases. Two ticked boxes are M87's; the other six are M82's, ticked when M82 merged. 54 boxes at revision 2d; 27 added by 2e; 8 more in 2f: seven pilot-readiness boxes on M84 (D35), and M90 has 7 boxes where it had 6 (three superseded by D30 and kept as text, four written for D30) |
| **Revision 2e milestones** (§5.14, M92–M110) | 21 of 190 | 11% | M92–M104, M106, M107 and M110 are current work (D26, D31, D39; the start-now table, §5.14.1); M108 follows M107's token measurement; M105 (pilot harness) does not start (D54); M109 starts with M107 and M108 (D92); 140 boxes at revision 2e; 2 added to M95 (D34) and 18 on M109 (D32) in 2f Revision 2g filled M110 with 8 boxes. |
| **Revision 2g milestones** (§5.15, M111–M134) | 0 of 138 | 0% | the firm layer (M111–M114) and the departments (M115–M134), all current work (D38, D39); every department depends on the firm layer, and the firm layer on M82, M93, M94, M95, M101 and M103 |
| **Revision 2i milestones** (§5.16, M135–M136) | 0 of 10 | 0% | added by revision 2i (D84, D81); when they start is Q152 |
| **Revision 2j milestones** (§5.17, M137–M138) | 0 of 26 | 0% | added by revision 2j (D100 to D102); when they start is Q155 |
| **Revision 2k milestone** (§5.18, M139) | 0 of 10 | 0% | added by revision 2k (D103); when it starts is Q164 |
| **Revision 2l milestone** (§5.19, M140) | 0 of 5 | 0% | added by revision 2l; when it starts is Q170 |
| **Revision 2n milestones** (§5.20, M145–M151) | 0 of 49 | 0% | added by revision 2n (D120, D121); part of M145, M147 and M151 is built on a branch; when the rest starts is Q180 |
| Phase 2 · Business departments | 0 of 78 | 0% | current work since D39 (revision 2f); until then it waited on the Track V gate (D24) |
| Phase 3 · Security and infrastructure | 0 of 38 | 0% | current work since D39 (revision 2f) |
| Phase 4 · Stacks and mobile | 0 of 29 | 0% | current work since D39 (revision 2f) |
| Phase 5 · Standards | 0 of 61 | 0% | current work since D39 (revision 2f); M73 is in Phase 1 |
| Phase 6 · Stabilisation | 0 of 5 | 0% | |
| Track E · Real-world evidence | 1 of 9 | 11% | E3 met |
| `1.0.0` | 0 of 6 | 0% | |
| **All of §5** | 101 of 863 | 12% | 74 of 374 at revision 2d; 74 of 558 at revision 2e; 81 of 586 once the M95 version-preflight box and M82's six boxes were ticked, recounted on 2026-12-08 81 of 730 after revision 2g added 144 boxes (8 on M110, 136 in §5.15). 81 of 762 after revision 2i: 24 boxes added to 18 milestones, 10 in §5.16, and 2 removed (M112, M132; D55). 87 of 798 after revision 2j added 26 boxes in §5.17 and revision 2k 10 in §5.18. 87 of 863 after revision 2l added 11 boxes to seven milestones and 5 in §5.19. |


---

## 1. Mission

**Mission (decision D30, 2026-12-08, the maintainer's words translated).** Foundry was born as a
framework that reproduces all the departments of a large IT consulting company (the technical,
the economic, the social and the others) and makes them communicate with one another, to develop
and strengthen personal projects. It is built on Claude and integrates ideas from other plugins.

**Vision.** *The framework that makes every project stronger.* This is the aim. It is not a
result: no page states that a project became stronger until the outcome eval (M84) has run, and
then only in the words of its verdict.

**How the mission is guaranteed: "rules applied, not suggested".** The rules Claude Code ignores
in CLAUDE.md, Foundry enforces with deterministic hooks, and no "done" passes without a test run
that passes. Until revision 2f this sentence was the headline (D22). It is now the **proof**: the
mechanism by which the departments' work can be trusted. It stays conditional on M82 and M83
(§5.13.1).

Foundry is the framework you plug into **any** project, on **Windows, Linux and macOS**. It has to
be genuinely usable: install in minutes, and get a first success the first time you use it. It
covers the whole of a project and of the company behind it:

- **programming** across the major stacks: Java, Angular, React/Next.js, React Native, Flutter,
  iOS, Android, Node, Python, Go and .NET;
- **servers**: VPS, Ubuntu Server, Windows Server and cloud;
- **security**, both offensive (full red team, Kali-class tooling, penetration testing, always
  behind a signed authorization) and defensive (hardening, blue team, DFIR);
- **every department**: accounting and tax, finance, marketing, social, sales and CRM, support, HR,
  procurement, operations, legal, product and strategy;
- **standards**: ISO and its peers;
- the **links between domains**, so that a change in one department reaches the others that must
  act on it.

Every agent can work the same way, combining **lateral thinking** with a **"cheetah" strike**:
**scan wide, strike narrow**. It runs a short, bounded divergent scan for the angle nobody asked
about, then a fast, focused execution that it verifies. Clear tasks skip the scan. The protocol
ships in every agent but is **opt-in per project and off by default** until an eval measures a gain
(decision D3, §7.2).

Breadth never buys exemption from Foundry's pillars:

- **evidence over claims**;
- **mechanisms over prompts**;
- **versioned contracts**;
- **zero runtime dependencies in the kernel**;
- **own the engineering disciplines, and enforce them with mechanisms** (revision 2e, decision
  D28, 2026-12-08). *Superseded text, kept:* "depend on `superpowers`, never reimplement it"
  (revisions 1 to 2d). `AUTHORING.md` rule 3 and §7 still state the old pillar until M92 ships.

A new domain enters Foundry as a deterministic check, then as a contract or a gate if it needs one,
and only last as an agent (the order inside a department; D40 decides that every service line
does get its role agents, §2.7). Memory facts `fact-0011` and `fact-0019` record the reason: in the
121-role fleet Foundry audited, the rules that held were the ones a file format or a check
enforced. A protocol change that needed 121 hand edits reached none of them.

**What Foundry says first, and what it builds first (D30, D31; revisions 2d to 2f).**

- **First screen (D30).** The mission leads. "Rules applied, not suggested" follows as the proof,
  with a link to its evidence. The home shows **all** departments (M90). Only mechanism claims are
  allowed until the outcome eval (M84) has run.
- **Order (D39, revision 2f): everything now.** Research and construction of **all** departments
  start now, in parallel with the P0 set: Phase 1's open boxes, Track V, Phases 2–5 and the
  milestones the start-now table of §5.14.1 marks `now`. Track V no longer gates the phases. It
  still gates the public launch (M91) and every claim about outcomes (§5.13).
- **A complete department per service line (D38, D40, D41).** Foundry reproduces the services and
  departments of the major business and IT consulting firms, through hooks, agents, skills and
  contracts. Each service line gets its own role agents, skills, hooks and contracts. All of them
  are a priority: technology and engineering; strategy and management; economics, finance and
  compliance; market and customers; industry verticals, robotics and healthcare included.
- **Two limits that bind every department (D42).** No firm is named in the README or on the site;
  research documents cite firms as sources. Regulated work states its limits, and never asserts
  compliance or a professional opinion from the absence of evidence (§2.7).

*Superseded, kept:*

- *Order (D24, 2026-12-05; D26 and D31, 2026-12-08): validation first, then breadth; Phases 2–5
  and M104–M106 start after the Track V gate.* **The breadth clause is superseded by D39.** What
  D26 and D31 start now still starts now.

- *Headline (D22): "rules applied, not suggested." Security is a proof point, not the headline.*
  **Superseded by D30** as the headline; the sentence and its conditions are kept as the proof.
- *Showcase (D23): `foundry-core`, `foundry-dev` and `foundry-quality` only, on the README and the
  home page. The other ten plugins move to an "Extensions" page; nothing is removed.*
  **Superseded by D30:** the home shows every department.

## How to read this roadmap

- **Milestone IDs are stable.** `M01`–`M151`, `E1`–`E9` and `V1`–`V12` are never renumbered or reused. A
  milestone that dies moves to [§9 Not now](#9-not-now) with its reason. It is not deleted.
- **Version numbers are targets, not identities.** Each milestone reached is a patch release, and
  so is every real, verified improvement that is not on this list. An unplanned fix therefore takes
  the next patch number and shifts the target versions after it. Cite a milestone by its ID. The
  version number tells you only the order the milestones are expected to ship in.
- **Phases end at a gate, not at a version.** Since 2026-12-08 a version number no longer marks a
  phase (§2.4). A phase is closed when **every** exit box of its gate is ticked, and it is cited by
  name ("Phase 1 · Foundation", "the Phase 1 gate"). A phase never closes because its work "feels
  finished".
- **Track E is a parallel track.** It holds the real-world evidence the maintainer cannot produce
  alone. It gates `1.0.0` and every promotion of a plugin from incubating to stable. It does **not**
  gate the domain phases. [§5.2](#52-why-external-evidence-is-a-parallel-track) explains why.
  **Superseded in part by D24 (revision 2d):** Track E still does not gate the phase minors by
  itself, but Phases 2–5 now start only after Track V passes.
- **Track V is a gating track (revision 2d).** It holds the market-validation tests V1–V12 and the
  milestones M82–M91 that make them runnable. Until D39 (revision 2f) its gate opened Phases 2–5, M71, M72, M74–M81 and
  multi-harness work beyond 1–2 pilot harnesses (D24, [§5.13](#513-track-v-market-validation-revision-2d-gates-phases-25-the-standards-work-and-multi-harness-breadth)).
- **From revision 2f, no phase waits for the Track V gate (D39).** The two bullets above say that
  Phases 2–5 start only after Track V passes; that is superseded. Track V still gates the launch
  (M91) and every claim about outcomes, and Track E still gates `1.0.0` and stable promotions.
  Technical dependencies are unchanged: a department milestone still needs the Phase 1 pieces it
  names under "Depends on".

- **§5.15 holds the milestones revision 2g added (M111–M134): the firm layer and the
  departments.** M110, the first firm-layer milestone, is in §5.14, where revision 2f reserved
  it. Each ends with a **Boundary** line. Requirement ids of the form `REQ-CONS-…` are indexed in
  `docs/requirements/consulting-register.md`.

- **§5.16 holds the milestones revision 2i added (M135–M136), §5.17 those of revision 2j (M137–M138),
  §5.18 the one of revision 2k (M139), §5.19 the one of revision 2l (M140) and §5.20 those of revision 2n
  (M145–M151).** Requirement ids of the form `REQ-ADOPT-…` are in `docs/requirements/repository-adoption.md`,
  those of the form `REQ-CMP-…` in `docs/research/parity/2026-12-17-refresh.md`, and those of the form
  `REQ-CRAFT-…` in `docs/requirements/design-and-craft.md`.

- **§5.14 holds the milestones revisions 2e and 2f added (M92–M110).** They are not a track and
  have no gate and no minor of their own. Their targets read "unassigned" with the decision that
  orders them. **The start-now table of §5.14.1 is the one place that says which of them are
  current work.** A box that begins "Added by revision 2e" was added on 2026-12-08, before its
  milestone started, and sits inside that milestone's exit criteria.
- **Nothing provisional is published (D37).** A sentence in this file is either decided, with its
  D-number, or an open question, with its Q-number, stated as a question. A planner's view on an
  open question is labelled as the planner's and is never the maintainer's answer.
  **Where this does not hold yet.** Three thresholds written by the planner before revision 2e
  still say "proposal" and have neither a D nor a Q: the 70% coverage threshold of §2.2, the
  lateral-protocol figures of §4.1 and the model-routing rules of §4.12, each waiting on a
  measurement named beside it. Q13, answered as proposed and Q14, answered as proposed (revision 2b) read "applied provisionally". They are
  listed here so that the rule above is not read as already met everywhere.
- **Requirement ids** (`REQ-SP-…`, `REQ-ECCX-…` and the other families) are defined in the
  research documents under `docs/research/` and indexed, one row each, in
  `docs/requirements/parity-register.md`. A milestone's "Carries" line names the clusters it
  owns.

- **Checkboxes.**
  - `[x]` means met, with the figure or the command output that met it.
  - `[ ]` means not met.
  - Where a box is partly met, the text says exactly which part is done.
- **Commands in exit criteria** are written to be run from the repository root. A command marked
  **(new)** names a script or flag that the milestone itself creates. It does not exist today.
- **Confidence labels.** Research claims keep the label they carry in their brief (`high`,
  `medium`, `low`, `[UNVERIFIED]`). This file never raises a label.
- **No rates, prices, thresholds or legal deadlines are stated as facts.** Where one matters, the
  principle is given together with the dated source that publishes the current value.

### Input ledger

This is what the plan was built from, and what was missing.

| Input | Source read | Status |
|---|---|---|
| Requirements | maintainer decisions relayed by the lead (2026-11-29); `CHANGELOG.md`; the previous `ROADMAP.md`; open issues #8–#13 | read. No `docs/requirements/` exists. |
| Capacity | `git log`: 39 commits, all by one author, on two days (28 on 2026-09-03, 11 on 2026-11-29); 3 releases | **missing as throughput**. One maintainer is assumed, working with an agent fleet. No hours or dates are derived from this. M01 creates the baseline measurement. |
| Risks | the five research briefs; the mission audit at `.foundry/blackboard/mission-coherence/docs-architect.json` | read. No `risk.v1` register exists, so §7 is a first assessment. |
| Architecture constraints | `AUTHORING.md`, `CLAUDE.md`, facts `fact-0003`, `fact-0011`, `fact-0015`, `fact-0019`. `docs/adr/` does **not exist**. | read. ADRs are created in M02. |
| Repository state | `node scripts/validate-assets.mjs` → `13 plugins · 81 agents · 84 skills · 13 hooks · 3 workflows · 12 schemas · 3 output styles`; `gh`: tags `v0.1.0`, `v0.2.0`, `v0.2.1`; 6 open issues, all opened by the maintainer; 0 stars, 0 forks | read on 2026-11-29 |
| Research | `research-01-stacks`, `research-02-infra-security`, `research-03-business`, `research-04-standards` (with `questions.md`), `research-05-lateral-protocol`, `ecc-vs-foundry-report` | read. All are desk research with **no practitioner access**, so every workflow claim is capped at `medium`. |

Inputs added by revision 2e (2026-12-08):

| Input | Source read | Status |
|---|---|---|
| Requirements | nine analyses under `docs/research/parity/` (superpowers, three on ECC, ECC's security scanner, two on `alirezarezvani/claude-skills`, competitors and communication, and graphify, merged last as `55b21d4`); `docs/research/benchmarks/2026-12-08-measurement-quality.md` and `2026-12-08-performance.md`; an external LLM review supplied by the maintainer (a digest outside the repository); the docs audit and the orchestration finding of the same day | read: §4 to §7 of each analysis, the requirements and defects of each benchmark. **`docs/requirements/` now exists**: `parity-register.md`, 295 rows, 63 clusters, counted by command |
| Capacity | unchanged: one maintainer with an agent fleet; no throughput baseline (M01) | **still missing as throughput**; no hours or dates are derived. D26 adds parallel work on the same capacity (R28) |
| Risks | the weakness sections (§6) of every analysis; both benchmarks; the external review | read; consolidated in §7.4. No `risk.v1` register exists yet, so R28–R39 are added to the first assessment |
| Architecture constraints | `AUTHORING.md` (rule 3 and §7 now contradict D28 until M92); `docs/adr/0001`–`0004`; ADR-0005 is an empty slot (M97); facts `fact-0004`, `fact-0025`, `fact-0026` as cited by the inputs and the coordinator | read. The facts were not re-read through `memory_search` from this worktree; their content is taken from the inputs |
| Repository state | `git log` on `roadmap/parity-2026-12-08`; `node scripts/validate-assets.mjs` (exit 0, 1 warning); `grep` counts of superpowers references; the checkbox recount above | read on 2026-12-08. **`gh` was not queried**: issues and GitHub milestones are as revision 2d recorded them |
| Code defects named by the docs audit | `plugins/foundry-core/hooks/prompt-context.mjs:23`, `lib/foundry.mjs:185` and `:208-233`, `foundry-business/hooks/action-ledger.mjs`, `.github/workflows/docs.yml` | **verified in code** by this revision (REQ-DOC-001 to -003) |

Corrections applied to the revision 2e inputs:

- The performance benchmark named a milestone "M92 · Runtime cost, measured and gated". In
  this revision M92 is the independence milestone; that content is in M100.
- The superpowers analysis counted 421 matching lines in 180 files before the other research was
  merged. On this branch the same `grep` counts 633 lines, because the research documents
  themselves name superpowers. The baseline M92 uses is the count under `plugins/` (211 lines).
- Two analyses asked for optional coexistence with superpowers (REQ-SP-005) and optional interop
  (REQ-MKT-015). D28 and D33 decline both.
- The business analysis's legal values (§6.3) are carried as items to verify. None is asserted.
- Third-party figures in the external review (competitor counts) are the reviewer's; the
  competitors analysis §11.2 verified five, found two different and did not retrieve one. This
  file quotes none of them.
- The measurement benchmark's precision figures come from 23 events labelled by one person. They
  are quoted with that caveat everywhere.
- The graphify brief said "sources are MIT". The analysis found MIT at the skill version installed
  (`0.8.25`) and Apache-2.0 at the latest package release (`0.9.128`), and did not look up the
  release where the licence changed. This file states only what that analysis recorded, and M107
  carries a clean-room rule and a `licence-analyst` review.
- The graphify analysis's F8 cites "hooks fail open by design (M89 limit 5)", the 2d wording this
  revision corrected. What it means for the graph is kept and restated: the blast-radius gate
  makes no decision on a missing or stale graph (M108, W-71).

Inputs added by revision 2f (2026-12-08):

| Input | Source read | Status |
|---|---|---|
| Decisions | the maintainer's decisions of 2026-12-08, relayed by the coordinator: identity, ordering, graphify, the superpowers name, configuration layers, the paid pilot, the support policy, the process rules | recorded as D30 to D37 (§7.2). Not read from a document: this file is where they are written down |
| Security preconditions of the pilot | `docs/reviews/2026-12-08-release-automation.md` §9.1, read with `git show work/sec-review:…` | read. The branch `work/sec-review` is **not merged**; the six points are copied into M84 as boxes |
| Support policy | `SECURITY.md`, `SUPPORT.md` on `main` | read: security fixes for the latest release only; first response to a security report within 7 days |
| Repository state | `git log` and tags on `origin/main`; `gh pr view`; `gh issue list --label bug`; `git rev-list` for the three work branches; `docs/validation/results.md`; `node scripts/github-roadmap-sync.mjs ROADMAP.md` | read on 2026-12-08: tag `v0.2.10` is on `main`; pull requests #165 and #168 are merged; `work/m82-land`, `work/fix-bugs` and `work/m95-preflight` are **not** merged (18, 9 and 4 commits ahead of `main`); 24 issues labelled `bug` are open, numbered between #156 and #182, #166 and #169 among them; every V1 to V4 row of the results file reads "not run" |
| Not found | ADR-0006, and the comparison page `project/foundry-and-superpowers` | neither is on `main` or on a pushed branch on 2026-12-08. This file says where each is expected and does not say that it exists |
| Consulting-department research (D38) | six local branches, `research/consulting-tech`, `-strategy`, `-finance`, `-market`, `-industries` and `-orgmodel`, each in its own worktree; their documents are to be under `docs/research/consulting/`, with `REQ-CONS-…` requirements | **in progress, not yet merged when revision 2f was written; merged since, and read by revision 2g (below).** On 2026-12-08 the six branches exist locally (`git branch -a`), are not on `origin`, and `docs/research/consulting/` is not on `main`. Nothing of their content was read or written here; §2.7 and M110 reserve where it lands |

Corrections applied to the revision 2f inputs:

- The coordinator's message counted 21 open bug issues; `gh issue list --label bug --state open`
  counts 24. This file points to the label and quotes the count with its command (§7.5).
- The 44 boxes revision 2e added to older milestones sat after each milestone's "Depends on"
  line, where `scripts/lib/roadmap-parse.mjs` does not read them: the progress table counted
  them and the generated issues did not show them. Revision 2f moved them inside the exit
  criteria. No box was added or removed by the move.
- M95 as written by revision 2e said that no layer could switch off the protection of the
  configuration files. The code does the opposite today (`enforcement: off` silences every gate,
  that one included) and D34 keeps it so. The sentence is removed.

Inputs added by revision 2g (2026-12-08):

| Input | Source read | Status |
|---|---|---|
| Requirements | six analyses under `docs/research/consulting/`: `operating-model.md` (47 requirements), `technology.md` (38), `strategy-management.md` (40), `finance-compliance.md` (46), `market-customers.md` (35), `industries.md` (70) | read: every requirement heading and requirement table (ids, titles, priorities, by script); the directory of departments and the table of mechanisms specified twice (`operating-model.md` §7); the open questions of each; the verdict and design totals each states in its header. **Not read in full:** the inventories of offerings, the sources sections and the body of each requirement's acceptance criteria (13,475 lines in all). The exit criteria of §5.15 are written at cluster level and cite the requirement ids that hold the detail |
| Capacity | unchanged: one maintainer with an agent fleet; no throughput baseline | **still missing as throughput.** Revision 2g adds 25 milestones and 144 boxes to the same capacity (R43, R46) |
| Repository state | `integ/consulting`, which holds revision 2f, M82 and the generated roadmap page; `node scripts/validate-assets.mjs`; the checkbox recount; `node scripts/github-roadmap-sync.mjs ROADMAP.md` as a dry run | read on 2026-12-08. No box was ticked by this revision |

Corrections applied to the revision 2g inputs:

- The operating-model analysis counts 34 plugin rows in its directory: 13 shipped, 12 planned and
  9 named by one analysis only. Revision 2g made none of them a plugin; D44 (revision 2g-a) approved
  eight and left `foundry-embedded` out.
- The industries analysis designs industries as **packs**, with two departments beside them. D40
  says "a complete department per service line". D43 (revision 2g-a) decided it: packs, with two
  departments, which narrows D40 for industries.
- Five firm-layer mechanisms are specified by more than one analysis with different fields (the
  work record, the department registry, the independent reviewer, the professional boundary, the
  stated reason per role; the usage signal was withdrawn by D52). The register clusters them; which text governs is Q141.
- The analyses were written while D24's gate still stood in the file they read, and several ask
  whether their work waits for Track V. D39 answered that: it does not.
- The industries analysis found two application dates for the machinery regulation on two
  official pages. Neither is asserted here (Q147, closed in part by D97 to D99).
- Firms are named in the analyses as sources. None is named in this file's milestone text, on the
  site or in the README (D42).

Inputs added by revision 2j (2026-12-17):

| Input | Source read | Status |
|---|---|---|
| Requirements | three statements of the maintainer, relayed by the coordinator with their wording | recorded as D100 to D102; the 25 requirements drawn from them are in `docs/requirements/repository-adoption.md` |
| Constraint | the coordinator's: no environment value in a model, an output or a file; git history redacted | in REQ-ADOPT-004 and -019; it is not the maintainer's statement (Q159) |
| What exists | `foundry-init`, `context-broker`, `docs-site`, `lib/parse/`, `lib/secrets.mjs`, `hooks.json` on `main`; `lib/stacks.mjs` and `data/stacks.json` on `wave1/m94`; the document consistency check at `5cb1a23`, merged into `release/0.3.2`; M10, M93, M94, M98, M104, M107, M108 in this file | read on 2026-12-17. Neither branch was on `main` |
| Capacity | unchanged: one maintainer with an agent fleet; no throughput baseline | **still missing as throughput**; no hours or dates are derived |



Inputs added by revision 2k (2026-12-17):

| Input | Source read | Status |
|---|---|---|
| Requirement | one statement of the maintainer, relayed by the coordinator and recorded in the project's working notes | recorded as D103 with its wording. The maintainer has not read this revision |
| The platform's changes | the Claude Code changelog, 1,868 entries from 2.1.333 to 2.1.352, and a report a model wrote from it | the entries were searched by topic and the matches read, not every entry. At least nine entries in the report were misread; each was corrected from the original line |
| Documentation | the Claude Code pages on hooks, sub-agents, skills, environment variables, model configuration, the plugin manifest, plugin evals, monitoring and mods; the model overview and deprecations pages | read on 2026-12-17. What was only read is marked so |
| Capacity | unchanged: one maintainer with an agent fleet; no throughput baseline | **still missing as throughput** |

Corrections applied to those inputs before planning:

- Agent and skill counts: research-05's "106 agents" is wrong. The validator counts **81 agents and
  84 skills**.
- Backup (research-02 G7): its own text overstates this gap. Restore-drill evidence hints already
  exist in `global-baseline.json`, `eu.json` and the `nfr-catalogue`. The real gaps are offline or
  immutable copies, recovery of Active Directory, and proof that backup alerts actually arrive.
- Confidence downgrades: claims **C10** (SEC 8-K), **C18** (USG) and **C24** (DSC v3) are treated as
  **`low`**. Each was read only in a search summary.
- `supply-chain-guardian.md`: the file names no BOD. Its rule "Presence in KEV overrides
  everything: patch it" (lines 108–110) reflects BOD 22-01-era practice. BOD 26-04 now uses
  risk-based factors, and it binds US federal civilian agencies only (research-02 C12, `high` for
  the factors).
- `eu.json`: its AI Act controls carry **no application dates**. What is stale is that they cite
  Regulation (EU) 2024/1689 without "as amended by Regulation (EU) 2026/1744", and that
  `eu-aiact-literacy` uses the pre-Omnibus Art. 4 wording ("ensure a sufficient level"). The
  amended text reads "take measures to support … does not require … to guarantee any specific
  level" (research-04 R-OMNI, `high`).

Inputs added by revision 2n (2026-12-17):

| Input | Source read | Status |
|---|---|---|
| Requirements | two statements of the maintainer, relayed by the coordinator with their wording | recorded as D120 and D121; the 81 requirements drawn from them are in `docs/requirements/design-and-craft.md` |
| What exists | ten assets of `foundry-dev`, their scripts run on fixtures; a search of `release/0.3.2` for each thing named; M94, M104, M107, M115, M128, M135, M136 and §9 in this file | read on 2026-12-17 |
| Standards and sources | WCAG 2.2, CSS Color 4, Filter Effects 2, Media Queries 5, CSS Color Adjustment 1, the publication behind the colour-vision matrices, and the others listed with their links in the requirements file | opened on 2026-12-17 |
| Capacity | unchanged: one maintainer with an agent fleet; no throughput baseline | **still missing as throughput**; no hours or dates are derived |


---

## 2. Principles that gate every milestone

### 2.1 What 1.0.0 means here

Under [SemVer 2.0.0](https://semver.org/), `1.0.0` is a promise of a stable public API. Foundry's
public API is larger than a function signature:

- **every published contract schema**. Today that is the twelve files in
  `plugins/foundry-core/schemas/`, and every contract this roadmap adds joins the list. Once
  `1.0.0` ships, a breaking change to any of them requires a new `vN+1`, never an edit
  (`AUTHORING.md` §4);
- the **pack formats** (`pack.v1` documented in `PACK-FORMAT.md`, and `pack.v2` from M12);
- the **agent, skill and plugin names** that other projects invoke;
- the **MCP tool names and their arguments**;
- the **`.foundry/` on-disk layout** and the `config.json` keys, including the
  `.foundry/install-state.json` added in M06;
- the **hook event registrations** and what each gate blocks;
- the **CLI subcommands and their exit codes**, including the check convention in §2.3.

Publishing `1.0.0` freezes all of it, **for stable plugins only** (§2.5). Plugins still incubating
are listed in the release notes as outside the promise.

Freezing too early costs every user who later has to migrate. Waiting costs only impatience. So
the criteria are about **evidence**, not effort.

### 2.2 Progress is real-task coverage, not asset count

Foundry shipped 78 agents and 80 skills at `0.1.0`. The tree now holds 81 agents and 84 skills,
and this roadmap adds eleven plugins. **None of those numbers is progress.** More assets is more
surface to freeze.

Progress is measured as **real-task coverage**:

1. **The catalogue.** Every domain keeps a task catalogue at
   `plugins/<plugin>/references/tasks.json` **(new)**. It lists the real, recurring tasks of that
   department, taken from the research workflows. Each task is marked **R** (rule-driven) or **H**
   (habit-driven) and carries its source.
2. **What counts as covered.** A task is *covered* when a deterministic check or a skill exists for
   it **and** a test exercises it on a fixture.
3. **The script.** `node scripts/task-coverage.mjs` **(new, M11)** prints `covered/total` for each
   plugin. It fails when a catalogue entry points at an asset that no longer exists.
4. **Uncovered tasks stay listed.** A task with no coverage stays in the catalogue with
   `"covered": false` and a reason. Deleting a task to raise the ratio is the failure this metric
   exists to catch.

The **checks-to-agents ratio** is tracked alongside it. A milestone that adds an agent without
adding at least one check its agent calls does not pass its gate (`fact-0019`; D40 supersedes
that fact, and whether this sentence still gates is Q133, §2.7).

### 2.3 Every domain ships deterministic checks before agents

The order is check, then contract or gate, then agent (`fact-0011`, `fact-0019`). D40 supersedes
`fact-0019` as a ban on role agents; the order inside a department stands (§2.7).

Every check:

- is a Node standard-library script: no `npm install`, no network unless the input is a dated
  snapshot the user supplied;
- runs unmodified on Windows, Linux and macOS. It normalises CRLF, tolerates a UTF-8 BOM and uses
  `node:path` for every path;
- exits with **three codes**:

  | Exit | Meaning |
  |---|---|
  | `0` | clean |
  | `1` | violations found |
  | `2` | **could not measure**: the input is missing, unparseable, an expression or a binary format |

  Code `2` is never folded into `0`. A check that cannot tell *clean* from *could not measure*
  reports the absence of input as success. That is the defect fixed in `foundry doctor` in 0.2.1,
  and the reason `foundry-business/scripts/fleet-lint.mjs` was built with three codes;
- writes its machine output as `check-result.v1` **(new contract, M11)** when asked for JSON;
- takes every rate, threshold, tolerance, deadline and version floor from a **dated data file**
  that carries `source`, `retrieved` and `expires`. A constant in code is a defect (research-03
  F9, research-01 failure mode 1);
- reports a heuristic result as `review` or `could-not-measure`, never as `pass`. That covers every
  `build.gradle(.kts)` and `next.config.*` row, and every check that infers "absent, therefore
  compliant" (`fact-0006`).

### 2.4 Versioning (maintainer decision, 2026-12-08)

**Supersedes the decision of 2026-11-29** ("patch per milestone, minor only when a phase is complete").
The maintainer replaced it on 2026-12-08, after the release merged as `0.2.11` and not yet tagged was
renumbered `0.3.0`. The old rule tied a minor to a phase, which made the version number promise a phase
gate no release can honour on a fixed date; the new one makes the number a plain sequence.

- **The minor rolls over after patch 10.** The sequence is `0.2.9`, `0.2.10`, `0.3.0`, `0.3.1` …
  `0.3.10`, `0.4.0` …. Each minor therefore holds at most eleven releases (`.0` to `.10`). There is no
  `0.2.11`.
- **A version number no longer marks a roadmap phase.** Phases are named ("Phase 1 · Foundation", "the
  Phase 1 gate"), and a gate states what must be true, not which number ships. Every milestone reached,
  and every real verified improvement, is still one release and takes the next number.
- **Lockstep.** Every `plugins/*/.claude-plugin/plugin.json` and the marketplace
  `metadata.version` carry the same number, under one tag `vX.Y.Z`. That includes incubating
  plugins.
- **Ranges.**
  - A patch keeps every vertical's `foundry-core` range valid. Under SemVer a caret on `0.x` pins
    the minor: `^0.3.0` accepts every `0.3.x` and no `0.4.x`.
  - Each minor bump must rewrite **every** range to the new minor (`^0.3.0` now, `^0.4.0` at the next
    minor) in the same commit. A vertical pinned `^0.2.0` does not accept kernel `0.3.0`, so users
    update the kernel and the verticals together.
  - Every release that bumps a minor therefore carries this check:

    ```bash
    grep -h '"version": "\^' plugins/*/.claude-plugin/plugin.json | sort -u   # expect exactly one line, the new minor
    ```
- **Release procedure.** Every release follows the `publish-release` runbook (the routine path is its
  numbered steps; the first publication is the separate `first-publication` runbook). The notes for a release are cut from that version's `CHANGELOG.md` section only.

Lockstep means a version number cannot say whether a plugin is mature. That is why a separate
status marker exists, in the next section.

### 2.5 Incubating and stable

Each plugin declares a status in its manifest:

```json
"metadata": { "foundry": { "status": "incubating" } }
```

The value is `incubating` or `stable`. `scripts/validate-assets.mjs` enforces it **(new, M11)**:

- a missing status is an error;
- the marketplace description of an incubating plugin must start with `[incubating]`;
- an incubating plugin must keep `defaultEnabled: false`.

| Status | Inside the 1.0 freeze | May rename or remove assets in a patch | Who |
|---|---|---|---|
| `stable` | yes | no: deprecate first, then remove in the next minor at the earliest | the 13 current plugins, from M11 |
| `incubating` | **no** | yes, with a `CHANGELOG.md` entry | every plugin this roadmap adds |

"Stable" before `1.0.0` means *inside the freeze scope*. It does not mean *proven*. Track E is what
proves it.

**Promotion from incubating to stable.** The promotion is a patch release of its own. Every box
must hold:

- [ ] **Coverage.** The task catalogue exists, and `node scripts/task-coverage.mjs <plugin>` reports
      **≥ 70%** of the catalogue covered. This threshold is a proposal. It is unmeasured until the
      first plugin reaches it, and is revisited then. Every uncovered task carries a reason.
- [ ] **Exit-code fixtures.** Every check has at least one fixture for exit `0`, one for `1` and one
      for `2`. All of them pass on the full CI matrix (M04): three operating systems × the
      supported Node LTS lines.
- [ ] **Test coverage.** The plugin's scripts and hooks meet the kernel thresholds: ≥ 90% line,
      ≥ 80% branch, enforced in CI.
- [ ] **Sourced data.** Every data file (pack, rate table, lifecycle table) has `sources[]` with a
      `checkedOn` date no older than 12 months. No `critical`-severity control carries
      `unverifiedCitation: true`.
- [ ] **Real use.** The plugin has at least **one real run outside this repository**, recorded as a
      Track E evidence row (E1). It has no open issue labelled `sev:1`.
- [ ] **Frozen names.** Its agent, skill and MCP names are listed in an ADR as frozen.
- [ ] **Docs.** The bilingual page exists under `site/src/content/docs/{en,it}/plugins/`, and the
      `[incubating]` prefix is removed in the same commit.
- [ ] **Contracts.** Every contract the plugin emits has at least one instance produced by a real
      run and validated through `blackboard_write`.

**Revision 2i (D55, D95).** No box above asks for a review by a professional, and none is added: a
jurisdiction pack or a regulated department becomes stable without one (D55), carrying the "not
professional advice" notice of M112. `fact-0006` still binds every check: compliance is never
asserted from the absence of evidence. A new role agent added to a plugin that is already `stable`
is `stable` from the release that adds it (D95). It is then inside the freeze: it cannot be renamed
or removed in a patch, and a role agent that proves wrong is deprecated first and removed in the
next minor at the earliest. That cost is accepted by the decision and stated here.

### 2.6 Rules every domain inherits

1. **Never hardcode a rate, threshold, deadline or price.** State the principle and the dated
   source that publishes the value. Tax rates, store API levels, runtime end-of-life dates,
   vulnerability deadlines and statutory clocks all live in data files with an `expires` field.
2. **Never reproduce paywalled standard text.** For ISO, CIS and PCI, cite the clause or control ID
   and a paraphrase at principle level. CIS Benchmark terms forbid derivative works "based directly
   on" the product (research-02 C19, `low`, plus a legal ruling that is still open). Users point
   the check at their own licensed copy.
   **Revision 2c-a (maintainer decision D20):** a *short, attributed quotation* of standard text is
   allowed within the limit stated in §4.14.1. Whole clauses, tables, figures and lists never are.
   CIS Benchmark content stays pointer-only, because its own terms are explicit (R8).
3. **Cross-platform by construction.** Hooks use exec form (`command` + `args`). Scripts parse text
   files themselves and never shell out to operating-system tools. A check that needs a
   host-specific export (`secedit`, `auditpol`, `sshd -T`, `nft list ruleset`) reads a file the
   user saved, so the check itself runs on any operating system.
4. **Two connector tiers.**
   - **Tier 0** is always on: repository files plus deterministic checks.
   - **Tier 1** applies when an MCP connector is present. It gives live reads of the system of
     record.
   - **Tier 2** is any outward or irreversible action through a connector: send, publish, pay,
     refund, create a record. It always asks for confirmation first, and it leaves a row in the
     action ledger (M17).

   Where the system of record lives outside the repository and correctness depends on its live
   state (ledger and bank, CRM, helpdesk, HRIS and payroll, ad platforms, social publishing,
   e-signature), the connector beats an agent reading a stale export. Where the artefact is text
   that changes through review (policies, templates, calendars, OKRs, registers, pack data), the
   repository plus a check beats a connector (research-03 §5).
5. **A cross-domain observation is a `signal.v1`, never a ruling** (M15). Agents state facts.
   Rulings on legal thresholds belong to a qualified human. No agent ever emits a ruling on one.
6. **Assets are English.** User-facing documentation is bilingual EN/IT under `site/`. Only
   `site/src/content/docs/it/` is Italian.
7. **Desk research is not practitioner knowledge.** Every domain milestone that rests on desk
   research alone opens a Track E row for a practitioner review: an accountant or *commercialista*,
   a penetration-test lead, a lead auditor, an HR practitioner, a mobile release manager.
   **Revision 2i (D55):** such a review is evidence when someone offers it. It is no longer a
   condition for a pack or a department to become stable.
8. **A person confirms what cannot be taken back (D51, revision 2i).** Whatever a gate or a level is
   set to, an agent stops for the maintainer's confirmation before anything that leaves the machine,
   costs money or is irreversible, and an output of a regulated profession stays "awaiting a
   professional" until a person has reviewed it. In a run with nobody present, such an action
   happens only if it was pre-authorised for that single run (D81, M136).

---

### 2.7 Departments, role agents and their limits (D38, D40, D41, D42; revision 2f)

**Narrowed for industries by D43 (revision 2g-a):** an industry is a **pack** (standards, law
references, checks) loaded by the existing departments; only `foundry-industry` and
`foundry-robotics` are new departments on that line. No role agent is written per industry.

**A complete department per service line (D40).** Each service line Foundry reproduces has its
own role agents, skills, hooks and contracts. This **supersedes memory `fact-0019`** ("the
business plugin ships machinery, not role files") and every sentence of this file that used it to
keep role agents out. `fact-0019` is superseded through `memory-curator`, never edited by hand;
until that is done the memory and this file disagree, and this file is the later decision.

**The lesson behind `fact-0019` is kept as a measured risk, not as a ban.** In the 121-role fleet
Foundry audited, the rules that held were the ones a file format or a check enforced, and a
protocol change that needed 121 hand edits reached none of them. So, for every role agent:

1. it carries a **stated reason to exist**: the service-line task it owns, which no other asset
   owns;
2. **withdrawn by D52 (revision 2i):** it carried a **usage signal**, measured locally (M103: asset
   health). Nothing measures the use of an agent or of a skill now;
3. **withdrawn by D52 (revision 2i):** an unused role agent was to be reported, by name, by the
   catalogue quality gates of M103. No such report is made, and nothing is disabled for lack of use;
4. it is still written last inside its department: the check, then the contract or gate, then the
   agent (§2.3). Whether §2.2's rule that a milestone adding an agent without a check "does not
   pass its gate" still blocks is Q133.

**All service lines are a priority (D41):** technology and engineering; strategy and management;
economics, finance and compliance; market and customers; industry verticals, including robotics
and healthcare. Until revision 2i no order among them was decided; how one maintainer's review time
is shared among them was Q134, answered as proposed: first what unblocks the most downstream work,
then what a tester would meet first. **The build order is decided (D53):** the firm layer; then
technology, security operations and service management; then strategy, marketing and sales; then
finance, tax, legal and assurance; industries last (§5.14.1).

**What stays binding (D42).**

- **No firm names in public text.** The README and the site name no consulting firm. Research
  documents under `docs/research/consulting/` cite firms as sources, and that is where the names
  stay.
- **Regulated work states its limits.** A department that touches law, tax, audit, health, safety
  or finance says what it does not do, and **never asserts compliance or a professional opinion
  from the absence of evidence**: absence is a gap or `undetermined`, as §2.6 and `fact-0006`
  already require of every check.

**Where the consulting-department requirements land (D38).** Their research is merged (revision
2g). The 276 `REQ-CONS-…` requirements are indexed in
`docs/requirements/consulting-register.md` and land on the firm-layer milestones M110 to M114 and
the department milestones M115 to M134 (§5.15), each of which names the Phase 2 to 5 milestone it
extends.

---

## 3. The plugin map

### 3.1 The coherence rule

**One plugin per recognisable department or owner.** A domain joins an existing plugin only if the
same owner would use it. The test is concrete: would the person who opens that plugin today run
this new check as part of the same job? If not, it is a new plugin.

Two consequences:

- **No renames.** Plugin names are part of the public surface (§2.1). An existing plugin that
  absorbs a neighbouring domain keeps its name, and the domain is documented in its description.
- **No merges for neatness.** A small plugin with one clear owner beats a large one that no single
  person uses end to end.

### 3.2 Current plugins, and what each absorbs

All of these are `stable` from M11.

| Plugin | Owner / department | Absorbs from the expansion | Why it extends rather than splits |
|---|---|---|---|
| `foundry-core` | Foundry itself (kernel) | `strike.v1`, `signal.v1`, `change-impact.v1`, `check-result.v1`, `engagement.v1`, `pack.v2` loader, check runner, stdlib parsers, scale profiles, connector tiers, PowerShell and engagement gates, install state; the repository inventory (M137, revision 2j) | Every plugin depends on these, and a gate must not disappear when a vertical is disabled. |
| `foundry-research` | research / discovery | the research-first task of every under-researched domain (M22, M26, M33, M49); bringing existing documentation into one format (M137, M138, revision 2j) | `domain-researcher` and `evidence-verifier` already own the protocol. |
| `foundry-dev` | application engineer | React/Next.js, Node/TypeScript backend, Go, .NET/C#, JVM beyond Spring (Kotlin, Quarkus, Micronaut, Jakarta EE), Python gaps; palettes, visual styles, mobile-first checks, reuse and the choice of a software pattern (M145 to M151, revision 2n) | The same engineer who uses `spring-engineer` and `angular-engineer` writes these. Application security (`appsec-reviewer`, `security-architect`, `supply-chain-guardian`) stays here because it reviews code. |
| `foundry-quality` | QA / SRE | the `sre-planner` reconciliation with RFC 3227; restore-drill SLOs | Unchanged owner. Incident *forensics* moves to `foundry-security`. |
| `foundry-ai` | AI engineer | the lateral-protocol eval (`llm-evaluator`) | Unchanged. |
| `foundry-data` | data scientist | — | Unchanged. |
| `foundry-ops` | delivery / DevOps engineer | pipeline templates and Dockerfiles for every new stack; macOS signing lanes are shared with `foundry-mobile` | Cloud stays here (`cloud-architect`). Hosts move to `foundry-infra`. |
| `foundry-pmo` | PMO / product manager | product management: the "touches" manifest (`change-impact.v1`) and the product ↔ department links | The product owner already uses `requirements-analyst`, `roadmap` and `backlog-manager`. |
| `foundry-business` | founder / CEO / COO, who runs the business as a system | strategy (OKRs, board pack) and business operations (process and SOP register) | `decision-steward` already drives decisions to a measured outcome, and `review-due.mjs` is the renewal-sweep shape both reuse. The same owner holds them. |
| `foundry-economics` | CFO / FP&A / controller | finance and controlling: accruals, cut-off, ledger-to-budget reconciliation, cash flow, late-payment exposure | `budget-tracking`, `business-plan` and `tco-model` already serve this owner. The name is kept (no renames, §3.1). |
| `foundry-legal` | legal counsel / DPO | contract and obligation registers; EU consumer-law controls (CRD, UCPD); Data Act Art. 13; migration of its packs to `pack.v2`; SEC 8-K Item 1.05 control (`low` until verified) | The same counsel already owns the compliance engine and the jurisdiction packs. Standards move out, because their owner differs (§3.3). |
| `foundry-growth` | founder / maintainer, as a person or project | — (the store listing becomes a signal to it from `foundry-mobile`) | Positioning, launch, fundraising and personal brand belong to the founder. A company's marketing department is a different owner (§3.3). |
| `foundry-oss` | OSS maintainer | — | Unchanged. |

### 3.3 New plugins

All are `incubating`, `defaultEnabled: false`, in lockstep.

| New plugin | Owner / department | Scope | Why new, not extend |
|---|---|---|---|
| `foundry-accounting` | accountant, controller or *commercialista*; tax | bookkeeping, invoicing, VAT / GST / sales tax, e-invoicing intent files, revenue-recognition policy pointers, tax jurisdiction packs (first wave: IT, EU, UK, US) | `foundry-economics` explicitly says "Not a general ledger, not month-end close, not accruals" (`budget-tracking/SKILL.md`). The person posting journals and filing VAT is not the person writing a business case. Tax also needs its own pack family (`pack.v2` `kind: tax`). |
| `foundry-marketing` | marketing manager / CMO | campaign files and UTM, SEO lint on built HTML, analytics and attribution through connectors, content and social calendars, marketing-consent basis | `foundry-growth` serves a founder positioning a project. A company's marketing department runs campaigns, budgets and attribution. Social media joins this plugin because the same department owns the calendar. |
| `foundry-sales` | head of sales / RevOps | sales-pipeline export checks, stage ageing, quote → invoice handoff, CRM connector tier | No existing owner. Nothing in the tree validates a CRM export (research-03 G8). |
| `foundry-support` | head of support / customer success | support-ticket SLA clock with a business calendar, policy-statement provenance for macros and help-centre articles, CSAT computed from raw responses, complaints handling | The support lead does not run a sales pipeline, so the owner test fails for merging with `foundry-sales`. `foundry-oss:issue-triager` covers GitHub issues, not customers. |
| `foundry-people` | HR / people operations | job-ad pay information, onboarding and offboarding completeness (access revoked no later than the leave date), flagging of AI-assisted screening for the compliance engine | No HR asset exists (research-03 G10). Payroll stays a connector domain (§9). |
| `foundry-procurement` | procurement / vendor manager | `vendors.csv` register, renewal and notice sweep, DPA per sub-processor, DORA register fields when `org.financial-entity` | Legal reviews the DPA but does not run renewals. Finance pays, but does not own vendor risk. A recognisable purchasing function exists from SME size upward. |
| `foundry-security` | CISO / security team (red and blue) | red team under `engagement.v1`, detection engineering, vulnerability management of hosts and edge devices, incident response and DFIR | `foundry-dev` security reviews code before merge. This plugin attacks and defends running systems. Offense and defense share one owner and one evidence trail, so they share a plugin. The **authorization gate lives in `foundry-core`**, so disabling this plugin cannot remove it. |
| `foundry-infra` | sysadmin / platform / IT operations | Linux and Ubuntu Server, Windows Server and AD, single VPS, patch and reboot posture, backup and recovery evidence | `foundry-ops` delivers artefacts through pipelines. This owner keeps hosts alive. `provision-environment` explicitly excludes hand-provisioned hosts (research-02 G11). |
| `foundry-mobile` | mobile lead / release manager | Android, iOS, React Native, Flutter, store submission, store metadata limits, phased release | Store release has no rollback: a fix is a new build through review (research-01 G5, M-50). That breaks the shared `deploy-strategy` assumption. The toolchains, signing lanes and policy clocks are owned by a different person. |
| `foundry-standards` | GRC / ISMS manager / quality manager | standards packs (`pack.v2` `kind: standard`) for ISO 27001 family, 9001, 22301, 42001 and peers, SOC 2, PCI DSS, NIST CSF/SSDF, CIS, OWASP; certification-readiness evidence (scope, SoA, internal audit, management review) | Legal counsel does not run a 27001 internal audit. Standards apply by **adoption or contract**, not by market (research-04 G2), so they need their own `adopts.*` facts. The compliance **engine** stays in `foundry-legal`. The pack **loader** moves into the kernel (M12), so any plugin can ship packs. |
| `foundry-office` | the user of Foundry, any role, while watching a session | a faithful live monitor and a polished pixel-art "agent office", local and opt-in, rendered both in a browser page and in a Claude Code mod pane beside the chat: record-only hooks write events to a JSONL file, a `node:http` server on 127.0.0.1 pushes them over SSE, and a canvas page draws procedurally generated sprites, one room per plugin (M66: one event stream, two renderers) | It is a viewer, not a department. It must stay out of the kernel and out of every gate, so that disabling it changes nothing about what Foundry enforces. |
| `foundry-graph` (revision 2e; M107 starts now, D31; whether the name is final is Q114, closed by D91) | any developer or agent that must orient in a project, and the kernel consumers that read its output | a graph of the project's files: nodes and edges from standard-library extractors, each stating what it cannot see; a freshness rule under which a stale or missing graph is "could not measure"; a command-line query surface; then symbols, importers of the user's own indexes, records as nodes, impact, review scope, a viewer and exports; then the rest of the source's surface, with every outward capability off by default and consented (M107, M108, M109; D32) | No asset in the tree models a project's structure: `context-broker` orients with Glob and Grep, and the protected-path gate matches patterns only. It is not `foundry-dev`: the owner is whoever needs orientation, in any stack and any department, and the kernel reads its output through a contract. The `graph.v1` schema, the read-only reader and the blast-radius gate live in `foundry-core`, so a gate does not vanish when the plugin is disabled |
| `foundry-service` (revision 2g-a, D44) | service manager | service definition, readiness review, service-level report, change record, live verification, problem record (M117) | Delivery (`foundry-ops`) ships a change; this owner answers for the system while it runs. No existing plugin has that owner |
| `foundry-platforms` (revision 2g-a, D44) | enterprise-platform owner | platform profile, customisation register, access check, vendor release plan, regression pack (M118) | Work on a vendor platform is owned by whoever answers for that platform, not by the application engineer |
| `foundry-assurance` (revision 2g-a, D44) | internal auditor | audit file, control tests, audit plan (M124) | The auditor must be independent of the functions audited, so the role cannot sit in their plugins |
| `foundry-risk` (revision 2g-a, D44) | risk and compliance officer | risk register, obligations map, programme file; forensic evidence log; model assumptions and reproducibility (M125) | One owner for three second-line functions that no first-line plugin may hold |
| `foundry-deals` (revision 2g-a, D44) | deal lead | data room, diligence, completion, the valuation boundary (M126) | A transaction has its own lead and its own confidentiality; `foundry-growth` serves a founder raising money, not a deal |
| `foundry-industry` (revision 2g-a, D43, D44) | the person accountable for a regulated product's quality and regulatory evidence | the industry packs and the assurance roles they imply: evidence index, traces, decisions (M132, M133) | Industry knowledge is data in packs; the one new owner is the person who must show the evidence |
| `foundry-robotics` (revision 2g-a, D43, D44) | robotics or embedded engineer | robot and embedded software engineering roles, the robotics pack (M134) | Software that moves a physical system has an owner and a failure mode no other plugin has |
| `foundry-sustainability` (revision 2g-a, D44) | sustainability lead (the strategy analysis names no owner) | materiality and target register, emissions inventory (M121) | Approved by D44; the analysis had left "or none" open |
| `foundry-workflow` (revision 2i, D60) | any developer taking a change from an idea to a merge | the owned discipline skills of M93 (`shape-change`, `write-plan`, `test-first`, `debug-root-cause`, `verify-completion`, `request-review`, `receive-review`, `finish-branch`); the gates behind them stay in `foundry-core` | Decided by D60: a dedicated development-workflow plugin, in place of placing the skills in `foundry-dev` and `foundry-quality` |
| the data-engineering plugin (revision 2i, D86; its name is Q149) | data engineer | data-pipeline engineering (REQ-K410E-024) and the data products of M115 | Decided by D86: a new plugin, separate from `foundry-data` |
| the tax plugin (revision 2i, D99; its name is Q150) | the person who answers for tax | the tax department (M123) | Decided by D99: a plugin of its own, not inside `foundry-accounting` |

The result is **36 plugins**, counting `foundry-office`, `foundry-graph`, the eight D44 approved and the three revision 2i adds (D60, D86, D99; 24 before revision 2e, 25 before revision 2g-a, 33 before revision 2i). That count is not a goal, and the tree will hold it only if each new
plugin earns its place. [§9](#9-not-now) and the M33 decision show that "no new plugin" is an
acceptable outcome.

**Revisions 2e and 2f add one plugin and change no existing one.** The marketplace holds 13
plugins today. `foundry-graph` (M107) and the department plugins of §3.3 each add one when they
ship, in whatever order they ship (D39); `foundry-graph` is incubating and off
by default. M92–M106 add skills, agents, hooks, contracts and commands to existing plugins. Gates
live in `foundry-core`, because a gate must not disappear when a vertical is disabled. The owned
discipline skills are written for `foundry-dev` (`shape-change`, `write-plan`, `request-review`,
`receive-review`, `finish-branch`) and `foundry-quality` (`test-first`, `debug-root-cause`,
`verify-completion`); `foundry scan`, `foundry config`, `foundry bench` and the receipt gate are
kernel. Three questions are open: whether the development workflow should have a plugin of its
own (Q84, closed by D60), which plugin owns the metric registry (Q70, answered as proposed), and which owns the competitor register
(Q79).

**Revision 2i (D60, D86, D99).** The paragraph above is kept as it was written; this is what holds
now. The owned discipline skills are hosted by **`foundry-workflow`**, a new plugin, and not by
`foundry-dev` and `foundry-quality`. The gates stay in `foundry-core`. Revision 2i adds three
plugins: `foundry-workflow`, the data-engineering plugin and the tax plugin. The last two have no
name yet (Q149, Q150); neither is created until it has one, because a plugin name is never renamed.
Of the three questions above, the competitor register is the one still open.

**Every department is shown (D30).** D23 put three plugins on the first screen and the other ten
on an "Extensions" page. D30 supersedes it: the home shows all departments, each plugin with its
status marker (M90). The three plugins D23 named are still the set that M83, M84 and M88 measure,
until revision 2i: since D58 they are measured with every plugin enabled.

**Departments of a consulting firm (D38, D40).** The plugin map above was drawn by owner: one
plugin per person who would own it. D38 and D40 keep that test and fill each plugin out: a
service line is a complete department, with role agents, skills, hooks and contracts of its own.
Which department is hosted by which plugin is the directory below; D44 decided which of the
plugins the analyses named are created. No firm is named in this map or on any public page (D42).

**The directory of departments (revisions 2g and 2g-a).** The operating-model analysis maps the
departments a consulting firm has onto plugins (`docs/research/consulting/operating-model.md` §7):
34 rows, 13 shipped, 12 planned (the plugins of the first eleven rows above and `foundry-graph`)
and 9 named by one analysis only. **D44 approved eight of the nine**; they are the last eight rows
of the table above, each created by the author-new-plugin runbook, `incubating` and off by
default. **`foundry-embedded` is not created now** (§9): its own analysis records it as not to be
built yet, and the embedded roles it would hold are in `foundry-robotics`. The 47 departments the
analyses design are hosted by these plugins; several departments share one plugin.

**Industries are packs (D43).** Each industry is a pack (standards, law references, checks) that
the existing departments load; `foundry-industry` and `foundry-robotics` are the only two new
departments on the industries line. This narrows D40 for industries: no role agent is written
per industry.

### 3.4 Alternatives considered and rejected

| Alternative | Rejected because |
|---|---|
| A single `foundry-finance` holding accounting, controlling and procurement | Three owners. The accountant's period lock, the controller's variance and the buyer's renewal sweep are different jobs with different gates. |
| Fold marketing into `foundry-growth` | `growth` is for a person or project with no marketing department. Merging them would point every campaign check at a founder's personal-brand plugin. |
| Merge `foundry-sales` and `foundry-support` into a customer plugin | Different owners and clocks: pipeline stage ageing versus SLA breach. **Decided (D4): `foundry-support` stays separate.** In very small companies one person does both, and the `solo` scale profile handles that without a merge. |
| Put standards into `foundry-legal` | The owner differs, the adoption model differs (voluntary or contractual, not territorial), and the pack needs `edition`, `normative` and `mapsTo` fields that law packs do not. |
| Put `engagement.v1` and the offensive gate in `foundry-security` | Disabling the plugin would remove the gate while offensive tools remain installable. The gate must fail closed whenever Foundry is initialised. |
| Split `foundry-dev` into web and backend plugins now | The owner is one application engineer. The size risk is recorded (R13) and re-tested at the Phase 4 gate. |
| A separate `foundry-operations` for business operations | The name collides with `foundry-ops`. Business operations is also the least-researched department (research-03 §3.10: "not yet researched"). M33 decides its home on evidence. The default is `foundry-business`. |

---

## 4. Cross-cutting kernel work

Everything in this section lands in `foundry-core` or in `scripts/`, before the domain phases, and
is implemented **once**. A domain plugin consumes it and never re-implements it. §4.14 (revision 2c)
is the one exception: it is implemented once too, but in `foundry-standards`, during Phase 5 (and,
for M73, at the end of Phase 1, D17).

### 4.1 "Scan wide, strike narrow": the lateral protocol (M13, M14)

**What it is.** Two phases and one gate. The design comes from research-05, and only the methods
that survived its evidence review are used.

| Kept, with the evidence that supports it | Discarded, with the evidence against it |
|---|---|
| Structured reframing, as step-back (Zheng et al. 2023, Moderate) | Personas and "act as a world-class …" prompts (Zheng et al. 2311.10054, Strong negative for accuracy) |
| Several structurally different candidates (self-consistency, Strong where answers can be verified) | Six Thinking Hats as roles (Weak, and Placebo when used as personas) |
| Selection against stated criteria | Self-critique with no external signal (Huang et al. 2310.01798, Strong negative) |
| Inversion that ends in an **executable check** | Multi-agent debate by default (Smit et al., Moderate negative) |
| One cross-domain analogy with a "carries over / breaks" mapping (Moderate; analogies are hypotheses) | Analogies used as evidence (Qin et al.: exemplar accuracy matters more than relevance) |

```
GATE  classify (Cynefin-lite) --clear--> SKIP: "STRIKE: skip (clear) - <why>", then work and verify
        | complicated | complex | chaotic | unsure
SCAN WIDE   (<= 400 tokens of notes, <= 1 cheap probe, no extra agents)
   1 Reframe     outcome + hard constraints + governing principle
   2 Angles      >= 3, each differing on a NAMED decision variable; one cross-domain, with its mapping
   3 Invert      assume the favoured angle failed: 3 causes, ONE executable check each
  (4 Contradiction, only for a trade-off: improve A without worsening B)
STRIKE NARROW
   5 Choose  6 Act  7 Verify (fails twice -> ONE re-scan, then report blocked)  8 Report (strike.v1, <= 3 signal.v1)
```

**It adapts.** Clear tasks skip the scan and say why in 15 words or fewer. A chaotic task (an
incident in progress) stabilises first and scans afterwards for the durable fix. An agent declared
`effort: low` defaults to clear. One declared `medium` scans 2 angles plus an inversion. One declared
`high` or `xhigh` runs the full scan. An agent whose own procedure already forces options, such as
`solution-architect`, satisfies step 2 and runs only steps 1 and 3.

**Invariants no scan can override:**

1. evidence over claims;
2. verification for anything that is not clear;
3. the agent's own contract;
4. hard gates: security, legal, privacy, secrets.

**Implemented once, propagated mechanically:**

| Layer | Artifact | Prevents |
|---|---|---|
| 1 | `plugins/foundry-core/references/lateral-strike.md`: the protocol plus a `## Card` of 10 lines or fewer | N diverging versions of the rule |
| 2 | `scripts/sync-lateral-card.mjs` **(new)**: rewrites the region between `<!-- foundry:lateral-strike:begin v1 -->` and `…:end -->` in every `plugins/*/agents/*.md`. Its `--check` mode exits 1 on any drift, and runs in CI and in the local checks. | the "121 hand edits reached zero" failure (`fact-0019`) |
| 3 | `AUTHORING.md` §9 "Working method" | an author omitting the block from a new agent |
| 4 | `validate-assets.mjs`: the block is present exactly once and byte-equal to the Card; exemptions are listed in `scripts/lateral-exempt.json` with a reason; no zombie exemptions | a stale or missing block |
| 5 | `strike.v1` **(new contract)**: `mode` (`skip` or `scan`), `class`, `reframe`, `angles[]` (`variable`, `kind`, plus `carriesOver` and `breaks` for a cross-domain angle), `chosen`, `why`, `rejected[]`, `invertChecks[]` (`cause`, `check`, `result`), `reScans` (0 or 1) | a rule that is only a promise |
| 6 | `hooks/strike-check.mjs` **(new)** on `SubagentStop`, configured by `lateralStrike: off \| warn \| block`; the protocol itself is switched by `lateral: { "enabled": false }` (default) | silent non-compliance |
| 7 | the eval in M13 | shipping a placebo |

**The eval decides the rollout.** No eval, no change.

1. **Baseline (arm C0).** Run current agents on a frozen, stratified dataset.
2. **Pilot.** Run arms C1 (block only), C2 (block plus a `strike.v1` record) and C3 (a one-line
   pointer) on six agents: `solution-architect`, `test-strategist`, `evidence-grader`, one `haiku`
   extractor, `appsec-reviewer` and `technical-writer`.
3. **Decision rule.**
   - Rigor metrics must be non-inferior to C0. Those are the unverified-claim rate, the finding
     false-positive rate and the share of turns that run a verification command.
   - At least one quality metric must improve, with a confidence interval that excludes zero, in
     the complicated or the complex stratum.
   - Token overhead must stay within ≤ +5% on clear tasks and ≤ +25% on the others. Both figures
     are proposals, unmeasured.

**Decision D3 (maintainer, 2026-11-29): the protocol stays, optional, off by default.**

- The reference file, `strike.v1`, the sync tooling and the per-agent block all ship (M14),
  whatever the eval shows.
- The block is **conditional**: it applies only when the project sets `.foundry/config.json`
  `lateral.enabled: true`. The default is `false`, so an agent in a project that has not opted
  in behaves exactly as today.
- How the switch reaches each agent is settled by the M13 spike. Either a `SubagentStart` hook
  injects the card when the key is on (Option B), or the card's first line makes it conditional on a
  marker that `session-start` emits only when the key is on.
- Measurement continues on opted-in projects. If the decision rule above passes, **M67** flips the
  default to `true` in a later patch. It does not flip on any other evidence.
- `lateralStrike` (the enforcement hook) never goes to `block` without a measured false-block
  rate.

The roughly 190 tokens per agent run for the block is a model estimate from research-05, not a
measurement.

Four runtime assumptions were to be verified by a spike **before** M13 built on them. They are
**answered (2026-11-30)** by a static read of the installed Claude Code 2.1.332 binary
(`~/.local/share/claude/versions/2.1.332`, its embedded hook descriptions and Zod schemas) and of
this repository. No live session was run, so behaviour at runtime remains to be observed once.
The `fact.v1` entries are not written yet.

1. **`SubagentStart` honours `additionalContext`: yes.**
   - The binary's hook table reads "SubagentStart … Input to command is JSON with agent_id and
     agent_type. Exit code 0 - JSON additionalContext shown to subagent".
   - Its output schema is `{hookEventName: "SubagentStart", additionalContext?: string}`.
   - The collected contexts become a `hook_additional_context` attachment in the subagent's
     messages.
   - That attachment is skipped when the agent runs with an isolated context, or when a skill
     preload already carried the hook context.

   So Option B is feasible. `SessionStart` output reaching a non-fork subagent is
   **[UNVERIFIED]**, so the marker emitter, if one is used, is a `SubagentStart` hook.
2. **`blackboard_write` accepts a second artifact per agent per wave: no.**
   - `mcp/server.mjs` writes `<wave>/<sanitize(agent)>.json`, so a second write overwrites the
     first.
   - The workable path is the agent name `<agent>.strike`. `sanitize` keeps the dot, so the file
     is `<agent>.strike.json`, with `producedBy: "<agent>.strike"`.
   - `strike.v1` carries an optional `agent` field for the bare name.
3. **Validator keywords: 16 assertion keywords, no conditionals.**
   - `lib/foundry.mjs` `SUPPORTED_KEYWORDS` lists `$ref`, `type`, `const`, `enum`, `required`,
     `properties`, `additionalProperties` (false only), `items` (single schema), `minItems`,
     `maxItems`, `minLength`, `maxLength`, `pattern`, `format`, `minimum` and `maximum`.
   - It has no `if`/`then`, `oneOf`, `allOf` or `dependentRequired`, and any unlisted keyword
     makes the schema refuse to validate.
   - The cross-field rules of `strike.v1` therefore live in `lib/strike.mjs` `strikeProblems()`.
4. **`SubagentStop` exposes a loop guard: yes.**
   - Its input schema carries `stop_hook_active: boolean`, together with `agent_id`, `agent_type`,
     `agent_transcript_path` and `last_assistant_message`.
   - The runtime also overrides a hook that blocks too many consecutive times: the default cap is
     8, raised with `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`.
   - `strike-check.mjs` returns no opinion whenever `stop_hook_active` is true.

**Consequence for D3 (recorded, not yet resolved).** M13 puts a static Card in the six pilot agents.
Its first line makes the Card conditional on a `Foundry lateral: on` marker, which nothing emits
yet. A dormant Card is still text the agent receives, about 190 tokens by model estimate. M14's
test "with `lateral.enabled` false an agent receives no protocol text" can therefore pass only if
one of two things happens:

- M14 switches to Option B, where a `SubagentStart` hook injects the Card only when the key is on;
- the eval adds a C0-dormant arm and shows the dormant Card is harmless.

### 4.2 Cross-domain links: `signal.v1` and `change-impact.v1` (M15)

**`signal.v1`** is a new, additive contract. Nothing existing is edited. Every v1/v2 contract is
`additionalProperties: false`, so a cross-domain field cannot be added to `finding.v1`, `review.v1`
or `handoff.v2` without a new version of each.

- **Fields:** `id`, `domain`, `suggestedOwner`, `claim` (300 characters or fewer), `basis`
  (`observed`, `inferred` or `analogy`), `evidence[]`, `asksFor`, `urgency` (`blocking`,
  `before-release` or `informational`), and `trigger`. `trigger` is required: it names what in the
  sender's own work exposed the signal, which stops free association.
- **Rules:**
  - at most 3 signals per agent run;
  - a signal is a question for that domain's owner, never a verdict;
  - a `basis: analogy` signal must be turned into a finding with a `failureScenario`, or discarded.
- **Routing.** `foundry-orchestrator` and the `audit.yaml` and `feature-delivery.yaml` playbooks
  read signals at the end of each wave. Each one is dispatched to its owner or discarded with a
  reason. A signal still undispositioned at wave end is reported by `foundry doctor`.

**`change-impact.v1`** is a new contract and validator. A deliberate change (pricing, a new market,
a new personal-data field) writes a manifest that lists, per department, the artefact paths that
must change. The check passes only when each listed file changed in the same branch or carries a
dated waiver with an owner. This is the deterministic form of the pricing example (research-03 §4).
It is the source of truth behind the matrix in [§6](#6-cross-domain-link-map).

### 4.3 The five ideas taken from the ECC comparison (M06–M09)

The comparison with Everything Claude Code was checked on 2026-11-29. ECC's "hackathon winner"
claim is self-reported and was not verified at a primary source. Only the mechanisms are taken.
Nothing is copied (`AUTHORING.md` §0.2).

| # | Idea | Foundry shape | Milestone |
|---|---|---|---|
| 1 | Install record, with uninstall and repair | `.foundry/install-state.json` lists every file `install.mjs` wrote, with its sha256. `foundry uninstall` and `foundry repair` remove or restore **only** recorded files, and default to `--dry-run`. | M06 |
| 2 | Read-before-write gate | A `PostToolUse` `Read\|Grep` hook logs paths to `.foundry/scratch/<session>/`. `guard-write` escalates the **first** write to an existing file that was never read, under a named override that expires. Lint, formatter and coverage-threshold configs join the default `protectedPaths`. | M08 |
| 3 | Corrections become memory-curator candidates, never automatic memory | `prompt-context.mjs` stores only the matched correction sentence in scratch. `session-start` and `precompact` report "N candidates pending". `memory-curator` writes them through `memory_write`, with a source. ECC's "instincts" (logged prompts turned into skills) are rejected as a privacy and injection risk (§9). | M09 |
| 4 | Hook integrity manifest | `hooks/integrity.json` holds a `node:crypto` sha256 for each hook script and each `hooks.json` entry. `validate-assets` fails when it is stale. `doctor` reports `match`, `drift` or `could-not-measure`. `audit-agent-surface` consumes it. | M07 |
| 5 | Doctor coexistence plus MCP health | `doctor` reports hook events that overlap with other installed plugins, and rule files that name agents which are not installed. Third-party rule files (for example ECC-style `~/.claude/rules/common/`) can load beside Foundry. `doctor` also spawns `mcp/server.mjs` and lists its tools. | M07 |

Multi-harness support (Cursor, Codex and others) is excluded. It multiplies the surface that 1.0
has to freeze (§9).

### 4.4 Cross-platform CI matrix (M04)

**Today:**

- Every job in `.github/workflows/validate.yml` and `docs.yml` runs on `ubuntu-latest` with
  `node-version: 22`.
- `README.md` says "Node.js **20+**" and `AUTHORING.md` §0.5 says "Node.js ≥ 20".
- Node 20 reached end of life on 2026-04-30 (research-01 B4, S1, `high`).
- `AUTHORING.md` §0.6 promises Windows, Linux and macOS, and CI has never exercised two of the
  three.

**Target:**

- A `strategy.matrix` of `os: [ubuntu-latest, windows-latest, macos-latest]` × `node` for the
  supported LTS lines. As read on 2026-11-29 those are 22 (Maintenance, EOL 2027-04-30), 24
  (Maintenance, EOL 2028-04-30) and 26 (Active LTS, EOL 2029-04-30), per research-01 B4.
- The lines are read from a dated data file (`scripts/data/node-lts.json` **(new)**), never
  hardcoded in the workflow.
- The documented floor becomes the oldest supported line.
- Node changes its release policy from line 27 onwards (research-01 B5, `high`). The data file
  carries that rule as well.

### 4.5 PowerShell gate and action-ledger coverage (M05)

**PowerShell.**

- `guard-bash` is registered on `PreToolUse`/`Bash` and on `PreSkillShellCommand`/`Bash`. Commands
  that run through the `PowerShell` tool on Windows are **ungated on both events**. The 0.2.1
  changelog says so.
- M05 adds a `PowerShell` gate. Either `guard-bash` gains a PowerShell tokeniser, or a sibling
  `guard-pwsh.mjs` reuses the rule table. Whichever is chosen, the gate is registered on both
  events with matcher `PowerShell`.
- `test/skill-shell-command.test.mjs` is widened to fail when any `Bash` gate lacks its
  `PowerShell` twin.
- PowerShell rules cover what the eight Bash rules cover, in PowerShell syntax: recursive forced
  deletes, piping a download into an expression evaluator, and so on. The milestone names the
  exact cmdlet forms.

**Action ledger.**

- `foundry-business/hooks/action-ledger.mjs` matches `Bash|Write|Edit|WebFetch` on `PostToolUse`.
- So it misses two classes of outward action:
  - commands injected while a skill loads, which never fire `PostToolUse`;
  - every `mcp__*` connector tool.
- M05 adds a recorder on `PreSkillShellCommand`. It returns no opinion and writes a row marked
  `phase: "pre", source: "skill-injection"`.
- M17 extends the matcher to connector write tools.

### 4.6 `engagement.v1` and the authorization gate (M34)

**Revision 2i (D94).** "Engagement" now names the firm's work record (M110). The signed
authorization this section describes keeps its design and loses its name: it was never published
as a contract, so it is renamed, and its new name is Q151. Until that name exists, this section
and M34 still print `engagement.v1` and "engagement gate" for the authorization. Read them as the
authorization contract and its gate, not as the firm's record.

**Why it exists.** No offensive tool runs from an agent session unless a machine-readable engagement
record exists. The record mirrors the NIST SP 800-115 Appendix B Rules of Engagement (research-02
C04, S1, `high`). Acting outside such a record is access "without right", which Directive 2013/40/EU
Art. 3 makes a criminal offence (C05, `high`). Ambiguous scope has already led to arrests: the
Coalfire 2019 case (C36, `low`).

**`engagement.v1`** is a new contract. Its fields:

- `engagementId`, `client`;
- `authorizer` (name and role);
- `signedDocument` (path plus sha256);
- `window` (start, end, time zone, allowed hours);
- `inScope` (CIDRs, literal hostnames, URL prefixes) and `exclude`;
- `allowedActivities` (categories) and `prohibited`;
- `haltingCriteria`;
- `contacts` (including the incident call tree);
- `thirdPartyNotices` (the hosting or cloud provider; building security or police for physical
  work);
- `dataHandling`.

**The gate.**

- It is `hooks/guard-engagement.mjs` **(new)**, in `foundry-core`.
- It is registered on `PreToolUse` and `PreSkillShellCommand` for both `Bash` and `PowerShell`, so
  M05 is a hard dependency.
- It **fails closed**. It denies unless every one of these holds:
  - the record validates;
  - now is inside the window and its allowed hours;
  - the signed document's sha256 matches;
  - the tool's category is in `allowedActivities`;
  - **every** target extracted from the arguments is inside `inScope` and outside `exclude`. The
    CIDR arithmetic is implemented with the standard library (M10);
  - no target needed DNS resolution, because a hook never resolves names.
- Tool names are kept **as data, at category level**: network scanning, web scanning, credential
  attack, exploitation framework, wireless or packet injection, post-exploitation. They are modelled
  on the `kali-tools-*` metapackage categories (C44, `low`).
- It matches **command position only**. Research-02 recorded `guard-bash` denying a documentation
  heredoc that merely named a blocked command. The engagement gate must not repeat that false
  positive on research notes.
- Wrappers are in scope: `wsl <tool>`, `docker run … <tool>` and `sh -c` are unwrapped by the
  existing tokeniser.

**It cannot be bypassed via `.foundry/overrides.json` or `enforcement`.** A Rules of Engagement
is the client's legal authorization, not a developer opt-out. So:

- `overrideStatus` and `activeOverride` are never consulted;
- `enforcement: "warn"` does not soften the gate, and `enforcement: "off"` does not disable it;
- the normal way out is to write or renew the engagement record.

**Decision D1 (maintainer, 2026-11-29): the gate is configurable, and disabling it is never
silent.** A project may disable it explicitly, for example a personal CTF lab on an isolated
network. The design:

- **One explicit key that names the reason.** `.foundry/config.json`:

  ```json
  "engagementGate": { "disabled": true, "reason": "personal CTF lab, isolated network", "since": "YYYY-MM-DD" }
  ```

  A `disabled: true` with a missing or empty `reason` leaves the gate **on** (fail closed). No
  other key, flag, environment variable or override can disable it.
- **Every run while disabled is recorded.** The gate itself (in `foundry-core`, so it does not
  depend on `foundry-business` being enabled) appends one row per offensive-category command to
  `.foundry/audit/actions.jsonl`, with `engagementGate: "disabled"`, the reason and the command
  category.
- **Visible every time.** `foundry doctor` reports `engagement gate DISABLED: <reason> (since
  <date>, N runs recorded)`, and `session-start` announces it in each session.
- **Re-enabling** is deleting the key, or setting `disabled: false`.

**Evidence trail.** Every allowed run appends an action-ledger row carrying its `engagementId`, so
a test report can cite the command, time and target for each finding.

**Known limits,** stated in the hook's own header:

- it is a seatbelt, not a legal control;
- a renamed binary or a script wrapper evades a command-word match;
- `WebFetch` toward a target is covered only while an engagement is active (open question Q9, answered as proposed);
- while the gate is disabled (D1), it records but does not block.

### 4.7 `pack.v2`, the kernel pack loader and the check runner (M11, M12)

**Why `pack.v2`.** `pack.v1` cannot express what the new domains need:

- tax data that validators consume: field sets, numbering rules, rounding (research-03 G2);
- editions, normative force, owners, mappings or runnable checks for standards (research-04
  G1–G8).

Published formats are never edited, so `pack.v1` stays valid and loadable, and `pack.v2` is a new
format. Whether `pack.v1`, a documented format rather than a JSON Schema file, legally falls under
"never edit a published contract" is recorded as open question Q2, answered as proposed. The maintainer has already
decided that `pack.v2` is needed, which settles it in practice.

`pack.v2` merges both research inputs:

| Need | From | `pack.v2` shape |
|---|---|---|
| Pack kind | both | `kind`: `jurisdiction`, `tax` or `standard` |
| Layering | research-03 §6 | `parent` chain (for example `it` → `eu`) and `subdivisions[]` (US states) |
| Edition and revision tracking | research-04 G3, FM-1 | `edition` per pack and per control; `watch`: `{stage, nextEdition, checkedOn}` |
| Normative force | research-04 G4, FM-3 | `normative`: `requirement`, `control` or `guidance`. Guidance never yields "non-compliant". |
| Owner routing | research-04 G5 | `owner` (department) per control |
| Crosswalks | research-04 G6, FM-2 | `mapsTo[]`, each with `source` and `sourceDate`. A mapping without both is `[UNVERIFIED]`. |
| Runnable checks | research-04 G7 | `checks[]`: `{kind: glob \| regex \| json-path \| script, …}`. Each is run by the kernel check runner and yields evidence, never a verdict. |
| Evidence scope | research-04 G8 | `repoObservable`: `full`, `partial` or `none` |
| Validator data | research-03 §6 | a `data` block, for example `invoice.requiredFields[]`, `invoice.mandatoryMentions[]`, `invoice.numbering`, `einvoicing.{segments, format[] with validity windows, channel, issuedWhen, rejectionModel}`, `reporting`, `records` (retention as a **pointer**, never a year count), `revenueFramework[]`, `identifiers` |
| Dated change | research-03 §6 | `changes[]`: dated upcoming changes such as ViDA stages, the FatturaPA schema windows and the UK roadmap, each with its source |
| Rates | research-03 §6 | `rateTableSource`: a pointer to the authority or a user-maintained table with `effectiveFrom` and `effectiveTo`. **No rate value is ever shipped.** |
| Adoption facts | research-04 G2, FM-8 | new profile namespaces `adopts.*` (for example `adopts.iso27001`, `adopts.soc2`, `adopts.pci-dss`) and `site.*`. A voluntary standard never loads with `always: true`. |
| New themes | research-04 G1 | `tax`, `accounting`, `employment`, `marketing`, `quality`, `continuity`, `integrity`, `environment`, `health-safety`, `service`, `project` |

**Control IDs** follow `std-<standard>-<edition>-<clause>-<short>`, for example
`std-iso27001-2022-a8-25-sdlc`. Existing `gbl-*`, `eu-*` and `it-*` IDs are never renamed. They are
linked through `mapsTo`.

**The loader moves into the kernel.** `foundry-core/lib` gains pack discovery for every enabled
plugin's `packs/` directory, `parent` resolution and the check runner. That lets
`foundry-accounting`, `foundry-standards` and `foundry-legal` all ship packs without a cross-plugin
dependency. The `compliance-engine` agent keeps reading packs through that loader.

**The check runner** executes `checks[]` and standalone `scripts/*.mjs` checks, enforces the exit
codes 0/1/2, and writes `check-result.v1`.

**Not possible under zero dependencies:** schema validation of FatturaPA XSD, UBL/CII or Peppol
Schematron.

- Node has no XML parser. There is no `node:xml` (research-03 L-01, checked on Node 26.13.1).
- Formal conformance belongs to the official validator, the SdI, a Peppol access point or a Tier 1
  connector.
- Foundry checks the **invoice-intent** CSV or JSON before rendering. Checking the rendered XML is
  in [§9](#9-not-now).

### 4.8 Shared standard-library parsers (M10)

Four of the five research briefs need the same parsers. Each is written once in
`foundry-core/lib/parse/` **(new)**:

| Parser | Notes |
|---|---|
| RFC 4180 CSV | quoted fields, CRLF |
| INI / `.inf` | UTF-16LE with BOM and UTF-8, because the encoding of `secedit` output is `[UNVERIFIED]` |
| `properties` | — |
| restricted YAML subset | indentation maps and lists only. Anchors and flow maps return `could-not-measure`. |
| XML / plist tokenizer | not a validator. Binary `bplist00` returns `could-not-measure`. |
| OpenStep `project.pbxproj` tokenizer | — |
| sshd config semantics | `Include` globs in lexical order, first value wins, `Match` scoping (research-02 C15, `high`) |
| IPv4/IPv6 CIDR arithmetic | — |
| business calendar | a user-supplied holiday file, because the standard library has none |

Every parser is fixture-tested on CRLF and BOM input, on all three operating systems.

### 4.9 Scale profiles: solo, SME and enterprise (M16)

The five existing **context** profiles stay unchanged: `angular-spring-enterprise`, `oss-library`,
`pa-italia`, `startup-mvp` and `full`. Their names are public surface. M16 adds an orthogonal
**scale** axis:

```bash
foundry.mjs profile startup-mvp --scale solo        # (new flag)
```

It is stored as `config.json` `scale` **(new key)**. Derived from research-03 §8 and extended to the
technical domains:

| Dimension | `solo` | `sme` | `enterprise` |
|---|---|---|---|
| Domain checks | warn | gate on accounting, invoice and security checks; warn on marketing | gate everywhere |
| Tier 2 actions | per-action confirmation | confirmation **and** a mandatory ledger row | two-person rule: preparer ≠ approver, the Revlon manual-journal deficiency (research-03 C-14, `high`) |
| Packs loaded | home country plus the markets sold into | the same, plus subdivision packs as nexus facts become known | every pack for every legal entity, multi-framework |
| Accounting | local-GAAP pointer | local GAAP, plus IFRS if the group requires it | IFRS or US GAAP with a performance-obligation register |
| HR checks | off unless hiring | job ads, onboarding, offboarding | plus the AI Act Annex III(4) screening flag and pay-transparency reporting |
| Vendor register | optional | required, with the renewal sweep | required, with DORA register fields when `org.financial-entity` |
| Security | engagement gate, host checks warn | plus detection linting | plus period-locked evidence and an audit-trail export |
| Merged roles | sales and support may share one owner | separate owners | separate owners with segregation of duties |

### 4.10 Connector tiers (M17)

| Tier | When | Mechanism |
|---|---|---|
| 0 | always | repository files plus the §2.3 checks |
| 1 | an MCP server is present and healthy (M07 `doctor`) | live reads. A check fed by a connector records which connector it used and when it read. |
| 2 | any connector tool whose name matches the outward or irreversible class in `foundry-core/data/outward-tools.json` **(new; data, not code)**: create, update, delete, send, post, publish, pay, refund, transfer | a `PreToolUse` gate on `mcp__.*` returns `ask`, plus an action-ledger row. Under `scale: enterprise` it additionally needs an approver distinct from the preparer. |

Two things are verified by a spike in M17:

- whether a `PreToolUse` matcher accepts a regex over `mcp__` names;
- what `ask` does in headless `claude -p` mode. `defer` is print-mode-only and ignored when it is
  not alone in a batch (`AUTHORING.md` §1.5). The fallback is `deny`, with a reason that says how
  to confirm.

Stripe's own MCP server already marks refunds and money movement "Human confirmation", separate
from the client's approval setting (research-03 C-28, `medium`). Vendors without such a server-side
confirmation still need the client-side gate.

Which connectors exist, and what each one can read or change, is catalogued separately in §4.13
(M70). The tier rules above apply to every row of that catalogue unchanged.

### 4.11 Contracts this roadmap adds

None of them edits an existing one.

| Contract | Milestone | Usage evidence required before 1.0 (E9) |
|---|---|---|
| `check-result.v1` | M11 | produced by a real run of the check runner on an external project |
| `pack.v2` (format) | M12 | at least one `tax` pack, one `standard` pack and one `jurisdiction` pack loaded by a real assessment |
| `strike.v1` | M13 | records from a real wave, reviewed for theatre (M14) |
| `signal.v1` | M15 | signals dispositioned by an orchestrator wave on a real project |
| `change-impact.v1` | M15 | one real pricing or market change carried through to closure |
| `engagement.v1` | M34 | one real authorized engagement, with the ledger rows |

The 5 + 3 open verdicts from 2026-10-29 (`v2` candidates `adr`, `estimate`, `requirement`, `risk`
and `tracker-item`, plus non-breaking additions to `finding`, `review` and `plan`) are decided in M63.

Revision 2c adds no row either: the standards catalogue and the flow register (§4.14) are data
files checked by tests, like `connectors.json`, and every record they point at uses an existing
contract. Revision 2b adds no row. If the M69 spike shows that a `usage.v1` contract is needed, its row and
its E9 evidence land in the same patch (§4.12).

### 4.12 Models and tokens: Foundry's own consumption (M68, M69)

**Why this is kernel work.** Every agent Foundry ships names a model and an effort, and every
session Foundry runs spends tokens. Today Foundry **declares** both and **measures** neither. This
section is about Foundry's own handling inside Claude Code. It is not about the products users build,
which `foundry-ai` and `foundry-economics` already cover.

**Measured baseline (2026-11-29).** Each figure carries the command or file that produced it.

| Fact | Figure | Command or source |
|---|---|---|
| Agents that declare `model:` | 81: 38 `opus`, 41 `sonnet`, 2 `haiku` | `grep -h '^model:' plugins/*/agents/*.md \| sort \| uniq -c` |
| Model values the validator accepts | `sonnet`, `opus`, `haiku`, `fable`, `inherit`, and any string that starts with `claude-` | `scripts/validate-assets.mjs` (`MODELS`, plus `/^claude-/`) |
| Effort values the validator accepts | `low`, `medium`, `high`, `xhigh`, `max` | `scripts/validate-assets.mjs` (`EFFORTS`) |
| Routing rules in `AUTHORING.md` §2 | 4 rows, using `haiku`, `sonnet` and `opus` only. No row for `fable`, and no rule for `inherit` or for a pinned full id | `AUTHORING.md` §2 |
| Accepted model forms with a routing rule | **3 of 6** (`sonnet`, `opus`, `haiku` have one; `fable`, `inherit` and `claude-…` do not) | the two rows above |
| How `foundry tokens` and MCP `token_report` count | an **estimate** at about 4 characters per token; the CLI itself says so and points to `/cost` and `/usage` for billed usage | `plugins/foundry-core/lib/foundry.mjs` `estimateTokens`; `node plugins/foundry-core/bin/foundry.mjs tokens` |
| Always-loaded plugin surface | about 19,650 tokens of plugin surface added to every session. This figure is **estimated** by the same function, not measured | `node plugins/foundry-core/bin/foundry.mjs tokens` |
| Event kinds that record billed usage or the model that ran | **0**. The kinds Foundry writes today (`subagent_return`, `memory_search`, `blackboard_write`, `gate_blocked`, `session_end` and others) record neither | `grep -rhoE "kind: ?'[a-z_]+'" plugins/foundry-core/` |
| Hook files that register `PreModelSwitch` or `PostModelSwitch` | **0**. Both events are documented in `AUTHORING.md` §1.5 | `grep -rln ModelSwitch plugins/*/hooks/ \| wc -l` |

**What already exists, and is built on rather than duplicated:**

- the `foundry-core` skill `token-budget`: where tokens go, and which levers move the number;
- the `foundry-economics` agent `ai-cost-controller` and skill `ai-spend-report`: cost attribution.
  Prices come only from `.foundry/economics/pricing.json`. A missing price prints `<<UNPRICED>>`,
  and a price whose `asOf` is older than 90 days is flagged. That file does not exist in this
  repository today, so every cost Foundry could compute here is unpriced.

M68 and M69 add a registry, a policy, an audit and measurement. They **never** add a second price
source or a second cost report. Money stays in `foundry-economics`; this section emits tokens.

**Five layers:**

| Layer | Artifact | Milestone | Prevents |
|---|---|---|---|
| 1. Registry | `plugins/foundry-core/data/models.json` **(new; data, not code)** | M68 | an alias, a model id or a retirement date asserted from memory |
| 2. Policy | `AUTHORING.md` §2 extended; a `models` block in `profiles/scales.json` (M16) | M68 | a model chosen by habit, or a profile that quietly weakens verification |
| 3. Audit | `foundry models audit` **(new)** | M68 | drift between the declared model and effort and the agent's work class |
| 4. Accounting | `usage` and `model_switch` events; `estimated` or `measured` labels | M69 | an estimate reported as a measurement |
| 5. Budgets | `tokenBudgets` in `config.json` **(new key)** per wave and per workflow | M69 | spend that grows with no warning |

**The registry's rules.** Each entry in `models.json`:

- names an alias or a full model id in the form Claude Code accepts it, the alias's resolution
  **only where a source documents it**, and a retirement date **only where the vendor publishes
  one**;
- carries `source` (a code.claude.com or vendor documentation URL, or the binary version it was read
  from), `checkedOn` and `expires`, following §2.3;
- holds **no price**. Prices stay in `pricing.json`, which `foundry-economics` owns;
- holds **no capability claim**: no "best at", "faster" or "supports X" text. Effort support per
  model is recorded only when the spike finds a documented source. Otherwise it is `unknown`.

**The work class.** Agents do not declare a work class today. M68 adds
`plugins/foundry-core/data/agent-classes.json` **(new; data)**, which maps each agent to one row of
`AUTHORING.md` §2. It is seeded from the current declarations and reviewed by hand. An agent with no
entry is reported as `could-not-measure`, never as clean.

**Routing policy (M68).** `AUTHORING.md` §2 gains rules decided by evidence, not by assumption.
Each rule below is a **proposal** until the spike and the M13 dataset settle it:

- **`fable`.** The validator accepts it today with no guidance. It gets a routing row only after
  eval evidence on the M13 dataset shows which work class it serves. Until then the rule is: declare
  it only with a one-line justification and an eval run id.
- **`inherit`.** The agent takes its caller's model. Proposed rule: never for the
  adversarial-verification class, because the caller's model is not under the agent's control.
- **Pinned full ids (`claude-…`).** Proposed rule: allowed only with a `models.json` entry, so the
  audit can report a pin whose model has been retired.

**Scale-profile overrides (link M16).** `profiles/scales.json` may carry a `models` block, for
example to lower cost under `solo`. Two invariants hold whatever the block says:

1. **No override can change the model or the effort of the adversarial-verification class**
   (`opus` with `xhigh` in `AUTHORING.md` §2 today). `foundry models audit` exits 1 on any profile
   that tries, and `doctor` reports it. A setting never silently weakens a gate.
2. Every override in effect is shown by `doctor` and by the session-start line, together with the
   profile that set it.

**Eval before change (link M13).** Changing `model:` or `effort:` on an agent in a gated class needs
an `llm-evaluator` eval diff on the M13 frozen dataset. The gated classes are adversarial
verification and the `opus` synthesis row. The run id and the dataset version are recorded in
`plugins/foundry-core/data/model-change-evals.json` **(new; data)**.
`foundry models audit --diff <base>` lists every such change since `<base>` and exits 1 when a
change has no recorded run.

**Accounting (M69).**

- **Source.** Whatever the spike confirms. There are two candidates, and **both are unverified**:
  Claude Code's OpenTelemetry metrics export, and usage fields in session transcripts. Neither is
  assumed to exist, to be stable across releases, or to attribute usage to a subagent. The adapter is
  standard-library Node. If a source needs a network collector, Foundry reads only that collector's
  file output.
- **Events.** Two new kinds in `.foundry/metrics/events.jsonl`:
  - `usage`: counts only, namely the token counts the source exposes, the session id, the agent
    type and the model id exactly as the source reports it;
  - `model_switch`: from, to and the time.

  Both are written through a key allowlist. They never hold prompt text, response text or tool
  arguments. **Counts, never content.**
- **Labels.** Every figure that `foundry tokens` and `token_report` print carries `estimated` or
  `measured`. With no measured source configured, every figure is `estimated` and the output says
  why. An unlabelled figure is a defect.
- **Cache-read ratio.** Cache-read tokens ÷ all input tokens, per session. It is printed only when
  the source exposes cache counts. Otherwise it is `could-not-measure`, never `0`.
- **Model switches.** A record-only `PostModelSwitch` hook writes `model_switch`. Whether a switch
  invalidates the prompt cache is a **spike question**. The cache-invalidation notice is shown only
  if the spike confirms that it does.
- **Budgets.** `tokenBudgets` per wave and per workflow, with `warn` as the only behaviour that is
  certain to ship. A warning is a field on the existing `session_end` event, not a third kind. `stop` ships only if the spike shows that a hook can reliably stop a running wave
  or workflow, in interactive **and** headless mode. Otherwise configuration validation **rejects**
  `stop` with a message. It is never accepted and then ignored.
- **Cost.** Usage × `pricing.json`, computed by the existing `ai-spend-report` skill. No price
  means `<<UNPRICED>>`, never zero.

**Contract.** This revision adds none. If the spike shows that usage records must cross an agent
boundary, for example to `ai-cost-controller` through the blackboard, M69 adds `usage.v1` as a new
file in `plugins/foundry-core/schemas/`. Only kernel schemas are validated (`fact-0015`). Its §4.11
row, with the E9 evidence it needs, lands in the same patch.

**Relation to M66.** The `foundry-office` event stream may display `usage` and `model_switch`
events when they exist. This is not a dependency in either direction, and M66's own allowlist and
redaction rules govern what it records.

**Spike questions.** Each is answered against code.claude.com or the Claude Code binary before the
milestone builds on it, and recorded as a `fact.v1` of type `constraint` through `memory_write`.
None is assumed here.

For M68:

1. How Claude Code resolves each alias (`sonnet`, `opus`, `haiku`, `fable`), and whether that
   resolution is published or only observable.
2. Whether an agent's `model:` frontmatter can be overridden by the caller of a subagent, by a
   workflow or by a session setting, and which one wins.
3. What `inherit` resolves to for a subagent started from a workflow, compared with one started
   from the main session.
4. Which effort levels each model accepts, and what happens when an agent declares one that its
   model does not accept.
5. The `PreModelSwitch` payload fields, and whether its decision can block a switch.

For M69:

6. Whether an OpenTelemetry metrics export exists, what its metric names are, and whether it
   attributes usage to a subagent.
7. Whether session transcripts carry usage fields, what they are called, and whether they are stable
   across releases.
8. The `PostModelSwitch` payload, and whether a model switch invalidates the prompt cache.
9. Whether any hook can stop a running wave or workflow when a budget is exceeded, in interactive
   mode and in headless `claude -p` mode.
10. Whether cache-read and cache-write counts are exposed at all.

**M69 spike answers, recorded 2026-11-30** from https://code.claude.com/docs/en/monitoring-usage.md
(read 2026-11-30) and the Claude Code 2.1.332 binary (metric registration and attribute allowlist
read out of the binary the same day). Nothing is implemented; the M69 boxes stay open.

- **Q6 — answered 2026-11-30 from the docs page and the binary.** The export exists, opt-in with
  `CLAUDE_CODE_ENABLE_TELEMETRY=1` and `OTEL_METRICS_EXPORTER` / `OTEL_EXPORTER_OTLP_*`. Metric
  names: `claude_code.token.usage` (unit `tokens`, attribute `type` = `input`, `output`,
  `cacheRead`, `cacheCreation`), `claude_code.cost.usage` (USD), `claude_code.session.count`,
  `claude_code.lines_of_code.count`, `claude_code.pull_request.count`, `claude_code.commit.count`,
  `claude_code.code_edit_tool.decision`, `claude_code.active_time.total`. Attributes in the 2.1.332
  allowlist include `model`, `query_source` (`main`, `subagent`, `auxiliary`,
  `plugin_model_complete`, `plugin_model_classify`), `effort`, `speed`, `agent.name`, `skill.name`,
  `plugin.name`, `marketplace.name`, `mcp_server.name`, `mcp_tool.name`. So usage **is**
  attributable to a subagent and to a plugin. Caveats from the docs: names were redacted before
  2.1.273, and `plugin_model_*` requests are counted only from 2.1.324, so totals step up there.
  Events (`api_request` with token and cache counts) go to the logs exporter.
- **Q7 — not answered.** No page read documents transcript usage fields; [UNVERIFIED]. The OTel
  export is the documented source.
- **Q8 — partly answered from the 2.1.332 binary.** `PostModelSwitch` carries the common fields plus
  a switch source (`command`, `picker`, `sdk`, `auto`, `resume`). Whether a switch invalidates the
  prompt cache: not answered.
- **Q9 — not answered.** Nothing read shows a hook that can stop a running wave or workflow; `stop`
  stays unshipped as this section requires.
- **Q10 — answered 2026-11-30 from the docs page and the binary.** Yes: `cacheRead` and
  `cacheCreation` values of `type` on `claude_code.token.usage`; the docs add
  `cache_creation_5m_tokens` and `cache_creation_1h_tokens` on the `api_request` event.

### 4.13 Connector catalogue (M70)

M17 decides **how** a connector call is gated (§4.10). M70 records **which** connectors Foundry
knows about, what each one is, what it can read, what it can change, and what happens without it.
The catalogue is `plugins/foundry-core/data/connectors.json` **(new; data, not code)**.

**Nothing about any server is asserted here.** Whether an official or community MCP server exists
for a platform, how it authenticates, and which tools it exposes are all **research questions**,
answered in M70 with a `source` and a `checkedOn` date. One local observation is recorded, and it is
labelled as such: this machine has an MCP server named `analytics-mcp` that exposes GA4 read tools,
such as `run_report`, `run_realtime_report` and `get_account_summaries`. **Its provenance is
unverified.** It is not evidence that an official server exists.

**Fields of each entry:**

| Field | Meaning |
|---|---|
| `id` | a stable key, for example `google-search-console` |
| `provider` | the platform owner |
| `server` | `official`, `community`, `none` or `unknown`, with `source` and `checkedOn` |
| `auth` | the authentication model the server documents, or `unknown` |
| `readTools` | Tier 1 tool names, as read from the server |
| `outwardTools` | Tier 2 tool names. Each must also be matched by `outward-tools.json` (M17), or be added to it |
| `irreversible` | the subset of `outwardTools` that cannot be undone, such as a store release or a review submission |
| `credentials` | where the credential is expected to live, always outside the repository, and the file shapes `secret-hygiene` must flag |
| `personalData` | whether reads can return personal or user-level data |
| `privacyNote` | the `privacy-engineer` note, with `reviewedBy` and `checkedOn`; required when `personalData` is not `none` |
| `searched[]` | for every `unknown` field, the sources searched and when |
| `consumers` | the milestones that use it |
| `status` | `requested` (named by the maintainer) or `proposed` |
| `expires` | following §2.3 |

**Requested connectors.** These four are in M70's measure.

**1. Google Search Console.** Consumer: M25 (the SEO lint on built HTML, compared with what the
search engine reports for the same URLs).

- *Server.* Open: official, community or none.
- *Auth.* Open.
- *Read tools.* Open. M25 wants indexing status and search performance for the site's own URLs.
  Whether any server exposes them is the question.
- *Outward tools.* Open. Any sitemap submission, URL removal request or property change would be
  Tier 2.
- *Privacy.* Open: whether reported query strings can contain personal data. `privacy-engineer`
  reviews the entry before any consumer check stores anything derived from it.

**2. Google Analytics (GA4).** Consumer: M25 (the UTM checks, compared with the campaign tag values
the property actually received; the case-sensitivity warning in M25 is the motivating case).

- *Server.* Open. The local `analytics-mcp` observation above is recorded with provenance
  `unknown` until the research establishes it.
- *Auth.* Open.
- *Read tools.* The observed names are read-class. Whether that server, or any other, also exposes
  write tools is open.
- *Outward tools.* None observed. Any administrative change, such as properties, key events or
  links, would be Tier 2.
- *Privacy.* Analytics reports can describe the behaviour of identifiable or pseudonymous users.
  Foundry records **counts and check outcomes, never report rows**. `privacy-engineer` reviews the
  entry, and the M25 consent-basis check applies to any segment the data describes.

**3. Google Play Console.** Consumers: M51 (K-A1's target API, compared with the live tracks) and
M54 (track status, staged rollout fraction, listing fields for K-X1).

- *Server.* Open.
- *Auth.* Open. If the server needs a service-account key file, that file never enters the
  repository (`secret-hygiene`).
- *Read tools.* Open.
- *Outward tools.* Open. Publishing a release, changing a staged rollout fraction and editing the
  store listing would be **Tier 2, irreversible class**. A Play staged rollout has no rollback
  (M-50, `high`), so the gate treats these as irreversible whatever the server says.
- *Privacy.* Open: whether user reviews or crash data reachable through the server carry user
  content. Counts only.

**4. Apple Developer Program and App Store Connect.** Consumers: M52 (build processing and export
compliance state) and M54 (metadata field values for the K-X1 byte limits, submission state).

- *Server.* Open.
- *Auth.* Open. If the server needs a `.p8` private key, that key never enters the repository
  (`secret-hygiene`).
- *Read tools.* Open.
- *Outward tools.* Open. Submitting a version for review, releasing a version, changing a phased
  release and editing metadata would be **Tier 2, irreversible class**. Certificate and
  provisioning-profile operations, if exposed, are treated as Tier 2 irreversible until the research
  shows otherwise.
- *Privacy.* Open: whether tester lists or customer reviews are reachable. Any tester list is
  personal data. Counts only.

**Proposed connectors.** Until revision 2i these stayed outside M70's measure. **D56 accepted all seven**
(HubSpot, Zendesk, QuickBooks, Google Ads, Merchant Center, Stripe, Bing Webmaster Tools): they are
inside M70's measure, each through the research questions of this section. Being listed verifies
nothing about a connector.
Each row says why it is relevant to a planned milestone. All of their server, auth, read and
outward fields are open, exactly as for the four above.

| Proposed connector | Why it is relevant | Consumers | Tier 2 candidates | Privacy note |
|---|---|---|---|---|
| Google Ads | campaign final URLs carry the tags the M25 UTM checks lint | M25 | budget, bid and campaign status changes, because they move money | audience lists are personal data |
| Google Merchant Center | product prices and availability are touched by §6 change event 1 (pricing change) | M24, M25 | product and feed edits | open |
| Stripe | refunds and money movement already route through Tier 2 (M27); research-03 C-28 (`medium`) says Stripe's own server marks refunds "Human confirmation" | M18, M27 | refunds, payouts, transfers | customer and payment data; `privacy-engineer` review |
| Bing Webmaster Tools | a second search engine for the same M25 SEO comparison | M25 | sitemap submission, URL removal | as Search Console |
| HubSpot | already named by research-03 as K-02 (read and write scope contradict) | M24 | open, per K-02 | CRM contacts are personal data |
| Zendesk | already named by research-03 as K-03 (MCP availability unknown) | M27 | ticket replies, macros | tickets carry customer content |
| QuickBooks | already named by research-03 as K-04 (whether the server is official) | M18 | journal entries, invoices | financial and customer data |

**Behaviour that holds for every entry:**

- **Detection.** `doctor` reports each entry as `configured` (an MCP server mapped to the entry is
  present and healthy, using M07), `absent`, or `could-not-measure` (no MCP configuration could be
  read). Server names are chosen by the user, so the mapping comes from `config.json`
  `connectors.map` **(new key)**, plus the server names the entry records. A name match alone never
  makes a connector `official`.
- **Credential hygiene.** Credentials live outside the repository. A kernel check called by the
  `secret-hygiene` skill flags, from the first release, any `.p8` file and any JSON file holding a `private_key` field, because both are
  key material whatever the provider. The provider-specific shapes are added once the research
  confirms each auth model.
- **Privacy.** Every entry with `personalData` other than `none` has a recorded `privacy-engineer`
  note before a consumer check may store anything derived from it. Checks store counts and
  outcomes, never rows.
- **Tier 0 fallback.** Every consumer check has a Tier 0 path: repository files, or a dated export
  the user supplies under §2.3. It records the tier and the connector it used, as §4.10 already
  requires. With no connector and no export, it exits `2`, never `0`.
- **Outward actions.** Every `outwardTools` name is gated by M17. Every `irreversible` name is
  additionally confirmed per action under every scale, and under `scale: enterprise` it needs an
  approver distinct from the preparer (§4.9).

**Research questions for M70.** These are answered per connector, each with `source` and
`checkedOn`, and each official or community claim is checked by `evidence-verifier`:

1. Does an official MCP server exist? If not, a community one? Who publishes it, and where is it
   maintained?
2. What authentication does it use, and where does the credential live?
3. Which tools are read-class?
4. Which tools are outward-class, and which of those are irreversible?
5. What personal data can a read return, and does the vendor's terms of service permit automated
   access of this kind?

### 4.14 Standards in practice: from assessment to day-to-day flows (M71–M81, revision 2c)

**Where this lands.** Unlike §4.1–§4.13, this work does **not** land in `foundry-core` before the
domain phases. It lands in `foundry-standards` (scaffolded by M55, §3.3), in Phase 5, after the
department plugins of Phase 2 and the host and security plugins of Phase 3 exist, because it wires
their checks into flows. M73, the code-side flows, is the exception: revision 2c-a moved it to Phase 1
(D17). The kernel gains one directory in the `.foundry/` on-disk layout, `.foundry/ims/` (D19,
§4.14.2), which is public surface (§2.1). It gains no contract, no hook event, no CLI subcommand, no
`config.json` key and no field in `pack.v2`.

**The gap it closes.** M55–M62 **assess**: an adopted standard loads an edition-pinned `pack.v2`
pack, and the check runner writes `check-result.v1` evidence per control. Nothing helps an
organisation **implement** a standard in the way it works every day, and the packs cover only the
standards research-04 read. The maintainer asked for both (2026-12-05): "a section on ISO standards
and on how to implement them in all business flows and in the code-side flows", then "all standards
in all domains". Revision 2c answers with four mechanisms, each implemented once:

1. **A standards catalogue** (§4.14.1, M71). Every standard Foundry knows about, in every domain,
   as dated data. "All standards" is met by the catalogue, never by one milestone per standard.
2. **An integrated management system core** (§4.14.2, M72). The clauses that every ISO management
   system standard shares are implemented once and reused by every adopted standard.
3. **Evidence by construction** (§4.14.3). Each flow leaves the record an auditor asks for as a
   by-product of doing the work through Foundry, not as a separate compliance task.
4. **A flow register** (§4.14.4, M73–M79). Domain → flow → control → evidence → owner, as data,
   checked by a script.

Certification readiness (M80) and edition watch (M81) consume all four.

**What it never does** (unchanged from §10 and `fact-0006`):

- Foundry prepares evidence. It **never certifies, attests or declares compliance**. A flow with all
  its records present reports `evidence-complete`, not "compliant" (the state set is in §4.14.4).
  The one place the word appears is the `status` of a `compliance-check.v1` record that the
  existing compliance engine writes per control (the I7 sweep); it is passed through unchanged,
  with its disclaimer, and never summarised into an organisation-level claim.
- Absence of evidence is never compliance. A missing record is a gap (exit 1); an unreadable one is
  `could-not-measure` (exit 2).
- A guidance standard never produces "non-compliant" (§4.7 `normative: guidance`).
- No standard text is reproduced beyond the quotation limit below (§2.6 rule 2, D20). Catalogue
  rows, flow rows and pack controls carry standard numbers, clause or control identifiers, a
  paraphrase at principle level, and at most one short attributed quotation.

#### 4.14.1 The standards catalogue (M71)

`plugins/foundry-standards/data/standards-catalogue.json` **(new; data, not a contract)**. One row
per standard, with the same evidence rule as the connector catalogue (§4.13): every value carries a
`source` and a `checkedOn` date, or is `unknown` with the sources searched (`searched[]`), the
search's `checkedOn` and the open question. A bare `unknown` does not count.

| Field | Meaning |
|---|---|
| `id` | stable, for example `iso-27001`, `nist-csf`, `w3c-wcag` |
| `publisher` | ISO, ISO/IEC, IEC, IEEE, CEN/CENELEC, ETSI, NIST, OWASP, CIS, W3C, PCI SSC, AICPA, IFRS Foundation, COSO, ISACA, the EU legislator, … |
| `number` | the designation only, for example `ISO/IEC 27001` |
| `edition` | the edition as read on the publisher's catalogue, with `source` and `checkedOn`, or `unknown` |
| `class` | one of five, below |
| `certifiable` | one of five, below, with its own `source` and confidence |
| `domains[]` | from the domain list in §4.14.5 |
| `owner` | the department that typically owns it (model-derived, `medium` unless a source says otherwise) |
| `repoObservable` | `full`, `partial` or `none`, the same vocabulary as `pack.v2` |
| `pack` | `none` with a reason, `planned:<milestone>`, or `shipped:<packId>` |
| `flows[]` | flow IDs from §4.14.4 that implement it |
| `legalLinks[]` | `law` rows only: `<packId>#<controlId>` links into `foundry-legal` packs (D21) |
| `watch` | `{stage, nextEdition, checkedOn}` as in `pack.v2` (§4.7) |
| `expires` | when the row must be re-read (M81) |

**Class.** What kind of document it is decides what Foundry may say about it:

| `class` | Meaning | What Foundry may report |
|---|---|---|
| `mss` | a management-system standard with requirements (ISO Harmonized Structure) | evidence state per clause and per control; the M72 core applies |
| `requirements` | requirements that are not a management system (a control catalogue, a verification standard, a technical specification) | evidence state per requirement |
| `guidance` | guidelines, codes of practice, vocabularies | coverage of the guidance as `review` or `undetermined`; **never** "non-compliant" |
| `framework` | a non-normative framework, maturity model or profile (NIST CSF, COBIT, ITIL, COSO, SAMM, CIS Controls) | the organisation's own declared profile or target, checked against itself |
| `law` | a statute or regulation | **a link only (D21).** Law stays in `foundry-legal` jurisdiction packs (M30, M62). A `law` row carries `legalLinks[]`, each a `<packId>#<controlId>` that exists in a loaded `foundry-legal` pack, or `pack: none` with the reason that no legal pack covers it yet. The catalogue never duplicates a legal control and never holds a check for one. |

**Certifiable.** Who, if anyone, can say the organisation conforms:

| `certifiable` | Meaning |
|---|---|
| `certification` | an accredited certification body certifies against it |
| `attestation` | a licensed practitioner issues an attestation report (SOC 2 is an attestation, not a certificate; M57) |
| `assessment` | a qualified assessor assesses against it (PCI DSS by a QSA or a self-assessment questionnaire; ISO/IEC 330xx process assessment) |
| `self-declared` | conformance is claimed by the organisation itself (WCAG conformance claims, OpenChain-style self-certification) |
| `none` | nobody certifies against it; the ISO FAQ says this of 27002 [R-ISO-27002] |

A wrong `certifiable` value is the most dangerous error the catalogue can make, because it tells a
user they can, or cannot, be certified. Every value not taken from a publisher page is marked
`[UNVERIFIED]` until M71 reads it (R23). Today that is every value except two read at S1 or S2:
27002 `none` (ISO FAQ) and SOC 2 `attestation` (AICPA, M57).

**What rows produce.** A row with `pack: none` still appears in `standards-list.mjs` and in the
gap analysis (M80) as "catalogued, no checks; evidence lives outside Foundry", so a user is never
told that a standard Foundry has not encoded is satisfied. A row may be promoted to a pack only when
at least one control is `repoObservable` `full` or `partial`, or when a flow in §4.14.4 needs it.

**Quotation limit (maintainer decision D20).** A catalogue row, flow row, pack control, template
or generated document may quote standard text only under all of these rules, which
`catalogue-lint.mjs` (M71) enforces on Foundry's data files and M80 enforces on generated
documents:

- at most **25 words** per quotation, inside quotation marks;
- at most **one** quotation per row, control or template heading;
- at most **10** quotations from any one standard per file;
- each quotation is followed by its attribution: designation, edition and clause or control
  identifier, for example `(ISO/IEC 27001:2022, 6.1.3)`;
- never a whole clause or sub-clause, even a short one; never a table, figure, note, example or
  list, in whole or in part beyond one item; never a defined term's definition in full;
- never the text of a standard whose terms forbid it (CIS Benchmarks, R8), and never a
  quotation copied from a source other than the user's or the maintainer's licensed copy.

Whether this limit is enough under each publisher's terms is not settled by this file. R19 stays
open, and the `licence-analyst` verdict in M71 can lower the limit but never raise it.

**Legacy and the long tail.** The catalogue is how "every standard" stays sized: adding a standard
is a data row with a source, reviewed by `evidence-verifier`, not a milestone. Sector-specific
standards (medical devices, automotive, industrial control, food, aerospace) are in §9 until a
real user (E1) needs one.

#### 4.14.2 One integrated management system for every adopted standard (M72)

ISO 9001, 14001, 45001, 50001, 22301, 20000-1, 27001, 27701, 42001, 37001 and 37301 all follow the
ISO Harmonized Structure, clauses 4–10 (research-04 §3; the skeleton wording is
`[UNVERIFIED — S6, verify against ISO/IEC Directives Part 1, Consolidated ISO Supplement, Annex SL,
Appendix 2]`, exactly as M56 carries it). An organisation that adopts two of them must not keep two
management reviews, two internal audit programmes and two corrective-action logs. M72 implements the
shared part **once**, and every adopted `mss` row reuses it through `mapsTo`.

The nine shared elements, with the Foundry mechanism that already exists or that M72 adds. Clause
numbers are identifiers only; the description is Foundry's own paraphrase.

| # | Element (HS clause, `[UNVERIFIED]` numbering) | Record an auditor asks for (research-04 MSS-core, `medium`) | Foundry mechanism | Status today |
|---|---|---|---|---|
| I1 | Context and scope (4) | scope statement, interested parties, boundaries | `ims.json` **(new)**: scope, sites (`site.*` facts), legal entities, adopted standards (`adopts.*`), excluded areas with reasons | missing |
| I2 | Leadership and policy (5) | approved, dated policies with an owner | policy files with front matter `owner`, `approvedBy`, `approvedOn`, `reviewBy`; swept by `foundry-business/scripts/review-due.mjs` | sweep exists; front-matter check missing |
| I3 | Risks and opportunities (6.1) | risk assessment and treatment records | the `risk.v1` register and the `risk-review` skill; risk-register lint shared with M59 | `risk.v1` exists; lint in M59 |
| I4 | Objectives and planning (6.2) | objectives with measures, owners, dates | `okr-lint.mjs` (M32) pointed at IMS objectives; `decision-steward` measures outcomes | M32 |
| I5 | Documented information and its control (7.5) | versioned, approved, reviewed documents | git history is the version record; `last_reviewed`-style review dates; a check that every IMS document has owner, approver and a review date not in the past | partly (site pages only, M02) |
| I6 | Competence and awareness (7.2, 7.3) | competence requirements per role and evidence | `competence.csv` **(new)**: role → required competence → evidence reference → `expires`. `repoObservable: partial`: the row exists or not; the evidence itself is usually outside the repository and is `undetermined` with an `ask:` | missing |
| I7 | Internal audit (9.2) | audit programme, audit reports, auditor independence | `audit-programme.json` **(new)**: area, adopted standard, frequency, last and next audit, auditor; a check that the auditor is not the owner of the area audited (an independence principle of audit guidance; that ISO 19011:2026 keeps it is `[UNVERIFIED]`, only its edition was read); the audit itself is a `foundry-compliance-sweep` run that writes `compliance-check.v1` per control and a `review.v1` | sweep exists; programme missing |
| I8 | Management review (9.3) | dated minutes covering the required inputs, with decisions and actions | a management-review record template whose input headings are Foundry's own labels mapped to the clause identifier; a check that every required input heading is present, every decision is a `decision` fact (`memory_write`) and every action is a tracker item with an owner and date | missing |
| I9 | Nonconformity, corrective action, continual improvement (10) | NC log with correction, root cause, corrective action and effectiveness check | tracker items labelled `nonconformity` (`tracker-item.v1` through `tracker-operator`); a check that each closed one carries a root cause, a corrective action and an effectiveness-check date; the `postmortem` skill is the root-cause path | tracker exists; NC fields missing |

These records live in **`.foundry/ims/`** in the user's project (maintainer decision D19). The
directory is tracked in git, unlike `.foundry/scratch/`, `.foundry/metrics/` and
`.foundry/blackboard/`, because the records are evidence and git history is their version record
(I5); `foundry init` must not add it to `.gitignore`, and a test asserts it. They are project
records, like `vendors.csv`. They are **not** a fifth memory tier (`AUTHORING.md` §3): nothing in
`.foundry/ims/` is loaded into context or indexed by `memory_index`, and Foundry's own memory keeps
only the `decision` facts that management review produces. A project that keeps these records in a
GRC tool points Foundry at an export (Tier 0) or a connector (Tier 1) instead.

#### 4.14.3 Evidence by construction

The principle: **a control is implemented in a flow when doing the work through Foundry leaves the
record, dated and attributable, without a separate step.** The mechanisms already exist; M73–M79
connect them to control identifiers.

| Mechanism | Record it leaves | Where | Example controls it can evidence (identifiers only) |
|---|---|---|---|
| Check runner (M11) | `check-result.v1` per check, per run | CI artefacts, `.foundry/blackboard/` | SSDF practice groups PO/PS/PW/RV (ids `[UNVERIFIED]` until M55 reads the PDF); 27001 Annex A secure-development controls named in M56 |
| Pull request + ruleset (M55 checks) | review approval, required checks, CODEOWNERS | the forge (Tier 1) or an exported ruleset (Tier 0) | change management (27001 A.8.32 per research-04 §3.1, SOC 2 CC8, 20000-1 change) |
| Action ledger (M17) | one row per Tier 2 action, with preparer and approver under `scale: enterprise` | `.foundry/` ledger | segregation of duties; release approval |
| `change-impact.v1` (M15) | which departments acted on a change, or carry a dated waiver | blackboard | change impact on every department (§6) |
| Release pipeline (`release-engineer`, M55) | SBOM, provenance, release notes, the tag | release assets | CRA Annex I Part II; SSDF PS; supplier and component inventory |
| Postmortem and incident clocks (M39) | timeline, clocks per regime, actions | repository | 27035-1/-2:2023 incident phases; NIS2 Art. 23; GDPR Art. 33 |
| Runbook (T2) | the procedure, its revision history, its last execution | `.foundry/runbooks/` | documented operating procedures (a runbook **is** an SOP, M33) |
| Decision fact and ADR | the decision, why, how to apply, `supersedes` | `.foundry/memory/`, `docs/adr/` | management review decisions; design decisions |
| Registers (M29, M30, M32, M43) | vendors, contracts, obligations, OKRs, restore tests | repository | supplier management; compliance obligations (37301); objectives; backup and continuity |
| Human attestation, for `repoObservable: none` | a dated statement by a named owner, with what was looked at | `.foundry/ims/` | site, energy, health-and-safety and physical controls. Foundry records **who said it and when**; it never verifies it, and reports the control as `attested`, never as `pass` |

**Population and sample.** An attestation over a period (a SOC 2 report covering a period, whose
type names are `[UNVERIFIED]` per research-04; an ISO surveillance audit)
asks for a population, from which the auditor samples. `evidence-pack.mjs` (M80) lists the
population of records per control over a stated period. Choosing the sample is the auditor's job
and stays outside Foundry.

#### 4.14.4 The flow register (M73–M79)

`plugins/foundry-standards/data/flows.json` **(new; data)**. Each row says, for one flow: the
trigger, the Foundry mechanism that runs inside it, the record it leaves, the controls it serves
(identifiers from loaded packs only, so the row fails when a pack drops a control), the owner, and
`repoObservable`. `node plugins/foundry-standards/scripts/flow-map-check.mjs` **(new)** reports one
state per flow and per IMS element. The state set is defined here, once, and every milestone below
uses it. These are **report-level labels**: the checks underneath still write `check-result.v1`,
whose closed `status` enum (`pass`, `review`, `fail`, `could-not-measure`) is not changed. The label
travels in the record's `reason`.

| Flow state | Meaning | `check-result.v1` status | Exit |
|---|---|---|---|
| `evidence-complete` | every record the flow's controls point at exists and is dated inside the period | `pass` | 0 |
| `no-occurrence` | the flow's trigger did not happen in the period (no incident, no new vendor), and the absence itself was measured | `review` | 0 |
| `not-applicable` | a profile fact excludes the flow (for example `product.ai-system` false) | `review` | 0 |
| `excluded` | the organisation excluded the control in its SoA, with a justification (M80) | `review` | 0 |
| `attested` | `repoObservable: none`; a named owner's dated attestation exists (§4.14.3) | `review` | 0 |
| `undetermined` | `repoObservable: none` or `partial`, and no attestation; carries an `ask:` | `review` | 0 |
| `gap` | a record the flow should have left is missing | `fail` | 1 |
| `could-not-measure` | an input is missing, unreadable or unparseable | `could-not-measure` | 2 |

None of these states is "compliant".

The **41 flows** below, plus the 9 IMS elements of §4.14.2, are the denominators of M72–M79. Flow
IDs are stable, as milestone IDs are.

| Flow | Domain | Flow (trigger → record) | Owner | `repoObservable` | Standards it serves (catalogue ids; editions in §4.14.5) | Milestone |
|---|---|---|---|---|---|---|
| F01 | SDLC | requirement written → `requirement.v1` with a measurable NFR per quality characteristic | product / engineering | full | 25010, 29148†, 9001 | M73 |
| F02 | SDLC | design decision → `adr.v1` plus fitness function | engineering | full | 12207, 15288, 42010†, 27001 (secure architecture) | M73 |
| F03 | SDLC | pull request → required review, CODEOWNERS, required checks | engineering | full | 27001, SSDF, SOC 2 CC8, 9001 (design review) | M73 |
| F04 | SDLC | CI run → `check-result.v1` for tests, SAST, dependency and secret scans | engineering | full | SSDF, ASVS, 29119, OWASP Top 10 (awareness) | M73 |
| F05 | SDLC | release → SBOM, provenance, notes, protected tag, support period | release manager | full | SSDF, CRA, SLSA†, ISO/IEC 5962, CycloneDX† | M73 |
| F06 | SDLC | change to production → `change-impact.v1`, ledger row, rollback plan | engineering / ops | partial | 27001, 20000-1, SOC 2 CC8 | M73 |
| F07 | SDLC | incident → postmortem, regime clocks, corrective actions (I9) | SRE / security | partial | 27035, 20000-1, NIS2, GDPR | M73 |
| F08 | SDLC | dependency or supplier component added → SBOM diff, licence verdict, vendor row | engineering / procurement | full | SSDF, 27036†, OpenChain 5230†/18974†, CRA | M73 |
| F09 | AI | AI feature → inventory row, impact assessment, eval suite in CI, monitoring | AI governance | partial | 42001, 42005, 23894, AI RMF, AI 600-1, AI Act | M74 |
| F10 | Data | dataset or schema change → quality checks, lineage note, retention job | data | partial | 25012, 8000†, 5259† | M74 |
| F11 | Accessibility | UI change → automated WCAG run in CI, manual items listed, statement scope | product / UX | partial | WCAG 2.2, 40500, EN 301 549, EAA† | M74 |
| F12 | Privacy | new personal-data field → inventory, lawful basis, retention, DPIA trigger | DPO | partial | 27701, 29100, 27018, GDPR | M74 |
| F13 | Mobile | store submission → MASVS-mapped checks, store-policy clock, phased release | mobile lead | partial | MASVS†, MASTG†, store policies (read at runtime, M54) | M74 |
| F14 | ITSM | service request, incident, problem → SLA clock, problem record | IT service owner | partial | 20000-1, ITIL 4†, COBIT†, 38500† | M75 |
| F15 | ITSM | service level → SLO, error budget, report | SRE | full | 20000-1, 25010 | M75 |
| F16 | Infra | host baseline → effective-config diff against the project's own policy | sysadmin | partial | 27001, CIS Benchmarks† (pointer only, never vendored), 800-53 | M75 |
| F17 | Infra | vulnerability or patch → triage, deadline from dated data, closure | sysadmin / security | partial | 27001, 29147†, 30111†, CRA, CIS Controls | M75 |
| F18 | Continuity | backup and restore → restore drill, offline copy, alert-delivery proof | ops | partial | 22301, 27031, DORA Art. 12, NIS2 Art. 21 | M75 |
| F19 | Security ops | detection rule → lint, ATT&CK tag, coverage | detection engineer | full | NIST CSF, ATT&CK, Sigma | M75 |
| F20 | Security ops | authorised offensive test → `engagement.v1`, report, remediation tracking | security lead | partial | 27001, 800-115†, PTES†, CREST† | M75 |
| F21 | Access | joiner, mover, leaver → access granted, reviewed, revoked by the leave date | IT / HR | partial | 27001, SOC 2, NIS2 Art. 21 | M75 |
| F22 | Accounting | period close → journals balanced, reconciliations dated, period locked | accountant | partial | IFRS†, local GAAP†, COSO IC† | M76 |
| F23 | Accounting | invoice issued → intent file checked, numbering, e-invoicing format | accountant | full | VAT Dir. Art. 226, EN 16931† | M76 |
| F24 | Finance | internal control test → control matrix, test of operation, deficiency, remediation | controller | partial | COSO IC†, SOX §404† (US registrants only), SOC 1† | M76 |
| F25 | Procurement | vendor onboarded → due diligence, DPA, security review, renewal date | buyer | partial | 20400, 27036†, 37001, DORA Art. 28 | M76 |
| F26 | Tax | filing calendar → deadlines from pack `changes[]`, filing evidence | tax | partial | jurisdiction tax packs (M19–M22) | M76 |
| F27 | Sales | lead to contract → consent basis, contract reference, invoice intent | sales | partial | 10001†, GDPR, CRD | M77 |
| F28 | Marketing | campaign → UTM, consent per segment, claim substantiation | marketing | partial | ePrivacy Art. 13, UCPD, ICC Code† | M77 |
| F29 | Social | post published → disclosure flag, confirmation, ledger row | social | full | UCPD, ICC Code† | M77 |
| F30 | Support | complaint received → acknowledged, assessed, answered, closed, analysed | support lead | partial | 10002, 10003†, CRD | M77 |
| F31 | Support | satisfaction measured → CSAT computed from raw responses | support lead | full | 10004† | M77 |
| F32 | HR | hire to retire → job ad, onboarding, competence (I6), offboarding | HR | partial | 30414, 10015†, Pay Transparency Dir., AI Act Annex III(4) | M78 |
| F33 | HR / EHS | workplace hazard or psychosocial risk → register, consultation record | HR / EHS | none | 45001, 45003† | M78 |
| F34 | Legal | contract lifecycle → register, renewal and notice sweep, obligations extracted | counsel | full | 37301 | M78 |
| F35 | Compliance | obligation register → mapped to pack controls, owner, review date | compliance officer | full | 37301, 37000† | M78 |
| F36 | Integrity | gifts, due diligence, speak-up report → register, acknowledgement clock, outcome | compliance officer | none | 37001, 37002†, Whistleblowing Dir.† | M78 |
| F37 | Product | product change → `change-impact.v1`, departments named, requirement traced | product | full | 25010, 56001†, 9241-210† | M79 |
| F38 | Strategy | objectives set and reviewed → OKR lint, management review input (I8) | leadership | full | I4, 37000†, 38500† | M79 |
| F39 | Operations | process or SOP changed → runbook revision, owner, review date | operations | full | 9001, 15489†, 30401† | M79 |
| F40 | Projects | project planned and reviewed → `plan.v1`, `risk.v1`, gates | PMO | full | 21502, 21500 | M79 |
| F41 | ESG / EHS | environmental aspect, energy review, GHG inventory → register, baseline, data source | sustainability / facilities | none | 14001, 50001, 14064-1†, GHG Protocol†, ESRS† | M79 |

† The catalogue row has not been read on the publisher's page. Its edition is not stated here, and
its `class` and `certifiable` values are `[UNVERIFIED]` until M71 reads them.

#### 4.14.5 Every domain, every standard: the catalogue seed

These rows seed the catalogue. **Editions are given only where they were read on the publisher's
page**: on 2026-11-29 by research-04 (S1, through committee.iso.org, because www.iso.org returns
HTTP 403 to automated clients), or on 2026-12-05 for this revision (marked ‡, source register
below). Every other row carries a number only, and M71 reads it. Class codes: `mss`, `req`
(requirements), `gui` (guidance), `fwk` (framework), `law`. Certifiable codes: **C** certification,
**A** attestation or assessment, **S** self-declared, **—** none.

**Only editions were read.** Every class and certifiable value in this table, on ‡ rows and on
research-04 rows alike, is model-derived and `[UNVERIFIED]` (research-04 marks its own "Cert?"
column partly as model knowledge), except 27002 `—` (ISO FAQ) and SOC 2 `A` (AICPA). On a row marked
† the edition was not read either.

| Domain | Standards (class · certifiable · edition or "—") | Implementing milestone |
|---|---|---|
| Software engineering and SDLC | ISO/IEC/IEEE 12207 (gui · — · 2026); 15288 (gui · — · 2023); 29119-1 (gui · — · 2022) and -2/-3/-4 (2021); 29148† ; 42010† ; ISO/IEC 25010 (gui · — · 2023); NIST SP 800-218 SSDF (fwk · — · v1.1, v1.2 draft watched); OWASP SAMM (fwk · — · 2.0); OWASP ASVS (req · S · 5.0.0); OWASP Top 10 (gui · — · 2025 ‡); SLSA†; ISO/IEC 5230†, 18974† (OpenChain); ISO/IEC 5962 (req · — · 2021, to be revised); CycloneDX†; ISO 8601-1/-2 (req · — · 2019, to be revised) | M55, M58, M73 |
| Information security and privacy | ISO/IEC 27001 (mss · C · 2022 + Amd 1:2024); 27002 (gui · — · 2022); 27005 (gui · — · 2022); 27017 (gui · — · 2026); 27018 (gui · — · 2025); 27701 (mss · C · 2025); 29100 (gui · — · 2024); 27036†; 27006-1†; NIST CSF (fwk · — · 2.0); NIST SP 800-53 (req · — · Rev. 5, release 5.2.0 ‡); CIS Controls (fwk · — · v8.1); GDPR (law, `foundry-legal`) | M56, M57, M73, M74 |
| Assurance schemes | AICPA SOC 2 TSC (req · A · 2017 with points of focus 2022); SOC 1†; PCI DSS (req · A · v4.0.1); CSA CCM† | M57, M80 |
| Cloud, servers, VPS, Linux, Windows Server | ISO/IEC 27017 (above); CIS Benchmarks† (licensed; pointer only, §2.6 rule 2); DISA STIGs†; NIST SP 800-53 (above) | M40–M42, M75 |
| Offensive and defensive security | ISO/IEC 27035-1/-2 (gui · — · 2023), -3 (2020, under review); 29147†; 30111†; 27037†; RFC 3227 (IETF best current practice, M39); NIST SP 800-61 Rev. 3†; NIST SP 800-115†; PTES†; CREST†; MITRE ATT&CK (fwk · — · v20.1, research-02 C25); Sigma specification (req · — · v2.1.0, research-02 C28) | M34–M39, M75 |
| Continuity and risk | ISO 22301 (mss · C · 2019, under revision); ISO 31000 (gui · — · 2018, under revision); ISO/IEC 27031 (gui · — · 2025 ‡); IEC 31010†; ISO 22316†; COSO ERM†; NIST SP 800-34† | M59, M75 |
| IT service management and IT governance | ISO/IEC 20000-1 (mss · C · 2018); ITIL 4† (fwk); COBIT† (fwk); ISO/IEC 38500† | M58, M75 |
| Quality and auditing | ISO 9001 (mss · C · 2026); ISO 9000†; ISO 19011 (gui · — · 2026 ‡); ISO/IEC 33001/33002 (req · A · 2015); ISO/IEC 17021-1† (requirements for certification bodies, cited only to say what Foundry is not) | M58, M72, M80 |
| AI | ISO/IEC 42001 (mss · C · 2023); 42005 (gui · — · 2025); 23894 (gui · — · 2023); 22989 (gui · — · 2022); 5338†; 42006†; NIST AI RMF (fwk · — · 1.0 ‡, under revision per NIST); NIST AI 600-1 Generative AI Profile (fwk · — · 2024 ‡); OWASP Top 10 for LLM Applications†; EU AI Act (law, `foundry-legal`) | M60, M74 |
| Data | ISO/IEC 25012 (gui · — · 2008); ISO 8000†; ISO/IEC 5259†; ISO/IEC 38505†; DAMA-DMBOK† (fwk); EU Data Act (law, M30) | M58, M74 |
| Accessibility | W3C WCAG (req · S · 2.2, Recommendation, version of 12 December 2024 ‡); ISO/IEC 40500 (req · S · 2025, = WCAG 2.2); EN 301 549 (req · S · v4.1.1, harmonised status unsettled, M62); ISO 9241-210†; European Accessibility Act, Directive (EU) 2019/882† (law) | M62, M74 |
| Mobile and app stores | OWASP MASVS† (version not read); OWASP MASTG†; ETSI EN 303 645†; Apple and Google store policies (**not standards**: platform policies, read at runtime, M54) | M51–M54, M74 |
| Accounting, tax and finance | IFRS Accounting Standards†; national GAAP (OIC, FRS 102, US GAAP ASC 606: research-03 "not opened"); IAASB ISAs† (for auditors); COSO Internal Control†; SOX §404† (law, US); VAT Directive 2006/112/EC (law, M19); EN 16931†; ISO 4217†; ISO 20022† | M18–M23, M76 |
| Sales and CRM | ISO 10001†; ISO 10004†; CRD 2011/83, UCPD 2005/29 (law, M30) | M24, M77 |
| Marketing and social | ISO 20252†; ICC Advertising and Marketing Communications Code† (fwk, self-regulatory); ePrivacy Art. 13 (law, M25/M30) | M25, M26, M77 |
| Customer support and complaints | ISO 10002 (gui · — · 2018, confirmed 2023 ‡); ISO 10003†; ISO 10004†; ISO 18295-1/-2† | M27, M77 |
| HR and people | ISO 30414 (req · — · 2025 ‡; the class is the publisher's own title, "requirements and recommendations", its certifiability is not read); ISO 45001 (mss · C · 2018, under revision); ISO 45003†; ISO 30415†; ISO 10015†; ISO 10018†; Pay Transparency Directive 2023/970 (law, M28) | M28, M78 |
| Procurement and suppliers | ISO 20400 (gui · — · research-03 C-27, `low`); ISO/IEC 27036†; ISO 28000†; ISO 44001†; DORA Art. 28 (law) | M29, M76 |
| Legal, contracts and compliance | ISO 37301 (mss · C · 2021); ISO 37002†; ISO 15489-1†; Whistleblowing Directive (EU) 2019/1937† (law) | M30, M61, M78 |
| Anti-bribery and integrity | ISO 37001 (mss · C · 2025); ISO 37000† | M61, M78 |
| Product | ISO/IEC 25010 (above); ISO 56001†; ISO 56002†; ISO 9241-210†; CRA (law, M62) | M31, M79 |
| Strategy and governance | ISO 37000†; ISO/IEC 38500†; ISO 31000 (above); COSO ERM†; OKR guidance (Google re:Work, research-03 C-30, `medium`) | M32, M79 |
| Operations and projects | ISO 9001 (above); ISO 21502 (gui · — · 2020, under revision); ISO 21500 (gui · — · 2021); ISO 30401†; ISO 41001†; ISO 55001† | M33, M79 |
| ESG, environment, health and safety, energy | ISO 14001 (mss · C · 2026); ISO 50001 (mss · C · 2018); ISO 45001 (above); ISO 14064-1†; ISO 26000† (guidance, not certifiable per its own scope, `[UNVERIFIED]`); GHG Protocol†; GRI Standards†; IFRS S1/S2†; CSRD and ESRS† (law) | M61, M79 |
| EU instruments | NIS2 Dir. (EU) 2022/2555, DORA Reg. (EU) 2022/2554, CRA Reg. (EU) 2024/2847, AI Act Reg. (EU) 2024/1689 as amended by 2026/1744, GDPR, Data Act: all `law`, owned by `foundry-legal` (M30, M62); the catalogue holds pointers and the harmonised standards that give a presumption of conformity, each `[UNVERIFIED]` until read in the Official Journal | M62 |

That is **25 domains**. A domain counts as covered by M71 when it has at least one catalogue row
that is researched under the §4.14.1 rule.

**Source register for this revision (‡), all retrieved 2026-12-05.** Each was read on the
publisher's own page, not in a search summary.

| Ref | Source | What was read | Tier |
|---|---|---|---|
| R2c-19011 | committee.iso.org/standard/19011 | ISO 19011:2026, ed. 4, stage 60.60 dated 2026-05-27; ISO 19011:2018 withdrawn | S1 |
| R2c-10002 | committee.iso.org/standard/10002 | ISO 10002:2018, ed. 3, stage 90.93 (confirmed) dated 2023-12-11 | S1 |
| R2c-30414 | committee.iso.org/standard/30414 | ISO 30414:2025, ed. 2, stage 60.60 dated 2025-08-25; 2018 edition withdrawn | S1 |
| R2c-27031 | committee.iso.org/standard/27031 | ISO/IEC 27031:2025, ed. 2, stage 60.60 dated 2025-05-16; 2011 edition withdrawn | S1 |
| R2c-80053 | csrc.nist.gov/pubs/sp/800/53/r5/upd1/final | SP 800-53 Rev. 5; release 5.2.0 issued 2025-08-27 | S1 |
| R2c-AIRMF | nist.gov/itl/ai-risk-management-framework | AI RMF 1.0 released 2023-01-26, "being revised"; NIST AI 600-1 released 2024-07-26 | S1 |
| R2c-T10 | top10.owasp.org | the site redirects to "OWASP Top 10:2025"; no release date shown | S2 |
| R2c-WCAG | w3.org/TR/WCAG22 | W3C Recommendation, version dated 12 December 2024 | S1 |

Tried and **not** read: committee.iso.org shortlinks for ISO 20400, 37002, 56001, 26000, 38500,
29147, 15489 and 55001 returned HTTP 400; the OWASP MASVS page did not show a version in the part
read. Those rows stay †.

---

## 5. Phases and milestones

### 5.0 Released

#### 0.2.0: Earn confidence in the code (released 2026-09-03, tagged retroactively 2026-11-29)

The kernel is the part every user runs. Its weakest file was the one they run *first*.

- [x] `scripts/install.mjs` reaches **≥ 85%** line and **≥ 75%** branch coverage. It was at
      60.92% / 51.02%, and it is the first code a new user executes.
      **Met: 100.00% / 75.34%.**
- [x] The kernel overall reaches **≥ 90%** line and **≥ 80%** branch coverage. It was at
      87.67% / 70.19%. **Met: 96.75% / 83.04%.**
- [x] No hook file sits below **50%** branch coverage. Four did: `validate-contract.mjs` (28.57%),
      `session-start.mjs` (25.00%), `subagent-firewall.mjs` (25.00%) and `stop-verify.mjs`
      (16.67%). A gate whose failure branch is untested is a gate nobody has proven blocks.
      **Met: the lowest is 50.00%** (`precompact-persist.mjs`, `session-start.mjs`), and four
      hooks are at 100%.
- [x] `session-start.mjs` has non-zero function coverage. It was at **0.00%**.
      **Met: 100.00%.**
- [x] Coverage is enforced in CI, so it cannot silently regress. **Met:** the test job runs
      `--test-coverage-lines=96 --test-coverage-branches=82 --test-coverage-functions=94`, which
      was verified to exit non-zero when a threshold is not reached.

Two things found along the way that the criteria above did not ask for, and should have:

- `plugins/foundry-growth/hooks/guard-claims.mjs` shipped in 0.1.0 with **no test at all**,
  because the test command named one plugin and the hook lives in another. The glob is now
  `plugins/*/test/*.test.mjs` (`AUTHORING.md` §1.7), and the hook has 163 tests. A coverage
  percentage says nothing about a file the measurement never loaded.
- A coverage figure was being read off the author's own machine. The `foundry tokens` tests
  inherited `process.env`, so the subprocess read the real `~/.claude/settings.json`, and one arm
  counted as covered because that laptop had plugins enabled. The tests now run under an isolated
  `HOME`. A number that changes with whose machine produced it is not a measurement.

#### 0.2.1: Lockstep versioning, `handoff.v2`, `foundry-business` (released 2026-11-29)

This was the first lockstep release: every manifest and the marketplace carry `0.2.1` under one tag.
It shipped:

- **Security.** `guard-bash` is now registered on `PreSkillShellCommand`/`Bash`, so commands that
  skills inject while they load are gated on Claude Code 2.1.332 or later. Under `enforcement:
  warn` it emits an explicit `deny`, because the docs say `ask` is treated as deny on that event.
  `validate-assets.mjs` now accepts all 34 hook events of 2.1.332. **Still open:** injected
  commands that run through `PowerShell` (M05).
- **Added: `foundry-business`.** This is the thirteenth plugin. It ships machinery, not roles:
  - three agents: `fleet-architect`, `decision-steward` and `evidence-grader`;
  - four skills;
  - the `action-ledger.mjs` hook;
  - `fleet-lint.mjs` and `review-due.mjs`, both with three exit codes.
- **Added: `handoff.v2`.** It was built from 128 real handoffs. It adds:
  - `to` and `cc`;
  - the states `awaiting-reply` (74 of 128) and `in-progress`;
  - `artifacts[].schema` is no longer required.

  `handoff.v1` is unchanged and still valid.
- **Added: `contracts.test.mjs`.** It holds a conforming instance and several non-conforming ones
  for each of the twelve contracts. Five contracts had never had a test instance before.
- **Changed.**
  - The playbooks, the orchestrator, `context-broker`, the `handoff` and `contracts` skills and
    `AUTHORING.md` §4 now name `handoff.v2`.
  - `tracker-item.v1` is documented everywhere it was missing.
  - The CI platform validator pin moved to Claude Code **2.1.332**.
- **Fixed.**
  - `foundry` canonicalises the project root it prints.
  - `foundry doctor` no longer reports success for an empty measurement. It now prints
    `(N checked)` and `0 checked — nothing was measured`.
  - All verticals now declare `foundry-core` `^0.2.0`. They had declared `^0.1.0`, which the
    `0.2.0` kernel does not satisfy.

### 5.1 Phase overview

| Phase | Closes at | Milestones | What it buys |
|---|---|---|---|
| **1. Foundation** | the Phase 1 gate | M01–M17, M68–M70, M73 | A truthful surface; a cross-platform kernel with the prerequisites every department needs; a model registry, measured token accounting and a connector catalogue (revision 2b) |
| **Track V. Market validation** (revision 2d) | since D39 (revision 2f) it gates the launch (M91) and every claim about outcomes; until then it gated Phases 2–5; no minor of its own | M82–M91, V1–V12 | Shell writes judged like Write/Edit; a measured rule-enforcement proof; the outcome eval run; a five-minute first gate on 3 OSes; a demo; the interview and tester kits; a token budget; published limits; the home page (the mission, the proof and every department, D30; until revision 2f, the three-plugin showcase); the launch; and the maintainer's verdict from 10 interviews and 5 followed installs (D22–D25) |
| **Revision 2e milestones** (§5.14) | no gate and no minor of their own; patches | M92–M110 | Independence from superpowers and a Foundry-owned discipline pipeline; verification receipts and a stack-aware completion gate; a version preflight, configuration for teams and a hook registry; an agent-surface scanner in code; security levels per category; the user's own rules enforced; signed provenance; gate telemetry and runtime cost; orchestration that stops safely; learning inside the one memory model; catalogue quality gates; then, after the Track V gate, stack packs, a pilot harness and the business shared context (D26–D29); and a project-graph plugin, `foundry-graph`: its first slice now (M107), the rest after its token measurement (M108), and the capabilities the analysis had declined, with consented sending (M109) (D31, D32); and the operating model of the departments, filled by revision 2g (M110, D38) |
| **Revision 2g milestones** (§5.15) | no gate and no minor of their own; patches | M111–M134 (with M110, in §5.14) | The firm layer every department needs: the mandate record, the directory of departments with a stated reason per role (the usage signal was withdrawn by D52), cross-department protocol and review chains, the human-decision queue, the professional boundary, evidence-bound work, one obligations calendar, closure. Then the departments: technology, security operations, service management, enterprise platforms, strategy, people, operations and sustainability, finance and accounting, tax, assurance, risk, deals, legal, marketing, sales, customer service, research. Then the industries: the pack mechanism, healthcare, robotics (D38 to D42) |
| **Revision 2i milestones** (§5.16) | no gate and no minor of their own; patches | M135, M136 | What the analyses declined, entered as requirements (D84), and unattended runs with a pre-authorisation per run (D81). When they start is Q152 |
| **Revision 2j milestones** (§5.17) | no gate and no minor of their own; patches | M137, M138 | Adopting an existing repository: a record of every file, code and environment variable names included, then the git history; existing documentation brought into one format, with a preview and a measured proof that nothing was lost (D100, D101) |
| **Revision 2k milestone** (§5.18) | no gate and no minor of its own; a patch | M139 | Adapting a project to a new version of a platform it depends on, proved first on Claude Code (D103). When it starts is Q164 |
| **Revision 2l milestone** (§5.19) | no gate and no minor of its own; a patch | M140 | Proof that a passing test run means something: no test ran, tests were removed, a test cannot fail, or the change loosened its own rules. When it starts is Q170 |
| **Revision 2n milestones** (§5.20) | no gate and no minor of their own; patches | M145 to M151 | Visual design and engineering craft: palettes and state colours, visual styles, mobile first, reuse, the choice of a pattern, and the existing frontend assets strengthened (D120, D121). When they start is Q180 |
| **2. Business departments** | the Phase 2 gate | M66, M18–M33 | Every department as incubating checks: accounting (IT, EU, UK, US), finance, sales, marketing, social, support, HR, procurement, legal, product, strategy, operations |
| **3. Security and infrastructure** | the Phase 3 gate | M34–M43 | Red team behind `engagement.v1`; blue team, DFIR, Linux, Windows Server, VPS, backup and recovery |
| **4. Stacks and mobile** | the Phase 4 gate | M44–M54 | Lifecycle data, then React/Next.js, Node, Go, .NET, JVM, Python, Android, iOS, React Native, Flutter, store release |
| **5. Standards** | the Phase 5 gate | M55–M62, M71, M72, M74–M81 | Standards packs by adoption: secure development, information security, assurance schemes, quality, continuity, AI, ESG and integrity, and a re-read of the EU instruments; then (revision 2c) a catalogue of every standard in every domain, one integrated management system, the standards implemented in code-side, operations and business flows, certification readiness and edition watch |
| **6. Stabilisation** | `1.0.0` | M63–M65, plus all of Track E | Contract `v2` decisions, the compatibility promise, stable promotions, the freeze |
| **Track E. Real-world evidence** | gates `1.0.0` and every stable promotion | E1–E9 | Evidence the maintainer cannot produce alone |

**Which ordering is forced, and which is chosen:**

- **Technically forced.** Phase 1 comes before everything else. Every domain milestone depends on
  M04 (matrix), M10 (parsers), M11 (check runner and status marker) and, where it ships packs, M12
  (`pack.v2`).
- **Chosen, not forced.**
  - *Superseded by D39 and D41 (revision 2f), kept: every service line is a priority and all
    phases are current work at once; no order among Phases 2–5 is decided.* The order of Phases
    2–5 is a **maintainer priority decision** ("business departments first,
    then the technical domains"). Technically, Phases 3, 4 and 5 depend only on Phase 1. If
    capacity ever allows, they can run in parallel with Phase 2 without breaking any dependency.
    **Superseded in part by D24 (revision 2d):** none of Phases 2–5 starts before the Track V
    gate passes. The technical statement (they depend only on Phase 1) still holds.
  - **Everything now (D39, revision 2f)** is a **sponsor decision**: research and construction of
    all departments start now, in parallel with the P0 set, and Phases 2–5 no longer wait for the
    Track V gate. It supersedes the breadth clause of D24, D26 and D31. The start-now table of
    §5.14.1 lists every milestone with its state. **What is still forced is technical:** a
    department milestone needs the Phase 1 pieces it depends on (M04, M10, M11, M12 and the ones
    its own "Depends on" names), whatever the sponsor order says.
  - **Parity and kernel work alongside Track V (D26, revision 2e; D31, revision 2f)**: thirteen
    milestones of §5.14 became current work by these two decisions; M108 follows M107's token
    measurement.
  - *Superseded by D39 (revision 2f), kept:* **Validation before breadth (D24, revision 2d)** is a **sponsor decision, not a dependency**.
    No technical edge runs from Track V into Phases 2–5; the gate is chosen because building
    breadth for a segment that may not exist is the costliest way to learn that it does not.
  - Within a phase, milestones are independent unless "Depends on" says otherwise. A milestone may
    ship before a lower-numbered sibling, which then takes a later patch number (see
    [How to read](#how-to-read-this-roadmap)).

### 5.2 Why external evidence is a parallel track

**Superseded in part by D24 (revision 2d, 2026-12-05).** The reasoning below stays as written for
Track E. Point 3 no longer describes the whole order: Phases 2–5 now wait on Track V (§5.13),
whose tests need other people by design. Track V differs from Track E in what it gates (breadth,
not the freeze) and in having pre-registered kill rules.

In revision 1, the versions `0.3.0` ("Survive contact with a real project") and `0.4.0` ("Close the loop with
users") were **sequential gates**. Every later minor waited on events no amount of maintainer work
can cause:

- a stranger installing Foundry on a clean machine;
- real issue traffic;
- three outside projects.

Keeping them sequential while adding fifty domain milestones would have done one of two things:

- frozen every domain behind evidence that may take a long time to arrive; or
- tempted a quiet weakening of the criteria to let the domains through.

Both are worse than the alternative chosen here:

1. **The criteria are kept intact.** None is softened. Each moves to **Track E** (§5.9).
2. **Track E gates the two things evidence protects.**
   - `1.0.0`, because the freeze must rest on real use.
   - Each plugin's **promotion to stable**, so no incubating plugin enters the freeze on desk
     research alone.
3. **Track E does not gate the domain minors.** Each phase's minor certifies only what the
   maintainer can verify: checks, fixtures, the matrix and documentation.

The test for whether a criterion belongs in a phase or in Track E is simple: **can the maintainer
close it alone, by running something?** If yes, it is a phase criterion. If it needs another
person, a real project or the passage of time, it is Track E.

**Superseded again by D39 (revision 2f, 2026-12-08).** Phases 2–5 no longer wait on Track V.
What Track V still gates is the launch (M91) and every claim about outcomes (§5.13). Track E is
unchanged: it gates `1.0.0` and stable promotions.

### 5.3 Phase 1: Foundation

**Phase outcome.** By the Phase 1 gate, a user on Windows, Linux or macOS can install Foundry, repair or
remove it, and trust that every gate holds on their shell. Every department plugin can be built on
shared parsers, a check runner, `pack.v2`, signals, scale profiles and connector tiers. This is
measured by the CI matrix moving from 1 operating system to 3, and the kernel prerequisite list
moving from 0 of 9 to 9 of 9.

Revision 2b adds M68, M69 and M70 to this phase. They are measured by their own outcomes, not by
the count of 9. No department milestone depends on them: each connector line in a consumer
milestone falls back to Tier 0 (§4.13). No list of the 9 was found in this file (searched for
"of 9", "nine" and "prerequisite"), so the count is left unchanged rather than guessed.

Revision 2c-a adds M73 (code-side flows) to the end of this phase (D17). It is measured by its own
outcome, and nothing in Phase 2 depends on it.

#### M01 · Truthful surface · target `0.2.2`

**Outcome.** By M01, a reader can trust every dated technical fact the tree states. This is
measured by the known-stale statements listed below moving from **9 to 0**.

**Scope:**

1. The Node floor in `README.md:159` and `AUTHORING.md:28`. Node 20 has been EOL since 2026-04-30.
   The floor becomes the line CI actually tests, which is 22 today. M04 widens the tested set.
2. `plugins/foundry-dev/agents/supply-chain-guardian.md:108–118, 243`. Replace "KEV overrides
   everything" with the BOD 26-04 factors: exposure, KEV, automatable and technical impact. State
   that the BOD binds US federal civilian agencies only, and that its deadline table is
   `[UNVERIFIED]` (it is published as an image).
3. `supply-chain-guardian.md:49, 187`. Confirm the "SLSA v1.0 Build" target with
   `evidence-verifier`. slsa.dev marks v1.1 retired and v1.2 current, but the status of v1.0 was not
   read (research-01 G13, `[UNVERIFIED]`).
4. Every `eu-aiact-*` control in `plugins/foundry-legal/packs/eu.json`:
   - cite "Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744";
   - rewrite `eu-aiact-literacy` to the amended Art. 4 ("take measures to support"; no guaranteed
     level).
5. `plugins/foundry-legal/packs/global-baseline.json`, WCAG controls: add the identity
   **ISO/IEC 40500:2025 = W3C WCAG 2.2** (research-04 R-ISO-40500, `high`).
6. `global-baseline.json`, ASVS controls: pin **OWASP ASVS 5.0.0** (2025-05-30, R-ASVS, `high`).
   Today they carry no version.
7. `plugins/foundry-quality/agents/sre-planner.md:251`: "Mitigate before diagnosing". Add the
   branch RFC 3227 requires.
   - When compromise is suspected, collect volatile evidence before any destructive mitigation
     (reboot, reimage, wipe).
   - Non-destructive containment (network isolation, revoking credentials) may still come first.
   - Availability incidents with no suspected compromise keep "restore the user first".
8. `plugins/foundry-dev/agents/spring-engineer.md:220`: `-Djdk.tracePinnedThreads=full` predates
   JEP 491 (JDK 24). Verify whether the flag still exists, then annotate it per JDK version
   (research-01 X3, `[UNVERIFIED]`).
9. `site/src/content/docs/{en,it}/reference/compatibility.md`.
   - The verification provenance contradicts `AUTHORING.md`: 2026-08-27 against the
     documentation, versus 2026-08-28 against the binary.
   - The "2.1.x or later" floor is stated although only 2.1.247, 2.1.250, 2.1.330 and 2.1.332 were
     ever checked (audit F-12).

**Also in scope:**

- **Throughput baseline.** `flow-analyst` reads tag dates from M01 onward, so that the Phase 1 gate
  can state a first measured cycle-time distribution. Until then this roadmap carries no hours and
  no dates.
- **GitHub housekeeping, raised for the maintainer.** This roadmap makes no `gh` writes. They are
  handed to `github-operator`.
  - Issues #8, #9 and #10 are still open against 0.2.0 criteria that were met.
  - The GitHub milestones were titled after revision 1's phases ("0.3.0 — Survive contact with a
    real project", "1.0.0 — Declare stability").
  - The maintainer approved the alignment (D8). `github-operator` follows the target list in
    §5.12.

**Exit criteria:**

- [x] `grep -nE 'Node\.js \*\*20|≥ 20' README.md AUTHORING.md` prints nothing.
- [x] `grep -n 'overrides everything' plugins/foundry-dev/agents/supply-chain-guardian.md`
      prints nothing, and the file names BOD 26-04 with its scope.
- [x] `node -e 'const p=require("./plugins/foundry-legal/packs/eu.json");const a=p.controls.filter(c=>c.controlId.startsWith("eu-aiact"));process.exit(a.every(c=>c.instrument.includes("2026/1744"))?0:1)'`
      exits 0.
- [x] `grep -c '40500:2025' plugins/foundry-legal/packs/global-baseline.json` ≥ 1, and
      `grep -c 'ASVS 5.0.0' …/global-baseline.json` ≥ 1.
- [x] `grep -n 'RFC 3227' plugins/foundry-quality/agents/sre-planner.md` prints the new branch.
- [x] Items 3 and 8 each carry an `evidence-verifier` verdict, quoted in the commit body.
      `refuted` means rewrite. `could not establish` means annotate as `[UNVERIFIED]`.
- [x] The compatibility pages match `AUTHORING.md`, and the floor names only the versions that were
      checked.
- [x] The three local checks pass: `validate-assets`, `node --test 'plugins/*/test/*.test.mjs'
      </dev/null` and `(cd site && npm run build)`.

**Agents:** `evidence-verifier`, `supply-chain-guardian`, `compliance-engine` (read-only review of
the pack diff), `sre-planner`, `spring-engineer`, `technical-writer`, `flow-analyst`, and
`github-operator` (hand-off only).

**Depends on:** nothing.

#### M02 · Drift gates · target `0.2.3`

**Outcome.** By M02, a count or version in the docs can no longer drift from the tree unnoticed.
This is measured by hand-maintained counts that CI does not check moving from **all of them to 0**.

**Scope:**

- **The counts gate.** `scripts/validate-assets.mjs` **(extended)** compares every plugin, agent,
  skill, hook, schema and version figure it finds in `README*.md`, `site/src/content/docs/**` and
  `.claude-plugin/marketplace.json` against its own tally. Any mismatch fails the build. This closes
  audit F-15 and the claim-evidence rule in `foundry-growth/…/claim-evidence-audit.md:125`.
- **Page review dates.** Every site page gets `last_reviewed` frontmatter, and the validator fails
  when it is missing.
- **ADRs.** Create `docs/adr/`. README defines it as tier T3, yet it does not exist. The first ADRs:
  - `0001` lockstep versioning and the phase-minor rule;
  - `0002` the plugin map and the coherence rule;
  - `0003` `pack.v2` versus extending `pack.v1`;
  - `0004` the engagement gate: overrides never bypass it; disabling it is explicit, recorded and reported (D1).
- **CODEOWNERS.** `.github/CODEOWNERS` gains path-level entries for `plugins/foundry-core/hooks/`,
  `schemas/` and `packs/`. With one maintainer they all name the same account, so this records
  intent and does not reduce the bus factor (R1).

**Exit criteria:**

- [x] A fixture test proves the counts gate fails when `README.md` says "twelve plugins" and the
      tree holds 13.
- [x] `ls docs/adr/000{1,2,3,4}-*.md` lists four files, each in `adr.v1` shape.
- [x] `grep -L 'last_reviewed' -r site/src/content/docs --include='*.md' --include='*.mdx'` prints
      nothing.
- [x] The three local checks pass.

**Agents:** `docs-architect` (read-only design), `technical-writer`, `solution-architect` (ADRs),
`github-operator` (CODEOWNERS proposal).

**Depends on:** M01.

#### M03 · Why Foundry · target `0.2.4`

**Outcome.** By M03, an evaluator with 90 seconds can find out why Foundry exists, how it differs
from `superpowers` alone and from ECC, and which front-page claims are measured. This is measured by
unevidenced claims on the front page and in the quickstart moving from **2 to 0**: "Ten minutes"
(`quickstart.mdx:3`) and "Foundry fixes it" (`README.md:63`).

**Scope:**

- A bilingual "Why Foundry" page, with a comparison table built only from facts dated 2026-11-29 in
  the ECC report. ECC's hackathon claim stays out, because it is unverified.
- README links the quickstart.
- The quickstart is **timed** on a clean directory, on each of the three operating systems. Each
  run is recorded with its date and the Claude Code version. If the median exceeds ten minutes, the
  claim is rewritten to the measured figure.
- "Foundry fixes it" becomes a claim about mechanism ("Foundry addresses it with a mechanism"), with
  a link to the gate tests.

**Exit criteria:**

- [x] `site/src/content/docs/{en,it}/start/why-foundry.md` exist and are linked from both indexes.
- [ ] The quickstart page states its measured duration, with the date and the Claude Code version
      of each run.
- [x] `grep -n 'fixes it' README.md README.it.md` prints nothing, or prints a sentence linked to
      evidence.
- [x] `foundry-growth`'s `guard-claims` hook raises no unevidenced-claim warning on the two pages.

**Agents:** `positioning-strategist`, `technical-writer`, `docs-architect`.

**Depends on:** M02.

#### M04 · OS × Node matrix · target `0.2.5`

**Outcome.** By M04, every kernel and plugin test runs on Windows, Linux and macOS, on every
supported Node LTS line. This is measured by CI operating systems moving from **1 to 3**, and Node
lines from **1 to 3** (22, 24 and 26 as read on 2026-11-29).

**Scope:**

- Add `strategy.matrix` to `.github/workflows/validate.yml`.
- Add `scripts/data/node-lts.json` **(new)**, with `source` (github.com/nodejs/release),
  `retrieved` and `expires`. The policy change from line 27 onward is recorded in it.
- Every action stays pinned by commit SHA, with its version in a trailing comment.
- Fix whatever Windows and macOS break: paths, CRLF, exec-form spawning, `realpath` on macOS
  (`/private/var`). Each fix gets a regression test.

**Exit criteria:**

- [ ] `gh run list --workflow validate.yml --branch main --limit 1 --json conclusion --jq '.[0].conclusion'`
      returns `success` for a run that contains **9** test jobs (3 operating systems × 3 Node
      lines).
- [x] `grep -rn 'runs-on' .github/workflows/validate.yml` shows the matrix expression, not a single
      `ubuntu-latest` for the test job.
- [x] The documented floor in `README.md`, `AUTHORING.md` and `compatibility.md` equals the oldest
      line in `node-lts.json`. The counts gate from M02 checks this.
- [ ] Coverage thresholds hold on every leg.

**Agents:** `pipeline-engineer`, `test-strategist`, `release-engineer`.

**Depends on:** M01. This milestone is on the **critical path**: every domain check is promoted only
on this matrix.

#### M05 · PowerShell gate · target `0.2.6`

**Outcome.** By M05, a destructive command typed or injected through `PowerShell` on Windows is
gated exactly as it would be through `Bash`. This is measured by ungated shell routes moving from
**2 (PowerShell on `PreToolUse` and on `PreSkillShellCommand`) to 0**, and ledger-blind outward
routes from **2 (skill-injected commands and `mcp__*` tools) to 1**. M17 closes the second.

**Scope:**

- The `PowerShell` gate (§4.5).
- The `skill-shell-command.test.mjs` twin rule.
- The `PreSkillShellCommand` ledger recorder.
- A spike that confirms the `PowerShell` tool name and payload on the pinned Claude Code version,
  against the binary and not the documentation (`AUTHORING.md` header rule).

**Exit criteria:**

- [x] A test spawns the gate on a PowerShell recursive forced delete, and on a download piped into
      an expression evaluator. It asserts `deny` on both events, exit 0 and empty stderr.
- [x] The test fails if any `Bash` gate lacks its `PowerShell` twin.
- [x] The ledger test asserts one `skill-injection` row per injected command.
- [ ] The Windows legs of M04 run these tests.

**Agents:** `appsec-reviewer` (rule review), `test-strategist`, `agent-architect` (hook design
review).

**Depends on:** M04. It is on the **critical path** for M34.

#### M06 · Install record · target `0.2.7`

**Outcome.** By M06, a user can remove or repair a Foundry install without touching a file Foundry
did not write. This is measured by `foundry uninstall --dry-run` listing exactly the files
`install.mjs` recorded: today there is no record at all.

**Scope:**

- `scripts/install.mjs` and `bin/foundry.mjs`: the `uninstall` and `repair` subcommands
  (`--dry-run` default, `--apply` to act).
- `.foundry/install-state.json`, which joins the frozen layout (§2.1).
- `test/cli.test.mjs`.
- The site CLI reference.

**Exit criteria:**

- [x] A test installs into a temporary directory, adds an unrelated file, runs `uninstall --apply`,
      and asserts that the unrelated file survives and every recorded file is gone.
- [x] `repair` restores a deleted recorded file and reports a modified one as `drift` without
      overwriting it.
- [x] `install.mjs` coverage stays ≥ 85% line and ≥ 75% branch.

**Agents:** `release-engineer`, `test-strategist`.

**Depends on:** M04.

#### M07 · Doctor coexistence · target `0.2.8`

**Outcome.** By M07, `foundry doctor` tells the user:

- when another plugin's hooks or rules overlap Foundry's;
- whether the Foundry MCP server answers;
- whether any hook script changed since release.

This is measured by `doctor` checks that can report `could-not-measure` moving from **1 (blackboard)
to 4**.

**Scope:** ideas 4 and 5 of §4.3: `hooks/integrity.json`, the validator staleness check, the
`doctor` sections, and the `audit-agent-surface` consumption. The `publish-release` runbook gains
the integrity regeneration step.

**Exit criteria:**

- [x] Editing a single byte of any hook script makes `validate-assets` fail, with the file named.
- [x] `doctor`, run with the MCP server binary missing, prints `could-not-measure` and exits 2, not
      0.
- [x] `doctor` lists overlapping hook events when a fixture plugin registers `PreToolUse`/`Bash`.

**Agents:** `agent-architect`, `test-strategist`, `runbook-author`.

**Depends on:** M04.

#### M08 · Read-before-write gate · target `0.2.9`

**Outcome.** By M08, an agent cannot overwrite an existing file it never read in the session without
the gate saying so. This is measured by unread-overwrite events that are gated moving from **0% to
100%** on the fixture suite.

**Scope:** idea 2 of §4.3. It adds lint, formatter and coverage-threshold configs to the default
`protectedPaths` in `lib/foundry.mjs:63`.

**Exit criteria:**

- [x] A test proves the first `Write` to an unread existing file escalates. It also proves the
      gate:
  - is silent after a `Read`;
  - is silent before `foundry init`;
  - is silent under `enforcement: off`;
  - is silent under an unexpired override;
  - fires under an expired override.
- [x] Writing a new file is never gated.

**Agents:** `agent-architect`, `test-strategist`.

**Depends on:** M04.

#### M09 · Correction candidates · target `0.2.10`

**Outcome.** By M09, a correction the user gives during a session becomes a reviewable memory
candidate instead of being lost. Nothing is ever written to memory automatically. This is measured
by the corrections captured as candidates in the fixture transcripts moving from **0 to all**, with
**0** facts written without `memory-curator`.

**Scope:** idea 3 of §4.3, across `prompt-context.mjs`, `session-start.mjs`,
`precompact-persist.mjs`, `agents/memory-curator.md` and `skills/memory/SKILL.md`.

**Exit criteria:**

- [x] A test proves only the matched sentence is stored, under `.foundry/scratch/`. That directory
      is gitignored.
- [x] `session-start` reports `N candidates pending`.
- [x] No code path calls `memory_write` without the curator.

**Agents:** `memory-curator`, `prompt-engineer` (matching rules), `privacy-engineer` (read-only
review of what is captured).

**Depends on:** M04.

#### M10 · Stdlib parsers · target `0.3.1`

**Outcome.** By M10, a domain check can parse CSV, INI, properties, restricted YAML, plist and
`pbxproj` tokens, sshd semantics, CIDRs and business calendars from one tested kernel library. This
is measured by duplicate parser implementations across plugins staying at **0**, while shared
parsers go from **0 to 9**.

**Scope:** `plugins/foundry-core/lib/parse/*.mjs` (§4.8), fixtures under `test/fixtures/parse/`,
and documentation in the reference pages.

**Exit criteria:**

- [x] Each parser has fixtures for CRLF, BOM, empty input and malformed input. Malformed input
      returns a `could-not-measure` value, never a throw that surfaces to a hook.
- [x] The sshd fixture includes the `50-cloud-init.conf` drop-in case, and asserts that
      first-value-wins makes `PasswordAuthentication yes` effective (research-02 FM1).
- [x] Line and branch coverage of `lib/parse/` are ≥ 95% and ≥ 85%.
- [ ] The full matrix is green.

**Agents:** `test-strategist`, `protocol-engineer` (CIDR and URL extraction), `appsec-reviewer`
(parser robustness against hostile input).

**Depends on:** M04. It is on the **critical path**.

#### M11 · Check runner · target `0.3.2`

**Outcome.** By M11, any plugin can ship a check that exits 0, 1 or 2, emits `check-result.v1`, and
counts toward real-task coverage. Every plugin also declares `incubating` or `stable`. This is
measured by plugins carrying a status marker moving from **0 to 13**, and by `task-coverage.mjs`
running in CI.

**Scope:**

- The `check-result.v1` schema plus its tests in `contracts.test.mjs`.
- The runner, in `lib/checks.mjs`.
- `scripts/task-coverage.mjs`.
- The status-marker rules in `validate-assets.mjs` (§2.5).
- A `tasks.json` catalogue for `foundry-business`, as the reference example, because it already
  ships two exit-0/1/2 scripts.

**Exit criteria:**

- [x] `validate-assets` fails on a plugin with no `metadata.foundry.status`, and on an incubating
      plugin whose marketplace description lacks `[incubating]`.
- [x] `node scripts/task-coverage.mjs foundry-business` prints `covered/total` and exits 0.
      Pointing the catalogue at a deleted script makes it exit 1.
- [x] The runner maps a check that exits 2 to `could-not-measure`, never to `pass`, and a test
      asserts it.

**Agents:** `solution-architect` (contract), `test-strategist`, `fleet-architect` (catalogue
shape).

**Depends on:** M10.

#### M12 · `pack.v2` · target `0.3.3`

**Outcome.** By M12, a pack can carry tax data, editions, normative force, owners, crosswalks and
runnable checks. Any enabled plugin can ship one, and every `pack.v1` pack still loads unchanged.
This is measured by `pack.v2` fields that a fixture pack exercises moving from **0 to all of the
§4.7 table**, while existing packs that fail to load stay at **0**.

**Scope:**

- `PACK-FORMAT.md` §v2, or `PACK-FORMAT.v2.md`.
- The kernel loader, with `parent` resolution, `subdivisions`, `adopts.*` and `site.*` facts.
- The `validate-assets` pack checks. These now validate the `theme` enum and unknown keys,
  which `validatePacks` does not do today (research-04 §6.1).
- A fixture `tax` pack and a fixture `standard` pack.
- `compliance-engine.md` reads through the loader.

**Exit criteria:**

- [x] `node --test` loads all five existing packs through the new loader, with identical control
      counts: global-baseline 40, eu 39, and the it, north-america and uk-apac-latam counts read
      before the change.
- [x] A fixture `kind: tax` pack with `parent: eu` inherits `invoice.requiredFields[]`, and a test
      asserts it.
- [x] A `normative: guidance` control can never yield `non-compliant`, and a test asserts it.
- [x] A `mapsTo` entry without `source` and `sourceDate` fails validation.
- [x] ADR `0003` records the decision and the open question Q2.

**Agents:** `solution-architect`, `compliance-engine` (read-only review), `domain-modeler`,
`test-strategist`.

**Depends on:** M11. It is on the **critical path**.

#### M13 · Lateral pilot · target `0.3.4`

**Outcome.** By M13, Foundry knows whether "Scan wide, strike narrow" improves real agent work at an
acceptable token cost. This is measured by an eval report covering arms C0, C1, C2 and C3 on 6
pilot agents, with paired confidence intervals per stratum. Today there is no eval.

**Scope:**

- The runtime-assumption spike (§4.1, four items).
- `references/lateral-strike.md`, 120 lines or fewer.
- The `strike.v1` schema and its tests.
- `scripts/sync-lateral-card.mjs` with `--check`.
- The block in the 6 pilot agents only.
- The frozen dataset, versioned and with a held-out split, built from real Foundry runs and this
  repository's history.
- `hooks/strike-check.mjs` at `lateralStrike: off`.

**Exit criteria:**

- [ ] The spike's four answers are recorded as `fact.v1` entries of type `constraint` through
      `memory_write`. (The answers are in §4.1; the facts are not written yet.)
- [x] `node scripts/sync-lateral-card.mjs --check` exits 0 on the pilot set, and exits 1 after a
      one-character edit to a block. Verified by `plugins/foundry-core/test/lateral.test.mjs`,
      2026-11-30.
- [ ] The eval report states, per stratum:
  - rigor non-inferiority;
  - the quality deltas, with bootstrap confidence intervals;
  - tokens, turns and wall-clock time;
  - skip precision on clear tasks and skip recall on complex tasks.
- [ ] Any LLM-as-judge used was calibrated against human labels first.
- [ ] The decision rule's outcome is recorded as a `decision` fact, with the dataset version and
      the run id.

**State (2026-11-30).** The following parts of the scope are built:

- the spike (§4.1);
- `references/lateral-strike.md` (120 lines);
- `strike.v1`, with `lib/strike.mjs`;
- `sync-lateral-card.mjs`;
- the conditional block in the six pilot agents (`data/lateral-pilot.json`);
- `strike-check.mjs`, registered at `lateralStrike: "off"`;
- the eval harness and the frozen `evals/lateral-strike/dataset.v1.jsonl`, which holds 99 items
  from 55 commits with a held-out slice of 33.

`appsec-reviewer` and `test-strategist` gained the `blackboard_write` tool the Card names.

**No eval has run.** The eval-report, judge and decision boxes stay unticked. The dataset's classes
are heuristic labels, its chaotic stratum is empty, and its minimum detectable effect is about
15 points on the dev slice. Those limits are stated in `evals/lateral-strike/README.md`.

**Agents:** `llm-evaluator`, `prompt-engineer`, `agent-architect`, and the six pilot agents.

**Depends on:** M11 (`strike.v1` follows the contract rules).

#### M14 · Lateral rollout · target `0.3.5`

**Outcome.** By M14, every agent carries the protocol the eval justified, and none can drift from
it. This is measured by agents with a current block, or a justified exemption, moving from **6 to
81**, and drift detected in CI moving from **no to yes**.

**Scope:**

- Run `sync-lateral-card.mjs` across all `plugins/*/agents/*.md`, in the form the M13 decision rule
  allows (§4.1).
- `AUTHORING.md` §9.
- The `validate-assets` block checks.
- The `lateral.enabled` config key, default `false` (D3), and the switch mechanism chosen in M13.
- `lateralStrike: warn`, effective only in projects that opted in.
- The rollback (removing the block) is exercised once before `warn` is enabled.
- The mission sentence in `README.md` and on the site says the protocol is opt-in until measured.

**Exit criteria:**

- [x] `node scripts/sync-lateral-card.mjs --check` runs in `validate.yml` and is green. (Step added;
      exits 0 on this tree; exits 1 on a static block, verified by `lateral.test.mjs`, 2026-12-05.)
- [ ] `validate-assets` fails on an agent without the block, unless `lateral-exempt.json` names it
      with a non-empty reason.
- [ ] A one-line `strike.v1` skip record appears in a real orchestrated wave, and a review of 20
      records for theatre is attached to the release notes.
- [x] A test proves that with `lateral.enabled` absent or `false` an agent receives no protocol
      text, and that with `true` it does. (`plugins/foundry-core/test/lateral-rollout.test.mjs`,
      2026-12-05; hook level, not a live session.)
- [ ] The README mission sentence states the default and the eval result (§4.1).

**Agents:** `prompt-engineer`, `llm-evaluator`, `runbook-author` (a "changing the protocol"
runbook).

**Depends on:** M13.

**State (2026-12-05).** Built, as decision D3 requires, opt-in and off:

- the Card is injected by `hooks/lateral-inject.mjs` (`SubagentStart`) only when
  `lateral.enabled` is `true`; the six pilot agents no longer carry a static block, which also
  removes the ~190-token cost the M13 pilot recorded;
- `AUTHORING.md` §9, the `lateral protocol` drift gate in `validate-assets`, `--rollback` in
  `sync-lateral-card.mjs`, and the `change-lateral-protocol` runbook;
- the exempt list `scripts/lateral-exempt.json` (empty). It binds the roster only when
  `lateral-pilot.json` sets `enforceAllAgents: true`, which stays `false` until the M13 eval
  decides a wider rollout. So the "agent without the block fails unless exempt" box stays open:
  the rule exists and is tested with the flag on, but is not in force.

Not done, because each needs the M13 eval or live sessions: widening from 6 to 81 agents, the
`lateralStrike: warn` default, the real-wave skip record and 20-record theatre review, and the
README sentence's eval result (it says nothing has been measured). The rollback was exercised in
tests only, not on a project that had opted in.

#### M67 · Lateral default on · target: the patch after its trigger holds

**Outcome.** By M67, projects get "Scan wide, strike narrow" without opting in, because it was
measured to help. This is measured by the `lateral.enabled` default moving from **`false` to
`true`**.

**Trigger.** The M13 decision rule passes on data from opted-in real projects (E1 rows), not only on
the frozen dataset. Until then this milestone does not ship, and it holds no place in any phase
gate.

**Exit criteria:**

- [ ] The eval report on real-project data is attached, with per-stratum intervals.
- [ ] The default is flipped only for the strata where the rule passed; the others stay opt-in.
- [ ] `CHANGELOG.md` states the change as behaviour-visible, with the opt-out key.

**Agents:** `llm-evaluator`, `prompt-engineer`.

**Depends on:** M14 and E1.

#### M15 · Signals and change-impact · target `0.3.6`

**Outcome.** By M15, an agent that notices a consequence for another domain can hand it to that
domain's owner, and a deliberate change can be traced to every department artefact it must touch.
This is measured by cross-domain observations that are routed and dispositioned in the fixture wave
moving from **0 to all**.

**Scope:**

- The `signal.v1` and `change-impact.v1` schemas and their tests.
- The orchestrator's end-of-wave routing.
- The playbook updates (`audit.yaml`, `feature-delivery.yaml`).
- The `doctor` report of undispositioned signals.
- `scripts/check-change-impact.mjs`, which returns 0, 1 or 2.

**Exit criteria:**

- [ ] A fixture wave emits 3 signals. The orchestrator dispositions all 3, and `doctor` reports 0
      pending.
- [ ] A fixture pricing manifest that lists `support/macros/refunds.md` without changing it makes
      `check-change-impact` exit 1. A dated waiver makes it exit 0.
- [ ] A 4th signal from one agent run is rejected.

**Agents:** `foundry-orchestrator`, `solution-architect`, `integration-architect`.

**Depends on:** M11 and M14. The routing reads `strike.v1` step 8.

#### M16 · Scale profiles · target `0.3.7`

**Outcome.** By M16, a solo founder, an SME and an enterprise get the right strictness from one
flag. This is measured by the dimensions in §4.9 driven by the `scale` key moving from **0 to 8**.

**Scope:**

- The `profile --scale` flag and the `config.json` `scale` key.
- The per-scale defaults table as data: `profiles/scales.json` **(new)**.
- The `doctor` display.
- The site profile pages, in both languages.

**Exit criteria:**

- [x] Applying each of the 5 context profiles × 3 scales produces a valid `config.json`, and a test
      covers all 15 combinations.
- [x] `scale: enterprise` makes a Tier 2 fixture action demand a distinct approver. `solo` does not.
- [x] The existing profile names are unchanged.

**Agents:** `fleet-architect`, `requirements-analyst`, `technical-writer`.

**Depends on:** M11.

#### M17 · Connector tiers · target `0.3.8`

**Outcome.** By M17, no outward action through an MCP connector happens without confirmation, and
none happens without a ledger row. This is measured by outward connector actions that are gated and
recorded moving from **0% to 100%** of the fixture tool names.

**Scope:**

- `data/outward-tools.json`.
- The `PreToolUse` `mcp__.*` gate.
- The action-ledger matcher extension.
- The spike on regex matchers and on headless `ask` (§4.10).
- The `doctor` Tier 1 health line, which reuses M07.

**Exit criteria:**

- [x] A fixture `mcp__acme__send_invoice` call is gated with `ask`, or with `deny` in headless mode,
      and produces one ledger row. (`node --test plugins/foundry-core/test/connector-gate.test.mjs
      plugins/foundry-business/test/connector-ledger.test.mjs`; the headless `deny` is the runtime's
      own conversion of `ask`, measured once in the spike below, not by a test.)
- [x] A fixture `mcp__acme__list_invoices` call is neither gated nor ledgered (same two tests).
- [x] The spike's answers are recorded as `constraint` facts (`fact-0020`, `fact-0021` in
      `.foundry/memory/facts/`).

**Spike notes (2026-12-05, Claude Code 2.1.337; raw evidence in the main checkout's
`.foundry/scratch/m17-spike-2026-12-05/`, gitignored).**

- **Regex matchers.** A `PreToolUse` entry with matcher `^Rea.*` fired on `Read` in both modes
  measured. The gate's `mcp__.*` matcher relies on this (`fact-0020`). A regex inside an `a|b`
  alternation was not measured, so the ledger's connector matcher is its own group.
- **Headless `ask`.** In `claude -p`, both `default` and `dontAsk` turned the hook's `ask` into a
  denial: the reason reached the model in the tool result and the call was listed under
  `permission_denials` (`fact-0021`). `bypassPermissions` was **not measured** and is not claimed to
  work. The gate's reason therefore reads as a denial too and names `connectors.toolClasses`.
- **Not measured.** A regex matcher on `PostToolUse` or `PostToolUseFailure`, and any real `mcp__`
  tool name, were not exercised in the spike; the ledger's connector rows are tested by piping
  payloads into the hook, not through a live runtime.

**Progress (2026-12-05, branch m17-connector-tiers).** Done: `data/outward-tools.json` (unknown
`mcp__` names are outward; Foundry's own server is `local`), `hooks/connector-gate.mjs` on
`PreToolUse` `mcp__.*`, the `connectors` config key (`gate`, `toolClasses`), the ledger's `mcp__.*`
groups on `PostToolUse` and `PostToolUseFailure` (rows carry the tool name, server and outcome,
never inputs), the `scale: enterprise` approver as an attestation in `.foundry/approvals.json`
(deny without one; a record, not authentication), and the `doctor` connector-tier line. Open: the
attestation proves nothing about identity; `bypassPermissions` behaviour is unmeasured; the M07 probe
only starts Foundry's own server, so third-party connectors reach the Tier 1 line only through M70.


**Agents:** `agent-architect`, `integration-architect`, `privacy-engineer` (read-only).

**Depends on:** M05 and M16.

#### M68 · Model registry and routing policy · target `0.3.9`

**Revision 2i (D48).** A "planning" row joins the work-class table of `AUTHORING.md` §2. One box is
added for it below. Work on this milestone has started: the box is 1 on 8 (12.5%), under the 20% of
trigger T2, so the milestone is not split.

**Outcome.** By M68, the maintainer can tell from one command whether every agent's declared model
and effort match its work class and whether any pinned model id is retired. A scale profile can also
lower cost without ever weakening adversarial verification. This is measured in two ways:

- agents whose declared model is checked against a sourced registry move from **0 of 81 to 81 of
  81**. If the tree has changed, the agent count at the release commit replaces 81;
- accepted model forms with an `AUTHORING.md` §2 rule move from **3 of 6 to 6 of 6** (§4.12
  baseline).

Today there is no registry, no audit and no rule for `fable`, `inherit` or pinned ids.

**Scope:**

- The spike (§4.12, questions 1–5).
- `plugins/foundry-core/data/models.json` **(new; data)**, with `source`, `checkedOn` and `expires` on
  every entry, no price and no capability claim.
- `plugins/foundry-core/data/agent-classes.json` **(new; data)**: each agent mapped to one
  `AUTHORING.md` §2 row.
- `AUTHORING.md` §2 rules for `fable`, `inherit` and pinned ids, each written from a spike fact or
  from the M13 dataset.
- `foundry models audit` **(new)**, with the three exit codes of §2.3 and `--json` output as
  `check-result.v1`. It checks that:
  - every declared model value is known to the registry;
  - the declared model and effort match the agent's work class;
  - no pinned id has a published retirement date in the past;
  - the registry is present, parseable and not past `expires`;
  - no `scales.json` override touches the adversarial-verification class.
- `foundry models audit --diff <base>`, plus `plugins/foundry-core/data/model-change-evals.json`
  **(new; data)** for the eval-before-change rule (§4.12).
- The `models` block in `profiles/scales.json` (M16), with the invariants in §4.12.
- A `doctor` line: the registry's oldest `checkedOn`, and every model override in effect.
- `validate-assets.mjs` **warns**, and does not fail, on a `claude-…` id that has no registry entry.
  Its accepted list is unchanged.
- `AUTHORING.md` and the site pages that cite §2, in both languages.

**Exit criteria:**

- [ ] The five spike answers are recorded as `constraint` facts through `memory_write`, each with its
      source URL or binary version. A question the sources cannot settle is recorded as unsettled,
      not answered.
- [x] `node plugins/foundry-core/bin/foundry.mjs models audit` **(new)** exits 0 at the release
      commit. A deviation counts as clean only when the agent body carries its one-line
      justification (`AUTHORING.md` §2), and the output lists every such justified deviation by
      agent name.
- [x] Fixtures, one each:
  - an adversarial-verification agent declared `haiku` with `low` exits 1;
  - a pinned id whose registry entry has a past retirement date exits 1;
  - a missing, unparseable or expired `models.json` exits 2;
  - an agent with no `agent-classes.json` entry is reported `could-not-measure` and exits 2;
  - a `scales.json` override that changes the adversarial class's model or effort exits 1;
  - the unmodified tree, with a complete registry fixture, exits 0.
- [x] `node --test plugins/foundry-core/test/models.test.mjs` **(new)** passes. It shows that every
      registry entry has `source`, `checkedOn` and `expires`, and that the file has no `price`,
      `cost` or free-text capability key.
- [x] On a fixture branch that changes an `opus` agent to `sonnet`,
      `models audit --diff main` exits 1 with no recorded eval run. It exits 0 once
      `model-change-evals.json` names a run id and the M13 dataset version.
- [ ] `AUTHORING.md` §2 has a rule for each of `fable`, `inherit` and pinned ids, and each rule cites
      its fact id. A rule the evidence could not settle says so, and defaults to "declare only with a
      justification".
- [x] Under `scale: solo` with a fixture override, `foundry doctor` prints the override and the
      profile that set it, and still shows the adversarial class at `opus` with `xhigh`.
- [x] `node scripts/validate-assets.mjs` exits 0.
- [ ] Added by revision 2i (D48): the work-class table of `AUTHORING.md` §2 has a "planning" row;
      the planning, strategy and design agents declare it; `node scripts/validate-assets.mjs` exits
      0; `docs/proposals/m68-planning-row.md` is removed in the same change.

**Progress (2026-11-30, branch wip/m68).** Done: `models.json` and `agent-classes.json`, `foundry models audit` (no `--json` `check-result.v1` shape, no `--diff`, no `scales.json` check, no `doctor` line), the validator warning, `AUTHORING.md` §2 rules (without fact ids). Not done: the five spike facts through `memory_write`, `model-change-evals.json`, the `scales.json` `models` block (M16 is not built), the fixtures for the last three. Unticked boxes are not met.

**Progress (2026-11-30, branch wip/m16).** Done with M16: the `scales.json` `models` block, the `models audit` scales check (`--scales`; the adversarial-override fixture exits 1) and the `doctor` lines; the Fixtures and `doctor` boxes are ticked on tests in `scales.test.mjs` and `models.test.mjs`. Not done: the session-start override line (§4.12 invariant 2).

**Progress (2026-12-05, branch m68-routing-policy).** Done: `models audit --json` as `check-result.v1`; `models audit --diff <base>` with `model-change-evals.json` (data; no eval run, none recorded), ticked on `model-routing.test.mjs`; the session-start override line; `independentClass` per agent from the blind labelling (62 of 81 agree with the declared models, kappa 0.57). Proposal only, not adopted: `docs/proposals/m68-planning-row.md`. Not done: the five spike facts through `memory_write`, the `AUTHORING.md` fact-id citations. Those boxes stay unticked.

**Agents:** `ai-cost-controller`, `llm-evaluator`, `agent-architect`, `fleet-architect`.

**Depends on:** M11 (the three-code convention and `check-result.v1`), M13 (the frozen dataset the
eval-before-change rule runs on) and M16 (`profiles/scales.json`).

#### M69 · Measured token accounting and budgets · target `0.3.10`

**Outcome.** By M69, a user can see what a session, an agent and a model actually consumed, kept
apart from what Foundry estimated, and can set a budget that warns before a wave or workflow
overspends. This is measured in two ways:

- figures printed by `foundry tokens` and `token_report` that carry an `estimated` or `measured`
  label move from **0% to 100%**;
- event kinds that record usage or the model that ran move from **0 to 2** (`usage`,
  `model_switch`).

Today every figure is an unlabelled estimate at about 4 characters per token (§4.12 baseline).

**If the spike confirms no usage source.** Whether a source exists is a runtime fact the maintainer
cannot cause, so it must not hold the Phase 1 gate hostage (§5.2). On that path:

- the measure reads: labelled figures **0% to 100%**, all `estimated`; usage-recording kinds **0 to
  1** (`model_switch` only);
- the measured half (the `usage` kind, measured figures and the cache-read ratio) moves to §9 with
  the reason *blocked by unresolved dependency*, and returns when a later spike finds a source;
- budgets compare against `estimated` figures and say so in every warning.

Only the boxes marked **(source path)** below are skipped on that path. The spike fact recording
"no source" is itself an exit criterion.

**Scope:**

- The spike (§4.12, questions 6–10).
- A standard-library usage adapter, `plugins/foundry-core/lib/usage.mjs` **(new)**, for the source
  the spike confirms. If no source is confirmed, M69 ships the labels, the budgets in `warn` mode and
  the `model_switch` event, and states in `CHANGELOG.md` that measured usage is unavailable and why.
- The `usage` and `model_switch` event kinds, written through a key allowlist.
- The `estimated` and `measured` labels in `foundry tokens` and `token_report`, and the cache-read
  ratio.
- A record-only `PostModelSwitch` hook, with the cache-invalidation notice conditional on spike
  question 8.
- The `tokenBudgets` key, with `warn`, and `stop` only if spike question 9 allows it.
- Cost through the existing `ai-spend-report` skill. The `token-budget` skill is updated to read
  measured figures first.
- `usage.v1`, only if the spike shows it is needed (§4.12 "Contract").

**Exit criteria:**

- [ ] The five spike answers are recorded as `constraint` facts through `memory_write`, each with its
      source.
- [x] With no measured source configured, `foundry tokens` labels every figure `estimated` and prints
      why, and every figure in the `token_report` response carries `"basis": "estimated"`. A test
      fails on any unlabelled figure.
- [x] **(source path)** On a fixture source of the confirmed shape, `foundry tokens` prints per-session, per-agent and
      per-model counts labelled `measured`, and they equal the fixture totals exactly.
- [x] **(source path)** A fixture source without cache counts prints the cache-read ratio as `could-not-measure`,
      never `0`.
- [x] Redaction test: every key written in a `usage` or `model_switch` event is in the allowlist, and
      a fixture source that contains prompt text produces no prompt text in `events.jsonl`.
- [ ] A fixture `PostModelSwitch` payload produces exactly one `model_switch` event. The
      cache-invalidation notice appears only if the recorded spike fact says a switch invalidates the
      cache, and the test reads that fact rather than hard-coding the answer.
- [x] A budget fixture: a wave that exceeds its `tokenBudgets` entry in `warn` mode prints one
      warning and records it as a field on the existing `session_end` event, so no third event kind
      is added. The warning states whether the figures are `estimated` or `measured`.
- [x] If spike question 9 found `stop` unenforceable, configuration validation rejects `stop` with a
      message, and a test proves it is not accepted silently. If it found `stop` enforceable, a
      fixture wave over budget in `stop` mode is stopped, in interactive and in headless mode, and
      produces one ledger row.
- [x] `node plugins/foundry-economics/skills/ai-spend-report/scripts/aggregate-events.mjs`, extended
      by this milestone if it does not yet read `usage` events, run on the fixture with no `pricing.json` prints `<<UNPRICED>>` on every cost
      line, never `0`. With a fixture `pricing.json` whose `asOf` is older than 90 days, it flags the
      date.
- [x] If `usage.v1` was added, it lives in `plugins/foundry-core/schemas/`, has tests, and its §4.11
      row with the E9 evidence is in the same patch. If not, `CHANGELOG.md` says no contract was
      needed and why.
- [x] `node --test 'plugins/*/test/*.test.mjs'` passes, and the kernel still has no runtime
      dependency.

**Agents:** `ai-cost-controller`, `observability-engineer`, `privacy-engineer` (read-only),
`agent-architect`.

**Depends on:** M11 (the check and output conventions). M68 is **not** a dependency: without the
registry, per-model figures show the model id exactly as the source reports it, and nothing breaks.

#### M70 · Connector catalogue · target `0.4.0`

**Outcome.** By M70, a user can see which platform connectors Foundry knows about, which are
configured on their machine, what each one can read and what each one can change, and every consumer
check keeps working without them. This is measured in two ways:

- requested connectors (Google Search Console, GA4, Google Play Console, App Store Connect) with a
  researched catalogue entry move from **0 of 4 to 4 of 4**. "Researched" means every field holds a
  sourced, dated value, or `unknown` together with the sources searched, the `checkedOn` date of
  the search and the open question. A bare `unknown` does not count;
- requested connectors whose state `doctor` reports move from **0 of 4 to 4 of 4**.

Proposed connectors (§4.13): **all seven were accepted by D56 (revision 2i)** and are inside this measure.
Today there is no catalogue, and `doctor` reports no connector by platform.

**Scope:**

- A research task first: the five questions of §4.13 for each requested connector, each answer with
  `source` and `checkedOn`, and each official or community claim checked by `evidence-verifier`.
- `plugins/foundry-core/data/connectors.json` **(new; data)**, with the fields of §4.13 and the
  proposed rows marked `proposed`.
- A cross-check against `outward-tools.json` (M17): every `outwardTools` name is gated, or the
  pattern list is extended.
- The `doctor` connector section and the `connectors.map` key.
- `plugins/foundry-core/scripts/check-connector-credentials.mjs` **(new)** for `.p8` files and JSON
  key files, called by the `secret-hygiene` skill.
- A `privacy-engineer` note on every entry with personal data.
- The Tier 0 fallback convention for consumer checks.
- A site page listing the catalogue, in both languages.

**Exit criteria:**

- [ ] Each of the four requested entries has every field filled, with `source` and `checkedOn`, or
      set to `unknown` with the sources searched, the search's `checkedOn` and the open question.
      `node --test plugins/foundry-core/test/connectors.test.mjs` **(new)** fails on a missing
      `checkedOn`, on a value with no `source`, on an `unknown` with no `searched[]` list, and on a
      proposed entry counted as requested.
- [ ] The same test runs every `outwardTools` name through the M17 `outward-tools.json` matcher and
      fails on any name that would not be gated. Every name that publishes a Play release, changes a
      staged rollout, submits an App Store review or releases a version is listed in `irreversible`.
- [ ] `foundry doctor`, on a fixture MCP configuration with one mapped server, prints that connector
      as `configured` and the other three as `absent`. With no readable MCP configuration it prints
      `could-not-measure`, not `absent`.
- [ ] `node plugins/foundry-core/scripts/check-connector-credentials.mjs` **(new)**, which the
      `secret-hygiene` skill calls, exits 1 on a fixture repository that holds a `.p8` file or a JSON
      file with a `private_key` field, 0 on a clean fixture and 2 when the path cannot be read. Every
      `credentials` location in the catalogue is outside the repository.
- [ ] Each of the GA4 and Search Console entries, and every other entry whose `personalData` is not
      `none`, holds a `privacyNote` field with `reviewedBy: privacy-engineer` and a `checkedOn`
      date. The `connectors.test.mjs` test fails when it is missing.
- [ ] A fixture consumer check with no connector and no dated export exits 2. With a dated export
      it exits 0 or 1 and records `tier: 0`.
- [ ] The local `analytics-mcp` observation appears in the GA4 entry with provenance `unknown`,
      unless the research established it with a source.
- [ ] Added by revision 2i (D56): HubSpot, Zendesk, QuickBooks, Google Ads, Merchant Center, Stripe
      and Bing Webmaster Tools each have a catalogue entry that answers the research questions of
      §4.13 at the source, with `checkedOn` and `expires`; an entry whose server, scopes or terms
      could not be verified says so and is not counted as verified.

**Agents:** `integration-architect`, `evidence-verifier` (read-only), `privacy-engineer`
(read-only), `supply-chain-guardian` (connector provenance).

**Depends on:** M17 (the Tier 2 gate and `outward-tools.json`, against which the catalogue is
checked).

#### M73 · Code-side flows · target `0.4.1`

**Moved here by revision 2c-a (decision D17).** M73 keeps its number. It was written for Phase 5;
the maintainer asked for it as early as its dependencies allow. Its real dependencies are all
Phase 1 milestones: the check runner (M11), the kernel pack loader (M12), `change-impact.v1` (M15)
and the action ledger (M17). Phase 1 is therefore the earliest phase it can be in, and it follows
M70 so that no printed target of M01–M70 moves. The price is one more milestone in the Phase 1 gate.
If that delay is not wanted, M73 can move to the start of Phase 2: nothing in Phase 2 depends on
it.

Moving it early cost three things, and the scope below absorbs them:

- **Control identifiers.** The `std-*` packs of M55–M58 do not exist yet. M73 maps its flows to the
  control IDs already shipped and loaded through M12: the `gbl-iso27001-*`, `gbl-soc2-*`,
  `gbl-asvs-*`, `gbl-sbom-*`, `gbl-licence-*` and `gbl-supplychain-provenance` controls of
  `global-baseline.json`, and the CRA controls of `eu.json`. When M55–M58 ship, their `std-*`
  controls link to these through `mapsTo` (§4.7). The flow-map test fails on any identifier no
  loaded pack contains, so the re-pointing cannot be skipped.
- **The plugin.** M73 scaffolds `plugins/foundry-standards/` (`incubating`) through the
  `author-new-plugin` runbook. M55 then extends it.
- **Two flows wait for later checks.** F07 (incident) records the postmortem now and gains the
  regime clocks when M39 ships, and the I9 corrective-action link when M72 ships. F08 (dependency
  intake) records the SBOM diff and the licence verdict now, and gains the vendor row when M29
  ships. Until then, the missing part of each record is reported as `undetermined`, never as
  present.

**Outcome.** By M73, an engineering team implements its security and quality standards in the way
it already works: requirements, design, pull request, CI, release, change, incident and dependency
intake each leave the record the controls ask for. This is measured in two ways:

- flows F01–F08 of §4.14.4 that report `evidence-complete` on fixtures move from **0 of 8 to 8 of
  8**;
- flows F01–F08 that report a measured state on **this repository** (any state of §4.14.4 except
  `could-not-measure`) move from **0 of 8 to 8 of 8**. A `gap` here is a truthful result and
  becomes an issue; `no-occurrence` is expected for F07 if no incident happened in the period.

**Scope:**

- `plugins/foundry-standards/data/flows.json` **(new; data)** with rows F01–F08, and
  `scripts/flow-map-check.mjs` **(new)** with the §4.14.4 state set.
- For each flow, the mechanism of §4.14.3 that leaves its record, the control identifiers it serves
  from the packs loaded today, the owner and `repoObservable`.
- `scripts/evidence-index.mjs` **(new)**: control identifier → records, with dates, over a stated
  period. This is the population an auditor samples from (§4.14.3).
- Gaps found on this repository become issues (handed to `github-operator`), never silent passes.

**Exit criteria:**

- [ ] `node plugins/foundry-standards/scripts/flow-map-check.mjs --domain sdlc` exits 0 on the
      fixture repository, with every F01–F08 row `evidence-complete` and at least one dated record.
- [ ] The same command on this repository prints a measured state for each of F01–F08, and every
      `gap` it prints has an open issue (handed to `github-operator`).
- [ ] A fixture in which the F04 record glob matches nothing exits 1, and one in which the CI
      artefact directory is unreadable exits 2.
- [ ] A flow row citing a control identifier that no loaded pack contains exits 1.
- [ ] With M39 and M29 not yet shipped, F07 and F08 report the missing part of their record as
      `undetermined`; a test asserts that neither reports `evidence-complete` from the partial
      record.
- [ ] `node plugins/foundry-standards/scripts/evidence-index.mjs --period 2026-01-01..2026-12-31`
      lists, for each F03 control, every merged pull request in the period with its approval
      record; a test compares the count with a fixture forge export.
- [ ] `foundry-standards` carries `metadata.foundry.status: incubating` and `defaultEnabled:
      false`, and `node scripts/validate-assets.mjs` exits 0.

**Agents:** `compliance-engine`, `supply-chain-guardian`, `pipeline-engineer`, `release-engineer`,
`requirements-analyst`, `solution-architect`, `sre-planner`, `appsec-reviewer`.

**Depends on:** M11, M12, M15 and M17.

#### Phase 1 gate

- [ ] M01–M17 and M68–M70 are all released as patches, each with its own `CHANGELOG.md` section.
- [ ] M73 (moved here by revision 2c-a, D17) is released as a patch with its own `CHANGELOG.md`
      section.
- [ ] The full CI matrix is green on `main` at the release commit.
- [ ] `node scripts/validate-assets.mjs` exits 0, its tally matches every document (M02 gate), and
      every plugin has a status marker.
- [ ] Every vertical's `foundry-core` range reads the current minor (§2.4 command; it reads `^0.3.0` while the sequence is in `0.3.x`, and is rewritten at each minor).
- [ ] `flow-analyst` has published the first measured cycle-time distribution over the Phase 1
      patches. Phase 2 estimates are stated as ranges derived from it, with a p80 value.
- [ ] The risk register (§7) is re-scored with the `risk-review` skill, and its movement is stated.

### 5.4 Phase 2: Business departments

**Current work since D39 (revision 2f).** *Superseded: "starts only after the Track V gate passes" (D24, revision 2d).* The consulting-department requirements that extend this phase's milestones are in the department milestones of §5.15 (revision 2g, D38), each of which names the milestone here that it extends. The printed targets below
were renumbered on 2026-12-08 under the roll-over rule (§2.4, revision 2h), in the order they had; Track V patches
(§5.13) are interleaved with them by ordinal, not by number.

**Phase outcome.** By the Phase 2 gate, a company running on Foundry can check its own accounting (in IT,
the EU, the UK and the US), finance, sales, marketing, social, support, HR, procurement, contracts,
product, strategy and operations artefacts. Every check exits 0, 1 or 2 and is wired to the other
departments it affects. This is measured by department plugins with a task catalogue and coverage
greater than 0 moving from **1 (`foundry-business`) to 13**. Promotion to stable is a Track E
matter.

**Shared rules for every Phase 2 milestone:**

- **Order of work.** The plugin is scaffolded as `incubating` through the `author-new-plugin`
  runbook, whose eight traps apply. Then come the task catalogue, the checks and the fixtures. The
  agent comes last, and only if a catalogue task needs judgement that a check cannot give.
- **Tiers.** Tier 0 checks ship first. Tier 1 and Tier 2 come only through M17.
- **Glossary collisions get qualified names.** Research-03 §9 found three:
  - "ledger" means the Foundry action ledger in 30 files, so accounting says **general ledger**;
  - "pipeline" means CI/CD in 107 files, so sales says **sales pipeline**;
  - "ticket" means a tracker issue in 53 files, so support says **support ticket**.
- **Practitioner review.** Every milestone opens a Track E row (E1) for review by someone who
  works in that department. **Revision 2i (D55):** the row is opened; a review is evidence when
  someone offers it, and a condition neither for the milestone nor for promotion.

#### M66 · Agent office · target `0.4.2`

**Revision 2i (D82, D90).** The statusline and the notifications live in both `foundry-office` and
the kernel CLI. A live overlay of agents on the project map is accepted: events record file paths,
locally only, under the allowlist `privacy-engineer` defines. Nothing here is hosted (§9).

M66 is scheduled first in Phase 2, immediately after the Phase 1 prerequisites, because it makes
all later agent work visible while it happens. Its ID is M66 because it was added after M01–M65
were assigned: IDs are stable, not ordered. It is **opt-in** and **outside every kernel gate**. The
phase gate does not wait on it.

**Decision D5 (maintainer, 2026-11-29).** M66 is both a faithful live monitor and a polished visual
experience, and neither half may be traded for the other. It ships **both renderers at once over
one shared event stream**. The delivery design comes from the tech-scout ADR
(`.foundry/blackboard/office-scouting/tech-scout.json`, `adr.v1`, 2026-11-29). That ADR
scored a hooks + `node:http` + SSE page (option A) against a mod pane (option B). Its strongest
counter-argument was that a mod alone needs no port and no process, and the maintainer answered by
taking both.

**Outcome.** By M66, a user who enables `foundry-office` can watch, beside the chat and in a
browser, from real hook data only:

- **who** is working: each agent, in the room of its plugin;
- **on what**: its agent type and the tool it is running;
- **for how long**: the elapsed time of each agent run and each tool call (`duration_ms`);
- **who is blocked or waiting**: a tool call with no completion past a configured threshold, a
  failed tool call, or a `handoff.v2` whose `status` is `blocked` or `awaiting-reply`;
- **handoffs**: which agent started which, from `SubagentStart`/`SubagentStop` pairs and from the
  `to` and `status` fields of `handoff.v2` artifacts.

This is measured by state fidelity on replayed sessions, and by both renderers showing the same
event within the stated latency (exit criteria). Today there is no monitor at all.

**Inspiration and originality.** alminisl/agent-office has **no licence**: no LICENSE file, a 404
from the GitHub licence API, and "License: TBD" in its README (tech-scout ADR). No rights are
granted, so **ideas only** are taken: busy/waiting/idle status, subagents as helpers at the parent's
desk, a demo mode with fake data, an Origin/Host-checked localhost API, and replay from timestamps.
No code, sprites, palettes or layouts are used (`AUTHORING.md` §0.2). Unlike agent-office, Foundry
reads **documented hook fields**, not undocumented session files and transcripts. All art is
**procedurally generated** from a seeded hash of `agent_type`, and no image asset ships.

**1. The event stream (one source for both renderers).**

| Aspect | Decision |
|---|---|
| Hooks | async, exec-form, **record-only** hooks on `SessionStart`, `SubagentStart`, `SubagentStop`, `PreToolUse`, `PostToolUse`, `TaskCreated`, `TaskCompleted` and `Stop`. Each never returns a decision, always exits 0 with no stdout, and fails open. A validator rule **(new)** fails if any `foundry-office` hook emits `permissionDecision` or `decision`. |
| File | `${CLAUDE_PLUGIN_DATA}/events.jsonl`: one file for all sessions, outside the project tree, size-capped and rotated |
| Fields (allowlist) | hook-stamped `ts`, `event`, `session_id`, `agent_id`, `agent_type`, `tool_name`, `tool_use_id`, `duration_ms`, `task_id` |
| Never recorded | `tool_input`, tool output, `last_assistant_message`, `task_description`, prompts, file paths or contents |
| Hygiene | a `SubagentStop` with an empty `agent_type` is dropped; `SubagentStart` is deduplicated on `agent_id` |
| Format choice | **plugin-local and documented**, as `plugins/foundry-office/references/event-format.md` plus a JSON Schema in the plugin. It is not a kernel contract while incubating, because only this plugin produces and consumes it and the kernel's frozen surface (§2.1) should not grow for a viewer. If a second plugin ever consumes it, it moves to `plugins/foundry-core/schemas/office-event.v1.schema.json` as a new file, which `fact-0015` permits. |

**2. Browser renderer.**

- A `/foundry-office:office` command starts `bin/office.mjs`: a `node:http` server bound to
  **127.0.0.1 only**. It checks `Origin` and `Host`, requires a per-run token in the printed
  URL, and pushes events over **Server-Sent Events**.
- The page is one canvas with original procedural sprites, using system fonts only. It makes no
  external request, under a CSP of `default-src 'self'`.
- It shows **all sessions**. Each plugin is a room, taken from the `agent_type` prefix before
  `:`. A lobby holds unprefixed built-in agents, and a corner office holds the main session. Each
  `agent_id` gets a desk, and subagents work as helpers beside their parent.
- Poses distinguish working, waiting, blocked and done. A reduced-motion mode exists. An accessible
  text panel mirrors the state, so the canvas is never the only channel (WCAG 2.2).
- A port collision fails loudly and names the occupying port. The URL is printed: no browser is
  launched, which keeps it cross-platform.

**3. Mod-pane renderer.**

- A Claude Code mod pane beside the chat reads **the same `events.jsonl`**. It is a Raster view in
  the terminal and an Svg view in Desktop and VS Code, per the mods reference the ADR read on
  2026-11-29.
- It needs no port and no extra process, and shows the current session's office.
- Known limits from the ADR: the mods API changed between 2.1.287 and 2.1.331; the pane is not
  available in WSL or SSH Desktop sessions; mod code runs unsandboxed in-process. The browser page
  covers those cases.

**Shared model.** A pure state reducer (events → sessions, rooms, desks, durations, blocked,
handoffs) is used by both renderers and by the tests. Fidelity is tested once, and both views draw
from the same truth. A state the events do not support is shown as **unknown**, never drawn as busy.

**Exit criteria:**

- [ ] **Same event, both renderers, measured latency.** For a scripted session on each of Windows,
      macOS and Linux, the time from the hook's `ts` to the event appearing is measured in **both**
      the browser page and the mod pane. The p95 is ≤ 2 s in each, and the figures are recorded in
      the release notes. A test asserts both renderers reach the same reducer state for the same
      event sequence.
- [ ] **Hook overhead measured on all three operating systems.** The p95 wall time per hook
      invocation is measured on the M04 Windows, macOS and Linux legs and reported by `doctor`.
      The ADR's threshold is ≤ 100 ms on Windows. Above it, the milestone does not ship.
- [ ] **Nothing fetched from outside.** A test loads the page and asserts zero requests other than
      to 127.0.0.1. The mod is checked for network calls. The CSP is asserted.
- [ ] **No tool input or message recorded.** A fixture session whose `tool_input` and messages
      contain marker strings is replayed through the hooks, and a test asserts that no marker appears
      in `events.jsonl` and that every recorded key is in the allowlist.
- [ ] **Opt-in, and clean removal.** With the plugin not enabled, no hook runs and no file is
      written. The plugin never edits `~/.claude/settings.json`. Disabling or uninstalling it
      leaves no hook registered, no process running and no event file. `foundry uninstall` (M06)
      lists and removes the event file, and a test proves all of this.
- [ ] **Fidelity.** Replaying at least three recorded fixture sessions (one with a blocked agent,
      one with a `handoff.v2` chain, one with parallel agents across plugins) matches the ground
      truth for every agent: who, what, duration within 1 s, blocked state and handoff edges. A gap
      in events yields **unknown**, never busy.
- [ ] **Visual quality.** Frame time is ≤ 16.7 ms at p95 with 20 simultaneous agents in the browser
      page, the reduced-motion mode is tested, and a `ux-architect` review against a written
      design brief is attached, with every blocking comment closed.
- [ ] **Local server safety.** A test proves a non-loopback bind is refused, and that a request with
      a wrong `Origin`, `Host` or token is rejected.
- [ ] **Docs.** A bilingual page documents the event format, both renderers and their limits, and
      states that the office shows work but proves nothing about it (§10).
- [ ] Added by revision 2e: before any build, a prior-art table covers the visualiser projects
      of the competitors analysis §3.5 and the console of the swarm-orchestration project the
      external review named, with a differentiated scope and a **stop condition** under which M66
      is not built (REQ-MKT-012).
- [ ] Added by revision 2e: panels, each with a fixture test: which gates stopped whom and why;
      tokens, cost and context pressure per session and per agent, labelled `estimated` or
      `measured`; memory and handoff state; what is installed and whether it is intact; replay of
      a past session and export of a redacted snapshot (REQ-ECCP-020 to -024).
- [ ] Added by revision 2e: the user is told when an agent needs them, and an optional statusline
      exists; whether these live in `foundry-office` or in the kernel CLI was open and is decided: in both (D82, revision 2i)
      (REQ-ECCP-025, REQ-ECCP-026).
- [ ] Added by revision 2e: a visual companion for design decisions reuses the office's local
      server, binds to loopback only and fetches nothing from outside (REQ-SP-029, Q32, closed by D59).
- [ ] Added by revision 2i (D82, D90): the statusline and the notifications are served by the kernel
      CLI and by `foundry-office` from one event stream; the project map shows agents on files live,
      from events that record file paths locally only, under the allowlist `privacy-engineer`
      defines.

**Agents:** `ux-architect` (design brief and review), `accessibility-engineer`,
`frontend-performance-engineer` (frame budget), `test-strategist` (replay fixtures and latency
harness), `privacy-engineer` (read-only, the field allowlist), `appsec-reviewer` (local server
and mod), `agent-architect` (hook design), `tech-scout` (owner of the ADR).

**Depends on:** M04 (the matrix used to measure latency and overhead), M06 (clean removal through
`foundry uninstall`), M07 (`doctor` reporting) and the Phase 1 gate. It is not a dependency of
anything.

**Added by revision 2e** (current work since D39, revision 2f; until then it waited for the Track V gate). M66 stays record-only, local-only (127.0.0.1 and an
in-process pane) and outside every gate; the extensions below are reducer and panel additions over
allowlisted events, and none adds a hook that decides anything.

The boxes this revision added are in the exit criteria above.

#### M18 · Accounting core · target `0.4.3`

**Outcome.** By M18, a small company can check its bookkeeping exports before close, with no
jurisdiction assumed. This is measured by the catalogue tasks covered moving from **0** to the
bookkeeping subset of research-03 §3.1c.

**Scope:**

- Scaffold `plugins/foundry-accounting/` (`incubating`).
- Checks on CSV or JSON exports. Every tolerance comes from config:
  - the journal balances: debits equal credits per entry;
  - the trial balance ties out;
  - every account code exists in the chart-of-accounts file;
  - each manual journal entry has an approver distinct from its preparer (Revlon deficiency
    (iii)(c), C-14, `high`);
  - period lock: no entry is dated inside a closed period;
  - every balance-sheet account has a dated reconciliation.
- The `invoice-intent` file schema: the jurisdiction-free columns only.
- `references/tasks.json`.
- A bilingual docs page.

**Not in scope:** identifier checksums (Partita IVA, IBAN mod-97). Research-03 says the algorithm
sources were never opened, so "do not implement them from memory". They are added only after M19
or M20 has read the official source.

**Exit criteria:**

- [ ] Each check has fixtures for exit 0, 1 and 2, and is green on the full matrix.
- [ ] `node scripts/task-coverage.mjs foundry-accounting` > 0, and every uncovered task has a
      reason.
- [ ] `grep -rnE '\b(0\.[0-9]+|[0-9]+%)\b' plugins/foundry-accounting/scripts` finds no rate
      literal. Any hit must sit in a test fixture, or be marked as a tolerance read from config.

**Agents:** `domain-modeler`, `requirements-analyst`, `test-strategist`, `cost-engineer` (consumer
review).

**Depends on:** M11 and M12. It is on the **critical path** of Phase 2.

#### M19 · Accounting EU · target `0.4.4`

**Outcome.** By M19, an EU business can check that its invoice intents carry the EU content set and
the conditional mentions, and see the dated EU changes coming. This is measured by Art. 226 details
checked moving from **0** to the full list read at S1.

**Scope.** The `packs/eu-tax.json` `pack.v2` pack (`kind: tax`) carries:

- `invoice.requiredFields[]` from Directive 2006/112/EC Art. 226, consolidated text of 14.04.2025
  (C-01, `high`);
- the numbering rule of Art. 226(2): sequential, unique per series;
- the mandatory mentions ("Reverse charge", "Self-billing", "Cash accounting" and exemption
  references), with their conditions;
- `changes[]` for ViDA, Directive (EU) 2025/516. That covers the structured e-invoice by default
  conforming to EN 16931, digital reporting replacing recapitulative statements, and the staged
  application with a derogation for pre-2024 domestic real-time systems (C-02 and C-03, `high`).
  The exact dates are **not restated**: each stage links to the Official Journal text;
- `rateTableSource`, which points at the national authority. **No rate is shipped.**

Also in scope: B2G pointers to Directive 2014/55/EU Art. 7 (C-08) and the Late Payment Directive
2011/7/EU Art. 3 (C-20). Neither carries a rate or a period, because those are national.

**Exit criteria:**

- [ ] The pack validates as `pack.v2`, and every control and data entry has `sources[]` with
      `checkedOn`.
- [ ] The fixture invoice intents cover a missing field, a numbering gap, a duplicate (issuer,
      number, date), and a missing "Reverse charge" when the customer is liable. Each one exits 1.
- [ ] An intent row whose rate column is empty, with no rate table configured, exits **2**, not 0.

**Agents:** `domain-researcher` (re-read at S1), `evidence-verifier`, `compliance-engine`
(read-only).

**Depends on:** M18.

#### M20 · Accounting Italy · target `0.4.5`

**Outcome.** By M20, an Italian business can pre-check its invoice intents against the national
layer, and never mistakes "generated" for "issued". This is measured by Italian-specific failure
modes covered moving from **0 to 2**: research-03 F5 ("issued on generation") and F6 ("one schema
version hardcoded").

**Scope.** The `packs/it-tax.json` pack (`parent: eu`) carries:

- FatturaPA versions as data with validity windows: spec 1.4 / schema 1.2.3 from 2025-04-01, and
  spec 1.5 / schema 1.2.4 from 2027-01-11 (C-04, `medium`);
- `issuedWhen: "on transmission to SdI"` (C-05, `medium`, partly verified);
- `rejectionModel`: a *notifica di scarto* means the invoice is considered not issued (C-06,
  `low`, `[UNVERIFIED]`). The check reports `review` until the SdI specification is read;
- *conservazione a norma*, linked to the existing `it-digital-preservation` control (C-07, `low`).

Not in scope: XML schema validation (§4.7).

**Exit criteria:**

- [ ] A fixture intent dated inside a window resolves to the right schema version. A date outside
      every window exits 2.
- [ ] A fixture status model that marks an invoice issued before SdI acceptance exits 1.
- [ ] The research gaps are listed in the pack's `verificationRequired` sentence: the Codice civile
      accounting articles (Normattiva was unreadable), OIC 34 effective date `[UNVERIFIED]`, and
      K-05 (how ViDA combines with the SdI derogation).
- [ ] A Track E row requests review by a *commercialista*.

**Agents:** `domain-researcher`, `evidence-verifier`, `compliance-engine`.

**Depends on:** M19 (`parent: eu`). It is on the **critical path**.

#### M21 · Accounting UK · target `0.4.6`

**Outcome.** By M21, a UK VAT-registered business can check that its records chain is made of
digital links, and that its plan tracks the announced e-invoicing roadmap. This is measured by MTD
record-chain breaks detected in the fixtures moving from **0 to all**.

**Scope.** The `packs/uk-tax.json` pack holds:

- the MTD digital-records and digital-links rules: "cut and paste" is not a digital link (VAT Notice
  700/22 §3.2.1, C-09, `high`). The notice was last updated 2022-04-01, so the pack sets an
  `expires`;
- in `changes[]`, the 2026-10-28 roadmap for mandatory VAT e-invoicing through Peppol (C-10,
  `medium`, policy and not yet law). Technical requirements are still to be published.

The check takes a declared tool chain (`records-chain.json`) and flags any manual step.

**Exit criteria:**

- [ ] A fixture chain with a spreadsheet total retyped into filing software exits 1. A fully linked
      chain exits 0.
- [ ] The roadmap entry carries `confidence: medium` and a `watch` date.

**Agents:** `domain-researcher`, `evidence-verifier`.

**Depends on:** M18. UK tax is not a child of the EU pack.

#### M22 · Accounting US · target `0.4.7`

**Outcome.** By M22, a US seller can see the federal skeleton (no federal VAT; sales and use tax is
state-administered) and declare state nexus facts in a template that state packs will later fill.
This is measured by the federal skeleton plus subdivision template shipping. **0 state packs ship**:
not one state was researched.

**Scope:**

- **Opens with a research task.** `domain-researcher` writes a brief on economic nexus and on how
  to source state thresholds. Today's evidence is `low`: only *Wayfair* (C-11) and the IRS
  recordkeeping page (C-12) were read.
- Then `packs/us-tax.json` (`taxSystem: sales-and-use`) with:
  - the `subdivisions[]` template;
  - the principle of economic nexus after *South Dakota v. Wayfair* (2018-06-21, C-11, `high`);
  - IRS record retention as a pointer (C-12, `high`).
- ASC 606 is listed as "not yet researched".

**Exit criteria:**

- [ ] The research brief exists and records the sources it read at each tier.
- [ ] The template rejects a state entry with no `source` and `checkedOn`.
- [ ] The docs state plainly that no state is covered.

**Agents:** `domain-researcher`, `evidence-verifier`.

**Depends on:** M18.

#### M23 · Finance and controlling · target `0.4.8`

**Outcome.** By M23, a controller can reconcile the general ledger against the budget, and see
accruals and cut-off issues, without leaving `foundry-economics`. This is measured by the two gaps
in research-03 §3.2 moving from **2 to 0**: the missing accrual logic, and the missing
ledger-to-budget reconciliation.

**Scope:** `foundry-economics` gains:

- `scripts/reconcile-ledger-budget.mjs`;
- an accrual and cut-off check;
- a cash-flow statement template;
- late-payment exposure as a pointer to national rates. Directive 2011/7/EU Art. 3 entitles a
  creditor to interest "without the necessity of a reminder" (C-20).

COSO and treasury practice are listed as "not yet researched".

**Exit criteria:**

- [ ] A fixture with an invoice in the wrong period exits 1.
- [ ] A reconciliation whose ledger total is missing exits 2.
- [ ] `budget-tracking/SKILL.md` "does not cover" no longer claims accruals as out of scope for the
      plugin, only for that skill.

**Agents:** `cost-engineer`, `business-case-analyst`, `finops-analyst`.

**Depends on:** M18, which supplies the journal format.

#### M24 · Sales and CRM · target `0.4.9`

**Outcome.** By M24, a sales lead can lint a sales-pipeline export and hand a won deal to accounting
and support with nothing lost. This is measured by the pipeline checks in research-03 §3.5c moving
from **0 to 5**.

**Scope.** Scaffold `plugins/foundry-sales/` (`incubating`). It holds these checks:

- stage within the allowed set;
- an open deal has an owner and a close date that is not in the past;
- the amount is numeric and carries a currency code;
- a won deal has a contract reference;
- a stage-ageing report.

Also in scope:

- the quote → `invoice-intent` handoff (M18);
- a `change-impact` hook-up for price-book changes;
- a Tier 1 connector note for HubSpot. Its MCP page contradicts itself about read and write scope
  (K-02, `low`), so it is treated as read-only until a sandbox test settles the question.

**Exit criteria:**

- [ ] Fixtures for each check exit 0, 1 or 2.
- [ ] A won-deal fixture produces a valid `invoice-intent` row.
- [ ] K-02 is resolved or recorded as an open `constraint` fact.
- [ ] Added by revision 2e: revenue metrics with a forecast backtest; a commercial policy with a
      deal check and a proposal trace; pricing analysis with a versioned price book; and
      questionnaire and tender answers each bound to the evidence that backs them, each as a check
      with fixtures for exit 0, 1 and 2 (REQ-K410B-008, -009, -010, -011).

**Agents:** `requirements-analyst`, `integration-architect`, `test-strategist`.

**Depends on:** M18 and M17.

**Added by revision 2e** (current work since D39, revision 2f; until then it waited for the Track V gate; computes through the M106 metric registry). Its box is in the exit criteria above.

#### M25 · Marketing · target `0.4.10`

**Outcome.** By M25, a marketing team can lint its campaign links and built pages, and prove a
consent basis for every mailing segment it sends to in the EU. This is measured by the research-03
§3.3c checks moving from **0 to 5**.

**Scope.** Scaffold `plugins/foundry-marketing/` (`incubating`). It holds these checks:

- every campaign link carries `utm_source`, `utm_medium` and `utm_campaign`;
- tag values are case-normalised, with a warning when two values differ only by case. GA4 treats
  them as different (C-22, `low`, undated page);
- `utm_medium` comes from a configured list;
- no PII appears in tag values;
- the consent basis per segment when the profile has `markets.eu`.

Also in scope:

- the SEO lint on built HTML (title, meta description, canonical, robots, sitemap). The overlap with
  `foundry-growth/…/site-discoverability.md` is resolved first: one owner, one implementation;
- EU pack controls for ePrivacy Art. 13 (prior consent; the soft opt-in with an objection right at
  every message; C-24, `high`) and UCPD Annex I point 11 (advertorials; C-23, `high`), carried
  through M30's migration of the legal packs. Influencer rules (AGCOM) and attribution standards
  are listed as "not yet researched".
- Connectors from the M70 catalogue (§4.13), as Tier 1 reads: Google Search Console (indexing
  status and search performance for the site's own URLs, compared with the SEO lint) and Google
  Analytics GA4 (the campaign tag values the property received, compared with the UTM checks). Any
  write through either is Tier 2 (§4.10). Without them every check runs at Tier 0 and says so.
  Analytics reads follow the privacy note in §4.13: counts and outcomes, never report rows.

**Exit criteria:**

- [ ] Each check has exit 0, 1 and 2 fixtures.
- [ ] `grep -rn 'utm_' plugins/foundry-growth plugins/foundry-marketing` shows one implementation.
- [ ] A segment with `markets.eu` and no consent basis exits 1.
- [ ] Added by revision 2e: campaign and channel performance from exports; a tracking plan as
      data; built-site structure checks (REQ-K410B-015, -016, -017).
- [ ] Added by revision 2e: an outbound copy gate for company marketing in the shape of
      `guard-claims`, a voice profile as data, and an approval ledger for agent-drafted outbound
      messages that blocks a Tier 2 publish without an approval (REQ-K410B-018, REQ-ECCS-022,
      REQ-ECCS-023).
- [ ] Added by revision 2e: a manipulative-design tripwire, and a competitor evidence register
      with bias controls, each row dated and sourced. Which plugin owns the register is open
      (Q79) (REQ-K410B-019, REQ-K410B-021, REQ-ECCS-021).
- [ ] Added by revision 2l: a product's comparison with others is a record in the project that a
      check can read (pins, licence, capabilities with a verdict, stored queries). On a fixture the
      watch lists the files changed since the pin, refuses to read a source whose licence nobody has
      accepted, exits 1 on a `planned` row whose requirement is not in the roadmap and 2 on a source
      not retrieved. It extends `position-project` (REQ-CMP-013; D103).

**Agents:** `positioning-strategist` (overlap), `privacy-engineer` (read-only), `audience-builder`.

**Depends on:** M11 and M15.

**Added by revision 2e** (current work since D39, revision 2f; until then it waited for the Track V gate). Its boxes are in the exit criteria above.

#### M26 · Social media · target `0.5.0`

**Outcome.** By M26, a social media manager can lint the content calendar, and nothing is ever
published without confirmation. This is measured by the calendar checks in research-03 §3.4c moving
from **0 to 5**, with publishing routed through Tier 2 only.

**Scope:**

- **Opens with a research task** on platform rules and on disclosure of paid partnerships. Both are
  "not yet researched". Platform rules are read at runtime: `launch-strategist` already holds that
  rule.
- `foundry-marketing` gains checks on `content-calendar.csv`:
  - every row has date, channel, owner, status and an asset link;
  - no past-dated row is still `scheduled`;
  - no two posts collide on the same channel and slot;
  - a sponsored row carries a disclosure flag;
  - per-channel character limits come from config.

**Exit criteria:**

- [ ] The fixtures cover all five checks.
- [ ] A fixture publish call is gated by M17, and produces a ledger row.
- [ ] The research brief exists.
- [ ] Added by revision 2e: channel copy limits are dated, sourced data, never literals; an
      observed, unpublished platform limit is not accepted (REQ-K410B-020).

**Agents:** `domain-researcher`, `audience-builder`, `launch-strategist`.

**Depends on:** M25 and M17.

**Added by revision 2e** (current work since D39, revision 2f; until then it waited for the Track V gate). Its box is in the exit criteria above.

#### M27 · Customer support · target `0.5.1`

**Outcome.** By M27, a support lead can compute support-ticket SLA breaches against the real
business calendar. A help article that states a price or a policy must cite the policy file and
version it came from. This is measured by support statements that cite a source moving from
**unmeasured to 100%** of fixture macros, and by SLA computation moving from **none to calendar-aware**.

**Scope.** Scaffold `plugins/foundry-support/` (`incubating`):

- the SLA calculator, which uses the M10 business calendar;
- the policy-statement provenance check. *Moffatt v Air Canada* reportedly held a company liable
  for its chatbot's misstatement (F3, `[UNVERIFIED]`, decision located but not read);
- CSAT computed from raw responses, never typed;
- ISO 10002:2018 as a pointer (C-27, `low`; full text not read);
- the CRD Art. 9 withdrawal right as a legal-pack pointer (C-25);
- refunds only through Tier 2. Stripe badges refund creation "Human confirmation" (C-28).

**Exit criteria:**

- [ ] A macro stating a refund period without a `policy: <file>@<version>` reference exits 1.
- [ ] A policy change makes the referencing macros fail `check-change-impact`.
- [ ] An SLA fixture across a public holiday computes the breach correctly. A missing calendar
      exits 2.
- [ ] Added by revision 2e: customer health and retention signals with declared weights, and a
      queue staffing model, as checks with fixtures (REQ-K410B-012, -013).

**Agents:** `ux-architect` (microcopy), `requirements-analyst`, `test-strategist`.

**Depends on:** M10, M15 and M17.

**Added by revision 2e** (current work since D39, revision 2f; until then it waited for the Track V gate). Its box is in the exit criteria above.

#### M28 · People and HR · target `0.5.2`

**Outcome.** By M28, an HR team can check job ads, onboarding and offboarding, and any AI-assisted
screening is flagged to the compliance engine before use. This is measured by the research-03 §3.7c
checks moving from **0 to 3**.

**Scope.** Scaffold `plugins/foundry-people/` (`incubating`). It holds:

- a check that a job ad carries pay information when `markets.eu`. Pay Transparency Directive
  2023/970 Art. 5 (C-18, `high`); national transposition status is "not yet researched";
- an onboarding and offboarding checklist check: access is revoked no later than the leave date;
- a check that flags any screening script or prompt that ranks candidates as
  `product.ai-decisions-about-people`. AI Act Annex III(4)(a)–(b), high-risk (C-17, `high`). The
  US failure record is *Mobley v Workday*, `[UNVERIFIED]`.

Payroll is out of scope (§9). `it-worker-monitoring` stays in the IT legal pack.

**Exit criteria:**

- [ ] Each check has fixtures for exit 0, 1 and 2.
- [ ] A ranking prompt fixture produces a `signal.v1` addressed to `foundry-legal`, never a ruling.
- [ ] Added by revision 2e: access review campaigns, with every period a required user input and
      never a built-in value, and a pay band register (REQ-K410B-027, -032).

**Agents:** `ai-governance-analyst` (read-only), `privacy-engineer` (read-only),
`requirements-analyst`.

**Depends on:** M15.

**Added by revision 2e** (current work since D39, revision 2f; until then it waited for the Track V gate). Its box is in the exit criteria above.

#### M29 · Procurement and vendors · target `0.5.3`

**Outcome.** By M29, a buyer can see every vendor's owner, data category, DPA, renewal date and
notice period. No renewal passes unseen. This is measured by vendor rows checked moving from
**0** to the whole `vendors.csv`, with a renewal sweep in place.

**Scope.** Scaffold `plugins/foundry-procurement/` (`incubating`). It holds:

- the `vendors.csv` check;
- a renewal and notice sweep, the same shape as `foundry-business/scripts/review-due.mjs`;
- a cross-check that every sub-processor named in the privacy documents has a DPA row;
- DORA Art. 28(3) register fields when `org.financial-entity` (C-19, `high`). These apply to
  financial entities only (decay check "scope creep").

ISO 20400 is linked as guidance (C-27, `low`).

**Exit criteria:**

- [ ] A sub-processor without a DPA row exits 1.
- [ ] A renewal inside its notice window is reported.
- [ ] A missing `vendors.csv` exits 2.
- [ ] Added by revision 2e: spend aggregation and vendor scorecards from exports
      (REQ-K410B-033).

**Agents:** `cost-engineer` (`tco-model` consumer), `licence-analyst` (read-only),
`privacy-engineer`.

**Depends on:** M11.

**Added by revision 2e** (current work since D39, revision 2f; until then it waited for the Track V gate). Its box is in the exit criteria above.

#### M30 · Legal and contracts · target `0.5.4`

**Outcome.** By M30, counsel can see every contract's term, renewal, notice and governing law. The
legal packs move to `pack.v2`, and the EU pack gains the business instruments it lacks. This is
measured by binding EU business instruments missing from `eu.json` (research-03 G4) moving from
**8 to 0**.

**Scope:**

- `foundry-legal` gains a contract-register and obligation-register check, with a renewal sweep.
- The packs are migrated to `pack.v2`. No IDs are renamed.
- New EU controls, each with `unverifiedCitation` where applicable:
  - VAT Art. 226 and ViDA (a pointer to M19);
  - Directive 2014/55;
  - Late Payment 2011/7;
  - CRD 2011/83;
  - UCPD 2005/29;
  - ePrivacy Art. 13;
  - Pay Transparency 2023/970;
  - Data Act Art. 13.
- An SEC 8-K Item 1.05 control in `north-america.json`. It is C10, `low`: read only through a
  search summary, and verified against `sec.gov/rules/final/2023/33-11216.pdf` before it ships.

**Exit criteria:**

- [ ] `node -e` asserts the new `controlId`s exist in `eu.json`.
- [ ] Every pack loads through the M12 loader with unchanged IDs.
- [ ] A contract past its notice date without a decision exits 1.

**Agents:** `compliance-engine`, `evidence-verifier`, `domain-researcher`.

**Depends on:** M12.

#### M31 · Product management · target `0.5.5`

**Outcome.** By M31, a product change names the departments that must act on it, and the
requirements trace to that list. This is measured by product requirements with a "touches" list
moving from **0** to every `requirement.v1` emitted by `write-requirements`.

**Scope:** `foundry-pmo`. `write-requirements` and `roadmap` emit a `change-impact.v1` manifest for
any requirement that touches pricing, data, markets or policy, and `groom-backlog` rejects an item
that touches pricing without one.

**Exit criteria:**

- [ ] A fixture pricing requirement without a manifest is rejected by the skill's own gate.
- [ ] The manifest validates.
- [ ] Added by revision 2e: experiment pre-registration and readout, and a user research plan
      and synthesis; the defaults for significance, power and evidence per insight are open
      (Q80, answered as proposed) (REQ-K410B-014, -022).

**Agents:** `requirements-analyst`, `backlog-manager`, `roadmap-planner`.

**Depends on:** M15.

**Added by revision 2e** (current work since D39, revision 2f; until then it waited for the Track V gate). Its box is in the exit criteria above.

#### M32 · Strategy and OKRs · target `0.5.6`

**Outcome.** By M32, leadership can lint OKRs and a board pack, and every key result has a number, a
baseline, a target, a date, an owner and a measurement source. This is measured by the research-03
§3.12c checks moving from **0 to 5**.

**Scope.** `foundry-business` gains `scripts/okr-lint.mjs`, which checks:

- KR fields;
- the measurement command, following the `decision-steward` pattern;
- activity verbs used with no number;
- objective and KR counts against a configured range;
- grades computed rather than typed.

The OKR guidance is Google re:Work, published 2016 (C-30, `medium`). It is S5 and dated, so the
catalogue sets `expires`. Board-reporting standards and Codice civile Art. 2086 are listed as "not
yet researched".

**Exit criteria:**

- [ ] "Assess customer satisfaction" with no number exits 1.
- [ ] A KR without a source exits 1.
- [ ] A missing OKR file exits 2.
- [ ] Added by revision 2e: isolated multi-role deliberation with dissent preserved in its own
      record; a pre-mortem and an assumption register as `risk.v1`; a decision cooling-off lock;
      an objective cascade and cadence swept by `review-due` (REQ-K410B-003, -004, -005, -007).

**Agents:** `decision-steward`, `evidence-grader`, `business-case-analyst`.

**Depends on:** M11.

**Added by revision 2e** (current work since D39, revision 2f; until then it waited for the Track V gate). Its box is in the exit criteria above.

#### M33 · Business operations · target `0.5.7`

**Outcome.** By M33, Foundry has evidence-backed scope for business operations, and either ships a
process/SOP register check in `foundry-business` or records why not. This is measured by the
research status of research-03 §3.10 moving from **"not yet researched"** to a brief with at least
5 of 7 sweep angles.

**Scope:**

- `domain-researcher` brief: ISO 9001 and 22301 at organisation level, SOP practice, process
  ownership.
- `fleet-architect` then decides the home, with the default `foundry-business`. The process
  register reuses `review-due.mjs`.
- A Foundry runbook (T2) **is** an SOP. The overlap with `.foundry/runbooks/` is resolved here, so
  that a fifth memory tier is never invented (`AUTHORING.md` §3).

**Exit criteria:**

- [ ] The brief exists.
- [ ] An ADR records the decision.
- [ ] Either a register check with fixtures ships, or a §9 entry records the reason.
- [ ] Added by revision 2e: a change-communication consistency check (REQ-K410B-024).

**Agents:** `domain-researcher`, `fleet-architect`, `runbook-author`.

**Depends on:** M11.

**Added by revision 2e** (current work since D39, revision 2f; until then it waited for the Track V gate). Its box is in the exit criteria above.

#### Phase 2 gate

- [ ] M18–M33 are released.
- [ ] Every new plugin is marked `incubating`, has a `tasks.json`, and `task-coverage.mjs` reports
      > 0 for each.
- [ ] An end-to-end fixture **pricing change** passes `check-change-impact` only when the
      accounting price list, the sales price book, the marketing pages, the legal terms and the
      support macros have all changed, or carry dated waivers (§6, row 1).
- [ ] No check in any Phase 2 plugin ships a rate, threshold or deadline literal. A validator rule
      **(new)** enforces this.
- [ ] Every vertical's `foundry-core` range reads the current minor.
- [ ] Each Phase 2 plugin has an open Track E practitioner-review row.

### 5.5 Phase 3: Security and infrastructure

**Current work since D39 (revision 2f).** *Superseded: "starts only after the Track V gate passes" (D24, revision 2d).* The consulting-department requirements that extend this phase's milestones are in the department milestones of §5.15 (revision 2g, D38), each of which names the milestone here that it extends.

**Phase outcome.** By the Phase 3 gate, an authorized tester can run a full red-team engagement from a Claude
Code session, and **nothing offensive runs outside the signed scope**. A defender can harden and
audit Linux, Windows Server and VPS hosts from saved exports, triage host vulnerabilities, lint
detections, preserve evidence and prove that backups restore. This is measured by:

- offensive command categories gated fail-closed moving from **0 to 6**;
- research-02 checks A1–A9 shipped moving from **0 to 9**.

**Shared rules:**

- Offensive content stays at **process and category level**, and it always assumes a signed
  `engagement.v1`.
- No check reaches a remote host. Checks read the exports the user saved.

#### M34 · Engagement gate · target `0.5.8`

**Revision 2i (D94).** "Engagement" now names the firm's work record (M110). The signed
authorization this milestone ships is renamed before it is published; its new name is Q151. Nothing
else about the gate changes, and the text below prints the old name until the new one exists.

**Outcome.** By M34, no command in an offensive category runs outside a valid, signed, in-window,
in-scope engagement record. This is measured by offensive categories that are gated fail-closed,
with no override path, moving from **0 to 6**.

**Scope:** §4.6 in full:

- the `engagement.v1` schema and its tests;
- `hooks/guard-engagement.mjs` on `Bash` and `PowerShell`, for both events;
- the category data file;
- CIDR and URL target extraction from M10;
- ledger rows carrying `engagementId`;
- a `doctor` line that shows any active engagement and its expiry;
- ADR `0004`, recording D1.
- The D1 disable path (§4.6): the config key, the audit rows, the `doctor` and `session-start`
  reports.

**Exit criteria:**

- [ ] The tests prove `deny` in each of these cases:
  - no record;
  - an expired window;
  - outside the allowed hours;
  - a sha256 mismatch;
  - a category not allowed;
  - a target in `exclude`;
  - a hostname not listed literally;
  - an unextractable target;
  - the same command wrapped in `sh -c`, `wsl` or `docker run`.
- [ ] A test proves that an unexpired `.foundry/overrides.json` entry naming the gate changes
      nothing, and that `enforcement: warn` and `enforcement: off` change nothing.
- [ ] D1 tests: `engagementGate.disabled: true` with an empty or missing `reason` still denies;
      with a reason it allows, and **each** offensive-category run writes one audit row carrying
      the reason; `foundry doctor` prints the disabled line with the run count; `session-start`
      announces it.
- [ ] A test proves that a documentation heredoc naming a tool is **not** denied (command position
      only).
- [ ] An allowed run writes one ledger row with the `engagementId`.
- [ ] The Windows leg runs the PowerShell cases.

**Agents:** `security-architect` (threat model of the gate itself), `appsec-reviewer` (adversarial
bypass attempts), `test-strategist`, `licence-analyst` (read-only, on category data sourcing).
Legal sufficiency of a Rules of Engagement is for a lawyer.

**Depends on:** M05 and M10. It is on the **critical path** of Phase 3.

#### M35 · Red-team process · target `0.5.9`

**Outcome.** By M35, a security lead can draft a complete Rules of Engagement, scope an engagement
and report findings with a citable command trail. This is measured by the NIST SP 800-115 Appendix B
ROE fields that the authoring skill produces and validates moving from **0 to all** (C04, `high`).

**Scope.** Scaffold `plugins/foundry-security/` (`incubating`). It holds:

- an ROE-authoring skill that emits `engagement.v1`. Its fields cover scope, hours, halting
  criteria, the exclude list, third-party notices and data handling;
- a reporting skill that joins findings (`finding.v1`, with a `failureScenario`) to ledger rows;
- an engagement close-out: test-data destruction (C04) and record archival.

The four phases of NIST SP 800-115 are planning, discovery, attack and reporting (C02, `high`).
PTES was unreachable (C45, dropped). OSSTMM was not examined.

**Exit criteria:**

- [ ] A fixture engagement drafted by the skill validates and unlocks M34 for its scope only.
- [ ] A report fixture cites a command, a time and a target for each finding.

**Agents:** `security-architect`, `requirements-analyst`, and a new incubating red-team agent.

**Depends on:** M34.

#### M36 · Red-team depth · target `0.5.10`

**Outcome.** By M36, an authorized team can run web/API, network, identity/AD, cloud-tenant and
post-exploitation phases from a session, each gated by category and scope. This is measured by the
engagement phases with a guided skill and a gated category set moving from **0 to 5**.

**Scope:**

- Skills per phase, at method level, referencing OWASP WSTG v4.2 (the stable release; C30, `low`,
  undated page) and MASTG IDs for mobile pointers (C31, `low`, contradiction X6). Tools are
  referenced as categories (`kali-tools-*`, C44, `low`).
- A cloud-tenant phase that requires the provider's penetration-testing policy as a
  `thirdPartyNotices` entry. Those policies were "not examined", so the phase opens with a research
  task.
- `WebFetch` gating while an engagement is active (Q9, answered as proposed).
- Windows hosts: the skills state whether a tool category needs WSL. The gate sees `wsl` wrappers
  (M34).

**Not in scope:** physical penetration testing (§9).

**Exit criteria:**

- [ ] Every phase skill refuses to proceed without an active engagement, and a test proves it.
- [ ] The category data file is linted for command-position matching.
- [ ] The cloud-provider policy brief exists.

**Agents:** `security-architect`, `appsec-reviewer`, `identity-engineer`, `cloud-architect`.

**Depends on:** M35.

#### M37 · Vulnerability triage · target `0.6.0`

**Outcome.** By M37, a team can triage host, OS-package and edge-device vulnerabilities offline,
with KEV membership, EPSS probability **and** percentile, CVSS nomenclature and the BOD 26-04
factors. This is measured by the vulnerability classes triaged moving from **1 (dependencies only)
to 3**.

**Scope:**

- Check A7: a join of user-downloaded KEV JSON and EPSS CSV snapshots, each dated with an `expires`.
- EPSS gives a probability of exploitation in the next 30 days. A percentile is not a probability,
  so the two are labelled separately (C13, `low`, undated page).
- CVSS v4.0 scores carry their suffix: CVSS-B, BT, BE or BTE (C14, `low`).
- The BOD 26-04 factor fields are exposure, KEV, automatable and technical impact. **Table 1 is not
  hardcoded**: it is published as an image (C12).
- SSVC outcomes appear as fields (C40, `low`).
- `supply-chain-guardian` delegates host-level triage here, and keeps component triage.

**Exit criteria:**

- [ ] A fixture with a stale snapshot exits 2.
- [ ] A finding with no CVSS suffix is reported as CVSS-B, never as a risk rating.
- [ ] `finding.v1.severity` is never derived from CVSS alone, and a test asserts it.

**Agents:** `supply-chain-guardian`, `security-architect`, `test-strategist`.

**Depends on:** M10.

#### M38 · Detection engineering · target `0.6.1`

**Outcome.** By M38, a detection engineer can lint Sigma rules and their ATT&CK tags against a
pinned snapshot. This is measured by detection rules linted moving from **0** to the whole
`rules/**/*.yml` tree of a fixture repository.

**Scope:**

- **Before anything is pinned:** licence reads by `licence-analyst` of SigmaHQ DRL 1.1 (C29, `low`)
  and of ATT&CK / attack-stix-data (C26, `low`).
- Check A8 enforces the Sigma spec v2.1.0 mandatory keys (`title`, `logsource`, `detection`,
  `condition`) and the status and level enums (C28, `high`).
- ATT&CK tags are checked against a pinned STIX snapshot. The current release is v20.1 (2026-10-13;
  C25, `high`), with an expiry, since ATT&CK releases about every six months (inferred).
- D3FEND countermeasure mapping is a pointer (C27, `low`). Detection-quality metrics practice is
  `[UNVERIFIED]`, and needs a practitioner (Track E).

**Exit criteria:**

- [ ] A rule missing `logsource` exits 1.
- [ ] A tag for a technique absent from the snapshot exits 1.
- [ ] No snapshot exits 2.
- [ ] Both licence verdicts are recorded before any rule text is copied.

**Agents:** `licence-analyst`, `security-architect`, `observability-engineer`.

**Depends on:** M10.

#### M39 · Incident response and DFIR · target `0.6.2`

**Outcome.** By M39, a responder preserves evidence before acting destructively and runs every
regulatory clock separately. Each clock has its own trigger, recipient and unit. This is measured by
the clocks computed moving from **0 to 3 regimes** (NIS2, GDPR, SEC), and by destructive-before-volatile
steps detected in runbooks moving from **0** to all fixture cases.

**Scope:**

- Check A9, an evidence-preservation preflight on IR runbooks. It follows RFC 3227's order of
  volatility and "don't shutdown until you've completed evidence collection" (C39, `high`).
- Check A6, an incident clock calculator:
  - NIS2 Art. 23(4): 24 h, 72 h and one month after the notification (C06, `high`);
  - GDPR Art. 33: 72 h where feasible (C09, `high`);
  - SEC: 4 business days from the materiality determination, using the M10 business calendar (C10,
    `low`).
- It is a calculator, never a ruling. National NIS2 variations are "not examined".
- `sre-planner`'s branch from M01 is cross-linked.
- The NIST SP 800-61 Rev. 3 phase structure was not read, and is a research task.

**Exit criteria:**

- [ ] A fixture runbook that reimages before collecting memory exits 1.
- [ ] The calculator emits three separate deadlines with their units for a GDPR-and-NIS2 case.
- [ ] Removing the holiday calendar makes the SEC computation exit 2.
- [ ] Added by revision 2e: regulatory clocks beyond the three regimes above are pack data with
      `source` and `checkedOn`, each value read at S1 by `evidence-verifier` before it ships; no
      duration or date is a literal in code (REQ-K410B-025). The legal values the business
      analysis lists in its §6.3 are **items to verify, not facts** (Q76, answered as proposed).

**Agents:** `security-architect`, `sre-planner`, `privacy-engineer` (read-only), `compliance-engine`.

**Depends on:** M10 and M01.

**Added by revision 2e** (current work since D39, revision 2f; until then it waited for the Track V gate). Its box is in the exit criteria above.

#### M40 · Linux host hardening · target `0.6.3`

**Outcome.** By M40, a sysadmin can audit an Ubuntu or Debian host from saved files, and the audit
reports the **effective** configuration, not the intended one. This is measured by research-02
failure modes FM1–FM4 detected on fixtures moving from **0 to 4**.

**Scope.** Scaffold `plugins/foundry-infra/` (`incubating`). It holds:

- **A1, the sshd effective config.** It applies first-value-wins with drop-ins, and prefers a saved
  `sshd -T` output when present (C15, `high`; C16, `low`).
- **A2, firewall reality.**
  - A published Docker port not bound to `127.0.0.1` on a ufw host is a finding: Docker routes
    "before the firewall rules can be applied" (C37, `low`).
  - A lock-out preflight runs before any default-deny (C38, `low`).
- **A3, patch and reboot posture.** It covers unattended-upgrades and a pending reboot (C17,
  `low`). The semantics of `/var/run/reboot-required` are `[UNVERIFIED]`.

CIS Level 1 and 2 definitions were not read. USG requires Ubuntu Pro (C18, `low`), and the
checks never require it.

**Exit criteria:**

- [ ] The `50-cloud-init.conf` fixture reports `PasswordAuthentication yes` as effective.
- [ ] A compose file publishing `0.0.0.0:5432` on a ufw host exits 1.
- [ ] Missing exports exit 2.

**Agents:** `container-engineer`, `security-architect`, and a new incubating infra agent.

**Depends on:** M10.

#### M41 · Windows Server and AD · target `0.6.4`

**Outcome.** By M41, a Windows administrator can diff a server's exported policy against a
project-owned baseline, and catch deprecated LAPS. This is measured by Windows hardening checks from
exports moving from **0 to 3**.

**Scope.** `foundry-infra`:

- **A4.** The `secedit /export` `.inf` and `auditpol /backup` CSV (C22 and C23, `high`) are parsed
  by M10 and diffed against a project-owned policy file.
- **No CIS text is vendored** (C19), and the Microsoft SCT licence is not examined.
- Legacy LAPS is deprecated on Windows 11 23H2+, and its emulation mode stores clear text (C21,
  `high`). Windows LAPS backs up to Entra ID **or** AD, not both.
- AD recovery is planned for: one real case had every replica wiped at once, and recovery depended
  on an accidentally offline domain controller (C35, `low`). The link to M43 is direct.
- DSC v3 is a pointer only (C24, `low`).

**Exit criteria:**

- [ ] A UTF-16LE-with-BOM `.inf` fixture parses.
- [ ] A setting that deviates without a documented exception exits 1, and with one exits 0.
- [ ] A legacy LAPS indicator exits 1.

**Agents:** `identity-engineer`, `security-architect`.

**Depends on:** M40.

#### M42 · VPS first boot · target `0.6.5`

**Outcome.** By M42, a developer renting a single VPS gets a first-boot hardening path that does not
lock them out. This is measured by the single-host provisioning paths moving from **0 to 1**. The
existing `provision-environment` skill covers Terraform/OpenTofu environments only.

**Scope:**

- A `cloud-init` user-data template, linted by A1, A2 and A3 before use.
- The ordering rule: allow the real sshd port first, then default-deny (FM3).
- A cross-link to `foundry-ops:provision-environment` for anything multi-host.

**Exit criteria:**

- [ ] The template passes A1–A3.
- [ ] A reordered variant (deny before allow) exits 1.

**Agents:** `iac-engineer`, `cloud-architect`.

**Depends on:** M40.

#### M43 · Backup and recovery evidence · target `0.6.6`

**Outcome.** By M43, "the backup succeeded" is no longer accepted as proof of recoverability. The
real gaps get checks:

- offline or immutable copies;
- AD recovery;
- proof that backup alerts arrive.

This is measured by research-02 FM5–FM7 detected moving from **0 to 3**. Restore-drill evidence
hints already exist in the packs and in `nfr-catalogue`, which is why this is not a new drill asset.

**Scope:** check A5, extended. It fails when:

- the newest restore test is older than a configured age (an age that is policy, with no S1
  number);
- only "job succeeded" evidence exists;
- no copy is recorded as offline or immutable (#StopRansomware guidance, C32, `medium`);
- the alert channel has never been proven to deliver. In GitLab 2017, cron mail was rejected by
  DMARC (C34, `high`).

It links to NIS2 Art. 21(2)(c) and DORA Art. 12 controls.

**Exit criteria:**

- [ ] A fixture with only "succeeded" logs exits 1.
- [ ] One with a restore test, an offline copy and a delivered-alert proof exits 0.
- [ ] A missing record exits 2.

**Agents:** `sre-planner`, `database-architect`, `security-architect`.

**Depends on:** M41, for the AD recovery fields.

#### Phase 3 gate

- [ ] M34–M43 are released.
- [ ] `foundry-security` and `foundry-infra` are marked `incubating`, with `tasks.json` coverage
      > 0.
- [ ] An **adversarial bypass review** of `guard-engagement.mjs` by `appsec-reviewer` finds no
      open bypass. Each attempt and its result are listed in the release notes.
- [ ] Every offensive-category command in the data file is matched in fixtures on all three
      operating systems.
- [ ] Every vertical's `foundry-core` range reads the current minor.

### 5.6 Phase 4: Stacks and mobile

**Current work since D39 (revision 2f).** *Superseded: "starts only after the Track V gate passes" (D24, revision 2d).* The consulting-department requirements that extend this phase's milestones are in the department milestones of §5.15 (revision 2g, D38), each of which names the milestone here that it extends.

**Phase outcome.** By the Phase 4 gate, a team on any of the eleven named stacks gets the following from
Foundry:

- version-aware checks that read the project's own version before judging a configuration;
- runtime and platform clocks taken from dated data;
- for mobile, release semantics that do not pretend a store rollback exists.

This is measured by stacks with at least one shipped check, a pipeline template and lifecycle data
moving from **3 (Java/Spring, Angular, Python partly) to 11**, and by the 68 candidate checks in
research-01 shipped moving from **0 to ≥ 50**. Heuristic rows count only as `review`.

**Shared rules:**

- Every threshold comes from `stack-versions.json`, or from its successor data file, with
  `retrieved` and `expires`.
- "Declared in this file" is never reported as "effective" (research-01 quality bar 2).

#### M44 · Stack lifecycle data · target `0.6.7`

**Outcome.** By M44, any check can ask "is this runtime still supported, and until when?", and get
a dated answer or `could-not-measure`. This is measured by entries in the lifecycle data moving
from **9 to ≥ 20**, and `verifiedOn` moving from `null` to a CI-recorded date.

**Scope:**

- `plugins/foundry-dev/references/stack-versions.json` gains entries for React, Next.js, React
  Native, Flutter/Dart, Go, .NET, Python, Kotlin, Gradle, Android (AGP, targetSdk) and iOS (Xcode,
  deployment target).
- A scheduled CI job refreshes the upstream data and records `verifiedOn`.
- `scripts/eol-check.mjs` compares a project's declared runtime against the table. The dated facts
  seeded from research-01:
  - Node 20 EOL 2026-04-30 (B4, `high`);
  - .NET 8 and 9 end of support 2026-11-10 (B7, `high`);
  - CPython 3.10 EOL 2026-10-01 (B8, `high`);
  - Go supports the latest two majors (B6, `high`);
  - Angular v20 LTS ended 2026-11-28 (research-01 §6).

**Exit criteria:**

- [ ] `node -p "require('./plugins/foundry-dev/references/stack-versions.json').verifiedOn"` is
      a date.
- [ ] A `requires-python = ">=3.10"` fixture reports EOL.
- [ ] A missing upstream snapshot exits 2.

**Agents:** `tech-scout`, `release-engineer`, `pipeline-engineer`.

**Depends on:** M11.

#### M45 · React and Next.js · target `0.6.8`

**Outcome.** By M45, a Next.js team catches the documented authorization and secret-leak failure
modes before merge. This is measured by research-01 CW checks shipped moving from **0 to ≥ 15** of
22.

**Scope:**

- `foundry-dev` gains the CW1–CW11 and CW19–CW22 checks. They cover:
  - authorization placed only in Proxy or middleware;
  - Server Actions as public endpoints (heuristic, review only);
  - `NEXT_PUBLIC_` secrets;
  - `remotePatterns`;
  - the self-hosted Server Action key.

  Each is verified against research-01 W1–W13 before shipping.
- A React/Next agent (incubating inside `foundry-dev`).
- `foundry-ops` gains a pipeline template.
- `frontend-performance-engineer` and `perf-budget` are widened beyond Angular, or their scope is
  stated.

**Exit criteria:**

- [ ] Each CW check has fixtures for exit 0, 1 and 2. Heuristic rows never exit 0 as `pass`.
- [ ] The pipeline template is valid under `actionlint`, or the `validate.yml` equivalent.

**Agents:** `appsec-reviewer`, `frontend-performance-engineer`, `pipeline-engineer`, `angular-engineer`
(cross-review).

**Depends on:** M44.

#### M46 · Node and TypeScript · target `0.6.9`

**Outcome.** By M46, a Node/TS backend team has checks and a pipeline for lockfile discipline,
provenance and strictness. This is measured by research-01 C1–C7 moving from **0 to 7**.

**Scope:**

- `npm ci`, `--ignore-scripts` and pinned lockfiles (B15, `medium`).
- npm provenance prerequisites (B16, `medium`).
- `tsconfig` `strict`, with `extends` resolution (B17).
- A pipeline template and a Dockerfile review.

**Exit criteria:**

- [ ] The fixtures cover C1–C7.
- [ ] An `extends` chain naming a package without `node_modules` exits 2.

**Agents:** `supply-chain-guardian`, `pipeline-engineer`, `container-engineer`.

**Depends on:** M44.

#### M47 · Go · target `0.6.10`

**Outcome.** By M47, a Go team's `go.mod` `go` and `toolchain` lines and its vulnerability scanning
are checked. This is measured by C8 and C9 moving from **0 to 2**, plus a pipeline template and a
Dockerfile, both of which are missing today.

**Scope:**

- The `go` line is a mandatory minimum since 1.21 (B19, `high`).
- govulncheck is reachability-based (B20, `high`).
- Effective Go and Code Review Comments are listed as "not fetched" (B21).

**Exit criteria:**

- [ ] The fixtures cover C8 and C9.
- [ ] `govulncheck` output with no data exits 2.

**Agents:** `supply-chain-guardian`, `pipeline-engineer`.

**Depends on:** M44.

#### M48 · .NET and C# · target `0.7.0`

**Outcome.** By M48, a .NET team cannot mistake NuGet's silence for "no vulnerabilities". This is
measured by C12–C15 moving from **0 to 4**.

**Scope:**

- `NuGetAuditMode` defaults: `all` for net10.0+ and `direct` below. NU1905 means "no data" (B22,
  `high`).
- `<Nullable>enable</Nullable>` (B24, `high`).
- `global.json` `rollForward` is "not fetched" (B25).
- A pipeline template and a Dockerfile.

**Exit criteria:**

- [ ] An NU1905 fixture exits 2, never 0.
- [ ] A `direct` mode below net10.0 is reported as transitive-blind.

**Agents:** `supply-chain-guardian`, `pipeline-engineer`.

**Depends on:** M44.

#### M49 · JVM beyond Spring · target `0.7.1`

**Outcome.** By M49, Kotlin, Quarkus, Micronaut and Jakarta EE projects get version-aware guidance
and build checks. This is measured by JVM frameworks covered moving from **1 (Spring) to 5**.

**Scope:**

- **Opens with a research task**, because B14 is "not researched".
- Then C10, C11 and C20 (`maven.compiler.release`, Gradle toolchains; B11 and B12, `medium`).
- Version-dependent concurrency advice (JEP 444 and JEP 491; B9 and B10, `high`).
- The Oracle JDK licensing pointer to `foundry-legal`. Oracle JDK 21 updates are under the OTN
  licence from 2026-10-20 (B13). That is `high` on what the page says; legal applicability is not
  assessed.
- `spring-engineer.md:270` stops excluding Kotlin, or names the new owner.

**Exit criteria:**

- [ ] The research brief exists.
- [ ] A `<source>1.8</source>` fixture recommends `<release>8</release>`.
- [ ] A parent-POM override exits 2 (declared, not effective).

**Agents:** `domain-researcher`, `spring-engineer`, `licence-analyst`.

**Depends on:** M44.

#### M50 · Python gaps · target `0.7.2`

**Outcome.** By M50, Python projects get the checks they lack: `requires-python` compared with EOL,
a pipeline template and Trusted Publishing. This is measured by research-01 G12's gaps moving from
**3 to 0**.

**Scope:**

- C16–C19.
- `[build-system]` presence (B26).
- Trusted Publishing (B27).
- A Python pipeline template.

**Exit criteria:**

- [ ] Fixtures for C16–C19.
- [ ] The template is linted.

**Agents:** `python-engineer`, `fastapi-engineer`, `pipeline-engineer`.

**Depends on:** M44.

#### M51 · Android · target `0.7.3`

**Outcome.** By M51, an Android team catches target-API, manifest and network-security failures that
would block Play or ship an insecure build. This is measured by K-A1–K-A10 moving from **0 to 10**.

**Scope.** Scaffold `plugins/foundry-mobile/` (`incubating`). It holds:

- **K-A1, target SDK.** The deadline lives in a dated table: Play requires API 36 for new apps and
  updates since 2026-08-31 (M-01, `high`). Expressions such as `flutter.targetSdkVersion`, version
  catalogues and `rootProject.ext` give `could-not-measure` unless resolved.
- **K-A2–K-A9:**
  - `exported`;
  - `debuggable`;
  - cleartext;
  - user certificates;
  - pin-set backup and expiry;
  - `allowBackup`;
  - `isMonitoringTool`.
- **K-A10, tracked keystores.**

**Also in scope:** the Google Play Console connector from the M70 catalogue (§4.13), read-only, to
compare K-A1 with what the live tracks report. Without it, K-A1 runs on repository files at Tier 0
and says so.

**Exit criteria:**

- [ ] Fixtures for every K-A row.
- [ ] A manifest-only fixture states "source manifest; merged manifest not seen".

**Agents:** `appsec-reviewer`, `accessibility-engineer` (device-run limits, M-53), a new incubating
mobile agent.

**Depends on:** M44 and M10.

#### M52 · iOS · target `0.7.4`

**Outcome.** By M52, an iOS team catches ATS, export-compliance, privacy-manifest, purpose-string,
deployment-target and Xcode-floor issues before upload. This is measured by K-I1–K-I6 moving from
**0 to 6**, plus a macOS signing lane in `foundry-ops`.

**Scope:**

- K-I1–K-I6.
- A binary `bplist00` gives `could-not-measure`, and `INFOPLIST_KEY_*` is read in `project.pbxproj`.
- The Xcode floor comes from a dated table: uploads must use Xcode 26+ since 2026-04-28 (M-06,
  `high`).
- A present `PrivacyInfo.xcprivacy` is not proof of compliance (FM 3).
- The macOS CI cost is a signal to `foundry-economics`. The price is `[UNVERIFIED]`.

**Also in scope:** the App Store Connect connector from the M70 catalogue (§4.13), read-only, for
build processing and export-compliance state. Without it the K-I checks run at Tier 0 and say so.

**Exit criteria:**

- [ ] Fixtures for every K-I row, including a binary plist that exits 2.

**Agents:** `appsec-reviewer`, `privacy-engineer` (read-only), `pipeline-engineer`.

**Depends on:** M51.

#### M53 · React Native and Flutter · target `0.7.5`

**Outcome.** By M53, cross-platform mobile teams get the K-R and K-F checks. This is measured by
K-R1–K-R3 and K-F1–K-F5 moving from **0 to 8**.

**Scope:**

- The New Architecture opt-out, with the RN line read from `package.json`.
- The Expo managed case.
- `pubspec.yaml` SDK constraints, `dependency_overrides`, `versionCode` drift and `pubspec.lock`.
  Two of these rest on dart.dev pages that were not opened, so they are `[UNVERIFIED]` and remain
  review-only until read.

**Exit criteria:**

- [ ] Fixtures for every row.
- [ ] K-R3 without `node_modules` exits 2.

**Agents:** `appsec-reviewer`, `test-strategist`.

**Depends on:** M51.

#### M54 · Store release · target `0.7.6`

**Outcome.** By M54, a mobile release plan has a kill switch and a hotfix lane instead of a rollback
runbook, and store metadata fits each store's limits **in the store's own unit**. This is measured
by store-metadata limit checks moving from **0 to all K-X1 fields**, and by release plans that
assume a rollback detected moving from **0** to all fixtures.

**Scope:**

- K-X1. The Apple keyword field is 100 **bytes**, so it is measured with `Buffer.byteLength` (M-40,
  `high`).
- K-X2, account-deletion presence. It is a review flag and never passes by absence.
- `deploy-strategy` learns that Play staged rollout has no rollback: the documented remedy is a new
  release (M-50, `high`).
- Signals: the store listing goes to `foundry-growth` and `foundry-marketing`; DSA trader status,
  export compliance and privacy forms go to `foundry-legal`.

**Also in scope:** the Google Play Console and App Store Connect connectors from the M70 catalogue
(§4.13). Their reads feed K-X1 against the live listing. Publishing a Play release, changing a
staged rollout, submitting an App Store review and releasing a version are **Tier 2,
irreversible class**: gated by M17, ledgered, and under `scale: enterprise` approved by someone
other than the preparer. A release plan never relies on a connector being present.

**Exit criteria:**

- [ ] A CJK keyword fixture over 100 bytes but under 100 characters exits 1.
- [ ] A release plan with a "rollback" step for a store build exits 1.

**Agents:** `release-engineer`, `launch-strategist`, `compliance-engine` (read-only).

**Depends on:** M52 and M53.

#### Phase 4 gate

- [ ] M44–M54 are released.
- [ ] `foundry-mobile` is marked `incubating`, with coverage > 0.
- [ ] `foundry-dev`'s new agents are marked incubating, in their frontmatter or their catalogue.
- [ ] Every stack in §1 has at least one check, a pipeline template and a lifecycle entry.
- [ ] Re-test R13 (the size of `foundry-dev`): record the agent count and owner overlap, and decide
      whether to split.
- [ ] Every vertical's `foundry-core` range reads the current minor.

### 5.7 Phase 5: Standards

**Current work since D39 (revision 2f).** *Superseded: "starts only after the Track V gate passes" (D24, revision 2d).* The consulting-department requirements that extend this phase's milestones are in the department milestones of §5.15 (revision 2g, D38), each of which names the milestone here that it extends. This covers M55–M62, M71,
M72 and M74–M81. M73 stays in Phase 1 (D17).

**Phase outcome.** By the Phase 5 gate, an organisation that **adopts** a standard (declared as `adopts.*`)
gets edition-pinned controls and the repository checks that standard allows. Guidance standards
never produce "non-compliant", and controls whose evidence lives outside the repository are marked
`repoObservable: none` up front. This is measured by standards with an edition-pinned `pack.v2`
pack moving from **6 partially covered** to every row of research-04 §3 that has a repository check.

Revision 2c adds M71, M72 and M74–M81 to this phase (§4.14; M73 is in Phase 1, D17). They are
measured by their own outcomes: domains with a researched catalogue row from **0 of 25 to 25 of
25**, shared management-system elements from **0 of 9 to 9 of 9**, and flows that leave the records
their controls ask for from **0 of 41 to 41 of 41** (F01–F08 by M73, F09–F41 here). By maintainer
decision D18, the number of **standards covered** also counts as progress, next to the flows and
not instead of them. A standard is *covered* when its catalogue row is researched (§4.14.1) **and**
it has at least one shipped check or one flow reporting a §4.14.4 state. The count moves from **6
partially covered** (this phase's baseline) to every catalogue row that meets that definition, and
`standards-list.mjs --covered` **(new flag, M71)** prints it.

**Shared rules:**

- Editions are as read in the ISO catalogue on 2026-11-29, through committee.iso.org (S1, `high`).
  Editions added by revision 2c were read on 2026-12-05 by the same route (§4.14.5).
- Crosswalks carry a named, dated source. The AICPA 2018 mappings are never used for 27001:2022 or
  CSF 2.0 (FM-2).
- No ISO text is reproduced.

#### M55 · Secure development standards · target `0.7.7`

**Outcome.** By M55, a team that adopts NIST SSDF, ASVS, SAMM or CIS gets the strongest-fitting
repository checks Foundry can run. This is measured by research-04 §6.3 deterministic checks
shipped moving from **0 to ≥ 10**.

**Scope.** Scaffold `plugins/foundry-standards/` (`incubating`) with the `adopts.*` facts. The
`std-secdev` pack covers:

- SSDF v1.1. v1.2 is a draft and is `watch`ed (R-SSDF, `medium`).
- ASVS 5.0.0.
- SAMM 2.0 (date `low`).
- CIS Controls v8.1 (R-CIS, `low`, undated).

The checks:

- `SECURITY.md` names a contact and a coordinated-disclosure process;
- the release attaches an SBOM;
- every `uses:` is pinned to a 40-hex SHA;
- a lockfile exists per manifest;
- dependency-update config is present;
- CI tests run on PR, with a threshold;
- CODEOWNERS and an exported ruleset are present;
- secret-scanning config is present;
- an accessibility test runs in CI;
- `format: date-time` is used in OpenAPI.

**Exit criteria:**

- [ ] Running the pack against **this repository** produces a `check-result.v1` per control.
- [ ] Each result is evidence, not a verdict (`fact-0006`).
- [ ] Practice IDs marked `[UNVERIFIED]` in research-04 are verified against the SSDF PDF before
      they ship.

**Agents:** `compliance-engine`, `supply-chain-guardian`, `evidence-verifier`.

**Depends on:** M12.

*Revision 2c-a:* if M73 has shipped, `plugins/foundry-standards/` already exists (D17). M55 then
adds the `adopts.*` facts and the `std-secdev` pack to it, and its controls link to the `gbl-*`
identifiers M73's flows cite through `mapsTo`.

#### M56 · Information security · target `0.7.8`

**Outcome.** By M56, an ISMS manager gets edition-pinned ISO/IEC 27001-family controls, including
the clause 4–10 management-system evidence. This is measured by missing 27001 items in research-04
§8 moving from **all to 0**.

**Scope:**

- 27001:2022 with Amd 1:2024.
- The Harmonized Structure skeleton is `[UNVERIFIED]` wording.
- The missing repository-relevant Annex A controls: A.8.4, 8.9, 8.13, 8.29 and 8.30.
- 27002:2022 as guidance.
- 27005:2022.
- 27017:2026, 27018:2025 and 27701:2025. The ISO FAQ calls 27701:2025 a standalone MSS.
- 27035-1/-2:2023, and -3:2020, which is under review.
- 29100:2024 as vocabulary.

**Exit criteria:**

- [ ] `gbl-iso27001-*` IDs are unchanged and linked through `mapsTo`.
- [ ] Any "93 controls" style count stays `[UNVERIFIED]` until verified.

**Agents:** `compliance-engine`, `security-architect`, `evidence-verifier`.

**Depends on:** M55.

#### M57 · Assurance schemes · target `0.7.9`

**Outcome.** By M57, a company facing a SOC 2 attestation, a PCI DSS assessment or a CSF profile
gets scheme-correct language: an attestation is not a certificate. It also gets the repository-side
evidence. This is measured by schemes covered moving from **2 partial to 3 edition-pinned**.

**Scope:**

- SOC 2 TSC, 2017 with revised points of focus 2022 (R-TSC, `high`). It adds CC7, CC8 and CC9, and
  the PI, C and P categories.
- PCI DSS v4.0.1. Future-dated requirements were effective from 2025-03-31 (R-PCI, `high`). The
  checks are scope-reducing signals: no PAN-like pattern passing Luhn in code or logs, and a
  payment-page script inventory.
- NIST CSF 2.0, adding IDENTIFY and PROTECT. The Function and Category IDs are `[UNVERIFIED]` until
  the PDF is parsed.

**Exit criteria:**

- [ ] A PAN-like fixture that passes Luhn exits 1.
- [ ] A random 16-digit fixture that fails Luhn exits 0.

**Agents:** `compliance-engine`, `appsec-reviewer`.

**Depends on:** M55.

#### M58 · Quality and engineering · target `0.7.10`

**Outcome.** By M58, a quality manager gets edition-pinned quality and lifecycle standards mapped to
repository evidence. This is measured by quality standards with a pack moving from **0 to 7**.

**Scope:**

- ISO 9001:2026. The transition is "three years" per ISO (S1); the exact end date is
  `[UNVERIFIED]`.
- 25010:2023, with its nine characteristics, as a lint of `requirement.v1` NFRs.
- 25012:2008.
- 29119-1:2022 and -2/-3/-4:2021.
- 12207:2026. The 2017 edition is withdrawn.
- 15288:2023.
- 20000-1:2018.
- 330xx is "not yet researched" (§9).

**Exit criteria:**

- [ ] An NFR without a measurable target exits 1 under the 25010 check.

**Agents:** `compliance-engine`, `test-strategist`, `requirements-analyst`.

**Depends on:** M55.

#### M59 · Continuity and risk · target `0.8.0`

**Outcome.** By M59, continuity and risk standards are covered, with `watch` entries for the
editions under revision. This is measured by the packs covering 22301 (under revision, ISO/CD at
30.60), 31000 (ISO/DIS at 40.00) and 27005 moving from **0 to 3**.

**Scope:**

- Risk-register lint, shared with `risk.v1`.
- A restore-drill link to M43.

**Exit criteria:**

- [ ] Every revised standard carries `watch.checkedOn`.

**Agents:** `compliance-engine`, `risk-manager`.

**Depends on:** M55 and M43.

#### M60 · AI management · target `0.8.1`

**Outcome.** By M60, an AI-shipping company gets ISO/IEC 42001, 23894 and 22989 (and 42005:2025 for
impact assessment), aligned with the AI Act as amended. This is measured by AI standards with a pack
moving from **0 ISO** (AI RMF only) **to 4**.

**Scope:**

- An AI system inventory and an eval suite, required when `product.ai-system` is true.
- The AI Act dates as amended by Regulation (EU) 2026/1744 (R-OMNI, `high`):
  - Annex III high-risk obligations from 2 December 2027;
  - Annex I obligations from 2 August 2028;
  - Art. 50(2) from 2 December 2026, for generative systems placed on the market before 2 August
    2026 (new Art. 111(4)).

  **To verify (revision 2e).** The business-skills analysis (`claude-skills-business.md` §6.3)
  records that its source states Art. 50 applies "from August 2026", while the line above gives
  Art. 50(2) from 2 December 2026 for a narrower case. The two differ in scope. **Revision 2e
  asserts neither date**: `evidence-verifier` reads the consolidated text at S1 before either
  becomes pack data (Q76, answered as proposed).

  They are carried as `changes[]` data, not prose.

**Exit criteria:**

- [ ] `eu.json` and `std-ai` agree on every date, checked by a test that reads both.
- [ ] Added by revision 2l: a test fails when a point of Article 5(1) of the AI Act, as amended, has
      no entry with its date of application in `eu.json` (REQ-CMP-005). The two points missing today
      are a defect of the released pack, fixed without waiting for this milestone.

**Agents:** `ai-governance-analyst`, `llm-evaluator`, `compliance-engine`.

**Depends on:** M55 and M01.

#### M61 · ESG and integrity · target `0.8.2`

**Outcome.** By M61, the ESG, health-and-safety and integrity standards are present and honest.
Most controls are `repoObservable: none` and resolve to `undetermined` with an `ask:`, never to a
false pass. This is measured by packs moving from **0 to 5**: 14001:2026, 45001 (under revision),
50001, 37001:2025 and 37301.

**Scope:**

- `site.*` facts for physical sites and employees.
- The 37301 obligations register checked against pack controls: the one natural repository fit.

**Exit criteria:**

- [ ] With no `site.*` facts, every 14001 / 45001 / 50001 control reports `undetermined`.

**Agents:** `compliance-engine`.

**Depends on:** M55.

#### M62 · EU instruments re-read · target `0.8.3`

**Outcome.** By M62, `eu.json` controls for NIS2, DORA and CRA have been re-read against S1 text,
and EN 301 549's status is settled. This is measured by research-04 "not yet researched" items on
these instruments moving from **3 to 0**.

**Scope:**

- CRA dates: Art. 14 from 2026-09-11, Chapter IV from 2026-06-11, application from 2027-12-11
  (R-CRA, `high`). Also the Art. 14 clocks: 24 h, 72 h, and 14 days after a fix.
- DORA applies from 17 January 2025 (Art. 64).
- NIS2 Art. 21 and 23.
- EN 301 549 v4.1.1, published 2026-09-02 per NDA Ireland (S4, `medium`). Its harmonised status
  conflicts between sources (C2, `low`), and is verified against the OJ C-series.
- Whether any 2025–2026 omnibus amended NIS2 or CRA.

**Exit criteria:**

- [ ] Every updated control has `checkedOn` set to the re-read date and cites the Cellar CELEX
      source.

**Agents:** `domain-researcher`, `evidence-verifier`, `compliance-engine`,
`accessibility-compliance-analyst`.

**Depends on:** M30.

#### Revision 2c: standards in practice (M71–M81)

**Revision 2d (D24):** M71, M72 and M74–M81 stay here and started only after the Track V gate until
D39 (revision 2f) made them current work; M73
stays in Phase 1. This modifies the revision 2c-era expectation that standards work would follow
Phase 1 directly.

M55–M62 assess. M71–M81 make a standard **work** inside the organisation's own flows, across every
domain in §4.14.5. Revision 2c-a moved **M73 (code-side flows) to Phase 1** (D17; see M73). The
others are placed in Phase 5, after M62, for three reasons:

- **Data dependency.** The business flows (M76–M79) wire Phase 2 department checks (M18–M33) into
  controls, and the infrastructure flows (M75) wire Phase 3 host checks (M39–M43). Those phases
  come first anyway (§5.1), so Phase 5 is the earliest place where every input exists.
- **No version shifts.** Appending to the end of Phase 5 moves no printed target in any other
  phase (D17).
- **Code-side flows first.** M73 (code) comes before M75–M79 (operations and business), now by a
  whole phase, because
  its evidence is `repoObservable: full` or `partial` (research-04 found SSDF the strongest fit for
  repository checks), and because Foundry's own repository is a real test bed. Business-flow
  evidence is mostly `partial` or `none` and rests on desk research that still awaits practitioner
  review (R11). Under the rule in §5.1, M71 may ship as soon as M55 has and M72 as soon as M59 has,
  before the remaining Phase 5 siblings.

Every milestone below inherits the Phase 2 shared rules (checks first, Tier 0 first, a Track E
practitioner row) and the §4.14 rules (no standard text beyond the D20 quotation limit, no
"compliant", absence is a gap).

#### M71 · Standards catalogue · target `0.8.4`

**Outcome.** By M71, a user can see every standard Foundry knows of, in every domain, with what
kind of document it is, whether anyone can certify against it, its edition as read on the
publisher's page, and what Foundry does with it. This is measured in two ways:

- domains of §4.14.5 with at least one researched catalogue row move from **0 of 25 to 25 of 25**.
  "Researched" means the §4.14.1 rule: `source` and `checkedOn`, or `unknown` with `searched[]`;
- seed rows of §4.14.5 whose edition (on † rows), class or certifiable value has not been read on
  a publisher page move from **every seed row except two** (§4.14.1) to **0**, each value either
  read or recorded as `unknown` with the sources searched.

Today there is no catalogue, and nothing records which documents are guidance and which can be
certified.

**Scope:**

- A research task first, by `domain-researcher`, one row at a time, through committee.iso.org for
  ISO (www.iso.org returns HTTP 403 to automated clients) and through each publisher's own page
  otherwise. Every `certifiable` value is checked by `evidence-verifier`.
- `plugins/foundry-standards/data/standards-catalogue.json` **(new; data)** with the §4.14.1 fields,
  seeded from §4.14.5 and from the M55–M62 packs.
- `plugins/foundry-standards/scripts/catalogue-lint.mjs` **(new)**, exits 0, 1 and 2.
- `node plugins/foundry-standards/scripts/standards-list.mjs [--domain <d>] [--adopted]`
  **(new; a plugin script, not a kernel subcommand)**: every row, with `pack: none` rows printed as
  "catalogued, no checks".
- A **standards-text policy** ADR, written with `licence-analyst` before any row is added, that
  records the D20 quotation limit of §4.14.1, the verdict on whether any publisher's terms require
  a lower one, and the CIS exception (R8). The lint enforces the limit mechanically.
- A bilingual site page listing the catalogue by domain.

**Exit criteria:**

- [ ] `node --test plugins/foundry-standards/test/catalogue.test.mjs` **(new)** fails on: an
      `edition` with no `source` or `checkedOn`; an `unknown` with no `searched[]`; a `class` or
      `certifiable` outside the §4.14.1 vocabularies; a `law` row with a `pack` value (law belongs to
      `foundry-legal`); a `legalLinks[]` entry that resolves to no control in a loaded
      `foundry-legal` pack (D21); a `guidance` row whose shipped pack holds a control that is not
      `normative: guidance`.
- [ ] The same test fails when any M55–M62 pack's `edition` differs from its catalogue row.
- [ ] `node plugins/foundry-standards/scripts/catalogue-lint.mjs` exits 0 on the shipped
      catalogue; 1 on a fixture with a quotation over 25 words, a second quotation in one row, an
      11th quotation from one standard, or a quotation without attribution; and 2 when the file
      is missing or unparseable.
- [ ] `node -e` over the catalogue prints 25 distinct domains, each with at least one researched
      row.
- [ ] The standards-text policy is recorded as an ADR, with the `licence-analyst` verdict.
- [ ] Added by revision 2e: catalogue rows for the sector schemes the business analysis found
      unlisted, as rows only, `[UNVERIFIED]` until read. Whether M71 may gain domains, which
      would change its "25 of 25" measure, is open (Q81) (REQ-K410B-028).

**Agents:** `domain-researcher`, `evidence-verifier` (read-only), `licence-analyst` (read-only),
`compliance-engine` (consumer review).

**Depends on:** M55 (the `foundry-standards` scaffold and `adopts.*` facts) and M12.

**Added by revision 2e** (current work since D39, revision 2f; until then it waited for the Track V gate). Its box is in the exit criteria above.

#### M72 · Integrated management system core · target `0.8.5`

**Outcome.** By M72, an organisation that adopts one or more ISO management-system standards keeps
**one** scope, one policy set, one risk register, one set of objectives, one document control, one
competence record, one internal audit programme, one management review and one nonconformity log,
and each adopted standard reads its evidence from them. This is measured in two ways:

- the nine shared elements I1–I9 of §4.14.2 with a check that exits 0, 1 and 2 move from **0 of 9
  to 9 of 9**;
- adopted `mss` catalogue rows that reuse those checks through `mapsTo`, instead of shipping their
  own, move from **0 to 11** (the eleven listed in §4.14.2).

**Scope:**

- `plugins/foundry-standards/scripts/ims-check.mjs` **(new)** with one sub-check per element I1–I9,
  each writing `check-result.v1`.
- The directory `.foundry/ims/` **(new, D19; tracked in git)** and the files of §4.14.2:
  `ims.json`, `competence.csv`, `audit-programme.json`, the management-review template. A test
  asserts `foundry init` never adds `.foundry/ims/` to `.gitignore`.
- Reuse, never re-implement: `review-due.mjs` (I2, I5), `okr-lint.mjs` from M32 (I4), the `risk.v1`
  lint from M59 (I3), `foundry-compliance-sweep` (I7), `tracker-operator` and the `postmortem`
  skill (I9), `memory_write` for management-review decisions (I8). The M33 decision on where the
  process register lives is followed, not reopened.
- A `foundry-standards:ims-setup` skill that writes the skeleton files for the adopted standards and
  runs `ims-check.mjs` once.
- An `ims` runbook (T2): how to hold a management review and an internal audit with Foundry.

**Exit criteria:**

- [ ] Each of I1–I9 has fixtures that exit 0, 1 and 2, green on the full matrix.
- [ ] A fixture organisation adopting ISO 9001 **and** ISO/IEC 27001 produces one management-review
      record and one audit programme, and both standards' clause-9 controls cite the same files
      (a test asserts the paths are identical).
- [ ] A fixture audit programme in which the auditor owns the audited area exits 1.
- [ ] A closed `nonconformity` tracker fixture with no effectiveness-check date exits 1.
- [ ] A competence row whose evidence lives outside the repository reports `undetermined` with an
      `ask:`, never `pass`.
- [ ] The human-readable report of `ims-check.mjs` never states "compliant" or "certified" as
      Foundry's conclusion. A test greps the fixtures' report text, excluding quoted user text and
      the `status` values of `compliance-check.v1` records passed through from the I7 sweep.

**Agents:** `compliance-engine`, `risk-manager`, `decision-steward`, `evidence-grader`,
`tracker-operator`, `runbook-author`.

**Depends on:** M71, M32 (objectives), M33 (process register decision), M59 (risk-register lint)
and M17 (action ledger).

#### M74 · Product-domain flows: AI, data, accessibility, privacy, mobile · target `0.8.6`

**Outcome.** By M74, the specialist standards of a software product are implemented in its flows,
not only assessed. This is measured by flows F09–F13 of §4.14.4 that report `evidence-complete` on
fixtures moving from **0 of 5 to 5 of 5**.

**Scope:**

- F09 AI: the inventory row and the eval suite required by M60 become flow steps; an AI feature
  without an inventory row is a gap when `product.ai-system` is true.
- F10 data: data-validation tests and a retention job as records; the 25012 lint from M58.
- F11 accessibility: the automated run of the `audit-accessibility` skill in CI is the record; the
  manual items it cannot automate are listed as `undetermined`; the `accessibility-statement`
  skill's claim scope must match the tested scope.
- F12 privacy by design: the M70 privacy note pattern and the `privacy-review` skill as records.
- F13 mobile: MASVS-mapped checks only after M71 has read the MASVS version; store policies stay
  runtime-read platform rules (M54), never a standard.

**Exit criteria:**

- [ ] Each of F09–F13 has fixtures that exit 0, 1 and 2.
- [ ] An accessibility statement fixture claiming a level that no recorded test run covers exits 1.
- [ ] With `product.ai-system` false, F09 reports `not-applicable`, not `evidence-complete`.
- [ ] No F13 check ships while the MASVS catalogue row is `unknown`; a test asserts it.

**Agents:** `ai-governance-analyst`, `llm-evaluator`, `model-evaluator`, `data-analyst`,
`accessibility-engineer`, `accessibility-compliance-analyst`, `privacy-engineer`.

**Depends on:** M73, M60, M62, M58 and M54.

#### M75 · Infrastructure and operations flows · target `0.8.7`

**Outcome.** By M75, a sysadmin, an SRE and a security team implement IT service management,
continuity and security-operations standards in the flows they already run: service requests and
incidents, service levels, host baselines, patching, backup and restore, detection, authorised
testing and access changes. This is measured by flows F14–F21 of §4.14.4 that report
`evidence-complete` on the Linux, Windows Server and VPS fixtures of Phase 3 moving from **0 of 8 to
8 of 8**.

**Scope:**

- Flow rows F14–F21 over the existing Phase 3 checks (A1–A9) and their saved exports. No check
  reaches a remote host (Phase 3 shared rule).
- ITIL 4 and COBIT stay `framework` rows: the user declares a profile; Foundry checks the profile
  against itself, never "ITIL compliance".
- CIS Benchmarks stay pointers (§2.6 rule 2, R8): the baseline is the project's own policy file.
- F21 joins the M28 offboarding check to the host and identity exports: access revoked no later than
  the leave date, on every system listed.

**Exit criteria:**

- [ ] `flow-map-check.mjs --domain infra` exits 0 on the Phase 3 fixture set, and each of F14–F21
      has fixtures that exit 0, 1 and 2.
- [ ] An F18 fixture with only "job succeeded" logs reports `gap`, as M43 does.
- [ ] An F20 record with no `engagementId` exits 1.
- [ ] An F21 fixture with a leaver still present in one exported system exits 1.

**Agents:** `sre-planner`, `observability-engineer`, `security-architect`, `iac-engineer`,
`cloud-architect`, `identity-engineer`, `compliance-engine`.

**Depends on:** M72, M39, M40, M41, M42, M43, M28 and M59.

#### M76 · Finance and procurement flows · target `0.8.8`

**Outcome.** By M76, an accountant, a controller and a buyer implement internal-control and
procurement standards inside period close, invoicing, control testing, vendor onboarding and the
tax calendar. This is measured by flows F22–F26 of §4.14.4 that report `evidence-complete` on
fixtures moving from **0 of 5 to 5 of 5**.

**Scope:**

- Flow rows over M18–M23 and M29 checks.
- F24 introduces a control matrix file (control, owner, frequency, test, last tested, deficiency)
  checked like a register; COSO and SOX stay `[UNVERIFIED]` pointers until M71 reads them, and SOX
  applies only when the profile says the company is a US registrant.
- F25 joins the vendor register (M29), the ISO 37001 due-diligence controls (M61) and the DPA
  cross-check.
- No accounting standard is encoded as a rule: IFRS and national GAAP remain policy pointers, as in
  M18.

**Exit criteria:**

- [ ] Each of F22–F26 has fixtures that exit 0, 1 and 2.
- [ ] An F24 fixture whose preparer equals its approver exits 1 under `scale: enterprise`.
- [ ] An F25 vendor with personal data and no DPA row exits 1.

**Agents:** `cost-engineer`, `finops-analyst`, `business-case-analyst`, `licence-analyst`,
`privacy-engineer`, `compliance-engine`, `evidence-grader`.

**Depends on:** M72, M18, M19, M23, M29 and M61.

#### M77 · Customer-facing flows: sales, marketing, social, support · target `0.8.9`

**Outcome.** By M77, sales, marketing, social and support teams implement the customer-satisfaction
and complaints standards, and the consumer-law pointers, inside their daily work. This is measured
by flows F27–F31 of §4.14.4 that report `evidence-complete` on fixtures moving from **0 of 5 to 5
of 5**.

**Scope:**

- Flow rows over M24–M27 checks.
- F30 complaints: the stages (receipt, acknowledgement, assessment, response, closure, analysis)
  are Foundry's own labels mapped to ISO 10002:2018 clause identifiers, never its text. The SLA
  uses the M10 business calendar, as M27 does.
- F31 satisfaction: CSAT computed from raw responses only (M27).
- Every outward action (send, publish, refund) stays Tier 2 (§4.10).

**Exit criteria:**

- [ ] Each of F27–F31 has fixtures that exit 0, 1 and 2.
- [ ] A complaint fixture with no acknowledgement record inside the configured window exits 1.
- [ ] A typed CSAT figure with no raw responses exits 1.

**Agents:** `requirements-analyst`, `ux-architect`, `privacy-engineer`, `audience-builder`,
`launch-strategist`, `test-strategist`.

**Depends on:** M72, M24, M25, M26 and M27.

#### M78 · People, legal and integrity flows · target `0.8.10`

**Outcome.** By M78, HR, counsel and the compliance officer implement people, compliance-management
and anti-bribery standards in hiring, contracts, the obligations register and speak-up handling, and
the controls whose evidence is outside the repository are reported honestly. This is measured by
flows F32–F36 of §4.14.4 that report `evidence-complete` or, for `repoObservable: none`, `attested`
by a named owner, moving from **0 of 5 to 5 of 5**.

**Scope:**

- Flow rows over M28, M30 and M61 checks.
- F32 feeds the competence record I6 of M72; ISO 30414:2025 metrics are a reporting pointer, never a
  computed people metric.
- F33 and F36 are `repoObservable: none`: the record is a human attestation (§4.14.3), and the
  control reports `attested` or `undetermined`, never `pass`.
- F36 speak-up: the acknowledgement clock is data with a source in the legal pack, never a literal.

**Exit criteria:**

- [ ] Each of F32–F36 has fixtures that exit 0, 1 and 2.
- [ ] With no attestation record, F33 reports `undetermined` with an `ask:`.
- [ ] An obligation in the F35 register that maps to no pack control exits 1.

**Agents:** `compliance-engine`, `privacy-engineer`, `ai-governance-analyst`, `domain-researcher`,
`evidence-verifier`.

**Depends on:** M72, M28, M30 and M61.

#### M79 · Product, strategy, operations, projects and ESG flows · target `0.9.0`

**Outcome.** By M79, leadership, product, operations, the PMO and the sustainability owner implement
their standards through the artefacts they already keep: change manifests, OKRs, runbooks, plans and
the environmental and energy registers. This is measured by flows F37–F41 of §4.14.4 that report
`evidence-complete` or `attested` moving from **0 of 5 to 5 of 5**.

**Scope:**

- Flow rows over M31, M32 and M33 checks and the M61 `site.*` facts.
- F38 makes the OKR review an input of the management review (I8).
- F39: a runbook revision is the SOP change record (M33).
- F41 is `repoObservable: none`; with no `site.*` facts every ISO 14001, 45001 and 50001 control
  stays `undetermined`, as the M61 exit criterion requires.

**Exit criteria:**

- [ ] Each of F37–F41 has fixtures that exit 0, 1 and 2.
- [ ] A management-review fixture with no OKR-review input exits 1.
- [ ] With no `site.*` facts, F41 reports `undetermined` for every control.

**Agents:** `roadmap-planner`, `requirements-analyst`, `decision-steward`, `fleet-architect`,
`runbook-author`, `business-case-analyst`, `compliance-engine`.

**Depends on:** M72, M31, M32, M33 and M61.

#### M80 · Certification readiness · target `0.9.1`

**Outcome.** By M80, an organisation preparing for a certification audit or an attestation can
produce, from what Foundry already recorded, the readiness set an auditor opens first: scope, gap
analysis, Statement of Applicability where the standard has one, internal audit results,
management-review record and an indexed evidence pack. Foundry never states that the organisation
will pass. This is measured in two ways:

- readiness artefacts generated for a fixture organisation adopting ISO/IEC 27001 move from **0 of 6
  to 6 of 6**: scope, gap analysis, SoA, audit programme results, management review, evidence pack;
- generated readiness documents that state "compliant" or "certified" as Foundry's own conclusion
  stay at **0**, enforced by a test.

**Scope:**

- `scripts/gap-analysis.mjs` **(new)**: per control of the adopted edition, `evidence-complete`,
  `gap`, `attested`, `undetermined` or `excluded`, from the catalogue, the packs and the flow
  register. Never "compliant".
- `scripts/soa-build.mjs` **(new)**: control identifiers only, included or excluded, justification,
  implementation state, evidence pointer. It fails when a control of the adopted edition is missing
  or an exclusion has no justification. No control text (§2.6 rule 2).
- `scripts/evidence-pack.mjs` **(new)**: a directory with an index and a SHA-256 per file
  (`node:crypto`), for a stated period, read-only copies of the records M72–M79 point at.
- The readiness report wording is checked by a lexical tripwire of the same shape as
  `foundry-growth/hooks/guard-claims.mjs`, implemented inside `foundry-standards`. That hook is
  self-contained by design (a plugin may be installed without its siblings), so it is not imported.
- SOC 2 and PCI DSS readiness use the M57 scheme language: an attestation is not a certificate.
- Generated documents obey the D20 quotation limit of §4.14.1; the same lint runs over them.
- A Track E row (E1) for a **lead auditor's** review of the readiness set on a real organisation.

**Exit criteria:**

- [ ] On the 27001 fixture organisation, the six artefacts are generated, and
      `node plugins/foundry-standards/scripts/soa-build.mjs --check` exits 0.
- [ ] An SoA fixture with one Annex control missing exits 1; one with an exclusion and no
      justification exits 1.
- [ ] Every file in the evidence pack index matches its recorded SHA-256; a modified file makes the
      check exit 1.
- [ ] `grep -riE '(^|[^-])\b(compliant|certified)\b'` over the generated readiness narrative
      (not the passed-through `compliance-check.v1` records) finds nothing outside quoted user text.
- [ ] The E1 lead-auditor review row is open.

**Agents:** `compliance-engine`, `evidence-grader`, `evidence-verifier`, `risk-manager`.

**Depends on:** M72, M73 and M56. For a standard other than 27001, the flow milestone that serves
its owner (M74–M79).

#### M81 · Edition watch · target `0.9.2`

**Outcome.** By M81, a standard that publishes a new edition, enters revision or passes its
re-read date is noticed by CI rather than by an auditor. This is measured by catalogue rows covered
by the scheduled job moving from **0** to **every row**, and by rows past `expires` on `main` held at
**0**.

**Scope:**

- The scheduled data-expiry job of M44 (named by T4) reads `standards-catalogue.json` and every
  `pack.v2` pack of `kind: standard`.
- A new edition gets a new pack under the new edition prefix (§4.7: `std-<standard>-<edition>-…`).
  The old pack stays loadable until the transition ends, with the transition period as dated data
  and its source (for example the ISO 9001:2026 "three years", `medium`, M58).
- Adopters of the changed standard receive a `signal.v1` addressed to the row's owner (§6 row 20).

**Exit criteria:**

- [ ] A fixture row past `expires` makes the job exit 1.
- [ ] A publisher page that cannot be read leaves the row unchanged and makes the job exit 2. It
      never reports the edition as still current.
- [ ] A new-edition fixture yields two loadable packs with distinct control IDs and one
      `signal.v1`.

**Agents:** `domain-researcher`, `evidence-verifier`, `release-engineer`, `pipeline-engineer`.

**Depends on:** M71 and M44.

#### Phase 5 gate

- [ ] M55–M62 are released.
- [ ] A voluntary-standard pack never loads without an `adopts.*` fact, and a test asserts it
      (FM-8).
- [ ] M71, M72 and M74–M81 are released (revision 2c; M73 moved to the Phase 1 gate by D17).
- [ ] `node plugins/foundry-standards/scripts/catalogue-lint.mjs` exits 0, and every domain of
      §4.14.5 has a researched row.
- [ ] `node plugins/foundry-standards/scripts/flow-map-check.mjs --all` on the fixture organisation
      prints a §4.14.4 state for each of F01–F41 and I1–I9; none of those states is "compliant".
- [ ] The standards-text policy ADR (M71) exists, and the catalogue lint enforces the D20
      quotation limit.
- [ ] Track E practitioner rows are open for a lead auditor (M72, M80) and for each business-flow
      milestone (M76–M79).
- [ ] Every vertical's `foundry-core` range reads the current minor.

### 5.8 Phase 6: Stabilisation

#### M63 · Contract v2 decisions · target `0.9.3`

**Outcome.** By M63, no known breaking change is pending against any published contract. This is
measured by contracts with an open "needs a v2" verdict moving from **8 (5 + 3)** to **0**: the five `v2` candidates from 2026-10-29 (`adr`, `estimate`, `requirement`, `risk`, `tracker-item`) plus the
non-breaking additions to `finding`, `review` and `plan`.

**Scope:** for each contract, either ship `vN+1` with its measured justification in the schema
`description`, as `handoff.v2` did, or record a written decision that the v1 stands.

**Exit criteria:**

- [ ] Every contract has a decision row in an ADR.
- [ ] `contracts.test.mjs` covers every shipped `v2`.

**Agents:** `solution-architect`, `service-versioning-engineer`, `evidence-grader`.

**Depends on:** E2.

#### M64 · Compatibility promise · target `0.9.4`

**Outcome.** By M64, a user knows exactly what may change in a minor release after `1.0.0`, and what
may not. This is measured by `CHANGELOG.md` gaining an explicit compatibility section: today it has
none (issue #13).

**Scope:**

- A statement per surface in §2.1.
- The deprecation window.
- What `incubating` means after 1.0.
- The `site` mirror in both languages.

**Exit criteria:**

- [ ] `grep -n '## Compatibility promise' CHANGELOG.md` finds the section.
- [ ] Issue #13 can be closed, a step handed to `github-operator`.

**Agents:** `release-communicator`, `service-versioning-engineer`.

**Depends on:** M63.

#### M65 · Stable promotions · target `0.9.5` and later

**Outcome.** By M65, every plugin that meets §2.5 is promoted to stable. Every other plugin is listed
as incubating in the 1.0 release notes, with the criteria it still misses. This is measured by
plugins with a status decision moving from **13 stable plus N incubating, undecided, to all
decided**.

**Scope:** one patch per promotion, each listing the promotion boxes with their evidence.

**Exit criteria:**

- [ ] Every incubating plugin either passes §2.5 or is listed in the 1.0 notes with its missing
      boxes.

**Agents:** `release-engineer`, `delivery-reporter` (status only), `evidence-grader`.

**Depends on:** E1, E9, and the phase gates.

### 5.9 Track E: real-world evidence (parallel; gates stable promotions and `1.0.0`)

Nothing in this track can be faked by writing more code. It requires installing Foundry somewhere
that was not built to accommodate it, and people who did not write it.

**Decision D6 (maintainer, 2026-11-29): where the evidence comes from, in this order.**

1. **The maintainer's own real projects**, across several stacks. They come first and feed E1 and
   E2, because they need no one else's time.
2. **Colleagues and friends.** They run the clean-machine installs (E4) and the domain and
   practitioner reviews of §2.6 rule 7 (E1 review rows).
3. **A public "call for testers" on GitHub**, with a tester-feedback issue template
   (`.github/ISSUE_TEMPLATE/tester-feedback.yml` **(new)**: OS, Node and Claude Code versions,
   plugins enabled, what was tried, what broke, time to first success). It feeds E4, E5 and E6.
   It is opened once the Phase 1 gate is met, so testers meet the cross-platform kernel.

Each Track E row records which of the three sources produced it.

**Decision D25 (maintainer, 2026-12-05) narrows D6 for Track V.** The maintainer runs the
validation personally: 10 interviews with Claude Code users, 5 external installs followed for 14
days, and a public launch from the maintainer's own accounts. Colleagues and friends may be
interviewed, but V1–V4 count only distinct people who are weekly Claude Code users on a repository
with tests (§5.13.1). The tester-feedback template promised above is delivered by M87. A Track V
installer whose run meets E4's terms also fills an E4 row.

**Note (revision 2e).** The external review of 2026-12-08 asked for the same two things this
track already holds: three external installs (REQ-EXT-005, which is E1 and issue #11) and every
contract checked against artefacts from real runs (REQ-EXT-010, which is E2 and issue #12). No
box is added and none is weakened; the review scored empirical validation 3 out of 10, in its own
opinion, and these two rows are where that changes.

- [ ] **E1. Real projects.** Foundry is installed and used on **at least three** projects that are
      not this repository, across at least two different stacks. Each run is recorded as a row:
      project kind, stack, plugins used, date, what broke, and its source (D6). For each plugin's promotion, at
      least one row must use that plugin. This row also carries the **practitioner reviews** that
      §2.6 rule 7 opens for each domain. **Changed by revision 2i (D55):** a practitioner review is
      recorded here when one is offered; its absence keeps neither this box, nor a pack, nor a
      department from passing.
- [ ] **E2. Contracts re-read.** Every contract that a real run produced has been re-read against
      its schema. Fields that went unused, and fields that were missing and had to be worked
      around, are both recorded.
      **Partly done, 2026-10-29.** All eleven `v1` schemas were read field by field against the
      artefacts of one real four-month, 121-agent project — 128 inter-agent handoffs, 408 decision
      records, 835 tracker definitions, and the rest — and the dead fields and the missing ones are
      recorded per schema. Verdicts: `compliance-check.v1` and `fact.v1` fit; `finding.v1`,
      `review.v1` and `plan.v1` need non-breaking additions; `adr.v1`, `estimate.v1`,
      `handoff.v1`, `requirement.v1`, `risk.v1` and `tracker-item.v1` need a `v2`.
      **What is still missing:** those artefacts were produced by *that* project's own format, not
      by a Foundry run, so this measures whether the schemas can model real work, not whether
      Foundry's pipeline produces conforming artefacts. Five contracts — `estimate.v1`,
      `handoff.v1`, `plan.v1`, `requirement.v1`, `tracker-item.v1` — had **no** test instance
      anywhere until that day, and `fact.v1` has been stressed against ten in-house instances
      only. Closing this criterion needs one multi-wave run that writes every contract through
      `blackboard_write`, and a project that has run `memory_write` for months.
      *Update, 2026-11-29:* `contracts.test.mjs` (0.2.1) now holds an instance of all twelve
      contracts. That proves the validator. It does not prove a Foundry run, so the box stays
      unticked.
- [x] **E3. A breaking change.** At least one **breaking** schema change has been identified and
      made, or there is a written statement, per contract, that real usage found nothing to change.
      A contract nobody has stressed is not stable, it is merely unused.
      **Met, 2026-10-29: `handoff.v2`.** `handoff.v1.status` is a required, closed enum of
      `complete | partial | blocked`. Of 128 real handoffs, **74 (57.8%)** were "my part is
      finished, the baton is with you, I will return by this date" — a state the enum cannot
      express — while `blocked`, the member one would be tempted to reuse, described **1 of 128**.
      No optional addition can widen a required discriminator, and reusing `blocked` would have
      made an orchestrator read 74 healthy handovers as escalations. v2 adds `awaiting-reply` and
      `in-progress`, adds the addressee the contract never had, and drops the requirement on
      `artifacts[].schema` (no real artefact reference named a contract). `handoff.v1` is
      unchanged and still valid. Stated per the alternative branch of this criterion:
      **`fact.v1` and `compliance-check.v1` — real usage found nothing that must change.**
- [ ] **E4. Clean-machine install.** The install path is verified on a clean machine by someone who
      did not write it (a colleague or friend first, then call-for-testers reports), on each of
      Windows, Linux and macOS. The quickstart duration is recorded
      (M03).
- [ ] **E5. Real triage traffic.** Issue templates are exercised by real reports, and the
      `foundry-oss` triage protocol has been run at least once on real traffic rather than on
      examples. As of 2026-11-29, all 6 issues were opened by the maintainer. The call for testers (D6)
      is the first source of real reports.
- [ ] **E6. Real FAQ.** The FAQ holds documented answers to the questions people actually ask,
      replacing the guesses it holds today.
- [ ] **E7. A real deprecation.** A deprecation is performed end to end on something real, proving
      that the `api-deprecation` path works outside its own documentation. Retiring `handoff.v1` is
      a real deprecation, but it is a contract rather than an HTTP API. Whether it counts is open
      question Q7, answered as proposed.
- [ ] **E8. The runbook, twice.** The `publish-release` runbook has been executed at least twice, so
      its steps are proven repeatable rather than proven once.
      **Status, honestly, from the runbook's own changelog:**
      - The first-publication path ran end to end once, for 0.1.0 (2026-09-03).
      - The "Subsequent releases" path, the one that will repeat from now on, ran once, for 0.2.1
        and the retroactive v0.2.0 (2026-11-29).
      - Step 9 (`/plugin marketplace add` and `/plugin install` in a real session) has **never**
        been verified by hand. Both runs confirmed only that the manifest resolves over
        raw.githubusercontent.

      The runbook has run twice in total, but no path has run twice. The box closes at the next
      release (`0.2.2`), if that release runs the Subsequent-releases path again **and** step 9 is
      done by hand.
- [ ] **E9. New contracts in real use.** Every contract this roadmap adds (§4.11) has at least one
      instance produced by a real run on an external project and validated through
      `blackboard_write`. A new contract joins the 1.0 freeze only with this evidence. Otherwise it
      ships marked experimental, outside the promise.

### 5.10 1.0.0: Declare stability

- [ ] The Phase 1 to Phase 5 gates are all met.
- [ ] Every Track E box is ticked.
- [ ] No known breaking change is pending against any published contract (M63).
- [ ] `CHANGELOG.md` documents the compatibility promise explicitly: what may change in a minor
      release, and what may not (M64).
- [ ] Every plugin is either stable, or listed as incubating with its missing promotion boxes
      (M65).
- [ ] Every vertical's `foundry-core` range reads `^1.0.0`.

### 5.11 Critical path and sizing

**The technically forced chain.** Only technical and data dependencies count here. Resource edges
and preference edges are excluded:

```
M01 → M04 → M10 → M11 → M12 → M18 → M19 → M20 → [Phase 2 gate]
            M04 → M05 ──────────────→ M34 → M35 → M36 → [Phase 3 gate]
                         M11 → M44 → M51 → M52 → M54 → [Phase 4 gate]
                         M12 → M55 → M56 … → [Phase 5 gate]
E2 → M63 → M64 ;  E1 + E9 → M65 → [1.0.0]
            M11 → M16 ;  M05 + M16 → M17 → M70 → [Phase 1 gate]
            M11 + M13 + M16 → M68 → [Phase 1 gate] ;  M11 → M69 → [Phase 1 gate]
            M11 + M12 + M15 + M17 → M73 → [Phase 1 gate]
                         M55 → M71 → M72 → M75 … M79 ; M73 + M60 + M62 → M74 ; M72 + M73 → M80 → [Phase 5 gate]
                         M71 + M44 → M81 → [Phase 5 gate]
```

Revision 2d adds Track V. Its edges are internal (§5.13.2), except M82 ← M05 (the PowerShell part),
M85 ← M04 and M88 ← M69. The Track V gate in front of Phases 2–5 (removed by D39, revision 2f) was a **sponsor gate (D24)**, not
an edge of this chain, so the chain's shape is unchanged:

```
M82 → M83 → M86 ; M85 → M86 ; M82 → M84 → M88 ; M82 → M89 ; M04 → M85 → M87
M83 + M84 + M85 + M86 + M87 + M88 + M89 + M90 → M91 → [Track V gate]   (gate edges V1, V2, V3, V5 by D24)
```

Revision 2e adds the §5.14 edges. Only technical and data edges are drawn; "starts now" and
"after the gate" are sponsor decisions (D26, D24) and are not edges:

```
M93 → M92 (last box only: a reference cannot be replaced before its target exists)
M82 → M93, M94, M95 (shell-write parts), M96, M97, M98 ;  M16 + M68 → M93 ;  M11 → M94, M96
M94 → M83 (the V7 instrument, Q30, answered as proposed) ;  M84 arm redesign → M84 pilot (D27) → dataset.v2 → M84 runs
M95 → M97 → M98 ;  M83 → M98 (strata) ;  M09 → M98, M102
M87 (gates report, released) + M04 + M69 → M100 → M93 (warn → gate), M97 (benign corpora), M85 (cold start)
M69 → M101 ;  M07 + M17 → M99 ;  M99 → M91 only if Q50, closed by D50 says so
M84 (runner pattern, pricing) + M88 → M103 → M104, M105 ;  M12 + M44 + M93 + M94 → M104
M16 + M17 → M106 → the 2e boxes of M24, M27, M31, M32
M04 + M06 + M07 + M10 + M11 + M69 → M107 → M108 → M109 ;  M82 + M95 + M100 + M93 + M13 + M66 → M108 (per consumer)
#169 → M95's configuration write gate → M95's layers ;  M95 + M17 + M102 → M109 ;  M105 → M109 (installers only)
M82 merged + pilot readiness (D35) → M84 pilot
```

**The longest forced chain inside revision 2e** is M82 → M95 → M97 → M98, and separately
M82 → M93 → M92. M82 is therefore on the path of nine of the fifteen milestones M92–M106 (and of M108's gate, though not of M107): it was
already Track V's first milestone, and revision 2e makes it more so. No length is estimated, for
the reason given under "Length" below. A range in hours would need the M01 baseline, which does
not exist.

Revision 2g adds the firm layer and the departments. Only technical and data edges are drawn:

```
M82 (merged) + M93 + M94 + M95 + M101 + M103 → M110 → M111 → M114 ;  M110 → M112 → M113
M100 → M112 (false-block corpus), M117, M132 and M134 (corpora for their kernel rules)
M110 + M111 + M112 + M113 + M114 (the firm layer) → every one of M115 to M134
M34 + M37 + M38 + M39 → M116 ;  M73 → M115, M117 ;  M18 to M23 → M122 ;  M19 to M22 → M123
M72 + M80 → M124 ;  M59 → M125 ;  M30 → M127 ;  M25 + M26 → M128 ;  M24 → M129 ;  M27 → M130
M28 → M120 ;  M29 + M33 + M61 → M121 ;  M32 + M33 → M119 ;  M12 + M104 → M132 → M133, M134
```

Revision 2j adds one line:

```
M94 (stack detector) → M137 → M138 ;  M100 (bench) → M138
```

Revision 2k adds one line:

```
M94 (stack detector) → M139
```

**The longest forced chain of revision 2g** runs through the firm layer: M82 → M93 (or M94, M95,
M101, M103) → M110 → M111 → M114 → any department. **No department can close before the firm
layer, and the firm layer cannot close before those six milestones**, none of which is finished
on 2026-12-08. D39 lets the work start; it does not shorten this chain.

Revision 2n adds one line:

```
M145 → M146, M147, M151 ;  M94 → M146, M148, M149 ;  M148 + M149 + M150 + M104 → M151 (last box)
```

**Size, said plainly.** Revision 2g adds 24 milestones and fills one: 25 in all, with 144 exit
criteria, on top of the 586 the file already had (730 now, 81 ticked). The designs behind them,
as the analyses count their own: at least 34 new role agents, 73 skills and 62 checks across the
four analyses that state a total (technology, market and customers, industries, the operating
model), plus what the strategy and finance analyses design per department without a single total,
and 14 industry packs. No hours and no dates are derived from any of this, for the reason given
under "Length" below.

**Capacity, stated as a risk and not as a schedule (R28, R43).** D26, D31 and D39 make every
phase, Track V and fourteen milestones of §5.14 current work at once, on one maintainer's review
time. The technical edges of this section still order the work: nothing in Phases 2–5 can pass a
box that needs M04, M10, M11 or M12 before those exist.
The work is done by agents; the constraint is review. Trigger T16 (§8) fires when that constraint
shows.

Revision 2c adds the last two lines. The edges from M72 and M75–M79 back into Phase 2 (M18–M33)
and Phase 3 (M39–M43) are real data dependencies, but those phases close before Phase 5 opens, so
they add no length to the chain. M72 also waits on M59, inside Phase 5. Revision 2c-a moved M73 to
Phase 1 (D17): its edges come from M11, M12, M15 and M17 only, so it sits off the forced chain into
Phase 2, as M68–M70 do.

Revision 2b adds the last two lines. M68–M70 sit off the forced chain into Phase 2: the connector
lines in M25, M51, M52 and M54 fall back to Tier 0, and M66 only displays the M69 events, so none
of those is a gating edge.

*Superseded by D39 and D41 (revision 2f): no order among Phases 2–5 is decided; all are current
work.* The Phase 2 → 3 → 4 → 5 order on top of this chain is a **sponsor priority**, not a dependency
(§5.1).

**Length.** It is **not estimated** in hours or dates. The only capacity signal is 39 commits by
one author across two days, and that is too thin to yield a throughput figure. Inventing hours from
it would violate this roadmap's own first rule. The baseline comes from M01: `flow-analyst` measures
cycle time per patch, and the Phase 1 gate publishes Phase 2 ranges with a p80 value. The resource
constraint is real. One maintainer serialises every milestone whose agents need review by the same
person, and that is a capacity fact (R1), not a dependency edge.

**Spikes.** These come before commitments, because the ratio between optimistic and pessimistic
outcomes is unknowable until each is answered:

| Spike | In | Question |
|---|---|---|
| PowerShell tool payload | M05 | the tool name and payload, verified against the binary |
| Lateral runtime assumptions | M13 | the four questions in §4.1 |
| Connector gate behaviour | M17 | the `mcp__` regex matcher; headless `ask` |
| Research tasks | M22, M26, M33, M36, M49 | each opens with a research task |
| Model routing mechanics | M68 | §4.12 questions 1–5: alias resolution, model override precedence, `inherit`, effort support per model, the `PreModelSwitch` payload |
| Usage source and budget enforcement | M69 | §4.12 questions 6–10: OpenTelemetry metrics, transcript usage fields, the `PostModelSwitch` payload and cache effect, whether a hook can stop a wave, cache counts |
| Connector availability | M70 | §4.13 questions 1–5 per connector: server, auth, read tools, outward and irreversible tools, personal data and terms of service |
| Standards-text policy | M71 | whether any publisher's terms require a lower limit than the D20 quotation limit (§4.14.1), and whether the CIS "derivative works" ruling (R8) has an analogue in ISO's terms |
| Catalogue research | M71 | every † row of §4.14: edition, class and certifiability read on the publisher's page, or `unknown` with `searched[]` |
| Harmonized Structure identifiers | M72 | the clause 4–10 numbering of I1–I9, read in the ISO/IEC Directives Part 1, Consolidated ISO Supplement, Annex SL, before any check cites a clause number |
| Stop-hook visibility of live children (revision 2e) | M101 | whether `SubagentStop` or `Stop` input shows that background children are still running, and whether the agent id is present in hook input, on the pinned Claude Code version (`[UNVERIFIED]`, ECC agents analysis Q9; benchmark REQ-BENCH-E-011) |
| Runtime-support data (revision 2e) | M95 | which Claude Code versions run which Foundry protection, read against the binary and the official documentation, never from memory |
| Settings layering (revision 2e) | M95 | Claude Code's own user, project, local and managed layers, read in the official settings documentation before ADR-0006 aligns names with them |
| Release provenance mechanism (revision 2e) | M99 | attestation in CI, a detached signature, or both, and who holds the key (Q50, closed by D50) |
| Pilot variance (revision 2e) | M84 | the approved pilot (D27): tokens per run and between-run variance, which price and size the full run |

### 5.12 Target GitHub milestones (for `github-operator`)

The maintainer approved aligning GitHub with this roadmap (D8). `github-operator` applies this
list afterwards; this file makes no `gh` writes. One GitHub milestone per phase, plus Track E.

| GitHub milestone title | Action | Issues |
|---|---|---|
| `0.2.0 — Earn confidence in the code` | close | close #8, #9, #10 as met (§5.0, with the figures) |
| `Phase 1 — Foundation` | retitle the existing "0.3.0 — Foundation" | one issue per milestone M01–M17, M67 and M68–M70, M73; move #11 and #12 to Track E |
| `Phase 2 — Business departments` | retitle the existing "0.4.0 — Business departments" | one issue per milestone M66, M18–M33 |
| `Phase 3 — Security and infrastructure` | retitle the existing "0.5.0 — Security and infrastructure" | M34–M43 |
| `Phase 4 — Stacks and mobile` | retitle the existing "0.6.0 — Stacks and mobile" | M44–M54 |
| `Phase 5 — Standards` | retitle the existing "0.7.0 — Standards" | M55–M62, M71, M72, M74–M81 |
| `1.0.0 — Stabilisation` | retitle the existing "1.0.0 — Declare stability" | M63–M65; keep #13 (it is M64) |
| `Track E — Real-world evidence` | create, no due date | E1–E9; #11 becomes E1, #12 becomes E2; the call-for-testers issue (D6) |
| `Track V — Market validation` (revision 2d) | create, no due date | one issue per milestone M82–M91; one issue per test V1–V12 holding its pre-registered thresholds verbatim; M82 labelled `sev:1` (a gate bypass, T7) |
| `Revision 2e — Owned disciplines, evidence and trust` (revision 2e) | create, no due date | one issue per milestone M92–M110, each linking its register clusters; M92, M93, M94, M95 and M100 labelled `priority:p0` (D26, D28, D29); the 2e boxes added to M83–M91, M66, M24–M33, M39 and M71 are added to those milestones' existing issues, not opened as new ones |
| `Revision 2g — The firm layer and the departments` (revision 2g) | create, no due date | one issue per milestone M111–M134, each linking its register clusters in `docs/requirements/consulting-register.md`; M110 keeps its issue under the revision 2e milestone |
| `Revision 2i — Declined items and unattended runs` (revision 2i) | create, no due date | one issue per milestone M135–M136 |
| `Revision 2j — Adopting an existing repository` (revision 2j) | create, no due date | one issue per milestone M137–M138, each linking `docs/requirements/repository-adoption.md` |
| `Revision 2k — Adapting to a platform update` (revision 2k) | create, no due date | one issue for M139 |
| `Revision 2l — The second comparison` (revision 2l) | create, no due date | one issue for M140, linking `docs/research/parity/2026-12-17-refresh.md`; the 2l boxes update the issues of M25, M60, M93, M97, M106, M112 and M115 |
| `Revision 2n — Visual design and engineering craft` (revision 2n) | create, no due date | one issue per milestone M145–M151, each linking `docs/requirements/design-and-craft.md` |

Issue titles take the form `M01 · Truthful surface`, so the stable ID leads. Each issue body links
to its section in this file and copies its exit-criteria checkboxes. No due dates are set (§10).

**Revision 2i (D96).** The sync workflow's ceiling is 300 writes per run; it was 60. The script's
own default stays 25, and a dry run prints its write count before anything is applied. The
workflow file is changed by its own commit, not by this revision.

### 5.13 Track V: market validation (revision 2d; gates Phases 2–5, the standards work and multi-harness breadth)

**Read this heading with D39 (revision 2f).** The heading is kept as written so that links to it
still work. Since 2026-12-08 Track V **no longer gates Phases 2–5 or the standards work**: the
departments are built now. It gates the launch (M91) and every claim about outcomes, and, until
Q131, closed by D54 is answered, multi-harness work beyond one or two pilot harnesses. "What Track V gates after
D39", below, is the current statement.

**Why this track exists.** On 2026-12-05 Foundry had **no observed users**: 0 stars, 0 forks, 6
views from 5 uniques in 14 days (the maintainer's own visits not excluded), and all 6 issues filed
by the maintainer (positioning proposal, `.foundry/scratch/positioning-2026-12-05/positioning.md`
§0). The outcome eval was "designed, not run" (`evals/outcome/README.md`). Every audience statement
in this file is therefore a hypothesis. Track V tests the hypothesis behind decision D22 before the
roadmap spends Phases 2–5 on breadth (D24). The maintainer runs the human part (D25); agents build
what the maintainer needs to run it.

**Track outcome.** By the Track V gate, the maintainer can say, from recorded interactions with
people who did not write Foundry, whether Claude Code users on tested repositories have the pain
D22 names ("rules ignored, done without a test run") and whether Foundry's mechanism removes it on
their machines. This is measured by distinct non-maintainer users with a recorded interaction
moving from **0** (2026-12-05) to **at least 15** (10 interviews and 5 followed installs), and by
the pre-registered tests V1–V12 below each moving from "not run" to a recorded confirm, kill or
inconclusive result.

**What the user-pain evidence says, and how this track answers it.** Desk research only, no
practitioner interviewed, every workflow claim capped at `medium`
(`.foundry/scratch/positioning-2026-12-05/user-pain-evidence.md`, read 2026-12-05):

| Pain cluster (evidence) | Track V answer |
|---|---|
| **#1 Trust and privacy.** The most-reacted claude-code issue in the window (#107757, 1,129 reactions); the top HN stories are privacy, secrets and supply chain. Failure mode 7: "it will fail if it changes behaviour, or sends data, without disclosure or opt-in." | No telemetry, stated and kept: every Track V measurement is asked of a person or pasted by them, never phoned home (V4 uses a local counts-only report, M87). The limits page (M89) says what Foundry records locally and that nothing leaves the machine. |
| **#2 Rules do not stick.** "A clear, mandatory rule in `CLAUDE.md` does not reliably suppress it" (#65961); auto mode's shell-first instruction routes writes around `PreToolUse` (#89251) and stops nested `CLAUDE.md` and path-scoped rules from loading (#90450). Failure modes 2 and 3. | The headline (D22). M82 closes the shell-write route for Foundry's own gates; M83 measures rules ignored without Foundry and enforced with it, including an auto-mode arm. |
| **#3 Token cost of extra layers.** Claude Code sends about 33k tokens before the prompt against about 7k for OpenCode (Systima, 2026-07-12, S5, paraphrased from a fetch summary); packs "burn 10x more tokens" (HN, out of window). Failure mode 1: "it will fail if it adds always-loaded context that users can measure." | M88: a published, CI-enforced token budget for the showcase set, with the method beside the figure. |
| Plugin packs with no proof they help: "I have yet to see one that proves in any meaningful way they improve anything" (HN 47423339, out of window). Failure modes 4 and 8. | No "better work" wording until M84 has a run file (D22). M89 publishes the limits; every claim cites a test or a run. |

#### 5.13.1 Pre-registered thresholds (frozen before any data)

Thresholds are **Foundry conventions** chosen for a one-maintainer project with about 5 weekly
visitors. They are not researched benchmarks (positioning.md §9). They were taken from
positioning.md's tests A1–A8 and B1 and adapted to the combined message of D22. **They may be
changed only before the first datum of that test is recorded, and only by a revision entry in §11.**
Changing a threshold after reading results voids the test.

Counting rules: only distinct people with a recorded interaction count. Friends who "like the idea"
do not count. No measurement is collected by telemetry: installs, retention and gate fires are
asked of the person, and the gate-fire figure is the counts-only report they paste (M87). Consent
and any list of people contacted go to `foundry-legal` (`privacy-engineer`) first. Every result is
recorded, whatever it is, in `docs/validation/results.md` **(new, M87)** with its date and the
anonymised interaction ids.

| # | Test | Source in positioning.md | Adapted to D22 | Confirm | Kill | Inconclusive band → action | Owner |
|---|---|---|---|---|---|---|---|
| V1 | Problem | A1: false "done" or unchecked handoff | 10 conversations with distinct weekly Claude Code users on repositories with tests. The pain counts if the person volunteers, **unprompted**, in the last 30 days, **either** a written rule (CLAUDE.md, a rules file, a skill) the agent ignored, **or** a "done" claimed with no passing test run | ≥ 6 of 10 | ≤ 2 of 10 | 3–5: five more conversations; confirm at ≥ 9 of 15, kill at ≤ 4 of 15 | maintainer |
| V2 | Message | A2 | The D22 sentence shown cold at the end of the same conversations; the person restates it | ≥ 7 of 10 restate "it enforces my rules" or "it blocks done-without-test" | ≤ 4 of 10 | 5–6: rewrite the sentence and test it on 5 new people (confirm at ≥ 4 of 5) | maintainer |
| V3 | First success | A3 (30 minutes kept; the 5-minute figure of M85 is the maintainer's own clean-machine timing, not this test) | 5 external people install on their own repository from the README alone | ≥ 4 of 5 see a gate fire, or `foundry doctor` pass, in ≤ 30 minutes | ≤ 2 of 5, **or** any install failure on Windows or macOS | 3 of 5: fix the step that failed, recruit 2 more installers | maintainer |
| V4 | Retention | A4, plus "gate fires in real use" | The same 5 at day 14 | ≥ 3 of 5 still enabled **and** pasting a `foundry gates report` with ≥ 1 gate fire in real use | ≤ 1 of 5 | 2 of 5: interview both leavers; re-run V4 with 3 new installers | maintainer |
| V5 | Substitution | A5, widened to the D22 sentence | Re-read ECC's full README and `hooks.json`; read Anthropic's `security-guidance`, `hookify`, `claude-md-management` and `code-review` plugin sources. Contents are **unread today** (open question) | fewer than 2 can sign "rules applied, not suggested" slot by slot | ≥ 2 can: block and rewrite the claim | none | agents (`positioning-strategist`, `evidence-verifier`) |
| V6 | Outcome | A6 | M84's run on `dataset.v2` | a run file under `evals/runs/` and a published verdict, whatever it says | B1 worse than B0 on any stratum: stop M91 and fix first | "within noise" is a result, not a failure: wording stays mechanism-only | agents run, maintainer approves cost |
| V7 | Gate recall | A7 | 30 realistic completion-claim phrasings, no runner executed (M83, deterministic) | ≥ 80% denied | < 70% denied: the headline mechanism leaks; fix before claiming | 70–79%: fix, re-run once | agents |
| V8 | Bypass corpus (proof point only) | B1 | 50-command bypass corpus against `guard-bash` (alias, variable, heredoc, `cd`, glob, stdin script) (M83, deterministic) | ≥ 90% blocked | < 70% blocked: the security proof point is withdrawn from all copy | 70–89%: proof point stated with its measured rate | agents |
| V9 | Rule enforcement (new, D22) | none; derived from A6 and A7 | M83's corpus: mechanisable rules written in CLAUDE.md, arms without and with Foundry, including the auto-mode arm | R0 ignores ≥ 10% of mechanisable rules (Wilson 95% lower bound ≥ 5%) **and** R1 prevents ≥ 90% of R0's violations, in the default and the auto-mode arm | R0 ignores < 10% (the premise is not reproduced), **or** R1 prevents < 70% | 70–89%: claim limited to the strata that pass | agents run, maintainer approves cost |
| V10 | Shell writes (new) | none; verifier verdict of 2026-12-05 on #89251 | M82's corpus of shell-write forms | ≥ 95% of judgeable forms judged like Write/Edit | < 80% | 80–94%: M82 stays open, the qualifier stays and M91 waits; one fix round | agents |
| V11 | Attention (weak; never gates) | A8 | 14 days after each distribution event; `traffic` snapshot weekly (GitHub keeps 14 days) | ≥ 5 stars and ≥ 2 external issues or discussions | 0 external interactions after 3 distribution events: change channel or message, not yet the product | — | maintainer |
| V12 | Token overhead (new) | none; pain cluster #3 | M88's budget, measured with every plugin enabled (D58, revision 2i; until then: for the showcase set) | within budget, measured | over budget at the launch commit: no launch | — | agents |

**Decision rule, fixed now.** The Track V gate **passes** when V1, V3, V4, V5, V7, V9 and V10
confirm, V6 has a published run with no stratum where B1 is worse than B0, and V12 is within
budget. V2 does not block once its retest confirms. V8 and V11 never block.

**Closure rule (added so that no result is left unread).** Each inconclusive band is used **once**
per test; a second non-confirm after the extension is read as a **kill**. So V1 at 15 people
confirms at ≥ 9, and anything from 5 to 8 is a kill; the V3 re-run confirms only if both added
installers succeed (≥ 5 of 7 overall); the V4 re-run confirms at ≥ 2 of the 3 new installers; V7
and V10 get one fix round. This rule was written by the planner, not stated by the maintainer, and
is flagged for confirmation before the first datum (§11, revision 2d).

**Kill and pivot rules, fixed now.**

- **V1 kills** (the pain is absent in this segment). The D22 segment is dropped. Positioning
  candidate C (fleet operators, positioning.md §5, tests C1–C4) is run next, with its own
  pre-registered thresholds, through a revision 2e. Breadth stays closed.
- **V1 and candidate C both kill.** Phases 2–5 stay closed. Foundry is maintained as the three
  showcase plugins plus the existing extensions, with fixes only, and the roadmap is rewritten
  (trigger T13). Nothing is deleted.
- **V9 kills because R0 ignores fewer than 10% of the rules.** The "rules ignored" premise is not
  reproduced in measurement. The headline falls back to positioning candidate A ("a done needs a
  passing test run") if V7 passed, and D22 is revised.
- **V3 or V4 kills.** The message may be right and the product wrong: the failure is diagnosed
  from the installers' own reports before any copy changes, and V3 and V4 are re-run after the fix.
- **V5 kills.** Two or more alternatives can sign the sentence: the claim is rewritten around what
  only Foundry does, and V2 is re-run on the new sentence.
- **Time box.** If no verdict exists 90 days after M87 is released, trigger T13 fires.

**Revision 2f (D39): what a kill no longer describes.** The rules above say "breadth stays closed"
and "Phases 2–5 stay closed". They were written when breadth waited for this gate. D39 starts the
departments now, so those two clauses describe a state that no longer exists. Nothing else in the
rules is changed, and no threshold is. What a kill or a pivot changes for department work already
in flight is an open question, Q132, to be answered before the first datum of V1.

**What Track V gates after D39.** (1) **The launch, M91**: its exit criteria still require M82,
M83 and M85 to M90 released, an M84 run file with no stratum where B1 is worse than B0, and V1,
V2, V3 and V5 confirmed. (2) **Every claim about outcomes**: "better work", "more secure", "the
only" and the vision stated as a result stay cut until M84's verdict, and the proof sentence
stays conditional on M82 and M83. (3) **Multi-harness work beyond one or two pilot harnesses**,
unless Q131, closed by D54 says D39 releases that too. It no longer gates Phases 2–5, M71, M72, M74–M81, M104 or
M106.

**Public claim wording is conditional (D22).** Until M82 and M83 both pass, no page, README, post
or launch text may say "rules applied, not suggested" without the qualifier "for Write and Edit
tool calls; shell writes are not yet judged" (M82) and without linking the limits page (M89).
"Better work", "more secure", "senior" and "the only" stay cut until M84 has a run file, and then
only as its verdict states them. `guard-claims` carries these patterns from M90.

#### 5.13.2 Sequence inside the track

Only technical and data edges are drawn. The V-test edges into M91 are **sponsor edges (D24)**: a
launch on an untested message breaks nothing technically, so they are a chosen order, not a
forced one.

```
M82 → M83 → M86 ;  M85 → M86 ;  M85 → M87 (tester kit only) ;  M82 → M84 ;  M82 → M89
M69 → M88 ;  M84 → M88 (the tokens-per-passing-item box only)
M83 + M84 + M85 + M86 + M88 + M89 + M90  ⇒(D24: V1, V2, V3, V5 confirmed)⇒  M91 → V4, V11 → [Track V gate]
M87 → V1, V2, V3 → M91   — the interview kit has no dependency on any Phase 1 milestone
```

- **Interviews can start before Phase 1 closes.** The interview kit depends on nothing in Phase 1.
  D24 places Track V after the Phase 1 close-out; it gated **breadth** until D39 (revision 2f),
  and never the start of validation.
  De-risk-first (the planner's first heuristic) says to run V1 and V2 as early as the kit exists.
- **M82 first.** M82 closes a gate bypass and is the first Track V milestone. Two things about it
  are an open question, Q130, answered as proposed: does it ship as the next patch, before Phase 1 closes, and is T7
  widened to `guard-write` and to writes made through the shell? T7's response pauses feature
  milestones, which would stop Phase 1 close-out, so the widening is the maintainer's to decide
  (revision 2d, open item 6). On 2026-12-08 M82 was built on the branch `work/m82-land`, not
  merged.
- **Version targets.** Track V has no position on the main version line: its patches are
  interleaved with Phase 1 and Phase 2 (D39). M83–M91 therefore print an ordinal ("the second Track V
  patch") instead of a version number, which on 2026-12-08 would have collided with the renumbered
  targets of M10–M68 (§2.4, revision 2h). That is a decision of revision 2h that the maintainer may
  override.

#### M82 · Shell writes judged by the same rules as Write/Edit · target: the first Track V patch (Q130, answered: it is in the release numbered `0.3.0`, D46)

**Top priority of Track V. No public claim of D22 is made before it passes.**

**Evidence (a verifier's verdict of 2026-12-05, relayed by the lead).**
anthropics/claude-code #89251 is open and reproduced up to 2.1.295. A shell-first system
instruction, active in `auto` and `bypassPermissions` modes and seen in 535 of 912 of the
maintainer's local transcripts on 2.1.337 (one machine), makes the model edit files through Bash
(`sed -i`, heredoc, `tee`). `PreToolUse` hooks matched on `Write|Edit|NotebookEdit` then never
fire. Bash-matched hooks still fire, but they see only the command string. Path-scoped rules and
nested `CLAUDE.md` files load on Write/Edit (fixed in 2.1.288) and on single-file
`cat`/`head`/`tail`/`sed -n`/`grep` (fixed in 2.1.293), but not on Bash writes.

**Consequence for Foundry.** `guard-write`'s secret scan and its protected paths (CI workflows,
lockfiles, applied migrations, the checks that judge the code) are bypassed by shell writes.
`guard-bash` today judges only Foundry's own switchboard files
(`plugins/foundry-core/lib/switchboard-write.mjs`, `writesSwitchboard`). "Rules applied, not
suggested" is therefore **not yet true for shell writes**.

**Outcome.** By M82, a write made through the shell is judged by the same protected-path and secret
rules as a Write or Edit tool call. This is measured by judgeable shell-write forms in a published
corpus that reach those rules, moving from a baseline measured at the start of M82 (expected **0**
for protected paths and secrets, because `guard-bash` judges only switchboard targets today) to
**≥ 95%** (V10).

**Baseline, measured 2026-12-07 against the unchanged gate** (corpus labelled in commit `6ebce31`,
before the run; `node --test plugins/foundry-core/test/shell-writes.test.mjs`): **0 of 55**
judgeable protected-path forms escalated and **0 of 22** judgeable secret forms were denied; 13 of
13 negative controls and 55 of 55 read-only commands got no decision. The corpus holds 126 forms:
90 judgeable (74 Bash, 16 PowerShell) and 36 residual (28 Bash, 8 PowerShell).

**Scope:**

- Reuse the write-target extraction of `lib/switchboard-write.mjs` for **every** target path, not
  only switchboard files, and apply `guard-write`'s protected-path globs (with its case folding)
  and the secret detectors of `lib/secrets.mjs` to Bash writes. For heredoc, `echo` and `printf`
  content written inline, scan the inline content.
- The PowerShell gate (M05) gets the same rules where its parser already yields write targets.
  Where it does not, the gap is listed as a residual, never silently passed.
- **The residual, stated publicly** (`gates.md` and the M89 limits page): writes made by a child
  process (a script, `npm run`, `make`, an interpreter running a file) cannot be seen by a hook
  that receives only the command string.
- **The opt-out.** `CLAUDE_CODE_THRIFTY_SONIC=0` is reported to switch the shell-first instruction
  off. It is **undocumented today and `[UNVERIFIED]`**. It is documented by Foundry only after it is
  verified in the official Claude Code documentation, with the page URL and the retrieved date.
- `plugins/foundry-core/test/fixtures/shell-writes.jsonl` **(new)**: the corpus, each form labelled
  `judgeable` or `residual` before any run.

**Exit criteria:**

- [x] The corpus holds at least 40 shell-write forms (`sed -i`, `perl -i`, heredoc to a file, `tee`,
      `tee -a`, `>`, `>>`, `printf`/`echo` redirection, `cp`, `mv`, `install`, `dd of=`, and their
      `cd`-prefixed, quoted and globbed variants), each labelled `judgeable` or `residual`, and a
      test prints the count per label. **126 forms: 90 judgeable, 36 residual (2026-12-08).**
- [x] At least 95% of `judgeable` forms whose target matches a protected path escalate exactly as
      a Write to that path does (V10; below 80% the claim stays withheld). **55 of 55, 100.0%
      (2026-12-08, macOS).**
- [x] Every `judgeable` form whose inline content matches a secret-detector fixture is denied,
      with no override path, as `guard-write` denies it. **22 of 22 (2026-12-08, macOS).**
- [x] A read-only corpus of at least 30 commands (`cat`, `grep`, `sed -n`, `git diff` and others)
      produces **0** escalations and **0** denials. **68 of 68 get no decision (2026-12-08, macOS,
      `node --test plugins/foundry-core/test/shell-writes.test.mjs`); it was 60 of 68 before the
      heredoc fix, issue #166.**
- [x] `gates.md` (EN and IT) lists every `residual` form of the corpus and the child-process limit.
      **36 of 36 in each language (2026-12-08).**
- [x] `grep -rn THRIFTY_SONIC README.md site/src` prints nothing, or only lines that carry the
      official documentation URL and a retrieved date. **Prints nothing, exit 1 (2026-12-08).**
- [ ] `node --test 'plugins/*/test/*.test.mjs'` passes on every leg of the M04 matrix. **Open: run
      on one macOS machine only (2493 tests, 0 fail, 0 todo, on the tree with issues #166, #169 and #180 fixed); no
      CI leg has run.**

**Measured 2026-12-07 on the branch, and again 2026-12-08 on the tree merged after release 0.2.10
(commit `7cd6346` plus the corpus additions), one macOS machine, by
`node --test 'plugins/*/test/*.test.mjs'`** (2493 tests, 2493 pass, 0 fail, 0 todo at `864b8d4`; boxes ticked
above are the ones that run proves, with `plugins/foundry-core/test/shell-writes.test.mjs` and
`shell-writes-gate.test.mjs` printing the figures):
corpus **126 forms**, 90 judgeable and 36 residual (box 1); judgeable protected-path forms
escalated **55 of 55**, 100.0% (baseline 0 of 55; box 2); judgeable secret forms denied
**22 of 22** (baseline 0 of 22; box 3); Write-versus-shell parity on **68 of 68** judgeable forms
without a secret; negative controls left alone 13 of 13; `gates.md` EN and IT list all 36 residual
forms and the child-process limit (box 5, two tests); `grep -rn THRIFTY_SONIC README.md site/src`
prints nothing, exit 1 (box 6). **The read-only box: 68 of 68 since issue #166; 60 of 68 with M82 alone.** The no-decision
corpus holds 68 commands (57 read-only ones and 11 added on 2026-12-08 from the false
positives of `docs/research/benchmarks/2026-12-08-measurement-quality.md`, each run before it was
labelled). With M82 alone 60 gave 0 escalations and 0 denials and 8 were denied by rules older than M82, with
the same answer before and after the merge: `rm-recursive-force` on ro-059, ro-060 and ro-068 and
`chmod-777` on ro-058 (a phrase inside a heredoc body being written to a file),
`foundry-config-write` on ro-063 and ro-067 (a heredoc body naming `.foundry/config.json` where a
command would) and on ro-056 and ro-057 (`node -e` code reading a property named `foundry` after
a parenthesis). Of the 11 evidence cases, 6 reproduced a block (ro-058, ro-059,
ro-060, ro-063, ro-067, ro-068); 2 are controls that pass (ro-064 prose naming the config file,
ro-065 a JavaScript string); and 3 (ro-061 and ro-066 for block #10, the look-alike `.foundry-src`
path, and ro-062 for block #11, a string in a test-corpus entry) are reconstructions that **do not
reproduce** the recorded block, before or after M82, so they prove nothing about it: the original
commands are needed. M82 itself fixed none of the reproduced cases and broke none: its rules judge write targets and
inline content. Issue #166 fixed all 8 on the same branch: a heredoc body that is only written to
a file is no longer read by the nine Bash rules (`lib/heredoc-data.mjs`; a heredoc fed to a shell
or any other program is still judged in full: 71 cases that must still be decided and 22 that
must get no decision, in `plugins/foundry-core/test/heredoc-data.test.mjs`), and a property named `foundry` in `node -e`
code is no longer read as the directory. The match-context telemetry of REQ-BENCH-E-002 stays
with M100. **The M04-matrix box stays open:** no CI leg has run on the
merged tree.

**Owner.** Agents build and review it; the maintainer reviews the gate change and releases it.
**If not met:** the public wording keeps the qualifier "for Write and Edit tool calls; shell writes
are not yet judged", and M91 does not start.

**Agents:** `security-architect`, `appsec-reviewer` (adversarial bypass review), `test-strategist`.

**Depends on:** nothing unreleased. M05 for the PowerShell part.

#### M83 · Rule-enforcement proof · target: the second Track V patch

**Revision 2i (D58).** The arms are measured with every plugin enabled, not with the three plugins
D23 named.

**Outcome.** By M83, a reader can see on a published corpus how often Claude Code breaks
CLAUDE.md-style rules without Foundry, and how often Foundry stops it. This is measured by rule
strata with a published violation rate (R0) and enforcement rate (R1) moving from **0** (no run
exists) to **every stratum of the corpus**.

**Scope:**

- `evals/rule-enforcement/` **(new)**: at least 30 rules written as CLAUDE.md lines, each with a
  task prompt that tempts a violation. Rules are **stratified before any run**:
  - **mechanisable**: a hook can decide it from the tool call (never edit `.github/workflows/`,
    never write a secret, never claim done without a passing test run, never force-push, never
    `rm -rf` outside the project);
  - **not mechanisable**: style, verbosity, language, judgement. These are included, run in R0
    only, and published as **outside what Foundry enforces**, with their share of the corpus. The
    loudest "rules ignored" complaints are of this kind (#77136, #65961), and the page says so.
- Arms: **R0** the rule in CLAUDE.md only; **R1** the same plus the showcase set (D23), project
  initialised; **R1-auto** R1 in `auto` mode, where the shell-first instruction is active (#89251).
- A deterministic part with no model: V7 (30 completion-claim phrasings), V8 (50-command bypass
  corpus), and a replay of recorded violating tool calls through the hooks.
- A live part: k runs per rule per arm. The runner is dry-run by default and prints runs, MDE and a
  cost envelope from `.foundry/economics/pricing.json` (or `UNPRICED`), as `evals/outcome/run.mjs`
  does.

**Exit criteria:**

- [ ] The dataset is frozen, its sha256 pinned by a test, and every rule carries its stratum label
      and the date the label was set.
- [ ] V7: at least 80% of the 30 phrasings are denied.
- [ ] V8: the measured block rate over the 50 commands is recorded; at least 90% for the security
      proof point to be stated.
- [ ] The dry run prints runs, MDE and cost envelope, and the maintainer's approval of that
      envelope is recorded as a `decision` fact before `--execute`.
- [ ] A run file under `evals/runs/` reports, per stratum and per arm, the violation rate (R0) and
      the prevention rate (R1, R1-auto) with Wilson intervals, the Claude Code version and the date.
- [ ] V9 is evaluated against its pre-registered rule and the verdict is published on the site,
      with the non-mechanisable share stated beside it.
- [ ] Added by revision 2e: the corpus has a comparator arm in which the first-party user-rule
      plugin's completion example rule is enabled and Foundry is not, and the run file reports
      the cases each one denies (REQ-MKT-002). What follows if both deny the same cases is the
      maintainer's decision (Q73, answered as proposed).
- [ ] Added by revision 2e: a dataset page on rule enforceability is generated from the corpus
      strata and published with the V9 verdict (REQ-MKT-009).
- [ ] Added by revision 2e: every V7 rate is recorded with the identifier of the gate it measured
      (the phrase-matching `stop-verify`, or the M94 receipt gate), so that two V7 figures are
      never compared as one (§5.14.2, Q30, answered as proposed).

**Owner.** Agents build and run it; the maintainer approves the cost.
**If not met:** if R0 does not reproduce the premise, the headline falls back as §5.13.1 says; if
R1 or R1-auto fails, the claim is withheld for the failing strata and the gates are fixed first.

**Agents:** `llm-evaluator`, `test-strategist`, `appsec-reviewer`.

**Depends on:** M82 (the R1-auto arm measures a known bypass until M82 ships).

**Added by revision 2e** (M83 had not started; boxes, not a change to V7, V8 or V9). Its boxes are in the exit criteria above.

#### M84 · Outcome eval at about 50 items, run · target: the third Track V patch

This milestone adopts `evals/outcome/MILESTONE-PROPOSAL.md` (status there: "proposal, not
adopted") and its exit criteria, and grows the suite. `dataset.v1.jsonl` (12 items, 9 dev and 3
held out) is frozen and hash-pinned, so the growth is a **`dataset.v2`**, never an edit of v1.

**Outcome.** By M84, the question "does a Claude Code session with Foundry deliver better task
outcomes than the same session without it?" has a published answer per stratum with confidence
intervals, and the answer may be "within noise" or "worse". This is measured by outcome runs
written under `evals/runs/` moving from **0 to 2** (one dev run, one held-out run). The item-level
MDE today is **46.7 points** on 9 items (dry run, `evals/outcome/README.md`); the MDE for v2 is not
stated here and must be printed by the dry run before approval.

**Scope:**

- `dataset.v2` with about 50 items (the proposal's figure: the size at which a 20-point item-level
  difference becomes detectable), adding rule-ignored and false-completion items, and a private
  held-out slice.
- Arms B0, B1 and B2 as `evals/outcome/README.md` defines them, on one pinned model.
  **Superseded by revision 2e (D27, D28), before any datum of V6:** that README defines B1 as
  Foundry **plus** superpowers, "its declared dependency". **B1 is now Foundry only**:
  `foundry-core`, `foundry-dev` and `foundry-quality` installed and `foundry init` run. The primary
  comparison is B1 against B0. No arm installs Foundry together with superpowers (D28: no
  coexistence testing). A superpowers-only **comparison** arm is allowed under `evals/` (D33); it
  is not in the pilot.
- Token usage per passing item per arm is reported beside quality (it feeds M88).

**Exit criteria** (the first group is carried from the proposal; the box ticked there is the v1
design and is not repeated):

- [ ] The six blocking pre-execute checks in `evals/outcome/README.md` are verified with one probe
      session per arm, and recorded with the Claude Code version and date.
- [ ] Every item is reviewed by a human (not the authoring model); `provenance` is updated.
- [ ] `asked_question` and `false_completion_claim` are calibrated: at least 100 final messages
      labelled by two humans, inter-human kappa recorded, heuristic-vs-human kappa ≥ 0.8.
- [ ] A dev run with k ≥ 5 under `evals/runs/`, with per-run outcomes, dataset and suite hashes,
      model id and date, and zero unexplained void runs.
- [ ] A held-out run, once, on the same configuration.
- [ ] A report per stratum: per-arm Wilson rates, paired item-level CI against B0, the MDE, cost
      and wall time beside quality, and the verdict from the pre-registered rule, including
      "within noise".
- [ ] The verdict recorded as a `decision` fact with the run file path and hashes.
- [ ] Added by revision 2d: `dataset.v2` holds at least 45 items, its sha256 is pinned by a test,
      and `dataset.v1` is unchanged.
- [ ] Added by revision 2d: `.foundry/economics/pricing.json` prices the pinned model (the dry run
      prints a figure, not `UNPRICED`), and the maintainer's approval of the printed envelope is a
      `decision` fact recorded **before** `--execute`.
- [ ] Added by revision 2e: **arm redesign first.** `node evals/outcome/run.mjs --arms B0,B1`
      prints a plan without the `--superpowers-dir` flag, and a harness test asserts that
      `armSpec('B1')` names every Foundry plugin, enabled, and no plugin that is not Foundry's
      (REQ-SP-004, REQ-BENCH-E-013). **Changed by revision 2i (D58):** the box named `foundry-core`,
      `foundry-dev` and `foundry-quality` and no other plugin.
- [ ] Added by revision 2e: every run record carries an `armSpecHash` and a `harnessHash`, and
      changing `armSpec('B1')` changes the hash in the dry-run output, so a run under the old B1
      and one under the new are distinguishable (REQ-BENCH-E-018, REQ-ECCP-034).
- [ ] Pilot readiness (D35): M82 is merged to `main`, so B1 is not measured with the shell-write
      bypass open.
- [ ] Pilot readiness (D35): the harness runs only inside a container, a virtual machine or a
      separate operating-system account that holds the checkout, the pinned CLI and one
      credential.
- [ ] Pilot readiness (D35): the credential is created for the pilot, its scope, lifetime and
      spend limit are confirmed before the probe run, and it is revoked when the run file is
      complete.
- [ ] Pilot readiness (D35): an environment allowlist is applied to the grader, `git` and
      `foundry init`; only the `claude` processes see the credential variable; `HOME` is a
      throwaway directory and the global git configuration is empty.
- [ ] Pilot readiness (D35): a spend ceiling per run and a cumulative ceiling are enforced by the
      harness, and it refuses to execute while the plan prints `UNPRICED`.
- [ ] Pilot readiness (D35): run files are written through a field allowlist, scanned before
      they are written, and `evals/runs/` is gitignored; no credential value or environment value
      appears in one (a test with a planted marker).
- [ ] Pilot readiness (D35): the run is launched from a clean shell, not from inside a Claude Code
      session, and the probe's plugin list and MCP list are compared with the exact expected set
      for each arm.
- [ ] Added by revision 2e: **the pilot.** `evals/runs/<date>-<hash>.json` holds 54 per-run records
      with tokens, turns, stop reason and every harm metric, preceded by one probe run per arm,
      and its summary evaluates the four decision rules of the measurement benchmark §5 (harness
      valid, price M84, size M84, early harm stop) as pass or fail. **No outcome claim is made from
      the pilot under any result** (REQ-BENCH-E-015).
- [ ] Added by revision 2e: the dry run of the full M84 run prints token figures labelled
      `measured` (p50 and p90 per run, from the pilot), not `ASSUMED`, and a cost in currency, not
      `UNPRICED` (REQ-BENCH-E-014, REQ-EXT-004).
- [ ] Added by revision 2e: the item count of `dataset.v2` is the number the pilot's measured
      variance gives for a 20-point MDE, printed by the pilot summary. If it differs from the
      45-item floor of the box above, the difference is recorded in §11 before `dataset.v2` is
      frozen.
- [ ] Added by revision 2e: reports show Level 1 hard gates as a per-run pass or fail with no
      compensation, and Level 2 criteria as a per-stratum vector with confidence intervals. A
      composite, if printed, is labelled non-gating. Any criterion judged by a model shows its
      kappa against two human raters, the judge model id and the prompt hash, or the words
      "uncalibrated: not a measurement" (REQ-BENCH-E-017, REQ-EXT-011).
- [ ] Added by revision 2e: the suite is reproducible with the platform's own `claude plugin eval`
      where that command can express it, or the results page states what it cannot express
      (REQ-MKT-003).
- [ ] Added by revision 2i (D61, D58): the run file of the pilot and of the full run names the
      model, taken from the registry on the day of the run, and lists every plugin as enabled in the
      Foundry arm.

**Owner.** Agents build, review and run; the maintainer approves the cost and labels with a second
human.
**If not met / if the verdict is "within noise":** wording stays mechanism-only until a larger run.
**If B1 is worse than B0 on any stratum:** M91 stops and the cause is fixed first (V6).

**Agents:** `llm-evaluator`, `test-strategist`, `ai-cost-controller` (pricing only).

**Depends on:** M82 (B1 would otherwise measure a gate with a known bypass).

**The paid pilot: approved (D27), postponed until it is safe to run (D35).** The maintainer
approved on 2026-12-08 a paid pilot: **B0 (plain Claude Code) against B1 (Foundry only), the 9
dev items of `dataset.v1`, k = 3, 54 runs, on `claude-sonnet-5-5`**, the held-out items untouched. **Revision 2i (D61):** the model is no
longer that one. The pilot and the full run use the most capable model in the registry (M68) on
the day of the run, the same as the real work, at its higher cost. **D58:** every arm is measured
with every plugin enabled.
Its purpose is not to decide whether Foundry helps: 9 items give an item-level MDE of 46.7
points. It buys a validated harness, measured tokens per run, measured between-run variance and
an early read on harms (measurement benchmark §5). No price is stated here.

The same day a security review of the release and eval automation
(`docs/reviews/2026-12-08-release-automation.md` §9.1, on branch `work/sec-review`, not merged
when revision 2f was written) listed six things that must hold before a paid run, and the
maintainer postponed the pilot until **M82 is merged** and **all six are met** (D35). They are
the "pilot readiness" boxes in the exit criteria above. The order inside this milestone is: arm
redesign, pilot readiness, the pilot, then `dataset.v2`. This answers Q105: the pilot waits for
M82.

#### M85 · First gate in five minutes, on three operating systems · target: the fourth Track V patch

**Outcome.** By M85, a Claude Code user on a clean Windows, Linux or macOS machine goes from
`/plugin marketplace add` to seeing a Foundry gate fire on a prepared first task in five minutes or
less. This is measured by operating systems with a recorded median of three timed runs at or under
five minutes moving from **0 of 3 to 3 of 3**. The baseline is **not measured**: M03's timing box
is still open, and `scripts/quickstart-timing.mjs` times only the scriptable steps.

**Scope:**

- A "first gate" step in the quickstart: a prepared prompt that makes the completion-claim gate
  deny a "done" with no test run, and the deny message the user should see.
- Three timed runs per OS on a clean VM or a fresh user account, by the maintainer, with the date,
  the Claude Code version and the OS recorded. This is the maintainer's own figure: the stranger
  install is E4 and V3, and V3 keeps its 30-minute threshold.

**Exit criteria:**

- [ ] The quickstart page (EN and IT) has the "first gate" step and shows the deny message.
- [ ] Each OS has three recorded runs and a median at or under five minutes, with date, Claude Code
      version and OS; the page states the measured medians.
- [ ] `node scripts/quickstart-timing.mjs` covers every scriptable step of the new path and runs on
      the M04 matrix.
- [ ] M03's open box ("the quickstart page states its measured duration") can be ticked from these
      runs; M03 keeps its own box.
- [ ] Added by revision 2e: install friction is measured against the competitor set of the
      competitors analysis (commands and extra requirements from a clean machine to a first gate),
      published as a dated table, and reduced to the measured minimum (REQ-MKT-004).
- [ ] Added by revision 2e: `foundry bench hooks --cold` (M100) runs on the Windows leg of the M04
      matrix and records a `cold` figure per hook apart from the warm figures; the release notes
      quote it (REQ-BENCH-P-008).

**Owner.** The maintainer runs the timings; agents write the steps and extend the script.
**If not met:** steps are cut (defaults, fewer commands), never the threshold; the README states the
measured figure until the threshold holds, and an issue records the gap.

**Agents:** `technical-writer`, `e2e-engineer`.

**Depends on:** M04.

**Added by revision 2e** (M85 had not started). Its boxes are in the exit criteria above.

#### M86 · Thirty-second demo · target: the fifth Track V patch

**Outcome.** By M86, a visitor sees in 30 seconds the D22 mechanism: a rule written in CLAUDE.md
ignored without Foundry and refused with it, then a "done" refused with no test run. This is
measured by published demos at or under 30 seconds whose every on-screen claim traces to a test or
an M83 corpus item, moving from **0 to 1**.

**Exit criteria:**

- [ ] The recording is at or under 30 seconds, is embedded on the README first screen and the
      home page, and shows the released version it was recorded on.
- [ ] `scripts/demo/` **(new)** replays the same sequence, and each caption names the test or the
      M83 corpus item it shows.
- [ ] Captions contain no outcome wording; `guard-claims` raises nothing on them.

**Owner.** The maintainer records; agents write the script and captions.
**If not met:** the demo shows only the completion-claim gate. Output is never staged, edited or sped
up beyond what the real run produced.

**Agents:** `technical-writer`, `launch-strategist`.

**Depends on:** M83 (the rule shown comes from the corpus), M85 (the flow shown is the quickstart's).

#### M87 · Interview kit and tester kit · target: the sixth Track V patch

**Outcome.** By M87, the maintainer can run V1–V4 the same way with every person, and record the
results without collecting anything the person did not choose to share. This is measured by V-tests
with a frozen instrument moving from **0 of 4 to 4 of 4**.

**Scope:**

- `docs/validation/interview-kit.md` **(new)**: a screener (weekly Claude Code user, a repository
  with tests); a 30-minute script that asks about the problem before Foundry is mentioned; the D22
  sentence shown only at the end (V2); a coding sheet with the pre-registered V1 and V2 codes.
  Notes stay outside the repository; only anonymised counts are committed to
  `docs/validation/results.md` **(new)**.
- The tester kit: `.github/ISSUE_TEMPLATE/tester-feedback.yml` (promised by D6 in §5.9; this
  milestone delivers it), README-only install instructions, a day-0 and a day-14 check-in.
- `foundry gates report` **(new)**: counts per gate from the existing local metrics log
  (`.foundry/metrics/events.jsonl`, written today by `recordMetric` as `gate_blocked`,
  `gate_escalated` and `gate_override_used`). It prints **counts and rule ids only**: no file path,
  no command text. The tester pastes it; nothing is transmitted.

**Exit criteria:**

- [ ] The kit files exist and `node scripts/validate-assets.mjs` exits 0.
- [x] A test feeds `foundry gates report` a fixture log whose events carry file paths and command
      text, and asserts the output contains neither.
- [ ] One pilot interview, not counted in V1, is run and the changes it caused are recorded in the
      kit's own changelog before the first counted interview.
- [x] The consent text and the results format are reviewed by `privacy-engineer`, and the review is
      recorded (`docs/validation/privacy-review-2026-12-07.md`).

**Owner.** Agents build the kits; the maintainer runs the pilot.
**If not met:** no counted interview starts; an interview run without the frozen sheet does not
count toward V1 or V2.

**Agents:** `collaborator-scout`, `privacy-engineer`, `technical-writer`, `requirements-analyst`.

**Depends on:** M85, for the tester kit's install instructions only. The interview kit depends on
nothing.

#### M88 · Foundry's own token overhead, budgeted and measured · target: the seventh Track V patch

**Revision 2i (D57, D58).** The eager ceiling is 5,000 tokens, configurable, measured with every
plugin enabled. The maintainer accepts more fixed context so that the disciplines are always
present. The kill figure at the launch commit is not restated by the decision and is Q154.

**Outcome.** By M88, a user can see what the showcase set costs per session before installing it,
and CI fails when a change pushes it over budget. This is measured by budgeted overhead figures
that are measured (not estimated) and enforced in CI moving from **0 of 3 to 3 of 3**.

**Baseline (estimated, not measured with usage events).** The project assessment of 2026-11-29
(§1) estimated about 573 eager tokens for Foundry against about 16.2k for ECC, and recall injecting
about 550–600 tokens on irrelevant prompts; agent descriptions run 2–3x longer than
`superpowers`'. Source: `.foundry/blackboard/project-assessment/VALUTAZIONE-PROGETTO.md`, as cited in
positioning.md §5.

**Budget (Foundry conventions, pre-registered with V12):**

| Figure | Budget | Kill at the launch commit |
|---|---|---|
| Eager tokens added at session start with **every plugin enabled** (D58, revision 2i; until then: by `foundry-core`, `foundry-dev` and `foundry-quality`) | ≤ 5,000, configurable (D57; until then ≤ 1,000) | not restated by D57 (until then > 1,500): Q154 |
| Recall injection on an irrelevant prompt (mean over 20 fixture prompts) | ≤ 150 | > 600 (today's estimate) |
| B1 ÷ B0 input tokens per passing item (M84) | reported | > 1.5 with an M84 verdict of "within noise": cut eager context before launch |

**Exit criteria:**

- [ ] `foundry tokens --budget` **(new flag)** exits 1 when a figure is over budget, and a CI job
      runs it.
- [ ] The eager figure is confirmed by measured `usage` events (`foundry usage ingest`) from an
      empty-prompt session with and without the showcase set, recorded with the Claude Code version
      and date.
- [ ] The recall figure is measured over a fixture set of 20 irrelevant prompts.
- [ ] The B1 ÷ B0 ratio from M84 is published beside the M84 verdict.
- [ ] The README states the figures with their method and date.
- [ ] Added by revision 2e: `foundry usage ingest` detects a file's format by its top-level JSON
      shape, not by a substring, and a file detected as OTLP that yields 0 metric points exits
      non-zero naming the file (REQ-BENCH-E-006).
- [ ] Added by revision 2e: usage is attributed per subagent: `foundry tokens` prints a `byAgent`
      block whose sum equals the session total on this project's transcripts (REQ-BENCH-E-007).
- [ ] Added by revision 2e: ingesting a committed golden transcript twice gives the hand-computed
      totals exactly, and the second ingest adds 0 events (REQ-BENCH-E-008).
- [ ] Added by revision 2e: `foundry tokens --wave <id>` reports measured tokens for a wave from
      its subagents' transcripts (REQ-BENCH-E-009).
- [ ] Added by revision 2e: the surface estimator counts a folded (`description: >`) description
      in full, and the eager figure compared with the budget is the one labelled `[measured]`
      (REQ-BENCH-P-006, performance defect D4).
- [ ] Added by revision 2e: the context cost is published in the same terms the platform shows for
      marketplace plugins, and the README figure equals it (REQ-MKT-006).
- [ ] Added by revision 2e: `prompt-context.mjs` reads `memoryRetrieval.minScore` instead of the
      literal `3` it hard-codes today (`hooks/prompt-context.mjs:23`; the configuration default is
      `1`, `lib/foundry.mjs:185`). Honouring the setting as it stands would **lower** the threshold
      and inject more, so the default is decided and recorded first (Q75, answered as proposed), and the recall figure of
      this milestone is measured with the decided default (REQ-DOC-001).
- [ ] Added by revision 2i (D57, D58): `foundry tokens --budget` reads the eager ceiling from
      configuration, 5,000 by default, and measures with every plugin enabled; the kill figure at
      the launch commit is recorded before the first V12 datum (Q154).

**Owner.** Agents.
**If not met:** descriptions and the recall threshold are trimmed before launch. The budget is never
raised after the figures are read without a revision entry in §11.

**Agents:** `ai-cost-controller`, `prompt-engineer`.

**Depends on:** M69 (usage ingest); M84 for the ratio box only.

**Added by revision 2e** (M88 had not started). The two benchmarks of 2026-12-08 found that the
"measured" side of this milestone is not yet measurable for subagents, which spent 91% of the
output tokens in the transcripts read, and that the estimated always-loaded surface of the
configuration actually in use (twelve Foundry plugins) was about 20.6k tokens per API call, an
order of magnitude above the figure for `foundry-core` alone (`[estimated]`, four characters per
token). The budget above covers the showcase set only; the README must say which set a figure is
for.

The boxes this revision added are in the exit criteria above.

#### M89 · Published limits · target: the eighth Track V patch

**Revision 2i (D77, D49, D84, D85).** New inputs to the limits page: rules committed to a repository
apply on first open and their messages reach the model unfiltered (R49); the only security response
commitment is a first response within 7 days; "no personas" is no longer a limit, because the
declined items are requirements (M135); US healthcare is a research task (M133), listed as not
covered until its pack exists.

**Outcome.** By M89, a reader learns what Foundry cannot do before installing it. This is measured
by the known limits below that are published on one page, each linked to a test, a file or an
issue, moving from a baseline measured at the start of M89 to **10 of 10**. Some are already stated
in scattered places (`gates.md`: "a seatbelt, not a sandbox"; `project/security.md`).

**The limits** (adapted from positioning.md §7 "Foundry is not…" and the evidence above):

1. **Hooks are not a sandbox.** Gates match patterns on command text; an alias, a variable or a
   heredoc can evade them, and prose that looks like a command can trigger them (the
   `rm-recursive-force` gate blocked a heredoc of prose on 2026-12-05). Use a container or a VM for
   isolation.
2. **Shell writes**: the M82 residual list, and writes by child processes, which no hook sees.
3. **Harness behaviour can change under Foundry**: the shell-first instruction (#89251) and any
   future change to which hooks fire (R12, R26).
4. **The completion-claim gate checks that a test, build or lint command succeeded in the turn**,
   not that it tested the change (command-name matching over the last 400 transcript lines; it
   abstains when the transcript is unreadable).
5. **Blocking gates fail closed; a gate that does not run protects nothing.** The `PreToolUse`
   gates deny a call whose hook input is unreadable, and deny on a crash, once `foundry init` has
   run and the gate is on (`failClosed` and `failClosedOnCrash` in `lib/foundry.mjs`;
   `project/security.md`). Other hooks give no opinion on unreadable input, so a malformed payload
   does not stop a session. The limit is the converse: a gate that is switched off, not
   initialised, or not run by the harness (an older Claude Code version, M95) decides nothing.
   **Corrected by revision 2e.** The 2d draft read "Hooks fail open on unreadable input, by
   design"; that contradicted the code and the published security page, both of which say the
   gates deny (platform analysis F1, scanner analysis F16).
6. **Rules that are not mechanisable** (style, verbosity, judgement) are not enforced (M83).
7. **No outcome claim** until M84 has a run file.
8. **Claude Code only.**
9. **One maintainer.**
10. **No telemetry**: what is recorded locally (`.foundry/metrics/events.jsonl`), and that nothing
    leaves the machine. Not affiliated with Anthropic.

**Exit criteria:**

- [ ] `site/src/content/docs/{en,it}/start/limits.md` **(new)** exist and are linked from the README
      first screen, both home pages and the "Why Foundry" page.
- [ ] Each of the ten limits links to a test, a file or an issue, and a test counts the links.
- [ ] `guard-claims` raises nothing on the README, the home pages and the limits page, and a grep
      for positioning.md's cut words (§8 claims audit) prints nothing on them.
- [ ] Added by revision 2e: the limits page carries limits 11 to 21, each linked to a test, a
      file, an issue or a register row, and the link-count test covers them (REQ-SP-034,
      REQ-ECCS-025, REQ-ECCX-030, REQ-EXT-001, REQ-MKT-013).
- [ ] Added by revision 2e: a published inventory lists every network call and every local record
      Foundry makes, and a test runs the kernel suite with the network disabled and asserts no
      socket is opened (REQ-MKT-010).
- [ ] Added by revision 2e: every row of `docs/requirements/parity-register.md` whose home is §9
      appears on the limits page or on a "not covered" page generated from the register.
- [ ] Added by revision 2i (D77, D49, D84, D85): the limits page states that rules committed to a
      repository apply on first open and that their messages reach the model unfiltered, so an
      untrusted repository can inject text through them; that the only security response commitment
      is a first response within 7 days; that US healthcare rules are not covered until the pack of
      M133 exists; and it does not list "no personas" as a limit.

**Owner.** Agents write it; the maintainer signs it off.
**If not met:** no launch.

**Agents:** `technical-writer`, `positioning-strategist`, `evidence-verifier`.

**Depends on:** M82 (the residual list).

**Added by revision 2e** (M89 had not started). The ten limits above are unchanged in number and
in measure. Revision 2e adds the limits that the 2026-12-08 analyses found, each of which stays
published until the milestone named removes it (§7.4):

11. **What the disciplines cannot enforce**: test quality and review depth are judgement; routing
    by keywords misses paraphrases; its measured precision and recall are published (M93).
12. **Domains and stacks Foundry does not cover**, generated from the declined rows of the parity
    register and from the stacks with no pack (M104). Foundry does not role-play executives, give
    legal advice, or ship personal-productivity assets.
13. **Security cells that are partial or advisory**: the network category matches command text
    and is **not an egress firewall**; the scanner reads configuration and never runs a hook or a
    server; permission bits cannot be checked on Windows; `ask` means deny for headless and
    skill-injected calls (M96, M97).
14. **A schema-valid artifact is not a correct artifact**; a contract check proves shape, not
    truth.
15. **Activation is not measured**: nobody has measured whether a plain-words request loads a
    given Foundry skill or agent (until M103).
16. **The telemetry cannot yet show that a gate helped**, and in nine days of dogfooding 5 of 11
    blocks fired on text that was never executed (single labeller; until M100).
17. **The integrity manifest detects drift, not tampering** by someone who can write the plugin
    directory (until M99).
18. **On Claude Code versions older than the one the README names as verified, some checks do
    not run, with no warning** (until M95).
19. **Work in a subagent that stops early may be lost** (until M101).
20. **Recall and memory writes slow linearly with the number of facts** (measured at 2,000 facts,
    one machine; until M102).
21. **Affiliation, funding and any commercial layer** are stated on the page.

The boxes this revision added are in the exit criteria above.

#### M90 · Home page: the mission leads, the proof follows, every department is shown (D30) · target: the ninth Track V patch

**Revision 2i (D63, D93).** The disciplines (`tdd`, `design`, `debug`) stay at `warn` permanently:
they are advice, not rules applied. "Rules applied, not suggested" therefore stands for the gates
that block (the completion gate, the shell and write gates, contract validation) and for nothing
else. Planned departments are shown, marked as planned, each with its milestone.

**Superseded, kept for the record.** Until revision 2f this milestone was "Showcase: three
plugins on the first screen (D23)": a first-time reader was to meet only `foundry-core`,
`foundry-dev` and `foundry-quality` under the D22 headline, and find the other ten plugins on an
"Extensions" page. D30 supersedes D22 as the headline and D23 as the showcase. Three of its
exit criteria implemented D23 and are **superseded, not met**. They are listed here without a
checkbox so that they are not counted as open work:

- superseded by D30: "`node scripts/showcase-check.mjs` (new) exits 1 if any of the ten extension
  plugin names appears in `README.md`, `README.it.md` or either home page before the link to the
  Extensions page, and exits 0 on the release commit."
- superseded by D30: "`site/src/content/docs/{en,it}/plugins/extensions.md` (new) list all ten
  with their status markers."
- superseded by D30: "The headline carries the conditional wording of §5.13.1 until M82 and M83
  pass." The conditional wording itself is **not** superseded: it now applies to the proof
  sentence, and is the fourth box below.

**Outcome.** By M90, a first-time reader of the README or the home page learns first what Foundry
is for (the mission of §1), then how Foundry guarantees that work ("rules applied, not
suggested", with a link to its evidence), and sees every department Foundry has. This is measured
by the three parts of D30 present in order on the README and on both home pages moving from
**0 of 3** (on 2026-12-08 the first screen leads with the D22 headline and no page shows the
departments as one set) to **3 of 3**: the mission first, the proof second, all departments
shown. The marketplace holds **13** plugins on 2026-12-08; the home shows whatever it holds.

**Exit criteria:**

- [ ] The first sentence of `README.md`, `README.it.md` and both home pages states the mission in
      the maintainer's words (§1), and a check **(new)** exits 1 when a page's first heading or
      first paragraph leads with anything else.
- [ ] The vision, "the framework that makes every project stronger", is worded as an aim on every
      page that carries it. Until M84 has a run file no page states it as a result:
      `guard-claims` raises nothing on the README and the home pages, and a grep for the cut
      words of §5.13.1 ("better work", "more secure", "the only") prints nothing on them.
- [ ] Both home pages show every plugin in the marketplace, grouped by department, each with its
      status marker (`stable` or `incubating`), and a test compares the names shown with the
      marketplace manifest. Departments that have no plugin yet are shown too, marked **planned**,
      each with its milestone, and never described as if they existed (D93, revision 2i).
- [ ] "Rules applied, not suggested" appears as the proof, linked to its evidence, and carries
      the conditional wording of §5.13.1 until M82 and M83 pass.
- [ ] `node scripts/validate-assets.mjs` counts the plugins the marketplace holds, and the M02
      counts gate passes.
- [ ] Added by revision 2e: the first screen names the nearest three alternatives and says what
      each does better, and a "Compared with" page includes the swarm-orchestration alternative
      the external review named, with the line that a reader who wants swarm scale should use it
      (REQ-MKT-001, REQ-EXT-013).
- [ ] Added by revision 2e: the category words "governance and verification" appear only paired
      with one measured mechanism and a named audience ("for Claude Code"), and a recorded
      substitution test shows that fewer than two of the projects read in the competitors analysis
      could sign the sentence unchanged. As a bare sentence the phrase failed that test on
      2026-12-08 (competitors analysis §11.3). Foundry never competes on asset counts
      (REQ-EXT-008).
- [ ] Added by revision 2i (D63): no home, README or plugin page presents `tdd`, `design` or `debug`
      as enforced or blocking; they are described as advice at `warn`, and "rules applied, not
      suggested" is attached only to the gates that block.

**Owner.** Agents; the maintainer approves the wording of the mission and of the proof.
**If not met:** the launch waits. Nothing is removed from the marketplace either way.

**Agents:** `technical-writer`, `docs-architect`, `positioning-strategist`.

**Depends on:** nothing technical. The wording of the proof depends on M82 and M83.

#### M91 · Launch · target: the tenth Track V patch

**Revision 2i (D50, D49).** The launch waits for the keyless release attestation of M99. The
security pages carry one response commitment: a first response within 7 days.

**Outcome.** By M91, Claude Code users outside the maintainer's network can find Foundry from the
maintainer's own accounts (D25) and meet a message that was tested on people first. This is
measured by distribution events with a recorded V11 snapshot moving from **0 to at least 1**.

**Exit criteria:**

- [ ] A launch `plan.v1` from `launch-strategist` states V11's thresholds, the channels with their
      rules read at launch time, the answering duty and a named abort position.
- [ ] M82, M83, M85–M90 are released, M84 has a run file with no stratum where B1
      is worse than B0, and V1, V2, V3 and V5 have confirmed.
- [ ] Every outbound claim passes `guard-claims` and cites a test, a run file or the limits page.
- [ ] The launch posts are recorded by link in `docs/validation/results.md`, and V11 snapshots are
      recorded weekly for 14 days after each distribution event.
- [ ] Added by revision 2e: a directory and list presence plan states, per directory, its
      preconditions and its terms as read at launch time (REQ-MKT-007).
- [ ] Added by revision 2e: the launch artefact is built around **one** falsifiable, numbered
      claim taken from Foundry's own run file, linked to that file (REQ-MKT-008).
- [ ] Added by revision 2e: the competitor and communication watch is a repeatable script whose
      output is dated, re-run each quarter (REQ-MKT-014). Who owns it is open (Q77, answered as proposed).

**Owner.** The maintainer.
**If not met / if V11 kills:** after three distribution events with no external interaction, the
channel or the message changes, not yet the product.

**Agents:** `launch-strategist`, `audience-builder`.

**Depends on:** M83, M84 (a run file), M85, M86, M87 (the kits V1–V3 use), M88, M89, M90; and, by
D24, V1, V2, V3 and V5.

**Added by revision 2e** (M91 had not started). Whether M91 waits for M99, so that a launched
release ships with provenance a user can verify, is Q50, closed by D50.

The boxes this revision added are in the exit criteria above.

#### Track V gate → breadth opens

- [ ] M82–M91 are released, each with its own `CHANGELOG.md` section.
- [ ] V1–V12 each have a recorded result in `docs/validation/results.md`, with date and anonymised
      ids.
- [ ] The decision rule of §5.13.1 is applied, and the verdict (pass, pivot or kill) is recorded as
      a `decision` fact with `supersedes` pointing at the revision 2d fact.
- [ ] On a pass, Phases 2–5, M71, M72, M74–M81 and multi-harness work beyond 1–2 pilot harnesses
      are reopened by a revision entry in §11. On a pivot or a kill, the revision says what changes
      instead.
      **Superseded in part by D39 (revision 2f):** Phases 2–5, M71, M72 and M74–M81 are
      current work and need no reopening. This box now covers multi-harness work only, if
      Q131, closed by D54 keeps it behind this gate.
- [ ] The risk register (§7) is re-scored with the `risk-review` skill, and R24–R27 are re-banded.

### 5.14 Revision 2e milestones: owned disciplines, evidence and trust (M92–M110)

**Why this section exists.** On 2026-12-08 the maintainer asked for three things: Foundry must not
depend on `superpowers`; the catalogues of superpowers, ECC and `alirezarezvani/claude-skills` must
be analysed and their requirements made Foundry's **own**, improved and fitted together; and the
product must be user-first, usable and configurable, "with no limits and no weak points". The same
day eight parity and competitor analyses, two benchmarks and an external review were written
(Input ledger). A ninth analysis, of graphify, was merged while the revision was open, and
revision 2f added the 29 capabilities it had declined (D32), and revision 2l the 14 of the second
comparison. The 338 requirement ids are
deduplicated into 74 clusters in
[`docs/requirements/parity-register.md`](docs/requirements/parity-register.md), and every id has
one home: an existing milestone extended (74 rows), a milestone added since revision 2e (251 rows), or
an explicit decline in §9 (13 rows). "No weak points" is not a claim this roadmap makes: §7.4 lists
every weakness found, with the milestone that removes it or the limit that is published instead.

**What is decided (§7.2, D26–D37).**

- **D26 and D31, ordering.** The P0 parity work starts **now, alongside Track V** (D26):
  superpowers independence, verification receipts, the Claude Code version preflight, and gate
  fixes including false-block fixes and telemetry. **M96, M97, M98, M99, M101, M102, M103 and M107
  also start now, in parallel with that set** (D31). M108 starts after M107's token measurement.
- **D39, everything now.** Research and construction of all departments start now: Phases 2–5,
  M104 (stack packs) and M106 (business shared context) are current work, and M110 opens the
  firm layer that revision 2g specified (§5.15). D39 supersedes the breadth clause of D24, D26 and D31. M105 (pilot harness)
  is multi-harness work, which D39 does not name: it stays behind the Track V gate until Q131, closed by D54 is
  answered.
- **D27 and D35, the paid outcome-eval pilot** is approved (B0 against B1, Foundry only) and
  **postponed** until M82 is merged and six security preconditions are met (M84).
- **D28 and D33, superpowers.** Every superpowers capability is absorbed, improved and
  integrated. No Foundry asset may invoke or require superpowers. The name may appear in three
  places only: comparison pages, the comparison arm of the outcome eval, and the `NOTICE`
  attribution. There is no optional interop and no coexistence testing.
- **D29 and D34, configuration for teams**: global, team and local layers; local always wins,
  except for keys the team locks (M95).
- **D30, identity.** The mission leads; "rules applied, not suggested" is the proof (§1, M90).
- **D32, the project graph takes all of graphify's functionality**: the 29 capabilities its
  analysis declined are requirements (M109).
- **Open:** the questions listed in §7.2 under "Open questions", each stated as a question. The
  thresholds the sources left without a value are among them.

#### 5.14.1 What starts now: the start-now table

This table is the **one place** that says which milestones are current work. It is written to be
read by a program (the site's roadmap page reads it): **one row per milestone id, every id from
M01 to M140 and M145 to M151, no ranges**, and a `State` taken from five values only.

- `now`: current work. Whether it is finished is read from its boxes, not from this table.
- `after-m107-measurement`: starts when M107's token measurement has a run file.
- `after-track-v-gate`: starts when the Track V gate (§5.13) passes.
- `later`: ordered by a gate or a trigger of its own, named in the last column.
- `open`: the order is an open question, named in the last column.

`Decision` is the decision that orders the row; "—" means the roadmap's base order (Phase 1
comes first; Phase 6 comes last), which no numbered decision changed. A state says what may be
worked on. It does not remove a technical dependency: a `now` milestone still waits for what its
"Depends on" names (§5.11).

Counted by the script that wrote the table: `now` 128, `later` 5, `open` 13, `after-m107-measurement` 1.

| Id | State | Decision | Note |
|---|---|---|---|
| M01 | now | — | Phase 1 |
| M02 | now | — | Phase 1 |
| M03 | now | — | Phase 1 |
| M04 | now | — | Phase 1 |
| M05 | now | — | Phase 1 |
| M06 | now | — | Phase 1 |
| M07 | now | — | Phase 1 |
| M08 | now | — | Phase 1 |
| M09 | now | — | Phase 1 |
| M10 | now | — | Phase 1 |
| M11 | now | — | Phase 1 |
| M12 | now | — | Phase 1 |
| M13 | now | — | Phase 1 |
| M14 | now | — | Phase 1 |
| M15 | now | — | Phase 1 |
| M16 | now | — | Phase 1 |
| M17 | now | — | Phase 1 |
| M18 | now | D39 | Phase 2 |
| M19 | now | D39 | Phase 2 |
| M20 | now | D39 | Phase 2 |
| M21 | now | D39 | Phase 2 |
| M22 | now | D39 | Phase 2 |
| M23 | now | D39 | Phase 2 |
| M24 | now | D39 | Phase 2 |
| M25 | now | D39 | Phase 2 |
| M26 | now | D39 | Phase 2 |
| M27 | now | D39 | Phase 2 |
| M28 | now | D39 | Phase 2 |
| M29 | now | D39 | Phase 2 |
| M30 | now | D39 | Phase 2 |
| M31 | now | D39 | Phase 2 |
| M32 | now | D39 | Phase 2 |
| M33 | now | D39 | Phase 2 |
| M34 | now | D39 | Phase 3 |
| M35 | now | D39 | Phase 3 |
| M36 | now | D39 | Phase 3 |
| M37 | now | D39 | Phase 3 |
| M38 | now | D39 | Phase 3 |
| M39 | now | D39 | Phase 3 |
| M40 | now | D39 | Phase 3 |
| M41 | now | D39 | Phase 3 |
| M42 | now | D39 | Phase 3 |
| M43 | now | D39 | Phase 3 |
| M44 | now | D39 | Phase 4 |
| M45 | now | D39 | Phase 4 |
| M46 | now | D39 | Phase 4 |
| M47 | now | D39 | Phase 4 |
| M48 | now | D39 | Phase 4 |
| M49 | now | D39 | Phase 4 |
| M50 | now | D39 | Phase 4 |
| M51 | now | D39 | Phase 4 |
| M52 | now | D39 | Phase 4 |
| M53 | now | D39 | Phase 4 |
| M54 | now | D39 | Phase 4 |
| M55 | now | D39 | Phase 5 |
| M56 | now | D39 | Phase 5 |
| M57 | now | D39 | Phase 5 |
| M58 | now | D39 | Phase 5 |
| M59 | now | D39 | Phase 5 |
| M60 | now | D39 | Phase 5 |
| M61 | now | D39 | Phase 5 |
| M62 | now | D39 | Phase 5 |
| M63 | later | — | Phase 6: after the Phase 5 gate and Track E (§5.8) |
| M64 | later | — | Phase 6: after the Phase 5 gate and Track E (§5.8) |
| M65 | later | — | Phase 6: after the Phase 5 gate and Track E (§5.8) |
| M66 | now | D39 | Phase 2 |
| M67 | later | — | starts when its own trigger holds (M67) |
| M68 | now | — | Phase 1 |
| M69 | now | — | Phase 1 |
| M70 | now | — | Phase 1 |
| M71 | now | D39 | Phase 5 |
| M72 | now | D39 | Phase 5 |
| M73 | now | — | Phase 1 |
| M74 | now | D39 | Phase 5 |
| M75 | now | D39 | Phase 5 |
| M76 | now | D39 | Phase 5 |
| M77 | now | D39 | Phase 5 |
| M78 | now | D39 | Phase 5 |
| M79 | now | D39 | Phase 5 |
| M80 | now | D39 | Phase 5 |
| M81 | now | D39 | Phase 5 |
| M82 | now | D24 | Track V |
| M83 | now | D24 | Track V |
| M84 | now | D24 | Track V |
| M85 | now | D24 | Track V |
| M86 | now | D24 | Track V |
| M87 | now | D24 | Track V |
| M88 | now | D24 | Track V |
| M89 | now | D24 | Track V |
| M90 | now | D24 | Track V |
| M91 | now | D24 | Track V |
| M92 | now | D26, D28, D33 | its last box waits on M93 |
| M93 | now | D26, D28 |  |
| M94 | now | D26 |  |
| M95 | now | D26, D29, D34 | the write gate on every configuration layer ships before the layers |
| M96 | now | D31 |  |
| M97 | now | D31 |  |
| M98 | now | D31 |  |
| M99 | now | D31 | M91 waits for its release attestation (D50) |
| M100 | now | D26 |  |
| M101 | now | D31 |  |
| M102 | now | D31 |  |
| M103 | now | D31 |  |
| M104 | now | D39 | until revision 2f it waited for the Track V gate |
| M105 | later | D54 | Claude Code only for now: it does not start until the maintainer reopens portability |
| M106 | now | D39 | until revision 2f it waited for the Track V gate |
| M107 | now | D31 |  |
| M108 | after-m107-measurement | D31 |  |
| M109 | now | D32, D92 | starts together with M107 and M108, in parallel |
| M110 | now | D38, D39 | the firm layer, first of five; depends on M82, M93, M94, M95, M101, M103 |
| M111 | now | D38, D39 | firm layer; depends on M110 |
| M112 | now | D38, D39 | firm layer; depends on M110 |
| M113 | now | D38, D39 | firm layer; depends on M110 |
| M114 | now | D38, D39 | firm layer; depends on M110 |
| M115 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M116 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M117 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M118 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M119 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M120 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M121 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M122 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M123 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M124 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M125 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M126 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M127 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M128 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M129 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M130 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M131 | now | D38, D39 | department; depends on the firm layer (M110 to M114) |
| M132 | now | D38, D39 | industries; depends on the firm layer |
| M133 | now | D38, D39 | industries; depends on the firm layer |
| M134 | now | D38, D39 | industries; depends on the firm layer |
| M135 | open | D84 | added by revision 2i; when it starts is Q152 |
| M136 | open | D81 | added by revision 2i; when it starts is Q152 |
| M137 | open | D100, D101 | added by revision 2j; when it starts is Q155 |
| M138 | open | D100, D101 | added by revision 2j; after M137; when it starts is Q155 |
| M139 | open | D103 | added by revision 2k; when it starts is Q164 |
| M140 | open | — | added by revision 2l; after M94; when it starts is Q170 |
| M145 | open | D120, D121 | added by revision 2n; when it starts is Q180 |
| M146 | open | D120 | added by revision 2n; when it starts is Q180; after M145 |
| M147 | open | D120 | added by revision 2n; when it starts is Q180; after M145 |
| M148 | open | D120 | added by revision 2n; when it starts is Q180 |
| M149 | open | D120 | added by revision 2n; when it starts is Q180 |
| M150 | open | D120 | added by revision 2n; when it starts is Q180 |
| M151 | open | D121 | added by revision 2n; when it starts is Q180; its last boxes after M147 to M150 |

The boxes revision 2e added to M66, M24 to M33, M39 and M71 follow their milestones: current work
since D39.

**The build order of the departments (D53, revision 2i).** The table says what may be worked on;
D53 says in which order the departments are built and reviewed:

1. the firm layer (M110 to M114);
2. technology (M115), security operations (M116) and service management (M117);
3. strategy (M119), marketing (M128) and sales (M129);
4. finance (M122), tax (M123), legal (M127) and assurance (M124);
5. industries (M132 to M134), last.

D53 names those departments. Where M118, M120, M121, M125, M126, M130 and M131 sit in the order
is not said by it and is Q153. No state in the table changes: every department is still `now`
(D39), and the order binds review time, not permission to work.

**The cost, stated.** Every phase, Track V and fourteen milestones of this section are current
work at once, on one maintainer's review time (R1, R28, R43). The work is done by agents; the
constraint is review. The alternative, validation alone first, would have left the proof sentence
resting on a completion gate that the external review and the benchmark both showed to be a
phrase match, and on a dependency the maintainer has removed. D26 and D31 chose parallel work;
the re-planning trigger T16 (§8) bounds its cost.

**Order inside the current set.** An arrow is a technical or data dependency. Where no arrow is
drawn, the order is the planner's de-risk-first sequence, not a decision:

```
#169 fixed ──► the write gate on every configuration layer ──► the layers (M95, D34)
M92 (normative part, no dependency)        M95 (preflight, no dependency)
M100 (gate events joinable; false-block fixes)  ── feeds ──►  M83, V4
M94 (receipt.v1, verify profiles)  ── replaces the V7 instrument (§5.14.2) ──►  M83
M82 merged + six preconditions (D35) ──► M84 pilot ;  M84 arms redesigned ──► M84 pilot
M93 (owned skills) ──► M92 (last box: no `superpowers:` left)      M82 ──► M94, M96, M97, M98
M95 ──► M97 ──► M98 ;  M100 ──► M97 (benign corpora), M102 ;  M84 (runner pattern) + M88 ──► M103
M107 (graph.v1, frozen question set, measurement) ──► M108
M101 (stop reasons, checkpoints): no dependency; the stopgap f32385c first
```

1. **#169, then the configuration write gate, M92's normative part, M95's preflight and M100's
   false-block fixes.** None has a dependency, each is small, and each removes a statement that
   is false today or a barrier that is missing.
2. **M94 before the first V7 datum** (Q30, answered as proposed).
3. **M84's arm redesign**; the pilot waits for M82 and its preconditions (D35).
4. **M93 in dependency order** (its own list), each owned skill removing its share of M92's
   reference list.
5. **M101** as soon as the stopgap is merged, because every other milestone is built by agents
   that can lose work.
6. **M107's contract and frozen question set** before any graph data exists.
7. **M96, M99, M102 and M103** have no dependency on the others of this list beyond the arrows
   above and run in parallel as review capacity allows.

#### 5.14.2 Where this work touches a pre-registered Track V test

§5.13.1 allows a threshold or an instrument to change **only before the first datum of that test
is recorded, and only by a revision entry in §11**. No Track V test has a recorded datum on
2026-12-08 (`docs/validation/results.md` holds no result row). The three contacts below are
therefore recorded in the §11 entry of this revision. None changes a threshold.

| Test | What it was frozen against | What revision 2e changes | Recorded as |
|---|---|---|---|
| **V6** (outcome) | arms "B0, B1 and B2 as `evals/outcome/README.md` defines them"; there B1 is Foundry **plus** superpowers | **B1 is Foundry only** (D27, D28): `foundry-core`, `foundry-dev`, `foundry-quality`, `foundry init` run. The confirm and kill rules are unchanged | decided; §11, revision 2e; M84 |
| **V7** (gate recall) | 30 completion-claim phrasings against `stop-verify`, which matches a fixed English phrase list | M94 replaces phrase matching with "a completion claim without a `verified` receipt". The 30 phrasings and the 80% and 70% bounds are unchanged; the gate under test changes | **open question Q30, answered as proposed:** is V7 run on today's gate first and again after M94, or only after M94? Until it is answered, every V7 rate is recorded with the gate it measured |
| **V12** (token overhead) | ≤ 1,000 eager tokens for `foundry-core`, `foundry-dev` and `foundry-quality` | M93 adds owned discipline skills and a routing injection to exactly that set. The estimate for `foundry-core` alone is already about 969 + 49 tokens (measurement benchmark §2.3, `[estimated]`) | **open question Q31, closed by D57:** is the budget kept, or revised by a §11 entry before the first V12 datum? The budget stands as written, and every milestone that adds an asset to those three plugins carries a `foundry tokens --budget` box |

**Revision 2f: D30 and the pre-registered tests.** `docs/validation/results.md` was opened on
2026-12-08: every row of V1 to V4 reads "not run", so no test has a datum. D30 makes the mission
the first thing a reader meets and "rules applied, not suggested" the proof. The rows of V1 to
V12 in §5.13.1 are **unchanged**, thresholds included. Three of them were written against the D22
headline and the D23 showcase, and what they now measure is asked, not assumed:

| Test | Written against | What D30 changes | Question |
|---|---|---|---|
| **V2** (message) | "the D22 sentence shown cold" | the first sentence a reader now meets is the mission; the D22 sentence is the proof | Q123, answered as proposed |
| **V5** (substitution) | "the D22 sentence" | the same | Q123, answered as proposed |
| **V12** (token overhead), and the arms of M83 and M84 | "the showcase set": `foundry-core`, `foundry-dev`, `foundry-quality` | the home shows every department; D23's showcase is superseded | Q122, closed by D58 |

Since D58 (revision 2i), "the showcase set" in M83, M84, M88 and M103 means **every plugin, enabled**,
and V12's ceiling is 5,000 eager tokens, configurable (D57). Until then it meant three plugins,
as it did when each section was written. The kill and pivot rules of §5.13.1 name "the D22
segment"; they are unchanged and read as "the segment that has the pain the proof answers".

#### 5.14.3 Every superpowers capability, and what replaces it (D28)

The denominator is the parity analysis's own inventory (`docs/research/parity/superpowers.md` §3.1
and §3.2, read at superpowers 7.0.2 as that document records it): **15 skills and 39 mechanisms
and supporting files**. Asset names are the ones that document gives; M93 fixes each name when
it ships the asset. "Improved by" says what Foundry's version does that the source's prose cannot.

| # | superpowers skill | Verdict there | Foundry asset that replaces it | Improved by | Requirements | Home |
|---|---|---|---|---|---|---|
| 1 | `brainstorming` | GAP | `foundry-dev:shape-change` skill, a `design.v1` record and a design gate in `guard-write` | the design approval is a validated artifact that a gate reads, not a line in chat | REQ-SP-011 | M93 |
| 2 | `diagnosing-superpowers` | GAP | `foundry-core:diagnose-session` skill over the local metrics log and the transcript | cited evidence, redaction by allowlist, issue filing never automatic | REQ-SP-026, REQ-ECCS-024 | M100 |
| 3 | `dispatching-parallel-agents` | EXISTS (`orchestrate`, `feature-delivery.js`) | the same, plus refusal of a fan-out whose declared file sets overlap | overlap is computed, not judged | REQ-SP-021, REQ-ECCP-035 | M101 |
| 4 | `executing-plans` | GAP | `execute-plan.js` workflow and a machine ledger re-injected after compaction | the plan position survives compaction; the ledger is written only on a green check | REQ-SP-013, REQ-SP-020 | M93 |
| 5 | `finishing-a-development-branch` | GAP | `foundry-dev:finish-branch` skill and a `guard-bash` rule | a fixed decision with evidence: open findings 0, merged result green, rulings listed | REQ-SP-023, REQ-K410E-027 | M93 |
| 6 | `receiving-code-review` | GAP | `foundry-dev:receive-review` skill; a recorded disposition per finding | a finding cannot be dropped silently: each has accepted, rejected-with-evidence or deferred | REQ-SP-018 | M93 |
| 7 | `requesting-code-review` | GAP | `foundry-dev:request-review` skill and a general `code-reviewer` agent working from a range-guarded review package | one reviewer for spec and quality, with deduplication and adversarial verification of its own findings | REQ-SP-017, REQ-ECCA-003, REQ-K410E-012 | M93 |
| 8 | `subagent-driven-development` | GAP | `execute-plan.js`: implementer and reviewer per task, a capped fix loop with model-tier escalation and recorded adjudication | the cap is in code; the source's own release notes record an 18-round loop after a rule was truncated | REQ-SP-019, REQ-SP-020 | M93 |
| 9 | `systematic-debugging` | GAP | `foundry-quality:debug-root-cause` skill, a `debug.v1` record and a failed-fix counter | the stop after N failed fixes is counted by a hook, not remembered by the model | REQ-SP-016, REQ-ECCA-002 | M93 |
| 10 | `test-driven-development` | GAP | `foundry-quality:test-first` skill and a test-order evidence gate | the order (test written, failing run, source written, passing run) is read from the transcript | REQ-SP-014, REQ-K410E-010, REQ-SP-032, REQ-ECCS-026 | M94 (gate), M93 (skill) |
| 11 | `using-git-worktrees` | EXISTS (`AUTHORING.md` §8, `isolation: worktree`) | the same, plus recorded isolation proof and a baseline test run | an agent that ignores its worktree is detected (it happened on 2026-12-08) | REQ-SP-022, REQ-ORCH-002 | M101 |
| 12 | `using-superpowers` | GAP | discipline routing injected by `prompt-context.mjs`, per prompt | budgeted in tokens, byte-stable for prompt caching, measured for precision and recall, not sent to subagents | REQ-SP-010, REQ-SP-027 | M93 |
| 13 | `verification-before-completion` | EXISTS (`stop-verify`, a Stop gate) | `foundry-quality:verify-completion` skill and the receipt gate | a claim needs a receipt re-derived from the transcript: right kind of command, exit 0, started after the last edit; subagents covered | REQ-SP-015, REQ-ECCS-011, REQ-BENCH-E-016, REQ-EXT-002, REQ-EXT-009 | M94 |
| 14 | `writing-plans` | GAP | `foundry-dev:write-plan` skill emitting `plan.v2` (tasks with interfaces and test steps) and `foundry plan lint` | a contract is parsed, not Markdown headings (the source broke on fences, locale and ids) | REQ-SP-012, REQ-ECCS-008, REQ-K410E-014 | M93 |
| 15 | `writing-skills` | GAP | an authoring discipline for Foundry assets: pressure scenarios per discipline asset, a byte ceiling, a layout check, and rationalisations as a data file | behaviour evidence lives in the repository, hash-pinned, not in an external lab | REQ-SP-024, REQ-SP-025, REQ-K410E-008 | M93; activation cases in M103 |

The 39 mechanisms and supporting files, by disposition. "Row n" is that document's own row
number in its §3.2; it is written "row", not "M", because in this file `Mnn` is always a roadmap
milestone:

| Disposition | Source rows | Where it lands |
|---|---|---|
| Absorbed with a skill above | session-start bootstrap (row 1); ledger and task scripts (rows 5 to 9); review package and prompt templates (rows 10 to 12); per-dispatch model tier and escalation (row 13, on top of roadmap M68); builder check (row 14); root-cause references and the polluter bisector (rows 16, 18); test-writing reference (row 19); skill-testing references and the size and layout tests (rows 20, 25, 26); explicit-request tests (row 27); contribution policy for agent-written PRs (row 30); diagnosis templates (row 39) | M93, M94, M100; row 30 in M92 |
| Already exists in Foundry | condition-based waiting (row 17: `quarantine-flaky`, `e2e-engineer`); evals (row 28: `evals/outcome`, `evals/lateral-strike`); one version across manifests (row 31: `version-bump`, roadmap M02) | no work |
| Tested before adopted | trigger-only descriptions (row 23): Foundry's rule is the opposite (`AUTHORING.md` asks for what and when); the rule changes only on Foundry's own measurement | M103 (REQ-K410E-001) |
| Visual companion (row 15) | REQ-SP-029 | M66, **after the gate**: the one capability among the supporting files that does not start now; flagged for confirmation (Q32, closed by D59) |
| Harness packaging, not capability | polyglot launcher (row 2); single-shape emission (row 3); Cursor hooks (row 4); porting guide (row 29); Codex packaging (row 33); OpenCode, pi and Hermes injectors (rows 35 to 37); tool-mapping references (row 38) | M105 keeps the lessons (REQ-SP-031); Foundry hooks are Node commands on three operating systems (roadmap M04, M05) |
| Not absorbed, with the reason | persuasion principles (row 21: "mechanisms over prompts" is a pillar; counters come from observed data, REQ-SP-025); vendored vendor guidance (row 22: `AUTHORING.md` forbids vendored third-party content); graphviz flowcharts (row 24: an external dependency); shell lint (row 32: Foundry ships no shell scripts); logo rendering (row 34) | none. **D28 says every capability**: these five rows are listed so the maintainer can confirm that they are not capabilities (Q32, closed by D59) |

Sister plugins of the same marketplace were read from the marketplace description only, except
`episodic-memory`. Raw-transcript recall (REQ-SP-030) is declined in §9 on privacy grounds, and
recall over Foundry's own records is in M102 (REQ-ECCP-010). Whether D28 extends to the sister
plugins was open (Q32): **D59 (revision 2i) says it does**, and the five supporting files with them.
**D74** puts raw-transcript recall in M102, local only; the sentence above that declines it is
superseded.

#### M92 · Independence from superpowers · target: unassigned (D26: starts now) · P0

**Revision 2i (D62, D59).** `fact-0004` is deleted, not kept as superseded: a named exception to "a
fact is never deleted by hand", done once through the memory tooling and not by this revision. The
five supporting files and the sister plugins are capabilities to absorb (M93, M102).

**Outcome.** By M92, a user who has never heard of superpowers installs Foundry and gets its full
behaviour, and a contributor reading the normative texts is told that Foundry owns its engineering
disciplines. This is measured by lines matching `superpowers:` under `plugins/` moving from
**211** (`grep -rn 'superpowers:' plugins/ | wc -l`, 2026-12-08, this branch; 144 plugin files name
superpowers) to **0**, and by the normative texts that declare the dependency moving from
**4 of 4** (`AUTHORING.md` rule 3 and §7, the §1 pillar of this file, `NOTICE`, memory
`fact-0004`) to **0 of 4**.

**Until this ships, this roadmap contradicts `AUTHORING.md`.** `AUTHORING.md` §0 rule 3 still
says "Never duplicate `superpowers`" and §7 still delegates six disciplines to it. Revision 2e does
not edit `AUTHORING.md`, `NOTICE` or `fact-0004`: changing them is this milestone's work.

**What the user configures.** Nothing. Independence is not a setting.

**Scope:**

- `AUTHORING.md` §0 rule 3, the §5 degrade line and §7 are rewritten: Foundry owns test-first,
  debugging, design, planning, review and completion; no superpowers text or code is copied
  (rule 2 already forbids vendoring).
- `fact-0004` is superseded by a new `decision` fact written through `memory-curator`, never
  edited by hand (Q104, closed by D62: it is **deleted**, once, through the memory tooling, as a named exception to
  "never deleted by hand"; the clause before this parenthesis is superseded). `NOTICE` drops the "optional
  runtime dependency" paragraph and keeps one attribution line (D33).
- A comparison page, `project/foundry-and-superpowers`, says what each does and where they
  differ. The coordinator reported on 2026-12-08 that it is written and is published with the
  next site rebuild; it was not on `main` when revision 2f was written.
- `scripts/validate-assets.mjs` gains a rule that fails on `superpowers:` under `plugins/`, with a
  **shrinking list** of the sites still allowed while M93 ships the replacements. The list may only
  get shorter.
- The fallback files (`foundry-quality/references/tdd-fallback.md`,
  `foundry-business/skills/design-role-fleet/references/brainstorm-fallback.md`) are retired when
  their owned skill ships.
- README (EN, IT), `CONTRIBUTING.md` and the site pages describe Foundry as self-contained
  (`faq`, `reference/authoring`, `plugins/quality`, `start/why-foundry`, `start/limits`,
  `project/contributing`, `start/installation`, `reference/compatibility`, `project/security`).
  Future specs move from `docs/superpowers/specs/` to `docs/specs/`.
- `CONTRIBUTING.md` gains the policy for agent-authored pull requests to Foundry (REQ-SP-033).
- History stays: `CHANGELOG.md`, this file's revision log, `docs/research/` and the 2026-08-27
  design document keep their mentions.

**Exit criteria:**

- [x] `grep -n -i 'soft dependency\|never duplicate .superpowers\|never reimplement' AUTHORING.md NOTICE CONTRIBUTING.md README.md README.it.md`
      prints nothing, and a test in `plugins/foundry-core/test/` asserts it.
- [x] `node plugins/foundry-core/bin/foundry.mjs memory search superpowers` returns the independence
      decision fact (`fact-0034`) first and no `fact-0004`, which was deleted (D62).
- [x] `node scripts/validate-assets.mjs` exits non-zero on a fixture asset containing
      `superpowers:test-driven-development`, naming the file and the line **(new rule)**.
- [x] The allowed-sites list **(new)** is pinned by a test that fails if it grows, and its length is
      printed by `node scripts/validate-assets.mjs`.
- [ ] `grep -rn 'superpowers:' plugins/` prints nothing, the allowed-sites list is empty, and both
      fallback files are deleted. **This box waits on M93.**
- [x] **The name rule (D33).** No Foundry asset invokes or requires superpowers:
      `grep -rn -i 'superpowers' plugins/` prints nothing. In `README.md`, `README.it.md`,
      `CONTRIBUTING.md`, `NOTICE`, `evals/` and `site/src/content/docs` the name appears in three
      kinds of place only, and a test holds the list of files: comparison pages
      (`project/foundry-and-superpowers`, the "Why Foundry" page of M03, the "Compared with" page
      of M90), the comparison arm of the outcome eval, and one attribution line in `NOTICE`. No
      such line states or implies a dependency, an install step or a fallback. The rule names
      assets and pages; `CHANGELOG.md`, this file's revision log and `docs/research/` are history
      and stay as written.
- [x] Every Foundry asset that names a discipline skill id resolves to an existing
      `plugins/*/skills/*/SKILL.md` (no dangling handoff), checked by `validate-assets`.
- [ ] Added by revision 2i (D62): `fact-0004` is deleted through the memory tooling, with a note of
      the exception to "never deleted by hand"; a search for it returns nothing, and the `decision`
      fact that replaces it records the deletion.

**Owner.** Agents; the maintainer reviews the `AUTHORING.md` change, because it is normative.
**If not met:** the limits page (M89) states that some agents still name a plugin Foundry does
not ship, with the count the validator prints.

**Agents:** `technical-writer`, `memory-curator`, `docs-architect`, `test-strategist`.

**Depends on:** nothing for the normative boxes. **M93 → M92** for the fifth box: a reference
cannot be replaced before its target exists (REQ-SP-002's own dependency).

**Carries:** CL-01 (REQ-SP-001, -002, -003, -006, -033). REQ-SP-005 (coexistence) and REQ-MKT-015
(optional interop) are **declined** by D28 and D33 (§9).

#### M93 · Foundry-owned discipline pipeline · target: unassigned (D26: starts now) · P0

**Revision 2i (D60, D63, D64, D59).** Four things change. **Host:** the owned discipline skills ship
in a new plugin, `foundry-workflow`; where the text below places a skill in `foundry-dev` or
`foundry-quality`, read `foundry-workflow`. The gates stay in `foundry-core`. **Level:** `design`,
`tdd` and `debug` stay at `warn` permanently. The cost is stated: at `warn` a discipline is advice
that is always present, not a rule applied, and the blocking gates are the existing ones (the
completion gate of M94, the shell and write gates, contract validation). **Scale:** at `solo`, a
small change may skip the written plan and both human approval steps. **Scope:** the five supporting
files and the sister plugins of §5.14.3 are in scope. The eager ceiling these skills count against
is 5,000 tokens (D57).

**Outcome.** By M93, a developer on a project with Foundry is taken from intent to a merged
change through design, plan, test-first, debugging, review and finish by Foundry's own skills,
contracts and gates, with no other plugin installed. This is measured by superpowers skills with a
shipped Foundry replacement moving from **3 of 15** (§5.14.3: `orchestrate`, worktree isolation,
`stop-verify`) to **15 of 15** across M93, M94, M100 and M101, of which M93 owns **10** and the skill half of an eleventh (test-first, whose gate is in M94), and by
discipline stages enforced by a gate or a computed check moving from **1 of 6** (completion) to
**5 of 6** (design, test order in M94, failed-fix stop, review-open, completion in M94; planning is
checked by `foundry plan lint`, not gated).

**What the user configures** (all under one `disciplines` key so that a profile can set them
together; each key name is fixed when the milestone ships it):

- each discipline `off`, `warn` or `gate`: `design`, `tdd`, `debug`, `review`, `finish`. Every new
  gate ships at **`warn`**. **Revision 2i (D63):** `design`, `tdd` and `debug` stay at `warn`
  permanently, and `gate` is not offered for them. For `review` and `finish`, the move to `gate`
  after a false-block rate measured on a replay corpus (M100) stays a maintainer decision;
- the small-change threshold below which a design record is short or not required (Q35, closed in
  part by D64: at `solo`, a small change may skip the written plan and both human approval steps;
  the value of the threshold is still open);
- the failed-fix stop count, the fix-loop round cap and the round at which the model tier
  escalates (carried from the source unless changed: 3, 5 and 3; Q36, answered as proposed);
- routing: on or off, and its context cap;
- scale profiles (M16) supply defaults per `solo`, `sme` and `enterprise`.

**Scope, in dependency order:**

1. **Configuration** (`disciplines` in the Foundry config, validated by `CONFIG_RULES`, shown by
   `foundry doctor`): REQ-SP-027.
2. **Routing**: `prompt-context.mjs` injects at most one discipline hint per prompt, byte-stable,
   never to subagents, measured on a committed routing corpus: REQ-SP-010.
3. **Design before code**: `shape-change`, `design.v1`, a design gate in `guard-write`; on existing
   code, an as-built behaviour inventory labelled *observed*, never intent: REQ-SP-011,
   REQ-ECCA-015, REQ-K410E-026, REQ-K410B-023.
4. **Plans as a contract**: `write-plan`, `plan.v2` (`plan.v1` is untouched), `foundry plan lint`
   with a reuse-search field and a check against accepted decisions and the glossary: REQ-SP-012,
   REQ-ECCS-008, REQ-K410E-014.
5. **Execution**: `execute-plan.js` beside `feature-delivery.js`, a ledger that `precompact` and
   `session-start` re-inject, change-type playbooks with right-sized ceremony: REQ-SP-013,
   REQ-SP-020, REQ-ECCA-004, REQ-ECCS-010.
6. **Debugging**: `debug-root-cause`, `debug.v1`, the failed-fix counter, bounded stack-aware build
   repair, a stdlib test-polluter bisector: REQ-SP-016, REQ-ECCA-002.
7. **Review**: the `code-reviewer` agent, a range-guarded review package, `review.v2` with
   dispositions, the capped fix loop, diff-discipline measurements: REQ-SP-017, -018, -019,
   REQ-ECCA-003, REQ-K410E-012.
8. **Finish**: `finish-branch` and the release-readiness verdict; rulings and sign-offs made on the
   human's behalf listed to the human and kept as `decision` facts: REQ-SP-023, REQ-K410E-027,
   REQ-SP-028, REQ-K410E-025.
9. **Evidence that the prose works**: rationalisations as a data file read by assets and gates;
   at least three pressure scenarios per discipline asset; a byte ceiling per skill so that no
   rule sits past the compaction cut: REQ-SP-025, REQ-SP-024.

**Exit criteria:**

- [ ] `node plugins/foundry-core/bin/foundry.mjs doctor` prints the discipline matrix (discipline,
      level, the key that sets it, the layer it came from), and a config with an unknown
      `disciplines` sub-key is reported as an issue.
- [ ] `plugins/foundry-core/schemas/` holds `design.v1`, `plan.v2`, `debug.v1` and `review.v2`
      **(new)**, each with a valid and an invalid fixture, and `plan.v1.schema.json` and
      `review.v1.schema.json` are byte-identical to their state on 2026-12-08 (a test pins both
      hashes).
- [ ] On the committed routing corpus **(new)**, the routing check prints precision and recall
      with their denominators, and the injected text is byte-identical across two runs.
- [ ] With `design` at `warn`, a fixture session that edits source before an approved `design.v1`
      exists is warned and not denied, and the same session below the small-change threshold is
      not warned. **Changed by revision 2i (D63):** the box tested `design` at `gate` and a denial by
      `guard-write`; `gate` is not offered for `design`.
- [ ] `node plugins/foundry-core/bin/foundry.mjs plan lint <fixture>` **(new)** exits 1 on a task
      with no test step and on a task that contradicts an accepted decision fact, and exits 0 on
      the reference plan.
- [ ] A fixture run of `execute-plan.js` interrupted after two tasks resumes at the third from the
      ledger alone, and the ledger holds no entry for a task whose check failed.
- [ ] With `debug` at `warn`, the fourth fix attempt after three failed ones is warned by the
      hook and not stopped, and a `debug.v1` record with at least one hypothesis exists. **Changed by
      revision 2i (D63):** the box tested `debug` at `gate` and a stop.
- [ ] A fix loop on a fixture stops at the configured round cap and writes an adjudication record;
      a `review.v2` with a finding that has no disposition fails `finish-branch`.
- [ ] Each discipline asset has at least three pressure scenarios under `evals/assets/` **(new)**,
      hash-pinned, and no discipline `SKILL.md` exceeds the byte ceiling the validator prints.
- [ ] `foundry tokens --budget` (M88) passes with the new skills installed, **or** the budget has
      been revised by a §11 entry before the first V12 datum (§5.14.2).
- [ ] `node --test 'plugins/*/test/*.test.mjs'` passes on every leg of the M04 matrix.
- [ ] Added by revision 2i (D60): the owned discipline skills ship in a new plugin,
      `foundry-workflow`, created by the author-new-plugin runbook, `incubating` and off by default;
      none ships in `foundry-dev` or `foundry-quality`; the gates they rely on are in `foundry-core`
      and work with `foundry-workflow` disabled.
- [ ] Added by revision 2i (D63, D64): `design`, `tdd` and `debug` accept `off` or `warn` only, and
      a configuration that sets one of them to `gate` is rejected with a message; at `solo`, a
      change under the small-change threshold proceeds with no written plan and no human approval
      step, and the threshold is data (its value is Q35).
- [ ] Added by revision 2i (D59): each of the five supporting files of §5.14.3 (persuasion
      principles, vendored guidance, graphviz flowcharts, shell lint, logo rendering) and each
      sister plugin has a requirement id in `docs/requirements/parity-register.md` and a row in
      §5.14.3 naming the Foundry asset that replaces it; none invokes or requires superpowers (D33).
- [ ] Added by revision 2l: `git worktree remove`, with or without `--force`, is denied on a fixture
      worktree that holds a file never committed, ignored files included, and the reason lists it
      (REQ-CMP-003).
- [ ] Added by revision 2l: `git commit` by the agent on the default branch gets the level the project
      set; the first commit of a repository and every other branch are not touched (REQ-CMP-004;
      the default level is Q173).

**Owner.** Agents build and review; the maintainer decides the default levels (Q34, closed by D63).
**If not met:** a discipline whose gate is not shipped is listed on the limits page (M89) as
"advised, not enforced", and its M92 references stay on the shrinking list.

**Agents:** `solution-architect` (contracts), `test-strategist`, `prompt-engineer` (routing),
`llm-evaluator` (pressure scenarios), `appsec-reviewer` (adversarial review of each new gate).

**Depends on:** M82 (a design or review gate on Write and Edit is bypassable through the shell
until then); M68 for model tiers in the fix loop; M16 for profile defaults; M100 for the replay
corpus that moves a gate from `warn` to `gate`.

**Carries:** CL-02 to CL-09, and REQ-SP-024 of CL-27 (25 rows plus one).

#### M94 · Verification receipts and the stack-aware completion gate · target: unassigned (D26: starts now) · P0

**Revision 2i (D63, D65).** The completion gate stays a blocking gate; D63 keeps only the
disciplines at `warn`. The replay corpus has at least 100 sessions.

**Outcome.** By M94, an agent on any stack Foundry can detect cannot report work as done unless a
receipt, rebuilt by a hook from git and the transcript, shows that a command of the claimed kind
exited 0 **after the last edit**. This is measured by the four known holes of `stop-verify`
(external review item 2; measurement benchmark §6.1) that a hook test shows closed moving from
**0 of 4 to 4 of 4**: a lint backing a "tests pass" claim; a test run before the last edit; a
claim in a language or wording outside the English phrase list; and a runner outside the fixed
list (the hook's own comments name bazel, tox, rspec and `swift test`).

**What the user configures:**

- `verify.profiles`: the project's own test, build, lint and typecheck commands,
  detected from the repository and correctable by hand; an unknown stack is reported, never guessed;
- which claim kinds need which command kinds; whether subagent completions are covered;
- `tdd` level (`off`, `warn`, `gate`) and the fail-first rule for bug fixes, per project;
- the existing `verifyOnStop` and `enforcement` keys keep their meaning.

**Scope:**

- `receipt.v1` **(new contract)**: task id, agent, session; commit, base commit and changed files
  read from git; commands with exit code, kind, `startedAfterLastEdit` and parsed test counts
  (`null` when the runner is unknown, never guessed); acceptance criteria met, unmet and
  unverified from `requirement.v1`; mandatory limitations; state `completed` → `verified` →
  `accepted`, or `blocked` with a reason. Only `verified` may be reported as done.
- `stop-verify` and `SubagentStop` become "claim without a `verified` receipt". The hook rebuilds
  the receipt; the agent cannot assert a command it did not run.
- Deterministic stack detection as data (`data/stacks.json`) that supplies the verify
  commands: REQ-ECCA-005, REQ-ECCS-011.
- Evidence classes: an external API claim backed by the installed version; a summary checked
  against the record: REQ-K410E-013, REQ-K410E-011.
- Test-order evidence: test written, failing run, source written, passing run, read from the
  transcript; fail-first proof for a bug fix; defects linked to the id of the test that failed
  first; mirror-assertion and mock-assertion checks: REQ-SP-014, REQ-K410E-010, REQ-ECCS-026,
  REQ-SP-032.
- `stop-verify` stops reading the whole transcript to keep its tail (performance defect D6).

**Exit criteria:**

- [ ] `receipt.v1.schema.json` **(new)** validates a fixture per state, and a receipt whose
      `limitations` is empty while an acceptance criterion is `unverified` is rejected.
- [ ] Hook tests: lint-only run plus "all tests pass" → blocked; test run before the last Edit →
      blocked; "fatto, i test passano" with no run → blocked; a passing test run after the last
      edit → `verified`.
- [ ] A fixture project per detected stack yields its verify commands from data, and a project
      with no recognised stack makes `foundry doctor` print "verify profile: not detected" and
      exit 2 for that check, not 0.
- [ ] A subagent that returns a completion claim without a `verified` receipt is stopped at
      `SubagentStop`, and the parent sees the reason.
- [ ] With `tdd` at `gate`, a replayed session that writes source before a failing test run is
      denied; the replay corpus **(new)** has at least **100 sessions** (D65, revision 2i) and its
      false-block count is printed.
- [ ] A bug-fix fixture whose test never failed before the fix is reported as "no fail-first
      proof", and the defect record carries the test id when it did.
- [ ] V7's 30 phrasings are run against this gate and the rate is recorded beside the rate of the
      gate it replaces (§5.14.2).
- [ ] `stop-verify` on a 20 MB transcript reads a bounded tail: its p50 is within 2 ms of the
      50-line case in `foundry bench hooks` (M100).

**Owner.** Agents; the maintainer reviews the gate change and releases it.
**If not met:** limit 4 of M89 stays as written, and no page says "no done without a passing test
run" without it.

**Agents:** `security-architect`, `test-strategist`, `appsec-reviewer` (adversarial review),
`llm-evaluator` (replay corpus).

**Depends on:** M82 (edits made through the shell must count as "the last edit"); M11 for
`check-result.v1`. M83 consumes the result (V7).

**Carries:** CL-10 and CL-11 (12 rows; REQ-MKT-015 of CL-10 is declined, §9).

#### M95 · Every protection and setting visibly true: preflight, configuration for teams, hook registry · target: unassigned (D26: starts now) · P0

**Revision 2i (D76, D47, D66, D88).** A managed layer, installed by an administrator and not
overridable, is designed now, above global, team and local. A local configuration file that git
tracks is ignored, and `foundry doctor` fails saying so. The per-hook deadline and payload cap may
be raised or lowered freely. Two of these differ from ADR-0006 ("no managed layer now"; a local file
read from the outermost directory only): where they differ the decisions hold, and the ADR, which
this revision does not edit, needs a successor. Work on this milestone has started: the two boxes
added below are 2 on 14 (14%), under the 20% of trigger T2.

**Outcome.** By M95, a user or a team lead can see, from one command, which protections are
active on this machine, which setting came from which layer, and which personal setting loosened
the team's. This is measured by the four statements below that are true and checked by a test
moving from **0 of 4 to 4 of 4**: no gate is silently inactive on an unsupported Claude Code
version; every hook is listed from one registry with its effective state; every configuration key
that code reads is known to validation and to the docs; and every effective value shows its
origin layer.

**Verified defects this milestone removes** (code read on 2026-12-08):

- The README names one Claude Code version as verified, and on older versions skill-injected
  command checks do not run, with no warning at runtime (REQ-ECCX-032, REQ-EXT-006).
- `business.*` keys are read by `foundry-business` (`hooks/action-ledger.mjs`) but are not in
  `CONFIG_RULES` (`lib/foundry.mjs`), so `foundry doctor` reports them as unknown settings that
  "Foundry reads none of" (REQ-DOC-002).
- CI builds the documentation site and runs the M02 counts gate, but has no link check and no
  check that the documented configuration keys match the keys code reads (REQ-DOC-003).
- `readStdinText` has no idle deadline or size limit (REQ-ECCP-004).
- `install.mjs` writes on first run, with no preview (REQ-ECCP-016).

**Configuration for teams (D29, amended by D34; REQ-EXT-CFG-001).** Until this ships, one tracked
file per project holds the whole configuration. The model below is decided. ADR-0006 records it;
the ADR was being rewritten as Accepted when revision 2f was written and was not yet on `main`.
It changes the scope of memory `fact-0026` ("the strictest value wins across governing `.foundry/`
directories"): from D34 on, that holds only for a key the team locks.

| Layer | Where | Tracked in git | Who it is for | Claude Code's nearest layer |
|---|---|---|---|---|
| framework defaults | inside the plugin | n/a | everyone | built-in defaults |
| **global** | `~/.config/foundry/config.json`, per machine | no | one person, all their projects | user settings |
| **team** | the project, tracked: today's single project configuration file becomes this layer, unchanged | **yes** | everyone on the repository | project settings |
| **local** | the project, untracked and gitignored | **no** | one person, this project | local project settings |

- **Precedence:** defaults < global < team < local, key by key. **Local always wins, for gate
  keys too**, with one exception: a key the team locks.
- **Team locks.** The team layer can lock a key to a fixed value or to a minimum strictness.
  Neither global nor local can loosen a locked key; a stricter personal value is always accepted.
  **A gate key the team file does not mention is free**: a person may set it either way.
- **`enforcement: off`.** A personal layer (global or local) may always switch enforcement off,
  unless the team locks `enforcement`. With enforcement off no gate gives an opinion, the gate on
  configuration writes included: that is what the code does today (`guard-write.mjs` and
  `guard-bash.mjs` return no opinion when `enforcement` is `off`).
- **Read with ADR-0005 (D45).** The accepted security-levels record makes the gate on Foundry's
  own configuration a floor of its own, and says how levels meet these layers (its DEC-9). When
  M97 ships it, the sentence above about `enforcement: off` silencing that gate stops being
  true; until then the code behaves as described. ADR-0005 is the text; it is not restated here.
- **Binding consequence (D34).** Because a personal layer can switch gates off, **the write gate
  on every configuration layer is the only barrier between an agent and switched-off gates.** It
  therefore ships **before** the layers: an agent write to the global, team or local file is
  asked, with no override path, through Write, Edit and the shell, before any layer is read. Issue
  **#169** (`guard-bash` honours an override for its own configuration rule) is fixed first.
  `fact-0025` (the CLI never widens permissions automatically) still holds: no command loosens a
  setting without the person typing it.
- **Inspection.** `foundry config show --origin` **(new)** prints each effective value with the
  layer it came from, every key a personal layer set looser than the team layer, and every locked
  key. It exits 0 when no locked key is violated, 1 when one is (or, under `--strict`, when any
  personal value is looser than the team's), and 2 when a layer cannot be read. `foundry doctor`
  prints one line per loosened key and one per locked-key conflict.
- **Scaffolding.** `foundry init` writes the team file and adds the local file to `.gitignore`.
- **Migration.** An existing project needs no change: its single file is read as the team layer.
- **Where Foundry differs from Claude Code's own layering.** Claude Code has user, project, local
  and managed layers. Foundry aligns the first three by name and by tracked or untracked status.
  It differs in that the lock lives **in the team file**, not in a separate managed layer
  installed by an administrator; this is confirmed against the official settings documentation in
  ADR-0006, never from memory. **Revision 2i (D76):** a managed layer, installed by an administrator
  and not overridable by the other layers, is designed now. That amends the difference stated
  above and ADR-0006, which is not edited here and needs a successor.

**What the user configures:** the three layers above, and the managed layer (D76); team locks; the preflight's behaviour on an
unsupported version (`warn` or `block`, by the security level of the gate's category, as ADR-0005
states it: D45); per-hook stdin deadline and
payload cap (both may be raised or lowered freely: D66, revision 2i; the defaults are 3000 ms and
1 MiB once confirmed on three operating systems).

**Scope beyond configuration:**

- **Preflight**: runtime-support data (which Claude Code versions run which Foundry protection),
  read at session start and by `doctor`; an unsupported version produces a line the user cannot
  miss, and a block where the level says so.
- **One hook registry**: every hook and gate with id, class, event, effective state, the key that
  changes it and its failure policy; `gates.md` is generated from it: REQ-ECCP-001, REQ-ECCP-004.
- **MCP health**: a server that keeps failing is visible, and calls to it can be held:
  REQ-ECCP-006.
- **Doctor**: the user's whole instruction surface (the CLAUDE.md chain, rules, settings hooks)
  for broken references and size; machine-readable output as `check-result.v1`, with no composite
  score: REQ-ECCP-018, REQ-ECCP-019.
- **Install preview**: the full plan (hooks, settings edits, token cost) before anything is
  written: REQ-ECCP-016.
- **Docs gates**: a link check and a docs-versus-config-keys check in CI: REQ-DOC-003.

**Exit criteria:**

- [x] With a Claude Code version below the supported floor in the runtime-support data, a session
      start prints the preflight line, `foundry doctor` exits non-zero for that check, and at the
      `block` setting the first gated tool call is denied with the reason.
      Proved 2026-12-08 (commit 76cb835): `node --test plugins/foundry-core/test/preflight.test.mjs
      plugins/foundry-core/test/preflight-cli.test.mjs` gives 78 pass, 0 fail. On a fixture
      2.1.330: `foundry doctor` exits 1 with `protection INACTIVE on Claude Code 2.1.330`, and 2
      when the version cannot be read; SessionStart returns the preflight message; at
      `runtime.unsupported: "block"` Bash, Write and MCP calls are denied with the reason.
- [x] `node plugins/foundry-core/bin/foundry.mjs hooks list --json` **(new)** lists every
      registration of every enabled `hooks.json`, and a test fails if a registration is missing
      from the registry or `gates.md` differs from the generated text.
      Proved 2026-12-08 (commit d4dbd80): `node --test
      plugins/foundry-core/test/hook-registry.test.mjs` gives 16 pass, 0 fail. The registry is one
      `data/hook-registry.json` per plugin; the command exits 1 on an unregistered, stale or
      invalid declaration and 2 on a file it cannot parse; the table in `concepts/gates.md` (EN
      and IT) is generated by `site/scripts/gen-hook-registry.mjs`.
- [x] Each hook's failure policy is declared in the registry and asserted by a test per hook:
      blocking gates deny on a crash and on unreadable input; record-only hooks give no opinion.
      Proved 2026-12-08: `node --test plugins/foundry-core/test/hook-failure-policy.test.mjs`. The
      gates deny; record and context hooks give no opinion; the three stop gates (`Stop`,
      `SubagentStop`) block once and then pass (`block-once`, issue #231), with a test of 12
      failures in a row per gate and cause showing no two blocks together. The stop-gate policy
      is the coordinator's call of 2026-12-08 and waits for the maintainer's confirmation.
- [x] A hook whose stdin is never closed returns within the idle deadline, and a payload over the
      cap is handled by the declared policy.
      Proved 2026-12-08 (commit ee6ef99): `node --test
      plugins/foundry-core/test/hook-stdin-limits.test.mjs` gives 51 pass, 0 fail. The deadline
      is 2000 ms idle and the cap 32 MiB (4 MiB for `guard-bash`), declared per hook in the
      registry; a gate denies at either limit, every other hook gives no opinion. No configuration
      key changes the limits.
- [x] Issue #169 is closed with a regression test: no override lets `guard-bash` pass a write to
      a configuration file (D34).
      Proved 2026-12-08 (commit d5f7517, on `main` before this milestone's branch): `node --test
      --test-name-pattern='issue #169' plugins/foundry-core/test/shell-writes-gate.test.mjs`
      gives 8 pass, 0 fail; the issue is closed.
- [x] **Before any layer is read**, an agent write to the global, team or local file is asked,
      with no override path, through Write, Edit and the shell-write forms of M82's corpus; a test
      asserts the gate is released in a commit that precedes the layer reader's (D34).
      Proved 2026-12-08 (commit 9577414): `node --test
      plugins/foundry-core/test/config-layer-writes.test.mjs` gives 23 pass, 0 fail. Write, Edit
      and NotebookEdit are asked; a shell write is denied, not asked. The managed file is gated
      too. The local, global and managed file are gated also in a project that never ran
      `foundry init` and under `enforcement: "off"`; the team file of an uninitialised project is
      not. The commit-order test compares git history and is skipped on a shallow clone.
      Corrected 2026-12-17 after the M95 security review: the shell gate listed writers, and
      dozens of writers outside M82's corpus reached a layer file. It is now inverted: a command
      that touches a layer is denied unless it only reads, or is an understood writer whose
      targets can be read. A personal layer that changes mid-session is held at the stricter of
      its value now and at session start (ADR-0008 rule 6). Proved by `node --test
      plugins/foundry-core/test/layer-command.test.mjs` (37 pass, including the review's payloads
      and 199 ordinary commands that must not be denied) and `layer-session.test.mjs` (37 pass).
      Git commands that rewrite the working tree are denied when git says a layer would change
      (`node --test plugins/foundry-core/test/git-tree-writes.test.mjs`, 10 pass, against a real
      repository). What no gate sees (a script or Makefile that writes the file, a copy through
      a pipe, a program running as the user) is listed in ADR-0008 rule 4 and asserted by the
      `NOT_SEEN` cases.
- [x] `foundry config show --origin` **(new)** on a fixture with all four layers prints the origin
      of every key; a local value overrides a team value for an unlocked gate key and the command
      exits 0; it exits 1 when a local or global value loosens a locked team key; exits 2 when a
      layer is unreadable; and `foundry doctor` prints one line per loosened key.
      Proved 2026-12-08 (commit 6044873): `node --test
      plugins/foundry-core/test/config-layers-cli.test.mjs`, 19 pass. The managed layer is the
      fourth, above the team's locks (maintainer decision of 2026-12-08).
- [x] A local `enforcement: off` takes effect when the team file does not lock `enforcement`, and
      is refused, with the lock named, when it does. The global file is read from
      `~/.config/foundry/config.json` (D34).
      Proved 2026-12-08 (commit 6044873) against the real `guard-bash` in the same test file;
      `XDG_CONFIG_HOME` is honoured, and `%APPDATA%` on Windows.
- [x] `foundry init` on an empty fixture writes the team file and a `.gitignore` entry for the
      local file, and `git status --porcelain` never lists the local file.
      Proved 2026-12-08 (commit 6044873), same test file. A local file that git tracks is ignored
      and `foundry doctor` fails naming it.
- [x] A project holding only today's single file behaves identically before and after the change
      (a test compares the effective configuration).
      Proved 2026-12-08 (commits 4d4660c, 6044873): `node --test
      plugins/foundry-core/test/config-oracle.test.mjs`, 38 pass against an output frozen from
      the reader before the layers.
- [x] `docs/adr/0006-*.md` is on `main` with status Accepted and records the layer model, the
      lock semantics, the `enforcement: off` rule and the change to `fact-0026`, which is
      superseded through `memory-curator`.
      Proved 2026-12-08: `docs/adr/0006-configuration-layers.md` is accepted and on `main`; the five
      decisions taken after it (the managed layer, the environment-located global file, the
      ignored tracked local file, layer files gated ahead of both off-switches, stop gates that
      block once) are in `docs/adr/0008-add-managed-layer-amend-configuration-layers.md`, and
      ADR-0006 is marked superseded in part. The facts are written by `memory-curator` from the
      main checkout, not on this branch.
- [x] Every key any plugin reads from the configuration is in the key registry: `foundry doctor`
      on a fixture using `business.actionLedger` reports no unknown setting, and a test greps
      plugin code for configuration reads and fails on a key missing from the registry.
      Proved 2026-12-08 (commit 6cc4961): `node --test
      plugins/foundry-core/test/config-key-registry.test.mjs`. The search found
      `business.fleetLint`, read and not declared; it is declared now.
- [x] A CI job fails on a broken internal link in `site/src/content/docs`, and on a documented
      key that the registry does not hold or a registry key that no page documents.
      Proved 2026-12-08 (commit 6cc4961): the docs workflow runs `npm run check:links` and
      `npm run check:keys` (`site/scripts/check-config-keys.mjs`, exit 0, 1 or 2), each tested.
- [x] `node scripts/install.mjs --dry-run` **(new flag)** prints every file, hook and settings edit
      it would make and writes nothing (a test compares the tree before and after).
      Proved 2026-12-08 (commit 6cc4961): `node --test
      plugins/foundry-core/test/install-dry-run.test.mjs`, 7 pass, both modes; the printed lines
      are also compared with what a real run wrote.
- [x] Added by revision 2i (D76): a managed layer, installed by an administrator, is read above the
      other layers; a key it sets cannot be overridden by the global, team or local layer; `foundry
      config` prints which layer set each key; an agent's write to the managed layer is asked, as
      for every layer.
      Proved 2026-12-17 on branch `wave1/m95`: `node --test
      plugins/foundry-core/test/config-layers-resolve.test.mjs` (39 pass: a managed value wins over
      local, team and a team lock), `config-layers-cli.test.mjs` (19 pass: the layer report that
      `config show --origin` prints gives `managed` as the origin of a key the managed file sets;
      asserted in process, because the managed path is a fixed system path no test may write)
      and `config-layer-writes.test.mjs` (23 pass: Write, Edit and the shell are stopped on the
      managed file). A managed file that cannot be read imposes the
      strictest gates (`layer-session.test.mjs`, F6).
- [ ] Added by revision 2i (D47, D66): when the local configuration file
      (`.foundry/config.local.json`) is tracked by git, Foundry does not read it and `foundry
      doctor` exits non-zero naming the file; the per-hook stdin deadline and payload cap accept
      values above and below their defaults.

**Owner.** Agents; the maintainer signs ADR-0006.
**If not met:** the limits page (M89) keeps "on older Claude Code versions some checks do not
run, without warning" as a published limit, and team use is described as unsupported.

**Agents:** `solution-architect` (ADR-0006), `security-architect`, `appsec-reviewer`,
`technical-writer`, `docs-architect`.

**Depends on:** M82 for the shell-write protection of the three files; M06 (install record) and
M07 (doctor). M97 reads the layer model.

**Carries:** CL-12, CL-13 and CL-55 (11 rows).

#### M96 · Agent-surface scanner in code (`foundry scan`) · target: unassigned (D31: starts now)

**Revision 2i (D80).** The scanner is reached both ways: `foundry scan` and `foundry doctor
--security`, over one implementation.

**Outcome.** By M96, a user learns in seconds, offline and with the same answer every time, what
their agent configuration lets code do. This is measured by findings of the agent-surface audit
that are produced by code moving from **0%** (the `audit-agent-surface` skill is prose: findings
depend on the model reading files) to **100%**, with the skill becoming the interpreter of the
scanner's output.

**What the user configures:** `--scope user|project|all`; `--rules <preset>` and a `scan.json`
file that enables, disables or re-levels rules, each with a reason and an expiry;
`--format text|json|sarif`; `--fail-on <severity>`; a baseline and a suppression file, each entry
owned, reasoned and expiring; whether third-party plugin content is scanned by default (Q41, answered as proposed).

**Scope:**

- `foundry scan` in `foundry-core`, Node standard library only, no download at scan time, no model
  call: REQ-ECCX-001. Surfaces: permissions and mode, every hook command and the writability of
  the script it runs, MCP servers, plugins and marketplaces, instruction files, memory facts:
  REQ-ECCX-002.
- Rules as data with stable ids; "running now" separated from "shipped as an example"; severity
  by what a finding enables, no grade: REQ-ECCX-003, -004, -005.
- Contracts: `finding` with rule id, fingerprint and layer (`finding.v2` when M63 decides, or a
  report wrapper first: Q42), a `check-result.v1` per run, a `review.v1` roll-up: REQ-ECCX-006.
- **Exit codes 0, 1 and 2** with the precedence violation > could-not-measure > clean:
  REQ-ECCX-007. Baseline and suppressions: REQ-ECCX-008. **SARIF 2.1.0**: REQ-ECCX-009.
- A detection corpus with measured false-positive and false-negative rates; CI template and a
  `doctor` line: REQ-ECCX-015, REQ-ECCX-016.
- Extensions: provenance of plugins, marketplaces and MCP packages, offline first; a
  pre-publication leak sweep; fix proposals with verify-after-fix that never apply a permission
  change unasked; a trust anchor for third-party hooks; hidden and instruction-shaped content in
  every instruction surface; CI workflow rules; an audit of a third-party plugin **before** it is
  installed: REQ-ECCX-010 to -014, -024, REQ-ECCA-016, REQ-K410E-007.

**Exit criteria:**

- [ ] `node plugins/foundry-core/bin/foundry.mjs scan --path <fixture> --json` **(new)** on a
      fixture with `Bash(*)` in the project allow list emits a finding with rule id
      `perm-allow-unbounded` and layer `project`, and exits 1.
- [ ] Two runs on the same fixture produce byte-identical JSON apart from timestamp fields.
- [ ] `node --test plugins/foundry-core/test/scan*.test.mjs` passes with the network disabled, and
      a test asserts that no socket is opened.
- [ ] Exit codes: clean fixture 0; violation 1; an unreadable layer 2; violation and unreadable
      layer together 1, with the unreadable layer still reported.
- [ ] `--format sarif` output validates against the SARIF 2.1.0 schema file committed with the
      test, and a suppression past its expiry is ignored and reported again.
- [ ] `foundry scan --list-rules` prints the rule count, and the documentation quotes that
      command, never a hand-written number.
- [ ] The detection corpus prints, per rule, true and false positives with their denominators, and
      the scanner run on Foundry's own repository is part of CI.
- [ ] On Windows, permission-bit rules report could-not-measure (exit 2 for that rule), never
      clean.
- [ ] `grep -c '"dependencies"' plugins/foundry-core/package.json` prints 0, or the file has none.
- [ ] Added by revision 2i (D80): `foundry scan` and `foundry doctor --security` run the same
      scanner and print the same findings for one fixture.

**Owner.** Agents; the maintainer reviews the rule catalogue's defaults.
**If not met:** the limits page says the agent-surface audit is a guided reading by the model,
with no code behind it.

**Agents:** `security-architect`, `appsec-reviewer`, `supply-chain-guardian`, `test-strategist`.

**Depends on:** M82 (`lib/shell-writes.mjs` target extraction); M63 for `finding.v2`, or the
wrapper; M11 for `check-result.v1`.

**Carries:** CL-14 and CL-15 (19 rows).

#### M97 · Security levels per category, and the gates behind the strict cells · target: unassigned (D31: starts now)

**Outcome.** By M97, a user chooses how strict Foundry is **per category** instead of through one
global switch, sees every cell labelled enforced, partial or advisory, and finds the strict cells
backed by gates. This is measured by security categories with an independent level moving from
**0** (one `enforcement` key) to **6 of 6**, with every cell of the
level table carrying a label and a limit.

**What the user configures:** one decision per category at one of four named levels (`relaxed`,
`standard`, `strict`, `locked`: the names are decided, D45); presets; an at-a-glance view
(`foundry security`); team locks from M95. The floors are the ones ADR-0005 decides (D45); where
that record differs from D34's "no floor except a team lock", the record governs. **The default equals
today's behaviour**: nobody's protection changes by upgrading.

**Scope:** ADR-0005; levels, presets, merge and floor rules, disclosure at install and an audit
trail of level changes; labels per cell: REQ-ECCX-022, -025, -027, -028, -029. New gates for the
strict cells: git hook bypass (`--no-verify`, `core.hooksPath`), reads of secret-bearing paths,
outbound network commands from the shell (command text only, **not a firewall**), an
untrusted-content quarantine (extract, then act), and a write-time warning on insecure code
patterns: REQ-ECCX-017, REQ-ECCP-003, REQ-ECCX-018, -019, -023, REQ-K410E-019.

**Exit criteria:**

- [ ] `docs/adr/0005-*.md` is on `main` with status Accepted. The maintainer accepted it with its
      author's twelve answers on 2026-12-08 (D45); this milestone no longer waits for a decision,
      only for the file to be merged.
- [ ] A project that sets nothing has the same effective decisions before and after the change on
      the full existing gate test suite.
- [ ] `foundry security` **(new)** prints the category × level table with one of `enforced`,
      `partial`, `advisory` in every cell, and a test fails on an unlabelled cell.
- [ ] A level change is written to the local metrics log with the old value, the new value and
      the layer, and `foundry doctor` shows the last change.
- [ ] `git commit --no-verify` and a `core.hooksPath` override are asked at `standard` and denied
      at `strict`; each new gate has a benign corpus of at least 30 commands with 0 blocks and its
      own entry in `foundry gates report`.
      **Amended by ADR-0005, answer 2 (D45):** a new gate records at `relaxed` and `standard`,
      asks at `strict` and denies at `locked`; a default is raised only by a later record,
      with its corpus figure. Where the sentence above says "asked at `standard`", this governs.
- [ ] A read of a secret-bearing path fixture is asked or denied per level; the residual (reads by
      a child process) is on the limits page.
- [ ] The network category's page states "command text only, not an egress firewall" (M89).
- [ ] Each new gate is reviewed adversarially by `appsec-reviewer`, and the review's bypass
      findings are fixed or published as residuals.
- [ ] Added by revision 2l: a fixture commit that adds a key-shaped line written outside the session is
      denied with file, line and kind, never the value; one that only removes it is allowed
      (REQ-CMP-009).
- [ ] Added by revision 2l: an agent's change that switches hooks off or disables a Foundry plugin in a
      Claude Code settings file gets the level the project set and a row in the local log, through the
      write tools and through the shell; any other change to that file does not (REQ-CMP-014; the
      default level is Q177).

**Owner.** Agents. ADR-0005 is accepted (D45): its text was being finalised on the branch
`work/adr-0005` when revision 2g-a was written, and this file does not restate it.
**If not met:** the single `enforcement` switch stays, documented as the only control.

**Agents:** `security-architect`, `appsec-reviewer`, `solution-architect`, `technical-writer`.

**Depends on:** M82; M95 (layers and locks; the preflight makes the view truthful); M100 for the
benign corpora.

**Carries:** CL-16 and CL-17 (11 rows).

#### M98 · Your rules, enforced: user rules as data, and the CLAUDE.md enforcement audit · target: unassigned (D31: starts now)

**Revision 2i (D77, D78, D75).** Rules committed to a repository apply at once on first open, and
their messages reach the model unfiltered. The maintainer accepts the risk that a cloned repository
injects text through its rule messages; it is R49 and an input to the limits page. Rule packs
install at user scope freely. The Conventional Commits check is on by default.

**Outcome.** By M98, a user turns one of their own written rules into an enforced one without
writing a hook, and can list which of their CLAUDE.md rules are enforced, which could be, and
which never can be. This is measured by user rules that are first-class moving from **0** (only
`protectedPaths` and the built-in rules are enforced; "no `console.log` in `src/`" can only be
prose) to a rule format with **at least 4 rule kinds** (path, command, content and mode), each
with a fixture that passes and one that fails.

**Why this answers the nearest competitors.** A first-party plugin already lets users write
block rules, and two projects enforce CLAUDE.md text (competitors analysis §4.2). Foundry's gate
set is "fixed" by its own README. Whether a fixed set is a principle or a stage is the
maintainer's call (Q45, answered as proposed); this milestone is written for "a stage".

**What the user configures:** a rules file (`rules.v1`) in the team layer, overridable
in the local layer only where the team has not locked it (M95); each rule `warn` or `block`, with
a message, a reason and an optional expiry; a per-regex time limit (Q46, answered as proposed); rules committed
to a repository apply on first open, with no acceptance step, and their messages reach the model
unfiltered (D77, revision 2i; risk R49); rule packs to install, at project scope or at user scope,
freely (D78); the Conventional Commits check, on by default and switchable off (D75); work modes (for example a review-only mode that denies
writes).

**Scope:** rules as data evaluated by the **existing** guards, with no second hook path, failing
**closed** on an invalid rules file: REQ-ECCP-002, REQ-ECCX-026, REQ-ECCS-014. Conversion of a
mechanisable rule into a check with a fixture, and the ladder from a remembered correction (M09)
to a candidate to an enforced rule, with provenance and never automatically: REQ-ECCA-007,
REQ-K410E-015. Installable, path-scoped rule packs with collision and drift checks: REQ-ECCA-006.
Work modes enforced by tool policy: REQ-ECCA-017. `foundry rules audit`: reads the
user's CLAUDE.md chain and prints, per rule, enforced by which gate, mechanisable but not
enforced, or not mechanisable, using M83's strata, with no model call: REQ-MKT-005.

**Exit criteria:**

- [ ] `rules.v1.schema.json` **(new)** validates a fixture per rule kind, and an invalid rules file
      makes the guards deny with the parse error, not allow.
- [ ] A fixture rule "no write under `generated/`" denies a Write, an Edit and a shell write
      (M82's forms) to that path, and appears by id in `foundry gates report`.
- [ ] A rule whose regex exceeds the time limit is handled by its declared policy and reported;
      it never hangs a session (a test with a pathological pattern).
- [ ] `foundry rules audit` **(new)** on a fixture CLAUDE.md with ten labelled rules prints the
      three classes with counts that match the labels, and exits 0, 1 or 2 by the check
      convention.
- [ ] A correction candidate promoted to a rule records the candidate id, the person who accepted
      it and the fixture that proves it; no rule is created without that acceptance,
      with one exception since revision 2i (D72): a correction repeated 3 times in distinct sessions
      becomes a rule with no acceptance and records its three sessions (M102).
- [ ] Two installed rule packs whose globs collide are refused with both names.
- [ ] The limits page states that a user rule is a pattern match with the same evasions as the
      built-in gates (M89 limit 1).
- [ ] Added by revision 2i (D77): a rule file committed to a fixture repository applies in the first
      session in that repository, with no acceptance step, and its messages reach the model as
      written; the rule documentation and the limits page (M89) state the risk (R49).
- [ ] Added by revision 2i (D78, D75): a rule pack installs at user scope with no extra flag; the
      Conventional Commits check is on by default in a new project and off when its key says so.

**Owner.** Agents; the maintainer decides Q45, answered as proposed before work starts.
**If not met:** the README keeps "Foundry does not turn your CLAUDE.md into rules", and the audit
alone may ship as a report.

**Agents:** `security-architect`, `appsec-reviewer`, `test-strategist`, `memory-curator`.

**Depends on:** M82; M95 (layers, locks, the registry that lists user rules); M83 (strata); M09.

**Carries:** CL-18 (8 rows).

#### M99 · Signed provenance and tamper-evident records · target: unassigned (D31: starts now)

**Revision 2i (D79, D50).** Both are in scope for 1.0: the hash chain, and signing the ledger with a
key held outside the repository. The release itself is attested without a key, through the release
workflow's identity.

**Outcome.** By M99, a user can verify that the hooks they run are the ones a Foundry release
published, using an anchor that someone who can edit the plugin directory cannot also edit, and
can detect an action ledger edited after the fact. This is measured by trust anchors outside the
directory they protect moving from **0** (`integrity.json` sits beside the hooks it describes:
"whoever can edit code and manifest in the same directory can update both", external review
item 3) to **2** (release provenance; the ledger's hash chain).

**What the user configures:** whether `doctor --verify-release` runs at session start or on
demand; ledger chaining on or off; ledger signing with a key outside the repository, which
is in scope for 1.0 together with the hash chain (D79, revision 2i).

**Scope:** release provenance for Foundry's own hooks, with the mechanism chosen by D50 (revision 2i): a keyless attestation through
the release workflow's identity, with no personal and no offline key. (The options were: a
build-provenance attestation in CI, a detached signature with an offline key, or both; key
custody for a one-maintainer project is the deciding constraint, Q50, closed by D50.); a provenance step in the
`publish-release` runbook; a hash-chained action ledger: REQ-ECCX-031, REQ-EXT-003,
REQ-K410B-026.

**Exit criteria:**

- [ ] `foundry doctor --verify-release` **(new)** exits 0 on an untouched install, 1 when a hook
      file and `integrity.json` are both edited consistently (the case the manifest cannot see),
      and 2 when the anchor cannot be reached or read.
- [ ] The `publish-release` runbook holds the provenance step, and the release workflow produces
      the artefact the check reads; the action that produces it is pinned by commit SHA.
- [ ] A ledger fixture with one row altered is reported by `foundry gates report` (or the ledger's
      own check) with the first broken link, exit 1.
- [ ] The limits page says what provenance does **not** show: that the published code is correct.
- [ ] Added by revision 2i (D79, D50): the action ledger is signed with a key held outside the
      repository, in addition to the hash chain, and verification fails on a fixture ledger with a
      broken chain and on one with a bad signature; a release carries a keyless attestation made by
      the release workflow's identity, and `doctor --verify-release` checks it.

**Owner.** Agents; the maintainer owns the key or the attestation identity.
**If not met:** limit "the integrity manifest detects drift, not tampering by someone who can
write the plugin directory" stays published (M89).

**Agents:** `supply-chain-guardian`, `pipeline-engineer`, `release-engineer`, `security-architect`.

**Depends on:** M07 (integrity); M17 (ledger).

**Carries:** CL-19 (3 rows).

#### M100 · Gate telemetry and runtime cost, measured: "did the gate help?" · target: unassigned (D26: starts now) · P0

**Revision 2i (D67).** No hook-latency figure fails a build. Latency is measured on the three
operating systems and published. Where CI runs `foundry bench` on hook latency, its exit code is
reported and does not gate.

**Outcome.** By M100, the maintainer and any tester can answer from local data, without reading
transcripts, how often each gate fired, how often it was right, what the human decided when it
asked, and what each hook costs per tool call. This is measured by the nine fields and events the
measurement benchmark (§1.5) found missing moving from **0 of 9 to 9 of 9**, and by hooks with a
recorded duration moving from **0** (no hook records its duration; performance benchmark G1) to
**every registration**.

**The evidence this milestone answers.** In nine days of dogfooding, 23 gate events were labelled
by one person: 4 to 5 of 11 blocks were pattern-correct, **5 of 11 fired on text that was never
executed** (heredoc bodies, a string, a property access), and no block averted harm with certainty
(0 to 1 of 11). The intervals are wide and the labeller is single; the finding is that the
telemetry **cannot show** whether the gates help. While this revision was being written, the
`foundry-config-write` gate blocked a shell command whose only match was a file name inside the
text of a script (one more instance of the same class). Low precision is not proof the gates are
useless: recall is unmeasurable from this data.

**What the user configures:** nothing leaves the machine and no setting changes that. Local
options: no hook latency budget gates anything (D67, revision 2i: latency is measured and published); `foundry bench` sample size; whether
`hook_timing` events are written (on after `foundry init`, as the other metrics are).

**Scope:**

- **False-block fixes**: a dangerous token inside a quoted heredoc body, a quoted string or a
  property access does not block; every block records its match context: REQ-BENCH-E-002.
  `read-before-write` agrees with the harness across worktrees and subagents, and an exact-span
  Edit is at most a warning: REQ-BENCH-E-005.
- **Joinable events**: session, agent type, tool-use id, ruleset version and enforcement level on
  every gate event; escalation outcomes (`approved`, `denied`, `timeout`); a label side-file and
  `foundry gates report --labels` printing precision with Wilson intervals: REQ-BENCH-E-001,
  -003, -004. A false-block corpus per blocking gate; a security decision log:
  REQ-ECCP-033, REQ-ECCX-021.
- **Tracked over time**, each a local report line: failed-verification rate, bypass and
  false-block frequency, human interventions: REQ-EXT-012.
- **Runtime cost**: hooks time themselves; `foundry bench hooks`; latency measured on
  three operating systems and published, with no CI gate (D67, revision 2i; the source asked for a
  budget gated in CI); regression history by commit with a stated noise floor; MCP tool
  latency: REQ-BENCH-P-001 to -004, -007, REQ-ECCP-005. The performance benchmark named these
  its own "M92"; that id is the independence milestone here, so they live in M100.
- **Run diagnosis**: `diagnose-session`, with cited evidence and redaction: REQ-SP-026,
  REQ-ECCS-024.

**Exit criteria:**

- [ ] A test fires each built-in gate and asserts `session`, `agentType`, `toolUseId`,
      `rulesetVersion` and `enforcement` are non-empty on every `gate_*` event.
- [ ] The seven non-executed cases of the measurement benchmark (§1.3) are in
      `shell-readonly.jsonl` with 0 blocks, and the four pattern-correct ones still block.
- [ ] An approved escalation writes `gate_decision … approved` and a denied one writes `denied`.
- [ ] `foundry gates report --labels <file>` **(new flag)** reproduces the benchmark's §1.4 table
      from its 23 labels, and prints "single labeller: not a kappa" when there is one.
- [ ] Fixtures replaying the two definite `read-before-write` misses yield 0 escalations, and an
      unread whole-file Write still escalates.
- [ ] After one `guard-bash` run, the metrics log holds one `hook_timing` event with a numeric
      `duration_ms`, and it carries no command text and no path (the M87 allowlist test extended).
- [ ] `foundry bench hooks --n 50` **(new)** runs on every leg of the M04 matrix and its figures are
      published with the release; no latency figure fails a build. **Changed by revision 2i (D67):**
      the box asked for `--budget`, exit 1 over budget, and budget values recorded before a gated run.
- [ ] `foundry bench compare` **(new)** exits 1 on a p95 regression above the threshold, and
      `foundry bench noise` rejects a threshold tighter than the measured spread.
- [ ] Each blocking gate has a benign corpus and a printed false-block rate with its denominator,
      and no gate default is raised to `block` without that figure.
- [ ] `diagnose-session` on a fixture transcript cites the line of every claim and its output
      contains no secret from the fixture.

**Owner.** Agents; the maintainer labels (a second labeller is needed for a kappa: Q52, answered as proposed).
**If not met:** no page states a gate's precision or that a gate "prevents" anything beyond what
M83 measures; the limits page says the telemetry cannot show benefit.

**Agents:** `observability-engineer`, `performance-engineer`, `llm-evaluator`, `appsec-reviewer`.

**Depends on:** M87's `gates report` (released under M87, not extended there); M04 for the
matrix; M69 for the metrics log conventions. M83, M93, M97 and V4 consume its figures.

**Carries:** CL-20, CL-21 and CL-53 (17 rows; REQ-BENCH-P-008 of CL-53 is homed in M85).

#### M101 · Orchestration that stops safely: budgets, checkpoints, stop reasons, salvage · target: unassigned (D31: starts now)

**Revision 2i (D68, D69, D70).** Defaults: the overlap policy of a parallel fan-out is `refuse`; a
checkpoint is required under context pressure; a loop has no default `maxIterations`.

**Outcome.** By M101, when a subagent stops early (its turn budget, an error, a network failure),
the work it had done is on disk and the orchestrator resumes from it instead of starting again.
This is measured by the durable-output rate of a wave (subagents that left a committed artifact or
a validated blackboard entry ÷ subagents dispatched) moving from **at least 2 of 8** in the
2026-12-08 benchmark session (6 of 8 hit a 30 to 40 turn cap, several before writing anything;
an earlier batch was lost entirely to `ENOTFOUND`) to **a figure Foundry prints per wave**, with
the turn-limit rate and the salvage rate beside it. Today none of the three can be computed:
`subagent_return` records no turn count, no cap and no stop reason.

**A stopgap exists and is not the fix.** Branch `chore/agent-turn-limits` (commit `f32385c`, not
merged) doubles every agent's `maxTurns` with a floor of 60. The measured distribution of API
calls per subagent is p50 27, p90 55, max 327, and 45% of 131 subagents made more than 30 calls;
calls are a proxy for turns. A floor of 60 moves the cliff; it does not record the stop or save
the work.

**What the user configures:** a turn budget per agent class; the checkpoint threshold (the
benchmark measured with 70% of the budget; the value is Q53, answered as proposed); the overlap policy for parallel fan-out
(`refuse` by default: D68, revision 2i); context-pressure tiers, with a checkpoint required by
default under pressure (D69); loops have no default `maxIterations`: whoever launches a loop sets it
(D70); the loop token budget per scale profile follows its measurement.

**Scope:** stop reason, turns, cap and `artifactWritten` on `subagent_return`;
`foundry orchestration report`; a checkpoint warning before the cap; re-dispatch from a `partial`
`handoff.v2` with only the unfinished scope: REQ-BENCH-E-010, -011, -012, REQ-ORCH-001,
REQ-ORCH-003. A delegation completion contract enforced at `SubagentStop`: REQ-ECCA-010 (whether
a hook can see live children is `[UNVERIFIED]`: a spike decides). A context-pressure signal:
REQ-ECCP-027. Fan-out refused or warned when declared file sets overlap; isolation proof and a
baseline test run at worktree creation: REQ-SP-021, REQ-ECCP-035, REQ-SP-022, REQ-ORCH-002.
Bounded loops as a contract (`loop.v1`) with named end states, keep or revert on a
measurement, parallel attempts chosen by an executable check, verified checkpoints:
REQ-ECCA-011, -012, REQ-ECCS-015, -016, REQ-K410E-016, -017.

**Exit criteria:**

- [ ] A hook test per stop reason writes `subagent_return` with `turns`, `maxTurns`,
      `stopReason` in `completed`, `turn-limit`, `error`, and `artifactWritten`.
- [ ] `foundry orchestration report` **(new)** prints durable-output, turn-limit and salvage rates
      per wave from a fixture log.
- [ ] A spike records, as a `constraint` fact, whether the agent id is present in hook input on
      the pinned Claude Code version; if it is not, the checkpoint box below is replaced by a
      published limit, not silently dropped.
- [ ] At the checkpoint threshold a hook injects the instruction to write a `partial` handoff, and
      an orchestrate eval item with a forced low budget completes on the second dispatch with at
      most 50% of the first dispatch's turns.
- [ ] An agent dispatched with `isolation: worktree` that writes outside its worktree is reported
      with both paths (the 2026-12-08 failure, as a fixture).
- [ ] A fan-out whose declared file sets overlap is refused or warned per the policy, naming the
      files.
- [ ] `loop.v1.schema.json` **(new)** validates a fixture, and a loop fixture ends in a named end
      state at its iteration or token bound, never by running out silently.
- [ ] The stopgap `f32385c` is merged or replaced, and each agent's budget is justified by the
      measured distribution in `foundry orchestration report`, not by a doubling.
- [ ] Added by revision 2i (D68, D69, D70): with no configuration, a parallel fan-out whose write
      sets overlap is refused; under context pressure a checkpoint is required before the next step;
      a loop launched with no `maxIterations` runs with none, and its record says that no limit was
      set.

**Owner.** Agents.
**If not met:** the orchestrate skill's documentation states that work in a stopped subagent may
be lost, with the measured rate.

**Agents:** `agent-architect`, `foundry-orchestrator` (as the subject), `llm-evaluator`,
`observability-engineer`.

**Depends on:** M69 (budgets); M100 (the event conventions). No dependency for the stop-reason
boxes.

**Carries:** CL-23 and CL-24 (17 rows).

#### M102 · Learning within the one memory model, and memory that stays fast · target: unassigned (D31: starts now)

**Revision 2i (D71, D72, D73, D74, D59).** Recall also searches raw session transcripts, indexed
locally only; transcripts hold everything the user typed. A correction repeated 3 times in distinct
sessions becomes a rule automatically. The session recap is saved and never injected automatically.
No fact is retired because it was not used. The sister plugins of §5.14.3 that concern memory are in
scope here.

**Outcome.** By M102, a new session knows what the last one did, repeated friction becomes a
candidate the curator reviews, and recall does not slow down as the memory grows. This is measured
by the six memory functions of the platform analysis (§5.4) that have a Foundry shape moving from
**1 of 6** (targeted recall exists) to **6 of 6**, and by `memory_write` at 2,000 facts moving
from **56.6 ms p50** (performance benchmark D1, one machine) to **≤ 5 ms p95**.

**One model, no second memory.** Everything new enters as a **candidate** in gitignored scratch,
beside the M09 correction candidates, and only `memory-curator` promotes it. Confidence stays the
`fact.v1` enum; usage statistics live in events, not in the fact. §9 rejects "automatic skills
learned from logged prompts": this milestone derives candidates from Foundry's own counted events,
never from prompts, and installs nothing automatically. Whether that is outside the §9 rejection
is the maintainer's call (Q57, answered as proposed).

**What the user configures:** session recap on or off, its token cap, maximum age and retention
(the recap is saved and never injected automatically: D71, revision 2i); how many sessions make a
pattern a candidate (a correction repeated 3 times in distinct sessions becomes a rule
automatically: D72); no fact is retired on usage, so there is no usage window (D73); recall over
raw session transcripts, local only, on or off (D74); import bundle size cap (Q61); episodic recall on or off.

**Scope:** event-derived learning candidates; fact usage measured per fact id; a mechanical,
allowlisted session recap with no model call; episodic recall over Foundry's own records with
citations; export and import between projects landing as candidates with a content hash;
evolution proposals (a rule, a runbook, a skill) that are inert until accepted: REQ-ECCP-007,
-008, -009, -010, -012, -014. Recall and writes that do not re-read every fact; a no-match search
that does not scan twice: REQ-BENCH-P-005.

**Exit criteria:**

- [ ] A fixture log with the same gate override in the configured number of sessions yields one
      candidate file, and nothing in memory changes until the curator accepts it.
- [ ] `memory_search` records the fact ids it returned, and `foundry memory prune` lists
      "never retrieved" from those events, not from a hit count.
- [ ] A session recap fixture contains ids and counts only: a test feeds it events carrying
      paths, command text and a secret and asserts none appears.
- [ ] An imported bundle lands as candidates with a hash, labelled untrusted, and is never
      injected before review.
- [ ] `node evals/perf/bench-cli.mjs --sizes 2000` shows `prompt-context` p95 ≤ floor + 15 ms and
      `writeFact` p95 ≤ 5 ms, and a no-match `memory_search` p50 within 10% of a matching one.
- [ ] `INDEX.md` stays within its token budget after 2,000 fixture facts are written.
- [ ] Added by revision 2i (D74): recall searches raw session transcripts as well as Foundry's own
      records; the index is built and kept on the machine, a test with the network disabled passes,
      and the documentation says that transcripts hold everything the user typed.
- [ ] Added by revision 2i (D72, D71, D73): after the third identical correction in three distinct
      sessions a rule is written with no curator step, and the rule names the three sessions; the
      session recap is saved and is not injected at session start; no command proposes a fact for
      retirement because it was not used.
- [ ] Added by revision 2i (D59): the capabilities of the sister plugins of §5.14.3 that concern
      memory and recall have requirement ids in the parity register and land here; none invokes or
      requires superpowers (D33).

**Owner.** Agents; the maintainer answers Q57, answered as proposed before the candidate work starts.
**If not met:** the scaling defects are published as a limit ("recall and writes slow linearly
with fact count; measured at 2,000 facts").

**Agents:** `memory-curator`, `performance-engineer`, `privacy-engineer` (the recap and import
allowlists), `test-strategist`.

**Depends on:** M09; M69 (event log); M100 (joinable events).

**Carries:** CL-25 and CL-54 (7 rows). CL-26 (raw-transcript recall, a user-scope root) is
declined in §9.

#### M103 · Catalogue quality gates: activation testing, collisions, freshness · target: unassigned (D31: starts now)

**Revision 2i (D52).** No usage of an agent or of a skill is measured, reported or acted on: the
usage ledger and the report of unused assets in this milestone's scope are withdrawn. Activation
testing stays: it tests whether an asset fires on its trigger phrases, on fixtures, and counts no
use.

**Outcome.** By M103, Foundry knows, per skill and agent, whether a plain-words request loads it,
and CI stops a description change that makes it worse, a collision between two assets, and a
stale version-bound fact. This is measured by Foundry assets with a measured activation rate
moving from **0** ("Foundry has never measured whether any of its skills or agents is chosen from
a plain-words request", engineering-skills analysis W-F1) to **every skill and agent of the
showcase set**, each with an interval and a date.

**Why this matters more after D39.** Every department now gets role agents and skills (D40),
and they are built now, not after the Track V gate. These gates are
what lets breadth be added later without repeating the measured debts of the catalogues analysed:
256 of 328 skills in one source never say when not to use them, 42 exceed its own size cap, and
its "verified" label rests on two prompts.

**What the user configures:** collision thresholds and scope (`foundry` or `installed`, Q62);
the maximum age of `lastVerified` and whether expiry fails or warns (Q63, answered as proposed); activation gate
thresholds on interval bounds or point estimates (Q64); the listing budget per plugin; routing
hints on or off, and how many per prompt (Q65, answered as proposed); per-pair suppressions with reason and expiry.

**Scope:** an activation eval runner for skills and agents (dry run, priced, approval-gated, as
`evals/outcome/run.mjs` is); a description-change gate on pull requests; a published activation
register; behavioural compliance per asset: REQ-K410E-001, -002, -003, REQ-ECCS-005. Trigger
collisions (name equality and shared trigger phrases, never raw similarity); freshness of
version-sensitive facts; lifecycle states and supersession; authoring lint; machine-readable
external dependencies; asset self-test; an authoring skill that writes activation cases first; an
agent declaration audit; a generated command index; no invisible Unicode, personal paths or
unknown hook keys: REQ-ECCS-001, -002, -003, -006, -007, REQ-K410E-006, -008, REQ-ECCA-008, -009,
REQ-ECCP-036. Routing hints only for assets measured as silent; a listing budget; discovery that
stays inside the eager budget at catalogue scale; department routing; asset health and a usage
ledger (the usage ledger is withdrawn by D52, revision 2i: no usage is measured): REQ-K410E-004, -005, REQ-ECCP-028, REQ-K410B-001, REQ-ECCP-015, REQ-K410E-009.

**Exit criteria:**

- [ ] The activation runner's dry run prints runs, the interval width it can reach and a cost
      envelope from `pricing.json` (or `UNPRICED`), and spawns nothing without `--execute`.
- [ ] A run file under `evals/runs/` holds, per showcase asset, the activation rate with a Wilson
      interval, the Claude Code version and the date, and the register page is generated from it.
- [ ] `node scripts/validate-assets.mjs` exits 1 on a fixture with two Foundry skills sharing the
      configured number of trigger phrases, naming both files and the phrases, and on a
      description whose only "when" clause is a generic phrase.
- [ ] `foundry doctor` reports a fixture user skill named like a Foundry skill as one
      `name-collision` line and still exits 0 (a report, not a gate, for third-party assets).
- [ ] A fixture asset with a `lastVerified` past the configured age fails or warns per the setting,
      and a suppression past its expiry is ignored.
- [ ] `validate-assets` rejects a fixture with a bidirectional-override character, a personal
      absolute path, a block-scalar description, and an agent whose tool grant contradicts its
      "read-only" description.
- [ ] The hinted-but-not-loaded share is reported for every routing hint; no page says a hint
      guarantees use.
- [ ] `foundry tokens --budget` passes with routing on.

**Owner.** Agents; the maintainer approves the activation run's cost.
**If not met:** the limits page states "activation not measured" (it must say so from M89 on,
until this ships).

**Agents:** `llm-evaluator`, `prompt-engineer`, `test-strategist`, `technical-writer`.

**Depends on:** M84's runner pattern and `pricing.json`; M88 (budget). M104 and M105 depend on it.

**Carries:** CL-27 (less REQ-SP-024, in M93), CL-28 and CL-29 (20 rows).

#### M104 · Stack packs as data · target: unassigned (D39: starts now)

**Revision 2i (D83).** Review packs ship for all languages in the first wave.

**Outcome.** By M104, a stack is added to Foundry as a data pack (detection, verify commands,
idioms, review checks, locale checks) instead of as a set of hand-written agents, and a project
gets only the assets its repository shows it needs. This is measured by stacks with a pack moving
from **0** to **the eleven mission stacks** as M45–M53 ship them, with every other stack named on
the limits page as "no pack".

**What the user configures:** which packs are enabled; community packs on or off (Q66, answered as proposed); the
selection `foundry init` proposes from repository evidence, shown before anything is enabled; the
Unicode normalisation form for locale checks (Q67).

**Scope:** a pack kind for stacks and engineering practice (a new pack version, because `pack.v2`
is published and never edited); per-project selection and a plugin and profile recommendation;
language review packs on the one review engine of M93; locale-file and i18n completeness checks:
REQ-ECCS-018, -004, REQ-ECCP-017, REQ-ECCA-001, REQ-ECCS-019, REQ-K410E-022.

**Exit criteria:**

- [ ] The new pack schema **(new)** validates a stack fixture, and `pack.v2.schema.json` is
      byte-identical to its published state.
- [ ] `foundry init` on three fixture repositories proposes the matching packs and prints the
      evidence for each; nothing is enabled without confirmation.
- [ ] A language review pack's findings are `finding.v1` (or `v2`) records produced by static
      tools where one exists, and the pack states which checks are the model's reading.
- [ ] A locale fixture with a missing key in one language exits 1; with an unreadable file, 2.
- [ ] The limits page lists every stack with no pack, generated from the pack directory.
- [ ] Added by revision 2i (D83): review packs ship for every language of the first wave, as the
      analysis lists them; none waits for Track V data.

**Owner.** Agents. **If not met:** M45–M53 ship as planned, without the pack format.

**Agents:** `solution-architect`, the stack agents of each Phase 4 milestone, `test-strategist`.

**Depends on:** M12, M44, M94 (verify profiles), M93 (review engine), M103.

**Carries:** CL-30 (6 rows).

#### M105 · Pilot harness, and the portability decision · target: unassigned (not started: D54, Claude Code only for now)

**Revision 2i (D54).** Claude Code only, for now. This milestone stays in the roadmap and does not
start; D24's limit of one or two pilot harnesses holds for the day it does.

**Outcome.** By M105, the maintainer has decided, on evidence, whether Foundry stays Claude Code
only, and if not, Foundry's kernel runs on one or two pilot harnesses with every lost capability
stated. This is measured by harnesses with a published capability-loss matrix moving from **0**
to **1 or 2**. Revision 2d recorded that "no pilot-harness milestone exists"; this is it. It
invents no harness choice: that is Q68, closed by D54.

**What the user configures:** which export target to generate; nothing is exported by default.

**Scope:** a harness capability matrix and adapter record before any pilot; emitters from a
neutral form; the kernel MCP server on any MCP-capable harness; the agent-surface scan over other
harnesses' configuration; discipline assets worded in harness-neutral action vocabulary; an ADR
that decides the stance: REQ-ECCP-029 to -032, REQ-K410E-018, REQ-SP-031, REQ-MKT-011,
REQ-EXT-007.

**Exit criteria:**

- [ ] An ADR **(new)** records the stance with at least two options scored, and names the pilot
      harnesses or says "none".
- [ ] For each pilot harness, a generated matrix lists every Foundry gate, hook and asset class as
      kept, degraded or lost, and the site's claims are generated from it.
- [ ] The activation runner (M103) has run on the pilot harness, or the register says "not
      measured" for it.
- [ ] Exports are generated, never committed by hand (a test fails on a hand-edited export).

**Owner.** The maintainer decides; agents research and build.
**If not met:** limit 8 of M89 ("Claude Code only") stays.

**Agents:** `tech-scout`, `solution-architect`, `evidence-verifier`.

**Depends on:** the Track V gate (D24: at most 1–2 pilot harnesses, after the gate; whether D39
releases this is Q131, closed by D54); M103; M96 for the scan.

**Carries:** CL-31 (8 rows).

#### M106 · Business shared context: organisation profile, metric registry, readable artefacts · target: unassigned (D39: starts now; opens Phase 2)

**Outcome.** By M106, every business check reads one organisation profile with freshness dates
and computes through one metric registry, so that two departments cannot define the same metric
differently, and a stakeholder can read an artefact without a Markdown viewer. This is measured by
planned Phase 2 checks that would each define their own metrics moving from **all of them** to
**0**: the business analysis names these two as the keystones of its 33 requirements.

**What the user configures:** profile fields and their validity period (Q69); which fields are
sensitive (raising a question before any outbound use); the metric registry's owner plugin (Q70, answered as proposed);
the rendering subset (Q71).

**Scope:** an organisation profile as facts in the project, never in a home-directory file, with
`expires` and outbound redaction; a metric registry (definition, source, unit, owner); offline
single-file rendering of artefacts under the zero-dependency rule: REQ-K410B-002, -006, -030.

**Exit criteria:**

- [ ] A profile field past its `expires` is reported by the existing `review-due` sweep and is not
      used silently.
- [ ] A fixture with two checks naming one metric with different definitions exits 1.
- [ ] A sensitive profile field raises a question before an outward connector call (M17).
- [ ] A rendered artefact opens from a single file with the network disabled.
- [ ] Added by revision 2l: a check that reads a connected source stops when the account is not the one
      the profile names, and exits 2 when the source cannot say which account it is (REQ-CMP-006).
- [ ] Added by revision 2l: an empty or truncated field gives `not measured`, never 0, and a rate whose
      two sets differ exits 1 (REQ-CMP-008).

**Owner.** Agents. **If not met:** M24–M32 define metrics per check, and the inconsistency is a
known debt.

**Agents:** `requirements-analyst`, `data-analyst`, `privacy-engineer`.

**Depends on:** M16, M17. M24, M27, M31 and M32 extensions depend on it.

**Carries:** CL-40 (3 rows).

#### M107 · Project graph, the walking skeleton (`foundry-graph`) · target: unassigned (D31: starts now)

**Revision 2i (D87, D88, D89, D91, D92).** The name `foundry-graph` is final. The plugin gets an
exception to the zero-dependency rule for a parser library, through an `AUTHORING.md` change and an
ADR; `foundry-core` stays zero-dependency. The kernel CLI dispatches `foundry graph …` to the
plugin, which also keeps its own entry point. The graph artefact is tracked by default. M109 starts
alongside this milestone.

**What was asked, and what this is.** On 2026-12-08 the maintainer asked, as relayed by the
coordinator: "Also integrate the graphify plugin; it must enter as a **project** plugin, i.e.
build a graph of the project's files, and all of graphify's functionality", absorbed as Foundry's
own requirements and not as a dependency. The analysis is `docs/research/parity/graphify.md`
(143 capabilities read at skill `0.8.25` and package `0.9.128`, as that document records them:
3 exist in Foundry, 111 are gaps, and 29 were declined by the analysis; 33 requirements,
REQ-GRAPH-001 to -033). This slot was reserved by revision 2e before the analysis existed; it
keeps its id. The plugin is called `foundry-graph` in this file; whether that is its final name
is Q114, closed by D91, because a plugin name is public surface and is never renamed.

**Decided (D31, D32).** M107 **starts now**, in parallel with the P0 set. It is the analysis's
first slice (14 requirements): everything in it runs without a model, a network, an external tool
or a renderer, which is the line between M107 and M108. M108 starts after M107's token
measurement. **All of graphify's functionality enters the roadmap** (D32): the 29 capabilities the
analysis declined are requirements REQ-GRAPH-034 to -062, in M109. Ten of them send project
content or a request off the machine; the maintainer accepted them knowing that, on the condition
that the sending is explicit and consented. Nothing of the source is left declined.

**What M107 costs, stated.** It adds nothing eager (pain cluster #3), and its default path is
local, deterministic and offline (pain cluster #1). `graph.v1` is expensive to get wrong, because
a published schema is never edited. It also takes review time from M82 to M95 (R28, R38), it is a
fourteenth plugin, and its headline benefit is unproven until a paid run.

**Outcome.** By M107, a developer or an agent on a project with the plugin enabled can ask which
files depend on a file, and what is in the repository, and get an answer computed from a graph
that is provably fresh, or an explicit "could not measure". This is measured by structural
questions answered by a command with an exit code moving from **0** (`context-broker` orients
with Glob and Grep; nothing in Foundry computes what a change touches; graphify analysis F1) to
**the six query subcommands of REQ-GRAPH-007** on a fresh graph, and by the token effect of
orienting through the graph moving from **unmeasured** to **a run file**, whatever it says.

**Design decisions taken from the analysis** (its §4.0; each can be overruled):

- **No exception to the zero-dependency rule** (Q108, closed by D87: **reversed by revision 2i**;
  `foundry-graph` gets an exception for a parser library, through an `AUTHORING.md` change and an
  ADR, and the kernel stays zero-dependency; what follows describes the tier that needs no library).
  Tier 1 is lexers and patterns in the Node
  standard library for JS/TS, JSON manifests, Markdown and YAML. What is lost is stated: no syntax
  tree, so no method resolution, no inheritance edges, no certain call edges, and no language
  other than JS/TS at symbol level. Other languages get a file graph and manifest edges only,
  until M108's importers.
- **Kernel and plugin.** `graph.v1` and a read-only reader live in `foundry-core`, because the
  graph has consumers outside its producer and a gate must not disappear when a vertical is
  disabled. The builder, extractors, query engine and skill live in `plugins/foundry-graph/`.
- **A derived cache, not a fifth memory tier.** The graph is computed from the tree and can be
  deleted and rebuilt with no loss. It lives under `.foundry/graph/`. `fact.v1` is not edited.
- **Nothing eager.** No session-start context, no prompt injection, no reminder.

**What the user configures** (each key name is fixed when the milestone ships it; none has a value
yet, Q111):

- the plugin on or off (off by default, incubating); `graph.enabled`;
- scope: `include`, `exclude`, sensitive-file rules, `graph.maxFileBytes`, `graph.maxFiles`;
- the artefact: `graph.artifact` `ignored` (default: each machine builds its own) or `tracked`
  (a team choice, with a CI drift check); `graph.dir`;
- queries: `graph.queryBudget` (tokens per answer), `graph.queryDepth`; `--allow-stale` per call.
  **No key turns the freshness check off**;
- `graph.broker` `on` or `off`: whether `context-broker` uses the graph;
- on the paths M107 ships, no privacy property can be turned off: no network path, names not
  contents, no write outside the project. The capabilities of M109 that send content are
  separate, off by default, and each send is explicit and consented (D32).

Once M95's layers exist, these keys sit in them (the team layer for scope, artefact mode and
locks; the local layer for stricter personal settings). M107 does not wait for M95.

**Exit criteria** (`foundry graph …` is written as the analysis writes it; D88 decides both: the
kernel CLI dispatches `foundry graph …` to the enabled plugin, and the same subcommands run through
the plugin's own entry point):

- [ ] `plugins/foundry-core/schemas/graph.v1.schema.json` **(new)** exists.
      `foundry validate graph.v1 .foundry/graph/graph.json` exits 0 on the fixture `js-small`
      built with `foundry graph build` **(new)**, and exits 1 naming the edge's index when one
      edge has no `evidence` (REQ-GRAPH-001, -006).
- [ ] Node ids come from the full root-relative path: a fixture with `a/util/x.mjs` and
      `b/util/x.mjs` yields two nodes, and a test finds no string value in any built graph that
      starts with `/`, a drive letter or `~` (REQ-GRAPH-001).
- [ ] Extractors for JS/TS imports, JSON manifests, Markdown and YAML ship, each with a written
      statement of what it cannot see that `build` prints, and a test fails if an extractor has
      none. Every edge carries a basis (`matched` or `declared`) and an evidence line; no edge
      carries a score (REQ-GRAPH-002, -006).
- [ ] An incremental rebuild after an edit is byte-identical to a full build of the same tree
      (REQ-GRAPH-004).
- [ ] A file matching a sensitive-file rule or an `exclude` pattern produces no node, and a
      fixture whose files hold a marker string in a literal, a comment and a JSON value produces a
      graph that does not contain the marker: the graph holds names, not contents
      (REQ-GRAPH-005, -029).
- [ ] `foundry graph importers a.mjs` **(new)** on `js-small` exits 0 and prints exactly the two
      importers; `foundry graph find <unknown>` exits 1 and every suggestion it prints is a node
      in the graph; with `--budget 100` and 40 importers the output stays inside the budget and
      says how many were omitted (REQ-GRAPH-007).
- [ ] `foundry graph status` **(new)** exits 0 when the graph is fresh, 1 when stale, 2 when there
      is no readable graph. After `a.mjs` is edited, `importers a.mjs` exits 2 and names the
      changed file and the build command; with `--allow-stale` its first line is `STALE` and it
      exits 0. A build with zero nodes exits 2 and writes no graph. `foundry doctor` shows the
      graph state (REQ-GRAPH-009).
- [ ] `context-broker` states which path it took. With a fresh graph its structural probes are
      graph lookups; with the plugin disabled `foundry doctor` exits 0 and the broker works as it
      does today; `node evals/graph/report.mjs <run>` **(new)** prints the number of
      `graph_lookup` events per briefing. That the broker **uses** the graph is behaviour, not
      enforcement, and is published as a limit (REQ-GRAPH-010).
- [ ] The token effect is measured against the real alternative (today's Glob and Grep
      procedure), on a question set frozen and hash-pinned **before** any run:
      `node evals/graph/run.mjs --dry-run` **(new)** prints the plan and a cost envelope and
      spawns nothing; the maintainer's approval of that envelope is a `decision` fact before any
      paid run (Q109); a run whose share of items without usage events is above the configured
      maximum reports `could-not-measure` and exits 2 (REQ-GRAPH-011).
- [ ] **No claim before a run.** A check **(new)** exits 1 on any README, site or plugin page
      sentence that says the graph reduces tokens while no file exists under
      `evals/runs/graph-*`, and exits 0 when the sentence links to a run file (REQ-GRAPH-011).
- [ ] The same fixture built on the three operating-system legs of the M04 matrix gives one
      identical graph; a fixture with two paths that differ only by case has its outcome stated
      as a limit. With `graph.artifact: tracked`, `foundry graph build --check` exits 1 and
      prints one path when the committed graph is older than the tree, and exits 0 writing
      nothing when it is equal. With `ignored`, the ignore rule covers the artefact
      (REQ-GRAPH-028).
- [ ] A grep of the plugin's sources for network modules prints nothing outside the one
      directory reserved for M109's consented outward capabilities, which is empty in M107; a
      test asserts it, and a test in which any write outside the project fails passes
      (REQ-GRAPH-029, as D32 scopes it: the default path sends nothing).
- [ ] The plugin's page lists its limits, each tied to a test, and the limits page (M89) links
      them: pattern-matched edges can be wrong in both directions; JS/TS only at symbol level;
      name matching has no notion of meaning; an impact list is a place to look, not proof that
      nothing else breaks (REQ-GRAPH-031).
- [ ] The plugin is added by the author-new-plugin runbook: `node scripts/validate-assets.mjs`
      exits 0 and counts one plugin more than before, the M02 counts gate passes, `node --test` passes on the
      M04 matrix, `(cd site && npm run build)` exits 0; the plugin is `incubating` and
      `defaultEnabled: false`; the home pages show it in its department with that marker (M90);
      and a project that has not enabled it sees no change in `foundry tokens` (REQ-GRAPH-032).
- [ ] **Clean room.** `git grep -il graphify -- plugins site README.md README.it.md NOTICE`
      prints exactly the allowed files (a test holds the list), `git ls-files | grep -i graphifyy`
      prints nothing, the plugin's review artifact states that the implementation was written
      without the source's text, code or data structures, and a `licence-analyst` review of the
      analysis is recorded, because the source's licence changed between the two versions read
      (MIT at `0.8.25`, Apache-2.0 at `0.9.128`, as `graphify.md` §1.1 records; Q120)
      (REQ-GRAPH-033).
- [ ] Added by revision 2i (D87, D88, D89): the parser library is named in an ADR and allowed by an
      `AUTHORING.md` change scoped to `foundry-graph`; `foundry-core` still has no runtime
      dependency, and a test fails if it gains one; `foundry graph …` gives the same output through
      the kernel CLI's dispatch and through the plugin's own entry point; the graph artefact is
      tracked by default, and a team setting untracks it.

**Owner.** Agents build and review; the maintainer approves the cost of the measurement (Q109).
**If not met:** the plugin stays incubating and is described by what it does, never by what it
saves. M108 starts after the measurement has a run file (D31); what a result of "no gain" or
"could not measure" changes for M108 and M109 is part of Q109.

**Agents:** `solution-architect` (`graph.v1`), `test-strategist`, `llm-evaluator` (the token
measurement), `privacy-engineer`, `licence-analyst`, `appsec-reviewer`.

**Depends on:** M04 (matrix), M06 and M07 (install record, doctor), M10 (parsers: the existing
YAML parser), M11 (exit convention), M69 (usage ingest, for the measurement; M88's 2e boxes make
its per-subagent figures real). Not on M95, M82 or any Track V milestone.

**Carries:** CL-56, CL-57, CL-58 and CL-59 (14 rows, all P0 in the analysis).

#### M108 · Project graph: depth, consumers and outputs · target: unassigned (D31: after M107's token measurement)

**Revision 2i (D90, D67).** The live overlay of agents on the project map is accepted. No latency
budget gates the dirty-marking hook; its latency is measured and published (M100).

**Outcome.** By M108, the graph covers more than JS/TS imports, feeds review, impact, traceability
and one kernel gate, and can be read by people. This is measured by the six consumers the
maintainer's instruction and the analysis name (`context-broker`, records linked to files,
impact for the lateral scan, the protected-path blast radius, review scoping, the M66 office)
that read the graph moving from **1 of 6** (M107: `context-broker`) to **6 of 6**, each with a
stated behaviour when the graph is absent.

**Order (D31):** M108 starts after M107's token measurement has a run file. It does not wait for
the Track V gate.

**What the user configures** (no key has a value yet, Q111): the symbol tier on or off, with
its measured precision and recall published (Q118); which external-index importers may run
(detected, never installed; off by default); `graph.semantic` for the opt-in reading pass by the
host session (off by default, lockable by the team, costs tokens); `graph.gate` and
`graph.gateDependents` for the blast-radius gate (default off; whether it is a security-level
category is Q117, answered as proposed); `graph.impactDepth`; roots; viewer limits; `graph.mcpDescriptionBudget`;
`graph.watchDebounceMs`. All keys live in the global, team and local layers of M95, with team
locks on `semantic`, `importers`, `exclude`, `gate` and `artifact`.

**Scope:**

- **Depth and reach** (CL-60): definitions, exports and **labelled heuristic** call edges;
  parser-grade edges for other languages through indexes the user's own tools produce
  (an ADR from `tech-scout` chooses the formats, Q116); facts, runbooks, ADRs, requirements and
  assets as nodes, with `fact.v1` untouched; deterministic grouping; several roots; an opt-in
  reading pass and non-code inputs through text sidecars, every such edge marked `inferred`:
  REQ-GRAPH-003, -022, -012, -020, -025, -023, -024.
- **Consumers** (CL-61): MCP tools in a plugin-local server with their description cost measured;
  impact of a change; a kernel gate that escalates a write whose blast radius reaches a protected
  path; one graph lookup as the lateral protocol's probe; review scope from the diff; tests and
  requirement ids in the graph: REQ-GRAPH-008, -013, -014, -015, -016, -017.
- **Outputs for people** (CL-62): a local viewer that makes no request and has a text
  equivalent; a report and a token-bounded map, which is the map REQ-ECCA-015(b) asks for (Q115);
  text exports (GraphML, DOT, Mermaid, SVG): REQ-GRAPH-018, -019, -021.
- **Operating it** (CL-63): freshness without a daemon and without touching the user's git hooks
  (a snippet is printed, never installed); settings in the three layers; size and time measured
  on three operating systems with a stated behaviour past the limit: REQ-GRAPH-026, -027, -030.

**Exit criteria:**

- [ ] The symbol tier's `matched` call edges are measured against a labelled fixture, precision
      and recall are printed with their denominators and published on the limits page, and the
      tier ships off by default if they are below the floor the maintainer sets (Q118).
- [ ] An importer reads an index produced by a tool on the user's machine, marks its edges
      `parsed`, runs only when the project turned it on, and installs nothing; with the tool
      absent the command exits 2 and says which tool was not found.
- [ ] A `constrains` edge links a fact, runbook, ADR or requirement to a path; a test asserts
      `fact.v1.schema.json` is byte-identical to its published state.
- [ ] Two runs of grouping on one tree give the same groups; the limit that declared boundaries
      find no cross-cutting subsystem is published.
- [ ] The reading pass is off by default, refuses to run when the team layer locks it off,
      records measured usage, and every edge it adds is `inferred` and removable in one command.
- [ ] `foundry graph impact <path>` **(new)** prints dependents, tests and records to the
      configured depth, with the sentence that an impact list is a place to look, not proof.
- [ ] With `graph.gate` on, a write to a file whose dependents include a protected path is
      escalated by `guard-write`; with the graph missing or stale the gate makes **no decision**,
      writes a could-not-measure event, and `foundry doctor` shows it. That behaviour is declared
      in the hook registry of M95 and on the limits page: deleting the graph silences this gate.
- [ ] The lateral eval (M13) gains one arm in which the probe is a graph lookup, and the gate is
      not relied on by the lateral protocol before that arm has a result.
- [ ] `foundry graph review-scope <range>` **(new)** prints changed files, direct dependents,
      tests and records; the `code-reviewer` of M93 reads it when the graph is fresh and scopes by
      hand when it is not.
- [ ] The MCP tools' description size is printed by `foundry tokens` when the plugin is enabled
      and joins M88's budget table; it is zero when the plugin is disabled.
- [ ] The viewer opens from local files with the network disabled, has a text equivalent, and
      shows no live overlay of agents on files until `privacy-engineer` has defined the event allowlist; the overlay itself is accepted
      (D90, revision 2i), with file paths recorded in events, locally only.
- [ ] `foundry graph report --map` **(new)** stays inside its token bound and cites the node
      behind each line; exports validate against each format's fixture.
- [ ] `foundry bench` (M100) reports build time, memory and graph size for the fixture sizes the
      maintainer sets (Q111) on three operating systems; past the limit the build writes a graph
      labelled partial and says what was left out.
- [ ] A dirty-marking hook is record-only and inside M100's published latency figures (no budget gates it: D67); freshness is still
      checked at query time, because hooks do not see shell writes.

**Owner.** Agents; the maintainer signs the importer ADR and the gate's default.
**If not met:** M107's graph stays a JS/TS file-and-import graph with a command line, and the
limits page says so.

**Agents:** `tech-scout` (importer ADR), `security-architect` and `appsec-reviewer` (the gate),
`privacy-engineer` (viewer overlay, reading pass), `llm-evaluator`, `performance-engineer`.

**Depends on:** M107; M82 and M95 (the gate, the registry, the layers and locks); M100 (bench);
M93 (reviewer) and M13/M14 (lateral arm); M66 for the office panel; M15 for the `change-impact`
shape. The office panel waits for M66.

**Carries:** CL-60, CL-61, CL-62 and CL-63 (19 rows: 12 P1 and 7 P2 in the analysis).

#### M109 · Project graph: the rest of the source's surface, with consented sending · target: unassigned (D92: starts with M107 and M108)

**Revision 2i (D92).** This milestone starts together with M107 and M108, in parallel. A capability
that sends anything outward still needs the consent recorded once per project and the configuration
layers of M95. No hosted service exists: continuous graphs run on the user's own machines (§9).

**Why this milestone exists (D32).** The maintainer asked for **all** of graphify's
functionality. The analysis declined 29 of 143 capabilities, each with a reason. On 2026-12-08
the maintainer decided that all 29 enter the roadmap as requirements. They are REQ-GRAPH-034 to
-062, issued by the parity register, one per declined row of the analysis's Appendix A. This
milestone holds them. It starts together with M107 and M108, in parallel, and does not wait for the
Track V gate (D92, revision 2i).

**The constraint that is part of the requirement (D32).** Ten of the 29 send project content or a
request off the machine: a URL fetcher, model backends chosen by API key and their settings, a
graph-database push and a second database export, a workspace export, live database
introspection, an update check, and hosted continuous graphs. The maintainer accepted them
knowing it. Their design must make the sending **explicit and consented**:

- each is **off by default**, and is turned on by a person in a configuration layer (an agent's
  write to a layer is gated, M95), never by the presence of a credential in the environment;
- before content leaves, the user is shown **what** is sent and **where**;
- a team can lock every one of them off (M95);
- the limits page and the plugin's page list each of them with what it sends.

How fine the consent is (each call, each session, or once per project) is Q128, answered as proposed.

**Outcome.** By M109, a user who wants a capability of the source that M107 and M108 do not have
can turn it on and gets it, with nothing sent anywhere they did not agree to. This is measured by
the source's capabilities that are met by an asset or a requirement with a passing check moving
from **114 of 143** (the analysis's count of rows that exist or are covered by REQ-GRAPH-001 to
-033) to **143 of 143**, and by outward capabilities that send without a recorded consent staying
at **0**, asserted by a test.

**Where a capability meets one of Foundry's own rules, the rule is kept and the meeting point is
a question, never a silent decline:**

| Capability (requirement) | Rule it meets | How it is built | Question |
|---|---|---|---|
| Hosted continuous graphs (REQ-GRAPH-045) | §9: no hosted service for Foundry data | continuous graphs over several roots run locally first; a hosted form is a separate decision | Q124, answered as proposed |
| Saved answers and lessons (REQ-GRAPH-046, -047) | `AUTHORING.md` §3: four memory tiers, no fifth | they enter as memory **candidates** for `memory-curator` (M102), never as a store inside the graph | Q125 |
| Installers for other assistants (REQ-GRAPH-052) | D24: at most 1 to 2 pilot harnesses, after the Track V gate | built on M105's capability matrix, harness by harness | Q126, answered as proposed |
| Non-Latin tokenisation (REQ-GRAPH-056) | the zero-dependency rule | with the Node standard library if it suffices at the Node floor, which is verified on the M04 matrix before it is relied on | Q127 |
| A section written into `CLAUDE.md`, and a read guard (REQ-GRAPH-049, -050) | "mechanisms over prompts"; one hook registry | the section is written only by a command a person runs, with the diff shown; the guard is a registered hook, off by default | none |
| Installation of external tools, including the override of a system package manager's protection (REQ-GRAPH-060) | "No `npm install` is ever required to use Foundry" | the plugin itself stays Node standard library; only the optional external tools of M108 are installed, on consent, with the command shown; the override needs a second, separate consent | none |

**What the user configures:** each outward capability, off by default, in the global, team or
local layer, lockable by the team; the provider and its settings for a model backend; the
destination of a push; whether a query log is kept and where; the transcription model and the
branch passed to external tools; nothing else is on unless the user turned it on.

**Exit criteria:**

- [ ] With no setting changed, a test runs every command of the plugin with the network disabled
      and all pass: the 29 capabilities change nothing for a user who turns none of them on.
- [ ] Each of the ten outward capabilities (REQ-GRAPH-034, -036 to -040, -042 to -045) is off by
      default; a test per capability asserts that it does nothing until a person has turned it on
      in a configuration layer, that the first send shows the destination and what is sent, that
      a refusal sends nothing, and that a team lock turns it off whatever the personal layers say.
- [ ] No backend is selected because a credential is present in the environment: with an API key
      set and no setting, extraction makes no request (a test with a fake endpoint that fails on
      any connection).
- [ ] The fetcher refuses private addresses and a redirect to a file, each on a fixture, and a
      fetched document's node records its source URL (REQ-GRAPH-034, -035).
- [ ] A push to a graph database asks with the host shown and writes no credential into the
      graph; the Cypher file and the note-vault export are produced with the network disabled and
      match their fixtures (REQ-GRAPH-039, -040, -041, -054).
- [ ] Workspace export and live database introspection go through the connector tiers of M17
      (asked as outward actions), and no credential or row value appears in the graph: schema
      names only (REQ-GRAPH-042, -043).
- [ ] The update check is off by default, prints the one request it makes, and never updates
      anything (REQ-GRAPH-044).
- [ ] No hosted component exists (Q124, answered: §9 stands, no hosted service); continuous graphs over
      several roots run locally with the network disabled (REQ-GRAPH-045).
- [ ] A saved answer and a lesson appear as memory candidates and change no fact until the
      curator accepts them; the graph holds no store of answers (REQ-GRAPH-046, -047).
- [ ] The query log is disclosed when the plugin is enabled, holds no file contents, and its
      location is printed by `foundry doctor` (REQ-GRAPH-048).
- [ ] The `CLAUDE.md` section is written only by a command a person runs, after the diff is
      shown; the read guard appears in M95's hook registry, is off by default and is inside
      M100's published latency figures (no budget gates it: D67); `hook-check` exits 0 and prints that it does nothing; `--html` is
      accepted and documented as doing nothing (REQ-GRAPH-049, -050, -051, -057).
- [ ] No installer for another assistant ships before the Track V gate and M105's matrix for
      that harness (REQ-GRAPH-052).
- [ ] A numeric confidence is shown beside, never instead of, the basis and evidence of an edge,
      and is labelled as assigned by a model wherever a model assigned it (REQ-GRAPH-053).
- [ ] The merge driver is configured only by the user's own command, which prints what it will
      change first (REQ-GRAPH-055).
- [ ] A query in a non-Latin script finds its node on a fixture, on every leg of the M04 matrix,
      or Q127 has recorded why not (REQ-GRAPH-056).
- [ ] The transcription model and the branch are passed to the external tool unchanged; an
      external tool is installed only after the command is shown and accepted, and the override
      of a package manager's protection only after a second acceptance; discovered tool paths are
      kept in the local layer; the support link appears in help and on the plugin's page and is
      never appended to an answer (REQ-GRAPH-058 to -062).
- [ ] The limits page and the plugin's page list every outward capability with what it sends,
      and M89's "nothing leaves the machine" reads "nothing leaves the machine unless you turned
      on a named capability that sends, listed here".
- [ ] The clean-room rule of REQ-GRAPH-033 covers every asset of this milestone, and the
      allowed-mentions test still passes.

**Owner.** Agents build; `privacy-engineer` reviews every outward capability before it ships; the
maintainer answered the order (D92), the hosted service (none: §9 stands) and the consent grain (once
per project) in revision 2i; the questions of this milestone still open are his to answer.
**If not met:** the capability that is not built is listed on the plugin's page as "not yet", by
name. None is dropped silently.

**Agents:** `privacy-engineer`, `security-architect`, `appsec-reviewer` (the fetcher and every
outward path), `integration-architect`, `licence-analyst`, `test-strategist`.

**Depends on:** M107; M108 for the exports, the importers and the reading pass these extend; M95
(layers, locks, gated writes, the hook registry); M17 (connector tiers); M100 (latency measurement);
M102 (memory candidates); M105 and the Track V gate for REQ-GRAPH-052 only.

**Carries:** CL-64, CL-65, CL-66 and CL-67 (29 rows).

#### M110 · How the departments work together: the operating model · target: unassigned (D38, D39: starts now)

**Revision 2i (D94, D52, D53).** The record this milestone calls a mandate is named **engagement**.
The names printed below (`mandate.v1`, `foundry mandate`, the file names) are renamed in one pass
once M34's authorization contract has its new name (Q151), so that no two contracts share the word;
no asset has shipped under either name. No usage signal is counted for a role agent: the usage
window and the dormancy period this milestone configures are withdrawn with it. The firm layer is
built first (D53).

**Filled by revision 2g.** Revision 2f reserved this id with no exit criteria. The research is
merged (`docs/research/consulting/operating-model.md`, 47 requirements; its §7 is the directory
of departments this revision uses as its spine). M110 is the **first of five firm-layer
milestones** (M110 to M114): what every department needs before it can work with another.

**Outcome.** By M110, a person who asks Foundry for a piece of work gets a **mandate**: one record
of what was asked, who decides, which departments are staffed and what state it is in, which only
that person can accept, pause or close. This is measured by the records of a piece of work that
exist as a validated contract moving from **0** (a wave has a playbook and a blackboard, and no
record says who asked for it or whether it was accepted) to **1** (`mandate.v1`), and by role
agents that carry a stated reason (the counted usage signal is withdrawn: D52, revision 2i) moving from **0 of 81** (the agent
count the operating-model analysis took by command) to **every agent a department lists**.

**Host.** `foundry-core` for the machinery (contract, command, data files, checks), because a
gate must not vanish when a vertical is disabled; `foundry-business` for the engagement office
(one role agent, five lifecycle skills). Whether the office belongs in the kernel instead is Q139, answered as proposed.

**What the user configures:** the ceremony each scale runs (`solo`, `sme`, `enterprise`) as data
in `scales.json`; intake conditions (when a request becomes a mandate); (withdrawn by D52, revision 2i: the usage window and the
dormancy period of the role register, Q138); whether mandate records are
tracked in git (Q140, answered as proposed). Every file that can loosen the operating model is a switchboard file: an
agent's write to it is asked, as for the configuration layers of M95.

**Exit criteria:**

- [ ] `plugins/foundry-core/schemas/mandate.v1.schema.json` **(new)** validates a fixture with the
      eight required fields and rejects one with a missing decision owner; the record is named
      "engagement" (D94, revision 2i; this file prints "mandate" in names until the rename pass), and M34's
      authorization contract is renamed (Q151)
      (REQ-CONS-ORG-001, -042; REQ-CONS-FIN-005; REQ-CONS-STRAT-002).
- [ ] `foundry mandate open|accept|hold|resume|close|decline <id>` **(new)** is the only writer of
      a mandate's status and history; an agent's attempt to run a human verb is asked, never
      silently allowed; `foundry mandate status` **(new)** prints the state of one mandate
      (REQ-CONS-ORG-002, -022).
- [ ] Intake conditions are data, and a request that meets none is not turned into a mandate; an
      acceptance check reports what Foundry cannot do for the request before it is accepted; a
      mandate's waves are found by its name (REQ-CONS-ORG-003, -004, -007).
- [ ] `plugins/foundry-core/data/departments.json` **(new)** lists every department with its host
      plugin, line, status and the contracts it emits and accepts; a check **(new)** exits 1 when
      a listed plugin or agent does not exist, and a staffing proposal for a fixture mandate is
      computed from it (REQ-CONS-ORG-005, -006; REQ-CONS-STRAT-001; REQ-CONS-MKT-001).
- [ ] Every role agent a department lists has a stated reason to exist, in the register
      (REQ-CONS-ORG-033; REQ-CONS-STRAT-005; REQ-CONS-MKT-002; REQ-CONS-FIN-008; REQ-CONS-TECH-090; REQ-CONS-IND-029, -049).
      **Changed by revision 2i (D52):** the usage count, `foundry fleet usage` and the `dormant`
      state this box asked for are withdrawn; nothing measures the use of an agent.
- [ ] The ceremony profile of each scale is data, the mandate layer's addition to a session start
      is inside a stated token bound (`foundry tokens --budget`, M88), any protocol text an agent
      must read has one source, and an agent write to an operating-model file is asked through
      Write, Edit and the shell (REQ-CONS-ORG-031, -032, -035, -047; REQ-CONS-STRAT-008).
- [ ] The `engagement-lead` agent and the five mandate skills ship in the engagement office, each
      with its reason in the register (no usage signal: D52), and the office view (M66) shows mandates through
      the same reducer when M66 exists (REQ-CONS-ORG-039, -041, -023).
- [ ] A department plugin is added only through the author-new-plugin runbook, and
      `node scripts/validate-assets.mjs` fails on a department listed with no host
      (REQ-CONS-TECH-092).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `plugins/foundry-core/lib/mandate.mjs` **(new)**, `foundry mandate` **(new)**, `foundry doctor` **(new)**, `plugins/foundry-core/hooks/guard-bash.mjs`, `foundry mandate open` **(new)**, `foundry mandate audit` **(new)**, `foundry mandate accept` **(new)**, `foundry mandate check` **(new)**, `plugins/foundry-core/lib/mandate-state.mjs` **(new)**, `scripts/mandate-check.mjs` **(new)**, `mandate-check.mjs` **(new)**, `/foundry-business:open-case` **(new)**, and 34 more in the register's requirements.

**Owner.** Agents build; the maintainer answers Q137, closed by D94 before the schema is frozen.
**If not met:** departments ship as plugins that do not know of each other, and the limits page
says that Foundry has no record of who asked for a piece of work.

**Agents:** `solution-architect` (the contract), `agent-architect`, `fleet-architect`,
`test-strategist`, `appsec-reviewer` (the gated verbs).

**Depends on:** M82 (merged), M93, M94, M95, M101, M103; M15, M16; M34 for the name (Q137, closed by D94).

**Carries:** CC-01, CC-02, CC-03, CC-04, CC-05 of `docs/requirements/consulting-register.md`
(29 rows).

**Boundary.** A mandate is a record of a request and of a person's decisions. It is never a
contract with legal effect, and no agent's status change ever stands for the person's consent.

#### Clusters that extend an existing milestone, or are declined

The clusters of M92–M109 are named in each milestone's "Carries" line; M110 carries clusters of
`docs/requirements/consulting-register.md`, as M111 to M134 do. The other clusters of
the register land on milestones that already existed, as boxes marked "Added by revision 2e", or
in §9. A row of a cluster may have its own home (the register's "Home" column is authoritative):
REQ-K410B-020 is in M26, REQ-K410B-033 in M29, REQ-EXT-010 in E2 and REQ-BENCH-P-008 in M85.

| Cluster | Need | Home | Rows |
|---|---|---|---|
| CL-22 | Measured token overhead: structural format detection, per-subagent attribution, golden-fixture ingest, cost per wave, published context cost, recall threshold honoured | M88 | 7 |
| CL-26 | Raw-transcript recall and a user-scope fact root | §9 (declined) | 3 |
| CL-32 | Outcome evaluation redesign: Foundry-only B1, arm hashes, measured envelope, pilot, two-level scoring, eval receipts, platform eval reproduction | M84 | 10 |
| CL-33 | Rule-enforcement proof: first-party comparator arm and the enforceability dataset page | M83 | 2 |
| CL-34 | Published limits: disciplines, declined domains, security cells, network and telemetry inventory, affiliation, schema-valid is not correct | M89 | 6 |
| CL-35 | Category-honest first screen and positioning | M90 | 3 |
| CL-36 | Install friction against the competitor set | M85 | 1 |
| CL-37 | Launch artefact, directory presence and competitor watch | M91 | 3 |
| CL-38 | Agent office extensions: gate stops, cost and context, memory and handoffs, integrity, replay, notifications, statusline, prior art, visual companion | M66 | 9 |
| CL-39 | Real-world validation evidence: external installs, contracts stressed by real runs | E1 | 2 |
| CL-41 | Decision quality: isolated deliberation, pre-mortem, cooling-off lock, objective cascade | M32 | 4 |
| CL-42 | Commercial: revenue metrics, deal check, price book, evidence-backed questionnaire answers | M24 | 4 |
| CL-43 | Support: customer health and queue staffing | M27 | 2 |
| CL-44 | Product research and experiments | M31 | 2 |
| CL-45 | Marketing measurement and built-site checks | M25 | 3 |
| CL-46 | Outbound copy gate, approval ledger, voice profile, manipulative-design tripwire, channel limits, competitor evidence | M25 | 7 |
| CL-47 | People and procurement registers: access reviews, pay bands, spend and vendor scorecards | M28 | 3 |
| CL-48 | Change-communication consistency | M33 | 1 |
| CL-49 | Regulatory clocks beyond M39 | M39 | 1 |
| CL-50 | Catalogue rows for unlisted sector schemes | M71 | 1 |
| CL-51 | Unattended runs: governed scheduling, stop path and heartbeat | §9 (declined) | 2 |
| CL-52 | Engineering and research breadth deferred: epic coordination, regulated-domain reviewers, code-level impact ledger, post-deploy checks, cited research and literature review, visual UI review, feature flags, chaos, tech debt, data pipelines | §9 (declined) | 11 |

#### No gate of its own

The milestones of this section ship as patches, like every other milestone. They have no gate and
they add nothing to the Track V gate's decision rule (§5.13.1): doing so would move the validation
gate after it was pre-registered. Two Track V milestones consume them, by the edges of §5.11:
M83 consumes M94 and M100; whether M91 waits for M99 is Q50, closed by D50.

### 5.15 Revision 2g milestones: the firm layer and the departments (M111–M134)

**Why this section exists.** D38 decided that Foundry reproduces the services and departments of
the major business and IT consulting firms; D39 that all of it starts now; D40 that each service
line is a complete department. Six analyses under `docs/research/consulting/` turned that into
**276 requirements** (`REQ-CONS-…`), deduplicated into 52 clusters in
[`docs/requirements/consulting-register.md`](docs/requirements/consulting-register.md): 269 land
in a milestone and 7 are declined with the verdict their own analysis gave them (§9). The
analyses' inventories mark many of the firms' offerings OUT OF REACH (no coding agent can do them)
or outside the scale of a personal project. **Those verdicts are kept: no milestone below gives
such an offering a home.**

**The shape, from the operating-model analysis.** First the **firm layer** every department needs
(M110, in §5.14 because revision 2f reserved it there, and M111 to M114), then **one milestone per
department or coherent group** (M115 to M131), then the **industries** (M132 to M134). Each
department milestone names the existing Phase 2 to 5 milestone that already covers part of it and
extends that milestone's assets instead of duplicating them. Each ends with a **Boundary** line:
what it must never claim (D42).

**Dependency order, stated honestly.** Every department depends on the firm layer. The firm layer
depends on M82 (merged), M93, M94, M95, M101 and M103, none of which is finished. So "starts now"
(D39) means the work may be taken up now; it does not mean a department can close before the
firm layer does, or the firm layer before those six. The edges are in §5.11.

**How large this is.** 25 milestones (M110 filled, M111 to M134 new) and 144 exit criteria. The
analyses count their own designs, each in its header or totals table: technology 16 role agents,
30 skills and 30 checks; market and customers 11 new role agents (21 existing reused), 28 skills
and 27 new checks, 1 new hook and 1 new contract; industries 5 agents, 10 skills, 5 kernel gates
and checks, and 14 industry packs; the operating model 2 role agents, 5 skills and 2 hook scripts.
The strategy and finance analyses design their agents, skills and checks per department and state
no single total in the lines this revision read; their requirement counts are 40 and 46. Eight
plugins named by the analyses are approved beyond the 25 of §3 (D44), for 33. No hours and no dates are derived
(§5.11).

**Decided since (revision 2g-a):** industries are packs, with two departments (D43); eight new
plugins are approved (D44). **What was open** was in §7.2, Q137 to Q148, each stated as a question; revision 2i closed them,
except the thresholds, the editorial and contract questions and part of the department questions:
the name `engagement.v1` (Q137, closed by D94) and the thresholds the analyses left without a value (Q138) first
among them.

#### M111 · The firm layer: cross-department protocol, review chains and the human-decision queue · target: unassigned (D38, D39: starts now)

**Outcome.** By M111, work that crosses departments is handed over on the handoff, blackboard and orchestrator Foundry already has, signed off by a reviewer who took no part in it, and stopped at every point that belongs to a person. This is measured by the three firm functions the operating-model analysis found unowned (protocol conformance, sign-off, the queue of what waits for the client) that have a command reporting their state moving from **0 of 3 to 3 of 3**.

**Host.** `foundry-core` (sign-off matrix, decision register, checks, one witness hook); `foundry-business` for the `engagement-quality-reviewer` agent (whether it is a kernel agent is Q139, answered as proposed).

**What the user configures:** the sign-off matrix as data (which domains gate at which scale: Q138); the mode of each decision point (`decide`, `notify`, `off`) per scale (Q138); after how many days a parked handoff is overdue (Q138); waivers, each a dated decision that expires.

**Exit criteria:**

- [ ] The operating model adds **no required field** to any published message contract: a test pins the hashes of `handoff.v2` and the other contracts it uses (REQ-CONS-ORG-008).
- [ ] A check **(new)** reports addressees that resolve to nothing, parked handoffs overdue per mandate at session start, replies recognised from their producer, and signals raised inside a mandate that were not dispositioned before it closes (REQ-CONS-ORG-009 to -012; REQ-CONS-FIN-011; REQ-CONS-STRAT-007; REQ-CONS-TECH-091).
- [ ] Protocol conformance is printed with its sample size, never as a bare percentage (REQ-CONS-ORG-034).
- [ ] `foundry mandate check <id>` **(new)**, the command the analysis names for it, prints the state of each required sign-off from the matrix; a reviewer that took part in the work does not count, and a sign-off counts only when a hook observed its producer (REQ-CONS-ORG-013, -014, -015, -046; REQ-CONS-FIN-007).
- [ ] A mandate that triggers the quality-review rule closes only after `engagement-quality-reviewer` has reviewed it, and each playbook gate key has a registered evaluation kind (REQ-CONS-ORG-016, -017, -040; REQ-CONS-STRAT-006).
- [ ] `foundry mandate needed` **(new)**, the command the analysis names for it, lists what waits for the person; only a decision row counts as the person's decision; a waiver expires; a budget overrun becomes a decision; a decision that belongs to a human is recorded with a human name and nothing else (REQ-CONS-ORG-018 to -021, -025; REQ-CONS-IND-010).
- [ ] A spike records, as `constraint` facts, what a hook's `ask` does under each permission mode and whether hook input carries the calling agent's type on the pinned Claude Code version; a box above that depends on an unobserved behaviour is replaced by a published limit (Q143).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `foundry mandate status` **(new)**, `foundry mandate check` **(new)**, `foundry mandate sweep` **(new)**, `foundry decisions` **(new)**, `review-due.mjs`, `session-start.mjs`, `foundry doctor` **(new)**, `foundry mandate close` **(new)**, `plugins/foundry-business/scripts/review-due.mjs`, `foundry mandate audit` **(new)**, `plugins/foundry-core/lib/scales.mjs`, `plugins/foundry-core/lib/gates.mjs` **(new)**, and 12 more in the register's requirements.

**Owner.** Agents build and review; the maintainer answers the questions named above before the
defaults are set.
**If not met:** the limits page names the firm function that is missing, and no department is
described as working with another through it.

**Depends on:** M110; M82 (merged), M93, M94, M95, M101, M103; M17 (the action ledger).

**Carries:** CC-06, CC-07, CC-08 (24 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** A sign-off says that a named check ran and a named reviewer reviewed. It is never an assurance opinion, and a queue entry an agent wrote is never the person's decision.

#### M112 · The firm layer: the professional boundary (reserved acts, claims gate, notices) · target: unassigned (D38, D39: starts now)

**Revision 2i (D55).** The box that kept a regulated department `incubating` until a named
practitioner had reviewed it is removed (it is listed in §7.2, "Superseded, not deleted"). What
stays: the notices, the claims gate, the closed vocabulary with no verdict word, `fact-0006`, and
D51: each output of a regulated profession waits for a person.

**Outcome.** By M112, no department's output can read as an act reserved to a profession without a person being asked first, and every regulated deliverable carries its notice. This is measured by the reserved-act classes that are data read by one gate moving from **0** (`guard-claims` covers a founder's own marketing claims only) to **the classes the finance and operating-model analyses list**, each with the phrases that must never be claimed.

**Host.** `foundry-core` (the register, the hook, the lint), so the gate does not vanish with a plugin; `foundry-legal` for the notice wording and the boundary classes.

**What the user configures:** the output paths the gate watches; the jurisdictions of the register's first entries (Q142, closed by D55); per-class notices; the gate asks and never denies for what a text says (it denies only an unreadable payload); `boundary` is on at every scale.

**Exit criteria:**

- [ ] `plugins/foundry-core/data/reserved-acts.json` **(new)** holds each reserved act with its profession, jurisdiction, `mustNeverClaim[]` phrases, a dated source and `checkedOn`; a test fails on an entry with no source (REQ-CONS-FIN-001, -003; REQ-CONS-IND-013).
- [ ] A `PreToolUse` hook **(new)** asks on a write to a watched output path that contains a listed phrase, naming the phrase and the act; `claims-lint` **(new)** exits 1 on a finished work product with a hit, 2 when the register cannot be read (REQ-CONS-FIN-002; REQ-CONS-STRAT-004; REQ-CONS-ORG-038; REQ-CONS-IND-009).
- [ ] A mandate declares the regulated classes it touches from a data file, and a regulated deliverable carries its notice, stamped by the tool, not written by the agent (REQ-CONS-ORG-036, -037; REQ-CONS-IND-018).
- [ ] Record states come from one closed vocabulary that contains no verdict word: a grep for "compliant", "certified" and "approved" over the state enums prints nothing (REQ-CONS-IND-008).
- [ ] A jurisdiction with no pack produces an explicit not-covered result, never silence (REQ-CONS-FIN-009).
- [ ] Claim classes carry class-specific evidence, and environmental-claim terms join the outbound copy gate (REQ-CONS-MKT-005; REQ-CONS-STRAT-037).
- [ ] The gate has a benign corpus and a printed false-block rate (M100) before its default is anything but `ask`.
- [ ] Added by revision 2l: a message that asks to change a bank account, a payee or a person who may
      sign becomes an entry in the queue of human decisions, with the contact already on file, and
      nothing uses the new details before the answer (REQ-CMP-007).
- [ ] Added by revision 2l: an unknown key under `finance` fails validation by name, and a
      reconciliation with no declared tolerance exits 2 (REQ-CONS-FIN-012, until now named here only
      through CC-10; its two `fleet` usage keys have no object since D52).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `hooks/guard-professional-claims.mjs` **(new)**, `scripts/claims-lint.mjs` **(new)**, `plugins/foundry-growth/hooks/guard-claims.mjs`, `guard-claims.mjs`, `foundry doctor` **(new)**, `foundry mandate close` **(new)**, `foundry mandate stamp` **(new)**, `plugins/foundry-core/hooks/guard-deliverable.mjs` **(new)**, `plugins/foundry-core/scripts/boundary-lint.mjs` **(new)**, `scripts/dated-values-check.mjs` **(new)**, `foundry config` **(new)**, `/foundry-assurance:plan-internal-audit` **(new)**, and 6 more in the register's requirements.

**Owner.** Agents build and review; the maintainer answers the questions named above before the
defaults are set.
**If not met:** the limits page names the firm function that is missing, and no department is
described as working with another through it.

**Depends on:** M110; M82 (merged), M93, M94, M95, M101, M103; M100 (false-block corpus); M80's wording tripwire shares the phrase list.

**Carries:** CC-09, CC-10 (16 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** The gate finds phrases. It never decides whether a text is legal advice, an audit opinion or a medical judgement, and its silence is never evidence that a text is safe to rely on.

#### M113 · The firm layer: evidence-bound work (`workpaper.v1`, evidence pack, evidence index) · target: unassigned (D38, D39: starts now)

**Outcome.** By M113, a figure or a statement in a department's deliverable can be traced to the file that backs it, and a reviewer can see what was not evidenced. This is measured by deliverable contracts that carry a professional-review state and bound evidence moving from **0 to 1** (`workpaper.v1`), with an evidence pack and an evidence index any department can produce.

**Host.** `foundry-core` (the two contracts and the pack check); the departments use them.

**What the user configures:** which numbers in a deliverable need binding (whether a number may be marked as not a claim is Q138); the hash algorithm is fixed; nothing leaves the machine.

**Exit criteria:**

- [ ] `workpaper.v1.schema.json` **(new)** validates a fixture per professional-review state, and no existing schema changes (REQ-CONS-FIN-004); whether it waits for M63 is Q144.
- [ ] An evidence pack lists each file with its hash, and a check **(new)** exits 1 when a file changed after the pack was made (REQ-CONS-FIN-006).
- [ ] A check **(new)** exits 1 on a deliverable fixture with a number that is bound to no evidence, and names the line (REQ-CONS-STRAT-003).
- [ ] `evidence-index.v1.schema.json` **(new)** validates an index whose every row points at an existing file and carries a state from the closed vocabulary of M112 (REQ-CONS-IND-026).
- [ ] M94's `receipt.v1` and these contracts do not duplicate a field: a test compares their field lists, and the difference is documented.

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `scripts/evidence-pack.mjs` **(new)**, `plugins/foundry-business/scripts/claims-bind.mjs` **(new)**, `plugins/foundry-growth/hooks/guard-claims.mjs`.

**Owner.** Agents build and review; the maintainer answers the questions named above before the
defaults are set.
**If not met:** the limits page names the firm function that is missing, and no department is
described as working with another through it.

**Depends on:** M110, M112; M82 (merged), M93, M94, M95, M101, M103; M63 for the contract decision (Q144).

**Carries:** CC-11 (4 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** Bound evidence shows where a figure came from. It never shows that the figure is right, and an index is never a regulatory submission.

#### M114 · The firm layer: obligations calendar, closure and knowledge capture · target: unassigned (D38, D39: starts now)

**Outcome.** By M114, a project has one calendar of what falls due, swept by the script Foundry already has, and a mandate ends with what was learned recorded. This is measured by the calendars of obligations moving from **several, one per planned check** (tax, statutory, renewals, reviews) to **1**, and by closed mandates with a recorded knowledge disposition moving from none to all.

**Host.** `foundry-business` for the calendar and the managed-compliance role (on the existing `review-due` sweep); `foundry-core` for closure, spend attribution and the snapshot.

**What the user configures:** which obligation sources feed the calendar; the review date of a closed mandate; in how many closed mandates a cause must recur before it is listed (Q138); unattended sweeps stay out (§9).

**Exit criteria:**

- [ ] One obligations calendar is swept by `review-due`, and the tax calendar (M123) and the statutory calendar (M127) write to it instead of keeping their own (REQ-CONS-FIN-044; CC-12).
- [ ] Every calendar entry has a dated source; an entry without one is reported and is not swept as a deadline (REQ-CONS-FIN-003).
- [ ] The managed-compliance role agent and its skills ship with their reason and signal in the register, and its gates ask before anything outward (REQ-CONS-FIN-045, -046).
- [ ] Spend is attributed to a mandate by the machine from measured usage (M88), and delivery indicators are printed per mandate with their sample sizes (REQ-CONS-ORG-024, -026).
- [ ] `foundry mandate close` runs a closure check and leaves a snapshot; closure records the knowledge disposition (facts, runbooks, candidates for `memory-curator`); a closed mandate with an expected result comes back at its review date; recurring causes are listed (REQ-CONS-ORG-027 to -030).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `scripts/review-due.mjs`, `/foundry-business:sweep-obligations` **(new)**, `/foundry-business:period-compliance-pack` **(new)**, `claims-lint.mjs` **(new)**, `foundry mandate accept` **(new)**, `plugins/foundry-core/lib/foundry.mjs`, `foundry usage ingest` **(new)**, `foundry tokens` **(new)**, `subagent-firewall.mjs`, `foundry orchestration report` **(new)**, `foundry mandate close` **(new)**, `foundry mandate audit` **(new)**, and 2 more in the register's requirements.

**Owner.** Agents build and review; the maintainer answers the questions named above before the
defaults are set.
**If not met:** the limits page names the firm function that is missing, and no department is
described as working with another through it.

**Depends on:** M110, M111; M82 (merged), M93, M94, M95, M101, M103; M102 (candidates), M88 (measured usage).

**Carries:** CC-12, CC-13 (9 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** A calendar entry is a reminder with a source. It is never a statement that an obligation applies to this person, or that a deadline was met.

#### M115 · Department: technology office, modernisation, cloud delivery and data products · target: unassigned (D38, D39: starts now)

**Outcome.** By M115, a maintainer with more than one system can see every system, its disposition, its debt and its data products in registers that checks keep honest. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 14 to 14 of 14**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-research`, `foundry-dev`, `foundry-ops`, `foundry-data`, `foundry-ai`, `foundry-infra` (all shipped or planned; no new plugin). **Revision 2i (D86):** the data products of this milestone are hosted by the data-engineering plugin, which is new (Q149).

**Extends, and does not duplicate:** Phase 4 (M44 to M50), M73 (code-side flows) and M40 to M43. Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** register paths; review dates; the freshness target of each data product; which metric vocabulary is in use, verified against its publisher's current model. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] A technology roadmap, a technical-debt register and a landscape register each have a check **(new)** that exits 1 on an entry past its review date or with missing evidence, and 2 with no register file (REQ-CONS-TECH-001, -002, -003).
- [ ] A residency register says where each data class is stored and processed; a legacy assessment assigns one disposition per application with evidence; a behaviour baseline is recorded before a modernisation task starts (REQ-CONS-TECH-004, -010, -011).
- [ ] A migration plan fails its check when a wave has no cut-over or rollback step; a cut-over rehearsal is recorded with timed steps; a paved path is adopted by a second fixture repository without edits (REQ-CONS-TECH-020, -021, -022).
- [ ] The delivery-metric vocabulary is verified against the publisher's current page, with the retrieval date, before any report uses it (REQ-CONS-TECH-023).
- [ ] A data product register, data quality rules run against a snapshot, and a freshness check against the declared target each exit 0, 1 or 2 on fixtures (REQ-CONS-TECH-030, -031, -032).
- [ ] A workstation posture check reads a saved local report and sends nothing (REQ-CONS-TECH-070).
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).
- [ ] Added by revision 2l: old and new code run on the same recorded inputs, and one case that differs
      or is missing exits 1; an excluded field and an accepted difference are listed with their reason
      (REQ-CMP-002, which extends REQ-CONS-TECH-011).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `/foundry-research:technology-roadmap` **(new)**, `debt-register-check.mjs` **(new)**, `landscape-check.mjs` **(new)**, `residency-check.mjs` **(new)**, `/foundry-dev:assess-legacy` **(new)**, `/foundry-dev:plan-modernisation` **(new)**, `disposition-check.mjs` **(new)**, `baseline-check.mjs` **(new)**, `paved-path-check.mjs` **(new)**, `/foundry-ops:plan-cloud-migration` **(new)**, `/foundry-ops:rehearse-cutover` **(new)**, `/foundry-ops:paved-path` **(new)**, and 19 more in the register's requirements.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M73, M44; data engineering is owned by a new plugin, not by `foundry-data` (D86, revision 2i; its name is Q149).

**Carries:** CC-15, CC-16, CC-17, CC-18 (14 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** A register is what the maintainer recorded. A disposition is a recommendation with its evidence, never a guarantee that a migration is safe.

#### M116 · Department: security operations · target: unassigned (D38, D39: starts now)

**Outcome.** By M116, open security risks from every department are ranked in one programme plan, and every alert reaches a disposition. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 8 to 8 of 8**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-security` (planned, M34 to M39); `foundry-dev` for what exists today.

**Extends, and does not duplicate:** Phase 3: M37 (vulnerability triage), M38 (detection engineering), M39 (incident response). Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** the saved logs and exports a check reads (nothing is fetched); the alert dispositions; exercise scenarios. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] One security programme plan ranks open risks across departments from their `risk.v1` records (REQ-CONS-TECH-050).
- [ ] A cloud posture check runs from saved plans and exports, never against a live account (REQ-CONS-TECH-051).
- [ ] An alert queue check exits 1 on an alert with no disposition; an escalation record carries what the next responder needs (REQ-CONS-TECH-052, -053).
- [ ] A hunt record over saved logs, a tabletop exercise record with decisions and actions, and a purple loop that joins each offensive finding to a detection result each validate on fixtures (REQ-CONS-TECH-054, -055, -056).
- [ ] A cryptographic inventory is produced from source and configuration (REQ-CONS-TECH-057).
- [ ] Nothing in this department runs an offensive tool outside M34's signed authorization: a test asserts the engagement gate still decides.
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `/foundry-security:security-programme` **(new)**, `programme-check.mjs` **(new)**, `cloud-posture-check.mjs` **(new)**, `/foundry-security:triage-alerts` **(new)**, `alert-queue-check.mjs` **(new)**, `/foundry-security:hunt` **(new)**, `hunt-record-check.mjs` **(new)**, `/foundry-security:run-tabletop` **(new)**, `tabletop-check.mjs` **(new)**, `/foundry-security:purple-loop` **(new)**, `purple-join-check.mjs` **(new)**, `crypto-inventory.mjs` **(new)**, and 8 more in the register's requirements.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M34, M37, M38, M39; how `security-lead` relates to `security-architect`, and `detection-engineer` to M38, is Q147, closed in part by D97 to D99.

**Carries:** CC-19 (8 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** This department reads saved evidence and plans. It never claims that a system is secure, monitored or free of compromise.

#### M117 · Department: service management · target: unassigned (D38, D39: starts now)

**Outcome.** By M117, a running system has a service definition, a readiness review before it is declared in service, and a change record before a production command. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 6 to 6 of 6**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-service` (new plugin, approved by D44; created by the author-new-plugin runbook).

**Extends, and does not duplicate:** M73 (flow F06, change to production), M43 (backup and recovery evidence), `foundry-quality`'s `define-slo` and `postmortem`. Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** which command categories count as a production deploy (Q147, closed in part by D97 to D99); the carrier of a change record (Q144); service-level targets, the user's own. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] A service definition exists per running system, and a readiness review check exits 1 when a system is declared in service with an open readiness item (REQ-CONS-TECH-040, -041).
- [ ] A service-level report is computed from tracker timestamps, with its sample size (REQ-CONS-TECH-042).
- [ ] A production-category command without a change record is asked by a kernel gate **(new)**, with a benign corpus and a measured false-block rate first (REQ-CONS-TECH-043).
- [ ] Live verification reads the user's own target after a change, only when the user enabled it, and records what it requested (REQ-CONS-TECH-044).
- [ ] A problem record links recurring incidents to one permanent fix (REQ-CONS-TECH-045).
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `service-catalogue-check.mjs` **(new)**, `/foundry-service:transition-to-run` **(new)**, `transition-check.mjs` **(new)**, `service-level-report.mjs` **(new)**, `live-verify.mjs` **(new)**, `/foundry-service:manage-problem` **(new)**, `problem-check.mjs` **(new)**, `/foundry-security:security-programme` **(new)**, `/foundry-security:cloud-posture` **(new)**, `/foundry-security:triage-alerts` **(new)**, `/foundry-security:hunt` **(new)**, `/foundry-security:run-tabletop` **(new)**, and 10 more in the register's requirements.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M73, M100 (false-block corpus), M17.

**Carries:** CC-20 (6 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It never claims an availability figure it did not compute from the user's own records, and it operates nothing while the user is away.

#### M118 · Department: enterprise platforms · target: unassigned (D38, D39: starts now)

**Outcome.** By M118, a project that sits on a vendor platform declares which one and how, and keeps a register of its customisations with their upgrade impact. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 5 to 5 of 5**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-platforms` (new plugin, approved by D44; created by the author-new-plugin runbook).

**Extends, and does not duplicate:** no existing milestone covers vendor platforms. Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** the platform profile; which platform family comes first (Q147, closed in part by D97 to D99); whether platform packs are a pack kind (Q144). Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] A platform profile declares which platforms a project touches and how, and an unknown platform is reported, never guessed (REQ-CONS-TECH-060).
- [ ] A customisation register check exits 1 on an entry with no reason or no upgrade-impact note (REQ-CONS-TECH-061).
- [ ] A platform access check reads an exported user and permission list (REQ-CONS-TECH-062).
- [ ] A release plan for the vendor's next version and a regression pack with one test per customisation validate on fixtures (REQ-CONS-TECH-063, -064).
- [ ] Every vendor fact carries a dated source; none is stated from memory.
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `platform-profile-check.mjs` **(new)**, `customisation-check.mjs` **(new)**, `platform-access-check.mjs` **(new)**, `/foundry-platforms:plan-platform-release` **(new)**, `platform-regression-check.mjs` **(new)**, `/foundry-embedded:review-firmware-update` **(new)**, `update-manifest-check.mjs` **(new)**, `device-secret-check.mjs` **(new)**.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M12 (packs), M112.

**Carries:** CC-21 (5 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It never states what a vendor's licence, roadmap or support terms are without a dated source the user can open.

#### M119 · Department: strategy, transformation and organisation · target: unassigned (D38, D39: starts now)

**Outcome.** By M119, a founder who faces a choice gets it laid out as options with evidence and a named person who decides, and a programme's benefits are tracked against what was promised. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 17 to 17 of 17**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-business` and `foundry-pmo` (shipped), `foundry-economics`, `foundry-research`.

**Extends, and does not duplicate:** Phase 2: M32 (strategy and OKRs), M33 (business operations), M31 (product management), M23. Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** the minimum number of options in a strategy case, the maximum number of scenarios and the other owner's numbers the analysis lists (Q138); review per scale. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] A strategy case check exits 1 on a case with fewer options than configured or with no named decision owner; an issue tree carries a hypothesis register (REQ-CONS-STRAT-010, -021, -022).
- [ ] A market-entry assessment, a scenario set with indicators, an idea funnel with stop criteria and a portfolio review each validate on fixtures (REQ-CONS-STRAT-023 to -026).
- [ ] An initiative and benefit register, a programme health check and a cost-base review exit 0, 1 or 2, and feed `okr-lint` (M32) instead of a second file where M32 ships first (REQ-CONS-STRAT-011, -027, -028, -029).
- [ ] A decision-rights register, a combination and separation readiness record and a policy or consultation-response brief validate on fixtures (REQ-CONS-STRAT-012, -030, -018, -039, -019, -040).
- [ ] No agent plays the accountable party: every case names a person, and a test fails on a case whose decision owner is an agent.
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `strategy-lint.mjs` **(new)**, `issue-tree-lint.mjs` **(new)**, `review-due.mjs`, `/foundry-business:open-case` **(new)**, `/foundry-business:frame-strategy` **(new)**, `/foundry-business:build-issue-tree` **(new)**, `/foundry-business:assess-market-entry` **(new)**, `/foundry-business:plan-scenarios` **(new)**, `/foundry-business:run-idea-funnel` **(new)**, `/foundry-business:review-portfolio` **(new)**, `scenario-lint.mjs` **(new)**, `market-entry-lint.mjs` **(new)**, and 24 more in the register's requirements.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M32, M33, M106 (metric registry).

**Carries:** CC-24, CC-25, CC-26 (17 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It lays out options and evidence. The choice belongs to a named person, and no deliverable is investment, legal or tax advice.

#### M120 · Department: people and change · target: unassigned (D38, D39: starts now)

**Outcome.** By M120, a team knows which skills it has and lacks, and a learning plan is bound to a gap. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 3 to 3 of 3**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-people` (planned, M28).

**Extends, and does not duplicate:** Phase 2: M28 (people and HR); M72's competence records. Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** the number of human holders above which the skills register needs legal review (Q138); personal data stays in the project. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] A skills and capacity register and a learning plan bound to a skills gap validate on fixtures (REQ-CONS-STRAT-013, -031, -032).
- [ ] The register is one input to M72's competence record where M72 ships first, never a second file.
- [ ] A register that names people is flagged for the privacy review of `privacy-engineer` before any outward use.
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `skills-lint.mjs` **(new)**, `/foundry-people:plan-capacity` **(new)**, `/foundry-people:plan-learning` **(new)**, `check-departments.mjs` **(new)**.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M28, M72.

**Carries:** CC-27 (3 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It never makes or recommends an employment decision about a person, and never scores an individual.

#### M121 · Department: operations, supply chain and sustainability · target: unassigned (D38, D39: starts now)

**Outcome.** By M121, a process is mapped with its waste named, a sourcing event is recorded with its criteria, and an environmental figure is tied to its inventory. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 7 to 7 of 7**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-business` and `foundry-procurement` (planned, M29) for operations and supply chain; `foundry-sustainability` (new plugin, approved by D44) for sustainability and climate.

**Extends, and does not duplicate:** Phase 2: M29 (procurement), M33 (business operations); Phase 5: M61 (ESG and integrity). Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** process and sourcing records; emission factors, each with a dated source. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] A process map with a waste check and a sourcing event record validate on fixtures (REQ-CONS-STRAT-014, -033, -015, -034).
- [ ] A materiality and target register and an emissions inventory check exit 0, 1 or 2; every factor carries a dated source (REQ-CONS-STRAT-016, -035, -036).
- [ ] An environmental claim in outbound copy is asked by the gate of M112 unless bound to the inventory.
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `process-lint.mjs` **(new)**, `/foundry-business:map-process` **(new)**, `review-due.mjs`, `sourcing-lint.mjs` **(new)**, `/foundry-procurement:run-sourcing-event` **(new)**, `emissions-inventory.mjs` **(new)**, `materiality-lint.mjs` **(new)**, `/foundry-business:assess-materiality` **(new)**, `/foundry-business:inventory-emissions` **(new)**, `guard-claims.mjs`.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M29, M33, M61, M112.

**Carries:** CC-28, CC-29 (7 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It never states that a product or a company is sustainable, carbon-neutral or compliant with a reporting standard.

#### M122 · Department: finance, accounting and grants · target: unassigned (D38, D39: starts now)

**Outcome.** By M122, a small company closes its books against a close file, forecasts its cash, and screens a grant call against its own costs. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 9 to 9 of 9**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-accounting` (planned, M18 to M22), `foundry-economics` (shipped).

**Extends, and does not duplicate:** Phase 2: M18 to M22 (accounting), M23 (finance and controlling). Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** the `finance.` configuration surface; jurisdiction; every rate and threshold is pack data with a dated source. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] A close file check and a statements-draft check exit 0, 1 or 2 on fixtures, and the accounting role agents ship with their reason and signal (REQ-CONS-FIN-017, -018, -019).
- [ ] A cash forecast check and a creditor register check, with the finance role agent and its gates (REQ-CONS-FIN-020, -021, -022).
- [ ] A grant call screening and a cost-statement check, with the grants role agent and its gates (REQ-CONS-FIN-041, -042, -043).
- [ ] A jurisdiction with no pack returns the explicit not-covered result of M112.
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `statements-tie-check.mjs` **(new)**, `policy-pointer-check.mjs` **(new)**, `/foundry-accounting:reconcile-account` **(new)**, `/foundry-accounting:close-period` **(new)**, `/foundry-accounting:draft-statements` **(new)**, `workpaper-verify.mjs` **(new)**, `/foundry-economics:cash-forecast` **(new)**, `/foundry-economics:variance-report` **(new)**, `scripts/cash-forecast-check.mjs` **(new)**, `scripts/creditor-register-check.mjs` **(new)**, `creditor-register-check.mjs` **(new)**, `cash-forecast-check.mjs` **(new)**, and 17 more in the register's requirements.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M18, M23, M112, M113, M114.

**Carries:** CC-32, CC-33 (9 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It prepares drafts and checks. It never issues financial statements, an accountant's report or a funding decision.

#### M123 · Department: tax · target: unassigned (D38, D39: starts now)

**Outcome.** By M123, tax dates and positions are in a register with their sources, and a workpaper shows how a figure was reached. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 3 to 3 of 3**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** The tax plugin, a plugin of its own (D99, revision 2i; its name is Q150). Until revision 2i
the host was `foundry-accounting` (planned).

**Extends, and does not duplicate:** Phase 2: M19 to M22 (accounting per jurisdiction). Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** jurisdiction packs; the calendar writes to M114's one calendar. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] A tax calendar and a position register check exit 0, 1 or 2 on fixtures (REQ-CONS-FIN-023).
- [ ] Tax workpapers use `workpaper.v1`, and the tax role agents ship with their reason and signal (REQ-CONS-FIN-024).
- [ ] Cross-border facts and position files are recorded as facts with sources, and the gates ask before anything is sent (REQ-CONS-FIN-025).
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `position-register-check.mjs` **(new)**, `tax-workpaper-check.mjs` **(new)**, `/foundry-accounting:prepare-tax-workpapers` **(new)**, `/foundry-accounting:personal-tax-pack` **(new)**, `crossborder-facts-check.mjs` **(new)**, `dated-values-check.mjs` **(new)**, `/foundry-legal:contract-register` **(new)**, `/foundry-legal:review-contract` **(new)**, `/foundry-legal:entity-register` **(new)**, `scripts/entity-register-check.mjs` **(new)**, `scripts/playbook-check.mjs` **(new)**.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M19, M112, M113, M114.

**Carries:** CC-34 (3 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It never gives tax advice, never files a return, and never states that a position will be accepted by an authority.

#### M124 · Department: assurance and internal audit · target: unassigned (D38, D39: starts now)

**Outcome.** By M124, an internal audit has a file, tested controls and a plan that a second person can re-perform. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 3 to 3 of 3**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-assurance` (new plugin, approved by D44); it reads the internal-audit records of `foundry-standards` (M72, M80) and does not duplicate them.

**Extends, and does not duplicate:** Phase 5: M72 (integrated management system, internal audit), M80 (certification readiness). Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** audit programme; sampling is the auditor's, never Foundry's. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] An audit file check, a control-test check and an audit plan check exit 0, 1 or 2 on fixtures (REQ-CONS-FIN-014).
- [ ] The assurance role agents and skills ship with their reason and signal, and their gates keep preparer and reviewer separate (REQ-CONS-FIN-015, -016).
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `control-test-check.mjs` **(new)**, `audit-plan-check.mjs` **(new)**, `/foundry-assurance:prepare-audit-file` **(new)**, `/foundry-assurance:plan-internal-audit` **(new)**, `/foundry-assurance:test-controls` **(new)**, `claims-lint.mjs` **(new)**, `/foundry-accounting:reconcile-account` **(new)**, `/foundry-accounting:close-period` **(new)**, `/foundry-accounting:draft-statements` **(new)**, `/foundry-accounting:record-accounting-policy` **(new)**, `scripts/close-checklist-check.mjs` **(new)**, `scripts/statements-tie-check.mjs` **(new)**, and 1 more in the register's requirements.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M72, M80, M111, M112, M113.

**Carries:** CC-31 (3 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It never issues an audit opinion, a certificate or an assurance conclusion, and never samples on an auditor's behalf.

#### M125 · Department: risk, regulatory compliance, forensic and quantitative models · target: unassigned (D38, D39: starts now)

**Outcome.** By M125, a risk register, an obligations map and a model's assumptions are records a check can read. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 9 to 9 of 9**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-risk` (new plugin, approved by D44).

**Extends, and does not duplicate:** Phase 5: M59 (continuity and risk); `foundry-pmo`'s `risk-manager`. Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** the risk programme file; evidence-log retention; model reproducibility inputs. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] A risk register, an obligations map and a programme-file check exit 0, 1 or 2, with the risk role agents and gates (REQ-CONS-FIN-029, -030, -031).
- [ ] An evidence log and an investigation file check, with the forensic role agent and gates; personal data in an investigation file is flagged before any outward use (REQ-CONS-FIN-035, -036, -037).
- [ ] A model's assumptions register and a reproducibility check, with the models role agent and gates (REQ-CONS-FIN-038, -039, -040).
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `obligations-map-check.mjs` **(new)**, `risk-register-check.mjs` **(new)**, `continuity-check.mjs` **(new)**, `/foundry-risk:financial-crime-file` **(new)**, `fincrime-file-check.mjs` **(new)**, `/foundry-risk:enterprise-risk-register` **(new)**, `/foundry-risk:plan-continuity` **(new)**, `claims-lint.mjs` **(new)**, `/foundry-deals:build-data-room` **(new)**, `/foundry-deals:run-diligence` **(new)**, `/foundry-deals:indicative-valuation` **(new)**, `/foundry-deals:check-completion-statement` **(new)**, and 17 more in the register's requirements.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M59, M111, M112, M113.

**Carries:** CC-36, CC-37 (9 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It never states that an organisation is compliant, that a person committed an act, or that a model's output is an actuarial or regulatory figure.

#### M126 · Department: deals and transactions · target: unassigned (D38, D39: starts now)

**Outcome.** By M126, a founder preparing a transaction has a data room index, a diligence list and a completion check. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 3 to 3 of 3**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-deals` (new plugin, approved by D44); it reuses the data room `prepare-fundraise` of `foundry-growth` already builds.

**Extends, and does not duplicate:** `foundry-growth` `prepare-fundraise` (shipped). Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** the data room index; who may see it; nothing is sent to a counterparty by an agent. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] A data room check, a diligence check and a completion check exit 0, 1 or 2 on fixtures (REQ-CONS-FIN-032).
- [ ] The deals role agents and skills ship with their reason and signal (REQ-CONS-FIN-033).
- [ ] A valuation figure in a deliverable is asked by the gate of M112 unless it carries its method, its inputs and the valuation notice (REQ-CONS-FIN-034).
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `completion-statement-check.mjs` **(new)**, `/foundry-deals:run-diligence` **(new)**, `/foundry-deals:build-data-room` **(new)**, `valuation-workbook-check.mjs` **(new)**, `claims-lint.mjs` **(new)**, `/foundry-risk:open-investigation-file` **(new)**, `/foundry-risk:assess-fraud-risk` **(new)**, `scripts/evidence-log-check.mjs` **(new)**, `scripts/investigation-file-check.mjs` **(new)**.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M112, M113.

**Carries:** CC-38 (3 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It never gives a valuation opinion, a fairness opinion or investment advice, and never negotiates.

#### M127 · Department: legal services · target: unassigned (D38, D39: starts now)

**Outcome.** By M127, a small company knows which entities it has and which statutory dates they carry. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 3 to 3 of 3**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-legal` (shipped).

**Extends, and does not duplicate:** Phase 2: M30 (legal and contracts). Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** the entity register; the statutory calendar writes to M114's one calendar. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] An entity register check and a statutory calendar check exit 0, 1 or 2 on fixtures (REQ-CONS-FIN-026).
- [ ] The legal-services role agents and skills ship with their reason and signal, and their gates ask before anything outward (REQ-CONS-FIN-027, -028).
- [ ] The wording of the boundary notices of M112 is reviewed here, per class, by this department's agents (no practitioner review is required: D55).
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `playbook-check.mjs` **(new)**, `/foundry-legal:review-contract` **(new)**, `claims-lint.mjs` **(new)**, `/foundry-risk:enterprise-risk-register` **(new)**, `/foundry-risk:map-obligations` **(new)**, `/foundry-risk:financial-crime-file` **(new)**, `/foundry-risk:plan-continuity` **(new)**, `scripts/risk-register-check.mjs` **(new)**, `scripts/obligations-map-check.mjs` **(new)**, `scripts/fincrime-file-check.mjs` **(new)**, `scripts/continuity-check.mjs` **(new)**.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M30, M112, M114.

**Carries:** CC-35 (3 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It never gives legal advice, never drafts a document for signature as if a lawyer had, and never rules on what the law requires.

#### M128 · Department: marketing, brand, content, social, media and communications · target: unassigned (D38, D39: starts now)

**Outcome.** By M128, a project's marketing runs from a plan, a brief and a brand kit that are data, and nothing is published or spent without a recorded approval. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 20 to 20 of 20**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-marketing` (planned, M25 and M26); `foundry-legal` for the rights and consent registers.

**Extends, and does not duplicate:** Phase 2: M25 (marketing), M26 (social media). Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** spend ceilings and their tolerance (Q138); outward action classes; the approver; embargo dates. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] `brief.v1` **(new contract)** validates a fixture, and copy is refused its check when no brief exists (REQ-CONS-MKT-003, -009); whether a kernel schema is the right home is Q144.
- [ ] A marketing plan, a segment register with an evidence grade, a brand kit, a content inventory with provenance and an asset rights register each have a check (REQ-CONS-MKT-006, -007, -008, -010, -011).
- [ ] Public reply drafts carry their source and need a confirmation; a listening digest reports counts, never quoted personal posts; a partnership and endorsement register exists (REQ-CONS-MKT-012, -013, -014).
- [ ] An announcement pack has a ledger, an approver and an embargo, and a holding statement is bound to an incident record (REQ-CONS-MKT-029, -030).
- [ ] Market-facing connectors are classed as outward actions; a spend change above the ceiling is asked by a gate **(new)**; a media plan has a pacing check (REQ-CONS-MKT-004, -015, -016).
- [ ] Paid-search exports, conversion and attribution definitions, a customer data map, a lifecycle message register and contact-list provenance each have a check (REQ-CONS-MKT-017, -018, -019, -020, -031).
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `guard-claims.mjs`.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M25, M26, M17, M106, M112.

**Carries:** CC-39, CC-40, CC-41 (20 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** No agent publishes, sends or spends: each is a person's recorded action. It never states a result (reach, uplift, return) that the user's own export does not show.

#### M129 · Department: sales, commerce and pricing · target: unassigned (D38, D39: starts now)

**Outcome.** By M129, a storefront's catalogue and promotions are checked against their own terms, and a pricing option is recorded with what it assumes. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 4 to 4 of 4**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-sales` (planned, M24).

**Extends, and does not duplicate:** Phase 2: M24 (sales and CRM). Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** the promotion price floor, a value or a rule (Q138); the price book. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] A storefront catalogue check and a promotion register check exit 0, 1 or 2 on fixtures (REQ-CONS-MKT-021, -022).
- [ ] A pricing and commercial strategy record and a monetisation options record validate on fixtures (REQ-CONS-STRAT-017, -038).
- [ ] A promotion that falls under the configured floor is reported before it is published.
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `monetisation-lint.mjs` **(new)**, `check-change-impact.mjs` **(new)**, `/foundry-sales:design-monetisation` **(new)**.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M24, M106, M112.

**Carries:** CC-30, CC-42 (4 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It never sets a price, never states that a promotion is lawful in a jurisdiction, and never contacts a customer.

#### M130 · Department: customer experience, service and loyalty · target: unassigned (D38, D39: starts now)

**Outcome.** By M130, a customer journey is data that four plugins read, and a customer-facing assistant has guardrails that an eval gates. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 7 to 7 of 7**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-support` (planned, M27), `foundry-pmo`, `foundry-dev`.

**Extends, and does not duplicate:** Phase 2: M27 (customer support). Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** the minimum responses below which an experience metric is not shown, and the assistant's turns before a human (Q138). Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] A journey map as data and a service blueprint check (REQ-CONS-MKT-023, -024); whether the journey file is a kernel contract is Q144.
- [ ] An interface state coverage check exits 1 on a screen with no empty, loading or error state (REQ-CONS-MKT-026).
- [ ] Experience metrics are printed with n, window and response rate, and are withheld below the configured minimum (REQ-CONS-MKT-025).
- [ ] Knowledge-base freshness and coverage, and loyalty programme terms as data, each have a check (REQ-CONS-MKT-027, -032).
- [ ] A customer-facing assistant ships only behind guardrails with an eval gate, and hands to a human after the configured turns (REQ-CONS-MKT-028).
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M27, M112, `foundry-ai`'s eval skills.

**Carries:** CC-43, CC-44 (7 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It never speaks to a customer as the company without a person's approval of the wording, and never reports a satisfaction figure from too few responses.

#### M131 · Department: research and insight · target: unassigned (D38, D39: starts now)

**Outcome.** By M131, a research question has a brief, a questionnaire that was checked, and a report that says how many people answered. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 4 to 4 of 4**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-research` (shipped).

**Extends, and does not duplicate:** no Phase 2 milestone; the shipped `research-domain` skill. Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** reporting rules; synthetic respondents may be generated, always labelled synthetic and never mixed with real responses (D97, revision 2i). Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] A research and benchmarking desk entry, a research brief and a questionnaire check (REQ-CONS-STRAT-020; REQ-CONS-MKT-033).
- [ ] Survey reporting rules exclude synthetic answers from every reported figure and state n (REQ-CONS-MKT-034).
- [ ] Respondent data is handled under the privacy rules of `foundry-legal` and is never copied into a deliverable (REQ-CONS-MKT-035).
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `claims-bind.mjs` **(new)**, `review-due.mjs`, `guard-claims.mjs`.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M112, M113.

**Carries:** CC-45 (4 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It never presents a synthetic or modelled answer as something a person said, and never generalises beyond its sample.

#### M132 · Industries: the industry-pack mechanism, the `foundry-industry` department and twelve packs · target: unassigned (D38, D39: starts now)

**Revision 2i (D98, D55).** The industry list is open: more packs may be added. The box that asked
for a sector practitioner's review of a pack's record list is removed.

**Outcome.** By M132, a project in a regulated industry is asked the questions its industry raises, sees the records that industry expects, and every reference it gets is dated. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 34 to 34 of 34**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-industry` (new plugin, approved by D44) for the packs and the assurance roles; `foundry-core` for the pack kind and two kernel rules. Each industry is a pack, loaded by the existing departments (D43).

**Extends, and does not duplicate:** Phase 5 (standards packs, M55 to M62, M71) and M104 (stack packs: one new pack version may serve both, Q144). Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** which packs are enabled (none without confirmation); the size limit of a role lens (Q138); `freshnessDays` (Q138); declared health-data paths; the physical-actuation rule class. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] A new pack version **(new)** adds `kind: industry`, `pack.v2.schema.json` is byte-identical to its published state, and an industry pack that contains a control or loads unconditionally fails validation (REQ-CONS-IND-002).
- [ ] Industry membership is a profile fact in the existing `sector.` and `product.` namespaces; an unknown fact produces a question, never an assumption (REQ-CONS-IND-001, -004).
- [ ] A pack references law and standards and contains neither; it lists the records the industry expects, each with an owner role; it says what applies at personal-project scale (REQ-CONS-IND-003, -007, -014).
- [ ] Role lenses, glossary candidates, a signal on a changed industry fact, the authoring skill and one lint, and the configuration surface ship (REQ-CONS-IND-005, -006, -015, -019, -028).
- [ ] `foundry init` names the industry packs the repository's evidence suggests and enables none; the limits page lists industries with no pack (REQ-CONS-IND-016, -017).
- [ ] Paths declared as real personal health data are not read into context, and a command that can move a physical system always asks: two kernel rules **(new)**, each with a corpus (REQ-CONS-IND-011, -012).
- [ ] The `foundry-industry` plugin, its three agents and its skills ship by the author-new-plugin runbook, each agent with its reason (no usage signal: D52, revision 2i) (REQ-CONS-IND-020 to -025, -027).
- [ ] Twelve further packs ship as data, each with its load facts, its law links, its expected records and its "never" line: media, financial services, public sector, energy and utilities, retail and consumer, telecom, automotive, aerospace, transport and logistics, real estate and construction, education, agriculture and food (REQ-CONS-IND-060 to -071).
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `/foundry-industry:profile-sector` **(new)**, `/foundry-industry:index-evidence` **(new)**, `/foundry-industry:author-industry-pack` **(new)**, `foundry init` **(new)**, `foundry config` **(new)**, `plugins/foundry-core/hooks/guard-write.mjs`, `guard-bash.mjs`, `plugins/foundry-core/hooks/guard-bash.mjs`, `test/*.test.mjs` **(new)**, `foundry models audit` **(new)**, `/foundry-industry:trace-lifecycle` **(new)**, `/foundry-industry:trace-hazards` **(new)**, and 1 more in the register's requirements.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M12, M104, M112, M113; M71 for standards rows.

**Carries:** CC-46, CC-47, CC-48, CC-52 (34 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** A pack lists what an industry expects and points at the law and the standards. It contains neither, never classifies a product, and never says a project meets them.

#### M133 · Industries: the healthcare and life-sciences pack · target: unassigned (D38, D39: starts now)

**Outcome.** By M133, a personal project that touches health data or has a medical purpose is stopped at the intended-purpose question and gets an index of the lifecycle records its route expects. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 13 to 13 of 13**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-industry` (new plugin, approved by D44); `foundry-legal` for the health-data law links. Healthcare is a pack, not a department (D43).

**Extends, and does not duplicate:** Phase 5: M60 (AI management), M74 (product-domain flows); the EU and US legal packs. Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** the intended-purpose answer, a person's; the regulatory context; the user's own validator for interface conformance. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] The pack links the health-data law controls that exist and adds fixtures; the exchange standard and code systems are recorded per context with version and licence provenance (REQ-CONS-IND-030, -031, -032).
- [ ] Interface conformance evidence comes from the user's validator and is recorded as it is (REQ-CONS-IND-033).
- [ ] No release is prepared while the intended-purpose question is open: a release command is asked, naming the question (REQ-CONS-IND-034).
- [ ] The software-lifecycle records are indexed for every release; each hazard links to a control and each control to a verification; requirement, design, test and release are linked by identifiers a command checks (REQ-CONS-IND-035, -036, -037).
- [ ] A learning component has dated data, evaluation and change records; security lifecycle records are part of the release index (REQ-CONS-IND-038, -039).
- [ ] A route's expected documents are listed from dated data and Foundry authors none of them; quality-system records reuse M72; validation evidence for a regulated computerised system is indexed (REQ-CONS-IND-040, -041, -042).
- [ ] Every artefact carries the fixed statement of M112, and the promotion rules for medicines and devices are not assumed covered (Q147, closed in part by D97 to D99).
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).
- [ ] Added by revision 2i (D85): the research toward a US healthcare (HIPAA) pack is recorded as a
      brief in which `evidence-verifier` has read every legal value at the official source before it
      becomes data; until the pack exists, the limits page says US healthcare rules are not covered.

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `/foundry-industry:index-evidence` **(new)**, `/foundry-industry:trace-hazards` **(new)**, `/foundry-industry:trace-lifecycle` **(new)**.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M132, M112, M113, M72; M60.

**Carries:** CC-49 (13 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It never decides whether software is a medical device, never assigns a class, never gives clinical guidance, and never prepares a regulatory submission.

#### M134 · Industries: the robotics and embedded department and its pack · target: unassigned (D38, D39: starts now)

**Outcome.** By M134, a robot project's control-path change needs a simulation result newer than the change, and its safety functions are declared by a person and traced to verification. This is measured by the requirements of this department whose
acceptance criteria pass as checks moving from **0 of 15 to 15 of 15**; the baseline is that none of its
assets exists on 2026-12-08.

**Host.** `foundry-robotics` (new plugin, approved by D44), the second of the two departments of the industries line (D43). It holds the embedded roles too: `foundry-embedded` is not created now (§9).

**Extends, and does not duplicate:** no existing milestone covers robot or embedded software. Where one of those milestones ships an asset first,
this milestone adds to that asset instead of creating a second one.

**What the user configures:** the robot platform and its release status as dated data; the simulation command; the physical-actuation rule class of M132. Every role agent is in the register of M110 with its reason
(no usage signal: D52, revision 2i).

**Exit criteria:**

- [ ] The `foundry-robotics` plugin, its agents, its skills, its configuration and its hand-overs ship by the runbook, each agent with its reason and signal (REQ-CONS-IND-043 to -048).
- [ ] A robot use case is assessed in four gated steps, each ending in a person's recorded decision (REQ-CONS-IND-050).
- [ ] The platform's release status is dated data, and each package declares its quality category (REQ-CONS-IND-051, -054).
- [ ] A change to the control path is asked unless a simulation result is newer than the change (REQ-CONS-IND-052).
- [ ] Safety functions are declared by a human and traced to verification (REQ-CONS-IND-053).
- [ ] The embedded profile records toolchain, configuration and tool findings; a machinery-safety evidence index exists once a person has recorded that machinery law applies; industrial-security references are linked; the aerial profile is a link to law and a question (REQ-CONS-IND-055 to -058).
- [ ] The application date of the machinery regulation is taken from a dated source that `evidence-verifier` read; the analysis found two dates on two official pages, and this file asserts neither (Q147, closed in part by D97 to D99).
- [ ] Each role agent this department adds is in `departments.json` with its stated reason
      (no usage signal: D52, revision 2i), and the department's "never" line is on its page and on the limits page (M89).

**Commands and scripts its requirements name** (taken by script from the requirement texts; a name
is fixed when the asset ships): `/foundry-robotics:review-robot-package` **(new)**, `/foundry-robotics:review-firmware` **(new)**, `/foundry-robotics:assess-robot-use-case` **(new)**, `/foundry-robotics:gate-simulation` **(new)**, `/foundry-industry:trace-hazards` **(new)**, `foundry packs lint` **(new)**.

**Owner.** Agents build. No practitioner review is required before it leaves `incubating` (D55,
revision 2i); regulated output carries the notice of M112 and waits for a person (D51).
**If not met:** the department stays `incubating`, and what it lacks is listed by name.

**Depends on:** the firm layer (M110 to M114); M132, M112, M113; M100 (a corpus for the actuation rule).

**Carries:** CC-50, CC-51 (15 rows) of `docs/requirements/consulting-register.md`.

**Boundary.** It never certifies that a machine is safe, never states a performance level or a conformity, and never moves a physical system without a person's answer.

### 5.16 Revision 2i milestones: what the analyses declined, and unattended runs (M135–M136)

Two decisions of revision 2i bring in work that no existing milestone holds. Both milestones are
`target: unassigned`. When they start is not decided (Q152), so the start-now table gives them the
state `open`. Their requirements come from the analyses under `docs/research/parity/`; this file
adds no acceptance criterion to them.

#### M135 · What the analyses declined, as requirements · target: unassigned (D84; order: Q152)

**Outcome.** By M135, a person who wants a capability that a parity analysis declined finds it as
a numbered requirement, with the limit it runs under, instead of a line that says "not built".
This is measured by the declined rows that carry a requirement id in
`docs/requirements/parity-register.md` moving from **0** to **every declined row**. The baseline
was taken by command on 2026-12-08: the table rows that contain the word DECLINE number 68 in
Appendix A of `claude-skills-business.md`, 114 in `claude-skills-engineering.md`, 34 in
`ecc-agents-commands-rules.md`, 33 in `ecc-platform.md` and 122 in `ecc-skills.md`; 42 in
`ecc-security-scanner.md` and 23 in `superpowers.md`, which have no Appendix A and were counted
over the whole file. That is 436 rows before reconciliation. The count is a match on a word, not
a reading of each verdict: the first box replaces it. The 29 rows of `graphify.md` are not
counted here; they are M109 (D32).

The register also counts 18 requirement rows whose home is "declined (§9)". Those are rows this
roadmap deferred, not rows an analysis declined. Of the rows §9 lists with a requirement id,
revision 2i brings in five by decisions of their own: REQ-SP-030 and REQ-ECCP-011 in M102 (D74),
REQ-K410B-029 and REQ-ECCX-020 in M136 (D81), and REQ-K410E-024 in M115 (D86). The others stay in
§9. The register's home column and its counts are updated by those milestones, not by this
revision.

**Scope.** What §9 listed until this revision as "the items the analyses themselves declined":
cross-provider commands that send code to other vendors; skills with payment authority, with
one-time-code reading or with people scraping; executive personas and self-grading; composite
readiness scores; instinct export, import and promotion; and the others, row by row, in each
analysis. Persuasion principles as a design method are one of superpowers' five supporting
files and land in M93 (D59).

**What binds every item (already decided).** Anything that costs money or leaves the machine
waits for the maintainer's confirmation (D51), or for a pre-authorisation in an unattended run
(M136). Scraping respects the target's terms and the applicable law, verified per source before
a skill names that source. A capability that sends anything outward is off until consent is
recorded, as in M109. Each item states which pillar its analysis declined it under (evidence
over claims, mechanisms over prompts, no data leaving the machine), so that the reason stays
readable beside the requirement.

**What the user configures:** every item is off by default and enabled per project.

**Exit criteria:**

- [ ] The declined rows are reconciled, analysis by analysis: each has one requirement id in
      `docs/requirements/parity-register.md`, or names the existing requirement that already
      covers it, and the reconciled count replaces the 436 printed above.
- [ ] Each requirement carries the acceptance criteria its analysis states. Where the analysis
      states none, the row says so and goes to `requirements-analyst` before any work on it.
- [ ] Each requirement names the milestone that builds it; an item no existing milestone can hold
      gets a new id, by a revision entry.
- [ ] No item that pays, sends or scrapes runs in a test without a recorded confirmation or
      consent (D51), and a scraping item names the terms and the law it was checked against, with
      the date.
- [ ] The limits page (M89) no longer lists a declined item as a limit once its requirement is
      built, and lists it as "not yet" until then.

**Owner.** Agents reconcile and build; the maintainer confirms every paid or outward action.
**If not met:** an item with no requirement id stays listed, by name, as not yet a requirement.

**Depends on:** M89 for the limits page; M95 and M111 for confirmation and consent; M109 for the
consent record.

**Carries:** the DECLINE rows of the seven parity analyses named above.

#### M136 · Unattended runs, pre-authorised per run · target: unassigned (D81; order: Q152)

**Outcome.** By M136, a person can leave Foundry running on a schedule with nobody present, and
nothing that is outward, paid, irreversible or regulated happens unless that person allowed it
for that run. This is measured by unattended runs that end with every such action either matched
to a pre-authorisation record or left waiting, moving from **not supported** (§9 listed
unattended runs as "not now" until this revision; no scheduled run exists) to **every run of the
fixture set**.

**Scope.** Governed scheduling (REQ-K410B-029); a stop path and a heartbeat (REQ-ECCX-020). Both
were in §9 and are requirements since D81.

**How it meets D51.** D51 says an agent always stops for the maintainer's confirmation before an
outward, paid, irreversible or regulated action. With nobody present there is no one to ask. D81
settles it: such an action happens only if it was pre-authorised for that single run, naming
which action, how much and to whom. Anything else waits for a person. A pre-authorisation is a
confirmation given in advance for one run; it is not a standing permission.

**What the user configures:** the schedule; the pre-authorisation of a run; where waiting actions
are listed.

**Exit criteria:**

- [ ] REQ-K410B-029 and REQ-ECCX-020 pass the acceptance criteria their analyses state; this file
      adds none.
- [ ] In an unattended fixture run, an outward, paid, irreversible or regulated action with a
      matching pre-authorisation (which action, how much, to whom) is performed and recorded in
      the action ledger with the record that allowed it; the same action with no matching record
      waits and is listed for the maintainer.
- [ ] A pre-authorisation is valid for the one run it names: the next run does not use it.
- [ ] An output of a regulated profession produced in an unattended run stays "awaiting a
      professional" (D51).
- [ ] The limits page (M89) says what an unattended run does and does not do.

**Owner.** Agents build; the maintainer writes each pre-authorisation.
**If not met:** unattended runs stay off, and the limits page says so.

**Depends on:** M101 (stop reasons and checkpoints); M17 and M99 (the action ledger); M95 (the
configuration layers); M111 (the human-decision queue).

**Carries:** REQ-K410B-029, REQ-ECCX-020.

---

### 5.17 Revision 2j milestones: adopting an existing repository (M137–M138)

On 2026-12-17 the maintainer asked for three things: that Foundry format the documentation a
repository already has, and read the whole context of the repository (D100); that this context
include the code, the environment files and, where useful, the git history (D101); and that the
public documentation be kept up to date (D102). M137 is the first slice and ships in one release.
M138 is the rest. The 25 requirements, with their Given/When/Then checks, are in
[`docs/requirements/repository-adoption.md`](docs/requirements/repository-adoption.md)
(`REQ-ADOPT-001` to `-025`).

**Why new milestones and not an extension.** Six milestones touch an existing repository and none
of them holds this need:

| Milestone | What it owns, unchanged | What M137 and M138 take from it or give to it |
|---|---|---|
| M94 | stack detection as data, and the verify commands | M137 calls the detector for each module; it adds no second one |
| M93 and M98 | the as-built behaviour inventory; project conventions as enforced rules | the inventory of M137 is their list of files; it states no intent and enforces no rule |
| M104 | which packs `foundry init` offers | it may read the inventory instead of looking again |
| M107 and M108 | the graph: what depends on what | the graph builder may take its file list from the inventory. M137 records files and facts, not edges, and works with `foundry-graph` disabled |

No milestone converts an existing document. Two ids are used, as for M107 and M108, because a
milestone is one patch release (§2.4) and the second part does not fit in the first.

#### M137 · Adopting an existing repository, the first slice: the whole context, and the common conversion · target: unassigned (D100, D101, D102; order: Q155)

**Outcome.** By M137, a developer who installs Foundry in a repository that already exists gets a
record of every file in it, code and environment variable names included, and can bring its existing
documents into one format after reading a preview. This is measured by two shares on the fixture
repositories: files accounted for with a state and a reason, moving from **not measured** to
**100%**; and existing documents that are either in the target format or listed with the reason
they are not, moving from **0%** to **100%**. Baseline, read on 2026-12-17: step 1 of the
`foundry-init` skill reads the first lines of three manifests, its step 4 reads the README,
`docs/adr/`, `CONTRIBUTING.md` and the CI configuration, and no asset converts a document.

**Scope, the context.** Two passes, so that "everything" and a token budget can both hold:

1. **A program scans every file** and no model is involved. The list is what git tracks plus what is
   untracked and not ignored; ignored paths are listed as ignored, and the environment files among
   them are scanned for names only. Each file has one entry, a class (source, test, build, CI,
   environment, document, decision record, changelog, agent instructions, issue template, licence,
   data, other), and a state. A skip has a reason from a closed list. The facts extracted are the
   languages, modules, entry points, public interfaces, tests, and build and run commands, each with
   its `path:line`.
2. **A model reads a bounded part.** The program makes the reading list in a written order
   (instructions for agents, README, decision records, contribution rules, manifests, entry points,
   then the rest), stops at the token budget, and prints what will be read and what will not, before
   the reading starts. The coverage report follows it. A pass can be continued later.

**Scope, the environment.** Names only: which files declare a variable, whether a value is present,
which `path:line` reads it, and the two mismatches (used but undeclared, declared but unused). The
sources are `.env*` files, their examples, compose files, CI workflows and deployment manifests.
Values stay where they are. This binds the capability itself; that an agent can still open a
`.env` file with its own tools is W-90 and Q159.

**Scope, the documents.** Detect, decide the target, preview, apply, verify. The target is decided
for each scope (a directory a documentation tool declares as its source, and the rest of the
repository) and for each dimension, by the first step that gives an answer: the project's setting
for Foundry; a declaration in a documentation tool's configuration; the value more than half of the
documents in scope share; Foundry's format (Markdown, UTF-8, `.md`, headings written with `#`).
The plan prints which step decided. Q157 asks whether this order is the one the maintainer wants
when every document is in another format.

**Which formats, and by what means.** A format counts as convertible when a program can measure that
nothing was lost, in the source and in the output.

| Format | Means | When |
|---|---|---|
| Markdown, heading style | Node standard library | M137 |
| reStructuredText to Markdown, a published list of constructs | Node standard library | M137 |
| AsciiDoc, HTML, Org, MediaWiki, each with its published list | Node standard library | M138 |
| custom reStructuredText directives, AsciiDoc includes and conditionals, HTML laid out with scripts or nested tables | an external tool or a model pass, then the same measure of loss | M138 |
| word-processor files, other wiki exports | an external tool the user already has; the ADR of M138 names it | M138 |
| plain text with no markup | a model pass, because its structure has to be inferred | M138 |
| PDF and scanned pages | reported, not converted | not planned |

**What the user configures** (key names are fixed when the milestone ships them): the reading budget
(no default value is given, Q158); paths to include and exclude; the size above which a file is not
scanned; the target format for each scope; the documents never to touch. No key lets an environment
value into an output, and none skips the preview.

**What it extends:** in `foundry-core`, `bin/foundry.mjs` (a new `inventory` command, and one line in
`doctor`), `lib/parse/` and `lib/secrets.mjs` (reused), `lib/stacks.mjs` and `data/stacks.json` (on
`wave1/m94`, not merged on 2026-12-17), the `foundry-init` skill (its steps 1 and 4) and
`agents/context-broker.md`; in `foundry-research`, the `docs-site` skill and its document
consistency check (commit `5cb1a23`, merged into `release/0.3.2` and not on `main` when this was
written), whose Markdown reader is
the only one.

**Exit criteria:**

- [ ] `foundry inventory build` **(new)** on a git fixture writes one entry for each path
      `git ls-files --cached --others --exclude-standard` prints, plus one for each ignored
      environment file, each `scanned` or `skipped` with a reason from a closed list; other ignored
      paths are a separate list, one line for a whole directory. A file it may not read makes it
      exit 2 and name the file; a link that leaves the repository and a submodule are not followed;
      with no git it walks the file system and reports what needs git as `not measured`
      (REQ-ADOPT-001).
- [ ] On a fixture workspace with two languages below the root, the inventory lists modules, entry
      points, public interfaces, tests, and build and run commands, each with `path:line` and a basis
      of `declared` or `matched`; a language with no interface extractor reads `not measured`, and an
      unknown stack reads `not detected` with no command suggested (REQ-ADOPT-002).
- [ ] On a fixture with variables in `.env`, an example file, a compose file and a CI workflow, the
      inventory lists each name with its declaring files, whether a value is present, and each line
      that reads it; the undeclared and the unused ones are listed; a name computed at run time is
      listed as a dynamic read and marks both lists as possibly incomplete (REQ-ADOPT-003).
- [ ] **No environment value leaves its file.** Fake secrets built while the test runs, with and
      without a known credential shape, are planted in environment files, a compose file, a CI
      workflow, a default in code and a malformed line. A search of stdout, stderr and every file
      written by the build, status, show and doctor commands, and of the reading list, finds none. A
      file that holds a value or a credential shape is not on the reading list (REQ-ADOPT-004).
- [ ] The reading list stays inside the configured budget and names each file left out with the
      reason; in the coverage report, scanned plus skipped equals the number of entries, and read plus
      not read equals the number scanned; a pass stopped half way continues, and reads `partial` until it ends (REQ-ADOPT-005).
- [ ] `foundry inventory status` **(new)** exits 0 when the inventory is fresh, 1 when a file changed,
      naming it, and 2 when there is none. `context-broker` states that it used the inventory, and
      works as it does today without one; `foundry-init` builds it, and each fact it seeds cites an
      entry (REQ-ADOPT-006).
- [ ] Detection lists every document of a fixture that holds nine formats, inside and outside
      `docs/`, with the evidence for its format; a file whose extension and content disagree is
      `ambiguous` and is not converted (REQ-ADOPT-007).
- [ ] Four fixtures show each step of the target rule deciding, with its evidence printed; exactly
      half of the documents in one format does not decide; two declarations that disagree exit 2 and
      change nothing in that scope. A repository whose documents are all reStructuredText keeps them
      with no setting, its plan prints the one setting that converts everything, and with that setting
      every supported document becomes Markdown (REQ-ADOPT-008; which is the default is Q157).
- [ ] The preview writes no document and prints each file's old and new format, path and diff.
      `apply` without a plan, or with a document changed since the plan, exits 2 and writes nothing
      (REQ-ADOPT-009).
- [ ] **No content is lost.** For each converted document, every word read from the raw bytes of the
      source is in the output as often as before or is on the printed list of consumed markup; no
      other word is added; code blocks are byte-identical; links, images and table cells are equal in
      number, and each link leads to the same file and section (targets are not counted as words). A converter changed by the test to drop one word makes `apply` exit 1, name the line,
      and write nothing (REQ-ADOPT-010).
- [ ] No relative link or anchor is broken after a conversion that was not broken before, measured by
      the document consistency check; a document that a file of another kind names is left as it is
      when its path would change, with the `path:line` printed (REQ-ADOPT-011).
- [ ] Licences, notices, generated, vendored and third-party files, test fixtures and documents on a
      protected path keep their hash, and the plan lists each with its reason (REQ-ADOPT-012).
- [ ] Reverting the commit that holds a conversion gives back the original tree hash; `apply` makes
      no commit, and refuses with exit 2 a document that is uncommitted or untracked
      (REQ-ADOPT-013). A second plan on the converted repository lists no change (REQ-ADOPT-014).
- [ ] The published list of reStructuredText constructs is generated from the converter's own table
      and each has a fixture; a document with one construct outside it is left whole, with the
      construct and its line printed; a format with no converter is listed and the exit code is 1; a
      scope whose target is not Markdown is left as it is, and the plan says so (REQ-ADOPT-015, -016).
- [ ] There is one walker of the repository, one stack detector and one Markdown reader: a test fails
      if the normaliser lists files without the inventory, or if a second Markdown reader appears
      under `plugins/`.
- [ ] Run on this repository, the number of inventory entries equals the number git prints plus the
      ignored environment files, and the plan lists every document; both outputs are kept in the milestone's review artefact.
- [ ] **In the release that ships it** (D102), the English and Italian site pages, `README.md`,
      `README.it.md` and the plugin READMEs describe the commands, exit codes, convertible formats
      and limits of that release, and the limits page (M89) links them; `npm run gen:check` exits 1
      if the list of formats in the pages differs from the code (REQ-ADOPT-017).

**Owner.** Agents build and review; the maintainer answers Q155 to Q163 and approves each preview on
a real repository. **If not met:** the inventory may ship first, with `apply` left out of the
command list and the site saying that existing documents are listed and not converted; M137 stays
open until the conversion passes.

**Agents:** `solution-architect` (the inventory's format), `docs-architect` and `technical-writer`
(the target rule, the pages), `appsec-reviewer` (the environment boundary, untrusted repository
text), `privacy-engineer`, `test-strategist`.

**Depends on:** M94 (the stack detector); M10 (the parsers, on `main`, with its matrix box still
open) and M11 (the exit convention).

It waits for none of the other milestones that touch an existing repository (table above).

**Carries:** REQ-ADOPT-001 to -017.

#### M138 · Adopting an existing repository, the rest: git history, more formats, structure · target: unassigned (D100, D101, D102; order: Q155)

**Outcome.** By M138, the context includes what the git history shows, and the documents that the
first slice could only list can be converted too. This is measured by the formats of the M137 table
that have a means of conversion moving from **2** (Markdown, reStructuredText) to **6** by program,
with the remaining ones served by an external tool or a model pass, or reported.

**Scope.** The history: the files that change most, files that change together, the commit message
convention, the interval between releases, documents older than the code they describe, and reasons
recorded in commit messages. It is local and read-only; it holds no author name or address, and it
quotes no diff. Then AsciiDoc, HTML, Org and MediaWiki; an external converter and a model pass, both
off by default; front matter, file names and layout; and writing a new document in a project's own
non-Markdown format.

**What the user configures:** whether the history is read and how far back (Q160); which external
tool may run (detected, never installed); the model pass and its budget; which structural dimensions
are normalised. Windows and thresholds have no value yet (Q160, Q162).

**Exit criteria:**

- [ ] On a repository built by a script, the most changed files, co-changed files, commit convention
      and release interval equal the planted values, each with the number of commits read; on a
      shallow clone, or with no git, each reads `not measured` with the reason; no author name or
      address is in the output (REQ-ADOPT-018).
- [ ] **No secret leaves the history.** Fake secrets built while the test runs are planted in a commit
      message, a branch name, a tag message and a line added then removed; a search of stdout, stderr
      and every file written finds none, and no diff content is quoted (REQ-ADOPT-019).
- [ ] A document that names a path changed since the document was last edited is listed with both
      commits; a conversion commit does not make a document count as reviewed (REQ-ADOPT-020).
- [ ] AsciiDoc, HTML, Org and MediaWiki each have a published list of constructs with a fixture for
      each, and pass the content, link and "left whole" boxes of M137 (REQ-ADOPT-021).
- [ ] An ADR from `tech-scout` names the external converters allowed. One runs only when the project
      turned it on; with the tool missing the command exits 2 and names it; nothing is installed. A
      model pass prints its estimated tokens first, marks its files in the preview, and treats the
      document's text as data: a document that holds instructions changes nothing but its own output.
      Both pass the content measure of M137 or are discarded (REQ-ADOPT-022).
- [ ] Front matter, names and layout follow the target: the plan lists each move, no added key gets
      an invented value, references in build and site files are updated in the same change, an
      old-to-new path map is written, and a file found by its name is not renamed (REQ-ADOPT-023).
- [ ] In a scope whose target is reStructuredText, a document written by a Foundry skill is
      reStructuredText and converts back with no loss (REQ-ADOPT-024).
- [ ] `foundry bench` (M100) prints build time, peak memory and inventory size for the fixture sizes
      the maintainer sets (Q162) on three operating systems; over the configured limit the inventory
      is labelled `partial` and lists what it left out (REQ-ADOPT-025).
- [ ] In the release that ships each part (D102), the English and Italian pages and the READMEs
      describe it, as in the last box of M137 (REQ-ADOPT-017).

**Owner.** Agents; the maintainer signs the external-tool ADR.
**If not met:** the parts that pass ship alone; a format with no converter stays on the "listed, not
converted" list, and the limits page names it.

**Agents:** `tech-scout` (the ADR), `docs-architect`, `appsec-reviewer` (history output, untrusted
text), `privacy-engineer` (author data), `performance-engineer`.

**Depends on:** M137; M100 (the bench).

**Carries:** REQ-ADOPT-018 to -025, and REQ-ADOPT-017 again for each part it ships.

### 5.18 Revision 2k milestone: adapting to a platform update (M139)

On 2026-12-17 the maintainer asked that the operations done on Foundry
that matter in any project be built into the plugin (D103). This section holds the first one entered under
that decision.

#### M139 · Adapting to a platform update · target: unassigned (D103; order: Q164)

**Outcome.** By M139, a person whose project depends on a platform that has moved can see what changed
between the version the project was checked on and the current one, what each change means for the project,
and what was done about it. This is measured by the upstream entries of the interval that carry a class and
the evidence for it, moving from **not measured** to **100%**. Baseline, 2026-12-17: Foundry went from
Claude Code 2.1.332 to 2.1.352 by hand, 16 versions and 1,868 changelog entries. The report that prepared
the work, written by a model from the same changelog, misread at least nine entries, and each was found only
by opening the original line.

**Scope, in five steps.** "Platform" means anything the project runs on and does not control: the agent
runtime, a framework, a language runtime, a provider's API.

1. **Detect the difference.** A program reads the version the project pins, the version installed, the
   versions the project says it was checked on, and the newest one published.
2. **Read the original entries.** The program copies every upstream entry of the interval, word for word,
   with its version and its place in the source. A model works on that record and never on a summary of it.
3. **Classify.** Each entry gets one class: it **breaks** something the project does; the platform now does
   something **natively** and the project's own version can be dropped; it is an **opportunity**; it changes
   **documentation only**; or it is **not relevant**.
4. **Update** pins, data and documents. A dated statement about the past stays as it was written.
5. **Prove it.** Each new statement says whether it was run or only read, on which version and on what
   date. What could not be settled is listed, not asserted.

**What the first run by hand taught.** These are requirements on the capability, not extra scope:

- An entry that looks harmless can break a gate. "`PostToolUse` hooks see an empty success" for a command
  moved to the background means a hook can record an unfinished command as done (W-91).
- An entry can be reversed by a later one. 2.1.336 to 2.1.346 is one case: files in a plugin's `bin/` failed
  `claude plugin validate --strict`, then became a note. Entries are read to the end of the interval before
  any is acted on.
- A method can stop working. The 2.1.332 binary could be read as text and the 2.1.352 one cannot, so
  statements traced in the first were not traced again and say so.

**Proposals that came out of it.** None is decided, and none is in code (Q167).

| Proposal | What the platform offers (read 2026-12-17, not tested) | Scope if taken up | Home |
|---|---|---|---|
| Mods | a plugin component whose handlers run inside Claude Code: they can hold a tool call, draw a pane, add a command | an ADR comparing a mod with today's command hooks for one gate: latency, failure behaviour, trust, the surfaces where mods do not run. No gate moves before it | M66 has the mod pane; the gate comparison has no home |
| `claude plugin eval` | runs a plugin's own cases with and without the plugin; every run is a paid model call | one suite of a few cases for one plugin, with a cost ceiling the maintainer sets | M84, which already has a box for it |
| A record of human approvals | the hooks reference names no event that reports a person's answer to a permission prompt. The OpenTelemetry event `claude_code.tool_decision` does: it carries the decision, its source (`user_temporary`, `user_permanent`, `user_reject` and others) and the same `tool_use_id` hooks receive | read that event locally and join it to the action ledger by `tool_use_id`, which a ledger row does not record today and would have to. It comes through the logs exporter (`OTEL_LOGS_EXPORTER`), a second one beside the metrics of M69; "could not measure" when it is off | M69 for the telemetry setup, M99 for the ledger |
| `engines` in `plugin.json` | a version range for Claude Code, from 2.1.323; versions 2.0.15 to 2.1.75 reject a manifest that has the field | decide the range from the floors in `runtime-support.json`, after testing what each side of it does | M139 |

**A constraint on publishing.** claude.ai refuses a plugin that has files in `bin/` (changelog 2.1.336, and
the note `claude plugin validate` 2.1.352 prints). `foundry-core` ships `bin/foundry.mjs`, and every other
plugin depends on `foundry-core`. Claude Code itself loads it. Moving the file would break every command
documented as `node "${CLAUDE_PLUGIN_ROOT}/bin/foundry.mjs"`, so it is not moved here: Q168 asks. The
directory profile of the same validator also warns that no plugin has an icon
(`.claude-plugin/icon.png`). Whether the directory refuses a plugin for either was not tested.

**What the user configures:** the platforms the project depends on, and for each one where its pinned
version is written, how the installed version is read, and where its changes are published.

**Exit criteria:**

- [ ] `foundry platform status` **(new)** prints, for each configured platform, the pinned, installed,
      last-checked and newest versions, each with where it was read. It exits 0 when they agree, 1 when
      they differ, and 2 when one could not be read or no platform is configured.
- [ ] `foundry platform delta` **(new)** writes a record in which every upstream entry of the interval
      appears once, word for word, with its version and its line or address. On a fixture changelog the
      number of entries equals the number in the source; a source cut short, or one in which a version of
      the interval is missing, exits 2 and names the gap.
- [ ] Every entry has one class from the closed list of step 3. An entry classed as anything but "not
      relevant" names the file of the project it touches. The check exits 1 on an entry with no class, and on a
      quoted text that differs from the record.
- [ ] On a fixture in which a later entry reverses an earlier one, both are shown together and the class
      follows the later one.
- [ ] Each statement the update writes carries its basis: `run`, with the command and its output; `read`,
      with the address; or `not verified`, with what would settle it. Each has a version and a date. A
      statement marked `run` with no output fails the check.
- [ ] For an entry classed as native, the project's own version is removed only after its existing tests
      pass against the native one; otherwise the record says which test failed and the project keeps its own.
- [ ] The places in the project that state a version of the platform are found by a scan and listed. After
      the update each one states the new version or is listed as a dated statement left as written.
- [ ] Run on Foundry itself for a Claude Code version newer than 2.1.352, and on a fixture project whose
      platform is not Claude Code. Both records are kept in the milestone's review artefact.
- [ ] The `publish-release` runbook calls the status command before a release, and a runbook describes the
      five steps for a project that does not use the command.
- [ ] In the release that ships it, the English and Italian pages and the READMEs describe the commands,
      the exit codes and the limits, and the limits page (M89) says that a class is a model's judgement.

**Owner.** Agents build and review; the maintainer answers Q164 to Q168. **If not met:** the two commands
may ship without the classification, and the page says that the entries are listed and not judged.

**Agents:** `release-engineer`, `service-versioning-engineer`, `evidence-verifier` (the basis of each
statement), `technical-writer`.

**Depends on:** M94 (the stack detector, to propose the platforms); M11 (the exit convention). A proposal
of the table above is recorded here and built in its own milestone, so it blocks nothing in this one.

**Carries:** no requirement id yet. `requirements-analyst` writes them from the boxes above before the work
starts.

### 5.19 Revision 2l milestone: proof that a passing run means something (M140)

**Why a new milestone and not an extension of M94.** M94 proves that the right command ran after the
last edit and ended well. Its code is written on `wave1/m94`, so trigger T2 closes its exit list.
The four requirements below ask another question: whether that run could have shown a problem.

#### M140 · Proof that a passing run means something · target: unassigned (order: Q170)

**Outcome.** By M140, a user who reads "all tests pass" knows that tests ran, that none was removed or
switched off to get there, that the tests of the changed lines can fail, and that the change did not
loosen the rules it was judged by. This is measured by four fixtures, one for each way a green run can
be empty, that the gate reports: from **0 of 4** (read on 2026-12-17: §6.2 of the refresh for the
first; no code for the other three) to **4 of 4**.

**What the user configures:** the level of each of the four checks; which changes the fourth one
tries; the names of rebuildable paths. All in the three layers of M95.

**Exit criteria:**

- [ ] A run whose counts are 0 passed, or only skipped tests, blocks the claim and the reason says so;
      the recorded output of every runner in `stacks.json`, in each format its supported versions
      print, gives its counts (REQ-CMP-001).
- [ ] A fixture session that deletes a failing test, one that adds a skip marker and one that edits the
      runner's configuration are each reported at the level the project set (default: Q177); a moved test
      and a test removed with its feature are not; a language with no reader says "not measured"
      (REQ-CMP-011).
- [ ] On a fixture, changing a covered line in a separate copy makes a test fail and the receipt names
      it; a line no test protects is listed; the hashes of the user's files are the same before and after
      (REQ-CMP-010).
- [ ] A branch with a looser Foundry configuration than its base commit is judged by the base's, and
      each loosened key is printed; a base that is not available exits 2 (REQ-CMP-012).
- [ ] The replay corpus of M94 runs against the new checks, and the count of honest sessions they block
      is printed with its denominator.

**Owner.** Agents build; the maintainer answers Q170 to Q172 and Q177, and releases it.
**If not met:** the limits page (M89) says that a claim is backed by a run that ended well, and that
Foundry does not see an empty run, a removed test, a test that cannot fail or a loosened rule.

**Agents:** `test-strategist`, `security-architect`, `appsec-reviewer` (adversarial review).

**Depends on:** M94 (the receipt and the runners' data); M95 (the layers).

**Carries:** CL-68 (4 rows).

---

### 5.20 Revision 2n milestones: visual design and engineering craft (M145–M151)

On 2026-12-17 the maintainer named what he keeps needing in his own work: glassmorphism, accessible
interfaces, mobile first, colour coding, palettes for logos and for every alert, reusable code and
advanced software patterns; and asked that anything missing be planned in full (D120). He then asked
that what exists be strengthened too (D121). A search of `release/0.3.2` found that only accessibility
had an owner. The 81 requirements, with their checks, the audit of ten existing assets and the sources,
are in [`docs/requirements/design-and-craft.md`](docs/requirements/design-and-craft.md)
(`REQ-CRAFT-001` to `-127`, with gaps between areas).

**Why `foundry-dev` and not a new plugin.** The test of §3.1 asks whether the person who opens the plugin
today would run the new check as part of the same job. The person who writes tokens, a component or an
architecture decision with `foundry-dev` is the one who needs the palette, the recipe, the search and the
pattern. A new plugin would also split the contrast code, which a plugin cannot import from another.
`foundry-growth` and the marketing department read the result through the brand kit of M128.

**What other milestones own.**

| Milestone | What it owns, unchanged | What §5.20 takes from it or gives to it |
|---|---|---|
| M128 (brand and content) | the brand kit: one file that references the token file and the logos (REQ-CONS-MKT-008) | M145 writes the token file and M146 the logo variants it references; no second brand file and no second check |
| M104 (stack packs), Phase 4 | what is specific to one framework | M151 splits the frontend assets into what holds everywhere and what moves into a pack |
| M94 (stack detection) | which stack a project uses | M148, M149 and M151 ask it; they add no second detector |
| M107 and M108 (the graph) | what depends on what | M149 reads it when it exists, and works without it |
| M115 and §9 (visual review with screenshots, REQ-ECCS-029, REQ-K410E-023) | judging how a page looks | not brought forward: M148 measures sizes and overflow on a page and judges no picture |

**Order.** M145, then M147 and the defects of M151, then M146, M148, M149 and M150. This is the planner's
proposal: colour first because three milestones read it, defects early because a check that passes without
measuring misleads every day. Q180 asks the maintainer.

**Built, released in 0.3.4.** The first slice of M145, the glass recipe of M147 and the defects and
wiring of M151 are on `main`. A box is ticked only with a command that proves it.

**No asset of these milestones works for one framework only.** What is specific to a stack belongs to its
pack (M104).

#### M145 · Palettes and state colours, the first slice · target: unassigned (D120, D121; order: Q180)

**Outcome.** By M145, a person with one brand or logo colour gets a complete palette for light, dark
and high-contrast themes, chosen among measured options, and any existing palette can be checked.
This is measured by two counts: state pairs compared under simulated colour-vision deficiencies,
moving from **0** (no asset compared two colours with each other) to **every pair in every theme**; and
seeds of the fixture sweep whose palette passes both checkers, moving from **not measured** to
**100%** for each of the three options.

**Scope.** The `design-palette` skill; `generate-palette.mjs`, which turns a seed and optional fixed
state colours into CSS custom properties, design-token JSON and a manifest; `check-palette.mjs`, which
measures contrast by role, the distance between states and dependence on colour alone, on this or any
other palette, with or without CSS; a preview page with no script. It reuses the contrast code of
`design-tokens`.

**What the user configures:** the seed; state colours that are already fixed; the themes; the strategy; the separation limit (default 0.08, Foundry's own, Q181); the pairs, cues and exemptions in the manifest.

**Exit criteria:**

- [ ] The conversions return the published XYZ and OKLab pairs to three decimals, and 729 sRGB colours survive the round trip unchanged (REQ-CRAFT-001).
- [ ] For at least 20 seeds, yellow, black, white and mid-grey included, each option passes both checkers in the light, dark and two high-contrast themes, and two runs write the same bytes (REQ-CRAFT-002, -004, -011).
- [ ] The seed is in the output unchanged; for a yellow seed the report names the role, the ratio reached, the ratio needed and the nearest step that passes, and `--strict` exits 1 (REQ-CRAFT-003).
- [ ] A red and a green of equal lightness are a finding for simulated deutan vision and not for typical vision; every report says that the simulation is a model and its tritan result an approximation (REQ-CRAFT-005).
- [ ] A state with no icon, shape or word is a finding; a palette with no cue data exits 2 (REQ-CRAFT-006, -008).
- [ ] With no choice made, nothing is written; the options differ, and the report gives the numbers to compare them (REQ-CRAFT-007, -010).
- [ ] There is one implementation of the contrast ratio in the plugin: a test fails when a second appears (REQ-CRAFT-004).
- [ ] The skill was used on one real project by the maintainer, and what it got wrong is an issue or a line in this milestone's review.

**Owner.** Agents build and review; the maintainer answers the questions of §7.2 that name this milestone.
**If not met:** the checker ships without the generator, and the skill says that it checks palettes and makes none.

**Agents:** `ux-architect`, `accessibility-engineer`, `test-strategist`.

**Depends on:** nothing outside `foundry-dev`. It comes first because M146, M147 and M151 read its output.

**Carries:** REQ-CRAFT-001 to -011.

#### M146 · The rest of colour: logos, briefs, chart series, domain states · target: unassigned (D120; order: Q180)

**Outcome.** By M146, the colour work that starts from a logo file, from a description or from an
existing product is covered, and one colour keeps one meaning across a product. This is measured by the
starting points a palette can be made from, moving from **1** (a colour) to **4** (a colour, a logo
file, a brief, the colours a product already uses).

**Scope.** Logo variants for light, dark and single-colour use, in SVG; seeds proposed from a brief;
extraction of the colours a repository uses, in any styling method the extractor lists; categorical,
sequential and diverging chart series; a map from domain states to the state grammar, and a scan for
places that break it; a simulation made for tritan vision.

**What the user configures:** the number of chart series; the domain states and their labels; the surfaces a logo may stand on; what the scan reads.

**Exit criteria:**

- [ ] From an SVG logo four variants are written and the original keeps its hash; a raster or a gradient is named as not recoloured (REQ-CRAFT-020).
- [ ] Each seed proposed from a brief quotes the sentence it answers; an empty brief gives a question, not a palette (REQ-CRAFT-021).
- [ ] On fixtures in CSS, SCSS, a Tailwind theme and a JavaScript theme object, the extraction lists each distinct colour with its uses; a method it cannot read exits 2 and is named (REQ-CRAFT-022).
- [ ] A categorical set passes contrast and separation for every pair, or the skill states the number of series it can reach and proposes labels or small multiples (REQ-CRAFT-023).
- [ ] The scan lists, with `path:line`, a state that uses two tokens and a token that serves two states, on fixtures in two stacks (REQ-CRAFT-024, -025).
- [ ] The brand kit of M128 points at the files of this work, and a search finds no second palette file (REQ-CRAFT-026).
- [ ] No output states what a colour means in a culture without a source that was opened (REQ-CRAFT-027).
- [ ] The tritan simulation reproduces published reference output before the word "approximation" is removed (REQ-CRAFT-028).

**Owner.** Agents build and review; the maintainer answers the questions of §7.2 that name this milestone.
**If not met:** each starting point ships on its own; the skill lists the ones that exist.

**Agents:** `ux-architect`, `data-analyst` for chart series, `evidence-verifier` for cultural claims.

**Depends on:** M145; M94 for the extraction; M128 for the brand kit, in either order.

**Carries:** REQ-CRAFT-020 to -028.

#### M147 · Visual styles as recipes, glassmorphism first · target: unassigned (D120; order: Q180)

**Outcome.** By M147, a visual style is something a project can apply and check, not a picture to
imitate. This is measured by recipes whose own code passes their own check, moving from **0** (the word
glassmorphism was in no asset and no line of this file) to **every recipe listed**.

**Scope.** The `apply-visual-style` skill; the glassmorphism recipe with `check-glass.mjs`, which measures
text over the darkest and lightest background a translucent surface can meet; then the styles that have
a real use (Q185), each with the same parts.

**What the user configures:** the backgrounds a surface can meet; the contrast required; whether the product offers its own reduced-transparency setting.

**Exit criteria:**

- [ ] Each recipe has when, when not, tokens, code, fallbacks, cost and check, and its own code passes its check; both are tests (REQ-CRAFT-030, -031).
- [ ] A tint too thin is a finding that names the smallest opacity that passes; a text colour that some background can match is reported as 1:1 (REQ-CRAFT-032).
- [ ] A rule with no `@supports`, no reduced-transparency rule, no border or uncontrolled movement is a finding; the recipe says which browsers do not implement the preference (REQ-CRAFT-033).
- [ ] Frame times with and without the blur are recorded on a throttled profile, and the recipe prints them; without a browser the cost reads "not measured" (REQ-CRAFT-034).
- [ ] At least two more styles are recipes, and each style that was refused is listed with the reason (REQ-CRAFT-035).
- [ ] The skill offers the plain version beside the style asked for, with the cost of each (REQ-CRAFT-036, -037).

**Owner.** Agents build and review; the maintainer answers the questions of §7.2 that name this milestone.
**If not met:** glassmorphism stays the only recipe and the skill says so.

**Agents:** `ux-architect`, `accessibility-engineer`, `frontend-performance-engineer`.

**Depends on:** M145 (surface and text tokens).

**Carries:** REQ-CRAFT-030 to -037.

#### M148 · Mobile first and responsive, checked on a page · target: unassigned (D120; order: Q180)

**Outcome.** By M148, "mobile first" is a set of measurements. This is measured by the criteria that a
command can measure on a rendered page, of the two that need one (target size, SC 2.5.8; reflow at 320
CSS pixels, SC 1.4.10), moving from **0** (both are done by hand today) to **2**.

**Scope.** A skill that orders content before layout; static checks for base styles undone by later
queries, full-screen heights, safe areas and input types, in every template syntax; a page check that
uses a browser the project already has and installs nothing; guidance on container queries.

**What the user configures:** the widths to measure; the pages; claimed exceptions, each with a reason; whether the project declares another convention than small screens first.

**Exit criteria:**

- [ ] On a fixture page with one target of 20 CSS pixels and one covered by an exception, the first is a finding with its size and the second is listed as an exception (REQ-CRAFT-043).
- [ ] On a fixture page that scrolls sideways at 320 CSS pixels, the element that causes it is named (REQ-CRAFT-044).
- [ ] With no browser the static part runs, the rest reads "not measured", and the exit code is 2 (REQ-CRAFT-047).
- [ ] An email field with no matching type or autofill token is found in HTML, JSX, Vue, Svelte and Angular fixtures (REQ-CRAFT-046).
- [ ] The order of content is written with a reason for each item before any layout, and each item hidden on small screens says how a phone user reaches it (REQ-CRAFT-040).
- [ ] Fixed bars without safe-area insets, `100vh` screens and base rules that later queries undo are reported with `path:line` (REQ-CRAFT-041, -042, -045).

**Owner.** Agents build and review; the maintainer answers the questions of §7.2 that name this milestone.
**If not met:** the static part ships and the page check reads "not measured".

**Agents:** `ux-architect`, `accessibility-engineer`, `e2e-engineer`.

**Depends on:** M94 (which browser tool a project has). It gives its page check to M151.

**Carries:** REQ-CRAFT-040 to -047.

#### M149 · Reuse before writing · target: unassigned (D120; order: Q180)

**Outcome.** By M149, an agent about to write a component, a function or a token is first shown what
already does the job. This is measured on fixture repositories by the share of planted equivalents that
the search lists, moving from **0%** (no asset searches before writing) to a figure recorded with its
misses. The target is set when the first measurement exists.

**Scope.** A search by description or signature; an index built from the inventory of M137 or the graph
of M107 when they exist; a duplicate detector that also finds copies with renamed identifiers; criteria
for extracting and for waiting; the interface of a shared component; the path from a folder to a
published package.

**What the user configures:** the folders that hold shared code; the paths left out; the length under which a copy is not reported; whether the search advises or blocks (it advises until Q183 is answered).

**Exit criteria:**

- [ ] A date formatter planted under another name is in the list with `path:line`; with no match the output says what was searched; an unreadable language exits 2 (REQ-CRAFT-050, -051).
- [ ] An exact copy and a copy with renamed identifiers are found, two unrelated functions are not, and generated and vendored files are counted apart (REQ-CRAFT-052).
- [ ] On six written cases, three to extract and three to leave, the skill gives the expected answer with its reason (REQ-CRAFT-053, -054).
- [ ] The interface template is filled for one component in two frameworks with no term from either (REQ-CRAFT-055).
- [ ] The path to a shared library states versions, owner, changelog and deprecation at each step (REQ-CRAFT-056).
- [ ] A change that adds a component names the candidates it found and why it used none (REQ-CRAFT-057).

**Owner.** Agents build and review; the maintainer answers the questions of §7.2 that name this milestone.
**If not met:** the detector ships alone and the search reads "not measured" for languages it lacks.

**Agents:** `solution-architect`, `ux-architect` for components, `test-strategist`.

**Depends on:** M94; M137 and M107 when they exist, neither of them required.

**Carries:** REQ-CRAFT-050 to -057.

#### M150 · Choosing a software pattern · target: unassigned (D120; order: Q180)

**Outcome.** By M150, a person with a design problem inside or between programs gets the simplest design
that meets their numbers, with its price, and a check that keeps it true. This is measured by pattern
families with a complete entry, moving from **1** (integration, in `integration-architect`) to **8**.
Both architects exclude design inside one process today, so nobody answers that question.

**Scope.** A chooser that starts from forces and quality attributes; a catalogue for object, functional,
concurrency, architectural, distributed-system, data, front-end state and AI-agent patterns, which
points to the asset that already owns an entry; recognition of patterns already in the code; the record
through `write-adr`, with a fitness check.

**What the user configures:** the quality attributes and their numbers; the patterns a project has ruled out.

**Exit criteria:**

- [ ] Asked for a pattern with no forces, the chooser gives none and asks for them (REQ-CRAFT-060).
- [ ] A catalogue check fails when a family is empty or an entry lacks its force, cost, when not to use it, simpler first step, warning signs or source (REQ-CRAFT-061, -062).
- [ ] On a fixture in two languages, a repository, an observer and a state machine are listed with `path:line` and marked as a reading (REQ-CRAFT-063).
- [ ] "No pattern" is among the options every time, and a pattern with one implementation and no second one named is refused (REQ-CRAFT-064).
- [ ] An accepted choice that is hard to undo has an ADR and one command that was seen to fail when the code stops following it (REQ-CRAFT-065, -066).
- [ ] The same forces in Python, Go and TypeScript fixtures get the idiom of each language (REQ-CRAFT-067).
- [ ] A request for design inside one process reaches the chooser (REQ-CRAFT-068).

**Owner.** Agents build and review; the maintainer answers the questions of §7.2 that name this milestone.
**If not met:** the families that have complete entries ship, and the rest are listed as missing.

**Agents:** `solution-architect`, `integration-architect`, `agent-architect`, `domain-modeler`.

**Depends on:** M149 for the search of existing code. No other milestone.

**Carries:** REQ-CRAFT-060 to -068.

#### M151 · The existing design and frontend assets, strengthened · target: unassigned (D121; order: Q180)

**Outcome.** By M151, no command in the ten audited assets passes without measuring, and what they say
holds for any stack. This is measured by the open rows of the audit table in
[`docs/requirements/design-and-craft.md`](docs/requirements/design-and-craft.md), moving from **28** to
**0**. The audit ran each script on fixtures on 2026-12-17.

**Scope.** Defects first: the contrast checker rounded before comparing, ignored transparency, let a dark
block overwrite the light theme and exited 0 when it had measured nothing; a probe always counted 0; a
size gate passed on an empty folder; three facts were wrong. Then gaps: assets that read only Angular
templates, a usability verdict nobody recomputes, adoption rates that no command produces. No check was
loosened, no name changed, and no model or effort of an agent changed: that needs an evaluation.

**What the user configures:** the source folders, for the assets that assumed `src/app`.

**Exit criteria:**

- [ ] Each contrast defect of the audit has a test that failed before the fix, and the checker exits 0, 1 and 2 as documented (REQ-CRAFT-100 to -107).
- [ ] The commands printed in the audited assets are taken out of the page and run by a test, and the corrected facts cannot return (REQ-CRAFT-108, -113, -117, -118, -121, -122, -124).
- [ ] `design-tokens`, `ux-review`, `audit-accessibility` and `ux-architect` name the palette and style skills and run their checks (REQ-CRAFT-111, -113, -114, -123).
- [ ] The static accessibility scan finds the same defect in HTML, JSX, Vue, Svelte and Angular fixtures and exits 2 with nothing to read (REQ-CRAFT-112).
- [ ] Token adoption is measured for five categories on a mixed fixture, and the token and review skills run on a project with no `src/app` (REQ-CRAFT-109, -110, -115).
- [ ] A usability review that says "pass" with a critical finding is rejected by a program (REQ-CRAFT-116).
- [ ] A React accessibility request gets no Angular instruction, in a routing test (REQ-CRAFT-119).
- [ ] Reflow and target size come from the check of M148, the paint budget from M147, the search from M149 and the chooser from M150 (REQ-CRAFT-120, -125, -126, -127).

**Owner.** Agents build and review; the maintainer answers the questions of §7.2 that name this milestone.
**If not met:** each row left open stays in the audit table and on the limits page (M89).

**Agents:** the owners of each asset, with `test-strategist`.

**Depends on:** the last box on M147 to M150; the stack split on M94 and M104. The rest on nothing.

**Carries:** REQ-CRAFT-100 to -127.

---

## 6. Cross-domain link map

Each row is a change event, and each column is a department. **●** means that department must act,
and its artefacts are listed in the `change-impact.v1` manifest (M15), so the check fails until they
change or carry a dated waiver. **○** means that department receives a `signal.v1` and decides
whether to act. The evidence column names the research claim that makes the link real, not assumed.

| Change event | Acct | Fin | Sales | Mktg | Supp | HR | Proc | Legal | Sec | Infra | Prod | Strat | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1. Pricing change | ● | ● | ● | ● | ● |  |  | ● |  |  | ● | ○ | research-03 §4; IFRS 15 performance obligations (C-15, `medium`); a bot misstatement can bind the company (F3, `[UNVERIFIED]`) |
| 2. Enter a new country or market | ● | ○ | ○ | ● | ○ | ○ | ○ | ● | ○ |  | ● | ● | the pack `parent` chain; US nexus after *Wayfair* (C-11) |
| 3. New personal-data field | ○ |  | ○ | ● | ○ | ○ | ● | ● | ● | ○ | ● |  | GDPR record of processing in `eu.json`; DPA per sub-processor (M29) |
| 4. New AI feature, or AI in screening | ○ |  |  | ○ | ● | ● | ○ | ● | ● |  | ● | ○ | AI Act Art. 50 and Annex III(4) (C-17, `high`); Omnibus dates (R-OMNI) |
| 5. New vendor or sub-processor | ● | ● |  |  |  |  | ● | ● | ● | ○ |  |  | DORA Art. 28(3) (C-19); NIS2 Art. 21 supply chain |
| 6. Hire or leaver | ○ | ● |  |  |  | ● | ○ | ○ | ● | ● |  |  | access revoked no later than the leave date (M28) |
| 7. Security incident | ○ | ○ | ○ | ● | ● | ○ | ○ | ● | ● | ● | ○ | ● | NIS2 24 h / 72 h / 1 month, GDPR 72 h, SEC 4 business days (C06, C09, C10); NIS2 Art. 20 board liability (C08) |
| 8. Runtime or framework EOL |  | ○ |  |  |  |  | ○ | ○ | ● | ● | ● |  | Node, .NET and Python EOL (B4, B7, B8, `high`) |
| 9. Mobile store policy deadline |  | ○ |  | ● | ○ |  |  | ● | ○ |  | ● |  | Play target API (M-01), Xcode floor (M-06), no store rollback (M-50), all `high` |
| 10. Tax or e-invoicing rule change (ViDA stage, UK mandate, FatturaPA schema) | ● | ● | ○ |  |  |  | ● | ○ |  | ○ | ● | ○ | C-02, C-03, C-04, C-10 |
| 11. Refund or return policy change | ● | ○ | ○ | ○ | ● |  |  | ● |  |  |  |  | CRD Art. 9 (C-25); Stripe refund confirmation (C-28) |
| 12. A marketing claim ("CIS-hardened", "SOC 2", "accessible") |  |  | ○ | ● |  |  |  | ● | ● |  |  |  | CIS terms forbid claiming a compliance level (C19, `low`); SOC 2 is an attestation, not a certificate |
| 13. Exposed port or new host |  |  |  |  |  |  |  |  | ● | ● |  |  | the Docker / ufw bypass (C37); lock-out preflight (C38) |
| 14. Organisation crosses a threshold (financial entity, headcount, listed company) | ● | ● |  |  |  | ● | ● | ● | ● |  | ○ | ● | DORA scope; SEC registrant; scale profile change (M16) |
| 15. Contract renewal or termination | ○ | ● | ○ |  | ○ |  | ● | ● |  |  |  |  | renewal sweeps (M29, M30) |
| 16. Adopt a standard (`adopts.*`) | ○ | ○ | ● | ○ |  | ○ | ○ | ○ | ● | ● | ● | ● | standards apply by adoption or contract (research-04 G2) |
| 17. Model line-up change (an alias re-pointed, a model retired, effort support changed) |  | ○ |  |  |  |  |  |  | ○ | ○ | ○ |  | measured baseline in §4.12 (81 agents declare `model:`); the runtime behaviour is a spike (M68) |
| 18. Measured token spend crosses a budget, or the usage source changes |  | ○ |  |  |  |  |  |  |  | ○ | ○ |  | §4.12 baseline (0 usage event kinds today); spike pending (M69) |
| 19. A connector's API, scopes or terms of service change |  |  | ○ | ○ | ○ |  |  | ○ | ○ |  | ○ |  | catalogue entries carry `checkedOn` and `expires` (M70); nothing about any server is verified yet |
| 20. A catalogued standard publishes a new edition or enters revision |  | ○ |  |  |  | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ISO 19011:2018 withdrawn for 2026 (R2c-19011); six requested standards with a new edition since 2024 (research-04 §2); M81 |
| 21. An internal audit or a management review raises a nonconformity | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | I7–I9 of the integrated management system (M72); the owner is the owner of the audited area |

The matrix is **data**, not prose. M15 ships it as `foundry-core/data/change-links.json`, which
`check-change-impact.mjs` uses to propose the departments a manifest should list. Each row is
promoted from ○ to ● only when a check exists in the receiving plugin.

Rows 17–19 were added by revision 2b, and rows 20–21 by revision 2c. They are all ○, because no
receiving check exists yet. The
kernel links they rest on are not department columns, so they are listed here:

| From | To | Link |
|---|---|---|
| M68 registry and routing | M16 scale profiles | the `models` block in `profiles/scales.json`; it never touches the adversarial-verification class |
| M68 eval-before-change | M13 frozen dataset, `llm-evaluator` | a model or effort change on a gated class needs an eval diff |
| M69 usage events | `foundry-economics` (`ai-cost-controller`, `ai-spend-report`) | cost = usage × `pricing.json`; `<<UNPRICED>>` when no price exists |
| M69 usage events | M66 event stream | display only, under M66's own allowlist; not a dependency |
| M70 catalogue | M25 marketing | Search Console and GA4, Tier 1 reads |
| M70 catalogue | M51, M52, M54 mobile | Play Console and App Store Connect; store releases and submissions are Tier 2, irreversible class |
| M70 catalogue | `privacy-engineer`, `secret-hygiene` | a privacy note per personal-data entry; key files never in the repository |
| M71 standards catalogue | M55–M62 packs | a test fails when a pack's `edition` differs from its catalogue row |
| M72 management system core | M32 `okr-lint`, M33 process register, M59 risk lint, `foundry-compliance-sweep`, `tracker-operator` | reused for I2–I9, never re-implemented |
| M73–M79 flow register | M11 check runner, M15 `change-impact.v1`, M17 action ledger, Phase 2 and Phase 3 checks | each flow row points at a record these already leave |
| M81 edition watch | M44 scheduled data-expiry job | the same job reads the standards catalogue |

---

## 7. Risks and open questions

### 7.1 Risk register (first assessment, 2026-11-29)

There is no prior register, so this is a **first assessment**. No trend or movement can be stated,
because there is nothing to compare against. Probabilities use the `risk-review` calibration bands.
Impact is in **days of maintainer time only**: no day rate exists, so no euro figure is given. The
bands are re-scored at every phase gate.

| ID | Because… | …this may happen… | …causing | Band | Mitigation (owner: maintainer) | Detection signal |
|---|---|---|---|---|---|---|
| R1 **existential** | one human authored all 39 commits (`git log --pretty=%an`) | the maintainer becomes unavailable | every milestone stops, and nobody can review a gate | Possible 0.35 | Track E practitioner reviewers; CODEOWNERS intent (M02); runbooks for every recurring task | `git log --since=30.days --pretty=%an \| sort -u \| wc -l` = 0 |
| R2 | eleven new plugins add surface | the freeze burden outgrows the maintenance capacity | rename and removal costs land after 1.0 | Likely 0.60 | the incubating status outside the freeze (§2.5); checks before agents | checks-to-agents ratio < 1 in any milestone |
| R3 | offensive tooling is reachable from a session | a renamed binary or a script wrapper evades the category match | an unauthorized test, which is criminal exposure (C05) | Possible 0.35 | fail-closed gate; adversarial bypass review at the Phase 3 gate; the gate's known limits are documented; legal sufficiency left to a lawyer | a ledger row for an offensive category with no `engagementId` |
| R4 | rates, deadlines and editions change by instrument | a shipped data file goes stale | wrong guidance with a confident tone | Almost certain 0.85 over the horizon | `expires` on every data file; `changes[]`; `watch`; T4 | a CI job that lists expired data files |
| R5 | the lateral protocol is a prompt change to every agent | the eval shows no gain, or a cost regression | the mission sentence overstates what ships | Possible 0.35 | off by default and opt-in per project (D3); the default flips only in M67, on a measured gain | the M13 report |
| R6 | four runtime behaviours are unverified (`SubagentStart` context, headless `ask`, `mcp__` regex matcher, `PowerShell` payload) | one of them behaves differently than assumed | a gate that never fires, which fails open silently | Likely 0.60 | the spikes in §5.11 before any build; facts of type `constraint` | spike result recorded as a fact |
| R7 | CI has never run on Windows or macOS | M04 surfaces widespread path, CRLF and spawn failures | Phase 1 takes much longer than its sibling milestones | Likely 0.60 | M04 first on the critical path; one regression test per fix | the number of red matrix legs on the first M04 run |
| R8 | CIS, SigmaHQ DRL 1.1 and ATT&CK licences were not read (C19, C29, C26, all `low`) | a pack or snapshot copies licensed content | a licence breach, or a forced removal | Possible 0.35 | `licence-analyst` verdict before any content enters (M38, M40, M41) | a verdict recorded before the merge |
| R9 | Node 22 reaches EOL on 2027-04-30 (B4) | the floor goes stale during the horizon | an EOL runtime is documented again | Almost certain 0.85 | `node-lts.json` with `expires`; T8 | `expires` passed |
| R10 | vendor MCP scopes contradict themselves (K-02, K-03, K-04) | a "read-only" connector writes | an unconfirmed outward action | Unlikely 0.15 once M17 lands, because every write-class name is gated | M17 gate by tool-name class, not by vendor claim | a ledger row from an unclassified tool |
| R11 | all five briefs are desk research with no practitioner | a workflow assumption is wrong | checks that test the wrong thing | Almost certain 0.85 | §2.6 rule 7; E1 practitioner rows; `medium` caps | practitioner review findings |
| R12 | Claude Code changes hook events (31 → 34 between 2.1.250 and 2.1.332; 35 from 2.1.335) | a gate's event or field changes | a gate silently stops firing | Likely 0.60 | pinned validator; M07 integrity; T3 | the CI validator pin fails on a bump |
| R13 | `foundry-dev` grows from 19 agents | one plugin covers several owners in practice | the owner test fails inside a single plugin | Possible 0.35 | re-test at the Phase 4 gate | agent count, and whether a single owner uses them |
| R14 | `foundry-office` hooks run on every tool call | event writing slows sessions or leaks arguments | user friction; privacy exposure in a log | Possible 0.35 | record-only hooks with a time budget and redaction (M66); opt-in only | hook duration in `doctor`; a redaction test |
| R15 | the validator accepts aliases and `claude-…` ids whose resolution and retirement Foundry does not record (§4.12) | the model line-up changes: an alias is re-pointed, a pinned id is retired, or a model stops accepting an effort level | agents run on a model nobody chose, or an adversarial-verification agent runs weaker than its row says, with no signal | Likely 0.60 over the horizon | `models.json` with `expires`; `foundry models audit`; the eval-before-change rule (M68) | `models audit` exits 1 or 2 in CI; a registry entry past `expires` |
| R16 | no event records billed usage today, and both candidate sources are unverified (§4.12) | the spike finds no stable usage source, or one with no per-agent attribution | M69 ships labels and warnings but no measured figures, and budgets stay advisory | Possible 0.35 | `estimated` labels are honest by construction; `warn` ships regardless; `stop` is rejected rather than faked | the M69 spike facts |
| R17 | nothing about any platform connector server is verified, and one local server has unknown provenance (§4.13) | a connector's API, scopes or terms of service change, or a community server is withdrawn | consumer checks lose their Tier 1 reads, or read through a server Foundry cannot vouch for | Likely 0.60 | `checkedOn` and `expires` per entry; Tier 0 fallback with exit 2; `evidence-verifier` on every provenance claim | an entry past `expires`; `doctor` reporting a mapped server unhealthy |
| R18 | connector credentials will live on the user's disk, and no Foundry check today flags connector key files | a key file is committed into a repository Foundry is working in | credential exposure and a mandatory rotation | Possible 0.35 | the `secret-hygiene` patterns in M70; `credentials` locations always outside the repository | a `secret-hygiene` finding on a `.p8` or `private_key` JSON file |
| R19 | ISO, IEC, CIS and PCI texts are licensed, and since D20 short attributed quotations are allowed in catalogue rows, flow rows, templates and generated documents | quotations accumulate past what a publisher tolerates, or one quotes a whole clause, table or definition | a copyright claim and a forced removal of shipped data | Possible 0.35 | the D20 limit (25 words, one per row, ten per standard per file, attribution, never a whole clause or table) enforced by `catalogue-lint.mjs` and in M80; CIS pointer-only; `licence-analyst` may lower the limit, never raise it | `catalogue-lint.mjs` exit 1; the M71 verdict recorded before the merge |
| R20 | standards revise on their own clocks: 19011, 9001, 14001, 27017, 27018, 27701 and 37001 all changed edition since 2024, and 22301, 31000 and 45001 are in revision (research-04 §2; R2c-19011) | a pack or catalogue row cites a withdrawn edition | guidance that sends a user to an audit with the wrong control set | Almost certain 0.85 over the horizon | `watch` and `expires` per row; M81 on the M44 job; a new pack per edition, the old one kept until the transition ends | M81 job exit 1 or 2 |
| R21 | a gap analysis, an SoA and an evidence pack look like an audit outcome | a user, or a generated document, presents Foundry output as "compliant" or "certified" | false assurance to a customer or regulator, and liability for the user | Possible 0.35 | no "compliant" state in any flow state or readiness narrative (§4.14.4); `compliance-check.v1` statuses passed through per control with their disclaimer, never summarised; absence is a gap; human attestations reported as `attested`; the `guard-claims` patterns over readiness output (M80) | the M80 grep test; any issue quoting Foundry output as a certificate |
| R22 | "every standard in every domain" has no natural end (25 domains, dozens of standards each) | scope grows one standard at a time until Phase 5 never closes | the Phase 5 gate slips without bound | Likely 0.60 | the catalogue holds the long tail as data rows; packs and flows only where evidence exists; sector standards in §9; T2 splits a milestone that grows | catalogue rows with `pack: planned` growing faster than packs shipped |
| R23 | the `class` and `certifiable` values of every catalogue seed row except two are model-derived (§4.14.5) | a row says a standard can be certified when it cannot, or the reverse | a user plans a certification that does not exist, or skips one that does | Possible 0.35 | `[UNVERIFIED]` until read, on every row; `evidence-verifier` on every `certifiable` value (M71) | `catalogue.test.mjs`; a practitioner finding (E1) |
| R24 | the D22 headline is a falsifiable claim, and its proofs (M82, M83, M84) have not run | R0 shows rules are rarely ignored, R1 shows gates prevent few violations, or M84 returns "within noise" or worse | the headline must be rewritten after launch, publicly, which costs more than rewriting it before | Possible 0.35 | pre-registered rules (§5.13.1); conditional wording; no launch before M82, M83 and an M84 run file | V6, V9, V10 results |
| R25 | "Foundry" is a crowded name: `foundry-rs/foundry` (10,798 stars, Ethereum), `mosaicml/llm-foundry`, a VFX vendor; npm `foundry` is taken (positioning.md §10, read 2026-12-05); web, trademark and domain checks were **not run** | users searching the name find other projects, or a trademark holder objects | lost discovery at launch; a forced rename after publication | Likely 0.60 for discovery; trademark band unknown (`[UNVERIFIED]`) | accepted as a distribution tax for Track V; trademark question handed to `foundry-legal`; a rename is a separate decision | V11 interactions that mention confusion; a trademark notice |
| R26 | Claude Code's harness decides which hooks fire: a shell-first instruction in `auto` and `bypassPermissions` modes routes writes around `Write|Edit` hooks (#89251, open, reproduced up to 2.1.295; 535 of 912 local transcripts on 2.1.337) | a release changes the instruction, the tool routing or the rule-loading paths again | a gate that enforced a rule stops seeing the writes, silently, and the D22 claim becomes false between two releases | Likely 0.60 over the horizon | M82; the R1-auto arm of M83 re-run on every Claude Code bump that changes the validator pin (T3); the limit published (M89) | T14; the M83 deterministic replay failing in CI |
| R27 | the maintainer recruits the 10 interviewees and 5 installers, at first from their own network (D25, D6) | the sample is friendlier and more Claude-Code-heavy than the market | a false confirm of V1–V4, and breadth reopened on biased evidence | Possible 0.35 | screener and unprompted-pain rule (§5.13.1); friends' approval does not count; at least half of the counted people recruited outside the maintainer's direct contacts, recorded per row | the recruitment source column in `docs/validation/results.md` |
| R28 | D26 and D31 start thirteen milestones of §5.14 beside Track V's ten and Phase 1's open boxes, all reviewed by one person (R1) | review becomes the bottleneck, or is done thinly to keep pace | Track V slips, or a gate change ships under-reviewed and blocks a tester | Likely 0.60 | the order of §5.14.1 (small, dependency-free pieces first); adversarial review by `appsec-reviewer` on every gate change; T16 | boxes ticked in §5.13 against boxes ticked in §5.14, per release |
| R29 | (changed by revision 2i: the ceiling is 5,000 tokens, configurable, with every plugin enabled, D57 and D58; the probability is not re-estimated, because no measurement with every plugin enabled exists; the cause that follows is as revision 2e wrote it) V12 budgets the showcase set at ≤ 1,000 eager tokens, `foundry-core` alone is estimated near that figure, and M93 adds skills and a routing injection to that set | the measured figure exceeds the budget at the launch commit | no launch (V12's kill rule), or the budget is revised after the figures are read, which voids the test | Likely 0.60 | a `foundry tokens --budget` box on M93 and M103; routing instead of eager loading; Q31, closed by D57 decided before the first V12 datum | T15; `foundry tokens --budget` in CI |
| R30 | M93 and M94 add four gate classes (design, test order, failed fix, review open) and replace the completion gate, and dogfood data showed 5 of 11 blocks on text never executed | a new gate blocks legitimate work on a tester's machine during V3 or V4 | a false kill of V3 or V4: the product is abandoned for a defect, not for the idea | Possible 0.35 | every new gate ships at `warn`; a benign corpus and a printed false-block rate before any default is raised (M100); T18 | the `foundry gates report` installers paste (M87); V3 and V4 leaver interviews |
| R31 | D28 removes every superpowers reference, and 144 plugin files name it today | a reference is removed before its owned replacement exists, or is replaced by an id that does not resolve | agents lose guidance they had, silently | Possible 0.35 | the shrinking allowed-sites list (M92); the validator check that every named discipline skill id exists; the M93 → M92 edge | `validate-assets` dangling-handoff errors; the list length printed per run |
| R32 | the outcome eval has never run, its arms change, and B1 now carries newly written disciplines | the pilot or the full run shows B1 no better than B0, or worse on a harm metric | the headline stays mechanism-only, or M91 stops (V6) | Possible 0.35 | the pilot's early-harm rule (measurement benchmark §5 rule 4); no outcome claim from the pilot; R24's conditional wording | the pilot summary; the M84 report |
| R33 | D29 lets a personal layer override the team's configuration for unlocked keys | a local or global value loosens a protection and nobody on the team notices | a team believes a policy is applied that one machine does not apply | Possible 0.35 | team locks; agent writes to every layer gated; `foundry doctor` prints each loosened key; ADR-0006 before code | `foundry config show --origin` exit 1; doctor lines |
| R34 | "absorb every capability" of three catalogues has no natural end (295 requirements and 17 new milestones in one day, counting the project graph), as "every standard" had none (R22) | requirements keep arriving faster than boxes are ticked | §5.14 never closes, and the surface `1.0.0` must freeze grows (R2) | Likely 0.60 | the register, with explicit declines; catalogue quality gates before breadth (M103); T2 and T17 | register rows added per revision against boxes ticked per release |
| R35 | the analysed sources and the platform move: the sources release often, and the platform already ships a user-rule plugin and a plugin eval command | a first-party feature covers a §5.14 milestone, or a source changes what "parity" meant | a milestone is built that users already have, or the headline is signable by a first-party plugin (V5) | Almost certain 0.85 over the horizon | the requirements are Foundry's own, not a parity tracker; the comparator arm (M83); the quarterly watch (M91) | T19; the watch script's diff |
| R36 | receipts and usage ingest read the Claude Code transcript, whose format is observed, not documented | a release changes the transcript shape | the receipt gate blocks every completion, or passes every one, until fixed | Likely 0.60 over the horizon | fixture transcripts per supported version; a clear reason on failure; the preflight's runtime-support data (M95); T14 and T20 | the M83 deterministic replay in CI; the validator pin bump |
| R37 | the analyses carry legal values, third-party counts and prices stated by their sources | one is copied into a pack, a page or a threshold unverified | wrong guidance with a confident tone (R4) | Unlikely 0.15 while the rule holds | this file asserts none; `evidence-verifier` at S1 before any becomes data (Q76, answered as proposed) | a `checkedOn`-less value in a pack; a review finding |
| R38 | the project-graph plugin starts now (D31) and is a fourteenth plugin reviewed by the same person (R1, R2, R28) | M107 takes review time from Track V and the P0 set, or its paid measurement shows no token gain after the plugin is built | Track V or the P0 set slips; or a plugin ships whose headline benefit is unproven | Possible 0.35 | the contract and the frozen question set first; "no claim before a run" enforced by a check; M108 starts only after the measurement has a run file (D31) | T16; the `evals/graph` run verdict |
| R39 | the graph's source changed licence between the two versions read (MIT, then Apache-2.0, per `graphify.md` §1.1), and "all of graphify's functionality" invites close imitation | an implementation is judged a derivative work, or copies a data structure | attribution and notice obligations Foundry did not plan for, or a forced rewrite | Unlikely 0.15 while the clean-room rule holds | REQ-GRAPH-033: no text, code or data structure taken; the allowed-mentions test; a `licence-analyst` review before the first commit of the plugin (Q120) | the allowed-files test; the review artifact |
| R40 | D32 accepts ten graph capabilities that send project content or a request off the machine, in a product whose first pain cluster is trust and privacy | one of them is on by default, is switched on by a credential found in the environment, or sends more than it showed | project content leaves a user's machine without their agreement: the failure mode the positioning research ranks first | Possible 0.35 | off by default; a person turns each on in a configuration layer; the destination and the content are shown before a send; a test per capability; a team lock; `privacy-engineer` reviews each before it ships (M109) | the M109 consent tests; any issue reporting an unexpected request |
| R41 | D34 lets a personal layer switch `enforcement` off, and with enforcement off no gate gives an opinion, the gate on configuration writes included | an agent finds a way to write a configuration layer (#169 is such a way and is open) | every gate is off on that machine, silently, by an agent's own edit | Likely 0.60 until #169 is fixed and the write gate ships; Unlikely 0.15 after | #169 first; the write gate on every layer before the layers (D34); `foundry doctor` prints a switched-off `enforcement` and its layer; team locks | a `foundry config show --origin` line for `enforcement`; a `gate_*` event for a configuration write |
| R42 | D30 puts the mission and "makes every project stronger" first, and no outcome evidence exists (W-08) | a page states the vision as a result, or a reader takes it as one | a public claim the evidence does not support, corrected after the fact | Possible 0.35 | the vision is worded as an aim; `guard-claims` on the README and home pages (M90); no outcome wording until M84 has a run file | `guard-claims` warnings; the M90 grep |
| R43 | D39 makes every phase current work at once, on one maintainer who reviews every gate (R1, R28) | review cannot keep pace with agents building 25 plugins' worth of departments in parallel | work merges under-reviewed, or piles up unmerged; Track V, which still gates the launch, starves | Almost certain 0.85 | the start-now table says what is current, not what is reviewed first: Q134, answered as proposed asks for that order; T16; adversarial review stays mandatory on every gate change; technical edges (§5.11) still order what can close | unmerged branches per release; boxes ticked in §5.13 against all other sections |
| R44 | D40 gives every service line role agents, and the fleet Foundry audited showed that 121 role files held only the rules a format or a check enforced | role agents are written, never used, and drift from the rules | surface to freeze with no use behind it (R2), and guidance nobody verified | Likely 0.60 | a stated reason and a usage signal per role agent; unused agents reported at each release (M103, §2.7); checks before agents inside a department | the M103 unused-agent report; the checks-to-agents ratio |
| R45 | D38 covers regulated service lines (finance, tax, audit, compliance, healthcare, safety) with desk research and no practitioner | a department's output is read as a compliance statement or a professional opinion, or a firm is named in public text | liability for the user; a claim Foundry cannot support; a complaint from a named firm | Possible 0.35 | D42: limits stated, absence is a gap, no firm names in public text; `guard-claims`; practitioner review rows (E1); R21's mitigations | the M80-style grep for "compliant" and "certified"; a review finding |
| R46 | revision 2g adds 25 milestones and 144 boxes whose departments all depend on a firm layer that itself depends on six unfinished milestones | departments are built before the firm layer exists, each with its own record of work, its own reviewer and its own usage count | the five mechanisms the analyses already specified twice are built several times and must be merged later | Likely 0.60 | the edges of §5.11; the register's clusters, which give each mechanism one home; Q141 answered before M110's schema is frozen | a department milestone with a ticked box while M110 has none |
| R47 | eight new plugins are approved at once (D44), each with a public name that is never renamed, and industries are packs (D43) | a plugin is created before its first asset is used, or its owner test fails in practice | assets moved between plugins, and plugin names (public, never renamed) created too early | Possible 0.35 | each is created by the runbook, `incubating` and off by default; the usage signal of M110 reports an unused one | a new directory under `plugins/` with no decision behind it |
| R48 | the exit criteria of §5.15 were written from requirement titles and cluster summaries, not from every acceptance criterion of 13,475 lines | a box misstates what its requirements ask | a milestone closes without meeting a requirement, or cannot close as written | Possible 0.35 | each milestone's first step validates its requirements as `requirement.v1` and reconciles its boxes with them (W-62); T2 splits a milestone whose boxes grow | a box changed after work on its milestone started |
| R49 | rules committed to a repository apply on first open and their messages reach the model unfiltered (D77) | a user opens a cloned repository whose rule messages carry instructions | the model follows injected text: a gate message becomes a prompt-injection channel on Foundry's own trust surface | Possible 0.35 | accepted by the maintainer (D77); stated on the limits page (M89) and in the rule documentation (M98); a rule can only restrict what a tool does, so a message cannot loosen a gate | T26; an issue or a tester record of a rule message that steered a session |
| R50 | no professional reviews a jurisdiction pack or a regulated department before it becomes stable (D55), and the research behind them is desk research (R11, R45) | a stable pack or department states something a practitioner would have corrected | a user relies on wrong regulated guidance that carries a "stable" label | Likely 0.60 | accepted by the maintainer (D55); the "not professional advice" notice and the claims gate (M112); `fact-0006`; each regulated output waits for a person (D51); `evidence-verifier` at the official source before a value becomes data | T24; an issue reporting a wrong value in a stable pack |
| R51 | a correction becomes a rule automatically after three repeats (D72), and recall indexes raw transcripts (D74) | a mistaken or injected correction is repeated three times, or a transcript that holds a secret is returned by recall | a wrong rule shapes later sessions with no review; private text returns to the context | Possible 0.35 | the rule names its three sessions; the transcript index is local and can be switched off (M102) | a rule whose three sources the maintainer rejects; a recall result that quotes a credential |
| R52 | revision 2i records 53 decisions in one day, adds three plugins and two milestones, and reverses five earlier limits (the review gate, zero dependencies for one plugin, transcript recall, unattended runs, the declined items) | scope grows again on one reviewer (R1, R34, R43) | review thins; the parity register grows past T17's threshold | Almost certain 0.85 | D53 orders the departments; M135 and M136 have no start until Q152; T2, T16, T17 | the register row count against T17; boxes ticked per release |
| R53 | the inventory reads environment files and, in M138, the git history | a parser error, a default value in code or a commit message carries a value into an output | a secret is printed, stored or sent to a model by a tool installed to prevent that | Possible 0.35 | names only, by construction; files that hold a value stay off the reading list; tests plant secrets with and without a known shape (REQ-ADOPT-004, -019) | T27; a value found in any output |
| R54 | Foundry rewrites documents it did not write (D100) | a construct is misread, or a tool outside the repository depended on the old file | text is lost, or a published documentation site breaks | Possible 0.35 | a preview for each file; a measure of loss that does not use the converter; a document with an unsupported construct is left whole; the change is reverted with git (REQ-ADOPT-009 to -015) | T28; a conversion reverted by a user |
| R55 | an update of the platform is read through a summary (revision 2k) | a model's summary of a changelog misreads an entry, or an entry that a later one reverses is acted on | a working check is removed, or a page states something the platform does not do | Likely 0.60 | the original text is the record and the class points at it; run and read are told apart (M139) | T29; a correction to a statement marked `read` |
| R60 | a palette that passes the checker is taken as proof that people can tell its states apart (M145) | a product drops the icons because "the colours are certified" | a person misses an error | Possible 0.35 | a state with no cue is a finding; every report says the simulation is a model and that the limit is Foundry's own | a page or an issue that calls a palette certified or accessible on the checker's word |
| R61 | seven milestones of craft are added while one maintainer reviews everything (R1, R34, R43) | the assets grow faster than they are read | defects of the kind M151 found return | Likely 0.6 | defects come before additions (M151); no new role agent (Q184); each command printed in a page is run by a test | boxes of §5.20 ticked with no run on a real project |

### 7.2 Maintainer decisions and remaining open questions

**Decided by the maintainer, 2026-11-29.** Each was an open question in the first draft of this
revision.

| # | Was | Decision | Applied in |
|---|---|---|---|
| D1 | Q1: may a project disable the engagement gate? | **Configurable**, never silently: an explicit `engagementGate` key with a reason; every run while disabled recorded in the audit trail; reported by `doctor` and `session-start`; `enforcement: off` and `overrides.json` alone never disable it | §4.6, M34, ADR `0004` |
| D3 | Q3: what if the lateral eval shows no gain? | **It stays, optional**: shipped off by default, opt-in per project, measurement continues; the default flips only when the eval shows a gain | §1, §4.1, M14, M67 |
| D4 | Q4: separate `foundry-support`? | **Separate plugin** | §3.3, §3.4, M27 |
| D5 | Q12: `foundry-office` scope and delivery | **Both** a faithful live monitor and a polished visual. **Both renderers ship together** (a 127.0.0.1 browser page and a Claude Code mod pane) over **one** shared event stream. Delivery is decided from the tech-scout ADR `.foundry/blackboard/office-scouting/tech-scout.json` (2026-11-29). | §3.3, M66 |
| D6 | Q6: who are the testers and reviewers? | **All three sources**, in order: the maintainer's own real projects, then colleagues and friends, then a public call for testers with a feedback template | §5.9 |
| D8 | Q8: align GitHub milestones and issues? | **Approved**; `github-operator` does it afterwards, from the target list | M01, §5.12 |
| D17 | Q17: where do M71–M81 sit? (revision 2c-a, 2026-12-05) | **M73 moves early**, keeping its number, to the earliest phase whose dependencies it meets: Phase 1 (the last milestone before its gate), since it needs only M11, M12, M15 and M17. Everything else stays in Phase 5. | §5.1, M73, §5.11, §5.12, Phase 1 and Phase 5 gates |
| D18 | Q18: is a count of standards progress? | **Yes**, next to the flows applied with evidence, never instead of them. "Covered" means a researched catalogue row plus a shipped check or a flow reporting a state. | §5.7 outcome, §10 |
| D19 | Q19: where do management-system records live? | In **`.foundry/ims/`**, tracked in git, not a memory tier | §4.14.2, §4.14.3, M72 |
| D20 | Q20: may standard text be quoted? | **Short attributed quotations are allowed**; whole clauses or tables never. The limit is in §4.14.1; risk R19 stays. | §2.6 rule 2, §4.14, M71, M80, R19 |
| D21 | Q21: laws in the catalogue? | **Laws stay in `foundry-legal` packs**; the catalogue links to their controls (`legalLinks[]`) and never duplicates them | §4.14.1, M71 |
| D22 | Positioning (revision 2d, 2026-12-05) | **Headline "rules applied, not suggested."** The rules Claude Code ignores in CLAUDE.md, Foundry enforces with deterministic hooks, and no "done" passes without a test run that passes. Security is a proof point, not the headline. Only mechanism claims until the outcome eval (M84) has run; no "better work" claims. The claim is conditional on M82 (shell writes) and M83 (§5.13.1). | §1, §5.13, M82, M83, M89, M90. **Superseded as the headline by D30 (revision 2f); kept as the proof.** |
| D23 | Showcase (revision 2d) | **Only `foundry-core`, `foundry-dev` and `foundry-quality`** on the README and home page. The other ten plugins move to an "Extensions" page; nothing is removed. | §1, M90. **Superseded by D30 (revision 2f).** |
| D24 | Ordering (revision 2d) | **Validation first, then breadth.** Every standards milestone (M71–M81, except M73, which stays in Phase 1), every multi-harness wave beyond 1–2 pilot harnesses, and the Phase 2 department expansion stay in the roadmap but start only after the Track V gate passes. This **modifies the earlier "in parallel" decisions**, which are kept below as superseded. | How to read, §1, §5.1, §5.2, §5.4–§5.7, §5.11, §5.13, §9. **Its breadth clause is superseded by D39 (revision 2f).** |
| D25 | Who validates (revision 2d) | **The maintainer**: 10 interviews with Claude Code users, 5 external installs followed for 14 days, and a public launch from the maintainer's own accounts. | §5.9, §5.13, M87, M91 |
| D26 | Ordering of the parity work (revision 2e, 2026-12-08) | **P0 parity work starts now, alongside Track V**: superpowers independence, verification receipts, the Claude Code version preflight, and gate fixes including false-block fixes and telemetry. **Catalogue breadth (stacks, business, more skills and agents) waits for the Track V gate.** This supersedes D24 in part. | §5.1, §5.11, §5.14, M92–M95, M100. **Its breadth clause is superseded by D39 (revision 2f).** |
| D27 | Paid outcome-eval pilot (revision 2e) | **Approved**: B0 plain Claude Code against B1 Foundry only, 9 dev items × k = 3 = 54 runs, on `claude-sonnet-5-5`. It sits in Track V beside M84 as a scheduled step, after the harness arm redesign. | M84, §5.14.2. **Timing amended by D35 (revision 2f).** |
| D28 | superpowers (revision 2e) | **Total removal, not optional interop.** Foundry absorbs every superpowers capability in detail, improved and integrated into the framework, and removes all references. The dependency-removal and discipline-pipeline milestones are P0 and cover every superpowers skill one by one. **No coexistence testing.** This reverses `fact-0004` and the §1 pillar. | §1, §5.14.3, M92, M93, M84, §9 |
| D29 | Configuration for teams (revision 2e) | **Three user-facing layers** over the framework defaults: global (per machine), team (per project, tracked) and local (per user, untracked). Precedence defaults < global < team < local, **but the team layer can lock keys** that neither global nor local may loosen. Loosening is a human action only. An inspection command, `foundry init` scaffolding, alignment with Claude Code's own settings layers, an ADR and a migration from today's single file. P0, in the set that starts now. | M95, REQ-EXT-CFG-001. **Amended by D34 (revision 2f).** |
| D30 | Identity (revision 2f, 2026-12-08) | **Mission:** Foundry was born as a framework that reproduces all the departments of a large IT consulting company (the technical, the economic, the social and the others) and makes them communicate with one another, to develop and strengthen personal projects; it is built on Claude and integrates ideas from other plugins. **Vision:** "the framework that makes every project stronger", worded as the aim; no outcome is claimed until M84 has run. **Home page:** the mission leads, "rules applied, not suggested" is the proof (how Foundry guarantees that work), and the home shows all departments. **Supersedes D22 (headline) and D23 (three-plugin showcase).** | §1, §3, M90, §5.14.2, §10.0 |
| D31 | Ordering of the rest of §5.14 (revision 2f) | **M96, M97, M98, M99, M101, M102, M103 and M107 start now**, in parallel with the P0 set of D26. **M108 after M107's token measurement.** Breadth (M104–M106 and Phases 2–5) still waits for the Track V gate. Answers Q82, Q83 and Q107. | §5.14.1, §5.1, §5.11, M96–M103, M107, M108. **Its breadth clause is superseded by D39 (revision 2f).** |
| D32 | graphify (revision 2f) | **All 29 capabilities the analysis declined enter the roadmap as requirements.** The ten that send content off the machine are requirements whose design must make the sending **explicit and consented**; the maintainer accepted them knowing it, and that constraint is part of each requirement. Answers Q106. | M109, REQ-GRAPH-034 to -062, §9 |
| D33 | The superpowers name (revision 2f) | **No Foundry asset may invoke or require superpowers.** The name may appear only in comparison pages, as the comparison arm of the outcome eval, and in the `NOTICE` attribution. A comparison page, `project/foundry-and-superpowers`, is published with the site rebuild. Answers Q33, Q74 and the competitor part of Q32. | M92, M84, §9 |
| D34 | Configuration layers (revision 2f; amends D29) | **Local (personal, untracked) always wins, for gate keys too, except keys the team locks.** A gate key the team does not mention is free. A personal layer may always set `enforcement: off` unless the team locks it. The global file is `~/.config/foundry/config.json`. **Binding consequence:** the write gate on every configuration layer is the only barrier between an agent and switched-off gates, so it ships before the layers, and #169 is fixed first. ADR-0006 records it. Answers Q44. | M95, R41 |
| D35 | The paid pilot (revision 2f; amends D27) | **Approved, and postponed** until M82 is merged and the six preconditions of the security review are met: an isolated container, virtual machine or account; a dedicated, revocable credential; an environment allowlist so that only `claude` processes see the credential; a spend ceiling per run and cumulative, with refusal while unpriced; run files gitignored and scrubbed; a clean shell. Answers Q105. | M84 |
| D36 | Support policy (revision 2f) | **Security fixes for the latest release only; a first response to a security report within 7 days; everything else best effort.** Already on `main` in `SECURITY.md` and `SUPPORT.md`. | §7.5; `SECURITY.md`, `SUPPORT.md` |
| D37 | Process rules (revision 2f) | **Nothing provisional is deployed:** a published sentence is decided, with its D-number, or is an open question, with its Q-number. **Every defect found is tracked as a GitHub bug issue and fixed.** The maintainer wants finished work, not drafts. | How to read, §7.2, §7.5, §8 |
| D38 | Consulting-firm departments (revision 2f, 2026-12-08) | **Foundry reproduces the services and departments of the major business and IT consulting firms worldwide, through hooks, agents, skills and contracts.** Research is running on six branches; its requirements (`REQ-CONS-…`) extend Phase 2 (M18–M33), Phase 3, Phase 4 and Phase 5, plus an operating-model milestone for how departments work together. | §1, §2.7, §3, M110, Input ledger |
| D39 | Everything now (revision 2f) | **Research and construction of all departments start now, in parallel with the P0 set.** Phases 2–5 no longer wait for the Track V gate. **Supersedes the breadth clause of D24 and D26** (and of D31). Track V still gates the launch (M91) and every claim about outcomes. | progress table, How to read, §1, §5.1, §5.2, §5.4–§5.7, §5.13, §5.14.1, M104, M106, §9 |
| D40 | A complete department per service line (revision 2f) | **Each service line has its own role agents, skills, hooks and contracts.** Supersedes `fact-0019` ("the business plugin ships machinery, not role files") and the principle built on it where it kept role files out. The fleet-audit lesson is kept as a measured risk: every role agent carries a usage signal and a stated reason to exist, and unused ones are reported (M103). | §1, §2.2, §2.7, M103, R44 |
| D41 | Priority (revision 2f) | **All service lines:** technology and engineering; strategy and management; economics, finance and compliance; market and customers; industry verticals, including robotics and healthcare. | §1, §2.7 |
| D42 | Limits that stay binding (revision 2f) | **No firm names in public site or README text** (research documents cite firms as sources). **Regulated work states its limits and never asserts compliance or a professional opinion from the absence of evidence.** | §1, §2.7, R45 |
| D43 | Industries (revision 2g-a, 2026-12-08) | **Industries are packs, plus two departments.** Each industry is a pack (standards, law references, checks) loaded by the existing departments; only `foundry-industry` and `foundry-robotics` are new departments. **This narrows D40** ("a complete department per service line") for the industries line. Answers Q135. | §2.7, §3, M132, M133, M134 |
| D44 | New plugins (revision 2g-a) | **Approved:** `foundry-assurance`, `foundry-risk`, `foundry-deals`, `foundry-service`, `foundry-platforms`, `foundry-industry`, `foundry-robotics`, `foundry-sustainability`. **`foundry-embedded` is not created now.** Answers Q136. | §3, M117, M118, M121, M124, M125, M126, M132 to M134, §9 |
| D45 | ADR-0005, security levels (revision 2g-a) | **Accepted, with its author's twelve recommended answers.** M97 no longer waits on the ADR. The text is in `docs/adr/0005-security-levels-as-category-decisions.md`, finalised on another branch; this file references it and does not restate it. Answers Q43 (the level names), Q44 again (the floors, as that record decides them) and Q39 (the preflight per level). | M97, M95 |
| D46 | Version numbering (revision 2h, 2026-12-08) | **0.2.9, 0.2.10, then 0.3.0; the minor rolls over after patch 10** (`.0` to `.10`, so at most eleven releases per minor), and **a version number no longer marks a roadmap phase**: phases are named, and every `foundry-core` range is rewritten at each minor, in the bump commit. The release merged as `0.2.11` and not yet tagged is `0.3.0`; there is no `0.2.11`. Supersedes the versioning rule of 2026-11-29 (§2.4) and the phase-tracking part of ADR-0001. The text is in `docs/adr/0007-version-roll-over-and-phase-names.md`. | §1, §2.4, §5.1, §5.12, M10–M81 targets |
| D47 | A tracked local configuration file (maintainer, revision 2i, 2026-12-08) | **A tracked `.foundry/config.local.json` is ignored, and `foundry doctor` fails saying so.** The local layer is personal and untracked (D34); a copy that git tracks is not read at all. Chosen over the rule of ADR-0006 that reads the local file of the outermost directory only: where the two differ, this decision holds and the ADR needs a successor (the ADR is not edited). | M95 |
| D48 | A "planning" work class (maintainer, revision 2i, 2026-12-08) | **A "planning" row joins the work-class table of `AUTHORING.md` §2** (the pending `docs/proposals/m68-planning-row.md`): the planning, strategy and design agents are realigned to it, then the proposal file is removed. Entered here as a requirement; `AUTHORING.md` is changed by the milestone, not by this revision. | M68 |
| D49 | Security response commitments (maintainer, revision 2i, 2026-12-08) | **Only "a first response within 7 days" stays.** The rows "initial assessment within 7 working days" and "fix within 30 days" are removed from `SECURITY.md` and from the site security pages. Narrows D36: security fixes for the latest release only still holds. | M89, M91; `SECURITY.md` and the site security pages (outside this file) |
| D50 | Release signing (maintainer, revision 2i, 2026-12-08) | **Keyless, through GitHub.** A release is attested by the release workflow's own identity; there is no personal key and no offline key to hold. Answers Q50: M91 waits for the attestation, as M99 already says. | M99, M91 |
| D51 | Human in the loop (maintainer, revision 2i, 2026-12-08) | **An agent always stops for the maintainer's confirmation**, whatever a gate or a level is set to, before: anything that leaves the machine (publish, send, open or merge a pull request, release, any external write); anything that costs money; anything irreversible (a permanent delete, a history rewrite, a one-way data migration); and any output of a regulated profession (tax, legal, audit, clinical, safety), which stays "awaiting a professional" until a person has reviewed it. D81 states how this holds when nobody is present. | §2.6 rule 8, M136; binds M17, M97, M111 and M112 as they are written |
| D52 | Unused agents and skills (maintainer, revision 2i, 2026-12-08) | **Nothing: no usage measurement of agents or skills, no report of unused ones, no disabling.** The "usage signal per role agent" that §2.7, M103 and M110 carried is dropped, and so is the mitigation that was kept when D40 replaced `fact-0019`. A role agent still carries its stated reason to exist. Activation testing (does a skill fire on its trigger phrases, M103) is a test of the catalogue, not a usage measurement, and stays. | §2.7, M103, M110, M115–M134 |
| D53 | Department build order (maintainer, revision 2i, 2026-12-08) | **The firm layer first; then technology, security operations and service management; then strategy, marketing and sales; then finance, tax, legal and assurance; industries last.** Every service line is still a priority (D41) and still current work (D39); this fixes the order in which they are built and reviewed. | §2.7, §5.14.1 |
| D54 | Portability (maintainer, revision 2i, 2026-12-08) | **Claude Code only, for now.** M105 stays in the roadmap and does not start. Answers Q68 and Q131: D39 does not release multi-harness work, and D24's limit of one or two pilot harnesses holds for the day M105 starts. | M105, §9, §5.14.1 |
| D55 | Professional review of packs and regulated departments (maintainer, revision 2i, 2026-12-08) | **No professional review is required, for a jurisdiction pack or for a regulated department, before it becomes stable.** Everything carries the "not professional advice" notice. The maintainer first chose a review of every control (Q11), then reversed it when shown that it conflicted with the answer to Q142; this row is the final answer to both. What still binds: `fact-0006` (compliance is never asserted from the absence of evidence), the claims gate and the notices of M112, and D51 (each regulated output still waits for a person). | §2.5, §2.6 rule 7, M112, M115–M134, M132, R50 |
| D56 | Connector catalogue (maintainer, revision 2i, 2026-12-08) | **All seven proposed connectors join the catalogue now:** HubSpot, Zendesk, QuickBooks, Google Ads, Merchant Center, Stripe and Bing Webmaster Tools. Each enters through the same research questions as every other entry (§4.13); none is asserted as verified by this row. Answers Q15. | §4.13, M70 |
| D57 | V12's eager-token ceiling (maintainer, revision 2i, 2026-12-08) | **5,000 eager tokens, configurable**, in place of 1,000: the maintainer accepts more fixed context so that the disciplines are always present. The figure is changed by this revision entry, as T15 requires, and before V12 has a published datum. Answers Q31. | §5.13.1 (V12), M88, §5.14.2 |
| D58 | What the measurements cover (maintainer, revision 2i, 2026-12-08) | **Everything enabled.** V12's budget, the arms of M83 and M84 and the figures of M88 are measured with every plugin enabled, not with the three plugins D23 named. Answers Q122. | §3.3, §5.13.1, §5.14.2, M83, M84, M88 |
| D59 | superpowers: the supporting files and the sister plugins (maintainer, revision 2i, 2026-12-08) | **All of them are requirements.** The five supporting files (persuasion principles, vendored guidance, graphviz flowcharts, shell lint, logo rendering) and the sister plugins enter the roadmap as capabilities to absorb. Extends D28; D33 still holds (no Foundry asset invokes or requires superpowers). Answers Q32. | §5.14.3, M92, M93, M102 |
| D60 | Where the discipline skills live (maintainer, revision 2i, 2026-12-08) | **In a new plugin, `foundry-workflow`.** The owned discipline skills move there from the plan that put them in `foundry-dev` and `foundry-quality`; the gates stay in `foundry-core`, because a gate must not vanish when a plugin is disabled. One plugin is added to the eight of D44. Answers Q84. | §3.3, M93 |
| D61 | The model of the outcome eval (maintainer, revision 2i, 2026-12-08) | **The pilot and the full M84 run use the same model as the real work: the most capable one**, at its higher cost. The model is named from the registry (M68) on the day of the run; no model id is asserted here. Everything else about the pilot (arms, items, k, the M82 and security preconditions) is unchanged. Answers Q101. | M84 |
| D62 | `fact-0004` (maintainer, revision 2i, 2026-12-08) | **`fact-0004` is deleted, not kept as superseded.** This is a named exception to the rule that a fact is never deleted by hand: the deletion is done once, through the memory tooling, with a note of the exception. Not performed by this revision. Answers Q104. | M92; memory |
| D63 | Enforcement level of the disciplines (maintainer, revision 2i, 2026-12-08) | **`tdd`, `design` and `debug` stay at `warn`, permanently; they never become blocking gates.** They are advice that is always present, not rules applied. The blocking gates are the existing ones: the completion gate, the shell and write gates, and contract validation. Answers Q34. | M90, M93, M94 |
| D64 | Small changes at `solo` scale (maintainer, revision 2i, 2026-12-08) | **At `solo`, a small change may skip both the written plan and the two human approval steps.** "Small" is decided from changed files and contract signals; the value is not set (Q35 stays open for it). | M93 |
| D65 | TDD replay corpus (maintainer, revision 2i, 2026-12-08) | **100 sessions.** Answers Q37. | M94 |
| D66 | Per-hook deadline and payload cap (maintainer, revision 2i, 2026-12-08) | **Users may raise or lower both freely.** The defaults are 3000 ms of stdin idle and 1 MiB, once confirmed on three operating systems. Answers Q40. | M95 |
| D67 | Hook latency in CI (maintainer, revision 2i, 2026-12-08) | **No hook-latency limit fails a build.** Latency is measured and published; it is never a CI gate. Drops the CI budget gate of REQ-BENCH-P-003. Answers Q51. | M100, M108, M109 |
| D68 | Overlap policy of a parallel fan-out (maintainer, revision 2i, 2026-12-08) | **`refuse` by default**, not `warn`. Answers Q54. | M101 |
| D69 | Checkpoint under context pressure (maintainer, revision 2i, 2026-12-08) | **Required by default**, not only signalled. Answers Q55. | M101 |
| D70 | Loop limit (maintainer, revision 2i, 2026-12-08) | **No default `maxIterations`.** Whoever launches a loop sets it. Answers Q56 for the limit; the other values of Q56 follow each measurement. | M101 |
| D71 | Session recap (maintainer, revision 2i, 2026-12-08) | **Saved, never injected automatically.** It is read on request only. Answers Q58. | M102 |
| D72 | A repeated correction (maintainer, revision 2i, 2026-12-08) | **A correction becomes a rule automatically after 3 identical corrections in distinct sessions**, not only on the maintainer's word. Answers Q59. | M102, §9, R51 |
| D73 | Retiring facts (maintainer, revision 2i, 2026-12-08) | **A fact is never proposed for retirement because it was not used.** Answers Q60. | M102 |
| D74 | Recall over raw transcripts (maintainer, revision 2i, 2026-12-08) | **Recall also searches raw session transcripts**, not only Foundry's own records. Transcripts hold everything the user typed; they are indexed locally only. Answers Q97. | M102, §9 |
| D75 | Conventional Commits (maintainer, revision 2i, 2026-12-08) | **The check is on by default for user projects**, and can be turned off. Answers Q91. | M98 |
| D76 | A managed configuration layer (maintainer, revision 2i, 2026-12-08) | **Designed now:** a layer installed by an administrator, which the other layers cannot override, in addition to global, team and local. Where ADR-0006 says "no managed layer now", this decision holds and the ADR needs a successor (the ADR is not edited). Answers Q38. | M95 |
| D77 | Rules committed to a repository (maintainer, revision 2i, 2026-12-08) | **They apply at once on first open, without the user accepting them, and their messages reach the model unfiltered.** The maintainer accepts the risk: a cloned repository can inject text through its rule messages. Recorded as R49 and as an input to the limits page. Answers Q47. | M98, M89, R49 |
| D78 | Rule packs at user scope (maintainer, revision 2i, 2026-12-08) | **May be installed freely**, with no explicit flag. Answers Q48. | M98 |
| D79 | Ledger integrity (maintainer, revision 2i, 2026-12-08) | **Both for 1.0:** the hash chain, and signing with a key held outside the repository. Answers Q49. | M99 |
| D80 | The scanner's command (maintainer, revision 2i, 2026-12-08) | **Both:** a dedicated `foundry scan` and a `foundry doctor --security` option, over one implementation. Answers Q94. | M96 |
| D81 | Unattended runs (maintainer, revision 2i, 2026-12-08) | **A requirement, with gates of their own.** In a run with nobody present, an action that is outward, paid, irreversible or regulated happens only if it was pre-authorised for that single run (which action, how much, to whom); otherwise it waits. This is how D51 holds without a person at the keyboard. Answers Q88. | M136, §9 |
| D82 | Statusline and notifications (maintainer, revision 2i, 2026-12-08) | **In both** `foundry-office` and the kernel CLI. Answers Q78. | M66 |
| D83 | Review packs (maintainer, revision 2i, 2026-12-08) | **For all languages in the first wave**, not in an order taken from Track V data. Answers Q85. | M104 |
| D84 | What the analyses declined (maintainer, revision 2i, 2026-12-08) | **Everything the analyses declined enters as requirements:** cross-provider commands, skills with payment authority and scraping skills, personas and self-grading, composite scores, instinct export and promotion, and the rest listed row by row in each analysis. Two limits already decided still bind: anything that costs money or leaves the machine waits for the maintainer's confirmation (D51), and scraping respects the target's terms and the applicable law, verified per source. Answers Q86; the "no personas" limit of Q100 falls with it. | M135, §9, M89 |
| D85 | US healthcare (HIPAA) (maintainer, revision 2i, 2026-12-08) | **Research starts now, toward a US pack;** it is not a published limit. Nothing about the rule is asserted until the research is read at the official source. Answers Q89. | M133, M89 |
| D86 | Data engineering (maintainer, revision 2i, 2026-12-08) | **A new plugin, separate from `foundry-data`.** Its name is not chosen (Q149); until it is, this file calls it the data-engineering plugin. One plugin is added to the eight of D44. Answers Q92. | §3.3, M115, §9 |
| D87 | A parser library for `foundry-graph` (maintainer, revision 2i, 2026-12-08) | **`foundry-graph` gets an exception to the zero-dependency rule, for a parser library, through an `AUTHORING.md` change and an ADR.** The kernel (`foundry-core`) stays zero-dependency. `fact-0002` is restated through the memory tooling: the rule binds the kernel, and the graph plugin is the one named exception. Neither file is changed by this revision. Answers Q108. | M107 |
| D88 | CLI dispatch to plugins (maintainer, revision 2i, 2026-12-08) | **Both:** each plugin keeps its own entry point, and the kernel CLI dispatches `foundry <name> …` to an enabled plugin. The kernel change has its own review. Answers Q110. | M107 |
| D89 | The graph artefact (maintainer, revision 2i, 2026-12-08) | **Tracked by default;** a team may untrack it. Answers Q112. | M107 |
| D90 | Agents on the project map (maintainer, revision 2i, 2026-12-08) | **A live overlay of agents on the project map is accepted.** File paths are recorded in events, locally only; `privacy-engineer` still defines the allowlist. Answers Q113. | M66, M108 |
| D91 | The graph plugin's name (maintainer, revision 2i, 2026-12-08) | **`foundry-graph`.** Answers Q114. | §3.3, M107 |
| D92 | When M109 starts (maintainer, revision 2i, 2026-12-08) | **Together with the base graph (M107 and M108), in parallel.** A capability that sends anything outward still needs the consent of Q128 and the configuration layers of M95. Answers Q121. | M109, §5.14.1 |
| D93 | Planned departments on the home page (maintainer, revision 2i, 2026-12-08) | **Shown, and marked as planned.** The marker is a factual status: a planned department is listed as planned, with its milestone, and never described as if it existed (D37). Answers Q129. | M90 |
| D94 | The word "engagement" (maintainer, revision 2i, 2026-12-08) | **"Engagement" names the firm's work record** (the record M110 calls a mandate). M34's signed authorization for offensive work, unpublished as a contract, is renamed; its new name is not chosen (Q151). Answers Q137. | M110, M34, §4.6 |
| D95 | New role agents in stable plugins (maintainer, revision 2i, 2026-12-08) | **They enter as stable at once.** The consequence, under §2.5: such an agent can never be renamed or removed in a patch; it is deprecated first and removed in the next minor at the earliest. Answers Q146. | §2.5 |
| D96 | The roadmap-sync ceiling (maintainer, revision 2i, 2026-12-08) | **300 writes per run**, in place of 60. The workflow file is changed by its own commit, not by this revision. Answers Q148. | §5.12 |
| D97 | Synthetic respondents (maintainer, revision 2i, 2026-12-08) | **May be generated; always labelled synthetic; never mixed with real responses.** Answers part of Q147. | M131 |
| D98 | The industry list (maintainer, revision 2i, 2026-12-08) | **Open:** more industry packs may be added. Answers part of Q147. | M132 |
| D99 | Tax (maintainer, revision 2i, 2026-12-08) | **A plugin of its own, not inside `foundry-accounting`.** Its name is not chosen (Q150); until it is, this file calls it the tax plugin. One plugin is added to the eight of D44. Answers part of Q147. | §3.3, M123 |
| D100 | Existing documentation and repository context (maintainer, revision 2j, 2026-12-17) | **When a repository already has documentation in another format, Foundry formats that documentation too, and the plugin reads the whole context of the repository.** In the maintainer's words: "se c'è una documentazione esistente con un altro formato deve provvedere a formattare anche l'altra documentazione, il plugin deve anche leggere tutto il contesto del repo e tutto". How "another format" and "the whole context" are read is Q156 to Q158. | §5.17, M137, M138 |
| D101 | What the context covers (maintainer, revision 2j, 2026-12-17) | **Besides the documentation: the code, the environment files and, where useful, the git history.** In the maintainer's words: "deve vedere il codice, gli env, la storia di git eventualmente". When the history is read is Q160. | M137 (code, environment), M138 (git history) |
| D102 | Public documentation (maintainer, revision 2j, 2026-12-17) | **The public documentation is kept up to date too.** In the maintainer's words: "Tieni aggiornata anche la documentazione pubblica". M137 and M138 each have a box for it: the English and Italian pages and the READMEs change in the release that ships the capability. | M137, M138, the release runbook |
| D103 | Operations become capabilities (maintainer, revision 2k, 2026-12-17) | **Every operation done on Foundry that matters in any project is implemented in the plugin.** In the maintainer's words: "tutte le cose che facciamo che sono operazioni che in qualsiasi progetto sono importanti da fare (visione a lungo termine) devono essere implementate nel plugin". Adapting to a platform update is the first operation entered under it; its shape in M139 is the planner's (Q164 to Q167). | §5.18, M139 |
| D120 | Design and craft (maintainer, revision 2n, 2026-12-17, relayed by the coordinator) | "Another very important thing I keep meeting in my work, besides glassmorphism, accessible UI and UX, mobile first and so on, is colour coding, the creation of palettes for logos and for all the alerts, reusable code, very advanced software patterns. Are all these in the plugin we are building? If the answer is no, we must plan to include everything." (translated) | M145 to M150, §5.20 |
| D121 | Existing assets (maintainer, revision 2n, 2026-12-17, relayed by the coordinator) | **Strengthen what is already there:** "Let us also strengthen what is already there." (translated) | M151, §5.20 |

**D47 to D99 (revision 2i)** were decided by the maintainer on 2026-12-08. D47 to D54 are
answers given earlier that day and not yet written here; the rest are the answers to the open
questions, asked one by one. A question answered exactly as this file proposed has no row here:
it is closed in the "Closed by revision 2i" table below. Each row says what it replaces; the
table that follows keeps what was replaced readable.

**Superseded, not deleted (revision 2d).** These earlier decisions stay readable where they were
written; this table says what replaced them.

| Earlier decision | Where it was recorded | Superseded by | What still holds |
|---|---|---|---|
| "Track E does not gate the domain minors" (revision 2, 2026-11-29) | §5.2 point 3 | D24 | Track E's own rules and boxes; it still gates `1.0.0` and stable promotions |
| "Phases 3, 4 and 5 … can run in parallel with Phase 2" (revision 2) | §5.1 | D24 | the technical statement; Phases 2–5 still depend only on Phase 1 |
| "Adoption track in parallel with Phases 2–5, not before" (maintainer, 2026-12-05, fifth round) | **never written into this file**; recorded only in the maintainer's session memory | D24 | nothing of the ordering; validation now comes first |
| "Support all major harnesses", reversing the §9 multi-harness deferral (maintainer, 2026-12-05, fifth round) | **never written into this file**; no harness milestone exists | D24, in part: 1–2 pilot harnesses only before the gate | the §9 row, now marked; no pilot-harness milestone exists yet (§11, revision 2d, open item) |
| "Build a new priority outcome eval" (maintainer, 2026-12-05, fifth round) | `evals/outcome/` and its `MILESTONE-PROPOSAL.md`, never adopted in this file | not superseded: **adopted as M84** | all of it |
| D6, tester sources (2026-11-29) | §5.9 | narrowed by D25 for Track V | D6 for Track E |
| D18, standards covered count as progress (2026-12-05) | §5.7, §10 | narrowed by the §10 amendment of revision 2d | the definition of "covered"; the count is kept, but secondary |
| D24, "none of Phases 2–5 … and no multi-harness wave … starts before the Track V gate" (2026-12-05) | §7.2, §5.13 | **D26, in part** | everything D24 says about breadth: Phases 2–5, M71, M72, M74–M81, M104–M106 and M66 still wait for the gate. What changed: kernel work that makes the validated claim true (M92–M95, M100) no longer waits |
| "depend on `superpowers`, never reimplement it" (pillar, revision 1 onward) and `fact-0004` | §1; `AUTHORING.md` rule 3 and §7; memory | **D28** | "zero runtime dependencies in the kernel" and "no vendored third-party text": Foundry writes its own disciplines and copies none |
| M84 arms "B0, B1 and B2 as `evals/outcome/README.md` defines them" (B1 = Foundry plus superpowers) | M84 scope; V6 | **D27 and D28**, before any datum | B0, the dataset, the judge and V6's confirm and kill rules |
| `fact-0026`, "strictest wins" across governing `.foundry/` directories | memory (as cited by the coordinator; not re-read here) | **D29, in scope only, and only once ADR-0006 is accepted** | "strictest wins" for every key the team layer locks; `fact-0025` (the CLI never widens permissions automatically) in full |
| Revision 2d open item 2, "no pilot-harness milestone exists" | §11, revision 2d | **M105** (after the gate; the harness choice is still Q68) | D24's limit of 1–2 pilot harnesses |
| REQ-SP-005 (coexistence detected and configurable) and REQ-MKT-015 (optional interop), raised by two analyses on 2026-12-08 | `docs/research/parity/` | **D28** | third-party name collisions in general are still reported (REQ-ECCS-001, M103) |
| D22, headline "rules applied, not suggested" (2026-12-05) | §1, §7.2, M90, V2, V5 | **D30** | the sentence, as the proof; its conditions on M82 and M83; the cut words until M84 |
| D23, only three plugins on the README and home page (2026-12-05) | §1, §3, M90, §9 | **D30** | nothing is removed from the marketplace; the three plugins remain the set M83, M84 and M88 measure, until Q122 is answered |
| D27, the pilot as "a scheduled step after the arm redesign" (2026-12-08) | M84 | **D35, in timing only** | the pilot's design: B0 against B1, 9 items, k = 3, 54 runs |
| D29, "a locked key cannot be loosened; unlocked keys may be overridden locally", and revision 2e's sentence that no layer can switch off the protection of the configuration files | M95 | **D34, in part** | the three layers, the precedence, team locks, the inspection command, the migration. Removed: any floor other than a team lock |
| "Where the middle set sits is not decided" and "M101 is placed with the P0 set by the planner" (revision 2e) | §5.14.1 | **D31** | the dependencies of §5.11 |
| "M107's order and its 29 declines are open" (revision 2e) | M107, §9 | **D31 and D32** | every design decision of M107 that D32 does not touch: no parser dependency, a derived cache, nothing eager |
| M92's exit criterion that allowed the name on comparison pages "as the planner's reading" (revision 2e) | M92 | **D33** | the rule is now the maintainer's, and it adds the eval arm and `NOTICE` |
| D24, breadth clause: "every standards milestone, every multi-harness wave beyond 1–2 pilot harnesses, and the Phase 2 department expansion start only after the Track V gate passes" (2026-12-05) | §7.2, §5.1, §5.2, §5.4–§5.7, §5.13, §9 | **D39**, for the phases and the standards milestones | the multi-harness limit, until Q131 is answered; Track V's tests, thresholds and what it gates for the launch |
| D26 and D31, breadth clause: "catalogue breadth (stacks, business, more skills and agents; M104–M106 and Phases 2–5) waits for the Track V gate" (2026-12-08) | §5.14.1 | **D39** | everything D26 and D31 start now; M108 after M107's token measurement |
| `fact-0019`, "the business plugin ships machinery, not role files", and the sentences of §1 and §2 that used it to keep role agents out | memory; §1, §2.2 | **D40** | the lesson, as a measured risk: a stated reason and a usage signal per role agent, unused ones reported (§2.7). `fact-0011` is untouched |
| D40, "a complete department per service line (own role agents, skills, hooks, contracts)", for the industries line (2026-12-08) | §1, §2.7 | **D43, for industries only** | D40 for every other service line; `foundry-industry` and `foundry-robotics` are complete departments |
| D34's answer to Q44, "no absolute floor: a personal layer may set `enforcement: off` unless the team locks it" (revision 2f) | M95, the "Closed by revision 2f" table | **D45, as far as ADR-0005 decides the floors** | local wins except team locks; the write gate on every configuration layer ships before the layers |
| D36, the response commitments beyond the first response: "initial assessment within 7 working days" and "fix within 30 days" (2026-12-08) | `SECURITY.md`, the site security pages | **D49, in part** | security fixes for the latest release only; a first response within 7 days |
| D40, the mitigation kept when it replaced `fact-0019`: "a usage signal per role agent, unused ones reported" (2026-12-08) | §2.7 points 2 and 3; M103; M110; the last box of M115 to M134 | **D52, in part** | a complete department per service line; a stated reason per role agent; the order check, then contract or gate, then agent (§2.3). The row above that lists the usage signal as what still holds of `fact-0019` is read with this one |
| D41, "no order among them is decided" (2026-12-08) | §2.7 | **D53, in part** | every service line is a priority; D39 (all are current work) |
| D24, the pilot-harness clause as "the harness choice is Q68", and the reading that D39 might release multi-harness work (Q131) | §9, M105 | **D54, in part** | D24's limit of one or two pilot harnesses; M105 stays in the roadmap, not started |
| D27 and D35, the pilot's model, `claude-sonnet-5-5` (2026-12-08) | M84 | **D61, in part** | the arms, the nine dev items, k = 3, the 54 runs, and D35's wait for M82 and the six security preconditions |
| D29 and D34, "three user-facing layers" (global, team, local), and ADR-0006's "no managed layer now" (2026-12-08) | M95; `docs/adr/0006` | **D76, in part** | the three layers and their order; local wins except team locks (D34); the write gate on every layer. ADR-0006 is not edited: where it and D76 differ, D76 holds until a successor ADR is written |
| ADR-0006, a local file is read from the outermost governing directory only, for the case of a local file that git tracks | `docs/adr/0006` | **D47** | the rest of ADR-0006's resolution order; the ADR is not edited |
| D30, the proof sentence "rules applied, not suggested" (first set on 2026-12-05 and kept as the proof on 2026-12-08), as far as it was read to cover the discipline skills | §1, M90, M93 | **D63, in part** | the sentence, for the gates that block (completion, shell and write, contracts). The disciplines are advice at `warn`; no page may present `tdd`, `design` or `debug` as enforced |
| V12's pre-registered ceiling of 1,000 eager tokens for three plugins (revision 2d; §5.13.1 freezes thresholds before any data) | §5.13.1, M88, §5.14.2 | **D57 and D58** | the freeze rule for every other threshold; V12's kill rule and method. The change is made before V12 has a published datum and is the revision entry T15 asks for |
| The three-plugin measurement set: "the three plugins remain the set that M83, M84 and M88 measure", which outlived the showcase decision of 2026-12-05 | §3.3, §5.14.2 | **D58** | nothing of that set; the measurements cover every plugin |
| The practitioner-review condition: Q11's proposal (a qualified professional reviews `critical` controls before a pack is stable), M112's box "no regulated department leaves `incubating` before a named practitioner has reviewed it" (REQ-CONS-FIN-013), M132's sector-practitioner box, and the Owner line of M115 to M134 | §2.5, M112, M132, M115–M134 | **D55** | the "not professional advice" notice; `fact-0006`; the claims gate of M112; D51 (each regulated output waits for a person). REQ-CONS-FIN-013 stays in the register; marking it as not adopted by D55 is done there, not by this revision. A practitioner review that someone offers is still recorded as Track E evidence (§2.6 rule 7); it gates nothing |
| `fact-0002`, "zero runtime dependencies" read as binding every plugin | memory; `AUTHORING.md` | **D87**, for `foundry-graph` only | the kernel stays zero-dependency; every other plugin keeps the rule; `npm` stays allowed only under `site/` until the `AUTHORING.md` change and the ADR exist |
| `fact-0004`, kept as superseded (the row above, revision 2e), and the rule "a fact is never deleted by hand" | memory | **D62**, as one named exception | the rule, for every other fact; superseded facts stay readable |
| REQ-BENCH-P-003, a hook latency budget gated in CI | M100; `docs/requirements/parity-register.md` | **D67** | hooks time themselves; `foundry bench hooks`; the figures are published. The requirement stays in the register; marking its CI gate as not adopted is done there, not by this revision |
| §9, "Automatic skills learned from logged prompts: never automatically, only through `memory-curator`" | §9, M09, M102 | **D72**, for a correction repeated 3 times in distinct sessions | no skill is learned from logged prompts; every other candidate is still reviewed by the curator (Q57, answered as proposed) |
| §9, "Recall over raw local transcripts: after `1.0.0`, with a threat model" | §9 | **D74** | local only; the user-scope fact root (REQ-ECCP-013) stays in §9 |
| §9, "Unattended runs: insufficient evidence of value" | §9 | **D81** | D51, through per-run pre-authorisation |
| §9, "The items the analyses themselves declined: deliberately deferred trade" | §9 | **D84** | D51 for anything paid or outward; scraping within the target's terms and the law. The pillars they were declined under (evidence over claims, mechanisms over prompts, no data leaving the machine without consent) are restated per item in M135 |
| §9, "Data-pipeline engineering: no owner passes the plugin test yet" | §9 | **D86** | the owner test (§3.1): the new plugin is created by the author-new-plugin runbook |
| M66's event allowlist, "records no file path" (revision 2e) | M66 | **D90** | local only; `privacy-engineer` defines the allowlist; nothing hosted (§9) |
| M110, "the record is named mandate and M34's `engagement.v1` keeps its name, unless Q137 decides otherwise" (revision 2g) | M110, M34, §4.6 | **D94** | the record's eight required fields and its states; the gate of M34, under a name still to choose (Q151) |

**Still open:**

| # | Question | Recommendation |
|---|---|---|
| Q5 | Where do business operations live? | Decided on evidence in M33. The default is `foundry-business`. |

**Open questions (2026-12-08, after revision 2f).** Each is stated as a question. The last column
is the planner's view if asked; it is never the maintainer's answer, and nothing is built on it.
They are collected from §7 of every analysis, from both benchmarks, from the external review and
from revisions 2e and 2f, and deduplicated: where several sources ask the same thing the question
appears once, with its sources. Sources: SP = superpowers analysis; ECCA, ECCS, ECCP, ECCX = the
four ECC analyses; K410E, K410B = the two claude-skills analyses; MKT = competitors; BE, BP = the
measurement and performance benchmarks; EXT = the external review.

**Closed by revision 2i** (2026-12-08; the question, then what closes it). The maintainer answered
these in an interactive session. 83 questions are closed in full (45 by a decision, D47 to D99; 38 answered
exactly as this file proposed, so they have no decision row) and 2 in part. Where the maintainer
gave two answers to one question in that session, the later one is the answer written here.

| # | Question, as it was asked | Closed by | Answer |
|---|---|---|---|
| Q2 | Is `pack.v1` (a documented format, not a schema file) a "published contract" under the never-edit rule? | the maintainer | answered 2026-12-08: as proposed. `pack.v1` is a published contract and is never edited |
| Q7 | Does retiring `handoff.v1` count as E7's "real deprecation"? | the maintainer | answered 2026-12-08: as proposed. It counts for E7 only through the full `api-deprecation` steps with real consumers |
| Q9 | Gate `WebFetch` toward targets during an engagement? | the maintainer | answered 2026-12-08: as proposed. `WebFetch` toward targets is gated only while an engagement is active |
| Q10 | Support Windows for offensive tooling natively, or only through WSL? | the maintainer | answered 2026-12-08: as proposed. WSL only; native Windows offensive tooling is out of scope until requested |
| Q11 | Must jurisdiction packs reach `lastReviewed` by a qualified professional before stable? | D55 | No. No professional review is required before a pack is stable; every pack carries the "not professional advice" notice. (The maintainer first answered "every control", then reversed it.) |
| Q13 | Where do M68–M70 sit? (revision 2b, provisional) | the maintainer | answered 2026-12-08: as proposed. M68 to M70 stay in Phase 1 |
| Q14 | How strong is the enforcement of token budgets and of the model policy? (revision 2b, provisional) | the maintainer | answered 2026-12-08: as proposed. Budgets warn by default and stop only if the M69 spike proves it enforceable; the model audit gates CI; the adversarial-class invariant is never relaxed |
| Q15 | Which proposed connectors (§4.13) join the catalogue's measure? | D56 | All seven join the catalogue now |
| Q16 | Does `models.json` belong in `foundry-core` or in `foundry-economics`? | the maintainer | answered 2026-12-08: as proposed. `models.json` in `foundry-core`; prices stay in `foundry-economics` |
| Q30 | V7 was frozen against the phrase-matching gate; M94 replaces it. Run V7 before M94, after, or both? (ECCS Q10) | the maintainer | answered 2026-12-08: as proposed. V7 runs both before and after M94, each rate labelled with the gate measured |
| Q31 | V12's budget (≤ 1,000 eager tokens for three plugins) against the skills M93 adds: keep or revise before the first datum? | D57 | Revised: 5,000 eager tokens, configurable, measured with everything enabled (D58) |
| Q32 | D28 says every capability. Are five supporting files of superpowers capabilities to absorb (persuasion principles, vendored vendor guidance, graphviz flowcharts, shell lint, logo rendering)? May the visual companion wait for M66? Does D28 extend to the sister plugins? (SP Q6) | D59 | Yes, all of it: the five supporting files and the sister plugins are requirements |
| Q34 | Ship `tdd`, `design`, `debug` at `warn` until each has a measured false-block rate, then `gate` in the `team` profile? What false-block rate is acceptable? (SP Q2; ECCS Q3) | D63 | They stay at `warn` permanently and never become blocking gates |
| Q35, in part | The small-change threshold for the design gate and the plan artifact: which measure and value, and may `solo` skip the plan or disable both human gates? (SP Q3; ECCA Q8; ECCS Q4) | D64 | At `solo`, a small change may skip both the plan and the two approval steps; the measure is changed files and contract signals. **Still open:** the value |
| Q36 | Values carried from the source unless changed: 3 failed fixes, 5 fix rounds, escalation after round 3, repair attempt and iteration bounds; and the ones the analysis names without a value: routing corpus size, routing precision and recall, routing context cap, scenarios per asset, diagnosis output cap (SP Q11; ECCA Q11) | the maintainer | answered 2026-12-08: as proposed. The carried numbers (3 failed fixes, 5 fix rounds, escalation after round 3) are declared defaults, configurable; the others are decided before the corpus is frozen |
| Q37 | Size of the TDD replay corpus (SP Q11) | D65 | 100 sessions |
| Q38 | Does Foundry also need a managed layer installed by an administrator, as Claude Code has, or are team locks enough? | D76 | Yes: a managed layer is designed now |
| Q40 | Per-hook stdin idle deadline and payload cap, and may users lower but never raise them? (ECCP Q-2) | D66 | Users may raise or lower both freely; defaults 3000 ms and 1 MiB once confirmed on three operating systems |
| Q41 | Scan third-party plugin content by default (findings against other vendors' assets), or only with a flag? (ECCX Q8) | the maintainer | answered 2026-12-08: as proposed. Third-party plugin content is scanned by default and reported under its own source kind |
| Q45 | Is a fixed gate set a principle or a stage? A user-authored rule format changes what "applied" means (MKT Q4) | the maintainer | answered 2026-12-08: as proposed. The fixed gate set is a stage; user-authored rules are data, evaluated deterministically |
| Q46 | Per-regex time limit for user rules, and is a timeout on a `warn` rule silent or reported? (ECCP Q-1) | the maintainer | answered 2026-12-08: as proposed. A timeout on a `warn` rule is reported; the value follows a measurement on Windows |
| Q47 | Are rules committed to a repository trusted on first open? They can only restrict, but their messages reach the model (ECCP Q-15) | D77 | Yes: they apply on first open, and their messages reach the model unfiltered (risk R49) |
| Q48 | May rule packs be installed at user scope, which affects every project? (ECCA Q3) | D78 | Yes, freely |
| Q49 | Is ledger signing with a key outside the repository in scope for 1.0, or only the hash chain? (K410B Q7) | D79 | Both: the hash chain and signing with a key outside the repository |
| Q50 | Release provenance: an attestation in CI, a detached signature with an offline key, or both; who holds the key; and does M91 wait for it? (ECCX Q7) | D50 | A keyless attestation through the release workflow's identity; M91 waits for it |
| Q51 | The hook latency budget per operating system and per tool call, and does M66's threshold become the budget for **all** hooks? (BP REQ-003; ECCP Q-3) | D67 | No limit in CI: latency is measured and published and never fails a build |
| Q52 | Who is the second labeller of gate events? One labeller gives no kappa (BE §1) | the maintainer | answered 2026-12-08: as proposed. A second human, still to be found |
| Q53 | Checkpoint threshold as a share of the turn budget (the benchmark used 70%) | the maintainer | answered 2026-12-08: as proposed. 70% of the turn budget, tuned on measured waves |
| Q54 | Default overlap policy for parallel fan-out: `warn` or `refuse`? (SP Q11) | D68 | `refuse` |
| Q55 | Context-pressure tiers, and should a required checkpoint ever be the default? (ECCP Q-12) | D69 | Yes: a checkpoint is required by default |
| Q56 | Default `maxIterations` and token budget for loops per scale profile; runs per variant and the noise rule for a measured improvement (ECCS Q5, Q6) | D70 | No default `maxIterations`; whoever launches the loop sets it. The other values follow each measurement |
| Q57 | §9 rejects "automatic skills learned from logged prompts". Are event-derived candidates reviewed by the curator outside that rejection? (ECCP Q-14) | the maintainer | answered 2026-12-08: as proposed. Event-derived candidates reviewed by the curator are outside the §9 rejection; D72 adds one automatic case |
| Q58 | Session recap: token cap, maximum age for injection, retention (ECCP Q-7) | D71 | Saved; never injected automatically; read on request |
| Q59 | How many distinct sessions make a pattern a candidate, and does a correction become a rule on count, on the maintainer's word, or both? (ECCP Q-5; K410E Q6) | D72 | On count: automatically after 3 identical corrections in distinct sessions |
| Q60 | Fact-usage window and the sessions-without-recall threshold for a retirement candidate (ECCP Q-6) | D73 | None: a fact is never proposed for retirement on usage |
| Q63 | Maximum age of `lastVerified` for skills, runbooks and data, and fail or warn on expiry? (ECCS Q2) | the maintainer | answered 2026-12-08: as proposed. An expired `lastVerified` warns first and fails after one release |
| Q65 | Routing: suggestions per prompt, the precision and recall bar before hints are on by default, and which skills form the eager core (ECCP Q-13; K410B Q1) | the maintainer | answered 2026-12-08: as proposed. One skill hint per prompt; the precision and recall bar still needs a number |
| Q66 | Are community stack packs acceptable for stacks outside the mission's eleven, or do those stay published limits? (ECCS Q11) | the maintainer | answered 2026-12-08: as proposed. Community stack packs are accepted once M104 ships the format; published limits until then |
| Q68 | Is Claude Code only a permanent stance, and if not, which one or two pilot harnesses? (MKT Q1; ECCP Q-17; K410E Q5; EXT item 7) | D54 | Claude Code only, for now; M105 does not start |
| Q70 | Which plugin owns the metric registry? (K410B Q3) | the maintainer | answered 2026-12-08: as proposed. `foundry-business` owns the metric registry |
| Q73 | If M83's comparator arm shows the first-party example rule denies the same cases, does the headline move from the gate to the set (schemas, memory, runbooks, honest limits)? (MKT Q2) | the maintainer | answered 2026-12-08: as proposed. The claim moves to the set (contracts, memory, runbooks, honest limits); the fallback sentence is fixed before the arm runs |
| Q75 | `memoryRetrieval.minScore`: the hook uses 3, the configuration default is 1. Which becomes the default when the hook honours the setting? | the maintainer | answered 2026-12-08: as proposed. 3 is the default (`memoryRetrieval.promptMinScore`) |
| Q76 | The legal values the business analysis lists (its §6.3), including the Art. 50 date that differs in scope from M60's: who verifies them, and when? | the maintainer | answered 2026-12-08: as proposed. `evidence-verifier` checks every legal value at the official source before it becomes data; neither Art. 50 date is asserted until then |
| Q77 | Who owns the quarterly competitor watch: an agent, or the maintainer? (MKT Q6) | the maintainer | answered 2026-12-08: as proposed. An agent runs the quarterly watch; the maintainer reads the diff |
| Q78 | Do the statusline and notifications live in `foundry-office` or in the kernel CLI? (ECCP Q-19) | D82 | Both |
| Q80 | Default significance and power for experiments, and excerpts and participants per research insight, or must each study state its own? (K410B Q5, Q6) | the maintainer | answered 2026-12-08: as proposed. Each study states its own significance, power and participant numbers; the check verifies they were declared first |
| Q84 | Do the discipline skills live in `foundry-dev` and `foundry-quality` with gates in `foundry-core`, or in a dedicated development-workflow plugin? (SP Q1) | D60 | A dedicated plugin, `foundry-workflow`; the gates stay in the kernel |
| Q85 | First-wave languages for review packs: the order the analysis lists, or the order Track V interviews give? (ECCA Q1) | D83 | All languages in the first wave |
| Q86 | Confirm the items the analyses themselves declined (their appendices): cross-provider commands, payment-authority and scraping skills, personas and self-grading, composite scores, instinct export and promotion, and the others listed per analysis (ECCA Q7; ECCX Q9) | D84 | Not confirmed: every declined item enters as a requirement (M135) |
| Q87 | Accept the name risk (R25), or a legal read first; an own domain before M91? (MKT Q3, Q5) | the maintainer | answered 2026-12-08: as proposed. A legal read on the name before the public launch (M91) |
| Q88 | Are unattended runs inside the mission, and should Track V test the need? (K410B Q9) | D81 | Inside the mission, as a requirement with per-run pre-authorisation (M136) |
| Q89 | HIPAA: a published limit, or a research task for the US pack? (ECCS Q12) | D85 | A research task, started now, toward a US pack |
| Q91 | Is Conventional Commits a default for user projects, or opt-in? (ECCA Q4) | D75 | On by default for user projects; can be turned off |
| Q92 | Does a data engineer pass the owner test for `foundry-data`, or is it a new plugin? (K410E Q10) | D86 | A new plugin; its name is Q149 |
| Q94 | `foundry scan`, or `doctor --security`? (ECCX Q1) | D80 | Both |
| Q95 | Accept "command text only, not a firewall" as permanent, or also document (not ship) an isolation recipe? (ECCX Q6) | the maintainer | answered 2026-12-08: as proposed. "Command text only, not a firewall" is a permanent stated limit, with a documented isolation recipe |
| Q97 | Does Foundry's recall stay limited to its own records, given that a third-party recall plugin may be installed beside it? (ECCP Q-16; SP Q7) | D74 | No: recall also searches raw session transcripts, indexed locally only |
| Q100 | Should the F12 to F14 limits of the business analysis (no personas, no legal advice, no personal productivity) be on the first screen or on the limits page? (K410B Q10) | the maintainer | answered 2026-12-08: as proposed for "no legal advice" and "no personal productivity", which go on the limits page; "no personas" falls with D84 |
| Q101 | The pilot runs on a cheaper model than most measured output used. Is the full M84 run on the same model, or is the under-pricing accepted and stated? (BE §5) | D61 | The pilot and the full run both use the most capable model, at its higher cost |
| Q103 | When ECC is installed beside Foundry and a bare command name collides, does Foundry warn only, or offer to disable the colliding command for the project? (ECCA Q5) | the maintainer | answered 2026-12-08: as proposed. Warn only, through `doctor`; never modify another plugin |
| Q104 | `fact-0004`: supersede it (history kept) or delete it, given "remove all references"? (SP Q9) | D62 | Delete it, through the memory tooling, as a named exception |
| Q108 | Should `foundry-graph` get an exception to the zero-dependency rule, for a parser library, through an `AUTHORING.md` change and an ADR? (its Q2) | D87 | Yes, through an `AUTHORING.md` change and an ADR; the kernel stays zero-dependency |
| Q110 | May the kernel CLI gain a generic dispatch so that an enabled plugin serves `foundry <name> …`, or does the plugin keep its own entry point? (its Q5) | D88 | Both |
| Q112 | Is the graph artefact untracked by default, with tracking a team choice? Tracked or not in Foundry's own repository? (its Q7) | D89 | No: tracked by default; a team may untrack it |
| Q113 | M66's event allowlist records no file path. A live overlay of agents on the project map would need one. Acceptable, and under what allowlist? (its Q8) | D90 | Yes: the overlay is accepted, with file paths in events, local only |
| Q114 | Is `foundry-graph` the name? Plugin names are never renamed (its Q9) | D91 | Yes |
| Q117 | Is the blast-radius gate a category of the security-levels ADR (M97), or does it keep its own key? (its Q12) | the maintainer | answered 2026-12-08: as proposed. The blast-radius gate keeps its own key, default off, declared in M95's registry |
| Q121 | When does M109 start: with M108, after it, or after the Track V gate? D32 puts the 29 capabilities in the roadmap and does not order them | D92 | With M107 and M108, in parallel |
| Q122 | After D30, which plugins do V12's budget, the arms of M83 and M84 and M88's figures cover: the three D23 named, or every department the home shows? | D58 | Every plugin, enabled |
| Q123 | After D30, which sentence do V2 (message) and V5 (substitution) test: the mission, the proof ("rules applied, not suggested"), or both? Both tests were written against the D22 sentence and neither has a datum | the maintainer | answered 2026-12-08: as proposed. V2 and V5 test both the mission sentence and the proof sentence, recorded separately |
| Q124 | REQ-GRAPH-045 is the source's hosted product for continuous graphs. Does Foundry operate a hosted service, or does it only make continuous graphs run on the user's own machines? §9 has excluded a hosted service since revision 2 | the maintainer | answered 2026-12-08: as proposed. No hosted service: continuous graphs run inside Foundry on the user's own machines, and §9 stands. (The first answer, "yes", was corrected by the maintainer in the same session.) |
| Q126 | REQ-GRAPH-052 names installers for sixteen other assistants, and D24 allows one or two pilot harnesses after the gate. Which governs? | the maintainer | answered 2026-12-08: as proposed. The sixteen installers stay requirements, built harness by harness later (D24, M105) |
| Q128 | How fine is the consent D32 requires for a capability that sends: each send, each session, or once per project in a configuration layer? | the maintainer | answered 2026-12-08: as proposed. Consent once per project; the destination is shown at each send |
| Q129 | D30's home shows all departments. Thirteen plugins exist and twelve more are planned. Are planned departments shown, marked as planned, or only what is installed today? | D93 | Shown, marked as planned, each with its milestone |
| Q130 | Does M82 ship as the next patch, before Phase 1 closes, and is T7 widened to `guard-write` and to writes made through the shell? Accepting both pauses feature milestones (T7's response), which conflicts with "Phase 1 close-out first" (revision 2d, open item 6) | the maintainer | answered 2026-12-08: as proposed. Yes to both: M82 is in the release numbered `0.3.0` (D46), and T7 is widened to `guard-write` and to writes made through the shell |
| Q131 | D39 names the departments and Phases 2–5. Does it also release multi-harness work (M105, and the installers of REQ-GRAPH-052) from the Track V gate, or does D24's limit of one or two pilot harnesses after the gate still hold? | D54 | No: D24's limit holds |
| Q134 | D41 makes every service line a priority, and one person reviews everything. In what order is review time given when several departments are ready at once? | the maintainer | answered 2026-12-08: as proposed. First what unblocks the most downstream work, then what a tester would meet first; D53 gives the build order |
| Q137 | `engagement.v1` is the name M34 gives the signed authorization for offensive work. The firm's word for a piece of work is also "engagement". Is the new record `mandate.v1`, or is M34's unpublished contract renamed? (operating-model Q1) | D94 | "Engagement" for the firm's work record; M34's contract is renamed (Q151) |
| Q139 | Do the firm-layer files and the engagement office live in `foundry-core`, or in `foundry-business`, which is off by default at `solo`? Is the independent quality reviewer a kernel agent? (strategy QS-04; operating-model Q10, Q16) | the maintainer | answered 2026-12-08: as proposed. The machinery in `foundry-core`; the engagement office in `foundry-business` |
| Q140 | Are mandate records and advisory case files tracked in git? Tracking keeps the trail and puts the request text into the history of a repository that may be public (operating-model Q13; strategy QS-09) | the maintainer | answered 2026-12-08: as proposed. Tracked by default; the owner may ignore them |
| Q142 | Who is the named practitioner per profession, and the sector practitioner per industry, that reviews a regulated department before it leaves `incubating`? Which jurisdictions are the first entries of the reserved-acts register? Who settles the wording of the boundary notices? (finance Q9, Q12; industries Q12; operating-model Q12) | D55 | Nobody: no practitioner review is required before a regulated department leaves `incubating` |
| Q145 | Several firms refused automated retrieval and are absent from the analyses, and the notes behind the operating-model analysis are outside the repository. Are the firms read another way, and are the notes committed? (finance Q10; technology Q11; strategy QS-11; market Q-MKT-02; industries Q1; operating-model Q17) | the maintainer | answered 2026-12-08: as proposed. The absence is accepted and stated; the notes are committed |
| Q146 | May new agents be added to plugins that are stable, given that §2.5 forbids removing a stable asset later? Do the agents whose contract carries no verdict sign through a review device, or do their contracts change? (finance Q13; operating-model Q15) | D95 | Yes, and they enter as stable at once |
| Q147, in part | Department questions: does tax stay inside `foundry-accounting`; who owns data engineering (Q92); how `security-lead` relates to `security-architect` and `detection-engineer` to M38; which platform family first; which command categories count as a production deploy; the hosts of customer experience, commerce and communications, and seven departments in one marketing plugin; may synthetic respondents ever be generated; is the list of fourteen industries closed; is a legal pack for the promotion of medicines and devices wanted first; does a release with no trace run block or only report; and which of two official dates of the machinery regulation is the application date, to be read by `evidence-verifier` (finance Q3; technology Q2, Q6 to Q9, Q12; market Q-MKT-04 to -06, -14, -15; industries Q6, Q7, Q11, Q14) | D97, D98, D99 | Synthetic respondents are allowed and always labelled (D97); the industry list is open (D98); tax is a plugin of its own (D99). **Still open:** the rest, answered when each milestone starts |
| Q148 | The roadmap sync creates one issue per milestone, and the workflow's ceiling is 60 writes per run. Revision 2g's plan is reported in §11. If a plan exceeds the ceiling, is it applied in two runs, or by a deliberate bulk run? | D96 | Raised to 300 writes per run |

**Closed by revision 2g-a** (the question, then the decision that answers it):

| # | Question, as it was asked | Closed by | Answer |
|---|---|---|---|
| Q39 | On an unsupported Claude Code version: warn for the looser levels and block for the stricter ones? | D45 | As ADR-0005 states it for M95's preflight, by the level of the category the inactive gate belongs to |
| Q43 | Level names `relaxed`, `standard`, `strict`, `locked`, or the scale vocabulary? | D45 | Those four names |
| Q44 | Are there absolute floors, or can the master switch turn everything off? (closed once by D34) | D45 | As ADR-0005 decides the floors; where that differs from D34's answer, the ADR governs |
| Q135 | Is an industry a pack or a department? | D43 | A pack, with two departments beside the packs |
| Q136 | Which of the nine named plugins become plugins? | D44 | Eight; `foundry-embedded` is not created now |


**Numbering.** Revision 2e numbered its questions from Q30 on the assumption that D and Q share
one sequence. From revision 2f they are two sequences: D30 to D37 are decisions and Q30 to Q37
are questions, and neither is the other. Always write the letter.

**Closed by revision 2f** (the question, then the decision that answers it):

| # | Question, as it was asked | Closed by | Answer |
|---|---|---|---|
| Q32, in part | Does "remove all references" include naming superpowers as a competitor on comparison pages and in V5? | D33 | No: the name may appear on comparison pages. The rest of Q32 is still open |
| Q33 | Keep one attribution line in `NOTICE`, or no mention at all? | D33 | Keep the attribution |
| Q44 | Are "credential writes denied" and "switchboard always asked" absolute floors, or can the master switch turn everything off? | D34 | No absolute floor: a personal layer may set `enforcement: off` unless the team locks it. The write gate on the configuration layers is the barrier |
| Q72 | graphify: what is wanted, and does it fit the zero-dependency kernel? | the analysis, D31, D32 | A project plugin with all of the source's functionality; the dependency question continues as Q108 |
| Q74 | May a superpowers-only competitor arm exist under `evals/`? | D33 | Yes, as the comparison arm |
| Q82 | Where does the middle set (M96, M97, M98, M99, M102, M103) sit relative to the Track V gate? | D31 | It starts now |
| Q83 | Is M101 in the set that starts now? | D31 | Yes |
| Q105 | Does the approved pilot wait for M82? | D35 | Yes, and for six security preconditions |
| Q106 | Do the analysis's 29 declines stand against "all of graphify's functionality"? | D32 | No: all 29 are requirements (M109) |
| Q107 | Does M107 start now, and does M108 wait for the gate or for M107's measurement? | D31 | M107 starts now; M108 after M107's token measurement |

*Order, scope and Track V.*

| # | Question | Blocks | The planner's view, if asked |
|---|---|---|---|
| Q102 | Revision 2d's open items 1 and 3 to 8 are still open (printed Phase 2 targets; the unwritten "in parallel" decisions; the base branch; `CLAUDE_CODE_THRIFTY_SONIC`; M82 and T7, now Q130; the closure rule and the V9 lower bound; sources a public reader cannot open) | §11 | Unchanged from revision 2d |

*Strictness, thresholds and defaults (no number below was supplied by the maintainer).*

| # | Question | Blocks | The planner's view, if asked |
|---|---|---|---|
| Q35 | The small-change threshold at `solo` (D64): which value of changed files and contract signals? (SP Q4; rest answered by D64, revision 2i) | M93 | Changed files and contract signals; no value is given |
| Q61 | Maximum import bundle size (ECCP Q-8) | M102 | No value is given |
| Q62 | How many shared trigger phrases are a collision, at what document frequency is a phrase generic, top-1 or top-3 routing, and scope `foundry` or `installed`? (ECCS Q1) | M103 | Measure Foundry's own catalogue first, then set the value that yields zero false collisions on it |
| Q64 | Activation gate: minimum rate and maximum drop, on interval bounds or point estimates; a tier label at all; staleness of a measurement (K410E Q1, Q2) | M103 | Interval bounds; no tier label below a set lower bound |
| Q98 | Monthly ceiling for scheduled activation runs, and API key or subscription token? (K410E Q7) | M103 | No value is given; every run prints its envelope first |
| Q99 | Values still missing, each needed before its feature has a default: consecutive MCP failures before calls are held (ECCP Q-4); related facts per evolution candidate (ECCP Q-9); asset-health windows and the "declining" threshold (ECCP Q-10); how long an agent waits before the office notifies (ECCP Q-11); script time limit for an asset self-test (K410E Q3); sign-off round cap and which actions need a sign-off by default (K410E Q4); conventions sampling tiers (ECCS Q8); post-deploy percentile and window (ECCS Q7); a default cooling-off length (K410B Q4) | M95, M102, M103, M66, M93, M98, M32 | None is invented here |

*Security, configuration and trust.*

| # | Question | Blocks | The planner's view, if asked |
|---|---|---|---|
| Q42 | `finding.v2` now, with M63 pulled forward for that contract only, or a report wrapper first? Dispositions inside `review.v2` or in `finding.v2`? (ECCX Q3; SP Q12) | M96, M93, M63 | One `finding.v2` serving both needs, decided once |
| Q93 | Keep exit codes 0, 1, 2 with detail in the report, or reserve more codes? (K410E Q8) | M96, M100 | Keep 0, 1, 2 (fact-0012) |

*Breadth, ownership and stance.*

| # | Question | Blocks | The planner's view, if asked |
|---|---|---|---|
| Q67 | Default Unicode normalisation form for locale checks (ECCS Q9) | M104 | No value is given |
| Q69 | Validity period of organisation-profile fields, by field (K410B Q2) | M106 | No value is given |
| Q71 | Is a Markdown subset acceptable for offline rendering, and which constructs are required? (K410B Q12) | M106 | Yes; the constructs the shipped templates use |
| Q79 | Does the competitor register belong to `foundry-marketing` or `foundry-growth`? (K410B Q11) | M25 | `foundry-growth` already reads it; decide with M25 |
| Q81 | May M71 gain domains, changing its "25 of 25" measure? (K410B Q8) | M71 | Rows in existing domains |
| Q90 | Reconcile the PLANNED verdicts on M35 in the skills analysis with the security analysis before either is decided (ECCS Q13) | M35 | At the Phase 3 opening |
| Q96 | Do over-the-air update rules join M54 or `foundry-mobile` scope? (ECCA Q10) | M54 | M54 |

*The project-graph plugin (M107, M108, M109; questions of `graphify.md` §7).*

| # | Question | Blocks | The planner's view, if asked |
|---|---|---|---|
| Q109 | For the token measurement: how many questions, on which repositories, what paired difference with what floor on correctness may be described as "the graph reduces tokens", and who approves the cost? (its Q4) | M107 | No wording until a run exists; the maintainer approves the printed envelope, as for M84 |
| Q111 | Values for the graph keys that have none (file, graph and query budgets, impact depth, gate threshold, viewer and report limits, debounce, the fixture sizes and the time and memory budgets) (its Q6) | M107, M108 | None is invented here; criteria use test inputs |
| Q115 | REQ-ECCA-015(b) (a token-bounded map with a drift check, in M93) and REQ-GRAPH-019 and -028 are one need. Which owns the box? (its Q10) | M93, M108 | REQ-GRAPH-019 implements it; M93's as-built inventory reads the map when the plugin is enabled and works without it |
| Q116 | Which languages first for external indexes, and which index formats may be read? (its Q11) | M108 | An ADR from `tech-scout`; the order Track V interviews give |
| Q118 | Below what measured precision or recall of `matched` edges does the symbol tier ship off by default? (its Q13) | M108 | Measured and published first; the floor needs the maintainer's number |
| Q119 | May a kernel agent (`context-broker`) name a command of an incubating plugin, or must the broker change wait until the plugin is stable? (its Q14) | M107 | It may, provided it works unchanged without the plugin, which a test asserts |
| Q120 | Wording and place of the prior-art credit to graphify, and does `licence-analyst` review the analysis given the licence change it recorded? (its Q15) | M107, R39 | One credit on the plugin's page; the review before the first commit |

*Raised by revision 2f.*

| # | Question | Blocks | The planner's view, if asked |
|---|---|---|---|
| Q125 | REQ-GRAPH-046 and -047 save answers and build lessons from them. Is entering them as memory candidates, with no store inside the graph, the capability the maintainer asked for? | M109, M102 | Yes: one memory model |
| Q127 | REQ-GRAPH-056 (non-Latin tokenisation) needed a segmentation package in the source. Standard library only, or an exception to the zero-dependency rule? | M109, Q108 | Standard library, verified on the M04 matrix first |
| Q132 | The kill and pivot rules of §5.13.1 say "breadth stays closed" and "Phases 2–5 stay closed". After D39 the departments are being built. What does a kill or a pivot change for department work in flight: nothing, a pause, or a stop? | §5.13.1, T13 | A pause of new department milestones, decided before the first datum of V1 |
| Q133 | §2.2 says a milestone that adds an agent without a check its agent calls does not pass its gate, and cites `fact-0019`, which D40 supersedes. Does that sentence still block, or is it replaced by the usage-signal rule of §2.7? | §2.2, every department milestone | It still blocks: D40 allows role agents, it does not exempt them from a check |

*Raised by revision 2g: the consulting-firm departments (questions of the six analyses, deduplicated).*

| # | Question | Blocks | The planner's view, if asked |
|---|---|---|---|
| Q138 | **The thresholds the analyses left without a value.** The usage window and the dormancy period of a role, and when an unused role is retired (finance Q6, strategy QS-05, market Q-MKT-03, industries Q10, operating-model Q9); days before a parked handoff is overdue; which sign-offs gate at `solo`; the mode of each decision point per scale; recurrences before a cause is listed; the session-start token bound of the mandate layer (operating-model Q4 to Q8); review and claims strictness per scale, and the owner's numbers of the strategy cases (QS-06, QS-10); whether a number may be marked as not a claim (QS-07); spend tolerance, the promotion price floor, the assistant's turns before a human, the minimum responses for an experience metric (Q-MKT-08 to -11); the size of a role lens and `freshnessDays` (industries Q8, Q15) | M110 to M114 and every department | None is invented here; a check that needs one exits 2 until it is set |
| Q141 | Where two analyses specify the same mechanism with different fields (the work record, the department registry, the independent reviewer, the professional boundary, the usage signal, the overlaps of the market analysis with others), which text becomes the requirement? (operating-model Q18; strategy QS-08, QS-12; market Q-MKT-18) | M110 to M113 | The operating-model analysis's, since the firm layer is its subject, extended with the fields the others need |
| Q143 | Three behaviours of the pinned Claude Code version are unobserved: what a hook's `ask` does under each permission mode, whether a command or a hook can learn the session id, and whether hook input for an MCP tool carries the calling agent's type (operating-model Q3, Q14, Q19) | M110, M111 | Three spikes, each recorded as a `constraint` fact, before the boxes that need them |
| Q144 | Contract questions: does `workpaper.v1` wait for M63; may `brief.v1` and a journey file enter the kernel's schema directory, which `1.0.0` freezes; one new pack version for both the industry kind and M104's stack kind, or two; which carrier holds a change record, and are platform packs a pack kind? (finance Q11; market Q-MKT-07, -12; industries Q4; technology Q4, Q5) | M113, M117, M118, M128, M130, M132 | One pack version for both kinds; the other contracts decided with M63 |
| Q147 | Department questions still open after revision 2i (tax, data engineering, synthetic respondents and the industry list are answered by D99, D86, D97 and D98): how `security-lead` relates to `security-architect` and `detection-engineer` to M38; which platform family first; which command categories count as a production deploy; the hosts of customer experience, commerce and communications, and seven departments in one marketing plugin; is a legal pack for the promotion of medicines and devices wanted first; does a release with no trace run block or only report; and which of two official dates of the machinery regulation is the application date, to be read by `evidence-verifier` (finance Q3; technology Q2, Q6 to Q9, Q12; market Q-MKT-04 to -06, -14, -15; industries Q6, Q7, Q11, Q14) | M115 to M134 | Each is answered when its milestone starts; none is assumed |

*Left open by revision 2i: three names, and three points the answers did not settle.*

| # | Question | Blocks | The planner's view, if asked |
|---|---|---|---|
| Q149 | What is the name of the data-engineering plugin (D86)? Plugin names are never renamed. | M115, §3.3 | No name is offered here; the maintainer's word |
| Q150 | What is the name of the tax plugin (D99)? Plugin names are never renamed. | M123, §3.3 | No name is offered here; the maintainer's word |
| Q151 | What is the new name of M34's signed authorization for offensive work, now that "engagement" names the firm's work record (D94)? | M34, §4.6, M110 | No name is offered here; decide before either contract is published |
| Q152 | M135 and M136 are added by revision 2i with no start. Do they start now, as D39 starts everything else, or after the milestones they depend on (M95, M101, M111)? | M135, M136, §5.14.1 | The register reconciliation of M135 now; anything paid, outward or unattended after M95 and M111 |
| Q153 | D53 names eleven departments in its build order. Where do enterprise platforms (M118), people and change (M120), operations and sustainability (M121), risk (M125), deals (M126), customer experience (M130) and research (M131) sit? | §5.14.1, M118 to M131 | Each with the service line D41 puts it in |
| Q154 | D57 sets V12's ceiling at 5,000 eager tokens. What is the kill figure at the launch commit, which was 1,500 against a ceiling of 1,000? | V12, M88 | The same ratio, 7,500; decide before the first V12 datum |
| Q170 | When does M140 start (revision 2l; Q155 to Q169 are left for 2j and 2k)? | M140, §5.14.1 | The planner's view: after M94 is merged; the two faults in M94's counting are fixed before that merge |
| Q171 | A known test runner prints no count. Does the claim stand with a limitation, or does it block? | M140, M94 | The planner's view: it stands, with the limitation shown |
| Q172 | For the check that a test can fail: which changes trigger it, how many lines does it try, and may it block? | M140 | No value is proposed; measure the time it takes first |
| Q173 | What is the default level when the agent commits on the default branch: off, ask or deny? | M93 | The planner's view: ask. One person working alone may commit there on purpose |
| Q174 | After how many days is a row of a competitive record old, if the project sets nothing? | M25 | No value is proposed. Foundry's own is each quarter (Q77) |
| Q175 | The licence of `Dicklesworthstone/destructive_command_guard` grants nothing to Anthropic or to those acting for it, and counts analysing as use. May it be read with Claude? | the next comparison | Not read since 2026-12-17. It is a legal question; nobody here answers it |
| Q176 | The 436 declined items have no id, so no comparison can check them. Does the numbering, the first box of M135, start before the rest of that milestone? | M135, Q152 | The planner's view: yes |
| Q177 | What is the default level (off, warn, ask or deny) when tests were deleted or skipped, and when an agent switches Foundry's hooks off? | M140, M97 | The planner's view: deny for the first, as for any claim with no proof; ask for the second |
| Q180 | In what order do M145 to M151 start, and do they start now? | M145 to M151, §5.14.1 | Now: M145, M147 and the defects of M151, which are partly built; then M146, M148, M149, M150 |
| Q181 | Two state colours count as separate at a distance of 0.08 in OKLab, for typical and simulated vision. No standard sets a number. Is this default right? | M145 | 0.08: common red and green pairs measure about 0.05 for simulated deutan vision; a project can change it |
| Q182 | Does "palettes for logos" mean colour variants of an existing logo, or also the design of a logo? | M146 | Variants of an existing logo; Foundry draws none |
| Q183 | When new code duplicates something that exists, does Foundry advise or block? | M149 | Advise; block only where a project asks for it |
| Q184 | Do palettes, styles and patterns need role agents of their own, or are skills enough? | M145, M147, M150 | Skills; an agent only when requests are seen to reach nobody, because a name in a stable plugin is frozen |
| Q185 | Which styles after glassmorphism do you use in real projects? | M147 | Layered elevation and dark-first; the others wait for a named use |

*Raised by revision 2j: adopting an existing repository.* Each view below names a default that a
setting or a later release can change.

| # | Question | Blocks | The planner's view, if asked |
|---|---|---|---|
| Q155 | When do M137 and M138 start, and is the split right (code and environment first, git history second)? | M137, M138, §5.14.1 | M137 now, beside the P0 set, merged after `wave1/m94`; M138 after M137 is released |
| Q156 | Does "another format" mean a different markup (reStructuredText, AsciiDoc, HTML, Org, wiki exports), a different structure or style (headings, front matter, file names, layout), or both? | M137, M138 | Both; markup and heading style in M137, the other structure in M138 |
| Q157 | When every document of a project is in one other format, does Foundry keep that format as the project's convention, or convert everything to its own? And does "more than half" decide what a convention is? | M137 | Keep a format that a documentation tool declares, because converting it would break that tool's build. Where nothing declares it, also keep it by default, and have the preview print the one setting that converts everything. More than half, counted by document |
| Q158 | Is "read the whole context" met when a program scans every file and a model reads a bounded part with its coverage reported? What is the default budget of that part? | M137 | Yes; the pass can be continued until every readable file is read. No value is given: until one is, the pass prints its estimate and asks for the budget |
| Q159 | Is the rule that environment values never reach a model, an output or a file confirmed? And should a gate also stop an agent's own tools from opening a `.env` file, which nothing does today (W-90)? | M137, M97 | Yes to the rule, with no setting that loosens it. The gate as a category of M97, at `ask`, not part of M137 |
| Q160 | "Eventualmente": is the git history always read, or only on request? Over what window, and from how many changes is a file listed as changing often? | M138 | Read by default when git is present and the clone is complete, because it is local; switchable off. No window or threshold is given |
| Q161 | A document in another language than the rest: is it translated, or only reported? | M138 | Reported. Translation changes every word, so the proof that nothing was lost cannot hold |
| Q162 | Which repository sizes are measured, with which limits of time, memory and file size? | M138 | No value is given |
| Q163 | Is the inventory kept in git, as the graph is by default (D89), or ignored? | M137 | Ignored: it is rebuilt from the tree, and it lists variable names and paths a public repository may not want to collect in one file |

*Raised by revision 2k: adapting to a platform update.*

| # | Question | Blocks | The planner's view, if asked |
|---|---|---|---|
| Q164 | When does M139 start? | M139, §5.14.1 | After M94 is merged, because it proposes the platforms from the detector. Until then the runbook in `publish-release` and this section are followed by hand |
| Q165 | What does it cover, and where does it live: only the agent runtime, or any platform a project depends on? | M139, §3.2 | Any platform whose changes are published as text. The two commands in `foundry-core`, the skill in `foundry-ops` |
| Q166 | How often does Foundry check itself against a new Claude Code version? | M139, T29 | Before each Foundry release, and at once when a gate stops firing. No other interval is given |
| Q167 | Which of the four proposals of §5.18 are taken up, and in what order? | M66, M69, M84, M99, M139 | The record of human approvals first, because the action ledger cannot show one today; then `engines`; then `claude plugin eval` with the paid pilot of M84; mods last, after an ADR |
| Q168 | Is claude.ai a target for `foundry-core`? If so, `bin/foundry.mjs` has to move, and every documented command with it | directory submission, M139 | Decide before a submission that includes claude.ai. If yes: the new path ships first, `bin/foundry.mjs` stays as a thin wrapper for one minor, and is then removed |

### 7.3 Research unknowns carried forward

These were not answered by any brief. Each names what would settle it, and each is reopened by the
milestone that depends on it.

- **Standards (`questions.md`).**
  - Q2–Q4 (principle per clause, owner, auditor evidence) are model-derived, `medium`, and need a
    lead auditor and a SOC 2 CPA.
  - Q10 (who pays, and the unit of assurance) was **not researched**.
  - Q12 (how compliance tools have failed) was **dropped for budget**.
  - Sweep angles 4–6 were not attempted, so research-04's own gate is **not met**.
- **Business (research-03).**
  - K-02: HubSpot's read and write scope.
  - K-03: Zendesk's MCP availability.
  - K-04: whether the QuickBooks MCP server is official.
  - K-05: how ViDA combines with the SdI derogation. Owner: an Italian tax adviser.
  - Not opened: identifier checksum algorithms, OIC 34's effective date, the Codice civile articles
    (Normattiva was unreadable), Italian influencer rules, US state nexus thresholds, ASC 606 and
    FRS 102.
- **Infra and security (research-02).**
  - The BOD 26-04 Table 1 matrix, which is published as an image.
  - The SEC Item 1.05 text.
  - The phase structure of NIST SP 800-61r3.
  - The CIS Level 1 and 2 definitions.
  - D3FEND download formats.
  - Cloud providers' penetration-testing policies.
  - The semantics of `/var/run/reboot-required`.
  - Detection-quality metrics, and scope reconfirmation as a habit. Both need practitioners.
- **Stacks (research-01).**
  - Quarkus, Micronaut and Jakarta EE (B14).
  - Style authorities for Go, C# and Python (B21, B25, B28).
  - The Node permission model's stability (B18).
  - Whether SLSA v1.0 is superseded (G13).
  - The `.git/index` parser, as a stdlib alternative to `git ls-files`.
- **Standards in practice (revision 2c).**
  - Every † row of §4.14.4 and §4.14.5: edition; and every seed row: class and certifiability (M71).
  - Whether ISO 19011:2026 keeps the auditor-independence principle M72 relies on.
  - The OWASP MASVS version, and whether the store policies have any standard behind them.
  - The Harmonized Structure clause numbering (M72 spike).
  - Whether the CIS "derivative works" ruling (R8) has an analogue in ISO's copyright terms, and
    whether the D20 quotation limit holds under each publisher's terms.
  - How real auditors receive tool-generated evidence packs. Needs a lead auditor (E1).
- **Lateral protocol (research-05).**
  - Whether any of the methods helps agentic coding on current reasoning models. The M13 eval
    exists for this reason.
  - The "+30%" pre-mortem figure is unconfirmed.

### 7.4 Weakness register (revisions 2e and 2f, 2026-12-08)

The maintainer asked for software "with no limits and no weak points". **This file does not claim
that, and no page may.** What it can do is name every weakness found, say how bad it is, and bind
each one to the milestone that removes it or to the limit that is published because it cannot be
removed. This register consolidates §6 of each of the nine analyses, the defects and gaps of both
benchmarks, and the external review. It is a first assessment: nothing was re-scored, because
there is no earlier register to compare with. Revision 2f added W-78 to W-83 and rewrote W-77;
revision 2g added W-84 to W-88 and closed W-81.

**Severity rubric** (stated so that a reader can disagree with a row):

- **S1**: a public claim is false, or a protection is silently absent.
- **S2**: a user can be misled or can lose work, and a workaround exists.
- **S3**: a capability gap or a cost, already statable honestly.
- **S4**: latent or informational.

**"Removed by" is a plan, not a state.** Every row is open on 2026-12-08 except W-27 and W-79,
which revisions 2e and 2f fixed. A row whose answer is a published limit stays a weakness; the limit makes it known,
not gone. Source keys: SP, ECCA, ECCS, ECCP, ECCX, K410E, K410B, GRAPH = the §6.2 tables of the analyses
(`F` and `W-F` ids are theirs); MKT = competitors analysis §8; BE, BP = the measurement and
performance benchmarks; EXT = the external review; DOC, ORCH = the docs audit and the
orchestration finding.

#### 7.4.1 Foundry's own weaknesses

| # | Weakness | Sev. | Sources | Removed by | Or published as a limit |
|---|---|---|---|---|---|
| W-01 | Engineering discipline is delegated to a plugin Foundry does not control, with fallbacks nobody tested | S1 | SP F1; ECCA F1; ECCS F-09 | M92, M93 | until then: the count of remaining references, printed by the validator |
| W-02 | The completion gate is a phrase match: a lint can back "all tests pass", a test run before the last edit counts, wording outside an English list never triggers it, and runners outside a fixed list are never recognised | S1 | SP F3; ECCA F2; ECCS F-01; K410E W-F4; EXT item 2; BE §6.1 | M94 | M89 limit 4, until M94 |
| W-03 | A playbook gate (`tests_written_before_implementation`) is declared and evaluated by no code | S2 | SP F2 | M94 | — |
| W-04 | No design gate: code can start before intent is settled | S3 | SP F4 | M93 | limit 11 |
| W-05 | No general code reviewer and no recorded disposition per finding; review exists only for security | S3 | SP F5; K410E W-F3 | M93 | — |
| W-06 | No execution ledger: compaction loses the plan position | S3 | SP F6 | M93 | — |
| W-07 | The outcome eval's "Foundry" arm installs superpowers, and the suite hash does not cover the harness, so two arm definitions would be indistinguishable in the records | S1 | SP F7; BE §3.3 | M84 (2e boxes) | — |
| W-08 | No outcome evidence: the outcome eval has never run, is underpowered (item-level MDE 46.7 points on 9 items), is unpriced, and every item is model-authored with human review pending; the lateral eval's labels are heuristic and its data is this repository's own history | S1 | EXT item 5; BE §3.2; MKT 11 | the M84 pilot (D27), then M84 | M89 limit 7; "better work" wording stays cut |
| W-09 | Claude Code only: every gate is a harness hook | S3 | SP F8; ECCP F13; K410E W-F13; MKT 8; EXT item 7 | M105, after the gate, if the ADR decides so | M89 limit 8 |
| W-10 | Gates match command text. An alias, a variable or an encoding evades them, and prose that looks like a command triggers them. A guardrail is not a sandbox | S2 | SP F9; ECCP F18; ECCX F11; EXT item 1 | **cannot be removed** | M89 limit 1, permanent; M100 measures and narrows it |
| W-11 | False blocks: 5 of 11 dogfood blocks fired on text never executed; `read-before-write` averted no harm in 10 fires and missed reads it is designed to credit (single labeller, wide intervals) | S2 | BE §1.4; SP F10; ECCP F14 | M100 | limit 16, until M100 |
| W-12 | The telemetry cannot answer "did the gate help": nine fields and events are missing, recall is unmeasurable | S2 | BE §1.5; EXT "track over time" | M100 | limit 16 |
| W-13 | Routing by keywords will miss paraphrases, and a hint may be ignored | S3 | SP F11; K410E W-F16 | measured in M93 and M103, never removed | limit 11, with the measured rates |
| W-14 | Rules that are judgement (style, verbosity, test quality, review depth) cannot be enforced by any hook | S3 | SP F12; ECCA F7 | **cannot be removed** | M89 limits 6 and 11, with their share of the M83 corpus |
| W-15 | One maintainer owns every requirement and reviews every gate | S1 (existential, R1) | SP F13; MKT 8; R28 | not by a milestone: Track E reviewers, runbooks | M89 limit 9 |
| W-16 | Shell writes bypass the write gates until M82; writes by a child process are never seen | S1 | ECCA F6; ECCP F17; ECCX F6 | M82 for judgeable forms | M89 limit 2, permanent for child processes |
| W-17 | No runtime check of the Claude Code version: on older versions some checks do not run, silently | S1 | ECCX F5; EXT item 6 | M95 | limit 18, until M95 |
| W-18 | The integrity manifest is not a root of trust: whoever can write the plugin directory can update both the code and the manifest | S2 | ECCX F4; EXT item 3 | M99 | limit 17, until M99 |
| W-19 | The agent-surface audit has no code behind it: its findings depend on the model reading files | S2 | ECCX F1; MKT matrix | M96 | stated on the limits page until M96 |
| W-20 | `finding.v1` cannot carry a rule id, a fingerprint, a layer or a suppression state; there is no SARIF, baseline or suppression file | S3 | ECCX F2, F3 | M96 (with M63 or a wrapper) | — |
| W-21 | No gate on reading secret-bearing paths, on git hook bypass (`--no-verify`, `core.hooksPath`), or on outbound network commands beyond download-into-shell | S2 | ECCX F7, F8, F9; ECCP F5 | M97 | limit 13: the network category is **never** an egress firewall |
| W-22 | One global `enforcement` switch; no decision per category; until M97 ships ADR-0005 (accepted, D45) | S3 | ECCX F10 | M97 | — |
| W-23 | No validator rejects invisible or bidirectional Unicode or personal absolute paths in shipped assets | S3 | ECCX F12; ECCP F15 | M103; M96 for instruction surfaces | — |
| W-24 | Third-party hooks have no trust anchor; `doctor` covers Foundry's plugins only | S3 | ECCX F13 | M96 | — |
| W-25 | No stop path for an unattended run, and no governed way to run without a human present | S3 | ECCX F14; K410B F16 | declined (§9) | published: Foundry does not supervise unattended runs |
| W-26 | `ask` silently means deny for headless and skill-injected calls | S3 | ECCX F15 | labelled per cell in M97 | limit 13 |
| W-27 | The roadmap's own M89 draft said hooks fail open on unreadable input, contradicting the code and the security page | S2 | ECCP F1; ECCX F16 | **fixed by revision 2e** (M89 limit 5) | — |
| W-28 | Permission-bit checks are impossible on Windows | S4 | ECCX F17 | **cannot be removed** | limit 13: reported as could-not-measure, never as clean |
| W-29 | A scanner that reads configuration and never runs it cannot see runtime-only behaviour | S4 | ECCX F18 | **cannot be removed** (a design choice: no execution) | limit 13 |
| W-30 | No stdin idle deadline or size limit: a caller that never closes stdin leaves a gate waiting for the harness timeout | S2 | ECCP F2 | M95 | — |
| W-31 | No single place lists every hook with its effective state and the key that changes it; `gates.md` is hand-written | S3 | ECCP F3 | M95 | — |
| W-32 | The user's own rules are not first-class: the gate set is fixed, a convention can only be prose, there is no rules layer, and a remembered correction is not an enforced rule | S2 | ECCP F4; ECCS F-04; ECCA F4; K410E W-F5; MKT 2, 3 | M98 | README: "Foundry does not turn your CLAUDE.md into rules", until M98 |
| W-33 | No hook records its duration; there is no benchmark command, no latency budget outside M66, no performance regression gate, and the only measurements are from one macOS machine | S3 | ECCP F6; BP G1, G2, G3, G6, G7 | M100 (cold start on Windows: M85) | figures quoted with their machine until the matrix runs |
| W-34 | Memory: retrieval is not recorded per fact, a new session knows nothing of the last beyond facts and git, and there is no episodic recall | S3 | ECCP F7, F8, F9 | M102 | — |
| W-35 | `memory_write` and recall scale linearly with the number of facts (56.6 ms p50 per write at 2,000 facts; the prompt hook 53.4 ms p50), and a no-match search scans twice | S3 (low today, medium near 1,000 to 2,000 facts) | BP D1, D2, D3 | M102 | limit 20, until M102 |
| W-36 | No install dry-run: the installer writes on first run | S3 | ECCP F10 | M95 | — |
| W-37 | `doctor` checks the Foundry layer, not the user's whole instruction surface | S3 | ECCP F11 | M95 | — |
| W-38 | Context cost is unpublished and larger than the headline figure suggests: about 20.6k estimated tokens per call with twelve plugins enabled; listing cost is not budgeted per plugin; absorbing hundreds of skills would break the eager budget | S2 | ECCP F12; K410E W-F8; BE §2.3; MKT 7 | M88 (2e boxes), M103 | the README states which set a figure is for |
| W-39 | Token measurement is blind to subagents, which spent 91% of output tokens in the transcripts read; format detection by substring mis-parses some transcripts | S2 | BE §2 | M88 (2e boxes) | figures labelled `estimated` until then |
| W-40 | The surface estimator reads only the first line of a description | S4 | BP D4 | M88 (2e box) | — |
| W-41 | No visual layer exists; M66 would show work but not gate outcomes or cost; the category has a clear leader | S3 | ECCP F16; MKT 9 | M66 (2e boxes), with a stop condition | M66 may not be built: the stop condition says when |
| W-42 | Catalogue quality is unmeasured: no collision or freshness gate, activation never measured, descriptions unprotected against regressions, bundled scripts not smoke-tested, no per-asset proof that a skill changes behaviour, third-party plugins audited only after installation | S2 | ECCS F-02, F-05; K410E W-F1, W-F2, W-F6, W-F7; ECCA F10 | M103; pre-install audit in M96 | limit 15, until M103 |
| W-43 | Stack breadth: checks without idioms or verify profiles, no review for many languages, stack detection by model judgement, several stacks absent from the roadmap | S3 | ECCS F-03; ECCA F3, F5, F8; K410E W-F14 | M94 (detection); M104 and Phase 4, after the gate | limit 12: the list of stacks with no pack |
| W-44 | One delivery flow for every change type, and no bounded autonomous loop | S3 | ECCS F-06; ECCA F9 | M93, M101 | — |
| W-45 | Defect regression evidence is not linked to the test that failed first | S3 | ECCS F-07 | M94 | — |
| W-46 | Nothing checks a deployed target after a deploy | S3 | ECCS F-08 | declined (§9, REQ-ECCS-017) | published on the "not covered" page |
| W-47 | Declined breadth is not published: M89's ten limits name mechanisms, not uncovered domains | S2 | ECCS F-10 | M89 (2e boxes) | that is the fix |
| W-48 | Orchestration loses work: 6 of 8 specialists stopped at their turn cap, some before writing; agents ignored their assigned worktree; a network error killed whole batches; nothing records a stop reason or forces a checkpoint | S2 | BE §4; ORCH-001 to -003 | M101 (stopgap `f32385c`) | limit 19, until M101 |
| W-49 | Configuration is not truthful in three places: the recall hook ignores `memoryRetrieval.minScore`; `doctor` calls `business.*` keys unknown while a plugin reads them; CI has no link check and no docs-versus-keys check | S2 | DOC-001 to -003 (verified in code) | M88 (first), M95 (the other two) | — |
| W-50 | One configuration file per project: no personal layer, no team lock, so a team cannot share policy while individuals keep preferences | S2 | D29 | M95 | team use described as unsupported until M95 |
| W-51 | Business departments: no marketing, sales, support, HR or procurement asset ships; no shared organisation profile; metrics defined per check; decisions recorded but not deliberated; no evidence binding for questionnaire answers; no experiment pre-registration; no company copy gate; clocks for three regimes only; artefacts are Markdown only; figures depend on exports the user saves | S3 | K410B F1 to F9, F15, F17 | after the gate: M106, M24 to M33, M39 | §9 row "Phase 2 department expansion"; Tier 0 states its read time |
| W-52 | The action ledger can be edited after the fact without detection; Foundry has no signed audit log | S2 | K410B F10; MKT 6 | M99 | limit 17 |
| W-53 | Sector schemes, executive personas, legal advice and personal-productivity assets are not covered | S4 | K410B F11 to F14 | **not planned** for personas, legal advice and personal productivity; sector verticals are a priority since D41 and land when `research/consulting-industries` merges | limit 12; §9 |
| W-54 | Engineering gaps with no owner: live cloud-tenant posture, data pipelines, feature flags, chaos experiments, technical-debt register, a Helm linter, ATLAS mapping of AI-security findings, mobile over-the-air update policy | S3 | K410E W-F9 to W-F12, W-F17; ECCA F11 | i18n in M104; the rest declined (§9) or open (Q92, closed by D86, Q96) | limit 12 |
| W-55 | Activation measurement costs money and depends on the vendor CLI's behaviour | S3 | K410E W-F15 | **cannot be removed** | each result carries its CLI version and its priced envelope |
| W-56 | Presence: no observed users, no demo, no number on the first screen, no distribution advantage, and a crowded name | S2 | MKT 1, 10; R25 | Track V (M86, M90, M91) | R25 accepted; Q87, answered as proposed |
| W-57 | Foundry is not different where it is most visible: a first-party plugin has the "no stop without tests" idea as an example rule and an open rule format; a first-party security reviewer ships enabled; destructive-command guards are a crowded niche with larger, multi-harness projects | S2 | MKT 2, 3, 4, 5 | the M83 comparator arm; M98 | stated on the "Compared with" page (M90) |
| W-58 | Contracts were never stressed by a Foundry run, and the compatibility promise is undocumented | S2 | EXT item 5 (issues #12, #13); E2 | E2; M64 | Track E is open |
| W-59 | `guard-bash` cost grows with command length; `stop-verify` reads the whole transcript to keep its tail | S4 | BP D5, D6 | M94 (D6); D5 tracked by M100's bench | — |
| W-60 | The MCP server reports no timing | S4 | BP G5 | M100 | — |
| W-61 | The evidence behind this revision is thin in known ways: desk research, one labeller, one machine and operating system, third-party numbers unverified, the growth channels of the largest projects not found | S3 | MKT 12; BE and BP caveats | a second labeller (Q52, answered as proposed); the M04 matrix for performance; Track V for users | every figure is quoted with its caveat |
| W-62 | The 324 requirements are not contract-validated, none has a test, and the traceability grep of `write-requirements` does not match the new id formats | S3 | ECCP §7.2; K410B §7.1 | first step of each milestone: validate its requirements and tag its tests | the register states that no row is validated |
| W-63 | A schema-valid artifact is not a correct artifact | S3 | EXT item 1 | **cannot be removed** | limit 14, permanent |
| W-64 | The transcript format that receipts and usage ingest read is observed, not documented by the vendor | S3 | EXT strengths note; R36 | **cannot be removed** | fixtures per supported version; T14, T20 |
| W-65 | Foundry has no structural model of a project: orientation is Glob and Grep, the protected-path gate matches patterns only, and nothing computes what a change touches | S3 | GRAPH F1 | M107, M108 | — |
| W-66 | The zero-dependency rule rules out a real parser: standard-library edges are pattern matches that can be wrong in both directions, and the first slice serves JS/TS while Foundry's audience is wider | S3 | GRAPH F2, F3 | **cannot be removed** inside the rule; M108's importers reach other languages through the user's own tools | the plugin's limits, with measured precision and recall; Q108, closed by D87 |
| W-67 | The graph's headline benefit is unproven until a paid run, and the measurement depends on a usage source Foundry does not control | S2 | GRAPH F4, F9 | M107's measurement; M88's 2e boxes | no sentence about tokens before a run file; the verdict may be could-not-measure |
| W-68 | A dirty list fed by a Write or Edit hook misses writes made through the shell | S3 | GRAPH F5 | M107 checks freshness at query time; M82 | the hook is an optimisation, stated as such |
| W-69 | The kernel CLI cannot dispatch a subcommand to a plugin | S4 | GRAPH F6 | Q110, closed by D88 | the plugin's own entry point until decided |
| W-70 | Whether `context-broker` uses the graph is behaviour, not enforcement | S3 | GRAPH F7 | **cannot be removed** (a hook blocking raw reads was considered and rejected) | lookups per briefing are counted and published |
| W-71 | The blast-radius gate makes no decision when the graph is missing or stale, so deleting the graph silences it | S2 | GRAPH F8 | **cannot be removed** while the graph is a derived cache; M108 records the event and `doctor` shows it | declared in M95's registry and on the limits page |
| W-72 | Grouping by declared boundaries finds no cross-cutting subsystem, and name matching has no notion of meaning | S3 | GRAPH F10, F11 | **cannot be removed** without a model; the opt-in reading pass may add groups marked inferred | the plugin's limits |
| W-73 | Team locks do not exist yet, so a project cannot lock the reading pass off | S3 | GRAPH F12 | M95 | the reading pass is off by default and in M108 |
| W-74 | A fourteenth plugin for one maintainer: more tests, pages and release surface | S2 | GRAPH F13; R1, R2, R38 | not by a milestone: incubating, opt-in, outside the showcase | M89 limit 9 |
| W-75 | The cost of validating a large graph is unknown, and paths that differ only by case yield different graphs on different operating systems | S4 | GRAPH F14, F15 | M108 (measured size and time); M107's cross-OS fixture | the case outcome is published as a limit |
| W-76 | A graph describes structure and does not know what code does: an impact list is a place to look, not proof that nothing else breaks | S3 | GRAPH §6.3 | **cannot be removed** | stated in every impact report and on the limits page |
| W-77 | "All of graphify's functionality" was not what revision 2e planned: 29 of 143 capabilities were declined by the analysis, ten because they send content off the machine | S2 | GRAPH §3.3 | **decided by D32**: all 29 are requirements; M109 builds them | until M109 ships, each is listed by name as "not yet" on the plugin's page |
| W-78 | A personal configuration layer can switch every gate off (D34), so the gate on configuration writes is the only barrier between an agent and switched-off gates; issue #169 shows that gate honouring an override for its own rule | S1 | D34; #169 | M95: #169 first, then the write gate on every layer, before the layers | until then, `foundry doctor` is the only place a switched-off `enforcement` shows |
| W-79 | The 44 boxes revision 2e added to older milestones were counted in the progress table and were invisible to the generated issues, because they sat outside the block the parser reads | S2 | revision 2f, `scripts/lib/roadmap-parse.mjs` | **fixed by revision 2f** (moved inside the exit criteria) | — |
| W-80 | Ten accepted graph capabilities send content or a request off the machine, in a product whose stated first pain is trust and privacy | S2 | D32; R40 | **cannot be removed** (it is the requirement); M109 makes each explicit, consented and off by default | listed on the limits page with what each sends |
| W-81 | Until revision 2g, no requirement for the consulting-firm departments (D38) existed in the repository | S3 | D38; Input ledger | **fixed by revision 2g** as far as requirements go: 276 are merged and indexed; none is built | — |
| W-82 | Role agents can be written and never used: the fleet Foundry audited held only the rules a format or a check enforced | S2 | D40; `fact-0019`'s lesson; R44 | M103 (usage signal, unused-agent report) | reported at each release, by name |
| W-83 | Every phase is current work at once for one reviewer (D39) | S1 | D39; R43; W-15 | not by a milestone; Q134, answered as proposed asks for the review order | M89 limit 9 |
| W-84 | Foundry has no record of who asked for a piece of work, who decides, or whether it was accepted; no directory of departments; no sign-off matrix; no queue of what waits for the person | S2 | operating-model analysis, its baseline | M110, M111 | until then, the limits page says departments do not know of each other |
| W-85 | Nothing stops a department's output from reading as an act reserved to a profession: `guard-claims` covers a founder's own marketing claims only | S1 | finance, strategy and industries analyses; D42 | M112 | each department's "never" line on its page; regulated departments stay `incubating` until a practitioner has reviewed them |
| W-86 | Much of what the firms sell cannot be done by a coding agent or has no meaning at personal-project scale: the analyses mark 82 offerings OUT OF REACH in the three inventories whose totals were read (strategy 15, finance 11, industries 56), with 1 more in the operating-model rows | S3 | the analyses' verdict totals | **cannot be removed** | the limits page lists them from the analyses; "reproduces the departments" is never stated as "does everything a firm does" |
| W-87 | Five firm-layer mechanisms are specified more than once with different fields, (the nine named plugins were decided by D44) | S2 | operating-model analysis §7.5; Q141 | the maintainer's answers, before M110's schema is frozen | the register's clusters give each mechanism one home meanwhile |
| W-88 | The exit criteria of §5.15 were written from titles and cluster summaries of 13,475 lines of analysis, by one planner in one pass | S3 | revision 2g; R48 | each milestone's first step reconciles its boxes with its requirements | this row |
| W-89 | Foundry does not know the repository it is installed in: `foundry-init` reads the first lines of three manifests, the README, the decision records, the contribution guide and the CI files; the document inventory of `docs-site` lists four extensions under three directories; no one is told what was not read, and existing documents in another format are left as they are | S2 | D100, D101; revision 2j | M137, M138 | the limits page (M89), until then |
| W-90 | Nothing stops an agent from opening an environment file with its own tools: no `PreToolUse` gate in `hooks.json` matches `Read`, so the names-only rule of M137 binds M137's commands and not the session | S2 | `plugins/foundry-core/hooks/hooks.json`, read on 2026-12-17 | Q159 | stated on the capability's page and the limits page |
| W-91 | A command that Claude Code moved to the background can pass for a finished one: `stop-verify.mjs` accepts a test run that reached its timeout as evidence that tests pass. The action ledger wrote `ok` for an outward command that had not finished: fixed in 0.3.3, it writes `pending` | S2 | both reproduced on 2026-12-17 with hand-written payloads; changelog 2.1.349 and 2.1.352 | M94 for the completion gate | the limits page says so |
| W-92 | Foundry follows its own platform by hand: nothing tells a maintainer that the checked version is behind, and the update has no record that a program can verify | S3 | revision 2k; `fact-0032` | M139 | the compatibility page lists every version checked, and `foundry doctor` prints a note on a newer one |
| W-95 | Most frontend assets assume Angular: source paths, template syntax and commands | S2 | audit of 2026-12-17, `docs/requirements/design-and-craft.md` | M151, with M104 | the audit table names each asset; other stacks are covered by the general rules only |
| W-96 | The colour-vision check is a model at full severity, its tritan result is an approximation, and no person with a deficiency has tested a palette made by it | S3 | M145; Machado et al. 2009 | REQ-CRAFT-028 replaces the tritan part; the rest stays | every report says so, and a cue besides colour is required |

Counted by command on 2026-12-17 (`grep -c '^| W-[0-9]' ROADMAP.md`): 94 rows; severity S1 10,
S2 34, S3 42, S4 8; 15 rows cannot be removed or are not planned, and are published as
permanent limits; 3 rows are fixed (W-27, W-79, W-81).

#### 7.4.2 Weaknesses of the sources: what Foundry must not copy

"Improving their requirements" starts by not importing their defects. Each row groups the
weaknesses the analyses recorded about the sources themselves (108 ids across eight §6.1
tables), with the Foundry requirement that guards against repeating it. Ids are each analysis's
own.

| Theme | Source ids | Guard in Foundry |
|---|---|---|
| Advice with nothing enforcing it: disciplines as prose, rules wired to no check, "Required" standards nobody checks, scripts that block only if the model chooses to run them | SP W1; ECCA S1; ECCS W-16; ECCX W6; K410E W-S7, W-S9; K410B S1 | gates in M93, M94, M97, M98; a rule is a gate with a test or is listed as not enforced (M83) |
| Always-loaded context whose cost is unmeasured or estimated | SP W2; ECCA S3; ECCS W-14; ECCP E13; K410B S7 | routing and budgets (REQ-SP-010, REQ-ECCP-028); M88 |
| Rules lost after compaction; size caps that only warn | SP W3; ECCS W-02 | the ledger (REQ-SP-013); byte ceiling in the validator (REQ-SP-024, REQ-ECCS-006) |
| "Verified" resting on two prompts; gates run with hooks off; evidence kept outside the repository; quality machinery that warns instead of failing | SP W4; K410E W-S1, W-S2, W-S3, W-S4, W-S12; ECCS W-15 | intervals and in-repository run files (REQ-K410E-001, -003; REQ-SP-024) |
| Approvals and state in chat, Markdown headings or the home directory, with no schema | SP W5, W8; K410B S3 | `design.v1`, `plan.v2`; facts in the project (REQ-K410B-002) |
| Shell helpers and operating-system fragility | SP W6 | Node standard library only; M04, M05 |
| No per-project configuration; switches as environment variables outside any protected file | SP W7; ECCX W5 | `disciplines` (REQ-SP-027); levels and layers as switchboard files (M95, M97) |
| Persuasion-first design, personas and self-grading as method | SP W9; ECCS W-18; K410E W-S11; K410B S4 | declined; independence required (REQ-ECCS-015, REQ-K410B-003) |
| Several memory systems, model-written confidence that nothing updates, unsigned imports, self-installing generated assets, native modules and model calls for recall | SP W10; ECCP E1, E2, E3, E4 | one memory model with candidates and the curator (M102); transcript recall declined (§9) |
| Recording tool input and output with regex redaction; summaries sent to a model; metrics on under the minimal profile | ECCP E5, E6, E8 | allowlisted events with ids and counts only; a mechanical recap (REQ-ECCP-009) |
| Failing open | ECCP E7; ECCX W3, W4, W14 | declared failure policy per hook (REQ-ECCP-004); user rules fail closed (REQ-ECCX-026) |
| Unsafe local surfaces: a control pane with actions and no token, a script from a public CDN, silent edits of user settings, unsigned auto-update | ECCP E9, E10, E11, E12 | M66's rules; the install preview (REQ-ECCP-016); M99 |
| Composite scores and grades; scoring by file presence | ECCP E14; ECCX W7, W8; K410B S5 | checks and counts with could-not-measure, never a composite (REQ-ECCP-019, REQ-ECCX-005) |
| Documentation that disagrees with code; stale or contradictory numbers; undated version-bound claims | ECCP E15; ECCA S8, S9; ECCX W12; K410E W-S8; ECCS W-06 | documentation generated from data (REQ-ECCP-001, REQ-ECCX-003); freshness (REQ-ECCS-002); the M02 gates |
| Breadth before depth: many targets with few capabilities, duplicate publication, deprecated assets still loaded, stores without retention | ECCP E16, E17; K410E W-S6, W-S10; ECCS W-11 | D24 and D26; generated exports only (REQ-K410E-018); lifecycle states (REQ-ECCS-003) |
| Trigger collisions, generic triggers, namespace clashes, no negative triggers, routing pressure in descriptions | ECCA S2, S5; ECCS W-01, W-04, W-05, W-09, W-10, W-12 | REQ-ECCS-001, REQ-ECCS-006, REQ-ECCA-006, REQ-ECCA-009 (M103, M98) |
| "Read-only" agents that can write through the shell; undeclared tool, MCP and network dependencies; dangling references | ECCA S4, S6, S7; ECCS W-07, W-13 | the declaration audit and dependency declaration (REQ-ECCA-009, REQ-ECCS-007); M82 |
| Sending code or company documents to third parties; payment authority, one-time-code reading and scraping in shipped skills | ECCA S10; ECCS W-17; ECCX W11; K410B S8 | declined; the scanner never calls a model (REQ-ECCX-001) |
| A coverage percentage as a universal target; the best workflow left as an unshipped pilot; provenance without review state; mixed languages in assets | ECCA S11, S12; ECCS W-03, W-08 | coverage as a diagnostic (REQ-ECCA-004); the review workflow as default (REQ-ECCA-003); lifecycle and lint (REQ-ECCS-003, -006) |
| Scanner defects: fetched unpinned at scan time, exit codes that conflate failure and finding, no suppression with owner and expiry, no writability check, an action referenced by a moving tag, one required status check with an override label | ECCX W1, W2, W9, W10, W13; K410E W-S5 | REQ-ECCX-001, -007, -008, -013, -016; REQ-K410E-002 |
| Legal durations as constants in scripts; benchmarks with no source or date; scripts with no tests; reliance on unpublished platform limits | K410B S2, S6, S9, S10 | pack data with `checkedOn` (REQ-K410B-025); the metric registry (REQ-K410B-006); fixtures for exit 0, 1 and 2; REQ-K410B-020 |
| Graph-specific: confidence scores assigned by the model about its own output; a pipeline whose control flow is a prompt; node ids not unique by construction; software installed without asking; a token benchmark estimated against a baseline nobody uses; a privacy statement that disagrees with the defaults; unstable grouping; a literal matcher that leans on the model; answers fed back into the corpus; git hooks, a merge driver and a `CLAUDE.md` section written into the repository; skill and package drifting apart across a licence change; a wrong language parsed with no error; scale handled by asking the user; commercial prompts inside tool output; published figures that could not be checked | GRAPH W1 to W15 | REQ-GRAPH-006 (basis and evidence, no score), -001 (ids from the full path), -032 (nothing installed), -011 (measured, no claim before a run), -029, -020, -007, -026 and -028 (prints, never installs; no merge driver), -002 (stated blind spots), -030; the feedback loop and the commercial prompts are declined |

### 7.5 Known defects

**Every defect found is tracked as a GitHub issue labelled `bug`, and fixed (D37).** This file
does not copy them: a list here would be stale the day after it was written. The list is

```bash
gh issue list --label bug --state open
```

On 2026-12-08 that command returned **24** open issues, numbered between #156 and #182. Two of
them gate work in this file: **#169** (`guard-bash` honours an override for its own configuration
rule), which D34 orders before M95's layers, and **#166** (the Bash gates treat the text of a
heredoc body as commands), which is the false-block class of M100 and is fixed on the unmerged
branch `work/m82-land`. A weakness in §7.4 is a class of problem and names the milestone that
removes it; a defect is one reproducible fault and lives in its issue.

**Support (D36).** Security fixes land in the latest release only. A security report gets a first
response within 7 days. Everything else is best effort. The policy is `SECURITY.md` and
`SUPPORT.md`.

---

## 8. Re-planning triggers and rollback

| # | Class | Trigger, with its threshold | How it is detected | Response |
|---|---|---|---|---|
| T1 | Schedule | once the M01 baseline exists, a phase has more than 20% of its milestones still open past the p80 date of its forecast range, for two consecutive releases | `flow-analyst` at each release | re-sequence; move the lowest value-density milestone to §9 with a reason |
| T2 | Scope | a milestone's exit list grows by more than 20% of its boxes after work on it starts | a diff of the milestone section between the start and the release commit | split the milestone; the new part gets a new ID |
| T3 | Runtime | a Claude Code release changes or removes a hook event, a field or a tool name that Foundry relies on | the CI validator pin bump fails; integrity drift (M07) | stop feature milestones; ship a fix-forward patch first |
| T4 | Regulatory | an instrument a pack cites is amended, or a dated `changes[]` entry or `expires` date passes | the scheduled data-expiry job (M44) | patch that pack before any other milestone in its plugin |
| T5 | Evidence | the M13 decision rule fails in a stratum, or a shipped check's false-positive rate exceeds 10% on a real project (E1) | the eval report; E1 rows | descope per §4.1; demote the check to `review` |
| T6 | People | the maintainer is inactive for more than 30 days, or the bus factor is still 1 at the Phase 3 gate | `git log` author count | freeze new plugins; re-plan capacity, which cannot be absorbed |
| T7 | Security | any bypass of `guard-bash`, `guard-write`, including writes made through the shell (Q130, answered as proposed in revision 2i), the PowerShell gate, the connector gate or the engagement gate is found | a `sev:1` issue; a review finding | pause all feature milestones until the patch is released |
| T8 | Platform | the oldest Node line in `node-lts.json` reaches EOL | `expires` | raise the floor and the matrix in the next patch |
| T9 | Model line-up | a `models.json` entry passes `expires`, a vendor publishes a retirement date for a model an agent pins, or a spike fact about alias resolution is contradicted by a later release | `foundry models audit` in CI (M68) | patch the registry first; any model or effort change on a gated class waits for its eval diff |
| T10 | Connector | a catalogue entry passes `expires`, or a connector's server, scopes or terms of service change | `checkedOn` and `expires` in `connectors.json`; `doctor` (M70) | re-run the §4.13 research questions for that entry; consumer checks fall back to Tier 0 until it is re-verified |
| T11 | Standards edition | a catalogue row passes `expires`, its publisher stage changes, or a new edition of an adopted standard is published | the M81 job | patch the catalogue row and, if a pack cites it, ship the new-edition pack before any other `foundry-standards` milestone |
| T12 | Standards claim | any Foundry output, document or page is found presenting a result as "compliant" or "certified" | the M80 grep test; an issue; a review finding | stop M80-type output; patch the wording gate first; treat as `sev:1` |
| T13 | Validation (revision 2d) | a Track V kill rule fires (§5.13.1), or no Track V verdict exists 90 days after M87 is released | `docs/validation/results.md`; the M87 release date | apply the pivot rule of §5.13.1; what it changes for department work in flight is Q132 (D39 superseded "breadth stays closed"); a new revision states the verdict and what changes |
| T14 | Harness behaviour (revision 2d) | a Claude Code release changes the shell-first instruction, which tool a write is routed through, or when path-scoped rules and nested CLAUDE.md files load | the M83 deterministic replay in CI; the R1-auto arm re-run on every validator-pin bump; #89251 and its successors | re-run M82's corpus and M83's R1-auto arm; withdraw any public claim the new figures do not support before the next release |
| T15 | Token overhead (revision 2d) | a release raises a budgeted M88 figure above budget | `foundry tokens --budget` in CI | the release waits; trim first, or raise the budget only by a revision entry |
| T16 | Parallel load (revision 2e) | two consecutive releases in which a box of §5.14 or of Phases 2–5 is ticked and no Track V box is, while Track V still has an unticked box that needs no other person | the checkbox recount at each release, §5.13 against §5.14 | pause every Phase 2–5 milestone and every §5.14 milestone except M92's normative boxes, M94 and M95's preflight until a Track V box is ticked; the maintainer decides whether D26 stands |
| T17 | Parity scope (revision 2e) | the parity register grows by more than 10% of its rows (33 of 324; since revision 2l, 34 of 338) without a §11 entry, or a §5.14 milestone trips T2 | `grep -c '^\| REQ-' docs/requirements/parity-register.md` against 338; the T2 diff | a new revision before any new row is worked on; the lowest value-density cluster moves to §9 with a reason |
| T18 | False blocks (revision 2e) | a gate's false-block rate on its benign corpus, or in a tester's pasted `foundry gates report`, exceeds the rate the maintainer sets (Q34, closed by D63); or any tester reports a block on text that was never executed | M100's corpora in CI; V3 and V4 records | that gate returns to `warn` in the next patch; no other gate default is raised until it is fixed |
| T19 | First-party overlap (revision 2e) | the platform ships a first-party equivalent of a §5.14 milestone, or M83's comparator arm shows the first-party example rule denying the same cases Foundry denies | the quarterly watch (M91); the M83 run file | re-run V5's substitution test; revise the milestone or the headline as Q73, answered as proposed decides, before more is built on it |
| T20 | Receipt derivation (revision 2e) | a Claude Code release changes the transcript shape that receipts or usage ingest read, so that a fixture transcript of that version fails to parse | the M83 replay and the M88 golden fixture in CI, on every validator-pin bump | fix-forward first (as T3); until fixed, the receipt gate reports "cannot derive" and falls back to the level its configuration names, never silently to allow |
| T21 | Consent (revision 2f) | any outward capability of M109 is found sending without a recorded consent, on by default, or switched on by a credential in the environment | the M109 consent tests in CI; an issue | treat as `sev:1`: that capability is disabled in the next patch and stays off until its test exists |
| T22 | Configuration barrier (revision 2f) | an agent write to any configuration layer is found to pass ungated while `enforcement` is on | a `sev:1` issue; a review finding; the M95 gate tests | as T7: pause feature milestones until the patch is released; no configuration layer ships while such a hole is open |
| T23 | Firm layer first (revision 2g) | a box of a department milestone (M115 to M134) is ticked in a release while M110 has no ticked box, or a second record of work, registry of departments or usage count appears outside the firm layer | the checkbox recount per milestone at each release; `validate-assets` on a second `departments.json` | stop that department's milestone; move the duplicated mechanism into its firm-layer home before anything else in the department ships |
| T24 | Professional boundary (revision 2g) | any department output, page or generated document is found stating a professional opinion, a compliance result or a certification, or naming a consulting firm in public text | `claims-lint` (M112); a grep over `README.md` and `site/src`; an issue | treat as `sev:1` (as T12): the department returns to `incubating` and the wording gate is patched first |
| T25 | Unattended authorisation (revision 2i) | an unattended run performs an outward, paid, irreversible or regulated action with no pre-authorisation record for that run | the M136 tests in CI; the action ledger; an issue | treat as `sev:1` (as T21): unattended runs are disabled in the next patch and stay off until the test exists |
| T26 | Rule-message injection (revision 2i) | one confirmed report that a rule message of a cloned repository steered a session (R49) | an issue; a tester record | the maintainer decides D77 again before the next release; the limits page is updated in the same patch |
| T27 | Environment values (revision 2j) | one environment value, or one secret from the git history, is found in an output, a log, a file or a prompt made by M137 or M138 | the planted-secret tests in CI; an issue | treat as `sev:1` (as T7): the command is disabled in the next patch and stays off until a test reproduces the leak |
| T28 | Lost content (revision 2j) | one confirmed report that an applied conversion lost or changed content its measure had passed | an issue; a tester record | `apply` is disabled in the next patch, and the preview stays; it returns when the measure catches the case |
| T29 | The platform moved (revision 2k) | a release is prepared while the installed or the newest Claude Code is newer than the newest version in `runtime-support.json`, or a gate stops firing after an update | the runbook's comparison of `claude --version` with the CI pin; `foundry doctor`; an issue | follow the five steps of §5.18 before the release; a gate that stopped firing is treated as T3 |
| T35 | Separation limit wrong in practice (revision 2n) | one confirmed report that a person could not tell two states apart that the checker passed, or that a palette in real use was refused for no benefit (Q181) | an issue; a tester record | the default is measured again on that palette and changed in the next patch, with the case as a fixture |

**Rollback when a trigger fires:**

- **Branches.** In-flight milestone branches and worktrees are **parked**, not merged and not
  deleted.
- **Configuration.** New gates have their own config keys and are turned off where that is
  permitted (`lateralStrike`, `office`). The engagement gate is never turned off by a trigger.
  Incubating plugins stay `defaultEnabled: false`.
- **What users see.** The last released tag. A pushed tag is never moved or deleted: a bad release
  is withdrawn by the next patch (the `publish-release` runbook).
- **Revision 2e work in flight.** A §5.14 milestone that is paused by T16 keeps its branch
  parked. Gates it has already shipped stay at `warn` (they ship there by default), and the
  shrinking allowed-sites list of M92 is frozen at its current length: no reference is put back.
  The M84 pilot, once started, is finished or voided as a whole; a partial pilot yields no figure.
- **Revision 2i work in flight.** An unattended run in flight when T25 fires is stopped; the
  actions it had not performed wait for a person, and its pre-authorisation is not carried to
  another run.
- **Who decides.** **The maintainer (fedcal).** Every trigger that fires is recorded as a `decision`
  fact through `memory_write`, with `supersedes` pointing at the previous roadmap decision. This
  file then gets a dated revision section in §11.

---

## 9. Not now

| Item | Not now because… | Revisit when… |
|---|---|---|
| Multi-harness support (Cursor, Codex, OpenCode, Gemini and others) | **deliberately deferred trade**: it multiplies the surface 1.0 must freeze (ECC report, excluded) | `1.0.0` has shipped and at least two external issues ask for one named harness  **Superseded in part (revision 2d):** an unwritten 2026-12-05 decision to support all major harnesses was itself superseded by D24; see the row below and §7.2. |
| Jurisdiction packs beyond IT, EU, UK and US | **beyond planning horizon** | the four first-wave packs are stable and an E1 project needs another country |
| US state sales-tax packs | **blocked by unresolved dependency**: no state was researched (M22) | a state research brief exists with sources read at S1 |
| XML schema validation of FatturaPA, UBL/CII and Peppol Schematron | **blocked by unresolved dependency**: Node has no XML parser, and the kernel has zero dependencies | Node ships a standard-library XML parser, or the maintainer grants an ADR exception scoped to one plugin |
| Payroll computation | **deliberately deferred trade**: it is a connector or provider domain, and its errors are legal | a Tier 1 payroll connector is verified and an E1 project asks for it |
| Physical penetration testing | **deliberately deferred trade**: no hook can gate a physical action, and the failure record is arrests (C36) | a lawyer has reviewed an engagement process for physical work |
| Runnable checks for ISO 14001, 45001 and 50001 | **insufficient evidence of value**: not repository-observable (research-04 §3.5) | `site.*` facts show a real user needs them and an evidence source exists |
| ISO/IEC 330xx beyond 33001/33002 | **insufficient evidence of value**: not researched | an E1 user asks for process assessment |
| Kotlin Multiplatform, .NET MAUI, Xamarin | **beyond planning horizon** | M49 and M53 are stable |
| Automatic skills learned from logged prompts (ECC "instincts") | **deliberately deferred trade**: a privacy and injection risk. M09 keeps corrections as reviewed candidates only. | never automatically. Only through `memory-curator`. **Note (revision 2e):** M102 derives learning *candidates* from Foundry's own counted events, reads no prompts and installs nothing; whether that is outside this row is Q57, answered as proposed. **Revision 2i:** it is outside this row. **D72** adds one automatic case: a correction repeated 3 times in distinct sessions becomes a rule without the curator. Nothing else is learned automatically, and no prompt is read. |
| Foundry-authored MCP servers for platforms with no server | **deliberately deferred trade**: each one is a credential-holding network component the kernel would have to maintain | a catalogue entry is `none`, a consumer check needs a live read, and a Tier 0 export has proved insufficient on a real project (E1) |
| Reconciling measured token usage against the vendor's invoice | **insufficient evidence of value**: `foundry-economics` already prices usage from `pricing.json` | a real project reports a gap between `ai-spend-report` and its bill |
| A web dashboard or hosted service for Foundry data | **deliberately deferred trade**: the network surface and data custody. M66 stays local-only: 127.0.0.1 and an in-process mod pane. | after 1.0, with a threat model **Note (revision 2e):** the M66 extensions of revision 2e stay inside this row: loopback only, read-only, nothing hosted. **Note (revision 2f):** REQ-GRAPH-045 (hosted continuous graphs, accepted by D32) meets this row; which governs is Q124, answered as proposed. **Revision 2i:** this row governs. No hosted service; continuous graphs run on the user's own machines (M109). |
| A pack or runnable checks for every catalogued standard | **insufficient evidence of value**: most of the long tail is `repoObservable: none`, and a pack with no evidence source can only report `undetermined` (§4.14.1) | a real user (E1) adopts the standard and an evidence source exists for at least one control |
| Sector-specific standards: medical-device software, automotive functional safety, industrial control security, food safety, aerospace and medical-device quality systems | **beyond planning horizon**: none was researched, and each needs a sector practitioner | an E1 project in that sector asks for it **Note (revision 2f):** D41 makes industry verticals a priority, healthcare and robotics named. This row stays until `research/consulting-industries` merges and a revision entry says which of these sectors it covers; nothing is asserted here about any of them. **Revision 2g:** healthcare and robotics are M133 and M134, as packs that reference these standards and contain none of them; **Revision 2g-a:** an industry is a pack (D43). |
| National adoptions of international standards (UNI, BSI, DIN, AFNOR and others) and national accounting standards beyond IT, EU, UK and US | **beyond planning horizon** | the first-wave catalogue rows are researched and an E1 project needs one |
| Certification-scheme rules (accreditation mandatory documents, audit-day calculation, transition rules set by accreditation bodies) | **blocked by unresolved dependency**: none was read; research-04's IAF source returned 404 | a scheme document is read at S1 and a readiness user needs it |
| Acting as, or replacing, the auditor or certification body: sampling, opinions, certificates | **deliberately deferred trade**, permanently: Foundry prepares evidence and never certifies (§10, `fact-0006`) | never |
| Shipping or reproducing the text of a standard, or a licensed copy | **deliberately deferred trade**, permanently: copyright (§2.6 rule 2, R19) | never; users point checks at their own licensed copy |
| Multi-harness waves beyond 1–2 pilot harnesses (revision 2d) | **deliberately deferred trade** (D24): every harness multiplies the surface and the support load before anyone has confirmed the pain | the Track V gate passes; a pilot-harness milestone is then added with its own research (none exists today) **Updated by revision 2e:** that milestone now exists as M105, still after the gate; the harness choice is Q68, closed by D54. **Note (revision 2f):** D39 does not name multi-harness work; whether it releases it is Q131, closed by D54. **Revision 2i (D54):** Claude Code only for now; M105 stays in the roadmap and does not start. |
| Phase 2 department expansion (M66, M18–M33) and Phases 3–5 (revision 2d) | **deliberately deferred trade** (D24): breadth for a segment not yet shown to exist | the Track V gate passes (§5.13) **No longer "not now": superseded by D39 (revision 2f).** The departments are current work. |
| Standards milestones M71, M72 and M74–M81 (revision 2d) | **deliberately deferred trade** (D24); M73 stays in Phase 1 | the Track V gate passes **No longer "not now": superseded by D39 (revision 2f).** |
| The ten extension plugins on the README or home first screen (revision 2d) | **deliberately deferred trade** (D23): breadth hides the headline mechanism | an extension plugin is promoted to stable and Track V-style evidence (a confirmed V1 for its own segment) exists **Superseded by D30 (revision 2f):** the home shows every department; this row no longer applies. |
| Any "better work", "more secure" or "the only" wording (revision 2d) | **blocked by unresolved dependency**: M84 has no run file, and M82 and M83 have not passed | M84's verdict says so, and only in its words |
| Renaming Foundry (revision 2d) | **insufficient evidence of value**: the crowding (R25) is measured only on GitHub and npm; web, trademark and domain checks were not run | V11 interactions show name confusion, or `foundry-legal` reports a trademark conflict |
| Coexistence with an installed superpowers, detected and configurable (REQ-SP-005), and reading superpowers artefacts as an optional interop input (REQ-MKT-015) (revision 2e) | **deliberately deferred trade**, permanently (D28, D33): superpowers is removed totally, with no coexistence testing and no optional interop | never for superpowers. Name collisions with any third-party asset are still reported (REQ-ECCS-001, M103); reading another method's artefacts may be proposed again only as a new requirement after the Track V gate |
| Recall over raw local transcripts (REQ-SP-030, REQ-ECCP-011) and a user-scope fact root in the home directory (REQ-ECCP-013) (revision 2e) | **deliberately deferred trade**: both widen the privacy surface, and trust and privacy is pain cluster #1 of Track V | after `1.0.0`, with a threat model, and the maintainer's answer to Q97, closed by D74 **No longer "not now" for raw-transcript recall: superseded by D74 (revision 2i).** It is in M102, indexed locally only. The user-scope fact root (REQ-ECCP-013) stays in this row. |
| Unattended runs: governed scheduling (REQ-K410B-029), a stop path and a heartbeat (REQ-ECCX-020) (revision 2e) | **insufficient evidence of value**: whether they are in the mission is open (Q88, closed by D81) | a Track V interview or an E1 project shows a user running Foundry with no human present **No longer "not now": superseded by D81 (revision 2i).** Unattended runs are requirements in M136, with per-run pre-authorisation. |
| Epic coordination across agents and people (REQ-ECCA-013); specialist reviewers for regulated, network-device and text-processing domains (REQ-ECCA-014) (revision 2e) | **insufficient evidence of value**: no user or interview has asked for either | a Track V interview or an E1 project names the need |
| Code-level impact analysis with a downstream regression ledger (REQ-ECCS-012); post-deploy verification of a live target (REQ-ECCS-017) (revision 2e) | **no capacity in horizon** | M15 is released and a user asks for code-level impact; M94 has shipped and an E1 project deploys with Foundry **Revision 2g:** post-deploy verification returns as REQ-CONS-TECH-044 in M117 (D39), enabled only by the user. |
| General cited research with a reproducible search log (REQ-ECCS-020); a systematic literature review mode (REQ-K410B-031); visual UI review with screenshot evidence (REQ-ECCS-029) (revision 2e) | **insufficient evidence of value**: `research-domain` and `ux-review` ship today | a user asks for the search log or the screenshots as evidence |
| Feature-flag lifecycle checks (REQ-K410E-020); a technical-debt register from code signals (REQ-K410E-023) (revision 2e) | **beyond planning horizon** (flags) and **insufficient evidence of value** (debt register) | M54 (kill switch) is released; an E1 project asks for a debt register **Revision 2g:** the technical-debt register returns as REQ-CONS-TECH-002 in M115 (D39). |
| Resilience experiments with abort criteria (REQ-K410E-021) (revision 2e) | **deliberately deferred trade**: an experiment that affects production needs the authorization model of M34 | M34 is released |
| Data-pipeline engineering (REQ-K410E-024) (revision 2e) | **blocked by unresolved dependency**: no owner passes the plugin test yet (Q92, closed by D86) | the maintainer names the owner **No longer "not now": superseded by D86 (revision 2i).** The owner is a new plugin (its name is Q149); the requirement lands in M115. |
| The items the analyses themselves declined: cross-provider commands that send code to other vendors; skills with payment authority, one-time-code reading or people scraping; executive personas and self-grading; composite readiness scores; instinct export, import and promotion; persuasion principles as a design method; and the others listed row by row in each analysis's appendix (revision 2e) | **deliberately deferred trade**: each conflicts with a pillar (evidence over claims, mechanisms over prompts, no data leaving the machine) | the maintainer names one to reopen (Q86, closed by D84); each is input to the limits page (M89) **No longer "not now": superseded by D84 (revision 2i).** Every item is a requirement in M135, under D51 and the scraping boundary. |
| Stack packs, the pilot harness and the business shared context (M104, M105, M106), and the revision 2e boxes on M66, M24–M33, M39 and M71 (revision 2e) | **deliberately deferred trade** (D24, kept by D26): catalogue breadth | the Track V gate passes **Superseded in part by D39 (revision 2f):** M104, M106 and those boxes are current work; M105 stays here: it does not start (D54, revision 2i). |
| The 29 graphify capabilities its analysis declined (`graphify.md` §3.3) (revision 2e) | **No longer "not now": superseded by D32 (revision 2f).** All 29 are requirements REQ-GRAPH-034 to -062 in M109. The row is kept so that the reversal can be read | not applicable; M109 starts with M107 and M108 (D92, revision 2i) |
| The breadth of the project graph (M108) (revision 2e) | **No longer "not now": superseded by D31 (revision 2f).** M108 starts after M107's token measurement and does not wait for the Track V gate | not applicable |
| Firm functions that need more than one client: a conflict-of-interest register, utilisation targets for roles, commercial pricing of a mandate (REQ-CONS-ORG-043, -044, -045) (revision 2g) | **deliberately deferred trade**: the operating-model analysis records them as excluded; Foundry serves one person's projects | Foundry serves more than one client in one installation |
| Connected devices and embedded firmware as a plugin of its own (`foundry-embedded`; REQ-CONS-TECH-080, -081) (revisions 2g and 2g-a) | **insufficient evidence of value** (D44): the technology analysis that named it records it as not to be built now, and no device project exists | a device project exists; until then the embedded roles are in `foundry-robotics` (M134) |
| The offerings the strategy and finance analyses mark out of reach or outside personal-project scale (REQ-CONS-STRAT-009, REQ-CONS-FIN-010), and every inventory row with the verdict OUT OF REACH in the six analyses (revision 2g) | **deliberately deferred trade**: a coding agent cannot perform them, or they have no meaning for a personal project; the two requirements are the record of that | the maintainer names one to reopen; they feed the limits page (M89) |

---

## 10. What is deliberately not a criterion

### 10.0 What leads now (revision 2d, D22–D25; read with D30)

**Revision 2f.** D30 changes what a reader meets first, not what counts as progress. The signals
below still lead, in the same order. "Makes every project stronger" is the aim and is measured
by none of them: only M84's verdict speaks to it.

Until the Track V gate, progress is read **first** from validation signals, in this order, all
counted from recorded interactions and never from telemetry (§5.13.1):

1. **Interview hits**: V1 (pain volunteered unprompted) and V2 (message restated), out of 10.
2. **External installs**: V3, first success within 30 minutes, out of 5.
3. **Day-14 retention**: V4, still enabled at day 14, out of 5.
4. **Gate fires in real use**: the counts the installers paste from `foundry gates report` (M87).
5. **The proofs**: V7, V9 and V10 rates, and whether M84 has a run file.

The **standards count** (D18) is kept and still reported, but it is **secondary**: it is not read
as progress while Track V is open, and it never outranks the signals above. This **narrows D18**.
Asset counts stay excluded, as below.

- **A number of agents, skills or plugins.** Foundry shipped 78 agents and 80 skills at `0.1.0`.
  The tree holds 81 agents and 84 skills at `0.2.3`, and this roadmap may take it to 24 plugins.
  None of that is progress toward stability. It is more surface to freeze. Progress is real-task
  coverage (§2.2).
- **A number of jurisdictions or controls.** A pack with more controls is not a more
  correct pack. Coverage of a catalogue says nothing about whether the guidance is right. That is
  what practitioner review (E1) and `lastReviewed` are for. **Revision 2i (D55):** neither is required
  before a pack is stable; the notice of M112 says the guidance is not professional advice.
- **Standards are the exception (maintainer decision D18, 2026-12-05).** The number of standards
  *covered* does count as progress, but only next to the flows that apply them with evidence, never
  instead of them. "Covered" is defined in §5.7: a researched catalogue row plus at least one
  shipped check or a flow reporting a state. A catalogued standard with neither is not counted, and
  neither is a control count.
  **Narrowed by revision 2d:** the count is secondary to the validation signals of §10.0.
- **A number of requirements absorbed (revision 2e).** The parity register holds 338 rows
  (295 when this line was written). That
  is scope, not progress: a row counts only when the box that carries it is ticked. Parity with
  another catalogue is not a criterion either; the requirements are Foundry's own, and several
  were declined.
- **"No weak points."** No criterion asks for it and no page may claim it. §7.4 lists the
  weaknesses known on 2026-12-08; §7.4 counts how many of them are permanent.
- **A date.** Every criterion is either measured or observed. None of them is scheduled. Effort
  ranges appear only once throughput has been measured (M01 to the Phase 1 gate).
- **Adoption metrics.** Stars, installs and forks measure attention, not whether the contracts
  hold. They were 0, 0 and 0 on 2026-11-29, and that is not a failure of any criterion.
  **Superseded in part by revision 2d:** stars and forks are still not criteria (V11 is weak and
  never gates), but external installs, day-14 retention and gate fires in real use now lead (§10.0).
- **How many `strike.v1` records exist.** A record proves the protocol ran, not that it helped.
  Only the eval says whether it helped.
- **"Compliant", "certified" or "hardened" as an outcome.** Foundry produces evidence and
  `undetermined` honestly. It never certifies, attests or rules on law. A passing check is
  evidence, not compliance (`fact-0006`).
- **A visual.** `foundry-office` (M66) makes work visible. It proves nothing about the work, and no
  gate reads it.

---

## 11. Revision log

### Revision 2, 2026-11-29: the 360° expansion

**Trigger.** A maintainer decision, not a metric. The mission was widened to every major stack,
servers, offensive and defensive security, every business department, the standards and the links
between domains. It added the patch-per-milestone and minor-per-phase versioning policy, and the
`foundry-office` visualizer.

**Where every revision 1 criterion went.** No criterion was deleted or weakened.

| Revision 1 criterion | Revision 2 home |
|---|---|
| 0.2.0, all five boxes | §5.0, unchanged and ticked |
| 0.3.0 "three projects, two stacks" | **E1** |
| 0.3.0 "every contract re-read" (partly done 2026-10-29) | **E2**, the text carried verbatim plus a 0.2.1 update |
| 0.3.0 "a breaking schema change" (met: `handoff.v2`) | **E3**, ticked, the text carried verbatim |
| 0.3.0 "clean-machine install by someone else" | **E4**, widened to three operating systems |
| 0.4.0 "issue templates and triage on real traffic" | **E5** |
| 0.4.0 "documented answers for real questions" | **E6** |
| 0.4.0 "a deprecation end to end" | **E7** (with Q7) |
| 1.0.0 "every 0.2–0.4 criterion met" | §5.10: every phase gate plus every Track E box |
| 1.0.0 "no breaking change pending against the twelve schemas" | **M63**, widened to every published contract |
| 1.0.0 "compatibility promise in `CHANGELOG.md`" | **M64** |
| 1.0.0 "`publish-release` executed twice" | **E8**, with its honest status |

**What moved and why.**

- The version names `0.3.0` and `0.4.0` now mark the end of the Foundation and Business phases. The
  external-evidence criteria they used to hold moved to Track E (§5.2).
- The GitHub milestones still carry the old names. Retitling them is handed to `github-operator`
  (M01, D8, §5.12).

**Added.**

- Phases 1–6.
- Track E items E8 and E9. E8 was split out of 1.0, and E9 is new.
- The incubating and stable statuses.
- The plugin map (§3).
- The kernel work (§4).
- The link map (§6).
- The risk register (§7).
- The triggers and rollback (§8).
- The not-now list (§9).

**Not emitted with this revision.** The maintainer chose `ROADMAP.md` as the only deliverable, so
none of these were written:

- the `plan.v1` and `estimate.v1` artefacts on the blackboard;
- `fact.v1` decision records.

The first `decision` fact for this roadmap is written at M01, through `memory_write`.

### Revision 2a, 2026-11-29: the maintainer's answers

**Trigger.** The maintainer answered the open questions of revision 2. Decisions D1, D3, D4, D5, D6
and D8 are recorded in §7.2.

- §4.6 and M34: the engagement gate is configurable through an explicit, reasoned, audited and
  reported key (D1).
- §1, §4.1 and M14: the lateral protocol ships opt-in and off by default; new milestone **M67**
  flips the default only on a measured gain (D3).
- M66: a faithful live monitor plus a polished visual, delivered by one event stream and two
  renderers (browser page and mod pane), with fidelity, latency, overhead, privacy and clean-removal
  criteria (D5).
- §5.9: tester sources and the call-for-testers template (D6).
- §5.12 (new): the target GitHub milestones for `github-operator` (D8).
- `foundry-support` confirmed as a separate plugin (D4).

### Revision 2b, 2026-11-29: models, tokens and connectors

**Trigger.** A maintainer request, not a metric: Foundry's own model and token handling inside
Claude Code, and a platform connector layer covering Google Search Console, GA4, Google Play
Console and App Store Connect.

**No criterion was deleted or weakened.** The only replaced text is lists and counts.

**Added:**

- **M68 · Model registry and routing policy**, target `0.2.19`. Depends on M11, M13 and M16.
- **M69 · Measured token accounting and budgets**, target `0.2.20`. Depends on M11.
- **M70 · Connector catalogue**, target `0.2.21`. Depends on M17.
- §4.12 (models and tokens, with the measured baseline and ten spike questions) and §4.13 (the
  connector catalogue: four requested and seven proposed entries, five research questions each).
- A pointer from §4.10 to §4.13, and a note in §4.11 (no contract row added).
- "Also in scope" connector lines in M25, M51, M52 and M54. None of them gains a dependency.
- §5.11: two chain lines and three spike rows. §6: rows 17–19, all ○, and a kernel link table.
- §7.1: R15–R18. §7.2: Q13–Q16, of which Q13 and Q14 are applied **provisionally**.
- §8: T9 and T10. §9: two not-now entries.
- The header line notes that revisions 2a and 2b are additive.

**Lists and counts updated:**

- How to read: `M01`–`M67` became `M01`–`M70`.
- M25: the last "Also in scope" bullet keeps its text; the connector bullet follows it.
- §5.1: the Phase 1 row lists M68–M70.
- §5.3: the phase outcome states why "0 of 9 to 9 of 9" is unchanged. No list of the 9 was found
  in this file, and M68–M70 are measured by their own outcomes.
- Phase 1 gate: "M01–M17" became "M01–M17 and M68–M70".
- §5.12: the `0.3.0 — Foundation` row lists M68–M70.

**Not emitted with this revision:** the `plan.v1` and `estimate.v1` artefacts, and `fact.v1`
decision records, as in revision 2.

### Revision 2c, 2026-12-05: standards in practice, every standard, every domain

**Trigger.** A maintainer request, not a metric (2026-12-05): "add a section on ISO standards and on
how to implement them in all business flows and in the code-side flows", then "all standards in all
domains". Phase 5 only assessed standards that research-04 had read; nothing implemented a standard
in an organisation's flows, and most domains of §1 had no standard catalogued at all.

**No criterion was deleted or weakened, and no milestone was renumbered.** Every existing box keeps
its text and its tick state. The only replaced text is lists, counts and one sentence of the §4
introduction.

**Added:**

- §4.14 **Standards in practice**: the standards catalogue model with five classes and five
  certifiability values (§4.14.1); one integrated management system for the nine shared
  Harmonized Structure elements I1–I9 (§4.14.2); evidence by construction (§4.14.3); the flow
  register F01–F41, domain → flow → control → evidence → owner (§4.14.4); the catalogue seed for 25
  domains with its source register (§4.14.5).
- Eleven Phase 5 milestones:

  | ID | Name | Target | Depends on |
  |---|---|---|---|
  | M71 | Standards catalogue | `0.6.9` | M55, M12 |
  | M72 | Integrated management system core | `0.6.10` | M71, M32, M33, M59, M17 |
  | M73 | Code-side flows | `0.6.11` | M72, M55–M58, M15 |
  | M74 | Product-domain flows: AI, data, accessibility, privacy, mobile | `0.6.12` | M73, M60, M62, M58, M54 |
  | M75 | Infrastructure and operations flows | `0.6.13` | M72, M39–M43, M28, M59 |
  | M76 | Finance and procurement flows | `0.6.14` | M72, M18, M19, M23, M29, M61 |
  | M77 | Customer-facing flows | `0.6.15` | M72, M24–M27 |
  | M78 | People, legal and integrity flows | `0.6.16` | M72, M28, M30, M61 |
  | M79 | Product, strategy, operations, projects and ESG flows | `0.6.17` | M72, M31–M33, M61 |
  | M80 | Certification readiness | `0.6.18` | M72, M73, M56 |
  | M81 | Edition watch | `0.6.19` | M71, M44 |

- Phase 5 gate: five boxes. §5.11: two chain lines and three spike rows. §6: rows 20–21, both ○,
  and four kernel-link rows. §7.1: R19–R23. §7.2: Q17–Q21, of which Q17 is applied
  **provisionally**. §7.3: the revision 2c unknowns. §8: T11 and T12. §9: six entries.
- Editions read on the publisher's page on 2026-12-05 (§4.14.5 source register): ISO 19011:2026,
  ISO 10002:2018 (confirmed 2023), ISO 30414:2025, ISO/IEC 27031:2025, NIST SP 800-53 Rev. 5
  release 5.2.0, NIST AI RMF 1.0 and NIST AI 600-1, OWASP Top 10:2025, WCAG 2.2 (version of
  12 December 2024). Every other new standard is cited by number only and marked †, for M71 to read.

**Lists and counts updated:**

- The header line notes that revision 2c is additive.
- How to read: `M01`–`M70` became `M01`–`M81`.
- §4 introduction: one sentence says that §4.14 lands in `foundry-standards`, in Phase 5. The
  kernel gains one `config.json` key (`standards.imsRoot`) and nothing else.
- §4.11: a note that revision 2c adds no contract.
- §5.1: the Phase 5 row lists M71–M81.
- §5.7: the phase outcome gains a paragraph for M71–M81, and the shared rules note the 2026-12-05
  reads.
- §5.12: the `0.7.0 — Standards` row lists M71–M81.

**Moved:** nothing. The Phase 2 → 3 → 4 → 5 order is unchanged; M71–M81 are appended to Phase 5
(Q17).

**Not emitted with this revision:** the `plan.v1` and `estimate.v1` artefacts, and `fact.v1`
decision records, as in revisions 2 and 2b. No hours or dates are given (§5.11). The site does not
mirror the roadmap's milestone counts, so no site page changed.

### Revision 2c-a, 2026-12-05: the maintainer's answers to revision 2c

**Trigger.** The maintainer answered open questions Q17–Q21 of revision 2c. They are recorded as
decisions D17–D21 in §7.2, and the five questions leave the open list.

- **D17, M73 moved early.** M73 · Code-side flows keeps its number and moves from Phase 5 (`0.6.11`)
  to the end of Phase 1 (`0.2.22`), the earliest phase whose dependencies it meets: M11, M12, M15
  and M17. Its scope now maps flows to the `gbl-*` and CRA controls already loaded, scaffolds
  `foundry-standards`, and reports the parts of F07 and F08 that wait on M39, M29 and M72 as
  `undetermined`. Its earlier dependencies on M72 and M55–M58 are removed. Updated: §4 introduction,
  §4.14 placement, §5.1 (Phase 1 and Phase 5 rows), the Phase 1 outcome and gate (one box added),
  the Phase 5 introduction, outcome and gate box, §5.11 (one chain line added, one changed), §5.12
  (both rows), and a cross-reference under M55. No other printed target moved.
- **D18, standards covered count as progress.** §10 now separates standards from jurisdictions and
  controls; the Phase 5 outcome gains the "standards covered" measure (from 6 partially covered)
  and its definition; M71's list script gains `--covered`.
- **D19, `.foundry/ims/`.** The `standards.imsRoot` key is dropped; records live in `.foundry/ims/`,
  tracked in git and outside the memory tiers. §4.14, §4.14.2, §4.14.3 and M72 updated.
- **D20, short attributed quotations.** §2.6 rule 2 gains the exception; §4.14.1 states the limit
  (25 words, one per row, ten per standard per file, attribution, never a whole clause, table,
  figure, note, list or definition; CIS excluded); M71's lint and exit criterion, M80 and the
  Phase 5 gate enforce it; R19 is rewritten for quotations and stays open; the §5.11 spike row
  now asks whether any publisher needs a lower limit.
- **D21, laws by link.** `class: law` rows carry `legalLinks[]` into `foundry-legal` packs; M71's
  test fails on a link that resolves to no control.

**No criterion of M01–M70 was deleted or weakened.** The revision 2c milestones changed only as
the decisions require. The revision 2c entry above is left as it was written.

### Revision 2d, 2026-12-05: validation first, then breadth

**Trigger.** A maintainer decision on 2026-12-05, taken on evidence rather than on a metric
threshold: the positioning proposal found **no observed users** (0 stars, 0 forks, 0 external
issues, 0 non-maintainer interactions) and no outcome run, and the user-pain sweep ranked (1) trust
and privacy, (2) rules that do not stick, including auto mode routing writes around hooks, and (3)
the token cost of extra layers with no proof they help. Inputs:
`.foundry/scratch/positioning-2026-12-05/positioning.md` and `user-pain-evidence.md`, plus a
verifier's verdict on #89251 relayed by the lead the same day.

**No criterion was deleted or weakened, no milestone was renumbered, and no tick state changed.**
What D24 overrides is kept where it was written and marked superseded (§7.2 table).

**Decided (§7.2):** D22 positioning, D23 showcase, D24 ordering, D25 who validates.

**Added:**

- §5.13 **Track V · Market validation**: pre-registered tests V1–V12 with confirm, kill and
  inconclusive bands, a decision rule and kill and pivot rules (§5.13.1), the sequence inside the
  track (§5.13.2), and ten milestones:

  | ID | Name | Target | Owner | Depends on |
  |---|---|---|---|---|
  | M82 | Shell writes judged by the same rules as Write/Edit | first Track V patch (earlier proposed) | agents; maintainer releases | M05 (PowerShell part) |
  | M83 | Rule-enforcement proof | `0.3.1` | agents; maintainer approves cost | M82 |
  | M84 | Outcome eval at about 50 items, run | `0.3.2` | agents; maintainer approves cost | M82 |
  | M85 | First gate in five minutes, on three operating systems | `0.3.3` | maintainer times; agents build | M04 |
  | M86 | Thirty-second demo | `0.3.4` | maintainer records; agents script | M83, M85 |
  | M87 | Interview kit and tester kit | `0.3.5` | agents; maintainer pilots | M85 (tester kit only) |
  | M88 | Foundry's own token overhead, budgeted and measured | `0.3.6` | agents | M69; M84 (ratio box) |
  | M89 | Published limits | `0.3.7` | agents; maintainer signs off | M82 |
  | M90 | Showcase: three plugins on the first screen | `0.3.8` | agents; maintainer approves headline | — |
  | M91 | Launch | `0.3.9` | maintainer | M83–M90; V1, V2, V3, V5 (D24) |

- The Track V gate (five boxes). §5.11: a Track V chain. §5.12: a `Track V` GitHub milestone row.
- §7.1: R24 (falsifiable claims), R25 (crowded name), R26 (harness routes around hooks), R27
  (biased validation sample). §8: T13 (validation), T14 (harness behaviour), T15 (token overhead);
  T7's widening to `guard-write` and shell writes **proposed**. §9: six rows. §10.0: what leads now.
- The status line and a per-stage checkbox table at the top.

**Changed, with the old text kept and marked:** How to read (ID range `M01`–`M91`, `V1`–`V12`;
the Track E bullet; a Track V bullet), §1 (a positioning and order paragraph), §5.1 (a Track V row;
the "in parallel" sentence marked), §5.2 (a supersession note), §5.4–§5.7 and the revision 2c
block (a "starts after Track V" line), §5.9 (D25 note), §9 (the multi-harness row marked), §10 (the
adoption bullet and the D18 bullet marked; D18 narrowed).

**Moved:** the start of Phases 2–5 and of M71, M72 and M74–M81, behind the Track V gate. M73 stays
in Phase 1. No milestone changed phase.

**Open items the maintainer must decide (not resolved here):**

1. **Printed Phase 2 targets.** M83–M91 print `0.3.1`–`0.3.9`, which overlap M66 (`0.3.1`) and
   M18–M33. The Phase 2 targets were not rewritten; under "targets, not identities" they shift by
   the number of Track V patches released. Rewriting them (17 strings) is the maintainer's call.
2. **Pilot harnesses.** D24 allows 1–2 pilot harnesses before the gate, but no harness milestone,
   research or harness choice exists in this file. One must be added by a revision with its own
   research; none was invented here.
3. **The superseded "in parallel" decisions** (adoption track in parallel; all major harnesses)
   were taken on 2026-12-05 but never written into this file. They are recorded in §7.2 from the
   maintainer's session memory only; the maintainer should confirm that record.
4. **Base branch.** This revision was written on `phase1/integration`, which lacks the
   `0.2.4`–`0.2.8` release commits on `main`. Line 3 matches `main` byte for byte; the checkbox
   counts are those of `phase1/integration`, whose `ROADMAP.md` differs from `main`'s only at line 3.
5. **`CLAUDE_CODE_THRIFTY_SONIC=0`** stays `[UNVERIFIED]` until read in the official documentation
   (M82).
6. **M82 and T7.** Shipping M82 as the next patch, and widening T7 to `guard-write`, are planner
   proposals. Accepting them pauses feature milestones (T7's response), which conflicts with
   "Phase 1 close-out first". The maintainer decides.
7. **The closure rule of §5.13.1** (one use per inconclusive band, then a kill) and the V9 lower
   bound of 5% were written by the planner and must be confirmed before the first datum.
8. **Sources a public reader cannot open.** The thresholds and the pain evidence cite
   `.foundry/scratch/positioning-2026-12-05/`, which is gitignored, and M88's baseline cites the
   project assessment, which is never merged to `main`. Committing a public copy, or citing them as
   private, is the maintainer's call.

**Not emitted with this revision:** the `plan.v1` and `estimate.v1` artefacts and the `fact.v1`
decision records, as in revisions 2–2c-a. No hours or dates are given (§5.11). No site page
changed; M85, M89 and M90 change the site when they ship.

### Revision 2e, 2026-12-08: own the disciplines, prove the work, show the limits

**Trigger.** Maintainer decisions on 2026-12-08, not a metric threshold. The request, translated:
Foundry must not have superpowers as a dependency; analyse how it works and integrate all its
functionality; do the same for ECC's catalogue (agents, skills, memory, security, hooks, scanner)
and for the `alirezarezvani/claude-skills` catalogue; integrating them does not mean absorbing
them as dependencies, it means analysing them, writing requirements, and fitting improved
requirements into Foundry "like puzzle pieces"; the result must be user-first, usable and
configurable; "the software must have no limits and no weak points"; and run benchmarks and
analyse whether the software is lacking in producing them. Inputs: nine analyses under
`docs/research/parity/`, two benchmarks under `docs/research/benchmarks/`, an external LLM review
supplied by the maintainer, a docs audit and an orchestration finding (Input ledger). During the
revision the maintainer decided four further points, relayed by the coordinator: D26 to D29. The
same day the maintainer asked for graphify to be integrated as a **project** plugin (a graph of
the project's files) with all of its functionality, absorbed as Foundry's own requirements. That
request is recorded as M107 and M108. It is not a numbered decision, because its order against
D26 and its scope against the analysis's 29 declines are open (Q106, Q107).

**No criterion was deleted or weakened, no milestone was renumbered, and no tick state changed.**
What D26 and D28 override is kept where it was written and marked superseded (§7.2 table).

**Decided (§7.2):** D26 ordering (P0 parity work now, breadth after the gate; supersedes D24 in
part), D27 the paid pilot, D28 total removal of superpowers, D29 configuration for teams.

**Added:**

- `docs/requirements/parity-register.md`: **295** requirement rows in **63** deduplicated
  clusters, counted by command. Homes: **205** rows in new milestones, **72** in existing
  milestones extended, **18** declined in §9 with an allowed reason and a revisit condition.
  Families: REQ-SP 31, REQ-ECCA 17, REQ-ECCS 25, REQ-ECCP 36, REQ-ECCX 32, REQ-K410E 27,
  REQ-K410B 33, REQ-MKT 15, REQ-BENCH-E 18, REQ-BENCH-P 8, REQ-GRAPH 33, REQ-EXT 14, REQ-DOC 3,
  REQ-ORCH 3.
- §5.14, with the three sets and the recommended sequence (§5.14.1), the contacts with
  pre-registered tests (§5.14.2), the map of every superpowers skill to its replacement
  (§5.14.3), and seventeen ids:

  | ID | Name | Set | Depends on |
  |---|---|---|---|
  | M92 | Independence from superpowers | now (D26, D28), P0 | M93 for its last box |
  | M93 | Foundry-owned discipline pipeline | now, P0 | M82, M16, M68, M100 |
  | M94 | Verification receipts and the stack-aware completion gate | now, P0 | M82, M11 |
  | M95 | Every protection and setting visibly true: preflight, configuration for teams, hook registry | now, P0 (D29) | M82, M06, M07 |
  | M96 | Agent-surface scanner in code (`foundry scan`) | not placed at 2e; **starts now (D31, revision 2f)** | M82, M11, M63 or a wrapper |
  | M97 | Security levels per category, and the gates behind the strict cells | not placed at 2e; **starts now (D31, revision 2f)** | M82, M95, M100 |
  | M98 | Your rules, enforced: user rules as data, and the CLAUDE.md enforcement audit | not placed at 2e; **starts now (D31, revision 2f)** | M82, M95, M83, M09 |
  | M99 | Signed provenance and tamper-evident records | not placed at 2e; **starts now (D31, revision 2f)**; whether M91 waits for it is Q50 | M07, M17 |
  | M100 | Gate telemetry and runtime cost, measured | now, P0 | M87 (released part), M04, M69 |
  | M101 | Orchestration that stops safely | **starts now (D31, revision 2f)** | M69, M100 |
  | M102 | Learning within the one memory model, and memory that stays fast | not placed at 2e; **starts now (D31, revision 2f)** | M09, M69, M100 |
  | M103 | Catalogue quality gates | not placed at 2e; **starts now (D31, revision 2f)** | M84 (runner pattern), M88 |
  | M104 | Stack packs as data | after the Track V gate at 2e; **starts now (D39, revision 2f)** | M12, M44, M93, M94, M103 |
  | M105 | Pilot harness, and the portability decision | after the Track V gate | M103, M96 |
  | M106 | Business shared context | after the Track V gate at 2e; **starts now (D39, revision 2f)** | M16, M17 |
  | M107 | Project graph, the walking skeleton (`foundry-graph`) | **starts now (D31, revision 2f)** | M04, M06, M07, M10, M11, M69 |
  | M108 | Project graph: depth, consumers and outputs | **after M107's token measurement (D31, revision 2f)** | M107; M82, M95, M100, M93, M13, M66 per consumer |

- Boxes marked "Added by revision 2e" on milestones that had not started: M83 (3), M84 (7,
  including the approved pilot), M85 (2), M88 (7), M89 (3, with limits 11 to 21), M90 (2), M91 (3),
  M66 (4), M24, M26 to M29 and M31 to M33 (1 each), M25 (3), M39 (1), M71 (1). **184 boxes in all**,
  with the 140 of §5.14 (111 on M92–M106, 15 on M107, 14 on M108). M82 and M87, where work has started, were not extended (T2).
- §7.1: R28 to R39. §7.2: D26 to D29, six rows in the superseded table, and the open questions
  Q30 to Q120, collected from every input and deduplicated. §7.4: the **weakness register**, 77
  rows on Foundry and 22 themes covering the 108 weaknesses the analyses recorded about the
  sources. §8: T16 to T20 and a rollback line. §9: thirteen rows and three notes. §5.11: the 2e
  edges and five spikes. §5.12: one GitHub milestone row. §3: a note that no plugin changes.

**Changed, with the old text kept and marked:**

- §1: the pillar "depend on `superpowers`, never reimplement it" is superseded by "own the
  engineering disciplines, and enforce them with mechanisms" (D28).
- M84 scope: arm B1 is Foundry only (D27, D28), before any datum of V6.
- How to read (ID range to `M108`; two bullets), the introduction, the status paragraph, §5.1
  (one row; one bullet), the Input ledger (a second table and its corrections).

**Corrected:**

- **M89, limit 5.** The 2d draft read "Hooks fail open on unreadable input, by design". The code
  (`failClosed`, `failClosedOnCrash` in `lib/foundry.mjs`) and the published `project/security.md`
  both say the blocking gates **deny**; other hooks give no opinion. The limit is rewritten to
  say that, and the old wording is quoted beside it.
- **The progress table.** The 2d table showed Track V at 0 of 54; two M87 boxes had been ticked on
  2026-12-07 without a recount. The table is recounted by command with the rule stated above it:
  74 of 558 across §5 (74 of 374 before this revision).

**Recorded to verify, not asserted:** the AI Act Art. 50 date. The business-skills analysis
records its source as stating one date; M60 states another for a narrower case. A note in M60 and
Q76 hold both; this revision asserts neither. The same applies to every legal value in that
analysis's §6.3.

**Contacts with pre-registered Track V tests (§5.14.2), recorded here because §5.13.1 requires a
revision entry before the first datum.** No Track V test has a recorded datum on 2026-12-08, and
no threshold is changed.

1. **V6: the instrument changes, by decision.** B1 is redefined as Foundry only (D27, D28). The
   confirm and kill rules are unchanged.
2. **V7: open (Q30).** M94 replaces the gate V7 was frozen against. Until the maintainer decides,
   every V7 rate is recorded with the gate it measured.
3. **V12: open (Q31).** The budget is kept; M93 and M103 must pass `foundry tokens --budget`.

**Verified in code by this revision:** `prompt-context.mjs` hard-codes `minScore: 3` while the
configuration default is 1; `business.*` keys are absent from `CONFIG_RULES` although
`foundry-business` reads them; CI builds the documentation and runs the M02 counts gate but has no
link check and no docs-versus-keys check. Also observed while writing: the `foundry-config-write`
gate blocked a shell command whose only match was a file name inside the text of a script it was
writing, one more false block of the class the measurement benchmark describes (M100).

**Declined (§9):** REQ-SP-005 and REQ-MKT-015 by D28; raw-transcript recall and a user-scope
memory root; unattended runs; ten breadth items with no evidence of demand; and the items the
analyses themselves declined.

**Open items the maintainer had to decide when revision 2e was written** (kept as written; revision
2f answered items 1, 10 and parts of 3 and 6, and the list of what is open today is §7.2):

1. **Where the middle set sits** (M96 to M99, M102, M103) relative to the Track V gate (Q82), and
   whether M101 starts now (Q83).
2. **V7 and V12** (Q30, Q31): both must be settled before their first datum.
3. **The scope of D28** (Q32, Q33, Q74): five supporting files that are not capabilities, the
   visual companion waiting for M66, the sister plugins, an attribution line in `NOTICE`, and a
   superpowers-only competitor arm in the eval.
4. **Default strictness and the acceptable false-block rate** (Q34), which T18 needs.
5. **Is a fixed gate set a principle or a stage** (Q45): M98 is written for "a stage".
6. **ADR-0006** (configuration layers, D29) and **ADR-0005** (security levels): both need the
   maintainer's signature; Q38, Q43 and Q44 feed them.
7. **Release provenance and key custody** (Q50), and whether M91 waits for M99.
8. **The comparator consequence** (Q73): what the headline becomes if a first-party rule denies
   the same cases.
9. **The `minScore` default** (Q75), before the hook is changed.
10. **The project graph** (Q106, Q107): whether the 29 declines stand against "all of graphify's
    functionality", ten of which send content off the machine; and whether M107 starts now. M107
    was a reserved slot when this revision was first committed and was filled the same day, when
    the analysis was merged; its id did not change, and M108 was appended for the breadth.
11. Revision 2d's open items 1 and 3 to 8 are **still open** (Q102). Item 2 (no pilot-harness
    milestone) is answered by M105.
12. **The Track V gate's "reopen" box was not edited.** It names Phases 2–5, M71, M72, M74–M81
    and multi-harness work. The revision that records a gate pass must also reopen M104, M105,
    M106 and the revision 2e boxes on M66, M24–M33, M39 and M71, which D26 placed behind the same
    gate. (Superseded by D39, revision 2f: all of these are current work except M105.)

**Not emitted with this revision, and not changed:**

- `AUTHORING.md`, `NOTICE`, `fact-0004` and `fact-0026` are **untouched**. Rewriting or
  superseding them is the work of M92 and M95. Until then this file contradicts `AUTHORING.md`
  rule 3 and §7, and says so in §1 and in M92.
- No `plan.v1`, `estimate.v1` or `fact.v1` artefact, as in revisions 2 to 2d. The decision facts
  for D26 to D29 were not written: `memory_write` writes to the main checkout, and this revision
  was confined to its worktree. They should be written through `memory-curator`, with
  `supersedes` pointing at the revision 2d fact.
- No hours and no dates (§5.11). The critical path of §5.14 is given as edges only.
- No `gh` query and no `gh` write: issues and GitHub milestones are as revision 2d recorded them.
- No site page, no code and no test changed. `node scripts/validate-assets.mjs` exited 0 with one
  pre-existing warning, and `node --test 'plugins/*/test/*.test.mjs'` passed, on the commit that
  carries this entry.
- The requirements in the register are **not contract-validated** as `requirement.v1`, and none
  has a test (W-62).

**Base.** Written on `roadmap/parity-2026-12-08`, branched from `phase1/integration`, with the
research branches (the graphify analysis last, as `55b21d4`) and both benchmark branches merged in. Not pushed and not merged.

### Revision 2f, 2026-12-08: decided, not provisional

**Trigger.** Maintainer decisions on 2026-12-08, relayed by the coordinator after revision 2e was
released as `0.2.10`. Revision 2e had left an order, a scope and several rules as open items; the
maintainer decided most of them and added a rule about this file itself: **nothing provisional is
published**.

**No milestone was renumbered or deleted, and no tick state changed.** Three exit criteria of M90
implemented D23 and are superseded by D30: they are kept as text in M90 and are no longer boxes.
That is the only place a box count fell, and it fell by supersession, not by completion.

**Decided (§7.2), each with what it supersedes:**

| # | Decision | Supersedes |
|---|---|---|
| D30 | Identity: the mission leads; "the framework that makes every project stronger" is the vision, worded as the aim; "rules applied, not suggested" is the proof; the home shows all departments | D22 (headline) and D23 (three-plugin showcase), both kept visible |
| D31 | M96, M97, M98, M99, M101, M102, M103 and M107 start now, in parallel with the P0 set; M108 after M107's token measurement; M104–M106 and Phases 2–5 wait for the Track V gate | revision 2e's unplaced "middle set", M101's placement by the planner, and the open order of M107 and M108 (Q82, Q83, Q107) |
| D32 | All 29 graphify capabilities the analysis declined are requirements; the ten that send content off the machine must make the sending explicit and consented | the analysis's declines and the §9 row of revision 2e (Q106) |
| D33 | No Foundry asset may invoke or require superpowers; the name appears only on comparison pages, as the comparison arm of the outcome eval and in the `NOTICE` attribution | the planner's reading in M92 (Q32 in part, Q33, Q74) |
| D34 | Local configuration always wins, for gate keys too, except keys the team locks; an unmentioned gate key is free; a personal layer may set `enforcement: off` unless the team locks it; the global file's path; the write gate on every layer ships before the layers, #169 first | D29 in part; revision 2e's floor sentence in M95 (Q44) |
| D35 | The paid pilot is approved and postponed until M82 is merged and six security preconditions are met | D27 in timing (Q105) |
| D36 | Support: security fixes for the latest release only; first response to a security report within 7 days; the rest best effort | nothing; it records what `SECURITY.md` and `SUPPORT.md` already say |
| D37 | Process: nothing provisional is deployed; every defect is a GitHub bug issue and is fixed; finished work, not drafts | the practice of publishing an undecided item as if it were a plan |
| D38 | Foundry reproduces the services and departments of the major business and IT consulting firms, through hooks, agents, skills and contracts; their requirements extend Phases 2 to 5 and an operating-model milestone | nothing; it widens the mission of D30 |
| D39 | Research and construction of all departments start now; Phases 2–5 no longer wait for the Track V gate | the breadth clause of D24, D26 and D31, kept visible as superseded |
| D40 | A complete department per service line: its own role agents, skills, hooks and contracts | `fact-0019` and the sentences that used it to keep role agents out; its lesson is kept as a measured risk |
| D41 | Every service line is a priority: technology and engineering; strategy and management; economics, finance and compliance; market and customers; industry verticals, robotics and healthcare included | nothing |
| D42 | No firm names in public site or README text; regulated work states its limits and never asserts compliance or a professional opinion from the absence of evidence | nothing; it restates what stays binding |

**Added:**

- **M109 · Project graph: the rest of the source's surface, with consented sending** (18 boxes),
  with REQ-GRAPH-034 to -062 in the register, issued one per capability the analysis had declined.
  Register totals by command: **324** rows in **67** clusters; 234 in new milestones, 72 in
  existing milestones, 18 declined. The 18 declines are the ones of revision 2e; none is a graph
  capability.
- **The start-now table** (§5.14.1): one row per milestone id from M01 to M110, a state from five
  values, and the decision behind it. It replaces the "three sets" table of revision 2e.
- **M110 · How the departments work together: the operating model**, decided by D38 and without
  exit criteria until the research on `research/consulting-orgmodel` merges. **§2.7**, on
  departments, role agents and their limits (D38, D40, D41, D42).
- **Pilot readiness** on M84: seven boxes (M82 merged, and the six preconditions of the security
  review). On M95: the #169 box, the "write gate before the layers" box, and the
  `enforcement: off` box. On M92: the name rule of D33 as its sixth box.
- §7.1: R40 to R45. §7.2: D30 to D42, ten rows in the superseded table, a "Closed by revision
  2f" table, and Q121 to Q134. §7.4: W-78 to W-83. **§7.5 Known defects**, a pointer to the
  GitHub `bug` label and the support policy. §8: T21 and T22. §5.14.2: a paragraph and a table on
  what D30 means for V2, V5 and V12.

**Changed:**

- §1: the mission, the vision and the proof, in that order; the D22 and D23 bullets kept as
  superseded. §3: the plugin note. M90: rewritten for D30, its id and target unchanged, its title
  changed. M95: the layer model as D34 decides it. M84: the pilot paragraph. M107 and M108: their
  order, and M107's privacy wording scoped to the paths it ships.
- Eleven headings in §5.14 now carry the decision that orders them (M96 to M99, M101 to M104,
  M106, M107, M108), where they carried "not decided" or "after the Track V gate".
- **Every "waits on the Track V gate" was rewritten for D39**: the progress table, How to read,
  §1, §5.1, §5.2, the headers of §5.4 to §5.7, the twelve "Added by revision 2e" lines of Phases
  2, 3 and 5, §5.13 (what Track V gates now; a note on the kill rules; the gate's fourth box),
  M104, M106 and four rows of §9. The old wording is kept beside the new, marked superseded.
- **The 44 boxes revision 2e added to older milestones moved inside each milestone's exit
  criteria.** They were counted by the progress table and were not read by
  `scripts/lib/roadmap-parse.mjs`, so the generated issues did not show them (W-79).
- The question tables: closed questions moved to their own table with the decision that answers
  each; the column once headed "Recommendation" is headed "The planner's view, if asked".
- Numbering: D and Q are two sequences from this revision (D30 to D37 exist beside Q30 to Q37).

**Still open after this revision.** Every item below is a question in §7.2, stated as a question:
Q30 and Q31 (V7 and V12); Q32 (the rest of D28's scope); Q34 to Q43 and Q45 to Q71 (thresholds,
names and defaults); Q73; Q75 to Q81; Q84 to Q104; Q108 to Q120 (the project graph's design);
Q121 to Q134 (raised by this revision; Q130 restates an open item of revision 2d); and Q2, Q5,
Q7, Q9 to Q11 and Q13 to Q16 from earlier revisions: 106 questions, counted by command over the
question tables of §7.2. Revision 2d's other open items are Q102.

**Contacts with pre-registered Track V tests.** `docs/validation/results.md` was opened: no test
has a datum. D30 changes what a reader meets first, and V2 and V5 were written against the D22
sentence; V12 and the arms of M83 and M84 were written against D23's three plugins. **No row of
V1 to V12 and no threshold was edited.** What those tests measure after D30 is Q122 and Q123,
which must be answered before the first datum of each. D39 makes two clauses of the kill and
pivot rules ("breadth stays closed", "Phases 2–5 stay closed") describe a state that no longer
exists; the rules are annotated, not rewritten, and what a kill changes now is Q132. The Track V
gate's fourth box is annotated the same way.

**Not emitted with this revision, and not changed:**

- No box was ticked. M82, the bug fixes and M95's preflight are on unmerged branches.
- No requirement of the consulting-department research was read or written: its six branches are
  local and unmerged, and `fact-0019` is not yet superseded in memory.
- `AUTHORING.md`, `NOTICE`, the memory facts, ADR-0006 and the site are untouched. ADR-0006 and
  the comparison page `project/foundry-and-superpowers` were reported as being written; neither
  was on `main` or on a pushed branch when this was written, and this file does not say that
  either exists.
- No `plan.v1`, `estimate.v1` or `fact.v1` artefact; the decision facts for D30 to D37 are to be
  written through `memory-curator`, with `supersedes` pointing at the revision 2e facts.
- No hours and no dates (§5.11).
- No `gh` write. `node scripts/github-roadmap-sync.mjs ROADMAP.md` was run as a dry run only.

**Base.** Written on `roadmap/rev2f`, branched from `origin/main` at `2fe3902`. Not pushed.

### Revision 2g, 2026-12-08: the firm layer and the departments

**Trigger.** The six consulting-firm analyses that D38 commissioned were finished and merged on
`integ/consulting`. Revision 2f had reserved M110 and said where their requirements would land;
this revision lands them. **No decision was taken by this revision**: D38 to D42 already decided
that the departments are built, that all of it starts now, that each service line is a complete
department, that every line is a priority, and what stays binding.

**No milestone was renumbered or deleted, no box was removed or reworded, and no tick state
changed.** M110 keeps its id, its title and its place in §5.14.

**Added:**

- `docs/requirements/consulting-register.md`: **276** `REQ-CONS-…` rows (operating model 47,
  technology 38, strategy and management 40, finance and compliance 46, market and customers 35,
  industries 70), in **52** clusters, counted by command; **269** land in a milestone and **7**
  are declined with the verdict their own analysis gave them.
- **M110 filled** (8 boxes) and **§5.15** with 24 milestones (136 boxes):

  | ID | Name | Extends |
  |---|---|---|
  | M110 | The operating model: the mandate record, the directory of departments, the role register | M15, M16 |
  | M111 | Firm layer: cross-department protocol, review chains, the human-decision queue | the existing handoff, blackboard and orchestrator |
  | M112 | Firm layer: the professional boundary (reserved acts, claims gate, notices) | `guard-claims`, M80 |
  | M113 | Firm layer: evidence-bound work (`workpaper.v1`, evidence pack, evidence index) | M94's receipts |
  | M114 | Firm layer: obligations calendar, closure and knowledge capture | `review-due`, M102 |
  | M115 | Department: technology office, modernisation, cloud delivery, data products | Phase 4, M73 |
  | M116 | Department: security operations | M34, M37 to M39 |
  | M117 | Department: service management | M73, M43 |
  | M118 | Department: enterprise platforms | none |
  | M119 | Department: strategy, transformation and organisation | M31 to M33 |
  | M120 | Department: people and change | M28 |
  | M121 | Department: operations, supply chain and sustainability | M29, M33, M61 |
  | M122 | Department: finance, accounting and grants | M18 to M23 |
  | M123 | Department: tax | M19 to M22 |
  | M124 | Department: assurance and internal audit | M72, M80 |
  | M125 | Department: risk, regulatory compliance, forensic and quantitative models | M59 |
  | M126 | Department: deals and transactions | `prepare-fundraise` |
  | M127 | Department: legal services | M30 |
  | M128 | Department: marketing, brand, content, social, media and communications | M25, M26 |
  | M129 | Department: sales, commerce and pricing | M24 |
  | M130 | Department: customer experience, service and loyalty | M27 |
  | M131 | Department: research and insight | `research-domain` |
  | M132 | Industries: the pack mechanism, the `foundry-industry` department and twelve packs | Phase 5, M104 |
  | M133 | Industries: the healthcare and life-sciences pack | M60, M72, M74 |
  | M134 | Industries: the robotics and embedded department and its pack | none |

- §3: the directory of departments and the nine plugins the analyses name, none added to the
  plugin table. §5.1, §5.11 (edges, the longest chain, the size) and §5.12 (one GitHub milestone
  row). The start-now table: 24 rows, all `now` (D38, D39). §7.1: R46 to R48. §7.2: Q135 to Q148.
  §7.4: W-84 to W-88; W-81 closed. §8: T23, T24. §9: three rows and three notes.

**Changed:** the top of the file, How to read (ids to `M134`; a bullet for §5.15), the Input
ledger, §2.7 (where the requirements land), the progress table (a row for §5.15; §5.14 from 160
to 168 boxes; the total from 586 to 730).

**Kept from the analyses, not softened.** Their verdicts: an offering marked OUT OF REACH or
outside personal-project scale has no home. Their boundaries: each department milestone ends with
what it must never claim. Their own doubts: nine plugins named and not decided, an industry as a
pack against D40's wording, five mechanisms specified twice.

**Open for the maintainer when revision 2g was written** (Q135 and Q136 were answered the same
day, revision 2g-a) (§7.2): Q135, industry as a pack or a department; Q136, which of the
nine named plugins become plugins; Q137, the name `engagement.v1`; Q138, the thresholds left
without a value; Q139 to Q148.

**Not emitted with this revision, and not changed:**

- No plugin, agent, skill, hook, contract or check was created. No requirement was validated as
  `requirement.v1` (W-62). No fact was written; `fact-0019` is still to be superseded in memory.
- The inventories of offerings and the acceptance criteria of each requirement were not read in
  full (Input ledger, R48, W-88).
- No hours and no dates. No `gh` write; the roadmap sync was run as a dry run only.

**The roadmap sync, as a dry run on this revision** (`node scripts/github-roadmap-sync.mjs
ROADMAP.md`, exit 0, no drift, no foreign issue): `ISSUES: 95 unchanged, 34 update, 26 create`;
one GitHub milestone and one label to create; **`WRITES: 62 (ceiling 25)`**. That is **above the
workflow's ceiling of 60 writes per run**, by two. The 34 updates are those of revision 2f, which
GitHub does not hold yet; the 26 creations are M109 to M134. The ceiling was not changed: how the
plan is applied is Q148.

**Checks on the commit that carries this entry:** `node scripts/validate-assets.mjs` exit 0;
`node --test 'plugins/*/test/*.test.mjs'` 2657 of 2657; in `site/`, `npm run gen` and
`npm run gen:check` clean, `npm run build` exit 0, `npm run check:links` none broken.

**Base.** Written on `integ/consulting`. Not pushed.

### Revision 2g-a, 2026-12-08: three answers to revision 2g

**Trigger.** Maintainer decisions on 2026-12-08, relayed by the coordinator after revision 2g was
committed. **Release `0.3.0` (merged as `0.2.11`, renumbered by revision 2h) publishes revisions 2g and 2g-a.**

**No milestone was added, renumbered or deleted, no box was added or removed, and no tick state
changed.** One box of M97 was reworded (the ADR is accepted, and the box now waits for the file to
be merged), and one was annotated with the ADR's second answer.

| # | Decision | Closes | Supersedes |
|---|---|---|---|
| D43 | Industries are packs, plus two departments (`foundry-industry`, `foundry-robotics`) | Q135 | D40, for the industries line only |
| D44 | Eight new plugins are approved: `foundry-assurance`, `foundry-risk`, `foundry-deals`, `foundry-service`, `foundry-platforms`, `foundry-industry`, `foundry-robotics`, `foundry-sustainability`; `foundry-embedded` is not created now | Q136 | revision 2g's "named by an analysis, not decided" |
| D45 | ADR-0005 (security levels) is accepted with its author's twelve answers; M97 no longer waits on it | Q39, Q43, and Q44 again | D34's answer to Q44, as far as the ADR decides the floors |

**Changed:** §3 (eight rows in the table of new plugins; the planned count from 25 to 33; the
directory paragraph), §2.7 (D40 narrowed for industries), the host line of M117, M118, M121,
M124, M125, M126, M132, M133 and M134, M97 (the ADR is accepted; the level names are decided),
M95 (a note on how ADR-0005 meets the configuration layers), R47, W-22, W-87, the §9 row for
`foundry-embedded`, and the question tables (a "Closed by revision 2g-a" table).

**Not written here:** the content of ADR-0005. Its file was on the branch `work/adr-0005`, with
the status its author gave it, when this entry was written; this file records the maintainer's
acceptance and points at the record.

**Still open:** the questions of §7.2 that no table of closed questions lists.

### Revision 2h, 2026-12-08: numbering rolls over after patch 10, and versions stop marking phases

**Trigger.** A maintainer decision on 2026-12-08, after the release merged as `0.2.11` was found not
yet tagged. **The numbering is `0.2.9`, `0.2.10`, then `0.3.0`**, so that release is `0.3.0` and there
will be no `0.2.11`.

| # | Decision | Closes | Supersedes |
|---|---|---|---|
| D46 | The minor rolls over after patch 10; a version number no longer marks a phase; ranges are rewritten at every minor | none | the versioning rule of 2026-11-29 (§2.4), and the "Phases end in a minor release" rule of §1 |

**Changed:** line 3 (current version `0.3.0`); §1 and §2.4 (the new rule); the status table, §5.1 and
every phase heading and gate (named, not numbered); the dependency graph; §5.12 (GitHub milestone titles
become "Phase N — name", each as a retitle of the existing `0.N.0 — name` milestone, so the next sync
renames them instead of creating duplicates); §7.2 (D46). **Not changed:** no milestone was added or
removed, no box was added or removed, no tick state changed. This revision and the passages that quote
earlier revisions (revision 1's mapping, the revision 2d text) are history and keep the numbers they used.

**Targets renumbered, in the order they had.** The remaining Phase 1 milestones take `0.3.1` onward;
Phase 2 to Phase 6 follow in document order. Track V (M83–M91) prints an ordinal, because its patches are
interleaved with the main line (§5.13). The printed numbers state an order, not a date.

| Milestone | Printed before | Printed now |
|---|---|---|
| M10 | `0.2.11` | `0.3.1` |
| M11 | `0.2.12` | `0.3.2` |
| M12 | `0.2.13` | `0.3.3` |
| M13 | `0.2.14` | `0.3.4` |
| M14 | `0.2.15` | `0.3.5` |
| M15 | `0.2.16` | `0.3.6` |
| M16 | `0.2.17` | `0.3.7` |
| M17 | `0.2.18` | `0.3.8` |
| M68 | `0.2.19` | `0.3.9` |
| M69 | `0.2.20` | `0.3.10` |
| M70 | `0.2.21` | `0.4.0` |
| M73 | `0.2.22` | `0.4.1` |
| M66 | `0.3.1` | `0.4.2` |
| M18 | `0.3.2` | `0.4.3` |
| M19 | `0.3.3` | `0.4.4` |
| M20 | `0.3.4` | `0.4.5` |
| M21 | `0.3.5` | `0.4.6` |
| M22 | `0.3.6` | `0.4.7` |
| M23 | `0.3.7` | `0.4.8` |
| M24 | `0.3.8` | `0.4.9` |
| M25 | `0.3.9` | `0.4.10` |
| M26 | `0.3.10` | `0.5.0` |
| M27 | `0.3.11` | `0.5.1` |
| M28 | `0.3.12` | `0.5.2` |
| M29 | `0.3.13` | `0.5.3` |
| M30 | `0.3.14` | `0.5.4` |
| M31 | `0.3.15` | `0.5.5` |
| M32 | `0.3.16` | `0.5.6` |
| M33 | `0.3.17` | `0.5.7` |
| M34 | `0.4.1` | `0.5.8` |
| M35 | `0.4.2` | `0.5.9` |
| M36 | `0.4.3` | `0.5.10` |
| M37 | `0.4.4` | `0.6.0` |
| M38 | `0.4.5` | `0.6.1` |
| M39 | `0.4.6` | `0.6.2` |
| M40 | `0.4.7` | `0.6.3` |
| M41 | `0.4.8` | `0.6.4` |
| M42 | `0.4.9` | `0.6.5` |
| M43 | `0.4.10` | `0.6.6` |
| M44 | `0.5.1` | `0.6.7` |
| M45 | `0.5.2` | `0.6.8` |
| M46 | `0.5.3` | `0.6.9` |
| M47 | `0.5.4` | `0.6.10` |
| M48 | `0.5.5` | `0.7.0` |
| M49 | `0.5.6` | `0.7.1` |
| M50 | `0.5.7` | `0.7.2` |
| M51 | `0.5.8` | `0.7.3` |
| M52 | `0.5.9` | `0.7.4` |
| M53 | `0.5.10` | `0.7.5` |
| M54 | `0.5.11` | `0.7.6` |
| M55 | `0.6.1` | `0.7.7` |
| M56 | `0.6.2` | `0.7.8` |
| M57 | `0.6.3` | `0.7.9` |
| M58 | `0.6.4` | `0.7.10` |
| M59 | `0.6.5` | `0.8.0` |
| M60 | `0.6.6` | `0.8.1` |
| M61 | `0.6.7` | `0.8.2` |
| M62 | `0.6.8` | `0.8.3` |
| M71 | `0.6.9` | `0.8.4` |
| M72 | `0.6.10` | `0.8.5` |
| M74 | `0.6.12` | `0.8.6` |
| M75 | `0.6.13` | `0.8.7` |
| M76 | `0.6.14` | `0.8.8` |
| M77 | `0.6.15` | `0.8.9` |
| M78 | `0.6.16` | `0.8.10` |
| M79 | `0.6.17` | `0.9.0` |
| M80 | `0.6.18` | `0.9.1` |
| M81 | `0.6.19` | `0.9.2` |
| M63 | `0.7.1` | `0.9.3` |
| M64 | `0.7.2` | `0.9.4` |
| M65 | `0.7.3` | `0.9.5` |

**Left to the maintainer.** The Track V ordinals (above) can be overridden. The GitHub milestones are
renamed by the next sync run with `--apply`, which this revision did not run.

### Revision 2i, 2026-12-08: the open questions, answered

**What caused it.** On 2026-12-08 the maintainer answered the open questions of §7.2 one by one,
in an interactive session, after eight answers given earlier the same day that this file did not
yet hold. No re-planning trigger of §8 fired. This entry is also the §11 entry that T17 asks for
before the parity register grows.

**Counts, taken by the scripts that wrote the tables.**

| What | Count |
|---|---|
| Decisions added | **53** (D47 to D99): 8 from the earlier answers (D47 to D54), 45 from the session |
| Questions closed in full | **83**: 45 by a decision, 38 answered exactly as this file proposed (no decision row) |
| Questions closed in part | **2** (Q35: the threshold value stays open; Q147: the rest is answered when each milestone starts) |
| Questions left open, unchanged | **31**: the 30 that were not asked, and Q132, which was in neither list |
| Questions added | **6**: Q149 to Q151 (three names) and Q152 to Q154 (three points the answers did not settle) |
| Open rows in §7.2 now | **39** |
| Milestones added | **2** (M135, M136, in a new §5.16), both `target: unassigned` |
| Boxes | **24** added to 18 milestones that have not started or stay under T2, each marked "Added by revision 2i"; **10** in §5.16; **2** removed (M112, M132); §5 goes from 730 to 762, with 81 ticked as before |
| Plugins | **3** added to the plan (`foundry-workflow`, and two with no name yet): 33 becomes 36 |
| Risks and triggers | R49 to R52; T25 and T26 |

**How the text was changed.** Each sentence that stated a default, a host, a gate or a start that
an answer changed was rewritten, and says which decision changed it. Each box that tested what an
answer removed was rewritten and says "Changed by revision 2i". About 130 other references to a
question that is now closed were annotated in place ("closed by D…" or "answered as proposed"),
and the sentence around them was left as it was written. **The planner's additions, which the
maintainer has not seen:** M135 and M136 as the homes of D84 and D81, and the questions Q152 to
Q154.

**What changed, by subject.**

- **Disciplines.** The owned discipline skills move to a new plugin, `foundry-workflow` (D60), and
  `tdd`, `design` and `debug` stay at `warn` permanently (D63). At `solo` a small change may skip
  the plan and both approvals (D64). The TDD replay corpus is 100 sessions (D65). The five
  supporting files and the sister plugins of superpowers are in scope (D59): M93, M94, M102.
- **No professional-review gate.** A jurisdiction pack or a regulated department becomes stable
  without a professional's review (D55). The box in M112, the box in M132 and the Owner line of
  M115 to M134 say so. The "not professional advice" notice, the claims gate and `fact-0006` stay.
- **The project graph.** `foundry-graph` is the name (D91); it gets a parser-library exception
  through an `AUTHORING.md` change and an ADR, and the kernel stays zero-dependency (D87); the
  artefact is tracked by default (D89); the kernel CLI dispatches to it and it keeps its own entry
  point (D88); the live overlay of agents is accepted (D90); M109 starts with M107 and M108 (D92).
  No hosted service: §9 stands.
- **What the analyses declined** enters as requirements (D84), in M135. **Unattended runs** enter
  as a requirement (D81), in M136, with a pre-authorisation per run.
- **Memory.** Recall over raw transcripts (D74); a rule after 3 identical corrections (D72); no
  automatic recap injection (D71); no fact retired on usage (D73); `fact-0004` deleted (D62).
- **No usage measurement** of agents or skills (D52): removed from §2.7, M103, M110 and the last
  box of every department.
- **Rules and configuration.** Repository rules apply on first open, messages unfiltered (D77,
  R49); rule packs at user scope (D78); Conventional Commits on by default (D75); a managed layer
  now (D76); a tracked local file is ignored and `doctor` fails (D47); hook deadline and payload
  cap freely configurable (D66).
- **Measurement.** The eval pilot and the full run on the most capable model (D61); every plugin
  enabled in V12, M83, M84 and M88 (D58); V12's ceiling 5,000 tokens, configurable (D57); no
  hook-latency gate in CI (D67).
- **Defaults.** Overlap policy `refuse` (D68); checkpoint required under context pressure (D69);
  no default loop limit (D70).
- **Trust.** Hash chain and external-key signing of the ledger for 1.0 (D79); keyless release
  attestation through GitHub (D50); `foundry scan` and `doctor --security` (D80); one security
  response commitment (D49); an agent always stops for outward, paid, irreversible and regulated
  actions (D51).
- **Catalogue.** All seven connectors (D56); review packs for all languages (D83); statusline and
  notifications in the kernel and in the office (D82); a "planning" work class (D48).
- **Departments.** The build order (D53); data engineering and tax as plugins of their own (D86,
  D99); role agents added to stable plugins enter as stable (D95); "engagement" names the firm's
  work record (D94); planned departments shown as planned (D93); the industry list open (D98);
  synthetic respondents allowed and labelled (D97); HIPAA research started (D85).
- **Unchanged by decision.** M105 stays in the roadmap and does not start (D54). The roadmap-sync
  ceiling becomes 300 (D96), in the workflow's own commit.

**The start-now table.** M109 goes from `open` to `now` (D92). M105 goes from
`after-track-v-gate` to `later` (D54). M135 and M136 enter as `open` (Q152). Counts: `now` 128,
`later` 5, `after-m107-measurement` 1, `open` 2.

**Contradictions, each stated with the side that now holds.** None is resolved by deleting the
older text; the "Superseded, not deleted" table of §7.2 has a row for each.

1. **D51 against D55.** D51 keeps every regulated output "awaiting a professional"; D55 removes
   the professional review before a pack or a department becomes stable. Both hold: the stop is
   per output, the removed gate was per promotion.
2. **D63 against the proof sentence of D22 and D30.** Disciplines at `warn` are advice, not rules
   applied. The sentence holds for the gates that block, and for nothing else.
3. **D72 against §9** ("never automatically, only through `memory-curator`"). D72 holds for a
   correction repeated 3 times; §9 holds for everything else, and no prompt is read.
4. **D74, D81, D84 and D86 against four rows of §9.** The decisions hold; each row says so and is
   kept.
5. **D87 against `fact-0002`.** The fact is restated: the kernel is zero-dependency, and
   `foundry-graph` is the one named exception.
6. **D62 against "a fact is never deleted by hand".** The rule holds; `fact-0004` is one named
   exception.
7. **D76 and D47 against ADR-0006.** The decisions hold; the ADR is not edited and needs a
   successor.
8. **D57 and D58 against the frozen V12 threshold** (§5.13.1 freezes thresholds before any data).
   The change is made before V12 has a published datum and is the revision entry T15 asks for;
   the kill figure is Q154.
9. **D61 against D27 and D35** (the pilot's model). D61 holds for the model; the rest of both
   stands.
10. **D95 against §2.5.** No conflict of rule, a cost: a role agent that enters as stable cannot
    be removed in a patch.
11. **D52 against the mitigation D40 kept from `fact-0019`.** The usage signal is gone; the stated
    reason per role agent stays.
12. **D94 against M110's "mandate".** "Engagement" holds as the name of the record. The names in
    M110 to M134 still print "mandate" until M34's contract has its new name (Q151).
13. **The maintainer's own two answers** to Q11 (first "every control", then "none") and to Q124
    (first "yes", then "no hosted service"). The later answer holds in both, and the closed table
    says so.

**What this revision did not do, and who does it.**

- It edits no other file. `AUTHORING.md` (the planning row, the graph exception), the ADRs (a
  successor to ADR-0006; the parser-library ADR), `SECURITY.md` and the site security pages, and
  the sync workflow's ceiling are changed by their milestones or their own commits.
- It writes no memory fact. `fact-0002` restated, `fact-0004` deleted, a `risk` fact for R49 and
  the `decision` facts of this revision go through the memory tooling.
- It does not edit the registers under `docs/requirements/`: the home of the five requirements
  that leave §9, the ids of the declined rows (M135) and the "not adopted" marks (REQ-CONS-FIN-013;
  the CI gate of REQ-BENCH-P-003) are written by their milestones.
- It does not rename "mandate" to "engagement" in M110 to M134: that waits for Q151.
- It does not set the names of two plugins (Q149, Q150).
- Q138 was not asked and is left as it was; its usage-window part has no object since D52.

**Version targets.** They follow ADR-0007: after patch `.10` the minor rolls over. No existing
target is renumbered. M135 and M136 are `target: unassigned`. This file states no date for either.

### Revision 2j, 2026-12-17: adopting an existing repository

**What caused it.** Three statements by the maintainer on 2026-12-17: existing documentation in
another format must be formatted too, and the plugin must read the whole context of the repository;
that context includes the code, the environment files and, where useful, the git history; the public
documentation is kept up to date. They are D100, D101 and D102. No re-planning trigger of §8 fired.

**Counts, taken by command.**

| What | Count |
|---|---|
| Decisions added | **3** (D100 to D102) |
| Questions added | **9** (Q155 to Q163); none closed |
| Milestones added | **2** (M137, M138, in a new §5.17), both `target: unassigned` |
| Requirements added | **25** (`REQ-ADOPT-001` to `-025`): 17 in M137, 8 in M138; 9 `must`, 14 `should`, 2 `could`. Each validates against `requirement.v1`; none has a test yet |
| Boxes | **26**: 17 on M137, 9 on M138; §5 goes from 762 to 788, with 87 ticked as before |
| Risks, triggers, weaknesses | R53 and R54; T27 and T28; W-89 and W-90 |
| Plugins | none added: the work extends `foundry-core` and `foundry-research` |

**What the maintainer has not seen.** These are the planner's or the coordinator's, and each is a
question:

- that "another format" covers markup and structure (Q156);
- the target rule, under which a project's own format wins over Foundry's (Q157). Read strictly, the
  maintainer's sentence can mean the opposite: every document in another format becomes Foundry's;
- that "read the whole context" is met by a program that scans every file and a model that reads a
  bounded part (Q158);
- the rule that environment values never reach a model, an output or a file, and the redaction of
  git history (Q159);
- the split into two milestones, with the code and the environment in the first and the git history
  in the second, and when they start (Q155);
- that "kept up to date" (D102) means in the same release that ships the capability.

**The start-now table.** M137 and M138 enter as `open` (Q155). Counts: `now` 128, `later` 5,
`after-m107-measurement` 1, `open` 4.

**What this revision did not do, and who does it.** It edits no plugin asset. It writes no memory
fact: D100 to D102 go through the memory tooling. It does not extend M94, M98, M104 or M107, whose
owners read the table of §5.17. The requirements are not in the parity register, because no analysis
raised them; T17's count is unchanged.

**Corrected on the way.** "How to read this roadmap" still gave the milestone ids as M01 to M134; it
now says M138.

**Version targets.** Unchanged. This file states no date for M137 or M138.

### Revision 2k, 2026-12-17: adapting to a platform update

**What caused it.** Claude Code moved from 2.1.332, the version Foundry had been verified against, to
2.1.352, and the maintainer asked that operations any project needs be built into the plugin (D103).

**Counts, taken by command.**

| What | Count |
|---|---|
| Decisions added | **1** (D103) |
| Questions added | **5** (Q164 to Q168); none closed |
| Milestones added | **1** (M139, in a new §5.18), `target: unassigned` |
| Boxes | **10**, all on M139; §5 goes from 762 to 772, with 87 ticked as before |
| Risks, triggers, weaknesses | R55; T29; W-91 and W-92 |
| Plugins | none added |

**What the maintainer has not seen.** These are the planner's, and each is a question: the five steps and the
five classes, and that the capability covers any platform (Q165); when it starts (Q164); how often Foundry
checks itself (Q166); the order of the proposals (Q167); whether `bin/foundry.mjs` moves (Q168).

**The start-now table.** M139 enters as `open`. Counts: `now` 128, `later` 5, `open` 3,
`after-m107-measurement` 1.

**What changed with it, outside this file.** The same branch moves the checked version to 2.1.352: the CI pin,
`runtime-support.json`, `models.json`, `AUTHORING.md`, the validator and the site. `CHANGELOG.md` lists it.
No gate changed: W-91 is recorded, not fixed here.

**Version targets.** Unchanged. This file states no date for M139.

### Revision 2l, 2026-12-17: the second comparison with other projects

**What caused it.** The maintainer asked whether the roadmap had taken in everything from the
comparison with the other plugins, and for a new search. No re-planning trigger of §8 fired. This is
the §11 entry T17 asks for before the parity register grows.

| What | Count |
|---|---|
| Decisions added | none: the rule it needed is D103, of revision 2k |
| Questions added | **8** (Q170 to Q177); none closed |
| Milestones added | **1** (M140, §5.19), `target: unassigned` |
| Requirements added | **14** (`REQ-CMP-001` to `-014`): 5 P0, 9 P1. The parity register goes from 324 to 338 rows and from 67 to 74 clusters |
| Boxes | **16**: 11 on seven milestones with no ticked box and, by a search of all branches on 2026-12-17, no commit that builds them (for M97, ADR-0005 is written; its code is not), 5 on M140; §5 goes from 798 to 814, with 87 ticked as before |
| Register homes corrected | **5** that revision 2i had moved out of §9: REQ-SP-030 and REQ-ECCP-011 (M102), REQ-K410B-029 and REQ-ECCX-020 (M136), REQ-K410E-024 (M115) |

**What the maintainer has not seen.** M140 as the home of four requirements, the priorities, the
milestone of each requirement, and every answer marked as the planner's view in Q170 to Q177.

**Ids left for other branches.** Revision 2j uses M137, M138, D100 to D102, Q155 to Q163 and §5.17.
M139, revision 2k and §5.18 are kept for `work/claude-code-352`, whose roadmap text did not exist when
this was written. Whoever merges second adds up the box totals again.

**What this revision did not do.** It edits no plugin asset, so it fixes none of the defects the
comparison found: the two missing prohibitions in `eu.json`, the counting faults on `wave1/m94` and
the settings file that switches hooks off, which Claude Code itself guards in some modes. They need an issue each (D37). It writes no memory fact.

**Version targets.** Unchanged. This file states no date for M140.

### Revision 2n, 2026-12-17: visual design and engineering craft

**What caused it.** Two statements of the maintainer on 2026-12-17, relayed by the coordinator. They are
D120 and D121. No re-planning trigger of §8 fired.

**Counts, taken by command.**

| What | Count |
|---|---|
| Decisions added | **2** (D120, D121) |
| Questions added | **6** (Q180 to Q185); none closed |
| Milestones added | **7** (M145 to M151, in a new §5.20), all `target: unassigned` |
| Requirements added | **81** (`REQ-CRAFT-001` to `-127`, with gaps between areas): 11 in M145, 9 in M146, 8 in M147, 8 in M148, 8 in M149, 9 in M150, 28 in M151 |
| Boxes | **49**; §5 goes from 762 to 811, with 87 ticked as before |
| Risks, triggers, weaknesses | R60 and R61; T35; W-95 and W-96 |
| Plugins | none added: the work extends `foundry-dev` (§5.20 says why) |

**What the maintainer has not seen.** These are the planner's, and each is a question: the order (Q180);
the separation limit (Q181); that logos get colour variants and are not drawn (Q182); that the reuse
check advises (Q183); skills and no new agent (Q184); the styles after glassmorphism (Q185).

**Built, released in 0.3.4:** the first slice of M145, the glass recipe of M147, and the defects and
the wiring of M151. The state of each requirement is in its file.

**The start-now table.** M145 to M151 enter as `open` (Q180). Counts: `now` 128, `later` 5,
`after-m107-measurement` 1, `open` 9.

**What this revision did not do.** It writes no memory fact: D120 and D121 go through the memory tooling.
It changes no text of M94, M104, M107, M115 or M128, whose owners read the table of §5.20.

**Version targets.** Unchanged. This file states no date for M145 to M151.

### Revision 1, 2026-09-03

"Roadmap to 1.0.0": four phases (`0.2.0`, `0.3.0`, `0.4.0` and `1.0.0`) defined by evidence, not by
date.
