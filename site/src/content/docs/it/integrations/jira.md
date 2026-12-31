---
title: "Collegare Jira Cloud"
description: "Leggere un progetto Jira in un formato comune e configurarlo, tramite l'API REST di Jira con un tuo token API."
sidebar:
  order: 3
  label: "Jira Cloud"
last_reviewed: "2026-12-31"
---

Leggere un progetto Jira in un formato comune e configurarlo, tramite l'API REST di Jira con un tuo token API.

## Cosa può fare Emberdoor

- Leggere le issue con la loro cronologia e normalizzarle (`/emberdoor-pmo:sync-tracker`).
- Proporre e applicare la configurazione del progetto, con simulazione preliminare (`/emberdoor-pmo:jira-setup`).

## Cosa non può fare

- Funzionare da solo, senza una sessione di Claude Code, o reagire agli eventi della piattaforma.
- Lavorare con Jira Data Center o Server: le istruzioni riguardano Jira Cloud.
- Configurare tutto nei progetti team-managed, dove parte dell'impostazione è possibile solo dall'interfaccia web.

## Come si collega

- **API**: API REST di Jira Cloud, chiamata con curl e, per leggere le issue, da uno script Node di Emberdoor. È ciò che usano le istruzioni di Emberdoor.
- **MCP**: Atlassian offre anche un server MCP remoto (vedi fonti). Le istruzioni Jira di Emberdoor non lo usano; se lo aggiungi, il gate dei connettori si applica ai suoi strumenti.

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

- Un sito Jira Cloud e un account che vede il progetto (in alcune pagine Jira ora chiama "space" il progetto). Per vedere che c'è: apri il progetto nel browser.
- Node.js 22 o successivo: Emberdoor legge la board con uno script. Per vedere che c'è: `node --version`.
- curl, incluso in macOS e nella maggior parte dei sistemi Linux. I passaggi per Windows usano PowerShell. Per vedere che c'è: `curl --version`.
- Su Windows, PowerShell 7.1 o successivo, necessario per digitare il token senza mostrarlo. Per vedere che c'è: `$PSVersionTable.PSVersion`.
- Permesso di amministratore del progetto, solo per modificare la configurazione.

## Permessi

| Permesso | Perché |
|---|---|
| `read:jira-work` | Leggere progetti, campi, issue e la loro cronologia. |
| `read:jira-user` | Leggere il tuo profilo, usato dal controllo del collegamento. |
| `read:board-scope:jira-software, read:project:jira, read:sprint:jira-software` | Solo per leggere board e sprint. |

Leggi [dove va un token](/it/integrations/#dove-va-un-token) prima di crearne uno.

## Passaggi

1. Apri `id.atlassian.com/manage-profile/security/api-tokens` e scegli Create API token with scopes. Atlassian può prima inviarti per email un codice monouso. Dai al token un nome e una scadenza breve (da 1 a 365 giorni), seleziona Jira, seleziona gli scope di lettura della tabella qui sopra (quelli delle board solo se leggi board o sprint) e crealo. Copialo una volta. Fonte: [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/).

2. Trova il Cloud ID del sito: apri nel browser questo indirizzo con il nome del tuo sito. Restituisce un valore chiamato cloudId. Fonte: [Atlassian: retrieve your site's Cloud ID](https://support.atlassian.com/jira/kb/retrieve-my-atlassian-sites-cloud-id/).

   ```text title="Indirizzo"
   https://your-site.atlassian.net/_edge/tenant_info
   ```

3. Apri un terminale e vai nella cartella del progetto: un terminale nuovo si apre altrove, dove Emberdoor non è configurato e i gate tacciono. Esegui i passaggi seguenti in questa stessa finestra.

   ```bash title="Terminale"
   cd "/path/to/your/project"
   ```

4. In un terminale (macOS o Linux) imposta indirizzo, email e chiave del progetto. Un token con scope usa l'indirizzo `api.atlassian.com`, non quello del tuo sito. Fonte: [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/).

   ```bash title="Terminale (macOS, Linux)"
   export JIRA_BASE_URL="https://api.atlassian.com/ex/jira/YOUR-CLOUD-ID"
   export JIRA_EMAIL="you@example.com"
   export JIRA_PROJECT_KEY="PROJ"
   ```

5. Digita il token a un prompt nascosto: esegui la riga, incolla il token e premi Invio. Non compare nulla.

   ```bash title="Terminale (macOS, Linux)"
   read -rs JIRA_API_TOKEN && export JIRA_API_TOKEN
   ```

6. Su Windows, in PowerShell, imposta gli stessi quattro valori. Fonte: [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host).

   ```powershell title="PowerShell (Windows, non provato)"
   $env:JIRA_BASE_URL = "https://api.atlassian.com/ex/jira/YOUR-CLOUD-ID"
   $env:JIRA_EMAIL = "you@example.com"
   $env:JIRA_PROJECT_KEY = "PROJ"
   $env:JIRA_API_TOKEN = Read-Host -MaskInput
   ```

7. Controlla ora il collegamento, in questa finestra e prima di avviare Claude Code. La prima chiamata verifica il token, la seconda che il tuo account vede il progetto.

   ```bash title="Terminale (macOS, Linux)"
   : "${JIRA_EMAIL:?not set}" "${JIRA_API_TOKEN:?not set}" && cfg=$(printf '%s:%s' "$JIRA_EMAIL" "$JIRA_API_TOKEN" | LC_ALL=C sed 's/[\\"]/\\&/g; s/.*/user = "&"/') && printf '%s\n' "$cfg" | curl -sS --config - "$JIRA_BASE_URL/rest/api/3/myself"
   : "${JIRA_EMAIL:?not set}" "${JIRA_API_TOKEN:?not set}" && cfg=$(printf '%s:%s' "$JIRA_EMAIL" "$JIRA_API_TOKEN" | LC_ALL=C sed 's/[\\"]/\\&/g; s/.*/user = "&"/') && printf '%s\n' "$cfg" | curl -sS --config - "$JIRA_BASE_URL/rest/api/3/project/$JIRA_PROJECT_KEY"
   ```

   ```powershell title="PowerShell (Windows, non provato)"
   $h = @{ Authorization = "Basic " + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("$($env:JIRA_EMAIL):$($env:JIRA_API_TOKEN)")) }
   Invoke-RestMethod -Uri "$env:JIRA_BASE_URL/rest/api/3/myself" -Headers $h
   Invoke-RestMethod -Uri "$env:JIRA_BASE_URL/rest/api/3/project/$env:JIRA_PROJECT_KEY" -Headers $h
   ```

   **Risposta attesa.** Prima il tuo utente, con accountId e displayName; poi il progetto, con la sua chiave. Un errore in una delle due indica indirizzo, email, token, scope o chiave del progetto sbagliati. La sola ricerca non lo direbbe: Jira può rispondere con un elenco vuoto. Fonte: [Jira Cloud platform REST API v3, OpenAPI file](https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json), [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/), [PowerShell: Invoke-RestMethod](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/invoke-restmethod).

8. Avvia Claude Code da questa finestra. Chiedi prima una simulazione, che stampa soltanto le chiamate, poi ripeti senza `--dry-run` per vedere una lettura vera.

   ```bash title="Terminale"
   claude
   ```

   ```text title="Prompt di Claude Code"
   /emberdoor-pmo:sync-tracker --provider jira --dry-run
   /emberdoor-pmo:sync-tracker --provider jira
   ```

## Scollegare e revocare

1. Apri la pagina dei token API e seleziona Revoke accanto al token. Fonte: [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/).

2. Chiudi il terminale o rimuovi la variabile.

   ```bash title="Terminale (macOS, Linux)"
   unset JIRA_API_TOKEN
   ```

   ```powershell title="PowerShell (Windows, non provato)"
   Remove-Item Env:JIRA_API_TOKEN
   ```

## Funzioni a pagamento

Nel piano Free permessi, ruoli, sicurezza a livello di elemento e log di audit sono limitati.

**Se manca.** Potresti non riuscire a impedire ad altri utenti del sito di modificare il progetto, né a vedere in seguito chi ha cambiato un'impostazione. Fonte: [Atlassian: Jira Cloud plans](https://support.atlassian.com/jira-cloud-administration/docs/explore-jira-cloud-plans/).

## Errori comuni

| Cosa vedi | Cosa fare |
|---|---|
| La ricerca restituisce un elenco vuoto | Ripeti il controllo. Un token sbagliato o scaduto, o l'indirizzo del sito con un token con scope, può dare un elenco vuoto senza errori. Emberdoor riporta "could not read" quando il controllo fallisce. |
| Emberdoor dice `other-account` | Il token non è dell'account indicato dal profilo dell'organizzazione e non è stato letto nulla. Usa il token giusto o correggi il profilo: vedi \[`emberdoor account check`\](/it/reference/cli/#emberdoor-account-check-fonte). |
| 401 | L'email non corrisponde al token, oppure il token è revocato o scaduto. |
| 401 o 403 con un nuovo token con scope | `JIRA_BASE_URL` deve essere l'indirizzo `api.atlassian.com` e il token deve avere lo scope. |
| 404 per un progetto che esiste | Jira nasconde ciò che il tuo account non può vedere. |
| Una ricerca è rifiutata perché non limitata | La query deve avere una restrizione, per esempio `project = PROJ`. |

## Non verificato

- Nessun passaggio è stato eseguito su un account reale: comandi e nomi dei menu vengono dalle fonti.
- Che la schermata del token offra esattamente i nomi di scope qui sopra: sono i nomi degli scope OAuth nei file API di Atlassian.
- Che le chiamate a board e sprint funzionino con un token con scope.
- Quali scope aggiuntivi richieda ogni modifica di configurazione. Qui è descritto solo l'insieme di lettura.
- I comandi PowerShell non sono stati eseguiti su Windows.

## Fonti

- [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/), letta il 2026-12-24
- [Atlassian: retrieve your site's Cloud ID](https://support.atlassian.com/jira/kb/retrieve-my-atlassian-sites-cloud-id/), letta il 2026-12-24
- [Jira Cloud platform REST API v3, OpenAPI file](https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json), letta il 2026-12-24
- [Jira Software Cloud REST API, OpenAPI file](https://developer.atlassian.com/cloud/jira/software/swagger.v3.json), letta il 2026-12-24
- [Atlassian: Jira Cloud plans](https://support.atlassian.com/jira-cloud-administration/docs/explore-jira-cloud-plans/), letta il 2026-12-24
- [Atlassian: remote MCP server](https://support.atlassian.com/atlassian-rovo-mcp-server/docs/getting-started-with-the-atlassian-remote-mcp-server/), letta il 2026-12-24
- [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host), letta il 2026-12-24
- [Claude Code: environment variables](https://code.claude.com/docs/en/env-vars), letta il 2026-12-24
- [Atlassian: search returns 200 without a token](https://support.atlassian.com/jira/kb/jira-cloud-jql-search-rest-api-returns-200-ok-without-api-token), letta il 2026-12-24
- [JRACLOUD-97088: wrong token, 200 and no issues](https://jira.atlassian.com/browse/JRACLOUD-97088), letta il 2026-12-24
- [PowerShell: Invoke-RestMethod](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/invoke-restmethod), letta il 2026-12-24

Emberdoor è un progetto indipendente. Non è un prodotto ufficiale dei fornitori citati qui, né è approvato da loro. Questa pagina è generata da `plugins/emberdoor-core/data/integrations.json`; non modificarla a mano.
