---
title: Contratti tra agenti
description: "I trentasei schemi versionati scambiati tra agenti, come un errore torna a chi lo ha causato, come leggere un JSON pointer, perché le versioni sono fisse."
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Quando un agente passa a un altro un paragrafo di prosa, chi riceve deve interpretarlo, e ogni
fraintendimento riemerge tre passi dopo come una risposta sbagliata detta con sicurezza. Quando gli
passa JSON che deve soddisfare uno schema, un fraintendimento è un errore di validazione nel momento
in cui accade, indirizzato all'agente che lo ha commesso.

È tutto l'argomento. Un contratto non è burocrazia: è la differenza fra un errore intercettato in un
secondo da un'espressione regolare e un errore intercettato in un'ora da una persona.

## Che cosa impone un contratto

Prendi `finding.v1`. Richiede `failureScenario`: "Concrete inputs/state leading to the wrong
outcome." Un agente che vuole segnalare un problema deve dichiarare come il problema si verifica
davvero.

```json
{
  "schema": "finding.v1",
  "producedBy": "appsec-reviewer",
  "id": "F-014",
  "severity": "high",
  "title": "No rate limit on the login endpoint",
  "summary": "POST /api/login accepts unlimited attempts per account and per source address.",
  "failureScenario": "An attacker sends 10k requests/min to /api/login with one username and a password list; no lockout, no delay, no CAPTCHA is triggered.",
  "standard": "OWASP ASVS V2.2.1",
  "confidence": "high"
}
```

Togli `failureScenario` e l'artefatto viene rifiutato. Un finding senza scenario è speculazione, e
lo schema lo rifiuta — senza nessuna persona nel ciclo, perché il rifiuto torna direttamente
all'agente che lo ha scritto.

Ogni schema di artefatto richiede `schema` e `producedBy`; `pack.v2`, `pack.v3`, `pack.v4` e `pack.v6` descrivono un file di dati
che un plugin distribuisce, quindi richiedono solo `schema`. Tutti e trentasei impostano
`additionalProperties: false`. Un campo inatteso è un errore invece di essere ignorato in silenzio,
quindi un refuso nel nome di una proprietà viene intercettato invece che scartato.

## I trentasei contratti

Vivono in `plugins/emberdoor-core/schemas/` come JSON Schema 2020-12, con nome
`<sostantivo>.v<major>.schema.json`.

| Contratto | Che cosa porta | Obbligatori oltre a `schema` e `producedBy` |
|---|---|---|
| `adr.v1` | Una decisione, i suoi driver, le opzioni soppesate e le conseguenze accettate | `number`, `title`, `status`, `date`, `context`, `options` (**almeno 2**), `decision` |
| `compliance-check.v1` | Un controllo valutato rispetto a un pacchetto di giurisdizione | `controlId`, `jurisdiction`, `instrument`, `requirement`, `status`, `rationale`, `assessedOn`, `disclaimer` |
| `estimate.v1` | Una stima a tre punti con le assunzioni esplicitate | `scope`, `items`, `assumptions` |
| `fact.v1` | Un fatto di progetto atomico e durevole, come artefatto del blackboard | `id` (`^fact-[0-9]{4,}$`), `type`, `scope`, `title` (≤80), `body` (≤900), `confidence`, `source`, `created` |
| `finding.v1` | Un difetto, una lacuna o un rischio trovato da un agente di audit, revisione o ricerca | `id`, `severity`, `title` (≤120), `summary` (≤600), `failureScenario`, `confidence` |
| `handoff.v1` | Ciò che un'ondata passa alla successiva | `wave`, `status`, `artifacts` (**almeno 1**), `summary` (≤1200 caratteri) |
| `handoff.v2` | Ciò che un agente passa al successivo, con un destinatario; sostituisce `handoff.v1`, che resta valido | `to`, `wave`, `status`, `artifacts`, `summary` |
| `plan.v1` | Un piano a ondate con gate espliciti, prodotto prima dell'implementazione | `goal`, `waves` |
| `requirement.v1` | Un requisito tracciabile con criteri di accettazione come comportamento verificabile | `id`, `kind`, `title`, `acceptanceCriteria`, `priority` |
| `review.v1` | L'esito di una revisione, con i finding ordinati per severità | `target`, `dimension`, `verdict`, `findings`, `summary` |
| `risk.v1` | Un rischio con esposizione quantificata e una mitigazione con un responsabile | `id`, `title`, `category`, `probability`, `impactEur`, `mitigation`, `owner`, `status` |
| `tracker-item.v1` | Un'unità di lavoro normalizzata da uno specifico issue tracker | `provider`, `sourceId`, `title` (≤200), `type`, `state`, `nativeState` |
| `check-result.v1` | Un'esecuzione di un controllo deterministico, con il codice di uscita tradotto in `pass`, `review`, `fail` o `could-not-measure` | `checkId`, `plugin`, `kind`, `target`, `status`, `exitCode`, `reason`, `evidence`, `startedAt`, `finishedAt`, `durationMs`, `tool` |
| `pack.v2` | Un pacchetto di giurisdizione, fiscale o di standard letto dal loader del kernel (un file di dati, non un artefatto del blackboard; niente `producedBy`) | `pack` (`id`, `kind`, `name`, `scope`, `lastReviewed`, `sources`, `verificationRequired`), `controls` |
| `pack.v3` | La forma precedente di un pacchetto di stack, anch'essa un file di dati, ancora eseguita da [`emberdoor stacks`](/it/how-to/check-a-stack/). Lo schema descrive anche un pacchetto di settore, che questa versione rifiuta perché nulla ancora lo legge | `pack` (`id`, `kind`, `name`, `scope`, `lastReviewed`), `boundary` |
| `pack.v6` | Sperimentale: può ancora cambiare senza una nuova versione, in ogni rilascio, finché non è congelato. Un pacchetto di stack, anch'esso un file di dati, eseguito da [`emberdoor stacks`](/it/how-to/check-a-stack/). Aggiunge quale codice del progetto viene eseguito, i controlli che uno strumento attende e i totali che uno strumento stampa | `pack` (`id`, `kind`, `name`, `scope`, `lastReviewed`), `boundary`, `stack` |
| `strike.v1` | La traccia di un passaggio "Scan wide, strike narrow" (pilota opzionale, M13): skip o scan, gli angoli, quello scelto, i controlli di inversione | `mode`, `class`, `why` |
| `design.v1` | Un record di design scritto prima del codice: intento, opzioni valutate, chi ha deciso, e il comportamento esistente etichettato come osservato | `intent`, `why`, `size`, `goals`, `approaches` |
| `plan.v2` | Task ordinati con file, interfacce e passi di test; `plan.v1` (ondate e gate) resta valido e immutato | `goal`, `reuseSearch`, `tasks` |
| `debug.v1` | Un record di debug: riproduzione, ipotesi con il loro esito, causa radice, test di regressione | `symptom`, `reproduction`, `hypotheses`, `status` |
| `review.v2` | La revisione di un intervallo di commit, con ciò che non è stato giudicato e una disposizione per ogni finding; `review.v1` resta valido | `target`, `base`, `head`, `dimension`, `mergeVerdict`, `findings`, `declinedToJudge`, `summary` |
| `tenant.v1` | Il file di consegna di un progetto, `.emberdoor/delivery.json`, scritto da una persona e letto da `emberdoor-delivery` (niente `producedBy`) | `tenant`, `components`, `environments` |
| `tenant.v2` | In incubazione. `tenant.v1` con ciò che le persone dicono del registro della consegna, `reconciliations` e `confirmations`; `tenant.v1` resta valido (niente `producedBy`) | `tenant`, `components`, `environments` |
| `environment.v1` | Un ambiente dentro `tenant.v1`: il ruolo, l'ordine, i comandi e l'approvazione che usa (niente `producedBy`) | `id`, `role`, `order` |
| `handoff.v3` | In incubazione. `handoff.v2` con `task` (la chiave), `run` (l'id dell'esecuzione dell'app) e `round` (da 1) facoltativi; v1 e v2 restano validi | `to`, `wave`, `status`, `artifacts`, `summary` |
| `approval.v1` | In incubazione. La risposta di una persona su una versione precisa di un'analisi o di una prova, un file per ogni risposta (niente `producedBy`) | `subject`, `answer`, `by`, `ownWork`, `at`, `enforcement` |
| `task-rules.v1` | In incubazione. Le regole di un gruppo per le sue attività, `.emberdoor/tasks.json`; un elenco di approvatori vuoto o mancante vuol dire nessuno (niente `producedBy`) | `members`, `approvers` |
| `delivery-step.v1` | In incubazione. Un passo di un'attività o di un rilascio nel registro di `emberdoor-delivery`. Dichiara ciò che è stato letto e non lo dimostra (niente `producedBy`) | `subject`, `seq`, `previous`, `from`, `to`, `at`, `cause`, `actor`, `evidence` |
| `task-team.v1` | In incubazione. Che cosa una persona ha cambiato nella squadra proposta per un'attività, `docs/tasks/<key>/team.json`; chi scrive codice che non è il suo mestiere è registrato come non specialista (niente `producedBy`) | `task`, `analysis`, `changes` |
| `task-proofs.v1` | In incubazione. Dove sono le prove di ogni condizione di un'analisi, `docs/tasks/<key>/proofs.json`; non ha un campo per il risultato, perché lo dà solo un controllo eseguito su quel commit | `producedBy`, `task`, `analysis`, `conditions` |
| `signal.v1` | Una conseguenza per un altro ambito, posta come domanda a chi ne risponde. Al massimo 3 per agente in un'ondata | `id`, `domain`, `suggestedOwner`, `claim` (≤300), `basis`, `evidence`, `asksFor`, `urgency`, `trigger` |
| `change-impact.v1` | I file che ogni reparto deve cambiare per una modifica voluta, letti da [`emberdoor impact check`](/it/how-to/trace-a-change/) | `id`, `change`, `departments` (**almeno 1**) |
| `graph.v1` | I file di un progetto e le relazioni tra loro: nomi, mai contenuti. Lo scrive e lo legge `emberdoor-graph` | oltre a `producedBy`: `roots`, `build`, `nodes`, `edges`, `groups` |
| `pack.v4` | `pack.v2` più ciò che serve a una rilettura: il testo ufficiale contro cui un controllo è stato letto e il giorno (un file di dati, senza `producedBy`) | `pack`, `controls` |
| `test-authorization.v1` | Il permesso scritto di un cliente per un test di sicurezza attivo. Il kernel lo ricava da una riga del registro `test-authorisations` | `authorizationId`, `client`, `authorizer`, `signedDocument`, `signedOn`, `window`, `inScope`, `exclude`, `allowedActivities`, `haltingCriteria`, `contacts`, `thirdPartyNotices`, `dataHandling`, `state` |

Tre di questi codificano una regola più che una forma. `adr.v1` richiede almeno due opzioni, perché
un record di decisione con una sola opzione è una giustificazione scritta a posteriori.
`compliance-check.v1` richiede un `disclaimer`, perché un output di compliance che non dichiara di
non essere consulenza legale è una responsabilità. `tracker-item.v1` richiede `nativeState` accanto
a ogni `state` normalizzato, perché una normalizzazione che scarta in silenzio ciò che non è
riuscita a mappare è indistinguibile da una che ha mappato correttamente.

Ogni agente dichiara che cosa consuma e che cosa produce, alla lettera nel proprio corpo:

```markdown
## Input contract
`plan.v1` — the wave definitions and their gates

## Output contract
`finding.v1` — written to `.emberdoor/blackboard/audit/appsec-reviewer.json`
```

## Come un errore di validazione raggiunge l'agente

Quattro vie, tre delle quali automatiche.

**1. `blackboard_write` rifiuta prima di scrivere.** È la via normale. Lo strumento MCP valida
l'artefatto e, in caso di errore, non scrive nulla e restituisce:

```
Rejected: artifact does not satisfy finding.v1.
- #: missing required property "failureScenario"
- #/severity: must be one of ["critical","high","medium","low","info"]
Fix and call again.
```

L'agente ha gli errori nel proprio contesto e si corregge da solo.

**2. L'hook `validate-contract` intercetta le scritture dirette.** Se un agente usa Write o Edit su
un file `.json` sotto `.emberdoor/blackboard/`, l'hook `PostToolUse` lo valida e restituisce le
violazioni come contesto aggiuntivo:

```
Emberdoor: appsec-reviewer.json violates finding.v1. Fix it before continuing:
- #/evidence/0: missing required property "ref"
```

Questa via **non blocca**: quando il messaggio arriva il file è già stato scritto. Intercetta anche
i due casi che precedono la validazione — un file che non è JSON interpretabile e uno privo del
campo `schema` — e riporta l'elenco dei contratti disponibili quando l'id è sconosciuto.

**3. `emberdoor doctor` passa tutto in rassegna.** Ogni artefatto sotto `.emberdoor/blackboard/` viene
interpretato e validato; il controllo fallisce con il numero di violazioni per file. È quello che
intercetta gli artefatti scritti prima che uno schema venisse irrigidito.

**4. Su richiesta.** Da shell:

```bash
emberdoor validate finding.v1 .emberdoor/blackboard/audit/appsec-reviewer.json
```

```
INVALID against finding.v1:
  - #: missing required property "failureScenario"
```

Codice di uscita `1`. È `0` per un file valido e `2` quando il file non si può leggere. In sessione, lo strumento `contract_validate` fa lo stesso per un oggetto in
linea oppure per un percorso di file.

## Leggere un errore con JSON pointer

Ogni errore è `<puntatore>: <problema>`. Il puntatore parte da `#` per la radice del documento e
acquisisce un segmento per livello: `/<proprietà>` per una chiave di oggetto, `/<indice>` per una
posizione in un array.

| Errore | Dove guardare | Che cosa significa |
|---|---|---|
| `#: missing required property "failureScenario"` | Il livello superiore del documento | Un campo obbligatorio non è stato impostato |
| `#: unexpected property "notes"` | Il livello superiore | `additionalProperties: false` — il campo non è nello schema. Di solito un refuso, o un contenuto che va in `summary` |
| `#/severity: must be one of ["critical","high","medium","low","info"]` | Il campo `severity` | Un valore fuori dall'enum ammesso. Le maiuscole contano |
| `#/title: longer than 120 characters` | Il campo `title` | Violazione di `maxLength` |
| `#/options: needs at least 2 items` | L'array `options` | Violazione di `minItems` — per `adr.v1` è la regola delle due opzioni |
| `#/evidence/0: missing required property "ref"` | Il **primo** elemento di `evidence` | Gli indici degli array partono da zero |
| `#/evidence/2/kind: must be one of ["file","command","url","standard","measurement"]` | Il `kind` della terza evidenza | Gli oggetti annidati annidano il puntatore |
| `#/date: is not a valid date: "2027-02-30"` | Il campo `date` | `format: date` vuole `YYYY-MM-DD` e un giorno del calendario. `date-time` rifiuta gli stessi giorni |
| `#/probability: above maximum 1` | Il campo `probability` | Un limite numerico |
| `#/schema: must equal "finding.v1"` | Il campo `schema` | L'artefatto dichiara un contratto diverso da quello contro cui viene verificato |

Il validatore copre il sottoinsieme di parole chiave usato dai trentasei contratti: `const`, `enum`,
`type`, `required`, `properties`, `additionalProperties: false`,
`minLength`/`maxLength`/`pattern`/`format` (`date`, `date-time`, `uri`), `minimum`/`maximum`,
`minItems`/`maxItems`/`items` e `$ref` risolto per nome di file nella stessa directory di schemi.

Uno schema che usa qualunque altra parola chiave (`oneOf`, `anyOf`, `allOf`, `if`/`then`,
`patternProperties`, `uniqueItems`, `dependentRequired` compresi) viene **rifiutato, non
controllato in parte**. Lo stesso vale per `additionalProperties` con un valore diverso da `false` e
per la forma a tupla di `items`. Le annotazioni come `title`, `description` e `$defs` sono accettate
e ignorate. Per `oneOf` la prima riga della risposta del validatore è:

```text
#: unsupported schema keyword "oneOf" — ignoring it would let this schema validate anything
```

Un'altra conseguenza del sottoinsieme: quando un controllo di `type` fallisce, la validazione di
quel sottoalbero si ferma. Passare una stringa dove è atteso un oggetto produce un errore, non
l'elenco di ogni campo mancante nella stringa.

## Una versione pubblicata non si modifica mai

`finding.v1` oggi significa esattamente ciò che significava il giorno in cui è stato pubblicato.
Rompere uno schema significa aggiungere `finding.v2` accanto, non cambiare `finding.v1`.

Il motivo è che i risultati di validazione sono già su disco e in git. Gli artefatti sotto
`.emberdoor/blackboard/` sono stati accettati contro una versione precisa; i corpi degli agenti
nominano una versione precisa come contratto di output; le esecuzioni vengono ripetute mesi dopo e
ci si aspetta lo stesso comportamento. Modifica `v1` e ognuno di quei riferimenti diventa
un'affermazione su un documento che non esiste più.

Le regole pratiche:

- **Non modificare mai un file `vN` pubblicato.** Lo dice `CONTRIBUTING.md`: aggiungi `vN+1` e
  migra chi lo consuma. Un nuovo campo `required`, un enum ristretto, un `pattern` più stringente,
  una proprietà rimossa o un nuovo valore di enum richiedono tutti il file nuovo.
- La versione sta nel nome del file, quindi `v1` e `v2` convivono nella directory degli schemi e si
  risolvono entrambe.
- Migrare significa aggiornare il contratto di output dichiarato da ciascun agente a `v2`, in una
  modifica che puoi rivedere, lasciando validi contro `v1` gli artefatti vecchi.

`emberdoor-core` registra la famiglia che distribuisce in `plugin.json` come
`metadata["emberdoor.contracts"]: "v1"`, così un verticale può sapere quale generazione di contratti
fornisce il kernel installato.
