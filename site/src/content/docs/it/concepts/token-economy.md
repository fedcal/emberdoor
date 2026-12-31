---
title: Economia dei token
description: "Sette meccanismi per ridurre il costo di una sessione (risparmio non misurato), ciascuno col codice che lo implementa, e come si calcola la stima."
sidebar:
  order: 3
last_reviewed: "2026-12-24"
---

Il controllo dei costi è un problema di ingegneria con leve misurabili, non un atteggiamento.
Emberdoor ne implementa sette nel codice. Il settimo si limita a ricordare all'agente che cosa fare, e
questa pagina lo dice. Quanto facciano risparmiare in una sessione vera non è stato misurato: ogni
cifra qui è una stima.

## I sette meccanismi, nell'ordine di impatto che ci aspettiamo

### 1. Context firewall

Un subagente ha una finestra di contesto propria. Se restituisce un muro di testo, il genitore paga
tutto ciò che il figlio ha letto e l'isolamento non è servito a nulla.

**Meccanismo:** l'hook `SubagentStop` `subagent-firewall.mjs` stima i token del messaggio finale del
subagente. Oltre tre volte `handoffSummaryTokenBudget` — 900 token con il default di 300 — il
ritorno viene negato e all'agente viene detto di scrivere un artefatto sul blackboard e rispondere
con il percorso, un riassunto dentro il budget e le eventuali domande bloccanti.

Il gate è attivo a ogni livello di enforcement tranne `off`: con `warn` nega esattamente come con
`gate`. Si regola con `handoffSummaryTokenBudget`, non con `enforcement`, quindi un profilo che
abbassa l'enforcement (come `startup-mvp`) conserva quello che ci aspettiamo sia il risparmio più grande.

### 2. Prima l'indice della memoria

**Meccanismo:** `buildIndex()` scrive una riga per fatto in `.emberdoor/memory/INDEX.md`, limitata da
`indexTokenBudget`. L'hook `SessionStart` inietta quel file e nient'altro dalla memoria. Il testo
completo dei fatti si recupera su richiesta con `memory_search`.

Il risparmio cresce con il progetto: l'indice è limitato, il corpus no. `emberdoor tokens` stampa
entrambe le cifre per il tuo progetto — usa quelle, non una media presa da qualcun altro.

### 3. Routing di modello ed effort

Estrazione, classificazione e triage di lint non richiedono un modello di frontiera; architettura e
threat modelling sì.

**Meccanismo:** ogni agente Emberdoor dichiara `model:` ed `effort:` nel frontmatter, seguendo la
tabella di routing di `AUTHORING.md` §2 — `haiku`/`low` per estrazione e formattazione,
`sonnet`/`medium` per implementazione e revisione, `opus`/`high` per architettura e analisi legale,
`opus`/`xhigh` per la verifica avversariale di una conclusione ad alto rischio. I workflow passano
le stesse due opzioni a ogni chiamata `agent()`, così `audit-sweep.js` delimita l'ambito con
`haiku`, verifica con `sonnet` e tenta la confutazione con `opus`.

Gli alias non sono versioni: `plugins/emberdoor-core/data/models.json` registra a che cosa si risolve
ciascuno, per provider e versione di Claude Code, e `emberdoor models audit` controlla ogni agente su
quella base.

Un agente che fa lavoro economico su un modello costoso è un difetto da correggere, e
`scripts/validate-assets.mjs` controlla che entrambe le dichiarazioni siano presenti e valide.

### 4. Letture del blackboard a partire dal riassunto

**Meccanismo:** `blackboard_read` restituisce metadati più una riga di riassunto troncata per
artefatto. L'artefatto intero viene restituito solo se il chiamante passa `full: true`. Un
orchestratore che sintetizza sei artefatti di ondata legge quindi sei riassunti, non sei documenti.

`blackboard_write` riporta la dimensione in token dell'artefatto quando lo scrive, così l'agente sa
quanto costerebbe al genitore leggerlo per intero.

### 5. Divulgazione progressiva nelle skill

**Meccanismo:** il corpo di un `SKILL.md` è limitato a 500 righe dal contratto di authoring, e
l'approfondimento va in `references/*.md`, `scripts/` e `templates/`. Il corpo si carica quando la
skill scatta; i reference si caricano solo se la skill ne ha davvero bisogno.

### 6. Recupero mirato al momento del prompt

**Meccanismo:** l'hook `UserPromptSubmit` `prompt-context.mjs` cerca in memoria con le parole
dell'utente e inietta al massimo cinque fatti con punteggio pari almeno a `memoryRetrieval.promptMinScore` (default 3), più ogni runbook il cui
trigger compare nel prompt. Parole come "il" o "per" restano fuori dalla ricerca, una parola conta solo dal suo inizio
("map" non trova "roadmap") e una parola presente in più di cinque fatti conta meno man mano
che la memoria cresce da 10 a 40 fatti. Quindi, da circa 20 fatti in su, una domanda la cui unica parola utile compare in molti fatti, e da 25 in su
in più di cinque, può non trovare nulla; li trova con un'altra parola del fatto nella domanda, o con `memory_search`. I prompt più corti di 12 caratteri vengono ignorati, e quando nulla
raggiunge la soglia l'hook termina senza produrre alcun output.

La scelta progettuale qui è la moderazione: iniettare i cinque fatti migliori è economico e di
solito corretto; iniettarne venti costerebbe più che lasciare all'agente il compito di chiamare
`memory_search` quando serve.

### 7. Disciplina di compattazione

La compattazione riassume il transcript. Ciò che non è stato scritto come fatto è di fatto
dimenticato, e la sessione successiva paga per riscoprirlo.

**Meccanismo:** l'hook `PreCompact` `precompact-persist.mjs` inietta un promemoria che dichiara il
numero di fatti attuale e chiede di chiamare `memory_write` prima che il transcript venga riassunto.
Non blocca — non può sapere che cosa valga la pena tenere — quindi è l'unico meccanismo il cui
valore dipende dal fatto che l'agente agisca di conseguenza.

### La pratica senza meccanismo: allineamento della cache di prompt

La cache di prompt viene invalidata dalle modifiche vicino all'inizio del contesto. Modificare
`CLAUDE.md` a metà sessione, cambiare modello o compattare costano ciascuno un turno intero non in
cache. Raggruppa le modifiche alle istruzioni invece di distillarle poco per volta, e preferisci una
sessione nuova al combattere contro una inquinata.

Emberdoor non lo impone e non ha alcun hook per farlo. È elencato perché, nelle giornate storte, è
spesso il numero singolo più grande.

## Misurare

Due viste sugli stessi numeri.

```bash
emberdoor tokens
```

```text
Emberdoor token accounting

  memory index (always loaded)   ~51 tokens  (budget 4000) [estimated]
  facts, retrieved on demand     ~0 tokens across 0 facts [estimated]
  runbooks, retrieved on demand  ~0 tokens [estimated]
  blackboard artifacts           ~0 tokens (never loaded wholesale) [estimated]
  plugin surface (always loaded)  ~1279 tokens — 4 agent and 10 skill descriptions across 1 enabled plugin [estimated]

  eager loading would cost       ~0 tokens per session [estimated]
  index-first costs              ~51 tokens per session [estimated]

  The saving above is about memory only. Emberdoor also adds ~1279 tokens [estimated]
  of plugin surface to every session; disable the verticals you are not using.
  Claude Code's own estimate of the same text is 27% higher over all 35 plugins, 16% to 36% by plugin
  (2.1.358, 2026-12-31). Neither is the tokens billed.

Estimates use ~4 characters per token. For billed usage see /cost and /usage.

Measured usage (from OpenTelemetry metrics or transcripts you ingested)
  none recorded, so every figure above is [estimated]. Collect real counts with the file exporter in
  docs/reference/token-accounting, then run: emberdoor usage ingest <file>
```

In sessione, lo strumento `token_report` del server MCP `emberdoor` stampa la stessa contabilità più
il conteggio degli eventi di gate registrati. `/context` mostra che cosa è effettivamente residente
in questo momento.

### La stima non è un tokenizer

`estimateTokens()` è `Math.ceil(text.length / 4)`. È tutta l'implementazione, ed è deliberato: un
tokenizer sarebbe una dipendenza a runtime, e Emberdoor non ne ha nessuna.

Che cosa comporta in pratica:

- **Sovrastima** la prosa fatta di parole comuni e lunghe, che un tokenizer reale impacchetta bene.
- **Sottostima** codice minificato, JSON con chiavi lunghe, base64 e alfabeti non latini, dove il
  rapporto reale è ben sotto i quattro caratteri per token.
- È deterministica, quindi confrontare due configurazioni con essa è corretto anche là dove il
  valore assoluto è impreciso.

Usala per budget e confronti. Per i soldi usa `/cost` e `/usage`: Emberdoor riporta quanto costa la
configurazione di questo progetto, mai quanto ti ha fatturato Anthropic.

## Quanto aggiunge Emberdoor stesso, rispetto a un budget

I meccanismi qui sopra sono pensati per far risparmiare token; il risparmio non è stato misurato. Anche i plugin ne costano, e questa è la cifra da leggere prima di abilitarli tutti.

```bash
emberdoor tokens --budget
```

Misura due cose e confronta ciascuna con un tetto:

| Cifra | Tetto | Misurata il 2026-12-31 | Esito |
|---|---:|---:|---|
| **Fissa**: nomi e descrizioni di ogni agente e skill, più il testo di avvio, una volta per sessione | 5.000 | circa 30.500 con tutti i 35 plugin; circa 800 con il solo `emberdoor-core` | **oltre di circa 25.500** con tutto abilitato; entro il tetto con il solo kernel |
| **Richiamo**: ciò che si aggiunge a un prompt a cui nessun fatto registrato risponde | 150 | circa 131, media di 20 prompt fissi sui 45 fatti di questo repository (534 con il punteggio di 0.3.7) | entro il tetto |

Il codice di uscita è `0` entro entrambi i tetti, `1` oltre uno dei due, `2` quando una cifra non si è potuta misurare. Di
norma si contano tutti i plugin trovati; `--enabled` conta solo quelli abilitati nelle tue impostazioni e `--json` stampa
le cifre come dati. I tetti si cambiano con [`overheadBudget`](/it/reference/configuration/). Un job di CI di questo
repository esegue il comando a ogni modifica. Poiché la cifra fissa era già oltre il tetto quando il job è stato aggiunto,
lì il superamento è un avviso, non un errore.

Per confrontare con il tetto una cifra **misurata**, indica le trascrizioni di due tue sessioni che differiscono solo nei
plugin, con lo stesso primo prompt, lo stesso modello e la stessa versione di Claude Code:

```bash
emberdoor tokens --budget --with con.jsonl --without senza.jsonl
```

La cifra è allora la differenza fra i token che il modello ha ricevuto per la prima risposta nelle due sessioni, ed è
indicata come `[measured]`. Comprende anche ogni altra differenza, per esempio gli strumenti MCP. Se le due sessioni non si
possono confrontare, il comando dice perché ed esce con `2`; la stima non prende il posto della misura. Avviare quelle
sessioni è una chiamata al modello a pagamento. **Per questa pagina non è stato fatto**, quindi qui ogni cifra è una stima.

**Con tutti i plugin abilitati il tetto di 5.000 non è rispettato**, e non è stato alzato per farcelo stare. Il 2026-12-31
le descrizioni di `emberdoor-core`, `emberdoor-dev` ed `emberdoor-quality` sono state accorciate, da circa 8.980 token a
circa 3.740; il testo intero è passato nel corpo di ogni file, che si legge solo quando quell'agente o quella skill viene
usata. Gli altri plugin hanno ancora quelle lunghe. **Se Claude sceglie ancora l'agente o la skill giusta non è stato
misurato con un modello**: le [coppie vicine sono state confrontate sulle parole](https://github.com/fedcal/emberdoor/blob/main/docs/reviews/2026-12-31-short-descriptions.md), e questo non mostra che cosa sceglie un modello.

**Il costo di ogni plugin**, così puoi abilitare solo quelli che usi, nei [due termini che Claude Code mostra](https://code.claude.com/docs/en/plugins/measure)
per un plugin del suo marketplace. *A ogni turno* c'è sempre, che tu usi il plugin o no; Claude Code lo evidenzia da 2.000
token in su. *Quando è usato* è quanto aggiunge una skill o un agente quando entra in gioco, dal più piccolo al più grande di quel plugin:

| Plugin | A ogni turno, stima di Claude Code | Quando è usato, ciascuno, stima di Claude Code | A ogni turno, `emberdoor tokens --budget` |
|---|---:|---:|---:|
| `emberdoor-business` | 3.801 | 450 a 6.300 | 3.024 |
| `emberdoor-pmo` | 3.694 | 2.100 a 6.500 | 2.819 |
| `emberdoor-growth` | 3.300 | 2.200 a 11.700 | 2.756 |
| `emberdoor-dev` | 3.372 | 610 a 7.800 | 2.488 |
| `emberdoor-legal` | 2.583 | 440 a 6.100 | 2.103 |
| `emberdoor-research` | 2.323 | 370 a 5.800 | 1.893 |
| `emberdoor-economics` | 2.001 | 420 a 6.900 | 1.575 |
| `emberdoor-data` | 1.987 | 830 a 5.300 | 1.571 |
| `emberdoor-ai` | 1.568 | 3.700 a 6.000 | 1.187 |
| `emberdoor-oss` | 1.373 | 3.400 a 7.200 | 1.059 |
| `emberdoor-marketing` | 1.264 | 450 a 1.400 | 1.053 |
| `emberdoor-ops` | 1.273 | 4.000 a 7.600 | 979 |
| `emberdoor-core` | 961 | 740 a 3.200 | 716 |
| `emberdoor-assurance` | 797 | 470 a 1.100 | 659 |
| `emberdoor-people` | 823 | 560 a 1.900 | 639 |
| `emberdoor-security` | 782 | 430 a 2.100 | 626 |
| `emberdoor-risk` | 698 | 450 a 1.100 | 559 |
| `emberdoor-quality` | 707 | 3.700 a 7.300 | 538 |
| `emberdoor-accounting` | 496 | 440 a 2.200 | 412 |
| `emberdoor-procurement` | 522 | 690 a 1.200 | 400 |
| `emberdoor-sustainability` | 455 | 420 a 820 | 362 |
| `emberdoor-workflow` | 452 | 580 a 1.400 | 358 |
| `emberdoor-sales` | 349 | 500 a 890 | 298 |
| `emberdoor-support` | 336 | 570 a 1.000 | 285 |
| `emberdoor-infra` | 369 | 1.100 a 1.300 | 281 |
| `emberdoor-mobile` | 329 | 850 a 890 | 260 |
| `emberdoor-platforms` | 325 | 490 a 570 | 256 |
| `emberdoor-deals` | 255 | 450 a 1.600 | 214 |
| `emberdoor-tax` | 244 | 500 a 1.700 | 194 |
| `emberdoor-service` | 193 | 510 a 740 | 166 |
| `emberdoor-office` | 183 | 1.400 a 1.400 | 152 |
| `emberdoor-graph` | 182 | 1.500 a 1.500 | 142 |
| `emberdoor-games` | 179 | 1.600 a 1.600 | 141 |
| `emberdoor-standards` | 171 | 1.300 a 1.300 | 138 |
| `emberdoor-delivery` | 176 | 1.200 a 1.200 | 137 |
| **Tutti i 35 plugin** | **38.523** | 370 a 11.700 | **30.440** |

*Metodo.* 2026-12-31, Emberdoor 0.3.10 più le modifiche non ancora rilasciate, Claude Code 2.1.358 su macOS. Le prime due colonne sono la riga `Always-on` e le cifre `on-invoke` di
`claude --plugin-dir <percorso>/plugins/<nome> plugin details <nome>`, eseguita da una cartella vuota: dove il plugin è già
abilitato il comando può leggere la copia installata; l'ultima conta nomi, `description` e `when_to_use` a quattro
caratteri per token. Sono tutte **stime**: i token fatturati di una sessione reale **non sono stati misurati**. Una
sessione può anche portarne meno: Claude Code [accorcia l'elenco delle skill](https://code.claude.com/docs/en/skills#skill-descriptions-are-cut-short)
quando supera l'1% della finestra di contesto del modello. Nomi e schemi degli strumenti MCP non sono in nessuna colonna.
[`scripts/measure-plugin-cost.mjs`](https://github.com/fedcal/emberdoor/blob/main/scripts/measure-plugin-cost.mjs) le legge tutte in una volta, il 2026-12-31, e un test tiene questa tabella uguale al suo file.

*Le due stime sono diverse.* Riguardano lo stesso testo, e quella di Claude Code è più alta del 27% in totale, dal 16% al 36% secondo
il plugin. Noi contiamo quattro caratteri per token; la sua documentazione non dice come conta, quindi non possiamo dire quale
sia più vicina ai token fatturati. Il nostro tetto di 5.000 si confronta con la nostra cifra, e tutte e due lo superano.

## Che cosa viene registrato

`.emberdoor/metrics/events.jsonl` riceve una riga JSON per evento ed è in gitignore. I tipi scritti sono `memory_search`, `memory_write`, `blackboard_write`, `contract_valid`, `contract_violation`, `gate_blocked`, `gate_escalated`, `gate_override_used`, `subagent_return`, `model_switch`, `settings_change`, `strike_trace`, `usage` e `session_end`.

`tokenBudgets` in `.emberdoor/config.json` imposta budget solo-avviso per ondata o workflow: `{ "<nome>": { "tokens": 200000, "mode": "warn", "scope": "wave" } }`. `mode: "stop"` viene rifiutato con un messaggio, perché nessun hook è verificato per fermare un'ondata in corso; una voce con `tokens` non positivo viene ignorata e segnalata da `emberdoor doctor`.

Le scritture di telemetria sono avvolte in modo che un errore non possa mai interrompere una
sessione, il che significa anche che un disco pieno perde le metriche in silenzio. Nulla lascia la
macchina e nulla di tutto questo viene inviato da qualche parte.

Contare i ritorni dei subagenti è il modo più rapido per vedere se il firewall sta facendo qualcosa:

```bash
grep -c '"kind":"subagent_return"' .emberdoor/metrics/events.jsonl
```

## Dove va davvero il costo

Prima di ottimizzare, controlla l'ordine. La classifica che ci aspettiamo in una sessione Emberdoor, non misurata, è: che cosa
restituiscono i subagenti, che cosa è residente all'avvio della sessione, quale modello ha eseguito
quale compito, e solo dopo tutto il resto. I primi tre hanno un meccanismo dietro.
