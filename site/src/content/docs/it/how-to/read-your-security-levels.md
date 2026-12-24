---
title: Leggere i propri livelli di sicurezza
description: Vedere in una schermata che cosa Foundry nega, chiede e non vede in un progetto, categoria per categoria, e quale impostazione lo ha deciso.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Usa questa pagina per rispondere a "che cosa ferma Foundry qui, e che cosa no?" senza leggere la
configurazione.

Esegui `foundry security` nel progetto. Non modifica nulla.

```text
category    level    origin  what Foundry does                            label    does NOT catch
shell       standard team    destructive commands: denies                 partial  child processes
git         standard team    commands that lose history: denies           partial  run-time text
network     standard team    a download piped to a shell: denies          partial  sockets, DNS
fileWrites  standard team    protected paths: asks; unread files: asks    enforced child processes
```

Sono mostrate le prime quattro righe di sei; seguono `secrets` e `connectors`.

## Leggere la schermata

- **level**: `relaxed`, `standard`, `strict` o `locked`, dal meno al più restrittivo.
- **what Foundry does**: `denies` ferma la chiamata, `asks` aspetta una persona, `records` la annota soltanto.
- **label**: `enforced` significa che un hook decide ogni chiamata che riceve. `partial` significa lo
  stesso, per un pattern che si può scrivere in altro modo. `advisory` significa che nulla ferma la chiamata.
- **does NOT catch**: la risposta onesta più breve. `foundry security --explain git` dà quella completa.

Sotto la tabella ci sono le protezioni che nessun livello può abbassare, gli override in vigore, le tue
regole e quante volte i gate sono scattati. Una riga che inizia con `FLOOR OFF` nomina l'impostazione che
ha tolto una di quelle protezioni.

La categoria `network` legge solo il testo dei comandi, non è un firewall in uscita: ferma un download
passato a una shell, e non vede un programma che apre da sé una connessione.

## Da dove viene il livello

Oggi i livelli seguono `enforcement`: `gate` è `standard` ovunque, `warn` rende `relaxed` le categorie
`shell`, `git` e `network`. I gate leggono quell'impostazione, non il livello, e nessuna impostazione
cambia una sola categoria. Una chiave `securityLevels` nella configurazione viene mostrata come non letta
da alcun gate, e il comando esce con `1`, perché nessuno ci faccia affidamento. I motivi sono nella
[decisione registrata](https://github.com/fedcal/foundry/blob/main/docs/adr/0005-security-levels-as-category-decisions.md).

`foundry security --table` stampa ogni categoria a ogni livello. Dove due livelli decidono allo stesso modo, lo dice.

## Verificare

Il comando esce con `0` quando ha stampato lo stato, con `1` quando è impostata una chiave che nessuno
legge e con `2` quando non ha potuto misurare. Un test nel repository manda alcune centinaia di chiamate
attraverso gli hook veri e confronta ogni risposta con questa tabella, così la schermata e i gate non
possono divergere senza che si veda. Quante volte un livello ferma un lavoro innocuo non è stato misurato,
e il comando lo dice.
