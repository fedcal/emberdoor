---
title: emberdoor-robotics
description: "Per il software dei robot e il firmware: controlli sui pacchetti, un gate di simulazione e un caso d'uso seguito in quattro passi. Non ha comandi per muovere una macchina."
sidebar:
  order: 33
last_reviewed: "2026-12-31"
---

`emberdoor-robotics` è **in incubazione** e spento per impostazione predefinita. Serve quando scrivi nodi ROS o firmware, oppure quando
vuoi sapere se un caso d'uso per un robot è pronto per il passo successivo.

:::caution[Non certifica nulla]
Non certifica mai che una macchina è sicura, e non dichiara mai un livello di prestazione o una conformità. A una persona
viene chiesta conferma prima dei [programmi in elenco](/it/reference/gates/physical-actuation/) che possono raggiungere una
macchina; un programma che non è in elenco, o avviato da uno script, passa senza domanda. Una simulazione superata non dice nulla sull'hardware.
:::

Ogni comando finisce allo stesso modo: **0** niente da sistemare, **1** qualcosa da guardare, **2** non si è potuto misurare.

## Guarda un workspace

```bash
emberdoor.mjs robotics workspace
emberdoor.mjs robotics review src/drv
```

```text
src/drv/node.py:4  publishes to the command topic "/robot/cmd_vel", and this file declares no parameter that limits its rate or its size
src/drv/node.py:5  listens to the command topic "joint_commands", and nothing in this file stops when the commands stop coming
```

Il primo comando elenca ogni pacchetto con il livello di qualità dichiarato da chi lo mantiene, e la distribuzione ROS 2 nominata dai
tuoi file. Le date di fine supporto vengono da un elenco datato con la sua fonte. Una distribuzione che non è nell'elenco è non determinata.

## Simula prima dell'hardware

Di' come fai la simulazione, in `.emberdoor/config.json`:

```json
{ "robotics": {
  "hardwarePaths": ["src/control"],
  "simulation": { "command": "./run-sim.sh", "scenarios": "sim/scenarios", "resultGlob": "sim/results/*.xml" }
} }
```

`emberdoor.mjs robotics simulate` la esegue e registra che cosa è passato. Avvia il tuo comando, quindi che
cosa fa quel comando lo sai tu: rifiuta i programmi in elenco che scrivono su una scheda, un bus o una porta, chiede prima
a una persona quando il comando avvia il programma di un robot, e non vede dentro uno script come `./run-sim.sh`.

Da quel momento, quando per un comando in elenco viene [chiesta conferma](/it/reference/gates/physical-actuation/), la domanda dice se il risultato copre ancora il codice di
controllo e nomina i file cambiati.

## Firmware

`emberdoor.mjs robotics firmware` trova gestori di interrupt che aspettano, variabili condivise non volatile e toolchain senza versione, poi
esegue il tuo strumento di analisi e conta che cosa ha trovato. `emberdoor.mjs robotics build` registra una build: lo stesso commit che
produce un file diverso viene segnalato come "build not reproducible".

## Un caso d'uso in quattro passi

```bash
emberdoor.mjs robotics assess docs/use-case.md
```

Valutazione, simulazione, prova sull'hardware, messa in esercizio. Ogni passo richiede i suoi documenti e un "sì" registrato da una persona.
Un passo non è mai pronto finché uno precedente è aperto. Questo comando ha bisogno del pacchetto robotica di
[emberdoor-industry](/it/plugins/industry/).

## Che cosa non fa

Non contiene un simulatore né uno strumento di analisi. Non ha comandi propri che avviano un nodo o scrivono su una
scheda, e non propone velocità, forze o tempi di arresto. I comandi che configuri per la simulazione e l'analisi sono tuoi. I suoi controlli sul codice indicano punti da guardare: un limite può stare in un altro file.
