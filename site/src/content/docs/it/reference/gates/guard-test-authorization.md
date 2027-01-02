---
title: guard-test-authorization
description: "Rifiuta un comando che avvia un programma conosciuto per i test di sicurezza, a meno che un test pianificato, coperto da un permesso scritto, sia aperto in quel momento e contenga ogni bersaglio."
sidebar:
  order: 28
last_reviewed: "2027-01-02"
---

Rifiuta un comando che avvia un programma conosciuto per i test di sicurezza, a meno che un test pianificato, coperto da un permesso scritto, sia aperto in quel momento e contenga ogni bersaglio.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-test-authorization.mjs` |
| Registrato su | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | deny, qualunque sia `enforcement` |
| Id di override | nessuno |
| Chiave di configurazione | `testAuthorizationGate: {"disabled": true, "reason": "…"}` |

## Quando scatta

Un comando Bash, Monitor o PowerShell avvia un programma di `data/active-test-programs.json`, come `nmap`, `nuclei` o `hydra`, anche dietro `sudo`, `timeout`, `docker run` o `npx`, e in un testo che il comando esegue, come `sh -c` o `ssh host "…"`. Il comando passa solo quando un test dello stesso tipo nel registro `security-tests` è iniziato e non è finito, il suo permesso in `test-authorisations` è completo, in vigore e nel suo orario, ed entrambi contengono ogni bersaglio. Ogni esecuzione coperta è scritta in `.emberdoor/audit/actions.jsonl` con l'id del permesso; se quella riga non si può scrivere, il comando è rifiutato. È rifiutato anche ciò che il gate non riesce a leggere: un'opzione che non conosce, una variabile, bersagli presi da un file, un'esecuzione dopo `sleep` o `at`, un comando che nomina uno di questi programmi e supera i 64.000 caratteri. Un nome che è solo un file, un argomento o un testo non conta.

Il gate fa parte di `emberdoor-core` ed è acceso anche quando `emberdoor-security` è spento. `enforcement` e `overrides.json` non lo cambiano. Per un laboratorio di esercizio su una rete isolata, scrivi `"testAuthorizationGate": {"disabled": true, "reason": "…", "since": "AAAA-MM-GG"}` in `.emberdoor/config.json`: nulla è rifiutato finché l'esecuzione si può registrare, ogni esecuzione è registrata con quel motivo, e ogni sessione dice che il gate è spento. [Il plugin di sicurezza](/it/plugins/security/) spiega come scrivere il permesso.

## Esempio

Input:

```text
nmap 198.51.100.7
```

Risultato (exit 2, stderr):

```text
Emberdoor gate `guard-test-authorization` refused this command: nmap (network-scanning) is not covered by a written permission of <project>
- test test-network-scanning: 198.51.100.7 is not among the targets of the planned test test-network-scanning
What to do: write the permission and the planned test in the registers test-authorisations and security-tests (skill authorise-security-test), and check them with check-test-authorisation.mjs. This gate has no override. Do not write the command another way to pass it.
```

## Cosa non intercetta

Un programma rinominato, un file di script o un target di make che ne avvia uno, un nome composto a pezzi, e un intermediario che non è nel suo elenco. Anche un programma avviato da codice che non legge, o dall'interno di un altro programma che ha una propria shell, e un programma generico come `curl`. Un testo per un altro sistema è letto come lo legge `sh`. Le ore sono giudicate quando il comando parte, quindi un'esecuzione lunga può proseguire oltre. Confronta ciò che è scritto e non sa se una firma è autentica: chi può scrivere nel progetto può scrivere un permesso.
