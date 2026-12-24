---
title: "Collegare Linear"
description: "Leggere le issue Linear e la loro cronologia in un formato comune, tramite l'API di Linear con una tua chiave."
sidebar:
  order: 6
  label: "Linear"
last_reviewed: "2026-12-24"
---

Leggere le issue Linear e la loro cronologia in un formato comune, tramite l'API di Linear con una tua chiave.

## Cosa può fare Emberdoor

- Leggere issue, cycle e cronologia e normalizzarle (`/emberdoor-pmo:sync-tracker`).

## Cosa non può fare

- Funzionare da solo, senza una sessione di Claude Code, o reagire agli eventi della piattaforma.
- Impostare un workspace Linear: non esiste una skill di configurazione per Linear.

## Come si collega

- **API**: L'API GraphQL di Linear con una chiave API personale.
- **MCP**: Il server MCP di Linear accede tramite browser, senza chiavi da gestire. Aggiungilo con il comando qui sotto, poi usa `/mcp`. Il gate dei connettori si applica ai suoi strumenti.

  ```bash title="Terminale"
  claude mcp add --transport http linear-server https://mcp.linear.app/mcp
  ```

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

- Un account Linear, in un workspace dove i membri possono creare chiavi API.
- curl, incluso in macOS e nella maggior parte dei sistemi Linux. I passaggi per Windows usano PowerShell. Per vedere che c'è: `curl --version`.
- Su Windows, PowerShell 7.1 o successivo, necessario per digitare il token senza mostrarlo. Per vedere che c'è: `$PSVersionTable.PSVersion`.

## Permessi

| Permesso | Perché |
|---|---|
| `Read` | Basta per leggere issue e cronologia. Limita la chiave ai team che ti servono. |

Leggi [dove va un token](/it/integrations/#dove-va-un-token) prima di crearne uno.

## Passaggi

1. In Linear apri Settings, Account, Security & Access e crea una chiave API personale con il solo permesso Read, limitata ai tuoi team. Fonte: [Linear: API and webhooks](https://linear.app/docs/api-and-webhooks), [Linear: GraphQL API](https://linear.app/developers/graphql).

2. Apri un terminale e vai nella cartella del progetto: un terminale nuovo si apre altrove, dove Emberdoor non è configurato e i gate tacciono. Esegui i passaggi seguenti in questa stessa finestra.

   ```bash title="Terminale"
   cd "/path/to/your/project"
   ```

3. Digita la chiave a un prompt nascosto: esegui la riga, incolla la chiave e premi Invio. La prima riga è per macOS e Linux, la seconda per PowerShell su Windows. Fonte: [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host).

   ```bash title="Terminale (macOS, Linux)"
   read -rs LINEAR_API_KEY && export LINEAR_API_KEY
   ```

   ```powershell title="PowerShell (Windows, non provato)"
   $env:LINEAR_API_KEY = Read-Host -MaskInput
   ```

4. Controlla ora il collegamento, in questa finestra e prima di avviare Claude Code.

   ```bash title="Terminale (macOS, Linux)"
   : "${LINEAR_API_KEY:?not set}" && cfg=$(printf '%s' "$LINEAR_API_KEY" | LC_ALL=C sed 's/[\\"]/\\&/g; s/.*/header = "Authorization: &"/') && printf '%s\n' "$cfg" | curl -sS --config - -H 'Content-Type: application/json' --data '{"query":"{ viewer { id name email } }"}' https://api.linear.app/graphql
   ```

   ```powershell title="PowerShell (Windows, non provato)"
   Invoke-RestMethod -Method Post -Uri https://api.linear.app/graphql -Headers @{ Authorization = $env:LINEAR_API_KEY } -ContentType 'application/json' -Body '{"query":"{ viewer { id name email } }"}'
   ```

   **Risposta attesa.** Un JSON con data.viewer che contiene il tuo id, nome ed email. Un elenco errors indica che la richiesta è fallita; leggilo anche quando sembra riuscita. Fonte: [Linear: GraphQL API](https://linear.app/developers/graphql), [PowerShell: Invoke-RestMethod](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/invoke-restmethod).

5. Avvia Claude Code da questa finestra. Chiedi prima una simulazione, che stampa soltanto le chiamate, poi ripeti senza `--dry-run` per vedere una lettura vera.

   ```bash title="Terminale"
   claude
   ```

   ```text title="Prompt di Claude Code"
   /emberdoor-pmo:sync-tracker --provider linear --dry-run
   /emberdoor-pmo:sync-tracker --provider linear
   ```

## Scollegare e revocare

1. Revoca la chiave in Linear: le tue chiavi sono nella pagina Security & Access dove le hai create. Gli amministratori le vedono tutte in Settings, Administration, API. Fonte: [Linear: GraphQL API](https://linear.app/developers/graphql), [Linear: API and webhooks](https://linear.app/docs/api-and-webhooks).

2. Rimuovi la variabile.

   ```bash title="Terminale (macOS, Linux)"
   unset LINEAR_API_KEY
   ```

   ```powershell title="PowerShell (Windows, non provato)"
   Remove-Item Env:LINEAR_API_KEY
   ```

## Funzioni a pagamento

Il piano gratuito include l'accesso API e limita il numero di issue e di team.

**Se manca.** Non risulta mancare alcuna protezione su cui Emberdoor conta. Il limite riguarda quante issue e quanti team puoi avere. Fonte: [Linear: pricing](https://linear.app/pricing).

## Errori comuni

| Cosa vedi | Cosa fare |
|---|---|
| Errore di autenticazione | Per una chiave personale l'header contiene solo la chiave, senza la parola Bearer. |
| Non riesci a creare una chiave | Un amministratore può disattivare le chiavi dei membri in Settings, Administration, API. |

## Non verificato

- Nessun passaggio è stato eseguito su un account reale: comandi e nomi dei menu vengono dalle fonti.
- I comandi PowerShell non sono stati eseguiti su Windows.

## Fonti

- [Linear: GraphQL API](https://linear.app/developers/graphql), letta il 2026-12-24
- [Linear: API and webhooks](https://linear.app/docs/api-and-webhooks), letta il 2026-12-24
- [Linear: MCP server](https://linear.app/docs/mcp), letta il 2026-12-24
- [Linear: pricing](https://linear.app/pricing), letta il 2026-12-24
- [Claude Code: MCP](https://code.claude.com/docs/en/mcp), letta il 2026-12-24
- [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host), letta il 2026-12-24
- [Claude Code: environment variables](https://code.claude.com/docs/en/env-vars), letta il 2026-12-24
- [PowerShell: Invoke-RestMethod](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/invoke-restmethod), letta il 2026-12-24

Emberdoor è un progetto indipendente. Non è un prodotto ufficiale dei fornitori citati qui, né è approvato da loro. Questa pagina è generata da `plugins/emberdoor-core/data/integrations.json`; non modificarla a mano.
