---
title: "Aggiungere Emberdoor a un progetto esistente"
description: "I passaggi per aggiungere Emberdoor a un progetto che hai già, controllare che funzioni e rimuoverlo."
sidebar:
  order: 1
last_reviewed: "2026-12-24"
---

Aggiungi il plugin a Claude Code, poi crea nel progetto la cartella di stato di Emberdoor. Il codice sorgente non viene modificato: si aggiungono poche righe a `.gitignore`, `CLAUDE.md` e alle impostazioni di Claude Code del progetto, che puoi controllare. Il collegamento delle piattaforme viene dopo, una alla volta.

## Prima di iniziare

- Claude Code, con il tuo accesso a Claude.
- Node.js 22 o successivo: esegui `node --version`.
- Una cartella di progetto, meglio se sotto git e senza modifiche in sospeso, così vedi cosa viene aggiunto.

Se hai aggiunto il marketplace quando il progetto si chiamava Foundry, scrivi `@foundry` dove un comando qui sotto dice `@emberdoor`: [perché](/it/start/upgrade/).

## Passaggi

1. Apri un terminale nella cartella del progetto e avvia Claude Code.

   ```bash title="Terminale"
   claude
   ```

2. Aggiungi il marketplace di Emberdoor. Fonte: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Prompt di Claude Code"
   /plugin marketplace add fedcal/emberdoor
   ```

3. Installa il kernel. Scritto così viene installato per te, in tutti i tuoi progetti (Claude Code 2.1.339 o successivo). Per un altro ambito scrivi `/plugin install emberdoor-core` e sceglilo nel pannello. Fonte: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Prompt di Claude Code"
   /plugin install emberdoor-core@emberdoor
   ```

4. Per le istruzioni su tracker e Slack installa il plugin PMO e abilitalo. Fonte: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Prompt di Claude Code"
   /plugin install emberdoor-pmo@emberdoor
   /plugin enable emberdoor-pmo@emberdoor
   ```

5. Carica i nuovi plugin. Se Claude Code avvisa e li lascia in sospeso, esegui `/reload-plugins --force`, che costa una richiesta non in cache. Fonte: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Prompt di Claude Code"
   /reload-plugins
   ```

6. Crea lo stato del progetto. La skill osserva il progetto, crea la cartella `.emberdoor` e ti chiede quanto devono essere severi i gate. Leggi ogni modifica che propone a `CLAUDE.md` e `.claude/settings.json` prima di accettarla. Scrive Emberdoor nel file condiviso `.claude/settings.json`: una volta fatto il commit, i plugin risultano abilitati anche per i colleghi.

   ```text title="Prompt di Claude Code"
   /emberdoor-core:emberdoor-init
   ```

## Controlla che funzioni

In Claude Code, chiedi:

```text title="Prompt di Claude Code"
Esegui il doctor di Emberdoor per questo progetto e mostrami l'output.
```

**Risposta attesa.** L'output termina con "All checks passed." Una riga marcata FAIL indica cosa correggere.

## Rimuoverlo

1. Disinstalla i plugin. Se il file condiviso `.claude/settings.json` ne abilita uno, Claude Code chiede: "Disable for me" lo spegne solo per te, "Uninstall for everyone" lo toglie dal file per tutto il progetto. Fonte: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Prompt di Claude Code"
   /plugin uninstall emberdoor-pmo@emberdoor
   /plugin uninstall emberdoor-core@emberdoor
   ```

2. Elimina la cartella `.emberdoor` se non vuoi più la memoria del progetto, e rimuovi ciò che Emberdoor ha aggiunto a `CLAUDE.md`, `.gitignore` e `.claude/settings.json`.

3. Se non usi più nessun plugin Emberdoor, rimuovi il marketplace. Fonte: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Prompt di Claude Code"
   /plugin marketplace remove emberdoor
   ```

## Non verificato

- I comandi di installazione sono stati letti nella documentazione di Claude Code e non eseguiti per questa guida. La creazione dello stato e il controllo del doctor sono stati eseguiti su un progetto vuoto.

## Prossimo passo

Collega una piattaforma dalla [panoramica delle integrazioni](/it/integrations/).

Questa pagina è generata da `plugins/emberdoor-core/data/integrations.json`; non modificarla a mano.
