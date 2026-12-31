---
title: Registri
description: Tieni un elenco che conta, come debiti, diritti o scadenze, e controllalo con un comando. Il formato, i tipi di campo, le regole e i risultati.
sidebar:
  order: 9
last_reviewed: "2026-12-24"
---

Un registro è un elenco che il tuo progetto tiene: che cosa scade, quali scorciatoie hai preso, chi ti ha
permesso di usare un'immagine. Un reparto descrive il registro come dati e un solo motore in
`emberdoor-core` controlla le righe che scrivi. Questa pagina è per chi tiene un registro e per chi ne
aggiunge uno.

## Tenere un registro

```bash
emberdoor register list                 # che cosa descrivono i plugin attivi e che cosa tiene questo progetto
emberdoor register show obligations     # i suoi campi e le sue regole, a parole
emberdoor register example obligations  # un file da cui partire
emberdoor register check obligations    # lo controlla
emberdoor register check                # controlla tutti i registri di questo progetto
```

Salva l'esempio come `.emberdoor/registers/obligations.json`, poi sostituisci ogni riga di esempio con le tue:

```json
{
  "register": "obligations",
  "rows": [
    {
      "id": "domain-2027",
      "obligation": "Renew the domain example.com",
      "department": "emberdoor-ops",
      "period": "2027",
      "due": "2027-03-01",
      "source": { "title": "Registrar page", "url": "https://example.com/renewals", "checkedOn": "2026-12-24" },
      "owner": "Ada Example",
      "state": "open"
    }
  ]
}
```

Se non ci sono righe, scrivi perché, altrimenti il controllo risponde che non ha misurato nulla:
`"rows": [], "emptyBecause": "abbiamo cercato il 2026-12-24 e non ce ne sono"`.

### Usare un foglio di calcolo

`emberdoor register example obligations --csv` stampa l'intestazione. Salva il foglio come
`.emberdoor/registers/obligations.csv`; tieni il CSV oppure il JSON, mai entrambi. Una cella vuota è un
valore assente, gli elementi di un elenco sono separati da `;` e le parti di una fonte sono colonne come
`source.url`. Un foglio che separa le celle con `;` e scrive `3,5` viene letto così com'è; lì un numero con il
punto, come `1.500`, è una segnalazione, perché può voler dire due cose. Salva il foglio in UTF-8. Le date sono
sempre nella forma `2027-03-01`.

### File che nominano persone

Molti registri nominano persone: un responsabile, un revisore, chi ha deciso. Tieni quei file, e le risposte in
`.emberdoor/decisions.jsonl`, fuori da git, salvo tua decisione diversa. Emberdoor non modifica mai il tuo file di
esclusione. Aggiungi tu le righe:

```text title=".gitignore"
.emberdoor/registers/
.emberdoor/decisions.jsonl
```

Un file che git già traccia resta tracciato finché non lo togli dall'indice.

## I tre risultati

| Codice | Significato | Che cosa fare |
|---|---|---|
| `0` | le righe rispettano ogni regola | leggi la frase finale: dice che cosa questo non dimostra |
| `1` | segnalazioni, ciascuna con file, riga del file, numero della voce, campo e motivo | correggi la riga, oppure prendi atto che è vera e agisci |
| `2` | non misurabile: manca il file, nessuna riga, file illeggibile, un limite che nessuno ha scelto, un altro registro manca o è vuoto senza un motivo, uno schema di ricerca che non trova nulla, uno stesso id descritto da più plugin | fornisci ciò che manca; non è un esito positivo |

`1` prevale su `2`, e ciò che non si è potuto misurare viene stampato comunque. Senza un id, `check` risponde `2` anche per ogni
file in `.emberdoor/registers` che non può leggere come registro, per esempio `Obligations.json`, una cartella di
lavoro o una sottocartella, e lo nomina. Una segnalazione è fatta così:

```text
.emberdoor/registers/obligations.json:4  domain-2027  due  past-due: 2027-03-01, 1 day ago. The date has passed and nothing shows it was done.
```

| Opzione di `check` | Effetto |
|---|---|
| `--on YYYY-MM-DD` | giudica le date come se fosse quel giorno; il risultato lo dice |
| `--file <path>` | legge le righe da un altro posto |
| `--json` | stampa il risultato per un programma |
| `--plugins-dir <dir>` | legge le descrizioni da un albero di sorgenti |

Alcuni registri hanno bisogno di un limite che solo tu puoi scegliere, per esempio quante ore un avviso può
restare aperto. Emberdoor non ha un valore predefinito: il controllo risponde `2`, fa la domanda e indica la
chiave da impostare in `.emberdoor/config.json`.

## Aggiungere un registro a un plugin

Scrivi `plugins/<plugin>/registers/<id>.json`. Non serve codice. L'id è unico fra tutti i plugin.

```json
{
  "format": "register.1",
  "id": "tech-debt",
  "title": "Technical debt register",
  "purpose": "Which shortcuts did we take, what does each cost, and when do we look at it again?",
  "boundary": "A clean check says every entry has evidence and a date in the future. It does not say the list is complete.",
  "requirements": ["REQ-CONS-TECH-002"],
  "fields": {
    "item": { "type": "text", "about": "The shortcut, in one sentence.", "required": true },
    "evidence": { "type": "evidence", "about": "The file that shows it, or a command and its output.", "required": true },
    "state": { "type": "choice", "about": "Where it stands.", "required": true, "values": ["open", "accepted", "repaid"] },
    "reviewBy": { "type": "date", "about": "The day you will look at it again.", "required": true }
  },
  "rules": [
    {
      "id": "review-overdue", "kind": "due", "field": "reviewBy", "when": { "state": { "not": "repaid" } },
      "why": "The day you set to look at this again has passed."
    }
  ],
  "example": [
    { "id": "debt-1", "item": "Orders are retried by hand", "evidence": "src/orders/retry.js", "state": "open", "reviewBy": "2099-01-31" }
  ]
}
```

| Chiave | Che cosa contiene |
|---|---|
| `purpose`, `boundary` | la domanda a cui il registro risponde e ciò che un controllo pulito non dice |
| `requirements` | gli id di `docs/requirements/` |
| `regulated` | facoltativa: gli [atti riservati](/it/how-to/answer-what-waits/#documenti-che-deve-leggere-un-professionista) che il registro tocca; il loro avviso è stampato con ogni risultato |
| `settings` | facoltativa: un limite che deve scegliere l'utente, come `{ "key": "security.maxOpenHours", "type": "number", "ask": "How long may it stay open?" }`; la chiave va dichiarata anche in `data/config-keys.json` del plugin |
| `example`, `exampleOn` | righe che rispettano ogni regola, controllate dai test; `exampleOn` è il giorno in cui giudicarle, necessario quando una regola misura l'età |

### Campi

`id` (obbligatorio e unico) e `notes` esistono in ogni registro e non si dichiarano. Una colonna che
nessuno ha dichiarato è una segnalazione.

| `type` | Valore | Chiavi in più |
|---|---|---|
| `text` | testo; con un `pattern`, al massimo 200 caratteri | `pattern`: deve corrispondere tutto il valore; al massimo 200 caratteri |
| `number` | un numero | `min`, `max`, `whole` |
| `boolean` | `true` o `false` | |
| `date` | un giorno reale, `YYYY-MM-DD` | `notFuture` |
| `time` | data e ora con il fuso | `notFuture` |
| `choice` | uno dei `values`; le parole che suonano come un verdetto, come "compliant" o "approved", sono rifiutate | `values` |
| `person` | il nome di una persona; il nome di un agente installato o di un modello molto noto è una segnalazione | |
| `path` | un file o una cartella del progetto che esiste | `file`: `true` vuole un file leggibile e non vuoto |
| `link` | un indirizzo web | |
| `evidence` | un percorso, un indirizzo, `{ "path", "sha256" }` (segnalazione se il file è cambiato), oppure `{ "command", "output", "on" }` | |
| `source` | `{ "title", "url" o "path", "checkedOn", "expires" }`; una fonte senza data, o scaduta, è una segnalazione | |
| `ref` | l'id di una riga di un altro registro, o di questo | `to` |
| `list` | più valori dello stesso tipo | `of`, `min`, `max` |

### Condizioni

`when` è un oggetto e tutte le sue voci devono valere: `{ "state": "open" }`, `{ "state": ["open", "late"] }`,
`{ "state": { "not": "closed" } }`, `{ "evidence": { "filled": false } }`, `{ "expires": { "past": true } }`.
Oggi non è ancora passato. Un valore deve essere uno di quelli che il campo può contenere; di un elenco, di una
prova o di una fonte si può chiedere solo se è compilata.

### Regole

| `kind` | Chiavi | Segnalazione quando |
|---|---|---|
| `need` | `when`, `fields` | una riga interessata lascia vuoto uno dei campi |
| `forbid` | `when`, `permission` | una riga corrisponde |
| `due` | `field`, `when`, `permission`, `within` | la data è prima di oggi. Con `within` (un numero di giorni, un'impostazione o un campo numerico) invece: la data arriva entro quei giorni, oggi compreso |
| `age` | `field`, `max`, `unit`, `when` | la riga è più vecchia del limite in `days` o `hours` |
| `compare` | `field`, `is`, `than`, `when` | il confronto non vale; `<`, `<=`, `>` e `>=` vogliono numeri o date da entrambe le parti. Due campi `path` sono uguali quando portano allo stesso file o a file con gli stessi byte |
| `unique` | `fields`, `when` | due righe hanno gli stessi valori |
| `agree` | `by`, `fields`, `when` | righe sulla stessa cosa dicono cose diverse |
| `count` | `by`, `when`, `min`, `max` | le righe interessate sono troppo poche o troppe, nel file o in un gruppo |
| `total` | `field`, `by`, `is`, `than`, `when` | la somma non vale |
| `covered` | `register`, `field`, `when` | una riga dell'altro registro non è nominata da nessuna riga qui |
| `files` | `match`, `field` | un file che corrisponde agli schemi di ricerca (glob) non è nominato da nessuna riga; una riga può nominare una cartella. Ogni schema deve trovare qualcosa |

Ogni regola ha un `id`, stampato come motivo, e un `why`, la frase che la persona legge. Un limite è un
valore oppure `{ "setting": "name" }`; `than` accetta anche `{ "field": "name" }`. `"permission": true`
dice che la data chiude qualcosa che una persona ha permesso: passato quel giorno, `--on` con un giorno precedente non
lo riporta in vigore. Una regola che non potrebbe
mai scattare viene rifiutata quando la descrizione si carica, e `emberdoor register list` dice perché.

## Limiti

- Il controllo legge ciò che hai scritto. Non può sapere che cosa hai lasciato fuori, e lo dice dopo ogni risultato.
- Non legge la storia di git, i piani del cloud o i log, non confronta l'ordine delle righe e non somma due registri.
- Non scrive mai un registro e non invia nulla.
