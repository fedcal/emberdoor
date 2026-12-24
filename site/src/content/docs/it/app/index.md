---
title: "Emberdoor, l'app per computer"
description: "Che cosa fa Emberdoor nella prima anteprima, che cosa non fa ancora e da dove partire."
sidebar:
  order: 0
last_reviewed: "2026-12-24"
---

Emberdoor è una finestra su un progetto che usa Foundry. Gira sul tuo computer, sulla cartella del tuo progetto, con i tuoi account. È gratuita, open source con licenza Apache 2.0, e fatta da una persona privata.

La prima anteprima è **solo per Linux**, come pacchetto `.deb` per Debian e Ubuntu a 64 bit. La versione per macOS arriva più avanti. Per Windows non c'è un download.

## Che cosa fa

- Apre la cartella di un progetto e mostra se Claude Code, il plugin Foundry e Node.js sono sul tuo computer.
- Esegue `foundry doctor` e mostra ogni riga del risultato.
- Conserva una configurazione del progetto: tenant, ambienti, approvatori, strumenti.
- Mostra le guide per collegare le tue piattaforme.
- Apre il tuo Claude Code nella cartella del progetto.
- Parla italiano e inglese, con finestra chiara o scura.

## Che cosa non fa ancora

- **La pagina Approvazioni è una demo.** Versioni, attività e persone sono inventate. Una decisione presa lì non pubblica e non ferma nulla.
- Non fa avanzare un'attività in un ciclo di consegna. Quel ciclo non è collegato.
- Non legge lo stato di GitHub, Jira, Slack, GitLab o Linear. Può verificare solo Foundry.
- Non ha una chat con gli agenti né un terminale.
- Non installa gli aggiornamenti da sola.
- Non ricorda quale progetto era aperto. A ogni avvio scegli di nuovo la cartella.

Emberdoor non serve per usare Foundry. I plugin funzionano in Claude Code anche senza.

## Dove andare ora

- [Installare, verificare e rimuovere](/foundry/it/app/install/)
- [Il primo avvio](/foundry/it/app/first-start/)
- [Privacy: che cosa resta e che cosa esce](/foundry/it/app/privacy/)
- [Problemi e risposte](/foundry/it/app/problems/)
