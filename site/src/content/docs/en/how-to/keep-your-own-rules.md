---
title: Enforce rules of your own
description: Turn a rule you wrote in CLAUDE.md into one that the gates apply, with your own message, and see which of your rules can never be enforced.
sidebar:
  order: 3
last_reviewed: "2026-12-31"
---

Use this page when Claude keeps breaking a rule that you wrote down, such as "never edit `generated/`".
You put the rule in a file as data, and the write gate and the shell gate apply it. You write no hook.

Prerequisites: a project with `.emberdoor/` (run `emberdoor init`), and a text editor.

## See which rules are enforced now

```bash
emberdoor rules audit
```

The command reads the `CLAUDE.md` files that Claude Code loads for this project. It puts each rule it finds in one of three lists:

| List | What it means |
|---|---|
| Enforced by a gate | The one call that was tried for this rule is stopped or asked about. The gate is named |
| A hook could enforce it, and none does | A rule of your own can match it. The kind of rule is named |
| It names no file, command or text that a hook could look for | It stays a request to the model |

The exit code is `0` when no rule is in the second list, `1` when one is, and `2` when nothing could be measured.
No model is called. Rules are found by patterns, in English and Italian, so a sentence can be in the wrong list: read them.

## Write a rule

1. Print an example and save it as `.emberdoor/rules.json`:

   ```bash
   emberdoor rules example
   ```

   If you ask Claude to save it, Claude Code asks you to confirm the edit. Through a shell command it is refused.

2. Keep the rules you need. This one stops writes under `generated/`:

   ```json
   {
     "schema": "rules.v1",
     "rules": [
       {
         "id": "no-generated-edits",
         "kind": "path",
         "action": "block",
         "paths": ["generated/**"],
         "message": "Files under generated/ are written by the build. Change the source and run the build.",
         "reason": "A hand edit is lost at the next build.",
         "examples": { "stops": ["generated/client.ts"], "passes": ["src/client.ts"] }
       }
     ]
   }
   ```

3. Check that each rule does what its examples say:

   ```bash
   emberdoor rules check
   ```

There are four kinds of rule:

| `kind` | What it matches | Needs |
|---|---|---|
| `path` | A write to a file | `paths` |
| `command` | The text of a shell command | `pattern` |
| `content` | The text that a write adds | `pattern`, and `paths` if you want to limit it |
| `mode` | Every file write while a work mode is on, such as `review` | `mode`. The mode is on when the file has `"mode": "review"` at the top |

`"action": "block"` stops the call. `"warn"` lets it run and gives Claude your message. `expires` is the last day a rule applies.
A rule can only stop or warn: none can allow what a built-in gate stops. The globs of `paths` start at the project folder. One that
cannot match there, such as `/etc/hosts` or `~/.claude/**`, is refused: for a file outside the project, use a
permission rule of Claude Code.

If the file cannot be read or one rule in it is wrong, the gates deny the call and say what is wrong. A pattern that takes too long
is stopped too: a `block` rule then blocks the call, and a `warn` rule reports it. `onTimeout` changes that for one rule.

`emberdoor gates report --rules` counts how often each rule fired. To let one call through, add an
[expiring override](/en/how-to/override-a-gate/#add-an-expiring-override) with the id `rule:<id>`.

## Install a pack of rules

A pack is a rules file with a name and a version, for example `"pack": { "name": "web-basics", "version": "1.0.0" }`.

```bash
emberdoor rules install web-basics.json
```

This adds its rules to the ones you keep for every project. With `--project` they go in this project's file.

- Two packs whose `paths` can name the same file are refused, with both names, and nothing is written. To keep both, make the rules of
  one your own: in the rules file, remove `pack` from each of its rules, and remove its entry from `packs`.
- A new version is installed when it only adds rules. If it drops or changes one, edit the file yourself.
- No command removes a pack. A person takes its rules out of the file, and its entry out of `packs`.

## Make a rule out of a correction

Emberdoor keeps the corrections you give Claude as candidates. List them:

```bash
emberdoor rules promote
```

Then draft one rule in a file of its own, with an example that it stops and one that it lets pass, and join the two:

```bash
emberdoor rules promote c-0123456789ab --rule rule.json --accepted-by "Your name"
```

The command runs the examples and prints the rule with the candidate, your name and the date. It writes nothing. The rule
holds when it is in `.emberdoor/rules.json`, and confirming that edit is how you accept it.

## Commit messages

One check needs no rule. When the subject of a commit does not follow
[Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), the commit runs and Claude is told. In `.emberdoor/config.json`,
`"commitMessage": "deny"` refuses the commit and `"commitMessage": "off"` switches the check off.

## What a rule of yours cannot do

**It is a pattern match, and can be evaded in the same ways as the built-in gates.** A rule reads the call that Claude makes. It
does not see what a script or a program writes, nor a command that is put together while it runs. A rule against `npm publish` does not
stop `npm run release` when that script publishes. For isolation, use a container or a virtual machine.

**A repository brings its own rules.** The rules file of a repository applies the first time you open it, with no question, and its
messages reach Claude word for word. Someone who wants to mislead Claude can write in such a message. Read `.emberdoor/`
before you work in a repository you do not trust. A rule there can
only stop a call or add a note to it. It cannot release a rule you keep for every project: yours are read first, with a time limit of their
own, and their notes come first. Claude gets at most 10 notes for one call, and is told how many more there are.

Both are on the [limits page](/en/start/limits/#the-limits-in-short), as limits 1 and 22.
