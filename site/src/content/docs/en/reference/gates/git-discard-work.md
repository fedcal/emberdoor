---
title: git-discard-work
description: "Asks you before a git command that can throw away work, or take it out of a folder others use."
sidebar:
  order: 17
last_reviewed: "2027-01-02"
---

Asks you before a git command that can throw away work, or take it out of a folder others use.

## At a glance

| | |
|---|---|
| Hook script | `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | ask at `gate` and at `warn` (a skill-injected command: deny) |
| Override id | `git-discard-work` in `.emberdoor/overrides.json`, with a reason and an expiry date |

## When it fires

A Bash or PowerShell command runs one of these. `git worktree remove` with `--force` or `-f`: git refuses without it when a file was changed or added, so with it such changes are lost. `git branch -D`, or `--delete` with `--force`: commits that are on no other branch are then known only to the reflog, for a time. `git checkout` or `git restore` of a whole folder (`.`, `:/`, `*`): changes in no commit are gone. `git stash` with `-u` or `-a`: nothing is lost, but the untracked files of everyone who works there leave the folder. It is a question and not a refusal, because each of these is also ordinary cleaning up. The message names the careful form.

In headless mode (`claude -p`) nobody can answer, so the question is a refusal. Go on with the careful form: `git worktree remove` without `--force`, `git branch -d`, the names of the files, a commit on a work branch.

## Example

Input:

```text
git branch -D old-feature
```

Result (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `git-discard-work`: It deletes a branch even when its commits are on no other branch. Use `git branch -d`, which deletes a merged branch only, or give the commits another name first.\nIn a session that nobody watches, this question is a refusal."}}
```

## Does not catch

Files that git ignores, such as a local `.env`: `git worktree remove` deletes them without a word, with or without `--force`. Also `git checkout -f`, `git switch --discard-changes`, `git reset --hard` with no other commit, `git branch -f`, `git update-ref -d`, `git stash drop` and `clear`, a folder named by its path (`git checkout -- src`), an alias, and a script that runs any of these. It does not look at whether something would really be lost.
