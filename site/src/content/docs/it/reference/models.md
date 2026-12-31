---
title: Modelli e routing
description: Il registro dei modelli, le regole di routing per ogni alias, i livelli di effort accettati da ciascun modello e l'audit che verifica ogni agente.
sidebar:
  order: 9
last_reviewed: "2026-12-24"
---

Emberdoor dichiara `model:` ed `effort:` su ogni agente. I fatti dietro queste due parole stanno in un
solo file di dati, `plugins/emberdoor-core/data/models.json`, letto dalle pagine del fornitore il
**2026-12-24** (Claude Code 2.1.358); le voci non rilette quel giorno conservano la loro data. Non contiene prezzi: i prezzi stanno solo in `pricing.json`, di
`emberdoor-economics`. Dove una fonte non chiariva un fatto, il file riporta `[UNVERIFIED]`.

<!-- gen:models:start -->

## Contenuto del registro

Generato da `plugins/emberdoor-core/data/models.json` (schema `models.v1`, verificato il 2026-12-24, Claude Code 2.1.358). **Il registro scade il 2027-02-28**: dopo quella data `emberdoor models audit` lo segnala come scaduto ed esce con 2 finché qualcuno non rilegge le fonti e aggiorna entrambe le date.

### Alias

| Alias | Risolve in | Da Claude Code | Nota |
|---|---|---|---|
| `opus` | `claude-opus-5-6` | 2.1.354 | Claude Code before 2.1.354 gives Opus 5.5 or earlier. Exceptions that give an earlier version (model-config and changelog 2.1.354): on the Bedrock Invoke API some regions keep an older one until the account lists 5.6 under a regional prefix (model-config says EU and Asia Pacific, the changelog says EU, Japan and Australia); the changelog says 5.6 is not on Bedrock Mantle yet, although the model-config table lists Mantle with 5.6; a Claude apps gateway serves 5.6 only after an admin lists it; on Enterprise plans 5.6 is off until an admin turns it on; an organisation allowlist without it. A saved `opus` with fast mode on can stay on Opus 5.5. Opus 5.6 needs 30-day data retention unless the organisation is eligible for zero data retention with it. |
| `best` | `claude-opus-5-6` | 2.1.354 | Uses the same model as `opus` (from 2.1.321), with the same exceptions. |
| `sonnet` | `claude-sonnet-5-6` | 2.1.354 | Claude Code before 2.1.354 gives Sonnet 5.5 or earlier. Exceptions that give an earlier version (model-config and changelog 2.1.354): on the Bedrock Invoke API some regions keep an older one until the account lists 5.6 under a regional prefix (model-config says EU and Asia Pacific, the changelog says EU, Japan and Australia); the changelog says 5.6 is not on Bedrock Mantle yet, although the model-config table lists Mantle with 5.6; a Claude apps gateway serves 5.6 only after an admin lists it; on Enterprise plans 5.6 is off until an admin turns it on; an organisation allowlist without it. In EU and Asia Pacific regions the Bedrock Invoke API can keep claude-sonnet-4-5-20250929, which Anthropic retired on its own platforms on 2026-11-30 and which Bedrock serves as a deprecated model: pin an id or set ANTHROPIC_DEFAULT_SONNET_MODEL there. |
| `haiku` | `claude-haiku-5-5` | 2.1.293 | Haiku 4.5 has no effort parameter, so `effort: low` on a `haiku` agent takes effect only where haiku is Haiku 5.5 (Anthropic API). |
| `fable` | `claude-fable-5-2` | 2.1.321 | Requires 30-day data retention; not available under Legacy zero data retention without Anthropic's express authorisation (S6). Returns 400 on forced tool use (tool_choice any or tool) (S6). |
| `inherit` | - | - | Not a model: the agent takes its caller's model. A subagent started from a workflow resolves it against that workflow's model; this is not documented separately and is unverified. |
| `opusplan` | - | - | Session alias: opus in plan mode, sonnet for execution. Not an agent frontmatter value. |

### Modelli

| Id | Stato | Contesto | Output max | Effort | Alias | Ritiro / soglia di ritiro |
|---|---|---|---|---|---|---|
| `claude-fable-5-2` | active | 1000000 | 128000 | low, medium, high, xhigh, max | fable | 2027-11-09 |
| `claude-opus-5-6` | active | 1000000 | 128000 | low, medium, high, xhigh, max | opus | 2027-12-21 |
| `claude-opus-5-5` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-09-22 |
| `claude-sonnet-5-6` | active | 1000000 | 128000 | low, medium, high, xhigh, max | sonnet | 2027-12-21 |
| `claude-sonnet-5-5` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-09-28 |
| `claude-haiku-5-5` | active | 1000000 | 128000 | low, medium, high, xhigh, max | haiku | 2027-10-07 |
| `claude-mythos-5-2` | active | 1000000 | 128000 | - | - | 2027-11-09 |
| `claude-mythos-5-1` | active | 1000000 | 128000 | - | - | 2027-09-01 |
| `claude-mythos-5` | active | 1000000 | 128000 | - | - | 2027-06-09 |
| `claude-opus-5` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-07-24 |
| `claude-sonnet-5` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-06-30 |
| `claude-fable-5-1` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-09-01 |
| `claude-fable-5` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-06-09 |
| `claude-opus-4-8` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-05-28 |
| `claude-opus-4-7` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-04-16 |
| `claude-opus-4-6` | legacy | 1000000 | 128000 | low, medium, high, max | - | 2027-02-05 |
| `claude-sonnet-4-6` | legacy | 1000000 | 128000 | low, medium, high, max | - | 2027-02-17 |
| `claude-haiku-4-5-20251001` | legacy | 200000 | 64000 | - | - | 2026-10-15 |
| `claude-opus-4-5-20251101` | deprecated | 200000 | 64000 | - | - | 2027-01-22 |
| `claude-mythos-preview` | deprecated | - | - | - | - | - |

Id ritirati ancora elencati (un agente fissato su uno di essi fallisce l'audit): `claude-sonnet-4-5-20250929`, `claude-opus-4-1-20250805`, `claude-opus-4-20250514`, `claude-sonnet-4-20250514`, `claude-3-haiku-20240307`, `claude-3-5-haiku-20241022`, `claude-3-7-sonnet-20250219`, `claude-3-opus-20240229`, `claude-3-5-sonnet-20241022`, `claude-3-5-sonnet-20240620`, `claude-3-sonnet-20240229`.

L'`effort` nel frontmatter degli agenti accetta `low`, `medium`, `high`, `xhigh`, `max`; l'impostazione `effortLevel` accetta `low`, `medium`, `high`, `xhigh`.

### Classi degli agenti

107 agenti sono classificati in `data/agent-classes.json`: 43 architecture, 60 implementation, 3 extraction, 1 adversarial-verification. La seconda etichettatura cieca (`independentClass`) concorda con `class` in 66 casi su 84 etichettati così e differisce per 18.

<!-- gen:models:end -->

## Opus 5.6 e Sonnet 5.6

Da Claude Code 2.1.354, `opus` è Opus 5.6 e `sonnet` è Sonnet 5.6 sulla maggior parte dei piani e dei
fornitori: ogni agente che dichiara uno dei due alias è passato al nuovo modello senza modifiche in
Emberdoor. La tabella qui sopra elenca chi riceve ancora un modello precedente. Tre cose da controllare:

- **Effort.** I due modelli 5.6 hanno `medium` come valore predefinito (Sonnet 5.5 nell'API aveva `high`).
  Gli agenti dichiarano `effort`, quindi il loro non cambia, ma su un modello più recente lo stesso
  livello non corrisponde alla stessa quantità di ragionamento. Nessun livello degli agenti Emberdoor è
  stato rimisurato sulla 5.6.
- **Conservazione dei dati.** Opus 5.6 richiede la conservazione per 30 giorni, a meno che la tua
  organizzazione sia idonea alla conservazione zero con quel modello. Per restare su Opus 5.5 imposta
  `ANTHROPIC_DEFAULT_OPUS_MODEL`.
- **Il tuo codice che usa l'API.** Portare un'applicazione sulla 5.6 può produrre nuovi errori `400`: il
  ragionamento non si può disattivare, l'uso forzato degli strumenti è rifiutato e i turni precedenti non
  vanno modificati. Vedi le guide di migrazione di
  [Opus 5.6](https://platform.claude.com/docs/en/models/opus-5-6/migration-guide) e
  [Sonnet 5.6](https://platform.claude.com/docs/en/models/sonnet-5-6/migration-guide), lette il
  2026-12-24.

## Regole di routing

Le quattro righe di `AUTHORING.md` §2 restano: `haiku`/`low`, `sonnet`/`medium`, `opus`/`high`, e
`opus`/`xhigh` per la verifica avversariale. Nuove regole, decisione del maintainer correggibile:

- `fable` non è assegnato ad **alcun** agente di default. Si dichiara per agente, con una riga di giustificazione.
- `inherit` non è mai ammesso per la verifica avversariale.
- Un id `claude-…` fissato richiede una voce nel registro; uno ritirato fallisce l'audit.
- `CLAUDE_CODE_SUBAGENT_MODEL` **non** sovrascrive il `model:` dell'agente. Lo fa solo
  `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1`. L'ordine: parametro `model` del tool Agent, `model:` dell'agente,
  `CLAUDE_CODE_SUBAGENT_MODEL`, modello del chiamante.
- `effort: max` è valido nel frontmatter dell'agente; l'impostazione `effortLevel` accetta solo `low`,
  `medium`, `high` e `xhigh`.

## L'audit

```bash
node plugins/emberdoor-core/bin/emberdoor.mjs models audit [--json] [--agents <dir>]
```

Exit `0` pulito, `1` rilievi, `2` non misurabile (registro assente, non valido o scaduto, agente senza voce
in `agent-classes.json`, nessun agente trovato). Uno scostamento dalla classe è pulito solo se il corpo
dell'agente porta la sua giustificazione di una riga; ognuno è elencato per nome. Le classificazioni
borderline sono elencate e non cambiate senza una valutazione di `llm-evaluator`.

## Override per scala (M16)

`profiles/scales.json` può dare a ogni scala un blocco `models` che associa una classe di lavoro a
`{ model, effort, why }`, per esempio per ridurre i costi con `solo`. Nessuno viene distribuito:
abbassare una classe richiede prima una valutazione di `llm-evaluator`. Due regole valgono qualunque
cosa dica il blocco:

1. **Nessuna voce può nominare la classe di verifica avversariale**, nemmeno con i valori che ha già.
   `emberdoor models audit` esce con `1` su una voce del genere (`--scales <file>` controlla un altro
   file), e `emberdoor doctor` fallisce e non la mostra come attiva.
2. **Ogni override attivo è mostrato da `emberdoor doctor`** con il profilo di scala che lo ha impostato,
   accanto a modello ed effort della classe avversariale.

Gli override sono dichiarativi: nessun file di agente e nessuna impostazione vengono riscritti. Il
contesto di avvio sessione indica in una riga ogni override attivo (quello di un profilo di scala, o
`CLAUDE_CODE_SUBAGENT_MODEL_FORCE` con il suo modello) e non dice nulla quando non ce n'è.

## Output leggibile da macchina e gate del diff

```bash
node plugins/emberdoor-core/bin/emberdoor.mjs models audit --json
node plugins/emberdoor-core/bin/emberdoor.mjs models audit --diff <base> [--evals <file>] [--json]
```

`--json` stampa un `check-result.v1`: `pass` (exit 0), `fail` (exit 1) o `could-not-measure` con motivo
`exit-2` (exit 2). Ogni rilievo è una voce `measurement` in `evidence`.

`--diff <base>` confronta `model:` ed `effort:` di ogni agente con il file al riferimento git `<base>`.
Una modifica su un agente la cui classe è in `gatedClasses` di
`plugins/emberdoor-core/data/model-change-evals.json` (`adversarial-verification` e `architecture`) esce con
`1`, a meno che il file registri una esecuzione per lo stesso agente e la stessa modifica, con id
dell'esecuzione e versione del dataset. Il file si limita a registrare le valutazioni: Emberdoor non ne
esegue nessuna, e per ora non ne è registrata alcuna. Un riferimento base sconosciuto, o un agente
modificato senza classe, esce con `2`.

## Classe indipendente

Ogni agente in `agent-classes.json` ha anche `independentClass`, una seconda etichettatura cieca fatta
senza le righe di modello ed effort e prima di leggere le dichiarazioni (62 su 81 concordano con modello
ed effort dichiarati, kappa di Cohen 0,57, un solo etichettatore, non verità di riferimento). L'audit
riporta quante differiscono da `class`; non blocca mai su questo. Una riga «pianificazione» per la tabella
è stata decisa il 2026-12-08 e non è ancora applicata (`docs/proposals/m68-planning-row.md`).

## Cache e token

Le lunghezze minime cacheable variano per modello (da 512 token per la generazione 5.x a 4.096 per i
modelli più vecchi), anche i moltiplicatori di lettura variano, e i modelli Claude 4.7 e successivi usano
un tokenizer che produce circa il 30% di token in più per lo stesso testo. Conta con il modello che userai.
