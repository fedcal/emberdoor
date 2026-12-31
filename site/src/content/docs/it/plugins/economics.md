---
title: emberdoor-economics
description: Ingegneria dei costi di progetto, TCO e business case, FinOps cloud, controllo della spesa AI e finanza agevolata.
sidebar:
  order: 7
last_reviewed: "2026-12-31"
---

`emberdoor-economics` mette numeri sulle decisioni: quanto costerà il lavoro, quanto costa far girare
un sistema, quanto costa far girare l'AI stessa, e se la cosa valga la pena di essere costruita.

Ogni stima che produce è un intervallo a tre punti con le assunzioni scritte, perché un numero
singolo presentato senza assunzioni è un'ipotesi in giacca e cravatta.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-economics@emberdoor
/plugin enable emberdoor-economics@emberdoor
```
<!-- gen:enable:end -->

## Quando installarlo

- Qualcuno chiede "quanto costerà", "quanto ci vorrà", "qual è il TCO" o "siamo dentro il budget".
- La bolletta del cloud cresce e nessuno riesce ad attribuirla a una funzionalità o a una
  richiesta.
- Vuoi sapere quanto ti costa Claude Code, quale modello dovrebbe usare un agente, o se il prompt
  caching convenga.
- Va preparato un budget di progetto per un bando, la struttura per una call pubblica, i timesheet
  o la rendicontazione per milestone.

## Quando non usarlo

- Sono stime ingegneristiche, non contabilità. Nulla di quanto prodotto è un bilancio certificato o
  una consulenza fiscale.
- Non sequenzia il lavoro — quello è `roadmap-planner` in `emberdoor-pmo`.
- L'analisi dei costi cloud ha bisogno dei dati di fatturazione. Senza, `finops-analyst` ragiona
  sull'architettura, non sulla tua bolletta reale.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `ai-cost-controller` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `business-case-analyst` | `opus` | `high` | 70 | tutti gli strumenti | memory: project |
| `cost-engineer` | `opus` | `high` | 60 | tutti gli strumenti | memory: project |
| `finops-analyst` | `opus` | `high` | 60 | tutti gli strumenti | memory: project |
| `funding-analyst` | `opus` | `high` | 60 | tutti gli strumenti | memory: project |
| `treasury-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `ai-cost-controller` | Use when asked "what is Claude Code costing us", "which model should this agent use", "is prompt caching worth it", "what token budget should this workflow get", or "is the Emberdoor memory system paying for itself". Attributes token spend per session, per feature and per agent from real metrics, treats model choice as an economic decision, computes cache break-even, and measures the memory system's saving. Reads prices only from pricing.json — never from memory. | `estimate.v1` → `.emberdoor/blackboard/<wave>/ai-cost-controller.json` |
| `business-case-analyst` | Use when deciding whether to build something, when a funding or board paper needs numbers, or when asked "is this worth it", "when do we break even", "what is the NPV", "what does a customer cost us to acquire and what are they worth". Builds P&L projection, cash flow, break-even, unit economics (CAC, LTV, payback, contribution margin), NPV/IRR at a stated discount rate, scenarios and a sensitivity table — and names the assumption that would most change the conclusion if wrong. | `estimate.v1` → `.emberdoor/blackboard/<wave>/business-case-analyst.json` |
| `cost-engineer` | Use when someone asks "how much will this cost", "how long will this take", "what is the TCO", "are we on budget", or wants a build-vs-buy number. Decomposes work into costed items, runs three-point PERT with explicit ranges, applies a reference-class sanity check against the project's own history, prices cost of delay, models multi-year TCO, and tracks consumption against budget with earned-value maths. Produces estimate.v1. | `estimate.v1` → `.emberdoor/blackboard/<wave>/cost-engineer.json` |
| `finops-analyst` | Use when the bill is rising, when someone asks "why is our cloud spend up", "what does a request cost us", "should we buy reserved capacity", "can we cut this environment", or when cost per tenant is needed for pricing. Builds unit economics, identifies the real cost drivers per service class, evaluates commitment vs on-demand, detects waste, sets up tagging and showback, and prices the operational risk that each saving buys. | `estimate.v1` → `.emberdoor/blackboard/<wave>/finops-analyst.json` |
| `funding-analyst` | Use when preparing a grant budget, structuring a project for a public call, setting up timesheets and evidence, planning milestone reporting, preparing for audit, or assessing whether work plausibly meets an R&D-type definition. Covers eligible vs ineligible cost structure, co-funding and aid intensity, audit trail and record retention. States the general principles and the questions to ask — never the current rates, thresholds or deadlines of any specific programme. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/funding-analyst.json` |
| `treasury-analyst` | Use when someone asks how long the money lasts, which week is lowest, or who is owed what, from a bank balance and expected receipts and payments. Do not use for a multi-year business case (business-case-analyst), cloud spend (finops-analyst), or to move money. | `handoff.v2` → `.emberdoor/blackboard/<wave>/treasury-analyst.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `ai-spend-report` | `/emberdoor-economics:ai-spend-report [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--model <id>]` | `/emberdoor-economics:ai-spend-report --since 2026-11-01 --until 2026-11-30` |
| `budget-tracking` | `/emberdoor-economics:budget-tracking [setup\|review] [--period YYYY-MM]` | `/emberdoor-economics:budget-tracking review --period 2026-11` |
| `business-plan` | `/emberdoor-economics:business-plan [venture or product name] [--horizon 5] [--rate 0.12]` | `/emberdoor-economics:business-plan "Acme Invoicing" --horizon 5 --rate 0.12` |
| `cash-forecast` | `/emberdoor-economics:cash-forecast [--weeks N]` | `/emberdoor-economics:cash-forecast --weeks 13` |
| `estimate-project` | `/emberdoor-economics:estimate-project [scope or path to plan.v1] [--class order-of-magnitude\|budgetary\|definitive]` | `/emberdoor-economics:estimate-project docs/scope.md --class budgetary` |
| `review-cost-base` | `/emberdoor-economics:review-cost-base [--check]` | `/emberdoor-economics:review-cost-base --check` |
| `tco-model` | `/emberdoor-economics:tco-model [system or option name] [--horizon 5] [--rate 0.08]` | `/emberdoor-economics:tco-model "self-hosted Postgres" --horizon 5 --rate 0.08` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `ai-spend-report` | Use when asked what Claude Code is costing, which agent is expensive, whether a model downgrade is safe, or whether the memory system pays for itself. Reads prices only from pricing.json and reports token counts with no money when it is absent. | events.jsonl + pricing.json -> estimate.v1 |
| `budget-tracking` | Use when a project has a budget and someone must know whether it will hold, when a monthly cost review is due, when a variance needs explaining, or when a re-baseline is being proposed. Turns a one-off estimate into a control instrument. | estimate.v1 -> estimate.v1 + risk.v1 |
| `business-plan` | Use for build-or-not decisions, board and funding papers, new product lines, and any argument that ends in "it will pay for itself". | estimate.v1 -> estimate.v1 + risk.v1 |
| `cash-forecast` | Use when asked "how long does our money last", "can we pay salaries in March", "what if a client pays less", or before a hire, a purchase or a loan talk. Every sum is made by a tested script, never by the model. | bank export + cash-plan.json -> cash-forecast.json + cash-forecast.md |
| `estimate-project` | Use when asked how much something will cost or how long it will take, when a plan needs numbers before commitment, or when an existing estimate must be re-baselined. | plan.v1 -> estimate.v1 |
| `review-cost-base` | Use when costs grew and nobody knows why, before a budget, or when money is short. Totals stay apart by currency. Never cancels or cuts anything. Not for the cloud bill in detail (finops-analyst), for a budget against actuals (budget-tracking), or for the weekly cash position (prepare-cash-forecast). | a spend export -> cost-lines register, checked, with yearly totals by class |
| `tco-model` | Use for build-vs-buy decisions, vendor comparisons, architecture choices with different run-cost profiles, and any time someone quotes a build cost as if it were the cost. | estimate.v1 -> estimate.v1 |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `ai-spend-report` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-economics:ai-cost-controller` | sì |
| `budget-tracking` | `opus` | `high` | tu o Claude | tutti gli strumenti | `emberdoor-economics:cost-engineer` | no |
| `business-plan` | `opus` | `high` | tu o Claude | tutti gli strumenti | `emberdoor-economics:business-case-analyst` | no |
| `cash-forecast` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `estimate-project` | `opus` | `high` | tu o Claude | tutti gli strumenti | `emberdoor-economics:cost-engineer` | no |
| `review-cost-base` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `tco-model` | `opus` | `high` | tu o Claude | tutti gli strumenti | `emberdoor-economics:cost-engineer` | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## I costi ricorrenti

`review-cost-base` passa in rassegna ciò che si paga ogni mese, trimestre o anno. Ogni riga del registro `cost-lines` dice che cosa si ferma
se smetti di pagare, e che cosa ha deciso una persona. `node scripts/cost-base-lint.mjs` stampa un totale annuo per ogni classe e valuta, e
non somma mai due valute. Esce con `1` per una riga che resta e che nessuno sa spiegare, e con `2` quando una riga non ha un importo o una
valuta leggibili, o un importo che si può leggere in due modi (`12.000`): in quel caso non c'è un totale.

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## La cassa, settimana per settimana

`cash-forecast` parte dal saldo della tua banca e dagli incassi e pagamenti che ti aspetti, ciascuno con il
motivo per cui si muove. Due script fanno i conti e li controllano. Il registro `creditors` tiene a chi devi
quanto, con il documento. Vedi [Prevedere la cassa](/it/how-to/forecast-your-cash/).

`cash-forecast-check.mjs --workpaper` conserva una previsione senza errori, con l'impronta dei file da cui viene. Se una settimana
chiude sotto zero, il documento elenca le domande per un professionista della crisi d'impresa, e `--signals` stampa un avviso per chi
segue le trattative e per chi prepara la decisione. `--wave <wave>` risponde 1 finché i due avvisi non ci sono. Il playbook
`cash-forecast` ha questo controllo nel suo gate: l'ondata resta aperta anche se l'agente lo dimentica. Il gate lo esegue
`playbook-gate.mjs`, che riferisce a chi guida le ondate e non blocca nulla da solo. Fuori da un playbook, il controllo lo esegui tu.

## Contabilità, budget e mesi di competenza

Tre script leggono i registri di un progetto. I primi due hanno bisogno anche del libro giornale e del piano dei conti di
[`emberdoor-accounting`](/it/plugins/accounting/).

| Script | Domanda | Registro da compilare |
|---|---|---|
| `reconcile-ledger-budget.mjs` | il report di budget mostra ciò che c'è in contabilità? | `budget-lines` |
| `check-cutoff.mjs` | ogni fattura è registrata nei mesi in cui il lavoro è stato svolto, o manca un rateo? | `period-costs` |
| `late-payment-exposure.mjs` | su quali debiti aperti possono già correre interessi? | `creditors` |

```bash
node scripts/reconcile-ledger-budget.mjs --root /percorso/del/progetto --period 2026-11
```

Escono con 0 quando non c'è nulla da correggere, con 1 se ci sono segnalazioni e con 2 se qualcosa non è misurabile. Una riga
senza totale in contabilità esce con 2: non viene mai considerata zero. Scegli la differenza accettata in
`finance.tolerances.ledgerBudget`.

Spendere più del previsto viene stampato e non è una segnalazione. Gli interessi non vengono calcolati: lo script rimanda alla
[direttiva 2011/7/UE](https://publications.europa.eu/resource/celex/32011L0007), e ogni paese pubblica il proprio tasso.
`variance-report` conserva il confronto di un mese come carta di lavoro: `reconcile-ledger-budget.mjs --period 2026-11 --workpaper`. I
motivi li dà una persona.
Un modello di rendiconto finanziario è in `skills/business-plan/references/templates/cash-flow-statement.csv`.

## Di che cosa è fatta una bolletta cloud

```bash
node <plugin>/scripts/bill-breakdown.mjs bill.csv --cost Cost --by Service --owner Team --currency Currency
```

Legge il file che hai scaricato, con i nomi delle tue colonne. Per ogni valuta dà il totale, i cinque gruppi più grandi con la loro quota, i crediti a
parte e quanto non ha un responsabile. Un campo vuoto e parole come `NULL`, `n/a` o `untagged` non sono un responsabile. Due valute non si sommano mai:
indica la loro colonna, oppure scrivi `--all-in EUR` se tutto il file è in una sola. Esce con `1` quando qualche spesa non ha un responsabile, con `2`
quando non conosce la valuta o un importo si legge in due modi. Che cosa sia spreco lo giudichi tu.

## Un progetto finanziato

Copia le regole del tuo bando nel registro `grant-call-rules`, ciascuna con le sue parole, la sua pagina e il giorno in cui
rileggerla. Il plugin non contiene nessun programma. Poi tre script confrontano i tuoi dati con quelle regole:

| Script | Che cosa segnala |
|---|---|
| `call-rules-check.mjs` | una regola senza fonte, o da rileggere |
| `timesheet-check.mjs` | più ore di quante ne contiene un giorno, e ore approvate da chi le ha lavorate |
| `cost-statement-check.mjs` | un costo che il bando non paga, uno che non è in contabilità, uno chiesto due volte, una categoria oltre il suo budget |

Senza le regole tutti e tre escono con 2. I fogli ore contengono nomi di persone: tieni `.emberdoor/registers/grant-timesheets.*`
fuori da un repository condiviso. Se un costo è accettato lo decide chi finanzia.

Prima di fare domanda, `screen-funding-call` mette ogni condizione del bando accanto a un fatto del progetto. Ciò a cui nessuno sa
rispondere diventa una domanda per chi finanzia, e non c'è una risposta complessiva. Quando è ora di rendicontare,
`grant-cost-statement` conserva i costi e le ore del periodo in un solo documento, per un solo bando (`--call <nome>` se il
periodo ha costi di più bandi). Dai fogli ore prende le ore e nessun nome, e copia la descrizione di ogni costo come l'hai scritta:

```bash
node scripts/screen-call.mjs --root /percorso/del/progetto
node scripts/cost-statement-check.mjs --root /percorso/del/progetto --workpaper --from 2026-01-01 --to 2026-03-31
```

## Mai

Non dice mai che un'azienda è solvente o insolvente, né quale creditore viene prima. Non decide mai un finanziamento, non dice mai
che un progetto è ammissibile e non invia mai nulla a una banca o a chi finanzia.

## Il ciclo del costo AI

`ai-cost-controller` e `ai-spend-report` leggono ciò che `emberdoor-core` registra in
`.emberdoor/metrics/events.jsonl`. Il kernel accoda una riga per evento, con questi tipi:
`memory_search`, `memory_write`, `blackboard_write`, `contract_valid`, `contract_violation`,
`gate_blocked`, `gate_escalated`, `gate_override_used`, `subagent_return`, `strike_trace`,
`model_switch`, `usage` e `session_end`. Lo strumento MCP `token_report` e `emberdoor.mjs tokens` li
riassumono; `emberdoor usage ingest <file>` aggiunge conteggi misurati (il tipo `usage`).

I prezzi non vengono mai dalla memoria del modello. L'agente cerca `.emberdoor/economics/pricing.json`
e poi `pricing.json` nella radice del progetto. Se non esiste nessuno dei due, riporta solo i
conteggi di token e segna ogni valore monetario come `<<UNPRICED>>` finché non crei il file.

## Limiti

- I valori di token sono stimati a circa quattro caratteri per token. Sono coerenti abbastanza da
  confrontare gli agenti fra loro; per gli importi fatturati usa `/cost` e `/usage`.
- `.emberdoor/metrics/` è escluso da git da `emberdoor.mjs init`, quindi lo storico resta locale alla
  macchina a meno che tu non lo raccolga deliberatamente.
- La valuta predefinita è l'euro in `estimate.v1` e in `risk.v1` (`impactEur`). Altre valute sono
  esprimibili in `estimate.v1` tramite `currency`, ma il campo di esposizione dello schema dei
  rischi ha l'euro nel nome.
- Le regole di finanziamento cambiano per programma e per bando. `funding-analyst` produce la
  struttura delle evidenze e la meccanica di budget; non certifica l'ammissibilità.
- Il controllo interno COSO e la pratica di tesoreria non sono ancora stati studiati: nulla qui li segue.
