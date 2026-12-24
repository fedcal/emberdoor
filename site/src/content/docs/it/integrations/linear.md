---
title: "Collegare Linear"
description: "Leggere le issue Linear e la loro cronologia in un formato comune, tramite l'API di Linear con una tua chiave."
sidebar:
  order: 6
  label: "Linear"
last_reviewed: "2026-12-24"
---

Leggere le issue Linear e la loro cronologia in un formato comune, tramite l'API di Linear con una tua chiave.

## Cosa può fare Foundry

- Leggere issue, cycle e cronologia e normalizzarle (`/foundry-pmo:sync-tracker`).

## Cosa non può fare

- Funzionare da solo, senza una sessione di Claude Code, o reagire agli eventi della piattaforma.
- Impostare un workspace Linear: non esiste una skill di configurazione per Linear.

## Come si collega

- **API**: L'API GraphQL di Linear con una chiave API personale.
- **MCP**: Il server MCP di Linear accede tramite browser, senza chiavi da gestire. Aggiungilo con `claude mcp add --transport http linear-server https://mcp.linear.app/mcp`, poi usa `/mcp`. Il gate dei connettori si applica ai suoi strumenti.

## Prima di iniziare

- Un account Linear, in un workspace dove i membri possono creare chiavi API.
- curl.

## Permessi

| Permesso | Perché |
|---|---|
| `Read` | Basta per leggere issue e cronologia. Limita la chiave ai team che ti servono. |

Leggi [dove va un token](/foundry/it/integrations/#dove-va-un-token) prima di crearne uno.

## Passaggi

1. In Linear apri Settings, Account, Security & Access e crea una chiave API personale con il solo permesso Read, limitata ai tuoi team. Fonte: [Linear: API and webhooks](https://linear.app/docs/api-and-webhooks), [Linear: GraphQL API](https://linear.app/developers/graphql).

2. In un terminale digita la chiave a un prompt nascosto. Su Windows usa Read-Host -MaskInput. Fonte: [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host).

   ```bash title="Terminale"
   read -rs LINEAR_API_KEY && export LINEAR_API_KEY
   ```

3. Avvia Claude Code da quel terminale e chiedi una lettura.

   ```bash title="Terminale"
   claude
   ```

   ```text title="Prompt di Claude Code"
   /foundry-pmo:sync-tracker --provider linear --dry-run
   ```

## Controlla che funzioni

```bash title="Terminale"
printf 'header = "Authorization: %s"\n' "$LINEAR_API_KEY" | curl -sS --config - -H 'Content-Type: application/json' --data '{"query":"{ viewer { id name email } }"}' https://api.linear.app/graphql
```

**Risposta attesa.** Un JSON con data.viewer che contiene il tuo id, nome ed email. Un elenco errors indica che la richiesta è fallita; leggilo anche quando sembra riuscita. Fonte: [Linear: GraphQL API](https://linear.app/developers/graphql).

## Scollegare e revocare

1. Revoca la chiave in Linear. Gli amministratori vedono le chiavi esistenti in Settings, Administration, API; per la tua, guarda nella pagina Security & Access dove l'hai creata (\[UNVERIFIED\]). Fonte: [Linear: API and webhooks](https://linear.app/docs/api-and-webhooks).

2. Rimuovi la variabile.

   ```bash title="Terminale"
   unset LINEAR_API_KEY
   ```

## Funzioni a pagamento

Il piano gratuito include l'accesso API e limita il numero di issue e di team.

**Senza.** Non risulta mancare alcuna protezione su cui Foundry conta. Il limite riguarda quante issue e quanti team puoi avere. Fonte: [Linear: pricing](https://linear.app/pricing).

## Errori comuni

| Cosa vedi | Cosa fare |
|---|---|
| Errore di autenticazione | Per una chiave personale l'header contiene solo la chiave, senza la parola Bearer. |
| Non riesci a creare una chiave | Un amministratore può disattivare le chiavi dei membri in Settings, Administration, API. |

## Non verificato

- Nessun passaggio è stato eseguito su un account reale: comandi e nomi dei menu vengono dalle fonti.
- Dove un membro revoca la propria chiave.

## Fonti

- [Linear: GraphQL API](https://linear.app/developers/graphql), letta il 2026-12-24
- [Linear: API and webhooks](https://linear.app/docs/api-and-webhooks), letta il 2026-12-24
- [Linear: MCP server](https://linear.app/docs/mcp), letta il 2026-12-24
- [Linear: pricing](https://linear.app/pricing), letta il 2026-12-24
- [Claude Code: MCP](https://code.claude.com/docs/en/mcp), letta il 2026-12-24
- [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host), letta il 2026-12-24
- [Claude Code: environment variables](https://code.claude.com/docs/en/env-vars), letta il 2026-12-24

Foundry è un progetto indipendente. Non è un prodotto ufficiale dei fornitori citati qui, né è approvato da loro. Questa pagina è generata da `plugins/foundry-core/data/integrations.json`; non modificarla a mano.
