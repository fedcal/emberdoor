---
title: "Collegare Slack"
description: "Decidere quali eventi meritano un messaggio Slack, progettarlo e pubblicarlo con una tua app Slack."
sidebar:
  order: 4
  label: "Slack"
last_reviewed: "2026-12-24"
---

Decidere quali eventi meritano un messaggio Slack, progettarlo e pubblicarlo con una tua app Slack.

## Cosa può fare Foundry

- Progettare canali, regole su cosa pubblicare e struttura dei messaggi (`/foundry-pmo:slack-workflow`).
- Pubblicare un messaggio in un canale che indichi tu.
- Misurare quanto è rumoroso un canale, se concedi l'accesso alla cronologia solo per quell'analisi.

## Cosa non può fare

- Funzionare da solo, senza una sessione di Claude Code, o reagire agli eventi della piattaforma.
- Ricevere comandi o clic sui pulsanti da Slack: Foundry non contiene il codice di un'app Slack.

## Come si collega

- **API**: Slack Web API, chiamata con curl e con il bot token di un'app creata da te.
- **MCP**: Slack offre un server MCP per Claude Code (plugin slack), che un amministratore del workspace deve approvare. Il gate dei connettori si applica ai suoi strumenti.

## Prima di iniziare

- Un workspace Slack in cui puoi creare e installare app, o un amministratore che approvi la tua.
- curl.

## Permessi

| Permesso | Perché |
|---|---|
| `chat:write` | Pubblicare messaggi nei canali di cui l'app è membro. |
| `channels:read` | Trovare un canale pubblico per nome. |
| `channels:history` | Solo per un'analisi del rumore a tempo: legge ciò che le persone hanno scritto. Rimuovilo dopo. |

Leggi [dove va un token](/foundry/it/integrations/#dove-va-un-token) prima di crearne uno.

## Passaggi

1. Crea un'app nelle impostazioni app di Slack: Create New App, poi segui le schermate fino a Create. Fonte: [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/).

2. In OAuth & Permissions, sotto Scopes e Bot Token Scopes, usa Add an OAuth Scope per aggiungere chat:write e channels:read. Fonte: [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/).

3. Seleziona Install to Workspace, poi Allow. Il token compare nella pagina OAuth & Permissions, sotto OAuth Tokens. Fonte: [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/).

4. In un terminale digita il bot token (inizia con `xoxb-`) a un prompt nascosto. Su Windows usa Read-Host -MaskInput. Fonte: [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host).

   ```bash title="Terminale"
   read -rs SLACK_BOT_TOKEN && export SLACK_BOT_TOKEN
   ```

5. Aggiungi l'app a ogni canale in cui deve pubblicare: clicca il nome del canale nell'intestazione, poi la scheda Agents & apps. Fonte: [Slack Help: guide to apps](https://slack.com/help/articles/360001537467-Guide-to-apps-in-Slack).

6. Avvia Claude Code da quel terminale e inizia dalla progettazione, senza pubblicare.

   ```bash title="Terminale"
   claude
   ```

   ```text title="Prompt di Claude Code"
   /foundry-pmo:slack-workflow --design --dry-run
   ```

## Controlla che funzioni

```bash title="Terminale"
printf 'header = "Authorization: Bearer %s"\n' "$SLACK_BOT_TOKEN" | curl -sS --config - https://slack.com/api/auth.test
```

**Risposta attesa.** Un JSON con "ok": true e il tuo workspace in team. "ok": false con invalid\_auth o not\_authed indica un token errato o mancante. Fonte: [Slack API: auth.test](https://docs.slack.dev/reference/methods/auth.test).

## Scollegare e revocare

1. Rimuovi l'app: nome del workspace, Tools & settings, Manage apps, Installed Apps, la tua app, App Details, scheda Configuration, Remove App. Fonte: [Slack Help: remove apps](https://slack.com/help/articles/360003125231-Remove-apps-and-customized-integrations).

2. La sola revoca del token non disinstalla l'app. Rimuovi anche la variabile dal terminale. Fonte: [Slack API: auth.revoke](https://docs.slack.dev/reference/methods/auth.revoke).

   ```bash title="Terminale"
   unset SLACK_BOT_TOKEN
   ```

## Funzioni a pagamento

Il piano gratuito limita il numero di app aggiungibili e fin dove si vedono i messaggi; quelli più vecchi vengono poi eliminati.

**Senza.** Slack quindi non è un archivio: conserva decisioni e cronologie degli incidenti anche altrove. Fonte: [Slack Help: limits of the free plan](https://slack.com/help/articles/115002422943-Feature-limitations-on-the-free-version-of-Slack).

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

Foundry è un progetto indipendente. Non è un prodotto ufficiale dei fornitori citati qui, né è approvato da loro. Questa pagina è generata da `plugins/foundry-core/data/integrations.json`; non modificarla a mano.
