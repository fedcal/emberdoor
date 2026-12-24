# Competitors and how they communicate their presence (market-presence analysis)

Status: DRAFT 2 (evidence, communication anatomy, differences). Matrix, requirements and weaknesses follow in the next commits.

## 1. Header

| Field | Value |
|---|---|
| Question (maintainer, 2026-12-08) | "Are there plugins on the market similar to mine? How do they communicate their presence? How do they differ?" |
| Date of all runtime retrievals | 2026-12-08 (UTC 08:16 onward) unless a row says otherwise |
| Method | `gh api repos/<r>` (stars, forks, open issues, created, pushed, licence, topics, homepage), `gh api repos/<r>/readme` raw, `gh search repos`, `gh api search/repositories?q=topic:`, HN Algolia API (`hn.algolia.com/api/v1/search`), `curl` of `code.claude.com/docs/en/*`, local read of the Anthropic marketplace copy under `~/.claude/plugins/marketplaces/claude-plugins-official/` (synced 2026-12-08 09:12 local) |
| Not covered here | catalogue contents of superpowers, ECC, alirezarezvani/claude-skills (other analyses); this file covers their market presence only |
| Rule | Nothing from recall. Anything not retrieved is marked "not retrieved". Counts are star counts on the retrieval date, which move daily. Descriptions of other projects are in my own words; short quotes are limited to taglines. |
| Emberdoor baseline | `fedcal/emberdoor`: 0 stars, 0 forks, 6 open issues, created 2026-09-03, pushed 2026-12-08, Apache-2.0, 18 topics, homepage `https://emberdoor.federicocalo.dev`, 11 releases (`gh api repos/fedcal/emberdoor`), marketplace version 0.2.9. |

Prior work not repeated: `.foundry/scratch/positioning-2026-12-05/positioning.md` section 4 (alternatives table) and `user-pain-evidence.md`. This file adds what that table marked "unverified" (BMAD, spec-kit, native memory, hookify/security-guidance contents) and the whole communication dimension.

## 2. Finding that governs the rest

The sentence Emberdoor's positioning candidate A rests on (rules in CLAUDE.md that are only advice become enforced by hooks) is already the main promise of at least six public projects found on 2026-12-08, some with measured numbers and larger audiences than Emberdoor's (0 stars). Section 3.1 lists them. Anthropic's own documentation states the premise ("CLAUDE.md is context, not enforced configuration; use settings for technical enforcement"), which validates the problem and also removes it as a differentiator: it is common knowledge. Emberdoor's defensible ground is therefore not the premise but (a) the set (handoff schemas, memory, runbooks, gates together), (b) published, measured, honest limits and outcomes (M83, M84, M89), and (c) a pre-registered evaluation. None of those exists yet as a published artefact (0 run files today per M84 text).

## 3. Retrieved evidence

### 3.1 Direct competitors: enforcement through hooks / guardrails

Raw metadata, all from `gh api repos/<r>` on 2026-12-08.

| Project | Stars | Forks | Created | Last push | Licence | One-sentence claim (tagline, shortened) |
|---|---:|---:|---|---|---|---|
| Dicklesworthstone/destructive_command_guard (dcg) | 6,414 | 274 | 2026-01-07 | 2026-12-08 | custom ("NOASSERTION" in API; badge says custom) | Hook that blocks destructive commands before execution across many agents |
| kenryu42/claude-code-safety-net | 2,196 | 106 | 2025-12-25 | 2026-12-08 | MIT | Plugin that blocks destructive git/filesystem commands and secret access; parses what the command does |
| Cygnux-Labs/Tracekit | 1,014 | 173 | 2026-09-26 | 2026-12-07 | MIT | "Proof of what your AI agents actually did": pre-call checks plus signed tamper-evident log |
| duriantaco/skylos | 962 | 75 | 2025-04-28 | 2026-12-08 | Apache-2.0 | CLI and PR gate checking what coding agents changed before merge |
| coldteadotai/abide | 636 | 48 | 2026-09-18 | 2026-10-10 | MIT | Coding agents break your rules from the first edit; Abide catches them and makes the agent fix it |
| karanb192/claude-code-hooks | 594 | 52 | 2026-01-24 | 2026-12-01 | MIT | Guardrails for Claude Code and Codex: 22-plugin marketplace, guard-pack |
| me2resh/apexyard | 556 | 342 | 2026-04-05 | 2026-12-07 | MIT | Take agent-built code the last mile, safely to production (ticket, independent review, human merge gate) |
| rulebricks/claude-code-guardrails | 79 | 10 | 2026-01-15 | 2026-02-04 | MIT | Real-time guardrails via a hosted rules API; README now points to a commercial successor |
| tillmeier/claude-code-guardrails | 28 | 0 | 2026-08-31 | 2026-11-26 | MIT | Incident-derived hooks plus a plan/implement/verify/crosscheck loop |
| steward-kit/steward-kit | 0 | 0 | 2026-10-27 | 2026-10-27 | MIT | Twelve hooks that enforce the rules a CLAUDE.md only suggests, plus a free analyzer |
| brefledev/claudemd-prove-it | 2 | 0 | 2026-07-22 | 2026-11-24 | MIT | Audits which CLAUDE.md rules are actually backed by hooks or permissions |
| rohitayy/abide | 0 | 0 | 2026-07-06 | 2026-07-06 | MIT | Audits Claude Code transcripts against CLAUDE.md |
| nekocode/prompt-to-code-skill | 1 | 0 | 2026-07-05 | 2026-07-08 | none | Compiles CLAUDE.md rules into lint/hook/pre-commit enforcement |
| lliangcol/claude-md-governance | 0 | 0 | 2026-05-31 | 2026-07-30 | MIT | Keep CLAUDE.md short, make rules enforceable |

Search footprint: `topic:claude-code-hooks` returns 1,166 repositories, `topic:claude-code-plugins` 1,216, `topic:claude-code-plugin` 19,802, `topic:claude-code-guardrails` 0, `topic:claude-code-security` 4 (`gh api search/repositories`, 2026-12-08). Emberdoor carries `claude-code-hooks`, `guardrails`, `claude-code-plugin(s)`, `claude-code-marketplace`.

What each enforces and how (from the READMEs fetched 2026-12-08):

- **abide (coldteadotai)**: enforces project instruction files (AGENTS.md, CLAUDE.md) on every edit or turn by asking a hosted "decision model" one typed question per rule and receiving a probability; the agent is told which rule broke and repairs it. Works with Claude Code, Codex, OpenCode, Pi. Install: `npx @coldtea/abide login` then `npx @coldtea/abide init` (two commands, needs a vendor or gateway API key). Published numbers on the first screen: 93 real sessions, 1,256 edits, 147 turns, about 300 ms and a tenth of a cent per turn, with an independent reviewer confirming part of the flags (10 of 39 edits, 11 of 15 turns per the README). Has a demo video, hero line, badges for agents and licence. This is the closest to Emberdoor's candidate-A claim and it publishes a measurement. Weakness it states itself: it relies on a model judgement and a third-party service.
- **steward-kit**: twelve stdlib Python hooks (size caps, spawn tier guard, tmux guard, correction nudges) plus a browser "analyzer" that shows which CLAUDE.md rules a hook could enforce, a GitHub Action, and a data report "The state of CLAUDE.md, October 2026" (492 public CLAUDE.md files, median 8 rules, 22% configure any hook). A paid report exists ("sample of the paid report"). Install is manual copy (clone, cp, merge JSON snippet): high friction, zero stars. Its content-marketing move (a dataset about the market) is the pattern worth noting.
- **destructive_command_guard**: fast Rust binary hook, blocks destructive shell/git/SQL commands, 10+ agent harnesses listed (Claude Code, Codex CLI, Gemini CLI, Copilot CLI, Cursor, others), verified installers with pinned SHA256 and Minisign signature, coverage badge. README is 213 KB. HN: Show HN 2026-01-31 (3 points) and 2026-07-12 (2 points); presence came from stars not HN.
- **claude-code-safety-net**: parses command semantics (wrapping or flag reordering does not hide it), blocks secrets access (SSH keys, .env), fails to a safe state on bad config, own docs site `ccsafetynet.com`, sponsor block on README, translations (zh-Hans, ja), Windows/macOS/Linux badges, codecov. HN Show HN 2025-12-26: 61 points, 69 comments (id 46388882).
- **Tracekit**: tool-call policy (allow/deny/hold for a person) plus signed hash-chain log by a signer the agent cannot reach, offline verification in Python/TS/Go, PyPI package `tracekit-ai`, "works with 43 agents and frameworks" badge, four headline numbers on the first screen each with an evidence code (e.g. 8 of 8 tamper attacks over 480 trials; 1,191 of 1,191 harmful calls stopped with 1 false alarm in 1,066; under 1 ms added at p99), CI badge, "pilot it with us" call to action. It is the best example of publishing proof on the first screen, and is positioned at audit and compliance, not at CLAUDE.md rules.
- **karanb192/claude-code-hooks**: guard-pack (secret reads, dangerous commands, test disabling, destructive git), 22-plugin marketplace, Claude Code and Codex install, "4253 tests passing" badge, live site and catalogue, demo table.
- **apexyard**: process-level governance (ticket for every change, independent reviewer, merge gate closed until a named human approves the exact commit); fork-an-ops-repo model, shell hooks, own site apexyard.ai; 342 forks on 556 stars (forking is its install path).
- **skylos**: PR-time gate rather than session-time hooks.
- **Rule-audit tools** (claudemd-prove-it, rohitayy/abide, claude-md-governance, prompt-to-code-skill): zero to two stars each; they confirm the problem is being noticed independently. claudemd-prove-it quotes the Claude Code docs sentence "Claude treats them as context, not enforced configuration" in its first lines, so that sentence is already the shared rhetorical opening of the category.

### 3.2 Anthropic first-party plugins (local copy read 2026-12-08)

Marketplace `claude-plugins-official`: 316 plugin entries in `.claude-plugin/marketplace.json` (local copy); repo `anthropics/claude-plugins-official` 49,397 stars, Apache-2.0, pushed 2026-12-08.

- **hookify 0.1.1** (author Anthropic): user rules as markdown files with front matter in `.claude/hookify.<name>.local.md`; events bash, file, stop, prompt; condition operators (regex, contains, not_contains); action `warn` (default) or `block`; created either from an explicit instruction or by `/hookify` analysing recent conversation for corrections; takes effect immediately without restart; hooks registered for PreToolUse, PostToolUse, Stop, UserPromptSubmit, implemented in Python 3. It ships an example `require-tests-stop.local.md` (disabled by default) that blocks stopping when the transcript contains none of `npm test|pytest|cargo test`. **This is a first-party, regex-level version of Emberdoor's headline "no completion claim without a test run" gate.** Emberdoor's difference per roadmap M89 limit 4: it checks that a test, build or lint command succeeded within the turn, not merely that a name appears. Emberdoor must show that difference with a test, otherwise a reader sees "hookify with more files".
- **security-guidance 2.0.23** (author named in plugin.json, Anthropic address): three layers: about 37 regex pattern warnings on Edit/Write, an LLM diff review on Stop fed back to Claude, an agentic reviewer on `git commit`. Config by environment variables (kill switch, per-layer switches, hourly cap on reviews, model pin, org policy file `claude-security-guidance.md`). Its README states the marketplace "ships enabled by default in Claude Code". Needs Python 3.8+, Claude Code >= 2.1.144 and credentials. It has a large test suite (dozens of test files under `tests/`). Mixed advisory and blocking behaviour (the Stop review loops until fixed).
- **claude-md-management 1.0.0**: a skill that audits CLAUDE.md quality against the codebase and a `/revise-claude-md` command that captures session learnings. Advisory memory hygiene; no enforcement.
- Other first-party entries relevant to Emberdoor's surface: `code-review`, `pr-review-toolkit`, `claude-security`, `ralph-loop`, `session-report`, `skill-creator`, `plugin-dev`, `receipts` (names only; contents not read).

### 3.3 Platform documentation (curl, 2026-12-08)

- `code.claude.com/docs/en/memory` (HTTP 200): CLAUDE.md is "context, not enforced configuration"; "Settings rules are enforced by the client regardless of what Claude decides"; "CLAUDE.md instructions shape Claude's behavior but are not a hard enforcement layer"; the page tells readers to use managed settings (`permissions.deny`, sandbox) for technical enforcement and CLAUDE.md for behaviour. Native features present: project/user/managed CLAUDE.md, `.claude/rules/` with `paths` front matter scoping, AGENTS.md handling, auto memory with `/memory`, `claudeMdExcludes`, a troubleshooting entry "Claude isn't following my CLAUDE.md".
- `code.claude.com/docs/en/discover-plugins` (200): official marketplace detail panes show "Last updated" and two **context cost** estimates ("Every turn" and "When invoked") for plugins in Anthropic's official marketplace. So context cost is now a first-party displayed number: a plugin outside that marketplace shows none. Relevant to M88 and to any Emberdoor listing there.
- `code.claude.com/docs/en/plugin-evals` (200): `claude plugin eval` runs a plugin against a suite of cases with graders (regex over reply, tool called, model rubric), compares against a **no-plugin baseline arm**, produces HTML/JSON reports, can gate CI; `claude plugin eval init` proposes cases. The page names an "early access" state in its troubleshooting list. This overlaps the design of M83/M84 (R0/R1 arms, B0/B1/B2) and is a platform-native way to produce the same evidence; Emberdoor's pre-registered Wilson-interval design is stricter, but a reader may ask why Emberdoor does not use the native tool.
- `code.claude.com/docs/en/mods` (200): a mods mechanism exists (relevant to M66's mod pane; already in the roadmap).
- Other docs pages in the nav (not read): plugin dependencies, "Recommend plugins", "Measure cost and usage", "Security and trust".

### 3.4 Adjacent methods

| Project | Stars | Forks | Created | Last push | Licence | Claim |
|---|---:|---:|---|---|---|---|
| github/spec-kit | 154,438 | 13,873 | 2025-08-21 | 2026-12-08 | MIT | "Build with a spec, fix a bug, or assess an idea, with your coding agent": toolkit of processes (SDD in core, bug fixing and idea assessment as extensions), docs site on GitHub Pages, translations (zh-CN, ja, ko), release badge |
| bmad-code-org/BMAD-METHOD | 56,342 | 6,237 | 2025-04-13 | 2026-12-08 | NOASSERTION in API (README badge says MIT) | "Agile AI Driven Development": a Chief-of-Staff agent plus specialist agents, modules ecosystem, Discord, docs site docs.bmad-method.org, install `npx bmad-method`, "100% free ... no paywalled workflows" |
| wshobson/agents | 43,340 | 4,588 | 2025-07-24 | 2026-12-07 | MIT | One collection across Claude Code, Codex, Cursor, OpenCode, Antigravity, Copilot, Pi; 93 plugins, 199 agents, 185 skills, 103 commands; generated adapters |
| mksglu/context-mode | 35,079 | 2,424 | 2026-02-23 | 2026-12-08 | NOASSERTION (source-available) | Keeps tool output out of the context window; 11 coding agents; zero telemetry; "free forever" with a separate hosted paid Gateway |
| davila7/claude-code-templates | 34,897 | 4,307 | 2025-07-04 | 2026-12-08 | MIT | Registry and CLI for Claude Code components (aitmpl.com) |
| parcadei/Continuous-Claude-v3 | 3,958 | 305 | 2025-12-23 | 2026-11-16 | MIT | Context management with ledgers and handoffs |
| thedotmack/claude-mem | 122,174 | 10,663 | 2025-08-31 | 2026-12-08 | Apache-2.0 | Persistent memory plugin (HN item 2026-10-29: "Installing claude-mem uploads your last 30 days of prompts to cmem.ai, no opt-in", 3 points, links an issue) |
| Yeachan-Heo/oh-my-claudecode | 41,253 | 3,674 | 2026-01-09 | 2026-12-08 | MIT | Multi-agent orchestration layer for Claude Code |
| ruvnet/claude-flow (ruflo) | 83,152 | 9,809 | 2025-06-02 | 2026-12-08 | MIT | Swarm orchestration; 595 open issues |
| first-fluke/oh-my-agent | 1,502 | 163 | 2026-01-30 | 2026-12-07 | MIT | Skills and specialist teams across several agents |
| nWave-ai/nWave | 639 | 71 | 2026-02-13 | 2026-11-19 | MIT | Agents that guide idea to working code with human control at each step |
| vshulcz/deja-vu | 1,765 | 214 | 2026-07-14 | 2026-12-07 | MIT | Zero-cloud local memory for 53 coding agents, 590-token MCP schema |
| hesreallyhim/awesome-claude-code | 59,623 | 5,058 | 2025-04-19 | 2026-12-08 | NOASSERTION | The curated list (1,490 open issues) |
| obra/superpowers | 334,648 | 29,902 | 2025-10-09 | 2026-12-08 | MIT | complete software development methodology for coding agents |
| affaan-m/ECC | 318,819 | 46,686 | 2026-01-18 | 2026-12-07 | MIT | agent harness performance optimisation system |
| alirezarezvani/claude-skills | 31,039 | 4,278 | 2025-10-19 | 2026-12-05 | MIT | skills catalogue |
| anthropics/knowledge-work-plugins | 37,723 | 4,213 | 2026-01-23 | 2026-12-08 | Apache-2.0 | role-based plugins |

Published outcome evidence (wshobson/agents, `docs/verified/README.md`, fetched 2026-12-08): scorecards dated 2026-11-23, five runs on each of six cases per workflow, Claude Code 2.1.330 with a pinned haiku model; two workflows: debug 29/30 (97%, Wilson 83-99%), ship-feature 20/30 (67%, 49-81%); deterministic judge (no model grading), hidden tests, checks that fail a run when a test file is deleted or skipped or a git hook is bypassed; three public and three private cases, private ones released quarterly; states that the free workflows are not yet measured as baselines. Paid layer "Verified" sold by a company the maintainer founded, disclosed on the same page. Its LLM-judge and Monte Carlo layers are labelled experimental and unvalidated against human labels.

### 3.5 Agent-office and visualiser projects (M66)

| Project | Stars | Created | Last push | Licence | Form |
|---|---:|---|---|---|---|
| pablodelucca/pixel-agents | 10,608 | 2026-02-08 | 2026-11-29 | MIT | VS Code extension (VS Code Marketplace and Open VSX) and `npx pixel-agents` browser app; Discord; website; badges for installs and npm downloads; Claude Code only today |
| W17ant/Claude-Office | 444 | 2026-03-17 | 2026-12-06 | MIT | Isometric pixel office driven by Claude Code hooks and WebSocket; rooms, seasons, sound, chat panel, phone via QR; CHANGELOG-led README |
| rolandal/pixel-agents-standalone | 59 | 2026-08 | 2026-08-12 | MIT | Standalone web app |
| rdwnilyas-coder/pixel-hero-agents | 17 | 2026-06 | 2026-06-20 | NOASSERTION | Animal-character dashboard |
| oiuv/Star-Office-UI, ailtonloures/agents-office, dioKR/wamad, FomoDonkey/VisualAgents, anduong96/agents-story, Sebaspelusa/pixel-office, others | 2-4 each | 2026 | 2026 | mixed | The query "claude code agent office pixel art" returned 31 repositories on 2026-12-08 |

HN: "Pixel Agents - A pixel-art mission control for your Claude Code agents" (a different repository, mateovalle/pixel-agents) 5 points on 2026-09-16; Arcane Agents 4 points; none above 10 points among those returned. The category is crowded (31 repositories), and the leader (10.6k stars) already ships both a VS Code and a browser form with a Discord. The M66 roadmap text cites alminisl/agent-office as inspiration; it does not name pablodelucca/pixel-agents or W17ant/Claude-Office. See REQ-MKT later.

### 3.6 Hacker News presence (Algolia API, 2026-12-08; results are the top hits returned for each query, not an exhaustive census)

| Item | Date | Points / comments | Note |
|---|---|---|---|
| Show HN: Claude Code plugin that catches destructive git and filesystem commands (safety-net) | 2025-12-26 | 61 / 69 | direct competitor; a narrow, concrete, one-sentence claim |
| "MCP server that reduces Claude Code context consumption by 98%" (context-mode blog) | 2026-02-28 | 570 / 107 | headline with a number; the README now cites it as adoption proof |
| Show HN: Context Mode, 315 KB of MCP output becomes 5.4 KB | 2026-02-25 | 84 / 23 | same project, concrete before/after numbers in title |
| "A Rave Review of Superpowers (For Claude Code)" | 2026-04-03 | 50 / 25 | third-party review, not the author |
| "Superpowers" repository link | 2026-03-18 | 5 / 0 | the 334k-star project's own submission got 5 points |
| ECC submissions | 2026-01 to 2026-06 | 2 points each | the 318k-star project's HN presence is negligible |
| spec-kit "Toolkit to help you get started with SDD" | 2025-11-03 | 84 / 42 | plus critiques: marmelab 225 / 191 (2025-11-15), Fowler article 128 / 32 |
| I benchmarked Claude Code's caveman plugin against "be brief" | 2026-04-29 | 89 / 67 | a benchmark post by a third party outperformed most Show HNs in the space |
| Show HN: Statewright, visual state machines that make AI agents reliable | 2026-05-12 | 126 / 59 | a reliability-framed competitor |
| Anthropic "Customize Claude Code with plugins" | 2025-10-09 | 48 / 9 | platform announcement |
| Claude Code plugin that plays a Mr. Meeseeks voice line | 2026-07-13 | 132 / 56 | novelty outperforms utility |
| dcg Show HN | 2026-01-31, 2026-07-12 | 3, 2 | 6.4k stars with almost no HN |
| abide, steward-kit, Tracekit (Cygnux), apexyard | | not found by the queries run | "not retrieved" is not "does not exist" |

Reading: the two largest projects (superpowers, ECC) did not grow through HN; their growth channel was not retrieved (not X, not newsletters: I did not query those). Concrete numbers in the title and a falsifiable claim are what the high-scoring items share.


### 3.7 Anatomy of how each project communicates presence

Release cadence from `gh api repos/<r>/releases?per_page=100` on 2026-12-08 (the API page cap is 100, so "100" means "at least 100"). "none" means no GitHub Releases object; it does not mean no versions (tags or package versions may exist, not checked).

| Project | Releases (count, latest, date) | Site or docs | Community link | Install, as the README gives it | First-screen devices |
|---|---|---|---|---|---|
| Emberdoor (fedcal/emberdoor) | 11, v0.2.9, 2026-12-05 (first 2026-09-03) | GitHub Pages site, EN and IT; Limits page linked in the nav line | GitHub Discussions enabled; no chat server found | `/plugin marketplace add fedcal/emberdoor` then three `/plugin install` lines (core, dev, quality); 4 commands | Hero "Rules applied, not suggested.", one-paragraph definition, a boxed "what applied means and where it stops" caveat, 2 badges (validate CI, licence), no demo, no numbers |
| abide | none | none beyond README and vendor site | none | `npx @coldtea/abide login`, `npx @coldtea/abide init`; 2 commands plus a paid or gateway API key | tagline, a bold line with four numbers, measurement footnote, demo video, SVG screenshots, badge for 4 agents and MIT |
| destructive_command_guard | 81, v0.18.1, 2026-12-06 (first 2026-01-12) | docs folder | none found | scripted installer with pinned SHA256 and Minisign verification; PowerShell variant | one-paragraph claim with a long list of agents, coverage and licence badges, illustration, TL;DR "problem / solution" |
| claude-code-safety-net | 100 or more, v2.9.2, 2026-12-08 | own domain ccsafetynet.com with docs and per-agent install pages | sponsors block | per-agent install pages (many agents listed with logos) | demo video at the top, CI, coverage, version, three OS badges, languages, sponsor strip |
| Tracekit | 22, v1.8.2, 2026-12-03 | README-centred; PyPI | "Pilot it with us" and Contribute | `pip` package, 5-second try | banner, bold one-paragraph claim, four evidence-coded numbers in a table, CI, licence, "43 agents and frameworks" badge, section nav |
| karanb192/claude-code-hooks | none | live site and catalogue | none | 2 commands for Claude Code (`/plugin marketplace add`, `/plugin install guard-pack@...`), 2 for Codex | stars, licence, CI and "4253 tests passing" badges, demo table |
| apexyard | 41, v5.10.1, 2026-10-24 | apexyard.ai | none found | fork the ops repo | logo, bold hero line, release, licence, site and stars badges |
| context-mode | 100 or more, v2.2.9, 2026-12-08 | contextmode.ai with a stats page | Discord | package install, 11 agents | bold claim, star and npm download counts "read 2026-12-08" with a stats.json, HN points quoted with a link, benchmark table, hosted paid tier disclosed |
| github/spec-kit | 100 or more, v1.4.8, 2026-12-04 | github.github.io/spec-kit | Discussions | `specify` CLI | logo, process table "choose your process", translations |
| BMAD-METHOD | 49, v7.2.1, 2026-12-07 | docs.bmad-method.org | Discord | `npx bmad-method` | banner, "Why" bullets including an explicit "truly open, not a funnel" line |
| wshobson/agents | none | docs folder | Discussions | `/plugin marketplace add wshobson/agents` then `/plugin install ...`; also make targets per harness | counts (93 plugins, 199 agents, 185 skills, 103 commands), harness matrix, a dated "Verified" scorecard with intervals, disclosure of the commercial layer |
| obra/superpowers | 17, v7.0.2, 2026-11-03 | none found in the metadata (homepage field not retrieved in the table) | none found | per-harness install notes | not re-read here (see other analyses) |
| affaan-m/ECC | 19, v2.2.3, 2026-10-01 | not retrieved | not retrieved | not re-read here | 118 KB README |
| pixel-agents | 9, v1.6.0, 2026-11-10 | pixel-agents.com | Discord, Discussions | `npx pixel-agents` or the VS Code extension; Open VSX; npm | version, installs, npm downloads, stars, licence, Discord badges; screenshot of the office |
| Claude-Office | 2, v1.3.0, 2026-11-16 | README only | none | npm scripts | "what's new" section, GIFs per feature, QR code for phone |
| Anthropic official | repo has no Releases; plugins carry versions | claude.ai/plugins directory, `/plugin > Discover`, docs pages | n/a | `/plugin install <name>@claude-plugins-official` (marketplace enabled by default per the security-guidance README) | the directory shows last-updated and a context-cost estimate per plugin |

Patterns, each observed in at least two rows:

1. **A number on the first screen with a method footnote** (abide, Tracekit, context-mode, wshobson). The numbers are specific (counts of sessions, trials, bytes, p99), not adjectives. Emberdoor has no number on its first screen.
2. **A demo asset in the first scroll** (abide video, safety-net video, karanb192 demo table, Claude-Office GIFs, pixel-agents screenshot). Emberdoor has none; M86 plans one at 30 seconds.
3. **One-sentence scope that names the harm**: "blocks destructive git and filesystem commands" (safety-net), "proof of what your agents did" (Tracekit). Narrow claims won the highest-scoring Show HN among the guardrail projects (61 points) while broad toolkits got 2 to 5.
4. **Two-command install or fewer** (abide, karanb192, pixel-agents `npx`). Emberdoor needs four; steward-kit needs a manual merge and has 0 stars.
5. **Adoption evidence quoted on the README itself with date and source** (context-mode: "read 2026-12-08", HN points with link). A reader can check it.
6. **Disclosure of a commercial layer next to the free one** (wshobson/agents, context-mode, rulebricks). Absent from the others; Emberdoor has none and says nothing either way.
7. **Own domain or a docs site** for the leaders in the narrow guardrail niche (ccsafetynet.com, apexyard.ai, contextmode.ai, pixel-agents.com). Emberdoor has a GitHub Pages site, EN and IT, which is a strength (bilingual) and a limit (no own domain).
8. **A dataset or benchmark that is itself content** (steward-kit "state of CLAUDE.md", 492 files; wshobson scorecards; context-mode benchmark table; the third-party caveman benchmark post, 89 points). Evidence artefacts are the most shareable assets in the set.
9. **Directory and list presence**: awesome-claude-code lists 281 entries; claude-code-safety-net appears there (2 matches in the README), superpowers appears (2); no match for abide, steward-kit, dcg, Tracekit, apexyard, context-mode, pixel-agents, Claude-Office, wshobson, spec-kit, BMAD, ECC, or Emberdoor in the README text fetched (string search on 2026-12-08; names in different spellings could be missed). So the largest projects reached 30k to 300k stars without that list.
10. **Presence is not HN.** The two largest projects (superpowers, ECC) have 2 to 5 point HN items. Their growth channel was not found by this research and must not be guessed. The honest conclusion: Emberdoor cannot copy a channel that was not observed.

#### Directory mechanics read at runtime (2026-12-08)

- Anthropic: `anthropics/claude-plugins-official` README says the repo now hosts only Anthropic's own plugins, third-party plugins are submitted at `claude.ai/directory/manage`, `marketplace.json` is being phased out for third parties, and pull requests there are not monitored. So the route for Emberdoor is the submission form; the terms of that form were not read (it needs a sign-in; not retrieved).
- awesome-claude-code `CONTRIBUTING.md`: a resource qualifies if at least 14 days old with continued commits, or has 100 stars; one recommendation at a time; must use the web issue form; no formal review process; the maintainer says users usually come before listing. Emberdoor (created 2026-09-03, active) meets the age rule; whether it was ever submitted was not retrieved.
- Official docs: plugin detail panes show a context-cost estimate only for plugins in Anthropic's official marketplace (docs page `discover-plugins`).

#### Name collision signal (for the maintainer; trademark and registry clearance are emberdoor-legal's)

`gh search repos foundry --sort stars` on 2026-12-08: `foundry-rs/foundry` (Ethereum toolkit) 10,799 stars is the top software hit after a course repository; `npm view` equivalent (`curl registry.npmjs.org/foundry`) returned HTTP 200 (a package of that name exists). Anthropic's own security-guidance README names "Foundry" five times as a cloud provider for Claude (Microsoft's), so within Claude Code documentation "Foundry" already means something else. `gh search repos "foundry claude code"` returned small repositories only (0 to 1 stars). This is a search-crowding cost for the life of the project (positioning.md recorded the name as settled on 2026-12-05; this adds a finding, it does not reopen the decision).

## 4. How Emberdoor differs, stated from the evidence

### 4.1 Where Emberdoor is different in a way a competitor reading this would have to give something up to follow

- **Schema-checked handoffs between agents** and **governed memory with contracts** are not features of any direct competitor read in 3.1 (their READMEs do not mention them; this is absence in the text fetched, not a proof of absence). Rung of the durability ladder: structural (a contract system the competitor would have to adopt across its own components). The cost is that it matters only to users running multi-agent work; no evidence yet says that is the larger share.
- **Published, pre-registered evaluation with the option of a null or negative result** (M83, M84). wshobson publishes intervals but only on its own paid workflows; abide publishes a replay of 93 sessions in its own repositories; Tracekit publishes attack trials. None of those is a pre-registered A/B with a no-tool arm that may conclude "within noise". Emberdoor has not run any of it: 0 run files in `evals/` today (`ls evals/runs` fails, 2026-12-08).
- **Honest limits as a first-class page** (M89, README caveat). Competitors state limits less prominently; this is a real trust device but it is also a promise of work not done.
- **Zero runtime dependencies in the kernel** (repo convention in CLAUDE.md) against Python plus pip (security-guidance), npm (abide, BMAD), Rust binary (dcg), hosted service (abide, rulebricks, context-mode Gateway).

### 4.2 Where Emberdoor is not different, or is behind

- **The completion-gate idea** appears first-party as a hookify example rule (disabled by default, text match on the transcript). Emberdoor's stricter check (command succeeded in the turn) is an implementation difference, not a category difference, and it is bounded by M89 limit 4.
- **Rule enforcement from CLAUDE.md text** is done by abide (model judge, published numbers, 636 stars in 80 days), steward-kit (twelve hooks plus analyzer plus a dataset), claudemd-prove-it (audit mapping). Emberdoor explicitly does not compile CLAUDE.md into rules (README). Whether that is a feature (determinism, no model call) or a gap is open, see REQ-MKT-005.
- **Destructive command and secret guards** are the most crowded niche: dcg (6.4k), safety-net (2.2k), karanb192 guard-pack, Tracekit, Gryph, parry-guard, agent-guard (3 of those from awesome-claude-code entries; stars not retrieved). Emberdoor's bash guard is one of several hundred such hooks, and a Show HN there scored 61 points once and 2 to 3 points repeatedly.
- **Reach**: dcg, abide, safety-net, wshobson, Tracekit (43 agents and frameworks per its badge) run on many harnesses; Emberdoor is Claude Code only by declared limit.
- **Presence**: 0 stars, 0 forks against 28 to 334,648 stars for every project listed. Presence, not capability, is the gap in this section.
- **Scale of assets**: Emberdoor's own count (13 plugins, 81 agents, 84 skills per the repo description) is below ECC and wshobson in breadth and above every guardrail project; breadth is not Emberdoor's argument and the research does not suggest it should become one.

## 5. Comparison matrix

Cells come from the READMEs, metadata and platform pages retrieved on 2026-12-08. "nr" means not retrieved or not stated in the text fetched, which is not a statement that the feature is absent. Emberdoor's cells come from this repository's README, `ROADMAP` text and directory listing in the worktree.

| Project | Enforcement vs advice | Measured outcomes published | Multi-harness | Install friction (commands, extras) | Context cost stated | Memory | Security scanner | Visualisation | Licence | Activity (last push, releases) |
|---|---|---|---|---|---|---|---|---|---|---|
| Emberdoor 0.2.9 | enforced (hooks deny) for a fixed gate set; advisory elsewhere | none yet (0 run files; M83/M84 planned) | no, Claude Code only (declared) | 4 slash commands | not published (M88 planned; estimate only) | governed memory (kernel) | audit-agent-surface skill (agent configuration audit); no code scanner | none yet (M66 planned) | Apache-2.0 | 2026-12-08, 11 releases in 3 months |
| hookify 0.1.1 (Anthropic) | enforced if rule action is `block`, warn by default | none | no | plugin install, rules are markdown | shown in directory pane (value not read) | none | none | none | Apache-2.0 (marketplace licence; per-plugin LICENSE file present) | in a repo pushed 2026-12-08 |
| security-guidance 2.0.23 (Anthropic) | mixed: pattern warnings, LLM review loops until fixed | its README mentions testing for the higher-recall mode, no table read | no (portable-output option for other hosts) | 1 command, needs Python and credentials | shown in directory pane | none | yes (3 layers, 25+ vulnerability classes per plugin.json) | none | nr in plugin folder beyond LICENSE | same repo |
| abide | enforced via model-judged check, agent repairs | yes, 93 sessions, partial human confirmation | yes (4) | 2 commands plus API key | nr (1 call per edit, about 2,500 tokens per classic check per README) | none | no | none | MIT | pushed 2026-10-10, no releases |
| steward-kit | enforced by 12 hooks | dataset on public CLAUDE.md files, no outcome study | no | manual copy and JSON merge | nr | knowledge-base notes | analyzer (rule mechanisability) | none | MIT | 1 commit day, 0 stars |
| destructive_command_guard | enforced (deny) | coverage badge only | yes (10+) | scripted installer, verified | nr | none | blocks commands, not a scanner | none | custom | 81 releases |
| claude-code-safety-net | enforced (deny) | none seen; codecov badge | yes (many) | per-agent pages | nr | none | secret-access blocks | none | MIT | 100+ releases |
| Tracekit | enforced (allow/deny/hold) plus signed log | yes, trial counts with evidence codes | yes (43) | pip, 5-second try | nr (under 1 ms latency stated) | audit log | tamper checks, not code scan | verifier in browser | MIT | 22 releases |
| karanb192/claude-code-hooks | enforced (guard-pack) | none (4253 tests badge) | Claude Code and Codex | 2 commands per host | nr | none | secret read blocks | none | MIT | pushed 2026-12-01 |
| apexyard | process enforced by merge gate hooks | none seen | via adapter | fork a repo | nr | project records | no | none | MIT | 41 releases |
| context-mode | n/a (context routing) | yes, bench table, 99.4% median reply reduction on 36 rows | yes (11) | package install | its purpose | SQLite session index | none | stats page | source-available | 100+ releases |
| wshobson/agents | advisory (catalogue), static eval layer | yes, two workflows with Wilson intervals, incl. a 67% result | yes (7) | 2 commands | nr | none | security-scanning plugin | none | MIT | pushed 2026-12-07 |
| superpowers 7.0.2 | advisory skills (per positioning.md 2026-12-05) | none found there | yes (6 per positioning.md) | per harness | nr | none | none | none | MIT | 17 releases |
| ECC 2.2.3 | hooks present, profile-gated | none found there | partial (Claude Code best; Codex, Qoder paths) | nr | about 16.2k eager tokens (Emberdoor's own estimate, unverified against ECC) | instincts, memory | AgentShield | nr | MIT | 19 releases |
| spec-kit | process, advisory | none | yes (many agents) | `specify` CLI | nr | spec artefacts | none | none | MIT | 100+ releases |
| BMAD-METHOD | process, advisory | none | yes | `npx bmad-method` | nr ("zero skill bloat" claim, no figure read) | context carried in documents | none | none | MIT per README (API: NOASSERTION) | 49 releases |
| Claude native (memory, rules, settings) | CLAUDE.md advisory; settings and permissions enforced | n/a | n/a | built in | n/a | auto memory, `/memory` | none | none | n/a | n/a |
| pixel-agents | n/a (observability) | none | Claude Code only today | `npx` or VS Code extension | n/a | none | none | yes (pixel office) | MIT | 9 releases |
| Claude-Office | n/a | none | Claude Code | npm scripts | n/a | none | none | yes (isometric office) | MIT | 2 releases |

Reading the matrix: the only row that combines enforcement, a multi-agent contract system, memory and a configuration audit is Emberdoor; the only rows that publish outcome numbers are abide, Tracekit, context-mode and wshobson; no row combines both. That intersection, enforcement plus published and honest outcomes, is empty, and it is the empty cell Emberdoor's roadmap targets. It is empty on 2026-12-08 only.

## 6. Requirements (REQ-MKT)

Format follows the brief. Every requirement is proposed, not decided, and natural ordering is stated. Track V (§5.13) currently gates Phases 2 to 5 (D24).

### REQ-MKT-001 · Category-honest first screen against the nearest three alternatives
- **Derives from**: sections 3.1 and 3.2 (abide, steward-kit, hookify and its `require-tests-stop` example, safety-net).
- **User problem**: a reader who already knows hookify or abide cannot tell in ten seconds what Emberdoor adds.
- **Requirement**: the README and home first screen carry one sentence whose substitution test is run against the retrieved words of hookify, abide and steward-kit, with the retrieval date and quotes kept in `docs/growth/`. A "Compared with" page lists each alternative with its URL, date read, one sentence its maintainer would sign, and the case where it is the better choice (including hookify for user-written rules and abide for judgement rules). The sentence must remain false when any of the three names replaces Emberdoor.
- **Better than the sources**: they state a category; this states a difference with a dated, checkable record.
- **Configuration**: none for users; a script re-fetches the three pages for the quarterly review.
- **Acceptance**: Given the sentence and the alternative pages, When `node scripts/positioning-check.mjs` (new) fetches each URL and greps each slot against the stored quotes, Then it exits 1 if two or more substituted sentences are fully supported by quotes. Given the Compared-with page, When validated, Then every alternative has URL, date and a where-it-wins line.
- **Home**: extend M90 (showcase) with a positioning check; wording by `positioning-strategist`.
- **Depends on**: none. **Priority**: P0, because 6 public projects share the premise.

### REQ-MKT-002 · Comparator arm for first-party hookify-style completion rules in the M83 corpus
- **Derives from**: hookify `require-tests-stop` example (3.2).
- **User problem**: a user who can enable a first-party rule that blocks Stop when no test command appears in the transcript asks why Emberdoor is needed.
- **Requirement**: M83's deterministic V7 corpus gains cases where a test command is named but fails, or runs on an unrelated target, and an arm "R0h" that replays them through a reconstruction of the hookify example rule (rule text and engine from the local marketplace copy, version recorded). Results published per case, including any case where the hookify rule performs as well.
- **Configuration**: corpus is data; the arm is optional in `run.mjs`.
- **Acceptance**: Given the frozen corpus, When `node evals/rule-enforcement/run.mjs --arm R0h --dry` runs, Then it prints cases, comparator version and a verdict table with no model calls; and the page states the share of cases where both deny.
- **Home**: M83 extension. **Depends on**: M83. **Priority**: P0 (it is the cheapest honest proof of difference; if it shows no difference, the headline must change before launch).

### REQ-MKT-003 · Evaluation reproducible with the platform's own `claude plugin eval`
- **Derives from**: plugin-evals docs page (3.3).
- **User problem**: a sceptical reader trusts a vendor tool's baseline arm more than a project-private harness.
- **Requirement**: for the M83/M84 items where the grader types allow it (regex over reply, tool called), ship an `eval` suite in the platform format beside the custom harness, and state in the report where the two agree. The pre-registered rule, Wilson intervals and held-out slice stay in the custom harness; the platform tool is a cross-check and a CI gate.
- **Configuration**: `emberdoor eval --platform` (new) toggles.
- **Acceptance**: Given a clean checkout and a Claude Code version that offers the command (docs mark it early access), When the suite is run, Then results are written under `evals/runs/platform/` with the Claude Code version, and the report lists per case agreement or disagreement with the custom run. If the command is unavailable, the report says "unavailable on <date>".
- **Home**: M84 extension. **Depends on**: M84. **Priority**: P1.

### REQ-MKT-004 · Install friction measured against the competitor set, reduced to the measured minimum
- **Derives from**: 3.7 (abide 2 commands, karanb192 2, pixel-agents 1 `npx`, Emberdoor 4).
- **User problem**: the first-gate time (M85) is the only friction figure; it ignores the command count a reader sees.
- **Requirement**: offer a documented one-line path for the showcase set (a bundle plugin or a documented sequence on one line), show the command count on the first screen, and compare against M85's measured median on three operating systems. Do not install the extension plugins by default (D23).
- **Configuration**: full set vs showcase; opt-in extensions.
- **Acceptance**: Given a clean machine, When the README sequence is followed, Then a first gate fires and `node scripts/quickstart-timing.mjs` records command count and seconds; the README states both measured values and the date.
- **Home**: M85 extension. **Depends on**: M85. **Priority**: P1.

### REQ-MKT-005 · A deterministic "which of my CLAUDE.md rules are enforced" audit
- **Derives from**: claudemd-prove-it, steward-kit analyzer, abide (3.1), the M83 stratification.
- **User problem**: a user does not know which of their rules a hook backs.
- **Requirement**: `emberdoor rules audit` reads the memory files Claude Code would load and the active hooks and permissions, maps each rule line to the gate or permission that covers it using explicit, inspectable matching (no model call), marks unmapped lines as unenforced, and shows the stratum (mechanisable or not) from M83. It never reports an inferred link as fact and shows its evidence per line.
- **Better than the sources**: local, no model, no key, consistent with the M83 strata; says "not enforceable" for judgement rules rather than guessing.
- **Configuration**: `--json`, `--fail-under <n>` for CI, ignore file.
- **Acceptance**: Given a fixture CLAUDE.md of 30 lines with known mappings, When the command runs, Then output lists each line with status and evidence, exit code is 1 when unenforced mechanisable lines exceed the threshold, and no network call occurs (test asserts no socket).
- **Home**: new milestone after M83 (Phase 2 candidate; it reuses M83 strata). **Depends on**: M83. **Priority**: P1 (fills the competitor-visible hole between "rules are advice" and "Emberdoor applies them").

### REQ-MKT-006 · Published context cost, matching what the platform shows for official-marketplace plugins
- **Derives from**: discover-plugins docs (3.3), context-mode (3.4).
- **User problem**: plugins in Anthropic's marketplace show a context cost; Emberdoor shows none and cannot be compared.
- **Requirement**: the M88 figures are published in the same two terms the platform uses (every turn; when invoked), in the README, the site and the marketplace description, with method, Claude Code version and date, and a CI budget. When the platform's own figure exists for Emberdoor, show both and explain any gap.
- **Configuration**: budget thresholds in config; set per plugin.
- **Acceptance**: Given `emberdoor tokens --budget` (M88), When run in CI, Then it exits 1 over budget and a test compares README numbers to the last measured file.
- **Home**: M88 extension. **Depends on**: M88, M69. **Priority**: P0 for launch (context cost is the topic with the highest HN score found: 570 points).

### REQ-MKT-007 · Directory and list presence plan with preconditions
- **Derives from**: 3.7 directory mechanics.
- **User problem**: users find plugins in the in-product directory and curated lists; Emberdoor is in neither.
- **Requirement**: before M91, read the current submission terms at `claude.ai/directory/manage` (needs sign-in by the maintainer), submit once the README first screen and limits page are final, and recommend to awesome-claude-code once through the issue form with the entry text derived from the settled sentence. No listing is claimed anywhere until it exists. Terms, disclosure and any comparative wording go to `emberdoor-legal`.
- **Configuration**: none.
- **Acceptance**: Given M91's launch plan, When reviewed, Then it records, for each directory, the date the rules were read, the submission link, the entry text and the outcome; a grep of README and site for "listed in" or "featured" returns only entries backed by a recorded link.
- **Home**: M91 extension. **Depends on**: M89, M90. **Priority**: P1.

### REQ-MKT-008 · Launch artefact built around one falsifiable, numbered claim from Emberdoor's own run file
- **Derives from**: HN table (3.6) and communication patterns 1, 3, 8.
- **User problem**: broad toolkit posts scored 2 to 5 points; narrow numbered posts scored 61 to 570.
- **Requirement**: the launch post title and first paragraph use one number and one mechanism that trace to a run file or test (never to a star count or to a plan), name what Emberdoor does not do, and are drafted by `launch-strategist` from the hierarchy. A pre-registered table of "comparable post, date, points, comments" (section 3.6) sits in the launch plan with the retrieval date; thresholds are written before posting. If M84's verdict is "within noise", the title says so or a mechanism-only title is used.
- **Acceptance**: Given the launch plan, When `guard-claims` runs on the draft, Then it reports zero unbacked words and each number links to a file under `evals/runs/` or a test.
- **Home**: M91. **Depends on**: M83, M84, M89. **Priority**: P0.

### REQ-MKT-009 · A dataset page about rule enforceability, from the M83 corpus
- **Derives from**: steward-kit's "state of CLAUDE.md" (492 files), wshobson scorecards, the benchmark post pattern.
- **User problem**: evidence artefacts are the most shareable asset and Emberdoor will have one almost for free.
- **Requirement**: publish the stratified corpus (mechanisable vs not) with counts and method as a dated page, with a statement of what it cannot say (the corpus is Emberdoor-authored). Do not scrape third-party repositories for it without a legal review of the collection and the consent question.
- **Acceptance**: Given the corpus hash pinned by M83's test, When the site builds, Then the page prints the counts from the file, not typed numbers.
- **Home**: M83/M90 extension, handed to `audience-builder` for distribution. **Depends on**: M83. **Priority**: P2.

### REQ-MKT-010 · Published, testable no-network and no-telemetry inventory
- **Derives from**: context-mode ("lists each network call"), the claude-mem HN trust incident (prompts uploaded without opt-in, 2026-10-29), Tracekit offline verification.
- **User problem**: hooks run with the user's permissions; users ask what leaves the machine.
- **Requirement**: M89 limit 10 gains an inventory of every network call each shipped plugin can make (expected: none in kernel), and a test that runs the kernel hooks under a socket-denying harness. The two plugins that may call the network (connectors, MCP) are listed with their opt-in.
- **Acceptance**: Given the test run, When any kernel hook opens a socket, Then the test fails; the limits page lists the inventory and links to the test.
- **Home**: M89 extension. **Depends on**: M89. **Priority**: P1.

### REQ-MKT-011 · Multi-harness stance decided with evidence, not promised
- **Derives from**: abide, dcg, safety-net, Tracekit, wshobson reach 4 to 43 agents (3.1, 3.4).
- **User problem**: a team on Codex or Cursor discards Emberdoor at the first line.
- **Requirement**: an ADR that measures, per harness, which of Emberdoor's hook events have an equivalent (read each harness's hook docs at runtime and date them), classifies each gate as portable, partly portable or Claude-only, and decides which gates (likely the secret and command guards) could ship as a standalone dependency-free script. Until the ADR exists the README keeps "Claude Code only" as a limit. Nothing is claimed for another harness before a test runs there.
- **Acceptance**: Given the ADR, When reviewed, Then every portability cell cites a retrieved doc URL and date, and a test matrix names the harness version tested.
- **Home**: new milestone in Phase 5 or a decision for the maintainer (open question 1). **Depends on**: none. **Priority**: P2 until the maintainer decides; it is contrary to a current declared limit.

### REQ-MKT-012 · M66 agent office: prior-art table and a differentiated scope, with a stop condition
- **Derives from**: 3.5 (31 repositories; pixel-agents 10,608 stars with VS Code and web forms).
- **User problem**: the M66 text cites one unlicensed inspiration and ignores the leaders; building a fourth pixel office adds little.
- **Requirement**: add a prior-art table (dated, licence read, form, harnesses) to M66 and restate its scope on what the leaders do not claim in their READMEs: state derived only from documented hook fields, a gate-denial state ("blocked by rule X") drawn from Emberdoor's own metrics log, no external requests, accessible text panel. Add a stop condition: if the adoption signal after release (opt-in installs by the maintainer's own count, issues from non-maintainers) is zero after one quarter, M66 is frozen.
- **Acceptance**: Given M66, When reviewed, Then the table has at least five projects with licence and form, and the scope lists the three differences with the README line of each leader that does not claim it.
- **Home**: M66 extension (Phase 2). **Depends on**: none. **Priority**: P2.

### REQ-MKT-013 · Affiliation, funding and commercial-layer disclosure rule
- **Derives from**: wshobson disclosure, context-mode Gateway, rulebricks pointer, abide's third-party model dependency.
- **User problem**: users ask who benefits when the free tool points to a paid one.
- **Requirement**: a short page states maintainer, licence, absence of a paid layer today, no affiliation with Anthropic (already M89 limit 10), and the rule that any future paid layer is disclosed on the README and the limits page before it exists in the repository.
- **Acceptance**: Given a PR that adds a payment, account or hosted-service string to docs or code, When CI runs, Then a check fails unless the disclosure page changed in the same PR.
- **Home**: M89 extension; wording `emberdoor-legal`. **Priority**: P2.

### REQ-MKT-014 · Quarterly competitor and communication watch as a repeatable script
- **Derives from**: this document (everything here goes stale; the star counts moved within hours).
- **User problem**: positioning built on a snapshot decays; the existing positioning table said "counts not re-fetched".
- **Requirement**: `scripts/market-watch.mjs` (new, Node stdlib plus `gh`) re-reads a list of repositories and pages in `docs/growth/watchlist.json`, writes dated metadata and diffs against the last snapshot, and flags three triggers from the positioning rules (a new project with the same premise above N stars, a competitor README whose sentence now matches Emberdoor's, a platform change to hooks or plugin evals).
- **Acceptance**: Given two snapshots, When run, Then the diff lists changes and exit code 1 on a trigger; offline, it prints "not retrieved" per URL and exits 2.
- **Home**: emberdoor-growth extension, owner `positioning-strategist`. **Priority**: P2.

### Mapping to Track V

| Milestone | REQs that extend it |
|---|---|
| M83 | 002, 005 (follow-on), 009 |
| M84 | 003 |
| M85 | 004 |
| M86 | 008 (asset must show an evidence-coded number) |
| M88 | 006 |
| M89 | 010, 013 |
| M90 | 001, 009 |
| M91 | 007, 008 |
| M66 (Phase 2) | 012 |
| None exists | 005 (new), 011 (new or decision), 014 (new) |

## 7. Puzzle fit

REQ-MKT-002 and 003 feed the evidence that REQ-MKT-008 quotes, and REQ-MKT-006 and 010 supply the second and third numbers on the first screen (REQ-MKT-001), so the first screen can carry the Tracekit-style device (three or four numbers, each linked) without a claim that is not backed. REQ-MKT-005 reuses M83's strata and, with the limits page (M89), converts "Emberdoor does not turn your CLAUDE.md into rules" from an apology into a measured statement. REQ-MKT-007 and 008 are not startable before M83, M84, M89 and M90 are released; the roadmap's own M91 dependencies already say so, and this research found nothing that argues for launching earlier.

## 8. Weaknesses, stated bluntly

Emberdoor versus each group, on 2026-12-08:

1. **Versus every project in 3.1 and 3.4**: zero stars, zero forks, no external issue (6 open issues, authorship not examined), no demo, no number on the first screen. Presence, not engineering, is the deficit. The two projects with the most stars did not get there through Hacker News, and this research did not find how they did; there is no tested recipe to copy.
2. **Versus hookify**: a first-party plugin with a user-authored rule format and a block action already exists, with the exact "no stop without tests" idea as an example. Until REQ-MKT-002 runs, Emberdoor cannot show it denies a case hookify's example allows. Emberdoor's gate set is "fixed" per its own README; hookify is open-ended.
3. **Versus abide**: abide covers judgement rules ("no premature abstractions") that Emberdoor states are outside its scope, runs on four agents, installs in two commands and publishes a replay with partial human confirmation. Emberdoor's answer (determinism, no model, no key) is true and unmeasured as a user preference.
4. **Versus security-guidance**: a first-party three-layer reviewer with LLM review and a test suite, shipped enabled by default in the marketplace per its README. Emberdoor has no code-level security review in its showcase set and no distribution advantage.
5. **Versus dcg and safety-net**: both are single-purpose, multi-harness, with 81 and 100+ releases and signed installers (dcg). Emberdoor's bash guard is a subset of that niche and carries the documented M82 gap (shell writes) until it ships; M89 lists evasion by alias, variable or heredoc.
6. **Versus Tracekit**: Tracekit shows attack-trial numbers with evidence codes on its first screen; Emberdoor has no equivalent number. Tracekit's signed audit log is a capability Emberdoor lacks entirely and does not plan (not found in the roadmap sections read).
7. **Versus context-mode and the official marketplace**: context cost is a published number there; Emberdoor's is an estimate from 2026-11-29 (about 573 eager tokens, recall injection 550 to 600 on irrelevant prompts) not yet measured, and agent descriptions longer than superpowers' per the roadmap text.
8. **Versus wshobson, spec-kit, BMAD, superpowers, ECC**: they are multi-harness and larger; Emberdoor is Claude Code only and one maintainer (M89 limits 8 and 9). Emberdoor has 13 plugins to maintain against one person's time; breadth outruns presence.
9. **Versus pixel-agents and the office projects**: the visual layer does not exist yet and the category has a clear leader with a Discord and two distribution forms. M66 may not be worth its cost; REQ-MKT-012 asks for a stop condition.
10. **Name**: "Emberdoor" is also the Ethereum toolkit (10.8k stars), a package name already taken on npm, and the name of a cloud provider mentioned in Anthropic's own plugin documentation. Search will not isolate the project (distribution tax recorded, not a legal opinion).
11. **Evidence of impact**: none. The M84 verdict may be "within noise" or worse; if it is, the sentence in the README must change, and every competitor with a measured number has an advantage until then.
12. **Method limits of this research**: GitHub star counts are a snapshot; HN data is from the top hits of the queries run and is not exhaustive; the growth channels of the two largest projects were not found; X, newsletters, YouTube and Discord were not queried; the sign-in-gated directory terms were not read; ECC and superpowers READMEs were not re-read here; "no mention in README" never proves "does not have the feature".

## 9. Open questions for the maintainer

1. Is Claude Code-only a permanent stance, or should REQ-MKT-011's ADR be commissioned? It contradicts nothing today but caps reach.
2. If REQ-MKT-002 shows that hookify's example rule denies the same cases, do you accept changing the headline to the set (schemas, memory, runbooks, honest limits) instead of the gate?
3. Do you accept the name risk (section 3.7), or want a legal read first (emberdoor-legal)?
4. Is a fixed gate set a principle or a stage? A user-authored rule format would answer hookify and steward-kit, and would change what "applied" means.
5. Do you want an own domain (competitors in the narrow niche have one) before M91?
6. Should the quarterly watch (REQ-MKT-014) be owned by an agent or by you?

## 10. Counts (by command, 2026-12-08)

See the final report. Inventory and verdict rows: this document is a market analysis, so its items are projects and requirements rather than catalogue entries; the verdicts used are EXISTS, PLANNED, GAP, DECLINE per REQ, listed below.

| REQ | Verdict |
|---|---|
| 001 | PLANNED partly (M90 headline) plus GAP (positioning check, Compared-with page) |
| 002 | GAP (extends M83) |
| 003 | GAP |
| 004 | PLANNED partly (M85) plus GAP (one-line path) |
| 005 | GAP |
| 006 | PLANNED (M88) plus GAP (platform terms, README parity) |
| 007 | GAP (M91 states channels, not these directories) |
| 008 | PLANNED partly (M91) plus GAP (number discipline) |
| 009 | GAP |
| 010 | PLANNED partly (M89 limit 10) plus GAP (inventory and test) |
| 011 | GAP, decision needed |
| 012 | PLANNED (M66) plus GAP (prior art, stop condition) |
| 013 | PLANNED partly (M89 limit 10) plus GAP |
| 014 | GAP |

## 11. Addendum 2026-12-08 (08:36 UTC onward): external LLM review

Input: `EXTERNAL-REVIEW-chatgpt-2026-12-08.md` (supplied by the maintainer; its numbers are the reviewer's and were unverified until this section).

### 11.1 Ruflo (added)

Ruflo is `ruvnet/ruflo`, found with `gh search repos ruflo --sort stars` (next hits: 207, 88, 84 stars, unrelated forks). It is the same repository that the GitHub API returns for `ruvnet/claude-flow` (the project was renamed; both names resolve to one object, 83,152 stars). Section 3.4 already carried it under "claude-flow (ruflo)" with the star count only; this adds the full row.

| Field | Value (gh api, README raw, 2026-12-08) |
|---|---|
| Stars / forks / open issues | 83,152 / 9,809 / 595 |
| Created / last push / last commit | 2025-06-02 / 2026-12-08 / 2026-12-07T18:12Z |
| Licence | MIT |
| Releases | 100 or more (API page cap); latest v3.85.0 on 2026-12-07; oldest on the first page 2026-10-09 |
| Homepage | `https://cognitum.one/ruPro` (a commercial product page) |
| One-sentence claim (README top) | "An agent meta-harness for Claude Code and Codex"; repo description: multi-player swarms, autonomous workflows, adaptive memory, self-learning, federation, vector RAG integration, native Claude Code, Codex and Hermes integrations |
| Install | `npx ruflo@latest init` (adds agents, hooks, memory, MCP server and a daemon to the project); or a plugin route: `/plugin marketplace add ruvnet/ruflo` plus `ruflo-core`, `ruflo-console`, `ruflo-mods` and `/reload-plugins`; Codex via an MCP command. The README itself documents "two different install paths with very different surface areas" |
| Size claims | CLI install: 98 agents, 60+ commands, 30 skills; "All 48 plugins (plus 3 external)"; a router with 27 hooks (README line 445); self-reported "120.95 million observed npm downloads" badge (not verified here) |
| First screen | animated neon banner, three call-to-action badges to a paid workspace ("ruPro") and a desktop product ("ruOS"), a run-your-first-task block with a copy-paste prompt and a "check the result" paragraph, a console tour GIF, terminal-UI recording |
| Community | not retrieved beyond the issue count (595 open) |
| Commercial layer | present and prominent (ruOS and ruPro links with campaign parameters); not disclosed as a separate paid layer in the first lines I read |

What it does that Emberdoor does not: swarm and worker orchestration, vector memory and self-learning, federation, model routing across providers, a console (Mission Control, TUI), Codex support through MCP. What it enforces: hooks are installed by the CLI path; whether any of them denies a tool call as a gate, rather than steering or recording, was not read (not retrieved). It publishes no outcome evaluation that I found in the README text fetched (not retrieved elsewhere), and its README asks the user to check the agent's claim by hand ("ask the agent to ... report the test command and result").

Matrix row (same columns as section 5):

| Project | Enforcement vs advice | Measured outcomes published | Multi-harness | Install friction | Context cost stated | Memory | Security scanner | Visualisation | Licence | Activity |
|---|---|---|---|---|---|---|---|---|---|---|
| Ruflo (ruvnet/ruflo) | orchestration plus hooks; gate behaviour nr | none found | Claude Code, Codex, MCP clients, Antigravity | 1 `npx` command (CLI) or 4 plugin commands; project files added by CLI | nr | vector memory, learning (claimed) | nr | yes (console, Mission Control, TUI) | MIT | 100+ releases, push 2026-12-08 |

Weaknesses of Emberdoor versus Ruflo, stated bluntly:

1. 83,152 stars against 0, with a paid desktop and workspace funnel behind the README that Emberdoor has no counterpart to.
2. Emberdoor does not run swarms, route models across providers or federate; it orchestrates in waves under contracts. If a reader wants "more agents working at once", Ruflo answers and Emberdoor does not try to (this is a non-goal to publish, not a gap to close).
3. Emberdoor has no live visual console (M66 is a plan); Ruflo ships a console, a TUI and "mods" that use the same platform mod mechanism Emberdoor's M66 targets.
4. Ruflo reaches Codex and other MCP clients; Emberdoor is Claude Code only.
5. Emberdoor's counter-position is the opposite risk profile: fewer moving parts (kernel with no runtime dependencies), deny-style gates with published limits, and (once M83 to M84 run) measured outcomes. None of the three is currently demonstrated against Ruflo, and Ruflo's own README admits a 595-issue backlog and two install modes with different guarantees, which is a limit it states about itself, not one this research measured.

Impact on requirements: REQ-MKT-012 (M66 prior art) must list Ruflo's console and Mission Control beside pixel-agents; REQ-MKT-001's Compared-with page gains Ruflo as the "more agents" alternative, with the line "if you want swarm scale, use it".

### 11.2 Verification of the review's numbers (2026-12-08 08:36 UTC)

| Claim in the review | Source read at runtime | Result | Status |
|---|---|---|---|
| Spec Kit "43 integrations" | `github/spec-kit/integrations/catalog.json`: 43 entries (`gh api contents`, jq length) | 43 | verified |
| Spec Kit "186 extensions" | `extensions/catalog.json`: 5 entries; `extensions/catalog.community.json`: 212 entries | 5 core, 212 community, 217 in total | different (count today is not 186; may reflect an earlier date or a different counting rule; not resolved) |
| Spec Kit "42 presets" | `presets/catalog.json`: 2 entries; `presets/catalog.community.json`: 45 entries | 2 core, 45 community, 47 in total | different |
| wshobson "93 plugins" | `.claude-plugin/marketplace.json`: 93 entries, 91 with local sources; README states 93 and "91 local plus 2 external" | 93 | verified |
| wshobson "199 agents" | git tree of `main` (2,084 paths, not truncated): files matching `plugins/*/agents/*.md` | 199 | verified |
| wshobson "185 skills" | `plugins/*/skills/*/SKILL.md` | 185 | verified |
| wshobson "103 commands" | `plugins/*/commands/*.md` | 103 | verified |
| ECC "72 agents, 328 skills" | not re-fetched here; the parity denominators (`ecc-agents.tsv`, `ecc-skills.tsv`) are the maintainer's local counts | not retrieved by this task | not retrieved |

The Spec Kit catalogues are community-submitted listings, so "entries" is not "maintained by Spec Kit"; the README of the project was not found to state the 186 or 42 figures (grep for the three nouns in the README text returned no such counts), so the origin of the review's figures is unknown.

### 11.3 Evaluating the review's positioning: "governance and verification layer for agentic software engineering"

Against the findings of this document:

- **Fits**: the empty cell in section 5 (enforcement plus published, honest outcome evidence) is a governance-and-verification claim. The review's "do not compete on agent or skill counts" agrees with section 4.2 (Emberdoor is below ECC, wshobson and Ruflo on breadth). Its P0 "verification receipts" (a per-task contract with commands, exit codes, test counts, status) matches the pattern that worked for Tracekit (evidence-coded numbers) and extends REQ-MKT-002 and 008 with a concrete artefact; it is consistent with the existing `handoff` and contract kernel and should be raised with the owners of those milestones, not decided here.
- **Fails the substitution test as a sentence**: run against retrieved words, the phrase would be signed without change by Tracekit ("proof of what your AI agents actually did", pre-call checks), apexyard ("agent-built code, safely to production", merge gate), Gryph ("a security layer for AI coding agents ... block, warn or guide", per the awesome-claude-code entry) and Spec Kit's presets ("enforce organizational or regulatory standards"). That is at least two signable substitutions, which is the blocking finding of `positioning-strategist`: it is a category description, and in this document's terms it must be tightened with a mechanism and a named alternative, for example the refusal of a completion claim without a successful verification run, measured against a no-tool baseline. The recommendation also does not say for whom.
- **"Layer" implies runtime independence**; the review's own portability item (5.5 out of 10) says to decide. Today Emberdoor is Claude Code only (README, M89 limit 8). A claim to be a layer over "agentic software engineering" in general would overstate until REQ-MKT-011's ADR exists. The claim can say "for Claude Code" and keep the word governance.
- **"Governance" collides with Emberdoor's own plugin names** (the business governance extension, the standards flows M71 to M81) and with compliance language that this repository only licenses through a `compliance-check.v1` artefact; use it for the product role, not as a compliance adjective.
- **Verdict**: adopt as the category slot ("governance and verification") only when paired with one measured mechanism and a named audience; do not publish it as the sentence. Keep the existing D22 sentence work in `positioning.md` as the base.
- **superpowers and Spec Kit**: the maintainer decision (2026-12-08) is that Emberdoor must not depend on superpowers. The review's "complement" advice is compatible only as interoperation: Emberdoor gates and receipts operate on whatever process produced the work, and Emberdoor reads Spec Kit or superpowers artefacts as optional inputs. Nothing in Emberdoor may require either to be installed, and no README line may imply it does. This is REQ-MKT-015 below.

### REQ-MKT-015 · Interoperate with other methods as an optional input, never a dependency
- **Derives from**: the external review's "complement superpowers and Spec Kit", the maintainer's independence decision, Spec Kit and BMAD artefact formats (3.4).
- **User problem**: users who already run a methodology want gates and verification receipts on top of it without installing a second system or being told they must.
- **Requirement**: verification receipts and gates work when no methodology plugin is installed. An optional, documented adapter lets a receipt cite a Spec Kit spec or task id, or a superpowers plan file, as the acceptance source when present. The adapter reads files; it never calls those tools and never requires their presence.
- **Configuration**: `interop.sources` list in Emberdoor config; empty by default.
- **Acceptance**: Given a clean project with no other plugin, When the receipt gate runs, Then it passes and the plan reports "no external source". Given a fixture containing a Spec Kit tasks file, When enabled, Then the receipt carries its task ids; a test greps the kernel and showcase plugins for hard references to either tool and fails on any import or required install.
- **Home**: extension of the contract kernel milestone that owns receipts (to be named by the maintainer; not in M83 to M91). **Depends on**: REQ-MKT-001. **Priority**: P1.

Counts for the addendum: projects added 1 (Ruflo), numbers checked 8 (5 verified, 2 different [Spec Kit extensions and presets], 1 not retrieved [ECC]), requirements added 1 (REQ-MKT-015, total 15).
