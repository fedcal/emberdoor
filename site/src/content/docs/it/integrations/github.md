---
title: "Collegare GitHub"
description: "Leggere le issue in un formato comune, impostare le regole del repository e smistare le segnalazioni, con gh, lo strumento a riga di comando di GitHub."
sidebar:
  order: 2
  label: "GitHub"
last_reviewed: "2026-12-24"
---

Leggere le issue in un formato comune, impostare le regole del repository e smistare le segnalazioni, con gh, lo strumento a riga di comando di GitHub.

## Cosa può fare Foundry

- Leggere le issue e la loro cronologia (`/foundry-pmo:sync-tracker`).
- Impostare etichette, milestone, board di progetto, modelli e regole sui branch, mostrando prima i comandi (`/foundry-pmo:github-setup`).
- Smistare issue e pull request aperte (`/foundry-oss:triage-inbox`, nel plugin foundry-oss).

## Cosa non può fare

- Funzionare da solo, senza una sessione di Claude Code, o reagire agli eventi della piattaforma.
- Garantire due volte lo stesso risultato: sono istruzioni che Claude segue, non un programma di sincronizzazione.
- Modificare le automazioni delle board Projects, che si fanno dall'interfaccia web di GitHub.

## Come si collega

- **CLI**: gh, con l'accesso al tuo account GitHub.

## Prima di iniziare

- Un account GitHub con accesso al repository.
- Lo strumento gh installato (vedi cli.github.com).
- Il ruolo admin sul repository, solo se Foundry deve impostare le regole sui branch.

## Permessi

| Permesso | Perché |
|---|---|
| `repo` | Leggere e scrivere issue, etichette e milestone. gh lo richiede come minimo. |
| `read:org` | Fa parte del minimo richiesto da gh, per le organizzazioni. |
| `gist` | Fa parte del minimo richiesto da gh. Foundry non lo usa. |
| `project` | Solo per leggere o modificare le board Projects. |
| `workflow` | Solo se Claude deve scrivere file di workflow di GitHub Actions. |

Leggi [dove va un token](/foundry/it/integrations/#dove-va-un-token) prima di crearne uno.

## Passaggi

1. Nel tuo terminale accedi. Si apre un browser: approva lì la richiesta. gh conserva il token nell'archivio credenziali di sistema, o in un file di testo se non è disponibile. Fonte: [GitHub CLI: gh auth login](https://cli.github.com/manual/gh_auth_login).

   ```bash title="Terminale"
   gh auth login
   ```

2. Solo se usi le board Projects, aggiungi quel permesso. Fonte: [GitHub CLI: gh auth refresh](https://cli.github.com/manual/gh_auth_refresh).

   ```bash title="Terminale"
   gh auth refresh --scopes project
   ```

3. Avvia Claude Code nel progetto e chiedi l'operazione, per esempio una simulazione dell'impostazione del repository.

   ```text title="Prompt di Claude Code"
   /foundry-pmo:github-setup --dry-run
   ```

## Controlla che funzioni

```bash title="Terminale"
gh auth status
```

**Risposta attesa.** Elenca l'account collegato per github.com e lo stato dell'autenticazione, senza problemi segnalati. Se un account ha problemi, il comando esce con codice 1. Fonte: [GitHub CLI: gh auth status](https://cli.github.com/manual/gh_auth_status).

## Scollegare e revocare

1. Esci. In modo predefinito revoca il token di GitHub CLI e lo rimuove dal computer. Fonte: [GitHub CLI: gh auth logout](https://cli.github.com/manual/gh_auth_logout).

   ```bash title="Terminale"
   gh auth logout
   ```

2. Per controllare su GitHub: immagine del profilo, Settings, Applications, scheda Authorized OAuth Apps, poi Revoke accanto a GitHub CLI se compare ancora (\[UNVERIFIED\]: il nome mostrato nell'elenco). Fonte: [GitHub: reviewing your authorized OAuth apps](https://docs.github.com/en/apps/oauth-apps/using-oauth-apps/reviewing-your-authorized-oauth-apps).

## Funzioni a pagamento

GitHub elenca i branch protetti tra le funzioni che il piano gratuito non ha sui repository privati. I ruleset hanno condizioni di piano proprie.

**Senza.** Senza, il branch principale di un repository privato accetta push diretti: nulla su GitHub impone una revisione o un controllo superato. Fonte: [GitHub: plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), [GitHub: about rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets).

## Errori comuni

| Cosa vedi | Cosa fare |
|---|---|
| gh: command not found | Installa gh da cli.github.com. |
| Un comando segnala uno scope mancante | Aggiungi lo scope indicato con `gh auth refresh --scopes`. |
| 403 o 404 impostando le regole sui branch | Non sei admin del repository, oppure il piano non include la funzione. |

## Non verificato

- Nessun passaggio è stato eseguito su un account reale: comandi e nomi dei menu vengono dalle fonti.
- Quale piano includa i ruleset su un repository personale privato: le due pagine GitHub lette non lo dicono per ogni tipo di account.

## Fonti

- [GitHub CLI: gh auth login](https://cli.github.com/manual/gh_auth_login), letta il 2026-12-24
- [GitHub CLI: gh auth status](https://cli.github.com/manual/gh_auth_status), letta il 2026-12-24
- [GitHub CLI: gh auth refresh](https://cli.github.com/manual/gh_auth_refresh), letta il 2026-12-24
- [GitHub CLI: gh auth logout](https://cli.github.com/manual/gh_auth_logout), letta il 2026-12-24
- [GitHub: reviewing your authorized OAuth apps](https://docs.github.com/en/apps/oauth-apps/using-oauth-apps/reviewing-your-authorized-oauth-apps), letta il 2026-12-24
- [GitHub: about protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), letta il 2026-12-24
- [GitHub: plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), letta il 2026-12-24
- [GitHub: about rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets), letta il 2026-12-24

Foundry è un progetto indipendente. Non è un prodotto ufficiale dei fornitori citati qui, né è approvato da loro. Questa pagina è generata da `plugins/foundry-core/data/integrations.json`; non modificarla a mano.
