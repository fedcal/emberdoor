---
title: Domande frequenti
description: Risposte dirette su prontezza per la produzione, maintainer, dati, versioni a pagamento, costi, lingua, affiliazione, installazioni parziali e gate.
sidebar:
  order: 4
last_reviewed: "2026-12-25"
---

## Emberdoor è pronto per la produzione?

Non ancora. Emberdoor è alla 0.3.10, quindi pre-1.0, e le sue interfacce possono cambiare tra un rilascio e l'altro. Lo costruisce un solo maintainer, non risultano utenti esterni e la valutazione dei risultati non è stata eseguita, quindi nulla mostra che migliori il lavoro. I gate sono una cintura di sicurezza, non una sandbox né un controllo certificato. Leggi [Limiti](/it/start/limits/) e [Il progetto Emberdoor](/it/project/) prima di farvi affidamento.

## Che cosa succede se il maintainer si ferma?

Non esiste un piano di successione. Emberdoor ha un solo maintainer e la roadmap classifica la perdita di quella persona come rischio R1, «esistenziale»: ogni milestone si ferma e nessuno può revisionare un gate. La licenza è Apache-2.0, quindi chiunque può fare un fork del repository. Un piano decisionale con una persona nel ciclo non è ancora definito e non è promessa alcuna data. Vedi [Governance](/it/project/governance/).

## Emberdoor invia dati?

Nessuna telemetria: Emberdoor non manda le sue registrazioni da nessuna parte. I suoi plugin usano la rete solo quando una persona lo chiede: `jira-read.mjs` legge Jira, `emberdoor delivery check --online` legge GitHub, la sonda di latenza invia richieste all'indirizzo che le dai, `live-verify.mjs`, quando lo accendi, interroga gli host che dichiari, e il controllo di una pagina apre nel tuo browser l'indirizzo che gli dai. [Un test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/published-limits.test.mjs) elenca gli script che usano la rete. Ciò che Emberdoor registra resta sulla tua macchina, in `.emberdoor/metrics/events.jsonl` e `.emberdoor/audit/`. Questo vale solo per il codice di Emberdoor: Claude Code, e ogni strumento o connettore che chiedi a un agente di usare, hanno il proprio comportamento di rete.

## Esiste una versione a pagamento?

Non esiste una versione a pagamento e non ne è prevista alcuna.

## Emberdoor ha bisogno di un altro plugin?

No. Emberdoor è autosufficiente: test-first, debugging, progettazione, pianificazione, revisione e completamento sono discipline proprie. Sono consigli e non bloccano nulla; l'ordine dei test viene solo registrato, al livello `warn`. Le differenze rispetto a strumenti simili sono in [Perché Emberdoor](/it/start/why-emberdoor/).

## Perché gli asset sono in inglese se la documentazione è bilingue?

Perché agenti e documentazione hanno lettori diversi.

La regola 1 del contratto di authoring è *solo inglese in ogni asset* — agenti, skill, hook,
comandi, workflow, commenti nel codice. Plugin scritti da autori diversi devono comportarsi
come un solo sistema, e un corpus di descrizioni di agenti in lingue miste peggiora
l'instradamento: il campo `description` è la chiave di recupero che decide a quale agente Claude
delega.

La documentazione per l'utente è bilingue EN/IT e vive in `site/`, mai dentro un plugin.
`scripts/validate-assets.mjs` cerca marcatori italiani negli asset e stampa un avviso quando ne trova
uno, ma un avviso non fa fallire l'esecuzione così come la invoca la CI: l'elenco dei marcatori è
un'euristica, quindi segnala senza bloccare e decide un revisore. `--strict` trasforma ogni avviso in
errore; il workflow non lo passa.

## Che fine ha fatto Foundry?

Emberdoor è il nuovo nome di Foundry, dalla versione 0.3.5: stesso progetto, maintainer, licenza e storia. [Se usavi il nome precedente](/it/start/upgrade/).

## Quanto costa?

Emberdoor è gratuito, con licenza Apache-2.0. Paghi il tuo consumo di Claude, ed Emberdoor lo aumenta: ogni plugin abilitato mette in ogni sessione le descrizioni dei suoi agenti e delle sue skill. La [guida rapida](/it/start/quickstart/) mostra la stima che `emberdoor tokens` stampa. Nessuna prova confronta una sessione con Emberdoor e una senza, quindi non si dichiara alcun risparmio. Abilita solo i plugin che usi. La tabella elenca ciò che contiene il caricamento, come si scelgono i modelli e come si misura il consumo:

| Meccanismo | Effetto |
|---|---|
| Memoria che parte dall'indice | Per sessione viene caricato solo un indice da 4000 token; fatti, runbook e artefatti sono recuperati su richiesta |
| Firewall di contesto | Un subagent che restituisce più del triplo del budget di handoff da 300 token viene rimandato indietro a scrivere un artefatto |
| Instradamento di modello ed effort | `haiku`/`low` per estrazione e classificazione, `sonnet`/`medium` per l'implementazione, `opus`/`high` per architettura e analisi |
| Misura | `emberdoor tokens` e lo strumento MCP `token_report` stampano quanto costa la configurazione |

Esegui `emberdoor tokens` sul tuo progetto per un numero reale. Stampa quanto costerebbe il
caricamento eager rispetto al percorso che parte dall'indice, e la differenza.

Due avvertenze. I valori sono stimati a circa quattro caratteri per token, non output di un
tokenizer: per gli importi fatturati usa `/cost` e `/usage`. E installare plugin che non ti servono
costa token di discovery all'avvio della sessione, ed è per questo che il profilo `full` dice nella
propria descrizione di sceglierne uno più stretto per il lavoro vero.

## È affiliato ad Anthropic?

No.

Emberdoor è un progetto open source indipendente di Federico Calò. Non è affiliato ad Anthropic, non è
approvato né sponsorizzato da Anthropic. È un marketplace di plugin che gira dentro Claude Code: la
relazione è tutta qui.

## Posso installare un solo plugin?

Sì — più il kernel, che arriva in automatico.

Ogni verticale dichiara `"dependencies": [{ "name": "emberdoor-core", "version": "^0.3.0" }]`, quindi
installandone una arriva anche `emberdoor-core`. Non c'è altro accoppiamento: le verticali non
dipendono l'una dall'altra.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-legal@emberdoor     # porta con sé emberdoor-core
```

Installare in modo stretto è l'approccio consigliato. Anche il solo kernel — memoria, contratti,
gate, CLI — è utile con zero verticali.

Se preferisci un insieme già curato, applica un profilo:

```bash
emberdoor profile oss-library
```

## Come disattivo un gate?

La versione passo-passo, con ogni impostazione, tipo e default, è [Aggirare o disattivare un gate](/it/how-to/override-a-gate/).

Tre livelli, dal più stretto al più ampio.

### Una regola, temporaneamente

Aggiungi una voce a `.emberdoor/overrides.json`. Ogni messaggio di blocco ti dice la forma esatta:

```json
{
  "overrides": [
    { "gate": "git-push-force", "reason": "Rewriting a botched tag on a private fork", "expires": "<YYYY-MM-DD>" }
  ]
}
```

Un override con data `expires` passata smette da solo di applicarsi. Usarne uno registra una metrica
`gate_override_used` con la tua motivazione, così la decisione resta tracciabile.

Id sovrascrivibili: `rm-recursive-force`, `git-push-force`, `git-reset-hard-remote`,
`git-clean-force`, `db-drop`, `chmod-777`, `curl-pipe-shell`, `history-rewrite`,
`git-discard-work`, `git-commit-default-branch`, `protected-path`, `read-before-write`, `growth-claim-substantiation` e `runtime-unsupported`.

### Una categoria, in modo permanente

Modifica `.emberdoor/config.json`:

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
tabella dei [Limiti](/it/start/limits/) lo indica per ogni regola.

I dettagli completi, con ogni regola e ogni messaggio, sono in
[Hook e gate](/it/reference/hooks/).

## E se un gate blocca qualcosa e non capisco perché?

Ogni blocco nomina l'id della regola e indica la via d'uscita nello stesso messaggio. Poi esegui:

```bash
emberdoor doctor
```

Segnala gli override scaduti rimasti nel file, gli artefatti di blackboard non validi, e se l'indice
di memoria è oltre budget — il che copre la maggior parte dei casi confusi.
