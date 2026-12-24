---
title: Accorgersi di un registro alterato
description: Concatenare il registro delle azioni, le approvazioni e le ricevute con foundry records, vedere dove la catena si rompe, tenere un'ancora esterna e sapere cosa non dimostra.
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

Un registro che chiunque può modificare a posteriori è una prova debole. `foundry records` tiene una
catena di hash sui tuoi registri in `.foundry/audit/chain.jsonl`, e un solo comando dice se, e dove,
non corrispondono più.

Da solo non firma nulla e non impedisce una modifica. La rende visibile.

## Sigillare e controllare

```bash
foundry records seal      # concatena tutto ciò che non è ancora coperto
foundry records check     # confronta i registri con la catena
```

Un record è coperto dal momento in cui lo sigilli. Nulla viene sigillato da solo: esegui `seal` dopo
il lavoro che vuoi conservare, per esempio prima di un commit.

| Record | Come viene concatenato |
|---|---|
| `.foundry/audit/actions.jsonl`, `.foundry/decisions.jsonl` | un anello per ogni riga completa |
| `.foundry/approvals.json`, ricevute in `.foundry/scratch/receipts/` | un anello per l'intero file, se il file esiste |
| Qualsiasi altro file indicato con `--include <file>` | per riga se finisce in `.jsonl`, altrimenti intero; una volta sigillato viene controllato senza indicarlo di nuovo |

| Uscita | Significato |
|---|---|
| 0 | ogni anello tiene e ogni record sigillato è com'era |
| 1 | qualcosa non tiene; la riga `BREAKS` indica il primo anello, il file e la riga |
| 2 | non è stato possibile misurare: nessuna catena, un file illeggibile, un argomento errato |

I record senza anello sono elencati come `not covered`. Non è un errore: un progetto esistente resta
valido, e senza alcuna catena il controllo risponde 2, mai 0.

## Quando un file cambia per un buon motivo

Approvazioni e ricevute vengono riscritte sul posto: modifichi un'approvazione, oppure una sessione si
ferma di nuovo e la sua ricevuta viene sostituita. Il controllo lo segnala come file cambiato, e
`seal` si rifiuta di proseguire finché non dici che il cambiamento è atteso:

```bash
foundry records seal --accept-changed
```

L'impronta precedente resta nella catena. Una **riga** di un registro alterata o rimossa non viene mai
accettata in questo modo. Se ne trovi una, scopri cosa è successo; per ricominciare devi spostare tu il
file della catena, e un'ancora che hai conservato mostrerà che l'hai fatto.

## Tenere un'ancora all'esterno

La catena sta accanto ai record. Chi può scrivere entrambi può cambiare un record, cancellare la catena
e sigillare di nuovo, oppure tagliare gli ultimi anelli: un `check` semplice passa. Lo mostra soltanto
una copia conservata dove quella persona non può scrivere.

```bash
foundry records anchor                       # stampa <numero anello>:<hash>
foundry records check --anchor 12:9f2c...    # la riga che hai conservato
```

Oppure fai il commit della catena e confrontala con un commit. Git viene letto solo se lo chiedi:

```bash
git add .foundry/audit/chain.jsonl && git commit -m "record anchor"
foundry records check --anchor-commit HEAD
```

Un commit locale può essere riscritto da chi può scrivere nel repository. Un commit già inviato a un
ramo che rifiuta i push forzati, oppure la riga stampata conservata in un altro sistema, è un'ancora
più forte.

## Firma: solo la verifica

Una firma Ed25519 su un anello copre quell'anello e tutti i precedenti. Foundry contiene la metà che
verifica:

```bash
foundry records check --signature head.sig.json --public-key /altrove/records.pub.pem
```

La dichiarazione è `{"v":1,"seq":12,"head":"<hash dell'anello>","algorithm":"ed25519","signature":"<base64>"}`,
e i byte firmati sono le tre righe `record-chain.1 head`, il numero dell'anello e il suo hash, ciascuna
chiusa da un ritorno a capo (LF). La chiave privata deve restare fuori dal progetto e non va mai data a
Foundry. **Foundry non firma e non crea chiavi**, e non esiste ancora alcuna catena firmata di un
rilascio. Il comando avvisa se la chiave pubblica si trova dentro il progetto.

## Cosa non dimostra

- Che un record fosse vero. Una riga scritta falsamente viene concatenata fedelmente come una vera.
- Nulla su una modifica fatta prima che il record fosse sigillato.
- Nulla sulle righe aggiunte dopo l'ultimo sigillo: sono segnalate come non coperte.
- Senza un'ancora, che la catena non sia stata riscritta o tagliata.
- Che qualcosa sia successo, se non ne è stato scritto alcun record.
- Nulla sugli hook o sul rilascio che hai installato. Per questo vedi [Limiti](/foundry/it/start/limits/).
