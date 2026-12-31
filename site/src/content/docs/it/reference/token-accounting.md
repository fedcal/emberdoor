---
title: Contabilità dei token e budget
description: "Come Emberdoor registra l'uso misurato dei token, etichetta ogni cifra stimata o misurata, riporta il rapporto di cache-read e avvisa se si supera il budget."
sidebar:
  order: 10
last_reviewed: "2026-12-08"
---

Emberdoor stampava un solo tipo di numero: una stima a circa quattro caratteri per token. Da M69 ogni
cifra è etichettata `[estimated]` o `[measured]`, e `emberdoor usage ingest` è il modo in cui entra un
numero misurato. Il denaro non si calcola qui: resta in `emberdoor-economics` e in `pricing.json`.

## Che cosa conta come misurato, e da dove

| Fonte | Stato al 30/11/2026 | Che cosa dà |
|---|---|---|
| Metriche OpenTelemetry `claude_code.token.usage`, scritte su file | Documentata da Claude Code (pagina monitoring-usage, letta il 30/11/2026) e letta dal binario 2.1.332 | input, output, `cacheRead`, `cacheCreation`, per modello, agente, skill e plugin |
| Trascrizioni di sessione in `~/.claude/projects` | **Osservata, non documentata.** Verificata su una macchina il 30/11/2026: le righe dell'assistente hanno `message.usage` con `input_tokens`, `output_tokens`, `cache_read_input_tokens` e `cache_creation_input_tokens`, e una risposta occupa più righe che ripetono lo stesso uso | per sessione e modello, senza nome di agente |
| `/cost` e `/usage` | Solo interattivi | non leggibili da macchina qui |

La forma della trascrizione può cambiare a ogni release. Preferisci la fonte OpenTelemetry e usa le
trascrizioni come ripiego. Se entrambe coprono una sessione, Emberdoor conta le righe OpenTelemetry e
ignora quelle della trascrizione di quella sessione: nulla è contato due volte.

## Raccogliere le metriche OpenTelemetry su file

Emberdoor legge solo file e non ascolta sulla rete. Serve un collector che scriva OTLP/JSON su disco.
Le variabili di Claude Code qui sotto sono documentate; l'exporter `file` del collector è descritto
nella documentazione dell'OpenTelemetry Collector. **I test di questo repository girano su fixture
della forma OTLP/JSON, non su un export di un collector reale**: controlla il primo export prima di
fidarti.

```bash
export CLAUDE_CODE_ENABLE_TELEMETRY=1
export OTEL_METRICS_EXPORTER=otlp
export OTEL_EXPORTER_OTLP_PROTOCOL=http/json
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
# I contatori devono arrivare come delta. L'output cumulativo verrebbe sommato di nuovo a ogni intervallo.
export OTEL_EXPORTER_OTLP_METRICS_TEMPORALITY_PREFERENCE=delta
```

```yaml
# collector.yaml: riceve OTLP su HTTP, scrive una richiesta JSON per riga
receivers:
  otlp:
    protocols:
      http: {}
exporters:
  file:
    path: ./otel-metrics.jsonl
service:
  pipelines:
    metrics:
      receivers: [otlp]
      exporters: [file]
```

L'exporter console stampa un dump specifico del linguaggio, non OTLP/JSON, e non viene letto.

I nomi oscurati prima di Claude Code 2.1.273 non danno attribuzione ad agente, skill o plugin, e le
richieste `plugin_model_*` sono contate solo da 2.1.324: i totali salgono a quella release.

## Ingestione

```bash
emberdoor usage ingest otel-metrics.jsonl --wave audit-2026-12
emberdoor usage ingest ~/.claude/projects/<progetto>/<sessione>.jsonl
emberdoor tokens
```

Il formato è riconosciuto dal contenuto. `--wave` e `--workflow` etichettano le righe perché un
budget le trovi. Ingerire due volte lo stesso contenuto non scrive nulla la seconda volta.

Ingerendo `<sessione>.jsonl` si leggono anche i file `<sessione>/subagents/*.jsonl` che le stanno accanto.
Ogni riga è attribuita all'agente che il trascritto nomina (`main` per la sessione stessa, `subagent` quando
la riga di un subagente non ne nomina nessuno), quindi il blocco `byAgent` di `emberdoor tokens` somma al
totale della sessione. `emberdoor tokens --wave <id>` stampa il totale e gli agenti delle righe ingerite con
quell'etichetta `--wave`, ed esce con 2 quando non ce ne sono. Per misurare solo i subagenti di un'ondata,
si ingeriscono i loro file di trascritto con la sua etichetta.

**Conteggi, mai contenuto.** Ogni riga è un evento `usage` in `.emberdoor/metrics/events.jsonl`
costruito da una lista di chiavi ammesse: `session`, `agent`, `skill`, `plugin`, `model`, `source`,
`wave`, `workflow`, `input`, `output`, `cacheRead`, `cacheCreation` e `batch`. I campi nome devono
sembrare identificatori, quindi una frase in un campo nome viene scartata. I lettori non aprono mai
testo dei messaggi, input o output degli strumenti. Un test inserisce testo di prompt in entrambe le
fixture e fallisce se ne arriva nel file.

### Esecuzione catturata

La fixture è un trascritto sintetico con due risposte dell'assistente; i conteggi sono inventati, l'output è reale. `site/scripts/gen-token-accounting.mjs` lo rigenera. Ingerire due volte lo stesso file stampa `Already ingested (same content): ...` e non scrive nulla. Senza argomento file il comando stampa la propria riga d'uso ed esce con `1`.

<!-- gen:ingest -->
```text
$ emberdoor usage ingest session.jsonl --wave audit-2026-12
Recorded 1 usage event(s) from the transcript source. Counts only; no prompt or tool content is read.  [exit 0]

$ emberdoor usage ingest session.jsonl --wave audit-2026-12
Already ingested (no new counts): transcript source, nothing written.  [exit 0]

$ emberdoor usage ingest
usage: emberdoor usage ingest <otlp-metrics.jsonl | transcript.jsonl> [--wave <name>] [--workflow <name>]
       emberdoor usage ingest --rebuild <file>...  [exit 1]
```
<!-- /gen:ingest -->

Ogni riga `[measured]` di `emberdoor tokens` ha la forma `<gruppo> <nome>  in N  out N  cache-read N  cache-write N  cache-read ratio R [measured]`, con una riga per sessione, agente, modello, plugin, skill, wave e workflow presenti negli eventi ingeriti:

<!-- gen:measured -->
```text
$ emberdoor tokens   (measured section only)
Measured usage (from OpenTelemetry metrics or transcripts you ingested)
  total                          in 1600  out 450  cache-read 17000  cache-write 500  cache-read ratio 0.89 [measured]
  byAgent
  session s1                     in 1600  out 450  cache-read 17000  cache-write 500  cache-read ratio 0.89 [measured]
  agent main                     in 1600  out 450  cache-read 17000  cache-write 500  cache-read ratio 0.89 [measured]
  model claude-sonnet-4-6        in 1600  out 450  cache-read 17000  cache-write 500  cache-read ratio 0.89 [measured]
  wave audit-2026-12             in 1600  out 450  cache-read 17000  cache-write 500  cache-read ratio 0.89 [measured]
  Cost: run the ai-spend-report aggregate script; with no pricing.json it prints <<UNPRICED>>.
```
<!-- /gen:measured -->

Una trascrizione si conta risposta per risposta, con l'identificativo del messaggio che porta: un file
reimportato aggiunge solo il nuovo, comunque sia cambiato. Gli identificativi si conservano come hash in
`.emberdoor/metrics/replies.jsonl`. Quando una versione precedente ha registrato la sessione e il file non è
un'aggiunta a ciò che aveva letto, non si conta nulla e il comando dice perché (esito 2). Un'esportazione di
metriche si confronta solo dall'inizio: va importata mentre cresce, non riscritta.

I totali registrati prima della 0.4.1 possono essere troppo alti. Per contare di nuovo da capo, indica tutte le
trascrizioni o esportazioni delle sessioni registrate:

```bash
emberdoor usage ingest --rebuild <file>...
```

Sposta le registrazioni precedenti in una cartella con la data, non cancella nulla, lascia al loro posto gli eventi
dei gate e rifiuta, senza cambiare nulla, quando una sessione o un file di subagente registrato non è tra questi. Quando una lettura
registrata non è contenuta in nessun file, per esempio in uno riscritto nel frattempo, aggiungi `--accept-loss` per
contare solo ciò che c'è. I nomi di ondata e di flusso non vengono riportati: restano in quella cartella. Mentre è
in corso un secondo comando viene rifiutato; dopo un'interruzione `emberdoor tokens` dice che i totali sono
incompleti finché non lo esegui di nuovo.

## Etichette e rapporto di cache-read

`emberdoor tokens` e l'MCP `token_report` marcano ogni cifra `estimated` o `measured`
(`"basis": "estimated"` in `token_report`). Senza ingestione tutte le cifre sono stime e l'output lo
dice.

Il rapporto di cache-read è i token di cache-read divisi per tutti i token di input
(`input + cacheRead + cacheCreation`). Se la fonte non espone i conteggi di cache stampa
`could-not-measure`, mai `0`.

## Costo

```bash
node plugins/emberdoor-economics/skills/ai-spend-report/scripts/aggregate-events.mjs
```

Il report aggiunge una tabella di uso misurato: uso per la voce corrispondente di `pricing.json`. Un
modello senza prezzo, o con segnaposto a zero, mostra `<<UNPRICED>>`, mai zero. Un `pricing.json` con
`asOf` più vecchio di 90 giorni è segnalato come scaduto. Cache-write e cache-read usano
`cacheWritePerMTok` e `cacheReadPerMTok`; se manca una delle due e quei token esistono, il modello
resta senza prezzo.

## Budget di token

```json
{ "tokenBudgets": { "audit-2026-12": { "tokens": 2000000, "scope": "wave" } } }
```

`scope` è `wave` (predefinito) o `workflow`. A `SessionEnd` Emberdoor confronta il totale misurato
delle righe etichettate con quel nome; se non ce ne sono, stima dagli artefatti in
`.emberdoor/blackboard/<nome>/`. Oltre il budget stampa una riga su stderr e registra `budgetWarnings`
sull'evento `session_end` esistente, dichiarando `measured` o `estimated`. Non esiste un terzo tipo
di evento.

**I budget avvisano soltanto.** Nessun hook è verificato nel fermare un'ondata o un workflow in corso,
in modalità interattiva e headless. `"mode": "stop"` è quindi rifiutato dalla validazione della
configurazione con un messaggio (lo mostra `emberdoor doctor`) e la voce non viene applicata. Non viene
mai accettato e poi ignorato.

## Cambi di modello

`PostModelSwitch` scrive un evento `model_switch` con `session`, `from`, `to` e l'origine del cambio
quando Claude Code ne riporta una fra `command`, `picker`, `sdk`, `auto` o `resume`. Se un cambio
invalidi la cache del prompt non è stabilito, quindi Emberdoor non stampa alcun avviso sulla cache.
