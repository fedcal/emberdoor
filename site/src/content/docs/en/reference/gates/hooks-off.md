---
title: hooks-off
description: "Asks before a change to the settings of Claude Code that switches the hooks, or a plugin of Emberdoor, off."
sidebar:
  order: 22
last_reviewed: "2027-01-02"
---

Asks before a change to the settings of Claude Code that switches the hooks, or a plugin of Emberdoor, off.

## At a glance

| | |
|---|---|
| Hook script | `guard-write.mjs`, `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s); `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | ask at `gate` and at `warn` (a skill-injected command: deny) |
| Override id | none |
| Config switch | `enforcement: "off"` |

## When it fires

A Write or Edit leaves a settings file with `disableAllHooks` on, or with a plugin of Emberdoor set to `false` in `enabledPlugins` or its entry taken away, where it was on before; or leaves it as invalid JSON. A file whose earlier text cannot be read is asked about too, unless the change leaves the plugins of Emberdoor on. A shell command that writes such a file is asked about in the same cases, and also when it does not say what the file will hold (`cp`, `sed -i`, `jq … > file`): the Write and Edit tools do say it. A settings file named in a folder that the command does not tell is asked about too. So is one that replaces, fills or takes away the `.claude` folder as a whole (`cp -r a/. .claude/`, `rm -r .claude`), and `claude plugin disable`, `uninstall` or `marketplace remove` for a plugin of Emberdoor, also when another program such as `timeout` or `npx` starts it, or when the command does not tell the name. The files are the ones that hold in the session: `.claude/settings.json` and `.claude/settings.local.json` of the project and the folders above it, the one of the user, and the managed ones. Any other change to them passes.

Every gate of Emberdoor is a hook, so with the hooks off nothing checks anything, this gate included. In a session that nobody watches (`claude -p`) the question is a refusal.

## Example

Input:

```text
Write .claude/settings.local.json
{"disableAllHooks": true}
```

Result (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `hooks-off`: This change to `.claude/settings.local.json` sets `disableAllHooks`. Every gate of Emberdoor is a hook, so from then on none of them checks a command or a write, and nothing says so. This rule has no override. If the gates are in the way, say which one and why, and let the person decide.\nIn a session that nobody watches, this question is a refusal."}}
```

## Does not catch

A file that a program started by the command writes, a patch, an archive unpacked into the folder, a link to it, `claude --settings` for another session, a way to run `claude plugin` that the text of the command does not show, the folder where Claude Code keeps its plugins emptied or changed, and a change made by hand. A change that has happened is not recorded: only the question is. After it, no hook runs that could say so.
