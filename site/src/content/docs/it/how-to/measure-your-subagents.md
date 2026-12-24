---
title: Vedere come sono finiti i subagenti
description: Scoprire quanti subagenti hanno lasciato il lavoro su disco, quanti hanno finito i turni e quanto lavoro interrotto è stato ripreso.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Usa questa pagina quando un'ondata di subagenti è tornata con poco e vuoi sapere perché: ha finito presto,
ha esaurito i turni o è stata fermata da un errore.

Esegui `foundry orchestration report` dopo l'ondata. I numeri qui sotto sono un esempio.

```text
wave w1: 5 subagent(s)
  durable output  3 of 5 (60%)
  turn limit      1 of 5 (20%)
  salvage         1 of 2 (50%)
  ended           completed 2, turn-limit 1, error 1, unknown 0
  no return       1: still running, or ended without telling anyone
```

## Leggere il report

- **durable output**: subagenti che hanno lasciato un commit o un artefatto accettato dalla blackboard.
- **turn limit**: subagenti fermati a metà del lavoro con tutti i turni usati.
- **salvage**: tra quelli interrotti, quanti hanno lasciato un handoff `partial` che lo stesso agente ha poi
  completato in meno turni.
- **unknown**: fermato a metà del lavoro, con turni ancora disponibili o senza un limite dichiarato. Non è
  mai contato come completato.

L'ultima sezione confronta i turni usati da ogni agente con il suo `maxTurns`. Un agente che si ferma spesso
al limite ha bisogno di un compito più piccolo o di un limite più alto.

`--wave <nome>` limita il report a un'ondata, `--json` stampa gli stessi numeri per un programma. Un
subagente che non ha scritto nulla sulla blackboard non nomina un'ondata: è contato in quella della sua
sessione, o sotto la sessione quando questa ha lavorato su più ondate.

## Da dove vengono i numeri

Quando un subagente parte e quando si ferma, Foundry scrive una riga in `.foundry/metrics/events.jsonl`. Il
motivo è letto dal trascritto del subagente, sulla tua macchina. Si conservano solo conteggi, id e parole
fisse, mai il testo, e nulla viene inviato.

Claude Code non documenta se chiama l'hook quando un subagente raggiunge il limite di turni. Se non lo fa,
quel subagente compare sotto `no return`. Il report non può fermare né avvisare un subagente: conta soltanto.

## Verificare

Il comando esce con `0` quando ha misurato qualcosa, con `2` quando il registro manca o non contiene alcun
motivo. I subagenti eseguiti prima di questa versione sono contati come `not recorded`.
