---
title: secrets
description: "Nega una Write, Edit o NotebookEdit con una credenziale in uno di dieci formati, e un comando di shell che ne scrive una in linea in un file."
sidebar:
  order: 14
last_reviewed: "2026-12-25"
---

Nega una Write, Edit o NotebookEdit con una credenziale in uno di dieci formati, e un comando di shell che ne scrive una in linea in un file.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-write.mjs`, `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s); `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | deny con `gate` e con `warn` |
| Id di override | nessuno |
| Chiave di configurazione | `secretScan: false` |

## Quando scatta

Ogni campo stringa di primo livello di `tool_input`, esclusi i campi di percorso e `old_string`, più ogni stringa di `edits[].` (al massimo 1000), viene confrontato con i dieci pattern. L'id del gate nella metrica è `secret:<id del rilevatore>`. `guard-bash.mjs` esegue gli stessi rilevatori, dallo stesso elenco di regole (`lib/write-rules.mjs`), sul contenuto che un comando Bash o PowerShell scrive in linea: gli argomenti di `echo` e `printf`, un heredoc o una here-string passati a `cat`, `tee` o a una redirezione senza comando, lo script di `sed -i` o `perl -i`, e in PowerShell gli argomenti dei cmdlet di scrittura e una stringa o here-string in testa a una pipeline. Anche questo diniego non ha override, a ogni livello di enforcement.

### Rilevatori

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

## Esempio

Input:

```text
Write config/aws.env containing AWS_ACCESS_KEY_ID=<AKIA + 16 uppercase letters, not the AWS documentation value>
```

Risultato (exit 2, stderr):

```text
Emberdoor blocked this write: it contains what looks like an AWS access key id.
Move the value to an environment variable or a secret manager and reference it by name.
If this is a placeholder, make it obviously fake (e.g. "REDACTED") or use a .example file.
```

## Cosa non intercetta

Una credenziale in un altro formato, un segreto diviso su due scritture, una chiave fatta di un nome e di un valore breve. Esclusi di proposito: i file che terminano con `.example`, `.sample` o `.template`, e nient'altro per percorso (nessuna cartella è esente); i tre valori di documentazione AWS `AKIAIOSFODNN7EXAMPLE`, `AKIAI44QH8DHBEXAMPLE` e `wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY` (quindi non dimostrano mai il gate). Rimuovere un segreto passa, perché `old_string` non viene scansionato. Non c'è override: usa un valore palesemente falso come `REDACTED`, o un file `.example`. `secretScan: false` in `.emberdoor/config.json` li spegne tutti e dieci. In un comando di shell, il contenuto che non sta sulla riga di comando non viene analizzato: il contenuto tenuto in una variabile (`echo "$CONTENT" > file`) o copiato da un altro file (`cat secrets.txt > file`), una scrittura dentro il codice in linea di un altro programma (`python3 -c`, `node -e`, `awk`), e tutto ciò che scrive un processo figlio (`npm install`, uno script, `make`, un interprete che esegue un file). Una credenziale sulla riga di comando di un programma (`psql "postgres://…" > out.txt`) non è contenuto scritto in un file e non viene analizzata.
