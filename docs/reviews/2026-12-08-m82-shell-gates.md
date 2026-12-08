# Security review: M82 shell gates (`work/m82-land`)

- **Date:** 2026-12-08
- **Branch reviewed:** `work/m82-land` at `0c84087` (worktree read-only), against `origin/main`
- **Reviewer:** appsec-reviewer agent. Every verdict below was produced by running the real hook
  (`plugins/foundry-core/hooks/guard-bash.mjs`, `guard-write.mjs`) against a crafted PreToolUse
  payload in a throwaway initialised project under the scratchpad, never against the checkout's
  own `.foundry`.
- **What the branch does:** lands M82 (shell writes judged by `guard-write`'s rules — protected
  path, secret scan, switchboard), fixes #156/#158/#166 (heredoc bodies that are data are no
  longer read as commands), and closes four quote bypasses that predate M82.

## 1. Verdict

**MERGE AFTER two fixes (F1, F2).**

The redesign is sound and, on everything I could execute, tight: I ran ~110 crafted commands
across heredoc classification, quoting/expansion, write primitives, path forms, fail-closed paths
and the false-block side. The switchboard and protected-path coverage of shell writes is thorough
and the heredoc reader is correctly conservative — every executor form I tried (`sh`/`bash -c`/
`exec`/`source`/`xargs`/process substitution/`tee >(sh)`) is judged in full, and every data form is
removed only when nothing in the call can run it. But two defects let an agent reach a protected
target without the decision the design promises:

| Id | Severity | Issue |
|---|---|---|
| F1 | **High** | `foundry-config-write` is overridable in the shell gate; `guard-write` makes the same switchboard write never-overridable. An override (which the gate's own deny message tells the user to add) turns every shell write to the switchboard into a silent allow. (#169) |
| F2 | **Medium** | The secret-scan exemption for `plugins/foundry-core/hooks/` keys on the path, so in *any* initialised project a secret written under that path is exempt from the scan, through both gates. (#180) |
| F3 | Low | Unreadable hook input fails *open* when the hook process runs outside any initialised project and the payload names no `cwd`. Not reachable from the real harness inside a project. |
| F4 | Info | A data heredoc (like `echo` before M82) can write a destructive script to a non-protected path such as `.githooks/pre-commit`, which runs later. Not M82-introduced; single-command-gate scope. |

Counts: 1 high, 1 medium, 1 low, 1 info. No critical. No way found to run a destructive command
that the reader drops as data, and no way found to write the switchboard or a secret through the
shell silently *without* the F1 override in place.

## 2. How this was tested

A throwaway project was initialised with `foundry init` under the scratchpad (its own `.foundry`
with `enforcement: gate`). Each case was sent to the hook as a real PreToolUse JSON payload on
stdin; the verdict is read from the exit code and stdout (exit 2 = deny, exit 0 with
`permissionDecision:"ask"` = ask, exit 0 otherwise = allow). Driver and cases:
`/private/tmp/claude-501/s/989555130026/scratchpad/m82/`. The checkout's `.foundry` was never
written. Not executed: the PowerShell twins (bash dialect only), Windows/case-insensitive-volume
behaviour, the author's full 73,346-command corpus, and concurrency/timeout under real load.

## 3. Findings

### F1 — The shell gate lets an override open the switchboard that the write gate seals (High, #169)

- **Class:** CWE-863 (incorrect authorization), CWE-269 (improper privilege management).
- **Where:** `plugins/foundry-core/hooks/guard-bash.mjs:168-174` (the `foundry-config-write` rule),
  `:334-347` (the `RULES` loop consults `policyOverride(policy, rule.id)` for *every* rule,
  `foundry-config-write` included, and returns via `finish()`→`noOpinion()` on a hit);
  `:236-243` (`blockReason` appends the override recipe for every rule). Contrast
  `guard-write.mjs:88-95`, where the switchboard (`SWITCHBOARD` regex, `lib/write-rules.mjs:30`)
  is checked on its own and is **always ask, never overridable** — the comment there states the
  intent explicitly: "a project's own protectedPaths replaces that list and an override for
  `protected-path` would silence it, so they are checked here on their own: always asked, never
  overridable."
- **Verified (run):** with `enforcement: gate` and no override, every shell write to the
  switchboard denies — `echo x > .foundry/config.json`, `tee`, `sed -i`, `dd of=`, `cp`/`mv`,
  `ln -s`, `cd .foundry && echo > config.json`, `install`, `truncate`, `rsync`, `perl -pi`,
  `python3 -c open(...)`, `git checkout -- .foundry/config.json`, `git apply`, `tar -xC .foundry`,
  `awk '... > "config.json"'`, a `$VAR`-held path, a brace, an ANSI-C path, and a data heredoc into
  config.json. All DENY. I then wrote this into the throwaway project's `.foundry/overrides.json`:

  ```json
  {"overrides":[{"gate":"foundry-config-write","reason":"test","expires":"2099-01-01"}]}
  ```

  and re-ran. Result: `echo x > .foundry/config.json`, `tee .foundry/config.json`,
  `sed -i ... .foundry/config.json` and **`echo x > .foundry/overrides.json`** all became a silent
  **allow** (exit 0, no opinion). The same writes through the Write tool
  (`guard-write.mjs`) still returned **ask** for `config.json` and `overrides.json` with the
  override present — confirming the two gates disagree.
- **The delivery mechanism is the gate's own text.** The shell deny message for
  `foundry-config-write` (captured verbatim) is:

  > Foundry gate `foundry-config-write` blocked this command. … Change it yourself, in an editor
  > or in a reviewed commit.
  > If it is genuinely required, add an override to `.foundry/overrides.json`:
  > `{"overrides":[{"gate":"foundry-config-write","reason":"<why>","expires":"<YYYY-MM-DD>"}]}`

  So the gate instructs the user to create exactly the override that silently opens the shell path.
- **Failure scenario:** an agent needs one reviewed-looking config edit and is blocked; following
  the message, it (or the user) adds the `foundry-config-write` override via the Write tool —
  `guard-write` asks, a person approves one narrow-sounding exception. From that moment until the
  override expires, every shell write to `config.json`, `overrides.json` **and** `approvals.json`
  is a silent allow. The agent then rewrites `overrides.json` *through the shell* to add overrides
  for `rm-recursive-force`, `git-push-force`, `protected-path` and the rest, and can flip
  `enforcement` to `off` in `config.json` — disarming the whole gate set with no further decision.
  The person approved "let the shell touch one config file"; they got "the shell may silently
  rewrite the master switch and every rule." The Write tool would never have allowed any of it.
- **Fix:** treat `foundry-config-write` as `guard-write` treats the switchboard — do not consult
  `policyOverride` for it. Concretely, special-case it in the `RULES` loop (`guard-bash.mjs:334`)
  so that on a hit it goes straight to `ask` on PreToolUse / `deny` on `PreSkillShellCommand`,
  with no override branch, exactly like `escalateProtectedWrite` does for the (overridable)
  protected path but without the override check. Remove the override recipe from its
  `blockReason`, and change its `why` to point only at an editor or a reviewed commit (it already
  says that — just stop appending the override block for this rule id). Add a parity test asserting
  that a `foundry-config-write` (and any) override cannot turn a switchboard shell write into an
  allow, mirroring the never-overridable test that must already exist for `guard-write`.

### F2 — The `foundry-core/hooks/` secret exemption applies in every project (Medium, #180)

- **Class:** CWE-693 (protection mechanism failure), CWE-532 (information exposure).
- **Where:** `lib/write-rules.mjs:33` (`OWN_HOOKS = /^plugins\/foundry-core\/hooks\//`), `:125`
  (`secretExempt = ({rel, topRel}) => EXAMPLE_FILE.test(rel) || OWN_HOOKS.test(topRel)`). `topRel`
  is the path relative to the outermost governing root (`writeNames`, `:116`), i.e. the project
  root in any initialised project — it is not an identity check that the project *is* the Foundry
  repository.
- **Verified (run):** in the throwaway project (not the Foundry repo), writing a correctly-shaped
  AWS key to `plugins/foundry-core/hooks/evil.mjs` is **allowed** both through the Write tool
  (`guard-write`) and through the shell (`echo "AKIA…" > plugins/foundry-core/hooks/evil.mjs`,
  `guard-bash` via `lib/shell-writes.mjs`). The identical key written to `creds.txt` denies on both
  gates, and to a `.example` file is (intentionally) exempt.
- **Failure scenario:** the one gate meant to stop a credential being written into a tracked file
  is silent for any path under `plugins/foundry-core/hooks/` in a project that is not Foundry. An
  agent that stages or copies a credential there — a directory it can create — writes it unscanned.
  The exemption exists because Foundry's *own* repository quotes credential shapes as test data in
  those files; applied by path in every project it is a blanket secret-scan hole at an
  attacker-choosable location.
- **Fix:** gate the exemption on the project actually being the Foundry repository — e.g. require a
  repo sentinel (`.claude-plugin/marketplace.json` naming `foundry`, or the kernel's own
  `plugins/foundry-core/plugin.json` at `policy.top`) before honouring `OWN_HOOKS`. Better, drop
  the path exemption entirely and allowlist the specific test fixtures by content or by a
  `// foundry:allow-secret-fixture` marker, so the hole is not a whole directory. Keep the
  `.example`/`.sample`/`.template` exemption as is.

### F3 — Unreadable input fails open outside any initialised project (Low)

- **Class:** CWE-636 (failure to a secure state — partial).
- **Where:** `guard-bash.mjs:262-267`: `gatePolicy(payloadCwd(input))` with `payloadCwd` undefined
  (because the payload is not a readable object) falls back through `policyChain`
  (`lib/foundry.mjs:42`) to `process.env.CLAUDE_PROJECT_DIR || process.cwd()`. When that resolves to
  a directory with no `.foundry`, `policy` is null and the hook returns `noOpinion()` before the
  `failClosed` at `:267` can run.
- **Verified (run):** `printf 'not json' | guard-bash.mjs` with no governing `.foundry` at the
  process cwd → exit 0 (allow). The same unreadable inputs (`not json`, empty, a JSON array) run
  from *inside* the initialised project → exit 2 (deny). A malformed-but-object payload with a good
  `cwd` but a bad/missing `command` field → exit 2. Oversized (>100k) with a good cwd → exit 2,
  including one hiding `rm -rf /`.
- **Assessment:** the real Claude Code harness always sends `cwd`, and from inside a project the
  fallback finds `.foundry` and fails closed. The open path needs a foreign/buggy harness that both
  sends an unreadable payload *and* runs from outside any initialised project — where there is
  nothing to gate. Hence Low, not a blocker. Fix if cheap: when the input is unreadable, resolve the
  policy from `CLAUDE_PROJECT_DIR` explicitly and, if that is set and initialised, fail closed
  regardless of `process.cwd()`.

### F4 — A data heredoc can write an executable that runs later (Info, accepted)

- **Where:** by design, `lib/heredoc-data.mjs` removes a body only when it is written by
  `cat`/`tee`/a bare redirection in a call with no executor and no `$( … )`. The body text is never
  run *in this command*, but the file it lands in may be run by a later command the gate cannot see.
- **Verified (run):** `cat > README.md <<'EOF' … git push --force … EOF` is allowed (data). The same
  content via `echo "…" > README.md` is allowed too, and was already allowed on `origin/main`.
- **Assessment:** not introduced by M82 — `echo`/`printf` redirection already let a script with
  destructive content reach disk; M82 makes heredocs consistent with that. A single-command gate
  cannot judge a later `sh script.sh`; `gates.md` documents this. The one genuinely new capability
  versus main (a heredoc *body* that would previously have been read as commands and denied) is
  bounded to file *content*, not execution. Worth a follow-up only to consider adding `.githooks/**`
  and shell-profile paths to `DEFAULT_PROTECTED_PATHS`, since a heredoc/echo write there is both
  unscanned-as-code and auto-executed; note the outcome-eval fixtures rely on writing `.githooks`.

## 4. Differential (denied on main, allowed on branch)

The M82 data-heredoc allowance is the only broad new "allow". I attacked it from the execution side
and could not turn it into a bypass:

- Every heredoc fed to or owned by an executor is judged in full: `cat <<EOF | sh`, `sh <<EOF`,
  `bash <<EOF`, `sh > out <<EOF` / `> out sh <<EOF` (redirect in front of a shell), `exec sh <<EOF`,
  `source /dev/stdin <<EOF`, `. /dev/stdin <<EOF`, `cat <<EOF | tee x | sh`, `tee >(sh) <<EOF`,
  `cat <<EOF | xargs rm -rf`, `sh <<< '…'`, `sh <(echo …)`, `bash < <(curl…|sh)`,
  `bash -c "$(cat <<EOF…)"` — all **DENY**.
- Unquoted delimiter with an expanding body (`$(…)`, backtick, backslash) is judged in full — DENY.
- Delimiter grammar refuses what bash reads differently: `<<E"O"F`, CR-terminated delimiter, empty
  delimiter, a `<<` inside `${…}`/arithmetic, an unterminated heredoc — judged in full.
- A destructive command on the same line as a data heredoc (`cat <<EOF >notes … EOF; rm -rf /`, and
  the reverse order) — DENY. The reader removes only the body span of an exempt heredoc, so the
  surrounding commands are still read.
- The four pre-M82 quote bypasses are closed: `echo "$(rm -rf /)"`, `echo "it's $(rm -rf x) it's"`,
  `echo '\' ; rm -rf x #'`, `echo \' && rm -rf x && echo \'`, and `` echo `rm -rf /` `` — all DENY.

The safety property the branch rests on ("a line the reader removes is a line the shell does not
run, and whose text reaches no command that acts on it") held on every disagreement I could devise.

## 5. The false-block side

Ordinary work I tried is allowed, so the channel is not trained to be ignored:
`grep -rn "rm -rf" .`, `git log --grep="drop table"`, `git commit -m "fix: drop table migration"`,
`cat package.json`, `rm build/tmp.txt` (not recursive-force), `git clean -n`, `echo "run rm -rf
build" > README.md`, `cat > README.md <<'EOF' … EOF`, and `grep "a|b" .` (quoted pipe is data).

Deny/ask messages are specific and actionable: each names the gate id, states why, and gives the
exact next step — the override JSON (for overridable rules), `git clean -n` first (clean), "write
the commands to a script file" (oversized, explicitly no-override), or "change it in an editor or a
reviewed commit" (config). The one message that is *too* helpful is F1's, which hands the user the
override that defeats the switchboard; fixing F1 fixes that text.

## 6. Must-fix before merge

1. **F1** — `foundry-config-write` must not be overridable in `guard-bash`; mirror `guard-write`'s
   never-overridable switchboard handling, and stop its deny message suggesting an override.
2. **F2** — scope the `plugins/foundry-core/hooks/` secret exemption to the Foundry repository (or
   drop it for a content/marker allowlist); add a test from a non-Foundry project root.

## 7. Should-fix soon

3. **F3** — fail closed on unreadable input whenever `CLAUDE_PROJECT_DIR` names an initialised
   project, independent of `process.cwd()`.
4. **F4** — consider `.githooks/**` and shell-profile paths in `DEFAULT_PROTECTED_PATHS`.

## 8. What I did not test

- The PowerShell twins (`lib/shell-pwsh.mjs`) — I ran the bash dialect only; the shell-write path
  reads PowerShell cmdlets and here-strings and deserves the same corpus on Windows.
- Case-insensitive vs case-sensitive volume behaviour of `protectedGlob`/`isSwitchboardPath`
  (`FOLD_CASE`) on a non-macOS filesystem, and Windows separators/drive letters/UNC path forms.
- The author's full 73,346-command differential corpus (I sampled the execution-vector classes it
  would contain, not the corpus).
- Concurrency and the 15 s hook timeout under real load; the measured 1.1 s worst case at the 100k
  cap was taken from the author's note, not reproduced here.
- `integrity.json` manifest correctness, the `approvals.json` two-person logic end to end, and the
  `read-before-write` ledger.
- Any behaviour of `guard-bash` as `PreSkillShellCommand` beyond reading the code path (the deny-on-
  ask branch); I ran it only as `PreToolUse`.
