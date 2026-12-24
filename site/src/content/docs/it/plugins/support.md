---
title: foundry-support
description: "Indicatori di soddisfazione calcolati dalle risposte grezze, ognuno con numero di risposte, periodo e tasso di risposta. In incubazione."
sidebar:
  order: 7.8
last_reviewed: "2026-12-24"
---

`foundry-support` è **in incubazione** e disattivato per impostazione predefinita. La prima parte
risponde a una domanda: che cosa si può dire a partire dalle risposte che i clienti hanno dato?

Non si rivolge mai a un cliente e non riporta mai un indicatore con meno risposte di quelle che
hai stabilito.

## Come si usa

```bash
node plugins/foundry-support/scripts/experience-metrics.mjs --study study.json --root .
```

`study.json` indica un CSV di risposte grezze con esattamente tre colonne (`date`, `question`,
`score`), il periodo, quante persone sono state interpellate e la scala di ogni domanda. I calcoli
disponibili sono tre: la quota di risposte pari o superiori a un livello, la quota in alto meno la
quota in basso e la media. Ogni riga stampata porta la sua definizione, il numero di risposte, il
periodo e il tasso di risposta.

Il minimo è `support.experience.minResponses` in `.foundry/config.json`. Non ha un valore
predefinito.

| Uscita | Significato |
|---|---|
| 0 | tutti gli indicatori stampati |
| 1 | un difetto: un valore scritto a mano, un voto fuori scala, più risposte che persone interpellate, o una colonna che potrebbe contenere dati personali. Non viene stampato nulla |
| 2 | un indicatore è stato trattenuto o non è calcolabile. Non è un esito positivo. Prevale su 1, e i difetti vengono comunque stampati |

## Limiti

- Un periodo alla volta; nessun confronto tra periodi e nessuna verifica di una differenza.
- Il numero di persone interpellate è quello che dichiari.
- Non realizzati: il controllo della base di conoscenza, le condizioni del programma fedeltà, la
  mappa del percorso e il service blueprint, il controllo degli stati dell'interfaccia e
  l'assistente rivolto ai clienti.
