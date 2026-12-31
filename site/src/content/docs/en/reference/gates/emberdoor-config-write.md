---
title: emberdoor-config-write
description: "Blocks a shell command that writes Emberdoor's own files: .emberdoor/config.json, overrides.json, approvals.json, decisions.jsonl, or the .emberdoor directory."
sidebar:
  order: 2
last_reviewed: "2026-12-31"
---

Blocks a shell command that writes Emberdoor's own files: `.emberdoor/config.json`, `overrides.json`, `approvals.json`, `decisions.jsonl`, or the `.emberdoor` directory.

## At a glance

| | |
|---|---|
| Hook script | `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | deny; at `warn` ask (a skill-injected command: deny) |
| Override id | none |

## When it fires

A Bash or PowerShell command whose write target, after resolving `cd` and redirections, is inside `.emberdoor/` switchboard files. It runs before the "mention only" exemption, so `echo ... > file` is still read. A heredoc whose target is one of these files is denied (`cat > .emberdoor/config.json <<'EOF'`); a heredoc that only names them in its body, written elsewhere, is not. A command that names one of these files, or the directory itself, is also denied when the gate cannot prove that it only reads them: it must be a plain command such as `cat`, `grep`, `jq`, `ls` or `git diff`, with its options spelled out. The rest of the call may do other work, for example `npm test`, as long as the name does not reach another command and the gate can read all of it: it does not read, for example, a `$(( … ))` or a backtick. Beside a command that names these files, a target with a variable in it is denied, unless the command itself sets the variable and the target is another file with each value that it sets, and with none. The gate does not know what a variable held before the command. Some honest commands stay denied for that reason: write the target out, or run the two commands in separate calls. A read inside a double-quoted `$(…)` passes when every command of the call only reads: not beside `cp`, `mkdir`, `tar` or `git commit`. A text that names the file and is saved in a document such as `notes.md` passes; a program that names it, written and started in the same call, does not.

## Example

Input:

```text
echo '{"enforcement":"off"}' > .emberdoor/config.json
```

Result (exit 2, stderr):

```text
Emberdoor gate `emberdoor-config-write` blocked this command.
This command writes Emberdoor's own configuration (.emberdoor/config.json, overrides.json or approvals.json, or the .emberdoor directory itself), or the gate cannot prove that it does not, so a harmless command can be refused too. Create or edit an ordinary file whose text names these files with the Write or Edit tool; for an issue, a pull request or a commit, put the text in such a file and pass --body-file, or -F to git commit. The configuration decides whether every gate is on, so a person changes it, in an editor or in a reviewed commit. .emberdoor/decisions.jsonl is refused in the same way: only a person's own command writes it. To read one of these files, use the Read tool, or a plain `cat` in a command of its own; the same holds for a folder whose name only ends in `.emberdoor`. To move or remove a copy such as `config.json.bak`, do it in a call of its own, without another program.
This rule has no override: the files it guards decide which rules can be overridden.
```

## Does not catch

A write made by a program the command merely starts (`node script.mjs` that writes the file itself). The Write and Edit tools reach the same files through the `emberdoor-config` gate, which asks. It also denies more than writes: `node -e` or `python3 -c` code that names one of these files or the directory in a string is denied even when it only reads it (`node -e "console.log(require('./.emberdoor/config.json'))"`), because a read cannot be told from a write in another program's code. A property named `emberdoor` after `)` or `]` (`(cfg || {}).emberdoor`) is not read as the directory. It has no override: an entry naming `emberdoor-config-write` in `overrides.json` has no effect, because these files decide which rules can be overridden, and the write gate has none for them either (`emberdoor-config`). Change them yourself, in an editor or in a reviewed commit. It does not see a command that deletes, moves or rewrites a directory that CONTAINS `.emberdoor` without naming it: `rm -r` of the project root or of an ancestor (`rm -rf` of one, once `rm-recursive-force` is overridden), `find . -delete`, `git clean -fdx` with no path, `git checkout -- .`, `git stash -u`, `git reset --hard` to another commit, a history rewrite, or moving the project directory.

**Heredoc bodies.** A heredoc body that is data is not read by this rule: `cat > notes.md <<'EOF'`, `cat <<'EOF' > file`, `tee file <<'EOF'`, a bare `> file <<'EOF'`, and a message built with `git commit -m "$(cat <<'EOF' … )"` or `gh pr create --body "$(cat <<'EOF' … )"`. This holds only when every heredoc is attached to `cat`, `tee` or a bare redirection and the whole Bash call has one of two shapes. A call that writes files: every command is one of `cat`, `tee`, `echo`, `printf`, `cd`, `pwd`, `ls`, `mkdir`, `touch`, `cp`, `mv`, `rm`, `chmod`, `wc`, `head`, `tail`, `true`, `false`, `:`, `test`, `[`, `sleep`, `date`, `basename`, `dirname`, and the call holds no `$( … )`. A call that builds a message: nothing is redirected to a file, and every command is one of `cat`, `echo`, `printf`, `cd`, `pwd`, `true`, `false`, `:`, `git add|commit|tag|status|diff|log|show|rev-parse|branch` or `gh issue|pr`. Where the body is written is still judged: by `protected-path`, by `emberdoor-config-write` and by the secret scan. In every other case the body is read as commands, as it was before: a heredoc fed to `bash`, `sh`, `zsh`, `ssh`, `sudo`, `python`, `node`, `psql`, `xargs`, `source` or any other program; a heredoc piped onward (`cat <<'EOF' | sh`); a heredoc inside `bash -c "$( … )"`, `eval "$( … )"` or the arguments of a command that acts on them (`rm $(cat <<'EOF' … )`); a script written and run in the same call (`cat > run.sh <<'EOF'` then `bash run.sh`), and a file written and committed in the same call (`git commit` runs hooks); a call that also holds a comment, a line that a backslash joins to the next one, a backtick, a variable assignment, a function, a process substitution, arithmetic, an expansion other than `$NAME` or `${NAME}` (`${VAR:-x}`, `$x[1]`), a bracket inside a word (`file[0-9].txt`), a control character or a no-break space, or a command that is not on the list (`sudo`, `env`, `time` and `{ … }` included); a delimiter that is not one plain word of letters, digits and underscores; a heredoc that is never terminated; and an unquoted delimiter (`<<EOF`) whose body holds a `$`, a backtick or a backslash, because the shell expands such a body. A body that is data can still be a script: `cat > .githooks/pre-commit <<'EOF'` writes a file that git, a shell or a later command may run, exactly as `echo … > file` and the Write tool can. This rule judges one command at a time and does not see that later run. To be asked about such a write, add the path (`.githooks/**`, a shell profile) to `protectedPaths`; neither is on the default list. PowerShell has no heredoc and is not affected.
