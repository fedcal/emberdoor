---
title: Governance
description: Chi decide in Foundry, come una decisione si registra e si riapre, come proporre una modifica e che cosa non è ancora definito, compresa la successione.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Questa pagina descrive la situazione al 2026-12-24. Il file `GOVERNANCE.md` nella radice del repository, [`GOVERNANCE.md`](https://github.com/fedcal/foundry/blob/main/GOVERNANCE.md), dice la stessa cosa in breve.

## Chi decide

Decide un solo maintainer: Federico Calò, account GitHub `fedcal`. Il file `CODEOWNERS` indica quell'account come responsabile di ogni percorso, e il suo stesso commento dice che le voci per percorso registrano l'intento e instradano la revisione ma non riducono il numero di persone che possono revisionare.

Le modifiche arrivano su `main` tramite una pull request con i controlli verdi. Nessuna seconda persona deve approvarla e il maintainer può unirla prima che i controlli finiscano.

La roadmap tratta questo fatto come un rischio, non come un pregio. Il rischio R1, valutato «esistenziale», dice: se il maintainer diventa indisponibile, ogni milestone si ferma e nessuno può revisionare un gate.

## Che cosa non è definito

- **La successione.** Non esiste un piano di successione. Nessun'altra persona ha diritti di commit e nessun processo indica chi subentra.
- **Un piano decisionale con una persona nel ciclo.** Il maintainer ne definirà uno più avanti. Oggi non esiste e non è promessa alcuna data.

## Come si registra una decisione

Esistono tre registri, ciascuno per un tipo diverso di decisione.

| Registro | Che cosa contiene | Regola |
|---|---|---|
| Numeri D | Una decisione del maintainer su una domanda, in `ROADMAP.md` sezione 7.2: che cosa si chiedeva, che cosa si è deciso, dove si applica. | Una decisione superata resta nella tabella, marcata come superata. |
| ADR | Una decisione architetturale, un file ciascuna in [`docs/adr/`](https://github.com/fedcal/foundry/tree/main/docs/adr). Ne esistono otto: sette accettati (quattro il 2026-11-29 e tre il 2026-12-08) e l'ADR-0009, proposto il 2026-12-24. | Dopo l'accettazione un record non si modifica, salvo la riga di stato. Un cambiamento è un nuovo record che sostituisce il vecchio. |
| Revisioni della roadmap | Un cambiamento del piano, nella sezione 11 di [`ROADMAP.md`](https://github.com/fedcal/foundry/blob/main/ROADMAP.md). | Nulla si cancella né si rinumera, e ogni revisione dice che cosa supera. |

## Come si riapre una decisione

La sezione 8 della roadmap elenca i trigger di ripianificazione, numerati da `T1` in poi, ciascuno con una soglia misurabile, un modo per rilevarlo e una risposta. Un trigger che scatta viene registrato come fatto di decisione nella memoria di progetto, la roadmap riceve una revisione datata e decide il maintainer. Nient'altro riapre una decisione, e un ADR non si riapre modificandolo.

## Come proporre una modifica

1. Chiedi o lancia l'idea in [GitHub Discussions](https://github.com/fedcal/foundry/discussions) se non è ancora un difetto o una richiesta concreta.
2. Apri una [issue](https://github.com/fedcal/foundry/issues/new/choose) con il modulo adatto quando si tratta di un bug, di una pagina sbagliata o mancante o di un nuovo asset.
3. Il maintainer registra una modifica accettata come riga con numero D, come ADR o come revisione della roadmap. Una pull request che cambia un contratto, un gate o le regole di scrittura è revisionata rispetto a [`AUTHORING.md`](https://github.com/fedcal/foundry/blob/main/AUTHORING.md).

[Comunità e supporto](/foundry/it/project/community/) dice che cosa includere e che cosa non verrà accettato. [Contribuire](/foundry/it/project/contributing/) descrive i controlli che una pull request deve superare.
