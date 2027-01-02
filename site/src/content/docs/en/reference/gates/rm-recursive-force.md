---
title: rm-recursive-force
description: "Blocks rm carrying both a recursive and a force option."
sidebar:
  order: 3
last_reviewed: "2027-01-02"
---

Blocks `rm` carrying both a recursive and a force option.

## At a glance

| | |
|---|---|
| Hook script | `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | deny; at `warn` ask (a skill-injected command: deny) |
| Override id | `rm-recursive-force` in `.emberdoor/overrides.json`, with a reason and an expiry date |

## When it fires

Any `rm` segment with `-r`/`-R`/`--recursive` and `-f`/`--force`, in any order, in a cluster (`-rf`) or apart, even after the operands (`rm ./build -rf`). Wrappers like `sh -c "rm -rf /"` and `$(...)` are read too.

## Example

Input:

```text
rm -rf build dist
```

Result (exit 2, stderr):

```text
Emberdoor gate `rm-recursive-force` blocked this command.
Recursive forced delete. Delete specific paths, or move them to a scratch directory first.

If it is genuinely required, add an override to `.emberdoor/overrides.json`:
{"overrides":[{"gate":"rm-recursive-force","reason":"<why>","expires":"<YYYY-MM-DD>"}]}
```

## Does not catch

Deletes that use another tool (`find . -delete`, `rsync --delete`, `git rm -rf` is read as `git`, not `rm`), and `rm -r` without `-f`. In code given to another program (`python3 -c`, `node -e`, a heredoc it reads) a call that starts `rm` is seen, with its words in one text or in a list; one whose list is kept in a variable or put together while it runs is not, nor is code in a file.

**Heredoc bodies.** A heredoc body that is data is not read by this rule: `cat > notes.md <<'EOF'`, `cat <<'EOF' > file`, `tee file <<'EOF'`, a bare `> file <<'EOF'`, and a message built with `git commit -m "$(cat <<'EOF' … )"` or `gh pr create --body "$(cat <<'EOF' … )"`. This holds only when every heredoc is attached to `cat`, `tee` or a bare redirection and the whole Bash call has one of two shapes. A call that writes files: every command is one of `cat`, `tee`, `echo`, `printf`, `cd`, `pwd`, `ls`, `mkdir`, `touch`, `cp`, `mv`, `rm`, `chmod`, `wc`, `head`, `tail`, `true`, `false`, `:`, `test`, `[`, `sleep`, `date`, `basename`, `dirname`, and the call holds no `$( … )`. A call that builds a message: nothing is redirected to a file, and every command is one of `cat`, `echo`, `printf`, `cd`, `pwd`, `true`, `false`, `:`, `git add|commit|tag|status|diff|log|show|rev-parse|branch` or `gh issue|pr`. Where the body is written is still judged: by `protected-path`, by `emberdoor-config-write` and by the secret scan. In every other case the body is read as commands, as it was before: a heredoc fed to `bash`, `sh`, `zsh`, `ssh`, `sudo`, `python`, `node`, `psql`, `xargs`, `source` or any other program; a heredoc piped onward (`cat <<'EOF' | sh`); a heredoc inside `bash -c "$( … )"`, `eval "$( … )"` or the arguments of a command that acts on them (`rm $(cat <<'EOF' … )`); a script written and run in the same call (`cat > run.sh <<'EOF'` then `bash run.sh`), and a file written and committed in the same call (`git commit` runs hooks); a call that also holds a comment, a line that a backslash joins to the next one, a backtick, a variable assignment, a function, a process substitution, arithmetic, an expansion other than `$NAME` or `${NAME}` (`${VAR:-x}`, `$x[1]`), a bracket inside a word (`file[0-9].txt`), a control character or a no-break space, or a command that is not on the list (`sudo`, `env`, `time` and `{ … }` included); a delimiter that is not one plain word of letters, digits and underscores; a heredoc that is never terminated; and an unquoted delimiter (`<<EOF`) whose body holds a `$`, a backtick or a backslash, because the shell expands such a body. A body that is data can still be a script: `cat > .githooks/pre-commit <<'EOF'` writes a file that git, a shell or a later command may run, exactly as `echo … > file` and the Write tool can. This rule judges one command at a time and does not see that later run. To be asked about such a write, add the path (`.githooks/**`, a shell profile) to `protectedPaths`; neither is on the default list. PowerShell has no heredoc and is not affected.
