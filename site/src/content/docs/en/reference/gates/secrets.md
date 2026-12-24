---
title: secrets
description: "Denies a Write, Edit or NotebookEdit whose text contains a credential in one of ten formats, and a shell command that writes such a credential inline to a file."
sidebar:
  order: 14
last_reviewed: "2026-12-24"
---

Denies a Write, Edit or NotebookEdit whose text contains a credential in one of ten formats, and a shell command that writes such a credential inline to a file.

## At a glance

| | |
|---|---|
| Hook script | `guard-write.mjs`, `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s); `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | deny at `gate` and at `warn` |
| Override id | none |
| Config switch | `secretScan: false` |

## When it fires

Every top-level string field of `tool_input` except the path fields and `old_string`, plus every `edits[].` string (at most 1000), is matched against the ten patterns. The metric gate id is `secret:<detector id>`. `guard-bash.mjs` runs the same detectors, from the same rule list (`lib/write-rules.mjs`), on the content a Bash or PowerShell command writes inline: the arguments of `echo` and `printf`, a heredoc or here-string fed to `cat`, `tee` or a bare redirection, the script of `sed -i` or `perl -i`, and in PowerShell the arguments of the write cmdlets and a string or here-string at the head of a pipeline. That deny has no override either, at every enforcement level.

### Detectors

| Id | Pattern |
|---|---|
| `aws-access-key` (AWS access key id) | `/\bAKIA[0-9A-Z]{16}\b/` |
| `aws-secret-key` (AWS secret access key) | `/\baws_secret_access_key\s*[:=]\s*["']?[A-Za-z0-9/+=]{40,}/i` |
| `github-token` (GitHub token) | `/\b(?:gh[pousr]_[A-Za-z0-9]{36,}\|github_pat_[A-Za-z0-9_]{40,})\b/` |
| `anthropic-key` (Anthropic API key) | `/\bsk-ant-[A-Za-z0-9_-]{20,}\b/` |
| `openai-key` (OpenAI-style API key) | `/\bsk-(?:(?:proj\|svcacct\|admin)-[A-Za-z0-9_-]{20,}\|[A-Za-z0-9]{32,})\b/` |
| `stripe-key` (Stripe secret key) | `/\b(?:sk\|rk)_(?:live\|test)_[A-Za-z0-9]{16,}\b/` |
| `slack-token` (Slack token) | `/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/` |
| `private-key` (private key block) | `/-----BEGIN (RSA \|EC \|OPENSSH \|PGP )?PRIVATE KEY-----/` |
| `jwt` (JWT) | `/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/` |
| `connection-string` (database URL with inline password) | `/\b(postgres(ql)?\|mysql\|mongodb(\+srv)?):\/\/[^\s:@/]+:[^\s:@/]+@/` |

## Example

Input:

```text
Write config/aws.env containing AWS_ACCESS_KEY_ID=<AKIA + 16 uppercase letters, not the AWS documentation value>
```

Result (exit 2, stderr):

```text
Emberdoor blocked this write: it contains what looks like an AWS access key id.
Move the value to an environment variable or a secret manager and reference it by name.
If this is a placeholder, make it obviously fake (e.g. "REDACTED") or use a .example file.
```

## Does not catch

A credential in any other format, a secret split across two writes, and a key made of a name and a short value. Skipped on purpose: files ending `.example`, `.sample` or `.template`, and nothing else by path (no directory is exempt); the three AWS documentation values `AKIAIOSFODNN7EXAMPLE`, `AKIAI44QH8DHBEXAMPLE` and `wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY` (so they never demonstrate the gate). Removing a secret passes, since `old_string` is not scanned. There is no override: use an obviously fake value such as `REDACTED`, or a `.example` file. `secretScan: false` in `.emberdoor/config.json` turns all ten off. In a shell command, content that is not on the command line is not scanned: content held in a variable (`echo "$CONTENT" > file`) or copied from another file (`cat secrets.txt > file`), a write inside another program's inline code (`python3 -c`, `node -e`, `awk`), and anything a child process writes (`npm install`, a script, `make`, an interpreter running a file). A credential on a program's own command line (`psql "postgres://…" > out.txt`) is not content written to a file and is not scanned.
