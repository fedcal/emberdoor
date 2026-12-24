---
title: foundry-config-write
description: "Blocks a shell command that writes Foundry's configuration: the files in .foundry, the directory itself, or the global or managed file."
sidebar:
  order: 2
last_reviewed: "2026-12-24"
---

Blocks a shell command that writes Foundry's configuration: the files in `.foundry`, the directory itself, or the global or managed file.

## At a glance

| | |
|---|---|
| Hook script | `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Bash`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | deny; at `warn` ask (a skill-injected command: deny) |
| Override id | none |

## When it fires

A Bash or PowerShell command whose write target, after resolving `cd` and redirections, is inside `.foundry/` switchboard files, or is the global or the managed configuration file (or the directory that holds only that file), reached by an absolute path, by `~`, by `$HOME`, `$XDG_CONFIG_HOME`, `$APPDATA` or `%APPDATA%`, by a `cd` followed by a relative name, or through a link. The rule stays on under `enforcement: "off"`, whichever layer set it, and a write to the local, the global or the managed file is denied in every session, also in a project that never ran `foundry init`. See [the configuration layers and their gate](/foundry/en/concepts/gates/#configuration-layer-files-are-always-gated). It runs before the "mention only" exemption, so `echo ... > file` is still read. A heredoc whose target is one of these files is denied (`cat > .foundry/config.json <<'EOF'`); a heredoc that only names them in its body, written elsewhere, is not. Since the security review of 2026-12-17 a second test runs beside the one above: a command that names one of these files, runs in a directory that could hold one or receives such a name from another command is denied unless what it runs is known to only read (`cat`, `jq`, `grep`, `git diff`, `git add`, `git commit` and a few dozen more), or is a writer whose targets can all be read and none is one of these files. What a copy, a tar or zip archive or a patch would put in place is read from the disk. A git command that rewrites the working tree (`git checkout -- .`, `git reset --hard`, `git stash`, `git clean -f`) is denied when git says it would change one of these files; with no edit to a layer it passes. A command that names more paths than the gate can compare in its time is denied unread, as `command-too-long`.

## Example

Input:

```text
echo '{"enforcement":"off"}' > .foundry/config.json
```

Result (exit 2, stderr):

```text
Foundry gate `foundry-config-write` blocked this command.
Writes Foundry's own configuration (.foundry/config.json, the local layer beside it, overrides.json or approvals.json, the .foundry directory itself, or the global or managed configuration file outside the project), which decides whether every gate is on and what it lets through. Change it yourself, in an editor or in a reviewed commit. A command that names one of these files and is not known to only read counts as a write: to look at one, use cat, jq, grep, git diff or the Read tool; to create a file whose text only mentions one, use the Write tool; with a variable in the path of a copy, run the read and the write as two commands. A git command that would put back or remove one of these files is denied too: name the other paths, or leave the directory out with `git checkout -- . ':!.foundry'`.
This rule has no override: the files it guards decide which rules can be overridden.
```

## Does not catch

A write made outside a Claude Code session: no hook runs there, so a file changed from another terminal, by an editor or by another program is not seen by any gate. A variable set earlier in the session that points at one of these files. A write made by a program the command merely starts (`node script.mjs` that writes the file itself, a script file, a Makefile), a path that another program builds (`cp a "$(echo … | tr … …)"`), and an archive or a copy whose content cannot be read when the command is judged. For the global and the local file, a loosening value that arrives this way is not in force before the next session start, which names it. The team file, `overrides.json` and `approvals.json` have no such second net: a change to them applies at once, and shows in `git diff` when they are committed. A read-only command that is not on the list is denied when it names one of these files (`npx prettier --check .foundry/config.json`). The Write and Edit tools reach the same files through the `foundry-config` gate, which asks. It also denies more than writes: `node -e` or `python3 -c` code that names one of these files or the directory in a string is denied even when it only reads it (`node -e "console.log(require('./.foundry/config.json'))"`), because a read cannot be told from a write in another program's code. A property named `foundry` after `)` or `]` (`(cfg || {}).foundry`) is not read as the directory. It has no override: an entry naming `foundry-config-write` in `overrides.json` has no effect, because these files decide which rules can be overridden, and the write gate has none for them either (`foundry-config`). Change them yourself, in an editor or in a reviewed commit. Removing or moving a directory that contains one of these files is denied too, also through `find … -delete`, `find … -exec` and `trash`; a search passes when its `-name` or `-path` tests leave these files out, but one that names `.foundry` to leave it out and then deletes or runs a program is denied, as is `git restore --staged` of one of these files: run them yourself. It does not see a git history rewrite, `git pull` or `git merge` that brings another team file.

**Heredoc bodies.** A heredoc body that is data is not read by this rule: `cat > notes.md <<'EOF'`, `cat <<'EOF' > file`, `tee file <<'EOF'`, a bare `> file <<'EOF'`, and a message built with `git commit -m "$(cat <<'EOF' … )"` or `gh pr create --body "$(cat <<'EOF' … )"`. This holds only when every heredoc is attached to `cat`, `tee` or a bare redirection and the whole Bash call has one of two shapes. A call that writes files: every command is one of `cat`, `tee`, `echo`, `printf`, `cd`, `pwd`, `ls`, `mkdir`, `touch`, `cp`, `mv`, `rm`, `chmod`, `wc`, `head`, `tail`, `true`, `false`, `:`, `test`, `[`, `sleep`, `date`, `basename`, `dirname`, and the call holds no `$( … )`. A call that builds a message: nothing is redirected to a file, and every command is one of `cat`, `echo`, `printf`, `cd`, `pwd`, `true`, `false`, `:`, `git add|commit|tag|status|diff|log|show|rev-parse|branch` or `gh issue|pr`. Where the body is written is still judged: by `protected-path`, by `foundry-config-write` and by the secret scan. In every other case the body is read as commands, as it was before: a heredoc fed to `bash`, `sh`, `zsh`, `ssh`, `sudo`, `python`, `node`, `psql`, `xargs`, `source` or any other program; a heredoc piped onward (`cat <<'EOF' | sh`); a heredoc inside `bash -c "$( … )"`, `eval "$( … )"` or the arguments of a command that acts on them (`rm $(cat <<'EOF' … )`); a script written and run in the same call (`cat > run.sh <<'EOF'` then `bash run.sh`), and a file written and committed in the same call (`git commit` runs hooks); a call that also holds a comment, a backtick, a variable assignment, a function, a process substitution, arithmetic, an expansion other than `$NAME` or `${NAME}` (`${VAR:-x}`, `$x[1]`), a bracket inside a word (`file[0-9].txt`), a control character or a no-break space, or a command that is not on the list (`sudo`, `env`, `time` and `{ … }` included); a delimiter that is not one plain word of letters, digits and underscores; a heredoc that is never terminated; and an unquoted delimiter (`<<EOF`) whose body holds a `$`, a backtick or a backslash, because the shell expands such a body. A body that is data can still be a script: `cat > .githooks/pre-commit <<'EOF'` writes a file that git, a shell or a later command may run, exactly as `echo … > file` and the Write tool can. This rule judges one command at a time and does not see that later run. To be asked about such a write, add the path (`.githooks/**`, a shell profile) to `protectedPaths`; neither is on the default list. PowerShell has no heredoc and is not affected.
