# Foundry: valutazione del progetto, Parte A, la struttura (oggi e domani)

> **Nota di aggiornamento (2026-11-30).** Questo testo traduce ed espande in italiano le sezioni
> «Structure today» e «Structure in the future» del rapporto dell'architetto di soluzione
> (`.foundry/blackboard/project-assessment/solution-architect.md`), le cui misure sono state
> prese su `f195983` (release 0.2.1). Dopo quella misura il progetto è andato avanti:
>
> - **v0.2.2 (M01, rilasciata il 2026-11-30)** ha corretto il floor di Node nel README: ora
>   dice **22** (prima diceva «20+», versione ormai a fine vita). Il difetto descritto in §2.8 è
>   quindi chiuso.
> - **v0.2.3 (M02)** aggiunge `docs/adr/0001`–`0004`, un *counts gate* in `validate-assets`,
>   `last_reviewed` su ogni pagina del sito, voci in CODEOWNERS e **rimuove
>   `defaultMode: bypassPermissions`** dal `.claude/settings.json` committato. Le righe di §2.8
>   su `docs/adr/`, su CODEOWNERS e su `settings.json` descrivono lo stato *prima* di M02.
> - **La revisione 2b di `ROADMAP.md`** aggiunge alla Fase 1 tre milestone: **M68** (registro e
>   instradamento dei modelli, 0.2.19), **M69** (contabilità misurata dei token e budget,
>   0.2.20), **M70** (catalogo dei connettori: Search Console, GA4, Play Console, App Store
>   Connect, 0.2.21). Le milestone numerate salgono quindi da 67 a **70**; vedi §3.1 e §3.3.
>
> Dove una cifra del rapporto originale è stata superata da questi fatti, il testo lo segnala
> con «Aggiornamento». Tutti gli altri numeri, percorsi e comandi restano quelli misurati
> sul commit `f195983`. Gli identificatori tecnici (nomi di file, hook, contratti, comandi,
> chiavi JSON) restano in inglese; le etichette dei diagrammi restano in inglese e sono
> spiegate in italiano sotto ogni diagramma.

## 2. Com'è strutturato oggi

### 2.1 Inventario

Il validatore stampa questo riepilogo: `node scripts/validate-assets.mjs` →
`13 plugins · 81 agents · 84 skills · 13 hooks · 3 workflows · 12 schemas · 3 output styles · All assets conform to AUTHORING.md.`

Il numero «13 hooks» conta le **registrazioni**, non i file:

- `foundry-core/hooks/hooks.json` ha 10 voci di handler su 9 eventi, sostenute da 9 script;
- `foundry-business` ha 2 voci sostenute da 1 script;
- `foundry-growth` ha 1 voce sostenuta da 1 script.

In totale gli script di hook sono quindi 11 (9 + 1 + 1), mentre le registrazioni sono 13
(10 + 2 + 1).

I conteggi per plugin sono stati presi dal filesystem. I «caratteri di descrizione» sono
`name` + `description` del frontmatter, misurati con uno script temporaneo che analizza ogni
`agents/*.md` e ogni `skills/*/SKILL.md`. I token sono stimati a circa 4 caratteri per token,
come fa `estimateTokens` nel kernel. Questi caratteri sono ciò che il runtime carica
**sempre** in contesto, anche quando l'asset non viene usato: è il costo fisso della
presenza di un plugin.

| Plugin | Agenti | Skill | Script di hook | Script/bin | File di test (righe) | Caratteri descrizione agenti+skill (≈ token) | Righe di prompt (agenti / skill) | Tipo |
|---|---|---|---|---|---|---|---|---|
| foundry-core | 4 | 8 | 9 | `bin/foundry.mjs`, `scripts/fanout.mjs` | 8 (4.641) | 4.000 (≈1,0k) | 380 / 749 | **meccanismo** |
| foundry-business | 3 | 4 | 1 (`action-ledger.mjs`, 628 r) | `fleet-lint.mjs` 482 r, `review-due.mjs` 335 r | 3 (1.656) | 4.149 (≈1,0k) | 824 / 753 | **meccanismo** |
| foundry-growth | 6 | 6 | 1 (`guard-claims.mjs`, 470 r) | — | 1 (812) | 10.151 (≈2,5k) | 2.775 / 2.304 | misto |
| foundry-dev | 19 | 17 | 0 | 0 (`references/stack-versions.json` è un dato) | 0 | 16.526 (≈4,1k) | 5.398 / 4.336 | solo prompt |
| foundry-pmo | 10 | 12 | 0 | 0 | 0 | 10.873 (≈2,7k) | 2.370 / 2.431 | solo prompt |
| foundry-quality | 6 | 5 | 0 | 0 | 0 | 5.813 (≈1,5k) | 1.790 / 1.248 | solo prompt |
| foundry-ops | 6 | 5 | 0 | 0 | 0 | 3.725 (≈0,9k) | 1.777 / 1.155 | solo prompt |
| foundry-legal | 5 | 4 | 0 | 0 (5 pack JSON + `PACK-FORMAT.md`) | 0 (i pack sono validati in modo strutturale da `validate-assets.mjs:517+`) | 5.859 (≈1,5k) | 1.200 / 712 | prompt + dati |
| foundry-research | 5 | 5 | 0 | 0 | 0 | 4.878 (≈1,2k) | 1.305 / 1.145 | solo prompt |
| foundry-economics | 5 | 5 | 0 | 0 | 0 | 4.709 (≈1,2k) | 1.424 / 1.111 | solo prompt |
| foundry-oss | 4 | 5 | 0 | 0 (12 `templates/`) | 0 | 4.074 (≈1,0k) | 1.197 / 1.037 | prompt + template |
| foundry-ai | 4 | 4 | 0 | 0 | 0 | 4.614 (≈1,2k) | 1.007 / 880 | solo prompt |
| foundry-data | 4 | 4 | 0 | 0 | 0 | 5.530 (≈1,4k) | 950 / 792 | solo prompt |
| **Totale** | **81** | **84** | **11** | | **12 file, 7.109 righe** | **84.901 (≈21,2k)** | 22.397 / 18.653 | |

Come leggere la tabella: il progetto è fatto per due terzi di soli prompt. Solo tre plugin
(core, business, growth) contengono codice eseguibile con test; i dieci verticali restanti non
hanno né script né test. I 12 file di test, per 7.109 righe, appartengono quindi a tre plugin
soltanto. Il costo fisso di contesto, ≈21,2k token se tutti i plugin fossero abilitati, è
dominato da `foundry-dev` (≈4,1k) e da `foundry-pmo` (≈2,7k); `foundry-growth` pesa ≈2,5k per
soli 12 asset, la densità di descrizione più alta di tutto il repository.

Eseguibili a livello di repository:

- `scripts/install.mjs`: 348 righe, copertura 100% di righe e 75,34% di rami;
- `scripts/validate-assets.mjs`: 613 righe, **non caricato da alcun test**;
- `scripts/fanout.mjs`: uno shim di 9 righe (il codice vero sta in
  `plugins/foundry-core/scripts/fanout.mjs`, 132 righe).

Lo stato «non testato» di `validate-assets.mjs` è stato confermato con
`grep -ln "validate-assets\|audit-sweep\|compliance-sweep\|feature-delivery.js" plugins/*/test/*.test.mjs`,
che termina con exit 1 e nessuna corrispondenza. Il punto pesa perché è proprio questo script
a far rispettare `AUTHORING.md` all'intero repository: il controllore non è controllato.
*(Aggiornamento: M02 (0.2.3) aggiunge a questo script un counts gate, cioè un controllo che i
numeri dichiarati nei documenti coincidano con il tally stampato.)*

### 2.2 Ogni plugin, uno per uno

Tutti e dodici i verticali dichiarano `dependencies: [{name: foundry-core, version: ^0.2.0}]`
e sono `defaultEnabled: false`. Ogni manifest è alla versione `0.2.1`, in lockstep
(`ROADMAP.md` §2.4): un solo numero di versione per tutto il repository, un solo rilascio per
volta.

**foundry-core (il kernel).**

- **Scopo:** memoria governata, economia dei token, contratti di I/O, orchestrazione, hook di
  guardia e server MCP. Ogni altro plugin lo richiede.
- **Agenti (4):** context-broker, foundry-orchestrator, memory-curator, runbook-author.
- **Skill (8):** audit-agent-surface, contracts, foundry-init, handoff, memory, orchestrate,
  runbook, token-budget.
- **Meccanismi:** descritti in §2.3.
- **Test:** `cli`, `contracts`, `foundry`, `hooks-contract`, `hooks`, `mcp`, `memory` e
  `skill-shell-command`, tutti `.test.mjs`.

**foundry-business.**

- **Scopo:** governo di un'impresa gestita come flotta di agenti.
- **Agenti (3):** decision-steward, evidence-grader, fleet-architect.
- **Skill (4):** audit-agent-fleet, design-role-fleet, grade-evidence, review-decisions.
- **Meccanismi:**
  - l'hook `action-ledger.mjs`, registrato su `PostToolUse` e `PostToolUseFailure` con matcher
    `Bash|Write|Edit|WebFetch` (`foundry-business/hooks/hooks.json`). Registra le azioni e non
    blocca nulla. Scrive `.foundry/audit/actions.jsonl` (`fact-0013`);
  - `fleet-lint.mjs` e `review-due.mjs`, ciascuno con tre codici di uscita 0/1/2.
- **Nota di accoppiamento:** per scelta di progetto **non importa il kernel**
  (`action-ledger.mjs:22`). Reimplementa un proprio tokenizzatore di shell
  (`action-ledger.mjs:177-211`) accanto a quello di `guard-bash.mjs:18-26`: due tokenizzatori
  che devono restare equivalenti senza che nulla li confronti.
- **Copertura:**
  - action-ledger: 97,29% righe / 71,97% rami;
  - fleet-lint: 98,76% / 92,36%;
  - review-due: 98,21% / 92,24%.
- **Nota di sessione:** **non è abilitato** nel `.claude/settings.json` committato, che elenca
  12 plugin su 13.

**foundry-growth.**

- **Scopo:** posizionamento, lancio, audience, raccolta fondi, personal brand e collaboratori.
- **Agenti (6):** audience-builder, collaborator-scout, fundraising-strategist,
  launch-strategist, personal-brand-strategist, positioning-strategist.
- **Skill (6):** audit-personal-brand, build-audience, find-collaborators, plan-launch,
  position-project, prepare-fundraise.
- **Meccanismo:** `guard-claims.mjs`, un hook `PreToolUse` su `Write|Edit` che controlla le
  affermazioni esagerate (over-claiming), con copertura 96,81% righe / 84,31% rami. La sua
  suite conta 163 test (`ROADMAP.md` §5.0).
- **Superficie:** ha la superficie di descrizione per agente più grande di ogni plugin
  (10,2k caratteri per 12 asset).

**foundry-dev.**

- **Scopo:** ingegneria applicativa senior. È di gran lunga il plugin più grande: 19 agenti e
  17 skill, ≈4,1k token sempre caricati e 9,7k righe di prompt (5.398 + 4.336).
- **Agenti (19):** accessibility, angular, appsec-reviewer, database-architect,
  domain-modeler, fastapi, frontend-performance, identity, integration-architect, migration,
  persistence, protocol, python, security-architect, service-versioning, solution-architect,
  spring, supply-chain-guardian, ux-architect.
- **Skill (17):** angular-component, api-deprecation, audit-accessibility, decompose-service,
  design-api-contract, design-tokens, evolve-schema, harden-headers, optimise-query,
  python-service, secret-hygiene, security-review, spring-endpoint, threat-model, ux-review,
  write-adr, write-migration.
- **Meccanismo:** nessuno. Il suo unico file di dati è `references/stack-versions.json`.
- **Rischio di roadmap:** R13 registra che il plugin potrebbe coprire più proprietari
  (ambiti di responsabilità distinti sotto un solo manifest).

**foundry-pmo.**

- **Agenti (10):** backlog, delivery-reporter, flow-analyst, github-operator,
  requirements-analyst, risk-manager, roadmap-planner, scrum-facilitator, slack-operator,
  tracker-operator.
- **Skill (12):** forecast-delivery, github-setup, groom-backlog, jira-setup, risk-review,
  roadmap, run-retrospective, run-sprint, slack-workflow, status-report, sync-tracker,
  write-requirements.
- **Meccanismo:** nessuno.
- **Accoppiamento al kernel:** è il maggior consumatore degli strumenti MCP del kernel, con 35
  riferimenti a `mcp__plugin_foundry-core_foundry__*`.
- **Ritardo sui contratti:** cita `handoff.v1` 23 volte e `handoff.v2` 0 volte.

**foundry-quality.**

- **Agenti (6):** contract-tester, e2e, observability, performance, sre-planner,
  test-strategist.
- **Skill (5):** define-slo, perf-budget, postmortem, quarantine-flaky, test-plan.
- **Meccanismo:** nessuno. I suoi dati sono in `references/tdd-fallback.md`.

**foundry-ops.**

- **Agenti (6):** cloud-architect, container, iac, kubernetes, pipeline, release.
- **Skill (5):** containerise, deploy-strategy, provision-environment, release,
  scaffold-pipeline.
- **Meccanismo:** nessuno, e 0 riferimenti MCP: è l'unico verticale che non tocca affatto gli
  strumenti del kernel.

**foundry-legal.**

- **Scopo:** un motore di conformità con *jurisdiction pack* (pacchetti per giurisdizione).
- **Pack:** `global-baseline`, `eu`, `it`, `north-america` e `uk-apac-latam`, in JSON, più
  `PACK-FORMAT.md` (`pack.v1`: un formato documentato, non uno schema).
- **Agenti (5):** accessibility-compliance, ai-governance, compliance-engine, licence,
  privacy.
- **Skill (4):** accessibility-statement, compliance-scan, licence-audit, privacy-review.
- **Restrizione sugli strumenti:** ogni agente ha «All tools except Write, Edit,
  NotebookEdit», cioè sono tutti in sola lettura rispetto ai file.
- **Meccanismo:** nessuno oltre alla validazione strutturale dei pack in `validate-assets`.

**foundry-research.**

- **Agenti (5):** docs-architect, domain-researcher, evidence-verifier, tech-scout,
  technical-writer.
- **Skill (5):** api-reference, docs-site, evaluate-technology, research-domain, write-readme.
- **Meccanismo:** nessuno. Ha 30 riferimenti MCP.

**foundry-economics.**

- **Agenti (5):** ai-cost-controller, business-case, cost-engineer, finops, funding.
- **Skill (5):** ai-spend-report, budget-tracking, business-plan, estimate-project, tco-model.
- **Meccanismo:** nessuno.
- **Dati di prezzo:** `ai-cost-controller` legge i prezzi da un file fornito dall'utente,
  `.foundry/economics/pricing.json` (`ai-cost-controller.md:18-26`). Il plugin distribuisce
  `skills/ai-spend-report/references/pricing.template.json` e `pricing.md`: sono dati che
  fornisce l'utente, non valori distribuiti dal plugin. È una buona pratica, perché un prezzo
  scritto nel prompt invecchierebbe in silenzio.

**foundry-oss.**

- **Agenti (4):** community-manager, governance-architect, issue-triager,
  release-communicator.
- **Skill (5):** bootstrap-oss, rfc, security-advisory, triage-inbox, version-bump.
- **Template (12):** CODE_OF_CONDUCT, CODEOWNERS, CONTRIBUTING, FUNDING.yml, **GOVERNANCE.md**,
  labels.json, **MAINTAINERS.md**, template di PR, README, SECURITY, **SUPPORT.md**,
  ISSUE_TEMPLATE. I quattro in grassetto, come mostra §2.8, mancano nel repository di Foundry
  stesso.
- **Meccanismo:** nessuno.

**foundry-ai.**

- **Agenti (4):** agent-architect, llm-evaluator, prompt-engineer, rag-engineer.
- **Skill (4):** build-eval-suite, build-rag-pipeline, design-agent-tools, harden-prompt.
- **Meccanismo:** nessuno.
- **Non applicato a Foundry stesso:** non esiste una suite di valutazione (eval) per gli agenti
  di Foundry. Il progetto vende il metodo e non lo usa su di sé.

**foundry-data.**

- **Agenti (4):** data-analyst, ml-engineer, mlops-engineer, model-evaluator.
- **Skill (4):** evaluate-model, explore-dataset, productionise-notebook, train-model.
- **Meccanismo:** nessuno.

### 2.3 Il kernel (`plugins/foundry-core`)

| Area | File | Dimensione | Cosa fa |
|---|---|---|---|
| `lib/foundry.mjs` | 1 | 943 righe; 93,96% righe / 86,16% rami | Qui vive tutto ciò che è condiviso: `projectRoot`, `paths` ed `ensureDirs`; lettura e validazione della configurazione (`readConfig`/`config`/`configIssues`/`configState`); `mergePermissions`; `estimateTokens` a circa 4 caratteri per token; parsing e serializzazione del frontmatter; i fatti (`listFacts`, `activeFacts`, `nextFactId`, `factFingerprint` per la deduplica, `writeFact`, `searchFacts`); `buildIndex` con budget di token; `listRunbooks`; le metriche (`recordMetric`); un **validatore JSON-Schema fatto in casa** limitato a 16 parole chiave (`lib/foundry.mjs:629-633`); l'I/O degli hook (`readHookInput`, `emit` tramite `writeSync` perché una pipe non possa troncare una decisione, `decide`, `addContext`, `noOpinion`); la guardia opt-in `foundryInitialised`; e gli override (`overrideStatus`, `activeOverride`). È un singolo file sopra il tetto di 800 righe stabilito dallo stile di codifica del maintainer stesso. |
| `mcp/server.mjs` | 1 | 593 righe; 93,42% / 71,97% | Un server MCP su stdio, `SERVER = {name:'foundry', version:'0.1.0'}` a `server.mjs:25`. Quella versione è **obsoleta rispetto al lockstep 0.2.1**. Strumenti: `memory_search`, `memory_write`, `memory_index`, `runbook_list`, `runbook_get`, `contract_validate`, `blackboard_write`, `blackboard_read`, `token_report`. Risorse: `foundry://memory/index`, `foundry://contracts`. È collegato tramite `.mcp.json` con `FOUNDRY_PROJECT_DIR=${CLAUDE_PROJECT_DIR}`. |
| `bin/foundry.mjs` | 1 | 620 righe; 100% / 89,06% | Sottocomandi CLI: `init`, `doctor`, `memory`, `tokens`, `runbooks`, `validate`, `profile` e `help` (`bin/foundry.mjs:40-49`). La risoluzione della radice del progetto è documentata a `:22-35`. |
| `hooks/` | 9 script + `hooks.json` | 602 righe | Vedi la tabella sotto. |
| `schemas/` | 12 | — | Vedi §2.4. |
| `playbooks/` | `audit.yaml`, `feature-delivery.yaml` | — | Definizioni di *wave* (ondate) per l'orchestratore. |
| `workflows/` | `audit-sweep.js` 284, `compliance-sweep.js` 241, `feature-delivery.js` 238 | 763 righe | Script per lo strumento Workflow. **Nessun test li esercita, e sono assenti dalla tabella di copertura.** |
| `scripts/fanout.mjs` | 1 | 132 righe; 100% / 92,5% | Un fan-out parallelo di `claude -p` con validazione degli argomenti. |
| `output-styles/` | 3 | — | foundry-analyst, foundry-pmo, foundry-senior-engineer. |
| `data/` | **non esiste** | — | `data/outward-tools.json` della roadmap (M17) e file simili sono lavoro futuro. |

Due osservazioni di struttura. Primo: `lib/foundry.mjs` è il punto unico di condivisione, e
hook, server MCP e CLI convergono tutti su di esso; è comodo (un solo posto da testare, 93,96%
di righe) ma concentra il rischio. Secondo: la versione `0.1.0` cablata nel server MCP è un
numero che il lockstep non aggiorna, quindi un client che interroga il server legge una versione
diversa da quella del manifest.

**Hook.** Ogni registrazione usa la forma exec, `command: node` più `args`, secondo
`hooks.json`.

| Evento · matcher | Script | Blocca? | Meccanismo |
|---|---|---|---|
| SessionStart `startup\|resume\|clear\|compact\|fork` | `session-start.mjs` (45 r, 50% rami) | no | Inietta l'indice di memoria, l'elenco dei runbook e lo stato di git, tagliati a `indexTokenBudget`. Esce in silenzio se `.foundry/` non esiste. |
| UserPromptSubmit | `prompt-context.mjs` (38 r, 100%) | no | Assegna un punteggio per parole chiave ai fatti (≤5, minScore 3) e confronta i trigger dei runbook. Legge `prompt` e registra il bug corretto `user_prompt` (`:9-11`). |
| PreToolUse `Bash` e PreSkillShellCommand `Bash` | `guard-bash.mjs` (192 r, 91% rami) | deny/ask | Applica 8 regole: rm ricorsivo-forzato, `git push --force`, `reset --hard` verso un remoto, `git clean -f`, drop/truncate di DB, `chmod 777`, curl con pipe in una shell, riscrittura della storia (`:107-142`). Fa l'unescape, divide sui separatori e tokenizza attraverso virgolette e sostituzioni. Sull'evento di iniezione da skill, `ask` equivarrebbe a deny, quindi emette deny (`:7-13`). |
| PreToolUse `Write\|Edit\|NotebookEdit` | `guard-write.mjs` (85 r, 75% rami) | deny (segreti) / ask (percorsi protetti) | Una scansione per pattern di credenziali che esclude la directory degli hook e `*.example\|sample\|template`, e filtra per valore gli esempi di documentazione dei fornitori. I glob di `protectedPaths` passano a `ask` a meno che un override sia attivo. |
| PostToolUse `Write\|Edit` | `validate-contract.mjs` (57 r, 80% rami) | feedback | Valida ogni `.foundry/blackboard/**.json` rispetto allo schema che dichiara, e restituisce gli errori come contesto. |
| SubagentStop | `subagent-firewall.mjs` (44 r, 100%) | block | Blocca il ritorno di un subagente oltre 3 × `handoffSummaryTokenBudget` (default 300, quindi il limite duro è 900 token) e instrada l'output sulla blackboard. È diventato opt-in dopo un bug documentato (`:16-20`). |
| Stop | `stop-verify.mjs` (87 r, 100%) | block | Quando l'ultimo messaggio del turno contiene una dichiarazione di completamento (regex) e nelle ultime 400 righe di transcript nessun comando di verifica è riuscito, blocca il turno. |
| PreCompact | `precompact-persist.mjs` (37 r, 50% rami) | no | Istruzioni in stdout semplice al riassuntore perché conservi decisioni, vincoli e rischi. La scelta del canale è documentata a `:6-14`. |
| SessionEnd | `session-end.mjs` (17 r) | no | Scrive una riga di metrica. |

Come leggere la tabella: sei hook sono consultivi (iniettano contesto o scrivono metriche) e
quattro possono fermare qualcosa (`guard-bash`, `guard-write`, `subagent-firewall`,
`stop-verify`). Solo `stop-verify` e `subagent-firewall` agiscono sul *comportamento
dell'agente*; gli altri due agiscono sulle *azioni sul sistema*.

**Configurazione.** `.foundry/config.json` contiene:

- `indexTokenBudget 3000` e `handoffSummaryTokenBudget 300`;
- `enforcement gate`;
- `protectedPaths`: workflow, lockfile, LICENSE, NOTICE;
- `secretScan` e `verifyOnStop`;
- `memoryRetrieval {maxFacts 8, minScore 1}`.

`.foundry/overrides.json` contiene un array vuoto, e ogni override deve portare un motivo e una
scadenza: una deroga a una guardia non può essere né anonima né eterna.

### 2.4 I contratti (`plugins/foundry-core/schemas/`, 12)

Tutti i 12 contratti impostano `additionalProperties:false`, dichiarano un `$id` uguale al nome
del file e impostano `properties.schema.const` al proprio id. Il job `contracts` della CI lo fa
rispettare (`validate.yml:80-100`).

| Contratto | Campi obbligatori | Scopo |
|---|---|---|
| `adr.v1` | schema, producedBy, number, title, status, date, context, options, decision | una decisione con le sue opzioni e conseguenze |
| `compliance-check.v1` | …controlId, jurisdiction, instrument, requirement, status, rationale, assessedOn, disclaimer | un controllo rispetto a un pack |
| `estimate.v1` | …scope, items, assumptions | una stima a tre punti |
| `fact.v1` | …id, type, scope, title, body, confidence, source, created | un fatto atomico di memoria |
| `finding.v1` | …id, severity, title, summary, failureScenario, confidence | un difetto, una lacuna o un rischio |
| `handoff.v1` | …wave, status, artifacts, summary | un passaggio di consegne da ondata a ondata, **ancora valido** |
| `handoff.v2` | …**to**, wave, status, artifacts, summary (+cc, unit, inReplyTo, reviewBy, requestedAction, expectedOutput, assumptions) | un passaggio di consegne da agente ad agente, costruito su 128 handoff reali |
| `plan.v1` | …goal, waves | un piano a ondate con gate |
| `requirement.v1` | …id, kind, title, acceptanceCriteria, priority | un requisito tracciabile |
| `review.v1` | …target, dimension, verdict, findings, summary | l'esito di una revisione |
| `risk.v1` | …id, title, category, probability, impactEur, mitigation, owner, status | un rischio quantificato |
| `tracker-item.v1` | …provider, sourceId, title, type, state, nativeState | un elemento di lavoro neutrale rispetto al tracker |

I puntini «…» indicano i campi comuni a ogni contratto (tra cui `schema` e `producedBy`,
elencati per esteso solo in `adr.v1`).

**Regole che governano i contratti:**

- il versionamento è per aggiunta: mai modificare, aggiungere `vN+1` (`AUTHORING.md` §0 e §4,
  `fact-0003`);
- gli schemi sono onorati **solo** dentro la directory del kernel (`fact-0015`), quindi un
  verticale non può possedere un contratto;
- il validatore rifiuta gli schemi che usano parole chiave fuori dal suo sottoinsieme
  (`lib/foundry.mjs:694-697`): è un meccanismo deliberato di onestà, perché un validatore che
  ignorasse in silenzio una parola chiave darebbe un falso «valido»;
- `contracts.test.mjs` contiene istanze conformi e non conformi per tutti e 12.

**Decisioni v2 in sospeso.** `ROADMAP.md` M63 registra 8 verdetti aperti: 5 candidati v2
(`adr`, `estimate`, `requirement`, `risk`, `tracker-item`) e 3 aggiunte non rompenti
(`finding`, `review`, `plan`).

**Ritardo di adozione** (conteggi con `grep -rhoE` per plugin). `handoff.v2` è citato da core
(37) e business (6). I verticali citano ancora solo `handoff.v1`: pmo 23, growth 13, legal 8,
ops 6, oss 5, research 4, dev 2, quality 1. La 0.2.1 ha portato playbook e orchestratore a v2
(`ROADMAP.md` §5.0). I prompt dei verticali non sono stati migrati, ed è **voluto**:
`CHANGELOG.md:120-121` dice «`handoff.v1` is unchanged and remains valid; nothing has to move.
The other plugins still emit it». Il punto strutturale resta: ora coesistono due dialetti di
handoff, e nessun piano ritira v1 (domanda aperta Q7).

### 2.5 Memoria, runbook e blackboard

**Memoria (fatti T1).**

- **Archiviazione:** 19 file di fatti in `.foundry/memory/facts/fact-00NN.md`, con frontmatter
  YAML nella forma `fact.v1`. `INDEX.md` elenca 17 fatti attivi (`grep -c '^- \*\*fact'`) in
  2.325 byte, circa 573 token. I 2 fatti non attivi sono fatti sostituiti o ritirati
  (`supersedes`).
- **Accesso:** le scritture passano solo da `memory_write`, che assegna gli id, calcola
  l'impronta per la deduplica e mantiene `supersedes`. Le letture vanno prima dall'indice
  (SessionStart), poi da `memory_search`.
- **Risparmio misurato:** `foundry tokens` riporta il caricamento eager a ≈16,2k token contro
  ≈573 con l'indice per primo: un risparmio del 96%. È una vittoria reale e misurata.

**Runbook.**

- `.foundry/runbooks/publish-release.md` è di 334 righe; `author-new-plugin.md` di 179 righe.
- Sono presentati da SessionStart e per corrispondenza di trigger in `prompt-context.mjs`.

**Blackboard.**

- `.foundry/blackboard/<wave>/<agent>.json` è in gitignore (`.gitignore:3-4`).
- È validata in scrittura da `validate-contract.mjs` e dallo strumento MCP `contract_validate`.
- Ondate presenti ora: `m01-item-08`, `mission-coherence`, `office-scouting`,
  `project-assessment`.

**Metriche e audit.**

- `.foundry/metrics/` (in gitignore) riceve gli eventi di gate e di contratto tramite
  `recordMetric`.
- `.foundry/audit/actions.jsonl` è scritto dal ledger di business.

### 2.6 I workflow di CI (`.github/workflows/`)

| Workflow · job | Trigger | Gira su | Cosa fa da gate |
|---|---|---|---|
| `validate.yml` · assets | push su main, PR, dispatch | ubuntu-latest, Node 22 (`:22,27`) | `validate-assets.mjs`; `node --test` con soglie di copertura righe 96 / rami 82 / funzioni 94 (`:31-43`); `node --check` su ogni `.mjs`/`.js` |
| · manifests | uguale | ubuntu, Node 22 | `npm install -g @anthropic-ai/claude-code@2.1.332`, poi `claude plugin validate . --strict` e lo stesso per ogni plugin |
| · contracts | uguale | ubuntu | `$id`, `schema.const` e `additionalProperties:false` per ogni schema |
| · site | uguale | ubuntu | `npm ci && npm run build` in `site/` |
| · secrets | uguale | ubuntu | `git grep` contro un insieme di pattern di credenziali, con esempi di fornitori filtrati per valore e nessun file escluso (`:117-135`) |
| `docs.yml` · build/deploy | push su main in `site/**`, dispatch | ubuntu, Node 22 | Build per Pages. `pages:write` e `id-token:write` sono limitati al solo job di deploy, con il ragionamento documentato a `:38-43`. |

**Proprietà della catena di fornitura di questi workflow:**

- **Positive:**
  - ogni `uses:` è fissato a uno SHA di 40 caratteri con un commento di versione;
  - il livello superiore imposta `permissions: contents: read`;
  - il permesso predefinito dei workflow del repository è `read`, e le Actions non possono
    approvare PR: entrambi derivano da `gh api …/actions/permissions/workflow`;
  - non c'è `pull_request_target` e non c'è alcun artefatto binario committato
    (`git ls-files | grep -E '\.(png|exe|jar|zip|…)$'` restituisce 0).
- **Lacune:**
  - la matrice di sistemi operativi è solo Linux;
  - non ci sono SAST (CodeQL o simili), né un workflow Scorecard, né un workflow di rilascio,
    né un passo di lint;
  - l'installazione globale della CLI di Claude Code fissa il pacchetto di primo livello ma non
    il suo albero transitivo.
- **Esecuzioni recenti:** Validate è riuscito su `f195983`, `861dac0` e `a429bca`, ed è fallito
  su `3b4ef5c` (`gh run list`).

`dependabot.yml` copre npm in `/site` con cadenza settimanale (gruppo astro) e github-actions
con cadenza settimanale. Gli **aggiornamenti di sicurezza di Dependabot sono disabilitati**
(API del repository). Quattro PR di Dependabot, #14–#17, sono aperte e non unite.

### 2.7 Il sito di documentazione (`site/`)

- **Stack:** Astro `7.2.10` e Starlight `0.41.10`, fissati esatti; `sharp ^0.35.4` ha l'accento
  circonflesso (intervallo) con un lockfile.
- **Contenuto:** `site/src/content/docs/{en,it}/` contiene start (3), concepts (6), plugins
  (13), project (4) e reference (6). Gli alberi EN e IT sono esattamente speculari, con 33
  pagine tracciate ciascuno, contando l'indice radice.
- **Build e pubblicazione:** `site/dist` è in gitignore e costruito in CI. Viene pubblicato su
  GitHub Pages e include la ricerca Pagefind.
- **Eccezione alla regola del kernel:** è l'unica superficie `npm`, come consente `CLAUDE.md`.
- *Aggiornamento:* M02 (0.2.3) aggiunge `last_reviewed` a ogni pagina del sito, così che la
  freschezza di ciascuna pagina sia dichiarata e controllabile.

### 2.8 Governance e file OSS

| File | Presente | Evidenza / nota |
|---|---|---|
| LICENSE (Apache-2.0) + NOTICE | sì | API `license: Apache-2.0` |
| README.md + README.it.md | sì | 181 righe; Node «20+» a `README.md:159`, obsoleto (Node 20 è a fine vita secondo `ROADMAP.md` §4.4). *Aggiornamento: corretto in 0.2.2 (M01), ora 22.* |
| CONTRIBUTING.md | sì | 72 righe; commit convenzionali; né DCO né CLA |
| SECURITY.md | sì | 51 righe; obiettivi di 3 giorni lavorativi per la presa in carico, 7 per la valutazione, 30 per la correzione di high/critical. Instrada verso GHSA, che è **disabilitato** (`gh api …/private-vulnerability-reporting` → `{"enabled":false}`). |
| CODE_OF_CONDUCT.md | sì, personalizzato | 47 righe; un solo responsabile dell'applicazione, il maintainer, raggiungibile tramite un sito web o un messaggio privato (`:34-35`) |
| CHANGELOG.md | sì | stile Keep-a-Changelog, da 0.1.0 a 0.2.1; nessuna sezione di compatibilità (issue #13) |
| CODEOWNERS | sì | ogni percorso → `@fedcal`. **Solo consultivo**, perché non c'è protezione dei branch. *Aggiornamento: M02 (0.2.3) aggiunge voci a CODEOWNERS.* |
| Template di issue | sì | asset, bug, jurisdiction; `config.yml` disabilita le issue vuote e rimanda a `security/advisories/new` |
| Template di PR | sì | controlli più un elenco di conformità ad AUTHORING |
| GOVERNANCE.md / MAINTAINERS.md / SUPPORT.md / FUNDING.yml | **no** | `foundry-oss/templates/` distribuisce tutti e quattro, quindi il repository non usa i propri template |
| docs/adr/ | **no** | `ROADMAP.md:980,2098,3200` citano l'ADR `0004`, che non esiste ancora; `docs/` contiene solo `superpowers/specs/2026-08-27-foundry-design.md`. *Aggiornamento: M02 (0.2.3) aggiunge `docs/adr/0001`–`0004`.* |

**`.claude/settings.json` committato.** Imposta `"defaultMode": "bypassPermissions"` e
consente `Bash(npm:*)`, `Bash(npx:*)`, `Bash(git:*)`, `Write(**)` e `Edit(**)`. Chiunque apra un
clone in Claude Code riceve questa configurazione a livello di progetto. Come il runtime
tratti un `bypassPermissions` a livello di progetto è **could-not-measure** (non misurabile in
questa sede). Il problema di igiene resta comunque: la modalità più permissiva è committata
come predefinita per i contributori. *Aggiornamento: M02 (0.2.3) rimuove
`defaultMode: bypassPermissions` dal file committato.*

**Stato di GitHub** (`gh api`):

- pubblico, 0 stelle, 0 fork, Discussions spento;
- le issue #8–#13 sono tutte scritte dal maintainer;
- PR: solo Dependabot;
- le release v0.1.0, v0.2.0 e v0.2.1 hanno ciascuna **0 asset** (verificato per tag con
  `gh release view`);
- tutti e 3 i tag sono annotati ma **non firmati**: `git cat-file -p <tag>` non mostra alcun
  blocco di firma;
- tutti i 41 commit sono non firmati: `git log --format=%G? | sort | uniq -c` → `41 N`.

### 2.9 Diagramma a livelli (oggi)

```
                       Claude Code runtime (hooks, MCP, Skill/Agent tools)
 ┌─────────────────────────────────────────────────────────────────────────────────┐
 │  VERTICALS  (prompt assets; depend on foundry-core ^0.2.0; defaultEnabled:false) │
 │                                                                                 │
 │  dev(19a/17s) pmo(10/12) quality(6/5) ops(6/5) legal(5/4 +packs) research(5/5)  │
 │  economics(5/5) oss(4/5 +templates) ai(4/4) data(4/4)        ← prompt-only      │
 │  business(3/4 +ledger hook +2 checks)  growth(6/6 +claims hook) ← mechanism     │
 └───────┬─────────────────────┬──────────────────────┬────────────────────────────┘
         │ MCP tool names      │ contract ids          │ .foundry/ on-disk layout
         │ (prompt text)       │ (prompt text)         │ (business/growth hooks read
         ▼                     ▼                       ▼  config; no code import)
 ┌─────────────────────────────────────────────────────────────────────────────────┐
 │  foundry-core (KERNEL, Node stdlib only)                                        │
 │   hooks/ (9) ──┐   mcp/server.mjs (9 tools) ──┐   bin/foundry.mjs (8 cmds) ──┐   │
 │                └──────────────► lib/foundry.mjs (943 l, single module) ◄─────┘   │
 │   schemas/ (12 contracts, sole owner)   playbooks/ (2)   workflows/ (3, untested)│
 └───────────────────────────────┬─────────────────────────────────────────────────┘
                                 ▼
          .foundry/  config.json · overrides.json · memory/{INDEX.md,facts/}
                     runbooks/ · blackboard/ (gitignored) · metrics/ · audit/
 Repo tooling: scripts/{install,validate-assets}.mjs · profiles/ (5) · site/ (Astro)
 CI: validate.yml (5 jobs, ubuntu) · docs.yml (Pages)
```

**Spiegazione del diagramma.** Il diagramma ha tre fasce, dall'alto in basso.

1. In alto c'è il *runtime* di Claude Code (hook, MCP, strumenti Skill e Agent), che è il
   contenitore di tutto: Foundry non ha un processo proprio, vive dentro le estensioni che il
   runtime carica.
2. La fascia **VERTICALS** raccoglie i dodici plugin verticali. Dieci sono «prompt-only»
   (`dev` 19 agenti/17 skill, `pmo` 10/12, `quality` 6/5, `ops` 6/5, `legal` 5/4 più i pack,
   `research` 5/5, `economics` 5/5, `oss` 4/5 più i template, `ai` 4/4, `data` 4/4). Due hanno
   un meccanismo: `business` (3/4, con l'hook ledger e due controlli) e `growth` (6/6, con
   l'hook dei claim). Tutti dipendono da `foundry-core ^0.2.0` e sono `defaultEnabled:false`.
3. Le tre frecce sotto i verticali sono i **tre canali di accoppiamento**: i nomi degli
   strumenti MCP (testo nei prompt), gli id dei contratti (testo nei prompt) e il layout su
   disco di `.foundry/` (gli hook di business e growth leggono la configurazione, senza
   importare codice dal kernel).
4. La fascia **foundry-core** (solo stdlib di Node) mostra che hook (9), server MCP (9
   strumenti) e CLI (8 comandi) convergono tutti su `lib/foundry.mjs`, un unico modulo di 943
   righe. Accanto stanno `schemas/` (12 contratti, unico proprietario), `playbooks/` (2) e
   `workflows/` (3, non testati).
5. In fondo c'è lo stato su disco `.foundry/` (configurazione, override, memoria con indice e
   fatti, runbook, blackboard in gitignore, metriche, audit), poi gli strumenti del
   repository (`scripts/install.mjs`, `scripts/validate-assets.mjs`, 5 `profiles/`, il sito
   Astro) e la CI (`validate.yml` con 5 job su ubuntu, `docs.yml` per Pages).

**Conclusione strutturale.** Le dipendenze puntano in un solo verso: i verticali dipendono dal
kernel, mai il contrario. Il kernel non conosce alcun verticale, ed è un bene. L'accoppiamento
che esiste è **testuale**: nomi di strumenti MCP e id di contratti scritti a mano dentro i
prompt, che nessun test controlla. Se un nome di strumento cambiasse nel kernel, nessun
controllo automatico segnalerebbe i prompt rimasti indietro.

---
