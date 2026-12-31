---
title: emberdoor-business
description: "Governo di un'attività gestita come flotta di agenti: ruoli, registro delle azioni scritto da una macchina, decisioni verificate sui risultati, evidenze."
sidebar:
  order: 10
last_reviewed: "2026-12-31"
---

`emberdoor-business` è lo strato di governo per un'attività gestita come flotta di agenti. Fornisce
meccanismi, non ruoli. Non ti dà un agente per la finanza o un team di marketing. Ti dà i controlli
che mantengono onesta una flotta una volta che esiste, perché le regole di una flotta si
deteriorano se nulla le fa rispettare.

La scelta si basa su misure. Il plugin è nato da un audit in sola lettura di una flotta reale, di
quattro mesi, composta da 121 file di ruolo (30.716 righe), eseguito il 2026-10-29 su un repository
privato che qui non viene nominato. Le cifre, ciascuna con il proprio metodo, stanno in
`references/evidence.md` nel plugin:

- 47 ruoli su 121 risultavano dichiarati dormienti. Contenevano il 37,4% di tutto il testo dei
  ruoli (circa 11.500 righe su 30.716).
- Almeno 25 ruoli su 121 hanno lasciato una traccia nell'archivio dei messaggi. È un limite inferiore per
  quella singola traccia, non un conteggio dell'uso né un limite superiore: le tracce si sono interrotte tra il
  2026-09-25 e il 2026-10-09, quindi quanti ruoli siano stati avviati davvero resta ignoto.
- Il validatore della flotta ha trovato 621 violazioni alla prima esecuzione. Nessun processo lo ha
  mai rieseguito.
- 41 thread parcheggiati su 46 non avevano una data di revisione. Di 5 che l'avevano, uno solo è
  stato chiuso.
- 17 record di decisione su 272 hanno registrato il risultato reale. Solo 5 contenevano una lezione.

Le regole di quella flotta erano buone. Il rispetto delle regole è sceso quasi a zero in pochi giorni, perché
nessuno le controllava. Ogni parte di questo plugin risponde a quel dato. Un ruolo esiste solo se
produce un artefatto. La dormienza è un'affermazione che un comando può smentire. La traccia delle
azioni la scrive un hook, non l'agente a cui era stato chiesto di ricordarsene. Ogni controllo ha
un terzo esito, "impossibile da misurare", che non viene mai riportato come superato.

Lo stesso file delle evidenze riporta anche osservazioni sull'ecosistema pubblico. Qui non vengono
citate, perché non sono state verificate in modo indipendente.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-business@emberdoor
/plugin enable emberdoor-business@emberdoor
```
<!-- gen:enable:end -->

## Quando installarlo

- Gli agenti fanno push, pubblicano, rilasciano o scrivono per tuo conto, e dopo non sai dire quali
  di quelle azioni siano avvenute.
- La flotta è cresciuta oltre ciò che qualcuno avvia, e nessuno sa quali file di ruolo siano ancora
  veri.
- I ruoli sono marcati come dormienti nel testo, e nulla verifica che il marcatore corrisponda al
  roster o al file.
- Del lavoro viene parcheggiato "per dopo" senza data, quindi non ritorna mai.
- Le decisioni hanno un risultato atteso, ma non vengono mai riviste rispetto a quello.
- Un dato di mercato, un'affermazione sulla domanda o su un concorrente sta per decidere qualcosa.
- Qualcuno deve scegliere una direzione, e le opzioni non sono mai state scritte una accanto all'altra.
- Un lavoro che si ripete si blocca, e nessuno sa dire in quale passaggio.

## Quando non usarlo

- Non è un gate. Bloccare un comando è compito dell'hook `guard-bash` di `emberdoor-core`. Il registro
  si limita a registrare dopo.
- Non decide se un'azione fosse autorizzata. La riga riporta un riferimento che indichi tu nella
  configurazione, oppure `null`.
- Non scrive file di ruolo, decisioni o la prima versione di un ADR. Gli ADR li scrive
  `emberdoor-dev:write-adr`.
- Non dà consulenza legale (`emberdoor-legal`), non modella il denaro (`emberdoor-economics`) e non
  verifica le prove dei testi destinati all'esterno (`guard-claims.mjs` in `emberdoor-growth`).
- Non assume persone e non organizza un'ondata. I ruoli di consegna stanno in `emberdoor-pmo`, e le
  ondate le esegue `emberdoor-core:emberdoor-orchestrator`.
- Non misura se l'output di un ruolo sia buono. Nessuna skill di questo plugin lo misura.

## Metriche

`compute-metrics` tiene una sola definizione per metrica nel registro `metric-registry` e calcola il
valore da un export CSV del progetto. Una riga è un uso di una metrica; `emberdoor register check
metric-registry` esce 1 quando due usi non coincidono, o quando un tasso conta numeratore e
denominatore su record diversi.

| Uscita di `metric-compute.mjs` | Significato |
|---|---|
| 0 | il valore, con periodo, numero di righe, export e impronta del file |
| 1 | due definizioni, o un tasso su due insiemi |
| 2 | non misurato: cella vuota o non numerica, colonna assente, export parziale. Mai 0 |

Non filtra il periodo, non unisce export e non giudica se l'export è completo. Un export parziale si
riconosce solo da un `rowLimit` che dichiari o da una riga con celle mancanti.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `decision-steward` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `evidence-grader` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `fleet-architect` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `integration-planner` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `process-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `programme-assurer` | `opus` | `xhigh` | 40 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` |  |
| `strategy-analyst` | `opus` | `high` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `decision-steward` | Use to drive a business decision to its measured outcome — before it is taken, to make it reviewable (what must become true, the command or source that measures it, the review date or verifiable trigger); at the due date, to measure it, record the real outcome and a one-line lesson; and when the outcome contradicts the decision, to open a superseding decision instead of editing the old one. Also the reader of review-due.mjs output. Emits adr.v1. Do not use to write the ADR itself, to give legal advice, or to model money. | `adr.v1` → `.emberdoor/blackboard/<wave>/decision-steward.json` |
| `evidence-grader` | Use before a business claim is allowed to inform a decision — a market-size figure, a customer-demand statement, an interview quote, a competitor assertion, a survey result. Grades the evidence behind each claim A to E, marks model-generated or simulated input as synthetic (which can never carry a grade or enter an evidence list), and says "unknown" when nothing supports or refutes the claim. Emits finding.v1. Do not use to substantiate outbound marketing copy, to run statistics, or to conduct interviews. | `finding.v1` → `.emberdoor/blackboard/<wave>/evidence-grader.json` |
| `fleet-architect` | Use to design, shrink or repair the set of agent roles that runs a project's business functions — deriving each role from work that exists (an artifact, a recurring task, a named owner), giving it a write perimeter and an escalation target, and giving every dormant role a falsifiable wake-up trigger. Also use when a fleet has grown past what anyone launches, when a roster disagrees with the files on disk, or before adding a role. Emits plan.v1. Do not use to hire people, to orchestrate a wave, or to write the role files themselves. | `plan.v1` → `.emberdoor/blackboard/<wave>/fleet-architect.json` |
| `integration-planner` | Use when two projects or teams become one, a maintainer takes one over, a fork is absorbed or one splits: sequence what must be true before, on and after day one. Do not use for systems that exchange data (integration-architect), for a data room (transaction-coordinator) or to find a partner (collaborator-scout). | `plan.v1` → `.emberdoor/blackboard/<wave>/integration-planner.json` |
| `process-analyst` | Use when recurring work stalls or depends on one memory: map its steps, hand-offs and waits and name the waste. Do not use to measure a delivery board (flow-analyst), write the runbook (runbook-author) or design agent roles (fleet-architect). | `handoff.v2` → `.emberdoor/blackboard/<wave>/process-analyst.json` |
| `programme-assurer` | Use when a report says a programme is on track and a decision depends on it, or at a gate: run the commands that prove each milestone, then compare. Do not use to write the report (delivery-reporter), to check one claim (evidence-verifier) or to replan (roadmap-planner). | `review.v1` → `.emberdoor/blackboard/<wave>/programme-assurer.json` |
| `strategy-analyst` | Use when a strategic choice needs options a person can compare, including carrying on as today, with criteria fixed before scoring. Do not use after the choice (decision-steward), to write positioning (positioning-strategist) or for technology picks. | `handoff.v2` → `.emberdoor/blackboard/<wave>/strategy-analyst.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `audit-agent-fleet` | `/emberdoor-business:audit-agent-fleet [<agents-dir>...] [--roster <file>] [--root <project>] [--names <file>]` | `/emberdoor-business:audit-agent-fleet .claude/agents --roster fleet-roster.json --root .` |
| `check-change-message` | `/emberdoor-business:check-change-message <fact-sheet> [<variants glob>]` | `/emberdoor-business:check-change-message comms/facts.md "comms/audience-*.md"` |
| `compute-metrics` | `/emberdoor-business:compute-metrics [<metric name>] [--root <project>]` | `/emberdoor-business:compute-metrics trial-conversion --root .` |
| `deliberate-decision` | `/emberdoor-business:deliberate-decision "<question>" \| <record.json> --check` | `/emberdoor-business:deliberate-decision "Do we raise the price in spring?"` |
| `design-role-fleet` | `/emberdoor-business:design-role-fleet [--wave <id>] [--functions <file>]` | `/emberdoor-business:design-role-fleet --wave w1 --functions functions.json` |
| `frame-strategy` | `/emberdoor-business:frame-strategy "<question>" \| <case-id> [--check]` | `/emberdoor-business:frame-strategy "Which customers do we build the first paid version for?"` |
| `grade-evidence` | `/emberdoor-business:grade-evidence <claims.json>` | `/emberdoor-business:grade-evidence claims.json` |
| `map-process` | `/emberdoor-business:map-process "<process>" \| <process-id> [--check]` | `/emberdoor-business:map-process "Send the monthly invoices"` |
| `plan-combination` | `/emberdoor-business:plan-combination "<what becomes what>" [--check]` | `/emberdoor-business:plan-combination "tool-b into tool-a"` |
| `review-decisions` | `/emberdoor-business:review-decisions [--root <project>] [--on YYYY-MM-DD]` | `/emberdoor-business:review-decisions --root . --on 2026-12-08` |
| `review-portfolio` | `/emberdoor-business:review-portfolio [--ideas] [--check]` | `/emberdoor-business:review-portfolio --ideas` |
| `run-premortem` | `/emberdoor-business:run-premortem <plan or ADR> [--check]` | `/emberdoor-business:run-premortem docs/adr/0042-raise-the-price.md` |
| `set-decision-rights` | `/emberdoor-business:set-decision-rights [--check]` | `/emberdoor-business:set-decision-rights --check` |
| `set-objectives` | `/emberdoor-business:set-objectives [--period <name>] [--check]` | `/emberdoor-business:set-objectives --period 2027-Q1` |
| `track-benefits` | `/emberdoor-business:track-benefits [--health] [--check]` | `/emberdoor-business:track-benefits --health` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `audit-agent-fleet` | Use when you inherit or review a multi-agent setup, before adding roles, after a protocol change to check how many files still carry the old rule, or on a schedule. Not for permission rules, hooks or MCP configuration (use emberdoor-core audit-agent-surface), application code, or designing new roles (use design-role-fleet). | agent definitions + parked items -> measured drift report |
| `check-change-message` | Use before a reorganisation, a price change, a move, an incident note or a launch is announced to more than one audience. Sends nothing. Not for proving a marketing claim (emberdoor-growth check-claim-sources), or for finding which departments a change touches (emberdoor-core impact). | one fact sheet + texts for each audience -> figures and dates that do not agree |
| `compute-metrics` | Use when a report, review or key result names a number such as churn, conversion, revenue or activation, when two documents disagree on one, or when someone asks what a metric means here. Missing data is reported as not measured, never as zero. Not for statistics on a dataset (emberdoor-data) or for accounting figures that need a person's sign-off. | metric registry + CSV export -> value with window, row count and file hash |
| `deliberate-decision` | Use when a decision touches several departments, when every option hurts, or when one voice has been winning. Costs several agent runs. Never decides. Not for options with weighted scores (frame-strategy), for a technology choice (emberdoor-research evaluate-technology), or for a decision that is cheap to undo. | a question -> .emberdoor/deliberations/<name>.json, checked |
| `design-role-fleet` | Use before adding, splitting or merging roles in a multi-agent setup, when a business function has no owner, or when a proposed role cannot name the artifact it will produce this month. Not for writing role files, hiring people, orchestrating waves or auditing an existing fleet (use audit-agent-fleet). | work inventory -> plan.v1 (roles, perimeters, dormancy) |
| `frame-strategy` | Use when someone asks which market, customer, product or direction to pick, whether to stop something, or wants to see an earlier choice and its reason. Never chooses, and never signs for the person. Not for choosing a technology (emberdoor-research evaluate-technology), a full financial plan (emberdoor-economics business-plan), positioning text (emberdoor-growth), or reviewing decisions already past their date (review-decisions). | a question + the project's evidence -> strategy-cases, strategy-options and strategy-scores, checked |
| `grade-evidence` | Use before a claim about market size, demand, competitors or a pricing assumption is used to decide anything, when an evidence list is being assembled or reviewed, or when a claim's source is unclear. Not for substantiating outbound marketing copy (the emberdoor-growth guard-claims hook), statistical analysis (emberdoor-data) or running interviews. | claims.json -> grade table with UNKNOWN and exclusions |
| `map-process` | Use when a recurring task stalls, takes longer than anyone can explain, depends on one person's memory, or before automating it. Not for writing the runbook itself (emberdoor-core runbook), measuring a delivery board (emberdoor-pmo flow-analyst), or designing agent roles (design-role-fleet). | a recurring task as people describe it -> processes and process-steps, checked |
| `plan-combination` | Use before a merger of projects, a maintainer hand-over or a split. Never transfers a name, a repository or an access by itself, and never values the deal. Not for the records of a company transaction (emberdoor-deals), for extracting a service from code (emberdoor-dev decompose-service), or for finding the partner (emberdoor-growth find-collaborators). | a decision to combine or separate -> combination-items register and a plan in waves |
| `review-decisions` | Use on a weekly schedule, when review-due reports overdue items, or before a decision is cited as settled. Writes nothing without a measurement. Not for authoring architecture decisions (emberdoor-dev write-adr), legal conclusions (emberdoor-legal) or financial verification (emberdoor-economics). | docs/adr + parked items -> measured outcomes and dispositions |
| `review-portfolio` | Use when somebody has more projects than hours, when a project continues out of habit, or when an idea is being built and nobody tested it. Never decides, and never ranks people. Not for choosing between options of one question (frame-strategy), for a delivery backlog (emberdoor-pmo groom-backlog), or for the design of an experiment (emberdoor-data run-experiment). | projects + hours + ideas -> portfolio and idea-funnel registers, checked |
| `run-premortem` | Use before committing to a plan, a launch, a price or a budget, or when a plan rests on something nobody checked. Never says that a plan will work. Not for a security threat model (emberdoor-dev threat-model), for the regular review of known risks (emberdoor-pmo risk-review), or for an incident that happened (emberdoor-quality postmortem). | a plan -> assumptions register and risk.v1 files, checked |
| `set-decision-rights` | Use when two people think a decision is theirs, when nobody does, when everything waits for one person, or before agents get more freedom. Never gives a right to anybody by itself. Not for permissions in software (emberdoor-dev identity-engineer), for open source governance (emberdoor-oss governance-architect), or for designing agent roles (design-role-fleet). | types of decision -> decision-rights register, compared with docs/adr |
| `set-objectives` | Use when a team sets or reviews goals or OKRs, when a goal has no number, or when nobody can say which goal a piece of work serves. Never chooses a goal, and never types a grade. Not for choosing a direction (frame-strategy), for defining a metric (compute-metrics), for a delivery plan (emberdoor-pmo roadmap), or for rating people. | goals in words -> objectives and key-results registers, checked, with computed grades |
| `track-benefits` | Use when a programme is approved, when a milestone is called done, or when somebody asks whether a finished project was worth it. Keeps delivered and worked as two facts. Never reports a benefit nobody measured as met. Not for writing a status report (emberdoor-pmo status-report), for goals with no initiative (set-objectives), or for the money model (emberdoor-economics business-plan). | plan.v1 + key-results -> benefits and programme-checks registers, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `audit-agent-fleet` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`; Strumenti vietati: `Write`, `Edit` |  | no |
| `check-change-message` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `compute-metrics` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `deliberate-decision` | `opus` | `high` | tu o Claude | tutti gli strumenti |  | no |
| `design-role-fleet` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `mcp:blackboard_write`; Strumenti vietati: `Write`, `Edit` |  | no |
| `frame-strategy` | `opus` | `high` | tu o Claude | tutti gli strumenti |  | no |
| `grade-evidence` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`; Strumenti vietati: `Write`, `Edit` |  | no |
| `map-process` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `plan-combination` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `review-decisions` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `mcp:memory_write` |  | no |
| `review-portfolio` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `run-premortem` | `opus` | `high` | tu o Claude | tutti gli strumenti |  | no |
| `set-decision-rights` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `set-objectives` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `track-benefits` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
| Evento | Matcher | Script | Timeout | In caso di errore | Cosa fa |
|---|---|---|---|---|---|
| `PostToolUse` | `Bash\|PowerShell\|Monitor\|Write\|Edit\|WebFetch` | `action-ledger.mjs` | 10 s |  | Aggiunge una riga di registro per ogni azione outward o irreversibile; registra soltanto, non blocca e non stampa. |
| `PostToolUse` | `mcp__.*` | `action-ledger.mjs` | 10 s |  | Aggiunge una riga di registro per ogni azione outward o irreversibile; registra soltanto, non blocca e non stampa. |
| `PostToolUseFailure` | `Bash\|PowerShell\|Monitor\|Write\|Edit\|WebFetch` | `action-ledger.mjs` | 10 s |  | Aggiunge una riga di registro per ogni azione outward o irreversibile; registra soltanto, non blocca e non stampa. |
| `PostToolUseFailure` | `mcp__.*` | `action-ledger.mjs` | 10 s |  | Aggiunge una riga di registro per ogni azione outward o irreversibile; registra soltanto, non blocca e non stampa. |
| `PreSkillShellCommand` | `Bash\|PowerShell` | `action-ledger.mjs` | 10 s |  | Aggiunge una riga di registro per ogni azione outward o irreversibile; registra soltanto, non blocca e non stampa. |
<!-- gen:hooks:end -->

## Il registro delle azioni

`hooks/action-ledger.mjs` viene eseguito dopo le chiamate a `Bash`, `Write`, `Edit` e `WebFetch`, e dopo i
loro fallimenti. Aggiunge una riga a `.emberdoor/audit/actions.jsonl` per ogni chiamata verso
l'esterno o irreversibile. Le chiamate di routine non vengono registrate, perché un registro che
registra tutto è un log che nessuno legge.

Viene eseguito anche su `PreSkillShellCommand`: un comando verso l'esterno o irreversibile che una
skill esegue mentre viene caricata ottiene una riga con `source: "skill-injection"` e
`outcome: "pending"`.

Da M17 viene eseguito anche dopo le chiamate ai connettori MCP (`mcp__.*`, con un gruppo matcher proprio).
Una chiamata tramite connettore è classificata solo dal nome dello strumento, con una copia identica
byte per byte di `data/outward-tools.json` di `emberdoor-core` e con `connectors.toolClasses` del
progetto, esattamente come la classifica il gate `connector-gate.mjs`. La sua riga ha `action`
uguale al nome dello strumento, `target` uguale al server, poi `source: "connector"` e `approvedBy`
(l'approvatore di un'attestazione attiva in `.emberdoor/approvals.json`, oppure `null`). Nulla di
input o output della chiamata viene scritto. Una chiamata negata dal gate, o rifiutata, non viene
eseguita e non ha righe.

L'hook non ha un canale di output. Non scrive nulla su stdout né su stderr, esce con 0 qualunque sia
l'input e non può bloccare una chiamata. Su un input che non riconosce non scrive nulla, perché un
hook che va in crash su un payload è peggio di nessun hook.

### Classi

| Classe | Che cosa comprende | Registrata |
|---|---|---|
| `routine` | letture, scritture locali nel progetto, test, build | No |
| `outward` | qualunque cosa sia osservabile da una terza parte: un `git push` non forzato, mutazioni tramite `gh` di issue, pull request, release e API, la pubblicazione di un pacchetto, `docker push`, una richiesta HTTP che non sia una GET, una copia verso un host o un bucket remoto | Sì |
| `irreversible` | riscritture della cronologia (`git rebase`, `git reset --hard`, `git commit --amend`, un push forzato), deploy e apply dell'infrastruttura (`terraform apply`, `kubectl apply` e `delete`, ogni esecuzione di `ansible-playbook`), comandi distruttivi su un database o sul filesystem, azioni su account e fatturazione | Sì |

La tabella integrata è un minimo, non un censimento. È volutamente prudente, e perderà uno
strumento che non conosce. Il progetto la estende nella configurazione.

### Configurazione

L'hook legge `.emberdoor/config.json`, lo stesso file che legge il kernel. Usa tre chiavi:

- `business.actionLedger`: `false` spegne il registro. Qualunque altro valore lo lascia acceso.
- `business.actionClasses`: un elenco di pattern per ciascuna classe, `routine`, `outward` o
  `irreversible`. Ogni voce è un'espressione regolare senza distinzione fra maiuscole e minuscole,
  oppure un oggetto con `tool` e `pattern`. Viene confrontata con un singolo comando semplice (per
  Bash), con un percorso di file (per Write ed Edit) o con un URL (per WebFetch). Una voce
  configurata viene consultata prima della tabella integrata, e per un comando Bash che corrisponde
  la sua classe sostituisce quella integrata, così un progetto può declassare un valore
  predefinito. Se più classi corrispondono, vince la più grave. Un pattern che non compila viene
  ignorato, non è fatale.
- `business.authorisation`: un riferimento, per esempio il numero di un ADR, copiato così com'è in
  `authorisedBy`. Un oggetto con una chiave per classe assegna a ciascuna classe il proprio
  riferimento. Non viene mai dedotto, ed è `null` quando manca.

```json
{
  "business": {
    "actionLedger": true,
    "actionClasses": {
      "routine": ["^git push origin docs-preview$"],
      "outward": [{ "tool": "Bash", "pattern": "\\bmycli\\s+announce\\b" }],
      "irreversible": ["\\bmycli\\s+wipe\\b"]
    },
    "authorisation": "ADR-0012"
  }
}
```

**`emberdoor.mjs doctor` controlla il tipo di queste chiavi.** Il plugin le dichiara in `data/config-keys.json`, e
`emberdoor.mjs doctor` le controlla insieme alle impostazioni del kernel finché `emberdoor-business` è abilitato: un tipo
sbagliato stampa `config.json: "business.actionLedger" must be true or false, got ... — declared by
emberdoor-business`, una chiave scritta male stampa `unknown setting "business.<key>" — emberdoor-business declares no
such key`. Con il plugin disabilitato nessuno legge `business`, e doctor la segnala come impostazione sconosciuta.

### Quando è silenzioso

L'hook non fa nulla finché il progetto non lo attiva. Resta silenzioso, e non crea nulla, in tre
casi:

1. `.emberdoor/` non esiste, cioè `emberdoor.mjs init` non è stato eseguito.
2. `.emberdoor/config.json` imposta `enforcement` a `"off"`.
3. `business.actionLedger` è `false`.

`enforcement: "warn"` non lo spegne da solo. Lo spengono soltanto `enforcement: "off"` o il flag del
registro. Non esiste un canale di override, perché un override è la via d'uscita di un gate, e
questo non è un gate.

### L'avviso degli atti riservati, quando è spento

`hooks/notice-switch.mjs` parte all'inizio di una sessione. Se `boundaryNotice` in `.emberdoor/engagement-rules.json` non è
quello che il registro dice per ultimo, aggiunge una riga con `class: "setting"` e `action: "boundaryNotice: off"` oppure
`on`. In quella riga `ts` è quando il cambiamento è stato visto, e `agent` è `null`, perché non si sa chi ha modificato il
file. Un cambiamento annullato prima della sessione successiva non si vede. Il registro non viene mai tagliato né diviso. Se
l'hook non riesce a cercarvi o a scrivervi (un collegamento al suo posto, permessi mancanti, o nessuna riga di questo tipo
negli ultimi 64 MB), te lo dice all'inizio della sessione.

### Formato della riga

Ogni riga ha queste chiavi, in quest'ordine: `ts`, `agent`, `agentId`, `sessionId`, `class`, `tool`,
`action`, `target`, `permissionMode`, `outcome`, `authorisedBy`. `action` e `target` sono limitati a
300 caratteri. Le credenziali vengono mascherate, come spiegato [sotto](#credenziali-nel-registro).

- `agent` e `agentId` sono `agent_type` e `agent_id` del payload, oppure `"main"` e `null`. Non
  vengono mai dedotti da nient'altro.
- `outcome` è `ok` solo su un evento `PostToolUse` la cui risposta è un oggetto senza alcun segno di
  errore. È `failed` quando scatta l'evento di fallimento o la risposta porta un segno di errore, e
  `pending` in ogni altro caso, compresi una risposta mancante e un comando che
  Claude Code ha spostato in background, quindi non ancora finito.
- L'hook non scrive mai `supersedes`. Una correzione è una riga nuova, scritta da chi la fa.

## Script e codici di uscita

Entrambi gli script sono programmi Node (versione 22 o successiva) che usano solo la libreria
standard e non importano nulla da altri plugin. Ciascuno esce con uno di tre codici, e il terzo è
la ragione per cui gli script esistono.

| Uscita | `fleet-lint` | `review-due` |
|---|---|---|
| 0 | pulito: tutto ciò che è stato dichiarato è stato misurato e non è stato trovato nulla | nulla è scaduto |
| 1 | almeno una violazione | qualcosa è scaduto, oppure, con `--fail-undated`, qualcosa è senza data |
| 2 | impossibile da misurare: una directory è mancante o illeggibile, un file non si può leggere, una directory non contiene agenti, il roster non si può leggere, oppure gli argomenti non sono utilizzabili | impossibile da misurare: `--root` manca, nessuna delle sei posizioni esiste, un file non si può leggere, oppure gli argomenti non sono utilizzabili |

Il codice 2 risponde a una domanda: il controllo ha misurato qualcosa? Un controllo non deve mai
risultare verde perché il suo input si è spostato. Un refuso nel percorso, una cartella rinominata o
un glob vuoto risulterebbero altrimenti come un'esecuzione pulita. Quando valgono sia 1 sia 2, il
risultato è 2, e i rilievi vengono comunque stampati. Anche un'eccezione non gestita viene riportata
con 2.

### fleet-lint

Uso: `node scripts/fleet-lint.mjs [<dir>...] [--json] [--roster <file>] [--strict-descriptions]`. Senza directory legge
`.claude/agents`. Controlla queste classi, ciascuna indicata con il proprio id nell'output:

1. `name-frontmatter`: `name:` manca, non è in kebab-case, oppure differisce dal nome del file.
2. `name-duplicate`: lo stesso nome è dichiarato in due file scansionati.
3. `description`: manca o è più corta di 40 caratteri. Un id separato, `description-when`, segnala
   una description senza clausola "quando usare"; è un avviso, salvo `--strict-descriptions`.
4. `dormancy-mismatch`: la sezione `## Status: dormant` nel corpo e il prefisso `DORMANT until:`
   nella description devono essere presenti entrambi, oppure assenti entrambi.
5. `trigger-unverifiable`: un trigger di dormienza deve contenere una clausola `verify:` che nomini
   un comando o un file.
6. `roster-drift`: con `--roster`, ogni voce del roster deve esistere su disco, e ogni agente deve
   essere elencato.
7. `forbidden-key`: `permissionMode`, `mcpServers` o `hooks` nel frontmatter, che il caricatore del
   plugin scarta.

Un file senza blocco frontmatter, o con un blocco che non viene mai chiuso, viene segnalato come
`frontmatter`. Con `--json` lo script stampa un oggetto unico, che include gli agenti trovati: è
l'input che dovrebbe leggere un generatore di roster.

### review-due

Uso: `node scripts/review-due.mjs [--root <dir>] [--on YYYY-MM-DD] [--json] [--fail-undated]
[--pending-days <n>] [--check-locks]`. Legge sei posti:

- `.emberdoor/blackboard`: artefatti il cui `status` di primo livello è `blocked`, `partial`,
  `awaiting-reply` o `in-progress`, con una data in `reviewBy`, `reviewOn`, `review_on`, `reviewDate`,
  `dueOn`, `due` o `expires`, al primo livello o in `meta`. Senza data, i primi tre stati risultano
  senza data e `in-progress` viene saltato.
- `docs/adr`: una riga `reviewOn:` o `expires:` nelle prime 60 righe. Gli ADR il cui stato è
  `superseded`, `rejected`, `deprecated`, `closed` o `withdrawn` vengono saltati.
- `.emberdoor/memory/facts`: lo stesso, saltando i fatti che un altro fatto sostituisce.
- `.emberdoor/audit/actions.jsonl`: righe con `outcome` uguale a `pending` che nessuna riga successiva
  sostituisce. Una riga non porta alcuna promessa, quindi risulta scaduta quando è più vecchia di
  `--pending-days` giorni, che per impostazione predefinita sono uno. Quel valore predefinito è
  un'ipotesi, non una misura. Il `reviewOn` di una riga, se c'è, prevale.

- `.emberdoor/registers`: le righe di `objectives`, `assumptions`, `processes` e `strategy-cases` che aspettano ancora il loro giorno.
- `.emberdoor/deliberations`: una decisione con un giorno per guardare il risultato e ancora nessun esito.

Un elemento è scaduto quando la sua data è strettamente precedente a `--on`: una revisione prevista
oggi non è ancora in ritardo. Gli elementi parcheggiati senza una data utilizzabile vengono
elencati come senza data. Non sono scaduti, e cambiano il codice di uscita solo con
`--fail-undated`, perché far fallire ogni progetto con un vecchio artefatto bloccato significherebbe
far disattivare lo script.

## Registri: una scelta e un processo

`frame-strategy` e `map-process` tengono il loro lavoro in registri: file semplici in `.emberdoor/registers/`, che un comando
controlla. Puoi anche compilarli a mano o da un foglio di calcolo: `emberdoor.mjs register example <id> --csv`
stampa l'intestazione.

| Skill | Registri | A che cosa risponde |
|---|---|---|
| `frame-strategy` | `strategy-cases`, `strategy-options`, `strategy-scores` | Che cosa potremmo fare, a che cosa ci fa rinunciare ogni opzione, chi decide e quando guardiamo il risultato? |
| `map-process` | `processes`, `process-steps` | Chi fa che cosa, che cosa lascia ogni passaggio e dove si perde tempo? |

```bash
emberdoor.mjs register check strategy-options
```

Con due opzioni più "continuare come oggi", e quattro richieste, stampa questo ed esce con `1`:

```text
.emberdoor/registers/strategy-options.json:4  first-market-same  case  too-few-options: case "first-market": 3 found, at least 4 expected. With fewer options than you asked for, this is a plan looking for a signature, not a choice.
```

L'uscita `0` dice che le righe rispettano ogni regola. L'uscita `2` dice che non è stato possibile
misurare, e non vale come superato. È anche la risposta finché non hai scelto uno di questi due numeri in
`.emberdoor/config.json`, perché nessuno dei due ha un valore predefinito:

| Chiave | La domanda a cui risponde |
|---|---|
| `business.strategyMinOptions` | Quante opzioni, contando "continuare come oggi", deve avere un caso prima di scegliere? |
| `business.processRunbookAbove` | Oltre quante volte al mese un processo deve avere un runbook? |

Che cosa pretendono i controlli:

- Chi decide è una persona. Un agente, un modello o "the owner" vengono rifiutati.
- "Continuare come oggi" è sempre una delle opzioni, una volta sola.
- I punteggi arrivano dopo i criteri, i pesi sommano a 100 e ogni punteggio rimanda a qualcosa.
- Un caso deciso ha un motivo, un risultato atteso e un giorno in cui guardarlo.
- Un processo che gira più spesso del tuo numero ha un runbook. Un passaggio in cui il lavoro aspetta dice
  perché, e un tempo dichiarato misurato ha una registrazione.

Che cosa non vedono: un'opzione migliore che nessuno ha scritto, due opzioni che dicono la stessa cosa con
altre parole, o se un tempo stimato è giusto. `node scripts/process-lint.mjs` somma i minuti di ogni processo e
tiene separati quelli misurati da quelli stimati. Emberdoor prepara la scelta. La prende una persona, e niente di
questo è consulenza finanziaria, legale o fiscale.

## Incarichi: dalla richiesta alla chiusura

Cinque skill e due agenti guidano gli incarichi di `emberdoor-core`
([che cos'è un incarico](/it/plugins/core/#incarichi)). Le registrazioni, le regole e i rifiuti stanno nel core, e
funzionano anche senza questo plugin.

| Passo | Skill | Agente che chiama |
|---|---|---|
| Merita una registrazione, e che cosa contiene | `open-engagement` | `engagement-lead` propone l'ambito |
| Chi ci lavorerebbe | `staff-engagement` | nessuno |
| Le revisioni sono fatte | `review-engagement` | i revisori di ogni reparto, poi `engagement-quality-reviewer` per tutto il lavoro |
| Che cosa impedisce la chiusura | `close-engagement` | `memory-curator` e `runbook-author` |
| A che punto è tutto | `engagement-status` | nessuno |

Claude può avviare `open-engagement` da solo, perché le skill degli altri reparti la propongono. Le altre quattro partono solo
quando le scrivi, per esempio `/emberdoor-business:engagement-status`: così non costano token nelle sessioni che non le usano.

Nessuno di loro accetta, chiude, rifiuta o rinuncia a una revisione: il comando lo nega nella shell di un agente. I due
agenti sono stati controllati come file, e non sono stati misurati su lavori reali.

Le skill di contabilità, fisco, revisione, operazioni e rischi, e il registro legale della società, chiedono prima di tutto se un
incarico accettato nomina il loro reparto e dice chi lo ha chiesto, per quale soggetto, dove, per quale periodo e chi leggerà il
lavoro. Se manca, si fermano ed elencano che cosa manca. Un solo incarico può coprire un anno dello stesso lavoro.

## Obiettivi, decisioni difficili e annunci

| Skill | A che cosa risponde | Il suo controllo |
|---|---|---|
| `set-objectives` | Quale numero dice che un obiettivo è raggiunto, da quanto a quanto, entro quando, e chi può misurarlo? | `okr-lint.mjs` |
| `deliberate-decision` | Che cosa vede ogni reparto, chi non è d'accordo e perché, e che cosa ha scelto la persona? | `deliberation-lint.mjs` |
| `run-premortem` | Che cosa deve essere vero perché il piano funzioni, e che cosa mostrerebbe che non lo è? | `assumption-lint.mjs` |
| `check-change-message` | Personale, clienti e partner sentono le stesse cifre e le stesse date? | `comms-check.mjs` |

Ogni controllo esce con `0` se non ha trovato nulla, `1` se indica qualcosa, `2` se non ha potuto misurare.

- Un risultato chiave come "Valutare la soddisfazione dei clienti" è un'attività, anche con "nel Q1" o un anno accanto: `okr-lint.mjs` chiede che cosa sarà cambiato. I voti
  sono calcolati dai tre numeri e mai scritti a mano. Quanti obiettivi ammetti lo dice `business.okrRange`, senza valore predefinito.
- `deliberation-lint.mjs` confronta i pareri. Ti mostra dieci parole di fila presenti in due pareri e assenti dalla scheda iniziale e dalle
  prove. Indica anche un dissenso perso nella sintesi e una decisione che nessuna persona ha preso. Ogni parere è l'esecuzione di un
  agente, quindi una deliberazione ne costa diverse.
- Un'ipotesi ancora aperta che poggia su prove di grado D o E ha bisogno di un file `risk.v1`.
- `comms-check.mjs` legge "1 March 2027", "1 marzo 2027" e "01/03/2027" come lo stesso giorno, e "12.000 €" e "EUR 12,000" come lo
  stesso importo. Non vede una cifra scritta in lettere e non invia nulla.

Una decisione può anche restare chiusa per un periodo. Scrivi `lockedUntil: 2027-03-01` nella sua scheda: `review-due.mjs
--check-locks` esce con `1` quando un'altra decisione la sostituisce prima di quel giorno senza `releaseReason:` e senza
`triggerFired:`.

Che cosa non vedono: se un obiettivo merita di essere raggiunto, se un parere è buono, o un'ipotesi che nessuno ha scritto. Non
danno mai un voto a una persona.

## Progetti, benefici e chi decide

| Skill | Registri | A che cosa risponde |
|---|---|---|
| `frame-strategy` | `issue-tree`, `scenarios`, `market-entries` | Quali domande più piccole decidono questa, che cosa può cambiare intorno a noi, e che cosa sappiamo di un nuovo mercato? |
| `review-portfolio` | `portfolio`, `idea-funnel` | Quali progetti prendono le ore, e che cosa fermerebbe ogni idea? |
| `track-benefits` | `benefits`, `programme-checks` | Il lavoro finito ha portato ciò per cui è stato pagato, e l'ultimo rapporto è d'accordo con i comandi? |
| `set-decision-rights` | `decision-rights` | Chi prende quale decisione, chi lo sostituisce, e che cosa può decidere da solo un agente? |
| `plan-combination` | `combination-items` | Quando due progetti diventano uno, o uno diventa due, che cosa deve essere vero il primo giorno? |

```bash
node scripts/benefits-lint.mjs
node scripts/programme-health.mjs --plan plans/support.json
node scripts/decision-rights-lint.mjs
```

- Un beneficio punta a un risultato chiave, così i suoi numeri sono scritti una volta sola. Il suo stato è calcolato. Un valore misurato
  prima del suo giorno non conta, e un beneficio che nessuno ha misurato dopo il suo giorno esce con `1`: non è raggiunto.
- `programme-health.mjs` confronta il registro `programme-checks` con i gate del `plan.v1`. Un gate fallito esce con `1` qualunque cosa
  dica il rapporto, e così un comando che nessuno ha eseguito o una fase senza comandi. Lo script non esegue niente.
  Stampa il giudizio della verifica: `block` quando ha trovato qualcosa, anche se altro non si è potuto misurare.
  `programme-record.mjs` scrive le righe, e accetta solo un comando del piano.
- `decision-rights-lint.mjs` legge le decisioni registrate che hanno la riga `decisionType:`. Indica una decisione accettata dietro cui
  non c'è una persona.
- Un nuovo mercato non può avere `go` finché le domande sulle regole locali sono aperte.

Tre numeri li scegli tu e non hanno un valore predefinito: `business.scenariosMax`, `business.portfolioHours` e
`business.healthMaxExportAgeDays`. Finché non li scegli, il controllo che ne ha bisogno risponde `2`.

## Che cosa questo reparto non fa mai

Non sceglie mai al posto della persona che decide, non firma mai per lei, non trasferisce mai un repository, un nome
o un accesso, e non dà mai consigli di investimento, legali o fiscali. Ogni
caso e ogni decisione nomina una persona, e i controlli rifiutano lì il nome di un agente.

## Il file delle affermazioni

`/emberdoor-business:grade-evidence <claims.json>` legge un oggetto JSON con un array `claims` non vuoto. Ogni affermazione ha
`id`, `claim` e un array `evidence`; ogni elemento di prova ha `kind`, `ref`, `date` e `excerpt`.

```json
{
  "claims": [
    {
      "id": "C-01",
      "claim": "Median checkout abandonment is 38%",
      "evidence": [
        { "kind": "observed", "ref": "sqlite3 analytics.db \"select ...\"", "date": "2026-10-20", "excerpt": "0.38 (n=4310)" }
      ]
    }
  ]
}
```

`kind` è uno tra `observed`, `account`, `intent`, `opinion`, `supposition` o `synthetic`; ogni altro valore è
`unclassified` e un elemento senza `date` è `undated`. Nessuno dei due viene valutato. Gli elementi `synthetic` sono esclusi.
La skill è di sola lettura (`disallowed-tools: Write Edit`) e restituisce la tabella dei voti nella conversazione.
Il suo controllo dell'input esce con `0` se ogni elemento è classificato e datato, `1` se alcuni non lo sono, e `2` se il
file non è leggibile o non ha `claims`.

## Non è un livello di memoria

`.emberdoor/audit/actions.jsonl` è una traccia di audit. Non è un quinto livello di memoria e non
pretende di esserlo. `AUTHORING.md` §3 ne elenca quattro e vieta di inventarne un quinto: T0
scratch, T1 fatti, T2 runbook e T3 decisioni. Il registro non appartiene a nessuno di questi,
perché non viene recuperato nel contesto. Nessun agente lo rilegge nel proprio prompt, e nessun
altro file di questo repository lo cita. Il suo unico lettore è `review-due.mjs`, che tratta le
righe in sospeso come lavoro da sollecitare. Va letto come registro di ciò che è accaduto, e come
input per una persona o per una verifica. Non va letto come una memoria su cui un agente possa
contare.

### Credenziali nel registro

L'hook maschera il valore nelle forme usuali: una variabile o un'opzione con il nome di una credenziale
(`DB_PASSWORD=…`, `--token …`), `curl -u`, `mysql -p`, `gh secret set --body`, intestazioni, cookie e
indirizzi web. Quando un comando può contenere una credenziale in una forma che non sa mascherare, come una
pipe verso `docker login`, la riga conserva i nomi dei programmi e dice che gli argomenti non sono stati
registrati.

Un valore senza nulla accanto che dica che cos'è, come `login <valore>`, una variabile con un nome neutro
(`export A=<valore>`) o un'intestazione con un nome scelto da te, viene ancora registrato.

**Le righe scritte dalle versioni precedenti a questa possono contenere una credenziale.** Non vengono
riscritte. Per controllare:

1. Nel tuo terminale, non tramite Claude, perché l'output mostra i valori, esegui
   `grep -nEi '(token|secret|passw|api.?key|-u |-p|--body)' .emberdoor/audit/actions.jsonl`.
2. Se una riga contiene una credenziale vera, revocala e creane una nuova. Fallo per prima cosa: togliere
   il testo non rende sicuro il vecchio valore.
3. `git log --oneline -- .emberdoor/audit/actions.jsonl` dice se il file è mai stato versionato. Se il commit
   ha lasciato il tuo computer, considera il valore pubblico.
4. Per non versionare più il registro, aggiungi `.emberdoor/audit/` a `.gitignore` ed esegui
   `git rm --cached -r .emberdoor/audit`. Decidi tu se modificare le vecchie righe: il registro è una
   traccia, quindi scrivi che cosa hai tolto e quando.

## Limiti

- L'hook legge il testo del comando, non il suo effetto. `./deploy.sh` è di routine finché non lo
  aggiungi a `business.actionClasses`. L'assenza di una riga non è prova che nulla di verso
  l'esterno sia avvenuto.
- Vede le chiamate fatte tramite `Bash`, `Write`, `Edit` e `WebFetch`, e gli strumenti MCP (`mcp__.*`), questi ultimi
  classificati solo dal nome dello strumento. Un connettore che la tabella di classificazione non conosce è trattato come
  outward; una chiamata a un connettore `local` o `read` non viene registrata.
- `emberdoor.mjs init` aggiunge `.emberdoor/scratch/`, `.emberdoor/metrics/` e `.emberdoor/blackboard/` a
  `.gitignore`, ma non `.emberdoor/audit/`. Il registro quindi viene versionato, a meno che tu non lo
  escluda. Tieni i segreti fuori dalle righe di comando, e decidi del
  registro prima della prima azione verso l'esterno.
- Il valore predefinito di un giorno per le righe in sospeso, gli orizzonti di 90 e 30 giorni usati
  da `decision-steward` e la soglia del 15% di testo dormiente usata da `fleet-architect` sono
  valori di lavoro. Le fonti li dichiarano ipotesi o soglie di lavoro, non misure.
- Le evidenze hanno una data. L'audit non ha potuto vedere tracce successive a circa il 2026-09-25,
  quindi "almeno 25 su 121" è un limite inferiore sul periodo che copre e non dice nulla sul periodo dopo.
- `evidence-grader` valuta l'evidenza, non l'affermazione. Un voto A significa che l'osservazione
  può essere ripetuta da chiunque con il riferimento fornito. Non significa che l'inferenza tratta
  da essa sia corretta.
