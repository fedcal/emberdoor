---
title: Compatibilità
description: Quale versione di Claude Code prende di mira Emberdoor, quali campi dello schema dei plugin usa e come verificare la propria installazione.
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

## Requisiti

| Requisito | Versione | Cosa succede sotto |
|---|---|---|
| Claude Code, il più recente controllato | **2.1.358** | La CI valida ogni manifest con la 2.1.352. I campi di hook, manifest e agenti usati da Emberdoor sono stati letti dal binario l'ultima volta sulla 2.1.332; sulla 2.1.352 sono stati eseguiti i controlli elencati [più sotto](#versioni-controllate) |
| Node.js | **22 o successiva**, sul `node` che il PATH risolve | Ogni voce di hook esegue `node` dal PATH. Se non parte, ogni chiamata soggetta a gate (Bash, PowerShell, Write, Edit, NotebookEdit, `mcp__*`) è bloccata in ogni progetto, inizializzato o no; per recuperare disabilita il plugin con `/plugin`. `emberdoor doctor` controlla prima il runtime |

Non ci sono altre dipendenze a runtime. `npm install` non è mai necessario per usare Emberdoor: ogni
file eseguibile usa soltanto la libreria standard di Node.js.

### Minimi di Claude Code

Alcune protezioni richiedono una versione minima di Claude Code. Emberdoor tiene i minimi in un solo
file di dati, li controlla da sé (vedi [il preflight](#il-preflight)), e questa tabella è generata
da quel file.

<!-- gen:floors -->
| Protezione | Richiede Claude Code | Come è noto il minimo | Cosa riporta il preflight sotto il minimo | Dettaglio |
|---|---|---|---|---|
| un gate che supera il timeout o non riesce ad avviarsi nega la chiamata (`onFailure: "block"`) | **2.1.295** o successiva | versione minima nel riferimento degli hook | **INACTIVE**: `emberdoor doctor` fallisce (exit 1) | Ogni voce di gate in `hooks.json` lo imposta, così un crash o un timeout nega la chiamata. Il riferimento degli hook indica la 2.1.295 come prima versione con la chiave; il comportamento sotto quella versione non è stato misurato, quindi il preflight lo considera assente: un gate che supera il timeout o non riesce ad avviarsi lascia passare la chiamata |
| i comandi shell che una skill inietta durante il caricamento sono controllati da guard-bash (`PreSkillShellCommand`) | **2.1.332** o successiva | tracciato nel binario | **INACTIVE**: `emberdoor doctor` fallisce (exit 1) | Sotto il minimo la voce è ignorata con un avviso, gli altri hook si caricano comunque e un comando shell che una skill inietta durante il caricamento viene eseguito senza alcun hook (tracciato sulla 2.1.330; le versioni precedenti non sono state tracciate) |
| in modalità headless (`claude -p`) un gate che chiede conferma riceve un diniego | misurato su **2.1.337** | una sola misura, su quella versione | **could-not-measure**: `emberdoor doctor` esce con 2 | Sulla 2.1.337, in `claude -p` con modalità di permesso `default` o `dontAsk`, ogni `ask` di un hook (percorso protetto, read-before-write, connector gate) diventa un diniego. `bypassPermissions` non è stato misurato, e nemmeno alcuna versione precedente: sotto la 2.1.337 il preflight riporta could-not-measure, non inactive |

Fonte: `plugins/emberdoor-core/data/runtime-support.json`, rivisto il 2026-12-17; ogni minimo è quello dichiarato in `AUTHORING.md`, e un test fallisce se differiscono. La versione più recente su cui è stato verificato qualcosa è la 2.1.358: su una più recente `emberdoor doctor` aggiunge una nota, perché un minimo non è un test di quella versione.
<!-- /gen:floors -->

### Il preflight

Una protezione che la tua versione di Claude Code non esegue non è mai assente in silenzio. Lo
dicono tre punti:

- **`emberdoor doctor`** stampa la versione di Claude Code che ha letto e una riga per protezione:
  `protection active`, `protection INACTIVE on Claude Code <versione>` oppure
  `protection could-not-measure`. Esce con `1` quando una protezione il cui flag è attivo è
  inattiva, e con `2` quando nulla è fallito ma la versione non è stata letta, o una protezione
  non è mai stata misurata su quella versione. Una protezione che il progetto ha spento
  (`enforcement: "off"`) è una `note`.
- **All'avvio della sessione** l'hook `session-start` restituisce un messaggio per te, una volta
  per sessione, quando una protezione attiva non è in funzione o non è stata misurata sulla tua
  versione, o quando la versione non è stata letta. Dice che cosa non viene controllato e che cosa
  fare: aggiornare Claude Code (`claude update`). Claude riceve lo stesso testo in cima al suo
  contesto a ogni avvio. L'hook non blocca mai la sessione. Quando ogni protezione è in funzione
  non dice nulla, e quando la versione non è stata letta dice esattamente questo: non riporta mai
  una protezione come attiva su una versione che non ha letto.
- **`runtime.unsupported`** in `.emberdoor/config.json` decide che cos'altro succede. `"warn"`, il
  valore predefinito, si limita a dirlo. `"block"` in più nega ogni chiamata Bash, PowerShell, di
  scrittura file e MCP, con il motivo, quando una protezione attiva non è in funzione o la
  versione non può essere letta. Un hook `SessionStart` non può fermare una sessione, quindi il
  blocco agisce sulla prima chiamata sottoposta a gate, non sull'avvio. `enforcement: "warn"` non
  trasforma il diniego in una richiesta; `enforcement: "off"` lo spegne insieme agli altri gate che seguono `enforcement`.
  Una persona può accettare la lacuna per un periodo con un override con scadenza per
  `runtime-unsupported` in `.emberdoor/overrides.json`. Vedi
  [Configurazione](/it/reference/configuration/).

**Come viene letta la versione.** L'input degli hook non ha un campo versione e la documentazione
di Claude Code non nomina alcuna variabile per questo (riferimento degli hook e riferimento delle
variabili d'ambiente, letti il 2026-12-08). Misurato sulla 2.1.339 lo stesso giorno, gli hook e gli
strumenti avviati da Claude Code ricevono `AI_AGENT=claude-code_2-1-339_harness` (il suffisso
cambia tra hook e strumenti). Emberdoor legge prima quella. Sulla 2.1.352 il valore dato a uno
strumento è stato riletto e ha la stessa forma (`claude-code_2-1-352_agent`, 2026-12-17); quello dato
a un hook no. Quando manca o ha un'altra forma, Emberdoor
esegue `claude --version` con un limite di 3 secondi e indica la risposta come "the `claude` on
PATH", perché può essere un'installazione diversa dalla sessione in esecuzione. Quando nessuna
delle due risponde, il risultato è could-not-measure.

**Che cosa il preflight non stabilisce:**

- `AI_AGENT` non è documentata ed è stata misurata in un hook solo sulla 2.1.339. Non è stato misurato se una
  versione più vecchia la imposta, e le versioni più vecchie sono proprio quelle a cui si
  riferiscono i minimi. Su una versione che non la imposta, senza `claude` nel PATH, ottieni
  could-not-measure, non una lacuna con un nome.
- Un minimo non è un test su un intervallo. Nulla qui verifica una versione più recente
  dell'ultima controllata; su una versione simile `emberdoor doctor` stampa una nota.
- Sotto l'unica misura in headless (2.1.337) lo stato è could-not-measure, quindi
  `emberdoor doctor` esce con `2` dalla 2.1.332 alla 2.1.336 anche se quell'intervallo esegue le
  altre due protezioni. Una protezione non misurata viene segnalata, e non attiva il `block`.
- Che Claude Code mostri all'utente il `systemMessage` di un hook è tratto dal riferimento degli
  hook ("Warning message shown to the user"); qui non è stato osservato in un terminale
  interattivo. Per questo lo stesso testo va anche a Claude, con l'istruzione di dirtelo.
- Il file di dati non è coperto dal manifest di integrità degli hook, che elenca script, non dati.

### Linee di Node.js supportate

<!-- gen:node -->
| Linea Node | Nome in codice | Stato alla data di rilevazione | Fine vita |
|---|---|---|---|
| `22` | Jod | LTS in manutenzione | 2027-04-30 |
| `24` | Krypton | LTS in manutenzione | 2028-04-30 |
| `26` | Lithium | LTS attiva | 2029-04-30 |

Il minimo di Emberdoor è Node 22, la linea più vecchia elencata. Fonte: `scripts/data/node-lts.json`, rilevato il 2026-11-30 dal calendario di rilascio di Node.js (commit `6065a83`). Il file scade il 2027-04-22: Node 27 entra in Current il 2027-04-22 e Node 22 raggiunge la fine vita il 2027-04-30; rileggi il calendario prima di quelle date. La CI esegue ogni linea della tabella. Le linee fino alla 26 inclusa seguono il calendario precedente. Da Node 27 una nuova linea nasce ogni anno a ottobre e resta 36 mesi dalla prima release Current alla fine vita.
<!-- /gen:node -->

### Versioni controllate

Queste versioni di Claude Code sono state controllate. I minimi indicati sopra vengono dalla documentazione o da una sola misura, non da una prova su un intervallo:

| Versione | Che cosa è stato controllato | Quando |
|---|---|---|
| 2.1.247 | Lo schema dei plugin, letto dalla documentazione ufficiale mentre si scriveva il progetto | 2026-08-27 |
| 2.1.250 | Gli schemi dei componenti e il contratto degli hook di `AUTHORING.md`, sul binario installato | 2026-08-28 |
| 2.1.330 | Come il loader dei plugin tratta la chiave sconosciuta `PreSkillShellCommand`, tracciato nel binario | Registrato nel changelog della 0.2.1 |
| 2.1.332 | I 34 eventi degli hook, sul binario e sul riferimento degli hook | 2026-11-29 |
| 2.1.332 | §1 di `AUTHORING.md` riverificato sul binario: l'enumerazione degli eventi, gli schemi di input e di output degli hook (`decision: "block"` e `updatedToolOutput` su `PostToolUse`), la funzione del budget di `SessionEnd`, l'insieme degli strumenti negati ai subagent (`TaskOutput` rimosso; aggiunti `propose_skills` e `WaitForMcpServers`) e i campi di agenti, skill e manifest aggiunti dopo la 2.1.250. `claude plugin validate --strict` è passato su ogni plugin e sul marketplace | 2026-11-30 |
| 2.1.337 | In modalità headless (`claude -p`) l'`ask` di un hook diventa un diniego; un matcher a espressione regolare su `PreToolUse` scatta | 2026-12-05 |
| 2.1.339 | Che cosa riceve un hook: l'input di `SessionStart` e `UserPromptSubmit` non ha un campo versione; l'ambiente dell'hook contiene `AI_AGENT=claude-code_2-1-339_harness` | 2026-12-08 |
| 2.1.352 | `claude plugin validate --strict` passa su ogni plugin e sul marketplace; lo stesso validatore accetta ogni evento elencato nel §1.5 di `AUTHORING.md` (35) e ne segnala uno inventato; i valori di `--effort`; la forma di `AI_AGENT` in uno strumento | 2026-12-17 |
| 2.1.352, solo letto | Le pagine di documentazione citate da `AUTHORING.md` e le voci del changelog dalla 2.1.333 alla 2.1.352 che riguardano ciò che Emberdoor usa, trovate con una ricerca. Nulla di quanto letto lì è stato provato, se non lo dice la riga sopra. Il binario contiene bytecode compilato, quindi le tracce fatte sulla 2.1.332 non si sono potute ripetere | 2026-12-17 |
| 2.1.358 | `claude plugin validate --strict` passa su ogni plugin e sul marketplace; le scelte di `--effort` sono invariate. È stato letto il changelog dalla 2.1.353 alla 2.1.358; nessun hook è stato eseguito | 2026-12-24 |

L'intestazione di `AUTHORING.md` indica che cosa è stato tracciato sulla 2.1.332 e che cosa è stato eseguito o
letto sulla 2.1.352 e sulla 2.1.358; la 2.1.250 è la base precedente. Le versioni assenti da questa tabella non sono state controllate.

Il gate `PreSkillShellCommand`, che applica `guard-bash` ai comandi che le skill iniettano mentre si
caricano, richiede Claude Code **2.1.332 o successivo**. Sui runtime più vecchi la voce viene
ignorata con un avviso e gli altri hook si caricano comunque (verificato sulla 2.1.330; le versioni
precedenti non sono state tracciate). Lì i comandi iniettati restano senza gate. La CI valida i
manifest con Claude Code 2.1.352.

## Campi dello schema da cui Emberdoor dipende

Emberdoor non usa tutto lo schema dei plugin. Usa queste parti, e una versione di Claude Code priva di
una di esse non lo eseguirà correttamente.

| Campo o funzionalità | Dove | Perché serve a Emberdoor |
|---|---|---|
| `dependencies` in `plugin.json` | ogni verticale | Ogni verticale dichiara `emberdoor-core`, quindi installandone una arriva il kernel |
| `bin/` aggiunto al PATH | `emberdoor-core` | Porta `bin/emberdoor.mjs` a portata di mano. Claude Code aggiunge la directory, non uno shim, quindi il nome sul PATH è `emberdoor.mjs` — vedi [CLI](/it/reference/cli/) |
| `mcpServers` fuso da `.mcp.json` | `emberdoor-core` | Registra il server MCP `emberdoor` |
| `hooks` fusi da `hooks/hooks.json` | `emberdoor-core` | Registra i dodici script di hook |
| `workflows/` | `emberdoor-core` | Tre workflow dinamici |
| `outputStyles` da `output-styles/` | `emberdoor-core` | Tre stili di output |
| Oggetto libero `metadata` | ogni plugin | Porta `emberdoor.vertical` e `emberdoor.contracts` |
| `defaultEnabled` | ogni plugin | `true` sul kernel, `false` su ogni verticale |
| `effort` degli agenti | ogni agente | L'instradamento per effort è metà dell'economia dei token |
| `isolation: worktree` sugli agenti | ops, research | Chi scrive in parallelo ha bisogno di checkout isolati |
| `memory: project` sugli agenti | quasi tutti | Memoria di agente persistente fra sessioni |
| `context: fork` e `agent:` sulle skill | `compliance-scan` e altre | Esegue una skill attraverso un agente nominato nel proprio contesto |
| `disable-model-invocation` sulle skill | `emberdoor-init` | Invocabile solo dall'utente |
| Condizioni `if` degli hook | contratto di authoring | Documentate per chi scrive asset |
| Evento hook `SubagentStop` | `emberdoor-core` | Il firewall di contesto |
| `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}`, `${CLAUDE_PROJECT_DIR}` | hook, `.mcp.json` | Risoluzione dei percorsi |

Il server MCP dichiara la versione di protocollo `2025-06-18` e implementa `initialize`, `ping`,
`tools/list`, `tools/call`, `resources/list` e `resources/read`. Non implementa prompt, sampling né
sottoscrizioni.

## Come verificare

### Claude Code

```
/help
```

La versione è mostrata nell'intestazione. La versione più recente su cui Emberdoor è stato controllato è la 2.1.358. `emberdoor doctor` stampa la versione che ha letto e lo stato di ogni protezione su di essa (vedi [il preflight](#il-preflight)).

### Node.js

```bash
node --version
```

La CI prova ogni linea LTS di Node supportata (`scripts/data/node-lts.json`) su Linux, macOS e Windows. Se stampa qualcosa sotto `v22`, la CLI, gli hook e il server MCP non sono stati
provati sulla tua versione e potrebbero fallire. Nient'altro in Emberdoor dipende da Node.

### Emberdoor stesso

```bash
node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" doctor
```

`emberdoor` non è di per sé un comando sul PATH: Claude Code aggiunge la directory `bin/` del plugin
senza creare uno shim, quindi l'eseguibile è `emberdoor.mjs`. Chiamalo esplicitamente con
`node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" doctor`, oppure crea un alias. Se anche questo
fallisce, `emberdoor-core` non è installato — riavvia Claude Code o esegui `/reload-plugins`.

`emberdoor doctor` verifica stato, memoria, runbook, override e artefatti della blackboard, ed esce con
codice diverso da zero se qualcosa fallisce. L'elenco completo dei controlli è in
[CLI](/it/reference/cli/).

### Plugin e MCP

```
/plugin
```

Elenca i plugin installati e se ciascuno è abilitato. `emberdoor-core` dev'essere presente e
abilitato; ogni verticale installata dev'essere elencata con `emberdoor-core` soddisfatto come
dipendenza.

```
/mcp
```

Deve elencare un server chiamato `emberdoor`. Se manca, `.mcp.json` non è stato fuso — verifica che
`emberdoor-core` sia abilitato e non solo installato.

### Asset, se stai contribuendo

```bash
node scripts/validate-assets.mjs
```

Valida ogni asset rispetto a `AUTHORING.md`, inclusi gli enum di modello ed effort e il limite di
500 righe per il corpo delle skill.

## Versionamento

**Le versioni dei plugin si muovono in lockstep** dalla `0.2.1`: ogni manifest di plugin e la voce
del marketplace riportano lo stesso numero, e un solo tag `vX.Y.Z` copre il repository. Prima le
versioni avanzavano in modo indipendente: la `0.2.0` aveva `emberdoor-core` alla `0.2.0` e le verticali
alla `0.1.1`. La numerazione
riparte dopo la patch 10: `0.2.9`, `0.2.10`, `0.3.0`, `0.3.1` … `0.3.10`, `0.4.0` …, quindi un minore
contiene al massimo undici rilasci. Un numero di versione non indica una fase della roadmap: le fasi
hanno un nome nella roadmap. In caso di dubbio leggi il `.claude-plugin/plugin.json` del plugin.

Ogni verticale dichiara `"dependencies": [{ "name": "emberdoor-core", "version": "^0.4.0" }]`. Il
caret su una versione `0.x` fissa il **minore**, quindi `^0.4.0` significa `>=0.4.0 <0.5.0`: una
verticale fissata a `^0.2.0` **non** è soddisfatta da un kernel `0.3.0`. Ogni intervallo viene
riscritto a ogni minore, nello stesso commit dell'aumento di versione, quindi **aggiorna insieme il
kernel e le verticali** quando cambia il minore. Tutte e dodici le
verticali hanno dichiarato `^0.1.0` per un certo tempo dopo che il kernel era passato alla
`0.2.0`, ed è per questo che qui i range sono scritti in modo esplicito.

I contratti sono versionati indipendentemente dai plugin, nel nome del file: `finding.v1`, `adr.v1`
e così via. Un cambiamento rompente a un contratto aggiunge `*.v2` e lascia `*.v1` al suo posto,
così un agente più vecchio continua a validare. `handoff.v2` è il primo caso: ha allargato un enum
`status` obbligatorio e chiuso, cosa che non si può fare sul posto senza che ogni consumatore
scritto sui tre valori originali prenda in silenzio il suo ramo di default.

## Limiti noti

- **Un comando in background può sembrare finito.** Quando Claude Code sposta un comando in
  background, il risultato non riporta errori e dalla 2.1.349 un hook `PostToolUse` può vedere un successo
  vuoto (changelog, qui non catturato). L'hook `stop-verify.mjs` accetta allora un'esecuzione di test non ancora
  finita. Il registro delle azioni di `emberdoor-business` segna invece quel comando come `pending`, non `ok`.
  Vedi i [Limiti](/it/start/limits/).
- Il contratto degli hook di Emberdoor è stato riverificato sul binario della 2.1.332 il 2026-11-30
  (la prima verifica, sulla 2.1.250, è del 2026-08-28). Una versione più recente di Claude Code che
  cambiasse i nomi dei campi nel payload degli hook — `last_assistant_message`, `transcript_path`,
  `worktree_path`, `reason`, `agent_type` — degraderebbe in silenzio i gate che li leggono, poiché un
  hook di gate che non riesce a leggere il proprio input ora nega la chiamata (fail closed) in un progetto inizializzato e dice che l'input era illeggibile; gli hook di contesto e di registro non esprimono alcun parere.
- Il gate `Stop` analizza il file di trascritto come righe JSON. Un cambiamento a quel formato
  disattiva il gate anziché rompere la sessione.
- Emberdoor non registra alcun hook `WorktreeCreate`, quindi nulla collega lo stato di Emberdoor dentro
  un worktree. Il contenuto di `.emberdoor/` che è committato arriva tramite git; `.emberdoor/blackboard/`
  è gitignorato e quindi per-worktree. `.worktreeinclude` copia file per file e salta i symlink,
  perciò una directory elencata che ne contenga arriva incompleta.
- Emberdoor è un progetto open source indipendente. Non è affiliato ad Anthropic, non è approvato né
  sponsorizzato da Anthropic, e non offre alcuna garanzia sulle release future di Claude Code.
