---
title: emberdoor-core
description: Il kernel — memoria governata, contratti di I/O, hook di guardia, il server MCP di Emberdoor e la CLI emberdoor.
sidebar:
  order: 1
last_reviewed: "2026-12-08"
---

`emberdoor-core` è l'unico plugin obbligatorio. Ogni altro plugin Emberdoor dichiara
`dependencies: [emberdoor-core]`, quindi installando una qualsiasi verticale il kernel arriva con
essa.

Non contiene competenza di dominio. Contiene il meccanismo su cui le verticali si appoggiano: i
livelli di memoria, i ventisette schemi JSON che gli agenti si passano, gli hook che rifiutano "all tests pass"
senza un controllo a sostegno e bloccano i ritorni sovradimensionati dei subagent, il server MCP che rende
economico il recupero della memoria, e la riga di comando `emberdoor`.

## Abilitarlo

<!-- gen:enable:start -->
Installalo con le due righe qui sotto. `emberdoor-core` ha `defaultEnabled: true`, quindi `/plugin enable` non serve; poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-core@emberdoor
```
<!-- gen:enable:end -->

## Quando installarlo

Sempre — è obbligatorio. La domanda vera è che cosa installare *accanto* a esso. Se vuoi soltanto
memoria, contratti e gate, installa `emberdoor-core` da solo: è utile con zero verticali. Ogni
verticale aggiunta costa token di discovery all'avvio della sessione, quindi vanno aggiunte in modo
deliberato e non installando `full`.

## Quando non usarlo

- Se non vuoi che nessun hook blocchi mai una chiamata a uno strumento, non installarlo. I gate
  sono il punto centrale; disattivandoli tutti resta poco. Vedi
  [Hook](/it/reference/hooks/) per il percorso di override per singolo gate e per
  l'impostazione `enforcement: off`.
- Non gestisce le dipendenze, non esegue i test e non fa deploy. Registra, valida e blocca.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `context-broker` | `haiku` | `low` | 60 | tutti gli strumenti |  |
| `emberdoor-orchestrator` | `opus` | `high` | 120 | tutti gli strumenti | memory: project |
| `memory-curator` | `haiku` | `low` | 60 | tutti gli strumenti | memory: project |
| `runbook-author` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `context-broker` | Use before planning or implementing when you would otherwise read many files to orient yourself. | `handoff.v2` → `.emberdoor/blackboard/context/context-broker.json` |
| `emberdoor-orchestrator` | Use when a task needs more than one specialist, when work can be parallelised across independent areas, or when the user asks for a full delivery, audit or research cycle. Coordinates specialists, enforces contracts between waves and keeps the parent context small. | `handoff.v2` → `.emberdoor/blackboard/<wave>/orchestrator.json` |
| `memory-curator` | Use at the end of a working session, before compaction, or when the memory index has grown past its budget. The caller must extract the candidates first; this agent cannot see the session. | `fact.v1` tramite `memory_write` |
| `runbook-author` | Use immediately after finishing a task that was error-prone or that someone will have to repeat, and whenever an existing runbook proved wrong or incomplete. Put the commands actually run, their output and the failed attempts into the dispatch prompt; this agent cannot see the session. | `.emberdoor/runbooks/<slug>.md` |
<!-- gen:agents:end -->

Tutti e quattro possono cercare e leggere pagine web (`WebSearch`, `WebFetch`) e citano ciò che usano, come ogni agente di Emberdoor; il validatore fallisce se a un agente manca uno dei due strumenti.

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `audit-agent-surface` | `/emberdoor-core:audit-agent-surface [--scope user\|project\|all] [--path <dir>] [--fix] [--json]` | `/emberdoor-core:audit-agent-surface --scope project --json` |
| `contracts` | `/emberdoor-core:contracts list \| validate <schema> <path> \| new <name>` | `/emberdoor-core:contracts validate adr.v1 .emberdoor/blackboard/w1/solution-architect.json` |
| `diagnose-session` | `/emberdoor-core:diagnose-session <transcript.jsonl> [--excerpts] [--json] [--out <file>]` | `/emberdoor-core:diagnose-session ~/.claude/projects/my-project/session.jsonl --json` |
| `emberdoor-init` | `/emberdoor-core:emberdoor-init [profile]` | `/emberdoor-core:emberdoor-init angular-spring-enterprise` |
| `handoff` | `/emberdoor-core:handoff` (nessun argomento) | `/emberdoor-core:handoff` |
| `memory` | `/emberdoor-core:memory capture \| recall <query> \| prune \| index` | `/emberdoor-core:memory recall retry policy` |
| `orchestrate` | `/emberdoor-core:orchestrate [playbook] [goal]` | `/emberdoor-core:orchestrate feature-delivery "add CSV export to the orders page"` |
| `request-sign-off` | `/emberdoor-core:request-sign-off <file>` | `/emberdoor-core:request-sign-off docs/terms.md` |
| `runbook` | `/emberdoor-core:runbook list \| get <slug> \| write <slug>` | `/emberdoor-core:runbook get publish-release` |
| `token-budget` | `/emberdoor-core:token-budget [report \| plan \| audit]` | `/emberdoor-core:token-budget report` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `audit-agent-surface` | Use before trusting a machine with autonomous work, before or after installing a plugin or MCP server from anywhere, when permission mode has been loosened, or as a periodic check. Not for auditing application code, dependencies or infrastructure. | agent configuration -> finding.v1[] + review.v1 |
| `contracts` | Use when writing to the blackboard, when a contract validation error appears, or when designing a new agent's output. | artifact -> validation result |
| `diagnose-session` | Use when a session was slow, expensive, stuck or ignored its plan. Not for debugging code or billing; nothing leaves the machine. | transcript.jsonl + metrics log -> review.v1 with file:line evidence |
| `emberdoor-init` | Use when a project has no .emberdoor directory yet, when `emberdoor.mjs doctor` reports missing state, or when the user asks to set up Emberdoor here. | project -> .emberdoor state |
| `handoff` | Use when finishing a delegated task, ending a wave, or pausing work that someone else will resume. | work -> handoff.v2 |
| `memory` | Use when a decision or constraint has just been established, when you need to know what was decided before, or when the memory index exceeds its token budget. | session -> fact.v1 |
| `orchestrate` | Use when a task needs several specialists working in parallel with gates between stages, or when the user asks to orchestrate, fan out, or run a full cycle. | goal -> plan.v1 -> handoff.v2 per wave |
| `request-sign-off` | Use when terms, a tax or legal draft or any outward text is ready, or when someone asks who approved a document. Not for code review. | document -> .emberdoor/registers/sign-offs.json row |
| `runbook` | Use BEFORE starting any recurring or error-prone task (deploy, release, migration, incident, audit), and immediately AFTER finishing one that someone will repeat. | procedure -> .emberdoor/runbooks/<slug>.md |
| `token-budget` | Use when a session feels expensive, before starting long work, or when the user asks about cost, token usage or context pressure. | project -> token report |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `audit-agent-surface` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `contracts` | `haiku` | `low` | tu o Claude | tutti gli strumenti |  | no |
| `diagnose-session` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `emberdoor-init` | ereditato | ereditato | solo tu | tutti gli strumenti |  | no |
| `handoff` | `haiku` | `low` | tu o Claude | tutti gli strumenti |  | no |
| `memory` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `orchestrate` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `request-sign-off` | ereditato | ereditato | tu o Claude | Strumenti consentiti: `Read`, `Bash(emberdoor.mjs notice list)`, `Bash(emberdoor.mjs notice check *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`, `Bash(emberdoor.mjs signoff check *)`, `Bash(emberdoor.mjs decisions)`; Strumenti vietati: `Bash(emberdoor decide *)`, `Bash(emberdoor.mjs decide *)` |  | no |
| `runbook` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `token-budget` | `haiku` | `low` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

`audit-agent-surface` è di sola lettura per impostazione predefinita: `--fix` stampa le modifiche esatte che propone e non ne applica nessuna senza la tua approvazione. `emberdoor-init` è invocabile solo da te.

## Hook

<!-- gen:hooks:start -->
| Evento | Matcher | Script | Timeout | In caso di errore | Cosa fa |
|---|---|---|---|---|---|
| `SessionStart` | `startup\|resume\|clear\|compact\|fork` | `session-start.mjs` | 15 s |  | Inietta l'indice di memoria, l'elenco dei runbook, il numero di candidati di correzione in attesa, gli override di modello attivi e branch, file modificati e ultimo commit. Esegue prima il preflight di compatibilità: quando una protezione attiva non è in funzione o non è stata misurata sulla versione di Claude Code in esecuzione, o la versione non può essere letta, lo dice all'utente una volta per sessione e a Claude a ogni avvio; non blocca mai. |
| `UserPromptSubmit` | (ogni occorrenza) | `prompt-context.mjs` | 20 s |  | Recupera solo i fatti che corrispondono al prompt e segnala il runbook il cui trigger corrisponde; basato su parole chiave e offline. |
| `PreToolUse` | `Bash\|Monitor` | `guard-bash.mjs` | 15 s | `block` | Blocca i comandi che distruggono lavoro o storia; ogni blocco nomina la regola e la via d'uscita documentata. |
| `PreToolUse` | `PowerShell` | `guard-bash.mjs` | 15 s | `block` | Blocca i comandi che distruggono lavoro o storia; ogni blocco nomina la regola e la via d'uscita documentata. |
| `PreToolUse` | `Write\|Edit\|NotebookEdit` | `guard-write.mjs` | 15 s | `block` | Tre gate sulle scritture: nega le credenziali scritte in file tracciati, chiede conferma sui percorsi protetti, chiede conferma alla prima scrittura su un file esistente che la sessione non ha mai letto. |
| `PreToolUse` | `mcp__.*` | `connector-gate.mjs` | 15 s | `block` | Chiede conferma prima di uno strumento MCP che `data/outward-tools.json` classifica `outward` o `irreversible`; un nome non presente nella tabella conta come outward. |
| `PreSkillShellCommand` | `Bash` | `guard-bash.mjs` | 15 s | `block` | Blocca i comandi che distruggono lavoro o storia; ogni blocco nomina la regola e la via d'uscita documentata. |
| `PreSkillShellCommand` | `PowerShell` | `guard-bash.mjs` | 15 s | `block` | Blocca i comandi che distruggono lavoro o storia; ogni blocco nomina la regola e la via d'uscita documentata. |
| `PostToolUse` | `Write\|Edit` | `validate-contract.mjs` | 20 s |  | Valida un file scritto sotto `.emberdoor/blackboard/` rispetto al suo contratto e riporta gli errori all'agente. |
| `PostToolUse` | `Read\|Grep\|Write\|Edit\|NotebookEdit` | `track-read.mjs` | 10 s |  | Registra quali file la sessione ha letto o scritto, per il gate read-before-write. Non stampa nulla e non blocca mai. |
| `PostToolUse` | `Agent\|Task` | `receipt-relay.mjs` | 10 s |  | Con `verify.warnings` o `verify.refuse: "claims"` avvisa il parent, una sola volta, quando un subagent è tornato senza una ricevuta `verified`, e perché; con le impostazioni predefinite tace, e non blocca mai. |
| `SubagentStart` | (ogni occorrenza) | `lateral-inject.mjs` | 10 s |  | Inietta la card "Scan wide, strike narrow" nei subagent pilota quando `lateral.enabled` è `true`; altrimenti tace. |
| `SubagentStop` | (ogni occorrenza) | `subagent-firewall.mjs` | 15 s |  | Misura il riepilogo restituito da un subagent e lo rimanda a scrivere un artefatto quando è troppo lungo. |
| `SubagentStop` | (ogni occorrenza) | `strike-check.mjs` | 10 s |  | Verifica che un agente pilota chiuda la risposta con una riga `STRIKE:`; non fa nulla con `lateralStrike: "off"`. |
| `SubagentStop` | (ogni occorrenza) | `stop-verify.mjs` | 25 s |  | Rifiuta un turno che dice una frase di un breve elenco in inglese, come "all tests pass", quando nessun controllo che conosce vi è terminato senza errori, come faceva il gate della 0.3.5. Per ogni altra dichiarazione ricostruisce una ricevuta dal transcript e da git: `verified` quando un comando del tipo dichiarato è riuscito dopo l'ultima modifica, altrimenti `partly` o `not-verified`. La ricevuta viene mostrata solo con `verify.warnings`; `verify.refuse` rifiuta di più. Gira su `Stop` e `SubagentStop`. |
| `Stop` | (ogni occorrenza) | `stop-verify.mjs` | 25 s |  | Rifiuta un turno che dice una frase di un breve elenco in inglese, come "all tests pass", quando nessun controllo che conosce vi è terminato senza errori, come faceva il gate della 0.3.5. Per ogni altra dichiarazione ricostruisce una ricevuta dal transcript e da git: `verified` quando un comando del tipo dichiarato è riuscito dopo l'ultima modifica, altrimenti `partly` o `not-verified`. La ricevuta viene mostrata solo con `verify.warnings`; `verify.refuse` rifiuta di più. Gira su `Stop` e `SubagentStop`. |
| `PreCompact` | (ogni occorrenza) | `precompact-persist.mjs` | 20 s |  | Orienta il riassunto di compattazione a conservare ciò che la sessione ha imparato; non blocca. |
| `SessionEnd` | (ogni occorrenza) | `session-end.mjs` | 5 s |  | Registra una riga di telemetria in locale; nessuna rete. |
| `PostModelSwitch` | (ogni occorrenza) | `model-switch.mjs` | 5 s |  | Registra una metrica `model_switch`; non blocca e non stampa mai. |
| `PermissionDenied` | (ogni occorrenza) | `permission-denied.mjs` | 10 s |  | Registra come evento `gate_decision` che il classificatore della modalità auto ha negato una chiamata a uno strumento (solo la categoria, mai il comando). Non stampa nulla e non blocca mai. |
<!-- gen:hooks:end -->

## Che cos'altro contiene

### Contratti

Venticinque file JSON Schema 2020-12 in `plugins/emberdoor-core/schemas/`: `adr.v1`, `check-result.v1`,
`compliance-check.v1`, `estimate.v1`, `fact.v1`, `finding.v1`, `handoff.v1`, `handoff.v2`, `pack.v2`, `pack.v3`,
`plan.v1`, `requirement.v1`, `review.v1`, `risk.v1`, `strike.v1`, `tracker-item.v1`, `design.v1`, `plan.v2`, `debug.v1`, `review.v2`, `tenant.v1`, `environment.v1`, `signal.v1`, `change-impact.v1` e `receipt.v1`. Gli agenti
`context-broker` e `emberdoor-orchestrator` restituiscono `handoff.v2`; gli altri agenti del core
scrivono voci `fact.v1` o un file di runbook. L'elenco dei campi è in
[Contratti](/it/reference/contracts/).

### Server MCP

`mcp/server.mjs`, registrato come server `emberdoor` tramite `.mcp.json`. Stdio, JSON-RPC 2.0,
protocollo `2025-06-18`, zero dipendenze. Nove strumenti e un elenco di risorse. Vedi
[Strumenti MCP](/it/reference/mcp/).

### CLI

`bin/emberdoor.mjs`. Claude Code mette la directory `bin/` del plugin su PATH ma non crea alcuno shim,
quindi il comando è `emberdoor.mjs`, non `emberdoor`: chiamalo come
`node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs"`. Vedi [CLI](/it/reference/cli/).

### Incarichi

Un incarico (engagement) è la registrazione di un lavoro che qualcuno ha chiesto: la richiesta, la persona che
decide, i reparti coinvolti e lo stato. È un file in `.emberdoor/engagements/`, tenuto da git, e non è mai un
contratto con valore legale.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" needed plan.json   # la richiesta ne merita uno?
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" open request.json  # title, request, departments
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" check eng-0001     # prima: si può fare qui? dopo: è stato riletto?
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" staff eng-0001     # chi ci lavorerebbe e chi rilegge
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" ready tax          # questo reparto può iniziare?
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" status eng-0001    # fasi, passaggi aperti, spesa
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" cost eng-0001      # token e denaro per reparto, agente e modello
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" use eng-0001       # quello a cui si lavora in questa cartella
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" stamp eng-0001     # avvisi sui documenti regolati
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" sweep              # passaggi e segnali senza risposta, verifiche scadute
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" needed             # che cosa aspetta una persona
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" causes             # che cosa è andato storto in più incarichi chiusi
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" learn eng-0001     # che cosa si può conservare, e che cosa è già conservato
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" audit              # quanto il lavoro segue queste regole, in otto misure
```

`accept`, `close` e `decline` spettano alla persona nominata nella richiesta. Il comando li rifiuta in una shell
aperta da un agente, e in un terminale chiede a quella persona di riscrivere l'identificativo. Un programma che
gira con il tuo stesso account può comunque imitarti: nessun file locale può impedirlo.

Un incarico si chiude quando ogni documento da consegnare esiste e mostra gli avvisi degli atti riservati a cui si
avvicina, e quando nessun passaggio o domanda è ancora aperto. La chiusura conserva una fotografia,
`eng-0001.closure.json`, con ciò che si è imparato. Le sue fasi si chiamano `eng-0001.<fase>`: così si ritrova il
lavoro. La spesa è la somma delle registrazioni d'uso che lo nominano; se non ce ne sono, si legge
"unknown". `close eng-0001 --check` dice che cosa impedisce la chiusura e non scrive nulla; `status eng-0001
--indicators` stampa sette misure, ognuna con i suoi due numeri, nessuna su una persona.

**Quanto è costato.** `cost` conta le registrazioni d'uso che nominano l'incarico, con l'etichetta della fase
(`usage ingest <file> --wave eng-0001.build`) o con il suo id. Una registrazione che non ne nomina nessuno non si conta, e
nulla si deduce dall'ora. **Questa versione non scrive ancora l'id da sola**, quindi oggi contano solo le registrazioni
etichettate. Il denaro viene dal tuo `pricing.json`; un prezzo che manca dà `<<UNPRICED>>`, mai 0, e così ogni somma che ne ha
bisogno. Se le registrazioni cominciano dopo l'accettazione, si legge `partial` e di quanti minuti. Senza registrazioni finisce
con 2. In una cartella si lavora a un incarico alla volta: l'ultimo accettato, ripreso o scelto con `use`.

`causes` conta anche i controlli di fase non superati in un incarico, pure se superati dopo, e dice in quanti incarichi
chiusi ne è stato guardato uno. `sweep --on 2027-02-01` risponde per un altro giorno.

`learn` elenca che cosa si può conservare, sempre a partire da una registrazione: decisioni accettate, correzioni,
un'azione fatta due volte senza un runbook, un tipo di problema trovato in più fasi. Ciò che è stato conservato si legge
da git: i fatti e i runbook cambiati dopo l'accettazione. Se non ce ne sono, la chiusura chiede un motivo.
`"copyArtifacts": "on"` nelle regole qui sotto, il valore di `enterprise`, copia anche i file delle fasi accanto alla
registrazione; possono contenere testi privati, quindi guardali prima di metterli in git.

**Chi rilegge che cosa.** Dopo l'accettazione, `check` stampa dieci righe prese da `data/review-matrix.json`: file di
sicurezza, dipendenze, dati personali, prezzi, affermazioni pubbliche e così via. Ognuna dice se quella revisione
serve, e a che punto è. Chi ha partecipato al lavoro non vale come revisore, e non vale una revisione più vecchia
dell'ultima modifica registrata in git. Se una revisione che manca ferma la chiusura, o viene solo detta, dipende
dalla scala: con `solo` viene detta. Un nome scritto in un file non prova nulla: una revisione vale solo se un hook ha
visto quell'agente scriverla. **Questa versione non ha ancora quell'hook:** una revisione fatta risulta
`unverified producer`, e nessuna revisione richiesta può risultare `satisfied`. Con `solo`, la scala predefinita, viene
soltanto detto. Con le altre scale ferma la chiusura, e chi decide può rinunciare a quella riga, con un motivo e un ultimo
giorno, con `emberdoor decide`. Una riga è la revisione di un
agente con un nome, mai un giudizio di attestazione.

**Che cosa aspetta una persona** sta in un'unica coda, insieme alle altre decisioni: una proposta da accettare, una
revisione a cui rinunciare (con un motivo e un ultimo giorno), un budget superato. Si risponde con `emberdoor decide`.
Una rinuncia vale per lo stato che la persona ha visto: se la revisione mancava e ora è bloccata, la domanda torna.

`ready` è la prima domanda di una skill di reparto. Se non c'è un incarico accettato per quel reparto, finisce con 2
ed elenca che cosa l'incarico deve dire: chi chiede, a che scopo, per quale azienda, paesi, periodo e lettori, e quali
atti riservati sono vicini. `audit` dà ogni misura come due numeri, con la percentuale accanto.

Un progetto può aggiungere atti riservati propri in `.emberdoor/boundaries.json`: `{ "acts": [...] }`, ciascuno con
`id`, `act`, `profession`, `mayPrepare`, `mustNeverClaim` e `notice`. Non può cambiare o svuotare uno dei nostri. Un
lavoro con un reparto regolato si chiude solo se dichiara un atto riservato. `{ "boundaryNotice": "off" }` nelle
regole qui sotto spegne gli avvisi, e da allora ogni chiusura lo dice. Il primo comando sugli incarichi che
scrive aggiunge una riga a `.emberdoor/engagements/switches.jsonl`: dice quando il cambiamento è stato visto, non chi
l'ha fatto.

Ogni indice delle prove porta una dichiarazione fissa dei suoi limiti.
`node "${CLAUDE_PLUGIN_ROOT}/scripts/industry-claims.mjs" <file>` dice se c'è, lettera per lettera.

Il rigore dipende dalla scala del progetto (`engagement.mjs rules`). Per cambiare un valore, scrivilo in
`.emberdoor/engagement-rules.json`, per esempio `{ "intake": "require" }`. Una chiave che nessuno legge è un errore.
Elenca i file dove conta la sicurezza e quelli della tua interfaccia in `securityPaths` e `interfacePaths`: senza,
quelle due revisioni dicono `could-not-measure`. Un passaggio senza risposta è in ritardo dopo 7 giorni.
Questo numero è il valore predefinito di Emberdoor: nessun requisito lo fissa, e non è una misura. Per cambiarlo, scrivi
`{ "overdueDays": 14 }` in quel file. In quanti incarichi chiusi deve comparire una causa
per essere elencata (`recurrence`) non ha un valore predefinito: finché non lo scrivi, `causes` finisce con 2 e lo dice.
`reviews.add` e `reviews.remove` cambiano le dieci righe, e `rules` stampa che
cosa è stato tolto. Il controllo riconosce una risposta da chi ha scritto dopo la domanda, dall'ora dei file: un clone appena fatto può ingannarlo.

### Date di supporto

`emberdoor eol check|query|list` dice se una versione è ancora supportata, e fino a quando. La sua tabella,
`data/stack-lifecycle.json`, ha 23 voci: runtime, framework, strumenti di build e minimi degli store. Ogni voce
indica la pagina del produttore e il giorno in cui è stata letta, e scade dopo 90 giorni. Sta nel kernel perché
ogni plugin interroghi la stessa tabella. Aggiunge al plugin circa 112 KB, di cui 45 KB di tabella, e nulla al
contesto di una sessione: nessun hook o skill la carica. Vedi
[come controllare un progetto](/it/how-to/check-runtime-support/).

### Workflow

Workflow dinamici in `workflows/`, per il lavoro il cui elenco di elementi si conosce solo a
runtime.

| Workflow | `meta.name` | Fasi | Quando usarlo |
|---|---|---|---|
| `feature-delivery.js` | `emberdoor-feature-delivery` | Analysis, Implementation, Convergence | Una funzionalità che tocca architettura, frontend, backend e dati, dove le parti possono essere costruite in parallelo una volta concordati i contratti. |
| `audit-sweep.js` | `emberdoor-audit-sweep` | Scope, Audit, Verify, Synthesise | Audit di codebase in cui l'elenco degli elementi si scopre a runtime e ogni risultato deve sopravvivere a un tentativo di confutazione. |
| `compliance-sweep.js` | `emberdoor-compliance-sweep` | Profile, Assess, Report | Analisi dei gap di conformità in cui ogni controllo viene valutato su evidenze reali anziché presunte. |

I file di workflow girano nel runtime dei workflow di Claude Code: `Date.now()`, `new Date()` e
`Math.random()` sollevano un'eccezione, quindi i timestamp vanno passati tramite `args`.

### Playbook

Definizioni dichiarative di ondate in YAML dentro `playbooks/`, usate dalla skill `orchestrate` e
dall'agente `emberdoor-orchestrator`.

| Playbook | Ondate | Gate applicati |
|---|---|---|
| `feature-delivery.yaml` | `analysis`, `implementation`, `convergence` | tutti gli artefatti validi; requisiti con criteri di accettazione; ogni minaccia con una mitigazione e un test; test scritti prima dell'implementazione; il comando di test del progetto passa; nessun criterio di accettazione simulato |
| `audit.yaml` | `scope`, `audit`, `verify`, … | ambito delimitato; ogni risultato ha uno scenario di fallimento; avanzano solo i risultati non confutati |
| `cash-forecast.yaml` | `forecast` | tutti gli artefatti validi; la previsione torna, e una settimana sotto zero è stata comunicata a chi deve agire. A questo risponde uno script di `emberdoor-economics` |
| `cross-border-facts.yaml` | `facts` | tutti gli artefatti validi; ogni fatto su un altro paese ha il suo documento, e la parte legale sa di ogni paese nuovo; dove un paese non ha un pacchetto fiscale, una persona ha detto che un professionista leggerà ogni documento. Rispondono due script di `emberdoor-tax`, anche per le ondate di altri piani quando il progetto tiene i loro registri |

Il playbook di audit esegue `evidence-verifier` per ogni risultato con `opus`/`xhigh` e due lenti
(confutazione, raggiungibilità), e in caso di evidenza ambigua ricade su *refuted*.

### Stili di output

Claude Code mette gli stili di output di un plugin nel namespace del nome del plugin, quindi l'identificatore è
`<plugin>:<nome>`. Il prefisso `emberdoor-core:` fa parte del nome: il selettore di stile lo mostra, e
`"outputStyle"` in `settings.json` è confrontato con la stringa completa di prefisso. Scrivere
`"outputStyle": "Emberdoor Analyst"` non corrisponde a nulla e ricade senza avvisi sullo stile predefinito.

| Identificatore | Registro |
|---|---|
| `emberdoor-core:Emberdoor Senior Engineer` | Diretto, prima l'evidenza, esplicito su incertezze e compromessi. |
| `emberdoor-core:Emberdoor Analyst` | Mostra il modello, separa i fatti dalle assunzioni, dichiara che cosa cambierebbe la conclusione. |
| `emberdoor-core:Emberdoor PMO` | Stato rispetto al piano, rischi con un responsabile, previsioni come intervalli, cattive notizie subito. |

Tutti e tre impostano `keep-coding-instructions: true`: aggiungono un registro alle istruzioni di
programmazione integrate invece di sostituirle.

## Configurazione

`emberdoor init` scrive `.emberdoor/config.json`. Il kernel legge le chiavi qui sotto; un valore del tipo
sbagliato viene ignorato a favore del default e segnalato da `emberdoor doctor`, e una chiave sconosciuta
viene conservata ma segnalata come `unknown setting`. La tabella è generata da `readConfig()` in
`plugins/emberdoor-core/lib/emberdoor.mjs`. Messaggi e override sono nel
[riferimento della configurazione](/it/reference/configuration/).

<!-- gen:config:start -->
| Chiave | Tipo | Default | Effetto |
|---|---|---|---|
| `indexTokenBudget` | positive number | `4000` | Tetto di `.emberdoor/memory/INDEX.md`. I fatti oltre il budget restano fuori dall'indice, non vengono cancellati. |
| `handoffSummaryTokenBudget` | positive number | `300` | Dimensione obiettivo del riepilogo restituito da un subagent, letta dal firewall di contesto. |
| `enforcement` | "gate" \| "warn" \| "off" | `"gate"` | `gate` blocca; `warn` trasforma i blocchi in una richiesta all'utente; `off` disattiva ogni hook di guardia, il firewall dei subagent e il connector gate. |
| `protectedPaths` | array of glob strings | 41 glob | Le scritture su un percorso corrispondente chiedono conferma all'utente. L'elenco predefinito contiene workflow CI, lockfile, migrazioni applicate, i file di configurazione di Emberdoor e le configurazioni di lint, formatter e soglie di coverage. |
| `readBeforeWrite` | boolean | `true` | Chiede conferma alla prima scrittura su un file esistente che la sessione non ha mai letto. |
| `secretScan` | boolean | `true` | Nega le scritture che mettono un pattern di credenziale in un file tracciato. |
| `verifyOnStop` | boolean | `true` | Abilita il gate `verify-before-claiming` su `Stop` e `SubagentStop`. |
| `defaultBranchCommit` | "off" \| "ask" \| "deny" | `"ask"` | Cosa fa il gate di shell quando Claude fa un commit sul ramo predefinito: chiederti, rifiutare, o non dire nulla. |
| `memoryRetrieval` | object { maxFacts, minScore, promptMinScore } | `{"maxFacts":8,"minScore":1,"promptMinScore":3}` | `maxFacts` (numero positivo) limita i risultati di `memory_search` e, come `min(5, maxFacts)`, i fatti che l'hook `UserPromptSubmit` inietta. `minScore` (numero >= 0, predefinito `1`) filtra i risultati di `memory_search`. `promptMinScore` (numero >= 0, predefinito `3`) è il punteggio che un fatto deve raggiungere perché l'hook lo inietti. |
| `tokenBudgets` | object | `{}` | Budget di token per workflow. Una voce con `mode: "stop"` viene rifiutata con un messaggio. |
| `learning` | object { correctionSessions } | `{"correctionSessions":0}` | In quante sessioni diverse va espressa la stessa preferenza innocua (lingua, formato, nomi, strumento) prima che venga scritta in memoria senza revisione. `0` = mai, il valore predefinito: la accende una persona. |
| `overheadBudget` | object { eagerTokens, recallTokens } | `{"eagerTokens":5000,"recallTokens":150}` | Tetti di `emberdoor tokens --budget`: `eagerTokens` (predefinito `5000`) per ciò che Emberdoor aggiunge una volta per sessione, `recallTokens` (predefinito `150`) per ciò che aggiunge a un prompt a cui nessun fatto registrato risponde. Nessun hook la legge: cambia solo il codice di uscita di quel comando. |
| `lateral` | { "enabled": boolean } | `{"enabled":false}` | Attiva la card "Scan wide, strike narrow" iniettata nei subagent pilota. |
| `lateralStrike` | "off" \| "warn" \| "block" | `"off"` | Cosa fa `strike-check` quando la risposta di un agente pilota non ha la riga `STRIKE:`. |
| `runtime` | object { unsupported: "warn" \| "block" } | `{"unsupported":"warn"}` | Cosa succede quando la versione di Claude Code in esecuzione non esegue una protezione che il progetto ha attivato (il [preflight di compatibilità](/it/reference/compatibility/#il-preflight)). `warn`, il valore predefinito, lo dice una volta per sessione e in `emberdoor doctor`. `block` in più nega ogni chiamata Bash, PowerShell, di scrittura file e MCP finché Claude Code non viene aggiornato o una persona non registra un override con scadenza per `runtime-unsupported`; nega anche quando la versione non può essere letta. `enforcement: "warn"` non lo attenua; `enforcement: "off"` lo spegne insieme a ogni altro gate. Tra più directory `.emberdoor/` che governano, un solo `block` vince. |
| `verify` | object { gate, profiles, stacks, claims, unrecognised, refuse, warnings, subagents } | `{"gate":"receipt","profiles":{},"stacks":[],"claims":{},"unrecognised":"claim","refuse":"phrases","warnings":false,"subagents":true}` | Il gate di completamento. `gate`: `receipt` (predefinito) richiede una ricevuta di verifica ricostruita dall'hook; `phrase` lascia solo il rifiuto della 0.3.5, senza ricevuta, per poterli misurare entrambi. Che cosa conta come comando di verifica si decide in quest'ordine: `profiles`, i comandi che il progetto dichiara (`test`, `build`, `lint`, `typecheck`, ciascuno una lista) — per qualunque stack, e un tipo indicato qui sostituisce ciò che è stato rilevato; poi uno stack riconosciuto, prima uno di `stacks` e poi uno dell'elenco distribuito; poi, in mancanza di entrambi, i comandi eseguiti dai workflow di CI del progetto; senza nessuno dei tre la ricevuta lo dice (`emberdoor doctor` stampa lo stato come `verify profile`). `stacks`: stack che il progetto aggiunge senza toccare un file del plugin, ciascuno `{ "id", "markers": [file], "profile": { tipo: comando }, "recognise": { tipo: [comandi] } }`; uno con l'id di uno stack distribuito lo sostituisce. `claims`: quali tipi di comando sostengono quale tipo di dichiarazione (`test`, `build`, `lint`, `typecheck`, `done`); per impostazione predefinita ogni dichiarazione richiede il proprio tipo e `done` richiede `test`. `unrecognised`: `claim` (predefinito) tratta come dichiarazione di completamento un turno che ha modificato un file diverso dalla documentazione, qualunque sia la sua formulazione; `silent` controlla solo le formulazioni che il gate riconosce. `refuse`: quali dichiarazioni vengono rifiutate; ciò che il gate legge di ogni altra va nella ricevuta. `phrases` (predefinito): gli stop che il gate della 0.3.5 rifiutava, decisi dal suo stesso codice. `claims`: anche un messaggio che dice che test, build o controlli sono passati quando la registrazione lo contraddice o non contiene nulla. `warnings`: `false` (predefinito) non mostra nulla della ricevuta; `true` la mostra all'utente e all'agente che ha avviato un subagente. Sperimentale: 8 avvisi su 30 presi a campione erano giusti. I [Limiti](/it/start/limits/#che-cosa-rifiuta-il-gate-di-completamento) riportano le misure che motivano i due valori predefiniti. `subagents`: `false` lascia `SubagentStop` scoperto. |
| `tdd` | object { level, failFirst } | `{"level":"warn","failFirst":true}` | Evidenza dell'ordine dei test letta dal transcript. `level`: `warn` (predefinito) registra nella ricevuta e come metrica `tdd_order_warning` quando il sorgente è stato scritto prima di qualsiasi esecuzione di test fallita; `off` registra solo il verdetto. Non blocca mai: `gate` viene rifiutato. `failFirst`: `true` (predefinito) cerca, in una correzione di bug, un test fallito prima della correzione e un'esecuzione passata dopo, e registra `no fail-first proof` quando manca. |
| `hookTiming` | boolean | `true` | Scrive un evento hook_timing per ogni esecuzione di un hook (solo nome dell'hook, nome dello strumento, codice di uscita e durata; nessun comando, nessun percorso). Attivo per impostazione predefinita dopo emberdoor init. |
| `scale` | scale id | — | L'asse di scala (`solo`, `sme`, `enterprise`; vedi `profiles/scales.json`). Nessun default: una scala non impostata viene segnalata da `emberdoor doctor`, mai inventata. |
| `connectors` | { gate, toolClasses, map } | `{}` | `gate: false` disattiva il connector gate; `toolClasses` associa `local`, `read`, `outward` e `irreversible` a espressioni regolari sui nomi completi `mcp__` degli strumenti; `map` indica, per ogni id del [catalogo dei connettori](/it/reference/connectors/), il nome o i nomi del tuo server MCP, per `emberdoor doctor`. |
<!-- gen:config:end -->

## Limiti

- I conteggi di token sono stime a circa quattro caratteri per token, non output di un tokenizer.
  Bastano per far rispettare i budget; per il consumo fatturato usa `/cost` e `/usage`.
- `memory_search` è punteggio per parole chiave, non ricerca semantica. Un fatto il cui titolo usa
  parole diverse dalla tua query può non emergere.
- Il gate `Stop` legge tutto il trascritto quando l'ultimo messaggio contiene una delle sue frasi. Per la
  ricevuta legge gli ultimi 64 KiB, e fino a 4 MiB dove quelli non bastano: una dichiarazione il cui comando di verifica sta più indietro viene registrata come non misurabile, non bloccata.
