---
title: "Collegare GitLab"
description: "Leggere le issue GitLab e la loro cronologia in un formato comune, con glab, lo strumento a riga di comando di GitLab."
sidebar:
  order: 5
  label: "GitLab"
last_reviewed: "2026-12-24"
---

Leggere le issue GitLab e la loro cronologia in un formato comune, con glab, lo strumento a riga di comando di GitLab.

## Cosa può fare Emberdoor

- Leggere le issue con la cronologia di stati ed etichette e normalizzarle (`/emberdoor-pmo:sync-tracker`).

## Cosa non può fare

- Funzionare da solo, senza una sessione di Claude Code, o reagire agli eventi della piattaforma.
- Impostare un progetto GitLab: non esiste una skill di configurazione per GitLab.
- Gestire merge request, pipeline o branch protetti con un'istruzione dedicata.

## Come si collega

- **CLI**: glab, con l'accesso al tuo account GitLab.
- **MCP**: GitLab ha anche un proprio server MCP, che il gruppo o l'istanza deve consentire. Le istruzioni di Emberdoor non lo usano.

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

- Un account GitLab con accesso al progetto.
- glab: con Homebrew su macOS o Linux, `brew install glab`; su Windows, `winget install glab.glab` o `scoop install glab`. Per vedere che c'è: `glab --version`.

## Permessi

| Permesso | Perché |
|---|---|
| `api, write_repository` | Ciò che la documentazione GitLab richiede per un token personale usato con glab. Permette di scrivere, anche se a Emberdoor basta leggere. Anche l'accesso dal browser concede la scrittura. Sul tuo server GitLab l'applicazione integrata chiede openid, profile, read\_user, write\_repository e api, quindi può leggere e scrivere. Per gitlab.com la pagina di GitLab non lo dice a parte: aspettati lo stesso. |

Leggi [dove va un token](/it/integrations/#dove-va-un-token) prima di crearne uno.

## Passaggi

1. Apri un terminale e vai nella cartella del progetto: un terminale nuovo si apre altrove, dove Emberdoor non è configurato e i gate tacciono. Esegui i passaggi seguenti in questa stessa finestra.

   ```bash title="Terminale"
   cd "/path/to/your/project"
   ```

2. Nel tuo terminale accedi e scegli il metodo del browser, così non maneggi token. glab conserva le credenziali nel portachiavi di sistema, o in chiaro se non c'è. Fonte: [GitLab CLI: authentication](https://docs.gitlab.com/cli/authentication/), [GitLab CLI: glab auth login](https://docs.gitlab.com/cli/auth/login/).

   ```bash title="Terminale"
   glab auth login
   ```

3. Per il tuo server GitLab, aggiungi il nome host. L'accesso dal browser richiede GitLab 19.7 o successivo, o un'applicazione OAuth creata dall'amministratore. Fonte: [GitLab CLI: authentication](https://docs.gitlab.com/cli/authentication/).

   ```bash title="Terminale"
   glab auth login --hostname YOUR-GITLAB-HOST
   ```

4. Controlla ora il collegamento, in questa finestra e prima di avviare Claude Code.

   ```bash title="Terminale"
   glab auth status
   ```

   **Risposta attesa.** Mostra lo stato di autenticazione per l'istanza GitLab della cartella corrente, senza errori. Fonte: [GitLab CLI: glab auth status](https://docs.gitlab.com/cli/auth/status/).

5. Avvia Claude Code da questa finestra. Chiedi prima una simulazione, che stampa soltanto le chiamate, poi ripeti senza `--dry-run` per vedere una lettura vera.

   ```bash title="Terminale"
   claude
   ```

   ```text title="Prompt di Claude Code"
   /emberdoor-pmo:sync-tracker --provider gitlab --dry-run
   /emberdoor-pmo:sync-tracker --provider gitlab
   ```

## Scollegare e revocare

1. Esci: rimuove la credenziale salvata, solo dal computer. Usa il nome host del tuo server se non è gitlab.com. Fonte: [GitLab CLI: glab auth logout](https://gitlab.com/gitlab-org/cli/-/raw/main/docs/source/auth/logout.md).

   ```bash title="Terminale"
   glab auth logout --hostname gitlab.com
   glab auth logout --hostname YOUR-GITLAB-HOST
   ```

2. Dopo un accesso dal browser l'autorizzazione resta su GitLab: avatar, Edit profile, Access, Applications, e sotto Authorized applications seleziona Revoke accanto all'applicazione. Fonte: [GitLab: OAuth applications](https://docs.gitlab.com/integration/oauth_provider/).

3. Se hai creato un token personale, revocalo: avatar, Edit profile, Access, Personal access tokens, i tre puntini accanto al token, Revoke. Fonte: [GitLab: personal access tokens](https://docs.gitlab.com/user/profile/personal_access_tokens/).

## Funzioni a pagamento

Le iterazioni (gli sprint di GitLab) richiedono il livello Premium o Ultimate.

**Se manca.** Nel livello Free i report di Emberdoor non hanno dati sugli sprint. Fonte: [GitLab: iterations](https://docs.gitlab.com/user/group/iterations/).

## Errori comuni

| Cosa vedi | Cosa fare |
|---|---|
| glab: command not found | Installa glab. |
| Viene usato il server sbagliato | Per un server GitLab tuo aggiungi `--hostname` al login. |

## Non verificato

- Nessun passaggio è stato eseguito su un account reale: comandi e nomi dei menu vengono dalle fonti.
- Se lo scope di sola lettura read\_api basti a glab.
- Gli scope dell'accesso integrato dal browser su gitlab.com: GitLab li dichiara per i server propri.
- I comandi di installazione per Windows non sono stati eseguiti.

## Fonti

- [GitLab CLI: README](https://gitlab.com/gitlab-org/cli/-/raw/main/README.md), letta il 2026-12-24
- [GitLab CLI: authentication](https://docs.gitlab.com/cli/authentication/), letta il 2026-12-24
- [GitLab CLI: glab auth login](https://docs.gitlab.com/cli/auth/login/), letta il 2026-12-24
- [GitLab CLI: glab auth status](https://docs.gitlab.com/cli/auth/status/), letta il 2026-12-24
- [GitLab CLI: glab auth logout](https://gitlab.com/gitlab-org/cli/-/raw/main/docs/source/auth/logout.md), letta il 2026-12-24
- [GitLab: personal access tokens](https://docs.gitlab.com/user/profile/personal_access_tokens/), letta il 2026-12-24
- [GitLab: access token scopes](https://docs.gitlab.com/security/tokens/access_token_scopes/), letta il 2026-12-24
- [GitLab: iterations](https://docs.gitlab.com/user/group/iterations/), letta il 2026-12-24
- [GitLab: MCP server](https://docs.gitlab.com/user/model_context_protocol/mcp_server/), letta il 2026-12-24
- [glab: installation options](https://gitlab.com/gitlab-org/cli/-/blob/main/docs/installation_options.md), letta il 2026-12-24
- [GitLab: OAuth applications](https://docs.gitlab.com/integration/oauth_provider/), letta il 2026-12-24

Emberdoor è un progetto indipendente. Non è un prodotto ufficiale dei fornitori citati qui, né è approvato da loro. Questa pagina è generata da `plugins/emberdoor-core/data/integrations.json`; non modificarla a mano.
