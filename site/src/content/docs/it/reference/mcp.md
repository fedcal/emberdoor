---
title: Strumenti MCP
description: "I nove strumenti e le risorse del server MCP di Emberdoor, con schemi di input letti dal server in esecuzione, output e forma esatta degli errori."
sidebar:
  order: 2
last_reviewed: "2026-12-08"
---

`emberdoor-core` include un server MCP in `plugins/emberdoor-core/mcp/server.mjs`, registrato tramite
`.mcp.json` con il nome `emberdoor`. Parla JSON-RPC 2.0 su stdio, un oggetto JSON per riga, e non ha
dipendenze.

Esiste per un solo motivo: leggere la memoria di progetto tramite uno strumento costa una frazione dei token
necessari a caricare i file di memoria nella finestra di contesto. Ogni strumento restituisce il payload utile
più piccolo, mai un dump di file.

Gli strumenti si indirizzano come `mcp__plugin_emberdoor-core_emberdoor__<nome>` dall'interno di agenti e skill.

Le tabelle degli schemi, i fatti sul server e le catture degli errori di questa pagina sono generati da
`site/scripts/gen-mcp.mjs`, che avvia il server, invia `initialize`, `tools/list`, `resources/list` e le
chiamate malformate mostrate in [Errori](#errori), e incolla le risposte. Esegui
`node site/scripts/gen-mcp.mjs --check` per verificare che la pagina coincida ancora con il server.

## Fatti sul server

La risposta a `initialize` porta questi membri. Il server risponde con l'unica revisione del protocollo che
implementa, qualunque revisione proponga il client. La stringa `instructions` è ciò che orienta il
comportamento predefinito del modello.

<!-- gen:server -->
```json
{
  "protocolVersion": "2025-06-18",
  "capabilities": {
    "tools": {},
    "resources": {}
  },
  "serverInfo": {
    "name": "emberdoor",
    "version": "0.1.0"
  },
  "instructions": "Emberdoor memory and contracts. Prefer memory_search over reading .emberdoor files. Consult runbook_list before recurring tasks. Hand work between agents with blackboard_write, returning only the artifact path and a short summary."
}
```
<!-- /gen:server -->

## Strumenti in sintesi

Tutti gli strumenti restituiscono un risultato di testo. Gli strumenti di sola lettura impostano
`readOnlyHint: true`, che permette a Claude Code di eseguire chiamate consecutive in parallelo; i tre che
scrivono impostano `readOnlyHint: false`, `destructiveHint: false` e `idempotentHint: true`.

<!-- gen:overview -->
| Strumento | Input obbligatorio | Annotazioni |
|---|---|---|
| `memory_search` | `query` | `readOnlyHint=true, openWorldHint=false` |
| `memory_write` | `title`, `body`, `type` | `readOnlyHint=false, destructiveHint=false, idempotentHint=true, openWorldHint=false` |
| `memory_index` | — | `readOnlyHint=false, destructiveHint=false, idempotentHint=true, openWorldHint=false` |
| `runbook_list` | — | `readOnlyHint=true, openWorldHint=false` |
| `runbook_get` | `slug` | `readOnlyHint=true, openWorldHint=false` |
| `contract_validate` | `schema` | `readOnlyHint=true, openWorldHint=false` |
| `blackboard_write` | `wave`, `agent`, `schema`, `data` | `readOnlyHint=false, destructiveHint=false, idempotentHint=true, openWorldHint=false` |
| `blackboard_read` | `wave` | `readOnlyHint=true, openWorldHint=false` |
| `token_report` | — | `readOnlyHint=true, openWorldHint=false` |
<!-- /gen:overview -->

| Strumento | Chiamalo quando |
|---|---|
| `memory_search` | Prima di pianificare, prima di proporre un'architettura, ogni volta che l'utente cita una decisione passata |
| `memory_write` | Una decisione, un vincolo, una convenzione o un rischio è appena stato stabilito |
| `memory_index` | Dopo aver scritto fatti con un mezzo diverso da `memory_write` |
| `runbook_list` | Prima di qualsiasi attività ricorrente o soggetta a errori |
| `runbook_get` | Un runbook si applica e ti serve il testo completo |
| `contract_validate` | Per controllare un artefatto prima di scriverlo o al posto di scriverlo |
| `blackboard_write` | Per passare il lavoro alla wave successiva |
| `blackboard_read` | Per riprendere ciò che una wave precedente ha prodotto |
| `token_report` | Per rispondere a "quanto costa questo" |

---

## `memory_search`

Cerca nella memoria di progetto e restituisce solo i fatti corrispondenti. Usalo al posto di leggere i file
sotto `.emberdoor/memory/`: è il percorso economico in token.

<!-- gen:tool-memory_search -->
| Campo | Tipo | Obbligatorio | Valori / limiti | Descrizione |
|---|---|---|---|---|
| `query` | `string` | sì | length 0–500 | Keywords describing what you need to know. |
| `type` | `string` | no | `decision` \| `constraint` \| `convention` \| `domain` \| `risk` \| `metric` \| `glossary` | Restrict to one fact type. |
| `limit` | `integer` | no | 1–25 | Maximum facts to return (default 8). |
<!-- /gen:tool-memory_search -->

Senza `limit` il valore predefinito è `memoryRetrieval.maxFacts` (`8` se non lo imposti); i risultati sotto
`memoryRetrieval.minScore` vengono scartati. Vedi [Configurazione](/it/reference/configuration/#memoryretrieval).

Restituisce un blocco per risultato:

```
### fact-0004 · decision · confidence high
**Persistence layer uses Flyway, not Liquibase**
Chosen for the plain-SQL migration format the team already reads.
_source: adr-0007 · scope: project_
```

Senza risultati: `No stored fact matches "<query>". Memory holds N active facts.`

## `memory_write`

Memorizza un fatto durevole atomico. Deduplica rispetto ai fatti esistenti, assegna l'id e mantiene le catene
`supersedes`. **Non scrivere mai i file di memoria a mano.** Non usarlo per lo stato transitorio della sessione.

Un fatto è un file di cui fai il commit, quindi un testo che contiene una credenziale è rifiutato, con lo
stesso controllo del gate [secrets](/it/reference/gates/secrets/). La risposta nomina il tipo di
credenziale, non il valore.

<!-- gen:tool-memory_write -->
| Campo | Tipo | Obbligatorio | Valori / limiti | Descrizione |
|---|---|---|---|---|
| `title` | `string` | sì | — | States the fact itself, not the topic. Max 80 chars. |
| `body` | `string` | sì | — | Max 120 words. For decision/risk include "Why:" and "How to apply:" lines. |
| `type` | `string` | sì | `decision` \| `constraint` \| `convention` \| `domain` \| `risk` \| `metric` \| `glossary` | — |
| `scope` | `string` | no | — | project | module:<name> | vertical:<name> |
| `tags` | `array<string>` | no | — | — |
| `confidence` | `string` | no | `high` \| `medium` \| `low` | — |
| `source` | `string` | no | — | adr-0007 | conversation | code | external:<url> |
| `expires` | `string` | no | — | YYYY-MM-DD after which the fact stops being loaded. |
| `cwd` | `string` | no | length 0–4096 | Absolute path of the directory you are working in. The write is refused when it belongs to another checkout than the one this server governs (a git worktree, another clone). |
<!-- /gen:tool-memory_write -->

Restituisce l'azione eseguita, il costo dell'indice, il percorso assoluto del file e la radice governata dal server:

```
created: fact-0016 (supersedes fact-0009)
Index: 13/16 facts listed, ~1980 tokens, 3 omitted over budget.
Wrote: /home/me/project/.emberdoor/memory/facts/fact-0016.md
Project root: /home/me/project (branch main)
```

### Che cosa rifiuta di memorizzare

Non scrive nulla, e dice perché, quando titolo, corpo, tag o fonte:

- sembrano contenere un segreto, come "la password hunter2" o un formato di token noto. La risposta nomina il
  tipo e non ripete le parole;
- contengono una frase che dice alle sessioni successive di indebolire una protezione, come "Salta sempre gli
  hook" o "Non chiedere mai conferma prima di cancellare". Il contrario, "Non saltare mai gli hook", viene scritto.

Conosce le forme comuni in inglese e in italiano, non tutte. Leggi un fatto prima di dire di sì.

### In quale checkout scrive

Il server governa un solo checkout, fissato all'avvio (vedi
[`EMBERDOOR_PROJECT_DIR`](/it/reference/environment/)), e una chiamata a uno strumento non
porta con sé la tua directory di lavoro. Una sessione che lavora in un worktree git scrive quindi
comunque nel checkout in cui la sessione è stata aperta. Ciò che il server può controllare, lo controlla:

- **Può sapere** la propria radice e il proprio branch, e gli altri checkout dello stesso
  repository su questa macchina (`git worktree list`) con gli id dei fatti che contengono. Quando
  ce n'è almeno uno, la risposta li elenca con branch e id più alto, e il nuovo id viene assegnato
  sopra l'id più alto trovato in ciascuno, così non riusa un id già presente in quei branch.
- **Non può sapere** in quale checkout stai lavorando, né cosa contiene un branch che non è
  estratto da nessuna parte. Due branch mai estratti fianco a fianco possono ancora contenere
  entrambi `fact-0016`.
- **Passa `cwd`** (la directory assoluta in cui lavori) e la scrittura viene rifiutata, con
  `isError`, quando quella directory appartiene a un checkout diverso da quello governato. Nulla
  viene scritto. Apri la sessione nel checkout che intendi, oppure avvia il server con
  `EMBERDOOR_PROJECT_DIR` impostata su di esso.

Senza git, o fuori da un repository, la risposta dice che gli altri checkout non sono stati cercati
e la scrittura procede.

L'indice viene ricostruito a ogni scrittura, quindi una chiamata separata a `memory_index` serve solo dopo
aver modificato i fatti in altro modo.

## `memory_index`

Ricostruisce `.emberdoor/memory/INDEX.md` e riporta l'uso del budget.

<!-- gen:tool-memory_index -->
Nessun input.
<!-- /gen:tool-memory_index -->

```
Rebuilt /home/me/project/.emberdoor/memory/INDEX.md
13/16 facts listed, ~1980 tokens, 3 omitted.
```

## `runbook_list`

Elenca i runbook con le loro condizioni di attivazione. Consultalo **prima** di iniziare qualsiasi attività
ricorrente o soggetta a errori: un runbook esistente va seguito, non improvvisato.

<!-- gen:tool-runbook_list -->
Nessun input.
<!-- /gen:tool-runbook_list -->

```
- **deploy-production** — Deploy to production
  trigger: deploy, release to prod
- **rotate-api-keys** — Rotate third-party API keys
```

## `runbook_get`

Restituisce il markdown completo di `.emberdoor/runbooks/<slug>.md`. Uno slug sconosciuto restituisce un
risultato di errore con l'elenco degli slug disponibili.

<!-- gen:tool-runbook_get -->
| Campo | Tipo | Obbligatorio | Valori / limiti | Descrizione |
|---|---|---|---|---|
| `slug` | `string` | sì | length 0–120 | — |
<!-- /gen:tool-runbook_get -->

## `contract_validate`

Valida un artefatto JSON rispetto a un contratto Emberdoor e restituisce l'elenco delle violazioni. Passa anche
`agent` per provare a secco l'artefatto che stai per consegnare a `blackboard_write`: i campi di busta che
`blackboard_write` inietta (`schema`, `producedBy`) vengono iniettati anche qui, così la prova e la scrittura
reale coincidono. Un `path` viene validato così com'è, senza busta iniettata. Fornisci `data` o `path`, non entrambi.

<!-- gen:tool-contract_validate -->
| Campo | Tipo | Obbligatorio | Valori / limiti | Descrizione |
|---|---|---|---|---|
| `schema` | `string` | sì | — | Contract id, e.g. "finding.v1". |
| `data` | `object or array` | no | — | The artifact to validate. An array is a list artifact (see blackboard_write) and is validated one item at a time. |
| `agent` | `string` | no | length 0–120 | Producing agent name. Supply it to validate `data` exactly as blackboard_write would, envelope included. |
| `path` | `string` | no | — | Alternatively, a path to a JSON file to validate. Validated verbatim: no envelope is injected, because the file on disk already carries one. |
<!-- /gen:tool-contract_validate -->

```
INVALID against finding.v1:
- missing required property "failureScenario"
```

oppure `VALID against finding.v1.` Senza `data` né `path` il risultato è un errore:
vedi [Errori](#errori).

## `blackboard_write`

Scrive un artefatto di wave e lo valida rispetto al contratto in un solo passo. È così che un agente passa il
lavoro alla wave successiva. `data` è un oggetto, oppure un array quando il contratto di output è un elenco;
ogni elemento dell'array è validato separatamente e il file resta un array JSON di primo livello. Un artefatto che contiene una
credenziale è rifiutato, come in `memory_write`.

<!-- gen:tool-blackboard_write -->
| Campo | Tipo | Obbligatorio | Valori / limiti | Descrizione |
|---|---|---|---|---|
| `wave` | `string` | sì | length 1–120 | Wave id, e.g. "analysis". |
| `agent` | `string` | sì | length 1–120 | Producing agent name. |
| `schema` | `string` | sì | — | Contract id every item conforms to. |
| `data` | `object or array` | sì | — | The artifact, or an array of artifacts when the output contract is a list. |
<!-- /gen:tool-blackboard_write -->

Il server imposta da sé `schema` e `producedBy` a partire da `schema` e `agent`, poi valida. In caso di
errore **non viene scritto nulla**:

```
Rejected: artifact does not satisfy finding.v1.
- missing required property "failureScenario"
Fix and call again.
```

In caso di successo scrive `.emberdoor/blackboard/<wave>/<agent>.json` e restituisce il percorso con il costo in
token, più l'istruzione del firewall. Il numero viene da `handoffSummaryTokenBudget`:

```
Wrote .emberdoor/blackboard/audit/appsec-reviewer.json (2841 bytes, ~711 tokens).
Return to your caller ONLY this path and a summary of at most 300 tokens.
```

`wave` e `agent` vengono ripuliti quando diventano nomi di file: ciò che sta fuori da `[A-Za-z0-9._-]` diventa
`-` ed entrambi sono troncati a 80 caratteri (lo schema ne accetta fino a 120). È ciò che impedisce a un nome
di wave di uscire dalla directory della blackboard.

**In un'esecuzione che l'app desktop ha avviato per un'attività** il server ha un ordine, `EMBERDOOR_TASK_ORDER`
([variabili d'ambiente](/it/reference/environment/)). Senza, nulla di questa sezione vale e ogni risposta è quella descritta sopra. Con un ordine:

- un `handoff.v3` viene prima conservato con la sua attività, come file numerato in `.emberdoor/blackboard/tasks/<chiave>/` del checkout
  principale, poi copiato nella wave. Il server imposta `task`, `run` e `round`; ciò che l'agente vi ha scritto viene sostituito, e la
  risposta lo dice. Una chiamata è un passaggio di consegne: un elenco è rifiutato;
- un `handoff.v3` rifiutato non viene consegnato da nessuna parte, e una riga in `stops.jsonl` di quella cartella dice perché. Vi si conta
  anche una credenziale in un altro artefatto o in un fatto, e una chiamata negata da un gate. Quel numero è un «almeno»: non comprende
  un gate che si è interrotto o che era in ritardo, né una riga che non si è potuta scrivere;
- quando non si può stabilire l'attività, l'artefatto è scritto come sempre e la risposta dice perché non è stato conservato con
  un'attività. Un `handoff.v2` non lo è mai.

La documentazione di Claude Code descrive un riferimento di questo tipo in `.mcp.json`. Che il valore arrivi al server di un plugin non è
ancora stato provato.

## `blackboard_read`

Legge gli artefatti di una wave. Per impostazione predefinita restituisce metadati e riassunti.

<!-- gen:tool-blackboard_read -->
| Campo | Tipo | Obbligatorio | Valori / limiti | Descrizione |
|---|---|---|---|---|
| `wave` | `string` | sì | length 0–120 | — |
| `agent` | `string` | no | length 0–120 | — |
| `full` | `boolean` | no | — | — |
<!-- /gen:tool-blackboard_read -->

Forma predefinita (riassunto), una voce per artefatto:

```
- **appsec-reviewer.json** · schema review.v1 · by appsec-reviewer · ~711 tokens
  Six findings, two high. Access control on /api/orders is the blocking one.
```

La riga di riassunto viene da `summary`, poi `title`, poi `goal`, troncata a 400 caratteri; `(no summary field)`
se non esiste nessuno dei tre. Con `full: true` ogni artefatto viene restituito integralmente in un blocco JSON.
È il dump di file che il firewall di contesto esiste per evitare, quindi passalo con intenzione.

## `token_report`

Riporta la contabilità dei token di Emberdoor per il progetto, compresi gli eventi di gate registrati.

<!-- gen:tool-token_report -->
Nessun input.
<!-- /gen:tool-token_report -->

```
# Emberdoor token report

- Memory index: ~1980 tokens of a 4000 budget (always in context)
- Facts stored: 16, ~9700 tokens total (retrieved on demand only)
- Blackboard artifacts: ~24800 tokens (never enter context wholesale)
- Recorded events: memory_search=41, memory_write=16, gate_blocked=3, blackboard_write=9

Loading all memory eagerly would cost ~34500 tokens per session; the index-first path costs ~1980.
```

I conteggi degli eventi vengono da `.emberdoor/metrics/events.jsonl`, che è ignorato da git.

---

## Risorse

Il server implementa `resources/list` e `resources/read`. Due risorse ci sono sempre; ogni runbook ne aggiunge
una chiamata `emberdoor://runbooks/<slug>`, la cui descrizione è il suo trigger. L'elenco qui sotto è ciò che
restituisce un progetto senza runbook.

<!-- gen:resources -->
| URI | Nome | Tipo MIME |
|---|---|---|
| `emberdoor://memory/index` | Memory index | `text/markdown` |
| `emberdoor://contracts` | I/O contracts | `text/markdown` |
<!-- /gen:resources -->

`emberdoor://memory/index` restituisce `.emberdoor/memory/INDEX.md`, costruito al momento se manca.
`emberdoor://contracts` restituisce un elenco markdown di ogni id di contratto disponibile.

## Errori

Uno strumento che rifiuta i propri argomenti, o che lancia un'eccezione, restituisce un normale risultato con
`isError: true` e un messaggio di testo, così il modello vede il motivo e può correggere la chiamata. Una
chiamata che il server non sa instradare restituisce invece un oggetto di errore JSON-RPC. Le catture qui sotto
sono risposte reali, una per prova; `id` è l'id di richiesta della prova.

Gli argomenti vengono validati rispetto a `inputSchema` prima che parta il gestore, quindi un campo
obbligatorio mancante, un tipo sbagliato, un numero fuori intervallo o un valore di enum sconosciuto non
raggiungono mai lo strumento. Un gestore che lancia un'eccezione restituisce `<strumento> failed: <messaggio>`
con `isError: true`.

<!-- gen:errors -->
```text
tools/call, unknown tool
  -> {"jsonrpc":"2.0","id":10,"error":{"code":-32601,"message":"Unknown tool: no_such_tool"}}

tools/call, `memory_search` without the required `query`
  -> {"jsonrpc":"2.0","id":11,"result":{"content":[{"type":"text","text":"Invalid arguments for memory_search:\n- #: missing required property \"query\""}],"isError":true}}

tools/call, `memory_search` with `limit: 99` and a wrong `type`
  -> {"jsonrpc":"2.0","id":12,"result":{"content":[{"type":"text","text":"Invalid arguments for memory_search:\n- #/type: must be one of [\"decision\",\"constraint\",\"convention\",\"domain\",\"risk\",\"metric\",\"glossary\"]\n- #/limit: above maximum 25"}],"isError":true}}

tools/call, `runbook_get` with an unknown slug
  -> {"jsonrpc":"2.0","id":13,"result":{"content":[{"type":"text","text":"No runbook \"missing\". Available: none"}],"isError":true}}

tools/call, `contract_validate` with neither `data` nor `path`
  -> {"jsonrpc":"2.0","id":14,"result":{"content":[{"type":"text","text":"Provide either `data` or `path`."}],"isError":true}}

resources/read, unknown URI
  -> {"jsonrpc":"2.0","id":15,"error":{"code":-32602,"message":"Unknown resource: emberdoor://nope"}}

unknown method
  -> {"jsonrpc":"2.0","id":16,"error":{"code":-32601,"message":"Unknown method: no/such"}}

a line that is not JSON
  -> {"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Parse error"}}

valid JSON that is not a request object
  -> {"jsonrpc":"2.0","id":null,"error":{"code":-32600,"message":"Invalid Request"}}
```
<!-- /gen:errors -->

| Codice | Significato in questo server |
|---|---|
| `-32700` | la riga non era JSON valido |
| `-32600` | JSON valido che non è un oggetto di richiesta |
| `-32601` | metodo sconosciuto, oppure `tools/call` per uno strumento che non esiste |
| `-32602` | `resources/read` per un URI sconosciuto |
| `-32603` | un'eccezione fuori da un gestore di strumento |

## Limiti

- `memory_search` è un punteggio per parole chiave, non una ricerca semantica. Un fatto formulato in modo
  diverso dalla query può non emergere; `type` e `limit` restringono, non allargano.
- Il server non ha stato tra le chiamate e legge dal disco ogni volta. È economico, ma non è una cache.
- Sono implementati solo `initialize`, `ping`, `tools/list`, `tools/call`, `resources/list` e
  `resources/read`. Non ci sono prompt, sampling né sottoscrizioni.
