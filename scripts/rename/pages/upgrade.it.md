---
title: Se usavi il nome precedente
description: Foundry ora si chiama Emberdoor. Che cosa eseguire una volta, che cosa continua a funzionare e come portare con te le regole dei permessi.
sidebar:
  order: 7
last_reviewed: "2026-12-24"
---

Emberdoor è il nuovo nome di Foundry, dalla versione 0.3.5. È lo stesso progetto, con lo stesso
maintainer, la stessa licenza e la stessa storia. Se non lo hai mai usato con il nome precedente,
questa pagina non ti serve.

## Da eseguire una volta

Nel terminale:

```bash
claude plugin marketplace update foundry
```

Poi riavvia Claude Code. I plugin installati tornano con il nuovo nome, per esempio
`emberdoor-core` al posto di `foundry-core`, e conservano i loro dati. Misurato su Claude Code
2.1.358 con un marketplace aggiunto da una cartella.

- Sul tuo computer il marketplace resta registrato come `foundry`. È previsto: Claude Code conserva
  il nome con cui è stato aggiunto.
- Non rimuovere il marketplace per aggiungerlo di nuovo: cancelleresti i dati salvati dai plugin.
- `claude plugin install emberdoor-dev@emberdoor` si ferma con un messaggio chiaro se salti
  l'aggiornamento qui sopra.

Un computer nuovo parte dal nuovo indirizzo:

```bash
claude plugin marketplace add fedcal/emberdoor
claude plugin install emberdoor-core@emberdoor
```

## Che cosa continua a funzionare

| Quello che hai oggi | Dopo l'aggiornamento |
|---|---|
| Un progetto con la cartella `.foundry/` | Funziona come prima, in quella cartella. Niente viene spostato o copiato |
| Il comando `foundry` nel suo percorso in un checkout, e le variabili `FOUNDRY_*` | Funzionano fino alla 0.5.0, accanto a `emberdoor` e `EMBERDOOR_*` |
| Le regole `deny` e `ask` sui nomi precedenti degli strumenti | Il plugin continua ad applicarle ai propri strumenti |
| Le regole `allow` sui nomi precedenti degli strumenti | Claude Code può chiederti di nuovo il permesso, finché non le porti con te |

Un progetto nuovo riceve la cartella `.emberdoor/`. Non rinominare a mano la cartella di un progetto
esistente: un collega o un job di CI fermo a una versione precedente cerca solo `.foundry/`, e
perderebbe ogni gate senza alcun messaggio. Se un progetto si ritrova con entrambe, vengono lette
tutte e due, vale il valore più severo di ogni impostazione e una deroga conta solo se è in entrambe.

## Portare con te le regole dei permessi

Prima guarda che cosa cambierebbe. Questo comando non scrive niente:

```bash
emberdoor migrate
```

`emberdoor` sta per `node /percorso/di/plugins/emberdoor-core/bin/emberdoor.mjs`. Poi, nel tuo
terminale e non dentro una sessione di Claude Code:

```bash
emberdoor migrate --apply
```

- Ogni regola `deny`, `ask` e `allow` su un nostro strumento, skill, agente o comando riceve una
  regola uguale con il nuovo nome, nello stesso file di impostazioni. Non è mai più ampia, e quella
  vecchia resta.
- Valgono le tue impostazioni e quelle del progetto. Le impostazioni gestite dalla tua organizzazione
  sono solo elencate: manda l'elenco a chi le gestisce.
- Le regole che contengono un percorso, come `Edit(.foundry/**)`, sono elencate e restano come sono.
- Dentro una sessione di Claude Code il comando non aggiunge mai una regola `allow`: lo fai solo tu.

Un plugin non può leggere le regole distribuite da un server di gestione, da un profilo del
dispositivo o dalla riga di comando, quindi niente le elenca. Se le usi, aggiungi tu i nuovi nomi.

## Se hai installato da un checkout

Un'installazione fatta con `scripts/install.mjs --mode local` punta ai file del tuo checkout.
Aggiorna il checkout, poi esegui `emberdoor migrate --apply` in ogni progetto, oppure esegui di nuovo
l'installer. Le voci che non sono nostre non vengono toccate.

## Link

Il repository è [fedcal/emberdoor](https://github.com/fedcal/emberdoor); GitHub porta lì chi usa
l'indirizzo precedente. Questo sito è su `emberdoor.federicocalo.dev`; i link al sito precedente non
vengono reindirizzati.
