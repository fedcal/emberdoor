---
title: Tenere i registri di sistemi, debito e decisioni tecnologiche
description: Tre registri con un controllo, per i sistemi che gestisci, le scorciatoie prese e ciò che adotti, mantieni e dismetti.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Usa questa pagina quando gestisci più di un sistema, o quando le decisioni sulle tecnologie sono sparse in molti
documenti e nessuno sa quali sono scadute.

I tre registri stanno in `.emberdoor/registers/`, in JSON o CSV.

| Registro | Plugin | Skill | Una riga è |
|---|---|---|---|
| `landscape` | `emberdoor-dev` | `keep-technology-registers` | un sistema: responsabile, ciclo di vita, destino, interfacce |
| `tech-debt` | `emberdoor-dev` | `keep-technology-registers` | una scorciatoia: evidenza, ore al mese, data di revisione |
| `technology-roadmap` | `emberdoor-research` | `technology-roadmap` | una tecnologia: adottare, mantenere o dismettere, mese, decisione |

## Controllare un registro

```bash
emberdoor register example landscape   # un file di partenza; sostituisci ogni riga di esempio
emberdoor register check landscape
```

| Codice di uscita | Significato |
|---|---|
| 0 | le righe rispettano tutte le regole |
| 1 | almeno un rilievo, per esempio `review-overdue` o `evidence-missing` |
| 2 | non misurabile: nessun file, nessuna riga o un'impostazione che non hai scelto |

## Un'impostazione che scegli tu

Il controllo di `landscape` confronta il registro con ciò che rilasci. Indica quali file segnalano un'unità
rilasciata nella chiave `architecture.deployableUnits` della configurazione del progetto, come elenco di glob, per
esempio `**/Dockerfile`. Modifica quel file di persona. Ogni file che corrisponde deve comparire nel campo `units`
di una riga. Senza la chiave, o se nulla corrisponde, il controllo risponde 2.

## Cosa non dice un controllo pulito

Non dice che l'elenco è completo, che un destino è giusto o che un mese sarà rispettato. Il destino di un sistema è
una raccomandazione con la sua evidenza, mai la garanzia che una migrazione sia sicura.

Non ci sono ancora: il registro di residenza dei dati, la linea di base del comportamento, i piani di migrazione e
le prove di passaggio, i registri dei prodotti dati e il controllo della postazione.
