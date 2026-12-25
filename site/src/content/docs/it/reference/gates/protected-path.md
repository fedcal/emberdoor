---
title: protected-path
description: "Chiede conferma per scrivere su workflow CI, lockfile, migrazioni applicate o configurazioni di lint, formatter e coverage, da strumento file o da shell."
sidebar:
  order: 15
last_reviewed: "2026-12-25"
---

Chiede conferma per scrivere su workflow CI, lockfile, migrazioni applicate o configurazioni di lint, formatter e coverage, da strumento file o da shell.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-write.mjs`, `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s); `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | ask con `gate` e con `warn` |
| Id di override | `protected-path` in `.emberdoor/overrides.json`, con motivo e data di scadenza |
| Chiave di configurazione | `protectedPaths: []` |

## Quando scatta

Il percorso di destinazione, risolto rispetto a ogni radice `.emberdoor/` che governa e attraverso i symlink, corrisponde a un glob di `protectedPaths` in `.emberdoor/config.json`. Il confronto ignora le maiuscole su macOS e Windows. L'elenco predefinito è `DEFAULT_PROTECTED_PATHS` in `lib/emberdoor.mjs`: `.github/workflows/**`, `**/*.lock`, `package-lock.json`, `db/migrations/**`, i tre file `.emberdoor/*.json` dello switchboard e i file di configurazione di lint, formatter e soglie di coverage (`**/.eslintrc*`, `**/eslint.config.*`, `**/ruff.toml`, `**/.prettierrc*`, `**/biome.json`, `**/.coveragerc`, `**/jest.config.*`, `**/vitest.config.*` e altri). `guard-bash.mjs` applica la stessa regola, dallo stesso elenco (`lib/write-rules.mjs`), con lo stesso id di gate e lo stesso override, ai file che un comando Bash o PowerShell scrive: le destinazioni delle redirezioni (`>`, `>>`, `>|`, `&>`), di `tee`, `cp`, `mv`, `install`, `dd of=`, `sed -i`, `perl -i`, `truncate`, `rm`, `touch`, `curl -o` e dei cmdlet di scrittura di PowerShell. Una destinazione relativa è risolta rispetto alla directory di lavoro della sessione e a ogni `cd` che la precede; i glob sono espansi sui file presenti su disco e i gruppi di graffe testualmente. Il file dei tenant, `.emberdoor/delivery.json`, chiede sempre conferma e nessun override lo copre. Lo stesso vale per un comando che percorre le cartelle e cancella o scrive ciò che trova (`find … -delete`, `find … -exec`, `… | xargs`), quando i suoi test possono raggiungere quel file, e per una scrittura sotto la cartella di stato il cui nome di file si conosce solo quando il comando gira, a meno che ogni valore possibile sia noto e indichi un altro file, o che la parte nota mostri che è un altro file. Anche un comando che contiene più di quanto il gate può controllare chiede conferma, con o senza override. Un comando che una skill inietta mentre si carica non può chiedere conferma, quindi lì l'escalation è un diniego che lo dice, con l'override dove è previsto.

## Esempio

Input:

```text
Write .github/workflows/ci.yml
```

Risultato (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"`.github/workflows/ci.yml` matches the protected pattern `.github/workflows/**`.\nChanges here affect CI, dependency integrity, applied migrations or the checks that judge the code (lint, format, coverage thresholds). Confirm this is intended."}}
```

## Cosa non intercetta

Un `protectedPaths` in `config.json` sostituisce l'elenco predefinito, non lo estende. I manifest come `package.json` e `pyproject.toml` non sono elencati di proposito. Una scrittura da shell è giudicata solo quando la stringa del comando nomina la destinazione. Non sono giudicati: una scrittura fatta da un processo figlio (`npm install`, `make`, uno script, un interprete che esegue un file, un container), che nessun hook vede; una scrittura dentro il codice in linea di un altro programma (`python3 -c`, `node -e`, `awk`, `find -exec`, `xargs`, `eval`); una destinazione tenuta in una variabile o prodotta da un comando (`> "$OUT"`); i file non nominati (una copia ricorsiva, un archivio, una patch, la rinomina di una directory); e le forme PowerShell diverse dai cmdlet di scrittura e dalle redirezioni (`[IO.File]::WriteAllText(…)`, `Invoke-WebRequest -OutFile`). `mkdir` e `rmdir` non sono giudicati, e read-before-write non si applica alle scritture da shell. [Gate](/it/concepts/gates/) elenca ogni forma residua del corpus di test. Un file che viene eseguito più tardi è protetto solo se il suo percorso è nell'elenco: una cartella di hook di git (`.githooks/**`) e i profili di shell non sono nell'elenco predefinito, quindi una Write, un `echo` o un heredoc possono mettervi uno script senza conferma, e nessun gate vede l'esecuzione successiva. Aggiungi quei percorsi a `protectedPaths` (insieme ai predefiniti che vuoi tenere, perché la chiave sostituisce l'elenco).
