---
title: foundry-core
description: Il kernel — memoria governata, contratti di I/O, hook di guardia, il server MCP di Foundry e la CLI foundry.
sidebar:
  order: 1
last_reviewed: "2026-12-08"
---

`foundry-core` è l'unico plugin obbligatorio. Ogni altro plugin Foundry dichiara
`dependencies: [foundry-core]`, quindi installando una qualsiasi verticale il kernel arriva con
essa.

Non contiene competenza di dominio. Contiene il meccanismo su cui le verticali si appoggiano: i
livelli di memoria, i sedici schemi JSON che gli agenti si passano, gli hook che bloccano le
affermazioni non verificate e i ritorni sovradimensionati dei subagent, il server MCP che rende
economico il recupero della memoria, e la riga di comando `foundry`.

## Abilitarlo

<!-- gen:enable:start -->
Installalo con le due righe qui sotto. `foundry-core` ha `defaultEnabled: true`, quindi `/plugin enable` non serve; poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/foundry
/plugin install foundry-core@foundry
```
<!-- gen:enable:end -->

## Quando installarlo

Sempre — è obbligatorio. La domanda vera è che cosa installare *accanto* a esso. Se vuoi soltanto
memoria, contratti e gate, installa `foundry-core` da solo: è utile con zero verticali. Ogni
verticale aggiunta costa token di discovery all'avvio della sessione, quindi vanno aggiunte in modo
deliberato e non installando `full`.

## Quando non usarlo

- Se non vuoi che nessun hook blocchi mai una chiamata a uno strumento, non installarlo. I gate
  sono il punto centrale; disattivandoli tutti resta poco. Vedi
  [Hook](/foundry/it/reference/hooks/) per il percorso di override per singolo gate e per
  l'impostazione `enforcement: off`.
- Non gestisce le dipendenze, non esegue i test e non fa deploy. Registra, valida e blocca.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `context-broker` | `haiku` | `low` | 60 | tutti gli strumenti |  |
| `foundry-orchestrator` | `opus` | `high` | 120 | tutti gli strumenti | memory: project |
| `memory-curator` | `haiku` | `low` | 60 | tutti gli strumenti | memory: project |
| `runbook-author` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `context-broker` | Use before planning or implementing when you would otherwise read many files to orient yourself. | `handoff.v2` → `.foundry/blackboard/context/context-broker.json` |
| `foundry-orchestrator` | Use when a task needs more than one specialist, when work can be parallelised across independent areas, or when the user asks for a full delivery, audit or research cycle. Coordinates specialists, enforces contracts between waves and keeps the parent context small. | `handoff.v2` → `.foundry/blackboard/<wave>/orchestrator.json` |
| `memory-curator` | Use at the end of a working session, before compaction, or when the memory index has grown past its budget. The caller must extract the candidates first; this agent cannot see the session. | `fact.v1` tramite `memory_write` |
| `runbook-author` | Use immediately after finishing a task that was error-prone or that someone will have to repeat, and whenever an existing runbook proved wrong or incomplete. Put the commands actually run, their output and the failed attempts into the dispatch prompt; this agent cannot see the session. | `.foundry/runbooks/<slug>.md` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `audit-agent-surface` | `/foundry-core:audit-agent-surface [--scope user\|project\|all] [--fix] [--json]` | `/foundry-core:audit-agent-surface --scope project --json` |
| `contracts` | `/foundry-core:contracts list \| validate <schema> <path> \| new <name>` | `/foundry-core:contracts validate adr.v1 .foundry/blackboard/w1/solution-architect.json` |
| `foundry-init` | `/foundry-core:foundry-init [profile]` | `/foundry-core:foundry-init angular-spring-enterprise` |
| `handoff` | `/foundry-core:handoff` (nessun argomento) | `/foundry-core:handoff` |
| `memory` | `/foundry-core:memory capture \| recall <query> \| prune \| index` | `/foundry-core:memory recall retry policy` |
| `orchestrate` | `/foundry-core:orchestrate [playbook] [goal]` | `/foundry-core:orchestrate feature-delivery "add CSV export to the orders page"` |
| `runbook` | `/foundry-core:runbook list \| get <slug> \| write <slug>` | `/foundry-core:runbook get publish-release` |
| `token-budget` | `/foundry-core:token-budget [report \| plan \| audit]` | `/foundry-core:token-budget report` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `audit-agent-surface` | Use before trusting a machine with autonomous work, after installing a plugin or MCP server from anywhere, when permission mode has been loosened, or as a periodic check. Not for auditing application code, dependencies or infrastructure. | agent configuration -> finding.v1[] + review.v1 |
| `contracts` | Use when writing to the blackboard, when a contract validation error appears, or when designing a new agent's output. | artifact -> validation result |
| `foundry-init` | Use when a project has no .foundry directory yet, when `foundry doctor` reports missing state, or when the user asks to set up Foundry here. | project -> .foundry state |
| `handoff` | Use when finishing a delegated task, ending a wave, or pausing work that someone else will resume. | work -> handoff.v2 |
| `memory` | Use when a decision or constraint has just been established, when you need to know what was decided before, or when the memory index exceeds its token budget. | session -> fact.v1 |
| `orchestrate` | Use when a task needs several specialists working in parallel with gates between stages, or when the user asks to orchestrate, fan out, or run a full cycle. | goal -> plan.v1 -> handoff.v2 per wave |
| `runbook` | Use BEFORE starting any recurring or error-prone task (deploy, release, migration, incident, audit), and immediately AFTER finishing one that someone will repeat. | procedure -> .foundry/runbooks/<slug>.md |
| `token-budget` | Use when a session feels expensive, before starting long work, or when the user asks about cost, token usage or context pressure. | project -> token report |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `audit-agent-surface` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `contracts` | `haiku` | `low` | tu o Claude | tutti gli strumenti |  | no |
| `foundry-init` | ereditato | ereditato | solo tu | tutti gli strumenti |  | no |
| `handoff` | `haiku` | `low` | tu o Claude | tutti gli strumenti |  | no |
| `memory` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `orchestrate` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `runbook` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `token-budget` | `haiku` | `low` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

`audit-agent-surface` è di sola lettura per impostazione predefinita: `--fix` stampa le modifiche esatte che propone e non ne applica nessuna senza la tua approvazione. `foundry-init` è invocabile solo da te.

## Hook

<!-- gen:hooks:start -->
| Evento | Matcher | Script | Timeout | In caso di errore | Cosa fa |
|---|---|---|---|---|---|
| `SessionStart` | `startup\|resume\|clear\|compact\|fork` | `session-start.mjs` | 15 s |  | Inietta l'indice di memoria, l'elenco dei runbook, il numero di candidati di correzione in attesa, gli override di modello attivi e branch, file modificati e ultimo commit. Esegue prima il preflight di compatibilità: quando una protezione attiva non è in funzione o non è stata misurata sulla versione di Claude Code in esecuzione, o la versione non può essere letta, lo dice all'utente una volta per sessione e a Claude a ogni avvio; non blocca mai. |
| `UserPromptSubmit` | (ogni occorrenza) | `prompt-context.mjs` | 20 s |  | Recupera solo i fatti che corrispondono al prompt e segnala il runbook il cui trigger corrisponde; basato su parole chiave e offline. |
| `PreToolUse` | `Bash` | `guard-bash.mjs` | 15 s | `block` | Blocca i comandi che distruggono lavoro o storia; ogni blocco nomina la regola e la via d'uscita documentata. |
| `PreToolUse` | `PowerShell` | `guard-bash.mjs` | 15 s | `block` | Blocca i comandi che distruggono lavoro o storia; ogni blocco nomina la regola e la via d'uscita documentata. |
| `PreToolUse` | `Write\|Edit\|NotebookEdit` | `guard-write.mjs` | 15 s | `block` | Tre gate sulle scritture: nega le credenziali scritte in file tracciati, chiede conferma sui percorsi protetti, chiede conferma alla prima scrittura su un file esistente che la sessione non ha mai letto. |
| `PreToolUse` | `mcp__.*` | `connector-gate.mjs` | 15 s | `block` | Chiede conferma prima di uno strumento MCP che `data/outward-tools.json` classifica `outward` o `irreversible`; un nome non presente nella tabella conta come outward. |
| `PreSkillShellCommand` | `Bash` | `guard-bash.mjs` | 15 s | `block` | Blocca i comandi che distruggono lavoro o storia; ogni blocco nomina la regola e la via d'uscita documentata. |
| `PreSkillShellCommand` | `PowerShell` | `guard-bash.mjs` | 15 s | `block` | Blocca i comandi che distruggono lavoro o storia; ogni blocco nomina la regola e la via d'uscita documentata. |
| `PostToolUse` | `Write\|Edit` | `validate-contract.mjs` | 20 s |  | Valida un file scritto sotto `.foundry/blackboard/` rispetto al suo contratto e riporta gli errori all'agente. |
| `PostToolUse` | `Read\|Grep\|Write\|Edit\|NotebookEdit` | `track-read.mjs` | 10 s |  | Registra quali file la sessione ha letto o scritto, per il gate read-before-write. Non stampa nulla e non blocca mai. |
| `PostToolUse` | `Agent\|Task` | `receipt-relay.mjs` | 10 s |  | Avvisa il parent, una sola volta, quando un subagent è tornato senza una ricevuta `verified`, e perché; non blocca mai. |
| `SubagentStart` | (ogni occorrenza) | `lateral-inject.mjs` | 10 s |  | Inietta la card "Scan wide, strike narrow" nei subagent pilota quando `lateral.enabled` è `true`; altrimenti tace. |
| `SubagentStop` | (ogni occorrenza) | `subagent-firewall.mjs` | 15 s |  | Misura il riepilogo restituito da un subagent e lo rimanda a scrivere un artefatto quando è troppo lungo. |
| `SubagentStop` | (ogni occorrenza) | `strike-check.mjs` | 10 s |  | Verifica che un agente pilota chiuda la risposta con una riga `STRIKE:`; non fa nulla con `lateralStrike: "off"`. |
| `SubagentStop` | (ogni occorrenza) | `stop-verify.mjs` | 25 s |  | Confronta una dichiarazione di completamento con una ricevuta che l'hook ricostruisce dal transcript e da git: un comando del tipo dichiarato deve essere riuscito dopo l'ultima modifica. Una dichiarazione che nulla sostiene finisce come `not-verified` con un avviso, oppure è rifiutata: per impostazione predefinita solo ciò che rifiutava il gate della 0.3.4, e di più con `verify.refuse`. Gira su `Stop` e `SubagentStop`. |
| `Stop` | (ogni occorrenza) | `stop-verify.mjs` | 25 s |  | Confronta una dichiarazione di completamento con una ricevuta che l'hook ricostruisce dal transcript e da git: un comando del tipo dichiarato deve essere riuscito dopo l'ultima modifica. Una dichiarazione che nulla sostiene finisce come `not-verified` con un avviso, oppure è rifiutata: per impostazione predefinita solo ciò che rifiutava il gate della 0.3.4, e di più con `verify.refuse`. Gira su `Stop` e `SubagentStop`. |
| `PreCompact` | (ogni occorrenza) | `precompact-persist.mjs` | 20 s |  | Orienta il riassunto di compattazione a conservare ciò che la sessione ha imparato; non blocca. |
| `SessionEnd` | (ogni occorrenza) | `session-end.mjs` | 5 s |  | Registra una riga di telemetria in locale; nessuna rete. |
| `PostModelSwitch` | (ogni occorrenza) | `model-switch.mjs` | 5 s |  | Registra una metrica `model_switch`; non blocca e non stampa mai. |
<!-- gen:hooks:end -->

## Che cos'altro contiene

### Contratti

Quindici file JSON Schema 2020-12 in `plugins/foundry-core/schemas/`: `adr.v1`, `check-result.v1`,
`compliance-check.v1`, `estimate.v1`, `fact.v1`, `finding.v1`, `handoff.v1`, `handoff.v2`, `pack.v2`,
`plan.v1`, `requirement.v1`, `review.v1`, `risk.v1`, `strike.v1` e `tracker-item.v1`. Gli agenti
`context-broker` e `foundry-orchestrator` restituiscono `handoff.v2`; gli altri agenti del core
scrivono voci `fact.v1` o un file di runbook. L'elenco dei campi è in
[Contratti](/foundry/it/reference/contracts/).

### Server MCP

`mcp/server.mjs`, registrato come server `foundry` tramite `.mcp.json`. Stdio, JSON-RPC 2.0,
protocollo `2025-06-18`, zero dipendenze. Nove strumenti e un elenco di risorse. Vedi
[Strumenti MCP](/foundry/it/reference/mcp/).

### CLI

`bin/foundry.mjs`. Claude Code mette la directory `bin/` del plugin su PATH ma non crea alcuno shim,
quindi il comando è `foundry.mjs`, non `foundry`: chiamalo come
`node "${CLAUDE_PLUGIN_ROOT}/bin/foundry.mjs"`. Vedi [CLI](/foundry/it/reference/cli/).

### Workflow

Workflow dinamici in `workflows/`, per il lavoro il cui elenco di elementi si conosce solo a
runtime.

| Workflow | `meta.name` | Fasi | Quando usarlo |
|---|---|---|---|
| `feature-delivery.js` | `foundry-feature-delivery` | Analysis, Implementation, Convergence | Una funzionalità che tocca architettura, frontend, backend e dati, dove le parti possono essere costruite in parallelo una volta concordati i contratti. |
| `audit-sweep.js` | `foundry-audit-sweep` | Scope, Audit, Verify, Synthesise | Audit di codebase in cui l'elenco degli elementi si scopre a runtime e ogni risultato deve sopravvivere a un tentativo di confutazione. |
| `compliance-sweep.js` | `foundry-compliance-sweep` | Profile, Assess, Report | Analisi dei gap di conformità in cui ogni controllo viene valutato su evidenze reali anziché presunte. |

I file di workflow girano nel runtime dei workflow di Claude Code: `Date.now()`, `new Date()` e
`Math.random()` sollevano un'eccezione, quindi i timestamp vanno passati tramite `args`.

### Playbook

Definizioni dichiarative di ondate in YAML dentro `playbooks/`, usate dalla skill `orchestrate` e
dall'agente `foundry-orchestrator`.

| Playbook | Ondate | Gate applicati |
|---|---|---|
| `feature-delivery.yaml` | `analysis`, `implementation`, `convergence` | tutti gli artefatti validi; requisiti con criteri di accettazione; ogni minaccia con una mitigazione e un test; test scritti prima dell'implementazione; il comando di test del progetto passa; nessun criterio di accettazione simulato |
| `audit.yaml` | `scope`, `audit`, `verify`, … | ambito delimitato; ogni risultato ha uno scenario di fallimento; avanzano solo i risultati non confutati |

Il playbook di audit esegue `evidence-verifier` per ogni risultato con `opus`/`xhigh` e due lenti
(confutazione, raggiungibilità), e in caso di evidenza ambigua ricade su *refuted*.

### Stili di output

| Stile | Registro |
|---|---|
| `Foundry Senior Engineer` | Diretto, prima l'evidenza, esplicito su incertezze e compromessi. |
| `Foundry Analyst` | Mostra il modello, separa i fatti dalle assunzioni, dichiara che cosa cambierebbe la conclusione. |
| `Foundry PMO` | Stato rispetto al piano, rischi con un responsabile, previsioni come intervalli, cattive notizie subito. |

## Configurazione

`foundry init` scrive `.foundry/config.json`. Il kernel legge le chiavi qui sotto; un valore del tipo
sbagliato viene ignorato a favore del default e segnalato da `foundry doctor`, e una chiave sconosciuta
viene conservata ma segnalata come `unknown setting`. La tabella è generata da `readConfig()` in
`plugins/foundry-core/lib/foundry.mjs`. Messaggi e override sono nel
[riferimento della configurazione](/foundry/it/reference/configuration/).

<!-- gen:config:start -->
| Chiave | Tipo | Default | Effetto |
|---|---|---|---|
| `indexTokenBudget` | positive number | `4000` | Tetto di `.foundry/memory/INDEX.md`. I fatti oltre il budget restano fuori dall'indice, non vengono cancellati. |
| `handoffSummaryTokenBudget` | positive number | `300` | Dimensione obiettivo del riepilogo restituito da un subagent, letta dal firewall di contesto. |
| `enforcement` | "gate" \| "warn" \| "off" | `"gate"` | `gate` blocca; `warn` trasforma i blocchi in una richiesta all'utente; `off` disattiva ogni hook di guardia, il firewall dei subagent e il connector gate. |
| `protectedPaths` | array of glob strings | 41 glob | Le scritture su un percorso corrispondente chiedono conferma all'utente. L'elenco predefinito contiene workflow CI, lockfile, migrazioni applicate, i file di configurazione di Foundry e le configurazioni di lint, formatter e soglie di coverage. |
| `readBeforeWrite` | boolean | `true` | Chiede conferma alla prima scrittura su un file esistente che la sessione non ha mai letto. |
| `secretScan` | boolean | `true` | Nega le scritture che mettono un pattern di credenziale in un file tracciato. |
| `verifyOnStop` | boolean | `true` | Abilita il gate `verify-before-claiming` su `Stop` e `SubagentStop`. |
| `memoryRetrieval` | object { maxFacts, minScore, promptMinScore } | `{"maxFacts":8,"minScore":1,"promptMinScore":3}` | `maxFacts` (numero positivo) limita i risultati di `memory_search` e, come `min(5, maxFacts)`, i fatti che l'hook `UserPromptSubmit` inietta. `minScore` (numero >= 0, predefinito `1`) filtra i risultati di `memory_search`. `promptMinScore` (numero >= 0, predefinito `3`) è il punteggio che un fatto deve raggiungere perché l'hook lo inietti. |
| `tokenBudgets` | object | `{}` | Budget di token per workflow. Una voce con `mode: "stop"` viene rifiutata con un messaggio. |
| `lateral` | { "enabled": boolean } | `{"enabled":false}` | Attiva la card "Scan wide, strike narrow" iniettata nei subagent pilota. |
| `lateralStrike` | "off" \| "warn" \| "block" | `"off"` | Cosa fa `strike-check` quando la risposta di un agente pilota non ha la riga `STRIKE:`. |
| `runtime` | object { unsupported: "warn" \| "block" } | `{"unsupported":"warn"}` | Cosa succede quando la versione di Claude Code in esecuzione non esegue una protezione che il progetto ha attivato (il [preflight di compatibilità](/foundry/it/reference/compatibility/#il-preflight)). `warn`, il valore predefinito, lo dice una volta per sessione e in `foundry doctor`. `block` in più nega ogni chiamata Bash, PowerShell, di scrittura file e MCP finché Claude Code non viene aggiornato o una persona non registra un override con scadenza per `runtime-unsupported`; nega anche quando la versione non può essere letta. `enforcement: "warn"` non lo attenua; `enforcement: "off"` lo spegne insieme a ogni altro gate. Tra più directory `.foundry/` che governano, un solo `block` vince. |
| `verify` | object { gate, profiles, stacks, claims, unrecognised, refuse, subagents } | `{"gate":"receipt","profiles":{},"stacks":[],"claims":{},"unrecognised":"claim","refuse":"phrases","subagents":true}` | Il gate di completamento. `gate`: `receipt` (predefinito) richiede una ricevuta di verifica ricostruita dall'hook; `phrase` seleziona il gate a corrispondenza di frasi che ha sostituito, mantenuto per poterli misurare entrambi. Che cosa conta come comando di verifica si decide in quest'ordine: `profiles`, i comandi che il progetto dichiara (`test`, `build`, `lint`, `typecheck`, ciascuno una lista) — per qualunque stack, e un tipo indicato qui sostituisce ciò che è stato rilevato; poi uno stack riconosciuto, prima uno di `stacks` e poi uno dell'elenco distribuito; poi, in mancanza di entrambi, i comandi eseguiti dai workflow di CI del progetto; senza nessuno dei tre il gate avvisa e registra could-not-measure invece di bloccare (`foundry doctor` stampa lo stato come `verify profile`). `stacks`: stack che il progetto aggiunge senza toccare un file del plugin, ciascuno `{ "id", "markers": [file], "profile": { tipo: comando }, "recognise": { tipo: [comandi] } }`; uno con l'id di uno stack distribuito lo sostituisce. `claims`: quali tipi di comando sostengono quale tipo di dichiarazione (`test`, `build`, `lint`, `typecheck`, `done`); per impostazione predefinita ogni dichiarazione richiede il proprio tipo e `done` richiede `test`. `unrecognised`: `claim` (predefinito) tratta come dichiarazione di completamento un turno che ha modificato un file diverso dalla documentazione, qualunque sia la sua formulazione; `silent` controlla solo le formulazioni che il gate riconosce. `refuse`: quali dichiarazioni non sostenute vengono rifiutate; ogni altra finisce come `not-verified` con un avviso. `phrases` (predefinito): solo gli stop che il gate della 0.3.4 rifiutava. `claims`: anche un messaggio che dice che test, build o controlli sono passati quando la registrazione lo contraddice o non contiene nulla. `edits`: anche un turno che ha modificato codice e non ha avviato alcun controllo, qualunque cosa dica. I [Limiti](/foundry/it/start/limits/#che-cosa-rifiuta-il-gate-di-completamento) riportano la misura che motiva il valore predefinito. `subagents`: `false` lascia `SubagentStop` scoperto. |
| `tdd` | object { level, failFirst } | `{"level":"warn","failFirst":true}` | Evidenza dell'ordine dei test letta dal transcript. `level`: `warn` (predefinito) registra nella ricevuta e come metrica `tdd_order_warning` quando il sorgente è stato scritto prima di qualsiasi esecuzione di test fallita; `off` registra solo il verdetto. Non blocca mai: `gate` viene rifiutato. `failFirst`: `true` (predefinito) cerca, in una correzione di bug, un test fallito prima della correzione e un'esecuzione passata dopo, e registra `no fail-first proof` quando manca. |
| `scale` | scale id | — | L'asse di scala (`solo`, `sme`, `enterprise`; vedi `profiles/scales.json`). Nessun default: una scala non impostata viene segnalata da `foundry doctor`, mai inventata. |
| `connectors` | { gate, toolClasses } | `{}` | `gate: false` disattiva il connector gate; `toolClasses` associa `local`, `read`, `outward` e `irreversible` a espressioni regolari sui nomi completi `mcp__` degli strumenti. |
<!-- gen:config:end -->

## Limiti

- I conteggi di token sono stime a circa quattro caratteri per token, non output di un tokenizer.
  Bastano per far rispettare i budget; per il consumo fatturato usa `/cost` e `/usage`.
- `memory_search` è punteggio per parole chiave, non ricerca semantica. Un fatto il cui titolo usa
  parole diverse dalla tua query può non emergere.
- Il gate `Stop` legge gli ultimi 64 KiB del trascritto, e fino a 4 MiB prima di bloccare. Una
  dichiarazione il cui comando di verifica sta più indietro viene registrata come non misurabile, non bloccata.
