# ECC security surface and scanner — requirements analysis (REQ-ECCX)

Status: requirements analysis, proposed, not decided. Written 2026-12-08 on branch
`research/parity-ecc-security`. Part of the parity programme (shared brief of 2026-12-08:
superpowers, ECC and claude-skills become Emberdoor's own requirements, never dependencies).

## 1 Header

| Field | Value |
|---|---|
| Source A | ECC (`affaan-m/ECC`, package `ecc-universal`), version **2.2.3** (`package.json`), commit **4adeee6** (local clone at `~/.claude/plugins/marketplaces/ecc`, `git log -1`) |
| Source A licence | MIT (repository `LICENSE`) |
| Source B | AgentShield (`affaan-m/agentshield`, npm `ecc-agentshield`) — **external**, not shipped in the ECC clone |
| Source B version | npm `ecc-agentshield` **1.6.0** (`npm view ecc-agentshield version`, retrieved 2026-12-08T08:16Z); repository `package.json` at HEAD also says 1.6.0 |
| Source B commit | `b0891303bdcd6037376a94263d45cfd2ff3dfb98` (default branch `main` HEAD via `gh api`, commit date 2026-09-10; retrieved 2026-12-08T08:16Z) |
| Source B licence | MIT (`gh api repos/affaan-m/agentshield` → `license.spdx_id`) |
| Emberdoor baseline | worktree `parity-ecc-security` at `8faf139` (branch from `phase1/integration`); M82 read-only from `feat/m82-shell-writes` |
| Method | Read-only. No ECC or AgentShield code was executed. AgentShield files were downloaded through the GitHub API into the session scratchpad; exactly what was opened, grepped or only downloaded is listed in §2.3. Anything about AgentShield not listed there is a README claim and is marked as such. GitHub SARIF requirements were read from GitHub Docs on 2026-12-08. |

### 1.1 Counts (taken by command)

| Count | Value | Command |
|---|---|---|
| ECC files matching `security\|agentshield\|secret\|injection\|sandbox\|permission` (case-insensitive) under `agents skills commands rules hooks scripts` | **514** | `grep -ril '…' agents skills commands rules hooks scripts \| wc -l` |
| …by directory | agents 72, commands 32, hooks 2, rules 51, scripts 108, skills 249 | `awk -F/ '{print $1}' \| sort \| uniq -c` |
| Security-primary files inside the grep result | **79** | path filter (§3.1), `comm -12` of the two sorted lists |
| Security-primary files added by hand (not matched by the grep: helper modules, `hook-flags.js`, `release-approval-gate.js`, `gateguard-report.js`, the two root documents) | **16** | `comm -13` |
| Incidental grep matches (the word appears; the file is not about security) | **435** | `comm -23` |
| False hits inside the 79 (path matched the filter, content is not security) | **4** (`angular-developer/references/injection-context.md` = Angular dependency injection; `docs-governance`, `living-docs-governance`, `module-governance`) | read |
| **Inventory unit** | **66 assets**: the 91 non-false-hit files form 63 assets (a family of helper files counts once); 3 are added — two hook ids taken from `hooks/hooks.json` whose scripts the path filter missed (#50 `config-protection`, #52 `mcp-health-check`) and AgentShield (#66, external) | §3.2 table, counted with `grep -cE` on the verdict column |
| Verdict totals | EXISTS 10 · PLANNED 0 · GAP 16 · DECLINE 40 (of which 32 are routed to the ECC rules/skills parity documents, 8 are rejected) | §3.3, counted with `grep -cE` on the table |
| AgentShield rule-object literals | **271** lines matching `^\s*id: "` across the 15 rule modules (not de-duplicated against finding ids built in the same files; the README claims 268) | `grep -cE '^\s*id: "' rules/*.ts` |
| REQ-ECCX requirements | **32** (30 from the ECC analysis, 2 from the external review of 2026-12-08, verified against the code) | §4 |

The 514 figure is the brief's grep and is reported as found. Every one of ECC's 72 agents matches
(most mention "security" in a review checklist); those incidental files are not security surface
and receive one collective verdict in §3.1, not 435 rows.

## 2 How the source works

(First pass, written early so the analysis survives a network failure. Expanded below.)

### 2.1 ECC's security surface is four layers that do not share a contract

1. **Guidance, advisory only.** `the-security-guide.md` (463 lines, an essay on agent attack
   surfaces: CVE-2025-59536 and CVE-2026-21852 as cited by the guide, sandboxing, deny lists,
   sanitisation of hidden Unicode and comments, least agency, logging, kill switches, memory
   poisoning, an eleven-point "minimum bar"), `SECURITY.md` (disclosure policy, official
   distribution surfaces, supply-chain rules, secrets handling, a grep one-liner for tokens in
   `~/.claude/settings.json`, triage of suspicious `<system-reminder>` blocks),
   `rules/common/security.md` plus 21 per-language `rules/*/security.md`, and the skills
   `security-review`, `agent-security-hardening`, `safety-guard` (explicitly "advisory: no hook
   ships with it"), language/framework security skills, domain skills (`hipaa-compliance`,
   `healthcare-phi-compliance`, `llm-trading-agent-security`, `defi-amm-security`), and the
   offensive-leaning `security-bounty-hunter`.
2. **Runtime hooks, partly enforced.** `hooks/hooks.json` wires 28 hook entries. The ones with a
   security effect: `block-no-verify` (blocks `--no-verify` and `core.hooksPath` redirection on
   git commands, with a documented static-model limit), `config-protection` (blocks edits to
   existing lint/formatter configs), `gateguard-fact-force` (denies the first Edit/Write/Bash per
   target until the agent states facts — a quality gate, not a security gate, but it also
   classifies destructive commands), `governance-capture` (opt-in via `ECC_GOVERNANCE_CAPTURE=1`;
   records secret detections and policy events to a state store, does not block),
   `mcp-health-check` (availability, with a fail-open switch `ECC_MCP_HEALTH_FAIL_OPEN`),
   `hookify-runtime` (user regex rules in markdown, **fails open on invalid configuration**),
   and `insaits-security-monitor` (a Python monitor behind a JS wrapper, off unless
   `ECC_ENABLE_INSAITS` is set; **not referenced by any of the 28 `hooks.json` entries**, so it is
   shipped but not wired by default). Every wired hook is selected by
   `ECC_HOOK_PROFILE=minimal|standard|strict` (default `standard`), can be switched off one by one
   with `ECC_DISABLED_HOOKS`, and all at once with `ECC_HOOKS_ENABLED=false`
   (`scripts/lib/hook-flags.js`); plugin options and a managed `ecc/setup.json` are fallbacks.
   Whether a variable exported inside the agent's Bash tool reaches later hook processes was
   **not tested** here; the point that stands is that the switches live outside any reviewed,
   protected file.
3. **Repository CI scripts, enforced in ECC's own CI only.** `scripts/ci/check-unicode-safety.js`,
   `validate-workflow-security.js` (rejects `pull_request_target`/`workflow_run` checkouts of PR
   code), `scan-supply-chain-iocs.js` (+ `supply-chain-advisory-sources.js`), `validate-hooks.js`,
   `issue-submission-guard.js`, `pr-burst-guard.js`, `release-approval-gate.js`. These protect the
   ECC repository, not the user's project.
4. **Configuration audits.** `scripts/config-health.py` (+ three helper modules): read-only,
   **always exit 0**, verifies that every hook command's script exists, rule references resolve
   and guards are not stale; counts what it declined to judge. `scripts/harness-audit.js`: a
   deterministic scorecard of 12 categories whose "Security Guardrails" category awards points for
   the **existence** of files (`skills/security-review/SKILL.md`, `agents/security-reviewer.md`,
   `commands/security-scan.md`, `SECURITY.md`, a `.gitignore` covering `.env`, a hook file that
   mentions `PreToolUse`). `scripts/mcp-inventory.js` (+ readers) lists MCP servers across
   harnesses. And the scanner entry points `skills/security-scan` and `commands/security-scan`,
   which **delegate entirely to AgentShield**.

### 2.2 AgentShield: what it is and where it lives

AgentShield is **not in the ECC clone**. `grep -rli agentshield` finds only documentation,
release notes, tests that assert documentation text, `.claude/workflows/ecc-pro-security-roadmap.js`,
and one evidence pair under `docs/security/evidence/` (a markdown note and a SARIF file produced
by an AgentShield run). ECC's skill and command invoke it with `npx ecc-agentshield scan`, i.e.
they download and execute an unpinned npm package at scan time. `SECURITY.md` names `ecc-agentshield`
and `github.com/affaan-m/agentshield` as the official AgentShield surface.

AgentShield is a TypeScript CLI (dependencies include `@anthropic-ai/sdk`, `chalk`, `commander`,
`zod`), also published as a GitHub Action (`action.yml`, `runs.using: node24`), with a
"MiniClaw" sandboxed agent runtime bundled, and an LLM mode.

### 2.3 AgentShield — what was read, what was verified

Downloaded on 2026-12-08 from commit `b0891303…` into the session scratchpad (never executed):
`README.md` (1057 lines), `package.json`, `action.yml`, `false-positive-audit.md`, the 15 rule
modules `src/rules/*.ts`, and `src/index.ts`, `src/types.ts`, `src/rules/index.ts`,
`src/fingerprint.ts`, `src/reporter/sarif.ts`, `src/reporter/score.ts`,
`src/baseline/compare.ts`, `src/policy/types.ts`, `src/runtime/policy.ts`,
`src/runtime/evaluator.ts`, `src/scanner/discovery.ts`, `src/runtime/install.ts`,
`src/supply-chain/verify.ts`. **Opened and read**: README, `package.json`, `action.yml` (inputs
and `runs`), the heading list of `false-positive-audit.md`, and `index.ts` (exit sites),
`types.ts` (finding shape), `rules/index.ts`, `fingerprint.ts`, `sarif.ts` (first 80 lines),
`score.ts` (first 60 lines), `baseline/compare.ts` (the gate function), `policy/types.ts`,
`runtime/policy.ts`. The rule modules were **grepped, not read**. Downloaded but not opened:
`runtime/evaluator.ts`, `scanner/discovery.ts` (grepped only), `runtime/install.ts`,
`supply-chain/verify.ts`. Not downloaded: the fixer, the corpus, the taint/sandbox/injection
modules, `API.md`, `CHANGELOG.md`.

Read in source (the extent of each read is stated above):

- **Rule registry** (`src/rules/index.ts`): 15 modules — secrets, permissions, hooks, mcp,
  mcp-cve, mcp-tool-poisoning, mcp-remote, package-manager, skills, agents, prompt-defense,
  codex, hermes, claude-code, harnesses.
- **Finding shape** (`src/types.ts`): `id, severity, category, title, description, file,
  runtimeConfidence?, line?, evidence?, fix?`. Severity `critical|high|medium|low|info`.
  `runtimeConfidence ∈ active-runtime | project-local-optional | template-example | docs-example |
  plugin-cache | plugin-manifest | hook-code`.
- **Fingerprint** (`src/fingerprint.ts`): `ruleId::file::sha256(evidence)[0..16]` — no line
  number, so moving a line does not churn the baseline; changing the evidence text does.
- **Score** (`src/reporter/score.ts`): starts at 100 per category; deductions critical 25,
  high 15, medium 5, low 2, info 0, multiplied by a confidence weight; template findings capped
  at 10 points per file and category. "Recognised defences" are listed and never add points.
- **SARIF** (`src/reporter/sarif.ts`): SARIF 2.1.0, `automationDetails.id
  agentshield/security-scan`, score and grade as run properties, policy violations emitted as
  extra results.
- **Exit codes** (`process.exit` sites in `src/index.ts`, read in context for 2, 3, 4, 5 and the
  final scan exit): `0` no critical finding; `1` usage or runtime error; `2` at least one
  critical finding (also `watch --block` on a critical in the initial scan); `3` baseline gate
  failed; `4` policy **load failure and** policy non-compliance alike; `5` supply-chain
  verification error; `6` seen for the corpus gate — the other three `6` sites and
  `runtime status --check`'s computed code were not read in context. The README documents only
  0/1/2. **A scan whose worst finding is `high` exits 0.**
- **Baseline gate** (`src/baseline/compare.ts`, `evaluateGate`): fails on new critical findings,
  new high findings, or a score drop larger than a configured maximum.
- **Suppression**: a grep of the rule modules, `index.ts`, `types.ts` and `scanner/discovery.ts`
  for `ignore|suppress` found no inline or per-finding suppression mechanism (the only
  "suppression" hits are a rule that *detects* agents told to suppress security warnings). The
  mechanisms that exist are the **baseline** and **organisation-policy exceptions**
  (`id, rule, owner, reason, expires_at` required; `scope, severity, ticket` optional), which
  waive a *policy* rule (for example `required_hooks`), not a finding. The README documents
  accuracy work as source-aware reclassification and down-weighting rather than suppression.
  This is a grep-level conclusion, not a full read.
- **Hook-script writability**: a grep for `writable|statSync|.mode` across the rule modules
  found no permission-bit check; `statSync` appears only in the discovery walk. AgentShield
  appears **not** to check who can write a hook script (grep-level conclusion).
- **Plugin provenance**: one rule, `settings-marketplace-insecure` in `rules/claude-code.ts`,
  flags `extraKnownMarketplaces` entries fetched over plain `http` or from a raw IP. No rule was
  found for unpinned marketplace refs or for `enabledPlugins` provenance (grep-level).
- **Hidden Unicode**: `rules/agents.ts` matches zero-width characters (U+200B–U+200D, U+FEFF)
  and bidirectional controls (U+202A–U+202E, U+2066–U+2069). The Unicode tag block
  (U+E0000–U+E007F) was not seen in the grep.
- **Runtime monitor policy** (`src/runtime/policy.ts`): when the policy file is missing **or
  invalid** it silently returns an allow-all default — the PreToolUse monitor fails open.

Claimed by the README and not verified by this analysis: "268 rules across 15 modules" (the same
README's summary table says 102 rules and its architecture block gives yet other per-module
numbers — the document contradicts itself); detection of the listed secret prefixes; the hook,
MCP and agent rule families; `--fix` verify-after-fix rollback; the `--opus` three-agent LLM
pipeline; taint, sandbox and injection modes; compliance mapping to SOC 2 / PCI DSS / ISO 27001;
evidence packs with SHA-256 manifests; MiniClaw's security layers.

### 2.4 AgentShield — scanned surfaces, rule categories, outputs, CI, false positives

**What it scans (README, partly confirmed by the rule-module list).** Discovery starts from
`~/.claude/` or the given path and skips generated directories (`node_modules`, build output,
worktree mirrors). File types it distinguishes include `CLAUDE.md`, `settings.json` and
`settings.local.json`, `.mcp.json`/`mcp.json`/`.claude.json`, hook manifests and the scripts they
reference, agent markdown and structured subagent JSON, slash commands (typed `command-md`),
`SKILL.md`, Codex and Hermes configuration, package-manager configuration (`.npmrc`,
`.yarnrc.yml`, `pnpm-workspace.yaml`), and persistence locations abused by recent package
campaigns (editor task files that run on folder open, workflow drop-ins, launch agents).

**Rule categories.** Fifteen modules (verified list in §2.3): secrets; permissions (wildcard
allows, missing deny list, bypass flags, destructive git, unscoped network commands); hooks
(interpolation into shell, exfiltration, silent error suppression, missing PreToolUse/Stop hooks,
remote download on session start, global package installs, container escape flags, credential
store reads, reverse shells, clipboard, log tampering); MCP (risky server kinds, `npx -y`, inline
secrets, remote transports, shell metacharacters in arguments, sensitive file arguments, binding
to all interfaces, `autoApprove`, missing timeouts), plus MCP CVE, tool-poisoning and remote
modules; package-manager hardening; skills; agents (unrestricted tools, injection surface,
auto-run instructions, hidden Unicode and comments, URL execution, time bombs, prompt reflection,
output manipulation, instructions to suppress security findings); prompt defence; Codex
(`sandbox_mode = "danger-full-access"`, unpinned MCP packages); Hermes; Claude Code settings
keys (`defaultMode`, insecure marketplaces); harness adapters.

**Severity model.** Five levels. A 0–100 score and an A–F grade per category (secrets,
permissions, hooks, MCP, agents) are derived by fixed deductions; non-secret findings in
templates, docs, plugin caches and manifests are down-weighted (0.25×–0.75×) and capped per file;
secrets are never down-weighted. Protective configuration is listed as "recognised defences" and
earns no points, so a score cannot be raised by decoration.

**Output.** Terminal, JSON (the only documented machine interface), Markdown, HTML, SARIF 2.1.0,
an evidence pack (a directory of reports with a SHA-256 manifest, redacted by default), a
remediation plan keyed by stable fingerprints, and structured logs (NDJSON/JSON).

**Exit codes.** §2.3. The convention is "2 = something critical was found" — the opposite of
Emberdoor's "2 = could not measure".

**CI.** A GitHub Action (`uses: affaan-m/agentshield@v1`, a moving tag) with inputs for path,
minimum severity, fail-on-findings, format, SARIF path, baseline, policy, supply-chain checks
(offline by default, online registry metadata opt-in), evidence packs and policy promotion;
outputs include score, grade, counts, baseline drift and policy status. ECC's own docs pin it
by tag, not by commit SHA.

**False-positive handling.** Process, not mechanism: a `runtimeConfidence` label on each
finding, score down-weighting by source kind, an "audit before changing a rule" checklist, a
regression requirement (one real repository and one synthetic fixture), an attack corpus that
CI must keep fully detected (`--corpus-gate`), and an issue template. There is no per-finding
suppression file; accepted findings are carried by a baseline.

**LLM and active modes.** `--opus` sends the scanned configuration to an LLM provider (Anthropic
by default; a third-party router is also offered, with a README warning that secrets must be
redacted first); `--injection`, `--sandbox` (executes hooks and observes them), `--taint`,
`--deep`. These were not read and are not assessed.

**Runtime monitor.** `agentshield runtime install` adds a PreToolUse monitor with a deny list and
rate limit; its policy loader returns allow-all when the policy file is invalid (§2.3).

### 2.5 What is enforced and what is advisory in ECC

| ECC element | Mechanism | Enforced? |
|---|---|---|
| Security guide, `SECURITY.md`, `rules/*/security.md`, security skills | text the model reads | **advisory** |
| `safety-guard` (careful / freeze / guard modes) | text; the skill says no hook ships | **advisory** |
| `block-no-verify`, `config-protection` | PreToolUse, exit 2 | **enforced** when the `standard` or `strict` profile is active and the id is not in `ECC_DISABLED_HOOKS` |
| `gateguard-fact-force` | PreToolUse deny-then-allow | enforced (quality, first touch per file) |
| `hookify-runtime` | user regex rules | enforced when valid; **fails open** on invalid rules |
| `governance-capture`, `insaits` | opt-in by environment variable | logging only / not wired |
| `mcp-health-check` | availability probe | not a security control; has a fail-open switch |
| `config-health` | SessionStart warnings | **never blocks** (always exits 0) |
| `harness-audit` "Security Guardrails" | points for files existing | measures presence, not effect |
| AgentShield scan | external CLI via unpinned `npx` | enforced only where a CI job fails on it, and then only on `critical` by default in the CLI |
| `scripts/ci/*` | ECC's own CI | enforced for the ECC repository only |

### 2.6 Emberdoor today (worktree `8faf139`, plus `feat/m82-shell-writes` read-only)

| Area | Emberdoor asset | Behaviour |
|---|---|---|
| Destructive shell | `plugins/emberdoor-core/hooks/guard-bash.mjs` | PreToolUse and PreSkillShellCommand on Bash and PowerShell; rules `emberdoor-config-write`, `rm-recursive-force`, `git-push-force`, `git-reset-hard-remote`, `git-clean-force`, `db-drop`, `chmod-777`, `curl-pipe-shell`, `history-rewrite`; deny (or ask under `enforcement: "warn"`; always deny for skill-injected commands); per-rule expiring override in `.emberdoor/overrides.json`; fail closed on unreadable input and on commands above 100 000 characters |
| Writes | `hooks/guard-write.mjs` | credential shapes from `lib/secrets.mjs` denied with no override; switchboard files always asked, never overridable; `protectedPaths` (CI workflows, lockfiles, migrations, lint/format/coverage configs) asked; read-before-write asked |
| Shell writes | `feat/m82-shell-writes`: `lib/shell-writes.mjs`, `lib/write-rules.mjs` | the same secret and protected-path rules applied to shell write targets and inline content; a published residual (child-process writes, 36 corpus forms) |
| Connectors | `hooks/connector-gate.mjs`, `data/outward-tools.json` | `mcp__*` calls classified `local / read / outward / irreversible`; outward and irreversible asked; unknown = outward; under `scale: enterprise` a distinct approver attestation is required |
| Settings | `.emberdoor/config.json` | `enforcement: gate|warn|off` (strictest wins across governing roots), `secretScan`, `readBeforeWrite`, `protectedPaths`, `connectors.gate`; fact-0009: a level never disables a gate whose own flag is on |
| Diagnostics | `bin/emberdoor.mjs doctor`, `lib/doctor-checks.mjs` | hook integrity manifest (`match / drift / could-not-measure`), MCP probe, hook overlap, rule files; exit 0 / 1 fail / 2 could-not-measure (fact-0012) |
| Audit | `skills/audit-agent-surface/SKILL.md` (+ `references/threat-model.md`, `hardening.md`) | **a prose procedure the model follows**, read-only, emits `finding.v1[]` + `review.v1`; covers permission mode, allow/deny, hooks and the writability of their scripts, MCP, plugin provenance, credentials; no code, no rule ids, no baseline, no SARIF |
| Contracts | `schemas/finding.v1`, `check-result.v1`, `review.v1` | `finding.v1` is closed (`additionalProperties: false`) and has no rule id, fingerprint, layer, source kind or suppression state; M63 already lists "non-breaking additions to `finding`" as pending |
| Gate telemetry | `lib/gates-report.mjs` (`emberdoor gates report`) | counts of blocked/escalated/overridden per built-in gate id, local only |

## 3 Inventory and per-item verdicts

### 3.1 How the inventory was built

1. The brief's grep produced 514 files. A path filter selected files whose path names a security
   topic (`security|secret|sanitiz|gateguard|shield|injection|sandbox|consent|hipaa|phi-compliance|
   owasp|unicode-safety|supply-chain|no-verify|config-protection|governance|insaits|config.health|
   harness-audit|mcp-dependency|mcp-inventory|hookify|bounty|perimeter|safety-guard|validate-hooks|
   hook-flags|issue-submission-guard|pr-burst-guard|release-approval`): 79 in the grep, 16 added
   by hand (helper modules of the same families and the two root documents) = 95 files.
2. Four of the 95 are false hits (§1.1) and are excluded.
3. The remaining 91 files were grouped into **63 assets**, and 3 assets were added from outside
   the file list (#50 and #52 are hook ids read from `hooks/hooks.json` whose scripts the path
   filter missed; #66 AgentShield is external), giving **66**. Helper files of one family count once
   (gateguard = skill + hook + ten `lib/gateguard-*` modules + report + eval; config-health = four
   Python files; mcp-inventory = five files; harness-audit = command + script + consumer; hookify =
   skill + runtime hook; supply-chain IOC scan = scanner + advisory sources).
4. **The 435 incidental matches** receive one collective verdict: **DECLINE here** — they are
   agents, skills and commands whose subject is not security and that are analysed by the
   catalogue-wide parity documents (`ecc-agents.tsv`, `ecc-skills.tsv`, `ecc-commands.tsv`,
   `ecc-rules.tsv`). Counting them here would double-count them.
5. The 21 language-specific `rules/*/security.md` files and 11 framework/domain security
   skills (#30, 31, 33, 34, 36, 37, 39, 40, 41, 46, 47) — **32 assets** — are **DECLINE here,
   routed**: they are language or domain checklists owned by the ECC
   rules and ECC skills parity documents, not by the agent-surface scanner.

### 3.2 Per-asset verdict table

| # | Asset (ECC path) | Kind | What it does | Verdict | Reference |
|---|---|---|---|---|---|
| 1 | `the-security-guide.md` | doc | agent attack-surface essay and "minimum bar" | GAP | REQ-ECCX-019, -020, -022, -023, -030 |
| 2 | `SECURITY.md` | doc | disclosure policy, official surfaces, token grep | EXISTS | `SECURITY.md` (Emberdoor root); the token grep is subsumed by REQ-ECCX-002 |
| 3 | `agents/security-reviewer.md` | agent | code security review | EXISTS | `plugins/emberdoor-dev/agents/appsec-reviewer.md` |
| 4 | `agents/opensource-sanitizer.md` | agent | pre-release leak sweep (secrets, PII, internal refs) | GAP | REQ-ECCX-011 |
| 5 | `commands/security-scan.md` | command | runs AgentShield, prioritises findings | GAP | REQ-ECCX-001 |
| 6 | `commands/harness-audit.md` + `scripts/harness-audit.js` + `scripts/lib/harness-audit-consumer.js` | command+script | 12-category readiness scorecard | DECLINE | scores file presence, not effect; `emberdoor doctor`, `emberdoor gates report` and M83 measure enforcement |
| 7 | `rules/common/security.md` | rule | generic pre-commit security checklist | EXISTS | `plugins/emberdoor-dev/skills/security-review/SKILL.md` |
| 8 | `rules/angular/security.md` | rule | language checklist | DECLINE | routed to ECC rules parity |
| 9 | `rules/arkts/security.md` | rule | language checklist | DECLINE | routed |
| 10 | `rules/cpp/security.md` | rule | language checklist | DECLINE | routed |
| 11 | `rules/csharp/security.md` | rule | language checklist | DECLINE | routed |
| 12 | `rules/dart/security.md` | rule | language checklist | DECLINE | routed |
| 13 | `rules/fsharp/security.md` | rule | language checklist | DECLINE | routed |
| 14 | `rules/golang/security.md` | rule | language checklist | DECLINE | routed |
| 15 | `rules/java/security.md` | rule | language checklist | DECLINE | routed |
| 16 | `rules/kotlin/security.md` | rule | language checklist | DECLINE | routed |
| 17 | `rules/nuxt/security.md` | rule | framework checklist | DECLINE | routed |
| 18 | `rules/perl/security.md` | rule | language checklist | DECLINE | routed |
| 19 | `rules/php/security.md` | rule | language checklist | DECLINE | routed |
| 20 | `rules/python/security.md` | rule | language checklist | DECLINE | routed |
| 21 | `rules/react-native/security.md` | rule | framework checklist | DECLINE | routed |
| 22 | `rules/react/security.md` | rule | framework checklist | DECLINE | routed |
| 23 | `rules/ruby/security.md` | rule | language checklist | DECLINE | routed |
| 24 | `rules/rust/security.md` | rule | language checklist | DECLINE | routed |
| 25 | `rules/swift/security.md` | rule | language checklist | DECLINE | routed |
| 26 | `rules/typescript/security.md` | rule | language checklist | DECLINE | routed |
| 27 | `rules/vue/security.md` | rule | framework checklist | DECLINE | routed |
| 28 | `rules/web/security.md` | rule | web checklist | DECLINE | routed |
| 29 | `skills/agent-security-hardening` | skill | hardening guidance for agent runtimes handling untrusted content | GAP | REQ-ECCX-023 |
| 30 | `skills/defi-amm-security` | skill | Solidity AMM checklist | DECLINE | out of the scanner's mission; routed to ECC skills parity |
| 31 | `skills/django-security` | skill | framework checklist | DECLINE | routed |
| 32 | `skills/gateguard` (+ `scripts/hooks/gateguard-fact-force.js`, ten `scripts/lib/gateguard-*.js`, `gateguard-report.js`, `dev/gateguard-eval.js`) | skill+hook | deny first edit until facts are stated | EXISTS | `plugins/emberdoor-core/hooks/guard-write.mjs` read-before-write (the fact-forcing question set is a quality topic for the hooks parity document) |
| 33 | `skills/healthcare-phi-compliance` | skill | PHI handling patterns | DECLINE | domain compliance; routed (Emberdoor: `plugins/emberdoor-legal/skills/privacy-review`) |
| 34 | `skills/hipaa-compliance` | skill | HIPAA entry point | DECLINE | domain compliance; routed |
| 35 | `skills/hookify-rules` + `scripts/hooks/hookify-runtime.js` | skill+hook | user-authored regex warn/block rules | GAP | REQ-ECCX-026 |
| 36 | `skills/laravel-security` | skill | framework checklist | DECLINE | routed |
| 37 | `skills/llm-trading-agent-security` | skill | wallet-holding agent controls | DECLINE | domain; routed |
| 38 | `skills/mcp-dependency-review` | skill | static review of mutable MCP package references | GAP | REQ-ECCX-010 |
| 39 | `skills/perl-security` | skill | language checklist | DECLINE | routed |
| 40 | `skills/quarkus-security` | skill | framework checklist | DECLINE | routed |
| 41 | `skills/rails-security` | skill | framework checklist | DECLINE | routed |
| 42 | `skills/safety-guard` | skill | careful / freeze / guard modes, advisory | GAP | REQ-ECCX-022 (enforced, per category) |
| 43 | `skills/security-bounty-hunter` | skill | hunt reportable vulnerabilities | DECLINE | offensive work belongs behind the engagement gate (M35 scope line read); not scanner scope |
| 44 | `skills/security-review` (+ `cloud-infrastructure-security.md`) | skill | code security checklist | EXISTS | `plugins/emberdoor-dev/skills/security-review/SKILL.md` |
| 45 | `skills/security-scan` | skill | AgentShield wrapper | GAP | REQ-ECCX-001 |
| 46 | `skills/springboot-security` | skill | framework checklist | DECLINE | routed |
| 47 | `skills/web-perimeter-owasp-2025-audit` | skill | passive web perimeter audit (cache poisoning, exposed `.git`, headers, crawler files) | DECLINE | routed to ECC skills parity; Emberdoor `plugins/emberdoor-dev/skills/harden-headers` covers headers and cookies only, so this is not EXISTS |
| 48 | `skills/ecc-contribution-review` (security evidence tests) | skill | ECC's own contribution intake | DECLINE | ECC-internal process |
| 49 | hook `pre:bash:block-no-verify` | hook | blocks `--no-verify` and hooks-path redirection | GAP | REQ-ECCX-017 |
| 50 | hook `pre:config-protection` | hook | blocks edits to lint/formatter configs | EXISTS | `DEFAULT_PROTECTED_PATHS` in `plugins/emberdoor-core/lib/emberdoor.mjs` (ask, not block) |
| 51 | hook `pre:governance-capture` | hook | opt-in security event capture | GAP | REQ-ECCX-021 |
| 52 | hooks `pre:mcp-health-check` / `post:mcp-health-check` | hook | MCP availability probe | EXISTS | `plugins/emberdoor-core/lib/mcp-probe.mjs` via `emberdoor doctor` |
| 53 | `scripts/hooks/insaits-security-monitor.py` + wrapper | hook script | opt-in third-party monitor, not wired | DECLINE | Python dependency in a zero-dependency kernel; not wired even in ECC |
| 54 | `scripts/config-health.py` + `config_health_{constants,paths,scan}.py` | script | hook wiring and rule reference health | EXISTS | `emberdoor doctor` (`lib/doctor-checks.mjs`, `integrity.mjs`, `coexistence.mjs`) |
| 55 | `scripts/mcp-inventory.js` + `lib/mcp-inventory/*` | script | MCP server inventory across harnesses | GAP | REQ-ECCX-002 |
| 56 | `scripts/ci/check-unicode-safety.js` | CI script | hidden Unicode check | GAP | REQ-ECCX-014 |
| 57 | `scripts/ci/validate-workflow-security.js` | CI script | unsafe privileged workflow checkouts | GAP | REQ-ECCX-024 |
| 58 | `scripts/ci/scan-supply-chain-iocs.js` + `supply-chain-advisory-sources.js` | CI script | incident indicators in manifests and tool configs | GAP | REQ-ECCX-010 |
| 59 | `scripts/ci/validate-hooks.js` | CI script | `hooks.json` schema validation | EXISTS | `scripts/validate-assets.mjs` |
| 60 | `scripts/ci/issue-submission-guard.js` | CI script | issue intake abuse guard | DECLINE | repository-maintenance automation, not agent-surface security |
| 61 | `scripts/ci/pr-burst-guard.js` | CI script | PR flood guard | DECLINE | same |
| 62 | `scripts/release-approval-gate.js` | script | checks that recorded release decisions exist for each distribution channel (GitHub prerelease, npm, plugin tag, …) | DECLINE | release-process automation, outside the agent-surface scope; Emberdoor's release authorization is the `Authorization` section of `.foundry/runbooks/publish-release.md` (a runbook, not a machine gate) |
| 63 | `scripts/lib/claude-dry-run-sandbox.js` | script | installer dry run over Claude state | EXISTS | `emberdoor uninstall` / `emberdoor repair` dry runs (`plugins/emberdoor-core/lib/install-record.mjs`) |
| 64 | `scripts/lib/install/hook-consent.js` | script | consent and capability disclosure before hooks materialise | GAP | REQ-ECCX-028 |
| 65 | `scripts/lib/hook-flags.js` | script | profiles and per-hook disable by environment | DECLINE | environment switches outside a protected file are the weakness REQ-ECCX-022/-027 remove; the useful idea (profiles) is re-specified there |
| 66 | AgentShield (external, `ecc-agentshield` 1.6.0) | external tool | configuration scanner, Action, runtime monitor | GAP | REQ-ECCX-001 … -016 |

### 3.3 Verdict totals

Counted with `grep -cE '^\| [0-9]+ \|.*\| <VERDICT> \|'` on the table above: **EXISTS 10 ·
PLANNED 0 · GAP 16 · DECLINE 40 = 66**. Of the 40 DECLINE, **32 are routed** (21 language rules,
11 framework/domain skills) to the ECC rules and skills parity documents, and **8 are rejected**
for the reasons in the table (#6, 43, 48, 53, 60, 61, 62, 65). The EXISTS verdicts were checked by
opening the Emberdoor asset's frontmatter (#3, 7, 44) or code (#32, 50, 52, 54, 59, 63) and the
repository `SECURITY.md` (#2). PLANNED is zero because no milestone read for this
analysis (M07, M17 opening, M35/M37/M39/M74 opening lines, M63, M82, M89) carries an exit
criterion that delivers any of the 16 gaps; M63 only decides *whether* `finding` gets a v2.

## 4 Requirements

Grouped by domain gap. Every requirement is proposed, not decided; ordering follows D24 (Track V
gates Phases 2–5), and each states the track or phase it would naturally join.

Common definitions used below:

- **Scanner** — the new `emberdoor scan` command (REQ-ECCX-001).
- **Layer** — one configuration source: `managed` (if the harness exposes one), `user`
  (`~/.claude/settings.json`), `project` (`.claude/settings.json`), `local`
  (`.claude/settings.local.json`), `plugin:<name>` (each enabled plugin's `hooks/hooks.json`,
  `.mcp.json`, agents, skills, commands), and `project-mcp` (`.mcp.json`).
- **Source kind** — where a finding sits, as defined in REQ-ECCX-004.
- **CNM** — could-not-measure (fact-0012).

### 4.A The scanner (gap: Emberdoor's agent-surface audit is prose; ECC's is an external, unpinned npm tool)

#### REQ-ECCX-001 · `emberdoor scan`: a deterministic, zero-dependency agent-surface scanner

- **Derives from:** #5 `commands/security-scan`, #45 `skills/security-scan`, #66 AgentShield.
- **User problem:** I want to know, in seconds and without trusting the model's reading, what my
  agent configuration lets code do — and get the same answer every time.
- **Requirement:** ship `emberdoor scan` in `emberdoor-core` (Node standard library only, like
  `emberdoor doctor`). It reads every layer, evaluates the rule catalogue (REQ-ECCX-003), and emits
  the contracts of REQ-ECCX-006. The `audit-agent-surface` skill becomes the **interpreter** of
  the scanner's output (it runs `emberdoor scan --json`, then explains, prioritises and proposes
  fixes) instead of the procedure that produces findings by reading files itself. Better than
  the source: no download at scan time (ECC runs `npx ecc-agentshield` unpinned, the exact
  supply-chain pattern its own rules flag); deterministic; offline; never sends configuration to
  an LLM; reports CNM instead of silence; one finding contract shared with every other Emberdoor
  audit.
- **Configuration surface:** `--scope user|project|all` (default `all`), `--path <dir>`,
  `--rules <preset>` and `.emberdoor/scan.json` (REQ-ECCX-003), `--format text|json|sarif`,
  `--fail-on <severity>` (REQ-ECCX-007), `--baseline`, `--no-baseline` (REQ-ECCX-008).
- **Acceptance criteria:**
  - Given a fixture project with `Bash(*)` in the project allow list, when
    `node plugins/emberdoor-core/bin/emberdoor.mjs scan --path <fixture> --json` runs, then the output
    holds a finding with rule id `perm-allow-unbounded`, layer `project`, and the exit code is 1.
  - Given the same fixture run twice, then the two JSON outputs are byte-identical except the
    timestamp fields (a test diffs them).
  - Given `node --test plugins/emberdoor-core/test/scan*.test.mjs`, then it passes with the network
    disabled (the test sets an invalid proxy and asserts no socket is opened).
  - `grep -c '"dependencies"' plugins/emberdoor-core/package.json` prints 0 or the file has none.
- **Proposed home:** `emberdoor-core` kernel (`lib/scan/*.mjs`, `bin/emberdoor.mjs scan`); a new
  milestone in Track V's successor patch window or Phase 1 hardening (it strengthens the D22
  "rules applied" claim, so it ranks after M82/M83).
- **Depends on:** REQ-ECCX-002 … -007.
- **Priority:** **P0** — the agent-surface audit is Emberdoor's answer to AgentShield, and today it
  has no code behind it.

#### REQ-ECCX-002 · Surface coverage: every place that executes, grants or instructs

- **Derives from:** #55 `mcp-inventory`, #66 AgentShield discovery, #2 `SECURITY.md` token grep,
  Emberdoor `audit-agent-surface` Steps 1–5.
- **User problem:** an audit that skips one layer gives me a clean report on a machine that is not
  clean.
- **Requirement:** the scanner enumerates and reports, per layer, at least these surfaces:

  | Surface | What is read | What is judged |
  |---|---|---|
  | Permission mode | `defaultMode` per layer, effective mode | bypass and auto-accept modes; mode set in the `project` layer (imposed on every cloner) |
  | Allow / ask / deny | every rule per layer | unbounded allows (`Bash(*)`, interpreter prefixes such as `Bash(node:*)` that admit inline code), outward actions missing from `ask`, deny coverage of key material and `.env`, deny rules whose effectiveness under the active mode is unverified (reported as CNM, never as "protected") |
  | Hooks | every hook entry of every layer and enabled plugin | resolved command; exec form vs shell string; event (`SessionStart`/`UserPromptSubmit` fire without a tool call); blocking or not; network egress in the command; **writability of the script file and of each directory above it up to the layer root** (REQ-ECCX-013); provenance (shipped by an enabled plugin, tracked in version control, or unknown); interpolation of payload fields into a shell |
  | MCP servers | `.mcp.json`, `mcpServers` in settings, plugin `.mcp.json` | transport; command and arguments (shell metacharacters, `npx -y`, unpinned or `@latest` packages, sensitive file arguments); URL servers (remote, plaintext, raw IP); inline credential literals; environment variables passed (names only); auto-approval settings; a server that both reads private data and reaches the network |
  | Plugins and marketplaces | `enabledPlugins`, `extraKnownMarketplaces`, installed plugin manifests | marketplace source pinned to a commit vs a moving branch; plaintext or raw-IP sources; plugins whose hooks or MCP servers are new since the last baseline |
  | Instruction files | `CLAUDE.md` (all levels), `.claude/rules/**`, agent, skill and command markdown of every layer | hidden Unicode and comments (REQ-ECCX-014); auto-run and "without asking" instructions; instructions to fetch-and-execute; instructions to suppress warnings; asset-level tool grants (`allowed-tools` vs `disallowed-tools` misunderstanding the skill already names) |
  | Environment overrides | `env` blocks in settings layers | API base URL overrides, proxy variables, credential-shaped values (names reported, values never) |
  | Secrets in configuration | all of the above files | the detectors of `lib/secrets.mjs`, one implementation shared with the write gate |
  | Emberdoor switchboard | `.emberdoor/config.json`, `overrides.json`, `approvals.json` | `enforcement: "off"`, expired or open-ended overrides, gates switched off, and the security-level matrix of REQ-ECCX-022 |
  | Memory | `.emberdoor/memory` index and facts (read through the kernel, not by hand) | hidden content and instruction-shaped text in facts (memory-poisoning surface named by the ECC guide) |

  A layer that exists but cannot be read is CNM for that layer with the reason; an absent layer
  is reported as absent (a note), never silently skipped. The rows mechanise what
  `audit-agent-surface/references/hardening.md` §1–10 and `threat-model.md` already state as
  advice (mode per machine, verified deny lists, unwritable hook scripts, exec form, narrow allows,
  outward actions in `ask`, pinned marketplaces, separated read/egress MCP servers,
  `disallowed-tools`, re-audit triggers): the knowledge exists; the code does not.
- **Configuration surface:** `--scope`; surfaces can be excluded only through the rule-set file
  (REQ-ECCX-003), and every exclusion is printed in the report header.
- **Acceptance criteria:**
  - Given a fixture per row of the table, when the scanner runs, then each fixture yields at least
    one finding of the expected rule id (a test iterates the table from a data file).
  - Given a settings file with invalid JSON in the `local` layer, then the report contains a CNM
    entry naming that file and the exit code is 2 when no violation is present.
  - Given a credential-shaped value in an MCP `env` block of a fixture, then the finding names the
    variable and file and the report text contains no substring of the value (test asserts with
    the fixture value).
- **Proposed home:** `emberdoor-core` (`lib/scan/surfaces/*.mjs`), same milestone as -001.
- **Depends on:** REQ-ECCX-013, -014.
- **Priority:** **P0** — coverage is the product.

#### REQ-ECCX-003 · Rule catalogue as data, with configurable rule sets

- **Derives from:** #66 AgentShield rule modules, external rule packs, organisation policy packs.
- **User problem:** I need to know exactly which checks ran, turn off the ones that do not fit my
  setup without forking anything, and add my own.
- **Requirement:** every rule is a record in `plugins/emberdoor-core/data/scan-rules.json`:
  `id` (stable kebab-case, never reused), `surface`, `category` (one of the security-level
  categories of REQ-ECCX-022 plus `instructions` and `supply-chain`), `defaultSeverity`,
  `enables` (one sentence: what an attacker gains), `remediation`, `appliesTo` (source kinds),
  `heuristic` (true ⇒ a hit is `review`, never a confirmed violation; §2.3 of the roadmap),
  `standard` (a pointer such as an OWASP or CWE id, only when the edition was verified),
  `since` (Emberdoor version). Rule sets:
  - presets `baseline` (default: every non-heuristic rule), `strict` (adds heuristic rules),
    `ci` (baseline + CI workflow rules of REQ-ECCX-024), `minimal` (critical-impact rules only);
  - `.emberdoor/scan.json` may set `preset`, `disable: [ruleId…]` (each with `reason`, `expires`),
    `severity: {ruleId: level}` (raising is free; **lowering** requires a `reason` and is printed
    in every report), and `packs: [path…]` for user rule packs;
  - a user rule pack holds declarative rules only (glob, regex, json-path — the existing
    `check-kinds.mjs` dialect), never code. It is validated **fail closed**: unknown keys,
    duplicate ids, an id colliding with a built-in, or a regex rejected by a linear-time guard
    (no nested quantifiers, bounded length) make the scan exit 2 with the reason.
  Better than the source: AgentShield's rule packs are raw JavaScript regexes with no ReDoS guard
  and can only add rules; Emberdoor's set can also disable or re-grade with a recorded, expiring
  reason, and the effective set is printed.
- **Configuration surface:** as above; `emberdoor scan --list-rules [--json]` prints the effective
  set with the source of each decision.
- **Acceptance criteria:**
  - `node scripts/validate-assets.mjs` fails when two rules share an id or a rule lacks `enables`.
  - Given `.emberdoor/scan.json` disabling a rule without `expires`, then `emberdoor scan` exits 2 and
    names the entry.
  - Given a pack with the regex `(a+)+$`, then the scan exits 2 with reason
    `rule-pack-unsafe-regex`.
  - `emberdoor scan --list-rules --json | node -e '…'` shows `disabledBy` for every disabled rule.
- **Proposed home:** `emberdoor-core` data + `lib/scan/rules.mjs`.
- **Depends on:** -001; reuses `lib/check-kinds.mjs`.
- **Priority:** **P1** — needed for adoption, but the catalogue can ship with presets first.

#### REQ-ECCX-004 · Source kind: separate "running now" from "shipped as an example"

- **Derives from:** #66 AgentShield `runtimeConfidence` and its false-positive audit.
- **User problem:** a template catalogue of MCP servers in a docs folder buries the one server
  that is actually enabled.
- **Requirement:** every finding carries `sourceKind ∈ active | project-local | plugin-installed
  | plugin-manifest | hook-code | template | docs-example`. Severity is **not** discounted by
  source kind (unlike AgentShield's score weights); instead the default fail threshold applies to
  `active`, `project-local`, `plugin-installed`, `plugin-manifest` and `hook-code`, and template
  or docs findings are reported in a separate section that does not affect the exit code unless
  `--fail-on-templates` is set. **Secrets are the exception: a credential literal fails at any
  source kind.** The classification rules (which directories are example-like) are data, listed
  by `--list-rules`, so a user can see why a file was classified.
- **Configuration surface:** `exampleRoots` in `.emberdoor/scan.json` (adds to, never replaces, the
  default list); `--fail-on-templates`.
- **Acceptance criteria:** Given a fixture repository with a risky MCP server under
  `docs/examples/.mcp.json` and none active, then the exit code is 0, the finding appears under
  "not running" with `sourceKind: docs-example`; given a credential literal in the same file, the
  exit code is 1.
- **Proposed home:** `emberdoor-core`.
- **Depends on:** -001, -002.
- **Priority:** **P0** — without it the scanner's first run on a real repository is noise, and
  noise is how security tools get switched off.

#### REQ-ECCX-005 · Severity by what the finding enables; no grade as a gate

- **Derives from:** #66 AgentShield severity, score and recognised defences; Emberdoor
  `audit-agent-surface` Step 6.
- **User problem:** I need to fix the thing that matters first, and I do not want a letter grade
  that I can raise by adding decorative rules.
- **Requirement:** keep the five severities of `finding.v1` and the existing definition (critical
  = code execution the user cannot see or a credential readable by a network-reaching component;
  high = prompts disabled, writable hook script, committed secret; medium = broad allow, unpinned
  marketplace, missing key-material deny; low = hygiene; info = context). Additionally:
  - each rule's `enables` sentence is printed with the finding;
  - **recognised defences** (deny rules for key material, blocking PreToolUse hooks, Emberdoor gates
    armed, sandboxed modes) are listed in the report and never change severities or exit codes;
  - an optional posture summary (counts by severity and category) is printed; **no numeric score
    or letter grade is computed** — a score is a second, gameable measure of the same counts, and
    Emberdoor gates on findings, not on a number;
  - severities are mapped once to SARIF `security-severity` (REQ-ECCX-009).
- **Configuration surface:** per-rule severity override (REQ-ECCX-003).
- **Acceptance criteria:** Given a fixture with one high and ten low findings, then the report
  lists the high first and prints no grade; `grep -rn "grade" plugins/emberdoor-core/lib/scan`
  prints nothing.
- **Proposed home:** `emberdoor-core`.
- **Depends on:** -003.
- **Priority:** **P1**.

#### REQ-ECCX-006 · Output contracts: `finding` with rule identity, `check-result.v1`, `review.v1`

- **Derives from:** #66 AgentShield JSON shape and fingerprint; Emberdoor contracts.
- **User problem:** I want to feed the scanner's results to CI, to other Emberdoor agents and to
  my tracker without parsing prose.
- **Requirement:**
  - **Findings.** `finding.v1` is closed and lacks `ruleId`, `fingerprint`, `layer`,
    `sourceKind` and suppression state. Published contracts are never edited (CLAUDE.md), so the
    scanner needs `finding.v2` — a superset adding `ruleId`, `fingerprint`, `layer`,
    `sourceKind`, `suppressed: {by, reason, expires}` and `firstSeen` — **decided under M63**,
    which already lists "non-breaking additions to `finding`" as pending. Until M63 decides, the
    scanner writes `finding.v1` (every required field filled; `failureScenario` from the rule's
    `enables`; `location.file`/`line`; `evidence[]` with `kind: file`) and carries the extra
    fields in a scanner report wrapper, not inside the finding.
  - **Run status.** One `check-result.v1` per scan run (`checkId: agent-surface-scan`,
    `plugin: emberdoor-core`, `kind: script`, status `pass | fail | could-not-measure` from the exit
    code, `reason` per the existing enum). The M11 runner's `script` kind runs a plugin's
    `scripts/*.mjs` (header of `lib/checks.mjs`) and pack.v2 `checks[]` live inside each
    `controls[]` entry, so a pack can call the scanner only through a thin wrapper
    `plugins/emberdoor-core/scripts/agent-surface-scan.mjs` that execs the scanner with fixed
    arguments; that wiring is a design proposal, not yet tried.
  - **Roll-up.** One `review.v1` (`dimension: agent-surface`) whose `verdict` answers the
    skill's question: "would this machine be safe to leave running an autonomous agent?"
  - **Report wrapper (JSON).** `{ tool: {name, version}, scannedAt, scope, layers[{layer, path,
    status: read|absent|cnm, reason}], rules: {preset, effective[], disabled[], regraded[]},
    findings[], suppressed[], notRunning[], defences[], counts, exitCode }`. Proposed as
    `scan-report.v1` only if a second consumer needs it; otherwise documented as the command's
    output format (open question 3).
  - **Fingerprint:** `sha256(ruleId + "\0" + layer + "\0" + normalisedPath + "\0" +
    normalisedEvidence)`, truncated to 32 hex characters; no line number (moving a line does not
    churn the baseline); evidence normalised (whitespace collapsed, credential values replaced by
    their detector id before hashing, so the fingerprint never encodes a secret).
- **Configuration surface:** `--format json|text|sarif`, `--out <file>`.
- **Acceptance criteria:**
  - `emberdoor validate finding.v1 <each finding>` passes for every finding the scanner writes.
  - `emberdoor validate check-result.v1 <run file>` passes; a forced CNM run carries a `reason`.
  - Two runs on fixtures that differ only in a line moved yield equal fingerprints (test).
- **Proposed home:** `emberdoor-core`; the `finding.v2` decision in **M63**.
- **Depends on:** -001, M63.
- **Priority:** **P0** — contracts are how the scanner joins the rest of Emberdoor.

#### REQ-ECCX-007 · Exit codes 0 / 1 / 2 with an explicit precedence and threshold

- **Derives from:** #66 AgentShield exit codes (0/1/2/3/4/5/6, "2 = critical"), Emberdoor fact-0012.
- **User problem:** in CI I need "clean", "found something" and "could not look" to be three
  different results, and I must never get "clean" from a scan that did not run.
- **Requirement:** `0` = every layer read, every effective rule evaluated, no unsuppressed finding
  at or above the fail threshold; `1` = at least one unsuppressed finding at or above the
  threshold (regardless of CNM elsewhere — a measured violation outranks a gap, as in
  `emberdoor doctor`); `2` = nothing at or above the threshold **and** at least one CNM: an
  unreadable layer, a POSIX permission check on a platform without POSIX modes (Windows), a
  malformed `.emberdoor/scan.json`, baseline, suppression file or rule pack, a rule that threw, a
  walk that hit its entry cap. A malformed configuration file **stops the scan with 2 before any
  rule runs**, because a scan with half its configuration is not a scan. Usage errors print help
  and exit 2 as well (could not measure what was asked). The default threshold is `high`
  (AgentShield's CLI fails only on `critical`, so a scan full of `high` findings exits 0 — a
  weakness this requirement removes).
- **Configuration surface:** `--fail-on critical|high|medium|low|info` and `failOn` in
  `.emberdoor/scan.json` (lowering below `high` is printed in the report header).
- **Acceptance criteria:** a table-driven test over fixtures asserts each exit code: clean ⇒ 0;
  one high ⇒ 1; one high plus one unreadable layer ⇒ 1; one unreadable layer only ⇒ 2;
  malformed suppression file ⇒ 2 with no findings printed; Windows permission check ⇒ CNM line
  (test runs on the M04 matrix).
- **Proposed home:** `emberdoor-core`.
- **Depends on:** -001.
- **Priority:** **P0**.

#### REQ-ECCX-008 · Baseline and suppression file, owned, reasoned and expiring

- **Derives from:** #66 AgentShield baseline and policy exceptions; Emberdoor `overrides.json`.
- **User problem:** I need to adopt the scanner on an existing setup without fixing everything on
  day one, and I must never forget what I accepted.
- **Requirement:**
  - **Baseline** `.emberdoor/scan-baseline.json`: fingerprints only (no evidence, no paths beyond
    the relative file), written by `emberdoor scan --write-baseline`. With a baseline present, the
    fail threshold applies to **new** findings only; known findings are listed as `baselined`
    with `firstSeen`. A baseline older than a configured age (default 90 days) is a `note`.
  - **Suppressions** `.emberdoor/scan-suppressions.json`: entries `{ruleId, fingerprint | path
    glob, reason, owner, expires, ticket?}`; `reason`, `owner` and `expires` required;
    `expires` at most 180 days ahead (configurable cap). Secrets may be suppressed **only by
    fingerprint**, never by glob, and never in an `active` layer. An expired suppression stops
    applying and the finding returns, plus a `doctor` line (same pattern as expired gate
    overrides today). Suppressed findings stay in the JSON/SARIF output marked as suppressed.
  - Both files join the **switchboard**: protected by `guard-write` and by the shell-write rule
    (always asked, never overridable), because a suppression is a gate decision.
  Better than the source: AgentShield has no per-finding suppression, and its exceptions carry an
  expiry but waive policy rules, not findings; ECC's hook disabling is an environment variable.
- **Configuration surface:** `--baseline <file>`, `--no-baseline`, `--write-baseline`,
  `suppressionMaxDays`, `baselineMaxAgeDays`.
- **Acceptance criteria:**
  - Given a baseline containing a finding's fingerprint, then the exit code is 0 and the finding
    is listed as `baselined`; given a new high finding, the exit code is 1.
  - Given a suppression whose `expires` is yesterday (test injects `--today`), then the finding is
    active again and `emberdoor doctor` prints a FAIL line naming the rule.
  - Given a glob suppression for a secret rule, then the scan exits 2 with reason
    `suppression-invalid`.
  - A Write to `.emberdoor/scan-suppressions.json` through the Write tool or a shell redirection is
    asked (hook test).
- **Proposed home:** `emberdoor-core`; switchboard list in `lib/emberdoor.mjs` and M82's shell-write
  rules.
- **Depends on:** -006, M82.
- **Priority:** **P0** — without it the scanner cannot be adopted on a real machine.

#### REQ-ECCX-009 · SARIF 2.1.0 for GitHub code scanning

- **Derives from:** #66 AgentShield SARIF reporter and Action.
- **User problem:** I want agent-configuration findings in the same Security tab as my code
  findings, deduplicated across runs.
- **Requirement:** `--format sarif` writes SARIF 2.1.0 that satisfies GitHub's documented
  requirements (GitHub Docs, "SARIF support for code scanning", retrieved 2026-12-08; the severity bands, the
`primaryLocationLineHash` key and the 10 MB / 25 000 / 5 000 limits were re-checked in the raw
page text: only 2.1.0
  is accepted; rules need `id`, `shortDescription.text`, `fullDescription.text`, `help.text`;
  results need `message.text`, `locations[]` and `partialFingerprints`; the only fingerprint key
  GitHub uses is `primaryLocationLineHash`; `properties["security-severity"]` on a rule takes a
  value in (0.0, 10.0] mapped to critical > 9.0, high 7.0–8.9, medium 4.0–6.9, low 0.1–3.9;
  `runAutomationDetails.id` is read as `category/run-id`; limits include 10 MB gzip-compressed
  per file, 25 000 results per run of which the top 5 000 are shown, 25 000 rules per run).
  Emberdoor's mapping: critical 9.5, high 8.0, medium 5.5, low 2.0, info ⇒ `level: note` without
  `security-severity`. `partialFingerprints.primaryLocationLineHash` is set from the REQ-006
  fingerprint so that GitHub deduplicates by Emberdoor's identity, not by a line hash the upload
  action would compute. File-level findings get `region.startLine: 1` with columns. Category
  `emberdoor/agent-surface`. Suppressed findings are emitted with a SARIF `suppressions` entry;
  **how GitHub displays them is not stated on the page read and is unverified** — a test upload
  on a scratch repository settles it, together with whether GitHub deduplicates on a
  `primaryLocationLineHash` that Emberdoor supplies, before the docs claim either. Output above the limits is
  truncated by severity and the truncation is reported (exit 2 is not used for this; the run
  measured everything).
- **Configuration surface:** `--format sarif --out <file>`, `--sarif-category <name>`.
- **Acceptance criteria:**
  - A test validates the output against the SARIF 2.1.0 JSON schema vendored as test data (or,
    if the schema cannot be vendored under its licence, against a hand-written subset covering
    the required properties listed above).
  - Every result has `partialFingerprints.primaryLocationLineHash` and at least one location.
  - A fixture producing 30 000 findings yields ≤ 25 000 results and a `properties.truncated`
    count.
- **Proposed home:** `emberdoor-core` (`lib/scan/sarif.mjs`).
- **Depends on:** -006.
- **Priority:** **P1**.

#### REQ-ECCX-010 · Provenance of plugins, marketplaces and MCP packages — offline first

- **Derives from:** #38 `mcp-dependency-review`, #58 `scan-supply-chain-iocs`, #66 AgentShield
  supply-chain mode and marketplace rule.
- **User problem:** a plugin or MCP server I installed last month can be different code today,
  and nothing tells me.
- **Requirement:** rules (category `supply-chain`): MCP `command` running a package runner with
  auto-install and no exact version; `@latest` or ranges; git URLs without a commit; remote MCP
  URLs over plaintext or raw IP; marketplaces on a moving branch; plugins whose installed commit
  differs from the commit recorded at install (`lib/install-record.mjs` for Emberdoor plugins; the
  harness's plugin metadata for others, CNM when unreadable). An **optional dated indicator
  file** (`data/supply-chain-indicators.json` with `checkedOn`, `expires`, `source` per entry,
  following the existing data-file convention) lists known-malicious package names; an expired
  file makes that rule CNM, never "clean". **No network by default**; `--online` may query a
  registry for publish dates and lifecycle scripts and must print every host it contacted.
  Handoff: findings route to `supply-chain-guardian` for remediation.
- **Configuration surface:** `--online`, indicator file path, allow-list of trusted marketplaces.
- **Acceptance criteria:** fixtures for each rule produce the expected rule id; with an indicator
  file whose `expires` is past, the rule appears as CNM and exit is 2 when nothing else fails;
  a test asserts no socket is opened without `--online`.
- **Proposed home:** `emberdoor-core` rules; `emberdoor-dev` `supply-chain-guardian` consumes.
- **Depends on:** -001, -003.
- **Priority:** **P1**.

#### REQ-ECCX-011 · Repository leak sweep (pre-release sanitisation)

- **Derives from:** #4 `opensource-sanitizer`.
- **User problem:** before I publish a repository I need to know whether it carries credentials,
  personal data or internal references — in files and in history.
- **Requirement:** `emberdoor scan --surface repo` walks tracked files (and, with `--history`, the
  reachable history via `git log -p` read as a stream) with the `lib/secrets.mjs` detectors plus
  configurable patterns for internal host names, e-mail domains and ticket prefixes from
  `.emberdoor/scan.json` (`leakPatterns`). Values are never printed; the finding names the file,
  line and detector. It reuses the walk limits of `check-kinds.mjs` (no symlink following, entry
  cap ⇒ CNM). Paired with `emberdoor-dev` `secret-hygiene` for remediation and `emberdoor-oss`
  release flows.
- **Configuration surface:** `--surface repo`, `--history`, `leakPatterns`.
- **Acceptance criteria:** a fixture repository with a credential-shaped string in a tracked file
  and another only in a past commit yields two findings with `--history` and one without; the
  output contains no substring of either fixture value.
- **Proposed home:** `emberdoor-core` scanner surface; `emberdoor-oss` release runbook step.
- **Depends on:** -001.
- **Priority:** **P2** — valuable, but `secret-hygiene` and the write gate already cover the
  common case.

#### REQ-ECCX-012 · Fix proposals with verify-after-fix; never apply permission changes unasked

- **Derives from:** #66 AgentShield `--fix` with re-scan and rollback; Emberdoor skill refusals.
- **User problem:** I want concrete edits, and I want proof they did not make things worse.
- **Requirement:** `emberdoor scan --propose-fixes` emits, per fixable finding, a unified diff and
  a one-line rationale; it applies nothing. `audit-agent-surface --fix` presents them, applies
  only what the user approves, then re-runs the scan and reports **resolved / still present /
  new** by fingerprint; if a new finding at or above the threshold appears, it reverts the edit
  it just made and says so. Permission and hook changes are never auto-applied (existing
  refusal). Credentials are replaced by a reference to an environment variable **name** chosen by
  the user; the scanner never prints or moves the value.
- **Configuration surface:** `--propose-fixes`.
- **Acceptance criteria:** on a fixture with an inline MCP credential, the proposed diff removes
  the literal and adds an `env` reference; after applying it, a re-scan shows the finding resolved
  and no new findings (test).
- **Proposed home:** `emberdoor-core` + the skill.
- **Depends on:** -006.
- **Priority:** **P2**.

#### REQ-ECCX-013 · Hook-script writability and a trust anchor for third-party hooks

- **Derives from:** Emberdoor `audit-agent-surface` Step 3 and `hardening.md` §3; absence of any
  writability check in AgentShield (grep-level, §2.3).
- **User problem:** a hook script anyone can write is a way to run code on my next session
  start, and a plugin's hook can change under me without a release.
- **Requirement:** for every hook command, resolve the script path (exec form, or the first
  script token of a shell string using the placeholder allow-list approach ECC's config-health
  documents — `CLAUDE_PLUGIN_ROOT`, `CLAUDE_PROJECT_DIR`, `HOME` — and CNM for anything else);
  report: group- or world-writable file or ancestor directory; owner different from the current
  user or root; a symlink whose target leaves the plugin or project root; a script outside version
  control and outside any plugin. On Windows, POSIX mode checks are CNM with that reason. For
  third-party plugins, `emberdoor scan --trust-hooks` records a per-user **trust file outside every
  plugin directory** (`~/.emberdoor/hook-trust.json`: plugin, file, sha256, date); later scans and
  `doctor` report any drift as `high`. This closes the limitation the skill states today
  (`integrity.json` sits in the same writable directory as the code it vouches for).
- **Configuration surface:** `--trust-hooks`, `--untrust <plugin>`.
- **Acceptance criteria:** a fixture hook script with mode 0666 yields `hook-script-writable`
  (POSIX legs of the matrix); the same test on Windows yields a CNM line; editing a trusted
  third-party fixture hook yields `hook-trust-drift` and `doctor` exit 1.
- **Proposed home:** `emberdoor-core` (`lib/scan`, `lib/integrity.mjs` extension).
- **Depends on:** -001.
- **Priority:** **P1**.

#### REQ-ECCX-014 · Hidden content and instruction-shaped text in every instruction surface

- **Derives from:** #56 `check-unicode-safety`, #1 the guide's sanitisation section, #66
  AgentShield agent rules.
- **User problem:** an instruction I cannot see in my editor still reaches the model.
- **Requirement:** rules over instruction surfaces (REQ-002 row "Instruction files", memory
  facts, MCP tool descriptions when available from `doctor`'s probe of servers it already
  probes): zero-width characters, bidirectional controls, the Unicode tag block
  (U+E0000–U+E007F), HTML comments in markdown outside code fences, long base64 runs, data URLs;
  heuristic phrase rules (override and identity-reassignment phrasing, "without asking",
  fetch-and-execute) marked `heuristic` ⇒ `review`. The deterministic Unicode subset also becomes
  a **`validate-assets` check for Emberdoor's own assets** (fail on any hidden control character in
  `plugins/**`), so Emberdoor ships nothing it would flag.
- **Configuration surface:** rule-set file; `allowUnicodeIn` globs for legitimate bidirectional
  text (Arabic or Hebrew documentation), each with a reason.
- **Acceptance criteria:** fixtures per character class produce findings; a fixture with the
  same text inside a fenced code block produces a `review`, not a violation; `node
  scripts/validate-assets.mjs` fails on a planted U+200B in a skill fixture.
- **Proposed home:** `emberdoor-core` scanner + `scripts/validate-assets.mjs`.
- **Depends on:** -001, -003.
- **Priority:** **P1**.

#### REQ-ECCX-015 · False-positive discipline and a detection corpus with measured rates

- **Derives from:** #66 AgentShield false-positive audit, attack corpus and corpus gate.
- **User problem:** I stop trusting a scanner after the third wrong finding; I also need proof
  it still catches what it claims.
- **Requirement:** `plugins/emberdoor-core/test/fixtures/scan-corpus/` with, per rule, at least one
  **positive** fixture (must fire) and one **negative** fixture (lookalike that must not fire),
  labelled before any run (the M82 corpus convention). A test prints per-rule and total detection
  rate and false-positive rate; CI fails when any non-heuristic rule misses a positive or fires on
  a negative. A documented triage order: reclassify the source kind → narrow the rule → only then
  suppress. A "scanner noise" issue template asks for the rule id, source kind and a minimal
  fixture. Emberdoor's own repository is scanned in CI (`emberdoor scan --path .`), and its result is
  a published number, not a claim.
- **Configuration surface:** none for users; the corpus is a maintainer asset.
- **Acceptance criteria:** `node --test plugins/emberdoor-core/test/scan-corpus.test.mjs` prints
  `positives N/N, negatives 0/M` and fails on any deviation; every rule id in
  `data/scan-rules.json` has both fixture kinds (`validate-assets` check).
- **Proposed home:** `emberdoor-core` tests; M83's evidence style.
- **Depends on:** -003.
- **Priority:** **P1**.

#### REQ-ECCX-016 · CI and `doctor` integration

- **Derives from:** #66 AgentShield Action and drift gate.
- **User problem:** I want the scan on every pull request, pinned, with no secret needed, and a
  short health line locally.
- **Requirement:** a workflow template in `emberdoor-ops` `scaffold-pipeline` that runs
  `emberdoor scan --format sarif` and uploads it with an upload step **pinned by commit SHA with
  the version in a trailing comment** (repository convention; the SHA is filled when the template
  is written and verified, never in this document), with `permissions:` limited to what the
  upload needs; PR mode compares against the baseline and fails on new findings only. `emberdoor
  doctor` gains one line: "agent surface: N critical, N high, N CNM (emberdoor scan for details)"
  computed by the fast path of the scanner, keeping `doctor`'s own exit semantics.
- **Configuration surface:** template inputs (`fail-on`, `baseline`, `category`).
- **Acceptance criteria:** `node scripts/validate-assets.mjs` passes on the template (actions
  pinned by SHA); `emberdoor doctor` on a fixture with one high finding prints a FAIL line and
  exits 1.
- **Proposed home:** `emberdoor-ops` + `emberdoor-core`.
- **Depends on:** -007, -009.
- **Priority:** **P1**.

### 4.B Runtime gates (gap: ECC's security hooks against Emberdoor's gates)

**Comparison, hook by hook.**

| Concern | ECC | Emberdoor today | Assessment |
|---|---|---|---|
| Destructive delete, force push, hard reset to remote, clean, history rewrite, `DROP`/`TRUNCATE`, `chmod 777`, download piped to shell | not gated by a shipped hook; listed as deny examples in the guide, and AgentShield's runtime monitor ships two sample deny patterns | `guard-bash` rules, Bash and PowerShell, skill-injected commands too | Emberdoor stronger |
| Git hook bypass (`--no-verify`, `-n` on commit, `core.hooksPath` redirection) | `block-no-verify`, with a static model of output piped into a shell and a stated limit | **not gated** | gap → REQ-ECCX-017 |
| Lint/formatter/coverage config edits | `config-protection` blocks (exit 2) | `protectedPaths` asks; M82 extends it to shell writes | Emberdoor broader (covers CI, lockfiles, migrations; shell writes after M82); ask vs block is a level decision (REQ-022) |
| Credentials written to files | no blocking hook (governance capture logs, opt-in); `pre-bash-commit-quality` inspects commits | `guard-write` denies, no override; M82 applies it to shell writes | Emberdoor stronger |
| Reading secret-bearing paths | guide recommends deny rules; no hook | **not gated** (a deny rule in settings is the user's job; audit only) | gap → REQ-ECCX-018 |
| Network egress from shell | guide recommends approval; no hook | only `curl-pipe-shell` | gap → REQ-ECCX-019 (limited by nature) |
| MCP / connector actions | health check only | `connector-gate` asks outward/irreversible, unknown = outward, enterprise two-person attestation | Emberdoor stronger |
| First-touch investigation | `gateguard` deny-then-allow | `read-before-write` ask | comparable intent; quality topic |
| User-defined rules | `hookify` markdown rules, fail open on invalid config | none (overrides can only switch built-in gates off) | gap → REQ-ECCX-026 |
| Switching protections off | environment variables (`ECC_HOOK_PROFILE`, `ECC_DISABLED_HOOKS`, `ECC_HOOKS_ENABLED`) | `.emberdoor/config.json` / `overrides.json`, switchboard-protected, overrides expire | Emberdoor stronger |
| Unreadable hook input | per hook; `hookify` and `mcp-health-check` documented fail-open paths | blocking gates fail closed after the off-switches (`project/security.md` line 62) | Emberdoor stronger; but see open question 4 (M89 limit 5 text) |
| Security event log | `governance-capture` (opt-in, state store) | `.emberdoor/metrics/events.jsonl`: gate_blocked / escalated / override_used; `emberdoor gates report` | partial → REQ-ECCX-021 |
| Kill switch for unattended runs | guide only | none | gap → REQ-ECCX-020 |

#### REQ-ECCX-017 · Git hook-bypass gate

- **Derives from:** #49 `block-no-verify`.
- **User problem:** my pre-commit secret scan and commit-message checks are worthless if the agent
  can skip them with one flag.
- **Requirement:** a `guard-bash` rule `git-hook-bypass` (Bash and PowerShell twins) matching
  `git commit`/`merge`/`push`/`rebase`/`am`/`cherry-pick` with `--no-verify`, `git commit -n`
  (clustered short options included), and `-c core.hooksPath=` / `--config-env` /
  `git config core.hooksPath` changes. Uses the existing tokeniser and global-option skipping.
  Overridable per gate id with an expiring override. The rule states its limit (a value built at
  run time is not seen) in the reason and in `gates.md`.
- **Configuration surface:** the git category level (REQ-ECCX-022): `relaxed` ask, `standard` and
  above deny.
- **Acceptance criteria:** a corpus of at least 20 bypass forms and 20 lookalikes (`git log
  --no-merges`, `grep -- --no-verify`) in `test/fixtures/`; ≥ 95% of judgeable bypass forms
  denied, 0 lookalikes escalated (`node --test`).
- **Proposed home:** `emberdoor-core` `hooks/guard-bash.mjs`; Track V follow-up patch.
- **Depends on:** M82 (shared shell parsing).
- **Priority:** **P1** — cheap and closes a known agent behaviour.

#### REQ-ECCX-018 · Secret-bearing path reads

- **Derives from:** #1 the guide (deny reads of key material), Emberdoor `hardening.md` §2.
- **User problem:** an injected instruction can make the agent read my SSH key or `.env` and put
  it in context, from where any outward tool can leak it.
- **Requirement:** a PreToolUse gate on `Read|Grep|Glob` and on Bash/PowerShell read commands
  (`cat`, `head`, `less`, `cp` source, `base64`, `grep` with a file operand, `Get-Content`)
  whose target resolves (symlinks followed, `cd` tracked via the M82 extraction) into a
  configurable secret-path list: default `~/.ssh/**`, `~/.aws/**`, `~/.config/gcloud/**`,
  `~/.kube/config`, `~/.docker/config.json`, `~/.netrc`, `~/.npmrc`, `**/.env`, `**/.env.*`
  (excluding `.env.example`/`.sample`/`.template`), `**/*.pem`, `**/id_*` without `.pub`,
  keychain and keyring CLIs. Decision by level: ask or deny. The reason names the path and how
  to proceed (use the variable by name; never paste the value). Honest limit: a child process
  (a test runner loading `.env`) is not seen.
- **Configuration surface:** `secretPaths` (adds to defaults; removing a default needs an expiring
  override), secrets category level.
- **Acceptance criteria:** fixtures for each default path through Read, Bash and PowerShell are
  escalated at `strict`; `.env.example` is not; a symlink `notes.txt → ~/.ssh/id_ed25519` is
  escalated (test).
- **Proposed home:** `emberdoor-core` new hook `guard-read.mjs` (registered with `onFailure:
  block` like the others).
- **Depends on:** M82 extraction, REQ-ECCX-022.
- **Priority:** **P1** — the "secrets" row of the levels matrix is empty without it.

#### REQ-ECCX-019 · Outbound network commands from the shell

- **Derives from:** #1 the guide (approval before egress; deny `ssh`/`scp`/`nc`).
- **User problem:** I want to be asked before the agent sends data to a host I did not name.
- **Requirement:** a `guard-bash` rule family `net-outbound` classifying commands that **send**
  data (`curl`/`wget` with upload or data options or a non-GET method, `scp`, `rsync` to a remote,
  `nc`/`ncat`/`socat`, `ssh` with a remote command, `ftp`, `/dev/tcp` redirections, PowerShell
  web cmdlets with a body) and those that only **fetch**. A host allow-list (`network.allowHosts`)
  skips the ask for named hosts. **Published limit, stated wherever this rule is described:** this
  reads command text only; it cannot see a program's own sockets, DNS exfiltration, or any child
  process; it is not an egress firewall. Real egress control is a container or VM with a
  network policy (the guide's own recommendation), which Emberdoor documents but does not provide.
- **Configuration surface:** network category level, `network.allowHosts`.
- **Acceptance criteria:** corpus of send forms escalated at `strict`, fetch forms not escalated
  below `locked`, allow-listed hosts not escalated; `gates.md` contains the limit sentence (grep).
- **Proposed home:** `emberdoor-core` `guard-bash`.
- **Depends on:** REQ-ECCX-022, -030.
- **Priority:** **P1**.

#### REQ-ECCX-020 · Unattended-run supervision: stop path and heartbeat

- **Derives from:** #1 the guide (process-group kill, heartbeat dead-man switch).
- **User problem:** when I leave an agent loop running, I need a stop that works even if the agent
  ignores me, and its child processes must die with it.
- **Requirement:** Emberdoor's orchestration (workflows that run unattended) documents and provides
  a supervisor recipe: process-group termination (SIGTERM then SIGKILL after a grace period),
  a heartbeat file the session's hooks touch, and a watcher that stops the group when the
  heartbeat is older than N seconds, quarantining the run's artefacts for review. Kernel scope is
  limited to writing the heartbeat from existing hooks (stdlib); the watcher ships as a script in
  `emberdoor-ops`. Where the harness offers no process handle, this is a published limit.
- **Configuration surface:** `supervision.heartbeatSeconds`, enabled only for unattended runs.
- **Acceptance criteria:** a test starts a fixture process tree, stops the heartbeat, and asserts
  every process in the group is gone within the grace period (POSIX legs; Windows CNM or job-object
  variant).
- **Proposed home:** `emberdoor-ops` script + `emberdoor-core` heartbeat; Phase 2+ (orchestration).
- **Depends on:** none.
- **Priority:** **P2**.

#### REQ-ECCX-021 · Security event log: decisions, not only blocks

- **Derives from:** #51 `governance-capture`, #1 the guide (log tool, files, approvals, network).
- **User problem:** after an unattended run I need to see every security decision the gates made,
  including the ones I approved.
- **Requirement:** extend `.emberdoor/metrics/events.jsonl` with `gate_asked` outcome where the
  harness reports it (approved / denied / unknown — PostToolUse presence implies approval; absence
  is unknown, never "denied"), `secret_path_read`, `net_outbound`, and the active level per
  category at session start. No command text or file content is stored beyond the rule id and
  the relative path (same allow-list discipline as `gates-report.mjs`). `emberdoor gates report`
  gains a per-category summary.
- **Configuration surface:** `metrics.securityEvents: true|false` (default true; local only).
- **Acceptance criteria:** a hook test asserts the new event kinds; `emberdoor gates report --json`
  includes per-category counts and no path when run in its public-paste mode.
- **Proposed home:** `emberdoor-core`.
- **Depends on:** REQ-ECCX-022.
- **Priority:** **P2**.

#### REQ-ECCX-023 · Untrusted-content quarantine (extract, then act)

- **Derives from:** #29 `agent-security-hardening`, #1 the guide (separate the parsing agent from
  the acting agent).
- **User problem:** when the agent reads a PDF, a web page or an issue body, an embedded
  instruction should not be able to reach a tool that acts.
- **Requirement:** a documented and enforced pattern: a `quarantine-reader` subagent whose
  frontmatter uses `disallowed-tools` for every write, shell and outward tool, returns a
  `handoff.v2` summary of facts only, and the acting agent consumes only that artefact. The
  scanner flags agents and skills that both fetch external content and hold write/shell/outward
  tools (REQ-002, instructions row). The limit is published: this reduces, not removes, injection
  risk.
- **Configuration surface:** opt-in per workflow.
- **Acceptance criteria:** `validate-assets` confirms the reader agent's `disallowed-tools`; a
  scanner fixture with a fetch-and-write agent yields `agent-untrusted-input-with-write`.
- **Proposed home:** `emberdoor-ai` (`harden-prompt` neighbourhood) + `emberdoor-core` scanner rule.
- **Depends on:** -001.
- **Priority:** **P2**.

#### REQ-ECCX-024 · CI workflow security rules

- **Derives from:** #57 `validate-workflow-security`, ECC `SECURITY.md` supply-chain rules.
- **User problem:** an agent that writes my CI can open a path for untrusted pull-request code to
  run with write tokens.
- **Requirement:** a scanner rule set `ci` over `.github/workflows/*.yml` (YAML read with the
  kernel's stdlib parser subset, CNM where it cannot parse): privileged triggers
  (`pull_request_target`, `workflow_run`) combined with a checkout of the PR head or merge ref;
  untrusted `github.event.*` expressions interpolated into `run:`; actions not pinned by a full
  commit SHA; missing top-level `permissions:`. Since `.github/workflows/**` is already a
  protected path, the gate asks; the scanner explains what is wrong.
- **Configuration surface:** preset `ci`.
- **Acceptance criteria:** fixtures per rule fire; Emberdoor's own workflows pass (CI step).
- **Proposed home:** `emberdoor-core` rules; `emberdoor-ops` consumes.
- **Depends on:** -003.
- **Priority:** **P1**.

#### REQ-ECCX-026 · User-defined gate rules, fail closed

- **Derives from:** #35 `hookify-rules` + runtime.
- **User problem:** my team has its own forbidden commands and paths, and I want them enforced, not
  written in a markdown file the model may ignore.
- **Requirement:** `.emberdoor/gate-rules.json` (switchboard, protected): rules `{id, category,
  match: {tool, commandRegex | pathGlob}, decision: ask|deny, reason, expires?}`. Ids are
  namespaced `user:` so they never collide with built-ins. Validation as REQ-ECCX-003 packs
  (linear-time regex guard). **An invalid file fails closed**: every call in the affected
  category is asked with a reason naming the file, and `doctor` prints FAIL — the opposite of
  hookify's fail-open. User rules can only add strictness; they cannot allow what a built-in gate
  denies.
- **Configuration surface:** the file; levels decide nothing about user rules except `off`.
- **Acceptance criteria:** fixture rule denies a sample command; a malformed file causes `ask`
  on a Bash call and a `doctor` FAIL; a user rule with `decision: allow` is rejected at load.
- **Proposed home:** `emberdoor-core`.
- **Depends on:** REQ-ECCX-022.
- **Priority:** **P2**.

### 4.C Security levels as category decisions

The maintainer asked for more detailed, user-configurable levels that can be understood at a
glance. ADR-0005 ("security levels as category decisions") is reserved on branch
`docs/adr-security-levels` (commit `c419524`, an empty file). The requirements below are inputs
to that ADR; they do not decide it.

**Constraints the design must keep (from the code and facts read):**
- fact-0009: an enforcement level never disables a gate whose own flag says it is on;
- the strictest value wins across governing roots (`config()` merge in `lib/emberdoor.mjs`);
- **what no level may lower**: the credential-write deny (no per-gate override exists today), the
  switchboard ask (never overridable), fail-closed on unreadable input for blocking gates. Note:
  today `secretScan: false` or `enforcement: "off"` still disable the credential deny, so these
  are "not lowered by a level", **not** absolute floors; whether to make them absolute is open
  question 10;
- `ask` becomes deny for skill-injected commands (PreSkillShellCommand) and in headless runs
  (measured for `default` and `dontAsk` on 2.1.337; `bypassPermissions` not measured, per
  `connector-gate.mjs`);
- `scales.json` already has a dimension named `security` (engagement gate, detection linting,
  evidence) — the new key must not reuse that name.

#### REQ-ECCX-022 · One decision per category, four named levels, default = today

- **Derives from:** #42 `safety-guard`, #65 `hook-flags` profiles, #1 the guide's approval list,
  the maintainer's request.
- **User problem:** "gate / warn / off" for everything at once is too coarse: I want strict git
  and secrets but relaxed shell on my scratch machine, and I want to see what that means.
- **Requirement:** a config key `securityLevels` with six categories — `shell`, `fileWrites`,
  `network`, `connectors` (MCP), `secrets`, `git` — each set to `relaxed | standard | strict |
  locked`. `standard` reproduces **exactly** today's behaviour, so an upgrade changes nothing.
  Every built-in gate rule belongs to exactly one category (table below, kept as data in
  `data/security-levels.json` with the rule ids): `rm-recursive-force`, `db-drop`, `chmod-777`
  → shell; `curl-pipe-shell` → network; `git-push-force`, `git-reset-hard-remote`,
  `git-clean-force`, `history-rewrite` → git; `protected-path`, `read-before-write` →
  fileWrites; `secret:*` → secrets; connector-gate → connectors; `emberdoor-config-write` and the
  switchboard ask belong to no category (they guard the level system itself). `enforcement` stays the master switch
  (`off` disables gates; `warn` keeps its current meaning); levels act only when enforcement is
  `gate` or `warn`.

  | Category | relaxed | standard (today) | strict | locked |
  |---|---|---|---|---|
  | shell | destructive rules **ask** | `rm-recursive-force`, `db-drop`, `chmod-777` **deny** | + inline interpreter code (`node -e`, `python -c`, `bash -c` of a variable) ask; + commands above the length cap deny (already) | every shell command asks except a read-only allow-list |
  | fileWrites | protected paths ask only for CI workflows and switchboard; read-before-write off | protected paths ask; read-before-write ask; shell writes judged (M82) | + writes outside the project root ask | writes only inside a declared write scope (`writeScope` globs, ECC's "freeze"); everything else denied |
  | network | `curl-pipe-shell` asks | `curl-pipe-shell` **deny** | outbound-send commands ask (REQ-019) | every network command asks; allow-listed hosts excepted |
  | connectors | irreversible asks; outward no opinion | outward and irreversible ask; unknown = outward | + `read` tools of servers not in the table ask; ledger mandatory | every `mcp__` call asks except Emberdoor's local server |
  | secrets | credential writes denied (no override, as today) | same + shell-write content scan (M82) | + secret-path reads ask (REQ-018) | + secret-path reads denied |
  | git | force push and history rewrite ask | force push, hard reset to remote, forced clean, history rewrite deny | + hook bypass deny (REQ-017); push to the default branch asks | + every push, tag and release asks |

  Better than the source: ECC's profiles (`minimal/standard/strict`) are one global axis set by an
  environment variable and its `safety-guard` modes are advice; these are per-category,
  protected, enforced, and printed.
- **Configuration surface:** `securityLevels.<category>`; `emberdoor security set <category>
  <level>` writes it (switchboard ⇒ the user confirms).
- **Acceptance criteria:**
  - With no `securityLevels` key, the full existing hook test suite passes unchanged (proves
    `standard` = today).
  - A table-driven test runs one representative command per cell and asserts the decision
    (`deny`, `ask`, no opinion).
  - `validate-assets` fails if a built-in gate id is missing from `data/security-levels.json`.
- **Proposed home:** `emberdoor-core`; ADR-0005 decides; Track V follow-up or the first Phase 1
  hardening patch.
- **Depends on:** ADR-0005; REQ-ECCX-017, -018, -019 for the new cells.
- **Priority:** **P0** — requested by the maintainer and the base of every other gate requirement.

#### REQ-ECCX-025 · Presets and an at-a-glance view

- **Derives from:** #65 profiles, maintainer request ("understand at a glance").
- **User problem:** I want to pick one word and then see, on one screen, what my agent may do.
- **Requirement:** four presets setting all six categories at once — `relaxed`, `standard`,
  `strict`, `locked` — plus per-category overrides on top. `emberdoor security` (and a `doctor`
  section) prints one table: category, level, one-line meaning, what is **enforced** vs
  **partial** vs **advisory** for that cell (REQ-ECCX-029), and the floor that cannot be lowered.
  Same table on the documentation site (EN and IT), generated from `data/security-levels.json`
  so the page cannot drift from the code. Example terminal output (shape, not a promise of
  wording):

  ```
  category     level     means                                        enforcement
  shell        standard  destructive commands denied                  enforced (command text)
  fileWrites   strict    + writes outside the project asked           enforced; child processes not seen
  network      standard  download-into-shell denied                   partial (command text only)
  connectors   standard  outward and irreversible MCP calls asked     enforced
  secrets      strict    credential writes denied; key files asked    enforced; floor: writes always denied
  git          strict    + hook bypass denied, push to main asked     enforced (command text)
  ```
- **Configuration surface:** `securityLevels.preset`, `emberdoor security preset <name>`;
  `emberdoor init` offers the preset choice (REQ-028).
- **Acceptance criteria:** `emberdoor security --json` validates against a schema in the test
  suite; the site page build fails when the data file and the page differ (generated page
  check); EN and IT pages exist (`site` build).
- **Proposed home:** `emberdoor-core` + `site`.
- **Depends on:** -022, -029.
- **Priority:** **P0** — "at a glance" is the stated user need.

#### REQ-ECCX-027 · Merge, floors and compatibility rules for levels

- **Derives from:** Emberdoor config merge and fact-0009.
- **User problem:** a nested project or an old flag must never quietly weaken what I set.
- **Requirement:** per category, the **strictest** level across governing roots wins (as
  `enforcement` does). Legacy flags keep precedence in the strict direction **when they are explicitly set in a
  config file**: an explicit `secretScan: true`, `readBeforeWrite: true` or `protectedPaths` list
  holds even if its category is `relaxed` (fact-0009), and `doctor` prints a note naming the
  conflict. A flag that is absent follows the level (the defaults are on, so treating an absent
  flag as "on" would make `relaxed` impossible). This reading of fact-0009 is a proposal for
  ADR-0005 to confirm. The credential-write
  deny, switchboard ask and fail-closed input are outside the level system (no level lowers
  them; `enforcement: "off"` still does, see open question 10). Overrides keep working
  per gate id and expire as today; a level cannot be lowered "temporarily" except through
  overrides, so expiry stays the only path to a temporary weakening. Unknown level strings resolve
  to `locked` (the strictest), as an unknown scale resolves to the strictest scale today.
- **Configuration surface:** none new.
- **Acceptance criteria:** tests: outer `strict` + nested `relaxed` ⇒ `strict`; `relaxed` +
  `secretScan: true` ⇒ credential writes still denied and a `doctor` note; typo `"strcit"` ⇒
  `locked` and a `doctor` FAIL naming the key.
- **Proposed home:** `emberdoor-core` `lib/emberdoor.mjs` config merge.
- **Depends on:** -022.
- **Priority:** **P0** — without these rules the levels would weaken existing guarantees.

#### REQ-ECCX-028 · Disclosure at install and an audit trail of level changes

- **Derives from:** #64 `hook-consent` (capability disclosure before hooks materialise).
- **User problem:** I want to know what Emberdoor will block before it blocks it, and later know who
  changed my levels and when.
- **Requirement:** `emberdoor init` prints the levels table (REQ-025) and the floors, asks for a
  preset (default `standard`), and records the choice. Every change to `securityLevels` made
  through `emberdoor security set` writes a metrics event (category, from, to, no user identity
  claimed), and `doctor` shows the last change date per category.
- **Configuration surface:** `emberdoor init --preset <name>` for non-interactive installs.
- **Acceptance criteria:** `emberdoor init` in a fixture prints six category rows; a change via the
  CLI appends one event (test).
- **Proposed home:** `emberdoor-core`.
- **Depends on:** -022, -025.
- **Priority:** **P1**.

#### REQ-ECCX-029 · Every cell labelled enforced, partial or advisory — with its limit

- **Derives from:** the guide's "the safety boundary is the policy between the model and the
  action", Emberdoor's honesty conventions, M89.
- **User problem:** I must not believe a protection is stronger than it is.
- **Requirement:** each cell of the matrix in `data/security-levels.json` carries
  `enforcement: enforced | partial | advisory` and a `limit` link (test, file or issue). Rules:
  command-text gates are at most `enforced (command text)`; anything a child process can do
  around them is listed; `ask` cells state that skill-injected and headless calls turn the ask
  into a denial; network cells are `partial` (REQ-019 limit). The scanner reports a mismatch
  between a user's settings and the level they chose (for example `bypassPermissions` mode while
  `shell: locked` — the gates still run as hooks, but the user should know the harness no longer
  prompts for its own rules).
- **Configuration surface:** none (truth, not a setting).
- **Acceptance criteria:** `validate-assets` fails when a cell lacks `enforcement` or `limit`; the
  generated site page shows both.
- **Proposed home:** `emberdoor-core` data + `site`.
- **Depends on:** -022, M89.
- **Priority:** **P1**.

#### REQ-ECCX-030 · Additions to the published limits (M89)

- **Derives from:** §6 of this document.
- **User problem:** I need the limits of these new controls before I rely on them.
- **Requirement:** extend the M89 limits page with: (a) network rules read command text and are
  not an egress firewall; (b) secret-path reads by child processes are not seen; (c) the scanner
  reads configuration, it does not execute hooks or MCP servers, so behaviour hidden in a script's
  runtime is out of reach; (d) permission-bit checks are not available on Windows (CNM);
  (e) the third-party hook trust file detects change, not malice at first install (trust on
  first use).
- **Configuration surface:** none.
- **Acceptance criteria:** the M89 link-count test counts each new limit with a link.
- **Proposed home:** M89 extension.
- **Depends on:** M89.
- **Priority:** **P1**.

Note on numbering: REQ-ECCX-022 and -023 are placed in the sections where they belong
(levels and gates); the ids are stable, the order on the page is by domain.

### 4.D From the external review of 2026-12-08 (verified against the code before adoption)

The maintainer supplied a review by another LLM
(`scratchpad/parity/EXTERNAL-REVIEW-chatgpt-2026-12-08.md`). Two of its points fall inside this
document's area. Both were checked against the worktree first:

- **Point 3, "the integrity manifest is not a root of trust": confirmed.** The header comment of
  `plugins/emberdoor-core/lib/integrity.mjs` says so itself: `match` does not catch someone who can
  write the plugin directory and regenerates or hand-edits the manifest, or edits the checker,
  because the manifest lives in the tree it vouches for. The only outside anchor today is
  `validate-assets` comparing against the manifest committed at HEAD, which works in the Emberdoor
  repository and not on an installed plugin.
- **Point 6, "a protection must never be silently inactive on an unsupported Claude Code
  version": confirmed.** `README.md` (Requirements) says gating of skill-injected commands
  (`PreSkillShellCommand`) needs 2.1.332 or later and that older versions run them ungated; only
  2.1.247, 2.1.250, 2.1.330 and 2.1.332 were ever checked. A grep of `plugins/emberdoor-core/lib`,
  `bin`, `hooks` and `scripts` for a version check (`claude --version`, a minimum-version key,
  version environment variables) found **none**: nothing at run time tells the user that a gate
  is inactive.

#### REQ-ECCX-031 · Release provenance for Emberdoor's own hooks: an anchor outside the plugin directory

- **Derives from:** external review point 3; `lib/integrity.mjs` stated limit; REQ-ECCX-013 (the
  same problem for third-party hooks).
- **User problem:** `doctor` says `match`, but anyone who could change the hooks could also change
  the manifest, so `match` does not tell me I am running what was released.
- **Requirement:** every release publishes the hook-integrity manifest's digest **outside the
  plugin directory**, in two independent places: (1) the release notes / a release asset of the
  tagged GitHub release, and (2) a signed or attested artefact — a build provenance attestation
  produced in CI for the release archive, or a detached signature made with a key that never sits
  in the repository. `emberdoor doctor --verify-release` (opt-in, network) fetches the published
  digest for the installed version and compares it with the local manifest **and** recomputes the
  local files; offline, `doctor` keeps today's `match/drift/CNM` and adds a line "release
  provenance: not verified (offline)" — never "verified". The publish-release runbook gains the
  step, and a release without the published digest fails the release checklist. Which signing
  mechanism (attestation service, signing tool, key custody) is chosen is an ADR decision; this
  requirement fixes the property, not the tool, and no tool version is asserted here.
- **Configuration surface:** `--verify-release`; a pinned public key or attestation identity in
  the plugin's data folder (itself covered by the published digest).
- **Acceptance criteria:**
  - Given an installed fixture plugin whose hook file and manifest were both edited consistently,
    when `emberdoor doctor --verify-release` runs against a fixture "published" digest, then it
    prints `release provenance: mismatch` and exits 1 (today's `doctor` would print `match`).
  - Offline, the same command prints a CNM line and exits 2 when nothing else failed.
  - The publish-release runbook's checklist contains the digest-publication step (grep).
- **Proposed home:** `emberdoor-core` (`lib/integrity.mjs`, `doctor`), the publish-release runbook,
  CI release workflow; Track V or the M91 launch preparation (a launch is when provenance starts
  to matter to strangers).
- **Depends on:** M07 (manifest), REQ-ECCX-013.
- **Priority:** **P1** — the honest fix for a limit Emberdoor already documents.

#### REQ-ECCX-032 · Compatibility preflight: no gate silently inactive

- **Derives from:** external review point 6; README Requirements; the headless/skill-event
  behaviour notes in `connector-gate.mjs` and `guard-bash.mjs`.
- **User problem:** if my Claude Code version does not fire an event an Emberdoor gate relies on, I
  believe I am protected when I am not.
- **Requirement:** a data file `data/runtime-support.json` lists, per gate and per hook event,
  the Claude Code versions on which it was **verified** (with date and evidence link) and any
  version known to lack the event. At `SessionStart`, Emberdoor reads the running version from the
  most reliable source available (hook payload field or environment variable if the harness
  provides one, else `claude --version` with a short timeout — the exact source must be verified
  against the documentation before implementation and is **not asserted here**) and compares it:
  - version **below** a version known to lack an event a gate needs ⇒ the session-start context
    states, in one line the user sees, which gates are inactive, and `doctor` prints FAIL;
  - version **not in the verified list** (newer or untested) ⇒ `doctor` prints a CNM line
    "gates not verified on <version>", and the session line says "unverified", never "protected";
  - version **unreadable** ⇒ CNM, same wording.
  The security-level view (REQ-ECCX-025) shows an "inactive on this runtime" marker on every
  affected cell. Whether an unsupported version should **block** (deny every gated tool call
  until the user acknowledges) is an option, `runtime.unsupported: warn | block`, default `block`
  when **any** category is at `strict` or `locked`, otherwise `warn` (the user who asked for
  strict protection somewhere gets no silent gap).
- **Configuration surface:** `runtime.unsupported`; acknowledgement recorded with an expiry, like
  an override.
- **Acceptance criteria:**
  - Given a fixture version string below the version that introduced `PreSkillShellCommand`,
    when `emberdoor doctor` runs, then it prints a FAIL naming `guard-bash (skill-injected
    commands)` and exits 1.
  - Given an unknown newer version, `doctor` prints a CNM line and exits 2 when nothing else
    failed.
  - With `runtime.unsupported: block` and an unsupported fixture version, a Bash call is denied
    with a reason naming the version and the acknowledgement path (hook test).
- **Proposed home:** `emberdoor-core`; Track V (it guards the D22 claim) or M85 ("first gate in
  five minutes" must not show a gate that is not armed).
- **Depends on:** M85 context; REQ-ECCX-025.
- **Priority:** **P0** — a governance layer that can be silently off fails its one job.

## 5 Puzzle fit

How these requirements lock into Emberdoor's existing kernel and into each other.

**One rule source, two enforcement moments.** The scanner (REQ-001…016) judges configuration at
rest; the gates (guard-bash, guard-write, connector-gate, the new read gate) judge actions in
flight. They share code, not just intent: `lib/secrets.mjs` already serves the write gate and the
correction capture and becomes the scanner's secret detector (REQ-002) and the leak sweep's
(REQ-011); M82's `lib/shell-writes.mjs` target extraction serves the shell-write rule, the git
bypass rule (REQ-017), the secret-path read rule (REQ-018) and the network rule (REQ-019).

**One category vocabulary.** The six level categories (REQ-022) are also the scanner's rule
`category` values (REQ-003) and the event-log grouping (REQ-021). A user reads "secrets: strict"
in `emberdoor security`, sees the scanner's secrets findings under the same heading, and sees the
same heading in `emberdoor gates report`.

**Contracts.** Findings are `finding.v1` now and `finding.v2` when M63 decides (REQ-006); each
scan run is a `check-result.v1`; a pack.v2 control's `checks[]` can reach it through a thin
`scripts/agent-surface-scan.mjs` wrapper (the runner's `script` kind runs plugin scripts, not
`bin/emberdoor.mjs`), which is proposed and untried; the roll-up is `review.v1`. No new contract is created unless a
second consumer needs the report wrapper (open question 3).

**Exit codes and CNM.** The scanner, `doctor --verify-release` (REQ-031) and the preflight
(REQ-032) all follow fact-0012 with `doctor`'s precedence (violation > CNM > clean). The
preflight turns the README's "older versions run them ungated" into a `doctor` line, which is
the same move M07 made for MCP health.

**Switchboard.** Every new decision file — `scan.json`, `scan-suppressions.json`,
`scan-baseline.json`, `gate-rules.json`, the `securityLevels` key — is a switchboard file:
protected against Write/Edit (always asked, never overridable) and, after M82, against shell
writes. This is the structural difference from ECC, whose switches are environment variables.

**Overrides and expiry.** Suppressions (REQ-008), rule disabling (REQ-003), user gate rules
(REQ-026) and runtime acknowledgements (REQ-032) all reuse the `overrides.json` shape
(`reason`, `expires`) and the `doctor` "expired entry" line.

**Memory.** Instruction-surface rules (REQ-014) scan memory facts through the kernel, which closes
the memory-poisoning vector the ECC guide names without reading `.emberdoor/memory/facts/` by hand.

**Runbooks.** `publish-release` gains the provenance step (REQ-031) and a scan of the repository
(REQ-011, REQ-015's self-scan); an `agent-surface-triage` runbook should describe the
reclassify → narrow → suppress order (REQ-015).

**Orchestration.** `audit-agent-surface` becomes the interpreter of `emberdoor scan --json`;
`supply-chain-guardian` receives `supply-chain` findings (REQ-010); `secret-hygiene` receives leak
findings (REQ-011); `appsec-reviewer` reviews new gate rules adversarially (as for M82). The
quarantine reader (REQ-023) uses `handoff.v2`.

**Order of delivery (proposed).** M82 (in progress) → REQ-032 preflight and REQ-022/025/027 levels
(they change what users believe about protection) → REQ-001…008 scanner core → REQ-017/018/019
gates for the new strict cells → REQ-009/016 SARIF and CI → the P2 items. REQ-031 before M91.

**Interlocks between requirements.**

| Requirement | Needs | Enables |
|---|---|---|
| 022 levels | ADR-0005, 027 | 017, 018, 019, 021, 025, 026, 028, 029, 032 cells |
| 001 scanner | 002–007 | 008–016, 023, 024 |
| 006 contracts | M63 | 008, 009, 016 |
| 008 baseline/suppressions | 006, M82 | adoption on real machines; 016 PR mode |
| 013 hook trust | 001 | 031 shares the "anchor outside the directory" idea |
| 032 preflight | runtime-support data | truthful 025 view |

## 6 Weaknesses register ("no weak points" — each with a requirement or a published limit)

### 6.1 Weaknesses of the source (ECC + AgentShield)

| # | Weakness | Evidence | Emberdoor answer |
|---|---|---|---|
| W1 | The scanner is fetched unpinned at scan time (`npx ecc-agentshield`) — the very pattern its MCP rules flag | `skills/security-scan`, `commands/security-scan` | REQ-001 (in-kernel, no download) |
| W2 | Exit code 2 means "critical found"; load failures and violations share exit 4; a scan whose worst finding is `high` exits 0 | `src/index.ts` exit sites | REQ-007 |
| W3 | Runtime monitor policy loader returns allow-all on an invalid file (fail open) | `src/runtime/policy.ts` | REQ-026 fail-closed rule files; existing fail-closed gates |
| W4 | `hookify` rules fail open on invalid configuration | `scripts/hooks/hookify-runtime.js` header | REQ-026 |
| W5 | Hooks are switched off by environment variables outside any protected file | `scripts/lib/hook-flags.js` | REQ-022/027 (switchboard-protected levels) |
| W6 | The strongest-sounding controls (`safety-guard`, the guide's approval list) are advisory text | `skills/safety-guard` description | REQ-022 (enforced cells) |
| W7 | Harness-audit scores security by the existence of files | `scripts/harness-audit.js` checks `security-*` | DECLINE #6; REQ-015 measured rates |
| W8 | Score and grade can mislead; template weighting reduces visible risk | README scoring section | REQ-005 (no grade), REQ-004 (separate, not discounted) |
| W9 | No per-finding suppression with owner and expiry | grep of rules/index/types/discovery | REQ-008 |
| W10 | No hook-script writability check found | grep of rule modules | REQ-013 |
| W11 | LLM mode can send configuration to a third-party router | README `--provider` section | Emberdoor scanner never calls an LLM (REQ-001) |
| W12 | README contradicts itself on rule counts (268 / 102 / per-module figures) | README | REQ-003 (`--list-rules` is the count) |
| W13 | GitHub Action referenced by a moving tag | ECC skill and command | REQ-016 (SHA-pinned template) |
| W14 | `config-health` never blocks, by contract | `scripts/config-health.py` docstring | `doctor` exit semantics kept; REQ-016 doctor line |

### 6.2 Weaknesses of Emberdoor in this area

| # | Weakness | Evidence | Requirement or published limit |
|---|---|---|---|
| F1 | The agent-surface audit has no code: findings depend on the model reading files | `skills/audit-agent-surface/SKILL.md` | REQ-001 |
| F2 | `finding.v1` cannot carry rule id, fingerprint, layer or suppression state | schema, `additionalProperties: false` | REQ-006 via M63 |
| F3 | No SARIF, no baseline, no suppression file | grep of `plugins/emberdoor-core` | REQ-008, -009 |
| F4 | Integrity `match` is not provenance | `lib/integrity.mjs` header | REQ-031; published limit until shipped |
| F5 | No runtime check of the Claude Code version; skill-injected commands ungated before 2.1.332, silently | README Requirements; grep | REQ-032 |
| F6 | Shell writes bypass protected paths and secret scan until M82 ships; child-process writes forever | M82 text; `gates.md` residual on the M82 branch | M82; limit published (M89 item 2) |
| F7 | No gate on reading secret-bearing paths | `hooks/` list | REQ-018; limit: child processes |
| F8 | No egress control beyond download-into-shell | `guard-bash` RULES | REQ-019; **published limit: not an egress firewall** (REQ-030) |
| F9 | No git hook-bypass gate | `guard-bash` RULES | REQ-017 |
| F10 | One global `enforcement` switch; no per-category decision; ADR-0005 empty | `lib/emberdoor.mjs`, commit `c419524` | REQ-022, -025, -027 |
| F11 | Command-text gates can be evaded by aliases, variables, encodings | M89 limit 1 | published limit (exists in M89); REQ-015-style corpora per rule |
| F12 | No hidden-Unicode check on Emberdoor's own assets | `scripts/validate-assets.mjs` grep | REQ-014 |
| F13 | Third-party hooks have no trust anchor at all | `doctor` covers `emberdoor-*` plugins only | REQ-013 |
| F14 | No unattended-run stop path | no supervisor asset | REQ-020; limit until shipped |
| F15 | `ask` silently means deny for skill-injected and headless calls | `guard-bash.mjs`, `connector-gate.mjs` comments | stated in REQ-029 cells; already in gate reasons |
| F16 | Roadmap text and docs disagree on fail-open vs fail-closed | M89 limit 5 vs `project/security.md` line 62 | open question 4 |
| F17 | Permission-bit checks impossible on Windows | platform | CNM by design (REQ-007, -013), published (REQ-030) |
| F18 | Scanner reads configuration, never runs hooks or servers, so runtime-only behaviour is invisible | design choice (no execution) | published limit (REQ-030 c) |

## 7 Open questions for the maintainer

1. **Name and home of the scanner command.** `emberdoor scan` (proposed) or a subcommand of
   `doctor` (`doctor --security`)? The proposal keeps `doctor` short and adds one summary line.
2. **Level names.** `relaxed / standard / strict / locked` (proposed) — or reuse
   `solo / sme / enterprise` vocabulary? The proposal keeps them separate because scales and
   security levels are orthogonal and `scales.json` already owns a `security` dimension.
3. **`finding.v2` now or a report wrapper first?** M63 targets `0.7.1`; the scanner could ship
   before with the wrapper of REQ-006. Should M63 be pulled forward for `finding` only?
4. **Fail-open wording.** M89 limit 5 says hooks fail open on unreadable input "by design", while
   `site/.../project/security.md` line 62 says the blocking gates fail closed since 2026-12-05.
   Which one does the limits page publish? (This analysis assumes the code: fail closed.)
5. **Unsupported runtime default.** REQ-032 proposes `warn` for relaxed/standard and `block` for
   strict/locked. Is blocking acceptable for a user who chose strict, given it can stop a session
   on a harness upgrade?
6. **Network category ambition.** Accept "command text only, not a firewall" as a permanent
   published limit, or plan a container/VM profile (Emberdoor documenting, not shipping, an
   isolation recipe)?
7. **Release signing mechanism** for REQ-031: build-provenance attestation in CI, a detached
   signature with an offline key, or both? Key custody for a one-maintainer project is the
   deciding constraint.
8. **Scanning third-party plugin content by default.** Scanning every enabled plugin's agents and
   skills is the safe default but will produce findings against other vendors' assets. Report
   them under `plugin-installed` (proposed) or require `--include-plugins`?
9. **Routing of the 32 DECLINE-here language/domain items** to the ECC rules and skills parity
   documents — confirm that those documents own them, so nothing falls between the two.
10. **Absolute floors?** Today `secretScan: false` and `enforcement: "off"` disable the
    credential-write deny. Should the security-level design make "credential writes denied" and
    "switchboard always asked" absolute (on whenever Emberdoor is initialised), or keep the master
    switch able to turn everything off?
