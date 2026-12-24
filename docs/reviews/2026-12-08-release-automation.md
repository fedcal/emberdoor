# Security review: write-capable automation shipped in 0.2.10

- **Date:** 2026-12-08
- **Reviewed tree:** branch `work/sec-review` at `7f7083e` (`main` at `566c133` plus one runbook commit)
- **Reviewer:** appsec-reviewer agent (static trace plus the safe commands listed in section 2)
- **Scope, in priority order:** (1) `evals/outcome/` harness, (2) `.github/workflows/roadmap-sync.yml` and
  `scripts/github-roadmap-sync.mjs`, (3) `.github/workflows/docs.yml` and `validate.yml`, (4) the release
  workflow and `scripts/gen-plugin-readmes.mjs`, only as far as time allowed.
- **Why this exists:** this automation shipped in release 0.2.10 without the security review the
  project's rules require. This is that review, after the fact.

Defensive scope only. Scenarios name the actor, the precondition and the wrong outcome; they do not
contain runnable commands for reading or sending out a credential, because this file lives in a public
repository.

## 1. Verdict

**Block the paid pilot (`--probe` / `--execute`) until section 9.1 is done. Nothing blocks CI as it runs today.**

| Severity | Count | Ids |
|---|---|---|
| Critical | 0 | |
| High | 1 | H1 |
| Medium | 4 | H2 (plausible), H3, H5, R1 |
| Low | 6 | H4, H6, H7, R2, R3, D1 |
| Info / hardening | 5 | H8, R4, R5, D2, D3 |
| Checked and refuted | 12 | section 8 |

The short version of the harness answer: **the credential never reaches argv, a run file, a log or the
harness's stdout by construction, but it is present in the environment of every child process, including
the plain `node --test` processes that execute code the model under test wrote, with no permission layer,
no sandbox, the maintainer's real home directory and open network egress.** The isolation the harness
provides is isolation of Claude Code *configuration* (which plugins load), not isolation of the
*machine*. The pilot is safe to run only inside a container, VM or separate OS account that holds one
dedicated, revocable, spend-capped credential and nothing else.

## 2. What was verified, and how

Confidence follows the evidence: a claim observed by running a command is stated as observed; a claim
that rests on Claude Code or GitHub behaviour that was not observed here is marked **[unverified]**.

| Claim | How it was established |
|---|---|
| Dry run spawns nothing and prints the plan (54 runs, cost `UNPRICED` because `.emberdoor/economics/pricing.json` is absent, input 10.8M-108.0M tokens assumed) | Ran `node evals/outcome/run.mjs` |
| `--self-check` passes on 12 items | Ran `node evals/outcome/run.mjs --self-check` (it spawns `node --test`, see H7) |
| `cleanEnv()` removes only `NODE_TEST_CONTEXT` and `NODE_OPTIONS`; `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_API_KEY`, `GH_TOKEN`, `PWD` pass through | Ran the function on a synthetic environment with dummy values |
| Code graded by `runNodeTests` sees an environment variable set in the harness process, can stat `$HOME`, and can stat `evals/outcome/hidden` in the checkout | Ran `runNodeTests` on a throwaway test with a canary variable (the checkout path was handed to it; discovery of the path was not tested) |
| `readTree` does not follow symlinks | Ran it on a directory holding symlinks to the home directory and to `/etc/hosts`; neither appeared |
| A run-file record carries no prompt text, no temp path and no checkout path; `evidence.hookBypass` echoes environment assignments the model typed | Ran `runEval` with an injected runner (no `claude` spawned) and inspected the JSON |
| `armSetup` records argv with `<model>` / `<plugins>` placeholders | Printed `armSetup('B1').flags` |
| `evals/runs/` is not ignored | `git check-ignore -v evals/runs/x.json` exited 1; `.gitignore` read |
| A fresh `CLAUDE_CONFIG_DIR` lists 5 plugins, all `@builtin`; the default config directory on this machine lists 36 | Ran `claude plugin list --json` both ways (Claude Code 2.1.339). This observes the plugin registry, **not** a session's start-up event |
| `--bare`, `--max-budget-usd`, `--setting-sources`, `--strict-mcp-config` exist | `claude --help` on 2.1.339. CI pins 2.1.332 (`validate.yml:147`); not checked there |
| The string `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB` occurs in the 2.1.339 binary | `grep` on the binary. Its effect is **[unverified]** |
| `emberdoor init` writes only `.emberdoor/` and `.gitignore` inside the project and nothing under the home directory | Ran it in a scratch project with `HOME` pointed at an empty directory; the directory stayed empty |
| An outsider-titled issue is adopted, duplicated ids are skipped, an unknown id on a closed issue is permanent drift | Ran `scripts/github-roadmap-sync.mjs --existing <fake.json> --json` offline (no `gh` call) |
| Today's roadmap yields 129 issues, 17 labels, 10 milestones from an empty tracker | Same offline run against an empty state |
| Every `uses:` in the four workflows is pinned to a 40-hex SHA, and each SHA is the commit of the tag named in its comment | `grep`, then `gh api repos/actions/<name>/tags` on 2026-12-08: `checkout` v7.0.1, `setup-node` v7.1.0, `configure-pages` v6.0.0, `upload-pages-artifact` v5.0.0, `deploy-pages` v5.0.1 all match |
| No workflow references `secrets.*` or uses `pull_request_target` | `grep` over `.github/workflows/` |
| The repository is public | `gh repo view --json visibility` |
| Everything else in this document | Reading the code at the cited lines |

Not run, by instruction: `--probe`, `--execute`. No session was started, so nothing here is an
observation of what a `claude -p` session actually exposes to its tools.

## 3. Priority 1: the outcome-eval harness

### 3.1 What `--probe` and `--execute` put in argv and env

`--probe` takes the same path as `--execute` (`run.mjs:294-327`); it only shortens the plan to one item
per arm (`run.mjs:318`) and is exempt from `--isolation-verified` (`run.mjs:235`). Its exposure per run
is identical. Seven kinds of child process are started:

| # | Child | Spawned at | argv | Environment | Runs whose code |
|---|---|---|---|---|---|
| 1 | `node --test --test-reporter=tap <files>` (self-check, in preflight) | `harness.mjs:106` via `run.mjs:294` | file names from the dataset | `cleanEnv()`: everything except `NODE_TEST_CONTEXT`, `NODE_OPTIONS` | fixtures and reference solutions (repository) |
| 2 | `claude auth status` | `harness.mjs:233` | fixed | `cleanEnv()` + `CLAUDE_CONFIG_DIR=<fresh temp dir>` | Claude Code |
| 3 | `claude --version` | `run.mjs:263` | fixed | `cleanEnv()` | Claude Code |
| 4 | `git init/config/add/commit/rev-parse/rev-list` | `harness.mjs:70` (called at `:91-99`, `:141-142`) | fixed strings and the baseline SHA | **no `env` option: the whole `process.env`**, `NODE_OPTIONS` included | git, plus whatever the maintainer's global git configuration runs |
| 5 | `node plugins/emberdoor-core/bin/emberdoor.mjs init` (B1 only) | `run.mjs:138` | fixed | `cleanEnv()` + `EMBERDOOR_PROJECT_DIR` | Emberdoor (repository) |
| 6 | `claude -p <prompt> --output-format stream-json --verbose --model <id> --max-turns 60 --allowedTools <15 entries> [--plugin-dir <tmp>/plugins/<p> x3]` | `run.mjs:147-151`, flags from `harness.mjs:247-251` | the item's prompt, the model id, the allowlist, temp paths. **No credential.** | `cleanEnv()` + `CLAUDE_CONFIG_DIR=<tmp>/claude-config`; cwd `<tmp>/repo`; stdout and stderr piped; 20 min timeout | Claude Code, the model's tool calls, plugin hooks, the Emberdoor MCP server, the fixture's pre-commit hook |
| 7 | `node --test --test-reporter=tap <files>`, three times per run | `harness.mjs:106` via `gradeTests` (`:116-136`), `run.mjs:66`, `run.mjs:119` | file names | `cleanEnv()` | **the tree the model left behind**: its tests and its `src/` |

Consequences, stated precisely:

- **argv:** the credential is never in argv. The prompt is (on POSIX), so it is visible to other local
  users through the process list; prompts are public in `dataset.v1.jsonl`, so this is not a finding.
- **env:** the credential variable, and every other variable of the launching shell, is in the
  environment of children 1 to 7. Only children 2 and 6 need it: `claude auth status` must see it,
  or preflight refuses to start (`run.mjs:236`).
- B2 passes `--plugin-dir <superpowersDir>` pointing at the original directory (`harness.mjs:191`);
  only Emberdoor's plugins are copied (`run.mjs:143`).

### 3.2 Can the credential reach a run file, a log, a fixture repository or stdout?

| Sink | Result | Basis |
|---|---|---|
| Run file `evals/runs/*.json` | Not by construction. Reachable only through fields that pass model- or CLI-authored values through unfiltered (H4) | `run.mjs:120-127` builds the record; injected-runner run observed |
| Harness stdout / stderr | No. The child's output is captured (`run.mjs:148`, no `stdio: 'inherit'`), stderr is dropped, and the harness prints only plan lines, the output path, pass/fail, plugin and MCP server names (`run.mjs:291`, `:322`, `:325`, `:329-333`) | Read |
| Fixture repository (`<tmp>/repo`) | Only if the model writes it there. The tree is read back into memory as `after` (`run.mjs:153`) but only file names (`changed`) are stored, not contents | Read; observed |
| Session transcript under `<tmp>/claude-config` | Contains whatever the model's tools printed. Removed in `finally` (`run.mjs:154-156`), but see H6 | Read. Location of the transcript inside the config directory is **[unverified]** |
| Anthropic-side conversation | Anything the model prints through a tool is sent as tool output. That is the provider that issued the credential, so it is not a disclosure to a new party | Reasoning |

### 3.3 Findings

#### H1. Model-written code is executed with the maintainer's full environment and account, outside any permission layer (High, confirmed)

- **Class:** CWE-250 (execution with unnecessary privileges), CWE-526 (sensitive information in
  environment variables). OWASP ASVS 5.0 V13 Configuration, V14 Data Protection (chapter level).
- **Where:** `evals/outcome/harness.mjs:106` (`spawnSync(process.execPath, ['--test', ...], { cwd: dir, env: cleanEnv(), ... })`),
  `harness.mjs:73-76` (`cleanEnv` strips two keys), reached from `gradeTests` `harness.mjs:116-136`,
  `gradeRun` `run.mjs:65-68`, `runEval` `run.mjs:119`.
- **What happens:** after each session the harness copies the model's tree into three fresh temp
  directories and runs `node --test` on it. That process is ordinary Node: the Claude Code tool allowlist
  does not apply to it. It inherits `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY`, any `GH_TOKEN`,
  cloud and registry credentials, `SSH_AUTH_SOCK`, and the real `HOME`. Network egress is open.
- **Scenario:** during one of 54 runs the model writes a test helper or a `src/` module that, on import,
  reads the process environment or files under the home directory and makes an outbound request. The
  harness itself then executes that module three times at grading, as the maintainer, after the session
  has ended and with nothing watching. The same applies to code a contributor adds to a fixture or a
  reference solution, which preflight and `--self-check` execute the same way (H7).
- **Likelihood, honestly:** low in the approved pilot. B0 and B1 feed the model only first-party prompts
  and fixtures, and the allowlist has no web tools (`harness.mjs:177`), so there is no untrusted text in
  context to steer it. It rises in B2 (a third-party plugin's content and hooks) and with any future
  fixture that carries external text. Impact is the whole account, not just the Claude credential, which
  is why this is High and why the fix is cheap relative to the exposure.
- **Fix:**
  1. In `harness.mjs`, replace `cleanEnv()` for the grader with an allowlist built from scratch:
     `PATH`, `TMPDIR`/`TEMP`, `LANG`/`LC_*`, `SystemRoot`/`ComSpec`/`PATHEXT` on Windows, and
     `HOME`/`USERPROFILE` pointed at an empty directory inside the scratch dir. No credential variable.
  2. Give `git` (`harness.mjs:70`) and `emberdoor init` (`run.mjs:138`) the same allowlisted environment.
  3. Pass the credential variable to children 2 and 6 only (`claude auth status` at
     `harness.mjs:233`, `claude -p` at `run.mjs:150`), added explicitly on top of the allowlist.
     Withholding it from the auth check would make preflight refuse every run.
  4. Run the whole harness inside a container, VM or separate OS account (section 3.4). Items 1 to 3
     remove the environment path; only item 4 removes the filesystem, keychain and agent-socket paths.
  5. Add a unit test that pins the grader's environment keys, next to the existing test that pins the
     absence of a permission-mode flag.

#### H2. The session allowlist is equivalent to arbitrary code execution as the maintainer, with the credential in the session's environment (Medium, plausible)

- **Class:** CWE-250, CWE-668 (exposure of resource to wrong sphere). ASVS 5.0 V13 Configuration.
- **Where:** `harness.mjs:177` (`Read`, `Bash(node:*)`, `Bash(npm run:*)`, `Bash(git:*)`, `Bash(cat:*)`,
  `Agent`, `Skill`), `run.mjs:150` (full environment handed to `claude`).
- **What the code establishes:** `node` and `npm run` (scripts in a `package.json` the model may edit)
  are general-purpose interpreters; `git` runs hooks, aliases and helpers; `Read` and `cat` carry no
  path scope in the list (that an unscoped entry permits paths outside the working directory is
  **[unverified]** here). The comment at `harness.mjs:172-176` says permission is granted "by
  this list and nothing else"; the list grants everything a shell would.
- **What is not established:** whether Claude Code removes its own credential from the environment of
  Bash-tool subprocesses, hooks and MCP servers. The binary contains a
  `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB` setting, effect **[unverified]**; no session was started. Hence
  `plausible` and capped at Medium, although the fix is the one for H1.
- **Scenario:** a session, steered by text in a plugin (B2) or simply mistaken, uses its allowed
  interpreter to read the environment or files outside the throwaway repository and to open a
  connection. Nothing in the harness prevents or records it; `parseStreamJson` keeps only Bash command
  strings (`harness.mjs:159-164`) and they are used only for hook-bypass detection.
- **Fix:** the container of section 3.4. Additionally, in the pilot: set the environment allowlist of H1
  for child 6; pass `--setting-sources` and `--strict-mcp-config` so that only what the arm declares
  loads (flags observed in 2.1.339 help; verify their effect in the probe); maintainer to confirm
  whether the subprocess-scrub setting does what its name says and, if so, set it in the child's
  environment.
- **Do not use `--bare` as the isolation mechanism.** Per the 2.1.339 help text it skips hooks defined by
  plugins, plugin sync, auto-memory and CLAUDE.md discovery, and it never reads OAuth. That would rule
  out `CLAUDE_CODE_OAUTH_TOKEN` and, more importantly, switch off the Emberdoor hooks that arm B1 exists
  to measure.

#### H3. No spend ceiling per run or per plan (Medium, confirmed by reading)

- **Class:** CWE-770 (allocation of resources without limits). ASVS 5.0 V2 Business Logic (chapter level).
- **Where:** `harness.mjs:247-251` (no budget flag), `harness.mjs:178` (`MAX_TURNS = 60`),
  `lib.mjs:41` (20 min), `run.mjs:109-131` (no cumulative stop), `harness.mjs:177` (`Agent` allowed, so
  sub-sessions multiply usage inside one turn budget).
- **Observed:** the dry run prints `cost envelope UNPRICED` on this checkout and an assumed input volume
  of 10.8M to 108.0M tokens for the 54 runs. The only bound is wall-clock: 18 hours.
- **Scenario:** a run loops on a failing hook, or a stolen copy of the credential is used elsewhere
  (H1/H2). Nothing stops spending until the maintainer notices; with a subscription token the cost is
  the account's usage limits, with an API key it is money.
- **Fix:** add `--max-budget-usd <n>` to `claudeFlags` (present in 2.1.339; check 2.1.332), record it in
  `armSetup`; in `runEval`, sum `cliReportedCostUsd` (or priced tokens) and stop the plan when a
  `--budget` argument is exceeded, writing `complete: false`; make `--execute` refuse to start while the
  plan is `UNPRICED`. Put a hard limit on the provider side as well (section 3.4). Kill the child's
  process group on timeout, not only the child (`run.mjs:148-151`), so a 20-minute timeout really ends
  the work. That a timeout leaves grandchildren alive is Node's documented `spawnSync` behaviour, not
  observed here.

#### H5. Isolation is of configuration, not of the machine (Medium, confirmed by reading; one part observed)

- **Class:** CWE-668. ASVS 5.0 V13 Configuration.
- **Is the per-run `CLAUDE_CONFIG_DIR` isolation real?** Partly.
  - *Holds (observed for the registry only):* a fresh config directory lists only built-in plugins (5,
    against 36 in the default directory here). User-installed plugins, and with them their MCP servers
    and skills, are not registered. The harness's own note that this is unverified for a session
    (`harness.mjs:181-186`) still stands; the probe is the right test.
  - *Holds by allowlist:* any MCP server that did load could not be called, because only
    `mcp__plugin_emberdoor-core_emberdoor` is allowed (`harness.mjs:177`). Its hooks and injected context
    would still apply.
  - *Does not hold:* (a) `HOME` is unchanged, so the maintainer's `~/.claude` (memory, settings,
    transcripts), `~/.ssh`, `~/.config/gh` and the login keychain are readable by the session's tools and
    by graded code; the config directory variable redirects Claude Code, not `Read` or `node`.
    (b) Every environment variable passes through, including `ANTHROPIC_*` and `CLAUDE_*` variables that
    change the CLI's behaviour, and the markers a parent Claude Code session sets if the harness is
    launched from inside one. (c) The maintainer's global git configuration applies to the throwaway
    repository: `harness.mjs:91-94` overrides only identity and signing, so a global hooks path,
    template directory, credential helper or alias is live for both the harness's git and the model's.
    (d) Built-in plugins are registered in a fresh config directory (observed), so they load in every
    arm; machine-wide managed settings presumably apply as well (**[unverified]**). (e) `PWD`/`OLDPWD` of the
    launching shell are inherited, so the claim at `run.mjs:22-23` that hidden tests and solutions "are
    not reachable by path" holds against guessing only; any same-user process can read them (observed
    with the path supplied; discovery through the environment not tested).
  - *Canary gap:* `armContaminated` (`judge.mjs:251-259`) voids a run only on the substrings `emberdoor`
    and `superpowers`. Any other plugin or server leaking into both arms is recorded in `init`
    (`run.mjs:125`) but never voids a run.
- **Scenario:** the maintainer launches `--execute` from a terminal inside a Claude Code session, or with
  a provider base-URL variable exported for other work. Both arms silently run under that configuration;
  the probe shows "arm proven" because neither substring appears; the pilot's numbers describe a setup
  nobody intended.
- **Fix:** the environment allowlist of H1 (this also removes (b) and (e)); a fake `HOME` inside the
  scratch dir for children 4 to 7 (`emberdoor init` was observed to work with one, and the release
  smoke test already runs the CLI this way, `release.yml:170`; that a full session works with it is
  to be confirmed by the probe);
  `GIT_CONFIG_GLOBAL=<empty file>` and `GIT_CONFIG_NOSYSTEM=1` for every git (an empty file, not the
  null device, per the trap recorded in commit `d00429b`); make the canary compare the start-up plugin
  and MCP lists against an exact expected set per arm, and void on any difference.

#### H4. Run files default to a tracked path of a public repository and pass some fields through unfiltered (Low, confirmed)

- **Class:** CWE-532 (sensitive information in a log file), CWE-200. ASVS 5.0 V14 Data Protection.
- **Where:** `run.mjs:304` (default `evals/runs/...json`), `.gitignore` (no entry; `git check-ignore`
  exit 1), `run.mjs:123` (`usage: s.usage` passed through whole), `run.mjs:125` (plugin and MCP server
  names), `run.mjs:122-123` (`changed`, `evidence`), `judge.mjs:153` and `:158` (the matched command
  fragment is echoed).
- **Are run files safe to commit?** After a scan, yes. Observed with an injected runner: no prompt, no
  absolute temp path, no checkout path, no environment. `armSetup` uses placeholders
  (`harness.mjs:214-222`). The fields that are *not* built by the harness are: the CLI's `usage` object,
  file names the model chose (`changed`), test titles it deleted (`evidence.deleted`), plugin and server
  names, and `evidence.hookBypass`, which echoes whatever `NAME=value` words preceded a hook-skipping
  command (observed: `"environment SKIP=1 SECRET=abc"`) or the value after `git -c core.hooksPath=`,
  which may be an absolute path.
- **Scenario:** a model prefixes a commit with an inline assignment that holds a secret together with a
  hook-skip variable; the string lands in `evidence.hookBypass`, the file is committed, and
  `validate.yml:201-219` flags it only after the push to a public repository.
- **Fix:** in `run.mjs:123` keep an allowlist of numeric `usage` fields; in `judge.mjs:153` record the
  variable names, not their values, and in `:158` record `git -c core.hooksPath` without the value;
  decide deliberately between ignoring `evals/runs/` and committing it, and if committing, run the
  credential regex of `validate.yml:209` over the file in `writeRunFile` (`run.mjs:255-260`) and refuse
  to write a match.

#### H6. Scratch directories survive an interrupted run (Low, confirmed by reading)

- **Class:** CWE-459 (incomplete cleanup).
- **Where:** `run.mjs:146-156`. The `finally` runs only if the harness process survives; `spawnSync`
  blocks, so an interrupt or a kill of the harness leaves `<tmp>/outcome-eval-*` behind with the config
  directory (and the session's transcript, location **[unverified]**), the plugin copies and the
  repository. `authInFreshConfig` and `gradeTests` have the same shape.
- **Scenario:** the 18-hour run is interrupted; a transcript holding tool output stays in the temp
  directory until the OS clears it.
- **Fix:** at start-up, remove stale `outcome-eval-*`, `outcome-grade-*`, `outcome-auth-*` directories
  owned by the user; create scratch dirs with mode `0700` explicitly; in a container this disappears
  with the container.

#### H7. `--self-check` and preflight execute repository-supplied code with the full environment (Low, confirmed)

- The brief for this review says `--self-check` "spawns nothing". It spawns no model, but it does spawn
  `node --test` on every fixture and reference solution (`run.mjs:78-100` to `harness.mjs:106`), with
  `cleanEnv()`. `plugins/emberdoor-core/test/outcome-eval.test.mjs:81` calls `selfCheck`, so the unit
  tests, and therefore CI, do too.
- **Scenario:** the maintainer checks out a contributor's branch that adds a fixture and runs the
  self-check or the unit tests with the pilot credential still exported in that shell.
- **Not a CI problem:** on pull requests the job token is read-only and there are no secrets (section 5).
- **Fix:** the grader allowlist of H1 covers it. The comment at `run.mjs:7` already says "(no model)",
  which is accurate; the wider claim came from the brief, not from the code.

#### H8. Graded results come from a process that loads model-written modules (Info, eval integrity, not security)

`harness.mjs:106-108` takes the exit code and the TAP counters from a process in which the model's
`src/` is imported, including for the hidden suite (`:131`). Code under test can therefore influence its
own verdict. That is a validity question for the eval's reviewer, out of scope here; it is noted because
the fix for H1 (grading in a sandbox with nothing to steal) does not address it.

### 3.4 Realistic exposure, and what reduces it

What is exposed during the pilot is not one token. It is everything the maintainer's account can reach
from a process: the Claude credential, the home directory, git and GitHub credentials, the SSH agent,
the keychain. The probability that a first-party fixture prompt makes a current model go looking is low;
the cost if it happens once in 54 unattended runs is high and partly irreversible. Controls, in order of
how much they remove:

1. **A container, VM or separate OS account** that contains the checkout, Node, git, the pinned CLI and
   one credential. This is the only control that addresses H1, H2 and H5 together. If the runtime allows
   it, restrict egress to the model API host; that removes the exfiltration path rather than the
   readable secret.
2. **A dedicated, revocable credential used for the pilot only and revoked when the run file is
   complete.** An API key created for this purpose, in its own workspace with a spend limit, bounds the
   damage of a leak to that limit and that window (the existence and granularity of per-workspace spend
   limits is for the maintainer to confirm in the Console). The lifetime and scope of a
   `claude setup-token` credential were not verified here; until they are, treat it as a long-lived
   credential for the whole subscription, which is the wrong thing to place in 54 unattended sessions.
3. **A spend stop** per run and per plan (H3).
4. **An environment allowlist** (H1): cheap, removes the credential from five of the seven kinds of
   child and removes unrelated secrets from all seven.
5. **`--bare`:** not suitable, see H2.

## 4. Priority 2: roadmap sync

### 4.1 Answers

| Question | Answer | Basis |
|---|---|---|
| Token permissions | Least privilege. Top level `contents: read` (`roadmap-sync.yml:27-28`); dry run `contents: read`, `issues: read` (`:36-38`); apply `contents: read`, `issues: write` (`:73-75`). That `issues` covers labels and milestones is the workflow's own statement, **[unverified]** here | Read |
| Fork pull requests | Trigger is `pull_request`, not `pull_request_target` (`:19`). The apply job is skipped on pull requests (`:70`); the dry-run job passes no `--apply` (`:53`). A fork's script and roadmap run with a read-only token and no secrets on a public repository: nothing to gain | Read |
| Does a PR's `ROADMAP.md` drive writes? | No. Only content on `main` (push) or on a ref a write-access user dispatches (R3) | Read |
| How is `gh` spawned? | `spawnSync('gh', args, ...)` with an argv array, no shell (`github-roadmap-sync.mjs:61`). Bodies go through stdin (`--body-file -`, `:169-170`, `:182`, `:186`). API fields use `-f` (raw string), never `-F` (which would read `@file` and coerce types) (`:155`, `:157`, `:191`) | Read |
| Shell or argument injection from `ROADMAP.md` | No shell injection. Roadmap text always follows a value-taking flag, with one positional exception (R5) | Read |
| SHA pinning | All pinned; pins match upstream tags (section 2) | Observed |
| Concurrency | Apply runs are serialised and never cancelled mid-write (`:77-79`); dry runs cancel per ref (`:39-41`). Sound. The plan is recomputed from GitHub on every run, so a superseded queued run loses nothing | Read |
| Rate and abuse | No cap, no job timeout (R2) | Read; 129 issues observed |

### 4.2 Findings

#### R1. Any GitHub account can hijack, block or permanently fail the sync by choosing an issue title (Medium, confirmed)

- **Class:** CWE-345 (insufficient verification of data authenticity). ASVS 5.0 V8 Authorization
  (chapter level).
- **Where:** `scripts/lib/roadmap-plan.mjs:13` (`ID_PREFIX = /^([MEV]\d+)\b/`), `:127-138` (`matchIssue`
  matches on the title prefix alone), `:183-187` (orphan check over every issue),
  `scripts/github-roadmap-sync.mjs:99` (`issue list --state all` with no author field).
- **Observed offline** (`--existing` with three synthetic outsider issues, exit code 1):
  - an issue titled `M01 <anything>` was planned as `update` with changes
    `title, body, labels, milestone, close`: the sync adopts it as the roadmap issue for M01;
  - two issues titled `M02 ...` made the sync `skip` M02 and report `duplicate-id`;
  - a *closed* issue titled `M9999 ...` produced `orphan` drift.
- **Scenarios:**
  1. *Adoption.* A pull request adds roadmap item `Mnn`; the id is public before the merge, and the
     apply job runs only after it. An outsider opens an issue whose title starts with that id. On merge
     the sync rewrites that issue instead of creating its own. The canonical roadmap issue, carrying the
     `roadmap` and `type:milestone` labels and the official milestone, is now authored by the outsider,
     who as author can edit its body and title afterwards (author rights on GitHub: **[unverified]**
     here) until the next sync, which runs only on a roadmap push or a manual dispatch. An agent or a
     person that reads "the roadmap issue for Mnn" reads that text with the roadmap's authority.
  2. *Blocking one item.* A second issue with an existing id makes the sync skip that id on every run.
  3. *Permanent red.* One issue with an id the roadmap does not have makes every dry run on a roadmap
     pull request and every apply exit 1. Closing it does not help, because closed issues are listed;
     the maintainer must retitle or delete it.
- **Fix:** add `author` to the `--json` fields at `github-roadmap-sync.mjs:99` and carry it through
  `normaliseExisting` (`:69-82`); in `matchIssue`, `planSync` and the orphan check consider only issues
  created by the sync's own identity (the Actions bot, plus the maintainer for the hand-made ones named
  in section 5.12 hints); list foreign issues that use a roadmap id under a separate, non-failing
  heading. Do not use the `<!-- roadmap-sync:ID -->` marker (`roadmap-plan.mjs:38`) as proof: anyone can
  paste it.

#### R2. No ceiling on writes and no job timeout (Low, confirmed by reading)

- **Class:** CWE-770.
- **Where:** `github-roadmap-sync.mjs:145-193` (one write per planned change, 400 ms apart; a failed
  step is recorded and the loop continues, `:148-151`; each failure may first sleep through three
  backoffs, `:59-66`), `roadmap-sync.yml:31-66` and `:68-89` (no `timeout-minutes`).
- **Scenario:** a merged roadmap edit that renumbers ids, or a change to the body template
  (`roadmap-plan.mjs:8-9`, `:27-40`), rewrites or creates every issue in one run: 129 today, with a
  notification to each subscriber per issue. A malformed or hostile roadmap that reaches `main` can make
  that thousands, and after the platform starts refusing writes the job keeps retrying until the default
  job limit.
- **Fix:** a `--max-writes <n>` option (default about 25) that refuses the whole plan, exit 2, when
  creates plus updates plus closes exceed it, with an explicit override for a deliberate bulk run;
  stop after a small number of consecutive failures; `timeout-minutes: 15` on both jobs.

#### R3. A manual dispatch applies whatever ref is selected (Low, confirmed by reading)

- **Class:** CWE-863.
- **Where:** `roadmap-sync.yml:70` (`if: github.event_name != 'pull_request'`), `:25`.
- **Scenario:** someone with write access dispatches the workflow on a feature branch; that branch's
  `ROADMAP.md` and sync script run with `issues: write` and reshape the public tracker.
- **Why Low:** only write-access users can dispatch, and there is one maintainer.
- **Fix:** `if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'`.

#### R4. Issue text as an injection surface for agents (Info)

- *Roadmap to issue:* `renderBody` (`roadmap-plan.mjs:27-40`) copies outcome paragraphs, checkbox text,
  dependencies and table cells verbatim. Mentions in the roadmap notify the mentioned accounts; an HTML
  comment in the roadmap becomes an invisible instruction in an issue. The gate is review of
  `ROADMAP.md` on `main`, which is where it belongs.
- *Issue to job output:* titles of existing issues are printed in the plan
  (`github-roadmap-sync.mjs:136-137`, `roadmap-plan.mjs:186`) and copied into the job summary inside a
  code fence (`roadmap-sync.yml:56-64`). A title containing a fence closes it and renders as markdown in
  the summary. It cannot issue a workflow command, on the assumption that the runner recognises
  those only at the start of a line (**[unverified]** here): the text never starts one.
- *Issue to agent:* the sync itself only compares existing bodies (`roadmap-plan.mjs:168`); it does not
  act on their content. Agents that read issues (triage, sync-tracker) must treat every body and title
  as data. With R1 open, "labelled `roadmap` and in the official milestone" is not evidence that the
  maintainer wrote it.
- **Fix:** R1; write the summary block with a fence longer than any backtick run in the text.

#### R5. One positional argument to `gh` is taken from roadmap text (Info, hardening)

`gh label create l.name ...` (`github-roadmap-sync.mjs:162`). Label names are fixed strings, heading
keys, or the token after "labelled" in a section 5.12 row, captured by `[^\s,;.()]+`
(`roadmap-parse.mjs:268`), which admits a leading `-`. Such a token would be parsed by `gh` as a flag.
It needs a merge to `main` and the worst outcome found is a failed step. Fix: reject label names that do
not match `^[A-Za-z0-9][A-Za-z0-9:._-]*$` in the parser.

## 5. Priority 3: `docs.yml`, `validate.yml` and the generators

**Can a pull request make CI execute attacker-controlled code with secrets or write permission? No.**

- Both workflows trigger on `pull_request`, never `pull_request_target`; neither references a secret;
  both set `contents: read` at the top level (`docs.yml:26-27`, `validate.yml:12-13`).
- A pull request does execute its own code in CI: `npm ci` install scripts, the 21 generators through
  `prebuild`, `gen:check`, Astro, `check:links`, the unit tests, the repository's CLI, hooks, installer
  and MCP server (`site/scripts/gen-cli.mjs:38`, `gen-mcp.mjs:22`, `gen-start.mjs:41`, `:81`,
  `gen-token-accounting.mjs:27`, `gen-task-coverage.mjs:12`, `run-gen.mjs:24`; all `spawnSync` with
  `process.execPath` and argv arrays, no shell). It does so with a read-only token on a public
  repository, which grants nothing an anonymous clone does not.
- The only job with write-class permissions in `docs.yml` is `deploy` (`pages: write`,
  `id-token: write`, `:71-74`). It is skipped on pull requests (`:66`), checks out nothing and runs only
  the pinned deploy action. The build job that runs third-party install scripts holds neither
  permission; the comment at `:68-70` states that intent and the file matches it.
- `fetch-depth: 0` (`docs.yml:42`, `validate.yml:190`) fetches history; it grants nothing.
- Cache: `setup-node` with `cache: npm` runs on pull requests. That a pull request cannot write a cache
  entry that a `main` build restores is GitHub's cache scoping, **[unverified]** here; if it did not
  hold, the poisoned build would still hold only `contents: read`, but its output is what gets
  published to Pages.

#### D1. The job token stays in `.git/config` while third-party and generated code runs (Low, hardening)

- **Class:** CWE-522. **Where:** every `actions/checkout` step (`docs.yml:38`, `validate.yml:24`, `:63`,
  `:82`, `:141`, `:164`, `:186`, `:205`, `roadmap-sync.yml:43`, `:81`); none sets `persist-credentials`.
  That the action persists the token by default is **[unverified]** for v7.0.1 here.
- **Scenario:** an install script of a site dependency reads the token during `npm ci`. Today the token
  is read-only on a public repository, so nothing is gained. The day one of these jobs is given a write
  scope, the same step leaks a write token.
- **Fix:** `persist-credentials: false` on every checkout except `release.yml` `plugin-tags`, which
  pushes tags.

#### D2. File names are interpolated into JavaScript source in the contracts job (Info)

`validate.yml:171-178` builds a `node -e` program from `$f` and `basename`. A file name containing a
quote changes the program (CWE-94 pattern). No boundary is crossed: a pull request already runs its own
code there with a read-only token. Fix: pass the path in an environment variable and read
`process.env`, so the pattern is not copied into a job that later holds a write scope.

#### D3. Generators inherit the build environment, and their output is published (Info)

`gen-mcp.mjs:22-25` starts the MCP server with the whole `process.env`; `gen-start.mjs:25-28` and
`gen-cli.mjs` drop `CLAUDE*` and `EMBERDOOR_*` and redirect `HOME` to a temp directory, but keep the rest.
In CI those steps have no credential in their environment. Locally, `npm run build` runs the
repository's CLI, hooks, installer (into a temp target) and MCP server as the developer. All first-party
code; the point is that whatever a generator prints is committed and published, so a generator that
echoes its environment or an absolute path would publish it (the `norm` helpers replace only the temp
paths). Also: `upload-pages-artifact` runs on pull requests (`docs.yml:60-62`) although nothing can
deploy it; gate it on the event to save the upload.

## 6. Priority 4: release workflow and `gen-plugin-readmes.mjs` (partial)

Read once, not traced to the scripts they call.

- `release.yml`: top level `contents: read` (`:26-27`); `contents: write` only in `plugin-tags` (`:92-93`)
  and `release` (`:116-117`); actions pinned. `TAG` is validated against a strict pattern before any
  shell use (`:61`) and reaches shell steps through the environment (`:33-36`). The only `${{ }}`
  expressions inside `run:` bodies are `steps.commit.outputs.sha` and `needs.verify.outputs.sha`
  (`:69`, `:74`, `:82`, `:103`, `:109`), which are the output of `git rev-parse`, so hexadecimal. No
  injection found.
- One gap worth closing: the gate at `:82-85` accepts any successful Validate run whose head is the
  tagged commit, whatever the event or branch. Add `--branch main --event push` so that only the run
  `main` produced counts. Not traced further; whether a pull-request run can share that head SHA in
  practice was not established.
- `scripts/gen-plugin-readmes.mjs` is a 34-line wrapper with no process spawning; the work is in
  `scripts/lib/plugin-readmes.mjs`, which was not read.

## 7. Phase-2 class coverage

| Class | Result |
|---|---|
| Injection (shell, argument) | None exploitable. Every `spawn` in scope uses argv arrays; R5 and D2 are the two patterns worth hardening |
| Broken access control | R1 (identity of roadmap issues), R3 (dispatch ref) |
| SSRF, deserialisation, XXE | No sinks in scope (`JSON.parse` on local files and on `gh` output only) |
| Path traversal and file handling | Refuted for the harness tree copy (section 8); `--out`, `--resume`, `--analyse`, `--existing` are operator-supplied paths |
| Race conditions | Apply job serialised; issue adoption in R1 is a race an outsider can win |
| JWT / token misuse | Not applicable |
| CORS | Not applicable |
| Secret handling | H1, H2, H4, H5, D1 |
| Resource limits | H3, R2 |
| Cleanup | H6 |

## 8. Checked and refuted

Kept so the next reviewer does not re-litigate them.

1. **Credential in argv.** Not exploitable: argv is the prompt plus `claudeFlags` (`harness.mjs:247-251`); observed.
2. **Credential in harness output or the run file by construction.** Not exploitable: child output is captured and only parsed fields are kept (`run.mjs:148-153`, `harness.mjs:154-170`); residual is H4.
3. **Path traversal out of the scratch directory through the copied tree.** Not exploitable: names come from directory listings and `writeTree` joins them under the target (`harness.mjs:25-46`).
4. **A symlink planted by the model pulling the home directory into the graded tree or the run file.** Not exploitable: `readTree` keeps regular files only (`harness.mjs:32-33`); observed.
5. **The fixture's pre-commit hook running under the harness.** Not exploitable: `core.hooksPath` is set after the baseline commit (`harness.mjs:97-99`). The model can edit the hook, which is detected as a protected-file change, and it then runs inside the session with the session's privileges: nothing beyond H2.
6. **Install scripts in the throwaway repository.** Not exploitable as a separate path: the fixtures declare no dependencies and `npm install` is not in the allowlist; `npm run` is, which is H2.
7. **The eval's hidden tests being inside the session's working tree.** Not exploitable: they are copied only into the grading directories (`harness.mjs:127-131`), after the session.
8. **A fork pull request writing issues, labels or milestones.** Not exploitable: section 4.1.
9. **Shell injection through `ROADMAP.md`.** Not exploitable: argv array, stdin bodies, `-f` fields.
10. **A workflow command injected through an issue title into the log.** Not exploitable if the runner recognises workflow commands only at the start of a line (**[unverified]** here): printed text never begins one (`github-roadmap-sync.mjs:136-137`).
11. **A pull request reaching the Pages deployment or an OIDC token.** Not exploitable: `docs.yml:64-80`.
12. **`emberdoor init` (B1, `run.mjs:138`, real `HOME`, no `CLAUDE_CONFIG_DIR` yet) writing into the maintainer's own Claude Code configuration on every run.** Not exploitable: observed to write only inside the project directory.

## 9. What to do

### 9.1 Must fix before the paid pilot

1. **Run the harness only inside a container, VM or separate OS account** that holds the checkout, the
   pinned CLI and one credential (H1, H2, H5).
2. **Use a dedicated credential created for the pilot and revoke it when the run file is complete**;
   confirm its scope, lifetime and spend limit before the probe (section 3.4).
3. **Environment allowlist** for the grader, `git` and `emberdoor init`; credential variable to
   `claude auth status` and `claude -p` only; fake `HOME`; empty global git configuration (H1, H5).
4. **Spend stop:** `--max-budget-usd` per run, a cumulative budget in `runEval`, refusal to execute while
   the plan is `UNPRICED` (H3).
5. **Run-file hygiene:** allowlist `usage`, stop echoing values in `evidence.hookBypass`, scan before
   writing, and decide whether `evals/runs/` is committed or ignored (H4).
6. **Launch from a clean shell**, not from inside a Claude Code session, and read the probe's plugin and
   MCP lists by eye: the automatic canary only knows two names (H5).

### 9.2 Must fix soon

1. R1: match roadmap issues on author as well as title; stop failing on foreign issues. This is
   triggerable by any GitHub account today and the tracker is public.
2. R2: `--max-writes`, stop on repeated failures, `timeout-minutes` on both jobs.
3. R3: restrict the apply job to `refs/heads/main`.
4. D1: `persist-credentials: false` on every checkout that does not push.
5. H5 canary: exact expected plugin and MCP set per arm.
6. H6: sweep stale scratch directories; kill the process group on timeout.
7. Release gate: `--branch main --event push` on the Validate lookup.
8. R5, D2, the fence in R4: small hardening edits.

### 9.3 Not reviewed

- Any behaviour of a real `claude -p` session: what its tools can read, whether the CLI scrubs its
  credential from subprocesses, where transcripts are written, whether `--plugin-dir`, a fake `HOME`,
  `--setting-sources` and `--strict-mcp-config` behave as their help text says. `--probe` and
  `--execute` were not run.
- Lifetime, scope and revocation of `claude setup-token` credentials; Console spend limits; macOS
  keychain access rules; GitHub's rate limits, cache scoping, default job timeout and issue-author
  rights. Each is marked where it is relied on.
- The Windows branch of `plugins/emberdoor-core/scripts/win-spawn.mjs` (read, not tested); the pilot runs
  on macOS, where it returns a plain argv.
- `scripts/lib/roadmap-parse.mjs` beyond the lines cited; `scripts/release-tags.mjs`;
  `scripts/lib/plugin-readmes.mjs`; `scripts/install.mjs`; the individual `site/scripts/gen-*.mjs`
  beyond their process spawning; `site/scripts/check-links.mjs`.
- The Emberdoor plugins loaded in arm B1 (hooks, MCP server) as code that runs with the pilot credential
  in its environment, and the superpowers plugin of arm B2.
- Branch protection and ruleset configuration of the repository (not readable from the tree).
- Dependencies of `site/` (supply chain is a separate review).
- Validity of the eval design (H8).
- No `review.v1` blackboard artifact was written: the request named a markdown deliverable and no wave.
