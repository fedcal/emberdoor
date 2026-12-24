---
title: "Collegare Slack"
description: "Decidere quali eventi meritano un messaggio Slack, progettarlo e pubblicarlo con una tua app Slack."
sidebar:
  order: 4
  label: "Slack"
last_reviewed: "2026-12-24"
---

Decidere quali eventi meritano un messaggio Slack, progettarlo e pubblicarlo con una tua app Slack.

## Cosa può fare Emberdoor

- Progettare canali, regole su cosa pubblicare e struttura dei messaggi (`/emberdoor-pmo:slack-workflow`).
- Pubblicare un messaggio in un canale che indichi tu.
- Misurare quanto è rumoroso un canale, se concedi l'accesso alla cronologia solo per quell'analisi.

## Cosa non può fare

- Funzionare da solo, senza una sessione di Claude Code, o reagire agli eventi della piattaforma.
- Ricevere comandi o clic sui pulsanti da Slack: Emberdoor non contiene il codice di un'app Slack.

## Come si collega

- **API**: Slack Web API, chiamata con curl e con il bot token di un'app creata da te.
- **MCP**: Slack offre un server MCP per Claude Code (plugin slack), che un amministratore del workspace deve approvare. Il gate dei connettori si applica ai suoi strumenti.

## Prima di iniziare

Se hai aggiunto il marketplace quando il progetto si chiamava Foundry, scrivi `@foundry` dove un comando qui sotto dice `@emberdoor`: [perché](/it/start/upgrade/).

- Emberdoor aggiunto al tuo progetto, con questi plugin installati e abilitati. Ognuno si installa spento finché non lo abiliti. [Aggiungere Emberdoor a un progetto esistente](/it/integrations/add-to-existing-project/).

  ```text title="Prompt di Claude Code"
  /plugin install emberdoor-pmo@emberdoor
  /plugin enable emberdoor-pmo@emberdoor
  /reload-plugins
  ```

  Per vedere che ci sono, esegui l'ultima riga in un terminale: ogni plugin deve risultare abilitato.

  ```bash title="Terminale"
  claude plugin list
  ```

- Un workspace Slack in cui puoi creare e installare app, o un amministratore che approvi la tua.
- curl, incluso in macOS e nella maggior parte dei sistemi Linux. I passaggi per Windows usano PowerShell. Per vedere che c'è: `curl --version`.
- Su Windows, PowerShell 7.1 o successivo, necessario per digitare il token senza mostrarlo. Per vedere che c'è: `$PSVersionTable.PSVersion`.

## Permessi

| Permesso | Perché |
|---|---|
| `chat:write` | Pubblicare messaggi nei canali di cui l'app è membro. |
| `channels:read` | Trovare un canale pubblico per nome. |
| `channels:history` | Solo per un'analisi del rumore di durata limitata: legge ciò che le persone hanno scritto. Rimuovilo dopo. |

Leggi [dove va un token](/it/integrations/#dove-va-un-token) prima di crearne uno.

## Passaggi

1. Apri `api.slack.com/apps` e seleziona Create New App, poi Pick features e Continue. Dai un nome all'app e scegli il workspace, poi seleziona Continue fino alla pagina di riepilogo e Create. Se una finestra dice che l'app non può ancora fare nulla, seleziona Create Anyway. Fonte: [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/).

2. In OAuth & Permissions, sotto Scopes e Bot Token Scopes, usa Add an OAuth Scope per aggiungere chat:write e channels:read. Fonte: [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/).

3. Seleziona Install to Workspace, poi Allow. Il token compare nella pagina OAuth & Permissions, sotto OAuth Tokens. Fonte: [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/).

4. Aggiungi l'app a ogni canale in cui deve pubblicare: nel canale invia /invite @ seguito dal nome della tua app, per esempio `/invite @YourApp`. Un messaggio conferma l'aggiunta. Fonte: [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/).

5. Apri un terminale e vai nella cartella del progetto: un terminale nuovo si apre altrove, dove Emberdoor non è configurato e i gate tacciono. Esegui i passaggi seguenti in questa stessa finestra.

   ```bash title="Terminale"
   cd "/path/to/your/project"
   ```

6. Digita il bot token (inizia con `xoxb-`) a un prompt nascosto: esegui la riga, incolla il token e premi Invio. La prima riga è per macOS e Linux, la seconda per PowerShell su Windows. Fonte: [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host).

   ```bash title="Terminale (macOS, Linux)"
   read -rs SLACK_BOT_TOKEN && export SLACK_BOT_TOKEN
   ```

   ```powershell title="PowerShell (Windows, non provato)"
   $env:SLACK_BOT_TOKEN = Read-Host -MaskInput
   ```

7. Controlla ora il collegamento, in questa finestra e prima di avviare Claude Code.

   ```bash title="Terminale (macOS, Linux)"
   : "${SLACK_BOT_TOKEN:?not set}" && cfg=$(printf '%s' "$SLACK_BOT_TOKEN" | LC_ALL=C sed 's/[\\"]/\\&/g; s/.*/header = "Authorization: Bearer &"/') && printf '%s\n' "$cfg" | curl -sS --config - https://slack.com/api/auth.test
   ```

   ```powershell title="PowerShell (Windows, non provato)"
   Invoke-RestMethod -Uri https://slack.com/api/auth.test -Headers @{ Authorization = "Bearer $env:SLACK_BOT_TOKEN" }
   ```

   **Risposta attesa.** Un JSON con "ok": true e il tuo workspace in team. "ok": false con invalid\_auth o not\_authed indica un token errato o mancante. Prova solo che il token è valido: auth.test non richiede scope, quindi non mostra che l'app può pubblicare né che è nel canale. Fonte: [Slack API: auth.test](https://docs.slack.dev/reference/methods/auth.test), [PowerShell: Invoke-RestMethod](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/invoke-restmethod).

8. Avvia Claude Code da questa finestra e inizia dalla progettazione, senza pubblicare.

   ```bash title="Terminale"
   claude
   ```

   ```text title="Prompt di Claude Code"
   /emberdoor-pmo:slack-workflow --design --dry-run
   ```

## Scollegare e revocare

1. Rimuovi l'app: nome del workspace, Tools & settings, Manage apps, Installed Apps, la tua app, App Details, scheda Configuration, Remove App. Fonte: [Slack Help: remove apps](https://slack.com/help/articles/360003125231-Remove-apps-and-customized-integrations).

2. La sola revoca del token non disinstalla l'app. Rimuovi anche la variabile dal terminale. Fonte: [Slack API: auth.revoke](https://docs.slack.dev/reference/methods/auth.revoke).

   ```bash title="Terminale (macOS, Linux)"
   unset SLACK_BOT_TOKEN
   ```

   ```powershell title="PowerShell (Windows, non provato)"
   Remove-Item Env:SLACK_BOT_TOKEN
   ```

## Funzioni a pagamento

Il piano gratuito limita il numero di app aggiungibili e fin dove si vedono i messaggi; quelli più vecchi vengono poi eliminati.

**Se manca.** Slack quindi non è un archivio: conserva decisioni e cronologie degli incidenti anche altrove. Fonte: [Slack Help: limits of the free plan](https://slack.com/help/articles/115002422943-Feature-limitations-on-the-free-version-of-Slack).

## Errori comuni

| Cosa vedi | Cosa fare |
|---|---|
| not\_in\_channel | Aggiungi l'app al canale. |
| channel\_not\_found | Il valore del canale è errato, o l'app non vede quel canale. |
| missing\_scope | Aggiungi lo scope e reinstalla l'app. |
| Il comando riesce ma non compare nulla | Slack riporta gli errori dentro la risposta: leggi il campo ok. |

## Non verificato

- Nessun passaggio è stato eseguito su un account reale: comandi e nomi dei menu vengono dalle fonti.
- L'etichetta esatta del campo del token.
- I comandi PowerShell non sono stati eseguiti su Windows.

## Fonti

- [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/), letta il 2026-12-24
- [Slack API: auth.test](https://docs.slack.dev/reference/methods/auth.test), letta il 2026-12-24
- [Slack API: chat.postMessage](https://docs.slack.dev/reference/methods/chat.postMessage), letta il 2026-12-24
- [Slack API: auth.revoke](https://docs.slack.dev/reference/methods/auth.revoke), letta il 2026-12-24
- [Slack Help: remove apps](https://slack.com/help/articles/360003125231-Remove-apps-and-customized-integrations), letta il 2026-12-24
- [Slack Help: guide to apps](https://slack.com/help/articles/360001537467-Guide-to-apps-in-Slack), letta il 2026-12-24
- [Slack Help: limits of the free plan](https://slack.com/help/articles/115002422943-Feature-limitations-on-the-free-version-of-Slack), letta il 2026-12-24
- [Slack: connect the Slack MCP server to Claude](https://docs.slack.dev/ai/slack-mcp-server/connect-to-claude), letta il 2026-12-24
- [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host), letta il 2026-12-24
- [Claude Code: environment variables](https://code.claude.com/docs/en/env-vars), letta il 2026-12-24
- [PowerShell: Invoke-RestMethod](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/invoke-restmethod), letta il 2026-12-24

Emberdoor è un progetto indipendente. Non è un prodotto ufficiale dei fornitori citati qui, né è approvato da loro. Questa pagina è generata da `plugins/emberdoor-core/data/integrations.json`; non modificarla a mano.
