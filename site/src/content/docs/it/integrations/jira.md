---
title: "Collegare Jira Cloud"
description: "Leggere un progetto Jira in un formato comune e configurarlo, tramite l'API REST di Jira con un tuo token API."
sidebar:
  order: 3
  label: "Jira Cloud"
last_reviewed: "2026-12-24"
---

Leggere un progetto Jira in un formato comune e configurarlo, tramite l'API REST di Jira con un tuo token API.

## Cosa può fare Foundry

- Leggere le issue con la loro cronologia e normalizzarle (`/foundry-pmo:sync-tracker`).
- Proporre e applicare la configurazione del progetto, con simulazione preliminare (`/foundry-pmo:jira-setup`).

## Cosa non può fare

- Funzionare da solo, senza una sessione di Claude Code, o reagire agli eventi della piattaforma.
- Lavorare con Jira Data Center o Server: le istruzioni riguardano Jira Cloud.
- Configurare tutto nei progetti team-managed, dove parte dell'impostazione è possibile solo dall'interfaccia web.

## Come si collega

- **API**: API REST di Jira Cloud, chiamata con curl. È ciò che usano le istruzioni di Foundry.
- **MCP**: Atlassian offre anche un server MCP remoto (vedi fonti). Le istruzioni Jira di Foundry non lo usano; se lo aggiungi, il gate dei connettori si applica ai suoi strumenti.

## Prima di iniziare

- Un sito Jira Cloud e un account che vede il progetto.
- curl, e Claude Code avviato dallo stesso terminale in cui imposti le variabili.
- Permesso di amministratore del progetto, solo per modificare la configurazione.

## Permessi

| Permesso | Perché |
|---|---|
| `read:jira-work` | Leggere progetti, campi, issue e la loro cronologia. |
| `read:jira-user` | Leggere il tuo profilo, usato dal controllo del collegamento. |
| `read:board-scope:jira-software, read:project:jira, read:sprint:jira-software` | Solo per leggere board e sprint. |

Leggi [dove va un token](/foundry/it/integrations/#dove-va-un-token) prima di crearne uno.

## Passaggi

1. Apri `id.atlassian.com/manage-profile/security/api-tokens` e scegli Create API token with scopes. Dai un nome e una scadenza breve (da 1 a 365 giorni), seleziona Jira, seleziona solo gli scope di lettura qui sopra (\[UNVERIFIED\]: che la schermata li elenchi con questi nomi) e crealo. Copialo una volta. Fonte: [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/).

2. Trova il Cloud ID del sito: apri nel browser questo indirizzo con il nome del tuo sito. Restituisce un valore chiamato cloudId. Fonte: [Atlassian: retrieve your site's Cloud ID](https://support.atlassian.com/jira/kb/retrieve-my-atlassian-sites-cloud-id/).

   ```text title="Indirizzo"
   https://your-site.atlassian.net/_edge/tenant_info
   ```

3. In un terminale (macOS o Linux) imposta indirizzo, email e chiave del progetto. Un token con scope usa l'indirizzo `api.atlassian.com`, non quello del tuo sito. Fonte: [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/).

   ```bash title="Terminale"
   export JIRA_BASE_URL="https://api.atlassian.com/ex/jira/YOUR-CLOUD-ID"
   export JIRA_EMAIL="you@example.com"
   export JIRA_PROJECT_KEY="PROJ"
   ```

4. Digita il token a un prompt nascosto: esegui la riga, incolla il token e premi Invio. Non compare nulla.

   ```bash title="Terminale"
   read -rs JIRA_API_TOKEN && export JIRA_API_TOKEN
   ```

5. Su Windows usa PowerShell 7.1 o successivo per il token, e imposta le altre tre variabili con `$env:NOME`. Fonte: [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host).

   ```powershell title="PowerShell"
   $env:JIRA_API_TOKEN = Read-Host -MaskInput
   ```

6. Avvia Claude Code da quel terminale e chiedi una lettura, con simulazione preliminare.

   ```bash title="Terminale"
   claude
   ```

   ```text title="Prompt di Claude Code"
   /foundry-pmo:sync-tracker --provider jira --dry-run
   ```

## Controlla che funzioni

```bash title="Terminale"
printf 'user = "%s:%s"\n' "$JIRA_EMAIL" "$JIRA_API_TOKEN" | curl -sS --config - "$JIRA_BASE_URL/rest/api/3/myself"
```

**Risposta attesa.** Una descrizione JSON del tuo utente, con campi come accountId e displayName. Un messaggio di errore o una risposta vuota indicano indirizzo, email, token o scope sbagliati. Fonte: [Jira Cloud platform REST API v3, OpenAPI file](https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json), [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/).

## Scollegare e revocare

1. Apri la pagina dei token API e seleziona Revoke accanto al token. Fonte: [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/).

2. Chiudi il terminale o rimuovi la variabile.

   ```bash title="Terminale"
   unset JIRA_API_TOKEN
   ```

## Funzioni a pagamento

Nel piano Free permessi, ruoli, sicurezza a livello di elemento e log di audit sono limitati.

**Senza.** Potresti non riuscire a impedire ad altri utenti del sito di modificare il progetto, né a vedere in seguito chi ha cambiato un'impostazione. Fonte: [Atlassian: Jira Cloud plans](https://support.atlassian.com/jira-cloud-administration/docs/explore-jira-cloud-plans/).

## Errori comuni

| Cosa vedi | Cosa fare |
|---|---|
| 401 | L'email non corrisponde al token, oppure il token è revocato o scaduto. |
| 401 o 403 con un nuovo token con scope | `JIRA_BASE_URL` deve essere l'indirizzo `api.atlassian.com` e il token deve avere lo scope. |
| 404 per un progetto che esiste | Jira nasconde ciò che il tuo account non può vedere. |
| Una ricerca è rifiutata perché non limitata | La query deve avere una restrizione, per esempio `project = PROJ`. |

## Non verificato

- Nessun passaggio è stato eseguito su un account reale: comandi e nomi dei menu vengono dalle fonti.
- Che la schermata del token offra esattamente i nomi di scope qui sopra: sono i nomi degli scope OAuth nei file API di Atlassian.
- Che le chiamate a board e sprint funzionino con un token con scope.
- Quali scope aggiuntivi richieda ogni modifica di configurazione. Qui è descritto solo l'insieme di lettura.

## Fonti

- [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/), letta il 2026-12-24
- [Atlassian: retrieve your site's Cloud ID](https://support.atlassian.com/jira/kb/retrieve-my-atlassian-sites-cloud-id/), letta il 2026-12-24
- [Jira Cloud platform REST API v3, OpenAPI file](https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json), letta il 2026-12-24
- [Jira Software Cloud REST API, OpenAPI file](https://developer.atlassian.com/cloud/jira/software/swagger.v3.json), letta il 2026-12-24
- [Atlassian: Jira Cloud plans](https://support.atlassian.com/jira-cloud-administration/docs/explore-jira-cloud-plans/), letta il 2026-12-24
- [Atlassian: remote MCP server](https://support.atlassian.com/atlassian-rovo-mcp-server/docs/getting-started-with-the-atlassian-remote-mcp-server/), letta il 2026-12-24
- [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host), letta il 2026-12-24
- [Claude Code: environment variables](https://code.claude.com/docs/en/env-vars), letta il 2026-12-24

Foundry è un progetto indipendente. Non è un prodotto ufficiale dei fornitori citati qui, né è approvato da loro. Questa pagina è generata da `plugins/foundry-core/data/integrations.json`; non modificarla a mano.
