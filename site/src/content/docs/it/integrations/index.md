---
title: "Integrazioni"
description: "A quali piattaforme si collega Emberdoor, come, cosa esce dal computer, per quali chiamate chiede conferma e chi paga."
sidebar:
  order: 0
last_reviewed: "2026-12-24"
---

Sei nuovo? Prima [aggiungi Emberdoor al tuo progetto esistente](/it/integrations/add-to-existing-project/).

Emberdoor è un progetto indipendente. Non è un prodotto ufficiale dei fornitori citati qui, né è approvato da loro. Questa pagina è generata da `plugins/emberdoor-core/data/integrations.json`; non modificarla a mano.

## Parole usate qui

- Kernel: emberdoor-core, il plugin su cui si basano tutti gli altri.
- Gate: un controllo che gira prima di un'azione e può chiederti conferma o fermarla.
- Doctor: il comando che controlla l'installazione (emberdoor doctor).
- Scope: in Claude Code, dove è installato un plugin; su una piattaforma, un singolo permesso di un token.
- Headless: Claude Code eseguito senza interfaccia, con `claude -p`.
- Normalizzare: portare gli elementi di tracker diversi in una forma comune.
- Dry run (simulazione): stampare cosa verrebbe fatto, senza farlo.

## Cosa si collega a cosa

| Piattaforma | Si collega tramite | Cosa fa oggi Emberdoor |
|---|---|---|
| [GitHub](/it/integrations/github/) | CLI | Leggere le issue in un formato comune, impostare le regole del repository e smistare le segnalazioni, con gh, lo strumento a riga di comando di GitHub. |
| [Jira Cloud](/it/integrations/jira/) | API, MCP | Leggere un progetto Jira in un formato comune e configurarlo, tramite l'API REST di Jira con un tuo token API. |
| [Slack](/it/integrations/slack/) | API, MCP | Decidere quali eventi meritano un messaggio Slack, progettarlo e pubblicarlo con una tua app Slack. |
| [GitLab](/it/integrations/gitlab/) | CLI, MCP | Leggere le issue GitLab e la loro cronologia in un formato comune, con glab, lo strumento a riga di comando di GitLab. |
| [Linear](/it/integrations/linear/) | API, MCP | Leggere le issue Linear e la loro cronologia in un formato comune, tramite l'API di Linear con una tua chiave. |

## Non disponibile

Queste integrazioni non esistono ancora. Non ci sono passaggi da seguire. Vedi la [roadmap](/it/project/roadmap/).

- **Microsoft Teams**: Emberdoor non ha un'integrazione con Teams.
- **Azure DevOps**: Emberdoor non ha un'integrazione con Azure DevOps.
- **Ciclo di consegna automatico (dal ticket alla produzione)**: È accettato come obiettivo e non realizzato. Nulla in Emberdoor fa avanzare un'attività quando nessuna sessione è aperta.

## Cosa esce dal tuo computer

- Emberdoor non collega nulla da solo. Un collegamento esiste quando installi lo strumento di un fornitore o crei una credenziale, e Claude esegue un comando o chiama uno strumento che la usa.
- Queste chiamate partono dal tuo computer verso il fornitore. Ciò che scrivi (una issue, un messaggio, un'impostazione) resta lì secondo le regole del fornitore.
- Ciò che un comando stampa o uno strumento restituisce entra nella conversazione, quindi viene inviato al servizio che esegue il modello Claude. Non leggere in sessione dati che non devono arrivarci.

## Per quali chiamate Emberdoor chiede conferma

Il gate dei connettori di Emberdoor chiede conferma solo quando la chiamata passa da uno strumento MCP (un nome che inizia con `mcp__`). Dettagli: [connector](/it/reference/gates/connector/).

- Il gate funziona quando il progetto ha una cartella `.emberdoor`, e solo finché è acceso: enforcement impostato a off, o connectors.gate a false, lo spegne.
- I comandi eseguiti con gh, glab o curl non passano dal gate dei connettori. Se ti viene chiesta conferma dipende dai permessi di Claude Code. La maggior parte delle istruzioni di Emberdoor per le piattaforme usa questi comandi.
- Il gate chiede conferma anche per alcuni strumenti di sola lettura, perché decide in base al nome. Alcune azioni non annullabili sono etichettate solo come outward, ma la conferma viene chiesta. La issue #303 segue entrambi i casi.
- In modalità headless (`claude -p`) la conferma non può comparire, quindi per impostazione predefinita la chiamata è negata. Un host dei permessi o un hook PermissionRequest può approvarla; la modalità bypassPermissions non è stata misurata.

Esempi di nomi di strumenti MCP e come il gate li classifica oggi:

| Nome dello strumento | Classe | Emberdoor chiede |
|---|---|---|
| `mcp__github__list_issues` | `read` | no |
| `mcp__github__create_pull_request` | `outward` | sì |
| `mcp__github__delete_file` | `irreversible` | sì |
| `mcp__atlassian__createJiraIssue` | `outward` | sì |
| `mcp__slack__slack_send_message` | `outward` | sì |
| `mcp__slack__slack_read_channel` | `outward` | sì |
| `mcp__linear__list_issues` | `read` | no |
| `mcp__linear__save_issue` | `outward` | sì |
| `mcp__gitlab__create_merge_request` | `outward` | sì |

## Dove va un token

- Non incollare mai un token in una chat, in un file tracciato da git o in una riga di comando.
- Per uno strumento a riga di comando (gh, glab), usa il suo login: in modo predefinito conserva la credenziale nell'archivio credenziali del sistema operativo.
- Per un token letto da una variabile d'ambiente, digitalo a un prompt nascosto nel terminale da cui poi avvii Claude Code. Dura finché non chiudi quel terminale. La cronologia della shell conserva il comando, non il valore.
- Claude Code legge variabili anche dalla chiave env di `~/.claude/settings.json`, il tuo file personale. Il valore vi resta in chiaro. Non mettere mai un token in `.claude/settings.json` del progetto, che è condiviso.
- Claude Code avvia comandi, hook e server MCP locali con il tuo ambiente, quindi tutti possono leggere la variabile. Gli accessi di gh e glab sono usabili da qualsiasi comando, in ogni progetto e terminale, finché non li revochi.
- Nessun hook di Emberdoor impedisce a un comando di stampare un token. Una volta stampato, fa parte della conversazione: revocalo.
- Se imposti `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1`, Claude Code toglie le credenziali dall'ambiente dei comandi che avvia, e le guide che usano una variabile non funzionano. I token GitHub restano.
- Permessi minimi e vita breve per ogni token.

Fonte: [Claude Code: environment variables](https://code.claude.com/docs/en/env-vars), [Claude Code: hooks](https://code.claude.com/docs/en/hooks), [GitHub CLI: gh auth login](https://cli.github.com/manual/gh_auth_login), [GitLab CLI: glab auth login](https://docs.gitlab.com/cli/auth/login/), [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host).

## Chi paga

Emberdoor è software libero con licenza Apache-2.0. Non vende, non ospita e non rivende nulla. Account, piani, consumi su ogni piattaforma e accesso a Claude sono tuoi, e anche i relativi costi.
