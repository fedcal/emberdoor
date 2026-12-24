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

Poi riavvia Claude Code. I plugin che avevi abilitato tornano con il nuovo nome, per esempio
`emberdoor-core` al posto di `foundry-core`. Un plugin installato ma disabilitato resta in elenco con
il nome e la versione precedenti: se lo vuoi, installalo con il nuovo nome. Misurato il 2026-12-24 con
Claude Code 2.1.358 e un marketplace aggiunto come repository.

- Non rimuovere il marketplace per aggiungerlo di nuovo: cancelleresti i dati salvati dai plugin.

Un computer nuovo parte dal nuovo indirizzo:

```bash
claude plugin marketplace add fedcal/emberdoor
claude plugin install emberdoor-core@emberdoor
```

## Scrivi `@foundry`, non `@emberdoor`

Sul tuo computer il marketplace resta registrato come `foundry`, perché Claude Code conserva il nome
con cui è stato aggiunto. Ogni comando che nomina il marketplace prende quel nome:

```bash
claude plugin marketplace update foundry
claude plugin update emberdoor-core@foundry
claude plugin install emberdoor-research@foundry
```

Dove questo sito scrive `@emberdoor` o `marketplace update emberdoor`, scrivi `foundry`. Con
`emberdoor` Claude Code risponde che il marketplace o il plugin non si trova.

## Che cosa continua a funzionare

| Quello che hai oggi | Dopo l'aggiornamento |
|---|---|
| Un progetto con la cartella `.foundry/` | Funziona come prima, in quella cartella. Niente viene spostato o copiato |
| Il comando `foundry` nel suo percorso in un checkout, e le variabili `FOUNDRY_*` | Funzionano fino alla 0.5.0, accanto a `emberdoor` e `EMBERDOOR_*` |
| Le regole `deny` e `ask` sui nomi precedenti degli strumenti | Il plugin continua ad applicarle ai propri strumenti |
| Le regole `allow` sui nomi precedenti degli strumenti | Claude Code può chiederti di nuovo il permesso, finché non le porti con te |
| I nostri strumenti con i nomi precedenti, in un'installazione locale | Sono trattati come strumenti che agiscono fuori dal tuo computer, quindi chiedono conferma, finché non esegui `emberdoor migrate --apply` |

Se una variabile o un'impostazione di profilo è presente con entrambi i nomi, conta il nome nuovo. Due
variabili non hanno più il nome precedente: `FOUNDRY_WAVE` ora è `EMBERDOOR_WAVE` e
`FOUNDRY_BENCH_SCRATCH` ora è `EMBERDOOR_BENCH_SCRATCH`. Nessun gate le legge.

Un progetto nuovo riceve la cartella `.emberdoor/`, che una versione precedente non vede: chi lavora
su quel progetto deve avere la 0.3.5 o una successiva, altrimenti lavora senza gate e senza alcun
messaggio.

Non rinominare a mano la cartella di un progetto esistente: un collega o un job di CI fermo a una versione precedente cerca solo `.foundry/`, e
perderebbe ogni gate senza alcun messaggio. Se un progetto si ritrova con entrambe, vengono lette
tutte e due, vale il valore più severo di ogni impostazione e una deroga conta solo se è in entrambe.

## Portare con te le regole dei permessi

Prima guarda che cosa cambierebbe. Questo comando non scrive niente:

```bash
emberdoor migrate
```

`emberdoor` sta per
`node ~/.claude/plugins/marketplaces/foundry/plugins/emberdoor-core/bin/emberdoor.mjs`, la copia del
marketplace che Claude Code conserva (in un checkout: `node plugins/emberdoor-core/bin/emberdoor.mjs`). Poi:

```bash
emberdoor migrate --apply
```

- Ogni regola `deny` e `ask` su un nostro strumento, skill, agente o comando riceve una regola uguale
  con il nuovo nome, nello stesso file di impostazioni. Quella vecchia resta.
- Le regole `allow` non vengono mai scritte. Il comando stampa le tue con il nuovo nome, pronte da
  incollare: niente è consentito finché non le aggiungi tu.
- Quello che devi cambiare a mano viene per primo, con il file e la riga: le regole `deny` e `ask` che
  non si possono tradurre, come `Edit(.foundry/**)` o `Bash(found*)`; le regole nelle impostazioni
  delle cartelle interne al progetto; i tuoi hook e i tuoi agenti che nominano un nostro strumento.
  Finché non aggiungi lo stesso con il nuovo nome, per quel nome non valgono.
- Conta solo ciò che forniscono i nostri plugin. Un tuo server chiamato `foundry` non viene toccato, e
  nemmeno le sue regole.
- Valgono le tue impostazioni e quelle del progetto. Le impostazioni gestite dalla tua organizzazione
  sono solo elencate: manda l'elenco a chi le gestisce.
- Una regola `allow` nelle tue impostazioni personali vale in ogni progetto. Prima di incollarne una
  lì, esegui il comando anche negli altri, così vengono portate con te anche le loro regole `deny`.
- Un elenco che rifiuta il nostro server per nome, come `disabledMcpjsonServers`, riceve il nuovo nome
  nello stesso file. Se quell'elenco è in un file che il comando non scrive, o se un file di
  impostazioni non si può leggere, il server conserva il nome precedente e il comando dice perché.
- La memoria dei nostri agenti non viene mai copiata. Il comando elenca ogni cartella con il nuovo
  nome. Per conservare ciò che un agente ricorda, scrivi prima per il nuovo nome ogni regola, hook o
  voce della sandbox che hai sulla vecchia cartella, poi copia la cartella e lascia l'originale alle
  versioni precedenti.
- Ogni file modificato viene sostituito per intero. Il comando stampa dove conserva il contenuto di
  prima, in un posto che git non mostra. Può contenere gli stessi segreti: cancellalo quando non ti
  serve più.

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
