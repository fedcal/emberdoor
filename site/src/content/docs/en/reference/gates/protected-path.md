---
title: protected-path
description: "Asks you to confirm a write to CI workflows, lockfiles, applied migrations or lint, formatter and coverage configs, by a file tool or a shell command."
sidebar:
  order: 15
last_reviewed: "2026-12-25"
---

Asks you to confirm a write to CI workflows, lockfiles, applied migrations or lint, formatter and coverage configs, by a file tool or a shell command.

## At a glance

| | |
|---|---|
| Hook script | `guard-write.mjs`, `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s); `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | ask at `gate` and at `warn` |
| Override id | `protected-path` in `.emberdoor/overrides.json`, with a reason and an expiry date |
| Config switch | `protectedPaths: []` |

## When it fires

The target path, resolved against every governing `.emberdoor/` root and through symlinks, matches a glob of `protectedPaths` in `.emberdoor/config.json`. Matching is case-folded on macOS and Windows. The default list is `DEFAULT_PROTECTED_PATHS` in `lib/emberdoor.mjs`: `.github/workflows/**`, `**/*.lock`, `package-lock.json`, `db/migrations/**`, the three `.emberdoor/*.json` switchboard files, and the lint, formatter and coverage-threshold config files (`**/.eslintrc*`, `**/eslint.config.*`, `**/ruff.toml`, `**/.prettierrc*`, `**/biome.json`, `**/.coveragerc`, `**/jest.config.*`, `**/vitest.config.*` and others). `guard-bash.mjs` applies the same rule, from the same rule list (`lib/write-rules.mjs`), under the same gate id and the same override, to the files a Bash or PowerShell command writes: the destinations of redirections (`>`, `>>`, `>|`, `&>`), `tee`, `cp`, `mv`, `install`, `dd of=`, `sed -i`, `perl -i`, `truncate`, `rm`, `touch`, `curl -o` and the PowerShell write cmdlets. A relative target is resolved against the session's working directory and every `cd` before it; globs are expanded against the files on disk and brace groups textually. The tenant file, `.emberdoor/delivery.json`, is always asked, and no override covers it. So is a command that walks folders and deletes or writes what it finds (`find … -delete`, `find … -exec`, `… | xargs`) when its tests can reach that file, and a write under the state folder whose file name is known only when the command runs, unless every value it can take is known and names another file, or the known part shows that it is another file. A command with more in it than the gate can check is asked too, override or not. A command a skill injects while loading cannot prompt, so there the escalation is a deny that says so, with the override where one applies.

## Example

Input:

```text
Write .github/workflows/ci.yml
```

Result (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"`.github/workflows/ci.yml` matches the protected pattern `.github/workflows/**`.\nChanges here affect CI, dependency integrity, applied migrations or the checks that judge the code (lint, format, coverage thresholds). Confirm this is intended."}}
```

## Does not catch

A `protectedPaths` set in `config.json` replaces the default list, it does not extend it. Manifests such as `package.json` and `pyproject.toml` are not listed on purpose. A shell write is judged only when the command string names the target. Not judged: a write made by a child process (`npm install`, `make`, a script, an interpreter running a file, a container), which no hook sees; a write inside another program's inline code (`python3 -c`, `node -e`, `awk`, `find -exec`, `xargs`, `eval`); a target held in a variable or produced by a command (`> "$OUT"`); files that are not named (a recursive copy, an archive, a patch, a rename of a directory); and PowerShell forms other than the write cmdlets and redirections (`[IO.File]::WriteAllText(…)`, `Invoke-WebRequest -OutFile`). `mkdir` and `rmdir` are not judged, and read-before-write is not applied to shell writes. [Gates](/en/concepts/gates/) lists every residual form of the test corpus. A file that is run later is protected only if its path is on the list: a git hook directory (`.githooks/**`) and shell profiles are not on the default list, so a Write, an `echo` or a heredoc can put a script there without being asked, and no gate sees the later run. Add those paths to `protectedPaths` (with the defaults you keep, since the key replaces the list).
