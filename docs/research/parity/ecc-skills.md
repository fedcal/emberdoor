# ECC skills catalogue (328 SKILL.md): parity requirements for Emberdoor (REQ-ECCS)

Status: requirements analysis. Everything here is **proposed, not decided**. Written 2026-12-08 on
branch `research/parity-ecc-skills`, part of the parity programme of 2026-12-08. That programme turns
superpowers, ECC and claude-skills into Emberdoor's own requirements. They become neither
dependencies nor copied text. It reverses fact-0004.

## 1 Header

| Field | Value |
|---|---|
| Source | ECC, "Everything Claude Code" (`affaan-m/ECC`). Local clone at `~/.claude/plugins/marketplaces/ecc` |
| Version | **2.2.3**, from `package.json` `version` and `.claude-plugin/plugin.json` `version` |
| Commit | **4adeee6732a12d1540f49a4d50a38ce8c97f9a53**, from `git log -1`, committed 2026-11-19 |
| Licence | MIT (`LICENSE`, "Copyright (c) 2026 Affaan Mustafa"). No source text is reproduced here. Behaviour is described in our own words, and only skill names are used as identifiers |
| Scope | `skills/*/SKILL.md`: 328 directories, each with exactly one `SKILL.md` (by command, see §3.1). Supporting files are counted where they decide whether something is enforced or only advised (§2) |
| Out of scope (cross-reference only) | ECC agents, commands and rules are covered on branch `research/parity-ecc` (`docs/research/parity/ecc-agents-commands-rules.md`, prefix REQ-ECCA). The ECC security surface and the AgentShield scanner are on branch `research/parity-ecc-security` (`docs/research/parity/ecc-security-scanner.md`, prefix REQ-ECCX). The ECC platform (memory, hook runtime, installer, instincts) is on branch `research/parity-ecc-platform` (`docs/research/parity/ecc-platform.md`, prefix REQ-ECCP). The superpowers analysis (TDD, debugging, planning) is on branch `research/parity-superpowers` (`docs/research/parity/superpowers.md`, prefix REQ-SP). Sibling prefixes and file names were checked with `git ls-tree` on 2026-12-08 |
| Emberdoor baseline | This worktree at `8faf139`, a branch of `phase1/integration`, plus `ROADMAP.integration.md` as copied to the parity scratch directory on 2026-12-08 |
| Analyst | `emberdoor-pmo:requirements-analyst` |
| Date | 2026-12-08 |
| REQ prefix | `REQ-ECCS-NNN` |

### 1.1 Counts (taken by command)

| Count | Value | How it was taken |
|---|---:|---|
| Skills in the inventory | 328 | `wc -l ecc-skills.tsv`, and the number of `skills/*/SKILL.md` found by a Node `readdirSync` |
| Domains | 17 | the ledger, §3.2 |
| Verdicts | see §3.2 totals row | generated from the ledger. The generator fails unless the four verdict totals sum to 328 |
| Requirements | see §4 | the `### REQ-ECCS-` headings in §4 |
| Skills with `scripts/` | 18 | Node scan of each skill directory |
| Skills with their own `hooks/` | 3 | the same scan (`ck`, `continuous-learning-v2`, `delivery-gate`) |
| Skills bundling sub-agents (`agents/`) | 7 | the same scan |
| Skills with their own `tests/` | 3 | the same scan |
| `SKILL.md` files over 500 lines | 42 | line count per file. Over 800 lines: 6 |
| Median `SKILL.md` length | 190 lines | `wc -l`. Minimum 34, maximum 950 |

### 1.2 Method

Each of the 328 skills was read at three depths:

1. **Every skill:** its frontmatter (name, description, metadata) and its heading outline (the
   `##` headings, plus its size and any bundled files), all from a stdlib scan.
2. **About 40 skills:** a body skim (the first 25–60 non-blank lines). These were the ones whose
   verdict depended on the details.
3. **14 skills read in depth**, because they feed requirements: `skill-comply`, `skill-stocktake`,
   `skill-scout`, `skill-host-compat`, `rules-distill`, `agent-sort`, `orch-pipeline`,
   `loop-design-check`, `module-regression`, `change-impact`, `test-collaboration`,
   `inherit-legacy-style`, `verification-loop` and `operator-approval-loop`.

ECC's own validators were also read: `scripts/ci/validate-skills.js`,
`validate-skill-host-compat.js`, `skill-references.js`, `evaluate-context-routing.js` and
`check-spec-freshness.js`. So were its install manifests, so that "enforced" and "advised" could be
told apart. No ECC code was executed.

Two defects were found in the shared inventory. Six rows carry the YAML folded-scalar marker `>-`
instead of a description: `benchmark-optimization-loop`, `change-impact`, `context-and-decisions`,
`module-governance`, `module-regression` and `prompt-caching-strategy`. Their real descriptions were
read from source. The shared TSV was left unchanged, and the defect is logged in §6 (W-12).

## 2 How the source works

### 2.1 Architecture: one flat directory, many installers

ECC's skills live in one flat directory, `skills/<name>/SKILL.md`. There are 328 of them, and 47 of
the directories hold more than the `SKILL.md`: 18 have `scripts/`, 17 `references/`, 7 bundled
`agents/`, 5 `templates/`, 3 `hooks/` and 3 `tests/`, with some overlap. There is no sub-grouping
on disk, so domain, maturity and provenance are not visible from the tree. The only grouping lives
in the installer manifests.

| Mechanism | What it does | What it governs |
|---|---|---|
| `.claude-plugin/plugin.json` `skills: ["./skills/"]` | the Claude Code plugin path | **all 328 skills**. A plugin install does not consult the install profiles |
| `manifests/install-profiles.json` | 7 profiles (`minimal`, `opencode`, `core`, `developer`, `security`, `research`, `full`) built from 49 modules in `install-modules.json` | only the manual installers (`install.sh`, `install.ps1`) and other harness ports |
| `manifests/context-profiles/lean@1.json` | a 3-skill "discovery kernel" (`configure-ecc`, `context-budget`, `ecc-guide`) loaded eagerly, with the rest "routed" under an 8,000-token blocking budget | self-described as **proposed**. It "does not activate or modify a harness" |
| `manifests/context-packs/skill-triggers@1.json` | trigger phrases per skill, for routing | covers **43 of 328** skills. Its own metadata says `hand-seeded`, `manual-curation-pending-regeneration` |
| `userConfig.hooks_enabled`, `userConfig.hook_profile` | turn hook automation on or off; `minimal` / `standard` / `strict` | hooks only. They do not decide which skills load |

Consequence: a Claude Code user who installs ECC as a plugin gets all 328 skill descriptions in the
skill listing. The profile system that would trim them applies only to the other install routes.
This is the root of most weaknesses in §6.

### 2.2 Activation and triggering

A skill is activated in one of three ways:

- **By the model matching the `description`.** This is the dominant path. Descriptions run from 98
  to 567 characters (median 292). None exceeds the 1,536-character listing truncation that
  `AUTHORING.md` §1.4 records.
- **By the user typing `/name`.** 13 skill names are also ECC command names (§6, W-05).
- **By another asset naming it.** The `orch-*` wrappers, the "Related Skills" sections, and agents
  that say "use the X skill".

Each skill teaches its own trigger in prose. 291 use a "When to Activate" or "When to Use"
heading, and 15 carry both headings. 256 of 328 never say when *not* to use the skill (by a
regex for "when not to use", "do not use", "do not trigger" and their variants). Many descriptions
share generic trigger phrases: "use when writing" appears in 33 descriptions, "use when building"
in 29, and "writing or reviewing" in 16. Those phrases carry no routing information; §6 has the
distribution.

ECC does have a routing-quality evaluator, `scripts/ci/evaluate-context-routing.js`. It checks a
prompt corpus of 52 direct and 25 paraphrased prompts, with thresholds of top-1 ≥ 0.80 and
top-3 ≥ 0.88. It is exposed as `npm run routing:check`, but no workflow under `.github/` invokes it
(grep). It is therefore not a CI gate, and 77 prompts cannot cover 328 skills.

### 2.3 Families and composition

Most skills stand alone. A few form families:

- **The `orch-*` family.** Five thin operation skills (`add-feature`, `change-feature`,
  `fix-defect`, `refine-code`, `build-mvp`) delegate to one engine, `orch-pipeline`. The engine
  runs a size classifier (trivial, small, standard or large, scored on files touched,
  new-dependency or contract changes, and design ambiguity). It then runs phases (intake,
  research and reuse, plan, scaffold, implement under TDD, review, commit) with **two human
  gates**: after the plan and before the commit. A security trigger or a public-contract change
  raises the tier to at least standard.
- **Governance documents.** `change-impact`, `module-regression`, `test-collaboration`,
  `contract-first`, `context-and-decisions` and `living-docs-governance` each own one artefact
  (impact analysis, `REGRESSION.md`, `TESTS.md`, contract, `CONTEXT.md`, and the
  constitution/map/status/history roles). They define boundaries between those artefacts, so
  that no fact lives in two places.
- **Per-stack quartets.** For Django, Laravel, Spring Boot and Quarkus: `*-patterns`,
  `*-security`, `*-tdd` and `*-verification`. Go, Kotlin, Rust, Perl, C++ and Python get
  `*-patterns` plus `*-testing`. These are template twins. Their description similarity is the
  highest in the catalogue (§6).
- **Catalogue self-management.** `skill-stocktake` (LLM-judged quality audit), `skill-comply`
  (behavioural compliance runs), `skill-scout` (search before you create), `rules-distill`
  (promote cross-skill principles to rules), `agent-sort` (DAILY vs LIBRARY per repo),
  `workspace-surface-audit`, `config-gc` and `config-health`.
- **Vertical packs.** Logistics, manufacturing and energy skills share one template ("Role and
  Context", "Decision Frameworks", "Escalation Protocols", "Performance Indicators"). So do the
  four healthcare skills, which come from a hospital contributor, the crypto and prediction-market
  skills, the creative-video stack (`taste*`, `video-editing`, `remotion`) and the scientific
  database adapters.

### 2.4 Enforced versus advisory

| Layer | Enforced? | Evidence |
|---|---|---|
| A skill's own text | **Advisory.** A `SKILL.md` is a prompt. Nothing checks that the model followed it | 303 of 328 skills ship no executable file: no `scripts/`, `hooks/`, `tests/` or `agents/` directory and no `.sh`, `.py` or `.js` file |
| Hooks bundled with a skill (`ck`, `continuous-learning-v2`, `delivery-gate`) | **Enforced while installed and wired.** Analysed by the platform branch | `hooks/` directories |
| `delivery-gate`, `gateguard`, `safety-guard`, `plankton-code-quality`, `config-health` | **Enforced only through ECC's hook runtime**, and only when `hooks_enabled` is true. The skill describes the gate; the runtime is elsewhere | `hooks/` and `scripts/hooks/` in the repository root |
| `scripts/ci/validate-skills.js` in CI | **Structural only.** A missing or empty `SKILL.md` fails. Frontmatter defects (missing name or description, block-scalar description, reserved words) only **warn** unless `--strict` or `CI_STRICT_SKILLS=1`. CI runs it without either flag (`.github/workflows/ci.yml`) | file header (cites issue #1663); `ci.yml` |
| `validate-skill-host-compat.js` | Fails on Claude-only substitutions in Codex/Cursor copies. Checklist items (When to Activate, Anti-Patterns, name matching the directory, 500/800-line caps) **warn** unless `--strict-checklist`, which CI does not pass | file header; `ci.yml` |
| `skill-references.js` | **Report only.** Exits 0 whatever it finds: "removal stays a maintainer decision" | file header |
| `check-spec-freshness.js` | **Enforced for OpenSpec files, not skills.** A spec anchored to target files is FRESH, STALE, ORPHANED, UNVERIFIED or UNKNOWN, decided from git history after its `Last verified` date. The idea is reusable for skills (REQ-ECCS-002) | file header |
| `evaluate-context-routing.js` | **Not wired into CI** | §2.2 |
| `skill-comply` | **On demand, costs model calls.** Generates a behavioural spec and scenarios at three prompt-strictness levels, runs `claude -p`, and classifies tool-call traces **with an LLM**, ordering them deterministically | `skill-comply/SKILL.md` |

In short, ECC's skill catalogue is almost entirely advisory. Its quality machinery exists, but it
warns rather than fails, or it is not wired in. The strongest ideas Emberdoor can take are
mechanisms ECC already prototyped and left unenforced:

- trigger and routing evaluation;
- anchored freshness;
- behavioural compliance measurement;
- per-repository selection.

### 2.5 Provenance

`metadata.origin` is present on 301 skills:

- 230 `ECC`;
- 52 `community`;
- 8 `ECC direct-port adaptation`;
- 4 from a named hospital contributor;
- 7 other single values.

27 skills have no origin at all. Three skills say they were "salvaged" from stale community pull
requests (`frontend-design-direction`, `make-interfaces-feel-better`, `skill-scout`). Provenance is not tied to a review state, so a reader cannot tell a maintained
skill from a one-off contribution (§6, W-08).

## 3 Inventory, clustering and verdicts

### 3.1 How the clustering was produced

The denominator is `ecc-skills.tsv` (328 rows, `wc -l`), one row per `skills/<name>/SKILL.md` in
ECC 2.2.3. Each skill was assigned exactly one domain and one verdict in a ledger file
(`name|domain|verdict|reference|reason`). This section and the appendix are **generated** from that
ledger by a Node stdlib script, which refuses to emit the document unless: the ledger joins the
inventory with zero missing, extra or duplicate names; every verdict is one of the four; every
EXISTS path exists in this worktree (`fs.existsSync`); every PLANNED milestone id appears in the
roadmap milestone index; and every GAP cites a REQ defined in §4.

Stack rows follow one rule. A stack-specific skill is **GAP → REQ-ECCS-018** when its stack is one
of the mission's eleven, or a stack the mission's web, backend and mobile surface implies (TypeScript
frameworks, Vue/Nuxt, Vite, Bun, Rust, C++, PHP/Laravel, Ruby/Rails, Django, MySQL, Redis,
ClickHouse, Prisma). It is **DECLINE** when it targets a domain the mission does not name: game
engines, native Windows desktop UI, Perl, F#, single small frameworks and single vendor libraries.
Q11 asks the maintainer to confirm that line.

Domains were assigned by the skill's primary user job (what the person invoking it is trying to
get done), not by keywords, so that a Django security skill lands in Security and a Django
pattern skill in idioms.

### 3.2 Clustering (counts by command)

| Domain | Name | Skills | EXISTS | PLANNED | GAP | DECLINE |
|---|---|---:|---:|---:|---:|---:|
| D01 | Language and framework idioms | 39 | 5 | 6 | 23 | 5 |
| D02 | Testing and TDD | 21 | 3 | 1 | 13 | 4 |
| D03 | Verification, gates and release readiness | 15 | 4 | 0 | 10 | 1 |
| D04 | Delivery orchestration and agent loops | 28 | 6 | 0 | 15 | 7 |
| D05 | Agent and LLM engineering | 16 | 9 | 0 | 1 | 6 |
| D06 | Memory, context, cost and learning machinery | 15 | 7 | 2 | 2 | 4 |
| D07 | Catalogue and harness self-management | 20 | 3 | 0 | 7 | 10 |
| D08 | Security | 14 | 5 | 3 | 4 | 2 |
| D09 | Architecture, requirements, conventions and docs | 20 | 8 | 0 | 10 | 2 |
| D10 | Data, databases and ML | 16 | 6 | 0 | 5 | 5 |
| D11 | Infrastructure, deployment and networks | 19 | 5 | 0 | 0 | 14 |
| D12 | Frontend, UI, accessibility and i18n | 16 | 3 | 2 | 5 | 6 |
| D13 | Content, marketing, social and growth | 18 | 4 | 6 | 5 | 3 |
| D14 | Media and video generation | 13 | 0 | 0 | 0 | 13 |
| D15 | Business operations and connectors | 21 | 6 | 1 | 3 | 11 |
| D16 | Industry verticals | 27 | 0 | 0 | 0 | 27 |
| D17 | Research and search | 10 | 0 | 0 | 8 | 2 |
| | **Total** | **328** | **74** | **21** | **111** | **122** |

Recounted from the rendered Appendix A: 328 rows; EXISTS 74, PLANNED 21, GAP 111, DECLINE 122.

### 3.3 Domain membership

- **D01 Language and framework idioms** (39): `android-clean-architecture`, `angular-developer`, `backend-patterns`, `bun-runtime`, `compose-multiplatform-patterns`, `cpp-coding-standards`, `dart-flutter-patterns`, `django-celery`, `django-patterns`, `dotnet-patterns`, `fastapi-patterns`, `flutter-dart-code-review`, `frontend-patterns`, `godot-patterns`, `golang-patterns`, `java-coding-standards`, `kotlin-coroutines-flows`, `kotlin-ktor-patterns`, `kotlin-patterns`, `laravel-patterns`, `laravel-plugin-discovery`, `nestjs-patterns`, `nextjs-turbopack`, `nuxt4-patterns`, `perl-patterns`, `python-patterns`, `quarkus-patterns`, `rails-patterns`, `react-native-patterns`, `react-patterns`, `rust-patterns`, `springboot-patterns`, `swift-actor-persistence`, `swift-concurrency-6-2`, `swiftui-patterns`, `tinystruct-patterns`, `typescript-patterns`, `vite-patterns`, `vue-patterns`
- **D02 Testing and TDD** (21): `ai-regression-testing`, `click-path-audit`, `cpp-testing`, `csharp-testing`, `django-tdd`, `e2e-testing`, `fsharp-testing`, `godot-testing`, `golang-testing`, `kotlin-testing`, `laravel-tdd`, `perl-testing`, `python-testing`, `quarkus-tdd`, `react-testing`, `rust-testing`, `springboot-tdd`, `swift-protocol-di-testing`, `tdd-workflow`, `test-collaboration`, `windows-desktop-e2e`
- **D03 Verification, gates and release readiness** (15): `benchmark`, `browser-qa`, `canary-watch`, `codehealth-mcp`, `delivery-gate`, `django-verification`, `gateguard`, `laravel-verification`, `plankton-code-quality`, `production-audit`, `quarkus-verification`, `safety-guard`, `springboot-verification`, `terminal-ops`, `verification-loop`
- **D04 Delivery orchestration and agent loops** (28): `agentic-os`, `autonomous-agent-harness`, `autonomous-loops`, `benchmark-optimization-loop`, `blueprint`, `continuous-agent-loop`, `council`, `council-multi-model`, `dev-team`, `devfleet`, `dmux-workflows`, `dynamic-workflow-mode`, `gan-style-harness`, `loop-design-check`, `orch-add-feature`, `orch-build-mvp`, `orch-change-feature`, `orch-fix-defect`, `orch-pipeline`, `orch-refine-code`, `parallel-execution-optimizer`, `plan-canvas`, `plan-orchestrate`, `ralphinho-rfc-pipeline`, `recursive-decision-ledger`, `santa-method`, `team-agent-orchestration`, `team-builder`
- **D05 Agent and LLM engineering** (16): `agent-architecture-audit`, `agent-eval`, `agent-harness-construction`, `agent-introspection-debugging`, `agent-self-evaluation`, `agentic-engineering`, `ai-first-engineering`, `cost-aware-llm-pipeline`, `enterprise-agent-ops`, `eval-harness`, `foundation-models-on-device`, `iterative-retrieval`, `mcp-server-patterns`, `prompt-caching-strategy`, `prompt-optimizer`, `regex-vs-llm-structured-text`
- **D06 Memory, context, cost and learning machinery** (15): `ck`, `config-gc`, `config-health`, `context-budget`, `continuous-learning`, `continuous-learning-v2`, `cost-tracking`, `growth-log`, `hookify-rules`, `knowledge-ops`, `rules-distill`, `strategic-compact`, `token-budget-advisor`, `token-card`, `unified-memory`
- **D07 Catalogue and harness self-management** (20): `agent-runtime-gateway-smoke-test`, `agent-sort`, `automation-audit-ops`, `configure-ecc`, `deepseek-harness-setup`, `ecc-contribution-review`, `ecc-guide`, `ecc-recipes`, `ecc-tools-cost-audit`, `hermes-imports`, `nanoclaw-repl`, `nasiko-control-plane`, `openclaw-persona-forge`, `repo-scan`, `skill-comply`, `skill-host-compat`, `skill-scout`, `skill-stocktake`, `terminal-opener`, `workspace-surface-audit`
- **D08 Security** (14): `agent-security-hardening`, `django-security`, `laravel-security`, `leanrea`, `mcp-dependency-review`, `osint-investigation`, `perl-security`, `quarkus-security`, `rails-security`, `security-bounty-hunter`, `security-review`, `security-scan`, `springboot-security`, `web-perimeter-owasp-2025-audit`
- **D09 Architecture, requirements, conventions and docs** (20): `api-connector-builder`, `api-design`, `architecture-decision-records`, `brownfield-retrospective`, `change-impact`, `code-tour`, `codebase-onboarding`, `coding-standards`, `context-and-decisions`, `contract-first`, `docs-governance`, `error-handling`, `hexagonal-architecture`, `inherit-legacy-style`, `intent-driven-development`, `living-docs-governance`, `module-governance`, `module-regression`, `product-capability`, `search-first`
- **D10 Data, databases and ML** (16): `clickhouse-io`, `content-hash-cache-pattern`, `data-throughput-accelerator`, `database-migrations`, `jpa-patterns`, `kotlin-exposed-patterns`, `latency-critical-systems`, `ml-adoption-playbook`, `mle-workflow`, `mybatis-patterns`, `mysql-patterns`, `postgres-patterns`, `prisma-patterns`, `pytorch-patterns`, `recsys-pipeline-architect`, `redis-patterns`
- **D11 Infrastructure, deployment and networks** (19): `cisco-ios-patterns`, `dashboard-builder`, `deployment-patterns`, `docker-patterns`, `flox-environments`, `generating-python-installer`, `homelab-network-readiness`, `homelab-network-setup`, `homelab-pihole-dns`, `homelab-vlan-segmentation`, `homelab-wireguard-vpn`, `kubernetes-patterns`, `netmiko-ssh-automation`, `network-bgp-diagnostics`, `network-config-validation`, `network-interface-health`, `platform-factory`, `terraform-patterns`, `uncloud`
- **D12 Frontend, UI, accessibility and i18n** (16): `accessibility`, `bengali-nlp`, `design-system`, `frontend-a11y`, `frontend-design-direction`, `i18n-sync`, `liquid-glass-design`, `make-interfaces-feel-better`, `motion-advanced`, `motion-foundations`, `motion-patterns`, `react-performance`, `seo`, `ui-canvas`, `ui-to-vue`, `yoruba-localization-testing`
- **D13 Content, marketing, social and growth** (18): `article-writing`, `benchmark-methodology`, `brand-discovery`, `brand-voice`, `competitive-platform-analysis`, `competitive-report-structure`, `connections-optimizer`, `content-engine`, `crosspost`, `investor-materials`, `investor-outreach`, `lead-intelligence`, `marketing-campaign`, `product-lens`, `short-video-distribution`, `social-graph-ranker`, `social-publisher`, `x-api`
- **D14 Media and video generation** (13): `blender-motion-state-inspection`, `fal-ai-media`, `frontend-slides`, `ios-icon-gen`, `manim-video`, `remotion-video-creation`, `taste`, `taste-application`, `taste-distillation`, `tasteforge-video`, `ui-demo`, `video-editing`, `videodb`
- **D15 Business operations and connectors** (21): `conventional-commit-review`, `counterparty-channel-discipline`, `customer-billing-ops`, `email-ops`, `esign-field-placement`, `finance-billing-ops`, `git-workflow`, `github-ops`, `google-workspace-ops`, `issue-review`, `jira-integration`, `mailtrap-email-integration`, `master-agreement-generator`, `messages-ops`, `nutrient-document-processing`, `opensource-pipeline`, `operator-approval-loop`, `project-flow-ops`, `story-lifecycle`, `unified-notifications-ops`, `visa-doc-translate`
- **D16 Industry verticals** (27): `agent-payment-x402`, `carrier-relationship-management`, `customs-trade-compliance`, `data-scraper-agent`, `defi-amm-security`, `energy-procurement`, `evm-token-decimals`, `healthcare-cdss-patterns`, `healthcare-emr-patterns`, `healthcare-eval-harness`, `healthcare-phi-compliance`, `hipaa-compliance`, `inventory-demand-planning`, `ito-baskets`, `ito-compute`, `ito-inference`, `ito-training`, `llm-trading-agent-security`, `logistics-exception-management`, `nodejs-keccak256`, `prediction-market-oracle-research`, `prediction-market-risk-review`, `production-scheduling`, `quality-nonconformance`, `returns-reverse-logistics`, `roundhouse-x402`, `scientific-pkg-gget`
- **D17 Research and search** (10): `deep-research`, `documentation-lookup`, `exa-search`, `market-research`, `research-ops`, `scientific-db-openalex-database`, `scientific-db-pubmed-database`, `scientific-db-uspto-database`, `scientific-thinking-literature-review`, `scientific-thinking-scholar-evaluation`

### 3.4 GAP rows per requirement

| REQ | Skills mapped to it |
|---|---:|
| REQ-ECCS-004 | 4 |
| REQ-ECCS-005 | 1 |
| REQ-ECCS-006 | 1 |
| REQ-ECCS-008 | 3 |
| REQ-ECCS-010 | 8 |
| REQ-ECCS-011 | 6 |
| REQ-ECCS-012 | 3 |
| REQ-ECCS-014 | 8 |
| REQ-ECCS-015 | 7 |
| REQ-ECCS-016 | 2 |
| REQ-ECCS-017 | 4 |
| REQ-ECCS-018 | 40 |
| REQ-ECCS-019 | 2 |
| REQ-ECCS-020 | 8 |
| REQ-ECCS-021 | 3 |
| REQ-ECCS-022 | 2 |
| REQ-ECCS-023 | 3 |
| REQ-ECCS-024 | 1 |
| REQ-ECCS-026 | 2 |
| REQ-ECCS-029 | 3 |


## 4 Requirements

These requirements are grouped by domain gap, not one per skill; Appendix A carries the per-skill
verdicts. Numbering skips 009, 013, 027 and 028. Those ids were reserved during the analysis and then
merged into other requirements, and an id is never reused.

The priorities are kept scarce on purpose:

- **P0** means the requirement fits Phase 1 or Track V and strengthens the headline mechanism ("rules
  applied, not suggested", D22).
- **P1** is a should.
- **P2** is a could.

Thresholds that no stakeholder has stated are **configuration with a placeholder**, never a number
presented as decided. The defaults to decide are listed in §7.

Every requirement that is not P0 is "proposed, not decided" for ordering. D24 makes Track V gate
Phases 2 to 5.

### 4.A Catalogue quality gates (from the weaknesses in §6)

#### REQ-ECCS-001 · Trigger-collision detection across the installed catalogue

- **Derives from:**
  - `skill-triggers@1` (43 of 328 seeded);
  - `evaluate-context-routing.js` (77 prompts, not in CI);
  - `prompt-optimizer`;
  - the collisions measured in §6 (W-01, W-04, W-05).
- **User problem.** When two installed skills claim the same request, the user cannot predict which
  one runs. Emberdoor beside ECC or claude-skills makes this the normal case.
- **Requirement.** Emberdoor ships a deterministic routing check over every installed skill and agent
  description: its own, other plugins' and user-level ones. It improves on the source in four ways:
  1. **Enforced.** For Emberdoor's own assets, `validate-assets` fails on a collision. For the rest,
     `doctor` reports it, extending M07 coexistence.
  2. **Measured.** It reports collisions per asset pair against a committed routing corpus. Every
     Emberdoor skill contributes at least one positive prompt and one near-miss prompt that must
     *not* route to it.
  3. **Detected two ways.** One is name equality across namespaces: built-ins, plugin skills,
     commands and agents. The other is the share of trigger phrases each pair has in common. It
     never relies on raw description similarity alone, because §6 shows lexical similarity misses
     semantic overlap.
  4. **Generic triggers rejected.** A description whose only "when" clause is a phrase found in N or
     more other descriptions ("use when writing", "writing or reviewing") fails.
- **Configuration.**
  - `catalogue.collision.minSharedTriggers` (placeholder; §7 Q1);
  - `catalogue.collision.genericPhraseDocFreq` (placeholder);
  - `catalogue.collision.scope`: `emberdoor` or `installed`;
  - per-pair suppressions in `.emberdoor/overrides.json`, each with an expiry and a reason.
- **Acceptance criteria.**
  - Given a fixture with two Emberdoor skills whose descriptions share the configured number of
    trigger phrases, when `node scripts/validate-assets.mjs` runs, then it exits 1 and names both
    files and the shared phrases.
  - Given a fixture user skill named `security-review` beside Emberdoor's `security-review`, when
    `doctor` runs, then it reports one `name-collision` line with both sources, and exits 0. This
    is a report, not a gate, for third-party assets.
  - Given the committed routing corpus, when the routing check runs in CI, then every
    positive prompt resolves to its owner in the top-1 position or the job exits 1. The rate is
    printed with its denominator.
  - Given a suppression past its expiry date, when validation runs, then the suppression is ignored
    and the collision is reported again.
- **Home.** `scripts/validate-assets.mjs` for Emberdoor's own assets; `doctor` for installed
  assets, extending M07; corpus under `plugins/emberdoor-core/test/fixtures/routing/`.
- **Phase / track:** Phase 1 (beside M07 coexistence).
- **Depends on:** REQ-ECCS-006.
- **Priority: P1.** Coexistence (M07) is already on the critical path. Collisions grow with every
  plugin the user installs.

#### REQ-ECCS-002 · Freshness of version-sensitive facts inside assets

- **Derives from:**
  - `check-spec-freshness.js`: anchored files, plus FRESH/STALE/ORPHANED/UNVERIFIED verdicts;
  - the undated claims in §6 W-06: a model price table headed "2026", pinned model ids, Node 20 and
    Python 3.10 in examples, and "iOS 26" and "Next.js 16+" guidance.
- **User problem.** A skill that teaches a version, a price or a deadline goes stale silently, and
  the user acts on a fact that stopped being true.
- **Requirement.** Every dated or version-bound claim in an Emberdoor asset lives in a data file entry
  with `retrieved`, `expires` and `source` fields, as M44 already requires for stack lifecycle data.
  Assets cite the entry; they do not restate the fact. Assets that encode behaviour about named
  files (runbooks, skills that cite a script) declare **anchors**. The check reports **stale** when
  an anchored file changed in git after the asset's `lastVerified`, or when `expires` has passed. It
  improves on the source because:
  - it applies to skills and runbooks, not only to OpenSpec files;
  - an expired fact fails CI rather than only being reported;
  - "no git history" is reported as `could-not-measure`, never as fresh.
- **Configuration.** `freshness.maxAgeDays` per asset kind (placeholder; §7 Q2); `freshness.enforce`:
  `warn` or `fail`; per-entry `expires`.
- **Acceptance criteria.**
  - Given a fixture asset that contains an inline price string matching the configured pattern
    without a data reference, when `validate-assets` runs, then it exits 1 and names the line.
  - Given a data entry whose `expires` is yesterday, when the freshness check runs, then it exits 1
    and lists the entry and every asset citing it.
  - Given an anchored runbook whose target file was modified after `lastVerified`, when the check
    runs in a full clone, then the verdict is `stale`. In a shallow clone it is
    `could-not-measure`, with exit 2.
- **Home.** Kernel check under the M11 check runner. Data files follow the M44
  `stack-versions.json` shape. Proposed as an extension of M02 (drift gates).
- **Phase / track:** Phase 1 (extension of M02, after M11).
- **Depends on:** M11, M44.
- **Priority: P1.** Emberdoor's rule "never assert a version, price, SHA or legal citation that was
  not verified" (repository `CLAUDE.md`) has no mechanism behind it for assets today.

#### REQ-ECCS-003 · Asset lifecycle states and supersession

- **Derives from:** `continuous-learning`, deprecated in its description but still shipped and
  listed; `autonomous-loops`, "retained for compatibility only"; `skill-references.js`, which
  reports unreferenced skills but never acts.
- **User problem.** A deprecated skill stays in the listing and can still be picked, so the user can
  receive the behaviour the maintainer withdrew.
- **Requirement.** Every Emberdoor asset declares `metadata.emberdoor.status`, one of:
  - `incubating`;
  - `stable`;
  - `deprecated`, with `supersededBy` and `removeAfter` (a version);
  - `removed`.

  `validate-assets` enforces three rules:
  - a `deprecated` asset's description begins with a fixed routing sentence naming its successor;
  - its `supersededBy` target exists;
  - the asset is deleted once the current version is at or past `removeAfter`.

  This improves on the source in two ways:
  - the state is machine-readable;
  - removal is a dated commitment rather than a maintainer's memory.
- **Configuration.** None for users. The maintainer sets `removeAfter` per asset.
- **Acceptance criteria.**
  - Given a fixture skill marked `deprecated` with a `supersededBy` naming a missing skill, when
    `validate-assets` runs, then it exits 1.
  - Given a deprecated skill whose `removeAfter` is not later than the plugin version, when
    validation runs, then it exits 1 with "past removal version".
- **Home.** `AUTHORING.md` §1.4 and `validate-assets`. It aligns with the plugin-level
  `incubating`/`stable` marker from M11.
- **Phase / track:** Phase 6 stabilisation (freeze of asset states).
- **Depends on:** M11.
- **Priority: P2.** Emberdoor has few deprecated assets today, so the cost of waiting is low.

#### REQ-ECCS-004 · Per-project asset selection from repository evidence

- **Derives from:** `agent-sort` (DAILY vs LIBRARY with cited evidence); `workspace-surface-audit`;
  `ecc-guide`; `ecc-recipes`; the proposed `lean@1` profile; the plugin install that loads all
  328 skills (§2.1).
- **User problem.** A user wants only the assets their repository can use to load. Otherwise the
  listing costs tokens on every turn and widens collisions.
- **Requirement.** `emberdoor select` (or `emberdoor-init --select`) inspects repository evidence:
  - manifests and lockfiles;
  - framework configs;
  - CI files;
  - file extensions.

  It then proposes, per Emberdoor plugin and skill, `load` or `library`, and cites the evidence file
  for every `load`. The decision is written to `.emberdoor/config.json` and applied through
  plugin enablement and skill `disable-model-invocation` where the runtime allows it. Where it does
  not, the limit is stated. It improves on the source in three ways:
  - it is applied, not proposed;
  - the listing token cost is **measured** before and after, through M88's method;
  - it is reversible through the M06 install record.

  A companion `emberdoor explain <task>` answers "which asset does this, in what order, and when do I
  stop" by reading the live catalogue. It never answers from model memory.
- **Configuration.**
  - `selection.mode`: `all`, `evidence` or `manual`;
  - a per-asset pin of `load` or `library`;
  - `selection.reviewOnDependencyChange`: `true` or `false`.
- **Acceptance criteria.**
  - Given a fixture repository with only `pom.xml`, when `emberdoor select --dry-run` runs, then
    `spring-endpoint` is `load` with `pom.xml` cited, and `angular-component` is `library`.
  - Given the selection is applied, when the M88 overhead measurement runs, then the report shows
    the listing token count before and after, both measured.
  - Given an applied selection, when `emberdoor uninstall --dry-run` runs, then the selection's writes
    appear in the install record.
- **Home.** `emberdoor-core` CLI, extending M16 (scale profiles) and M88 (overhead).
- **Phase / track:** Track V-adjacent (after M88), else Phase 1.
- **Depends on:** M06, M16, M88.
- **Priority: P1.** It directly lowers measured overhead (M88), but M88 must exist first.

#### REQ-ECCS-005 · Behavioural compliance measurement per asset

- **Derives from:** `skill-comply` (supportive, neutral and competing prompts; trace
  classification); `skill-stocktake`; `agent-self-evaluation`, declined as self-grading.
- **User problem.** Users and the maintainer cannot tell whether a skill or rule actually changes
  what the agent does, or only reads well.
- **Requirement.** For every rule an Emberdoor gate enforces, and for each skill on the showcase list
  (D23), a scenario set runs at three prompt-strictness levels. The result is a compliance rate with
  its denominator and an interval. It improves on the source in four ways:
  - **Ordering is checked deterministically** from the tool-call sequence.
  - **Any LLM classification is a calibrated judge.** It is gated by `llm-evaluator`'s rule that a
    judge must agree with human labels before it gates.
  - **Runs are versioned and committed.** Results are compared release to release.
  - **The outcome is a decision.** A skill whose compliance under competing prompts sits below the
    configured floor is either promoted to a hook (mechanism over prompt) or labelled advisory in
    its description.
- **Configuration.**
  - `compliance.floor` (placeholder; §7 Q3);
  - `compliance.models`, the models under test;
  - `compliance.budgetTokens`, the run budget, enforced through M69.
- **Acceptance criteria.**
  - Given the scenario set for the read-before-write rule, when the compliance run completes, then a
    committed result file states the scenario count, the pass count per strictness level and the
    model id.
  - Given a skill below the floor, when `validate-assets` runs, then it exits 1 unless the skill's
    description contains the advisory label or the skill is wired to a hook.
- **Home.** `emberdoor-ai` (`build-eval-suite`) plus a kernel runner; it is the per-asset
  complement of M83 (rule-enforcement proof).
- **Phase / track:** Track V-adjacent (extends M83), else Phase 1.
- **Depends on:** M83, M69.
- **Priority: P1.** M83 proves rules overall, and this extends the proof to each asset. It is
  Track V-adjacent but not on its critical path.

#### REQ-ECCS-006 · Authoring lint extensions for catalogue hygiene

- **Derives from:**
  - `skill-host-compat` (checklist caps that only warn);
  - `validate-skills.js` (warns by default);
  - `skill-stocktake`;
  - the §6 findings W-02 (42 bodies over 500 lines), W-03 (5 descriptions and 4 bodies containing
    CJK text), W-07 (5 unresolved "Related" references), W-09 (15 files with two activation
    headings), W-10 (256 without "when not to use") and W-09 (18 descriptions with no "when"
    clause by Emberdoor's own regex).
- **User problem.** A catalogue that only warns accumulates defects that users then meet as
  misrouting and context bloat.
- **Requirement.** `validate-assets` fails, not warns, on each of the following for Emberdoor assets:
  - body over the `AUTHORING.md` cap, which today is only an authoring rule;
  - non-English text outside `site/src/content/docs/it/`;
  - a cross-reference to an asset id that resolves nowhere;
  - a missing "when not to use" statement, a quality-bar item in `AUTHORING.md` §5 that is not
    yet checked mechanically.

  A periodic `catalogue-audit` skill reports the same checks over *installed* third-party assets as
  a `review.v1`, without changing them.
- **Configuration.** Each check can be set to `fail`, `warn` or `off` for third-party audit only.
  Emberdoor's own assets are always `fail`.
- **Acceptance criteria.**
  - Given a fixture skill whose body exceeds the cap, when validation runs, then it exits 1.
  - Given a fixture with a backticked reference to `nonexistent-skill` in a "Related" section, when
    validation runs, then it exits 1.
  - Given an installed third-party plugin with the same defects, when `catalogue-audit` runs, then
    it emits one finding per defect and exits 0.
- **Home.** `scripts/validate-assets.mjs`; `emberdoor-core` skill `catalogue-audit`.
- **Phase / track:** Phase 1 (validate-assets only; no new runtime).
- **Depends on:** none.
- **Priority: P1.** It is cheap, and it keeps Emberdoor from repeating ECC's catalogue debt.

#### REQ-ECCS-007 · Machine-readable external-dependency declaration

- **Derives from:** 31 skills needing an MCP server, 57 mentioning API keys and 42 making network
  calls (§6, W-13). Examples are `exa-search`, `fal-ai-media`, `deep-research` (firecrawl plus exa),
  `codehealth-mcp`, `nutrient-document-processing` and `social-publisher`.
- **User problem.** A user cannot tell before invoking a skill that it needs a paid service, a
  credential or network egress. They find out mid-task.
- **Requirement.** Every Emberdoor asset that can use something outside the machine declares it
  in `metadata.emberdoor.requires`, as a list of `{kind: mcp|cli|env|network|paid, id, optional}`.
  The declaration is checked against the M70 connector catalogue. `doctor` reports which declared
  requirements are absent on this machine. An asset with a non-optional requirement must name its
  degraded path, a quality-bar item that becomes checked. It improves on the source in two ways:
  - it is declared and validated, where the source states it in prose;
  - it ties into M17 tiers, so that a write-capable requirement shows its tier.
- **Configuration.** `requirements.allowPaid`: `true` or `false`; `requirements.allowNetwork`:
  `true` or `false`. A skill whose non-optional requirement is disallowed is not invoked, and it
  says why.
- **Acceptance criteria.**
  - Given a fixture skill whose body references an `*_API_KEY` without a `requires` entry, when
    validation runs, then it exits 1.
  - Given `requirements.allowPaid: false` and a skill requiring `paid`, when `doctor` runs, then it
    lists the skill as disabled with the reason.
- **Home.** `AUTHORING.md` §1.4, `validate-assets`, `doctor`, M70.
- **Phase / track:** Phase 1 (with M17 and M70).
- **Depends on:** M17, M70.
- **Priority: P1.** Honesty about limits before use (M89) applies per asset too.

#### REQ-ECCS-008 · Reuse-before-build search

- **Derives from:** `search-first`, `skill-scout`, `api-connector-builder`.
- **User problem.** Agents write new code or new skills for problems the repository, its
  dependencies or the installed catalogue already solve. The result is two architectures and
  duplicate assets.
- **Requirement.** Before a playbook (REQ-ECCS-010) enters "implement" for a change classed
  standard or large, it records a reuse search with three parts:
  - the repository's existing integration or module patterns that match, as cited paths;
  - candidate dependencies already in the manifest;
  - installed assets that overlap, found with REQ-ECCS-001's matcher.

  Creating a new Emberdoor asset requires the same search, recorded in the pull request. It
  improves on the source because the search is a recorded artefact that the gate checks, where the
  source only advises it.
- **Configuration.** `reuse.requiredFromTier`, one of `standard` or `large`; `reuse.remoteSearch`
  (`off`, or on with M17 tiering for network).
- **Acceptance criteria.**
  - Given a large-tier playbook run without a reuse record in its handoff artefact, when the plan
    gate is evaluated, then it is refused with "reuse search missing".
  - Given a pull request adding `plugins/*/skills/<new>/SKILL.md` whose description collides with
    an existing asset, when CI runs, then the job exits 1 and names the existing asset.
- **Home.** `emberdoor-core` orchestrate playbooks; `validate-assets`.
- **Phase / track:** Phase 1, after REQ-ECCS-010.
- **Depends on:** REQ-ECCS-001, REQ-ECCS-010.
- **Priority: P2.**

### 4.B Delivery, verification and change safety

#### REQ-ECCS-010 · Change-type delivery playbooks with right-sized ceremony

- **Derives from:**
  - the six `orch-*` skills;
  - `plan-orchestrate`;
  - `tdd-workflow`, where test-first is absorbed from superpowers per the 2026-12-08 decision (see
    branch `research/parity-superpowers`).
- **User problem.** "Add a feature", "change a behaviour", "fix a defect" and "refactor" need
  different first moves. One generic flow either over-ceremonialises a one-line fix or
  under-specifies a cross-cutting change.
- **Requirement.** `emberdoor-core` ships five playbooks: feature, change, fix, refactor and
  bootstrap-from-spec. They share:
  1. **A size classifier with a stated rule.** It records the tier and the signal that set it, and
     the user can override it. A change that touches a protected path, a contract file or a
     security trigger is never below "standard".
  2. **Different first moves per type:**
     - **fix** must produce a failing regression test, then the fix. The test id is recorded
       (REQ-ECCS-026).
     - **change** must amend the existing tests before the implementation.
     - **refactor** must show the suite green before and after, with no test edits other than
       renames.
  3. **Two human gates,** after the plan and before the commit, recorded in the approvals file.
  4. **A handoff artefact** that validates against a contract.

  This improves on the source because the first-move rules are **checked against the diff and the
  transcript**, not only stated. A fix whose first test run did not fail is refused at the commit
  gate.
- **Configuration.**
  - `playbooks.gates`: `both`, `commit-only` or `none`; `none` is allowed only at `scale: solo`;
  - `playbooks.tierOverride`;
  - the classifier thresholds (placeholders; §7 Q4).
- **Acceptance criteria.**
  - Given a fix playbook run whose transcript shows no failing test run before the code change,
    when the commit gate is evaluated, then it is refused with "no failing regression test
    observed".
  - Given a refactor run whose diff modifies an assertion in an existing test, when the commit gate
    is evaluated, then it is refused unless an override with a reason is recorded.
  - Given a one-file, one-function change, when the classifier runs, then it records `small` and
    the signal values.
- **Home.** `emberdoor-core` (`orchestrate` skill plus `workflows/`), beside the existing
  `feature-delivery.js`.
- **Phase / track:** Phase 1, after the superpowers absorption is decided.
- **Depends on:** REQ-ECCS-011, REQ-ECCS-026, and the superpowers-absorption requirements on
  `research/parity-superpowers`.
- **Priority: P1.** It is core to the "rules applied" story, but it depends on the TDD absorption
  being decided first.

#### REQ-ECCS-011 · Stack-aware verification runner that feeds the Stop gate

- **Derives from:**
  - `verification-loop`;
  - `django-verification`, `laravel-verification`, `quarkus-verification` and
    `springboot-verification`;
  - `plankton-code-quality`;
  - `delivery-gate`;
  - Emberdoor's own `hooks/stop-verify.mjs`, whose comments state that it cannot recognise bazel,
    tox, rspec or `swift test`.
- **User problem.** "No done passes without a test run that passes" (D22) holds only for the
  runners a fixed regex knows about. On a Ruby, Bazel or tox project, a truthful completion claim is
  blocked once and then waved through by the runtime's stop-hook short-circuit, so the gate neither
  helps nor protects. The gate does check that a recognised command did not error (`is_error`), but it
  cannot say which phases ran, and M89 limit 4 records that it does not tie the run to the change.
- **Requirement.** Verification becomes data, not a regex. There are three parts:
  1. **A verify profile per stack.** Each profile lists the build, type-check, lint, test and
     dependency-audit commands, and the exit codes that mean pass, fail and could-not-measure. The
     profiles ship for the eleven mission stacks. Other stacks add theirs as stack packs
     (REQ-ECCS-018).
  2. **An `emberdoor verify` runner.** It detects the stack from repository evidence, runs the
     profile, and emits one `check-result.v1` per phase.
  3. **A Stop gate keyed on those results.** It reads them instead of pattern-matching the
     transcript, and it accepts a completion claim only when the latest results in the session are
     `pass` for the configured phases.

  This improves on the source and on Emberdoor today in three ways:
  - it is data-driven: a new stack is added as a profile file, with no code change;
  - pass is judged by the exit code, not by the presence of a command;
  - unknown stacks are reported as `could-not-measure` rather than silently passing.
- **Configuration.**
  - `verify.phases`, the required phases, for example `test` alone or `build+test+lint`;
  - `verify.profiles`, per-repository overrides of commands;
  - `verify.onUnknownStack`: `ask` or `block`;
  - the existing `verifyOnStop` and `enforcement` keys.
- **Acceptance criteria.**
  - Given a fixture Ruby repository with a project-declared profile whose test command is
    `bundle exec rspec`, when the agent claims "all tests pass" after that command exited 1, then
    the Stop hook blocks and cites the failing `check-result.v1`.
  - Given a repository with no detectable stack and no profile, when a completion claim is made,
    then the hook reports `could-not-measure`. It blocks or asks according to
    `verify.onUnknownStack`.
  - Given the eleven shipped profiles, when the hook test suite runs, then each profile has a pass,
    fail and exit-2 fixture.
- **Home.** `emberdoor-core` (the hook plus a `verify` script) and profile data under
  `plugins/emberdoor-core/data/`. Proposed as a Track V-adjacent hardening of `stop-verify`, beside
  M82 and M83.
- **Phase / track:** Track V (beside M82 and M83); see Q10.
- **Depends on:** M11 (the check runner and `check-result.v1`).
- **Priority: P0.** It is the headline mechanism (D22), and the present gate has a documented hole.
  Track V's M83 measures exactly this rule.

#### REQ-ECCS-012 · Code-level impact analysis and downstream regression ledger

- **Derives from:** `change-impact`, `module-regression`, `click-path-audit`.
- **User problem.** A change to module A is verified on A while its consumers B and C break
  silently. The impact plan written before the change is never compared with the diff that
  shipped.
- **Requirement.** Emberdoor extends `change-impact.v1` (M15) from departments to code in three
  parts:
  1. **A declared impact.** Before a change classed standard or large (REQ-ECCS-010), it names
     entry points, consumers, contracts, data, tests and rollback, each with evidence (an import,
     a route, a schema or a command output) or marked `unverified`.
  2. **A regression ledger** (`.emberdoor/regression.json`, validated). Each module lists its
     downstream consumers, the reproducible command that derived them, and an acceptance command.
  3. **A post-diff alignment check.** It reports the files changed outside the declared impact,
     and it runs the acceptance command of every affected consumer through `emberdoor verify`.

  The verdict is the exit code (source invariant kept). This improves on the source in two ways:
  - the ledger is a validated contract, not a Markdown file;
  - drift between plan and diff is computed by a command, where the source left it to judgement.
- **Configuration.** `impact.requiredFromTier`; `impact.consumerScan`, a command per ecosystem;
  `regression.propagation`: `all-consumers` or `external-change-only`.
- **Acceptance criteria.**
  - Given a fixture with module A consumed by B and a change to A's exported function, when the
    alignment check runs, then B's acceptance command is executed, and a failure exits 1 and names
    B.
  - Given a diff touching a file absent from the declared impact, when alignment runs, then it
    reports `scope-drift` with the file list.
  - Given a module with no acceptance command, when the audit runs, then it reports a `ledger-gap`,
    never a pass.
- **Home.** `emberdoor-core` contracts (`change-impact.v1` extension or v2, per the never-edit rule)
  and `emberdoor-quality` (`test-strategist`).
- **Phase / track:** Phase 1 extension of M15.
- **Depends on:** M15, REQ-ECCS-011.
- **Priority: P2.** It is valuable in larger repositories. Its value has not yet been shown on
  Emberdoor's target users.

#### REQ-ECCS-015 · Bounded loop contract

- **Derives from:**
  - `loop-design-check`;
  - `continuous-agent-loop`;
  - `autonomous-loops`;
  - `gan-style-harness`;
  - `ralphinho-rfc-pipeline`;
  - `dynamic-workflow-mode`;
  - `recursive-decision-ledger`.
- **User problem.** A loop that iterates until "done" can spin, game its own verifier or run a wrong
  goal to completion, and it burns budget while doing so.
- **Requirement.** Any Emberdoor workflow or playbook that iterates declares a `loop.v1` block
  containing:
  - a machine-decidable done criterion, a command whose exit code decides;
  - boundary conditions the loop must not violate, such as files it may not edit, including its own
    acceptance tests;
  - a maximum iteration count and a token budget, enforced through M69;
  - the judge's identity, which must differ from the builder;
  - an escalation target when a cap is reached.

  The orchestrator refuses to start a loop whose block is missing or whose judge is the builder.
  It halts the loop at the cap and records why. This improves on the source because the source's
  five-point checklist becomes a validated contract and a runtime stop.
- **Configuration.** Defaults for `maxIterations` and `budgetTokens` per scale profile
  (placeholders; §7 Q5); loop-level overrides.
- **Acceptance criteria.**
  - Given a workflow fixture whose loop block names the same agent as builder and judge, when it is
    started, then the orchestrator refuses it with "judge not independent".
  - Given a loop that reaches `maxIterations` without its done command exiting 0, when the cap is
    hit, then it stops, writes a handoff with the last failure, and exits non-zero.
  - Given a loop whose builder modifies a file listed as a boundary, when the next judge step runs,
    then the iteration is rejected and recorded.
- **Home.** `emberdoor-core` contracts plus the orchestrator; `emberdoor-ai` (`agent-architect`)
  documents the design.
- **Phase / track:** Phase 1 (with M69).
- **Depends on:** M69.
- **Priority: P1.**

#### REQ-ECCS-016 · Measured improvement loop

- **Derives from:** `benchmark-optimization-loop`, `data-throughput-accelerator`, and the shape of
  Emberdoor's existing `optimise-query`.
- **User problem.** Claims that a change is an improvement are made without a baseline, or with
  several variables changed at once.
- **Requirement.** It generalises the `optimise-query` discipline (reproduce, measure, one
  hypothesis, re-measure, keep or revert) into a `measure-and-improve` skill for any metric with a
  reproducible command:
  - a stated baseline with its run count and spread;
  - one-hypothesis variants;
  - a promotion gate that requires the improvement to exceed the measured noise;
  - a record of the outcome as a metric fact.

  It runs inside a `loop.v1` (REQ-ECCS-015).
- **Configuration.** The number of runs per variant, and the noise rule (placeholder; §7 Q6).
- **Acceptance criteria.**
  - Given a variant whose improvement is within the baseline's measured spread, when the promotion
    gate runs, then the variant is not promoted, and the record says "within noise".
  - Given a variant that changes two parameters, when it is registered, then it is refused.
- **Home.** `emberdoor-quality`.
- **Phase / track:** Phase 4 (beside stack packs) or later.
- **Depends on:** REQ-ECCS-015.
- **Priority: P2.**

#### REQ-ECCS-017 · Post-deploy verification of a live target

- **Derives from:** `canary-watch`, `browser-qa`, `benchmark`, `production-audit`.
- **User problem.** A merge is verified in CI, but nothing checks the deployed URL. A broken asset,
  a console error or a latency regression is found by a user.
- **Requirement.** A `post-deploy-check` skill and script. Given a URL and a baseline, it checks:
  - HTTP status of the configured routes;
  - static-asset responses and content types;
  - console errors, when a browser connector is present;
  - API latency percentiles over a configured window.

  It emits `check-result.v1` per check. It works at Tier 0 with `node:http` alone. Browser-only
  checks report `could-not-measure` when no browser automation is configured. A production-readiness
  review (`production-audit`) becomes a `review.v1` built from local evidence only, with no repository
  upload to third parties. This improves on the source because it is contract-backed, runs without a
  browser MCP, and is honest about what it could not measure.
- **Configuration.** Routes, thresholds and the watch window (placeholders; §7 Q7), plus baseline
  storage under `.emberdoor/`.
- **Acceptance criteria.**
  - Given a local fixture server returning 500 on one configured route, when the check runs, then
    it exits 1 and names the route.
  - Given no browser connector, when the console-error check runs, then its result is
    `could-not-measure` with exit 2, never `pass`.
- **Home.** `emberdoor-quality`, linked to `emberdoor-ops` `deploy-strategy`.
- **Phase / track:** Phase 3 (operations) or Phase 4.
- **Depends on:** M11, M17.
- **Priority: P2.**

#### REQ-ECCS-026 · Defects and requirements linked to fixed test ids

- **Derives from:** `test-collaboration` (test registry, TEST-IDs, evidence state);
  `ai-regression-testing` (the same model writes and reviews, so blind spots need executable
  tests).
- **User problem.** A fixed defect comes back, because the fix left no test or the test is not
  linked to the defect.
- **Requirement.** Emberdoor extends `write-requirements` traceability (`@REQ-NNNN` tags) to
  defects:
  - a fix playbook (REQ-ECCS-010) records a defect id;
  - it adds a test tagged with that id;
  - the coverage check reports defects with zero tagged tests;
  - it also reports orphan tags.

  The registry is derived from tags by command, never maintained by hand. This keeps the
  analyst's rule that "a hand-kept matrix is already wrong". It improves on the source, whose
  `TESTS.md` is a hand-maintained document.
- **Configuration.** The tag syntax per stack, and `traceability.enforceForDefects`: `true` or
  `false`.
- **Acceptance criteria.**
  - Given a fix commit referencing defect `BUG-0007` with no test tagged `@BUG-0007`, when the
    commit gate runs, then it is refused.
  - Given a test tagged with an id that no longer exists, when the traceability check runs, then it
    is reported as an orphan with its path.
- **Home.** `emberdoor-pmo` (`write-requirements`) plus `emberdoor-quality` (`test-plan`).
- **Phase / track:** Phase 1 (with REQ-ECCS-010).
- **Depends on:** REQ-ECCS-010.
- **Priority: P1.**

### 4.C Conventions, project knowledge and stacks

#### REQ-ECCS-014 · Project conventions captured and enforced

- **Derives from:**
  - `inherit-legacy-style` (scan, conflicts resolved one at a time, rules file);
  - `coding-standards`;
  - `module-governance`;
  - `living-docs-governance`;
  - `code-tour`;
  - `brownfield-retrospective`;
  - `hookify-rules` (user rules matched on events, warn or block);
  - `rules-distill` (principles recurring in two or more assets promoted to rules).

  The hook machinery is owned by the platform analysis on `research/parity-ecc-platform`.
- **User problem.** Agents drift from a repository's unwritten conventions. Rules written in prose
  in `CLAUDE.md` are then ignored, which is the headline problem Emberdoor exists to solve.
- **Requirement.** A `capture-conventions` skill samples the codebase along declared dimensions:
  - file anatomy;
  - naming;
  - error handling;
  - infrastructure placement.

  It presents each strong conflict as one question with evidence paths, and writes the result as
  **two artefacts**: prose guidance, and the subset that can be checked as **user rules** in a
  validated `rules.v1` file. Each rule has an event, a match condition, an action (`warn`, `ask` or
  `block`) and a message. Emberdoor's existing guards evaluate those rules, so a captured convention
  is enforced by the same hook path as `protectedPaths`. Promotion of a principle that recurs
  across assets is proposed through `memory-curator` and never written automatically (the M09
  rule). This improves on the source in three ways:
  - the enforceable subset is a contract run by Emberdoor's hooks, not a Markdown rules file the
    model may ignore;
  - every rule is covered by an M83-style compliance fixture (REQ-ECCS-005);
  - every rule carries the evidence paths it was derived from.
- **Configuration.**
  - `rules.file` (default `.emberdoor/rules.json`);
  - a per-rule action;
  - `conventions.sampling`, a tier by source-file count (placeholder; §7 Q8);
  - `conventions.weakSignal` suppression (placeholder).
- **Acceptance criteria.**
  - Given a fixture repository where 9 of 10 services use one error-handling style, when the
    capture runs, then the majority style is recorded and the minority is listed as "don't". No
    question is asked when the split falls inside the configured weak-signal band.
  - Given a `rules.v1` entry blocking writes of `console.log` under `src/`, when an agent writes
    such a line, then `guard-write` blocks with the rule's message and id.
  - Given a malformed `rules.v1` file, when a session starts, then `doctor` reports it and the
    guards fail closed for that rule set, per the existing fail-closed policy.
- **Home.** `emberdoor-core` (the `rules.v1` contract, plus evaluation in `guard-write` and
  `guard-bash`) and an `emberdoor-dev` skill for the capture.
- **Phase / track:** Phase 1, after M82 and M83.
- **Depends on:** M08, M82, REQ-ECCS-005.
- **Priority: P1.** It extends the headline from Emberdoor's built-in rules to the user's own rules.
  It is P1 rather than P0 because M82 and M83 must land first.

#### REQ-ECCS-018 · Stack packs: extending stacks as data, with a published boundary

- **Derives from:** the stack-specific rows mapped to this requirement (count in §3.4), covering:
  - Go, .NET, TypeScript, Swift, Flutter and React Native idioms;
  - Rust, C++, PHP/Laravel, Ruby/Rails, Vue/Nuxt, Django, Bun and Vite;
  - MySQL, Redis, ClickHouse and Prisma;
  - framework security quartets.
- **User problem.** Users whose stack is outside the eleven get nothing and are not told so. Users
  inside them get checks (M44–M53) but no idiom guidance or verify profile for Go, .NET,
  TypeScript, Swift, Flutter or React Native.
- **Requirement.** A **stack pack** (`pack.v2` with `kind: stack`) bundles:
  1. detection evidence (manifest files and config names);
  2. a verify profile (REQ-ECCS-011);
  3. lifecycle entries with `retrieved` and `expires` (M44, REQ-ECCS-002);
  4. version-aware checks through the M11 runner;
  5. an idiom reference loaded on demand (progressive disclosure), with every version claim cited
     from the data file.

  The eleven mission stacks ship first-party packs. Any other stack is accepted only as a pack
  that passes `validate-assets` and REQ-ECCS-006. The supported-stack list is published as a limit
  (REQ-ECCS-025). This improves on the source in three ways:
  - one pack carries both the check and the guidance, so they cannot drift;
  - versions are dated;
  - unsupported stacks are named, not implied.
- **Configuration.** Enable or disable per pack; `stacks.unknown`: `report` or `silent`.
- **Acceptance criteria.**
  - Given a fixture pack missing `expires` on a lifecycle entry, when the loader runs, then it
    exits 1.
  - Given a repository with `Cargo.toml` and no Rust pack installed, when `emberdoor verify` runs,
    then it reports "stack rust: no pack installed" with exit 2.
  - Given the Go pack, when `emberdoor verify` runs on a fixture Go module whose tests fail, then the
    test phase is `fail`.
- **Home.** Kernel pack loader (M12), `emberdoor-dev`, and the Phase 4 milestones (M44–M53) as the
  first-party packs.
- **Phase / track:** Phase 4 (M44–M54 become the first-party packs).
- **Depends on:** M12, M44, REQ-ECCS-011.
- **Priority: P1.** It turns the stack breadth the users ask for into data instead of agents
  (§1 "checks before agents").

### 4.D Product surfaces outside engineering

#### REQ-ECCS-019 · Locale-file consistency check

- **Derives from:** `i18n-sync`, `yoruba-localization-testing`, `bengali-nlp` (declined for its
  linguistics; its normalisation concern is kept).
- **User problem.** Missing keys, mismatched placeholders and unnormalised Unicode in locale files
  reach users as raw keys or broken strings.
- **Requirement.** A stdlib check over JSON locale files (and the site's Markdown pairs) reports:
  - keys present in the source locale and missing in a target;
  - keys present only in a target;
  - placeholder sets that differ between locales;
  - strings that are not in the configured Unicode normalisation form.

  It emits `check-result.v1`. Translation itself is out of scope.
- **Configuration.** The source locale, the target locales, the file globs, the placeholder syntax,
  and the normalisation form (default to be decided; §7 Q9).
- **Acceptance criteria.**
  - Given `en.json` with `{count}` and `it.json` with `{conteggio}` for the same key, when the
    check runs, then it exits 1 and names the key.
  - Given Emberdoor's own `site/` English and Italian trees, when the check runs in CI, then
    every English page without an Italian counterpart is listed.
- **Home.** `emberdoor-dev` check. It is also dogfooded on Emberdoor's bilingual site.
- **Phase / track:** Phase 4 (frontend stack work), dogfooded earlier on site/.
- **Depends on:** M11.
- **Priority: P2.**

#### REQ-ECCS-020 · General cited research with a reproducible search log

- **Derives from:**
  - `deep-research`, `research-ops`, `market-research` and `exa-search` (declined as single-vendor);
  - `scientific-db-openalex-database`, `scientific-db-pubmed-database` and
    `scientific-db-uspto-database`;
  - `scientific-thinking-literature-review`.
- **User problem.** Questions that are neither a business domain (`research-domain`) nor a
  technology choice (`evaluate-technology`) get uncited answers, and the search cannot be
  reproduced.
- **Requirement.** A `research-question` skill covers literature, market and patent questions. It
  fixes the questions first and logs every query with its date, source and result count. It grades
  each claim with the existing source tiers and two dates (`research-domain`'s rule). It hands any
  load-bearing claim to `evidence-verifier`. Source adapters (OpenAlex, PubMed E-utilities, USPTO,
  general web) are optional, declared through REQ-ECCS-007, and degrade to "source unavailable".
  This improves on the source in two ways:
  - it is provider-neutral;
  - the search log is a committed artefact, so a second analyst can rerun it.
- **Configuration.** The enabled adapters, `research.maxSources` (placeholder), and the citation
  style.
- **Acceptance criteria.**
  - Given a completed run, when its output is validated, then every claim cites a source, and every
    source has a retrieval date and the query that found it.
  - Given an adapter whose API is unreachable, when the run executes, then that adapter is listed
    as unavailable and the run continues.
- **Home.** `emberdoor-research`.
- **Phase / track:** Phase 2 (research support for departments).
- **Depends on:** REQ-ECCS-007.
- **Priority: P2.**

#### REQ-ECCS-021 · Competitive landscape analysis with bias controls

- **Derives from:** `competitive-platform-analysis`, `benchmark-methodology`,
  `competitive-report-structure`.
- **User problem.** Founders compare themselves with competitors chosen by convenience and scored
  by taste. `research-domain` explicitly excludes competitor analysis, and
  `positioning-strategist` covers only alternatives.
- **Requirement.** A `map-competitors` skill in `emberdoor-growth` works in five steps:
  1. fix the inclusion rules and the scoring dimensions, with weights, before any competitor is
     scored;
  2. score each dimension from cited public evidence;
  3. record the analyst's own product under the same rubric;
  4. report the white space;
  5. list the bias controls applied.

  It hands off to `positioning-strategist`.
- **Configuration.** The dimensions and weights (user-supplied; no defaults presented as decided),
  and the tier rules.
- **Acceptance criteria.**
  - Given a run whose weights were changed after the first score was recorded, when the report is
    generated, then it states the change and its timestamp.
  - Given a score with no cited evidence, when the report is validated, then that cell is marked
    `unsupported`.
- **Home.** `emberdoor-growth`.
- **Phase / track:** Phase 2 (with M25 marketing).
- **Depends on:** REQ-ECCS-020.
- **Priority: P2.**

#### REQ-ECCS-022 · Voice profile as data, plus outbound-copy lint

- **Derives from:** `brand-voice`, `article-writing`, `content-engine` and `investor-outreach`
  (their banned-pattern lists).
- **User problem.** Generated copy drifts from the author's voice and repeats patterns the author
  has banned. The bans live in prompts the model may ignore.
- **Requirement.** A `voice.v1` data file (`.emberdoor/voice.json`) holds two kinds of content:
  - descriptive traits derived from cited samples;
  - a list of banned patterns, each a regex or a phrase.

  A deterministic lint runs the banned list over any outbound draft (README, release notes, posts,
  outreach) and emits findings. The traits stay guidance; only the bans are enforced. This improves
  on the source because enforcement moves from the prompt to a check (mechanism over prompt).
- **Configuration.** The banned list, the samples, and the lint action (`warn` or `block` before a
  Tier 2 publish).
- **Acceptance criteria.**
  - Given a voice file banning a phrase and a draft containing it, when the lint runs, then it
    exits 1 with the line and the pattern.
  - Given a Tier 2 publish (M26) of a draft that fails the lint with action `block`, when it is
    attempted, then the connector gate refuses it.
- **Home.** `emberdoor-growth`; consumed by M25 and M26.
- **Phase / track:** Phase 2 (with M25 and M26).
- **Depends on:** M17, M26.
- **Priority: P2.**

#### REQ-ECCS-023 · Approval ledger for agent-drafted outbound messages

- **Derives from:** `operator-approval-loop` (hashed drafts, epoch rotation, single active claim,
  delivery receipt), `counterparty-channel-discipline`, `email-ops`.
- **User problem.** An agent that drafts replies to customers or partners can send a text nobody
  approved, send an approved text after it was rewritten, or send twice.
- **Requirement.** Extend M17's Tier 2 ledger for message sends:
  - the approval binds to the sha256 of the exact text and to the draft's epoch;
  - any edit rotates the epoch and voids the approval;
  - at most one active delivery claim exists per approval;
  - delivery writes a receipt row;
  - filing receipts go only to a configured internal destination.

  Emberdoor does not operate mailboxes. It gates sends made through any configured connector.
- **Configuration.** The internal destination, `outbound.requireApproval` per channel class, and
  the approver identity rules under `scale: enterprise` (preparer ≠ approver, as M54 already
  states).
- **Acceptance criteria.**
  - Given an approval recorded for hash H, when the draft is edited to hash H′ and a send is
    attempted, then the gate refuses with "approval epoch mismatch".
  - Given two concurrent send attempts for one approval, when both reach the gate, then exactly one
    receipt row exists afterwards.
- **Home.** `emberdoor-core` (`connector-gate.mjs`, M17 ledger).
- **Phase / track:** Phase 2 (with the M17 connectors used by M24–M27).
- **Depends on:** M17.
- **Priority: P2.** It matters once Phase 2 connectors exist, which follows D24.

#### REQ-ECCS-024 · Evidence-based failure report for an agent run

- **Derives from:** `agent-introspection-debugging`. `agent-self-evaluation` is declined; its
  evidence-based subset is kept here.
- **User problem.** When a delegated agent run fails, the user gets a retry or a self-assessment,
  not a diagnosis they can act on.
- **Requirement.** A `diagnose-run` skill reads a session transcript and Emberdoor's hook and metric
  records, and produces a `review.v1` containing:
  - the last successful step;
  - the first failing tool call with its output;
  - gate decisions in order;
  - the budget consumed;
  - one proposed contained recovery.

  Every statement cites a transcript line or a record id. There is no self-scoring. Root-causing
  code failures stays with the debugging capability being absorbed from superpowers (branch
  `research/parity-superpowers`).
- **Configuration.** The transcript path, and the redaction rules reused from `secretScan`.
- **Acceptance criteria.**
  - Given a fixture transcript where a guard blocked a write, when the report is generated, then
    its first failing step cites the guard rule id.
  - Given a report statement with no citation, when it is validated, then validation fails.
- **Home.** `emberdoor-core`.
- **Phase / track:** Phase 1 (after M69 metrics).
- **Depends on:** M69 (session metrics).
- **Priority: P2.**

#### REQ-ECCS-029 · Visual UI review with screenshot evidence

- **Derives from:** `make-interfaces-feel-better`, `frontend-design-direction`, `ui-canvas`.
- **User problem.** Visual inconsistencies (spacing, hierarchy, hit areas, text wrapping) are
  outside `ux-architect`'s declared scope. No Emberdoor asset reviews them with evidence.
- **Requirement.** A `visual-review` skill in `emberdoor-dev` reviews a page or component against the
  project's design tokens (`design-tokens`). Each finding cites three things:
  - a screenshot region, when a browser connector exists;
  - the token it violates;
  - the source line.

  Severity is tied to user impact using the `ux-review` scale, never to taste. Without a browser
  connector, it reviews source and tokens only, and says so.
- **Configuration.** Viewports, and the token file path.
- **Acceptance criteria.**
  - Given a component using a hard-coded colour absent from the token file, when the review runs,
    then one finding cites the line and the nearest token.
  - Given no browser connector, when the review runs, then its header states "source-only review".
- **Home.** `emberdoor-dev`.
- **Phase / track:** Phase 4 (frontend stack work).
- **Depends on:** REQ-ECCS-007.
- **Priority: P2.**

### 4.E Honesty about scope

#### REQ-ECCS-025 · Published limits for every declined domain

- **Derives from:** every DECLINE row in Appendix A (total in §3.2). The brief turns "no weak points" into an
  explicit list.
- **User problem.** A user cannot tell before installing whether Emberdoor covers their sector, stack
  or channel. ECC's breadth suggests coverage that is often only prose.
- **Requirement.** The M89 limits page gains one line per declined **domain** (not per skill), with
  the reason class (out of mission, sector, unsafe, single vendor, multi-harness deferred) and the
  revisit condition. The candidate lines are:
  - network equipment and home networks;
  - healthcare, logistics, manufacturing, energy and customs;
  - crypto, payments and prediction markets;
  - media and video generation;
  - personal mailboxes and messaging;
  - game engines and desktop UI automation;
  - languages outside the stack list, until a pack exists (REQ-ECCS-018);
  - HIPAA, absent from the US pack;
  - deep-learning training, since `emberdoor-data` covers classical ML.

  Each line links to the row in this document or to the roadmap §9 row it inherits. A test asserts
  that the page lists every domain in a committed data file. This improves on the source, which
  implies breadth by shipping a skill and never states what is not covered.
- **Configuration.** None.
- **Acceptance criteria.**
  - Given the limits data file, when the site builds, then every entry appears on the limits page.
    A test fails when an entry is missing.
  - Given a declined domain without a revisit condition, when validation runs, then it exits 1.
- **Home.** M89 (Track V), with the limits data under `site/`.
- **Phase / track:** Track V (M89).
- **Depends on:** M89.
- **Priority: P0.** M89 is on Track V, and publishing limits is the honest form of "no weak
  points".

## 5 Puzzle fit: how these requirements interlock

### 5.1 With Emberdoor's kernel

| Kernel piece | Requirements that plug into it | How |
|---|---|---|
| **Gates** (`guard-write`, `guard-bash`, `stop-verify`, `connector-gate`) | 011, 014, 023, 010 | 011 replaces `stop-verify`'s runner regex with verify profiles and `check-result.v1`, so the Stop gate judges an exit code instead of a mention. 014 adds user `rules.v1` evaluated by the guards Emberdoor already has. No second hook path is created. 023 extends `connector-gate`'s Tier 2 ledger with text-hash epochs. 010's commit gate reads the results of 011 and 026 |
| **Check runner and `check-result.v1`** (M11) | 002, 011, 017, 018, 019 | Every new check exits 0, 1 or 2 and counts toward real-task coverage (§2.2 of the roadmap). `could-not-measure` is exit 2 everywhere, so honesty about missing evidence is uniform |
| **Contracts** | 012 (`change-impact` extension), 014 (`rules.v1`), 015 (`loop.v1`), 018 (`pack.v2` `kind: stack`), 022 (`voice.v1`) | New nouns become versioned schemas. Published schemas are never edited (repository rule). 012 must therefore be `change-impact.v2` if it changes a field |
| **Pack loader** (M12) | 018, 002 | A stack pack is a pack. Lifecycle data with `expires` is the M44 shape. The freshness check (002) reads the same fields |
| **Memory** | 014, 005 | Principles that recur across assets, and corrections, become `memory-curator` candidates, never automatic memory (M09, roadmap §9). Compliance results (005) are metric facts |
| **Runbooks** | 002 | Runbooks get anchors and a `lastVerified` that the freshness check enforces. The repository's own runbook commits (`lastVerified reflects…`) show the field already exists by hand |
| **Orchestration** | 010, 015, 016, 008 | Playbooks are workflows. Loops inside them carry a `loop.v1`. Reuse search is a recorded field of the plan gate |
| **Budgets and models** (M68, M69, M88) | 004, 005, 015 | Selection (004) is measured by M88's overhead method. Compliance runs (005) and loops (015) spend through M69 budgets |
| **Doctor and coexistence** (M07) | 001, 006, 007 | Collision, hygiene and dependency reports over third-party assets are `doctor` outputs. They never modify other plugins |
| **Limits** (M89) | 025, 018 | Every declined domain and every stack without a pack is a published limit with a revisit condition |

### 5.2 Between requirements

```
REQ-006 lint ──► REQ-001 collisions ──► REQ-008 reuse search ──► REQ-010 playbooks
                                                                  │   │
REQ-018 stack packs ──► REQ-011 verify runner ◄────────────────────┘   ├─► REQ-026 defect ↔ test ids
        │                   │                                         └─► REQ-012 impact + regression ledger
        └─► REQ-002 freshness          └─► stop-verify (D22 headline)
REQ-015 loop contract ──► REQ-016 measured improvement
REQ-014 conventions → rules.v1 ──► guards ──► REQ-005 compliance proof (M83 per asset)
REQ-007 dependency declaration ──► REQ-004 selection, REQ-020 research adapters, REQ-029 visual review
REQ-023 approval ledger ◄── REQ-022 voice lint (blocks a Tier 2 publish)
REQ-025 limits ◄── every DECLINE row; REQ-018 unknown stacks
```

The walking skeleton is the thinnest slice that delivers the headline end to end:

- **REQ-011** makes "done" mean "a declared verify command exited 0".
- **REQ-025** states what is not covered.
- **REQ-006** prevents new catalogue debt.

Everything else layers on these. 010 and 026 depend on 011. 018 extends 011 to more stacks. 014
extends the gates from Emberdoor's rules to the user's. 005 proves that each of them changes
behaviour.

### 5.3 Story map (user time order)

| Activity → | Install and select | Start a change | Implement | Prove done | Ship and watch | Maintain the catalogue |
|---|---|---|---|---|---|---|
| **Walking skeleton** | (existing `emberdoor-init`) | (existing `orchestrate`) | (existing agents) | **011** verify runner and Stop gate | (existing `deploy-strategy`) | **006** lint, **025** limits |
| **Next** | 004 selection, 007 dependencies | 010 playbooks, 008 reuse | 014 conventions to rules, 015 loops | 026 defect tests, 012 regression ledger | 017 post-deploy check | 001 collisions, 002 freshness, 005 compliance |
| **Later** | — | 024 failure report | 016 measured improvement, 018 non-mission stacks, 019 locale check, 029 visual review | — | 023 approval ledger | 003 lifecycle |
| **Outside engineering** | — | 020 research, 021 competitors | 022 voice lint | — | — | — |

## 6 Weaknesses register ("no weak points")

Each weakness is answered by a requirement (R) or a published limit (L). Counts come from the stdlib
scan described in §1.2 unless another source is stated.

### 6.1 Weaknesses of the source (ECC skills)

| Id | Weakness | Evidence | Answer |
|---|---|---|---|
| W-01 | **Trigger collisions are unmeasured.** Lexical similarity misses them. Over all 53,628 skill pairs, description Jaccard similarity is ≥ 0.50 for 2 pairs, 0.40–0.49 for 3, 0.30–0.39 for 4, 0.20–0.29 for 36, and < 0.20 for 53,583. The top pairs are template twins across stacks (`golang-patterns`/`kotlin-patterns` 0.50, `ito-inference`/`ito-training` 0.61), which do not collide in practice. The semantic collisions do not show lexically. Examples: `deep-research` / `research-ops` / `market-research` / `exa-search`; `council` / `dev-team` / `santa-method`; `tdd-workflow` versus each `*-tdd` and `*-testing`; `verification-loop` versus each `*-verification`; `security-review` versus six framework `*-security` skills; `content-engine` / `crosspost`; `benchmark` (web performance) versus `benchmark-methodology` (competitor scoring), two unrelated meanings of one word | pairwise scan; §3.3 | R: REQ-ECCS-001 (trigger phrases plus a routing corpus, not lexical similarity) |
| W-02 | **Size cap not enforced.** 42 `SKILL.md` files exceed 500 lines and 6 exceed 800; the largest is 950 (`laravel-security`). The source's own 500/800 caps only warn | line counts; `validate-skill-host-compat.js` | R: REQ-ECCS-006 |
| W-03 | **Language mix.** 5 descriptions contain CJK text (`generating-python-installer`, `living-docs-governance`, `loop-design-check`, `openclaw-persona-forge`, `prompt-optimizer`). Two bodies are largely non-English: `generating-python-installer` with 287 CJK lines and `openclaw-persona-forge` with 163 | CJK line scan | R: REQ-ECCS-006 (Emberdoor assets English only) |
| W-04 | **Generic trigger phrases.** "use when writing" appears in 33 descriptions, "use when building" in 29, "use when a" in 22, "when building or" in 19 and "writing or reviewing" in 16. These phrases match almost any coding request | trigram document frequency | R: REQ-ECCS-001 (generic-phrase rule) |
| W-05 | **Namespace collisions.** 13 skill names equal ECC command names (`ecc-guide`, `issue-review`, `marketing-campaign`, five `orch-*`, `plan-canvas`, `security-scan`, `skill-host-compat`, `token-card`, `ui-canvas`). `security-review` equals both a Claude Code built-in command and an Emberdoor skill | name join across `skills/`, `commands/`, built-ins and `emberdoor-assets.txt` | R: REQ-ECCS-001; for Emberdoor, `doctor` reports it |
| W-06 | **Undated, version-bound claims.** 42 skills mention a year from 2023 to 2027. A "Pricing Reference (2026)" table lists per-token prices for model names (`cost-aware-llm-pipeline`), and a pinned model id appears as a code constant (`cost-aware-llm-pipeline`, `regex-vs-llm-structured-text`). CI examples use runtimes the roadmap records as past end of life: `node-version: 20` (`e2e-testing:240`, `healthcare-eval-harness:113`, Node 20 EOL 2026-04-30 per M44) and "Python 3.10+" as the floor (`jira-integration:28`, CPython 3.10 EOL 2026-10-01 per M44). The prices and model names were **not verified** here, and are reported only as undated | grep; roadmap M44 | R: REQ-ECCS-002 |
| W-07 | **Dangling references.** 5 skills name related assets that exist nowhere in the repository: `delivery-gate`→`self-audit`; `inherit-legacy-style`→`init` and `simplify`, which are host built-ins and not ECC assets; `mailtrap-email-integration`→3 names; `story-lifecycle`→`implement` and `review`; `vue-patterns`→`typescript` | "Related"/"See also" sections resolved against skills, commands and agents | R: REQ-ECCS-006 |
| W-08 | **Provenance without review state.** 27 skills carry no `origin`. 52 are `community`, and 3 are "salvaged" from stale pull requests. No field says whether a skill was reviewed, by whom, or when | frontmatter scan | R: REQ-ECCS-003 (lifecycle), REQ-ECCS-002 (`lastVerified`) |
| W-09 | **Duplicated activation headings.** 15 skills carry both "When to Activate" and "When to Use". 18 descriptions fail Emberdoor's own when-to-use regex (`validate-assets.mjs:390`); some use a "TRIGGER when:" form the regex does not read | heading and regex scan | R: REQ-ECCS-006 |
| W-10 | **No negative triggers.** 256 of 328 skills never state when not to use them. That is the main input a router needs to separate neighbouring skills | regex scan | R: REQ-ECCS-001 (near-miss corpus), REQ-ECCS-006 |
| W-11 | **Deprecated assets still shipped and loaded.** `continuous-learning` is marked deprecated, and `autonomous-loops` is "retained for compatibility only". Both remain in the plugin listing, because the plugin loads `./skills/` wholesale | descriptions; `plugin.json` | R: REQ-ECCS-003 |
| W-12 | **Block-scalar descriptions break flat inventories.** 6 skills use the `>-` folded scalar. The shared parity inventory recorded `>-` as their description, and ECC's own validator rejects only literal block scalars | inventory rows 26, 38, 56, 193, 194, 238 | R: REQ-ECCS-006 (descriptions as single-line scalars) |
| W-13 | **Hidden external dependencies.** 31 skills require or reference an MCP server, 57 mention API keys, and 42 contain network calls. These dependencies are not declared in machine-readable form | content scan | R: REQ-ECCS-007 |
| W-14 | **Profiles do not reach the plugin path.** All 328 skills load on a Claude Code plugin install. The `lean@1` trimming profile is "proposed", and trigger data covers 43 of 328 | §2.1 | R: REQ-ECCS-004 |
| W-15 | **Quality machinery is not enforcing.** Frontmatter validation warns by default, the checklist warns, the reference report exits 0, and the routing gate is not in CI | §2.4 | R: REQ-ECCS-001, -005 and -006 (fail, not warn) |
| W-16 | **Advisory core.** 303 of 328 skills are prose only. The skills that describe gates depend on a separate hook runtime that users can switch off with `hooks_enabled` | §2.4 | Emberdoor's principle "mechanisms over prompts". R: REQ-ECCS-011 and -014 |
| W-17 | **Unsafe authority in shipped skills.** Several skills give an agent payment authority (`agent-payment-x402`, `roundhouse-x402`), read personal one-time codes (`messages-ops`), or scrape and enrich people (`lead-intelligence`, `data-scraper-agent`) | descriptions and skims | L: declined (Appendix A), and published under REQ-ECCS-025 |
| W-18 | **Self-grading presented as evaluation.** `agent-self-evaluation` rates the producing model's own output, and `dev-team` simulates independent reviewers inside one context | skims | Declined. The evidence-based subset is REQ-ECCS-024. Independence is required by REQ-ECCS-015 |

### 6.2 Weaknesses of Emberdoor in this area

| Id | Weakness | Evidence | Answer |
|---|---|---|---|
| F-01 | **The Stop gate recognises a fixed runner list.** It does reject runs that errored (`is_error`), but runners outside the regex (its own comments name bazel, tox, rspec and `swift test`) are never recognised. A claim on such a project is blocked once and then passes on the forced continuation. The phases that ran are not recorded | `plugins/emberdoor-core/hooks/stop-verify.mjs` header | R: REQ-ECCS-011 (P0) |
| F-02 | **No trigger-collision or freshness gate for Emberdoor's own assets.** `validate-assets` checks that a description carries a "when" clause and that packs carry `lastReviewed`. Nothing checks overlap between skills or expiry of facts inside a skill | `validate-assets.mjs` lines 389–391 and 593 | R: REQ-ECCS-001, -002 |
| F-03 | **Stack breadth is checks without idioms or verify profiles.** M47 and M48 name no stack agent, M52 and M53 ship checks only, and nothing covers stacks outside the eleven, without saying so | roadmap M44–M54 | R: REQ-ECCS-018, -025 |
| F-04 | **The user's own rules are not first-class.** `protectedPaths` and the built-in rules are enforced. A user convention ("no `console.log` in `src/`") can only be written in prose | `.emberdoor/config.json` keys | R: REQ-ECCS-014 |
| F-05 | **No per-asset proof that a skill changes behaviour.** M83 measures rule enforcement overall; no measurement exists per skill | roadmap M83 | R: REQ-ECCS-005 |
| F-06 | **Change types share one flow.** `feature-delivery.js` is the only delivery workflow, and fix, refactor and change have no first-move rule | `plugins/emberdoor-core/workflows/` | R: REQ-ECCS-010 |
| F-07 | **Defect regression evidence is not linked.** Traceability tags exist for requirements (`@REQ-NNNN`), not for defects | `write-requirements` Step 7 | R: REQ-ECCS-026 |
| F-08 | **Nothing checks a deployed target.** `deploy-strategy` plans rollouts, but no check reads a live URL after deploy | asset list | R: REQ-ECCS-017 |
| F-09 | **AUTHORING.md §7 still encodes the superpowers dependency** that the maintainer reversed on 2026-12-08. REQ-ECCS-010 and -024 assume the reversal | `AUTHORING.md` §7 | Flagged as a dependency; owned by `research/parity-superpowers` |
| F-10 | **Declined breadth is not yet published.** M89 lists 10 known limits about mechanisms. None names an uncovered domain | roadmap M89 | R: REQ-ECCS-025 (P0) |

## 7 Open questions for the maintainer

No number below was supplied by the maintainer. Each one stays open until answered, and no
requirement treats a placeholder as decided.

| # | Blocks | Question | Awaiting | Since |
|---|---|---|---|---|
| Q1 | REQ-ECCS-001 | How many shared trigger phrases make two descriptions a collision? At what document frequency does a phrase count as "generic"? Should the routing gate require top-1 or top-3 placement for each positive prompt? | maintainer (F. Calò) | 2026-12-08 |
| Q2 | REQ-ECCS-002 | What is the maximum age in days of `lastVerified` for skills, runbooks and data entries? Should an expired fact fail CI or warn at first? | maintainer | 2026-12-08 |
| Q3 | REQ-ECCS-005 | Below what compliance rate under competing prompts must a skill be promoted to a hook or labelled advisory? How many scenarios per strictness level, and what token budget per run? | maintainer | 2026-12-08 |
| Q4 | REQ-ECCS-010 | What file-count and contract signals mark the small, standard and large tiers? May `scale: solo` disable both human gates? | maintainer | 2026-12-08 |
| Q5 | REQ-ECCS-015 | What are the default `maxIterations` and `budgetTokens` per scale profile? | maintainer | 2026-12-08 |
| Q6 | REQ-ECCS-016 | How many runs per variant, and what noise rule decides promotion? | maintainer | 2026-12-08 |
| Q7 | REQ-ECCS-017 | Which latency percentile and watch window apply by default, or must every project state its own? | maintainer | 2026-12-08 |
| Q8 | REQ-ECCS-014 | Which source-file counts bound the sampling tiers? What split counts as a weak signal that needs no question? | maintainer | 2026-12-08 |
| Q9 | REQ-ECCS-019 | Which Unicode normalisation form is the default (NFC is the common choice; not decided)? | maintainer | 2026-12-08 |
| Q10 | REQ-ECCS-011 | Should REQ-ECCS-011 join Track V beside M82 and M83, because M83 measures the very rule it hardens? Or should it wait for the Phase 1 check runner (M11)? | maintainer | 2026-12-08 |
| Q11 | REQ-ECCS-018 | Is "stacks as packs" acceptable, letting community packs cover Rust, PHP, Ruby, C++ and Vue without first-party agents? Or should non-mission stacks stay declined and only be published as limits? | maintainer | 2026-12-08 |
| Q12 | REQ-ECCS-025 | Should HIPAA be a published limit, or a research task for the US pack? It was declined here because no US healthcare research exists | maintainer, with `emberdoor-legal` | 2026-12-08 |
| Q13 | Appendix A | Are the PLANNED verdicts on M35 (`osint-investigation`, `security-bounty-hunter`, `web-perimeter-owasp-2025-audit`) acceptable? The security sibling (REQ-ECCX) decides offensive breadth, and these rows should be reconciled with it before either document is decided | maintainer | 2026-12-08 |

## Appendix A — Per-skill verdicts (328 rows)

| # | Skill | Domain | Verdict | Evidence / reference | Reason |
|---:|---|---|---|---|---|
| 1 | `accessibility` | D12 | EXISTS | `plugins/emberdoor-dev/skills/audit-accessibility/SKILL.md` | WCAG 2.2 AA audit with manual checks; native iOS/Android parts fall to M51/M52 |
| 2 | `agent-architecture-audit` | D05 | EXISTS | `plugins/emberdoor-ai/agents/agent-architect.md` | agent-architect audits loops, state, tool contracts and budgets |
| 3 | `agent-eval` | D05 | DECLINE | — | head-to-head comparison of rival coding agents is multi-harness work, deferred (roadmap §9, D24); M84 answers only with versus without Emberdoor |
| 4 | `agent-harness-construction` | D05 | EXISTS | `plugins/emberdoor-ai/skills/design-agent-tools/SKILL.md` | tool and action-space design with contracts |
| 5 | `agent-introspection-debugging` | D05 | GAP | REQ-ECCS-024 | no Emberdoor asset turns a failed agent run into a reproducible failure report from the transcript |
| 6 | `agent-payment-x402` | D16 | DECLINE | — | gives an agent spending authority over wallets; unsafe and outside mission; published limit via REQ-ECCS-025 |
| 7 | `agent-runtime-gateway-smoke-test` | D07 | DECLINE | — | tests one vendor's agent gateway tunnel; no Emberdoor user problem |
| 8 | `agent-security-hardening` | D08 | EXISTS | `plugins/emberdoor-ai/agents/agent-architect.md` | safety envelope and side-effect classes; injection resistance in harden-prompt; also analysed in REQ-ECCX (research/parity-ecc-security) |
| 9 | `agent-self-evaluation` | D05 | DECLINE | — | self-rating by the producing model is the failure mode Emberdoor's evidence-verifier exists to avoid; see REQ-ECCS-024 for evidence-based reports |
| 10 | `agent-sort` | D07 | GAP | REQ-ECCS-004 | evidence-backed DAILY vs LIBRARY selection of catalogue assets per repository |
| 11 | `agentic-engineering` | D05 | EXISTS | `plugins/emberdoor-core/agents/emberdoor-orchestrator.md` | decomposition into waves with gates; eval-first in llm-evaluator; model routing per agent (M68 adds policy) |
| 12 | `agentic-os` | D04 | DECLINE | — | builds a parallel agent operating system on Claude Code; Emberdoor is that kernel already (emberdoor-core) |
| 13 | `ai-first-engineering` | D05 | DECLINE | — | an operating-model essay with no artefact; Emberdoor delivers the equivalent as gates (stop-verify, guard-write) and fleet audit |
| 14 | `ai-regression-testing` | D02 | GAP | REQ-ECCS-026 | defect fixes must leave an executable regression test tied to an id |
| 15 | `android-clean-architecture` | D01 | PLANNED | M51 | M51 adds a new incubating mobile agent in emberdoor-mobile |
| 16 | `angular-developer` | D01 | EXISTS | `plugins/emberdoor-dev/agents/angular-engineer.md` | modern Angular: signals, control flow, SSR, zoneless |
| 17 | `api-connector-builder` | D09 | GAP | REQ-ECCS-008 | match the repository's existing integration pattern before inventing a second one; folded into reuse-before-build |
| 18 | `api-design` | D09 | EXISTS | `plugins/emberdoor-dev/skills/design-api-contract/SKILL.md` | contract-first OpenAPI with RFC 9457 errors, pagination, versioning |
| 19 | `architecture-decision-records` | D09 | EXISTS | `plugins/emberdoor-dev/skills/write-adr/SKILL.md` | validated adr.v1 plus rendered docs/adr file and index |
| 20 | `article-writing` | D13 | GAP | REQ-ECCS-022 | long-form writing in a supplied voice with banned-pattern gate |
| 21 | `automation-audit-ops` | D07 | EXISTS | `plugins/emberdoor-core/skills/audit-agent-surface/SKILL.md` | inventory of hooks, MCP servers and plugins as executable surface |
| 22 | `autonomous-agent-harness` | D04 | DECLINE | — | persistent autonomous agent with scheduling and computer use; Emberdoor keeps a human at gates; platform side in research/parity-ecc-platform |
| 23 | `autonomous-loops` | D04 | GAP | REQ-ECCS-015 | loop pattern catalogue (deprecated in source); Emberdoor needs a bounded loop contract instead |
| 24 | `backend-patterns` | D01 | GAP | REQ-ECCS-018 | M46 ships Node/TS checks and a pipeline, not backend idioms; idiom and verify profile belong in the Node/TS stack pack |
| 25 | `benchmark-methodology` | D13 | GAP | REQ-ECCS-021 | weighted competitor scoring with bias controls |
| 26 | `benchmark-optimization-loop` | D04 | GAP | REQ-ECCS-016 | baseline, one-hypothesis variants, promotion gate with reproducible commands |
| 27 | `benchmark` | D03 | GAP | REQ-ECCS-017 | before/after CWV and API latency baselines on a deployed target |
| 28 | `bengali-nlp` | D12 | DECLINE | — | single-language NLP guidance; locale structure is covered by REQ-ECCS-019, linguistics is out of mission |
| 29 | `blender-motion-state-inspection` | D14 | DECLINE | — | 3D animation inspection; outside mission |
| 30 | `blueprint` | D04 | EXISTS | `plugins/emberdoor-pmo/skills/roadmap/SKILL.md` | objective to dependency-ordered, PR-sized steps; roadmap plus orchestrate waves |
| 31 | `brand-discovery` | D13 | EXISTS | `plugins/emberdoor-growth/skills/position-project/SKILL.md` | structured positioning interview; personal brand side in audit-personal-brand |
| 32 | `brand-voice` | D13 | GAP | REQ-ECCS-022 | source-derived voice profile reused across outbound content |
| 33 | `brownfield-retrospective` | D09 | GAP | REQ-ECCS-014 | retroactive gap register on an existing slice; feeds convention capture |
| 34 | `browser-qa` | D03 | GAP | REQ-ECCS-017 | post-deploy UI smoke with console errors and CWV |
| 35 | `bun-runtime` | D01 | GAP | REQ-ECCS-018 | Bun is not among the eleven stacks; candidate stack pack |
| 36 | `canary-watch` | D03 | GAP | REQ-ECCS-017 | post-deploy watch of URLs, assets and SSE with thresholds |
| 37 | `carrier-relationship-management` | D16 | DECLINE | — | freight carrier management; sector outside mission (roadmap §9 sector row); REQ-ECCS-025 limit |
| 38 | `change-impact` | D09 | GAP | REQ-ECCS-012 | code-level pre-change impact and post-diff alignment; M15 change-impact.v1 covers departments, not code paths |
| 39 | `cisco-ios-patterns` | D11 | DECLINE | — | network device configuration; mission covers servers, not network gear; REQ-ECCS-025 limit |
| 40 | `ck` | D06 | EXISTS | `plugins/emberdoor-core/skills/memory/SKILL.md` | per-project persistent memory with session-start injection; platform comparison in REQ-ECCP (research/parity-ecc-platform) |
| 41 | `click-path-audit` | D02 | GAP | REQ-ECCS-012 | behavioural trace of UI handlers for state undone by side effects |
| 42 | `clickhouse-io` | D10 | GAP | REQ-ECCS-018 | analytical database outside database-architect's PostgreSQL-first scope; stack-pack candidate |
| 43 | `code-tour` | D09 | GAP | REQ-ECCS-014 | persona-targeted walkthroughs anchored to file and line |
| 44 | `codebase-onboarding` | D09 | EXISTS | `plugins/emberdoor-core/agents/context-broker.md` | compact orientation briefing; convention capture part is REQ-ECCS-014 |
| 45 | `codehealth-mcp` | D03 | DECLINE | — | depends on a commercial CodeScene MCP server; Emberdoor checks stay vendor-free |
| 46 | `coding-standards` | D09 | GAP | REQ-ECCS-014 | generic conventions only become useful once captured from the repository and enforced |
| 47 | `competitive-platform-analysis` | D13 | GAP | REQ-ECCS-021 | competitor set selection and tiering; research-domain explicitly excludes competitors |
| 48 | `competitive-report-structure` | D13 | GAP | REQ-ECCS-021 | decision-grade competitive report |
| 49 | `compose-multiplatform-patterns` | D01 | DECLINE | — | Kotlin Multiplatform is on the roadmap's Not now list (§9) until M49 and M53 are stable |
| 50 | `config-gc` | D06 | EXISTS | `plugins/emberdoor-core/lib/doctor-checks.mjs` | doctor coexistence (M07, released 0.2.8) reports overlapping hooks and orphaned rule references |
| 51 | `config-health` | D06 | EXISTS | `plugins/emberdoor-core/lib/doctor-checks.mjs` | config drift and hook wiring via doctor and hooks/integrity.json (M07, released); see REQ-ECCP (research/parity-ecc-platform) |
| 52 | `configure-ecc` | D07 | EXISTS | `plugins/emberdoor-core/skills/emberdoor-init/SKILL.md` | setup wizard; profile choice is M16 scale profiles |
| 53 | `connections-optimizer` | D13 | DECLINE | — | pruning and messaging a personal social graph; privacy risk and outside mission |
| 54 | `content-engine` | D13 | PLANNED | M26 | content calendar lint and confirmed publishing per platform |
| 55 | `content-hash-cache-pattern` | D10 | DECLINE | — | a single caching idiom; too narrow for a catalogue asset |
| 56 | `context-and-decisions` | D09 | EXISTS | `plugins/emberdoor-core/skills/memory/SKILL.md` | glossary facts and ADR routing exist (fact.v1 glossary, write-adr) |
| 57 | `context-budget` | D06 | EXISTS | `plugins/emberdoor-core/skills/token-budget/SKILL.md` | context and token measurement; M69 adds measured budgets |
| 58 | `continuous-agent-loop` | D04 | GAP | REQ-ECCS-015 | loops with quality gates and recovery need a bounded contract |
| 59 | `continuous-learning-v2` | D06 | DECLINE | — | instinct learning from observed sessions; roadmap §9 rejects it as privacy and injection risk; M09 is the reviewed alternative; see REQ-ECCP |
| 60 | `continuous-learning` | D06 | DECLINE | — | deprecated in source; automatic skills from logged prompts rejected by roadmap §9 (instincts row); M09 keeps reviewed candidates |
| 61 | `contract-first` | D09 | EXISTS | `plugins/emberdoor-quality/agents/contract-tester.md` | single machine-checkable contract plus consumer-driven verification |
| 62 | `conventional-commit-review` | D15 | DECLINE | — | drafting a commit message has no enforceable artefact; Conventional Commits are already consumed by version-bump |
| 63 | `cost-aware-llm-pipeline` | D05 | EXISTS | `plugins/emberdoor-economics/agents/ai-cost-controller.md` | model choice as economics, cache break-even, prices from pricing.json; M68 routing |
| 64 | `cost-tracking` | D06 | PLANNED | M69 | measured token accounting per session, agent and model |
| 65 | `council-multi-model` | D04 | DECLINE | — | adds an external Codex invocation; multi-harness is deferred (roadmap §9) |
| 66 | `council` | D04 | EXISTS | `plugins/emberdoor-business/agents/decision-steward.md` | structured decisions driven to a measured outcome; adversarial attack in evidence-verifier |
| 67 | `counterparty-channel-discipline` | D15 | GAP | REQ-ECCS-023 | agents in shared channels with outsiders need mention gating and approval |
| 68 | `cpp-coding-standards` | D01 | GAP | REQ-ECCS-018 | C++ outside the eleven stacks; stack-pack candidate |
| 69 | `cpp-testing` | D02 | GAP | REQ-ECCS-018 | C++ test runner profile belongs in a stack pack |
| 70 | `crosspost` | D13 | PLANNED | M26 | multi-platform adaptation and confirmed publishing |
| 71 | `csharp-testing` | D02 | GAP | REQ-ECCS-018 | M48 ships .NET checks only; xUnit verify profile is a stack-pack entry |
| 72 | `customer-billing-ops` | D15 | PLANNED | M27 | support-side billing questions; Stripe writes would be Tier 2 under M17 |
| 73 | `customs-trade-compliance` | D16 | DECLINE | — | customs and tariff classification; sector outside mission |
| 74 | `dart-flutter-patterns` | D01 | GAP | REQ-ECCS-018 | M53 ships Flutter checks, not idiom guidance |
| 75 | `dashboard-builder` | D11 | EXISTS | `plugins/emberdoor-quality/agents/observability-engineer.md` | operator-question dashboards, RED/USE metrics, actionable alerts |
| 76 | `data-scraper-agent` | D16 | DECLINE | — | scheduled scraping with a third-party LLM and storage; legal and privacy exposure, outside mission |
| 77 | `data-throughput-accelerator` | D10 | GAP | REQ-ECCS-016 | bottleneck isolation and benchmarked variants for data movement |
| 78 | `database-migrations` | D10 | EXISTS | `plugins/emberdoor-dev/agents/migration-engineer.md` | expand/contract, concurrent indexes, batched backfills; skill write-migration |
| 79 | `deep-research` | D17 | GAP | REQ-ECCS-020 | cited multi-source research report with confidence levels |
| 80 | `deepseek-harness-setup` | D07 | DECLINE | — | installs ECC on another harness; multi-harness deferred (roadmap §9, D24) |
| 81 | `defi-amm-security` | D16 | DECLINE | — | Solidity AMM audit checklist; sector outside mission |
| 82 | `delivery-gate` | D03 | EXISTS | `plugins/emberdoor-core/hooks/stop-verify.mjs` | Stop hook blocks completion claims without a verification run; runner coverage gap is REQ-ECCS-011 |
| 83 | `deployment-patterns` | D11 | EXISTS | `plugins/emberdoor-ops/skills/deploy-strategy/SKILL.md` | rollout, health checks, rollback; pipelines in scaffold-pipeline |
| 84 | `design-system` | D12 | EXISTS | `plugins/emberdoor-dev/skills/design-tokens/SKILL.md` | token extraction, three tiers, contrast validation |
| 85 | `dev-team` | D04 | DECLINE | — | role personas answering in one context give the appearance of review without independence; Emberdoor dispatches real specialists |
| 86 | `devfleet` | D04 | EXISTS | `plugins/emberdoor-core/skills/orchestrate/SKILL.md` | parallel agents in isolated worktrees with structured reports |
| 87 | `django-celery` | D01 | GAP | REQ-ECCS-018 | Django is not in M50's scope; stack-pack candidate |
| 88 | `django-patterns` | D01 | GAP | REQ-ECCS-018 | Django idioms beyond python-engineer and fastapi-engineer |
| 89 | `django-security` | D08 | GAP | REQ-ECCS-018 | framework-specific security checks belong in a stack pack; generic review in security-review |
| 90 | `django-tdd` | D02 | GAP | REQ-ECCS-018 | pytest-django verify profile |
| 91 | `django-verification` | D03 | GAP | REQ-ECCS-011 | per-stack verification phases become a verify profile |
| 92 | `dmux-workflows` | D04 | DECLINE | — | tmux pane manager across harnesses; Emberdoor uses native worktrees and subagents |
| 93 | `docker-patterns` | D11 | EXISTS | `plugins/emberdoor-ops/agents/container-engineer.md` | Dockerfile hardening, non-root, signals; skill containerise |
| 94 | `docs-governance` | D09 | EXISTS | `plugins/emberdoor-research/skills/docs-site/SKILL.md` | documentation audit with owners and CI gates |
| 95 | `documentation-lookup` | D17 | DECLINE | — | routes to a third-party docs MCP (Context7); Emberdoor reads versioned data with retrieved dates instead (M44) |
| 96 | `dotnet-patterns` | D01 | GAP | REQ-ECCS-018 | M48 ships checks and names no .NET agent |
| 97 | `dynamic-workflow-mode` | D04 | GAP | REQ-ECCS-015 | task-local harness with eval gates; folded into the loop contract |
| 98 | `e2e-testing` | D02 | EXISTS | `plugins/emberdoor-quality/agents/e2e-engineer.md` | deterministic journeys, state waits, artefacts, quarantine |
| 99 | `ecc-contribution-review` | D07 | EXISTS | `scripts/validate-assets.mjs` | contribution checks are validate-assets plus AUTHORING.md |
| 100 | `ecc-guide` | D07 | GAP | REQ-ECCS-004 | answer "what is installed and what does it do" from the live surface, not memory |
| 101 | `ecc-recipes` | D07 | GAP | REQ-ECCS-004 | map a described workflow to the right asset with run order and stop condition |
| 102 | `ecc-tools-cost-audit` | D07 | DECLINE | — | audits ECC's own hosted GitHub App billing; not a user problem |
| 103 | `email-ops` | D15 | GAP | REQ-ECCS-023 | mailbox drafting and send verification need an approval ledger |
| 104 | `energy-procurement` | D16 | DECLINE | — | energy tariff procurement; sector outside mission |
| 105 | `enterprise-agent-ops` | D05 | EXISTS | `plugins/emberdoor-ai/agents/agent-architect.md` | safety envelope: budgets, kill switch, termination, tracing |
| 106 | `error-handling` | D09 | DECLINE | — | generic multi-language error idioms; the stack agents already carry them (spring RFC 9457, python-engineer) |
| 107 | `esign-field-placement` | D15 | DECLINE | — | drives one e-signature web composer by coordinates; brittle, vendor-specific |
| 108 | `eval-harness` | D05 | EXISTS | `plugins/emberdoor-ai/skills/build-eval-suite/SKILL.md` | frozen datasets, tiered graders, judge calibration, CI gating |
| 109 | `evm-token-decimals` | D16 | DECLINE | — | EVM token precision; sector outside mission |
| 110 | `exa-search` | D17 | DECLINE | — | single vendor search MCP; covered by provider-neutral REQ-ECCS-020 |
| 111 | `fal-ai-media` | D14 | DECLINE | — | paid media generation API; outside mission |
| 112 | `fastapi-patterns` | D01 | EXISTS | `plugins/emberdoor-dev/agents/fastapi-engineer.md` | FastAPI structure, Pydantic v2, DI, testing; skill python-service |
| 113 | `finance-billing-ops` | D15 | DECLINE | — | ECC's own revenue and billing truth workflow; Emberdoor finance is M23 controlling |
| 114 | `flox-environments` | D11 | DECLINE | — | one vendor's Nix-based environment manager; low value as a catalogue asset |
| 115 | `flutter-dart-code-review` | D01 | GAP | REQ-ECCS-018 | Flutter review checklist as stack-pack content beside M53 checks |
| 116 | `foundation-models-on-device` | D05 | DECLINE | — | one platform's on-device LLM API; too narrow |
| 117 | `frontend-a11y` | D12 | EXISTS | `plugins/emberdoor-dev/agents/accessibility-engineer.md` | keyboard, focus, ARIA patterns, screen readers |
| 118 | `frontend-design-direction` | D12 | GAP | REQ-ECCS-029 | visual direction is outside ux-architect's declared scope |
| 119 | `frontend-patterns` | D01 | PLANNED | M45 | M45 adds a React/Next agent inside emberdoor-dev |
| 120 | `frontend-slides` | D14 | DECLINE | — | presentation authoring; outside mission |
| 121 | `fsharp-testing` | D02 | DECLINE | — | F# is a small share of the .NET stack; revisit through REQ-ECCS-018 on demand |
| 122 | `gan-style-harness` | D04 | GAP | REQ-ECCS-015 | generator-evaluator iteration needs the independent judge and stop rules of the loop contract |
| 123 | `gateguard` | D03 | EXISTS | `plugins/emberdoor-core/hooks/guard-write.mjs` | read-before-write escalation shipped by M08 (track-read plus guard-write); see REQ-ECCP and REQ-ECCX |
| 124 | `generating-python-installer` | D11 | DECLINE | — | Windows desktop installer packaging, body mostly Chinese; outside mission and fails Emberdoor's English rule |
| 125 | `git-workflow` | D15 | DECLINE | — | generic git guidance; no enforceable artefact |
| 126 | `github-ops` | D15 | EXISTS | `plugins/emberdoor-pmo/agents/github-operator.md` | exact idempotent gh commands for repository operations |
| 127 | `godot-patterns` | D01 | DECLINE | — | game engine; outside the mission's stacks |
| 128 | `godot-testing` | D02 | DECLINE | — | game engine; outside the mission's stacks |
| 129 | `golang-patterns` | D01 | GAP | REQ-ECCS-018 | M47 ships Go checks and names no Go agent |
| 130 | `golang-testing` | D02 | GAP | REQ-ECCS-018 | Go test verify profile and idioms |
| 131 | `google-workspace-ops` | D15 | DECLINE | — | operating a personal Drive/Docs/Sheets estate is not a project check; M70 names no Workspace connector, exports are read at Tier 0 |
| 132 | `growth-log` | D06 | PLANNED | M09 | lessons become reviewed memory candidates, never automatic |
| 133 | `healthcare-cdss-patterns` | D16 | DECLINE | — | clinical decision support; sector-specific (roadmap §9) and safety-critical |
| 134 | `healthcare-emr-patterns` | D16 | DECLINE | — | EMR development; sector-specific (roadmap §9) |
| 135 | `healthcare-eval-harness` | D16 | DECLINE | — | patient-safety eval gating; sector-specific (roadmap §9) |
| 136 | `healthcare-phi-compliance` | D16 | DECLINE | — | PHI handling; sector-specific, a US pack would need legal research first |
| 137 | `hermes-imports` | D07 | DECLINE | — | imports one external operator system into ECC; no Emberdoor user problem |
| 138 | `hexagonal-architecture` | D09 | DECLINE | — | a fixed architecture style; solution-architect forces two real options instead of prescribing one |
| 139 | `hipaa-compliance` | D16 | DECLINE | — | HIPAA is not in the US jurisdiction pack scope; record as published limit (REQ-ECCS-025) |
| 140 | `homelab-network-readiness` | D11 | DECLINE | — | home networks; mission covers servers; REQ-ECCS-025 limit |
| 141 | `homelab-network-setup` | D11 | DECLINE | — | home networks; outside mission |
| 142 | `homelab-pihole-dns` | D11 | DECLINE | — | home DNS filtering; outside mission |
| 143 | `homelab-vlan-segmentation` | D11 | DECLINE | — | home VLANs; outside mission |
| 144 | `homelab-wireguard-vpn` | D11 | DECLINE | — | home VPN; M42 VPS first boot covers single-host hardening only |
| 145 | `hookify-rules` | D06 | GAP | REQ-ECCS-014 | user-authored rules matched on events and enforced as warn or block |
| 146 | `i18n-sync` | D12 | GAP | REQ-ECCS-019 | locale files: missing keys, placeholders, structure |
| 147 | `inherit-legacy-style` | D09 | GAP | REQ-ECCS-014 | scan implicit conventions, resolve conflicts one at a time, write enforceable rules |
| 148 | `intent-driven-development` | D09 | EXISTS | `plugins/emberdoor-pmo/skills/write-requirements/SKILL.md` | observable acceptance criteria with depth chosen by risk |
| 149 | `inventory-demand-planning` | D16 | DECLINE | — | retail demand planning; sector outside mission |
| 150 | `investor-materials` | D13 | EXISTS | `plugins/emberdoor-growth/skills/prepare-fundraise/SKILL.md` | data room, pitch argument; financial model in business-plan |
| 151 | `investor-outreach` | D13 | EXISTS | `plugins/emberdoor-growth/agents/fundraising-strategist.md` | consent-respecting outreach sequence |
| 152 | `ios-icon-gen` | D14 | DECLINE | — | icon asset generation; outside mission |
| 153 | `issue-review` | D15 | EXISTS | `plugins/emberdoor-oss/skills/triage-inbox/SKILL.md` | reproducibility, duplicates, labels, polite closure |
| 154 | `iterative-retrieval` | D05 | EXISTS | `plugins/emberdoor-core/agents/context-broker.md` | minimum-context retrieval for subagents |
| 155 | `ito-baskets` | D16 | DECLINE | — | prediction-market data product; finance sector, outside mission |
| 156 | `ito-compute` | D16 | DECLINE | — | GPU procurement through one vendor; outside mission |
| 157 | `ito-inference` | D16 | DECLINE | — | vendor serving handoff; outside mission |
| 158 | `ito-training` | D16 | DECLINE | — | vendor training handoff; outside mission |
| 159 | `java-coding-standards` | D01 | EXISTS | `plugins/emberdoor-dev/agents/spring-engineer.md` | Spring conventions; Quarkus side planned in M49 |
| 160 | `jira-integration` | D15 | EXISTS | `plugins/emberdoor-pmo/agents/tracker-operator.md` | provider-neutral tracker operations including Jira; skill jira-setup |
| 161 | `jpa-patterns` | D10 | EXISTS | `plugins/emberdoor-dev/agents/persistence-engineer.md` | fetch strategies, N+1, locking, batching |
| 162 | `knowledge-ops` | D06 | EXISTS | `plugins/emberdoor-core/agents/memory-curator.md` | dedupe, retire and budget project memory |
| 163 | `kotlin-coroutines-flows` | D01 | GAP | REQ-ECCS-018 | M49 concurrency advice is Java (JEP 444, JEP 491), not coroutines; stack-pack content |
| 164 | `kotlin-exposed-patterns` | D10 | DECLINE | — | one Kotlin ORM; too narrow until M49 lands |
| 165 | `kotlin-ktor-patterns` | D01 | GAP | REQ-ECCS-018 | M49 names Kotlin guidance but no Ktor scope; stack-pack content |
| 166 | `kotlin-patterns` | D01 | PLANNED | M49 | Kotlin idioms; spring-engineer stops excluding Kotlin |
| 167 | `kotlin-testing` | D02 | GAP | REQ-ECCS-018 | Kotest/MockK verify profile; M49 covers build checks, not tests |
| 168 | `kubernetes-patterns` | D11 | EXISTS | `plugins/emberdoor-ops/agents/kubernetes-engineer.md` | requests and limits, probes, rollout and rollback |
| 169 | `laravel-patterns` | D01 | GAP | REQ-ECCS-018 | PHP is outside the eleven stacks |
| 170 | `laravel-plugin-discovery` | D01 | DECLINE | — | package search through one marketplace MCP |
| 171 | `laravel-security` | D08 | GAP | REQ-ECCS-018 | framework security checks for a stack pack |
| 172 | `laravel-tdd` | D02 | GAP | REQ-ECCS-018 | PHPUnit/Pest verify profile |
| 173 | `laravel-verification` | D03 | GAP | REQ-ECCS-011 | stack verify phases as a profile |
| 174 | `latency-critical-systems` | D10 | EXISTS | `plugins/emberdoor-quality/agents/performance-engineer.md` | percentile budgets, profiling before optimising, regression gate |
| 175 | `lead-intelligence` | D13 | DECLINE | — | enrichment of people for outreach replaces data brokers; privacy exposure; M24 owns sales pipeline checks |
| 176 | `leanrea` | D08 | DECLINE | — | reverse engineering of shipped binaries is not in M35/M36 scope; outside the mission as written |
| 177 | `liquid-glass-design` | D12 | DECLINE | — | one platform design material; too narrow |
| 178 | `living-docs-governance` | D09 | GAP | REQ-ECCS-014 | constitution, map, status and history roles for project docs |
| 179 | `llm-trading-agent-security` | D16 | DECLINE | — | trading agents with wallet authority; outside mission |
| 180 | `logistics-exception-management` | D16 | DECLINE | — | freight exceptions; sector outside mission |
| 181 | `loop-design-check` | D04 | GAP | REQ-ECCS-015 | machine-decidable goal, anti-Goodhart boundary, independent judge, damping |
| 182 | `mailtrap-email-integration` | D15 | DECLINE | — | one email vendor's API |
| 183 | `make-interfaces-feel-better` | D12 | GAP | REQ-ECCS-029 | visual polish review with evidence |
| 184 | `manim-video` | D14 | DECLINE | — | animated explainers; outside mission |
| 185 | `market-research` | D17 | GAP | REQ-ECCS-020 | market sizing with source attribution; competitor part in REQ-ECCS-021 |
| 186 | `marketing-campaign` | D13 | PLANNED | M25 | campaign files, UTM lint, consent basis per segment |
| 187 | `master-agreement-generator` | D15 | DECLINE | — | drafting agreements is legal drafting; M30 builds registers and emberdoor-legal declines to draft contracts |
| 188 | `mcp-dependency-review` | D08 | EXISTS | `plugins/emberdoor-core/skills/audit-agent-surface/SKILL.md` | MCP servers as executable configuration; also analysed in REQ-ECCX |
| 189 | `mcp-server-patterns` | D05 | EXISTS | `plugins/emberdoor-ai/skills/design-agent-tools/SKILL.md` | tool contracts, side-effect classes, validation |
| 190 | `messages-ops` | D15 | DECLINE | — | reads personal texts and one-time codes; unsafe |
| 191 | `ml-adoption-playbook` | D10 | EXISTS | `plugins/emberdoor-data/agents/ml-engineer.md` | baseline first, leakage-safe pipelines |
| 192 | `mle-workflow` | D10 | EXISTS | `plugins/emberdoor-data/agents/mlops-engineer.md` | versioning, reproducible training, monitoring, rollback |
| 193 | `module-governance` | D09 | GAP | REQ-ECCS-014 | per-module instructions and interface ownership |
| 194 | `module-regression` | D09 | GAP | REQ-ECCS-012 | regression ledger with downstream consumers and exit-code verdicts |
| 195 | `motion-advanced` | D12 | DECLINE | — | animation library guidance; outside Emberdoor's UI scope |
| 196 | `motion-foundations` | D12 | DECLINE | — | animation tokens; reduced-motion is in accessibility-engineer |
| 197 | `motion-patterns` | D12 | DECLINE | — | animation recipes; outside scope |
| 198 | `mybatis-patterns` | D10 | DECLINE | — | one Java mapper; persistence-engineer covers when to leave JPA for SQL |
| 199 | `mysql-patterns` | D10 | GAP | REQ-ECCS-018 | MySQL outside database-architect's PostgreSQL-first scope |
| 200 | `nanoclaw-repl` | D07 | DECLINE | — | ECC's own REPL product |
| 201 | `nasiko-control-plane` | D07 | DECLINE | — | experimental external CLI lifecycle |
| 202 | `nestjs-patterns` | D01 | GAP | REQ-ECCS-018 | M46 names no Node framework guidance; stack-pack content |
| 203 | `netmiko-ssh-automation` | D11 | DECLINE | — | network device automation; outside mission |
| 204 | `network-bgp-diagnostics` | D11 | DECLINE | — | routing diagnostics; outside mission |
| 205 | `network-config-validation` | D11 | DECLINE | — | router and switch config lint; outside mission (REQ-ECCS-025 limit) |
| 206 | `network-interface-health` | D11 | DECLINE | — | interface counters; outside mission |
| 207 | `nextjs-turbopack` | D01 | PLANNED | M45 | React and Next.js checks plus agent |
| 208 | `nodejs-keccak256` | D16 | DECLINE | — | Ethereum hashing trap; sector outside mission |
| 209 | `nutrient-document-processing` | D15 | DECLINE | — | one vendor document API |
| 210 | `nuxt4-patterns` | D01 | GAP | REQ-ECCS-018 | Vue/Nuxt outside the eleven stacks |
| 211 | `openclaw-persona-forge` | D07 | DECLINE | — | persona generator for another agent product; body in Chinese |
| 212 | `opensource-pipeline` | D15 | EXISTS | `plugins/emberdoor-dev/skills/secret-hygiene/SKILL.md` | sanitise before making a repository public; packaging in bootstrap-oss |
| 213 | `operator-approval-loop` | D15 | GAP | REQ-ECCS-023 | hashed drafts, epoch-keyed approvals, at-most-once delivery ledger |
| 214 | `orch-add-feature` | D04 | GAP | REQ-ECCS-010 | change-type playbook: new feature |
| 215 | `orch-build-mvp` | D04 | GAP | REQ-ECCS-010 | change-type playbook: MVP from a spec |
| 216 | `orch-change-feature` | D04 | GAP | REQ-ECCS-010 | change-type playbook: amend behaviour and its tests |
| 217 | `orch-fix-defect` | D04 | GAP | REQ-ECCS-010 | change-type playbook: failing regression test first |
| 218 | `orch-pipeline` | D04 | GAP | REQ-ECCS-010 | shared size classifier and two human gates |
| 219 | `orch-refine-code` | D04 | GAP | REQ-ECCS-010 | change-type playbook: behaviour-preserving refactor |
| 220 | `osint-investigation` | D08 | PLANNED | M35 | reconnaissance belongs inside the red-team process under the engagement gate (M34) |
| 221 | `parallel-execution-optimizer` | D04 | EXISTS | `plugins/emberdoor-core/skills/orchestrate/SKILL.md` | waves, isolated worktrees, gates between stages |
| 222 | `perl-patterns` | D01 | DECLINE | — | Perl outside the mission's stacks; revisit via REQ-ECCS-018 on demand |
| 223 | `perl-security` | D08 | DECLINE | — | Perl outside the mission's stacks |
| 224 | `perl-testing` | D02 | DECLINE | — | Perl outside the mission's stacks |
| 225 | `plan-canvas` | D04 | DECLINE | — | browser canvas for plan review; M66 office is the local viewer and stays out of gates |
| 226 | `plan-orchestrate` | D04 | GAP | REQ-ECCS-010 | plan steps mapped to the right playbook with scope carried |
| 227 | `plankton-code-quality` | D03 | GAP | REQ-ECCS-011 | write-time format and lint results feed the verify runner |
| 228 | `platform-factory` | D11 | DECLINE | — | one vendor CLI for OCI images; SBOM and provenance are in supply-chain-guardian |
| 229 | `postgres-patterns` | D10 | EXISTS | `plugins/emberdoor-dev/agents/database-architect.md` | PostgreSQL schema, indexes, RLS, EXPLAIN-driven |
| 230 | `prediction-market-oracle-research` | D16 | DECLINE | — | prediction markets; outside mission |
| 231 | `prediction-market-risk-review` | D16 | DECLINE | — | prediction markets; outside mission |
| 232 | `prisma-patterns` | D10 | GAP | REQ-ECCS-018 | ORM traps for Node stack pack |
| 233 | `product-capability` | D09 | EXISTS | `plugins/emberdoor-pmo/agents/requirements-analyst.md` | constraints, invariants and open questions before implementation; touches list in M31 |
| 234 | `product-lens` | D13 | EXISTS | `plugins/emberdoor-growth/agents/positioning-strategist.md` | validate the why, real user versus imagined |
| 235 | `production-audit` | D03 | GAP | REQ-ECCS-017 | local-evidence production readiness audit |
| 236 | `production-scheduling` | D16 | DECLINE | — | manufacturing scheduling; sector outside mission |
| 237 | `project-flow-ops` | D15 | EXISTS | `plugins/emberdoor-pmo/skills/sync-tracker/SKILL.md` | cross-tracker sync and normalisation |
| 238 | `prompt-caching-strategy` | D05 | EXISTS | `plugins/emberdoor-economics/agents/ai-cost-controller.md` | cache break-even computed from pricing.json |
| 239 | `prompt-optimizer` | D05 | DECLINE | — | rewrites the user's prompt to route to ECC assets; advisory and low value; routing quality is REQ-ECCS-001 |
| 240 | `python-patterns` | D01 | EXISTS | `plugins/emberdoor-dev/agents/python-engineer.md` | typing, packaging, async, error architecture |
| 241 | `python-testing` | D02 | EXISTS | `plugins/emberdoor-dev/agents/python-engineer.md` | pytest test design |
| 242 | `pytorch-patterns` | D10 | DECLINE | — | deep-learning training is outside emberdoor-data, whose ml-engineer is classical ML; published as a limit (REQ-ECCS-025) |
| 243 | `quality-nonconformance` | D16 | DECLINE | — | regulated manufacturing CAPA; sector (roadmap §9 medical-device and aerospace rows) |
| 244 | `quarkus-patterns` | D01 | PLANNED | M49 | Quarkus guidance under JVM beyond Spring |
| 245 | `quarkus-security` | D08 | GAP | REQ-ECCS-018 | M49 gives Quarkus version-aware guidance, not framework security checks; stack-pack content, generic review in security-review |
| 246 | `quarkus-tdd` | D02 | GAP | REQ-ECCS-018 | Quarkus test verify profile; M49 covers build checks, not tests |
| 247 | `quarkus-verification` | D03 | GAP | REQ-ECCS-011 | verify profile for Quarkus |
| 248 | `rails-patterns` | D01 | GAP | REQ-ECCS-018 | Ruby outside the eleven stacks |
| 249 | `rails-security` | D08 | GAP | REQ-ECCS-018 | framework security checks for a stack pack |
| 250 | `ralphinho-rfc-pipeline` | D04 | GAP | REQ-ECCS-015 | RFC split into a DAG with merge queue needs the loop contract's stop rules |
| 251 | `react-native-patterns` | D01 | GAP | REQ-ECCS-018 | M53 ships RN checks, not idioms |
| 252 | `react-patterns` | D01 | PLANNED | M45 | React/Next agent in emberdoor-dev |
| 253 | `react-performance` | D12 | PLANNED | M45 | M45 widens frontend-performance-engineer and perf-budget beyond Angular |
| 254 | `react-testing` | D02 | PLANNED | M45 | React agent; test boundary with e2e-engineer |
| 255 | `recsys-pipeline-architect` | D10 | DECLINE | — | recommendation pipelines; too specialised |
| 256 | `recursive-decision-ledger` | D04 | GAP | REQ-ECCS-015 | append-only trial ledger with promotion gate |
| 257 | `redis-patterns` | D10 | GAP | REQ-ECCS-018 | Redis outside database-architect scope |
| 258 | `regex-vs-llm-structured-text` | D05 | DECLINE | — | single design heuristic; prompt-engineer covers schema-constrained output |
| 259 | `remotion-video-creation` | D14 | DECLINE | — | video in React; outside mission |
| 260 | `repo-scan` | D07 | DECLINE | — | bootstrap pointer to an external tool installed from a pinned commit |
| 261 | `research-ops` | D17 | GAP | REQ-ECCS-020 | current-state research with evidence |
| 262 | `returns-reverse-logistics` | D16 | DECLINE | — | returns operations; sector outside mission |
| 263 | `roundhouse-x402` | D16 | DECLINE | — | paid agent services settled on chain; unsafe and outside mission |
| 264 | `rules-distill` | D06 | GAP | REQ-ECCS-014 | principles found in two or more assets proposed as rules after review (M09 rule: never automatic) |
| 265 | `rust-patterns` | D01 | GAP | REQ-ECCS-018 | Rust outside the eleven stacks |
| 266 | `rust-testing` | D02 | GAP | REQ-ECCS-018 | cargo test verify profile |
| 267 | `safety-guard` | D03 | EXISTS | `plugins/emberdoor-core/hooks/guard-bash.mjs` | destructive command rules and protected paths, fail-closed; also analysed in REQ-ECCX |
| 268 | `santa-method` | D04 | EXISTS | `plugins/emberdoor-research/agents/evidence-verifier.md` | independent refutation before output ships; audit-sweep verifies every finding |
| 269 | `scientific-db-openalex-database` | D17 | GAP | REQ-ECCS-020 | scholarly source adapter with reproducible search log |
| 270 | `scientific-db-pubmed-database` | D17 | GAP | REQ-ECCS-020 | biomedical literature adapter |
| 271 | `scientific-db-uspto-database` | D17 | GAP | REQ-ECCS-020 | patent and trademark record lookup |
| 272 | `scientific-pkg-gget` | D16 | DECLINE | — | genomics queries; outside mission |
| 273 | `scientific-thinking-literature-review` | D17 | GAP | REQ-ECCS-020 | systematic review with inclusion criteria and search log |
| 274 | `scientific-thinking-scholar-evaluation` | D17 | GAP | REQ-ECCS-020 | whole-document scholarly evaluation; evidence-verifier takes one claim at a time |
| 275 | `search-first` | D09 | GAP | REQ-ECCS-008 | search dependencies, registries and existing assets before writing code |
| 276 | `security-bounty-hunter` | D08 | PLANNED | M35 | offensive hunting only under the engagement gate (M34) and the red-team process; also in REQ-ECCX |
| 277 | `security-review` | D08 | EXISTS | `plugins/emberdoor-dev/skills/security-review/SKILL.md` | ASVS-mapped review with verification gate; name collides with Emberdoor and the built-in (REQ-ECCS-001) |
| 278 | `security-scan` | D08 | EXISTS | `plugins/emberdoor-core/skills/audit-agent-surface/SKILL.md` | configuration as attack surface; the AgentShield scanner is analysed in REQ-ECCX |
| 279 | `seo` | D12 | PLANNED | M25 | SEO lint on built HTML under marketing |
| 280 | `short-video-distribution` | D13 | PLANNED | M26 | per-platform limits and confirmed publishing |
| 281 | `skill-comply` | D07 | GAP | REQ-ECCS-005 | measure whether an asset changes behaviour under supportive, neutral and competing prompts |
| 282 | `skill-host-compat` | D07 | DECLINE | — | lints copies for other harnesses; multi-harness deferred (roadmap §9, D24) |
| 283 | `skill-scout` | D07 | GAP | REQ-ECCS-008 | search installed and marketplace assets before creating one |
| 284 | `skill-stocktake` | D07 | GAP | REQ-ECCS-006 | periodic quality audit of the installed catalogue |
| 285 | `social-graph-ranker` | D13 | DECLINE | — | ranks people for warm intros; privacy exposure |
| 286 | `social-publisher` | D13 | PLANNED | M26 | publishing through Tier 2 only, never without confirmation |
| 287 | `springboot-patterns` | D01 | EXISTS | `plugins/emberdoor-dev/agents/spring-engineer.md` | Spring Boot 3 structure and transactions |
| 288 | `springboot-security` | D08 | EXISTS | `plugins/emberdoor-dev/skills/security-review/SKILL.md` | ASVS review; identity in identity-engineer, headers in harden-headers |
| 289 | `springboot-tdd` | D02 | EXISTS | `plugins/emberdoor-dev/skills/spring-endpoint/SKILL.md` | endpoint with Testcontainers integration test |
| 290 | `springboot-verification` | D03 | GAP | REQ-ECCS-011 | Maven/Gradle verify profile feeding the runner |
| 291 | `story-lifecycle` | D15 | DECLINE | — | a file-based tracker would be a fifth provider; Emberdoor works against the real tracker (tracker-operator, run-sprint) |
| 292 | `strategic-compact` | D06 | EXISTS | `plugins/emberdoor-core/hooks/precompact-persist.mjs` | state persisted before compaction by the PreCompact hook |
| 293 | `swift-actor-persistence` | D01 | GAP | REQ-ECCS-018 | M52 ships iOS checks, not Swift idioms |
| 294 | `swift-concurrency-6-2` | D01 | GAP | REQ-ECCS-018 | version-specific Swift guidance with a dated fact |
| 295 | `swift-protocol-di-testing` | D02 | GAP | REQ-ECCS-018 | Swift test profile |
| 296 | `swiftui-patterns` | D01 | GAP | REQ-ECCS-018 | SwiftUI idioms for an iOS stack pack |
| 297 | `taste-application` | D14 | DECLINE | — | generative video; outside mission |
| 298 | `taste-distillation` | D14 | DECLINE | — | style packs from video; outside mission |
| 299 | `taste` | D14 | DECLINE | — | music-video aesthetics; outside mission |
| 300 | `tasteforge-video` | D14 | DECLINE | — | multimodal asset workflow; outside mission |
| 301 | `tdd-workflow` | D02 | GAP | REQ-ECCS-010 | test-first is absorbed from superpowers (REQ-SP, research/parity-superpowers); here it is the implement phase of every playbook |
| 302 | `team-agent-orchestration` | D04 | EXISTS | `plugins/emberdoor-core/agents/emberdoor-orchestrator.md` | work items with owners, isolation and merge gates |
| 303 | `team-builder` | D04 | DECLINE | — | user picks personas for one prompt; Emberdoor routes by description and playbook |
| 304 | `terminal-opener` | D07 | DECLINE | — | opens terminal windows; harness convenience |
| 305 | `terminal-ops` | D03 | EXISTS | `plugins/emberdoor-core/hooks/stop-verify.mjs` | proof of what was executed before claiming success |
| 306 | `terraform-patterns` | D11 | EXISTS | `plugins/emberdoor-ops/agents/iac-engineer.md` | module boundaries, remote state, plan discipline |
| 307 | `test-collaboration` | D02 | GAP | REQ-ECCS-026 | test registry linking requirements, rules and defects to stable ids and evidence |
| 308 | `tinystruct-patterns` | D01 | DECLINE | — | one small Java framework |
| 309 | `token-budget-advisor` | D06 | DECLINE | — | asks the user to pick a response length; M88 measures overhead instead |
| 310 | `token-card` | D06 | DECLINE | — | usage badge committed to the repository; vanity |
| 311 | `typescript-patterns` | D01 | GAP | REQ-ECCS-018 | M46 checks tsconfig strict; idioms belong in the Node/TS stack pack |
| 312 | `ui-canvas` | D12 | GAP | REQ-ECCS-029 | human edits a mockup in a local canvas; fold into visual review |
| 313 | `ui-demo` | D14 | DECLINE | — | demo video recording; M86 is Emberdoor's own demo, not a user feature |
| 314 | `ui-to-vue` | D12 | DECLINE | — | screenshot to Vue conversion through a third-party API key |
| 315 | `uncloud` | D11 | DECLINE | — | one small cluster tool |
| 316 | `unified-memory` | D06 | EXISTS | `plugins/emberdoor-core/skills/handoff/SKILL.md` | handoff between agents and sessions; cross-harness vault deferred with multi-harness |
| 317 | `unified-notifications-ops` | D15 | EXISTS | `plugins/emberdoor-pmo/agents/slack-operator.md` | which events deserve a message; alert fatigue measured |
| 318 | `verification-loop` | D03 | GAP | REQ-ECCS-011 | build, types, lint, tests, security and diff as one stack-aware runner |
| 319 | `video-editing` | D14 | DECLINE | — | video editing pipeline; outside mission |
| 320 | `videodb` | D14 | DECLINE | — | vendor video SDK; outside mission |
| 321 | `visa-doc-translate` | D15 | DECLINE | — | personal document OCR and translation; outside mission |
| 322 | `vite-patterns` | D01 | GAP | REQ-ECCS-018 | build tool guidance belongs in the frontend stack pack |
| 323 | `vue-patterns` | D01 | GAP | REQ-ECCS-018 | Vue outside the eleven stacks |
| 324 | `web-perimeter-owasp-2025-audit` | D08 | PLANNED | M35 | probing a live perimeter is red-team work behind the M34 engagement gate; also in REQ-ECCX |
| 325 | `windows-desktop-e2e` | D02 | DECLINE | — | native Windows desktop UI automation; no desktop stack in mission |
| 326 | `workspace-surface-audit` | D07 | GAP | REQ-ECCS-004 | recommend which assets fit this workspace from evidence |
| 327 | `x-api` | D13 | PLANNED | M26 | publishing only through Tier 2 with confirmation and a ledger row; per-channel limits from config |
| 328 | `yoruba-localization-testing` | D12 | GAP | REQ-ECCS-019 | diacritics, normalisation and fallback checks in locale testing |
