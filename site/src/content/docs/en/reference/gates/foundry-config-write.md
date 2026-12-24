---
title: foundry-config-write
description: "Blocks a shell command that writes Foundry's own configuration: .foundry/config.json, overrides.json, approvals.json, or the .foundry directory itself."
sidebar:
  order: 2
last_reviewed: "2026-12-24"
---

Blocks a shell command that writes Foundry's own configuration: `.foundry/config.json`, `overrides.json`, `approvals.json`, or the `.foundry` directory itself.

## At a glance

| | |
|---|---|
| Hook script | `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Bash`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | deny; at `warn` ask (a skill-injected command: deny) |
| Override id | none |

## When it fires

A Bash or PowerShell command whose write target, after resolving `cd` and redirections, is inside `.foundry/` switchboard files. It runs before the "mention only" exemption, so `echo ... > file` is still read. A heredoc whose target is one of these files is denied (`cat > .foundry/config.json <<'EOF'`); a heredoc that only names them in its body, written elsewhere, is not. In the same call only `echo` or `printf` of one quoted text, `grep` with common options and `gh issue create`, `comment` or `edit` may stand beside such a heredoc: `cat > FILE <<'END'` with a plain text file elsewhere as its target. That list is closed, so honest commands stay refused too: with `cd`, `mkdir`, `tee`, a pipe, a variable, `git commit` or a line continued with a backslash. Put the text in a file with the Write tool and pass `--body-file`, or `-F` to `git commit`. A command that names one of these files, or the directory itself, is also denied when the gate cannot prove that it only reads them: it must be a plain command such as `cat`, `grep`, `jq`, `ls` or `git diff`, with its options spelled out, and nothing the gate cannot read, such as a comment or a `$(( … ))`, may stand in the same call.

## Example

Input:

```text
echo '{"enforcement":"off"}' > .foundry/config.json
```

Result (exit 2, stderr):

```text
Foundry gate `foundry-config-write` blocked this command.
Writes Foundry's own configuration (.foundry/config.json, overrides.json or approvals.json, or the .foundry directory itself), which decides whether every gate is on and what it lets through. Change it yourself, in an editor or in a reviewed commit. A command that names these files passes only when the gate can prove that it just reads them, so an ordinary command can be refused too. To read one of these files, use the Read tool, or a plain `cat` in a command of its own. To create a file whose text mentions one, use the Write tool, which judges the real path. For an issue, a pull request or a commit, put the text in a file with the Write tool and pass --body-file, or -F to git commit. A script given to python3, node or a shell is code, and the gate cannot tell what it writes.
This rule has no override: the files it guards decide which rules can be overridden.
```

## Does not catch

A write made by a program the command merely starts (`node script.mjs` that writes the file itself). The Write and Edit tools reach the same files through the `foundry-config` gate, which asks. It also denies more than writes: `node -e` or `python3 -c` code that names one of these files or the directory in a string is denied even when it only reads it (`node -e "console.log(require('./.foundry/config.json'))"`), because a read cannot be told from a write in another program's code. A property named `foundry` after `)` or `]` (`(cfg || {}).foundry`) is not read as the directory. It has no override: an entry naming `foundry-config-write` in `overrides.json` has no effect, because these files decide which rules can be overridden, and the write gate has none for them either (`foundry-config`). Change them yourself, in an editor or in a reviewed commit. It does not see a command that deletes, moves or rewrites a directory that CONTAINS `.foundry` without naming it: `rm -r` of the project root or of an ancestor (`rm -rf` of one, once `rm-recursive-force` is overridden), `find . -delete`, `git clean -fdx` with no path, `git checkout -- .`, `git stash -u`, `git reset --hard` to another commit, a history rewrite, or moving the project directory.

**Heredoc bodies.** A heredoc body that is data is not read by this rule: `cat > notes.md <<'EOF'`, `cat <<'EOF' > file`, `tee file <<'EOF'`, a bare `> file <<'EOF'`, and a message built with `git commit -m "$(cat <<'EOF' … )"` or `gh pr create --body "$(cat <<'EOF' … )"`. This holds only when every heredoc is attached to `cat`, `tee` or a bare redirection and the whole Bash call has one of two shapes. A call that writes files: every command is one of `cat`, `tee`, `echo`, `printf`, `cd`, `pwd`, `ls`, `mkdir`, `touch`, `cp`, `mv`, `rm`, `chmod`, `wc`, `head`, `tail`, `true`, `false`, `:`, `test`, `[`, `sleep`, `date`, `basename`, `dirname`, and the call holds no `$( … )`. A call that builds a message: nothing is redirected to a file, and every command is one of `cat`, `echo`, `printf`, `cd`, `pwd`, `true`, `false`, `:`, `git add|commit|tag|status|diff|log|show|rev-parse|branch` or `gh issue|pr`. Where the body is written is still judged: by `protected-path`, by `foundry-config-write` and by the secret scan. In every other case the body is read as commands, as it was before: a heredoc fed to `bash`, `sh`, `zsh`, `ssh`, `sudo`, `python`, `node`, `psql`, `xargs`, `source` or any other program; a heredoc piped onward (`cat <<'EOF' | sh`); a heredoc inside `bash -c "$( … )"`, `eval "$( … )"` or the arguments of a command that acts on them (`rm $(cat <<'EOF' … )`); a script written and run in the same call (`cat > run.sh <<'EOF'` then `bash run.sh`), and a file written and committed in the same call (`git commit` runs hooks); a call that also holds a comment, a backtick, a variable assignment, a function, a process substitution, arithmetic, an expansion other than `$NAME` or `${NAME}` (`${VAR:-x}`, `$x[1]`), a bracket inside a word (`file[0-9].txt`), a control character or a no-break space, or a command that is not on the list (`sudo`, `env`, `time` and `{ … }` included); a delimiter that is not one plain word of letters, digits and underscores; a heredoc that is never terminated; and an unquoted delimiter (`<<EOF`) whose body holds a `$`, a backtick or a backslash, because the shell expands such a body. A body that is data can still be a script: `cat > .githooks/pre-commit <<'EOF'` writes a file that git, a shell or a later command may run, exactly as `echo … > file` and the Write tool can. This rule judges one command at a time and does not see that later run. To be asked about such a write, add the path (`.githooks/**`, a shell profile) to `protectedPaths`; neither is on the default list. PowerShell has no heredoc and is not affected.
