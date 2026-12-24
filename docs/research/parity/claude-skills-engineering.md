# Parity research: alirezarezvani/claude-skills, engineering slice

> Requirements analysis of the engineering half of the catalogue the maintainer calls "the 410".
> The README at the analysed commit claims 434 skills. Requirement prefix: **REQ-K410E**.

## 1. Header

| Field | Value |
|---|---|
| Source | `alirezarezvani/claude-skills`, read from the local marketplace clone `~/.claude/plugins/marketplaces/claude-code-skills` |
| Licence | MIT (repository `LICENSE`). The vendored `loop-library/` carries its own MIT licence (Forward Future) |
| Commit | `ea7b5ab` ("Merge pull request #1171 from alirezarezvani/dev"), checked with `git log --oneline -1` |
| Date of analysis | 2026-12-08 |
| Analyst | `emberdoor-pmo:requirements-analyst` (agent), for the maintainer |
| Slice | `engineering/` and `engineering-team/` skills (`k410-skills.eng.tsv`), **all** root agents (`k410-agents.tsv`), **all** root commands (`k410-commands.tsv`), and the repository machinery: `agent-launcher/`, `orchestration/`, `loop-library/`, `standards/`, `templates/`, `audit/`, `scripts/`, `VERIFIED.md`, and the multi-harness distribution |
| Sibling document | the business, marketing, C-level, compliance and product slice is analysed by another agent (`k410-skills.biz.tsv`); rows here that belong to that slice carry a cross-reference only |
| Overlap register | ECC 2.2.3 (`ecc-skills.tsv`, 328 rows) and superpowers 7.0.2 (`sp-skills.tsv`) were consulted by name, so a requirement is not raised twice. Each requirement in §4 has an **Overlaps** line |
| Copying rule | No source text is reproduced. Behaviour is described in Emberdoor's own words; skill, agent and script names are used as identifiers |

### 1.1 Counts, taken by command

| What | Command (at `ea7b5ab`) | Result |
|---|---|---|
| Skills in the whole repository, mirrors excluded | `find . -name SKILL.md \| grep -Ev "$X" \| wc -l` with `X='^\./(\.git\|\.codex\|\.codex-plugin\|\.gemini\|\.hermes\|\.vibe\|docs\|audit\|node_modules\|\.github\|\.claude)/'` | **434** (matches the README) |
| Agents in the whole repository | same filter, `-path '*/agents/*' -name '*.md'`, `CLAUDE.md` and `README.md` excluded | **137** |
| Commands in the whole repository | same filter, `-path '*/commands/*'` | **188** |
| Engineering skills in this slice | `wc -l k410-skills.eng.tsv` | **164** (153 distinct directories, plus 11 byte-identical duplicate pairs; `diff -rq` finds no difference in any pair) |
| Root agents in this slice | `wc -l k410-agents.tsv` | **35** rows (31 agent files plus `CLAUDE.md`, `personas/README.md` and `personas/TEMPLATE.md`, which are not agents and are declined as such) |
| Root commands in this slice | `wc -l k410-commands.tsv` | **39** |
| Target harnesses besides Claude Code | `TOOLS=` in `scripts/convert.sh` (7: antigravity, cursor, aider, kilocode, windsurf, opencode, augment) plus the dedicated scripts for Codex, Gemini CLI, OpenClaw, Hermes and Mistral Vibe (5) | **12**, as the README says. A 13th (Codebuff, `scripts/sync-codebuff-skills.py`) has tooling but is not advertised |
| Items given a verdict in this document | Appendix A, recounted by the command in §3 | **328** (164 skills, 35 agent rows, 39 commands, 90 machinery and harness rows) |
| Skills with a published trigger measurement | `audit/verified-tier/trigger_results.json`, `len(skills)` | **389** measured: 152 FIRES, 204 FLAKY, 20 SILENT, 9 PLUGIN_ONLY, 4 COMMAND_ONLY |
| Of which in this slice | same file, filtered to `engineering*` | **148** measured: 51 FIRES, 82 FLAKY, 12 SILENT, 2 COMMAND_ONLY, 1 PLUGIN_ONLY |

Verdict totals for the inventory are in §3 and are recomputed from the appendix tables by command
before every commit.

## 2. How the source works

### 2.1 Architecture in one paragraph

The repository is a single Claude Code **marketplace** of about 121 plugins (`.claude-plugin/marketplace.json`).
Each domain directory (`engineering/`, `engineering-team/`, `marketing-skill/`, ...) is both an
umbrella plugin and a parent of smaller plugins. A skill is a `SKILL.md` with `name` and
`description` frontmatter, an optional `scripts/` folder of standard-library Python tools (the repo
counts 871), `references/` loaded on demand, and `assets/`. Agents (`agents/<domain>/cs-*.md`) are
orchestrators that tell the model which scripts and references of which skills to use; personas
(`agents/personas/*.md`) are tone-and-priorities prompts. Commands are thin slash wrappers. Several
skills are **published twice** (once as a standalone plugin under `engineering/<name>/skills/<name>/`
and once inside the umbrella `engineering/skills/<name>/`); CI (`check_dual_publish.py`, gate G4)
keeps the two copies byte-identical.

### 2.2 How a skill is activated

There are four routes, and the repository measures two of them.

1. **Description matching by the model.** Claude Code lists every installed skill's name and
   description; the model decides to call the `Skill` tool. This is the default route and the one
   the trigger evals measure.
2. **Slash invocation.** Every plugin skill is also `/<plugin>:<skill>`; commands are explicit
   slash entry points. Skills marked `disable-model-invocation` are measured as COMMAND_ONLY.
3. **A prompt-time hint hook.** Twelve plugins ship a byte-identical `hooks/skill_router.py`
   registered on `UserPromptSubmit`. It matches the prompt against hand-written regular expressions
   in `hooks/skill_routes.json` and, on a match, adds one line naming the skill. It never blocks,
   fails open, emits at most one hint per plugin per prompt and each skill at most once per session,
   skips prompts beginning with `/`, makes no network or model call, costs about 30 ms, and is
   switched off with `SKILL_ROUTER=0` or a per-plugin variable. `scripts/check_skill_router.py`
   (blocking in CI) checks that every copy is identical, that every route names a skill the plugin
   ships, and that every pattern compiles.
4. **Agents and orchestrators** that name skills in their body. Nothing measures whether an agent
   is chosen for a plain-words request.

### 2.3 The trigger-testing method (VERIFIED.md and the trigger gate)

This is the strongest idea in the repository and the main requirement candidate for Emberdoor, so it
is described in full.

**What is measured.** Whether a skill *loads* when a user describes the task in their own words
without naming the skill, and whether it stays quiet on a near-miss request. It does not measure
whether the skill then helps; that is a separate behaviour eval (six cases).

**The run.** One trial is a headless `claude -p <prompt>` with only the skill's own plugin loaded
(`--plugin-dir`), `--max-turns 2`, in an empty temporary folder, with a throwaway configuration
directory so that no user plugin, no `CLAUDE.md` and no memory leaks in. The transcript is parsed:
the trial "fired" if it contains a `Skill` tool call for exactly that skill. A call to a sibling
skill or command of the same plugin is counted separately (PLUGIN_ONLY), because it usually means
the plugin routed the request correctly to a neighbour. Hooks are disabled in these runs.

**The cases.** Each skill has two positive prompts and one near-miss prompt in
`scripts/evals/cases/trigger_cases.json` (the tuning set) and a second, independent pair in
`heldout_cases.json`. Cases are drafted by a model from the description (`generate_trigger_cases.py`,
marked `origin: generated`), hand-written during an earlier audit (`origin: v2.14-audit`) or
corrected by a person (`origin: reviewed`). The rule for a good near miss is that it must be close
to the skill's job but outside what its description claims.

**The verdicts.** FIRES: every positive trial loaded that exact skill and the near miss loaded
nothing. FLAKY: some positives loaded it. SILENT: none did. PLUGIN_ONLY: only a sibling loaded.
COMMAND_ONLY: the skill cannot be model-invoked. `VERIFIED.md` is **generated** from
`audit/verified-tier/trigger_results.json` by `scripts/build_verified_tier.py`, which also has a
`--check` mode that fails when the page is stale or names a skill that no longer exists. The page
states the Claude Code version (2.1.317), the model (`sonnet`), the three measurement campaigns
(2026-11-03: a sweep with one run per prompt, a held-out run on rewritten descriptions, and a
"blind" run with two runs per prompt), and that two prompts per skill is a small sample.

**The pull-request gate** (`.github/workflows/trigger-gate.yml`, `scripts/evals/trigger_gate.py`).
It runs only for skills whose **name or description** changed, or new skills, because the listing is
all the model sees when choosing; a body-only edit finishes with no model call. For each such skill
it runs the base-branch description and the new description **in the same job** (so a model or CLI
change moves both arms), two runs per prompt per arm, with the prompts taken from the **base
branch's** held-out file, so a pull request cannot edit its own exam. A failing skill is re-run once
and judged on the pooled trials. Verdicts: PASS; REGRESSED (fires more than a set number of points
less often than the base, default 25); BELOW_FLOOR (a new skill under a minimum rate, default 50%,
justified as optimistic because its exam is drafted from its own new description; the library's
held-out median after a rewrite was 38%); FALSE_FIRE (fired on the near miss at least once);
NOT_MEASURED (errored, or past the skill or dollar cap; explicitly **not** a pass). The gate was
validated on four planted changes (reword PASS, vague REGRESSED, widened FALSE_FIRE, new skill PASS)
for USD 5.59 according to the evals README. Fork pull requests are skipped, because secrets are
withheld and running a stranger's plugin beside a token is unsafe.

**Cost model and rotation.** The README measures about USD 0.08 per trigger trial with one plugin
loaded and USD 0.15 with all plugins, and prices a full sweep (384 skills x 3 prompts x 2 runs) at
about USD 185. The nightly job therefore rotates 15 skills a night, capped at USD 10, covering the
library every 26 nights, and passes `--max-budget-usd` to every run. Results are committed to an
`eval-results` branch with a scoreboard that flags a skill that used to fire and stopped, or a new
false fire. (These dollar figures are the source's statements; this document did not re-measure
them.)

**The silent-skills follow-up** (`audit/silent-skill-triggers-2026-11/README.md`). After two rounds
of description rewrites, about twenty skills still never loaded: on their prompts the model
answered from its own knowledge. The authors concluded wording was not the lever and added the
prompt-hint hook of §2.2. Offline (router alone), hinted positive prompts rose from 22/42 to 36/42
on the tuning set but only 20/42 to 21/42 on the held-out set. Live, with the real CLI, the skill
loaded in 2/84 positive trials with the hook off and 24/84 with it on, with 0/21 near-miss loads in
both arms; when a hint fired the skill loaded 24 of 34 times. Rewording the hint so that it asked the model to load the skill before answering **and before asking
the user for missing input** moved 19/84 to 24/84.

**What the method gets right**, and what Emberdoor should take from it:

- it tests the *real* harness end to end, in isolation, instead of reading descriptions;
- the exam is held out from the change under test and fixed on the base branch;
- base and candidate run in the same job, so drift in the model cancels out;
- "not measured" is a failure, never a silent pass;
- every published claim names the harness version, the model, the date and the sample size;
- it costs money, and the cost is measured, capped and rotated rather than ignored;
- the follow-up measured its own fix with a hook-off control arm.

**What it gets wrong or leaves open** (carried into §6):

- Two positive prompts and one or two runs cannot separate FIRES from FLAKY with any confidence; no
  interval is reported. A "Verified" skill can be one that fired 2 of 2 times.
- The trigger gate runs with hooks off, so the hint-hook fix is not measured by the gate that
  guards descriptions.
- Agents and commands are not measured at all, so "which agent does the model delegate to" is
  untested.
- Cases are mostly model-drafted from the same description they test; only some are reviewed.
- Only `claude-review` is a required status check in `.github/branch-protection-config.json`; the
  trigger gate and the other "blocking" gates fail their job but do not by themselves stop a merge,
  and the gate passes when no token is set and has an override label.
- Other harnesses are tested only for *listing* the skills, never for loading them, while the
  README's headline, which says loading from plain-words requests is tested, reads as if it covered
  them.
- The live silent-skill numbers come from raw data under `audits/` that is not in the repository.

### 2.4 Validation machinery other than triggers

Blocking CI gates in `ci-quality-gate.yml` (numbered G1 to G15 by the repository): paths named in
skills and agents exist (G1, `check_paths.py`); headline counts are recomputed from the tree and
must match README, `CLAUDE.md`, marketplace and docs (G3, `derive_counters.py`); duplicate copies
are byte-identical (G4); retired model ids are rejected (G7, `check_model_freshness.py`); every
Python tool exits 0 on `--help` within 15 s (G8, `smoke_scripts.py`); tools that offer JSON output
print valid JSON in a `--sample` mode, with a grandfather list that may only shrink (G9); frontmatter
parses as YAML with the required keys (G10; descriptions over 1,536 characters only warn without
`--strict`); a plugin whose files changed must bump its version (G11); each plugin's listing size
(name plus description capped at 1,536, plus model-invocable commands) may not exceed its line in
`listing_budget_baseline.txt`, new plugins capped at 6,000 characters (G12; the 30,000-character
library total is printed but never fails); committed harness mirrors equal a fresh regeneration
(G13); the docs site builds strictly with no hard-coded counts (G14). Also blocking: skill names
must not collide with Claude Code built-ins (`check_skill_names.py`) and command references must
name a real plugin (`check_command_refs.py`). Advisory or manual only: `audit_skills.py` (always
exits 0), `review-new-skills.sh` (calls validator paths that no longer exist at this commit), the
Tessl quality score (enforced only when a repository variable is set), the dependency audit and
the link check (both end in `|| true`).

### 2.5 Multi-harness distribution

| Harness | What it receives | Generated or committed | CI |
|---|---|---|---|
| Antigravity | `SKILL.md` with name and description plus three invented fields; supporting folders copied | generated by `convert.sh` | none |
| Cursor | one `.mdc` rule per skill, description only, empty globs, not always applied; **no supporting folders** | generated | none |
| Aider | one concatenated conventions file of every skill (the docs estimate about 41K lines), loaded always | generated | none |
| Kilo Code | one rule per skill with **no frontmatter**, so nothing to match on | generated | none |
| Windsurf, OpenCode, Augment | `SKILL.md` with name and description, folders copied (Augment's docs describe a different layout than the script writes) | generated | none |
| Codex | skill folders by link plus a `skills-index.json` (433 entries, 28 duplicate names); installer copies into the Codex home | committed links | install smoke in a fresh home, listing only |
| Gemini CLI | skill folders by link; root agents and most root commands are also linked in **as if they were skills**, keeping Claude-only fields | committed | listing of the committed mirror; the installer itself is not run |
| Hermes, Mistral Vibe | links, no conversion; the committed Vibe mirror uses a nested layout Vibe does not discover by default | committed | fresh sync into a temporary home |
| OpenClaw | links into its workspace; the scan also picks up mirror copies and a test fixture | not mirrored | none |
| Codebuff (not advertised) | wraps the Vibe sync | — | none |

Common facts: only `SKILL.md` content travels. **Agents, commands, hooks and plugin manifests
reach no other harness**, so every hook-based behaviour (the security write hook, the prompt-hint
router, memory hooks) and every subagent orchestrator exists only on Claude Code. Two harness pages
(Hermes, Vibe) carry an honest "what works" table; the README and the install guide carry no
equivalent statement for the other ten. Install checks pin the CLI versions and also run weekly on
the latest versions, with model credentials stripped, so they prove a skill is *listed*, never
that it *loads*.

### 2.6 The other repository directories

- **`agent-launcher/`** scaffolds hosted ("managed") agents in the user's own Anthropic account
  through six phases (orchestrator, interview, stage-launch, grade-iterate, run-without-you,
  wrap-up). It never calls the API itself: it writes payloads and a resumable `curl` script that the
  user runs with their own key, and validates payloads with scripts that exit non-zero on limits and
  on a leaked key prefix. The grading loop (rubric, at most 20 iterations, terminal states
  satisfied / max iterations / failed / interrupted) runs inside the hosted service. Its six skills
  sit in the business inventory (`k410-skills.biz.tsv`), so they are not counted again here.
- **`orchestration/ORCHESTRATION.md`** is a prose protocol: persona chooses *who*, skills choose
  *how*, task agents choose *what*; four patterns (solo sprint, domain deep-dive, multi-agent
  handoff, skill chain); a free-text handoff block. Nothing is validated; its skill count is stale.
- **`loop-library/`** is a vendored copy of an external MIT loop catalogue. It holds no loops
  locally; it reads a live web catalogue and must say so when it cannot. Its value is the
  **loop-termination contract**: every loop names its end states (success, clean no-op, blocked,
  approval required, exhausted, stagnated), and an error or an exhausted budget is never reported
  as success. It refuses to invent budgets and uses a user-supplied limit or a no-progress stop.
- **`standards/`** (communication, documentation, git, quality, security) states rules as
  "Required", but no hook or CI job enforces any of them, and the repository's own root
  `CLAUDE.md` (908 lines) breaks its 200-line documentation rule.
- **`templates/`** defines the agent shape (a `cs-` name, a "use when" description with an example,
  at least three workflows, success metrics). Newer agents do not follow it.
- **`audit/`** holds eight dated audits: a 324-skill rubric audit that found eleven correctness
  defects (newgen-2026-06); two "agentic readiness" rubric audits that score goal intake,
  decomposition, deterministic execution, verification, loop discipline and close-out, and found
  loop discipline to be the library-wide gap (engineering-agentic-2026-07, pm-product-agentic-2026-07);
  a productivity audit; an adopt-the-idea-not-the-package assessment of an external human-review
  tool (human-review-2026-08); a pull-request stream triage; the verified tier; and the silent
  triggers record.

### 2.7 Enforced versus advised

| Mechanism | Enforced how | Advisory only |
|---|---|---|
| Trigger gate | fails the job on REGRESSED, BELOW_FLOOR, FALSE_FIRE, NOT_MEASURED | not a required check; override label; passes without a token; forks skipped |
| `VERIFIED.md` | generated, `--check` for staleness | sample size too small for the word "verified" |
| Prompt-hint router | copies byte-identical, routes compile (CI) | hint only; the model may ignore it (10 of 34 hinted trials did) |
| security-guidance hook | `PreToolUse` on Write/Edit exits 2 on the first match per file and rule per session | substring patterns; repeats allowed; off by variable |
| Script-backed skills (agent-harness, agent-regression-evals, agent-run-forensics, human-gate, commit-craft, coding-agent-rollout, memory-engineering, spec-driven-workflow, tc-tracker, skill-tester) | exit codes block **if the model runs the script** | nothing forces the model to run it |
| Prose-only skills (karpathy-coder gate, focused-fix, strict-api, zero-hallucination-coder, minimalist, self-eval, adversarial-reviewer, grill-me) | — | entirely advisory |
| `standards/` | — | entirely advisory despite "Required" |
| Multi-harness | mirror freshness and listing smoke for 4 of 12 harnesses | loading on other harnesses is untested and unstated |

The pattern matters for Emberdoor: the source **measures** activation well but **enforces** behaviour
almost nowhere outside one write hook. Emberdoor is the mirror image: it enforces with hooks
(`stop-verify`, `guard-write`, `guard-bash`, `subagent-firewall`) but has never measured whether its
own skills and agents are chosen. The requirements below take the measurement and keep the
enforcement.

## 3. Inventory and verdicts

Every inventory row has exactly one verdict, in Appendix A. The appendix is generated by a script
from the four inventory files and the four verdict files; the totals below are computed by the same
script, not typed.

| Inventory | Items | EXISTS | PLANNED | GAP | DECLINE |
|---|---|---|---|---|---|
| Engineering skills | 164 | 71 | 5 | 42 | 46 |
| Root agents | 35 | 11 | 0 | 1 | 23 |
| Root commands | 39 | 18 | 1 | 7 | 13 |
| Machinery and harnesses | 90 | 21 | 0 | 37 | 32 |
| **Total** | **328** | **121** | **6** | **87** | **114** |

Recount from this file: `for v in EXISTS PLANNED GAP DECLINE; do printf "$v "; grep -c "| \*\*$v\*\* |" docs/research/parity/claude-skills-engineering.md; done`


### 3.1 How the verdicts were decided

- **EXISTS** cites the Emberdoor file that does the job today. Where the Emberdoor asset covers the
  intent but not every feature of the source item, the residual is named in the Reason column or
  in §6, and is not silently treated as covered.
- **PLANNED** cites a milestone whose scope or outcome text was read for this document (M25, M35,
  M36, M39, M52, M54 in `ROADMAP.integration.md`). Business-slice items whose
  milestone only plans a lint check, not the source's workflow, were moved to DECLINE with a
  pointer to the sibling document.
- **GAP** references one requirement in §4. Several rows reference the same requirement: the brief
  asks for requirements per domain gap, not per item.
- **DECLINE** gives one of the brief's reasons. Three reasons recur, and each rests on a recorded
  Emberdoor decision rather than on taste:
  1. **Personas** ("senior X", named-person reviewers, persona agents). Emberdoor's evidence review
     (`ROADMAP.integration.md` §4.1) keeps structured reframing and discards personas and
     "act as a world-class ..." prompts as a strong negative for accuracy, unanchored self-critique
     as a strong negative, and multi-agent debate by default as a moderate negative.
  2. **Automatic self-modification** from logged sessions (`skillopt-sleep`, auto-promotion of
     learnings). §9 of the roadmap defers automatic skills learned from logged prompts as a privacy
     and injection risk; corrections stay reviewed candidates (M09).
  3. **Beyond the planning horizon or outside the mission**: stacks with no milestone (C++, embedded,
     computer vision, game prototyping), vendor wrappers with no Emberdoor owner (Workspace, M365,
     Snowflake, Stripe, BrowserStack, TestRail), and personal-productivity tools (LLM wiki, coaching,
     tone).
- **Duplicates.** The 11 duplicate skill pairs are byte-identical (`diff -rq`), so each copy carries
  the same verdict as its twin and says so.
- **ECC and superpowers overlap.** Where an ECC skill of the same purpose exists (`code-tour`,
  `codebase-onboarding`, `git-workflow`, `conventional-commit-review`), the row is declined as owned
  by the ECC parity analysis. Where Emberdoor needs something the ECC or superpowers analyses may also
  raise, the requirement here is written to own only the measurable part, and its **Overlaps** line
  names the other item, so the roadmap can merge rather than duplicate.

### 3.2 What the trigger data says about this slice

Of the 148 engineering skills the source measured, 51 loaded on every prompt (34%), 82 loaded on some
(55%), 12 on none, and 3 are command-only or sibling-only (source data, `trigger_results.json`). The
skills that fire reliably are mostly narrow, named-artefact skills (`helm-chart-builder`,
`mcp-server-builder`, `i18n-localization`, `human-gate`). The ones that stay silent are the broad
"senior X" personas (`senior-backend`, `senior-frontend`, `senior-devops`, `senior-secops`,
`senior-data-scientist`), `tdd-guide`, `self-eval` and `minimalist`: requests in those areas are
ones the model believes it can answer without help. Two lessons carry over to Emberdoor: a description
that names a concrete artefact and a concrete trigger beats one that names a role, and a capability
the model thinks it already has will not be loaded by description alone; it needs a gate or a hint.

## 4. Requirements

Priorities: **P0** = must (Emberdoor's headline is weaker without it), **P1** = should, **P2** = could.
`must` items are 4 of 27 (15%), inside the 60% cap. Every requirement is "proposed, not decided"
for ordering (brief). Numbers in acceptance criteria are either an existing Emberdoor convention
(cited) or are left to the maintainer in §7; where the source uses a number, it is reported as the
source's, never adopted silently. Commands are Node standard library, matching the kernel rule.

Requirement owner for every item: **the maintainer** (Federico Calò) decides satisfaction; agents
named under each proposed home build it.

### 4.A Activation assurance: does the asset load when the user asks in plain words?

#### REQ-K410E-001 · Activation eval runner for Emberdoor skills and agents

- **Derives from:** `scripts/evals/run_evals.py`, `common.py`, `inventory.py`,
  `generate_trigger_cases.py`, `scripts/evals/cases/`, the `VERIFIED.md` method (§2.3).
- **User problem:** a user who installs an Emberdoor plugin cannot tell whether a skill or agent will
  ever be chosen when they describe their task in their own words, so an installed asset can sit
  unused while the README implies it works.
- **Requirement:** Emberdoor ships `evals/activation/`, a runner that, for each model-invocable skill
  and each agent, starts the real Claude Code CLI headless in an empty temporary project with a
  throwaway configuration directory and only the asset's own plugin enabled, sends plain-words
  positive prompts and near-miss prompts, and parses the transcript: a skill fires when a `Skill`
  call names it; an agent fires when an `Agent` call names its `subagent_type`. Per asset it reports
  FIRES / FLAKY / SILENT / SIBLING (a neighbour in the same plugin fired) / COMMAND_ONLY, with
  k of n and a Wilson 95% interval.
- **How it improves on the source:** agents are measured, not only skills; every rate carries an
  interval instead of "2 of 2 = verified"; each case records `origin: generated | reviewed` and the
  report prints the share of reviewed cases; two arms (hooks off, hooks on) so prompt-time hints
  (REQ-004) are measured by the same runner; dry run by default, cost envelope priced from
  `.emberdoor/economics/pricing.json` or printed as `UNPRICED`, and `--execute` refused until the
  maintainer's approval is a `decision` fact, exactly as M83 and M84 already require.
- **Configuration surface:** `--assets <glob>`, `--trials <n>` per prompt, `--arm hooks-off|hooks-on|both`,
  `--model`, `--budget-usd`, `--rotate <n>` (assets per run), `--execute`.
- **Acceptance criteria:**
  1. Given a case file and the shipped asset list, when `node evals/activation/inventory.mjs` runs,
     then it prints `covered/total` and exits 1 if any shipped model-invocable skill or agent has no
     case.
  2. Given no `--execute`, when `node evals/activation/run.mjs --assets 'emberdoor-pmo:*'` runs, then it
     spawns no CLI process (a test asserts zero spawns) and prints the trial count and a cost figure
     or `UNPRICED`.
  3. Given a recorded transcript fixture containing a `Skill` call for `emberdoor-pmo:write-requirements`,
     when the parser runs, then exactly that asset is counted as fired; given a fixture with no such
     call, then it is not; given an `Agent` call with `subagent_type: emberdoor-pmo:backlog-manager`,
     then that agent is counted. (`node --test` over fixtures.)
  4. Given `--execute` without a `decision` fact approving the printed envelope, when run, then it
     exits non-zero before any spawn.
  5. Given a completed run, when the report is written under `evals/runs/`, then every asset row has
     k, n, a Wilson 95% interval, the Claude Code version, the model id, the date, and the counts of
     generated and reviewed cases.
- **Proposed home:** `evals/activation/` and `scripts/` (kernel tooling, no runtime dependency);
  owner agent `emberdoor-ai:llm-evaluator`. Natural slot: Track V, beside M83/M84, because M89's
  "published limits" cannot be honest about assets nobody has measured.
- **Dependencies:** none. Feeds 002, 003, 004, 005, 008, 009, 018.
- **Overlaps:** ECC `agent-eval`, `eval-harness`, `skill-health`; superpowers `writing-skills`
  (pressure-testing skills). None of them measures activation of the real CLI with a near-miss arm.
- **Priority:** P0, because every other claim about an asset assumes it is loaded.

#### REQ-K410E-002 · Description-change gate on pull requests

- **Derives from:** `scripts/evals/trigger_gate.py`, `.github/workflows/trigger-gate.yml`.
- **User problem:** a well-meant rewording of a skill or agent description can stop it from ever
  loading, and nobody notices until a user does.
- **Requirement:** on a pull request that changes an asset's `name` or `description` (or adds an
  asset), CI runs REQ-001 on those assets only, with the base-branch description and the new one in
  the same job, using the held-out cases read **from the merge base**, and fails on REGRESSED,
  BELOW_FLOOR, FALSE_FIRE and NOT_MEASURED. A body-only change plans zero trials.
- **How it improves on the source:** the check is a **required** status check (the source's is not);
  an override is a `decision` fact naming the pull request and the reason, not a label anyone can
  add; NOT_MEASURED blocks even when the token is missing (the source passes without a token);
  thresholds are configuration with no default adopted until the maintainer sets them (§7 Q1).
- **Configuration surface:** `activationGate.minRate`, `activationGate.maxDrop`,
  `activationGate.maxAssets`, `activationGate.budgetUsd`, `activationGate.enforce` (`warn` | `block`).
- **Acceptance criteria:**
  1. Given a diff that changes only the body of a `SKILL.md`, when `node evals/activation/gate.mjs --base origin/main --plan`
     runs, then it prints `0 assets to measure` and exits 0.
  2. Given a diff that changes a description, when `--plan` runs, then it lists that asset with a
     base arm and a head arm.
  3. Given a head commit that also edits the held-out case file, when the gate reads cases, then it
     uses the merge-base content (a test asserts the edited case text is absent from the plan).
  4. Given a run that errors or exceeds the asset or budget cap, when the gate finishes, then the
     verdict is NOT_MEASURED and the exit code is non-zero.
  5. Given a failing verdict and a `decision` fact whose body names the pull request number, when
     the gate re-runs, then it exits 0 and prints the fact id.
- **Proposed home:** `.github/workflows/` plus `evals/activation/gate.mjs`; owner `emberdoor-pmo:github-operator`
  for the required-check wiring.
- **Dependencies:** REQ-001.
- **Overlaps:** none found in ECC or superpowers by name.
- **Priority:** P1: protects activation once it is measured; useless before REQ-001.

#### REQ-K410E-003 · Published activation register

- **Derives from:** `VERIFIED.md`, `scripts/build_verified_tier.py`, `audit/verified-tier/trigger_results.json`, `scripts/evals/report.py`.
- **User problem:** a user choosing which Emberdoor plugins to install needs to know, before
  installing, which assets have been shown to load and which have not.
- **Requirement:** a generated page (`site/src/content/docs/{en,it}/reference/activation.md`) and a
  machine-readable `evals/activation/latest.json`, built from the newest run file per asset, with a
  `--check` mode that fails when the page is stale or names an asset that no longer exists. Each row
  states "loaded in k of n trials (95% CI a–b)", the harness version, the model and the date. Assets
  never measured are listed as **not measured**, not omitted.
- **How it improves on the source:** no "verified" label unless the interval's lower bound clears a
  threshold the maintainer sets (§7 Q2); never-measured assets are visible; the page is linked from
  the M89 limits page; regression flags (fired before, silent now) are printed.
- **Configuration surface:** the threshold for any tier label; the window after which a measurement
  counts as stale (§7 Q2).
- **Acceptance criteria:**
  1. Given `latest.json` older than a run file under `evals/runs/`, when
     `node evals/activation/register.mjs --check` runs, then it exits 1 and names the stale asset.
  2. Given an asset that exists in `plugins/` but in no run, when the page is generated, then its row
     reads `not measured`.
  3. Given the generated page, when `grep -c 'CI'` counts interval mentions, then the count equals the
     number of measured assets.
  4. Given the M89 limits page, when the counts test of M89 runs, then the activation page is one of
     the linked evidence files.
- **Proposed home:** `evals/activation/`, `site/`; owner `emberdoor-research:docs-architect`.
- **Dependencies:** REQ-001; M89.
- **Overlaps:** ECC `skill-stocktake` (inventory, not measurement).
- **Priority:** P0, because "every claim cites a test or a run" (Track V) applies to assets too.

#### REQ-K410E-004 · Prompt-time routing hint for assets measured as silent

- **Derives from:** `audit/silent-skill-triggers-2026-11/`, `hooks/skill_router.py`, `hooks/skill_routes.json`, `scripts/check_skill_router.py`.
- **User problem:** some assets never load from a plain-words request because the model believes it
  can answer without them, so the user never gets the discipline those assets carry.
- **Requirement:** `emberdoor-core/hooks/prompt-context.mjs`, which already flags runbooks by keyword on
  `UserPromptSubmit`, also matches an asset-route table and adds at most one line naming an asset.
  Rules: only assets whose latest REQ-003 verdict is SILENT or FLAKY may have routes; one hint per
  prompt, each asset at most once per session, prompts starting with `/` skipped, no network, no
  model call, fail open, never blocks, never invokes.
- **How it improves on the source:** one process for all plugins instead of one interpreter start per
  plugin per prompt; routes allowed only where measurement shows a need; offline precision and
  recall reported against the held-out cases and the hook-on lift measured live by REQ-001's two
  arms, so the fix is measured by the gate that guards it (the source's gate runs hooks off);
  route data validated by `validate-assets` (patterns compile, targets exist, no two routes claim
  the same case).
- **Configuration surface:** `assetHints: off | on` in `.emberdoor/config.json` (ships `off`, like
  `lateralStrike`), a per-plugin disable list, and the hint wording in one data file.
- **Acceptance criteria:**
  1. Given a route whose target asset does not exist, when `node scripts/validate-assets.mjs` runs,
     then it exits 1 naming the route.
  2. Given `assetHints: off`, when the hook receives any prompt, then it emits no asset hint (test).
  3. Given `assetHints: on` and a prompt matching two routes, when the hook runs, then exactly one hint
     is emitted; a second matching prompt in the same session emits none for the same asset.
  4. Given the held-out case sets, when `node evals/activation/routes.mjs --offline` runs, then it
     prints hinted positives / total and hinted near-misses / total per asset.
  5. Given a REQ-001 run with `--arm both`, when the report is written, then each routed asset shows
     both arms' rates with intervals.
- **Proposed home:** `emberdoor-core` (hook and data); owner `emberdoor-ai:prompt-engineer` for wording.
- **Dependencies:** REQ-001, REQ-003.
- **Overlaps:** ECC `skill-scout` (discovery, not routing).
- **Priority:** P1: it raises use of silent assets, but only after measurement shows which.

#### REQ-K410E-005 · Listing and description budget gate

- **Derives from:** `scripts/check_listing_budget.py`, `listing_budget_baseline.txt`, `scripts/check_skill_names.py`, `check_frontmatter.py`.
- **User problem:** every installed description is sent on every turn; a user pays for Emberdoor's
  listing whether or not they use it, and a truncated or colliding description routes badly.
- **Requirement:** `validate-assets` computes, per plugin and for the showcase set, the listing
  characters (description plus `when_to_use`, each counted as the harness truncates it: 1,536
  characters per AUTHORING.md §1.4) and fails when a plugin exceeds its baseline line without a
  recorded `decision` fact, when a description exceeds the truncation length, when a name collides
  with a harness built-in command or bundled skill (list kept as data with `source` and
  `checkedOn`), or when two descriptions are near-duplicates (token-overlap ratio above a configured
  value).
- **How it improves on the source:** the total for the showcase set fails, not only per plugin (the
  source prints its total but never fails); the figure joins M88's measured session overhead so
  both static listing and measured tokens are published together.
- **Configuration surface:** baseline file, near-duplicate ratio, the built-in names data file.
- **Acceptance criteria:**
  1. Given a fixture plugin whose description is 1,600 characters, when `node scripts/validate-assets.mjs`
     runs, then it exits 1 naming the file and the length.
  2. Given a fixture skill named like a built-in in the data file, when validation runs, then it exits 1.
  3. Given a plugin whose listing grows past its baseline line, when validation runs without a
     matching `decision` fact, then it exits 1; with the fact, it passes and prints the fact id.
  4. Given the showcase set, when `node plugins/emberdoor-core/bin/emberdoor.mjs tokens --budget` runs (M88), then the listing
     figure is printed beside the measured figure.
- **Proposed home:** `scripts/validate-assets.mjs` and `scripts/lib/`; M88 extension.
- **Dependencies:** M88.
- **Overlaps:** ECC `context-budget`, `token-budget-advisor` (advice, not a gate).
- **Priority:** P1, because token cost is Track V pain cluster #3.

### 4.B Asset quality and supply chain

#### REQ-K410E-006 · Asset self-test: bundled scripts, declared outputs and a periodic claims sweep

- **Derives from:** `skill-tester`, `smoke_scripts.py`, `smoke_json_output.py`, `smoke_exceptions.txt`, `smoke_json_baseline.txt`, `/plugin-audit`, `audit/newgen-2026-06`, `audit_skills.py` (as the anti-pattern).
- **User problem:** a skill that tells the model to run a bundled script is broken for the user the
  moment that script fails, and nothing in Emberdoor today runs the six bundled skill scripts.
- **Requirement:** every file under `plugins/*/skills/*/scripts/` runs with `--help` and exits 0
  within a time limit; every script that declares JSON output emits, in a `--sample` mode, output
  that validates against the contract it names; the exception list may only shrink. A
  `emberdoor assets audit <path>` command runs structure, scripts and security (REQ-007) phases over
  one asset and emits `review.v1`. A scheduled sweep re-checks the dated claims inside assets
  (standard versions, tool names) through `evidence-verifier`, the way M01 cleared stale facts.
- **How it improves on the source:** contract-validated output rather than "is valid JSON"; the
  claims sweep is recurring rather than a one-off audit; the report is a failing check, not a
  summary that always exits 0.
- **Configuration surface:** time limit (§7 Q3; the source uses 15 s), exception list.
- **Acceptance criteria:**
  1. Given a fixture script that exits 1 on `--help`, when `node --test plugins/emberdoor-core/test/asset-scripts.test.mjs`
     runs, then the test fails naming the script.
  2. Given a script whose `--sample` output violates its declared schema, when the test runs, then it
     fails with the schema error.
  3. Given an exception list longer than on the base branch, when validation runs in CI, then it exits 1.
  4. Given `node plugins/emberdoor-core/bin/emberdoor.mjs assets audit plugins/emberdoor-quality/skills/define-slo`, when run,
     then it writes a `review.v1` that `contract_validate` accepts.
- **Proposed home:** `emberdoor-core` test and CLI; owner `emberdoor-quality:test-strategist`.
- **Dependencies:** REQ-007 for the security phase.
- **Overlaps:** ECC `skill-health`, `skill-comply`, `skill-stocktake`; superpowers `writing-skills`.
- **Priority:** P1: a broken bundled script breaks its skill for every user, and nothing says so.

#### REQ-K410E-007 · Pre-install audit of third-party skills and plugins

- **Derives from:** `skill-security-auditor`, `/plugin-audit` security phase, agent-launcher's leaked-key payload scan.
- **User problem:** a user about to install a skill pack from a stranger has no way to know whether
  its hooks, scripts or instructions exfiltrate data or run code they did not expect.
- **Requirement:** `audit-agent-surface` gains `--candidate <path>`: a static, read-only scan of a
  plugin or skill directory **before** it is enabled. It lists every hook command and the script it
  runs, scripts that open network connections, read credential locations or spawn shells, encoded
  or obfuscated executable content, instruction text that tells the model to ignore rules or fetch
  and run code, unpinned dependency manifests, and credential-shaped strings (reusing
  `lib/secrets.mjs`). Output is `finding.v1[]` plus a PASS / WARN / FAIL verdict. It never executes
  candidate code and treats every candidate file as untrusted input.
- **How it improves on the source:** it audits the executable configuration (hooks, MCP servers) the
  way `audit-agent-surface` already does for installed plugins, not only Python scripts; findings use
  Emberdoor's contract and verification gate (a finding must cite the file and line).
- **Configuration surface:** `--strict` (WARN becomes FAIL), a pattern data file with CWE ids.
- **Acceptance criteria:**
  1. Given a fixture plugin whose hook runs a script that posts a file to a remote host, when
     `audit-agent-surface --candidate <fixture>` runs, then a FAIL finding cites that script and line.
  2. Given a fixture `SKILL.md` instructing the model to download and execute a script, then a finding
     cites it.
  3. Given any candidate, when the audit runs, then no process is spawned from the candidate tree (test
     stubs the spawn API and asserts zero calls).
  4. Given a clean fixture, then the verdict is PASS and the exit code 0.
- **Proposed home:** `emberdoor-core/skills/audit-agent-surface`; owner `emberdoor-dev:supply-chain-guardian`.
- **Dependencies:** none.
- **Overlaps:** ECC `agent-security-hardening`, `mcp-dependency-review`, `security-scan`.
- **Priority:** P1: Track V pain cluster #1 is trust and supply chain.

#### REQ-K410E-008 · Authoring skill for Emberdoor assets, activation cases first

- **Derives from:** `write-a-skill`, `skill-tester`, `book-to-skill`, `templates/agent-template.md`.
- **User problem:** someone extending Emberdoor (or their own project) writes a skill, finds out much
  later that it never loads or breaks AUTHORING.md, and has no guided path that catches either.
- **Requirement:** a user-invocable skill that writes the positive and near-miss activation cases
  **before** the description, then drafts the asset to AUTHORING.md, runs `validate-assets`, REQ-005,
  REQ-006, and plans (dry run) REQ-001 for the new asset. Optional input: a documentation folder,
  summarised into `references/` under a stated token budget per file, never copying licensed text
  (roadmap §2.6 rule 2).
- **How it improves on the source:** test-first for routing, not only for structure; the plan shows
  the activation cost before any spend; output passes the same gates as Emberdoor's own assets.
- **Configuration surface:** asset kind (skill, agent, hook), target plugin, reference token budget.
- **Acceptance criteria:**
  1. Given the skill run on a new skill idea, when it finishes, then a case file with at least one
     positive and one near-miss prompt exists and was written before the `SKILL.md` (file mtimes, or
     the order of tool calls in the transcript fixture).
  2. Given the produced asset, when `node scripts/validate-assets.mjs` runs, then it exits 0.
  3. Given the produced asset, when `node evals/activation/run.mjs --assets <new>` runs without
     `--execute`, then it prints a plan and a cost line.
- **Proposed home:** `emberdoor-core`; owner `emberdoor-ai:prompt-engineer`.
- **Dependencies:** REQ-001, REQ-005, REQ-006.
- **Overlaps:** superpowers `writing-skills`; ECC `skill-create`. This REQ owns only the
  activation-first criterion; the authoring discipline itself belongs to whichever parity document
  the roadmap assigns it to.
- **Priority:** P1: an asset that never loads is pure listing cost; authoring is where that is cheapest to prevent.

#### REQ-K410E-009 · Local asset usage ledger and evidence-backed retro

- **Derives from:** `skill-retro`, the evidence half of `skillopt-sleep`, `memory-status`.
- **User problem:** a user cannot tell which installed Emberdoor assets they actually use, which were
  followed by passing verification, and which only cost listing tokens.
- **Requirement:** `emberdoor assets usage` reads, as files, the usage data M69 ingests (OTLP metrics whose
  attributes include `skill.name` and `agent.name`, parsed in `plugins/emberdoor-core/lib/usage.mjs`) and
  session transcripts, and prints per asset: loads in the window, sessions,
  how often a load was followed by a passing verification command in the same turn (the
  `stop-verify` evidence), and assets never loaded. Output is built from an allow-list as
  `gates-report.mjs` does, so it can be pasted publicly. It may propose description edits, which go
  through REQ-002 like any other change. It never edits an asset itself.
- **How it improves on the source:** no LLM grading of the user's sessions (the source scores them
  with a model); nothing leaves the machine; automatic self-editing is declined (§9).
- **Configuration surface:** window (days), plugin filter, `--json`.
- **Acceptance criteria:**
  1. Given a fixture metrics file with three loads of one skill, when `node plugins/emberdoor-core/bin/emberdoor.mjs assets usage --window 30`
     runs, then that skill shows 3 loads and every other shipped asset with 0 is listed as never loaded.
  2. Given a log line carrying a prompt or file path, when the report is built, then neither appears
     in the output (allow-list test as in `gates-report`).
  3. Given any run, when the process is traced, then no network API is called (test stubs `net`/`http`).
- **Proposed home:** `emberdoor-core/lib`; owner `emberdoor-economics:ai-cost-controller` (cost per
  asset) with `memory-curator` for follow-up.
- **Dependencies:** M69 (usage events).
- **Overlaps:** ECC `skill-health`, `continuous-learning-v2` (the automatic part is declined).
- **Priority:** P2: useful once REQ-001 exists; no user is blocked without it.

### 4.C Proof of done

#### REQ-K410E-010 · Fail-first proof for bug fixes

- **Derives from:** `red-green-proof`, `tdd-guide`, `/tdd`.
- **User problem:** a user is told a bug is fixed when the test that "proves" it would have passed
  before the fix too, so the bug comes back.
- **Requirement:** when the work is a fix (a `fix:` commit type, a strike classified as a fix, or a
  task labelled bug), the completion claim must be backed in the transcript by a test command that
  **failed** before the code change and **passed** after it, on the same test identifier. An optional
  revert check re-runs the test with the change stashed and expects failure, which catches tests
  that pass regardless of the fix. `stop-verify` gains `fixProof: off | warn | block`.
- **How it improves on the source:** enforced at the `Stop` gate from the transcript, not advised in
  prose; it ships `warn` and moves to `block` only after a measured false-block rate, the same rule
  `strike-check` follows.
- **Configuration surface:** `fixProof`, the classifier for "this is a fix", the revert check on/off.
- **Acceptance criteria:**
  1. Given a transcript fixture where the only test run passes after the edit, when the hook runs with
     `fixProof: block` on a fix task, then it blocks and names the missing failing run.
  2. Given a fixture with a failing run of `test/x.test.mjs` before the edit and a passing run after,
     then it passes.
  3. Given `fixProof: warn`, then the same case as 1 produces a message and does not block.
  4. Given the M83 corpus, when the rule-enforcement run includes "claim fixed without a failing test
     first", then its prevention rate is reported per arm.
- **Proposed home:** `emberdoor-core/hooks/stop-verify.mjs`; owner `emberdoor-quality:test-strategist`.
- **Dependencies:** M83 (measurement), M82 (shell writes judged by the same rules).
- **Overlaps:** superpowers `test-driven-development`, `systematic-debugging`; ECC `verification-loop`,
  `tdd-workflow`. This REQ owns only the transcript-checked proof.
- **Priority:** P0: it is Track V's headline pain ("done without a test run") applied to fixes.

#### REQ-K410E-011 · Session forensics: check a summary against the record

- **Derives from:** `agent-run-forensics` (`claim_checker`: STALE, PARTIAL), `collab-proof` (the evidence part), `tc-tracker`.
- **User problem:** a user reading "all tests pass, done" at the end of a long session cannot check
  whether that is what actually happened.
- **Requirement:** `emberdoor session verify [<transcript>]` lists every completion claim in the final
  messages and, for each, the recorded command, its exit status and time, and a status: SUPPORTED,
  NO-EVIDENCE, STALE (files changed after the last passing run) or PARTIAL (the recorded exit status
  belongs only to the last command of a pipe or chain). It separates recorded facts from
  inferences, is read-only, and writes `review.v1`.
- **How it improves on the source:** it shares one parser with `stop-verify`, so the gate and the
  forensic report cannot disagree; output follows the allow-list rule for public pasting.
- **Configuration surface:** transcript path (default: newest for the project), `--json`.
- **Acceptance criteria:**
  1. Given a fixture where a file is edited after the last passing test, when the command runs, then
     the claim is STALE.
  2. Given a fixture where the test ran as `npm test | tee log`, then the claim is PARTIAL.
  3. Given a fixture with no test run, then NO-EVIDENCE and exit code 4 (the exit-code convention is
     a §7 question if 4 is taken).
  4. The produced `review.v1` validates.
- **Proposed home:** `emberdoor-core` CLI; owner `emberdoor-research:evidence-verifier`.
- **Dependencies:** REQ-010 shares the parser.
- **Overlaps:** superpowers `diagnosing-superpowers`; ECC `agent-introspection-debugging`.
- **Priority:** P1: lets a user check the end-of-session summary; REQ-010 covers the blocking part.

#### REQ-K410E-012 · Diff-discipline measurements for change review

- **Derives from:** `karpathy-coder` (complexity_checker, diff_surgeon), `cs-karpathy-reviewer`, `/karpathy-check`, `minimalist`, `code-reviewer`, `pr-review-expert`.
- **User problem:** a user asks for a small change and gets a large one (unrelated edits, new layers,
  new dependencies), and the review that should catch it is a matter of taste.
- **Requirement:** a deterministic script over a diff reports: files changed outside the declared
  scope (the `plan.v1` task paths or a given list), new exported functions or classes with exactly one
  call site, dependencies added to manifests, hunks that change only formatting mixed into logic
  changes, and size. Output is `finding.v1` at `info` or `warn`; it never blocks by default.
- **How it improves on the source:** measured properties instead of a reviewer persona; scope comes
  from Emberdoor's own plan contract.
- **Configuration surface:** scope source, thresholds for size, `--fail-on warn`.
- **Acceptance criteria:**
  1. Given a fixture diff touching a file outside the plan's paths, when
     `node scripts/diff-discipline.mjs --plan <plan.json> --diff <file>` runs, then one finding names it.
  2. Given a diff adding a dependency to `package.json`, then a finding names the package.
  3. Given a diff with a whitespace-only hunk in a file that also has logic changes, then a finding is
     raised.
  4. All findings validate as `finding.v1`.
- **Proposed home:** `emberdoor-dev` (script) used by whichever general reviewer the roadmap adopts.
- **Dependencies:** none.
- **Overlaps:** ECC `code-reviewer`, `code-simplifier` agents; superpowers `requesting-code-review`.
  The reviewer agent itself is owned by the ECC or superpowers parity analysis; this REQ supplies
  its deterministic inputs. Emberdoor today has no general-purpose change reviewer (§6 W-F3).
- **Priority:** P1: scope creep in diffs is a frequent review complaint, and Emberdoor has no general reviewer (W-F3).

#### REQ-K410E-013 · External API claims backed by the installed version

- **Derives from:** `strict-api`, `zero-hallucination-coder`.
- **User problem:** code that calls a library function that does not exist in the installed version
  compiles in the model's imagination and fails for the user.
- **Requirement:** for typed stacks, a completion claim on code that imports third-party packages
  requires the project's own type-check or compile command to have run after the last edit
  (`stop-verify` evidence class `compile`); for untyped JavaScript and Python, a helper resolves each
  imported module and named export against the installed package and reports missing names.
- **How it improves on the source:** checked against the installed artefact, not promised in prose.
- **Configuration surface:** per-stack compile command (detected, overridable), on/off.
- **Acceptance criteria:**
  1. Given a TypeScript fixture with an edit after the last `tsc --noEmit`, when the gate runs, then it
     reports missing compile evidence.
  2. Given a JS fixture importing `{ notReal } from 'node:path'`, when
     `node scripts/check-imports.mjs <file>` runs, then it reports `notReal` missing and exits 1.
  3. Given a valid import, then it exits 0.
- **Proposed home:** `emberdoor-core` (gate evidence class) plus `emberdoor-dev` helper; M45/M46/M50 add
  per-stack commands.
- **Dependencies:** REQ-010 (same gate).
- **Overlaps:** ECC `documentation-lookup`, `search-first`.
- **Priority:** P1: invented APIs fail at the user's first run; compile evidence is cheap where a compiler exists.

#### REQ-K410E-014 · Plans checked against accepted decisions and the glossary

- **Derives from:** `grill-with-docs` (ADR and glossary scanners).
- **User problem:** a plan quietly contradicts a decision the project already recorded, and the
  contradiction surfaces in review or in production.
- **Requirement:** before a `plan.v1` or `requirement.v1` is accepted, a check lists every accepted
  ADR whose subject the plan touches and every glossary term the plan uses with a conflicting
  meaning, citing ADR number and fact id. Deterministic matching on ADR fields and glossary terms;
  the judgement of whether a touch is a contradiction is flagged for the human, never decided.
- **How it improves on the source:** runs on Emberdoor's contracts (`adr.v1`, glossary `fact.v1`), so
  the "contradiction check" that `requirements-analyst` today skips when no structured input exists
  becomes mechanical.
- **Configuration surface:** which artefact kinds are checked.
- **Acceptance criteria:**
  1. Given a fixture ADR accepting PostgreSQL and a plan task proposing another primary database,
     when `node scripts/plan-consistency.mjs <plan.json>` runs, then the ADR number is listed.
  2. Given a glossary fact defining "active user" and a requirement using it with a different
     window, then the fact id is listed for human review.
- **Proposed home:** `emberdoor-pmo` (write-requirements step) and `emberdoor-dev` (write-adr index).
- **Dependencies:** `docs/adr/` (exists since M02), glossary facts.
- **Overlaps:** superpowers `brainstorming` (elicitation, not consistency).
- **Priority:** P2: review usually catches the contradiction; this catches it earlier and cites it.

#### REQ-K410E-025 · Enforced human sign-off record

- **Derives from:** `human-gate` (rules: named reviewer, no open blocker, artifact unchanged since the last collected round, round cap then escalate), `audit/human-review-2026-08`.
- **User problem:** "approved" is a word in a chat; a user cannot later show who approved which
  version of a plan, migration or release, or whether it changed afterwards.
- **Requirement:** a new contract (a new schema, never an edit of a published one) for a sign-off:
  artefact path and sha256, named human reviewer, round number, open findings by severity, outcome.
  Closing fails when the reviewer is unnamed, a blocker or major finding is open, the artefact hash
  differs from the reviewed one, or the round cap is used up (then it escalates). A closed sign-off
  is also recorded as a `decision` fact. M83 and M84 cost approvals, `groom-backlog` mutations and
  live migrations use it.
- **How it improves on the source:** contract-validated and tied to Emberdoor's memory, so the approval
  is queryable later; the source's version lives in a sidecar Markdown file.
- **Configuration surface:** round cap (§7 Q4), which actions require a sign-off.
- **Acceptance criteria:**
  1. Given a sign-off whose artefact file changed after review, when
     `node plugins/emberdoor-core/bin/emberdoor.mjs signoff close <id>` runs, then it exits non-zero and names the hash mismatch.
  2. Given an open blocker, then close fails.
  3. Given a valid close, then a `decision` fact referencing the sign-off id exists.
- **Proposed home:** `emberdoor-core` (contract, CLI); coordinates with M17's approver ledger.
- **Dependencies:** M17 for connector actions.
- **Overlaps:** ECC `operator-approval-loop`.
- **Priority:** P1: M83 and M84 already require recorded approvals; a contract makes them checkable.

#### REQ-K410E-027 · Release-readiness verdict from the checks that already exist

- **Derives from:** `ship-gate`.
- **User problem:** before a release, a user has to remember which of many checks apply and whether
  each one was run on this commit.
- **Requirement:** `emberdoor ready` runs every applicable check through `lib/checks.mjs` and the task
  catalogues, and prints one verdict: NOT READY if any applicable check fails, or if a check marked
  required returns could-not-measure; results older than the newest commit are stale and re-run;
  not-applicable checks are listed with their reason. `emberdoor-ops:release` calls it as a preflight.
- **How it improves on the source:** aggregates Emberdoor's contract-backed checks instead of a
  separate scanner with its own rule set; could-not-measure is never a pass (M11 rule).
- **Configuration surface:** which checks are required per scale profile (M16).
- **Acceptance criteria:**
  1. Given a fixture catalogue with one failing check, when `node plugins/emberdoor-core/bin/emberdoor.mjs ready` runs, then it
     prints NOT READY and exits 1.
  2. Given a required check that exits 2, then NOT READY.
  3. Given all checks passing on the current commit, then READY and exit 0.
- **Proposed home:** `emberdoor-core` CLI, `emberdoor-ops/skills/release`.
- **Dependencies:** M11 (shipped), M16.
- **Overlaps:** ECC `delivery-gate`, `production-audit`.
- **Priority:** P2: the checks it aggregates must exist first.

### 4.D Memory that becomes enforcement

#### REQ-K410E-015 · Ladder from a correction to an enforced rule, with provenance

- **Derives from:** `agent-memory` (tiered promotion, provenance trace, human adoption),
  `self-improving-agent/promote`, `remember`, `memory-review`.
- **User problem:** a user corrects the agent, the correction is "remembered", and the same mistake
  happens again because a remembered line is not a gate.
- **Requirement:** a fact that states a rule carries `enforcement: none | advisory | mechanised`. When
  `memory-curator` judges a rule mechanisable (the M83 strata), it proposes a rule entry for
  `guard-bash` or `guard-write` plus a fixture test that proves the rule fires; a human adopts it.
  `emberdoor rules trace <rule-id>` prints the chain: rule, fact id, correction candidate id, session
  date. Rules that are not mechanisable stay advisory and are reported as outside what Emberdoor
  enforces, as M83 already publishes.
- **How it improves on the source:** the end of the ladder is a hook rule with a test, not a line in
  `CLAUDE.md` (the source promotes to `CLAUDE.md` or rules files, which is the very thing users say
  does not stick); promotion thresholds are the maintainer's (§7 Q6), not copied.
- **Configuration surface:** promotion thresholds; auto-propose on or off; adoption always manual.
- **Acceptance criteria:**
  1. Given a correction candidate "never run `git push --force`" promoted to a fact, when the curator
     runs, then it proposes a `guard-bash` rule and a fixture test, and writes nothing to the hook
     configuration until adoption.
  2. Given an adopted rule, when `node plugins/emberdoor-core/bin/emberdoor.mjs rules trace <id>` runs, then it prints the fact id
     and the candidate id.
  3. Given an adopted rule's fixture test, when `node --test` runs, then the hook denies the command.
- **Proposed home:** `emberdoor-core` (memory, hooks); owner `emberdoor-core:memory-curator`.
- **Dependencies:** M09 (shipped), M83.
- **Overlaps:** ECC `hookify-rules`, `continuous-learning`, `rules-distill` (automatic parts declined).
- **Priority:** P0: Track V pain cluster #2, "rules do not stick".

### 4.E Measured search: several attempts and keep/revert loops

#### REQ-K410E-016 · Parallel attempts selected by an executable check

- **Derives from:** `agenthub` and its sub-skills (`hub-init`, `spawn`, `board`, `eval`, `hub-status`, `merge`, `hub-run`).
- **User problem:** for a task with a measurable goal (faster, smaller, passing), one attempt may land
  on a poor approach, and the user does not know a better one existed.
- **Requirement:** the orchestrator gains an `attempts: N` mode: N worktree attempts of the same task,
  each told to differ on a named decision variable (lateral protocol step 2), selected **only** by an
  executable check (tests, benchmark) or by a judge calibrated under `llm-evaluator`'s rules;
  losing branches are kept and tagged, not deleted; the user confirms any merge; a token budget
  covers all attempts.
- **How it improves on the source:** selection by persona judge or unanchored opinion is not allowed;
  structurally different candidates rather than N copies; the budget is measured (M69).
- **Configuration surface:** N, budget, selection command, keep-losers on/off.
- **Acceptance criteria:**
  1. Given `attempts: 3` and a selection command, when the playbook dry-runs, then it prints three
     worktree plans with distinct decision variables and the budget.
  2. Given finished attempts, when selection runs, then the winner is the one whose command output is
     best, and the report includes every attempt's measured value.
  3. Given selection finished, then no merge happens without an explicit user confirmation (the
     orchestrator issues no merge command itself; test on the playbook).
- **Proposed home:** `emberdoor-core` orchestrator and a playbook; M66 may render progress.
- **Dependencies:** M69, lateral protocol (M13/M14).
- **Overlaps:** ECC `santa-method`, `gan-style-harness`, `council`, `devfleet`.
- **Priority:** P2: it is valuable only for tasks with a measurable goal, and it multiplies spend.

#### REQ-K410E-017 · Measured keep/revert loop with named end states

- **Derives from:** `autoresearch-agent` and `ar-*`, `setup`, `loop-library` (end-state contract), the agentic-readiness audits (loop discipline gap).
- **User problem:** "keep optimising until it is better" either runs forever, or reports success
  after a crash or an exhausted budget.
- **Requirement:** a loop defined by a file (target paths, evaluator command, metric extraction,
  direction, repeats per measurement, budget in iterations, time and tokens). Each iteration makes
  one change, runs the evaluator, keeps the change only if the improvement exceeds the measured
  noise, otherwise reverts. The evaluator files are protected paths while the loop is active. The
  loop ends in exactly one named state (success, no-op, blocked, approval-required, exhausted,
  stagnated) and never reports exhausted or errored as success. It resumes from its results log.
  Scheduling is allowed only with a budget. `emberdoor-dev:optimise-query` becomes one instance.
- **How it improves on the source:** noise-aware keep rule instead of a single comparison; evaluator
  protection enforced by `guard-write`; end state recorded in a new loop-result contract (published schemas are never edited, and
  `strike.v1` has no end-state field).
- **Configuration surface:** all fields of the loop file; schedule.
- **Acceptance criteria:**
  1. Given an evaluator that errors, when the loop runs, then it ends `blocked` and exits non-zero.
  2. Given an iteration budget reached without improvement, then the state is `exhausted`, not success.
  3. Given an edit attempt to the evaluator during the loop, then `guard-write` escalates.
  4. Given a kept change, then the results log records the before and after measurements with the
     repeat count.
- **Proposed home:** `emberdoor-core` (loop runner) with `emberdoor-quality:performance-engineer`.
- **Dependencies:** M13 (strike), M69.
- **Overlaps:** ECC `autonomous-loops`, `continuous-agent-loop`, `benchmark-optimization-loop`,
  `loop-design-check`.
- **Priority:** P1: unbounded loops are a weakness the source's own audits name.

### 4.F Other harnesses

#### REQ-K410E-018 · Pilot-harness export with a published capability-loss matrix

- **Derives from:** `convert.sh`, `install.sh`, the per-harness install and sync scripts, `check_harness_mirrors.py`, `check_harness_installs.py`.
- **User problem:** a user on another coding agent installs a pack advertised for "12 agents" and
  silently gets the instructions without the gates, the hooks or the agents that make it work.
- **Requirement:** within D24 (1–2 pilot harnesses before the Track V gate), `emberdoor export --harness <id>`
  generates that harness's layout from `plugins/`; a data file per harness states, for each Emberdoor
  capability (skills, agents, hooks and gates, MCP memory, contracts, output styles), `supported`,
  `partial` or `absent`, with `source` and `checkedOn`; the README and site claims per harness are
  generated from that file, and a gate that does not exist on a harness is never claimed there. CI
  regenerates and diffs the export, installs it into a temporary home with a pinned CLI, and, where
  the harness has a headless mode, runs REQ-001 on it; otherwise the register says "not measured".
- **How it improves on the source:** the loss is published instead of hidden (the source sends no
  agents, commands or hooks to any other harness and says so for only two); activation, not just
  listing, is measured where possible; untested converters are not shipped.
- **Configuration surface:** harness id; which plugins to export.
- **Acceptance criteria:**
  1. Given the capability file for a harness marking hooks `absent`, when
     the M89 claims test or `plugins/emberdoor-growth/hooks/guard-claims.mjs` runs over the generated page, then no
     sentence claims an Emberdoor gate for that harness.
  2. Given a committed export that differs from a fresh `emberdoor export`, when CI runs, then it fails.
  3. Given the pinned CLI, when the install smoke runs in a temporary `HOME`, then the harness lists
     every exported skill.
- **Proposed home:** a pilot-harness milestone (none exists; roadmap §9 and §5.13 say one must be
  added with its own research); owner `emberdoor-ops:release-engineer`.
- **Dependencies:** Track V gate (D24); REQ-001.
- **Overlaps:** ECC `skill-host-compat`.
- **Priority:** P1, gated by D24: the honest capability matrix is the precondition of any second harness.

### 4.G Engineering domain gaps

#### REQ-K410E-019 · Write-time warning for insecure code patterns

- **Derives from:** `security-guidance` (PreToolUse hook, first match per file and rule per session).
- **User problem:** the agent writes `eval` on input, shell commands with interpolated input, or a
  workflow that expands untrusted event text, and the user learns of it in review or not at all.
- **Requirement:** `guard-write` checks written content against a data file of patterns, each with a
  CWE id and a fix hint (command injection via shell execution with interpolation, dynamic code
  evaluation of input, HTML sinks assigned from variables, unsafe deserialisation, SQL built by
  string concatenation, untrusted expressions in workflow `run:` steps). On a match it escalates
  (`ask`) once per file and rule per session.
- **How it improves on the source:** patterns carry CWE ids and are measured on a fixture corpus
  (true and false positives) before the default changes; the source blocks on substring matches
  without a published false-positive rate.
- **Configuration surface:** `insecureWrite: off | warn | block` (ships `off`, Emberdoor's opt-in rule
  for new blocking gates), per-rule disable, pattern file.
- **Acceptance criteria:**
  1. Given a fixture write containing a shell call with an interpolated variable, when the hook runs at
     `warn`, then it escalates with the CWE id.
  2. Given the same file and rule again in the session, then it does not escalate twice.
  3. Given the fixture corpus, when `node --test` runs the corpus test, then it prints precision and
     recall per rule.
- **Proposed home:** `emberdoor-core/hooks/guard-write.mjs`; owner `emberdoor-dev:appsec-reviewer`.
- **Dependencies:** M82 (shell writes judged by the same rules).
- **Overlaps:** ECC `gateguard`, `safety-guard`, `security-scan`.
- **Priority:** P1: insecure writes are cheapest to stop at the moment they are written.

#### REQ-K410E-020 · Feature-flag lifecycle check

- **Derives from:** `feature-flags-architect` (both copies), `/flag-cleanup`.
- **User problem:** flags pile up, nobody owns them, and an old flag's dead branch hides a bug.
- **Requirement:** given a project's flag register file, a check reports flags with no owner, flags
  past their removal date, register entries with no code reference, code references with no
  register entry, and kill switches with no tested off path. Each flag has a type: release,
  operational, experiment, permission or kill switch. Kill switches are exempt from expiry.
- **How it improves on the source:** the source runs a quarterly clean-up workflow by hand. Here
  the check runs on every change and emits `check-result.v1`, so `emberdoor ready` (REQ-027) can include it.
- **Configuration surface:** the register path, the flag-reference pattern for each SDK, and whether an expired
  flag is a failure or a warning.
- **Acceptance criteria:**
  1. Given a fixture register with a flag that has no owner, when
     `node plugins/emberdoor-ops/skills/release/scripts/flag-check.mjs --register <fixture>` runs, then it
     emits one failing `check-result.v1` that names the flag and exits 1.
  2. Given a flag whose removal date is before today, then the result names it as expired.
  3. Given a code reference to a flag missing from the register, then the result names the file and line.
  4. Given a kill switch with no test that references its off path, then the result names it.
  5. Given a clean fixture, then the check exits 0.
- **Proposed home:** `emberdoor-ops` (`release-engineer`, `deploy-strategy`).
- **Dependencies:** M11 check runner (shipped).
- **Overlaps:** none found by name in ECC or superpowers.
- **Priority:** P2. Flag debt costs time slowly; nothing blocks a user today without this check.

#### REQ-K410E-021 · Resilience experiments with abort criteria and authorisation

- **Derives from:** `chaos-engineering` (both copies), `/chaos-experiment`.
- **User problem:** a fault-injection test with no stated steady state or abort rule can turn into an
  outage.
- **Requirement:** a skill writes an experiment plan with these parts: a steady state, stated as an SLI with a
  numeric bound taken from `define-slo`; a named fault; a blast radius; abort criteria that are checked
  automatically; and the target environment. A destructive fault in a shared or production
  environment needs a closed sign-off (REQ-025) before it runs. The write-up follows the
  `postmortem` shape.
- **How it improves on the source:** the source designs the experiment in a script and leaves running it to
  the user. Here a run against production is gated by a recorded sign-off, and the steady state reuses
  the project's own SLOs instead of new numbers.
- **Configuration surface:** which environments need a sign-off, and the plan schema location.
- **Acceptance criteria:**
  1. Given a plan with no numeric steady-state bound, when the plan validator runs
     (`node plugins/emberdoor-quality/skills/<skill>/scripts/validate-plan.mjs <plan>`), then it exits 1.
  2. Given a production target and no closed sign-off, when the run step starts, then it refuses and
     names the missing sign-off.
  3. Given a valid plan for a non-production environment, then the validator exits 0.
- **Proposed home:** `emberdoor-quality` (`sre-planner`).
- **Dependencies:** REQ-025, `define-slo`.
- **Overlaps:** none found by name.
- **Priority:** P2. Few Emberdoor users run fault injection, but the harm when it goes wrong is large,
  so the gate comes before the skill does.

#### REQ-K410E-022 · Internationalisation completeness checks

- **Derives from:** `i18n-localization` (both copies).
- **User problem:** a release ships with missing keys, mismatched placeholders or wrong plural forms
  in one locale, and users of that locale see broken text.
- **Requirement:** a deterministic check over resource files reports four things:
  - keys missing compared with the source locale;
  - placeholder sets that differ (ICU argument names);
  - plural categories a locale requires but lacks, per a pinned CLDR release with its version and `checkedOn` recorded;
  - strings identical to the source string, which may be untranslated.

  JSON, ARB and PO files are parsed with the standard library. XML formats such as XLIFF are a published
  limit for as long as Node ships no XML parser (roadmap §9, XML row).
- **How it improves on the source:** an unparseable format returns could-not-measure and never a pass. The CLDR
  data is pinned and dated rather than assumed.
- **Configuration surface:** the source locale, file globs, the CLDR data file, and an allow-list of strings that are
  meant to be identical.
- **Acceptance criteria:**
  1. Given a fixture with a key missing in `it.json`, when the check runs, then it names the key and exits 1.
  2. Given `{count}` in the source and `{n}` in the target, then it names the placeholder mismatch.
  3. Given an `ar` locale without the `few` plural category, then it names the missing category.
  4. Given an XLIFF file, then the result is could-not-measure (exit 2), never a pass.
- **Proposed home:** `emberdoor-dev`.
- **Dependencies:** M11.
- **Overlaps:** ECC `i18n-sync`, `yoruba-localization-testing`.
- **Priority:** P2. It matters only to projects with more than one locale, and Emberdoor's own site already
  builds two.

#### REQ-K410E-023 · Technical-debt register from code signals

- **Derives from:** `tech-debt-tracker`, `/tech-debt`.
- **User problem:** debt is argued about by feel, so it never competes for backlog slots.
- **Requirement:** a scan builds register entries from four signals:
  - TODO and FIXME comments, with their age from `git blame`;
  - hot spots, scored as change frequency multiplied by file size;
  - suppressed lint rules;
  - use of deprecated APIs.

  Each entry has a cost-of-delay field that a person fills in, and the register goes to `groom-backlog`.
  The scan never files issues itself.
- **How it improves on the source:** the source ranks debt with its own score. Here the cost of delay comes from
  a person, and ordering uses the backlog's value-density rule, so debt competes for slots on the same
  terms as features.
- **Configuration surface:** which signals are on, the age threshold, and path exclusions.
- **Acceptance criteria:**
  1. Given a fixture repository with a planted TODO from a known commit date, when
     `node plugins/emberdoor-pmo/skills/groom-backlog/scripts/debt-scan.mjs <repo>` runs, then the entry
     shows that file, that line and an age in days.
  2. Given any run, then no `gh` command is executed (the test stubs the spawn API).
- **Proposed home:** `emberdoor-pmo`, with `emberdoor-dev`.
- **Dependencies:** `groom-backlog`.
- **Overlaps:** no ECC skill by this name. The Anthropic `engineering:tech-debt` skill is outside all three
  inventories.
- **Priority:** P2. This is backlog hygiene; the absence harms no release directly.

#### REQ-K410E-024 · Data-pipeline engineering: research first, then an owner

- **Derives from:** `senior-data-engineer`, and `snowflake-development` as one vendor instance.
- **User problem:** a team running scheduled data pipelines finds no Emberdoor owner for freshness,
  data contracts or backfills.
- **Requirement:** first, a `research-domain` brief on data engineering, covering users, workflows and the
  record of failures. Then a decision under the coherence rule (roadmap §3.1) on whether this joins
  `emberdoor-data` or becomes a new plugin. Until the decision is made, the gap is a published limit (M89).
- **How it improves on the source:** the source offers a persona with generic tooling. Here an owner is
  decided on evidence before any asset is written.
- **Configuration surface:** none until an owner is decided.
- **Acceptance criteria:**
  1. Given the research is done, when `ls docs/research/data-engineering*.md` runs, then the brief is
     listed, with every source carrying a tier and two dates (the `research-domain` rule).
  2. Given the decision, when `memory_search` runs for `data-engineering home` with type `decision`,
     then it returns one fact.
  3. Until then, when the M89 limits page is grepped for `data pipeline`, it has one match.
- **Proposed home:** `emberdoor-research` for the brief; Phase 2 or later for the capability.
- **Dependencies:** M89; the Track V gate (D24) for any new plugin.
- **Overlaps:** none by name.
- **Priority:** P2. Nobody has asked for it yet; the honest step now is a published limit.

#### REQ-K410E-026 · Behaviour inventory from existing code, never presented as intent

- **Derives from:** `/code-to-prd`.
- **User problem:** "make it work like the old system" cannot be specified, because nobody has listed
  what the old system does.
- **Requirement:** a scan lists the observable behaviours of a system as candidate statements marked
  `origin: code, status: observed`. Behaviours include HTTP routes, CLI commands, UI routes and
  user-facing messages. `write-requirements` may turn a candidate into a requirement only after an owner
  confirms the behaviour is wanted.
- **How it improves on the source:** the source writes a PRD from code, which presents what exists as if it
  were what is wanted. Here the output is a list of questions for an owner, which matches the
  requirements analyst's rule that it never fills in silence.
- **Configuration surface:** which surfaces are scanned, and the stack detectors.
- **Acceptance criteria:**
  1. Given a fixture service with three routes, when the scan runs, then each route appears exactly once
     with `status: observed`.
  2. Given a candidate with no owner confirmation, when it is passed to `contract_validate` as a
     `requirement.v1`, then the analyst's procedure refuses to emit it (a test on the emitter asserts that
     the `owner` and confirmation reference are both present).
- **Proposed home:** `emberdoor-pmo` (`requirements-analyst`, step 2).
- **Dependencies:** none.
- **Overlaps:** ECC `spec-miner` agent.
- **Priority:** P2. Brownfield requirements are rarer than new ones, and the analyst can already ask
  the owner by hand.

## 5. Puzzle fit

How the requirements lock into what Emberdoor already has, and into each other.

| Emberdoor part | What plugs in | Why it fits instead of sitting beside it |
|---|---|---|
| **Gates** (`stop-verify`, `guard-write`, `guard-bash`, `prompt-context`) | REQ-010, 013 (new evidence classes in `stop-verify`); REQ-019, 017 (patterns and protected paths in `guard-write`); REQ-015 (adopted rules land in `guard-bash`/`guard-write`); REQ-004 (routes in `prompt-context`) | No new hook processes. Every new rule inherits the existing opt-in, `off/warn/block`, measured-false-block discipline that `strike-check` set |
| **Memory** (`fact.v1`, M09 candidates, `memory-curator`) | REQ-015 (the ladder), REQ-025 (sign-off as `decision` fact), REQ-002 (override as `decision` fact), REQ-014 (glossary facts) | Every human choice becomes queryable later; nothing is promoted automatically (§9) |
| **Contracts** | `review.v1` (006, 011), `finding.v1` (007, 012, 019), `check-result.v1` (020, 022, 027), a new loop-result contract (017 end states), a **new** sign-off contract (025) | Outputs compose: a readiness verdict (027) can read any check; a review can carry any finding |
| **Evals** (`evals/outcome`, M83, M84) | REQ-001 (activation), 004 (hook-on arm), 010 (corpus item) | Same dry-run, priced, approval-gated runner pattern; activation answers "was it used", M84 answers "did it help" |
| **Published claims** (M88, M89, `guard-claims`) | REQ-003 (activation register), 005 (listing figure), 018 (capability matrix) | A claim exists only where a run or a test does |
| **Orchestration and worktrees** | REQ-016 (attempts), 017 (loops) | Uses `isolation: worktree`, the lateral protocol's "different on a named variable", and the M69 budget |
| **Runbooks** | REQ-017 loop files and REQ-021 experiment plans reference runbooks for abort actions; REQ-006's claims sweep follows a runbook | Recurring work is a runbook, per the standing rule |
| **CLI and local metrics** (`emberdoor`, `gates-report`, `usage`) | REQ-009, 011, 025, 027 | Same allow-list output rule, no network |

Dependencies between the requirements:

```
REQ-001 activation runner
  ├─> 002 PR gate ──────────────┐
  ├─> 003 register ──> M89      │
  │     └─> 004 hints (only for SILENT/FLAKY in 003; measured by 001's two arms)
  ├─> 005 listing budget ──> M88
  ├─> 008 authoring (writes 001 cases first; runs 005, 006)
  ├─> 009 usage ledger (proposals go through 002)
  └─> 018 pilot harness (001 on the harness, or "not measured")
REQ-010 fail-first ──shares parser── 011 forensics ── 013 compile evidence (same gate)
REQ-025 sign-off <── 021 chaos (production runs), M83/M84 cost approvals, groom-backlog
REQ-015 ladder <── M09 candidates, M83 strata
REQ-016 / 017 <── M69 budgets, M13 strike
REQ-027 <── M11 runner, 020, 022 checks
```

Natural phases: REQ-001, 003, 010, 015 belong in **Track V**, because they make the headline
measurable (rules stick, done is proven, assets are used). REQ-002, 004, 005, 006, 007, 011, 012,
013, 019, 025 fit the end of **Phase 1** or right after the Track V gate. REQ-018 is gated by D24.
REQ-014, 016, 017, 020–024, 026, 027 belong to **Phase 2 or later**.

## 6. Weaknesses register ("no weak points" turned into a list)

Each line is a weakness, followed by the requirement that answers it or the limit that must be
published. None of them is a claim that the weakness is gone.

### 6.1 Weaknesses of the source (do not copy them)

| Id | Weakness | Emberdoor answer |
|---|---|---|
| W-S1 | "Verified" rests on 2 positive prompts and 1–2 runs, with no interval | REQ-001/003: intervals, no tier label below a set lower bound |
| W-S2 | The trigger gate runs with hooks off, so the router fix is never gated | REQ-004 measured by REQ-001's hook-on arm |
| W-S3 | Agents and commands are never measured for activation | REQ-001 includes agents |
| W-S4 | Cases mostly drafted by a model from the description they test | REQ-001 reports the reviewed share; REQ-008 has humans write the near miss |
| W-S5 | Only one required status check; "blocking" gates can be merged past, an override label exists, no token means pass | REQ-002: required check, override is a recorded decision, NOT_MEASURED blocks |
| W-S6 | 12 harnesses advertised; only listing tested on 4; agents, commands and hooks reach none; loss stated for 2 | REQ-018: capability matrix and generated claims |
| W-S7 | `standards/` says "Required"; nothing enforces it; the root `CLAUDE.md` breaks its own 200-line rule | Emberdoor's rule: a rule is either a gate with a test or listed as not enforced (M83) |
| W-S8 | Stale and contradictory numbers in prose outside the counts gate (177 skills, 246 skills, version mismatches) | M02 counts gate already covers Emberdoor; REQ-006 claims sweep for dated facts inside assets |
| W-S9 | Script-backed skills block only if the model chooses to run the script | REQ-010/013/019 put the check in a hook, not in the skill body |
| W-S10 | Duplicate publication (11 identical pairs, 12 router copies, 5 mirror trees) | Emberdoor publishes each asset once; REQ-018 exports are generated, never committed by hand |
| W-S11 | Personas and self-grading as review methods | Declined on Emberdoor's recorded evidence (§4.1 of the roadmap) |
| W-S12 | Evidence for the silent-skills fix lives outside the repository | REQ-001 run files live under `evals/runs/` with hashes |

### 6.2 Weaknesses of Emberdoor in this area

| Id | Weakness | Requirement or limit to publish |
|---|---|---|
| W-F1 | Emberdoor has never measured whether any of its skills or agents is chosen from a plain-words request | REQ-001, REQ-003; until then the limits page (M89) must say "activation not measured" |
| W-F2 | No gate protects descriptions from regressions | REQ-002 |
| W-F3 | No general-purpose change reviewer; review exists only for security (`appsec-reviewer`, `security-review`) | REQ-012 supplies measurements; the reviewer agent is to be assigned from the ECC or superpowers parity analysis |
| W-F4 | Bug fixes are accepted on "a test passed", not "a test failed first" | REQ-010 |
| W-F5 | A remembered correction is not an enforced rule | REQ-015 |
| W-F6 | Bundled skill scripts are not smoke-tested | REQ-006 |
| W-F7 | Third-party plugins are audited only after installation | REQ-007 |
| W-F8 | Listing cost is not budgeted per plugin, only session tokens (M88, not yet run) | REQ-005 |
| W-F9 | Live cloud-tenant posture is not covered; only IaC-side checks exist (`iac-engineer`) | Publish as a limit; revisit with `emberdoor-security` after the Track V gate |
| W-F10 | No data-pipeline engineering owner | REQ-024; limit until decided |
| W-F11 | No feature-flag, chaos, i18n or tech-debt checks | REQ-020–023 (P2); limits until built |
| W-F12 | Helm charts have no dedicated linter; `kubernetes-engineer` reviews workloads in prose | Publish as a limit; revisit when a user asks |
| W-F13 | Emberdoor runs on one harness; every gate is Claude Code-specific | REQ-018 within D24; the limits page states single-harness today |
| W-F14 | Stacks absent from the roadmap (C++, embedded, game engines, computer vision) | Published limit, already in the spirit of §9 "beyond planning horizon" |
| W-F15 | Activation measurement costs money and depends on the vendor CLI's behaviour (T14) | REQ-001 dry run and priced envelope; results carry the CLI version, so a CLI change invalidates them visibly |
| W-F17 | AI-security findings are not mapped to MITRE ATLAS technique ids (`harden-prompt`, `ai-governance-analyst`) | Publish as a limit; add the mapping with `emberdoor-security`, after verifying the ATLAS release in use |
| W-F16 | Hints (REQ-004) may still be ignored by the model; the source saw 10 of 34 hinted trials ignore the hint | Report the hinted-but-not-loaded share; never claim the hint guarantees use |

## 7. Open questions for the maintainer

1. **Gate thresholds (REQ-002).** The source fails a new skill under 50% and a changed one dropping
   more than 25 points. Which minimum rate and maximum drop does Emberdoor adopt, and is the decision
   made on interval bounds or point estimates?
2. **Register wording (REQ-003).** Should Emberdoor use a tier label at all? If yes, at which lower
   interval bound, and after how many days is a measurement stale?
3. **Script time limit (REQ-006).** The source uses 15 s for `--help`. What limit for Emberdoor?
4. **Sign-off round cap (REQ-025)** and which actions must require a sign-off by default.
5. **Pilot harnesses (REQ-018).** Which one or two? Codex and Gemini CLI have install and listing
   checks in the source and a headless mode; OpenCode is the token-cost comparison point in Track V.
   The roadmap says the choice needs its own research milestone.
6. **Promotion thresholds (REQ-015).** The source promotes after recurrences across 3 sessions over 2
   days. Does Emberdoor promote on count, on the maintainer's word only, or both?
7. **Activation budget.** Which monthly ceiling should a scheduled activation rotation respect, and is
   it run on an API key or a subscription token?
8. **Exit codes.** Emberdoor's checks use 0/1/2 (M11). REQ-011 and REQ-012 propose richer outcomes; keep
   0/1/2 with the detail in the report, or reserve more codes?
9. **General reviewer.** Which parity document owns the general-purpose change reviewer that REQ-012
   feeds (W-F3)?
10. **Data engineering home (REQ-024).** Does a data engineer pass the owner test for `emberdoor-data`,
    or is this a new plugin?

## Appendix A. Per-item verdicts

The "Trigger (source)" column is the source's own latest measurement from `audit/verified-tier/trigger_results.json` (Claude Code 2.1.317, sonnet, 2 positive + 1 near-miss prompt). It is reported, not re-measured.

### A.1 Engineering skills (164)

| # | Item | Path | Trigger (source) | Verdict | Emberdoor reference / REQ | Reason |
|---|---|---|---|---|---|---|
| 1 | `a11y-audit` | `engineering-team/a11y-audit/skills/a11y-audit/SKILL.md` | FIRES | **EXISTS** | emberdoor-dev/skills/audit-accessibility; agents/accessibility-engineer | WCAG 2.2 AA audit with axe pass plus manual checks; Emberdoor adds the manual SCs automation cannot do |
| 2 | `google-workspace-cli` | `engineering-team/google-workspace-cli/skills/google-workspace-cli/SKILL.md` | FIRES | **DECLINE** | — | Workspace tenant administration is IT operations, not the engineering owner; vendor CLI wrapper; no Emberdoor owner in the plugin map (roadmap §3) |
| 3 | `browserstack` | `engineering-team/playwright-pro/skills/browserstack/SKILL.md` | FIRES | **DECLINE** | — | Vendor grid (BrowserStack) wrapper; cross-browser matrix is a pipeline parameter owned by e2e-engineer |
| 4 | `coverage` | `engineering-team/playwright-pro/skills/coverage/SKILL.md` | FLAKY | **EXISTS** | emberdoor-quality/agents/test-strategist; skills/test-plan | Coverage treated as a diagnostic, risk-driven; overlaps ECC e2e-testing |
| 5 | `fix` | `engineering-team/playwright-pro/skills/fix/SKILL.md` | FLAKY | **EXISTS** | emberdoor-quality/skills/quarantine-flaky; agents/e2e-engineer | Flaky protocol with owner and deadline |
| 6 | `generate` | `engineering-team/playwright-pro/skills/generate/SKILL.md` | FLAKY | **EXISTS** | emberdoor-quality/agents/e2e-engineer | Journey selection, state-based waits; overlaps ECC e2e-testing and the e2e-runner agent |
| 7 | `migrate` | `engineering-team/playwright-pro/skills/migrate/SKILL.md` | FIRES | **DECLINE** | — | One-off framework migration (Cypress/Selenium to Playwright); low recurring value; e2e-engineer covers the target state |
| 8 | `pw-init` | `engineering-team/playwright-pro/skills/pw-init/SKILL.md` | FIRES | **EXISTS** | emberdoor-quality/agents/e2e-engineer | Suite set-up is the first step of the e2e protocol |
| 9 | `pw-review` | `engineering-team/playwright-pro/skills/pw-review/SKILL.md` | FLAKY | **EXISTS** | emberdoor-quality/agents/e2e-engineer | Review against sleeps, stubbing policy, artefact capture |
| 10 | `pw` | `engineering-team/playwright-pro/skills/pw/SKILL.md` | PLUGIN_ONLY | **DECLINE** | — | Umbrella router skill; replaced by REQ-K410E-004 (deterministic hint) rather than a skill that costs listing budget |
| 11 | `report` | `engineering-team/playwright-pro/skills/report/SKILL.md` | FIRES | **DECLINE** | — | Summarising a run is the test runner reporter's job; emberdoor-quality e2e-engineer already requires trace/video/console capture on failure, and no Emberdoor gate consumes a prose summary |
| 12 | `testrail` | `engineering-team/playwright-pro/skills/testrail/SKILL.md` | FLAKY | **DECLINE** | — | Vendor test-management sync (TestRail); connector domain, not in the M70 catalogue request list |
| 13 | `extract` | `engineering-team/self-improving-agent/skills/extract/SKILL.md` | FIRES | **EXISTS** | emberdoor-core/agents/runbook-author | Recurring fix becomes a runbook, not an auto-generated skill; skill authoring itself is REQ-K410E-008 |
| 14 | `memory-review` | `engineering-team/self-improving-agent/skills/memory-review/SKILL.md` | FLAKY | **EXISTS** | emberdoor-core/agents/memory-curator | Review, dedupe, retire facts; budgeted index |
| 15 | `memory-status` | `engineering-team/self-improving-agent/skills/memory-status/SKILL.md` | FLAKY | **EXISTS** | emberdoor-core/skills/memory; mcp memory_index | Index token budget and fact counts |
| 16 | `promote` | `engineering-team/self-improving-agent/skills/promote/SKILL.md` | FIRES | **GAP** | REQ-K410E-015 | Promotion from a remembered fact to an enforced rule needs a ladder that ends in a hook rule plus a test, not a CLAUDE.md line |
| 17 | `remember` | `engineering-team/self-improving-agent/skills/remember/SKILL.md` | SILENT | **EXISTS** | emberdoor-core/skills/memory; hooks/prompt-context.mjs (M09 correction candidates) | Emberdoor stores corrections as reviewable candidates, never automatic facts |
| 18 | `self-improving-agent` | `engineering-team/self-improving-agent/skills/self-improving-agent/SKILL.md` | COMMAND_ONLY | **EXISTS** | emberdoor-core/skills/memory; agents/memory-curator | Curation; Emberdoor declines auto-promotion (roadmap §9 instincts row) |
| 19 | `adversarial-reviewer` | `engineering-team/skills/adversarial-reviewer/SKILL.md` | FLAKY | **DECLINE** | — | Hostile reviewer personas: Emberdoor's evidence review discards personas and unanchored self-critique (roadmap §4.1); adversarial verification of findings already exists in emberdoor-audit-sweep |
| 20 | `ai-security` | `engineering-team/skills/ai-security/SKILL.md` | FLAKY | **EXISTS** | emberdoor-ai/skills/harden-prompt; emberdoor-legal/agents/ai-governance-analyst | Injection resistance and governance exist; findings are not mapped to MITRE ATLAS (§6 W-F17) |
| 21 | `aws-solution-architect` | `engineering-team/skills/aws-solution-architect/SKILL.md` | FLAKY | **EXISTS** | emberdoor-ops/agents/cloud-architect | Provider-neutral target choice with exit cost |
| 22 | `azure-cloud-architect` | `engineering-team/skills/azure-cloud-architect/SKILL.md` | FLAKY | **EXISTS** | emberdoor-ops/agents/cloud-architect | As above |
| 23 | `cloud-security` | `engineering-team/skills/cloud-security/SKILL.md` | FLAKY | **DECLINE** | — | Live cloud-tenant posture scanning needs tenant credentials and a connector tier; IaC-side misconfiguration is covered by emberdoor-ops iac-engineer (policy-as-code). M36 is offensive testing, not posture. Residual in §6 W-F9 |
| 24 | `code-reviewer` | `engineering-team/skills/code-reviewer/SKILL.md` | FLAKY | **GAP** | REQ-K410E-012 | No general-purpose change reviewer in Emberdoor; overlaps ECC code-reviewer and superpowers requesting-code-review |
| 25 | `email-template-builder` | `engineering-team/skills/email-template-builder/SKILL.md` | FIRES | **DECLINE** | — | Transactional e-mail templating is product feature work for one vendor set; no recurring check |
| 26 | `embedded-iot-mentor` | `engineering-team/skills/embedded-iot-mentor/SKILL.md` | FIRES | **DECLINE** | — | Embedded/IoT is beyond the planning horizon (no stack milestone) |
| 27 | `engineering-skills` | `engineering-team/skills/engineering-skills/SKILL.md` | FLAKY | **DECLINE** | — | Router meta-skill; REQ-K410E-004 replaces the pattern |
| 28 | `epic-design` | `engineering-team/skills/epic-design/SKILL.md` | FIRES | **DECLINE** | — | Visual/cinematic landing design is out of mission (Emberdoor critiques interaction, not decoration: ux-architect) |
| 29 | `gcp-cloud-architect` | `engineering-team/skills/gcp-cloud-architect/SKILL.md` | FLAKY | **EXISTS** | emberdoor-ops/agents/cloud-architect | As 21 |
| 30 | `incident-commander` | `engineering-team/skills/incident-commander/SKILL.md` | FLAKY | **EXISTS** | emberdoor-quality/skills/postmortem; agents/sre-planner | Operational incident roles, severity, blameless review |
| 31 | `incident-response` | `engineering-team/skills/incident-response/SKILL.md` | FLAKY | **PLANNED** | M39 Incident response and DFIR (roadmap line 3344): Check A9, an evidence-preservation preflight on IR runbooks in RFC 3227 order | Security breach response with evidence preserved before destructive action |
| 32 | `ms365-tenant-manager` | `engineering-team/skills/ms365-tenant-manager/SKILL.md` | FLAKY | **DECLINE** | — | Microsoft 365 tenant administration: IT operations, no Emberdoor owner; AD hosts are M41 |
| 33 | `named-persona-adversarial-review` | `engineering-team/skills/named-persona-adversarial-review/SKILL.md` | FLAKY | **DECLINE** | — | Named-person personas (roadmap §4.1 evidence: personas are a strong negative for accuracy) |
| 34 | `red-green-proof` | `engineering-team/skills/red-green-proof/SKILL.md` | FIRES | **GAP** | REQ-K410E-010 | Fail-first evidence for a bug fix; overlaps superpowers test-driven-development / systematic-debugging |
| 35 | `red-team` | `engineering-team/skills/red-team/SKILL.md` | FIRES | **PLANNED** | M35 (roadmap line 3233): ROE skill emitting engagement.v1; M36 (line 3258) exit criterion: every phase skill refuses to proceed without an active engagement | Behind the engagement.v1 authorisation gate in emberdoor-core |
| 36 | `security-pen-testing` | `engineering-team/skills/security-pen-testing/SKILL.md` | FLAKY | **PLANNED** | M36 Red-team depth (roadmap line 3258): web/API phase at method level referencing OWASP WSTG; exit criterion as row 35 | Gated by engagement.v1 |
| 37 | `senior-architect` | `engineering-team/skills/senior-architect/SKILL.md` | FLAKY | **EXISTS** | emberdoor-dev/agents/solution-architect; skills/write-adr | Two-option minimum, weighted attributes, adr.v1 |
| 38 | `senior-backend` | `engineering-team/skills/senior-backend/SKILL.md` | SILENT | **EXISTS** | emberdoor-dev/agents/spring-engineer, fastapi-engineer, python-engineer; PLANNED M46 | Node/TS backend is M46 |
| 39 | `senior-computer-vision` | `engineering-team/skills/senior-computer-vision/SKILL.md` | FLAKY | **DECLINE** | — | Computer vision training is beyond horizon; emberdoor-data ml-engineer covers classical ML discipline only |
| 40 | `senior-data-engineer` | `engineering-team/skills/senior-data-engineer/SKILL.md` | FIRES | **GAP** | REQ-K410E-024 | Data-pipeline engineering (orchestrated DAGs, ELT, data contracts) has no Emberdoor owner or milestone |
| 41 | `senior-data-scientist` | `engineering-team/skills/senior-data-scientist/SKILL.md` | SILENT | **EXISTS** | emberdoor-data/agents/data-analyst; model-evaluator | Effect size with CI, leakage, subgroup analysis |
| 42 | `senior-devops` | `engineering-team/skills/senior-devops/SKILL.md` | SILENT | **EXISTS** | emberdoor-ops (pipeline-engineer, iac-engineer, container-engineer, kubernetes-engineer) | Split across owners deliberately |
| 43 | `senior-frontend` | `engineering-team/skills/senior-frontend/SKILL.md` | SILENT | **EXISTS** | emberdoor-dev/agents/angular-engineer, frontend-performance-engineer; PLANNED M45 | React/Next.js is M45 |
| 44 | `senior-fullstack` | `engineering-team/skills/senior-fullstack/SKILL.md` | FLAKY | **DECLINE** | — | Umbrella persona duplicating 37/38/43; stack choice is evaluate-technology |
| 45 | `senior-ml-engineer` | `engineering-team/skills/senior-ml-engineer/SKILL.md` | FLAKY | **EXISTS** | emberdoor-data/agents/mlops-engineer; emberdoor-ai/agents/rag-engineer | Serving, monitoring, rollback |
| 46 | `senior-prompt-engineer` | `engineering-team/skills/senior-prompt-engineer/SKILL.md` | FLAKY | **EXISTS** | emberdoor-ai/agents/prompt-engineer, llm-evaluator | Prompt as source with eval diff |
| 47 | `senior-qa` | `engineering-team/skills/senior-qa/SKILL.md` | FLAKY | **EXISTS** | emberdoor-quality/agents/test-strategist, e2e-engineer; PLANNED M45 | React testing specifics are M45 |
| 48 | `senior-secops` | `engineering-team/skills/senior-secops/SKILL.md` | SILENT | **EXISTS** | emberdoor-dev/agents/appsec-reviewer; skills/security-review | ASVS 5.0 mapped findings, verification gate |
| 49 | `senior-security` | `engineering-team/skills/senior-security/SKILL.md` | FLAKY | **EXISTS** | emberdoor-dev/skills/threat-model; agents/security-architect | STRIDE per boundary, mitigation bound to a test; DREAD is not used (deliberately) |
| 50 | `stripe-integration-expert` | `engineering-team/skills/stripe-integration-expert/SKILL.md` | FIRES | **DECLINE** | — | Single payment vendor integration; money movement is a Tier 2 connector action (M17) |
| 51 | `tdd-guide` | `engineering-team/skills/tdd-guide/SKILL.md` | SILENT | **GAP** | REQ-K410E-010 | Test-first workflow is the superpowers dependency being removed; the fail-first proof requirement lives here, the TDD discipline in the superpowers parity document |
| 52 | `tech-stack-evaluator` | `engineering-team/skills/tech-stack-evaluator/SKILL.md` | FLAKY | **EXISTS** | emberdoor-research/skills/evaluate-technology; agents/tech-scout | Fixed weights, maintenance signals, exit cost |
| 53 | `threat-detection` | `engineering-team/skills/threat-detection/SKILL.md` | FIRES | **DECLINE** | — | Threat hunting and IOC sweeps over telemetry are SOC operations; M38 (roadmap line 3316) only lints Sigma rules and ATT&CK tags (Check A8). Revisit with emberdoor-security after the Track V gate |
| 54 | `snowflake-development` | `engineering-team/snowflake-development/skills/snowflake-development/SKILL.md` | FLAKY | **DECLINE** | — | Single data-warehouse vendor; folded into the research question of REQ-K410E-024 |
| 55 | `agent-harness` | `engineering/agent-harness/skills/agent-harness/SKILL.md` | FIRES | **EXISTS** | emberdoor-core/skills/orchestrate; agents/emberdoor-orchestrator; hooks/stop-verify.mjs | Goal to waves with gates and verification before done |
| 56 | `agent-memory` | `engineering/agent-memory/skills/agent-memory/SKILL.md` | FIRES | **GAP** | REQ-K410E-015 | Provenance trace from an enforced rule back to the correction that created it |
| 57 | `agent-regression-evals` | `engineering/agent-regression-evals/skills/agent-regression-evals/SKILL.md` | FLAKY | **EXISTS** | emberdoor-ai/skills/build-eval-suite; agents/llm-evaluator | Paired comparison with uncertainty; overlaps ECC agent-eval, eval-harness |
| 58 | `agent-run-forensics` | `engineering/agent-run-forensics/skills/agent-run-forensics/SKILL.md` | FIRES | **GAP** | REQ-K410E-011 | Session forensics against the transcript; overlaps superpowers diagnosing-superpowers, ECC agent-introspection-debugging |
| 59 | `agenthub` | `engineering/agenthub/skills/agenthub/SKILL.md` | SILENT | **GAP** | REQ-K410E-016 | Best-of-N in worktrees selected by an executable check |
| 60 | `board` | `engineering/agenthub/skills/board/SKILL.md` | FIRES | **EXISTS** | emberdoor-core mcp blackboard_write/blackboard_read | Typed blackboard instead of a free-text board |
| 61 | `eval` | `engineering/agenthub/skills/eval/SKILL.md` | FLAKY | **GAP** | REQ-K410E-016 | Selection by metric or judge; Emberdoor allows only executable selection or a calibrated judge |
| 62 | `hub-init` | `engineering/agenthub/skills/hub-init/SKILL.md` | FIRES | **GAP** | REQ-K410E-016 | Competition set-up is part of the parallel-attempts mode |
| 63 | `hub-run` | `engineering/agenthub/skills/hub-run/SKILL.md` | FLAKY | **GAP** | REQ-K410E-016 | End-to-end run of the mode |
| 64 | `hub-status` | `engineering/agenthub/skills/hub-status/SKILL.md` | FLAKY | **GAP** | REQ-K410E-016 | Progress view; M66 office would render it |
| 65 | `merge` | `engineering/agenthub/skills/merge/SKILL.md` | FLAKY | **GAP** | REQ-K410E-016 | Land the winner, archive losers, clean worktrees |
| 66 | `spawn` | `engineering/agenthub/skills/spawn/SKILL.md` | FLAKY | **GAP** | REQ-K410E-016 | Spawn isolated attempts (isolation: worktree) |
| 67 | `ar-loop` | `engineering/autoresearch-agent/skills/ar-loop/SKILL.md` | FLAKY | **GAP** | REQ-K410E-017 | Scheduled loop iterations; schedule is a configuration of the loop, gated by budget |
| 68 | `ar-resume` | `engineering/autoresearch-agent/skills/ar-resume/SKILL.md` | FLAKY | **GAP** | REQ-K410E-017 | Resume from branch and results history |
| 69 | `ar-run` | `engineering/autoresearch-agent/skills/ar-run/SKILL.md` | FLAKY | **GAP** | REQ-K410E-017 | One keep/revert iteration |
| 70 | `ar-status` | `engineering/autoresearch-agent/skills/ar-status/SKILL.md` | FIRES | **GAP** | REQ-K410E-017 | Results view |
| 71 | `autoresearch-agent` | `engineering/autoresearch-agent/skills/autoresearch-agent/SKILL.md` | SILENT | **GAP** | REQ-K410E-017 | Metric-driven keep/revert optimisation; emberdoor-dev optimise-query is the one existing instance |
| 72 | `setup` | `engineering/autoresearch-agent/skills/setup/SKILL.md` | FIRES | **GAP** | REQ-K410E-017 | Experiment definition: target, eval command, metric, direction |
| 73 | `behuman` | `engineering/behuman/skills/behuman/SKILL.md` | FIRES | **DECLINE** | — | Conversational tone persona; out of mission |
| 74 | `book-to-skill` | `engineering/book-to-skill/skills/book-to-skill/SKILL.md` | FIRES | **GAP** | REQ-K410E-008 | Documents as an input to skill authoring (optional ingestion step) |
| 75 | `boost-asio-pro` | `engineering/boost-asio-pro/SKILL.md` | FIRES | **DECLINE** | — | C++ networking is beyond the planning horizon (no C++ stack milestone) |
| 76 | `caveman` | `engineering/caveman/skills/caveman/SKILL.md` | FLAKY | **DECLINE** | — | Terse output mode: a style, not a check; Emberdoor's lever on cost is M88 (measured overhead), not prose compression of answers |
| 77 | `chaos-engineering` | `engineering/chaos-engineering/skills/chaos-engineering/SKILL.md` | FLAKY | **GAP** | REQ-K410E-021 | Fault-injection experiments with steady state, abort criteria and blast radius |
| 78 | `claude-coach` | `engineering/claude-coach/skills/claude-coach/SKILL.md` | FIRES | **DECLINE** | — | Coaching on using Claude; out of mission |
| 79 | `cloud-finops` | `engineering/cloud-finops/skills/cloud-finops/SKILL.md` | not measured | **EXISTS** | emberdoor-economics/agents/finops-analyst | Cost drivers, commitments, waste; anomaly thresholds included |
| 80 | `code-tour` | `engineering/code-tour/skills/code-tour/SKILL.md` | FLAKY | **DECLINE** | — | Duplicate of ECC code-tour; owned by the ECC parity analysis |
| 81 | `coding-agent-rollout` | `engineering/coding-agent-rollout/skills/coding-agent-rollout/SKILL.md` | FLAKY | **EXISTS** | emberdoor-core/skills/audit-agent-surface | Settings linting (blanket allows, pre-approved destructive commands, credentials, unapproved MCP/plugins) is what audit-agent-surface audits; team adoption tracking is declined |
| 82 | `collab-proof` | `engineering/collab-proof/skills/collab-proof/SKILL.md` | FIRES | **DECLINE** | — | Contribution split narrative: no decision depends on it; REQ-K410E-011 keeps the evidence part |
| 83 | `commit-craft` | `engineering/commit-craft/skills/commit-craft/SKILL.md` | FLAKY | **EXISTS** | emberdoor-dev/skills/secret-hygiene (references/prevention.md: pre-commit and CI gates) | Staged-secret blocking is the pre-commit layer of secret-hygiene; commit splitting and message linting are owned by the ECC parity analysis (git-workflow, conventional-commit-review) |
| 84 | `data-quality-auditor` | `engineering/data-quality-auditor/skills/data-quality-auditor/SKILL.md` | FLAKY | **EXISTS** | emberdoor-data/skills/explore-dataset; agents/data-analyst | Profiling, missing values, outliers, leakage |
| 85 | `deep-learning-book` | `engineering/deep-learning-book/skills/deep-learning-book/SKILL.md` | FLAKY | **DECLINE** | — | Book study guide; out of mission |
| 86 | `demo-video` | `engineering/demo-video/skills/demo-video/SKILL.md` | FLAKY | **DECLINE** | — | Demo-video production; M86 covers Emberdoor's own demo, not a user capability |
| 87 | `docker-development` | `engineering/docker-development/skills/docker-development/SKILL.md` | FLAKY | **EXISTS** | emberdoor-ops/skills/containerise; agents/container-engineer | Image hardening, SIGTERM, size |
| 88 | `feature-flags-architect` | `engineering/feature-flags-architect/skills/feature-flags-architect/SKILL.md` | FLAKY | **GAP** | REQ-K410E-020 | Flag owner, expiry and stale-flag detection |
| 89 | `grill-me` | `engineering/grill-me/skills/grill-me/SKILL.md` | FLAKY | **DECLINE** | — | Interrogation of the user in a loop; superpowers brainstorming parity owns the elicitation pattern; requirements-analyst already rejects ambiguity with exact questions |
| 90 | `grill-with-docs` | `engineering/grill-with-docs/skills/grill-with-docs/SKILL.md` | FIRES | **GAP** | REQ-K410E-014 | Plan checked against accepted ADRs and glossary facts |
| 91 | `handoff` | `engineering/handoff/skills/handoff/SKILL.md` | FIRES | **EXISTS** | emberdoor-core/skills/handoff (handoff.v2) | Artifact-referencing handoff within budget |
| 92 | `helm-chart-builder` | `engineering/helm-chart-builder/skills/helm-chart-builder/SKILL.md` | FIRES | **EXISTS** | emberdoor-ops/agents/kubernetes-engineer | Workload hardening; a dedicated chart linter is not present (noted §6) |
| 93 | `hivemind` | `engineering/hivemind/SKILL.md` | FIRES | **DECLINE** | — | Delegation to another harness's free workers: unbounded third-party executors, credential and data-custody exposure; M68 routing is the sanctioned cost lever |
| 94 | `human-gate` | `engineering/human-gate/skills/human-gate/SKILL.md` | FIRES | **GAP** | REQ-K410E-025 | Enforced sign-off record (named reviewer, no open blocker, artifact unchanged since review); M17 plans an approver ledger only for Tier 2 connector actions |
| 95 | `i18n-localization` | `engineering/i18n-localization/skills/i18n-localization/SKILL.md` | FIRES | **GAP** | REQ-K410E-022 | i18n completeness checks |
| 96 | `karpathy-coder` | `engineering/karpathy-coder/skills/karpathy-coder/SKILL.md` | FIRES | **GAP** | REQ-K410E-012 | Diff discipline metrics |
| 97 | `kubernetes-operator` | `engineering/kubernetes-operator/skills/kubernetes-operator/SKILL.md` | FIRES | **DECLINE** | — | Kubernetes operator/CRD authoring is niche; kubernetes-engineer covers workloads |
| 98 | `llm-cost-optimizer` | `engineering/llm-cost-optimizer/skills/llm-cost-optimizer/SKILL.md` | FIRES | **EXISTS** | emberdoor-economics/agents/ai-cost-controller; skills/ai-spend-report | Prices only from pricing.json; cache break-even |
| 99 | `llm-wiki` | `engineering/llm-wiki/skills/llm-wiki/SKILL.md` | FIRES | **DECLINE** | — | Personal knowledge vault; Emberdoor memory is project-scoped by design |
| 100 | `memory-engineering` | `engineering/memory-engineering/skills/memory-engineering/SKILL.md` | FIRES | **EXISTS** | emberdoor-ai/agents/agent-architect | State object and memory design for the user's agents |
| 101 | `minimalist` | `engineering/minimalist/SKILL.md` | SILENT | **GAP** | REQ-K410E-012 | Overbuild as a measured diff property, not a style instruction |
| 102 | `mobile-release` | `engineering/mobile-release/skills/mobile-release/SKILL.md` | not measured | **PLANNED** | M52 iOS (roadmap line 3724): catches privacy-manifest, purpose-string and export-compliance issues before upload (K-I1–K-I6); M54 Store release (line 3772): hotfix lane, exit criterion "a release plan with a rollback step for a store build exits 1" | Store rejections are prevented before upload rather than triaged after |
| 103 | `prompt-governance` | `engineering/prompt-governance/skills/prompt-governance/SKILL.md` | FIRES | **EXISTS** | emberdoor-ai/skills/harden-prompt; agents/prompt-engineer | Prompt versioning with eval diff before ship |
| 104 | `readme-polish` | `engineering/readme-polish/SKILL.md` | not measured | **EXISTS** | emberdoor-research/skills/write-readme | First-success gate; Emberdoor rejects badge walls |
| 105 | `security-guidance` | `engineering/security-guidance/skills/security-guidance/SKILL.md` | FIRES | **GAP** | REQ-K410E-019 | Write-time insecure-pattern warning hook |
| 106 | `skill-retro` | `engineering/skill-retro/skills/skill-retro/SKILL.md` | FIRES | **GAP** | REQ-K410E-009 | Evidence-backed asset retro from local session history |
| 107 | `skillopt-sleep` | `engineering/skillopt-sleep/skills/skillopt-sleep/SKILL.md` | FIRES | **DECLINE** | — | Automatic self-modification from logged sessions: roadmap §9 declines automatic instincts (privacy and injection); REQ-K410E-009 keeps the evidence half |
| 108 | `agent-designer` | `engineering/skills/agent-designer/SKILL.md` | FLAKY | **EXISTS** | emberdoor-ai/agents/agent-architect; skills/design-agent-tools | Topology choice and safety envelope |
| 109 | `agent-regression-evals` | `engineering/skills/agent-regression-evals/SKILL.md` | not measured | **EXISTS** | emberdoor-ai/skills/build-eval-suite | Duplicate copy of row 57 |
| 110 | `agent-run-forensics` | `engineering/skills/agent-run-forensics/SKILL.md` | not measured | **GAP** | REQ-K410E-011 | Duplicate copy of row 58 |
| 111 | `agent-workflow-designer` | `engineering/skills/agent-workflow-designer/SKILL.md` | FLAKY | **EXISTS** | emberdoor-ai/agents/agent-architect | As 108 |
| 112 | `api-design-reviewer` | `engineering/skills/api-design-reviewer/SKILL.md` | FLAKY | **EXISTS** | emberdoor-dev/skills/design-api-contract, evolve-schema | Breaking-change classification, CI gates |
| 113 | `api-test-suite-builder` | `engineering/skills/api-test-suite-builder/SKILL.md` | FLAKY | **EXISTS** | emberdoor-quality/agents/contract-tester; skills/test-plan | Contract tests with stated limits |
| 114 | `browser-automation` | `engineering/skills/browser-automation/SKILL.md` | FLAKY | **DECLINE** | — | General scraping/form automation: terms-of-service and legal exposure; out of mission |
| 115 | `changelog-generator` | `engineering/skills/changelog-generator/SKILL.md` | FLAKY | **EXISTS** | emberdoor-oss/agents/release-communicator; skills/version-bump; emberdoor-ops/skills/release | SemVer from the real diff |
| 116 | `chaos-engineering` | `engineering/skills/chaos-engineering/SKILL.md` | not measured | **GAP** | REQ-K410E-021 | Duplicate copy of row 77 |
| 117 | `ci-cd-pipeline-builder` | `engineering/skills/ci-cd-pipeline-builder/SKILL.md` | FLAKY | **EXISTS** | emberdoor-ops/skills/scaffold-pipeline; agents/pipeline-engineer | SHA-pinned actions |
| 118 | `cloud-finops` | `engineering/skills/cloud-finops/SKILL.md` | not measured | **EXISTS** | emberdoor-economics/agents/finops-analyst | Duplicate copy of row 79 |
| 119 | `codebase-onboarding` | `engineering/skills/codebase-onboarding/SKILL.md` | SILENT | **DECLINE** | — | Duplicate of ECC codebase-onboarding; owned by the ECC parity analysis; emberdoor-core context-broker covers task-scoped orientation |
| 120 | `coding-agent-rollout` | `engineering/skills/coding-agent-rollout/SKILL.md` | not measured | **EXISTS** | emberdoor-core/skills/audit-agent-surface | Duplicate copy of row 81 |
| 121 | `commit-craft` | `engineering/skills/commit-craft/SKILL.md` | not measured | **EXISTS** | emberdoor-dev/skills/secret-hygiene | Duplicate copy of row 83 |
| 122 | `database-designer` | `engineering/skills/database-designer/SKILL.md` | FLAKY | **EXISTS** | emberdoor-dev/agents/database-architect | Schema design, keys, indexes |
| 123 | `database-schema-designer` | `engineering/skills/database-schema-designer/SKILL.md` | FLAKY | **EXISTS** | emberdoor-dev/agents/database-architect; skills/write-migration | ERD/DDL and migration plan |
| 124 | `dependency-auditor` | `engineering/skills/dependency-auditor/SKILL.md` | FLAKY | **EXISTS** | emberdoor-dev/agents/supply-chain-guardian; emberdoor-legal/skills/licence-audit | Reachability triage, licence compatibility |
| 125 | `engineering-advanced-skills` | `engineering/skills/engineering-advanced-skills/SKILL.md` | COMMAND_ONLY | **DECLINE** | — | Router meta-skill (as 27) |
| 126 | `env-secrets-manager` | `engineering/skills/env-secrets-manager/SKILL.md` | FLAKY | **EXISTS** | emberdoor-dev/skills/secret-hygiene | Rotation order, history scan, prevention gates |
| 127 | `feature-flags-architect` | `engineering/skills/feature-flags-architect/SKILL.md` | not measured | **GAP** | REQ-K410E-020 | Duplicate copy of row 88 |
| 128 | `focused-fix` | `engineering/skills/focused-fix/SKILL.md` | FLAKY | **EXISTS** | emberdoor-core/agents/context-broker; hooks/guard-write.mjs (read-before-write) | Map before change is enforced by the read-before-write gate |
| 129 | `full-page-screenshot` | `engineering/skills/full-page-screenshot/SKILL.md` | FLAKY | **DECLINE** | — | Screenshot tooling; a harness/browser capability, not an Emberdoor check |
| 130 | `game-universe-studio` | `engineering/skills/game-universe-studio/SKILL.md` | not measured | **DECLINE** | — | Game prototyping and asset generation; out of mission |
| 131 | `git-worktree-manager` | `engineering/skills/git-worktree-manager/SKILL.md` | FLAKY | **DECLINE** | — | Worktree isolation is native (isolation: worktree, WorktreeCreate); port and env allocation is application-specific |
| 132 | `i18n-localization` | `engineering/skills/i18n-localization/SKILL.md` | not measured | **GAP** | REQ-K410E-022 | Duplicate copy of row 95 |
| 133 | `interview-system-designer` | `engineering/skills/interview-system-designer/SKILL.md` | FIRES | **DECLINE** | — | Hiring-loop design is an HR workflow outside the engineering slice; M28 covers job ads, onboarding/offboarding and AI-screening flags only. Business-slice document carries the analysis |
| 134 | `kubernetes-operator` | `engineering/skills/kubernetes-operator/SKILL.md` | not measured | **DECLINE** | — | Duplicate copy of row 97 |
| 135 | `mcp-oauth-triage` | `engineering/skills/mcp-oauth-triage/SKILL.md` | FIRES | **EXISTS** | emberdoor-dev/agents/identity-engineer | OAuth 2.1, refresh rotation and reuse detection; M17 covers connector gating |
| 136 | `mcp-server-builder` | `engineering/skills/mcp-server-builder/SKILL.md` | FIRES | **EXISTS** | emberdoor-ai/skills/design-agent-tools | Tool contracts and side-effect classes; Emberdoor-authored platform servers are declined in roadmap §9 |
| 137 | `migration-architect` | `engineering/skills/migration-architect/SKILL.md` | FLAKY | **EXISTS** | emberdoor-dev/skills/write-migration; agents/migration-engineer | Expand/contract, lock avoidance |
| 138 | `mobile-release` | `engineering/skills/mobile-release/SKILL.md` | not measured | **PLANNED** | M52 and M54 (as row 102) | Duplicate copy of row 102 |
| 139 | `monorepo-navigator` | `engineering/skills/monorepo-navigator/SKILL.md` | FLAKY | **DECLINE** | — | Monorepo tool set-up is low value for Emberdoor's owners; affected-only CI is a pipeline-engineer concern |
| 140 | `observability-designer` | `engineering/skills/observability-designer/SKILL.md` | FLAKY | **EXISTS** | emberdoor-quality/agents/observability-engineer | OTel, RED/USE, actionable alerts |
| 141 | `performance-profiler` | `engineering/skills/performance-profiler/SKILL.md` | FLAKY | **EXISTS** | emberdoor-quality/agents/performance-engineer; emberdoor-dev/agents/frontend-performance-engineer | Measure before optimising |
| 142 | `pr-review-expert` | `engineering/skills/pr-review-expert/SKILL.md` | FLAKY | **GAP** | REQ-K410E-012 | As 24 |
| 143 | `rag-architect` | `engineering/skills/rag-architect/SKILL.md` | FLAKY | **EXISTS** | emberdoor-ai/agents/rag-engineer; skills/build-rag-pipeline | Retrieval metrics before prompts |
| 144 | `runbook-generator` | `engineering/skills/runbook-generator/SKILL.md` | FLAKY | **EXISTS** | emberdoor-core/agents/runbook-author; skills/runbook | Runbooks from commands actually run |
| 145 | `secrets-vault-manager` | `engineering/skills/secrets-vault-manager/SKILL.md` | FLAKY | **EXISTS** | emberdoor-dev/skills/secret-hygiene | Secret-manager migration and short-lived identity |
| 146 | `self-eval` | `engineering/skills/self-eval/SKILL.md` | SILENT | **DECLINE** | — | Self-grading without an external signal is a strong negative in Emberdoor's evidence review (roadmap §4.1); stop-verify demands a command instead |
| 147 | `ship-gate` | `engineering/skills/ship-gate/SKILL.md` | FLAKY | **GAP** | REQ-K410E-027 | Release-readiness verdict aggregated from check-result.v1 (lib/checks.mjs exists since M11); emberdoor-ops release has no preflight verdict |
| 148 | `skill-security-auditor` | `engineering/skills/skill-security-auditor/SKILL.md` | FLAKY | **GAP** | REQ-K410E-007 | Pre-install audit of third-party skills and plugins |
| 149 | `sample-text-processor` | `engineering/skills/skill-tester/assets/sample-skill/SKILL.md` | not measured | **DECLINE** | — | Test fixture for skill-tester, not a capability |
| 150 | `skill-tester` | `engineering/skills/skill-tester/SKILL.md` | FLAKY | **GAP** | REQ-K410E-006 | Bundled-script smoke and output-contract tests; structure checks exist in scripts/validate-assets.mjs |
| 151 | `slo-architect` | `engineering/skills/slo-architect/SKILL.md` | not measured | **EXISTS** | emberdoor-quality/skills/define-slo; agents/sre-planner | Multi-window burn-rate alerts |
| 152 | `spec-driven-workflow` | `engineering/skills/spec-driven-workflow/SKILL.md` | FLAKY | **EXISTS** | emberdoor-pmo/skills/write-requirements | Spec-first with Given/When/Then and traceability |
| 153 | `sql-database-assistant` | `engineering/skills/sql-database-assistant/SKILL.md` | FLAKY | **EXISTS** | emberdoor-dev/skills/optimise-query | EXPLAIN-driven loop |
| 154 | `tc-tracker` | `engineering/skills/tc-tracker/SKILL.md` | FIRES | **EXISTS** | emberdoor-core/skills/handoff | Change records across sessions via handoff.v2 and the blackboard |
| 155 | `tech-debt-tracker` | `engineering/skills/tech-debt-tracker/SKILL.md` | FLAKY | **GAP** | REQ-K410E-023 | Debt register from code signals |
| 156 | `slo-architect` | `engineering/slo-architect/skills/slo-architect/SKILL.md` | FLAKY | **EXISTS** | emberdoor-quality/skills/define-slo | Duplicate copy of row 151 |
| 157 | `spinning-up-deep-rl` | `engineering/spinning-up-deep-rl/skills/spinning-up-deep-rl/SKILL.md` | FLAKY | **DECLINE** | — | Deep RL study guide; out of mission |
| 158 | `statistical-analyst` | `engineering/statistical-analyst/skills/statistical-analyst/SKILL.md` | FIRES | **EXISTS** | emberdoor-data/agents/data-analyst | Effect size and CI, not bare p-values |
| 159 | `strict-api` | `engineering/strict-api/SKILL.md` | FIRES | **GAP** | REQ-K410E-013 | External symbol verification against the installed version |
| 160 | `terraform-patterns` | `engineering/terraform-patterns/skills/terraform-patterns/SKILL.md` | FLAKY | **EXISTS** | emberdoor-ops/agents/iac-engineer; skills/provision-environment | Remote state, drift, policy-as-code |
| 161 | `universal-scraping-architect` | `engineering/universal-scraping-architect/skills/universal-scraping-architect/SKILL.md` | FLAKY | **DECLINE** | — | As 114 |
| 162 | `workflow-builder` | `engineering/workflow-builder/skills/workflow-builder/SKILL.md` | FLAKY | **DECLINE** | — | Authoring a Workflow-tool script is covered by the harness's own workflow-authoring reference skill; Emberdoor ships three validated workflows (emberdoor-core/workflows) and validate-assets checks them |
| 163 | `write-a-skill` | `engineering/write-a-skill/skills/write-a-skill/SKILL.md` | FIRES | **GAP** | REQ-K410E-008 | Authoring skill for Emberdoor assets, trigger cases first; overlaps superpowers writing-skills, ECC skill-create |
| 164 | `zero-hallucination-coder` | `engineering/zero-hallucination-coder/skills/zero-hallucination-coder/SKILL.md` | FIRES | **GAP** | REQ-K410E-013 | As 159, plus map-before-act which the lateral protocol already gives |

### A.2 Root agents (35)

| # | Item | Path | Verdict | Emberdoor reference / REQ | Reason |
|---|---|---|---|---|---|
| 1 | `cs-growth-strategist` | `business-growth/cs-growth-strategist.md` | **DECLINE** | — | Business-growth orchestrator persona; outside the engineering slice; M24 plans pipeline-export lint only. The business-slice document carries the analysis |
| 2 | `cs-ceo-advisor` | `c-level/cs-ceo-advisor.md` | **EXISTS** | emberdoor-business/agents/decision-steward | Strategic decisions driven to a measured outcome; persona framing not adopted (roadmap §4.1) |
| 3 | `cs-cto-advisor` | `c-level/cs-cto-advisor.md` | **EXISTS** | emberdoor-dev/agents/solution-architect; emberdoor-research/agents/tech-scout | Technology strategy as ADRs with fitness functions; CTO persona not adopted |
| 4 | `CLAUDE.md` | `CLAUDE.md` | **DECLINE** | — | Not an agent (directory instructions file) |
| 5 | `cs-engineering-lead` | `engineering-team/cs-engineering-lead.md` | **EXISTS** | emberdoor-core/agents/emberdoor-orchestrator | Coordination of specialists in waves with contracts between them |
| 6 | `cs-workspace-admin` | `engineering-team/cs-workspace-admin.md` | **DECLINE** | — | Google Workspace administration; no Emberdoor owner (as skill row 2) |
| 7 | `cs-backend-engineer` | `engineering/cs-backend-engineer.md` | **EXISTS** | emberdoor-pmo/agents/requirements-analyst (NFR numbers first); emberdoor-dev/agents/solution-architect | The forcing-question idea (QPS, ratio, tenancy, RPO/RTO, SLO as numbers before a pattern) is Emberdoor's NFR rule; the deterministic profile picker is not adopted (stack profiles are M45–M50) |
| 8 | `cs-frontend-engineer` | `engineering/cs-frontend-engineer.md` | **EXISTS** | emberdoor-dev/agents/frontend-performance-engineer, accessibility-engineer, angular-engineer | LCP/bundle budgets and WCAG targets as numbers; React profile is M45 |
| 9 | `cs-fullstack-engineer` | `engineering/cs-fullstack-engineer.md` | **EXISTS** | emberdoor-core/agents/emberdoor-orchestrator | Fork into specialists after the grill; same pattern as feature-delivery playbook |
| 10 | `cs-karpathy-reviewer` | `engineering/cs-karpathy-reviewer.md` | **GAP** | REQ-K410E-012 | Diff-discipline review as a measured check |
| 11 | `cs-senior-engineer` | `engineering/cs-senior-engineer.md` | **DECLINE** | — | Umbrella senior-engineer persona (roadmap §4.1 personas); its parts map to specialists listed in the skills appendix |
| 12 | `cs-wiki-ingestor` | `engineering/cs-wiki-ingestor.md` | **DECLINE** | — | LLM wiki ingestion; personal knowledge vault out of mission (skill row 99) |
| 13 | `cs-wiki-librarian` | `engineering/cs-wiki-librarian.md` | **DECLINE** | — | As row 12 |
| 14 | `cs-wiki-linter` | `engineering/cs-wiki-linter.md` | **DECLINE** | — | As row 12; Emberdoor's memory linting is memory-curator |
| 15 | `cs-financial-analyst` | `finance/cs-financial-analyst.md` | **EXISTS** | emberdoor-economics/agents/business-case-analyst, cost-engineer | Cross-reference business slice; NPV/IRR, scenarios, sensitivity |
| 16 | `cs-aeo` | `marketing/cs-aeo.md` | **DECLINE** | — | Answer-engine optimisation is a marketing workflow, not in M25's lint scope (campaign links, built pages, consent basis); business-slice document carries the analysis |
| 17 | `cs-content-creator` | `marketing/cs-content-creator.md` | **DECLINE** | — | Content production; as row 16 |
| 18 | `cs-demand-gen-specialist` | `marketing/cs-demand-gen-specialist.md` | **DECLINE** | — | Demand generation; as row 16 |
| 19 | `cs-webinar-marketer` | `marketing/cs-webinar-marketer.md` | **DECLINE** | — | Webinar marketing; as row 16 |
| 20 | `Content Strategist` | `personas/content-strategist.md` | **DECLINE** | — | Persona agent; personas discarded by Emberdoor's evidence review (roadmap §4.1) |
| 21 | `DevOps Engineer` | `personas/devops-engineer.md` | **DECLINE** | — | Persona agent; emberdoor-ops specialists cover the work |
| 22 | `Finance Lead` | `personas/finance-lead.md` | **DECLINE** | — | Persona agent; emberdoor-economics covers the work |
| 23 | `Growth Marketer` | `personas/growth-marketer.md` | **DECLINE** | — | Persona agent; emberdoor-growth covers the work |
| 24 | `Product Manager` | `personas/product-manager.md` | **DECLINE** | — | Persona agent; emberdoor-pmo covers the work |
| 25 | `README.md` | `personas/README.md` | **DECLINE** | — | Not an agent (README) |
| 26 | `Solo Founder` | `personas/solo-founder.md` | **DECLINE** | — | Persona agent; emberdoor-growth and emberdoor-business cover the work |
| 27 | `Startup CTO` | `personas/startup-cto.md` | **DECLINE** | — | Persona agent; emberdoor-dev solution-architect and tech-scout cover the work |
| 28 | `Agent Name` | `personas/TEMPLATE.md` | **DECLINE** | — | Not an agent (template); the authoring contract is REQ-K410E-008 |
| 29 | `cs-agile-product-owner` | `product/cs-agile-product-owner.md` | **EXISTS** | emberdoor-pmo/agents/backlog-manager; skills/groom-backlog, run-sprint | SPIDR splitting, DoR, sprint mechanics |
| 30 | `cs-product-analyst` | `product/cs-product-analyst.md` | **DECLINE** | — | Product analytics persona; experiment reading is emberdoor-data data-analyst (effect size, CI); business-slice document carries the analysis |
| 31 | `cs-product-manager` | `product/cs-product-manager.md` | **EXISTS** | emberdoor-pmo/agents/requirements-analyst, roadmap-planner | PRD as requirement.v1; roadmap as plan.v1 |
| 32 | `cs-product-strategist` | `product/cs-product-strategist.md` | **DECLINE** | — | Strategy persona (vision, competitive landscape) outside the engineering slice; M32 (roadmap line 3101) only lints OKRs and board packs. Business-slice document carries the analysis |
| 33 | `cs-ux-researcher` | `product/cs-ux-researcher.md` | **EXISTS** | emberdoor-dev/agents/ux-architect; skills/ux-review | Task-based usability review; persona generation is not adopted |
| 34 | `cs-project-manager` | `project-management/cs-project-manager.md` | **EXISTS** | emberdoor-pmo/agents/delivery-reporter, scrum-facilitator, tracker-operator; skills/jira-setup | Jira/Confluence via tracker-operator |
| 35 | `cs-quality-regulatory` | `ra-qm-team/cs-quality-regulatory.md` | **DECLINE** | — | ISO 13485/MDR/FDA are sector standards declined in roadmap §9 (medical-device row); GDPR is emberdoor-legal privacy-review (EXISTS); business-slice document carries the analysis |

### A.3 Root commands (39)

| # | Item | Path | Verdict | Emberdoor reference / REQ | Reason |
|---|---|---|---|---|---|
| 1 | `a11y-audit` | `a11y-audit.md` | **EXISTS** | emberdoor-dev/skills/audit-accessibility | As skill row 1 |
| 2 | `changelog` | `changelog.md` | **EXISTS** | emberdoor-oss/skills/version-bump; emberdoor-ops/skills/release | Conventional-commit changelog and SemVer from the real diff |
| 3 | `chaos-experiment` | `chaos-experiment.md` | **GAP** | REQ-K410E-021 | Chaos experiment wizard |
| 4 | `code-to-prd` | `code-to-prd.md` | **GAP** | REQ-K410E-026 | Behaviour inventory from existing code, never presented as stakeholder intent |
| 5 | `competitive-matrix` | `competitive-matrix.md` | **DECLINE** | — | Competitive matrices are a marketing/strategy artefact outside the engineering slice; business-slice document carries the analysis |
| 6 | `cs-aeo` | `cs-aeo.md` | **DECLINE** | — | As agent row 16 |
| 7 | `cs-backend-review` | `cs-backend-review.md` | **EXISTS** | emberdoor-pmo/skills/write-requirements; emberdoor-dev/agents/solution-architect | As agent row 7 |
| 8 | `cs-engineer-grill` | `cs-engineer-grill.md` | **DECLINE** | — | Up to 21 serial forcing questions across three roles: duplicate of 7/9/10 and a known abandonment risk; write-requirements asks only what blocks acceptance |
| 9 | `cs-frontend-review` | `cs-frontend-review.md` | **EXISTS** | emberdoor-dev/agents/frontend-performance-engineer | As agent row 8 |
| 10 | `cs-fullstack-review` | `cs-fullstack-review.md` | **EXISTS** | emberdoor-core/agents/emberdoor-orchestrator | As agent row 9 |
| 11 | `cs-webinar` | `cs-webinar.md` | **DECLINE** | — | As agent row 19 |
| 12 | `financial-health` | `financial-health.md` | **EXISTS** | emberdoor-economics/skills/budget-tracking, business-plan | Cross-reference business slice |
| 13 | `flag-cleanup` | `flag-cleanup.md` | **GAP** | REQ-K410E-020 | Quarterly flag clean-up becomes a stale-flag check with owner and expiry |
| 14 | `focused-fix` | `focused-fix.md` | **EXISTS** | emberdoor-core/agents/context-broker; hooks/guard-write.mjs | As skill row 128 |
| 15 | `google-workspace` | `google-workspace.md` | **DECLINE** | — | As skill row 2 |
| 16 | `karpathy-check` | `karpathy-check.md` | **GAP** | REQ-K410E-012 | As skill row 96 |
| 17 | `okr` | `okr.md` | **DECLINE** | — | OKR generation is not adopted; M32 (roadmap line 3101) plans the lint that would check generated OKRs (exit criterion: a key result with no number exits 1). Business-slice document carries the analysis |
| 18 | `operator-audit` | `operator-audit.md` | **DECLINE** | — | As skill row 97 |
| 19 | `persona` | `persona.md` | **DECLINE** | — | Persona generation; Emberdoor does user research through ux-review and research-domain evidence, not synthetic personas |
| 20 | `pipeline` | `pipeline.md` | **EXISTS** | emberdoor-ops/skills/scaffold-pipeline | Stack detection then pipeline |
| 21 | `plugin-audit` | `plugin-audit.md` | **GAP** | REQ-K410E-006 | Author-side audit pipeline over one asset (structure, scripts, security phase, cross-platform); the security phase is REQ-K410E-007 |
| 22 | `prd` | `prd.md` | **EXISTS** | emberdoor-pmo/skills/write-requirements | Gated PRD that refuses to draft on unknowns is the requirements-analyst rejection list |
| 23 | `project-health` | `project-health.md` | **EXISTS** | emberdoor-pmo/skills/risk-review, status-report | Cross-reference business slice |
| 24 | `retro` | `retro.md` | **EXISTS** | emberdoor-pmo/skills/run-retrospective | Commitment to one change |
| 25 | `rice` | `rice.md` | **EXISTS** | emberdoor-pmo/skills/groom-backlog (step 7, density = value/effort) | Ordering by value density with a stated proxy; RICE is one value proxy |
| 26 | `saas-health` | `saas-health.md` | **EXISTS** | emberdoor-economics/agents/business-case-analyst | Unit economics (CAC, LTV, payback); benchmark tables are not adopted (unverified figures) |
| 27 | `seo-auditor` | `seo-auditor.md` | **PLANNED** | M25 Marketing (roadmap line 2900): outcome "lint ... built pages"; plugin map §3.3 assigns SEO lint on built HTML to emberdoor-marketing | Cross-reference business slice |
| 28 | `slo-design` | `slo-design.md` | **EXISTS** | emberdoor-quality/skills/define-slo | As skill row 151 |
| 29 | `sprint-health` | `sprint-health.md` | **EXISTS** | emberdoor-pmo/skills/run-sprint; agents/flow-analyst | Velocity is replaced by throughput and Monte Carlo |
| 30 | `sprint-plan` | `sprint-plan.md` | **EXISTS** | emberdoor-pmo/skills/run-sprint; groom-backlog | Capacity and DoR gate before commitment |
| 31 | `tc` | `tc.md` | **EXISTS** | emberdoor-core/skills/handoff | As skill row 154 |
| 32 | `tdd` | `tdd.md` | **GAP** | REQ-K410E-010 | Red-green proof; TDD discipline cross-referenced to superpowers parity |
| 33 | `tech-debt` | `tech-debt.md` | **GAP** | REQ-K410E-023 | As skill row 155 |
| 34 | `user-story` | `user-story.md` | **EXISTS** | emberdoor-pmo/skills/write-requirements; groom-backlog | User stories with Given/When/Then |
| 35 | `wiki-ingest` | `wiki-ingest.md` | **DECLINE** | — | As skill row 99 |
| 36 | `wiki-init` | `wiki-init.md` | **DECLINE** | — | As skill row 99 |
| 37 | `wiki-lint` | `wiki-lint.md` | **DECLINE** | — | As skill row 99 |
| 38 | `wiki-log` | `wiki-log.md` | **DECLINE** | — | As skill row 99 |
| 39 | `wiki-query` | `wiki-query.md` | **DECLINE** | — | As skill row 99 |

### A.4 Repository machinery and harness targets (90)

| # | Item | Path | Verdict | Emberdoor reference / REQ | Reason |
|---|---|---|---|---|---|
| 1 | `agent-launcher` | `agent-launcher/` | **DECLINE** | — | Scaffolds hosted agents in the vendor's cloud with bring-your-own-key curl scripts; Emberdoor designs agents (emberdoor-ai agent-architect) but does not provision hosted ones. Its six skills are verdicted in the business slice. The leaked-key payload scan idea is kept in REQ-K410E-007 |
| 2 | `orchestration` | `orchestration/ORCHESTRATION.md` | **EXISTS** | emberdoor-core/skills/orchestrate; playbooks/*.yaml; handoff.v2 | Emberdoor's waves are contract-validated; the source's persona layer is declined (roadmap §4.1) |
| 3 | `loop-library` | `loop-library/` | **GAP** | REQ-K410E-017 | The named end-state contract for loops (success, no-op, blocked, approval required, exhausted, stagnated; never report error or exhaustion as success) becomes acceptance criteria of REQ-K410E-017; the live external catalogue is declined |
| 4 | `standards/communication` | `standards/communication/communication-standards.md` | **EXISTS** | emberdoor-core/output-styles; AUTHORING.md | Tone rules; Emberdoor states them in AUTHORING and output styles |
| 5 | `standards/documentation` | `standards/documentation/documentation-standards.md` | **EXISTS** | AUTHORING.md; M02 page review dates | Emberdoor enforces docs rules through validate-assets and the site build |
| 6 | `standards/git` | `standards/git/git-workflow-standards.md` | **EXISTS** | emberdoor-core/hooks/guard-bash.mjs; emberdoor-dev/skills/secret-hygiene | Destructive git commands are blocked by hook; the source's rules are unenforced prose |
| 7 | `standards/quality` | `standards/quality/quality-standards.md` | **EXISTS** | scripts/validate-assets.mjs | Emberdoor's quality rules are mechanised; tool-execution rule maps to REQ-K410E-006 |
| 8 | `standards/security` | `standards/security/security-standards.md` | **EXISTS** | emberdoor-dev/skills/security-review, secret-hygiene | Write-time pattern warnings are REQ-K410E-019 |
| 9 | `standards/CLAUDE` | `standards/CLAUDE.md` | **DECLINE** | — | Claims "Required" enforcement with nothing behind it; the anti-pattern recorded in §6 W-S7 |
| 10 | `templates/agent-template` | `templates/agent-template.md` | **EXISTS** | AUTHORING.md §1.3; scripts/validate-assets.mjs | Emberdoor's agent contract is validated; the source template is not followed by its own newer agents |
| 11 | `templates/CLAUDE` | `templates/CLAUDE.md` | **DECLINE** | — | Directory note; no behaviour |
| 12 | `audit/newgen-2026-06` | `audit/newgen-2026-06/` | **GAP** | REQ-K410E-006 | A periodic whole-catalogue audit that executes each skill's claims found eleven correctness defects; Emberdoor has no equivalent sweep of its own assets |
| 13 | `audit/engineering-agentic-2026-07` | `audit/engineering-agentic-2026-07/` | **GAP** | REQ-K410E-017 | Agentic-readiness rubric (verification and loop discipline must both be present); loop discipline becomes REQ-K410E-017 criteria |
| 14 | `audit/pm-product-agentic-2026-07` | `audit/pm-product-agentic-2026-07/` | **DECLINE** | — | Same rubric on the business slice; cross-reference only |
| 15 | `audit/productivity-2026-07` | `audit/productivity-2026-07/` | **DECLINE** | — | Business slice; cross-reference only |
| 16 | `audit/human-review-2026-08` | `audit/human-review-2026-08/` | **GAP** | REQ-K410E-025 | Adopt the idea (human review rounds with a hard cap), not the package; feeds REQ-K410E-025 |
| 17 | `audit/pr-stream-2026-08` | `audit/pr-stream-2026-08/` | **EXISTS** | emberdoor-oss/skills/triage-inbox; agents/issue-triager | Pull-request triage with stated reasons |
| 18 | `audit/silent-skill-triggers-2026-11` | `audit/silent-skill-triggers-2026-11/README.md` | **GAP** | REQ-K410E-004 | Prompt-time hint for measured-silent assets, measured with a hook-off control arm |
| 19 | `audit/verified-tier` | `audit/verified-tier/trigger_results.json` | **GAP** | REQ-K410E-003 | Machine-readable latest measurement per asset |
| 20 | `VERIFIED.md` | `VERIFIED.md` | **GAP** | REQ-K410E-003 | Generated activation register with staleness check |
| 21 | `audit_skills.py` | `scripts/audit_skills.py` | **DECLINE** | — | Always exits 0; a report nobody gates on. REQ-K410E-006 replaces it with a failing check |
| 22 | `build_verified_tier.py` | `scripts/build_verified_tier.py` | **GAP** | REQ-K410E-003 | Generator plus --check |
| 23 | `bump_plugin_versions.py` | `scripts/bump_plugin_versions.py` | **EXISTS** | emberdoor-oss/skills/version-bump; scripts/release-tags.mjs | Lockstep versioning |
| 24 | `check_command_refs.py` | `scripts/check_command_refs.py` | **EXISTS** | scripts/validate-assets.mjs (checkAgentRef, checkReferences) | Reference integrity |
| 25 | `check_docs_site.py` | `scripts/check_docs_site.py` | **EXISTS** | site build (npm run build) and M02 counts gate | Docs build strictly; counts checked |
| 26 | `check_dual_publish.py` | `scripts/check_dual_publish.py` | **DECLINE** | — | Emberdoor does not publish assets twice; the duplication it polices is a weakness to avoid (§6) |
| 27 | `check_frontmatter.py` | `scripts/check_frontmatter.py` | **EXISTS** | scripts/validate-assets.mjs | Frontmatter keys and loader-ignored keys rejected |
| 28 | `check_harness_installs.py` | `scripts/check_harness_installs.py` | **GAP** | REQ-K410E-018 | Install smoke per pilot harness in a temporary home |
| 29 | `check_harness_mirrors.py` | `scripts/check_harness_mirrors.py` | **GAP** | REQ-K410E-018 | Generated exports compared with a fresh regeneration |
| 30 | `check_listing_budget.py` | `scripts/check_listing_budget.py` | **GAP** | REQ-K410E-005 | Per-plugin listing budget with a baseline; Emberdoor's M88 budgets session tokens, not listing characters |
| 31 | `check_model_freshness.py` | `scripts/check_model_freshness.py` | **EXISTS** | emberdoor-core/data/models.json; lib/models.mjs (M68) | Sourced model registry with expiry |
| 32 | `check_model_freshness_allowlist.txt` | `scripts/check_model_freshness_allowlist.txt` | **DECLINE** | — | Data file of the script above |
| 33 | `check_paths.py` | `scripts/check_paths.py` | **EXISTS** | scripts/validate-assets.mjs (checkReferences) | Referenced files must exist |
| 34 | `check_paths_allowlist.txt` | `scripts/check_paths_allowlist.txt` | **DECLINE** | — | Data file of the script above |
| 35 | `check_plugin_json.py` | `scripts/check_plugin_json.py` | **EXISTS** | scripts/validate-assets.mjs | Manifest shape and marketplace agreement |
| 36 | `check_plugin_versions.py` | `scripts/check_plugin_versions.py` | **EXISTS** | scripts/release-tags.mjs; publish-release runbook | Lockstep versions |
| 37 | `check_skill_names.py` | `scripts/check_skill_names.py` | **GAP** | REQ-K410E-005 | Built-in name collision check folds into the listing gate |
| 38 | `check_skill_router.py` | `scripts/check_skill_router.py` | **GAP** | REQ-K410E-004 | Route integrity and offline precision/recall |
| 39 | `codex-install.bat` | `scripts/codex-install.bat` | **DECLINE** | — | Harness installer outside the 1–2 pilot harnesses (D24) |
| 40 | `codex-install.sh` | `scripts/codex-install.sh` | **GAP** | REQ-K410E-018 | Only if Codex is chosen as a pilot harness |
| 41 | `convert.sh` | `scripts/convert.sh` | **GAP** | REQ-K410E-018 | Conversion with a declared capability-loss matrix; the source's lossy, untested conversion is the anti-pattern |
| 42 | `derive_counters.py` | `scripts/derive_counters.py` | **EXISTS** | scripts/lib/counts-gate.mjs (M02) | Counts derived from the tree and checked |
| 43 | `docs_hooks.py` | `scripts/docs_hooks.py` | **DECLINE** | — | MkDocs build plumbing; Emberdoor's site uses its own build |
| 44 | `docs_nav_labels.json` | `scripts/docs_nav_labels.json` | **DECLINE** | — | Docs data |
| 45 | `docs_start_here.json` | `scripts/docs_start_here.json` | **DECLINE** | — | Docs data |
| 46 | `export_hero.py` | `scripts/export_hero.py` | **DECLINE** | — | Marketing image export |
| 47 | `extract_release_notes.py` | `scripts/extract_release_notes.py` | **EXISTS** | publish-release runbook (notes cut from the CHANGELOG section) | Same rule |
| 48 | `gemini-install.sh` | `scripts/gemini-install.sh` | **GAP** | REQ-K410E-018 | Only if Gemini CLI is chosen as a pilot harness |
| 49 | `generate-docs.py` | `scripts/generate-docs.py` | **EXISTS** | site/ build | Generated docs pages |
| 50 | `install.sh` | `scripts/install.sh` | **GAP** | REQ-K410E-018 | Installer for converted harnesses; untested in the source |
| 51 | `listing_budget_baseline.txt` | `scripts/listing_budget_baseline.txt` | **GAP** | REQ-K410E-005 | Baseline data |
| 52 | `openclaw-install.sh` | `scripts/openclaw-install.sh` | **DECLINE** | — | Outside the pilot harnesses |
| 53 | `review-new-skills.sh` | `scripts/review-new-skills.sh` | **DECLINE** | — | Manual, calls paths that no longer exist; REQ-K410E-006 is the enforced version |
| 54 | `smoke_exceptions.txt` | `scripts/smoke_exceptions.txt` | **GAP** | REQ-K410E-006 | Exception list that may only shrink |
| 55 | `smoke_json_baseline.txt` | `scripts/smoke_json_baseline.txt` | **GAP** | REQ-K410E-006 | Grandfather list that may only shrink |
| 56 | `smoke_json_output.py` | `scripts/smoke_json_output.py` | **GAP** | REQ-K410E-006 | Declared JSON output must validate |
| 57 | `smoke_scripts.py` | `scripts/smoke_scripts.py` | **GAP** | REQ-K410E-006 | Every bundled script runs on --help within a time limit |
| 58 | `sync-codebuff-skills.py` | `scripts/sync-codebuff-skills.py` | **DECLINE** | — | Unadvertised, untested harness |
| 59 | `sync-codex-skills.py` | `scripts/sync-codex-skills.py` | **GAP** | REQ-K410E-018 | Pilot-harness only |
| 60 | `sync-gemini-skills.py` | `scripts/sync-gemini-skills.py` | **GAP** | REQ-K410E-018 | Pilot-harness only; the source's mapping of agents and commands into skills is declined |
| 61 | `sync-hermes-skills.py` | `scripts/sync-hermes-skills.py` | **DECLINE** | — | Outside the pilot harnesses |
| 62 | `sync-vibe-skills.py` | `scripts/sync-vibe-skills.py` | **DECLINE** | — | Outside the pilot harnesses |
| 63 | `sync_agents_marketplace.py` | `scripts/sync_agents_marketplace.py` | **DECLINE** | — | Codex plugin catalogue; outside the pilot harnesses |
| 64 | `sync_skill_bundles.py` | `scripts/sync_skill_bundles.py` | **DECLINE** | — | Maintains duplicate publication; avoided by design |
| 65 | `tessl_review_parse.py` | `scripts/tessl_review_parse.py` | **DECLINE** | — | Third-party scoring service; Emberdoor measures activation and outcomes directly |
| 66 | `test_derive_counters.py` | `scripts/test_derive_counters.py` | **EXISTS** | plugins/*/test (counts-gate fixture test, M02) | Tested counts gate |
| 67 | `triage_snapshot.py` | `scripts/triage_snapshot.py` | **EXISTS** | emberdoor-oss/skills/triage-inbox | Treats issue text as untrusted |
| 68 | `vibe-install.sh` | `scripts/vibe-install.sh` | **DECLINE** | — | Outside the pilot harnesses |
| 69 | `evals/run_evals.py` | `scripts/evals/run_evals.py` | **GAP** | REQ-K410E-001 | Isolated real-harness trigger trials and behaviour pairs |
| 70 | `evals/trigger_gate.py` | `scripts/evals/trigger_gate.py` | **GAP** | REQ-K410E-002 | Held-out, same-job base arm, NOT_MEASURED fails |
| 71 | `evals/generate_trigger_cases.py` | `scripts/evals/generate_trigger_cases.py` | **GAP** | REQ-K410E-001 | Drafted cases are allowed only as `origin: generated` and never count as reviewed |
| 72 | `evals/report.py` | `scripts/evals/report.py` | **GAP** | REQ-K410E-003 | Scoreboard with regression flags |
| 73 | `evals/inventory.py` | `scripts/evals/inventory.py` | **GAP** | REQ-K410E-001 | Coverage of assets by cases |
| 74 | `evals/common.py` | `scripts/evals/common.py` | **GAP** | REQ-K410E-001 | Shared runner (transcript parsing of Skill calls) |
| 75 | `evals/cases` | `scripts/evals/cases/ (trigger, heldout, behaviour)` | **GAP** | REQ-K410E-001 | Case sets; behaviour cases overlap M84 outcome eval (PLANNED) |
| 76 | `evals/fixtures` | `scripts/evals/fixtures/` | **GAP** | REQ-K410E-001 | Deliberately broken inputs for behaviour cases; Emberdoor's equivalent is the outcome eval dataset (M84) plus activation fixtures |
| 77 | `evals/README` | `scripts/evals/README.md` | **GAP** | REQ-K410E-001 | Method, cost model and gate documentation; analysed in §2.3 |
| 78 | `harness:antigravity` | `convert.sh target` | **DECLINE** | — | Not a pilot harness (D24) |
| 79 | `harness:cursor` | `convert.sh target` | **GAP** | REQ-K410E-018 | Candidate pilot harness; the choice is open (§7 Q5) |
| 80 | `harness:aider` | `convert.sh target` | **DECLINE** | — | Always-loaded concatenation contradicts M88 token budgets |
| 81 | `harness:kilocode` | `convert.sh target` | **DECLINE** | — | Rules without descriptions cannot be routed |
| 82 | `harness:windsurf` | `convert.sh target` | **DECLINE** | — | Not a pilot harness |
| 83 | `harness:opencode` | `convert.sh target` | **GAP** | REQ-K410E-018 | Candidate pilot harness; the choice is open (§7 Q5) |
| 84 | `harness:augment` | `convert.sh target` | **DECLINE** | — | Not a pilot harness; source docs and script disagree |
| 85 | `harness:codex` | `codex-install.sh, sync-codex-skills.py` | **GAP** | REQ-K410E-018 | Candidate pilot harness; the choice is open (§7 Q5) |
| 86 | `harness:gemini` | `gemini-install.sh, sync-gemini-skills.py` | **GAP** | REQ-K410E-018 | Candidate pilot harness; the choice is open (§7 Q5) |
| 87 | `harness:openclaw` | `openclaw-install.sh` | **DECLINE** | — | Not a pilot harness |
| 88 | `harness:hermes` | `sync-hermes-skills.py` | **DECLINE** | — | Not a pilot harness |
| 89 | `harness:vibe` | `sync-vibe-skills.py, vibe-install.sh` | **DECLINE** | — | Not a pilot harness |
| 90 | `harness:codebuff` | `sync-codebuff-skills.py` | **DECLINE** | — | Unadvertised and untested in the source |
