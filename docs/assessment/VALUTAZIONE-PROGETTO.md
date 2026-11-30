# Foundry: valutazione completa del progetto

**Data:** 2026-11-30

**Ambito.** Questo documento riunisce in un unico testo italiano le tre parti della valutazione di Foundry: la struttura di oggi e di domani (sezioni 2–3), i punti di forza e di debolezza (sezioni 4–5), il confronto con i concorrenti (sezione 6), i rischi e l'igiene open source (sezioni 7–8). La sezione 1 è una sintesi per il decisore; le sezioni 9 e 10 sono il piano d'azione e i limiti dell'analisi. Le sezioni 2–8 sono copiate senza riscrittura dalle tre parti, che restano in `docs/assessment/`.

**Come leggere le date e lo stato.** Le misure delle sezioni 2–8 sono state prese il 2026-11-29 sul commit `f195983` (release 0.2.1). Dove le parti scrivono «in corso» o «ancora aperto», fotografano quella data: lo stato al 2026-11-30 è nella sezione 9.1 e prevale. Le parti citano 67 milestone prima della revisione 2b della roadmap e 70 dopo; i due numeri sono due momenti della roadmap, non un errore (vedi la sezione 10). Gli identificatori tecnici (percorsi, comandi, nomi di check, ID di criterio) restano in inglese.

**Etichette usate nelle sezioni 2–8**

- **could-not-measure** (non misurabile) significa che per quella voce non è stato misurato nulla.
- **paraphrased** significa che la formulazione del criterio è parafrasata.
- **Aggiornamento verificato** indica un fatto confermato dalla sessione del maintainer il 2026-11-29/30, aggiunto qui come evidenza confermata con il suo stato attuale. Queste note correggono o integrano il rapporto originale, che fotografa lo stato al commit `f195983`.

## 1. Sintesi per il decisore

**Che cosa è.** Foundry è un insieme di plugin per Claude Code: 13 plugin, 81 agent, 84 skill, 13 registrazioni di hook, 3 workflow e 12 schemi di contratto, con un kernel senza dipendenze a runtime. Funziona solo su Claude Code. La suite di test ha 998 test superati e 0 falliti (misura del 2026-11-29).

**Dove si colloca.** Nel confronto pesato con dieci alternative Foundry totalizza 335 punti su 500, settimo su undici; in testa stanno spec-kit (400), gli strumenti first-party di Anthropic (390) ed ECC (385). La classifica regge alla decurtazione per mancanza di evidenza e all'inversione dei pesi. Foundry prende il punteggio massimo (5) in qualità garantita da meccanismi e 4 in profondità; il deficit sta in adozione (1), multipiattaforma (2) e onboarding (3). Senza le due dimensioni più lente da correggere (adozione e multipiattaforma) Foundry totalizza 305 su 400, alla pari con spec-kit (300) e Anthropic (310).

**Che cosa funziona.** I commenti del codice dei gate registrano modi di fallimento fail-open reali (§4.1); il kernel ha test misurati (`lib/foundry.mjs`: 93,96% di righe, 86,16% di rami); i contratti sono versionati e validati a ogni scrittura sulla blackboard; la memoria index-first carica circa 573 token contro circa 16,2k eager (§4.6); la CI ha una base di supply chain, con action fissate per SHA (§4.5).

**Che cosa non funziona ancora.**

- **Nessuna prova d'esito.** Il differenziatore («meccanismi al posto dei prompt») non è mai stato misurato su task reali. È l'argomento più forte contro Foundry (§6.6).
- **Bus factor 1.** Un solo maintainer, 0 stelle, 0 fork, nessun contributo esterno, davanti a una roadmap di 70 milestone (§5.6, §7.2).
- **Ampiezza senza profondità.** 10 plugin, 68 agent e 66 skill non hanno alcuna verifica comportamentale (§5.4). La Fase 2 della roadmap sovrappone plugin che Anthropic distribuisce già (§6.6).
- **Costo in token.** Circa 20k token di descrizioni con tutti i plugin abilitati; già 52 skill risultano elencate solo per nome (§5.3).
- **Windows e macOS mai esercitati.** Ogni job di CI è su `ubuntu-latest`; PowerShell non è coperto da gate (§5.5).
- **Integrità delle release.** Tag non firmati, nessun checksum, SBOM o attestazione (§5.9).

**Che cosa è già stato corretto.** Il 2026-11-30 sono state rilasciate la v0.2.2 e la v0.2.3, è stata abilitata la segnalazione privata delle vulnerabilità ed è stato protetto `main`. I tre difetti di gravità alta emersi dall'analisi (default `bypassPermissions` committato, canale di segnalazione rotto, `main` senza protezione) sono chiusi. Resta fuori la revisione obbligatoria, che con un solo maintainer non esiste (§9.1).

**Che cosa decidere.** Le parti indicano tre priorità, in questo ordine: costruire un eval d'esito prima di allargare l'ampiezza; portare in CI Windows e macOS (M04, M05) e misurare l'onboarding (M03); ridurre il rischio persona con un secondo maintainer e una 1.0 ridimensionata. La sezione 9 ordina le azioni; quelle che la roadmap non contiene sono marcate «proposta, da decidere».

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

## 3. Come sarà strutturato

Questa sezione descrive la struttura futura secondo `ROADMAP.md` §3–§5, come letta a
`f195983`, integrata dalla revisione 2b (milestone M68–M70) e dagli esiti di M01 e M02. Dove
una cifra cambia per effetto di M68–M70, il testo lo dice. Dove il rapporto originale non
fornisce il dettaglio (per esempio il contenuto esatto di M68–M70 oltre al loro titolo), il
testo non lo inventa e lo segnala.

### 3.1 Che cosa cambia

**La mappa dei plugin** (§3 della roadmap). La roadmap porta i plugin da 13 a **24**.

- **Plugin esistenti.** Tutti e 13 sono dichiarati `stable` a partire da M11 e mantengono il
  proprio nome (§3.1 della roadmap). Diversi assorbono nuovi domini:
  - dev assorbe React/Next, Node/TS, Go, .NET, la JVM più ampia e le lacune di Python;
  - business assorbe gli OKR e il registro delle SOP (procedure operative standard);
  - economics assorbe il controllo di gestione (controlling);
  - legal assorbe i registri dei contratti e i controlli sul diritto dei consumatori e sul
    Data Act.
- **Plugin nuovi.** Se ne aggiungono undici, tutti `incubating` e `defaultEnabled:false`:
  accounting, marketing, sales, support, people, procurement, security, infra, mobile,
  standards e office. Il conto torna: 13 + 11 = 24.
- **Marcatore di stato.** `metadata.foundry.status`, fatto rispettare da `validate-assets`
  (§2.5 della roadmap). Distingue ciò che è dentro il congelamento (`stable`) da ciò che ne è
  fuori (`incubating`).

**Lavoro sul kernel** (§4 della roadmap). Tutto viene implementato una volta sola, in
`foundry-core` o in `scripts/`:

- il protocollo laterale, `strike.v1`, come M13, M14 e M67;
- `signal.v1` e `change-impact.v1` (M15);
- il registro di installazione `.foundry/install-state.json` con disinstallazione e riparazione
  (M06);
- un manifest di integrità degli hook `hooks/integrity.json` e, nel doctor, il rilevamento della
  coesistenza e la salute dell'MCP (M07);
- un gate di lettura-prima-di-scrittura (M08);
- candidati di correzione (M09);
- la matrice SO × Node, guidata da `scripts/data/node-lts.json` (M04);
- un gate PowerShell e una copertura più ampia dell'action-ledger (M05);
- `engagement.v1` con un gate di autorizzazione *fail-closed* (che nega per difetto) **nel
  kernel** (M34);
- `pack.v2`, un caricatore di pack nel kernel e un esecutore di controlli che produce
  `check-result.v1` (M11, M12);
- `lib/parse/`: CSV, INI, properties, un sottoinsieme di YAML, un tokenizzatore XML/plist,
  pbxproj, la semantica di sshd, CIDR e un calendario d'impresa (M10);
- un asse `--scale solo|sme|enterprise` (M16);
- connettori di livello 0/1/2, con `data/outward-tools.json` e un gate `PreToolUse` su
  `mcp__.*` (M17);
- `scripts/task-coverage.mjs` con un `references/tasks.json` per plugin (§2.2 della roadmap).

**Aggiornamento, revisione 2b: tre milestone in più nella Fase 1.**

- **M68, registro dei modelli e instradamento** (versione 0.2.19): un registro dei modelli e un
  criterio per scegliere quale modello serve quale lavoro.
- **M69, contabilità misurata dei token e budget** (versione 0.2.20): passare dalla stima a
  circa 4 caratteri per token (`estimateTokens`, §2.3) a una contabilità misurata, con budget.
- **M70, catalogo dei connettori** (versione 0.2.21): Search Console, GA4, Play Console, App
  Store Connect.

Di queste tre voci la roadmap fornisce titoli e numeri di versione; il rapporto non ne
descrive i file né i contratti. È **un'inferenza, da verificare nella `ROADMAP.md`
revisione 2b**, che il catalogo di M70 poggi sul modello dei connettori a livelli di M17
(connettori di livello 0/1/2 e gate `mcp__.*`).

**Nuovi contratti** (§4.11 della roadmap): `check-result.v1`, `pack.v2`, `strike.v1`,
`signal.v1`, `change-impact.v1` ed `engagement.v1`, più gli 8 verdetti v2 di M63. Il totale
passa da 12 schemi pubblicati a circa 18–26 superfici dentro il congelamento. Resta valida la
regola di oggi: non si modifica mai uno schema pubblicato, si aggiunge `vN+1`.

**Le fasi** (§5.1 della roadmap). I titoli delle milestone sono stati contati con
`grep -n '^#### ' ROADMAP.md`, con M68–M70 esclusi dal conteggio originale e aggiunti qui:

| Fase | Termina in | Milestone | Numero |
|---|---|---|---|
| 1. Foundation | 0.3.0 | M01–M17 + M67 (+ M68, M69, M70 dalla rev. 2b) | 18 → **21** |
| 2. Business departments | 0.4.0 | M66, M18–M33 | 17 |
| 3. Security and infrastructure | 0.5.0 | M34–M43 | 10 |
| 4. Stacks and mobile | 0.6.0 | M44–M54 | 11 |
| 5. Standards | 0.7.0 | M55–M62 | 8 |
| 6. Stabilisation | 1.0.0 | M63–M65 | 3 |
| Track E | condiziona ogni promozione a stable e la 1.0 | E1–E9 | 9 voci |

Il totale originale era 67 milestone numerate (18 + 17 + 10 + 11 + 8 + 3), 9 voci di evidenza e
6 gate. **Con M68–M70 le milestone numerate sono 70** (21 + 17 + 10 + 11 + 8 + 3). Il
versionamento è una patch per milestone, quindi prima della 1.0 escono circa 70 o più
release patch, ciascuna attraverso il runbook manuale `publish-release`. I numeri di versione
0.2.19–0.2.21 collocano le tre nuove milestone *prima* della 0.3.0, dentro la Fase 1.

**Nuove superfici a runtime:**

- `foundry-office` (M66) è il **primo listener di rete**: un server `node:http` su 127.0.0.1
  che spinge via SSE, alimentato da hook di sola registrazione su ogni chiamata di strumento
  (R14). Finora il kernel non apriva alcuna porta.
- Gli strumenti offensivi arrivano dietro `engagement.v1` (M34–M36).
- Le azioni dei connettori di livello 2 arrivano dietro il gate di M17.

### 3.2 Che cosa cambia, fase per fase

La roadmap raggruppa le milestone per fase; il rapporto originale elenca per ciascuna solo gli
intervalli. Qui si ricostruisce, dalle voci sopra, che cosa ciascuna fase porta. Dove
l'intervallo non basta a stabilire il contenuto, lo si dice.

**Fase 1, Foundation (fino alla 0.3.0; ora 21 milestone).**

- *Che cosa entra:* quasi tutto il lavoro sul kernel elencato in §3.1. Le milestone da M04 a
  M17 coprono la matrice SO × Node (M04), il gate PowerShell (M05), il registro di
  installazione (M06), il manifest di integrità degli hook (M07), il gate di
  lettura-prima-di-scrittura (M08), i candidati di correzione (M09), i parser di `lib/parse/`
  (M10), il caricatore di pack e l'esecutore di controlli (M11, M12), il protocollo `strike`
  (M13, M14, M67), `signal.v1` e `change-impact.v1` (M15), l'asse `--scale` (M16) e i
  connettori a livelli (M17).
- *Già chiuso:* M01 (0.2.2, 2026-11-30) ha corretto il floor di Node nel README; M02 (0.2.3)
  aggiunge `docs/adr/0001`–`0004`, il counts gate, `last_reviewed` sul sito, le voci di
  CODEOWNERS e rimuove `bypassPermissions` dal file committato.
- *Novità della rev. 2b:* M68, M69 e M70, tutte prima della 0.3.0.
- *Che cosa cambia nella struttura:* il kernel diventa il punto unico di ogni gate e di ogni
  contratto, e tutti i 13 plugin esistenti passano a `stable` da M11.

**Fase 2, Business departments (fino alla 0.4.0; 17 milestone).**

- *Che cosa entra:* M66 (`foundry-office`, il primo listener di rete) e le milestone M18–M33,
  che portano i reparti d'impresa dell'elenco dei plugin nuovi (accounting, marketing, sales,
  support, people, procurement), più l'assorbimento di OKR e SOP in business, del controlling
  in economics e dei registri di contratti in legal.
- *Che cosa cambia nella struttura:* arrivano i primi plugin `incubating`, e con M66 il
  repository smette di essere solo prompt e script a riga di comando e diventa anche un
  processo in ascolto.
- *Limite del rapporto:* l'elenco esatto di quali milestone da M18 a M33 creano quale plugin
  non è nel rapporto; l'assegnazione di plugin a fasi qui sopra segue i loro nomi e va
  verificata nella `ROADMAP.md`.

**Fase 3, Security and infrastructure (fino alla 0.5.0; 10 milestone).**

- *Che cosa entra:* M34–M43. M34 introduce `engagement.v1` con il gate di autorizzazione
  fail-closed nel kernel; M34–M36 portano gli strumenti offensivi, che funzionano solo dietro
  quel gate. I plugin `security` e `infra` appartengono a questa fase per nome.
- *Che cosa cambia nella struttura:* per la prima volta il kernel custodisce un'autorizzazione
  che *nega per difetto*: senza un contratto di ingaggio valido, l'azione non parte.

**Fase 4, Stacks and mobile (fino alla 0.6.0; 11 milestone).**

- *Che cosa entra:* M44–M54. Per nome appartengono a questa fase il plugin `mobile` e
  l'espansione degli stack di dev (React/Next, Node/TS, Go, .NET, JVM più ampia, Python).
- *Che cosa cambia nella struttura:* cresce soprattutto `foundry-dev`, già oggi il plugin più
  grande (19 agenti, 17 skill, ≈4,1k token sempre caricati). Il rischio R13 (un plugin su più
  proprietari) diventa qui più acuto.

**Fase 5, Standards (fino alla 0.7.0; 8 milestone).**

- *Che cosa entra:* M55–M62. Il plugin `standards` appartiene a questa fase per nome.
- *Che cosa cambia nella struttura:* si appoggia ai pack (`pack.v1`/`pack.v2`), al caricatore
  del kernel e all'esecutore di controlli che produce `check-result.v1`.

**Fase 6, Stabilisation (fino alla 1.0.0; 3 milestone).**

- *Che cosa entra:* M63–M65. M63 scioglie gli 8 verdetti v2 aperti (5 candidati v2: `adr`,
  `estimate`, `requirement`, `risk`, `tracker-item`; 3 aggiunte non rompenti: `finding`,
  `review`, `plan`).
- *Che cosa cambia nella struttura:* il congelamento. Dalla 1.0.0 i 13 plugin `stable` hanno
  contratti fissi; i plugin `incubating` restano fuori dal congelamento.

**Track E (E1–E9), trasversale.** Condiziona ogni promozione a `stable` e la 1.0. Il numero 9
(voci di evidenza) e il numero 6 (gate) sono quelli del rapporto originale; la revisione 2b non
li modifica.

### 3.3 Diagramma dello stato futuro

```
 ┌───────────────────────────────────────────────────────────────────────────────────────┐
 │ STABLE (13, frozen at 1.0)                │ INCUBATING (11, outside freeze, off by default)│
 │ dev pmo quality ops legal research        │ accounting marketing sales support people     │
 │ economics oss ai data business growth core│ procurement security infra mobile standards   │
 │   each: references/tasks.json + checks    │ office (viewer: 127.0.0.1 HTTP+SSE, mod pane) │
 └──────────┬───────────────────────┬────────┴──────────────┬────────────────────────────────┘
            │ packs/ (pack.v1/v2)   │ scripts/*.mjs checks   │ signal.v1 / change-impact.v1
            ▼                       ▼                        ▼
 ┌───────────────────────────────────────────────────────────────────────────────────────┐
 │ foundry-core KERNEL (grows)                                                           │
 │  gates: guard-bash · guard-pwsh(M05) · guard-write+read-before-write(M08)             │
 │         engagement gate(M34, fail-closed) · connector tier-2 gate mcp__.* (M17)        │
 │         firewall · stop-verify · integrity manifest(M07)                              │
 │  lib/: foundry.mjs · parse/ (9 parsers, M10) · pack loader + check runner (M11/12)    │
 │  data/: outward-tools.json · (node-lts.json in scripts/data)                          │
 │  schemas/: 12 + check-result strike signal change-impact engagement (+pack.v2) (+v2s) │
 │  config: scale profile (M16) · install-state.json (M06)                               │
 └───────────────────────────────────────────────────────────────────────────────────────┘
 CI: OS{ubuntu,windows,macos} × Node{22,24,26} matrix (M04) · task-coverage · status lint
```

**Spiegazione del diagramma.**

1. **Fascia alta, due colonne.** A sinistra i **13 plugin STABLE**, congelati alla 1.0: dev,
   pmo, quality, ops, legal, research, economics, oss, ai, data, business, growth e core.
   Ciascuno porta un `references/tasks.json` e dei controlli. A destra gli **11 plugin
   INCUBATING**, fuori dal congelamento e spenti per difetto: accounting, marketing, sales,
   support, people, procurement, security, infra, mobile, standards e office. Office è
   l'unico con un visualizzatore: HTTP più SSE su 127.0.0.1, con un pannello mod.
2. **Le tre frecce** che scendono verso il kernel sono canali strutturati: i pack (`packs/`,
   in formato `pack.v1`/`pack.v2`), i controlli in `scripts/*.mjs` e i contratti di segnale
   `signal.v1` / `change-impact.v1`. Rispetto a oggi, in cui l'accoppiamento è testo nei
   prompt, compaiono canali dichiarati e verificabili.
3. **Il kernel «cresce».** Le guardie: `guard-bash`, `guard-pwsh` (M05), `guard-write` con
   lettura-prima-di-scrittura (M08), il gate di ingaggio fail-closed (M34), il gate dei
   connettori di livello 2 su `mcp__.*` (M17), più `firewall`, `stop-verify` e il manifest di
   integrità (M07). In `lib/`, oltre a `foundry.mjs`, ci sono 9 parser (M10), il caricatore di
   pack e l'esecutore di controlli (M11/M12). In `data/`, `outward-tools.json`; `node-lts.json`
   sta invece in `scripts/data`. Gli schemi passano da 12 a 12 più `check-result`, `strike`,
   `signal`, `change-impact`, `engagement` (più `pack.v2` e le v2 di M63). La configurazione
   acquista il profilo di scala (M16) e `install-state.json` (M06).
4. **Riga in basso, la CI.** Una matrice SO{ubuntu,windows,macos} × Node{22,24,26} (M04), più
   `task-coverage` (che verifica i `tasks.json`) e un lint di stato (che verifica
   `metadata.foundry.status`).

### 3.4 Diagramma dello stato futuro, con la revisione 2b

Il diagramma originale non contiene M68–M70. La variante seguente le aggiunge. Il *dove*
esatto, dentro il kernel o dentro `scripts/`, **non è confermato dal rapporto**: è un'ipotesi
di lavoro da verificare nella `ROADMAP.md` rev. 2b.

```
 ┌───────────────────────────────────────────────────────────────────────────────────────┐
 │ foundry-core KERNEL (grows) -- Phase 1 additions from ROADMAP rev. 2b                  │
 │  M68 (0.2.19)  model registry + routing                  [placement to be confirmed]  │
 │  M69 (0.2.20)  measured token accounting + budgets       [replaces ~4 chars/token]    │
 │  M70 (0.2.21)  connector catalogue:                      [builds on M17 tiers?]       │
 │                Search Console · GA4 · Play Console · App Store Connect                │
 └───────────────────────────────────────────────────────────────────────────────────────┘
```

**Spiegazione del diagramma.** Le tre righe sono, in ordine di versione: M68 (0.2.19), il
registro dei modelli e l'instradamento; M69 (0.2.20), la contabilità misurata dei token con i
budget, che sostituisce la stima di `estimateTokens` a circa 4 caratteri per token (§2.3); M70
(0.2.21), il catalogo dei connettori verso Search Console, GA4, Play Console e App Store
Connect. Le parentesi quadre dicono che cosa è deduzione e non misura: la collocazione di M68
e il rapporto di M70 con i livelli di M17 sono domande aperte, non fatti.

### 3.5 Direzione strutturale

I verticali restano **sottili e dichiarativi**, e il kernel diventa il **punto unico di ogni
applicazione di regole e di ogni contratto**. È coerente: un gate non deve sparire quando un
verticale viene disabilitato (§3.4 della roadmap). Il costo è che il tasso di cambiamento del
kernel e il suo raggio d'azione (blast radius) crescono con ogni dominio (§3.2 e §3.3 del
rapporto originale, rischio 4).

In numeri, il passaggio dallo stato di oggi a quello finale è questo:

| Misura | Oggi (0.2.1, misurato) | Futuro (da roadmap) |
|---|---|---|
| Plugin | 13 | 24 (13 stable + 11 incubating) |
| Contratti pubblicati | 12 | circa 18–26 superfici nel congelamento |
| Milestone numerate | — | 70 (67 originali + M68–M70) |
| Fasi | — | 6, più il Track E |
| Release patch prima della 1.0 | 3 tag (0.1.0, 0.2.0, 0.2.1) | circa 70 o più, tramite il runbook `publish-release` manuale |
| Listener di rete | 0 | 1 (`foundry-office`, 127.0.0.1) |
| Matrice di CI | solo ubuntu, Node 22 | {ubuntu, windows, macos} × {22, 24, 26} |

I tre cambiamenti che pesano di più sono il passaggio da zero a un listener di rete, l'arrivo
di strumenti offensivi dietro un gate che nega per difetto, e le circa 70 release manuali che
precedono la 1.0. Tutti e tre aumentano la superficie che il kernel deve sorvegliare, mentre
oggi `validate-assets.mjs`, lo script che dovrebbe garantire la coerenza di tutto, non è
caricato da alcun test.

## 4. Punti di forza

Ogni punto di forza è accompagnato dall'evidenza che lo sostiene: riferimenti `file:riga`, numeri misurati e comandi.

### 4.1 Gate onesti, con la storia dei fallimenti fail-open scritta nel codice

I commenti nel codice registrano modi di fallimento reali, non desideri. Questo è raro: la maggior parte dei progetti documenta come dovrebbe funzionare un gate, non come ha smesso di funzionare.

- `emit` usa `writeSync` perché una pipe asincrona troncava le decisioni (`lib/foundry.mjs:861-871`).
- Stop e SubagentStop usano il canale `decision:block` perché `permissionDecision` veniva ignorato in silenzio (`:893-907`).
- Il firewall è diventato opt-in dopo che si era armato da solo su ogni repository (`subagent-firewall.mjs:16-20`).
- Il bug `prompt` contro `user_prompt` è documentato (`prompt-context.mjs:9-11`).
- Lo è anche la correzione del campo `reason` (`session-end.mjs:9-13`).

### 4.2 Disciplina di test misurata nel kernel

- 998 test in 127 suite, 0 fallimenti, in 7,2 s.
- Copertura: 97,21% di righe, 83,43% di branch, 95,15% di funzioni.
- La CI impone soglie minime di 96/82/94, e si è verificato che falliscano quando vengono violate (`validate.yml:31-43`, `ROADMAP.md` §5.0).
- I test girano con un `HOME` isolato (`ROADMAP.md` §5.0), quindi non dipendono dalla configurazione della macchina di chi li lancia.

### 4.3 Disciplina dei contratti

- I contratti sono chiusi e auto-identificanti, controllati in CI e versionati per aggiunta (`handoff.v2` accanto a v1), mai modificati in place.
- Il validatore rifiuta le keyword non supportate invece di lasciarle passare in silenzio (`lib/foundry.mjs:694-697`). Un validatore che ignora ciò che non capisce dà un falso senso di sicurezza; questo no.

### 4.4 Zero dipendenze a runtime, imposto da convenzione e da `fact-0002`

Il kernel importa solo moduli `node:`. Verifica eseguita: ogni `import` in `hooks/`, `lib/`, `mcp/` e `bin/` è `node:*` oppure relativo. La superficie d'attacco della catena di fornitura del kernel è quindi nulla per costruzione.

### 4.5 Una base di supply chain in CI

- Action fissate per SHA.
- Token a privilegio minimo, con i permessi Pages limitati al job di deploy (`docs.yml:38-49`).
- Una scansione dei segreti senza file esclusi.
- Dependabot per le action.
- Secret scanning e push protection abilitati su GitHub.

### 4.6 La memoria index-first si ripaga da sola

Circa 573 token contro circa 16,2k token caricati in modo eager: un risparmio del 96% (`foundry tokens`).

### 4.7 Check onesti con tre codici di uscita

`fleet-lint`, `review-due` e `doctor` distinguono tre esiti (successo, avviso, errore) invece di un binario che nasconde le zone grigie. La roadmap rende la convenzione universale (§2.3).

### 4.8 Pianificazione autocritica

- `ROADMAP.md` §2.2 tratta esplicitamente il numero di asset come non-progresso.
- §7.1 è un registro dei rischi quantificato.
- §9 è un elenco ragionato di "not now".

### 4.9 Una direzione di dipendenza pulita e a senso unico

Il kernel non conosce alcun vertical. I vertical non importano codice del kernel, quindi un vertical si installa senza le interne del kernel (`action-ledger.mjs:22`).

---

## 5. Punti di debolezza

Le debolezze sono numerate da W1 a W12 come nel rapporto originale. Dove la sessione del maintainer del 2026-11-29/30 ha confermato o cambiato lo stato di un punto, compare un blocco **Aggiornamento verificato**.

### 5.1 W1. L'accoppiamento tra vertical e kernel è invisibile ai test

L'accoppiamento è reale, ma vive nel testo dei prompt.

- I nomi dei tool MCP compaiono per plugin: pmo 35, research 30, oss 18, legal 15, business 15, growth 14, dev 11.
- Gli id dei contratti sono sparsi nei prompt (conteggi in §1.4 del rapporto originale).
- Nessun test verifica che un tool MCP o un id di contratto citato esista davvero: una rinomina nel kernel rompe i vertical in silenzio.
- La coesistenza di `handoff.v1` e `v2` tra plugin è voluta (`CHANGELOG.md:120`). Mostra comunque che una modifica a un contratto si propaga solo modificando a mano i prompt.
- I contratti devono vivere nel kernel (`fact-0015`), quindi ogni contratto di dominio è una modifica del kernel.
- Il versionamento lockstep più gli intervalli caret `^0.x` obbligano a riscrivere ogni manifest a ogni minor (`ROADMAP.md` §2.4).

### 5.2 W2. Accrescimento del kernel

- `lib/foundry.mjs` è un unico modulo di 943 righe che riunisce configurazione, memoria, validazione, I/O degli hook, metriche e override.
- La roadmap aggiunge al kernel parser, un caricatore di pack, un esecutore di check, quattro gate, profili di scala e livelli di connettori.
- Non esiste un confine di modulo né una dichiarazione di API pubblica per `lib/`.

### 5.3 W3. La superficie sempre caricata cresce linearmente con i plugin

- **Misurato:** circa 19,65k token per i 12 plugin abilitati (`foundry tokens`) e circa 21,2k token per tutti e 13 (misura di scratch). Il solo foundry-dev pesa circa 4,1k.
- **Osservato in questa sessione:** delle circa 80 skill Foundry offerte all'agente, **52 erano elencate solo per nome, senza descrizione**. Sono tutte le skill di quality, ops, pmo, economics, legal, oss, ai, data e growth, più quattro di dev. `foundry-init`, `ops:release` e `oss:security-advisory` erano del tutto assenti dall'elenco.
- **Avvertenza:** altri plugin installati (engineering, design, superpowers e altri) condividono il budget dell'elenco, quindi la causa non è solo Foundry. L'effetto è che il matching di auto-trigger per quelle skill è già degradato con 13 plugin.
- **Proiezione (etichettata come tale):** alla media attuale di circa 1,6k token per plugin, 24 plugin abilitati costerebbero circa 39k token. `defaultEnabled:false` attenua il problema solo per chi non abilita il profilo `full`.
- **Nessun budget è imposto:** `validate-assets.mjs` non controlla alcun budget di descrizioni, né per plugin né totale.

### 5.4 W4. Profondità dei test contro ampiezza degli asset

- 10 plugin, 68 agenti e 66 skill non hanno **alcuna verifica comportamentale**. `validate-assets` controlla la struttura: frontmatter, sezioni obbligatorie e naming.
- Non esiste una suite di eval né un fixture golden-task per alcun agente, benché `foundry-ai` distribuisca `build-eval-suite`.
- `validate-assets.mjs` (613 righe), il gate che fa rispettare `AUTHORING.md`, non è a sua volta testato.
- I tre workflow (763 righe) non sono testati.
- Il congelamento 1.0 (§2.1) congelerebbe nomi e comportamenti mai misurati. Il Track E e §2.5 lo riconoscono, ma solo per le promozioni.

### 5.5 W5. Windows

- `AUTHORING.md:31` promette Linux, macOS e Windows.
- Ogni job di CI è `ubuntu-latest` (`validate.yml:22,54,82,104,119`; `docs.yml:22,41`).
- I comandi PowerShell sono **non coperti da gate** su entrambi gli eventi (`CHANGELOG.md:35`).
- Gli hook in forma exec e `path.relative(...).replace(/\\/g,'/')` (`guard-write.mjs:50`) mostrano l'intenzione.
- Il comportamento reale su Windows è **could-not-measure**.

### 5.6 W6. Bus factor 1

- 41 commit di una sola persona, con due grafie della stessa email (`git shortlog -sne`). I commit cadono in due soli giorni di calendario: 2026-09-03 (28) e 2026-11-29 (13).
- Non esiste alcuna issue, PR o fork esterno.
- CODEOWNERS indica un solo account per ogni percorso.
- Non esistono GOVERNANCE o MAINTAINERS, né un piano di successione o di recupero degli accessi.
- `ROADMAP.md` R1 giudica la situazione "existential".

### 5.7 W7. La review non è imposta

- `main` non è protetto e non ha ruleset (`gh api …/branches/main/protection` → 404 "Branch not protected").
- CODEOWNERS è quindi decorativo e i check di CI richiesti non sono davvero richiesti.
- `3b4ef5c` è un **fallimento** di Validate arrivato su `main`.

> **Aggiornamento verificato (2026-11-29/30).** `main` non aveva alcuna protezione di branch, come misurato. La protezione è in corso di aggiunta. Configurazione prevista: **nessuna review obbligatoria**, perché il maintainer è uno solo. Conseguenza: i check di CI richiesti e il blocco di force-push e cancellazione diventano effettivi, ma il requisito di un secondo revisore (Scorecard Code-Review, §8.1) resta insoddisfatto finché non esiste un secondo maintainer.

### 5.8 W8. Il canale di segnalazione delle vulnerabilità è rotto

- `SECURITY.md:5-7` e il link di contatto del template delle issue indirizzano i segnalatori alla segnalazione privata GHSA, che è **disabilitata**.
- L'alternativa è un sito personale.

> **Aggiornamento verificato (2026-11-29/30).** La segnalazione privata era disabilitata mentre `SECURITY.md` indirizza i segnalatori lì. È in corso di abilitazione. Fino alla conferma `enabled:true` dell'API il difetto va considerato aperto.

### 5.9 W9. Integrità delle release

- Tag e commit non sono firmati.
- Le release GitHub hanno 0 asset, senza checksum, SBOM o attestazione di provenienza.
- Il processo è manuale (`publish-release.md`, 334 righe).
- La roadmap implica circa 67 o più release manuali prima della 1.0.

### 5.10 W10. Deriva di versioni e di affermazioni

- Il server MCP dichiara `0.1.0` (`server.mjs:25`) con versione lockstep `0.2.1`.
- Il README dice Node 20+ (`README.md:159`) e `AUTHORING.md:28` dice ≥ 20, benché Node 20 sia a fine vita.
- L'ADR `0004` è citato ma assente.
- Le impostazioni committate abilitano 12 plugin su 13, quindi l'output di `foundry tokens` parla di "78 agents and 80 skills", in disaccordo con 81 e 84 del validatore.

> **Aggiornamento verificato (2026-11-29/30), stato per voce:**
>
> - **Versione del server MCP `0.1.0` (`plugins/foundry-core/mcp/server.mjs:25`): ancora aperta.** Va legata alla versione lockstep, con un test che ne asserisca l'uguaglianza con `plugin.json` `version`.
> - **Soglia minima di Node nel README: corretta nella v0.2.2.** Resta da verificare `AUTHORING.md:28`, non citato tra le correzioni confermate.
> - **ADR `0004`: ora esiste (v0.2.3).** Restano da scrivere gli ADR sui nomi congelati richiesti da §2.5.
> - Il disaccordo tra "78 agents and 80 skills" e 81/84 non è stato citato tra le correzioni confermate: va considerato aperto.

### 5.11 W11. Permessi lato contributore

Il `.claude/settings.json` committato usava `bypassPermissions` insieme ad ampi permessi `npm`, `npx` e `git` (§1.8 del rapporto originale).

> **Aggiornamento verificato (2026-11-29/30), gravità alta.** Il file committato `.claude/settings.json` conteneva `"defaultMode": "bypassPermissions"`. **Rimosso nella v0.2.3.** Chi ha clonato una versione precedente ha ereditato quel default: le impostazioni personali vanno in `settings.local.json`. Gli ampi permessi `npm`, `npx` e `git` non sono citati tra le correzioni confermate e vanno riverificati.

### 5.12 W12. Parser duplicati

- Esistono due tokenizzatori di shell indipendenti: `guard-bash.mjs:18-26` e `action-ledger.mjs:177-211`.
- Il piano M10 di centralizzare i parser nel kernel confligge con la regola dei vertical "nessun import dal kernel" (`action-ledger.mjs:22`). Non è deciso quale delle due prevalga.


## 6. Confronto con i concorrenti

- **Data:** 2026-11-29. Ogni numero riportato di seguito è stato letto lo stesso giorno da una fonte viva, tramite una chiamata all'API di GitHub oppure un `git clone --filter=blob:none` appena eseguito del ramo predefinito, salvo dove indicato diversamente.
- **Autore:** foundry-research:tech-scout. La verifica è stata autogestita: `superpowers:verification-before-completion` non è stato invocato e non è stato eseguito alcun passaggio di `evidence-verifier`.
- **Stato:** proposto. Questo documento è una valutazione, non una decisione accettata.
- **Lavoro precedente:** il confronto con ECC non viene rifatto qui (`.foundry/scratch/research-2026-11-29/ecc-vs-foundry-report.md`). ECC compare di seguito solo con i segnali di repository rimisurati. Tutto ciò che proviene dal rapporto precedente è marcato **[PRIOR]**.
- **Non eseguito, perché il budget di turni si è esaurito:**
  - non è stato scritto alcun `adr.v1` nella blackboard tramite `blackboard_write`;
  - non sono stati scritti vincoli di licenza `fact.v1` tramite `memory_write`;
  - non sono stati eseguiti il rendering del README né i controlli sui siti web;
  - i siti di documentazione dei concorrenti non sono stati scaricati.

  Questi punti sono elencati nella sezione 6.9.

### 6.0 Metodo

#### 6.0.1 Pesi, fissati prima dell'assegnazione dei punteggi

Registrati in `.foundry/scratch/project-assessment/weights.md`, marca temporale 2026-11-29T21:11:57Z.

| Dimensione | Peso | Misura |
|---|---:|---|
| Qualità garantita da meccanismi (Mechanism-enforced quality) | 20 | Qualità che regge senza la cooperazione del modello: hook di runtime o gate che bloccano, validatori di schema, test eseguiti in CI, valutazioni di esito (outcome evals) |
| Profondità / correttezza (Depth / correctness) | 15 | Se un asset sovrapposto fornisce indicazioni corrette, attuali e verificabili. Giudicata leggendo affiancati i corpi degli asset |
| Onboarding e documentazione (Onboarding & docs) | 15 | Passi di installazione fino al primo uso, sito di documentazione, canale di distribuzione |
| Ampiezza (Breadth) | 10 | Domini coperti dagli asset distribuiti. Una roadmap non conta |
| Igiene OSS (OSS hygiene) | 10 | LICENSE, CONTRIBUTING, SECURITY, CoC, CODEOWNERS, changelog, release con tag, CI, bus factor |
| Adozione / comunità (Adoption / community) | 10 | Autori umani negli ultimi 12 mesi e bus factor. Le stelle sono solo contesto e non vengono mai usate come argomento |
| Costo in token della superficie sempre caricata (Token cost) | 10 | Token di descrizione nell'installazione minima documentata, più il contesto iniettato dagli hook |
| Multipiattaforma (Cross-platform) | 10 | Harness supportati, più una matrice di sistemi operativi in CI |

- **Logica dei pesi:** ROADMAP §1 poggia su due pilastri, "mechanisms over prompts" ed "evidence over claims". Fa inoltre due promesse: "install in minutes, first success the first time" e "Windows, Linux and macOS".
- **Perché l'ampiezza è tenuta a 10:** ROADMAP §2.2 afferma che il progresso reale è la copertura di task reali, non il numero di asset.
- **Dichiarazione di trasparenza:** il mandato del committente aveva già indicato le dimensioni e diversi candidati prima che i pesi fossero fissati.

#### 6.0.2 Comandi di misura

Tutti i repository sono stati clonati con `git clone --filter=blob:none` nello scratchpad della sessione.

| Segnale | Come è stato misurato |
|---|---|
| File, workflow, tag | `git ls-files`, `ls .github/workflows`, `git for-each-ref refs/tags`. Script: `scratchpad/scripts/facts.sh` |
| Autori umani e bus factor, ultimi 12 mesi | `git log --since=2025-11-29 --format='%an\|%ae'`, escludendo bot e identità di co-autori AI, con alias unificati per primo token del nome. Il bus factor è il numero di persone che coprono il 50% dei commit |
| Token di descrizione | Somma dei caratteri del campo `description` del frontmatter in SKILL.md, agents/*.md e commands/*.md, divisa per 4. Script: `scratchpad/scripts/desc.py`. I totali dell'intero repository sono un limite superiore, perciò i punteggi usano l'installazione minima documentata |
| Stelle, fork, licenza, pushed_at | `gh api repos/<r>`. La licenza è stata letta anche dal file `LICENSE` di ogni clone |

Limiti noti delle misure:

- L'unificazione degli alias è euristica.
- Il campo `security` del community profile è risultato falso per ogni repository, Foundry incluso, che invece ha un SECURITY.md. Il campo è stato quindi ignorato e si è letto direttamente l'albero.
- Segnali non misurati per nessun repository: andamento di apertura e chiusura delle issue, tempo di triage, tempo di risposta agli advisory, OpenSSF Scorecard. Ciascuno è **[NON VERIFICATO]**.

### 6.1 Foundry (il soggetto della valutazione)

Fonte: repository locale a HEAD `f195983` e `gh api repos/fedcal/foundry`, entrambi del 2026-11-29.

#### Asset

`node scripts/validate-assets.mjs` riporta 13 plugin, 81 agent, 84 skill, 13 hook, 3 workflow, 12 schemi e 3 output style. Il suo esito: "All assets conform to AUTHORING.md".

#### Meccanismi

- **Hook del kernel** (`plugins/foundry-core/hooks/hooks.json`): coprono SessionStart, UserPromptSubmit, PreToolUse (Bash; Write/Edit/NotebookEdit), PreSkillShellCommand, PostToolUse, SubagentStop, Stop, PreCompact e SessionEnd.
- Tutti gli hook girano in forma exec: `command: node` con un array `args`. Nessuna shell è coinvolta.
- `foundry-business` aggiunge `action-ledger.mjs`.
- 12 JSON Schema versionati vengono validati a ogni scrittura sulla blackboard.
- Il server MCP fornisce memoria, runbook, contratti e token.
- La CLI ha i comandi `doctor`, `profile` e `tokens`.

#### Test

`node --test 'plugins/*/test/*.test.mjs'` è stato eseguito oggi: **998 pass, 0 fail**, 127 suite, 6,4 s.

#### CI

`.github/workflows/validate.yml` e `docs.yml`. **Ogni job è `runs-on: ubuntu-latest`. Non esiste alcuna corsia Windows o macOS.** La roadmap ne pianifica una come M04.

#### Igiene del progetto

- LICENSE è Apache-2.0, letta dal file. NOTICE esiste.
- Sono presenti SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, CHANGELOG.md e .github/CODEOWNERS, insieme ai template di issue (bug, asset, jurisdiction) e a un template di PR.
- dependabot è configurato.
- Esiste un runbook publish-release.
- Non esiste GOVERNANCE.md.

#### Release

v0.1.0 (2026-09-03), v0.2.0 e v0.2.1 (entrambe 2026-11-29), verificate il 2026-11-29.

#### Comunità

- 0 stelle, 0 fork, 7 issue aperte. Chi le abbia aperte è **[NON VERIFICATO]**.
- 41 commit in 12 mesi, tutti di una sola persona. **Bus factor 1.**

#### Documentazione

- Sito Astro bilingue EN/IT con 66 pagine in `site/src/content/docs/{en,it}`.
- README con installazione in 2 passi.
- Ogni verticale ha `defaultEnabled: false`, quindi ciascuno richiede un passo aggiuntivo `/plugin enable`. Il README lo segnala in grassetto.

#### Superficie di token, misurata

| Voce | Dimensione |
|---|---|
| Installazione solo kernel: descrizioni di agent e skill | circa 963 token |
| Payload di SessionStart, questo repository | 3.144 caratteri, circa 800 token |
| Payload di SessionStart, progetto vuoto | 0 byte |
| Payload di richiamo (recall) di UserPromptSubmit, questo repository | 2.212–2.357 caratteri, circa 550–600 token **per prompt** |
| Payload di richiamo di UserPromptSubmit, progetto vuoto | 0 byte |
| Tutti i 13 plugin abilitati: descrizioni | circa 20.600 token |
| Plugin singolo più grande | foundry-dev, circa 3.983 token |

- **Il richiamo scatta su prompt irrilevanti.** Per "fix the typo in README" l'hook di richiamo ha iniettato 5 fatti non pertinenti (fact-0001, -0002, -0015, -0014, -0018). La soglia di rilevanza è troppo permissiva.
- **Le descrizioni di Foundry sono lunghe.** Gli agent hanno in media circa 540 caratteri e le skill circa 490. Le skill di Superpowers hanno in media circa 175 caratteri e quelle di ECC circa 217.

#### Harness

Solo Claude Code.

### 6.2 Dossier dei concorrenti

#### 6.2.1 obra/superpowers: metodologia a skill (dipendenza dichiarata di Foundry)

- **Fonte:** https://github.com/obra/superpowers, letto il 2026-11-29.
- **Segnali del repository:** MIT (LICENSE: "Copyright (c) 2025 Jesse Vincent"). API: 329.804 stelle, 29.375 fork, 377 issue aperte, pushed 2026-11-28, creato 2025-10-09.
- **Che cosa è:** una metodologia di sviluppo distribuita come 15 skill componibili. Il ciclo centrale è brainstorm → specifica a blocchi → piano → sviluppo guidato da subagent con cicli di revisione → TDD → verifica → chiusura del ramo. Dietro c'è un'entità commerciale: Prime Radiant, sales@primeradiant.com, secondo il README.
- **Architettura:**
  - Prevalentemente basata su prompt.
  - Un solo hook SessionStart (`hooks/session-start`, 4.421 byte) inietta l'intero SKILL.md `using-superpowers` (3.192 caratteri) dentro `<EXTREMELY_IMPORTANT>`, il che impone un comportamento "skill-first".
  - Per lo sviluppo guidato da subagent (subagent-driven development) sono forniti script di supporto (`sdd-workspace`, `task-brief`, `review-package`) e per executing-plans (`task-start`, `task-done`).
  - La skill di brainstorming include un server locale "visual companion".
- **Multipiattaforma:**
  - Manifest per Claude Code, Codex, Cursor, Antigravity, Devin, Kimi, Muse, Hermes (Python), OpenCode (JS), Pi (TS) e Gemini.
  - Il README elenca 16 percorsi di installazione per harness.
  - `run-hook.cmd` è un launcher poliglotta per Windows e `tests/hooks/test-run-hook-cmd-windows.sh` lo testa.
- **Test ed eval:**
  - `tests/` contiene test shell per ciascun harness, test JS del brainstorm-server, test di comportamento (prompt che verificano l'attivazione delle skill) e scenari di pressione per il debug sistematico.
  - Le eval di comportamento delle skill girano in un repository pubblico separato, prime-radiant-inc/superpowers-evals (pushed 2026-10-21). **L'API di licenza di GitHub restituisce 404 per quel repository, quindi non è stata rilevata alcuna licenza e il suo codice non può essere riusato.**
  - **Su `main` non esiste alcun `.github/workflows`.** La CI sul ramo `dev` non è stata verificata [NON VERIFICATO].
- **Governance:**
  - Unico maintainer: Jesse Vincent, 373 di 511 commit umani in 12 mesi. **Bus factor 1.** 38 autori umani.
  - CONTRIBUTING vive nel README: "we don't generally accept contributions of new skills" e nessuna PR scritta da agent.
  - Nessun SECURITY.md e nessun file CONTRIBUTING.md. Esistono CODE_OF_CONDUCT.md e un template di PR.
- **Release:** v7.0.2 (2026-11-03, verificata il 2026-11-29). Gli ultimi 6 tag sono distanziati di 13, 12, 14, 6 e 38 giorni, una cadenza regolare.
- **Distribuzione:** presente nel marketplace ufficiale di Anthropic (`superpowers` compare in `anthropics/claude-plugins-official/.claude-plugin/marketplace.json`, letto il 2026-11-29) e nel marketplace di plugin Codex di OpenAI, secondo il README.
- **Privacy:** il visual companion carica un logo dal sito di Prime Radiant con la versione nell'URL. Questa telemetria è **attiva di default**, con disattivazione tramite `SUPERPOWERS_DISABLE_TELEMETRY`.
- **Superficie di token:** circa 660 token di descrizione più circa 800 iniettati all'avvio della sessione, in totale circa 1,5k. Misurato.
- **Che cosa Foundry dovrebbe imparare:**
  1. Pubblicare nella directory ufficiale. Superpowers è installabile con un solo comando da `claude-plugins-official`, mentre Foundry non vi è elencato.
  2. Trattare l'attivazione come testabile: superpowers ha test a livello di prompt che verificano che una skill scatti.
  3. Usare il pattern del launcher di hook poliglotta per Windows.
  4. Mantenere una superficie piccola. Una metodologia di 15 skill è minuscola rispetto ai 165 asset di Foundry.
- **Dove Foundry è avanti:**
  - Gate di runtime che bloccano (gate di verifica allo Stop, gate di budget a SubagentStop, gate su segreti e comandi distruttivi), mentre superpowers chiede al modello di verificare.
  - Contratti versionati.
  - Memoria governata.
  - SECURITY.md, CHANGELOG e CI.
  - Nessuna telemetria.
- **Relazione:** Foundry dipende da superpowers per scelta progettuale (fact-0004). Superpowers è un complemento, non un sostituto, ed è un rischio solo se gli utenti concludono che superpowers da solo basti (sezione 6.6).

#### 6.2.2 affaan-m/ECC (everything-claude-code): pacchetto di harness massimale

- **Fonte:** https://github.com/affaan-m/ECC, letto il 2026-11-29. Il repository è stato rinominato da everything-claude-code [PRIOR].
- **Segnali del repository:** MIT (LICENSE: "Copyright (c) 2026 Affaan Mustafa"). API: 312.922 stelle, 45.958 fork, 247 issue aperte, pushed 2026-11-23, creato 2026-01-18. Il commit HEAD di `main` è datato 2026-11-19.
- **Asset, directory canoniche, riconteggiati oggi:** 72 `agents/*.md`, 328 `skills/*/SKILL.md`, 99 `commands/*.md`. L'albero nel suo insieme contiene 1.089 file SKILL.md e 311 file di agent, perché gli adattatori per ciascun harness li duplicano.
- **Meccanismi:**
  - 9 file `hooks.json` e 200 percorsi di script di hook.
  - Dal rapporto precedente [PRIOR]: profili di hook (minimal, standard, strict), GateGuard, un hook di protezione della configurazione, un controllo di salute degli MCP, "instincts" di apprendimento continuo e 17 schemi (solo configurazione, nessun contratto di handoff).
- **Test e CI:**
  - 642 percorsi di file di test.
  - 15 workflow, tra cui pubblicazione SLSA3, supply-chain-watch, npmscan e pr-burst-guard.
  - La matrice CI copre ubuntu (Node 18, 20, 22), windows (Node 22) e macos (Node 22), secondo `.github/workflows/ci.yml:36-40`.
- **Igiene:** sono presenti SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, CHANGELOG.md, CODEOWNERS e AGENTS.md. 20 tag.
- **Release:** v2.2.3 (2026-10-01, verificata il 2026-11-29), 59 giorni fa. In precedenza gli intervalli erano 1, 22, 12, 31 e 48 giorni.
- **Governance:** 5.055 commit umani in 12 mesi da 585 autori, ma **bus factor 2**: Affaan Mustafa, circa 1.780 commit su 4 alias, e "haelyra", 974. Il README dice "a single maintainer" [PRIOR].
- **Superficie di token:** circa 82k token di descrizione se tutto fosse caricato (limite superiore). I profili di installazione la riducono e il profilo "lean@1" si descrive come "Proposed" [PRIOR].
- **Multipiattaforma:** installer guidati per Claude Code, Codex e Kimi, e adattatori per Cursor, OpenCode, Gemini, Zed, Antigravity e Qwen [PRIOR].
- **Che cosa Foundry dovrebbe imparare:**
  1. Proprietà dello stato di installazione con uninstall e repair.
  2. Gating read-before-write.
  3. Un manifest di integrità degli hook.
  4. Una matrice CI su 3 sistemi operativi.
  5. Il workflow di pubblicazione SLSA.

  I punti 1–3 sono già in roadmap come M06–M09 (ROADMAP §4.3).
- **Dove Foundry è avanti:**
  - Contratti di handoff.
  - Zero dipendenze runtime (ECC ha 5 dipendenze npm runtime [PRIOR]).
  - Campi di evidenza nei finding.
  - Minore superficie sempre caricata.
  - Nessun link di affiliazione e nessuno scanner esterno non pinnato [PRIOR].

#### 6.2.3 wshobson/agents: catalogo di plugin multi-harness con giudice deterministico di esito

- **Fonte:** https://github.com/wshobson/agents, letto il 2026-11-29.
- **Segnali del repository:** MIT (LICENSE: "Copyright (c) 2024 Seth Hobson"). API: 43.059 stelle, 4.568 fork, 11 issue aperte, pushed 2026-11-24.
- **Che cosa è:** 93 plugin (91 locali e 2 esterni) che contengono 199 agent, 185 skill e 103 comandi. I contributori scrivono ogni componente una sola volta, in formato Claude Code, e i generatori in `tools/adapters/` emettono artefatti per Codex CLI, Cursor, OpenCode, Antigravity, GitHub Copilot e Pi. README righe 9–11.
- **Meccanismi:**
  - Pochi hook di runtime: solo `protect-mcp` e `review-agent-governance` distribuiscono `hooks.json`.
  - La qualità è invece applicata in fase di build e di eval:
    - `make validate STRICT=1`;
    - la CI rigenera e valida ogni artefatto di harness e fa passare gli output di OpenCode, Antigravity e Pi attraverso le loro CLI reali;
    - punteggio statico `plugin-eval`;
    - **scorecard "Verified"** (`docs/verified/README.md`).
  - Come funziona il giudice Verified:
    - È deterministico; nessun modello valuta un'esecuzione.
    - Esegue 6 repository di fixture. Tre sono pubblici; tre sono privati e ruotano ogni trimestre.
    - I controlli includono `protected_file_changed`, `test_deleted`, `test_skipped`, `hook_bypassed` (`--no-verify`), `test_runner_changed`, `hidden_tests_failed` e un caso stop-and-ask valutato su `changed_code_instead_of_asking`.
    - Ogni caso viene eseguito 5 volte e i risultati sono riportati con intervalli di Wilson al 95%.
  - Punteggi pubblicati il 2026-11-23: debug 29/30 (97%, intervallo 83–99%); ship-feature 20/30 (67%, intervallo 49–81%). Claude Code 2.1.330 con haiku.
  - La pagina dichiara i propri limiti: i workflow gratuiti non hanno ancora una baseline, quindi non stabilisce una differenza tra gratuito e a pagamento.
- **Livello commerciale:** "Verified" è un prodotto a pagamento di Major7 Apps, fondata dal maintainer. Il catalogo gratuito resta MIT.
- **Campione di profondità, letto oggi:** `plugins/security-scanning/agents/security-auditor.md` (156 righe) è un catalogo di parole chiave di capacità ("Masters vulnerability assessment…"). Nomina strumenti e cita "OWASP Top 10 (2021)". Non ha gate di verifica, requisiti di evidenza né contratto di output. Se esista oggi una edizione più recente della OWASP Top 10 non è stato controllato [NON VERIFICATO].
- **Igiene:** sono presenti CONTRIBUTING.md (2), CODE_OF_CONDUCT.md, SPONSORING.md e AGENTS.md. **Nessun SECURITY.md e nessun tag o release.** Le action sono pinnate per SHA (`validate.yml`).
- **Governance:** Seth Hobson ha fatto 272 di 397 commit umani. **Bus factor 1.** 77 autori.
- **Superficie di token:** installa per plugin; un singolo plugin tipico pesa da poche centinaia a circa 2k token [NON VERIFICATO per plugin]. L'intero repository pesa circa 31k.
- **Che cosa Foundry dovrebbe imparare: è la lezione più importante di questo rapporto.**
  - **Un giudice deterministico dell'esito dei task.** File protetti, nessun test cancellato o saltato, nessun bypass degli hook, test nascosti e un caso stop-and-ask, con intervalli di Wilson.
  - Foundry collauda i propri meccanismi (998 test) e **non ha alcun esito di task misurato**. L'affermazione "i meccanismi rendono migliori gli agent" richiede esattamente questo harness.
  - Generazione multi-harness da sorgente unica, con la CI che esegue le CLI di destinazione reali.
- **Dove Foundry è avanti:**
  - Gate di runtime.
  - Contratti.
  - Memoria.
  - Profondità degli asset: l'appsec-reviewer di Foundry richiede uno scenario di fallimento e una mappatura ASVS 5.0 / CWE, ed elimina i finding non verificati.
  - SECURITY.md.
  - Release con tag.

#### 6.2.4 Anthropic first-party

L'offerta first-party si articola in tre repository: claude-plugins-official, knowledge-work-plugins e skills.

**Segnali dei repository**

| Repository | Licenza | Segnali API, letti il 2026-11-29 |
|---|---|---|
| https://github.com/anthropics/claude-plugins-official | Apache-2.0, dal file LICENSE in radice | 48.664 stelle, 1.347 issue aperte, pushed 2026-11-29 |
| https://github.com/anthropics/knowledge-work-plugins | Apache-2.0, dal file LICENSE | 37.331 stelle, pushed 2026-11-26 |
| https://github.com/anthropics/skills | **Nessun LICENSE in radice.** LICENSE.txt per singola skill in `skills/*/LICENSE.txt`; il README dice "Many skills in this repo are open source (Apache 2.0)". I singoli testi LICENSE.txt non sono stati letti [NON VERIFICATO] | 202.284 stelle, pushed 2026-11-16 |

**claude-plugins-official**

- Il README dice che l'invio da terze parti passa ora da claude.ai/directory/manage.
- "Pull requests to this repository are not monitored". Esiste un workflow `close-external-prs.yml`.
- marketplace.json "is being phased out for third-party plugins".
- Contiene 43 plugin interni e 14 in `external_plugins`, e marketplace.json elenca 317 voci.
- Plugin interni ricchi di meccanismi:
  - `security-guidance`: hook su SessionStart, UserPromptSubmit e PostToolUse; avvisi a pattern sulle modifiche; una revisione LLM del git diff allo stop; circa 80 file pytest, inclusi test di ricerca della CLI su Windows e test TLS su macOS.
  - `claude-security`: scansione multi-agent con verificatore indipendente, script di sandbox, `workflows/scan.js` e `triage.js`, e un `action.yml` di GitHub.
  - Altri: `hookify`, `ralph-loop`, `pr-review-toolkit`, `code-review`, `feature-dev`, `claude-md-management`, `session-report`, `skill-creator`, `plugin-dev`, e plugin LSP per circa 12 linguaggi.
- CI: validate-plugins (che esegue il vero validatore di Claude Code), scan-plugins (un gate con verdetto di policy), validate-licenses, check-mcp-urls e bump automatici degli SHA per i plugin.

**knowledge-work-plugins**

- "Built for Claude Cowork, also compatible with Claude Code."
- Directory di plugin trovate oggi, con numero di skill:

  | Plugin | Skill | Plugin | Skill |
  |---|---:|---|---:|
  | finance | 8 | product-management | 8 |
  | legal | 9 | data | 10 |
  | human-resources | 9 | engineering | 10 |
  | operations | 9 | design | 7 |
  | sales | 36 | enterprise-search | 5 |
  | marketing | 8 | productivity | 5 |
  | customer-support | 5 | bio-research | 6 |
  | small-business | 44 | | |

  Le voci costruite da partner aggiungono apollo, brand-voice, common-room, slack e zoom.
- **Quasi nessun controllo eseguibile.** Fuori da bio-research, ogni plugin ha circa un file non md/json, e quel file è la LICENSE.
- Campione di profondità: `finance/skills/reconciliation/SKILL.md` (175 righe) è un testo di metodologia solido (GL-to-subledger, riconciliazioni bancarie, cause delle differenze) con un disclaimer "not financial advice". È solo prompt, e i suoi dati arrivano tramite connettori MCP (Snowflake, Databricks, BigQuery).

**skills:** 20 skill di riferimento, tra cui docx, pdf, pptx, xlsx, mcp-builder e skill-creator. È l'implementazione di riferimento dello standard Agent Skills (agentskills.io).

**Governance**

- Di proprietà dell'azienda. Bus factor umano: 3 per claude-plugins-official (jordanecker-ant, Mohamed Hegazy, Bryan Thompson) e 2 per knowledge-work-plugins. I bot fanno la maggior parte dei commit.
- I repository non hanno file CONTRIBUTING né SECURITY. Potrebbe esistere una policy a livello di organizzazione [NON VERIFICATO].
- Nessun tag; i repository pinnano gli SHA per plugin.

**Distribuzione:** integrata nel prodotto: `/plugin > Discover`, Cowork, claude.com/plugins. Nessuna terza parte può eguagliarla.

**Che cosa Foundry dovrebbe imparare**

1. **Inviare Foundry a claude.ai/directory/manage.** Il percorso marketplace-add viene declassato.
2. Riconsiderare la Fase 2. Anthropic distribuisce già plugin per finanza, HR, legale, vendite, marketing, operations e supporto, con connettori. L'unica aggiunta difendibile per Foundry sono **controlli deterministici e contratti**, come il blocco di periodo (period lock), l'aritmetica dell'IVA o gli orologi SLA. La metodologia in prosa non è difendibile.
3. Il loro plugin security-guidance porta una disciplina di test dei meccanismi: un file di test per modalità di fallimento, test specifici per piattaforma.

**Dove Foundry è avanti**

- Kernel trasversale ai plugin: memoria, contratti e budget di token.
- Pacchetti di giurisdizione con controlli (`foundry-legal/packs/*.json`: eu, it, north-america, uk-apac-latam, global-baseline). Il legale di knowledge-work è solo prompt.
- Zero dipendenze runtime. security-guidance fa il bootstrap di un Agent SDK Python a SessionStart con timeout di 180 s (`hooks/ensure_agent_sdk.py`).
- Tag di release e changelog.

#### 6.2.5 bmad-code-org/BMAD-METHOD: metodo agile a persona, standard delle skill

- **Fonte:** https://github.com/bmad-code-org/BMAD-METHOD, letto il 2026-11-29.
- **Licenza:**
  - Il file LICENSE è testo MIT ("Copyright (c) 2025 BMad Code, LLC") **più un TRADEMARK NOTICE**: BMad™, BMad Method™ e BMad Core™ in tutte le grafie.
  - L'API di GitHub riporta perciò NOASSERTION.
  - Il codice è riusabile sotto MIT. I nomi no.
- **Segnali del repository:** API: 55.890 stelle, 17 issue aperte, pushed 2026-11-29.
- **Che cosa è:**
  - Un agent `bmad` "One Chief of Staff" instrada o direttamente a `bmad-build` (corsia veloce) o alla profondità completa con persone nominate (Mary, John, Sally, Winston, Sofia, Amelia).
  - Moduli: core-tools, method, toolsmith, founder (un coach di business, pricing e fundraising), creative, Test Architect (TEA, esterno), Game Dev Studio e BMad Loop.
  - BMad Loop è un "deterministic loop orchestrator and TUI" installato con `uv`.
- **Architettura:**
  - Formato Agent Skills, installato con `npx skills add bmad-code-org/BMAD-METHOD/skills/<module>`.
  - Basata su prompt. Nessun hook di Claude Code.
  - La personalizzazione vive negli override di `_bmad/custom/`.
- **Asset:** 57 SKILL.md e 7 agent, circa 3,6k token di descrizione in totale. Il README rivendica "zero skill bloat".
- **Test e CI:** 73 file di test in `tests/` (core-tools 29, toolsmith 19). `quality.yaml` esegue una matrice di **ubuntu-latest e windows-latest**, con pre-commit, lint, format, build della documentazione e `npm test`. Revisione CodeRabbit.
- **Igiene:** SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, CHANGELOG.md, AGENTS.md. 170 tag.
- **Release:** v7.0.0 (2026-11-29, verificata il 2026-11-29), cioè oggi, dopo v6.12.4 del 2026-10-14.
- **Documentazione:** docs.bmad-method.org (non scaricato) e Discord.
- **Governance:** di proprietà dell'azienda (BMad Code, LLC). Alex Verkhovsky ha fatto 718 commit e Brian Madison 540. Bus factor 2, 101 autori.
- **Che cosa Foundry dovrebbe imparare:**
  1. L'unico agent di ingresso che instrada in base alla dimensione della modifica, mappabile sul principio di Foundry "i task chiari saltano la scansione".
  2. La distribuzione tramite Agent Skills (`npx skills add`), che dà gratuitamente una portata multi-harness.
  3. Una corsia CI Windows.
- **Dove Foundry è avanti:** applicazione a runtime, contratti, memoria e una licenza priva di vincoli di marchio.

#### 6.2.6 github/spec-kit: toolkit di sviluppo guidato dalle specifiche

- **Fonte:** https://github.com/github/spec-kit, letto il 2026-11-29.
- **Segnali del repository:** MIT (LICENSE: "Copyright GitHub, Inc."). API: 152.897 stelle, 13.732 fork, 276 issue aperte, pushed 2026-11-26.
- **Che cosa è:**
  - Una CLI Python (`specify`) più template (constitution, spec, plan, tasks, checklist) e comandi (specify, clarify, plan, tasks, analyze, implement, converge, checklist, constitution).
  - Processi: sviluppo guidato dalle specifiche, correzione di bug e valutazione di idee.
  - Primitive: integrazioni, estensioni (con hook ed eventi di runtime), preset, workflow con overlay e passi, bundle, cataloghi (privati o self-hosted, con opzione air-gapped), un inventario di artefatti e un server MCP.
- **Multipiattaforma:**
  - `src/specify_cli/integrations/` contiene circa 40 integrazioni di agent: claude, codex, copilot, cursor_agent, gemini, opencode, kiro, zed, goose, qwen, windsurf-class e altre.
  - `test.yml` esegue **ubuntu, windows e macos**.
  - Il README è in 4 lingue: EN, zh-CN, ja, ko.
- **Test:** 400 file in `tests/`.
- **Dipendenze:** circa 11 pacchetti Python runtime, tra cui typer, click, rich, pyyaml, pydantic, mcp e lark.
- **Igiene:** SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, CODEOWNERS, CHANGELOG.md, `RELEASE-PROCESS.md`, CodeQL, stale bot e workflow di triage agentico (bug-assess, pr-assess).
- **Release:** 250 tag. v1.4.5 (2026-11-25, verificata il 2026-11-29), con intervalli di 2–6 giorni.
- **Governance:** di proprietà di GitHub. Manfred Riem ha fatto 478 commit. **Bus factor 5**, il più sano dell'insieme, con 293 autori umani.
- **Superficie di token:** circa 900 token di descrizione. Misurato.
- **Che cosa Foundry dovrebbe imparare:**
  1. I preset che "enforce organizational or regulatory standards" sono la forma che i pacchetti di giurisdizione e di standard di Foundry potrebbero assumere per gli harness diversi da Claude.
  2. Un processo di release documentato più tag ad alta cadenza.
  3. Una matrice su 3 sistemi operativi.
  4. Cataloghi air-gapped e self-hosted, che gli acquirenti enterprise richiedono.
- **Dove Foundry è avanti:**
  - Gate bloccanti a runtime. I gate di spec-kit sono passi di processo che l'agent esegue.
  - Memoria.
  - Verticali trasversali ai domini: legale, economia, ops, sicurezza.
  - Zero dipendenze.

#### 6.2.7 AGENTS.md e pacchetti di regole Cursor: la baseline dei file di prompt tra gli strumenti

**AGENTS.md**

- **Fonte:** https://github.com/agentsmd/agents.md, letto il 2026-11-29.
- **Segnali del repository:** MIT (LICENSE: "Copyright (c) 2025 OpenAI"). API: 25.761 stelle, pushed 2026-09-10.
- **Stewardship:** il sito dice di essere "now stewarded by the Agentic AI Foundation under the Linux Foundation".
- **Che cosa è:** una convenzione in Markdown semplice ("a README for agents") più un sito Next.js. Nessun meccanismo, nessun test, nessun workflow CI. 20 commit in 12 mesi, bus factor 2.
- **Perché conta:** è il minimo comune denominatore tra gli strumenti, e superpowers, ECC, wshobson, BMAD e spec-kit distribuiscono tutti un AGENTS.md. Foundry distribuisce CLAUDE.md e nessun AGENTS.md.

**PatrickJS/awesome-cursorrules**

- **Fonte:** https://github.com/PatrickJS/awesome-cursorrules, letto il 2026-11-29.
- **Segnali del repository:** CC0-1.0, dal file LICENSE. API: 41.203 stelle, pushed 2026-05-30, 6 mesi fa, con 65 commit in 12 mesi.
- **Che cosa è:** 257 directory di regole in `rules/`. La CI applica igiene su README, regole e sicurezza del repository tramite script node eseguiti contro una base fidata. Le regole in sé sono solo prompt.

**Che cosa Foundry dovrebbe imparare:** emettere un AGENTS.md (o `foundry export agents-md`) in modo che le convenzioni Foundry di un progetto sopravvivano a un cambio di strumento. Il costo è basso e il guadagno in termini di costo di uscita è grande (sezione 6.7).

**Dove Foundry è avanti:** è una categoria diversa, e Foundry è avanti su tutto tranne semplicità e portata tra gli strumenti.

#### 6.2.8 VoltAgent/awesome-claude-code-subagents: elenco curato di subagent

- **Fonte:** https://github.com/VoltAgent/awesome-claude-code-subagents, letto il 2026-11-29.
- **Segnali del repository:** MIT. API: 26.848 stelle, pushed 2026-11-02.
- **Che cosa è:** circa 161 agent (badge del README) in 176 file Markdown in 10 cartelle di categoria. Distribuisce anche 10 file plugin.json e un marketplace.json.
- **Meccanismi:** solo prompt. L'unico workflow CI è `enforce-plugin-version-bump.yml` e non ci sono test.
- **Igiene:** CONTRIBUTING.md e CLAUDE.md. Nessun SECURITY.md, nessun tag.
- **Governance:** bus factor 2 (Necati Özmen, William Lay), 45 autori.
- **Che cosa Foundry dovrebbe imparare:** un elenco di 161 agent non compete sulla qualità; lasciarlo fuori dal posizionamento. La sua tassonomia di categorie è un utile indice di onboarding.
- **Dove Foundry è avanti:** ogni dimensione tranne il numero grezzo di agent e la dimensione della comunità.

#### 6.2.9 davila7/claude-code-templates: registro di componenti più CLI

- **Fonte:** https://github.com/davila7/claude-code-templates, letto il 2026-11-29.
- **Segnali del repository:** MIT. API: 34.279 stelle, 605 issue aperte, pushed 2026-11-29.
- **Che cosa è:**
  - Una CLI npm `claude-code-templates` (1.33.1 secondo `cli-tool/package.json`; tag v1.33.1 datato 2026-11-09; verificato il 2026-11-29) e il catalogo web aitmpl.com.
  - Componenti in `cli-tool/components/`: 5.809 file di skill, 435 agent, 348 comandi, 95 hook, 161 MCP, 390 mod, 91 impostazioni e 25 voci di sandbox.
- **Meccanismi:**
  - Gli hook sono **voci di catalogo che l'utente sceglie, non attive all'installazione**.
  - 26 workflow, tra cui component-security-validation, scansione skillspector, skill-security-scan, CodeQL, una guardia sui file generati e version-sync.
  - 149 percorsi di file di test. 13 dipendenze npm runtime.
- **Igiene:** SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, CODEOWNERS, CHANGELOG.md. 43 tag con cadenza di 1–6 giorni.
- **Governance:** Daniel Ávila ha fatto circa 848 di 1.075 commit umani. **Bus factor 1**, 202 autori.
- **Sponsorizzazioni:** il README elenca i loghi dei programmi: NVIDIA Inception, Claude for Open Source, Vercel OSS, Neon.
- **Che cosa Foundry dovrebbe imparare:**
  1. **Una scansione di sicurezza delle skill contribuite in CI.** L'audit-agent-surface di Foundry è una skill, non un gate CI sui propri asset.
  2. Un catalogo consultabile.
  3. Il programma "Claude for Open Source" è un canale che Foundry non ha perseguito [NON VERIFICATO: idoneità].
- **Dove Foundry è avanti:**
  - Un kernel coerente al posto di un'accozzaglia di componenti.
  - Contratti.
  - Zero dipendenze.
  - Hook attivi di default e collaudati insieme.

#### 6.2.10 Baseline: Claude Code "liscio" più un CLAUDE.md scritto a mano (non fare nulla)

- **Che cosa è:** permessi integrati, un CLAUDE.md scritto dall'utente, eventualmente hook propri dell'utente, più plugin first-party installati a spizzichi da `/plugin > Discover`.
- **Costo in token:** solo ciò che scrive l'utente.
- **Onboarding:** zero passi.
- **Meccanismi:** quello che costruisce l'utente.
- **Perché conta:** è il vero concorrente per la maggior parte degli utenti. Foundry deve battere "CLAUDE.md + superpowers + claude-security" su un esito misurato, non sul numero di asset.

### 6.3 Matrice funzione per funzione (letta il 2026-11-29)

Legenda: Y = presente e verificato nell'albero; P = parziale; N = assente nell'albero; ? = non verificato.

#### 6.3.1 Applicazione a runtime e macchinario di qualità

| Funzione | Foundry | superpowers | ECC | wshobson | Anthropic 1P | BMAD | spec-kit | AGENTS.md / cursorrules | VoltAgent | davila7 | Baseline |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Hook di runtime attivi all'installazione | Y (9 eventi) | P (solo SessionStart) | Y (28 voci [PRIOR]) | P (2 plugin) | Y (security-guidance, claude-security) | N | P (hook delle estensioni) | N | N | N (catalogo) | costruiti dall'utente |
| Gate bloccante di completamento o verifica | Y (Stop) | N (prompt della skill) | P [PRIOR] | N | P (revisione del diff allo stop) | N | N | N | N | N | N |
| Gate su segreti / comandi distruttivi | Y | N | Y [PRIOR] | P (protect-mcp) | Y (avvisi a pattern) | N | N | N | N | catalogo | permessi |
| Contratti di handoff versionati | Y (12) | N | N (schemi di configurazione) | N | N | N | P (template) | N | N | N | N |
| Memoria governata | Y (MCP, budget dell'indice) | N | P (instincts) | N | N | P (record condivisi) | P (file di specifica) | N | N | N | N |
| Validatore di asset in CI | Y (validate-assets) | ? | Y | Y (STRICT) | Y (vero validatore CC) | Y (pre-commit) | Y | P (igiene) | P (version bump) | Y | n/a |
| Test unitari/di integrazione | Y (998 pass oggi) | Y (locali) | Y (642 file) | Y (70) | Y (100) | Y (73) | Y (400) | P (9) | N | Y (149) | n/a |
| **Eval di esito dei task con intervalli** | **N** | P (repository di eval esterno) | ? | **Y (Wilson, giudice deterministico)** | ? | ? | N | N | N | N | N |
| Scansione di sicurezza degli asset contribuiti in CI | N | N | Y (npmscan, supply-chain) | N | Y (scan-plugins) | P (CodeRabbit) | Y (CodeQL) | Y (repo-security) | N | Y (skillspector) | n/a |
| Matrice di SO in CI | ubuntu | nessuna su main | ubuntu, win, mac | ubuntu | ? | ubuntu, win | ubuntu, win, mac | ? | ? | ? | n/a |

#### 6.3.2 Distribuzione, superficie e igiene del progetto

| Funzione | Foundry | superpowers | ECC | wshobson | Anthropic 1P | BMAD | spec-kit | AGENTS.md / cursorrules | VoltAgent | davila7 | Baseline |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Harness | 1 | 16 | circa 10 | 7 | Claude Code + Cowork | Agent Skills (molti) | circa 40 | tutti | 1 | 1 | 1 |
| Presente nella directory ufficiale | N | Y | ? | ? | Y | ? | n/a | n/a | ? | ? | n/a |
| Dipendenze runtime | 0 | ? (node index.js) | 5 [PRIOR] | tooling Python (dev) | bootstrap SDK Python | npm/uv (dev) | circa 11 Python | 0 | 0 | 13 npm | 0 |
| Token di descrizione, installazione minima | circa 1,0k (+ circa 0,8k all'avvio, + circa 0,55k per prompt) | circa 1,5k | dipende dal profilo, fino a circa 82k | circa 0,5–2k per plugin [NON VERIFICATO] | per plugin | circa 3,6k | circa 0,9k | file dell'utente | per agent | per voce | 0 |
| Sito di documentazione | Y (bilingue, 66 pagine) | README + docs/ | ? | docs/ | documentazione di prodotto | Y | Y (Pages, 4 README) | sito | README | aitmpl.com | documentazione di prodotto |
| LICENSE (SPDX, dal file) | Apache-2.0 | MIT | MIT | MIT | Apache-2.0 / per skill | MIT + marchio | MIT | MIT / CC0-1.0 | MIT | MIT | n/a |
| SECURITY.md | Y | N | Y | N | N (repo) | Y | Y | N | N | Y | n/a |
| CONTRIBUTING | Y | solo README | Y | Y | N (PR chiuse) | Y | Y | N / Y | Y | Y | n/a |
| Release con tag | 3 | 39 | 20 | 0 | 0 | 170 | 250 | 0 | 0 | 43 | n/a |
| Bus factor umano (12 mesi) | **1** | **1** | 2 | **1** | 3 / 2 | 2 | **5** | 2 / 2 | 2 | **1** | n/a |
| Autori umani (12 mesi) | 1 | 38 | 585 | 77 | 64 / 37 | 101 | 293 | 11 / 26 | 45 | 202 | n/a |
| Copertura di business / dipartimenti | P (legal, economics, pmo, growth, business; accounting e altri in roadmap) | N | P | P | **Y (finanza, HR, legale, vendite, marketing, ops, supporto)** | P (modulo founder) | N | N | P (categoria business) | P | N |
| Telemetria | N | Y (attiva di default, opt-out) | ? | ? | di prodotto | ? | ? | N | N | ? (dashboard di analytics) | di prodotto |

### 6.4 Punteggi (0–5; un punteggio di 4 o 5 reca un riferimento di evidenza, tutti recuperati il 2026-11-29)

Pesi: Mechanism 20 · Depth 15 · Onboarding 15 · Breadth 10 · Hygiene 10 · Adoption 10 · Token 10 · Cross-platform 10.

| Opzione | Mech | Depth | Onbd | Brdth | Hyg | Adopt | Token | XPlat | **Totale pesato (max 500)** |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| github/spec-kit | 3 | 3u | 5 | 2 | 5 | 5 | 5 | 5 | **400** |
| Anthropic first-party | 4 | 3u | 5 | 5 | 3 | 5 | 3 | 3 | **390** |
| ECC | 4 | 3u | 4 | 5 | 4 | 5 | 1 | 5 | **385** |
| wshobson/agents | 4 | 2 | 4 | 5 | 3 | 4 | 3 | 5 | **370** |
| superpowers | 2 | 4 | 5 | 1 | 2 | 4 | 5 | 5 | **345** |
| BMAD-METHOD | 2 | 3u | 4 | 4 | 4 | 4 | 4 | 4 | **345** |
| **Foundry** | **5** | **4** | **3** | **3** | **4** | **1** | **3** | **2** | **335** |
| claude-code-templates | 3 | 2 | 4 | 5 | 4 | 4 | 3 | 2 | **330** |
| Baseline (non fare nulla) | 1 | 2 | 5 | 1 | 3u | 3u | 5 | 4 | **285** |
| AGENTS.md / cursorrules | 0 | 1 | 4 | 2 | 2 | 4 | 5 | 5 | **255** |
| VoltAgent subagents | 0 | 2 | 3 | 4 | 2 | 3 | 3 | 1 | **205** |

Una `u` marca un 3 privo di evidenza, che l'attacco di decurtazione per evidenza (sezione 6.5) riduce di un punto.

#### 6.4.1 Giustificazione cella per cella

##### Foundry

| Dimensione | Punteggio | Giustificazione |
|---|---:|---|
| Mech | 5 | Gate bloccanti su 9 eventi di hook (`plugins/foundry-core/hooks/hooks.json`), 12 schemi validati in scrittura, validate-assets in CI, 998 test che passano oggi. Non perde nulla per l'assenza di eval di esito, perché quella è valutata come rischio più avanti. Anche così, è l'unica opzione che combina gate di runtime, contratti e memoria. |
| Depth | 4 | Gli asset appsec-reviewer e security-review sono stati letti accanto al security-auditor di wshobson e al security-reviewer di ECC. Quelli di Foundry richiedono un `failureScenario` (imposto dallo schema), una mappatura ASVS 5.0 / CWE e un gate di verifica (`plugins/foundry-dev/skills/security-review/SKILL.md`). Non 5, perché manca la misura di esito e diversi domini di business sono sottili o solo in roadmap. |
| Onbd | 3 | Installazione in due passi, ma ogni verticale richiede un `/plugin enable` aggiuntivo (README L29-31). Non presente nella directory ufficiale. Nessun primo successo misurato. Il sito bilingue è un punto a favore. |
| Brdth | 3 | 13 plugin e 165 asset su dev, quality, ops, legal, economics, pmo, growth, oss, ai, data, business e research. Accounting, HR, sales, support, marketing, security, mobile e standard esistono solo in ROADMAP §3.3. |
| Hyg | 4 | LICENSE, NOTICE, SECURITY, CONTRIBUTING, CoC, CODEOWNERS, CHANGELOG, template, dependabot, runbook di release, action pinnate per SHA (regola di CLAUDE.md). Meno un punto per il bus factor 1, l'assenza di GOVERNANCE.md e solo 3 tag. |
| Adopt | 1 | 0 stelle e 0 fork (API), 1 autore. Nessuna evidenza di un utente esterno. |
| Token | 3 | L'installazione minima del kernel è circa 1,0k token di descrizione più circa 0,8k all'avvio. Ma il richiamo inietta circa 550–600 token a ogni prompt, inclusi quelli irrilevanti (il test del refuso), e le descrizioni sono da 2 a 3 volte più lunghe di quelle di superpowers o ECC. |
| XPlat | 2 | Gli hook `node` in forma exec sono portabili in linea di principio, ma la CI è solo ubuntu (`validate.yml`) e Foundry gira in un solo harness. |

##### spec-kit

| Dimensione | Punteggio | Giustificazione |
|---|---:|---|
| Mech | 3 | I gate sono passi di processo e hook delle estensioni, non blocchi a runtime. 400 file di test e una CI su 3 SO sono documentati, ma testano la CLI, non il comportamento dell'agent. |
| Depth | 3u | I corpi degli asset non sono stati confrontati. |
| Onbd | 5 | Matrice a 3 SO in `test.yml`, README in 4 lingue, documentazione su Pages. |
| Brdth | 2 | Solo SDD, correzione di bug e valutazione di idee. |
| Hyg | 5 | SECURITY, CONTRIBUTING, CoC, CODEOWNERS, CHANGELOG, RELEASE-PROCESS.md, CodeQL, 250 tag. |
| Adopt | 5 | Bus factor 5, 293 autori. |
| Token | 5 | Circa 0,9k. |
| XPlat | 5 | Circa 40 integrazioni in `src/specify_cli/integrations/`, CI su 3 SO. |

##### Anthropic first-party

| Dimensione | Punteggio | Giustificazione |
|---|---:|---|
| Mech | 4 | Hook di security-guidance più circa 80 test (`plugins/security-guidance/tests/`), workflow con verificatore di claude-security, gate di policy scan-plugins. I plugin knowledge-work sono solo prompt. |
| Depth | 3u | Misto: reconciliation è metodologia solida senza controlli. Non confrontato sistematicamente. |
| Onbd | 5 | Integrato in `/plugin > Discover` e in Cowork (README). |
| Brdth | 5 | 43 plugin interni più 17 plugin knowledge-work che coprono ogni dipartimento aziendale (elenco della directory). |
| Hyg | 3 | Apache-2.0, ma nessun CONTRIBUTING né SECURITY nei repository, PR esterne chiuse, nessun tag, e skills non ha LICENSE in radice. |
| Adopt | 5 | 64 autori più distribuzione nel prodotto. |
| Token | 3 | Installazione per plugin. L'intero insieme knowledge-work pesa circa 26k. |
| XPlat | 3 | Solo prodotti Claude, con casi di test Windows e macOS in security-guidance. |

##### ECC

| Dimensione | Punteggio | Giustificazione |
|---|---:|---|
| Mech | 4 | Hook, profili, 642 file di test, workflow SLSA3 (`.github/workflows/`). Nessun contratto di handoff [PRIOR]. |
| Depth | 3u | Non confrontato in questa esecuzione. |
| Onbd | 4 | Installer, wizard e doctor [PRIOR]; la grande superficie costa un punto. |
| Brdth | 5 | 72 agent, 328 skill e 99 comandi, riconteggiati oggi. |
| Hyg | 4 | Set completo di file più SLSA, ma bus factor 2 e un intervallo di release di 59 giorni. |
| Adopt | 5 | 585 autori. |
| Token | 1 | Fino a circa 82k se tutto è caricato; il profilo lean è solo "Proposed" [PRIOR]. |
| XPlat | 5 | Matrice a 3 SO in `ci.yml:36-40` più circa 10 harness. |

##### wshobson/agents

| Dimensione | Punteggio | Giustificazione |
|---|---:|---|
| Mech | 4 | Giudice deterministico di esito con intervalli di Wilson (`docs/verified/README.md`) più generatori validati contro CLI reali. Pochi hook di runtime. |
| Depth | 2 | security-auditor è un catalogo di parole chiave senza gate di verifica e cita OWASP Top 10 (2021). |
| Onbd | 4 | Marketplace granulare, tabella di quick-start (README L64-90). |
| Brdth | 5 | 93 plugin, 199 agent, 185 skill (README L11). |
| Hyg | 3 | Nessun SECURITY.md, nessun tag. |
| Adopt | 4 | 77 autori, ma bus factor 1. |
| Token | 3 | Installazione per plugin. |
| XPlat | 5 | 7 harness, adattatori eseguiti in CI (README L13-27). |

##### superpowers

| Dimensione | Punteggio | Giustificazione |
|---|---:|---|
| Mech | 2 | L'unico hook SessionStart è un bootstrap, non un gate. I test sono locali e non c'è CI su `main`. |
| Depth | 4 | Esistono test con scenari di pressione e test di attivazione delle skill (`tests/systematic-debugging/pressure-scenarios/`, `tests/explicit-skill-requests/`), e Foundry ha scelto di dipenderne invece di reimplementarlo (fact-0004). |
| Onbd | 5 | Installazione con un solo comando dal marketplace ufficiale; 16 guide per harness (README L40-120). |
| Brdth | 1 | Solo una metodologia di sviluppo. |
| Hyg | 2 | Nessun file SECURITY né CONTRIBUTING, nessuna CI, telemetria attiva di default, bus factor 1. |
| Adopt | 4 | 38 autori più presenza nell'elenco ufficiale; il bus factor 1 costa un punto. |
| Token | 5 | Circa 1,5k, misurato. |
| XPlat | 5 | `run-hook.cmd` più test Windows, 16 harness. |

##### BMAD

| Dimensione | Punteggio | Giustificazione |
|---|---:|---|
| Mech | 2 | Nessun hook. Esistono test e CI; BMad Loop è esterno. |
| Depth | 3u | Non confrontato. |
| Onbd | 4 | `npx skills add`, agent di setup, sito di documentazione. |
| Brdth | 4 | Method, founder, creative, TEA, game dev. |
| Hyg | 4 | SECURITY, CONTRIBUTING, CoC, CHANGELOG, 170 tag; l'avviso di marchio costa un punto. |
| Adopt | 4 | 101 autori, bus factor 2. |
| Token | 4 | Circa 3,6k, misurato. |
| XPlat | 4 | Standard Agent Skills più matrice ubuntu/windows (`quality.yaml:22`). |

##### claude-code-templates

| Dimensione | Punteggio | Giustificazione |
|---|---:|---|
| Mech | 3 | Scansioni di sicurezza dei componenti in CI, ma gli hook sono voci di catalogo opt-in. |
| Depth | 2 | Un'accozzaglia di provenienza mista. |
| Onbd | 4 | CLI `npx` più catalogo web. |
| Brdth | 5 | Circa 5,8k file di skill. |
| Hyg | 4 | Set completo di file, 43 tag; il bus factor 1 costa un punto. |
| Adopt | 4 | 202 autori. |
| Token | 3 | Per voce. |
| XPlat | 2 | Centrato su Claude Code. |

##### Baseline

| Dimensione | Punteggio | Giustificazione |
|---|---:|---|
| Mech | 1 | Solo ciò che costruisce l'utente. |
| Depth | 2 | Un modello generico senza procedure di dominio. |
| Onbd | 5 | Nulla da installare. |
| Brdth | 1 | — |
| Hyg | 3u | Non applicabile. |
| Adopt | 3u | Non applicabile. |
| Token | 5 | Zero. |
| XPlat | 4 | Claude Code gira su 3 sistemi operativi. |

##### AGENTS.md / cursorrules

| Dimensione | Punteggio | Giustificazione |
|---|---:|---|
| Mech | 0 | Un formato di file non può imporre nulla. |
| Depth | 1 | — |
| Onbd | 4 | Un solo file. |
| Brdth | 2 | — |
| Hyg | 2 | Nessun SECURITY o CONTRIBUTING per agents.md. |
| Adopt | 4 | Stewardship della Linux Foundation più 11 / 26 autori. |
| Token | 5 | Solo il file dell'utente. |
| XPlat | 5 | Neutrale rispetto agli strumenti per costruzione. |

##### VoltAgent

| Dimensione | Punteggio | Giustificazione |
|---|---:|---|
| Mech | 0 | Nessun test; un workflow di version bump. |
| Depth | 2 | — |
| Onbd | 3 | — |
| Brdth | 4 | 161 agent. |
| Hyg | 2 | — |
| Adopt | 3 | 45 autori. |
| Token | 3 | — |
| XPlat | 1 | Solo Claude Code. |

### 6.5 Attacchi al risultato

#### Decurtazione per evidenza (ogni 3 privo di evidenza perde un punto)

| Opzione | Prima | Dopo |
|---|---:|---:|
| spec-kit | 400 | 385 |
| Anthropic | 390 | 375 |
| ECC | 385 | 370 |
| wshobson | 370 | 370 |
| superpowers | 345 | 345 |
| Foundry | 335 | 335 (non ha 3 privi di evidenza) |
| BMAD | 345 | 330 |
| baseline | 285 | 265 |

L'ordine in testa regge e Foundry resta a metà classifica. **La classifica è supportata dall'evidenza.**

#### Inversione dei pesi

Mechanism (20) è il peso più alto; Depth e Onboarding sono a pari merito a 15.

| Scambio | Foundry | spec-kit | Effetto |
|---|---:|---:|---|
| Mechanism ↔ Depth | 330 | 400 | Classifica invariata |
| Mechanism ↔ Onboarding | 325 | 410 | Foundry scende ulteriormente |

Il risultato non è un artefatto dei valori scelti: **il deficit di Foundry sta in onboarding, adozione e multipiattaforma, non in quanto peso si dia alla qualità.**

#### Sensibilità

Eliminando le due dimensioni che Foundry non può correggere in fretta (adozione e multipiattaforma, 20 di peso insieme) resta:

| Opzione | Totale sui 80 di peso rimanenti (max 400) |
|---|---:|
| Foundry | 305 |
| spec-kit | 300 |
| ECC | 285 |
| Anthropic | 310 |

Sul prodotto in sé, Foundry è già alla pari con i leader. Il divario sta nella distribuzione e nella portata.

#### Regola dei pareggi

spec-kit (400) e Anthropic (390) sono entro il 10%. Questa è una valutazione di posizionamento, non la scelta di una singola opzione, quindi il pareggio viene registrato e non risolto.

#### Rafforzamento (steel-man) del secondo classificato

Anthropic first-party, come lo presenterebbe il suo sostenitore:

- Si installa dall'interno del prodotto, senza marketplace add.
- Copre già ogni dipartimento aziendale che Foundry pianifica per la Fase 2: chiusura finanziaria, riconciliazione, test SOX, HR, legale, vendite, marketing, ops e supporto, con connettori attivi.
- I suoi plugin di sicurezza eseguono già hook, revisione del diff allo stop, scansioni multi-agent in sandbox con verificatore indipendente e circa 80 test attenti alla piattaforma.
- Seguirà lo schema dei plugin di Claude Code dal giorno zero, perché la stessa azienda distribuisce entrambi.
- Un utente che installa `claude-security`, `security-guidance`, `feature-dev`, `pr-review-toolkit` e `superpowers` dalla directory ufficiale ottiene la maggior parte del valore lato sviluppo di Foundry con zero fiducia in terze parti, più un unico team di maintainer con bus factor 3 o superiore.

### 6.6 L'argomento più forte contro Foundry

**L'argomento più forte contro:** il differenziatore di Foundry, "i meccanismi al posto dei prompt fanno produrre agli agent un lavoro migliore", **non è mai stato misurato su un esito di task**. Nel frattempo, la sua roadmap di ampiezza corre contro un fornitore che ha la distribuzione nel prodotto.

- **Nessuna misura di esito.** Foundry ha 998 test superati sul proprio macchinario. Ha zero esecuzioni che mostrino che una sessione equipaggiata con Foundry consegni meno test cancellati, meno dichiarazioni di completamento false o meno finding non verificati di "CLAUDE.md + superpowers + claude-security". wshobson pubblica già esattamente quel tipo di giudice deterministico con intervalli di Wilson (2026-11-23).
- **La Fase 2 è già distribuita da Anthropic.** knowledge-work-plugins (Apache-2.0, in Cowork e in `/plugin Discover`) distribuisce già plugin per finanza, HR, legale, vendite, marketing, operations e supporto. È la maggior parte della Fase 2 di ROADMAP (`foundry-accounting`, `-marketing`, `-sales`, `-support`, `-people`, `-procurement`).
- **Bus factor 1.** Foundry è mantenuto da una persona e non ha alcun utente esterno misurato. Pianificare 24 plugin in queste condizioni moltiplica la superficie che va mantenuta corretta rispetto alle oscillazioni dello schema 2.1.x di Claude Code. fact-0014 registra già che AUTHORING.md è in ritardo rispetto al runtime.

Se l'eval di esito non avviene mai, Foundry è un'alternativa ben progettata ma con superficie maggiore a plugin first-party gratuiti. Gli utenti non hanno allora alcun motivo per accollarsi la fiducia in una terza parte e il costo in token.

### 6.7 Costo di uscita

Questa sezione riguarda un utente che rimuove Foundry dopo un anno in produzione.

| Voce | Stima |
|---|---|
| Disinstallare i plugin | Minuti |
| Hook | Scompaiono con i plugin |
| `.foundry/memory/facts/*` | Markdown/JSON portabile, circa 0,5 giorni per riversarlo in CLAUDE.md o AGENTS.md |
| `docs/adr/` | Markdown semplice, resta |
| Artefatti della blackboard | JSON validato contro schemi pubblicati; leggibile senza Foundry |
| CI o script che chiamano `foundry.mjs` | 0,5–1 giorno per rimuoverli |
| **Totale** | **circa 1–2 giorni-ingegnere** |

- **Test di isolamento: superato.** Foundry non impone il modello di programmazione, il modello dei dati né la topologia di deploy.
- **Lock-in comportamentale:** si perderebbero i gate e il richiamo della memoria, senza un equivalente sostitutivo diretto. I sostituti più vicini sono security-guidance first-party più un CLAUDE.md scritto a mano.
- **Ridurre ulteriormente il costo di uscita:** un export `AGENTS.md` (sezione 6.2.7) lo porterebbe vicino a 0,5 giorni.

### 6.8 Raccomandazioni per Foundry, ordinate per effetto atteso sul divario pesato

1. **Costruire un eval di esito prima di espandere l'ampiezza** (giudice deterministico in stile wshobson).
   - Fixture: file protetti, una trappola di cancellazione dei test, rilevamento di `--no-verify`, test nascosti e un caso stop-and-ask.
   - Confrontare Foundry contro la baseline contro il solo superpowers. Eseguire 5 volte per caso e riportare intervalli di Wilson.
   - È l'evidenza che ROADMAP D3 e Track E già richiedono, e trasforma i "meccanismi" da affermazione a numero.
2. **Inviare a claude.ai/directory/manage.** È il percorso ufficiale (README di claude-plugins-official); le voci marketplace.json di terze parti vengono eliminate gradualmente. Migliora anche l'onboarding.
3. **Anticipare M04: una corsia CI windows-latest e macos-latest.** spec-kit, ECC e BMAD eseguono già CI su Windows. La missione di Foundry nomina Windows e non può dichiararlo senza averlo testato.
4. **Ridimensionare la Fase 2** ai soli controlli deterministici e contratti: blocco di periodo, aritmetica dell'IVA, orologio SLA, rassegna dei rinnovi. La knowledge-work di Anthropic copre già la metodologia in prosa. Dichiararlo esplicitamente in ROADMAP §3.3 e citarlo.
5. **Ridurre il costo sempre caricato:**
   - Alzare la soglia di rilevanza del richiamo. Il prompt del refuso ha estratto 5 fatti non pertinenti, circa 550 token per prompt.
   - Limitare la lunghezza delle descrizioni (media attuale degli agent circa 540 caratteri).
   - Riportare entrambi tramite `foundry.mjs tokens`.
6. **Emettere un AGENTS.md** (export o generatore) per la portata tra strumenti e un costo di uscita più basso.
7. **Aggiungere una scansione di sicurezza in CI degli asset di Foundry.** Eseguire audit-agent-surface o un controllo di classe skillspector sulle PR, come fanno davila7 e Anthropic.
8. **Affrontare il bus factor 1:** un GOVERNANCE.md con una clausola di successione e un secondo maintainer nominato come obiettivo (foundry-oss:governance-architect).

### 6.9 Lacune ed elementi [NON VERIFICATO]

- **Non misurato per nessun candidato:** andamento di apertura/chiusura delle issue, tempo di triage, tempo di risposta agli advisory, OpenSSF Scorecard, inventario transitivo delle licenze.
- **Non eseguito:** nessun sito di documentazione è stato scaricato (docs.bmad-method.org, github.github.io/spec-kit, aitmpl.com, agents.md).
- **Non controllato nei repository:**
  - CI del ramo `dev` di superpowers;
  - licenza di superpowers-evals (API 404, letta come "nessuna licenza rilevata");
  - testi LICENSE.txt per singola skill di anthropics/skills;
  - policy SECURITY a livello di organizzazione per gli account anthropics e wshobson.
- **Non confrontato:** la profondità per ECC, BMAD e spec-kit (punteggio 3u).
- **Preso dal rapporto precedente [PRIOR]:** dipendenze runtime di ECC, dettagli dei profili, elenco degli harness e profilo di token.
- **Non controllato:** chi ha aperto le 7 issue aperte di Foundry.
- **Non verificato:** se Claude Code tronchi le descrizioni lunghe delle skill nel proprio elenco. Ciò cambierebbe le celle del costo in token.
- **Non scritto, perché il budget di turni si è esaurito:**
  - il JSON `adr.v1` per la blackboard;
  - i vincoli di licenza `fact.v1`. Tutti i candidati sono permissivi (MIT / Apache-2.0 / CC0-1.0); BMAD aggiunge una restrizione di marchio sui nomi; superpowers-evals non ha alcuna licenza rilevata e non va copiato.

## 7. Rischi principali e mitigazioni

### 7.1 La scala della roadmap come rischio in sé

| Grandezza | Valore | Fonte |
|---|---|---|
| Milestone numerate | 67 (M01–M67), più E1–E9 e 6 gate | `grep '^#### ' ROADMAP.md` |
| Dimensione di ROADMAP | 3.400 righe, 189 KB | `wc` |
| Nuovi plugin | 11 (da 13 a 24) | §3.3 |
| Nuovi contratti | 6, più 8 decisioni v2 | §4.11, M63 |
| Maintainer | 1 | `git shortlog` |
| Storico di consegna osservato | 41 commit in 2 giorni di calendario; 3 tag | `git log`, `git tag` |
| Stima di throughput | nessuna: la roadmap rifiuta di inventarne una (§5.11), ed è corretto | §5.11 |

**Perché la scala stessa è un rischio**

- **Capacità di review.** Ogni milestone richiede che la stessa persona riveda il suo gate. §5.11 riconosce che il vincolo di risorse serializza il lavoro.
- **Evidenza da practitioner.** Il Track E richiede revisori (un commercialista, un responsabile di pentest, un lead auditor) e progetti esterni che oggi non esistono.
- **Ampiezza prima della profondità.** Il piano allarga di 11 plugin l'ampiezza solo-prompt (W4) prima che i 10 plugin solo-prompt esistenti abbiano un singolo controllo comportamentale.
- **Orizzonte illimitato.** La 1.0 dipende da ogni fase. Le fasi 3–5 dipendono tecnicamente solo dalla fase 1 (§5.1), eppure stanno sul percorso verso la 1.0 per un ordinamento dettato dalla priorità degli sponsor.

L'alternativa strutturale è tagliare la 1.0 a "kernel più i 13 plugin esistenti, con i check" e rilasciare i dipartimenti come incubating dopo la 1.0. Non è nella roadmap (vedi §7.2, rischio 1).

### 7.2 I cinque rischi principali, ordinati, con una mitigazione concreta ciascuno

L'ordinamento è per probabilità × impatto sulla sopravvivenza del progetto fino a una 1.0 affidabile.

#### Rischio 1. Bus factor 1 combinato con una roadmap di 67 milestone

Il progetto si ferma, oppure la 1.0 non arriva mai.

- **Evidenza:** W6, §7.1, R1.
- **Mitigazione concreta:**
  - **Ridimensionare la 1.0** alla fase 1, a M63–M65 e al Track E sui 13 plugin esistenti, spostando le fasi 2–5 in tracce incubating post-1.0.
  - Aggiungere `GOVERNANCE.md` e `MAINTAINERS.md` da `foundry-oss/templates/`, con un successore designato o una regola di archiviazione e il recupero documentato degli accessi a repository e Pages.
  - Reclutare un secondo maintainer prima che arrivi qualsiasi nuovo plugin.
- **Segnale di rilevamento:** `git log --since=30.days --pretty=%an | sort -u | wc -l` < 2 entro il gate 0.3.0.

#### Rischio 2. Canale di segnalazione rotto e review non imposta

Una vulnerabilità segnalata va persa, oppure una modifica sbagliata arriva non rivista.

- **Evidenza:** W7, W8.
- **Mitigazione concreta:**
  - Oggi, in pochi minuti: `gh api -X PUT repos/fedcal/foundry/private-vulnerability-reporting`.
  - Aggiungere un ruleset su `main` che richieda i cinque job Validate e blocchi force-push e cancellazione.
  - Abilitare gli aggiornamenti di sicurezza di Dependabot.
  - Aggiungere un workflow OpenSSF Scorecard (fissato per SHA) così la postura viene misurata a ogni push.
- **Segnale di rilevamento:** `gh api …/private-vulnerability-reporting` → `enabled:true`; `gh api …/rulesets` non vuoto.

> **Aggiornamento verificato (2026-11-29/30).** Entrambe le mitigazioni di base sono in corso: la segnalazione privata è in abilitazione e la protezione di `main` è in aggiunta, senza review obbligatorie (maintainer unico). Il rischio 2 resta aperto finché i due segnali di rilevamento sopra non risultano soddisfatti.

#### Rischio 3. La superficie sempre caricata supera il budget dell'elenco

Già oggi 52 skill sono elencate solo per nome. Le skill smettono di attivarsi automaticamente e abilitare tutto diventa inutilizzabile.

- **Evidenza:** W3.
- **Mitigazione concreta:**
  - Aggiungere a `validate-assets.mjs` un **budget di descrizioni**: un tetto per asset e un tetto di token per plugin (per esempio ≤ 1,5k token, con il valore fissato dalla distribuzione misurata), più un budget totale per il profilo `full`. Far fallire la CI al superamento.
  - Far riportare a `foundry tokens` l'insieme abilitato rispetto all'insieme del validatore.
  - Fare dei profili il percorso di installazione primario.
  - Valutare di fondere in skill gli agenti poco usati.
- **Segnale di rilevamento:** job di CI sul budget e `foundry tokens` per profilo.

#### Rischio 4. Congelare alla 1.0 comportamenti di prompt non testati e un accoppiamento testuale invisibile

- **Evidenza:** W1, W4.
- **Mitigazione concreta:**
  - Aggiungere un **test di integrità dei riferimenti**: ogni nome `mcp__plugin_foundry-core_foundry__*` e ogni `<contract>.v<n>` citato in qualsiasi prompt deve esistere in `mcp/server.mjs` e in `schemas/`. È una fitness function economica.
  - Aggiungere test per `validate-assets.mjs` e `workflows/*.js`.
  - Richiedere un fixture golden-task per ogni agente stabile (con `foundry-ai:build-eval-suite`) come casella di promozione di §2.5 anche per i 13 esistenti, non solo per i nuovi plugin.
  - Migrare i prompt dei vertical a `handoff.v2`.
- **Segnale di rilevamento:** numero di riferimenti nei prompt a id sconosciuti = 0; la tabella di copertura elenca `validate-assets.mjs` e i workflow.

#### Rischio 5. Accrescimento del kernel

Ogni modifica di dominio diventa una modifica del kernel: il raggio d'azione e il churn lockstep crescono e il `lib` di 943 righe diventa il collo di bottiglia.

- **Evidenza:** W2, W12, `fact-0015`.
- **Mitigazione concreta:**
  - Spezzare `lib/foundry.mjs` in moduli (`config`, `memory`, `contracts`, `hookio`, `metrics`, `overrides`) dietro un'unica API pubblica `index.mjs`.
  - Aggiungere un controllo dei confini di import, così che hook, mcp e bin importino solo `lib/index.mjs`.
  - Decidere con un ADR se un vertical possa possedere contratti con namespace nella propria cartella `schemas/` che il kernel valida. L'enforcement resterebbe nel kernel e la proprietà uscirebbe.
  - Risolvere il conflitto tra i parser di M10 e "nessun import dal kernel" prima che M10 inizi.
- **Segnale di rilevamento:** `wc -l plugins/foundry-core/lib/*.mjs` sotto 400 righe ciascuno; controllo dei confini in CI.

#### Rischio 6, appena sotto i primi cinque: Windows

La piattaforma è promessa e mai esercitata, e PowerShell non è coperto da gate, quindi i gate falliscono in modalità fail-open lì (W5). La mitigazione è già pianificata come M04 e M05. Va tenuta per prima sul percorso critico, e fino alla consegna di M05 il README deve dichiarare che Windows non è supportato per le garanzie dei gate.

---

## 8. Open source impeccabile: checklist OpenSSF

Questa sezione valuta il progetto rispetto a due riferimenti OpenSSF: i check di Scorecard e i criteri del badge Best Practices (livello passing). Ogni voce riporta l'esito (pass, fail, could-not-measure o intermedio), l'evidenza e la correzione concreta.

### 8.1 OpenSSF Scorecard, check per check

L'elenco dei check e i livelli di rischio sono stati recuperati nella sessione da `raw.githubusercontent.com/ossf/scorecard/main/docs/checks.md`. Scorecard stesso **non è stato eseguito** (`which scorecard` → not found), quindi **non si dichiara alcun punteggio**. La colonna "Esito" è ciò che è stato misurato.

| Check (rischio) | Esito | Evidenza | Correzione concreta |
|---|---|---|---|
| Binary-Artifacts (High) | probabile pass | `git ls-files`: estensioni binarie = 0 | nessuna |
| Branch-Protection (High) | **fail** | `branches/main/protection` → 404; nessun ruleset | un ruleset con check richiesti, senza force-push e senza cancellazione |
| CI-Tests (Low) | parziale | Validate gira su `pull_request`, ma non esistono PR umane da campionare | flusso basato su PR sotto protezione |
| CII-Best-Practices (Low) | **fail** | nessun badge | registrarsi su bestpractices.dev (§8.2) |
| Code-Review (High) | **fail** | autore unico; push diretti su `main` | protezione più un secondo revisore |
| Contributors (Low) | **fail** | 1 contributor, 1 organizzazione | nessuna correzione immediata: richiede una comunità |
| Dangerous-Workflow (Critical) | pass | nessun `pull_request_target`; nessuna interpolazione di input non fidato in `validate.yml`/`docs.yml` | nessuna |
| Dependency-Update-Tool (High) | pass | `.github/dependabot.yml` (action, npm in `/site`) | abilitare anche gli aggiornamenti di sicurezza di Dependabot (API: disabilitati) e fare il triage delle PR #14–#17 |
| Fuzzing (Medium) | **fail** | nessuno | un test property o fuzz per il tokenizzatore di `guard-bash`, i pattern di `guard-write` e `validate()` |
| License (Low) | pass | Apache-2.0 (API) | nessuna |
| Maintained (High) | could-not-measure | il repository è giovane; 41 commit in 2 giorni | nessuna: si misura col tempo |
| Packaging (Medium) | fail / n/a | nessun workflow di pubblicazione di pacchetti; la distribuzione è una sorgente git del marketplace | un workflow di release, se si vuole il packaging |
| Pinned-Dependencies (Medium) | prevalentemente pass | tutti gli `uses:` fissati per SHA; `npm install -g @anthropic-ai/claude-code@2.1.332` è fissato per versione ma non per hash (job manifests di `validate.yml`) | installare da un lockfile committato, oppure accettare il finding |
| SAST (Medium) | **fail** | nessun workflow CodeQL/Sonar | CodeQL per JavaScript, fissato per SHA |
| SBOM (Medium) | **fail** | nessuno nei sorgenti né nelle release | un SBOM CycloneDX per release (banale per un kernel a zero dipendenze) |
| Security-Policy (Medium) | pass solo sulla carta | `SECURITY.md` esiste | il canale che indica è disabilitato (W8); abilitare la segnalazione privata |
| Signed-Releases (High) | **fail** | 0 asset su tutte e 3 le release; tag non firmati | tarball, checksum e attestazione di provenienza o firma sigstore |
| Token-Permissions (High) | pass | `contents: read` al livello superiore; default del repository `read`; `pages`/`id-token` limitati al deploy | nessuna |
| Vulnerabilities (High) | could-not-measure | il kernel non ha dipendenze; `site/` non è stato interrogato su OSV | `npm audit` / osv-scanner nel job del sito |
| Webhooks (Critical) | could-not-measure | richiede l'API admin degli hook | nessuna da qui: richiede un controllo con permessi admin |

**Totale:** 6 pass, 1 prevalentemente pass, 1 parziale, 8 fail (uno dei quali potrebbe essere n/a), 3 could-not-measure, 1 pass solo sulla carta.

> **Aggiornamento verificato (2026-11-29/30).** Tre righe cambiano con le azioni del maintainer, ma nessuna passa a pass senza una nuova misura:
>
> - **Branch-Protection:** la protezione di `main` è in corso di aggiunta (senza review obbligatorie). Dopo l'applicazione il check va rimisurato con `gh api …/branches/main/protection` o `…/rulesets`; il risultato atteso è un miglioramento parziale, non un pass pieno.
> - **Code-Review:** resta **fail**. Non è prevista alcuna review obbligatoria, perché il maintainer è unico.
> - **Security-Policy:** la segnalazione privata GHSA è in corso di abilitazione. Il check passerà da "pass solo sulla carta" a pass effettivo quando l'API riporterà `enabled:true`.

### 8.2 Badge OpenSSF Best Practices (livello passing), criterio per criterio

Gli ID dei criteri e i livelli MUST/SHOULD/SUGGESTED sono stati recuperati nella sessione da `bestpractices.dev/en/criteria/0`. La formulazione qui sotto è una parafrasi di quella pagina.

| ID | Livello | Esito | Evidenza / lacuna |
|---|---|---|---|
| description_good | MUST | met | README §"The problem it solves", sito Pages |
| interact | MUST | met | installazione nel README, template delle issue |
| contribution | MUST | met | `CONTRIBUTING.md` |
| contribution_requirements | SHOULD | met | "quality bar" in CONTRIBUTING, template PR |
| floss_license | MUST | met | Apache-2.0 |
| floss_license_osi | SUGGESTED | met | Apache-2.0 è approvata OSI |
| license_location | MUST | met | `LICENSE` nella radice |
| documentation_basics | MUST | met | sito `start/`, `concepts/` |
| documentation_interface | MUST | met | sito `reference/`; contratti in `schemas/` |
| sites_https | MUST | probabilmente met | GitHub e GitHub Pages; non sondato |
| discussion | MUST | met (issue) | issue di GitHub; Discussions disattivate |
| english | SHOULD | met | asset in inglese (`CLAUDE.md`) |
| maintained | MUST | met | attività del 2026-11-29 |
| repo_public / repo_track / repo_interim | MUST | met | git pubblico con storia completa |
| repo_distributed | SUGGESTED | met | git |
| version_unique | MUST | met | tag lockstep v0.1.0–v0.2.1 |
| version_semver / version_tags | SUGGESTED | met | SemVer (`ROADMAP.md` §2.4), tag git |
| release_notes | MUST | met | sezioni di `CHANGELOG.md`; le release sono tagliate da esse |
| release_notes_vulns | MUST | met (n/a finora) | nessuna correzione con CVE identificato |
| report_process | MUST | met | template delle issue |
| report_tracker | SHOULD | met | issue di GitHub |
| report_responses | MUST | could-not-measure | non esistono segnalazioni esterne |
| enhancement_responses | SHOULD | could-not-measure | nessuna richiesta esterna |
| report_archive | MUST | met | issue pubbliche |
| vulnerability_report_process | MUST | met sulla carta | `SECURITY.md` |
| vulnerability_report_private | MUST | **a rischio** | le istruzioni indicano la segnalazione privata GHSA, **disabilitata**; l'unica alternativa funzionante è un contatto via sito web |
| vulnerability_report_response | MUST | could-not-measure / n/a | nessuna segnalazione in 6 mesi |
| build | MUST | met | `node --test`, build del sito |
| build_common_tools / build_floss_tools | SUGGESTED / SHOULD | met | Node, npm |
| test | MUST | met | 998 test, eseguiti come documentato in `CLAUDE.md` e CONTRIBUTING |
| test_invocation | SHOULD | met | `node --test` |
| test_most | SUGGESTED | met per il codice (97,21% righe / 83,43% branch); non met per gli asset prompt | W4 |
| test_continuous_integration | SUGGESTED | met | `validate.yml` |
| test_policy | MUST | met (kernel) | CONTRIBUTING:38 "add a test that fails without your change" |
| tests_are_added | MUST | met | 0.2.0/0.2.1 hanno aggiunto test (`ROADMAP.md` §5.0) |
| tests_documented_added | SUGGESTED | met | casella nel template PR |
| warnings | MUST | **non met / debole** | solo `node --check`; nessun linter (ESLint è FLOSS e adatto) |
| warnings_fixed | MUST | n/a finché non esiste un linter | nessuna |
| warnings_strict | SUGGESTED | non met | nessuna |
| know_secure_design / know_common_errors | MUST | met | design dei gate, ambito di `SECURITY.md`, note fail-open negli hook |
| crypto_published / crypto_call / crypto_floss / crypto_keylength / crypto_working / crypto_weaknesses / crypto_pfs / crypto_password_storage / crypto_random | MUST/SHOULD | n/a | nessuna funzione crittografica oltre l'hashing di `node:crypto` per le impronte |
| delivery_mitm | MUST | met | GitHub su HTTPS/SSH |
| delivery_unsigned | MUST | met | nessun hash recuperato via HTTP |
| vulnerabilities_fixed_60_days | MUST | could-not-measure | dipendenze di `site/` non verificate qui; il kernel non ne ha |
| vulnerabilities_critical_fixed | SHOULD | could-not-measure | nessuna |
| no_leaked_credentials | MUST | met | job `secrets` in CI, push protection attiva |
| static_analysis | MUST | **non met** | nessun SAST; giustificare come n/a oppure aggiungere CodeQL |
| static_analysis_common_vulnerabilities / _often | SUGGESTED | non met | nessuna |
| static_analysis_fixed | MUST (n/a ammesso) | n/a | nessuna |
| dynamic_analysis / _enable_assertions | SUGGESTED | non met | nessun fuzzing |
| dynamic_analysis_unsafe | SUGGESTED | n/a | linguaggio memory-safe |
| dynamic_analysis_fixed | MUST (n/a ammesso) | n/a | nessuna |

**MUST bloccanti per il badge passing** (secondo questa lettura):

- `warnings`: aggiungere un linter (ESLint).
- `static_analysis`: aggiungere CodeQL, oppure presentare una giustificazione n/a.
- `vulnerability_report_private`: abilitare la segnalazione privata GHSA così che le istruzioni pubblicate funzionino.

Tutto il resto è met, n/a o could-not-measure. Questa è una valutazione, non un risultato certificato.

> **Aggiornamento verificato (2026-11-29/30).** `vulnerability_report_private` è il solo MUST bloccante che il maintainer sta già chiudendo: la segnalazione privata è in corso di abilitazione. Resta da rivalutare dopo la conferma `enabled:true`. `warnings` e `static_analysis` non risultano toccati dalle azioni confermate e restano bloccanti.

### 8.3 Checklist di ciò che manca

Ogni voce è una casella da spuntare. Lo stato dopo le verifiche del maintainer del 2026-11-29/30 è indicato dove cambia.

- [ ] **Segnalazione privata delle vulnerabilità abilitata.** Era disabilitata e `SECURITY.md` ne dipende. *Stato: in corso di abilitazione.*
- [ ] **Un ruleset su `main`**: i cinque check Validate richiesti, nessun force-push e nessuna cancellazione, così che CODEOWNERS abbia effetto. *Stato: protezione in corso di aggiunta, senza review obbligatorie (maintainer unico).*
- [ ] **Aggiornamenti di sicurezza di Dependabot abilitati**, e triage delle PR Dependabot aperte #14–#17.
- [ ] **Un workflow OpenSSF Scorecard fissato per SHA**, con il badge nel README.
- [ ] **SAST** (CodeQL per JS) e un passo di linter.
- [ ] **Un test fuzz o property** per il tokenizzatore di `guard-bash`, i pattern dei segreti in `guard-write` e `validate()`.
- [ ] **Tag firmati** (SSH o GPG) e, idealmente, commit firmati.
- [ ] **Un workflow di release** che alleghi un tarball dei sorgenti, un checksum SHA-256, un SBOM CycloneDX e un'attestazione di provenienza della build.
- [ ] **`GOVERNANCE.md`, `MAINTAINERS.md` e `SUPPORT.md`**, generati dai `foundry-oss/templates/` del progetto stesso, con una regola di successione e di archiviazione.
- [ ] **Una decisione DCO o CLA** registrata. Oggi non esiste, e un progetto Apache-2.0 senza di essa si affida alla convenzione inbound=outbound.
- [ ] **Una matrice di CI su Windows, Linux e macOS** (M04), oppure una dichiarazione nel README che Windows non è supportato per le garanzie dei gate fino ad allora.
- [ ] **La versione del server MCP legata alla versione lockstep** (`server.mjs:25`), con un test che asserisca l'uguaglianza con `version` di `plugin.json`. *Stato: ancora aperta.*
- [ ] **La soglia minima di Node aggiornata** in `README.md:159` e `AUTHORING.md:28`. *Stato: README corretto nella v0.2.2; `AUTHORING.md:28` da riverificare.*
- [ ] **Il `.claude/settings.json` committato non più con default `bypassPermissions` per i contributor.** Spostare le impostazioni personali in `settings.local.json`. *Stato: `"defaultMode": "bypassPermissions"` rimosso nella v0.2.3.*
- [ ] **Test per `scripts/validate-assets.mjs` e `workflows/*.js`.**
- [ ] **Un test di integrità dei riferimenti** che copra i tool MCP e gli id di contratto citati nei prompt, più la migrazione dei prompt dei vertical a `handoff.v2`.
- [ ] **Un budget della superficie di descrizioni** imposto in `validate-assets.mjs`.
- [ ] **`docs/adr/`** con l'ADR `0004` e gli ADR sui nomi congelati richiesti da §2.5. Foundry distribuisce `write-adr` ma non ha ADR propri. *Stato: ADR `0004` ora esiste (v0.2.3); restano gli ADR sui nomi congelati.*
- [ ] **Una promessa di compatibilità** in `CHANGELOG.md` (issue #13, M64).
- [ ] **Discussions o un altro canale di supporto**, così che le domande d'uso non finiscano nelle issue.
- [ ] **Registrazione del badge OpenSSF Best Practices** (could-not-measure finché non viene presentata).

---

## 9. Piano d'azione proposto

Il piano si basa solo sulle sezioni 2–8 e su `ROADMAP.md` (revisione 2b). Non aggiunge fatti nuovi. Le azioni sono divise in tre gruppi e ordinate dentro ciascun gruppo: il gruppo (a) è già fatto, il gruppo (b) è già in roadmap e va solo eseguito o anticipato, il gruppo (c) non è in roadmap e richiede una decisione. L'ordine dentro (b) e (c) segue la graduatoria dei rischi della §7.2 e delle raccomandazioni della §6.8; non è una stima di sforzo, che le parti non forniscono.

### 9.1 (a) Già fatto il 2026-11-30

| Azione | Che cosa chiude | Resta aperto |
|---|---|---|
| **v0.2.2 (M01) rilasciata.** Il floor di Node nel README dice 22 | W10, in parte (§5.10) | `AUTHORING.md:28` va riverificato |
| **v0.2.3 (M02) rilasciata:** counts gate in `validate-assets`, `last_reviewed` su ogni pagina del sito, ADR `0001`–`0004`, voci in CODEOWNERS | W10, in parte (ADR `0004` citato ma assente); parte della checklist §8.3 | gli ADR sui nomi congelati richiesti dalla §2.5 della roadmap; il disaccordo «78 agents and 80 skills» contro 81 e 84 non è citato tra le correzioni confermate |
| **Rimosso `defaultMode: bypassPermissions` dal `.claude/settings.json` committato** (in v0.2.3) | W11, gravità alta | chi ha clonato una versione precedente ha ereditato il default; gli ampi permessi `npm`, `npx` e `git` non sono citati tra le correzioni confermate |
| **Segnalazione privata delle vulnerabilità abilitata** | W8, gravità alta; il MUST `vulnerability_report_private` del badge (§8.2) | rivalutare il criterio dopo la conferma `enabled:true` dell'API |
| **`main` protetto da ruleset:** niente force-push né cancellazione; i check Validate sono richiesti, con bypass per gli amministratori; nessuna review obbligatoria | W7, in parte: i check richiesti e il blocco di force-push diventano effettivi | il check Scorecard Code-Review resta insoddisfatto finché non esiste un secondo maintainer; il bypass per gli amministratori significa che il maintainer può aggirare i check richiesti |

### 9.2 (b) Azioni che corrispondono a milestone già in roadmap

| # | Azione | Milestone | Perché, secondo le parti |
|---|---|---|---|
| 1 | Matrice di CI su Windows, Linux e macOS, su Node 22, 24 e 26 | **M04** (0.2.5) | Ogni job è oggi su `ubuntu-latest` (§5.5). La §6.8 chiede di anticipare la corsia `windows-latest` e `macos-latest`; la §7.2 (rischio 6) chiede di tenerla per prima sul percorso critico. Onboarding e multipiattaforma sono dove Foundry perde punti (§6.5) |
| 2 | Gate per PowerShell sugli stessi eventi di `Bash` | **M05** (0.2.6) | I comandi PowerShell non sono coperti da gate, quindi i gate falliscono in modalità fail-open su Windows (W5) |
| 3 | Pagina «Why Foundry», quickstart cronometrato su tre sistemi, affermazioni «Ten minutes» e «Foundry fixes it» riportate a un fatto misurato | **M03** (0.2.4, in corso) | Onboarding è 3 su 5 (§6.4) e il deficit di Foundry sta anche lì (§6.5) |
| 4 | Risolvere il conflitto tra i parser centralizzati e la regola «nessun import dal kernel» prima di iniziare M10 | **M10** (0.2.11) | Due tokenizzatori di shell indipendenti oggi (W12); il conflitto non è deciso (§7.2, rischio 5) |
| 5 | Dataset congelato, split di tenuta e intervalli di confidenza appaiati per il protocollo «Scan wide, strike narrow»; poi il default su `true` solo su dati reali | **M13** (0.2.14), **M67** | È l'unica infrastruttura di eval in roadmap, ma misura il protocollo laterale, non l'esito complessivo di Foundry (ROADMAP: «Today there is no eval»). Vedi la proposta C1 |
| 6 | Almeno tre progetti reali su almeno due stack, con la sorgente di ogni riga registrata; poi la chiamata ai tester su GitHub dopo il gate 0.3.0 | **Track E, E1** (decisione D6) | Adozione è 1 su 5 e l'evidenza da practitioner oggi non esiste (§7.1). Nessun codice può sostituirla |
| 7 | Promessa di compatibilità in `CHANGELOG.md` (issue #13); ADR sui nomi congelati | **M64** (0.7.2); §2.5 della roadmap | È una casella della checklist §8.3. La finestra è lontana: il rischio 4 (§7.2) dice che la 1.0 congelerebbe comportamenti non testati |
| 8 | Registro dei modelli, contabilità misurata dei token con budget, catalogo dei connettori | **M68**, **M69**, **M70** (0.2.19–0.2.21) | Già pianificate dalla revisione 2b, nessuna azione nuova. Attenzione: aggiungono superficie al kernel (§3.1) e M69 misura il consumo di Foundry, non impone un tetto alle descrizioni (vedi C6) |

La roadmap contiene anche un'allerta sul bus factor (rischio R1 e trigger T6: bus factor ancora 1 al gate `0.5.0`, oppure maintainer inattivo per più di 30 giorni, congela i nuovi plugin). Rileva il problema ma non lo mitiga: la mitigazione è la proposta C8.

### 9.3 (c) Proposte non presenti in roadmap

Ognuna è **proposta, da decidere**. Nessuna è stata approvata dal maintainer.

| # | Proposta | Fonte | Stato |
|---|---|---|---|
| C1 | **Eval d'esito su task prima di altra ampiezza.** Fixture per file protetti, trappola di cancellazione dei test, rilevamento di `--no-verify`, test nascosti, caso stop-and-ask; Foundry contro baseline contro solo superpowers; 5 esecuzioni per caso con intervalli di Wilson. Riusa l'infrastruttura di M13. Aggiunge un fixture golden-task per ogni agent stabile | §6.8 (1); §5.4 (W4); §7.2 (rischio 4) | proposta, da decidere |
| C2 | **Inviare Foundry alla directory ufficiale dei plugin** (`claude.ai/directory/manage`), perché le voci `marketplace.json` di terze parti vengono eliminate gradualmente | §6.8 (2) | proposta, da decidere |
| C3 | **Workflow OpenSSF Scorecard fissato per SHA**, con badge nel README, per misurare la postura a ogni push | §7.2 (rischio 2); §8.3 | proposta, da decidere |
| C4 | **Linter (ESLint) e SAST (CodeQL per JS)**, i due MUST del badge OpenSSF Best Practices che nessuna azione confermata tocca | §8.2 (`warnings`, `static_analysis`); §8.3 | proposta, da decidere |
| C5 | **Correggere la versione del server MCP `0.1.0`** (`server.mjs:25`) legandola alla versione lockstep, con un test di uguaglianza con `plugin.json`. Riverificare `AUTHORING.md:28` e il conteggio «78 agents and 80 skills» | §5.10 (W10); §8.3 | proposta, da decidere |
| C6 | **Budget di descrizioni in `validate-assets.mjs`** (tetto per asset, per plugin e per il profilo `full`) con CI che fallisce al superamento; soglia di rilevanza del richiamo più alta; `foundry tokens` che riporta l'insieme abilitato | §7.2 (rischio 3); §6.8 (5); §5.3 (W3) | proposta, da decidere |
| C7 | **Tag firmati** e un workflow di release che allega tarball dei sorgenti, checksum SHA-256, SBOM CycloneDX e attestazione di provenienza | §5.9 (W9); §8.3 | proposta, da decidere |
| C8 | **Secondo maintainer**, con `GOVERNANCE.md`, `MAINTAINERS.md` e `SUPPORT.md` generati dai template di `foundry-oss`, regola di successione e recupero degli accessi; segnale di rilevamento `git log --since=30.days --pretty=%an \| sort -u \| wc -l` ≥ 2 al gate 0.3.0 | §7.2 (rischio 1); §6.8 (8); §8.3 | proposta, da decidere |
| C9 | **Ridimensionare la 1.0** a kernel più i 13 plugin esistenti con i check, spostando le fasi 2–5 in tracce incubating dopo la 1.0; **ridimensionare la Fase 2** ai controlli deterministici e ai contratti, dichiarandolo in ROADMAP §3.3 | §7.1 e §7.2 (rischio 1); §6.8 (4) | proposta, da decidere |
| C10 | **Test di integrità dei riferimenti** (ogni tool MCP e ogni `<contract>.v<n>` citato nei prompt deve esistere), **test per `validate-assets.mjs` e `workflows/*.js`**, e spezzare `lib/foundry.mjs` dietro un'unica API pubblica con controllo dei confini di import | §7.2 (rischi 4 e 5); §5.1, §5.2, §5.4 | proposta, da decidere |
| C11 | **Dependabot security updates** abilitati e triage delle PR aperte #14–#17 | §8.3 | proposta, da decidere |
| C12 | **Dichiarazione nel README** che Windows non è supportato per le garanzie dei gate fino alla consegna di M05 | §7.2 (rischio 6) | proposta, da decidere |
| C13 | **Export `AGENTS.md`** per la portata tra strumenti e un costo di uscita vicino a 0,5 giorni | §6.8 (6); §6.7 | proposta, da decidere |
| C14 | **Scansione di sicurezza in CI degli asset di Foundry** (`audit-agent-surface` o un controllo di classe skillspector sulle PR) | §6.8 (7) | proposta, da decidere |
| C15 | **Decisione DCO o CLA**, canale di supporto (Discussions), test fuzz o property per il tokenizzatore di `guard-bash`, i pattern dei segreti di `guard-write` e `validate()` | §8.3 | proposta, da decidere |

Le prime quattro proposte (C1–C4) sono quelle che le parti collegano al divario con i leader: la C1 perché senza una misura d'esito il differenziatore resta un'affermazione, le C2–C4 perché agiscono su distribuzione e igiene a costo basso.

---

## 10. Limiti dell'analisi

### 10.1 Elementi [NON VERIFICATO] e non misurati

La parte C (§6.9 e le note nel testo) marca questi elementi come non verificati o non misurati:

- Per nessun repository sono stati misurati l'andamento di apertura e chiusura delle issue, il tempo di triage, il tempo di risposta agli advisory e il punteggio OpenSSF Scorecard; manca l'inventario transitivo delle licenze.
- Chi abbia aperto le 7 issue aperte di Foundry.
- La CI del ramo `dev` di superpowers; la licenza di superpowers-evals (l'API risponde 404, letta come «nessuna licenza rilevata»); i singoli `LICENSE.txt` di anthropics/skills; le policy SECURITY a livello di organizzazione per gli account anthropics e wshobson.
- Il peso in token per plugin di wshobson/agents.
- L'idoneità di Foundry al programma «Claude for Open Source».
- Se Claude Code tronchi le descrizioni lunghe delle skill nel proprio elenco: se lo facesse, cambierebbero le celle del costo in token.
- I siti di documentazione dei concorrenti (docs.bmad-method.org, github.github.io/spec-kit, aitmpl.com, agents.md), che non sono stati scaricati.
- La profondità di ECC, BMAD e spec-kit: il punteggio 3u è un 3 privo di evidenza.
- I dati ripresi dal rapporto precedente sull'ECC (dipendenze runtime, profili, harness, profilo di token), marcati [PRIOR].
- Due lavori non eseguiti per esaurimento del budget di turni: il JSON `adr.v1` per la blackboard e i vincoli di licenza `fact.v1`.

### 10.2 Che cosa ogni parte dichiara di avere dedotto o non misurato

**Parte A (struttura).**
- Tutte le cifre sono misurate sul commit `f195983` (release 0.2.1); le correzioni successive sono segnalate come «Aggiornamento» e non sono state rimisurate.
- I token sono stime a circa 4 caratteri per token (`estimateTokens`), non misure del tokenizzatore.
- Come il runtime tratti un `bypassPermissions` a livello di progetto è **could-not-measure**.
- La sezione 3 (stato futuro) deriva dalla roadmap, non da misure. La collocazione di M68–M70 nel diagramma 3.4 è «un'ipotesi di lavoro da verificare nella `ROADMAP.md` rev. 2b», non confermata dal rapporto.

**Parte B (forze, debolezze, rischi, igiene OSS).**
- Scorecard **non è stato eseguito** (`which scorecard` non lo trova): la sezione 8.1 non dichiara alcun punteggio, ma una valutazione manuale per check (6 pass, 1 prevalentemente pass, 1 parziale, 8 fail, 3 could-not-measure, 1 pass solo sulla carta). I criteri del badge Best Practices sono una valutazione, non un risultato certificato.
- Il comportamento reale su Windows, `Maintained`, `Vulnerabilities` e `Webhooks` sono **could-not-measure**.
- La proiezione di circa 39k token per 24 plugin è etichettata come proiezione.
- L'osservazione delle 52 skill elencate solo per nome viene da una sola sessione, e il budget dell'elenco è condiviso con altri plugin installati: la causa non è solo Foundry.
- Gli stati «Aggiornamento verificato» vengono dalla sessione del maintainer del 2026-11-29/30.

**Parte C (concorrenti).**
- La verifica è stata autogestita: `superpowers:verification-before-completion` non è stato invocato e non è stato eseguito alcun passaggio di `evidence-verifier`.
- I pesi sono stati fissati prima dei punteggi (marca temporale 2026-11-29T21:11:57Z), ma il mandato del committente aveva già indicato dimensioni e diversi candidati. I punteggi sono giudizi di un solo autore, con una `u` dove manca l'evidenza.
- Le cifre dei concorrenti sono state lette il 2026-11-29 da fonti vive e possono essere cambiate.
- Non sono stati scritti né l'`adr.v1` né i `fact.v1`, per esaurimento del budget di turni.

**Incongruenze tra le parti, da non leggere come errori.**
- Le milestone sono 67 nelle sezioni scritte prima della revisione 2b (§5.10, §7.1) e 70 dopo (§3.5).
- Il peso in token con tutti i plugin abilitati compare come circa 20,6k (§6.1, 13 plugin), circa 21,2k (§5.3, 13 plugin, misura di scratch) e circa 19,65k (§5.3, 12 plugin, `foundry tokens`). I metodi sono diversi e le cifre non vanno confrontate tra loro senza verificarlo.

### 10.3 Distorsione da autovalutazione di un maintainer unico

Questa valutazione è stata prodotta da agent del progetto stesso (`foundry-dev:solution-architect` per le parti A e B, `foundry-research:tech-scout` per la parte C), su incarico del maintainer unico, sul suo repository, con strumenti e vocabolario di Foundry. Tre meccanismi possono distorcere il risultato, in una direzione che non è misurabile da qui:

- **Pesi derivati dalla tesi del progetto.** La parte C fonda i pesi sui due pilastri della propria roadmap («mechanisms over prompts» ed «evidence over claims»), e la dimensione con peso massimo (20) è quella in cui Foundry prende 5. Una griglia scritta fuori dal progetto potrebbe pesare diversamente. Il test di inversione dei pesi (§6.5) attenua il rischio ma non lo elimina.
- **Evidenza raccolta da chi ha scritto il codice.** Gli stati «verificato» delle correzioni del 2026-11-29/30 vengono dalla sessione del maintainer, non da un controllo esterno.
- **Autocritica non è indipendenza.** Il rapporto è severo con Foundry (settimo su undici, bus factor 1, nessuna prova d'esito), e la roadmap stessa è autocritica. Questo rende meno probabile una lode di comodo, ma non sostituisce un lettore che non abbia interessi nel progetto.

### 10.4 Assenza di un verificatore indipendente

Nessuna affermazione portante è stata sottoposta a `evidence-verifier` né a una revisione esterna. Non esiste alcun utente esterno misurato, e il Track E (E1, E4–E6), che richiede persone che non hanno scritto Foundry, non è ancora avviato. L'assemblaggio di questo documento ha unito e ordinato le tre parti e scritto le sezioni 1, 9 e 10: non ha rieseguito `node scripts/validate-assets.mjs`, la suite di test, le chiamate `gh api` né alcuna delle misure citate, e non ha ricontrollato gli stati del 2026-11-30 riportati nella sezione 9.1.

Una verifica indipendente, che questo documento non ha eseguito, dovrebbe almeno rieseguire le misure da cui dipendono le conclusioni: il conteggio degli asset, i 998 test, il punteggio 335 su 500 e i token delle descrizioni, e fare passare dall'`evidence-verifier` le affermazioni portanti. **Proposta, da decidere.**
