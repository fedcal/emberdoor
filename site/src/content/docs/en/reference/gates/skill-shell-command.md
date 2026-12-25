---
title: skill-shell-command
description: "Applies the Bash rules to a shell command a skill injects while it loads."
sidebar:
  order: 12
last_reviewed: "2026-12-25"
---

Applies the Bash rules to a shell command a skill injects while it loads.

## At a glance

| | |
|---|---|
| Hook script | `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | deny at `gate` and at `warn` |
| Override id | same id as the rule that fired (`emberdoor-config-write` has none) |

## When it fires

On `PreSkillShellCommand` (Claude Code 2.1.332 and later), matcher `Bash` or `PowerShell`: the same script and rules as the PreToolUse gate, because PreToolUse never sees `` !`cmd` `` or a ```! block. The gate id in the metric and in the override is the rule that matched (for example `rm-recursive-force`); the message adds the skill name, cut to 80 characters of `[\w:.-]`.

## Example

Input:

```text
rm -rf build   (injected by skill "cleanup")
```

Result (exit 2, stderr):

```text
Emberdoor gate `rm-recursive-force` blocked a shell command that skill `cleanup` injected while loading.
Recursive forced delete. Delete specific paths, or move them to a scratch directory first.

If it is genuinely required, add an override to `.emberdoor/overrides.json`:
{"overrides":[{"gate":"rm-recursive-force","reason":"<why>","expires":"<YYYY-MM-DD>"}]}
```

## Does not catch

It can deny but never prompt: at `enforcement: "warn"` the rules would ask on PreToolUse, but here `ask` is treated as deny by Claude Code, so the message says it is a deny. Commands a skill runs later through the Bash tool go through the PreToolUse gate instead.

**Heredoc bodies.** A heredoc body that is data is not read by this rule: `cat > notes.md <<'EOF'`, `cat <<'EOF' > file`, `tee file <<'EOF'`, a bare `> file <<'EOF'`, and a message built with `git commit -m "$(cat <<'EOF' … )"` or `gh pr create --body "$(cat <<'EOF' … )"`. This holds only when every heredoc is attached to `cat`, `tee` or a bare redirection and the whole Bash call has one of two shapes. A call that writes files: every command is one of `cat`, `tee`, `echo`, `printf`, `cd`, `pwd`, `ls`, `mkdir`, `touch`, `cp`, `mv`, `rm`, `chmod`, `wc`, `head`, `tail`, `true`, `false`, `:`, `test`, `[`, `sleep`, `date`, `basename`, `dirname`, and the call holds no `$( … )`. A call that builds a message: nothing is redirected to a file, and every command is one of `cat`, `echo`, `printf`, `cd`, `pwd`, `true`, `false`, `:`, `git add|commit|tag|status|diff|log|show|rev-parse|branch` or `gh issue|pr`. Where the body is written is still judged: by `protected-path`, by `emberdoor-config-write` and by the secret scan. In every other case the body is read as commands, as it was before: a heredoc fed to `bash`, `sh`, `zsh`, `ssh`, `sudo`, `python`, `node`, `psql`, `xargs`, `source` or any other program; a heredoc piped onward (`cat <<'EOF' | sh`); a heredoc inside `bash -c "$( … )"`, `eval "$( … )"` or the arguments of a command that acts on them (`rm $(cat <<'EOF' … )`); a script written and run in the same call (`cat > run.sh <<'EOF'` then `bash run.sh`), and a file written and committed in the same call (`git commit` runs hooks); a call that also holds a comment, a line that a backslash joins to the next one, a backtick, a variable assignment, a function, a process substitution, arithmetic, an expansion other than `$NAME` or `${NAME}` (`${VAR:-x}`, `$x[1]`), a bracket inside a word (`file[0-9].txt`), a control character or a no-break space, or a command that is not on the list (`sudo`, `env`, `time` and `{ … }` included); a delimiter that is not one plain word of letters, digits and underscores; a heredoc that is never terminated; and an unquoted delimiter (`<<EOF`) whose body holds a `$`, a backtick or a backslash, because the shell expands such a body. A body that is data can still be a script: `cat > .githooks/pre-commit <<'EOF'` writes a file that git, a shell or a later command may run, exactly as `echo … > file` and the Write tool can. This rule judges one command at a time and does not see that later run. To be asked about such a write, add the path (`.githooks/**`, a shell profile) to `protectedPaths`; neither is on the default list. PowerShell has no heredoc and is not affected.
