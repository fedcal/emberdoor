---
title: "Aggiungere Foundry a un progetto esistente"
description: "I passaggi per aggiungere Foundry a un progetto che hai già, controllare che funzioni e rimuoverlo."
sidebar:
  order: 1
last_reviewed: "2026-12-24"
---

Aggiungi il plugin a Claude Code, poi crea nel progetto la cartella di stato di Foundry. Il codice sorgente non viene modificato: si aggiungono poche righe a `.gitignore`, `CLAUDE.md` e alle impostazioni di Claude Code del progetto, che puoi controllare. Il collegamento delle piattaforme viene dopo, una alla volta.

## Prima di iniziare

- Claude Code, con il tuo accesso a Claude.
- Node.js 22 o successivo: esegui `node --version`.
- Una cartella di progetto, meglio se sotto git e senza modifiche in sospeso, così vedi cosa viene aggiunto.

## Passaggi

1. Apri un terminale nella cartella del progetto e avvia Claude Code.

   ```bash title="Terminale"
   claude
   ```

2. Aggiungi il marketplace di Foundry. Fonte: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Prompt di Claude Code"
   /plugin marketplace add fedcal/foundry
   ```

3. Installa il kernel. Scritto così viene installato per te, in tutti i tuoi progetti (Claude Code 2.1.339 o successivo). Per un altro ambito scrivi `/plugin install foundry-core` e sceglilo nel pannello. Fonte: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Prompt di Claude Code"
   /plugin install foundry-core@foundry
   ```

4. Per le istruzioni su tracker e Slack installa il plugin PMO e abilitalo. Fonte: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Prompt di Claude Code"
   /plugin install foundry-pmo@foundry
   /plugin enable foundry-pmo@foundry
   ```

5. Carica i nuovi plugin. Se Claude Code avvisa e li lascia in sospeso, esegui `/reload-plugins --force`, che costa una richiesta non in cache. Fonte: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Prompt di Claude Code"
   /reload-plugins
   ```

6. Crea lo stato del progetto. La skill osserva il progetto, crea la cartella `.foundry` e ti chiede quanto devono essere severi i gate. Leggi ogni modifica che propone a `CLAUDE.md` e `.claude/settings.json` prima di accettarla. Scrive Foundry nel file condiviso `.claude/settings.json`: una volta fatto il commit, i plugin risultano abilitati anche per i colleghi.

   ```text title="Prompt di Claude Code"
   /foundry-core:foundry-init
   ```

## Controlla che funzioni

In Claude Code, chiedi:

```text title="Prompt di Claude Code"
Esegui il doctor di Foundry per questo progetto e mostrami l'output.
```

**Risposta attesa.** L'output termina con "All checks passed." Una riga marcata FAIL indica cosa correggere.

## Rimuoverlo

1. Disinstalla i plugin. Se il file condiviso `.claude/settings.json` ne abilita uno, Claude Code chiede: "Disable for me" lo spegne solo per te, "Uninstall for everyone" lo toglie dal file per tutto il progetto. Fonte: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Prompt di Claude Code"
   /plugin uninstall foundry-pmo@foundry
   /plugin uninstall foundry-core@foundry
   ```

2. Elimina la cartella `.foundry` se non vuoi più la memoria del progetto, e rimuovi ciò che Foundry ha aggiunto a `CLAUDE.md`, `.gitignore` e `.claude/settings.json`.

3. Se non usi più nessun plugin Foundry, rimuovi il marketplace. Fonte: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Prompt di Claude Code"
   /plugin marketplace remove foundry
   ```

## Non verificato

- I comandi di installazione sono stati letti nella documentazione di Claude Code e non eseguiti per questa guida. La creazione dello stato e il controllo del doctor sono stati eseguiti su un progetto vuoto.

## Prossimo passo

Collega una piattaforma dalla [panoramica delle integrazioni](/foundry/it/integrations/).

Questa pagina è generata da `plugins/foundry-core/data/integrations.json`; non modificarla a mano.
