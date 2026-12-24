---
title: "Collegare GitLab"
description: "Leggere le issue GitLab e la loro cronologia in un formato comune, con glab, lo strumento a riga di comando di GitLab."
sidebar:
  order: 5
  label: "GitLab"
last_reviewed: "2026-12-24"
---

Leggere le issue GitLab e la loro cronologia in un formato comune, con glab, lo strumento a riga di comando di GitLab.

## Cosa può fare Foundry

- Leggere le issue con la cronologia di stati ed etichette e normalizzarle (`/foundry-pmo:sync-tracker`).

## Cosa non può fare

- Funzionare da solo, senza una sessione di Claude Code, o reagire agli eventi della piattaforma.
- Impostare un progetto GitLab: non esiste una skill di configurazione per GitLab.
- Gestire merge request, pipeline o branch protetti con un'istruzione dedicata.

## Come si collega

- **CLI**: glab, con l'accesso al tuo account GitLab.
- **MCP**: GitLab ha anche un proprio server MCP, che il gruppo o l'istanza deve consentire. Le istruzioni di Foundry non lo usano.

## Prima di iniziare

- Un account GitLab con accesso al progetto.
- glab installato. Su macOS con Homebrew: `brew install glab`.

## Permessi

| Permesso | Perché |
|---|---|
| `api, write_repository` | Ciò che la documentazione GitLab richiede per un token personale usato con glab. Permette di scrivere, anche se a Foundry basta leggere. |

Leggi [dove va un token](/foundry/it/integrations/#dove-va-un-token) prima di crearne uno.

## Passaggi

1. Nel tuo terminale accedi e scegli il metodo del browser, così non maneggi token. glab conserva le credenziali nel portachiavi di sistema, o in chiaro se non c'è. Fonte: [GitLab CLI: authentication](https://docs.gitlab.com/cli/authentication/), [GitLab CLI: glab auth login](https://docs.gitlab.com/cli/auth/login/).

   ```bash title="Terminale"
   glab auth login
   ```

2. Avvia Claude Code nel progetto e chiedi una lettura.

   ```bash title="Terminale"
   claude
   ```

   ```text title="Prompt di Claude Code"
   /foundry-pmo:sync-tracker --provider gitlab --dry-run
   ```

## Controlla che funzioni

```bash title="Terminale"
glab auth status
```

**Risposta attesa.** Mostra lo stato di autenticazione per l'istanza GitLab della cartella corrente, senza errori. Fonte: [GitLab CLI: glab auth status](https://docs.gitlab.com/cli/auth/status/).

## Scollegare e revocare

1. Esci: rimuove la credenziale salvata dal computer. Fonte: [GitLab CLI: glab auth logout](https://gitlab.com/gitlab-org/cli/-/raw/main/docs/source/auth/logout.md).

   ```bash title="Terminale"
   glab auth logout --hostname gitlab.com
   ```

2. Se hai creato un token personale, revocalo: avatar, Edit profile, Access, Personal access tokens, i tre puntini accanto al token, Revoke. Fonte: [GitLab: personal access tokens](https://docs.gitlab.com/user/profile/personal_access_tokens/).

## Funzioni a pagamento

Le iterazioni (gli sprint di GitLab) richiedono il livello Premium o Ultimate.

**Senza.** Nel livello Free i report di Foundry non hanno dati sugli sprint. Fonte: [GitLab: iterations](https://docs.gitlab.com/user/group/iterations/).

## Errori comuni

| Cosa vedi | Cosa fare |
|---|---|
| glab: command not found | Installa glab. |
| Viene usato il server sbagliato | Per un server GitLab tuo aggiungi `--hostname` al login. |

## Non verificato

- Nessun passaggio è stato eseguito su un account reale: comandi e nomi dei menu vengono dalle fonti.
- I permessi concessi dall'accesso via browser e come rimuovere quell'autorizzazione dal sito GitLab.
- Se lo scope di sola lettura read\_api basti a glab.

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

Foundry è un progetto indipendente. Non è un prodotto ufficiale dei fornitori citati qui, né è approvato da loro. Questa pagina è generata da `plugins/foundry-core/data/integrations.json`; non modificarla a mano.
