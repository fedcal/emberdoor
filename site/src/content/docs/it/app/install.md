---
title: "Installare, verificare, aggiornare e rimuovere Emberdoor su Linux"
description: "Scaricare il pacchetto .deb, verificarlo, installarlo, tenerlo aggiornato e rimuoverlo."
sidebar:
  order: 1
last_reviewed: "2026-12-24"
---

Usa questa pagina su Debian o Ubuntu a 64 bit (amd64). Non ci sono pacchetti per altri sistemi.

## Prima di cominciare

- Un account che può usare `sudo`.
- Per verificare dove è stato costruito il file: la [GitHub CLI](https://cli.github.com/), `gh`.

Per aprirsi, l'app non ha bisogno di altri programmi. I suoi controlli richiedono [Claude Code, il plugin Foundry e Node.js 22 o successivo](/foundry/it/app/first-start/#prima-di-eseguire-i-controlli).

## Scaricare

1. Apri i [rilasci dell'app](https://github.com/fedcal/foundry/releases?q=desktop-v). I loro tag iniziano con `desktop-v`. Gli altri rilasci sono i plugin di Foundry.
2. Da un rilascio scarica `emberdoor_<versione>_amd64.deb` e `SHA256SUMS` nella stessa cartella.

Una versione beta ha `-beta.` nel numero.

## Verificare ciò che hai scaricato

Nella cartella con i due file esegui:

```bash
sha256sum -c SHA256SUMS --ignore-missing
```

Accanto a ogni file scaricato deve comparire `OK`. Significa che il file è quello del rilascio.

Poi chiedi a GitHub quale workflow lo ha costruito:

```bash
gh attestation verify emberdoor_<versione>_amd64.deb --repo fedcal/foundry \
  --signer-workflow fedcal/foundry/.github/workflows/desktop-release.yml
```

Il comando deve dire che la verifica è riuscita. Il pacchetto non ha una firma propria, quindi fai entrambi i controlli.

Se un controllo fallisce, elimina il file e [segnalalo](https://github.com/fedcal/foundry/issues). Non disattivare una protezione del sistema per installarlo.

## Installare

```bash
sudo apt install ./emberdoor_<versione>_amd64.deb
```

Il pacchetto mette l'app in `/opt/emberdoor`, aggiunge il comando `emberdoor` e una voce nel menu delle applicazioni, tra gli strumenti di sviluppo. `apt` installa le librerie di sistema richieste.

Verifica: apri **Emberdoor** dal menu delle applicazioni. Si apre una finestra sulla pagina Progetto.

L'installazione fa girare un file, `/opt/emberdoor/chrome-sandbox`, con i diritti di amministratore. Chromium lo usa per tenere la finestra dell'app isolata dal sistema. Non avviare l'app con `--no-sandbox`.

## Aggiornare

L'anteprima non scarica e non installa mai un aggiornamento. Che cosa può fare dipende da come è stato fatto il rilascio.

| Il rilascio | Che cosa fa l'app |
|---|---|
| ha le chiavi di aggiornamento | Cerca una versione nuova dopo l'avvio e ogni quattro ore. La pagina Informazioni ne mostra numero e note. |
| non ha le chiavi | Non cerca nulla. Le note del rilascio lo dicono, e controlli tu la pagina dei rilasci. |

Per aggiornare:

1. In **Informazioni** premi **Apri la pagina di download**, oppure apri tu i rilasci.
2. Scarica e [verifica](#verificare-ciò-che-hai-scaricato) il nuovo pacchetto.
3. Installalo sopra il vecchio con lo stesso comando `sudo apt install`.

Le tue impostazioni restano. Non fanno parte del pacchetto.

In un rilascio con le chiavi di aggiornamento, in **Informazioni**, sotto **Aggiornamenti**, ci sono anche **Controlla ora**, la scelta tra **Stabili** e **Beta** e quella per spegnere il controllo automatico. Un rilascio senza chiavi mostra solo il motivo e **Apri la pagina di download**.

### Spegnere gli aggiornamenti per tutto il computer

Un amministratore crea `/etc/emberdoor/policy.json` con questo contenuto:

```json
{"updates":"disabled"}
```

Il file può solo spegnere gli aggiornamenti. Se esiste e non si può leggere o capire, gli aggiornamenti sono spenti lo stesso.

## Rimuovere

Rimuovi il programma:

```bash
sudo apt remove emberdoor
```

Impostazioni, configurazioni dei progetti ed elenco di ciò che l'app ha fatto restano nella tua cartella personale. Per cancellare anche quelli, elimina questa cartella:

```bash
rm -r ~/.config/dev.federicocalo.foundry
```

Se hai impostato `XDG_CONFIG_HOME`, la cartella è lì invece che in `~/.config`. Rimuovere l'app non cambia nulla nei progetti né in Claude Code.
