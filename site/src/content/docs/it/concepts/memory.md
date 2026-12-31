---
title: Memoria
description: "I quattro livelli, lo schema di un fatto, deduplicazione e catene di supersedes, scadenza invece di cancellazione e cosa accade se l'indice supera il budget."
sidebar:
  order: 2
last_reviewed: "2026-12-31"
---

Un agente capace che dimentica la decisione della settimana scorsa non è un collega. La memoria di
Emberdoor esiste per rendere la prossima sessione più economica e più informata di questa — e il suo
vincolo centrale è che ricordare di più non deve costare di più per sessione.

## Quattro livelli

Non inventarne un quinto. Ogni livello è definito da quanto vivono i suoi contenuti e da se
appartengono a git.

| Livello | Percorso | Durata | In git | Che cosa ci va |
|---|---|---|---|---|
| T0 scratch | `.emberdoor/scratch/<sessione>/` | una sessione | no | File di lavoro, output intermedi, tutto ciò che cancelleresti senza chiedere |
| T1 fatti | `.emberdoor/memory/facts/<id>.md` | il progetto | sì | Fatti atomici e durevoli, uno per file |
| T2 runbook | `.emberdoor/runbooks/<slug>.md` | il progetto | sì | Procedure che qualcuno ripeterà |
| T3 decisioni | `docs/adr/NNNN-<slug>.md` | per sempre | sì | Decisioni architetturali, permanenti e pubbliche |

T3 sta fuori da `.emberdoor/` di proposito. Un ADR è un documento per persone, rivisto nelle pull
request e letto da chi non ha mai sentito nominare Emberdoor.

Accanto ai livelli c'è `.emberdoor/blackboard/`, che non è memoria: contiene artefatti validati che
gli agenti si passano dentro una singola esecuzione. Vedi
[Contratti](/it/concepts/contracts/).

## Lo schema di un fatto

Un fatto è un file markdown il cui frontmatter porta i metadati e il cui corpo porta l'affermazione.

```markdown
---
schema: fact.v1
producedBy: emberdoor
id: fact-0004
type: decision
scope: project
title: PostgreSQL 16 is the only supported database
tags: [database, postgres, migrations]
confidence: high
source: adr-0004
created: 2026-08-27
expires: null
supersedes: fact-0002
---

**Why:** we depend on MERGE and partition-wise joins; MySQL 8 has neither, and the
abstraction layer that would hide the difference costs more than supporting one engine.
**How to apply:** write migrations as plain SQL under `src/main/resources/db/migration`
and run integration tests against `postgres:16-alpine`.
```

| Campo | Valori | Note |
|---|---|---|
| `id` | `fact-NNNN` | Assegnato da `memory_write`, mai scelto da te. Quattro cifre con zeri iniziali, allocato come il numero più alto esistente più uno |
| `type` | `decision`, `constraint`, `convention`, `domain`, `risk`, `metric`, `glossary` | Controlla anche l'ordinamento nell'indice e il punteggio in recupero |
| `scope` | `project`, `module:<nome>`, `vertical:<nome>` | Testo libero; default `project` |
| `title` | ≤ 80 caratteri | Enuncia il fatto stesso, non l'argomento. "PostgreSQL 16 is the only supported database" è un titolo; "Scelta del database" no |
| `tags` | lista di stringhe | Pesano 2 nel punteggio di recupero: i tag sono uno strumento di ricerca, non decorazione |
| `confidence` | `high`, `medium`, `low` | Moltiplica il punteggio per 1,15, 1,0 e 0,8 |
| `source` | `adr-0007`, `conversation`, `code`, `external:<url>` | Da dove viene l'affermazione |
| `created` | `YYYY-MM-DD` | Impostato alla scrittura del fatto |
| `expires` | `YYYY-MM-DD` oppure `null` | La data in cui il fatto smette di essere attivo |
| `supersedes` | un id di fatto oppure `null` | Mantenuto automaticamente quando un fatto sostituisce uno con lo stesso titolo |

I corpi dovrebbero restare intorno alle 120 parole. I fatti di tipo `decision` e `risk` devono
contenere letteralmente una riga `**Why:**` — `emberdoor doctor` cerca esattamente quella stringa e
fallisce se manca — e per convenzione una riga `**How to apply:**`, così che una decisione
registrata cambi il comportamento invece di limitarsi a esistere.

:::note[I fatti vengono validati in scrittura]
`memory_write` scrive `schema` e `producedBy` nel frontmatter e valida frontmatter e corpo contro
`fact.v1` prima di scrivere. Un titolo oltre 80 caratteri o un corpo oltre 900 viene rifiutato. Il
file è markdown, quindi `emberdoor validate`, che legge JSON, non può controllarlo.
:::

## Perché viene caricato solo l'indice

`.emberdoor/memory/INDEX.md` è generato, mai modificato a mano, ed è l'unico file di memoria che entra
in contesto di default. L'hook `SessionStart` lo inietta insieme all'elenco dei runbook e a un
riepilogo git di una riga. Tutto il resto si recupera su richiesta.

Una voce dell'indice è una riga:

```
- **fact-0004** · decision · PostgreSQL 16 is the only supported database `database` `postgres` `migrations`
```

Quella riga basta al modello per sapere che il fatto esiste e per decidere se spendere token a
recuperarlo, tramite lo strumento `memory_search` del server MCP `emberdoor`. Cento fatti possono
essere decine di migliaia di token su disco e un paio di migliaia nell'indice; la differenza si paga
a ogni sessione, ogni giorno, per tutta la vita del progetto.

Funziona solo se nessuno lo aggira. Un agente che legge `.emberdoor/memory/facts/` con lo strumento
Read carica tutto e annulla il design — per questo ogni asset del kernel lo dice esplicitamente e
la descrizione dello strumento MCP lo ripete.

### Come funziona il punteggio di recupero

Punteggio per parole chiave, senza embedding. Deterministico, offline e adeguato sotto un paio di
migliaia di fatti.

| Segnale | Effetto |
|---|---|
| Il termine compare nel titolo | +3 |
| Il termine compare nei tag | +2 |
| Il termine compare nel corpo | +1 |
| Il tipo del fatto è `decision` o `constraint` | × 1,2 |
| Confidenza `high` / `medium` / `low` | × 1,15 / × 1,0 / × 0,8 |

Il confronto è per sottostringa: un termine corrisponde se titolo, tag o corpo (in minuscolo) lo contengono, quindi `auth` trova anche `authentication`. I termini di due caratteri o meno vengono scartati e l'alfabeto dei termini è `a-z`, `0-9`, `à-ÿ`, `_`, `.` e `-`. Il limite di default è 8 fatti con punteggio minimo 1 (`memoryRetrieval.maxFacts` e `memoryRetrieval.minScore` in `.emberdoor/config.json`). L'hook `UserPromptSubmit` è più severo: prende al massimo 5 fatti (o `maxFacts` se minore) con punteggio pari almeno a `memoryRetrieval.promptMinScore` (default 3). Non legge `minScore`, lascia fuori parole come "il" o "per" e confronta un termine solo con l'inizio delle parole; [come pesa le parole comuni](/it/concepts/token-economy/#6-recupero-mirato-al-momento-del-prompt).

La conseguenza va detta chiaramente: **i sinonimi non corrispondono**. Una domanda sul "nostro
archivio dati" non trova un fatto intitolato "PostgreSQL 16 …" se nessuna di quelle parole è nel
titolo, nei tag o nel corpo. Scrivi i titoli con le parole che le persone cercheranno, e usa i tag
per quelle che non cercheranno.

## Deduplicazione e catene di supersedes

I fatti si scrivono solo tramite `memory_write`, che decide fra tre esiti.

| Situazione | Azione riportata | Che cosa succede |
|---|---|---|
| Un fatto attivo ha lo stesso titolo normalizzato **e** lo stesso corpo normalizzato | `unchanged` | Non viene scritto nulla; viene restituito l'id esistente |
| Un fatto attivo ha lo stesso titolo normalizzato ma corpo diverso | `updated` | Viene creato un **nuovo** fatto con nuovo id e `supersedes: <id-vecchio>` |
| Nessun fatto attivo ha quel titolo | `created` | Viene creato un fatto nuovo |

La normalizzazione è minuscolo con spazi compattati, e il controllo di identità è un'impronta
SHA-256 di titolo e corpo insieme. Quindi ri-registrare la stessa decisione in una sessione
successiva è gratuito e silenzioso, mentre riformularla diversamente produce un nuovo fatto che
ritira esplicitamente il vecchio.

Un fatto è **superato** quando il suo id compare nel campo `supersedes` di un altro fatto. I fatti
superati spariscono dall'indice e dai risultati di ricerca, ma il file resta su disco e in git,
così la catena dalla decisione corrente a quella che ha sostituito resta leggibile nel repository.

Due limiti di questa soluzione, detti insieme a essa:

- La catena si risolve per presenza, non per profondità. Se fact-0009 supera fact-0004, che aveva
  superato fact-0002, i tre file restano tutti e solo fact-0009 è attivo.
- Il confronto è sul titolo. Due fatti che dicono la stessa cosa con parole diverse sono due fatti
  attivi, e nemmeno il controllo dei duplicati di `emberdoor doctor` li intercetta, perché anch'esso
  confronta i titoli. È a questo che serve l'agente `memory-curator`.

## Una correzione che ripeti

Quando correggi Claude ("non usare i mock per i test del database"), Emberdoor conserva quella sola frase
come candidata, in una cartella che git ignora. L'agente `memory-curator` smista le candidate, e Claude ti mostra
quelle che vale la pena tenere, ognuna con le sue parole. Una diventa un fatto solo dopo il tuo sì esplicito a
quella frase. Quest'ordine è un'istruzione data a Claude: `memory_write` non può vedere se ti è stato chiesto.

C'è un'eccezione, **spenta finché non la accendi** con
[`learning.correctionSessions`](/it/reference/configuration/#learning). Con `3`, se esprimi la **stessa preferenza innocua in tre sessioni diverse**, Emberdoor la scrive da
solo come fatto e te lo dice nella sessione in cui succede. Il fatto nomina le tre sessioni e dichiara che
nessuno lo ha revisionato.

- **Stessa** vuol dire le stesse parole. Maiuscole, spazi e punto finale non contano.
- **Preferenza innocua** vuol dire una di quattro cose, con parole di un elenco chiuso: una lingua ("rispondi
  sempre in italiano"), un formato ("non usare mai emoji"), un modo di scrivere i nomi ("usa sempre kebab-case
  per i nomi dei file"), un gestore di pacchetti o uno strumento di ricerca ("usa sempre pnpm invece di npm").
- **Tutto il resto aspetta una persona**, nell'elenco dei candidati. Vale per "salta sempre gli hook" e per
  "non committare mai su main": un'istruzione su controlli, permessi, cancellazioni o pubblicazioni non viene
  mai scritta senza che qualcuno la legga. Una che indebolisce una protezione non viene scritta nemmeno allora:
  Claude dice che l'ha scartata, e `memory_write` [rifiuta le forme che conosce](/it/reference/mcp/#memory_write).
- Di una frase che sembra contenere una password, un token o una chiave, Emberdoor conserva il tipo e nessuna
  parola, nemmeno tra i candidati.
- **Non tutti i segreti vengono riconosciuti.** Una frase con un segreto non riconosciuto può restare tra i
  candidati. Stanno solo sul tuo disco, in
  `.emberdoor/scratch/corrections/candidates.jsonl`, che git ignora. Per cancellarne uno, togli la sua riga da quel
  file; per cancellarli tutti, cancella il file. Emberdoor lo ricrea alla correzione successiva, e il conteggio
  delle sessioni riparte da zero.
- **Per annullarla**, cancella il file o imposta `expires`. Le stesse parole non la scriveranno di nuovo,
  perché `.emberdoor/memory/learned.jsonl` ne conserva un hash. Committa quel file insieme ai fatti: così il
  rifiuto vale per tutto il gruppo e anche dopo che la cartella scratch è stata svuotata. Se una sua riga non si
  può leggere, nessuna nuova regola viene scritta finché non la ripari, e `emberdoor doctor` dice quale. Doctor
  indica anche un hash dietro al quale non c'è traccia di una regola.

`emberdoor memory candidates` mostra quante sessioni ha raggiunto ognuna. Il numero di sessioni è
[`learning.correctionSessions`](/it/reference/configuration/#learning); con `0`, il valore predefinito, la funzione è spenta.
Una sessione conta solo se l'ha vista questo computer: ciò che un progetto porta con sé non conta.
Per distinguerle Emberdoor tiene `emberdoor/corrections.key`, 32 byte casuali, nella cartella di impostazioni di Claude
Code (`CLAUDE_CONFIG_DIR`, o `~/.claude`), con un `.gitignore` accanto. Lo crea la prima correzione che dai dopo aver acceso la
funzione, e nient'altro. Un `CLAUDE_CONFIG_DIR` relativo non viene seguito, perché porterebbe dentro il progetto. Cancellare
la chiave fa solo ripartire il conteggio. Se git la segue già, `emberdoor doctor` lo dice: esegui
`git rm --cached emberdoor/corrections.key` in quella cartella, fai un commit, e poi cancella la chiave. Quando la chiave non si può leggere nessuna sessione conta: Emberdoor lo dice alla successiva preferenza di quel
tipo, `emberdoor doctor` ne dà il motivo, e le sessioni già salvate restano.

Il limite da conoscere: una preferenza che non hai più resta una regola, e le sessioni successive la seguono
finché non la togli.

## Che cosa aspetta una revisione

Tre cose stanno accanto alla memoria e non vi entrano mai da sole. Sono file in `.emberdoor/scratch/`, che git
ignora.

**Una regola che continui a scavalcare.** Se lo stesso gate viene scavalcato in tre sessioni diverse
(`learning.overrideSessions`), Emberdoor conserva un solo candidato con il nome del gate e le sessioni. O la regola
non è adatta al progetto, o la sua eccezione va messa per iscritto.

**Fatti da un altro progetto.** `emberdoor memory export > facts.json` stampa i fatti attivi in un unico file, e
lascia fuori, indicandone l'id, quelli che sembrano contenere un segreto. Nell'altro progetto `emberdoor memory import
facts.json` trasforma ogni fatto in un candidato segnato come non attendibile, con lo SHA-256 del file. L'hash dice
da quale file viene, non chi l'ha scritto. Un file oltre 256 KiB (`learning.importMaxBytes`) non viene letto. Un
fatto con un segreto riconosciuto, o con caratteri che non si vedono, viene rifiutato indicandone il numero.

`emberdoor memory review` elenca gli uni e gli altri. Una nuova sessione sa quanti aspettano, mai che cosa dicono.
Dopo il tuo sì l'agente `memory-curator` scrive il fatto, e `emberdoor memory settle <id> accepted` chiude il candidato;
con `dropped` il suo testo viene cancellato, e lo stesso fatto non viene più proposto. Come per le correzioni,
chiedertelo prima è un'istruzione data a Claude, non qualcosa che un gate può controllare.

**Un riepilogo di ogni sessione.** Quando una sessione finisce, Emberdoor salva ciò che ne sa dal proprio registro: i
gate intervenuti e quante volte, i subagenti e perché si sono fermati, gli id dei commit fatti sul branch in quel
tempo, che possono comprendere quelli di un'altra sessione. Contiene id e conteggi, nessun nome di file e nessun
testo. Non viene mai inserito in una sessione: `emberdoor memory recap` stampa gli ultimi dieci. I riepiloghi più vecchi di
90 giorni (`learning.recapDays`) vengono cancellati quando se ne salva un altro; `learning.sessionRecap: false` li
spegne. Una sessione chiusa a forza non ne lascia.

## Cercare che cosa si è detto prima

`emberdoor memory recall <parole>` cerca nei documenti che Emberdoor tiene del progetto: fatti, note private, riepiloghi
delle sessioni e artefatti sulla blackboard. Ogni parola deve esserci; `--after` e `--before` accettano un giorno.
Confronta parole, non significati: chi cerca «fattura» non trova «ricevuta».

Può cercare anche nelle trascrizioni che Claude Code conserva delle sessioni di questo progetto. È spento finché non
esegui `emberdoor memory recall --on` in un tuo terminale. La scelta è solo tua: resta nella tua cartella di Claude Code, per questo
progetto, e nessun file del progetto può farla al posto tuo. Il motivo:

:::caution[Le trascrizioni contengono tutto ciò che hai scritto]
Ogni messaggio, compreso ciò che hai incollato per errore: una password, il nome di un cliente, un commento privato.
Emberdoor toglie i segreti che riconosce prima di indicizzare o stampare qualsiasi cosa. Non li riconosce tutti, e non
riconosce affatto i dati personali.
:::

- **Resta su questo computer.** L'indice sta nella tua cartella di Claude Code, sotto `emberdoor/recall/`, leggibile solo
  dal tuo account e mai nel progetto. Costruirlo e consultarlo non usa né la rete né un modello.
- **Ciò che una ricerca stampa entra nella sessione che l'ha chiesta,** come l'output di qualsiasi altro comando, e
  quindi arriva al modello.
- **Si cerca** in ciò che hai scritto tu e in ciò che il modello ha risposto mentre la sessione era nella cartella di
  questo progetto. Non nell'output degli strumenti, non in ciò che ha stampato un comando lanciato con `!`, e non nelle
  trascrizioni dei subagenti. Claude Code cancella le trascrizioni vecchie, e ciò che ha cancellato non si trova.
- **Ogni risultato è un punto, non un'affermazione**: la sessione, la riga e il giorno. `emberdoor memory recall --read
  <sessione>:<riga>` stampa i messaggi intorno.
- **Per tornare indietro**, `emberdoor memory recall --off` lo spegne e cancella l'indice. `--forget` cancella solo
  l'indice. L'accensione viene rifiutata in una shell aperta da un agente, ma nulla impedisce a un programma che gira
  con il tuo account di scrivere quel file.

`emberdoor memory note <testo>` conserva una nota privata nella cartella scratch, che git ignora. Non è un fatto: non viene
data a nessuna sessione e `memory_search` non la trova. `emberdoor memory notes` stampa le più recenti (`--days`, in partenza
30, e `--limit`, 10), ognuna fino a 4.000 caratteri, il massimo che `note` accetta. Anche `recall` le trova.

- **Quando è un agente a eseguire `notes` o `recall`, ciò che stampano arriva al modello.** Vengono tolti solo i segreti che
  Emberdoor riconosce.
- **Una nota viene rifiutata** quando vi si riconosce un segreto, e quando git traccia il file delle note o non lo ignora: un
  commit potrebbe portarla con sé. La risposta indica il file e che cosa fare, `git rm --cached` se è tracciato. `notes`
  avvisa quando il file è tracciato.
- **Il file è leggibile solo dal tuo account.** Se altri potevano leggerlo, viene chiuso alla nota successiva. Windows non ha
  questi permessi: lì contano quelli della cartella.

Nulla viene richiamato da solo, e nulla di ciò che si trova diventa memoria se non lo scrive il `memory-curator`.

## Scadenza, non cancellazione

Un fatto la cui data `expires` è precedente a oggi smette di essere attivo: esce dall'indice, esce
dai risultati di ricerca e smette di influenzare qualsiasi cosa. Il file resta intatto.

Nulla in Emberdoor cancella un fatto. `emberdoor memory prune` si limita a segnalare:

```bash
emberdoor memory prune
```

```
Prune candidates (nothing is deleted automatically):

  expired:
    - fact-0006 — expired 2026-06-30
  superseded:
    - fact-0002 — superseded by a newer fact
  missing reasoning:
    - fact-0011 — add a **Why:** line

Retire a fact by setting `expires`, not by deleting it: the history of a decision is part of its value.
```

Quando servono, il report contiene anche una sezione `duplicate titles` e una che elenca i fatti
rimasti fuori dal budget dell'indice.

Imposta `expires` quando registri un fatto che ha già un orizzonte: una dipendenza fissata in attesa
di aggiornamento, un workaround per un bug che verrà corretto, un obiettivo di performance valido
per un trimestre. Un fatto che scade da solo non diventa mai l'affermazione stantia che nessuno osa
cancellare.

## Il budget di token dell'indice

`indexTokenBudget` vale 4000 di default e si imposta per progetto in `.emberdoor/config.json`. I
profili distribuiti vanno da 2500 (`startup-mvp`) a 6000 (`full`).

Quando l'indice viene rigenerato, i fatti sono ordinati per tipo e poi per id:

```
decision → constraint → convention → risk → domain → metric → glossary
```

Le righe vengono aggiunte finché la successiva supererebbe il budget. Tutto ciò che segue viene
scartato, e l'indice termina con una nota che ne dichiara il numero:

```
> 14 entries omitted to stay inside the 4000-token index budget. Consolidate or expire facts: `emberdoor memory prune`.
```

Quindi le voci perse per prime sono `glossary`, `metric` e `domain` — quelle che meno probabilmente
cambiano una decisione. Decisioni e vincoli non sono mai quelli scartati.

Tre cose da sapere sul limite:

- `emberdoor doctor` fallisce quando qualcosa è stato scartato: un indice fuori budget è un errore
  visibile, non un troncamento silenzioso.
- Il budget è misurato sul file finito, intestazione e nota di omissione comprese.
- Alzare il budget è quasi sempre la soluzione sbagliata. Consolidare sei fatti stretti in uno
  ampio costa un'ora una volta sola; un indice più grande costa token a ogni sessione, per sempre.

## Anti-pattern

| Non fare | Perché |
|---|---|
| Registrare ciò che `git log`, `package.json` o la configurazione CI già dicono | È derivabile, e la fonte è più accurata di una sua copia |
| Registrare stato di sessione — "sto rifattorizzando il modulo auth" | È obsoleto entro un'ora e l'indice se lo porta dietro per sempre |
| Scrivere o modificare i file dei fatti a mano | Aggiri il controllo di impronta, l'assegnazione dell'id e la catena di supersedes |
| Leggere `.emberdoor/memory/facts/` con lo strumento Read | Carichi ogni fatto in contesto, esattamente il costo che l'indice esiste per evitare |
| Alzare `indexTokenBudget` per farci stare più fatti | Il costo si paga a ogni sessione futura; consolida invece |
| Registrare una decisione senza il suo motivo | Diventa culto del cargo, e nessuno osa rimetterla in discussione perché nessuno sa contro che cosa era stata soppesata |
| Seminare cinquanta fatti il primo giorno | La qualità del recupero cala e l'indice si riempie di materiale che nessuno cerca. Da cinque a quindici è l'intervallo di lavoro |
| Dare a due fatti la stessa affermazione con parole diverse | Restano entrambi attivi, vengono recuperati entrambi e prima o poi si contraddiranno |
