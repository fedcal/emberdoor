---
title: "Collegare GitHub"
description: "Leggere le issue in un formato comune, impostare le regole del repository e smistare le segnalazioni, con gh, lo strumento a riga di comando di GitHub."
sidebar:
  order: 2
  label: "GitHub"
last_reviewed: "2026-12-24"
---

Leggere le issue in un formato comune, impostare le regole del repository e smistare le segnalazioni, con gh, lo strumento a riga di comando di GitHub.

## Cosa può fare Emberdoor

- Leggere le issue e la loro cronologia (`/emberdoor-pmo:sync-tracker`).
- Impostare etichette, milestone, board di progetto, modelli e regole sui branch, mostrando prima i comandi (`/emberdoor-pmo:github-setup`).
- Smistare issue e pull request aperte (`/emberdoor-oss:triage-inbox`, nel plugin emberdoor-oss).

## Cosa non può fare

- Funzionare da solo, senza una sessione di Claude Code, o reagire agli eventi della piattaforma.
- Garantire due volte lo stesso risultato: sono istruzioni che Claude segue, non un programma di sincronizzazione.
- Modificare le automazioni delle board Projects, che si fanno dall'interfaccia web di GitHub.

## Come si collega

- **CLI**: gh, collegato al tuo account GitHub.

## Prima di iniziare

Se hai aggiunto il marketplace quando il progetto si chiamava Foundry, scrivi `@foundry` dove un comando qui sotto dice `@emberdoor`: [perché](/it/start/upgrade/).

- Emberdoor aggiunto al tuo progetto, con questi plugin installati e abilitati. Ognuno si installa spento finché non lo abiliti. [Aggiungere Emberdoor a un progetto esistente](/it/integrations/add-to-existing-project/).

  ```text title="Prompt di Claude Code"
  /plugin install emberdoor-pmo@emberdoor
  /plugin enable emberdoor-pmo@emberdoor
  /plugin install emberdoor-oss@emberdoor
  /plugin enable emberdoor-oss@emberdoor
  /reload-plugins
  ```

  Per vedere che ci sono, esegui l'ultima riga in un terminale: ogni plugin deve risultare abilitato.

  ```bash title="Terminale"
  claude plugin list
  ```

- Un account GitHub con accesso al repository.
- Lo strumento gh: vedi cli.github.com, oppure su Windows `winget install --id GitHub.cli`. Per vedere che c'è: `gh --version`.
- Il ruolo admin sul repository, solo se Emberdoor deve impostare le regole sui branch.
- Su Windows, PowerShell 7.1 o successivo, necessario per digitare il token senza mostrarlo. Per vedere che c'è: `$PSVersionTable.PSVersion`.

## Permessi

| Permesso | Perché |
|---|---|
| `repo` | gh lo richiede. Va molto oltre le issue: accesso completo in lettura e scrittura a tutti i repository pubblici e privati che raggiungi, codice incluso, più collaboratori e webhook, e risorse delle organizzazioni. Emberdoor ne usa solo una parte, e gh non può rimuoverlo. |
| `read:org` | Fa parte del minimo richiesto da gh, per le organizzazioni. |
| `gist` | Fa parte del minimo richiesto da gh. Emberdoor non lo usa. |
| `project` | Solo per leggere o modificare le board Projects. |
| `workflow` | Solo se Claude deve scrivere file di workflow di GitHub Actions. |

Leggi [dove va un token](/it/integrations/#dove-va-un-token) prima di crearne uno.

## Passaggi

1. Apri un terminale e vai nella cartella del progetto: un terminale nuovo si apre altrove, dove Emberdoor non è configurato e i gate tacciono. Esegui i passaggi seguenti in questa stessa finestra.

   ```bash title="Terminale"
   cd "/path/to/your/project"
   ```

2. Prima di accedere, scegli come gh ottiene l'accesso: un token ristretto (questo passaggio) oppure l'accesso del passaggio successivo, che concede repo. Per quello ristretto, crea in GitHub un token fine-grained (Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token) per questo solo repository, con scadenza breve, Issues in lettura e scrittura, Pull requests in lettura (lo smistamento elenca le pull request) e Administration in lettura e scrittura solo per le regole sui branch; poi digitalo al prompt nascosto. gh lo legge da `GH_TOKEN`. Questi permessi coprono issue, etichette, milestone, lettura delle pull request e regole sui branch, non la scrittura di file come i modelli. I Projects di un'organizzazione richiedono il permesso separato Projects dell'organizzazione; i tuoi Projects personali restano fuori. Un'organizzazione può dover approvare prima il token, e i collaboratori esterni non possono usare questo tipo di token. Non provato. Fonte: [gh help environment](https://cli.github.com/manual/gh_help_environment), [GitHub CLI: gh auth login](https://cli.github.com/manual/gh_auth_login), [GitHub: personal access tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens), [GitHub: permissions for fine-grained tokens](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens).

   ```bash title="Terminale (macOS, Linux)"
   read -rs GH_TOKEN && export GH_TOKEN
   ```

   ```powershell title="PowerShell (Windows, non provato)"
   $env:GH_TOKEN = Read-Host -MaskInput
   ```

3. Salta questo passaggio se usi il token qui sopra. Altrimenti, nel tuo terminale accedi. Si apre un browser: approva lì la richiesta. gh conserva il token nell'archivio credenziali di sistema, o in un file di testo se non è disponibile. Fonte: [GitHub CLI: gh auth login](https://cli.github.com/manual/gh_auth_login).

   ```bash title="Terminale"
   gh auth login
   ```

4. Solo se hai fatto l'accesso e usi le board Projects, aggiungi quel permesso. Fonte: [GitHub CLI: gh auth refresh](https://cli.github.com/manual/gh_auth_refresh).

   ```bash title="Terminale"
   gh auth refresh --scopes project
   ```

5. Controlla ora il collegamento, in questa finestra e prima di avviare Claude Code.

   ```bash title="Terminale"
   gh auth status
   ```

   **Risposta attesa.** Elenca l'account collegato per github.com e lo stato dell'autenticazione, senza problemi segnalati. Se un account ha problemi, il comando esce con codice 1. Fonte: [GitHub CLI: gh auth status](https://cli.github.com/manual/gh_auth_status).

6. Avvia Claude Code da questa finestra e chiedi l'operazione: qui una simulazione dell'impostazione del repository, o lo smistamento degli elementi aperti.

   ```bash title="Terminale"
   claude
   ```

   ```text title="Prompt di Claude Code"
   /emberdoor-pmo:github-setup --dry-run
   /emberdoor-oss:triage-inbox
   ```

## Scollegare e revocare

1. Esci. Da gh 2.106.0 questo revoca anche il token. Una versione precedente lo rimuove solo dal computer e il token resta valido: controlla con `gh --version` e aggiorna prima, oppure fai il passaggio seguente. Da gh 2.108.0 un nuovo accesso riceve un token con scadenza. Fonte: [GitHub CLI: gh auth logout](https://cli.github.com/manual/gh_auth_logout), [GitHub CLI 2.106.0 release notes](https://github.com/cli/cli/releases/tag/v2.106.0), [GitHub CLI 2.108.0 release notes](https://github.com/cli/cli/releases/tag/v2.108.0).

   ```bash title="Terminale"
   gh --version
   gh auth logout
   ```

2. Revoca anche su GitHub: immagine del profilo, Settings, Applications, scheda Authorized OAuth Apps, poi Revoke accanto a GitHub CLI se compare ancora. Se hai creato un token fine-grained, eliminalo in Developer settings e rimuovi `GH_TOKEN`. Fonte: [GitHub: reviewing your authorized OAuth apps](https://docs.github.com/en/apps/oauth-apps/using-oauth-apps/reviewing-your-authorized-oauth-apps).

   ```bash title="Terminale (macOS, Linux)"
   unset GH_TOKEN
   ```

   ```powershell title="PowerShell (Windows, non provato)"
   Remove-Item Env:GH_TOKEN
   ```

## Funzioni a pagamento

GitHub elenca i branch protetti tra le funzioni che il piano gratuito non ha sui repository privati. I ruleset hanno condizioni di piano proprie.

**Se manca.** Il branch principale di un repository privato accetta push diretti: nulla su GitHub impone una revisione o un controllo superato. Fonte: [GitHub: plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), [GitHub: about rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets).

## Errori comuni

| Cosa vedi | Cosa fare |
|---|---|
| gh: command not found | Installa gh da cli.github.com. |
| Un comando segnala uno scope mancante | Aggiungi lo scope indicato con `gh auth refresh --scopes`. |
| 403 o 404 impostando le regole sui branch | Non sei admin del repository, oppure il piano non include la funzione. |
| Qualsiasi comando di Claude usa il tuo accesso GitHub | gh funziona così: l'accesso vale per ogni progetto, e gh auth token lo stampa. Esci quando hai finito. |

## Non verificato

- Nessun passaggio è stato eseguito su un account reale: comandi e nomi dei menu vengono dalle fonti.
- Il token fine-grained non è stato provato con gh né con Emberdoor.
- I comandi PowerShell non sono stati eseguiti su Windows.

## Fonti

- [GitHub CLI: gh auth login](https://cli.github.com/manual/gh_auth_login), letta il 2026-12-24
- [GitHub CLI: gh auth status](https://cli.github.com/manual/gh_auth_status), letta il 2026-12-24
- [GitHub CLI: gh auth refresh](https://cli.github.com/manual/gh_auth_refresh), letta il 2026-12-24
- [GitHub CLI: gh auth logout](https://cli.github.com/manual/gh_auth_logout), letta il 2026-12-24
- [GitHub: reviewing your authorized OAuth apps](https://docs.github.com/en/apps/oauth-apps/using-oauth-apps/reviewing-your-authorized-oauth-apps), letta il 2026-12-24
- [GitHub: about protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), letta il 2026-12-24
- [GitHub: plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), letta il 2026-12-24
- [GitHub: about rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets), letta il 2026-12-24
- [gh help environment](https://cli.github.com/manual/gh_help_environment), letta il 2026-12-24
- [GitHub: scopes for OAuth apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps), letta il 2026-12-24
- [GitHub: personal access tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens), letta il 2026-12-24
- [GitHub: permissions for fine-grained tokens](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens), letta il 2026-12-24
- [GitHub CLI 2.106.0 release notes](https://github.com/cli/cli/releases/tag/v2.106.0), letta il 2026-12-24
- [GitHub CLI 2.108.0 release notes](https://github.com/cli/cli/releases/tag/v2.108.0), letta il 2026-12-24
- [GitHub CLI: install on Windows](https://github.com/cli/cli/blob/trunk/docs/install_windows.md), letta il 2026-12-24

Emberdoor è un progetto indipendente. Non è un prodotto ufficiale dei fornitori citati qui, né è approvato da loro. Questa pagina è generata da `plugins/emberdoor-core/data/integrations.json`; non modificarla a mano.
