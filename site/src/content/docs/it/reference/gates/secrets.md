---
title: secrets
description: "Nega una Write, Edit o NotebookEdit con una credenziale in uno di dieci formati, e un comando di shell che ne scrive una in linea in un file."
sidebar:
  order: 14
last_reviewed: "2027-01-01"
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
| `aws-access-key` (AWS access key id) | `/AKIA[0-9A-Z]{16}(?![0-9A-Z])/` |
| `aws-secret-key` (AWS secret access key) | `/\b[Aa][Ww][Ss]_[Ss][Ee][Cc][Rr][Ee][Tt]_[Aa][Cc][Cc][Ee][Ss][Ss]_[Kk][Ee][Yy]\s*[:=]\s*["']?[A-Za-z0-9/+=]{40,}\|[Ss][Ee][Cc][Rr][Ee][Tt][_-]?(?:[Aa][Cc][Cc][Ee][Ss][Ss][_-]?)?[Kk][Ee][Yy](?:\\{0,16}["'\x60])?\]?(?:\s\|\\{1,16}[nrt])*(?:(?:=>\|:=\|[:=>,])(?:(?:\s\|\\{1,16}[nrt])\|[{[(=-])*(?:(?:\\{0,16}["'\x60])?[A-Za-z_]{1,20}(?:\\{0,16}["'\x60])?(?:\s\|\\{1,16}[nrt]){0,8}[:=](?:\s\|\\{1,16}[nrt]){0,8})?\|,?(?:\\{0,16}["'\x60])?[Vv][Aa][Ll][Uu][Ee](?:\\{0,16}["'\x60])?(?:\s\|\\{1,16}[nrt]){0,8}[:=](?:\s\|\\{1,16}[nrt]){0,8}\|(?<=[ \t]))(?:\\{0,16}["'\x60]\|\\{1,16}(?:x[0-9A-Fa-f]{2}\|u[0-9A-Fa-f]{4}\|[A-Za-z0-9])\|\s){0,8}(?=(?:[a-z0-9/+]\|\\{1,16}\/){0,39}[A-Z])(?=(?:[A-Z0-9/+]\|\\{1,16}\/){0,39}[a-z])(?=(?:[A-Za-z/]\|\\{1,16}\/){0,39}[0-9+])(?:[A-Za-z0-9/+]\|\\{1,16}\/){40}(?![A-Za-z0-9/+=]\|\\{1,16}\/)/` |
| `github-token` (GitHub token) | `/gh[pousr]_[A-Za-z0-9]{36,}\|github_pat_(?:(?<=\bgithub_pat_)\|(?=[a-z_]{0,39}[0-9A-Z]))[A-Za-z0-9_]{40,}/` |
| `anthropic-key` (Anthropic API key) | `/sk-ant-[A-Za-z0-9_-]{20,}\b/` |
| `openai-key` (OpenAI-style API key) | `/sk-(?:(?:proj\|svcacct\|admin)-[A-Za-z0-9_-]{20,}\b\|[A-Za-z0-9]{32,})/` |
| `stripe-key` (Stripe secret key) | `/(?:sk\|rk)_(?:live\|test)_[A-Za-z0-9]{16,}/` |
| `slack-token` (Slack token) | `/xox[baprs]-[A-Za-z0-9-]{9,}[A-Za-z0-9]/` |
| `private-key` (private key block) | `/-----BEGIN (RSA \|EC \|OPENSSH \|PGP )?PRIVATE KEY-----/` |
| `jwt` (JWT) | `/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/` |
| `connection-string` (database URL with inline password) | `/(postgres(ql)?\|mysql\|mongodb(\+srv)?):(?:\\{0,16}\/){2}[^\s:@/]+:[^\s:@/]+@/` |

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

Una credenziale in un altro formato, un segreto diviso su due scritture, una chiave fatta di un nome e di un valore breve. Esclusi di proposito: i file che terminano con `.example`, `.sample` o `.template`, e nient'altro per percorso (nessuna cartella è esente); i tre valori di documentazione AWS `AKIAIOSFODNN7EXAMPLE`, `AKIAI44QH8DHBEXAMPLE` e `wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY` (quindi non dimostrano mai il gate). Nell'indirizzo di un database, un segnaposto che è l'intera password: `REDACTED` (anche tra `[ ]` o `< >`), lettere tra parentesi angolari come `<your-password>`, `${NAME}`, e un `$NAME` in maiuscolo che dice che cosa contiene, come `$DB_PASSWORD`. Una password che ne contiene soltanto uno viene ancora rifiutata. Rimuovere un segreto passa, perché `old_string` non viene scansionato. Non c'è override: usa un valore palesemente falso come `REDACTED`, o un file `.example`. `secretScan: false` in `.emberdoor/config.json` li spegne tutti e dieci. In un comando di shell, il contenuto che non sta sulla riga di comando non viene analizzato: il contenuto tenuto in una variabile (`echo "$CONTENT" > file`) o copiato da un altro file (`cat secrets.txt > file`), una scrittura dentro il codice in linea di un altro programma (`python3 -c`, `node -e`, `awk`), e tutto ciò che scrive un processo figlio (`npm install`, uno script, `make`, un interprete che esegue un file). Una credenziale sulla riga di comando di un programma (`psql "postgres://…" > out.txt`) non è contenuto scritto in un file e non viene analizzata.
