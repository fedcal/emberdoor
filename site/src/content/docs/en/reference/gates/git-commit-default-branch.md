---
title: git-commit-default-branch
description: "Asks you before Claude commits on the default branch of the repository, and says how to make a work branch."
sidebar:
  order: 18
last_reviewed: "2026-12-31"
---

Asks you before Claude commits on the default branch of the repository, and says how to make a work branch.

## At a glance

| | |
|---|---|
| Hook script | `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | by `defaultBranchCommit`: ask (default) or deny (a skill-injected command: deny) |
| Override id | `git-commit-default-branch` in `.emberdoor/overrides.json`, with a reason and an expiry date |
| Config switch | `defaultBranchCommit: "off"` |

## When it fires

A Bash or PowerShell command runs `git commit` in a checkout whose branch is the default one. The repository says which that is, not the name alone: the recorded HEAD of a remote (`refs/remotes/origin/HEAD`), or, where none is recorded, a `main` or `master` that the remote has. `cd`, `git -C` and a branch made or changed to earlier in the same command are followed. The question names the branch. `git switch -c <name>` makes a work branch and keeps the changes.

The project chooses with `defaultBranchCommit` in `.emberdoor/config.json`: `"ask"` is the default, `"deny"` refuses also at `enforcement: "warn"`, `"off"` says nothing. With several governing projects the strictest value holds.

In headless mode (`claude -p`) nobody can answer, so the question is a refusal: commit on a work branch, or set `"off"` in a project where commits belong on that branch.

Not asked: the first commit of a repository, any other branch, a checkout on no branch, `git commit --dry-run` or its help. When the default branch cannot be told (a repository with no remote, a folder held in a variable), the commit passes, and Emberdoor says so once in the session. Where there is a remote, `git remote set-head origin --auto` records the default branch.

## Example

Input:

```text
git commit -m "Add the export"
```

Result (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `git-commit-default-branch`: This commit goes to `main`, the default branch of this repository, where others start from and nobody has reviewed it yet. To work on a branch of your own, run `git switch -c <name>`, which keeps your changes, and commit there. A project where commits belong on this branch sets `\"defaultBranchCommit\": \"off\"` in its Emberdoor configuration, which a person edits.\nIn a session that nobody watches, this question is a refusal."}}
```

## Does not catch

Commits made in another way: `git merge`, `cherry-pick`, `revert`, `rebase`, `am`, `pull`, an alias, a script, a program that starts git, a graphical tool, or git named through a variable. A branch change written earlier in the command counts even if it does not happen. A push to the default branch. A repository that stores its references in the `reftable` format: the commit passes and Emberdoor says so.
