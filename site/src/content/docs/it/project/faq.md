---
title: Domande frequenti
description: Risposte dirette su prontezza per la produzione, maintainer, dati, versioni a pagamento, costi, lingua, affiliazione, installazioni parziali e gate.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

## Foundry è pronto per la produzione?

Non ancora. Foundry è alla 0.3.4, quindi pre-1.0, e le sue interfacce possono cambiare tra un rilascio e l'altro. Lo costruisce un solo maintainer, non risultano utenti esterni e la valutazione dei risultati non è stata eseguita, quindi nulla mostra che migliori il lavoro. I gate sono una cintura di sicurezza, non una sandbox né un controllo certificato. Leggi [Limiti](/foundry/it/start/limits/) e [Il progetto Foundry](/foundry/it/project/) prima di farvi affidamento.

## Che cosa succede se il maintainer si ferma?

Non esiste un piano di successione. Foundry ha un solo maintainer e la roadmap classifica la perdita di quella persona come rischio R1, «esistenziale»: ogni milestone si ferma e nessuno può revisionare un gate. La licenza è Apache-2.0, quindi chiunque può fare un fork del repository. Un piano decisionale con una persona nel ciclo non è ancora definito e non è promessa alcuna data. Vedi [Governance](/foundry/it/project/governance/).

## Foundry invia dati?

No. Foundry non ha telemetria. Il 2026-12-08 una ricerca negli hook, nella CLI, nel server MCP e negli script di `node:http`, `node:https`, `node:net` e `fetch(` non ha trovato alcun client di rete. Ciò che Foundry registra resta sulla tua macchina, in `.foundry/metrics/events.jsonl`. Questo vale solo per il codice di Foundry: Claude Code, e ogni strumento o connettore che chiedi a un agente di usare, hanno il proprio comportamento di rete.

## Esiste una versione a pagamento?

Non esiste una versione a pagamento e non ne è prevista alcuna.

## Foundry ha bisogno di un altro plugin?

No. Foundry è autosufficiente: test-first, debugging, progettazione, pianificazione, revisione e completamento sono discipline proprie. Le differenze rispetto a strumenti simili sono in [Perché Foundry](/foundry/it/start/why-foundry/).

## Perché gli asset sono in inglese se la documentazione è bilingue?

Perché agenti e documentazione hanno lettori diversi.

La regola 1 del contratto di authoring è *solo inglese in ogni asset* — agenti, skill, hook,
comandi, workflow, commenti nel codice. Quattordici plugin scritti da autori diversi devono comportarsi
come un solo sistema, e un corpus di descrizioni di agenti in lingue miste peggiora
l'instradamento: il campo `description` è la chiave di recupero che decide a quale agente Claude
delega.

La documentazione per l'utente è bilingue EN/IT e vive in `site/`, mai dentro un plugin.
`scripts/validate-assets.mjs` cerca marcatori italiani negli asset e stampa un avviso quando ne trova
uno, ma un avviso non fa fallire l'esecuzione così come la invoca la CI: l'elenco dei marcatori è
un'euristica, quindi segnala senza bloccare e decide un revisore. `--strict` trasforma ogni avviso in
errore; il workflow non lo passa.

## Quanto costa?

Foundry di per sé è gratuito e rilasciato sotto licenza Apache-2.0. Ciò che cambia è il tuo consumo
di token in Claude Code, ed è progettato per ridurlo.

Quattro meccanismi:

| Meccanismo | Effetto |
|---|---|
| Memoria che parte dall'indice | Per sessione viene caricato solo un indice da 4000 token; fatti, runbook e artefatti sono recuperati su richiesta |
| Firewall di contesto | Un subagent che restituisce più del triplo del budget di handoff da 300 token viene rimandato indietro a scrivere un artefatto |
| Instradamento di modello ed effort | `haiku`/`low` per estrazione e classificazione, `sonnet`/`medium` per l'implementazione, `opus`/`high` per architettura e analisi |
| Misura | `foundry tokens` e lo strumento MCP `token_report` stampano quanto costa la configurazione |

Esegui `foundry tokens` sul tuo progetto per un numero reale. Stampa quanto costerebbe il
caricamento eager rispetto al percorso che parte dall'indice, e la differenza.

Due avvertenze. I valori sono stimati a circa quattro caratteri per token, non output di un
tokenizer: per gli importi fatturati usa `/cost` e `/usage`. E installare plugin che non ti servono
costa token di discovery all'avvio della sessione, ed è per questo che il profilo `full` dice nella
propria descrizione di sceglierne uno più stretto per il lavoro vero.

## È affiliato ad Anthropic?

No.

Foundry è un progetto open source indipendente di Federico Calò. Non è affiliato ad Anthropic, non è
approvato né sponsorizzato da Anthropic. È un marketplace di plugin che gira dentro Claude Code: la
relazione è tutta qui.

## Posso installare un solo plugin?

Sì — più il kernel, che arriva in automatico.

Ogni verticale dichiara `"dependencies": [{ "name": "foundry-core", "version": "^0.3.0" }]`, quindi
installandone una arriva anche `foundry-core`. Non c'è altro accoppiamento: le verticali non
dipendono l'una dall'altra.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/foundry
/plugin install foundry-legal@foundry     # porta con sé foundry-core
```

Installare in modo stretto è l'approccio consigliato. Anche il solo kernel — memoria, contratti,
gate, CLI — è utile con zero verticali.

Se preferisci un insieme già curato, applica un profilo:

```bash
foundry profile oss-library
```

## Come disattivo un gate?

La versione passo-passo, con ogni impostazione, tipo e default, è [Aggirare o disattivare un gate](/foundry/it/how-to/override-a-gate/).

Tre livelli, dal più stretto al più ampio.

### Una regola, temporaneamente

Aggiungi una voce a `.foundry/overrides.json`. Ogni messaggio di blocco ti dice la forma esatta:

```json
{
  "overrides": [
    { "gate": "git-push-force", "reason": "Rewriting a botched tag on a private fork", "expires": "2026-09-15" }
  ]
}
```

Un override con data `expires` passata smette da solo di applicarsi. Usarne uno registra una metrica
`gate_override_used` con la tua motivazione, così la decisione resta tracciabile.

Id sovrascrivibili: `rm-recursive-force`, `git-push-force`, `git-reset-hard-remote`,
`git-clean-force`, `db-drop`, `chmod-777`, `curl-pipe-shell`, `history-rewrite`,
`protected-path`, `read-before-write`, `growth-claim-substantiation` e `runtime-unsupported`.

### Una categoria, in modo permanente

Modifica `.foundry/config.json`:

| Obiettivo | Modifica |
|---|---|
| Togliere la scansione delle credenziali | `"secretScan": false` |
| Togliere il controllo di completamento | `"verifyOnStop": false` |
| Percorsi protetti diversi | sostituisci `protectedPaths` |
| Consentire ritorni dei subagent più grandi | alza `handoffSummaryTokenBudget` |

### Tutto

```json
{ "enforcement": "warn" }
```

`warn` trasforma i dinieghi Bash in richieste. **Non** spegne il firewall di contesto né il gate di
verifica prima della dichiarazione: quelli hanno impostazioni proprie, e un livello che si chiama
"warn" non deve disattivare in silenzio un gate il cui flag dice che è attivo.

```json
{ "enforcement": "off" }
```

`off` disattiva le regole Bash, il gate di scrittura, il controllo di completamento, il firewall dei subagent e il gate dei connettori. Iniezione di contesto, validazione dei contratti
e metriche continuano comunque a girare: non bloccano mai nulla.

Alcuni gate non hanno, per scelta, un override per singola regola: tra questi il rilevamento di
credenziali (correggi il valore, o rendi palesemente finto il segnaposto), il firewall di contesto
(alza invece il budget) e la verifica prima della dichiarazione (imposta `verifyOnStop: false`). La
tabella dei [Limiti](/foundry/it/start/limits/) lo indica per ogni regola.

I dettagli completi, con ogni regola e ogni messaggio, sono in
[Hook e gate](/foundry/it/reference/hooks/).

## E se un gate blocca qualcosa e non capisco perché?

Ogni blocco nomina l'id della regola e indica la via d'uscita nello stesso messaggio. Poi esegui:

```bash
foundry doctor
```

Segnala gli override scaduti rimasti nel file, gli artefatti di blackboard non validi, e se l'indice
di memoria è oltre budget — il che copre la maggior parte dei casi confusi.
