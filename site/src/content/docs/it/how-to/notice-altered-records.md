---
title: Accorgersi di un registro alterato
description: Concatenare azioni, decisioni e approvazioni con emberdoor records, vedere dove la catena si rompe, tenere un'ancora esterna e sapere cosa non dimostra.
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

Un registro che chiunque può modificare a posteriori è una prova debole. `emberdoor records` tiene una
catena di hash sui tuoi registri in `.emberdoor/audit/chain.jsonl`, e un solo comando dice se, e dove,
non corrispondono più.

Da solo non firma nulla e non impedisce una modifica. La rende visibile.

## Sigillare e controllare

```bash
emberdoor records seal      # concatena tutto ciò che non è ancora coperto
emberdoor records check     # confronta i registri con la catena
```

Un record è coperto dal momento in cui lo sigilli. Nulla viene sigillato da solo. In modo predefinito
`seal` sigilla solo i record che git traccia: prima `git add`, poi `seal`, poi il commit insieme alla catena.
Dice quanti ne ha lasciati fuori e perché. Un file che git non traccia, come una ricevuta di completamento,
viene sigillato solo se lo indichi con `--include <file>`; una volta nella catena resta coperto.

| Record | Come viene concatenato |
|---|---|
| `.emberdoor/audit/actions.jsonl`, `.emberdoor/decisions.jsonl` | un anello per ogni riga completa |
| `.emberdoor/approvals.json`, ricevute in `.emberdoor/scratch/receipts/` | un anello per l'intero file, se il file esiste; git ignora le ricevute, quindi vanno indicate |
| Qualsiasi altro file indicato con `--include <file>` | per riga se finisce in `.jsonl`, altrimenti intero; una volta sigillato viene controllato senza indicarlo di nuovo |

| Uscita | Significato |
|---|---|
| 0 | ogni anello tiene e ogni record sigillato è com'era, a parte i fine riga (vedi l'ultima sezione) |
| 1 | qualcosa non tiene; la riga `BREAKS` indica il primo anello, il file e la riga |
| 2 | non è stato possibile misurare: nessuna catena, qualcosa che non si è potuto leggere, un file sigillato che non è su questo computer, per `seal` nessuna risposta da git, una catena in una seconda cartella di stato, un argomento errato. Possono comparire anche righe `BREAKS` |

Un collegamento o una cartella dove dovrebbe esserci un record non viene mai ignorato: è `BREAKS` se il
percorso era sigillato e `UNREAD` se non lo era. Un record che non si ha il permesso di leggere è `UNREAD`. Un progetto ha una sola catena. Se un'altra
cartella di stato ne contiene una seconda, `check` la nomina e risponde 2, e `seal` non sigilla nulla finché
non hai capito perché sono due. In un progetto che ha ancora una cartella di stato più vecchia, `seal` stampa
il percorso della catena: usa quello.

I record senza anello sono elencati come `not covered`. Non è un errore: un progetto esistente resta
valido, e senza alcuna catena il controllo risponde 2, mai 0.

## Quando un file cambia per un buon motivo

Approvazioni e ricevute vengono riscritte sul posto: modifichi un'approvazione, oppure una sessione si
ferma di nuovo e la sua ricevuta viene sostituita. Il controllo lo segnala come file cambiato, e
`seal` si rifiuta di proseguire finché non dici che il cambiamento è atteso:

```bash
emberdoor records seal --accept-changed
```

L'impronta precedente resta nella catena. Una **riga** di un registro alterata o rimossa non viene mai
accettata in questo modo. Se ne trovi una, scopri cosa è successo; per ricominciare devi spostare tu il
file della catena, e un'ancora che hai conservato mostrerà che l'hai fatto.

## In una copia del progetto

Il controllo confronta la catena con i record stessi. Un clone contiene i record che git traccia, quindi fai
il commit del registro delle azioni e delle approvazioni insieme alla catena: prima leggi il registro,
contiene comandi e può contenere segreti. Un record che git tracciava quando è stato sigillato e che manca è
segnalato come sparito, e `check` risponde 1.

Ogni anello dice se il file era tracciato da git quando è stato sigillato, e l'hash dell'anello copre questa
nota. Un file che manca viene giudicato dalla nota, non da ciò che git dice oggi: ignorarlo o toglierlo da git
in seguito non cambia nulla. Un file che era tracciato in almeno uno dei sigilli successivi all'ultima rimozione
accettata, e manca, è sparito, e `check` risponde 1. Fare il commit di un file dopo il sigillo non rinnova la
nota: un file invariato non riceve un nuovo anello.

Un file che git non tracciava in nessuno di quei sigilli, come una ricevuta che qualcuno ha indicato, quando
manca è `not on this computer`: `check` e `anchor` rispondono 2, e `anchor` non stampa alcuna ancora. `seal`
aggiunge comunque ciò che c'è, e risponde 2 anche lui. Non c'è modo di accettare un file così come rimosso,
quindi una catena che ne contiene uno risponde 2 ovunque il file manchi, anche sul tuo computer se lo cancelli.

`check` non chiede nulla a git per giudicare un record; legge da git solo per `--anchor-commit`. `seal` chiede a
git quali record traccia. Dove git non può rispondere, come in una cartella che non è un repository, `seal` non
sigilla nulla e risponde 2, a meno che ogni record che prenderebbe sia già nella catena o indicato con
`--include`. Un file sigillato lì non porta la nota ed è giudicato come tracciato.

## Tenere un'ancora all'esterno

La catena sta accanto ai record. Chi può scrivere entrambi può cambiare un record, cancellare la catena
e sigillare di nuovo, oppure tagliare gli ultimi anelli: un `check` semplice passa. Vale anche per
l'agente di cui si registrano le azioni: nessun gate protegge il registro o la catena dai suoi comandi
di shell. Lo mostra soltanto una copia conservata dove quella persona non può scrivere.

Un'ancora, o una firma, copre il proprio anello e quelli precedenti. Gli anelli successivi a quello
ancorato o firmato si possono ancora tagliare o riscrivere, e il controllo passa. Prendi una nuova ancora
dopo ogni sigillo.

```bash
emberdoor records anchor                       # stampa <numero anello>:<hash>
emberdoor records check --anchor 12:9f2c...    # la riga che hai conservato
```

Oppure fai il commit della catena e confrontala con un commit:

```bash
git add .emberdoor/audit/chain.jsonl && git commit -m "record anchor"
git rev-parse HEAD                                       # conserva questo id altrove
emberdoor records check --anchor-commit <id del commit conservato>
```

Indica l'id del commit, conservato altrove: un nome di ramo o `HEAD` segue chiunque possa fare commit, che
può riscrivere la catena e farne di nuovo il commit senza riscrivere la storia. Un commit che esiste solo in
locale può anche essere scartato; se git non riesce più a leggerlo, `check` risponde 2.

## Firma

Una firma Ed25519 su un anello copre quell'anello e tutti i precedenti. Crea la coppia di chiavi una volta
sola, fuori dal progetto, con OpenSSL; Emberdoor non crea chiavi:

```bash
openssl genpkey -algorithm ed25519 -out /altrove/records.pem
openssl pkey -in /altrove/records.pem -pubout -out /altrove/records.pub.pem
```

Sigilla, firma l'ultimo anello e conserva la dichiarazione:

```bash
emberdoor records seal
emberdoor records sign --private-key /altrove/records.pem --out /altrove/head.sig.json
emberdoor records check --signature /altrove/head.sig.json --public-key /altrove/records.pub.pem
```

`sign` rifiuta una chiave che si trova dentro il progetto, anche raggiunta con un collegamento, una chiave con
passphrase e una catena che non regge. Non stampa né copia mai la chiave. **Chi può leggere la chiave può
firmare**, e vale anche per un agente che gira con il tuo account: una chiave su un altro computer, dove copi
la catena e firmi, dice di più di una nella tua cartella personale. `check` esce con 1 quando la firma non è
di quella chiave, o quando l'anello firmato non è più nella catena, e avvisa se la chiave pubblica si trova
dentro il progetto.

La dichiarazione è `{"v":1,"seq":12,"head":"<hash dell'anello>","algorithm":"ed25519","signature":"<base64>"}`,
e i byte firmati sono le tre righe `record-chain.1 head`, il numero dell'anello e il suo hash, ciascuna
chiusa da un ritorno a capo (LF): anche un altro strumento può firmarla o verificarla.

## Cosa non dimostra

- Che un record fosse vero. Una riga scritta falsamente viene concatenata fedelmente come una vera.
- Nulla su una modifica fatta prima che il record fosse sigillato.
- Un cambio dei fine riga. CRLF e LF sono letti come uguali, anche in un file binario indicato con
  `--include`, e così l'ultimo ritorno a capo di un registro.
- Nulla sulle righe aggiunte dopo l'ultimo sigillo: sono segnalate come non coperte.
- Senza un'ancora, che la catena non sia stata riscritta o tagliata; con un'ancora, nulla sugli anelli successivi.
- Che qualcosa sia successo, se non ne è stato scritto alcun record.
- Nulla sugli hook o sul rilascio che hai installato. Per questo vedi [Limiti](/it/start/limits/).
