---
title: CLI
description: Ogni sottocomando di emberdoor, con i suoi flag e argomenti reali e la forma esatta di ciò che stampa.
sidebar:
  order: 1
last_reviewed: "2026-12-08"
---

`emberdoor` è uno script Node.js distribuito in `plugins/emberdoor-core/bin/emberdoor.mjs`. Claude Code aggiunge la directory `bin/` di un plugin al PATH, ma non crea alias e non toglie l'estensione: sul PATH c'è `emberdoor.mjs`, mai `emberdoor`. L'invocazione che funziona sempre è quella esplicita:

```bash
node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" doctor   # da un asset del plugin
node plugins/emberdoor-core/bin/emberdoor.mjs doctor      # da un checkout del repository
```

Ha zero dipendenze a runtime e ogni sottocomando è sicuro da rieseguire. Nel resto della pagina `emberdoor` è l'abbreviazione di quel comando.

## Risoluzione della radice di progetto

Ogni sottocomando risolve la radice allo stesso modo: parte da `CLAUDE_PROJECT_DIR` se impostata,
altrimenti dalla directory di lavoro corrente, e risale finché non trova una directory che contiene
`.emberdoor/` o `.git/`. Se non trova nessuna delle due, ricade sulla directory di partenza.

`emberdoor help` stampa la radice risolta: è il modo più rapido per verificare di operare sul progetto
che credi.

## Comandi

<!-- gen:help -->
```text
emberdoor — Emberdoor for Claude Code

  emberdoor init                  create or repair .emberdoor state in this project
  emberdoor doctor                check state, memory, runbooks, artifacts, hook integrity,
                                MCP health and coexistence (exit 0 ok, 1 failed, 2 could-not-measure)
  emberdoor memory index          rebuild the memory index
  emberdoor memory search <q>     search stored facts
  emberdoor memory candidates     list pending correction candidates (not memory)
  emberdoor memory prune          list expired, superseded and malformed facts, and the
                                facts that fall outside the index token budget
  emberdoor tokens                report what this project's memory costs per session, each figure
                                labelled estimated or measured
  emberdoor tokens --budget       what Emberdoor itself adds to a session and to a prompt, against the ceilings of
                                overheadBudget (exit 0 within, 1 over, 2 could-not-measure) [--enabled] [--json]
  emberdoor usage ingest <file>   record measured token counts from OTLP metrics or a transcript [--wave n] [--workflow n]
  emberdoor connectors credentials [path]
                                  fail on a .p8 file or a JSON private_key field
  emberdoor models audit          check every agent's declared model and effort against the model
                                registry and its work class (exit 0 clean, 1 findings, 2 could-not-measure)
                                [--agents <dir>]... [--registry <file>] [--classes <file>] [--scales <file>]
                                [--today YYYY-MM-DD] [--json]
  emberdoor records check         say where the chained records (actions, decisions, approvals, named files) no longer match [seal|anchor]
  emberdoor rules check           can the project's own rules (.emberdoor/rules.json) be applied, and does each do what
                                its examples say? exits 0, 1 or 2; an agent's writes are held to them from the first session
  emberdoor rules list            the same rules in words, and which are in force; the ones you keep for every project too
  emberdoor rules example         a valid rules file to start from, on standard output
  emberdoor rules install <pack.json> [--project]   add a pack of rules to the ones you keep for every project, or to this
                                project's; two packs that speak about the same files are refused, with both names
  emberdoor rules promote         the corrections you gave that wait, with their ids; with <id> --rule <rule.json>
                                --accepted-by "<name>" it prints one as a rule with its origin, for a person to put in the file
  emberdoor rules audit           which rules of your CLAUDE.md files a gate enforces here, which a hook could enforce and
                                none does, and which no hook can decide; exits 0, 1 or 2, no model call [--json] [<file.md> ...]
  emberdoor gates report          count blocked, escalated and overridden gate events per built-in gate id
  emberdoor bench hooks [--n 50] [--out f [--force]]  time every hook, print p50/p95/max (measured and published, no budget)
  emberdoor bench compare <a> <b>   exit 1 when a hook's p95 grew past the threshold (local tool, not a CI gate)
  emberdoor bench noise <runs...>   spread across runs of the same code; rejects a tighter --threshold
  emberdoor gates corpus          run the benign corpus through guard-bash: false-block rate per gate, with its denominator
  emberdoor gates report --rules  the same, with one row per own rule by its id: these are your words, read them first
  emberdoor gates report --labels <file> [--labels <file2>]
                                precision per gate with Wilson intervals from human labels; kappa with two labellers
                                from the local metrics log: counts and ids only, nothing is transmitted
                                (exit 0 measured, 2 could-not-measure) [--json]
  emberdoor transcript stats <file>     measure a session transcript before reading it: counts and line numbers, <= 2000 characters
  emberdoor transcript slice <file> <from> [<to>]
                                print the text of up to 50 records, redacted (some credentials may
                                still print) and bounded by diagnose.maxFieldChars
  emberdoor transcript diagnose <file> [--excerpts] [--json] [--out <file>]
                                cited diagnosis of one session (review.v1 with --json), local only: no transcript
                                text unless --excerpts, where some credentials may still print;
                                --out needs "diagnose": { "export": true } (exit 0 produced, 2 could-not-measure)
  emberdoor delivery check        what is configured and missing on the way to production, from .emberdoor/delivery.json
                                (plugin emberdoor-delivery, incubating; exit 0 complete, 1 something to fix, 2 could-not-measure)
                                [--online] asks your forge with your read-only token [--json]
  emberdoor config show           the configuration in effect, one line per key (exit 0 every layer file that
                                exists was read and no personal value was refused, 1 a value was refused or
                                a tracked local file is ignored, 2 a layer file could not be read)
                                [--origin] adds where each value comes from, its lock and what a personal
                                layer did to it  [--strict] exits 1 when a key is loosened  [--json]
  emberdoor security              what Emberdoor blocks, asks and misses, one row per category [--json]
                                [--table] every category at every level  [--explain <category>]
                                (exit 0 printed, 1 a mistake in securityLevels, 2 could-not-measure)
  emberdoor hooks list            every hook the enabled plugins register, from one registry: class, state in
                                this project, the key that switches it off and what a crash does (exit 0
                                every hook is declared, 1 one is not, 2 could-not-measure) [--json]
                                [--plugins-dir <dir>]
  emberdoor packs [list]          every pack the kernel loader reads from enabled plugins
  emberdoor packs show <ref>      one resolved pack as JSON [--profile <file>] [--control <id>]
  emberdoor packs check <ref>     run its checks[] into check-result.v1 (exit 0 clean, 1 failed,
                                2 could-not-measure) [--control <id>] [--plugins-dir <dir>]
  emberdoor register list        every register the enabled plugins describe, and which this project keeps
  emberdoor register show|example <id>   its fields and rules, or a starting file [--csv]
  emberdoor register check [id]   check the rows a project keeps (exit 0 every rule holds, 1 findings,
                                2 could-not-measure) [--file <path>] [--on YYYY-MM-DD] [--json]
  emberdoor brief check <file>    [experimental] does a text name the brief it answers, and is that brief there and
                                valid? (exit 0 each one does, 1 one does not, 2 could-not-measure)
  emberdoor notice check <file>   find phrases only a professional may write, and missing notices
                                [--acts <id>,...]; 'stamp' adds the notices, 'list' names the acts
  emberdoor decisions             what waits for you (exit 0 nothing, 1 something, 2 could-not-measure) [--json]
  emberdoor decide <id>           record your own answer; refused where there is no terminal
                                --choose <answer> --by "Your Name" [--reason "..."] [--expires YYYY-MM-DD]
  emberdoor signoff check [file]  was each document put forward signed by a person, as it is now?
  emberdoor departments           the departments, and which are on in this project [--json]
  emberdoor document check <file> what a Word, Excel or PowerPoint file leaves behind for its reader
                                (exit 0 nothing found, review it; 1 found; 2 could-not-measure)
  emberdoor eol check            is each version this project declares still supported, and until when
                                [--root <dir>] [--only a,b] [--exclude dir,dir] [--json]
  emberdoor eol query <p> <v>     the same for one product and version, for example: node 22
  emberdoor eol list              the products it knows, their source and the day it was read
                                (exit 0 supported, 1 out of support, 2 could-not-measure)
  emberdoor inventory build       one entry for every file git knows, with modules, entry points and the NAMES
                                of environment variables; --budget <tokens> makes a reading list of files git
                                tracks (exit 0 everything was read, 2 something could not be read whole)
  emberdoor inventory status [--all]  is the inventory still true (exit 0 no file git can compare changed, 1 a file
                                changed, 2 no git, none usable or not complete)
  emberdoor inventory show [modules|env|reading|files|ignored]   what was found [--json]
  emberdoor impact check <manifest>   did every file a change-impact.v1 manifest lists change on this branch, or
                                carry a waiver (exit 0 yes, 1 one did not, 2 could-not-measure)
                                [--base <branch or commit>] [--on YYYY-MM-DD]
  emberdoor plan lint <plan.json> what can be computed about a plan.v2: a task with no test, a step that cannot be run, a
                                task against a recorded decision (exit 0 none, 1 findings, 2 could-not-measure)
  emberdoor plan next <plan.json> the first task not done yet, and the line that closes it: plan ran records how each check
                                ended, plan done writes the task in the ledger if all passed (exit 0, 1 stuck or refused, 2 could-not-measure)
  emberdoor impact links [<event>]    which departments a change touches: a price, a market, a policy
  emberdoor stacks [list]         the stacks this repository uses, the files that show it, the pack for each
  emberdoor stacks show <pack>    what a stack pack runs here, and what it leaves to a reader
  emberdoor stacks check [<pack>] run it with the project's own tools; nothing is downloaded (exit 0 clean,
                                1 findings, 2 could-not-measure) [--at <dir>] [--timeout seconds] [--json]
  emberdoor scan                 what the agent configuration lets code do, read offline; --path <dir> for a
                                repository or plugin not yet installed (exit 0 no known pattern found,
                                1 findings, 2 could-not-measure)
  emberdoor runbooks              list available runbooks
  emberdoor validate <id> <file>  validate a JSON artifact against a contract
  emberdoor profile [name]        list or apply a project profile
                                [--scale solo|sme|enterprise] sets the scale axis (profiles/scales.json)
  emberdoor uninstall [--apply]   remove the files install.mjs recorded (dry run unless --apply; --apply only once every gate is off)
  emberdoor repair [--apply]      restore deleted recorded files; modified ones are reported as drift
  emberdoor migrate [--apply]     bring deny and ask rules and local install entries written under a former name
                                or checkout path to the present one, and list the rest (preview unless --apply)

Project root: /home/me/project
```
<!-- /gen:help -->

`runbook` è accettato come alias di `runbooks`. `help`, `--help` e `-h` stampano tutti il blocco di
uso qui sopra. Un comando non riconosciuto stampa `Unknown command "<nome>".`, poi il blocco di uso,
ed esce con `1`.

---

## `emberdoor init`

Nessun argomento.

Crea l'albero `.emberdoor/` (`scratch/`, `memory/`, `memory/facts/`, `runbooks/`, `blackboard/`,
`metrics/`), scrive `.emberdoor/config.json` e `.emberdoor/overrides.json` se non esistono, aggiunge
`.emberdoor/scratch/` e `.emberdoor/metrics/` a `.gitignore` se mancano, e costruisce l'indice di
memoria.

I file esistenti non vengono mai sovrascritti, quindi rieseguirlo ripara anziché azzerare.

```
Initialised Emberdoor state in .emberdoor
Stacks: none that this tool knows was found here.
Next: seed memory with the `emberdoor-init` skill, then run `emberdoor doctor`.
```

Su un progetto che aveva già `.emberdoor/`, la prima parola è `Repaired` invece di `Initialised`.

## Collegamenti in un progetto

Un progetto può arrivare con dei collegamenti simbolici, quindi Emberdoor non ci scrive attraverso.

- `.emberdoor/` stessa, o una cartella del progetto fuori da essa, può essere un collegamento verso un
  altro punto **dentro** il progetto. Se porta fuori, viene rifiutata.
- Una cartella sotto `.emberdoor/`, come `.emberdoor/memory/`, è rifiutata ogni volta che è un collegamento:
  uno che torna nel progetto potrebbe trasformare una scrittura sulla blackboard in una modifica alle
  impostazioni.
- Il file stesso, come `INDEX.md`, `config.json` o `.gitignore`, è rifiutato ogni volta che è un
  collegamento, ovunque porti.
- Un comando nomina il percorso ed esce con `1`. Un hook non si ferma: i gate decidono come prima,
  e la metrica o la riga del registro delle azioni va persa. Lo dicono l'avvio della sessione e
  `emberdoor doctor`.
- Quando la cartella della sessione in `.emberdoor/scratch/` non si può scrivere, il gate
  read-before-write chiede conferma prima di ogni scrittura su un file esistente, e dice perché.

La lettura segue un collegamento solo dentro il progetto. Un fatto, un runbook, un artefatto o l'indice
che in realtà si trova fuori viene lasciato da parte, come se non ci fosse. Le impostazioni sono
l'eccezione: `config.json`, `overrides.json` e `approvals.json` si leggono attraverso un collegamento,
perché servono ai gate.

**Se hai collegato di proposito `.emberdoor/` o una sua cartella** (una memoria condivisa tra
progetti, o un worktree git che punta al checkout principale), metti una cartella vera al posto del
collegamento e copiaci i file. Fino ad allora i suoi fatti e i suoi runbook non arrivano alle sessioni. Per condividere la memoria, fai il commit di `.emberdoor/memory/`: ogni
clone e ogni worktree la avrà. Non esiste un'impostazione che permetta il collegamento, perché anche
quella potrebbe arrivare con il progetto.

## `emberdoor doctor`

Nessun argomento. Legge e riferisce: non crea e non cambia nessun file o cartella del progetto.

Esegue i controlli sullo stato (directory, `config.json`, tipi delle impostazioni, livello di enforcement, fatti, budget dell'indice, titoli duplicati, motivazioni, rollback dei runbook, override scaduti, artefatti della blackboard), poi i controlli che guardano fuori da `.emberdoor`: il runtime `node` nel PATH (stampato per primo), integrità degli hook, salute dei server MCP, livelli dei connettori, coesistenza degli hook, file di regole, righe della scala e righe delle classi di modello. Stampa una riga per controllo. Ogni riga ha il prefisso `  ok  `, ` FAIL `, ` CNM  ` (non misurabile) oppure ` note `. Un controllo fallito aggiunge una seconda riga rientrata con il dettaglio. L'insieme esatto e le parole sono nell'esecuzione catturata qui sotto; il numero di righe dipende da quanti server MCP e override di modello l'installazione dichiara.

| Controllo | Fallisce quando |
|---|---|
| esiste la directory di stato del progetto | la directory manca |
| `config.json` presente e analizzabile come JSON | il file manca, oppure non è JSON valido — e in tal caso ogni impostazione al suo interno viene ignorata |
| ogni impostazione di `config.json` ha il tipo giusto | un'impostazione è analizzabile ma ha il tipo sbagliato, per esempio `"protectedPaths": "**/*.lock"` dove era atteso un array |
| livello di enforcement valido | `enforcement` non è `gate`, `warn` o `off` |
| collegamenti in `.emberdoor/` | Emberdoor dovrebbe scrivere attraverso uno di essi. Vedi [Collegamenti in un progetto](#collegamenti-in-un-progetto) |
| numero di fatti attivi | mai — è informativo |
| indice della memoria | non fallisce mai: una `note` quando `INDEX.md` manca o è vecchio; `emberdoor memory index` lo ricostruisce |
| indice dentro il budget | dei fatti sono stati esclusi per rientrare in `indexTokenBudget` |
| nessun titolo di fatto duplicato | due fatti attivi condividono il titolo, ignorando maiuscole e minuscole |
| ogni decisione e rischio registra la sua motivazione | un fatto `decision` o `risk` non ha una riga `**Why:**` |
| i runbook documentano il rollback | un runbook che parla di deploy, migrazione, rilascio, cancellazione o drop non ha una sezione `## Rollback` |
| nessun override di gate scaduto ancora nel file | un override in `.emberdoor/overrides.json` ha una data `expires` passata, o nessuna nella forma `YYYY-MM-DD` |
| ogni artefatto della blackboard valida sul suo contratto | un artefatto non è analizzabile, ha uno `schema` sconosciuto o mancante, oppure fallisce la validazione |
| segnali (M15) | mai: una riga `note` indica ogni `signal.v1` della blackboard senza `disposition`; `CNM` quando un file di segnali non si può leggere |
| integrità degli hook | uno script di hook, una voce di `hooks.json` o un file di libreria che importa differisce dallo SHA-256 in `hooks/integrity.json` del plugin (`node scripts/hook-integrity.mjs --write` lo rigenera dopo una modifica rivista); `CNM` quando nessun manifest è leggibile |
| salute dei server MCP | un server MCP dichiarato parte ma non risponde a `tools/list` (`FAIL`); `CNM` quando non si riesce a interrogarlo |
| coesistenza degli hook | non fallisce mai: una `note` elenca gli eventi che anche un altro plugin o livello di impostazioni gestisce. Ognuno viene eseguito; la nota è l'elenco. Un plugin con la cartella mancante o chiusa è `CNM` |
| regole rifiutate | non fallisce mai: `CNM` quando una riga di `.emberdoor/memory/learned.jsonl` non si può leggere, una `note` per un rifiuto senza traccia della regola che rifiuta. Nessuna riga se il progetto non ha quel file |
| file di regole | non fallisce mai: una `note` elenca gli agenti citati in `~/.claude/rules/` o `.claude/rules/` che non sono installati |
| `name-collision` | non fallisce mai: una `note` per ogni skill o agente di Emberdoor il cui nome appartiene anche a un'altra skill, comando o agente installato, con il nome completo che sceglie quello di Emberdoor. I comandi integrati in Claude Code non vengono confrontati. `CNM` quando un plugin installato non si può leggere o la sua cartella manca |
| scala (M16) | `scale` non nomina alcuna scala di `profiles/scales.json` (è allora trattata come la più severa). Una scala non impostata è una `note`; una impostata è `ok` ed elenca le otto dimensioni che governa |
| registro delle azioni (M16) | solo sotto una scala che rende obbligatorio il registro: `business.actionLedger` è `false`, `enforcement` è `off`, oppure `emberdoor-business` non è abilitato |
| classe avversariale (M68) | mai: mostra sempre modello ed effort della classe da `agent-classes.json` |
| override di modello (M68) | un override di `scales.json` per la scala attiva non è valido o tocca la classe avversariale; ognuno valido è una `note` che nomina il profilo di scala che lo ha impostato |

<!-- gen:doctor -->
```text
$ emberdoor doctor
  ok   node runtime vXX.Y.Z on PATH (Node 22 is the tested floor)
         <path to node> — the gate hooks run this binary; if `node` cannot start, every gated call is blocked: disable the plugin with /plugin to recover
  ok   project state directory exists
         /home/me/project/.emberdoor
  ok   config.json present and parses as JSON
  ok   every setting in config.json has the right type
  ok   enforcement level is valid ("gate")
 note  security levels in effect (all of it: emberdoor security)
         emberdoor security | gates ON (enforcement: gate, team)
         category    level    origin  what Emberdoor does                          label    does NOT catch
         shell       standard team    destructive commands: denies                 partial  child processes
         git         standard team    commands that lose history: denies           partial  run-time text
         network     standard team    a download piped to a shell: denies          partial  sockets, DNS
         fileWrites  standard team    protected paths: asks; unread files: asks    enforced child processes
         secrets     standard team    writing a credential: denies                 enforced unknown shapes
         connectors  standard team    MCP calls that send or cannot be undone: asks enforced server behaviour
         last change of a level: none in the log
 note  disciplines
         discipline   level     key                 layer    when
         design       warn      disciplines.design  default  before a source change with no approved design
         tests first  warn      tdd.level           default  at the end of a turn, in the receipt
         debug        warn      disciplines.debug   default  before one more fix after several failed ones
         completion   gate      verifyOnStop        team     at the end of a turn
         plan         no level  -                   -        only when emberdoor plan lint is run
         review       no level  -                   -        only when review-status.mjs is run
         finish       no level  -                   -        only when the finish-branch skill is run
  ok   Claude Code 2.1.337 (read from AI_AGENT, which Claude Code sets for the hooks and tools it starts)
  ok   protection active: a gate that outlasts its timeout or cannot start denies the call (`onFailure: "block"`) — Claude Code 2.1.295 or later
  ok   protection active: shell commands that a skill injects while it loads are checked by guard-bash (`PreSkillShellCommand`) — Claude Code 2.1.332 or later
  ok   protection active: in headless mode (`claude -p`) a gate that asks for confirmation is answered with a denial — Claude Code 2.1.337 or later
 note  verify profile: not detected — no declared command, no known stack and no CI step to go by; a completion claim is recorded as `completed`, never as `verified`; only a phrase such as "all tests pass" is refused
         declare the commands: "verify": { "profiles": { "test": ["<command>"] } } in .emberdoor/config.json (or a whole stack under "verify": { "stacks": [...] })
 note  inventory: none; `emberdoor inventory build` records what is in this repository
 note  scale: not set; resolves to "solo" (run `emberdoor profile <id> --scale solo|sme|enterprise`)
  ok   adversarial-verification: opus/xhigh; no scale override can change it
  ok   nothing under .emberdoor is a link Emberdoor would have to write through
  ok   0 active facts (0 expired or superseded)
  ok   index within budget (~51/4000 tokens)
  ok   no duplicate fact titles
  ok   every decision and risk records its reasoning
  ok   0 runbooks, all mutating ones document rollback
  ok   no expired gate overrides still in the file
  ok   no blackboard artifacts to validate (0 checked — nothing was measured)
  ok   no signals on the blackboard (0 read)
  ok   hook integrity: match (emberdoor-core: 166 files, 21 entries)
  ok   MCP server "emberdoor" answers: 9 tools
         memory_search, memory_write, memory_index, runbook_list, runbook_get, contract_validate, blackboard_write, blackboard_read, token_report
  ok   connector tiers: Tier 1 available through 1 healthy server(s); 0 Tier 2 tool(s), each gated with ask
         emberdoor: Tier 1 reads 0, local 9, Tier 2 outward 0, irreversible 0
 note  connector google-search-console: could-not-measure
 note  connector google-analytics: could-not-measure
 note  connector google-play-console: could-not-measure
 note  connector app-store-connect: could-not-measure
 note  connectors proposed in the catalogue
         google-ads: could-not-measure
         google-merchant-center: could-not-measure
         stripe: could-not-measure
         bing-webmaster-tools: could-not-measure
         hubspot: could-not-measure
         zendesk: could-not-measure
         quickbooks: could-not-measure
  ok   no hook event overlaps another plugin or settings layer (0 other plugins read)
  ok   no rule files found (looked in /tmp/emberdoor-docs/home/.claude/rules, /home/me/project/.claude/rules)
  ok   no other installed skill, command or agent has the name of an Emberdoor one (built-in commands are not compared)

All checks passed.
[exit 0]
```
<!-- /gen:doctor -->

Catturato su un progetto appena inizializzato con una home vuota. Il percorso e la versione di Node nella prima riga sono sostituiti da segnaposto; la tua stampa quelli reali.

Il codice di uscita è `1` se un controllo è fallito, `2` se nulla è fallito ma almeno un controllo non
è stato misurabile (`CNM`), `0` altrimenti, e in quel caso l'ultima riga è `All checks passed.` Una
`note` non cambia mai il codice di uscita.

## `emberdoor scan`

Riporta che cosa la configurazione dell'agente permette di fare al codice, senza rete e in sola lettura.
`--path <dir>` legge un repository o un plugin non installato. Opzioni: `--scope user|project|all`,
`--format text|json|sarif`, `--json`, `--fail-on <severity>`, `--fail-on-templates`,
`--rules baseline|strict|minimal`, `--config`, `--baseline`, `--no-baseline`, `--write-baseline`,
`--suppressions`, `--out`, `--review` (scrive `review.v1`), `--check-result` (scrive `check-result.v1`) e
`--list-rules`. Ogni voce di `findings` racchiude un `finding.v1` con id della regola, impronta, livello e
tipo di sorgente.

Uscita 0 significa che non è stato trovato alcuno schema noto e che nulla di incontrato è rimasto non
letto, non che l'albero sia sicuro; 1 indica un rilievo pari o superiore alla soglia, 2 non misurabile: qualcosa è stato
saltato o è illeggibile, non c'era nulla da analizzare, oppure il comando non è potuto girare, compreso un
errore d'uso. I file di decisioni del progetto analizzato valgono solo se indicati con `--config`,
`--baseline` o `--suppressions`. Lo scanner è una prima parte (M96): non c'è `doctor --security`, la
convalida del SARIF con lo schema non è provata nei test, non è mai girato su Windows e il criterio sui
codici di uscita attende una revisione indipendente. Vedi [Analizza la configurazione del tuo agente](/it/how-to/scan-agent-surface/).

## `emberdoor inventory`

Registra che cosa c'è in un repository, senza rete: una voce per ogni file, i moduli e i punti di
ingresso, e i nomi delle variabili d'ambiente. Non calcola hash dei file: conserva l'identificativo dato da git a un file del commit che nessuno ha cambiato e che può stare nell'elenco di lettura.

| Comando | Che cosa fa | Uscita |
|---|---|---|
| `inventory build [--budget <token>]` | scrive `.emberdoor/inventory/inventory.json`, che git ignora; con un budget crea anche un elenco di lettura | 0 tutto è stato letto, 2 qualcosa non è stato letto per intero o l'inventario non è stato creato |
| `inventory status [--all]` | indica ogni file modificato, aggiunto o rimosso dopo la creazione; `--all` indica anche ogni file che non ha potuto confrontare | 0 nessun file che git può confrontare è cambiato, 1 superato, 2 git assente, nessuno utilizzabile o non completo |
| `inventory show [modules\|env\|reading\|files\|ignored] [--json]` | mostra che cosa è stato trovato | 0 mostrato, 2 nessuno utilizzabile, oppure mostrato e non completo |

Un errore d'uso esce con 2. `build` richiede un progetto in cui è già stato eseguito `emberdoor init`, e non
lo crea. È una prima parte (M137): i documenti esistenti sono elencati e non convertiti, e le interfacce
pubbliche non sono misurate. Vedi
[Fai l'inventario di un repository esistente](/it/how-to/inventory-a-repository/).

## `emberdoor plan lint`

Legge un file `plan.v2` e dice ciò che si può calcolare prima che cominci la prima attività: un'attività senza un passo di
test, un passo `run` o `verify` senza comando o senza risultato atteso, un controllo il cui codice di uscita è nascosto da altro, una dipendenza che manca o gira in tondo, e un'attività che fa ciò che una decisione registrata rifiuta. Non scrive nulla.

| Comando | Cosa fa | Uscita |
|---|---|---|
| `plan lint <plan.json> [--json]` | stampa ogni problema con l'attività e la regola | 0 nessuno, 1 problemi, 2 non misurabile |

Il confronto con le decisioni legge i titoli dei fatti attivi, e solo quelli che rifiutano qualcosa a chiare lettere, come
"non usiamo X" o "Y, non X". Per un problema serve un verbo come aggiungere o usare subito prima della cosa rifiutata;
un'attività che ha solo parole in comune con una decisione riceve una `note`, che non cambia il codice di uscita. Non capisce il significato: l'ultima riga dice quante decisioni sono state confrontate e
quante richiedono un lettore. Un'attività che nomina l'id del fatto lo ha già affrontato. Un'attività che cambia solo
documenti richiede un controllo, non un test.

## `emberdoor plan next` e `emberdoor plan done`

Tengono il segno in un `plan.v2`, così un'esecuzione interrotta riprende da dove si era fermata.

| Comando | Cosa fa | Uscita |
|---|---|---|
| `plan next <plan.json> [--json]` | stampa la prima attività non finita che non aspetta nulla, e la riga che la chiude | 0 un'attività, o il piano è completo; 1 bloccato; 2 non misurabile |
| `plan ran <plan.json> <id attività> <numero del controllo> <codice di uscita>` | registra com'è finito un controllo dell'attività | 0 è passato, 1 è fallito o viene rifiutato, 2 non misurabile |
| `plan done <plan.json> <id attività>` | scrive l'attività nel registro, `.emberdoor/scratch/plans/`, se l'ultimo risultato registrato di ogni suo controllo è 0 | 0 scritta, 1 rifiutata, 2 non misurabile |

La riga che chiude un'attività esegue ogni controllo, passa il suo codice di uscita a `plan ran` e poi chiama `plan done`. È per una
shell POSIX, e i controlli restano visibili ai gate della shell. `plan done` da solo viene rifiutato se non c'è un risultato registrato. Un
controllo viene rifiutato quando qualcosa ne nasconde il codice di uscita: `;`, `||`, `&`, una seconda riga, un commento o
un'altra shell; `&&` e una pipe vanno bene. Emberdoor crede al codice che riceve: il registro dice a che punto è un'esecuzione, non
prova che il lavoro sia giusto. Un'attività cambiata dopo essere stata finita è da rifare. Il workflow `emberdoor-execute-plan` usa questi comandi, con un agente nuovo per ogni attività.

## `emberdoor impact`

Confronta un manifesto `change-impact.v1` con i commit di questo ramo. Legge git e non scrive nulla.

| Comando | Che cosa fa | Uscita |
|---|---|---|
| `impact check <manifesto> [--base <ramo o commit>] [--on AAAA-MM-GG]` | dice se ogni file elencato nel manifesto è cambiato su questo ramo o ha una deroga | 0 sì, 1 uno non è cambiato, 2 non misurabile |
| `impact links [<evento>]` | elenca le modifiche che la matrice conosce, oppure i reparti toccati da una di esse | 0 mostrato, 2 evento sconosciuto |

Vedi [Segui una modifica nei reparti](/it/how-to/trace-a-change/).

## `emberdoor brief`

Legge testi e brief, e non scrive nulla. Un brief è un file `brief.v1` conservato come `.emberdoor/briefs/<id>.json`. Il contratto è sperimentale: può cambiare finché una versione pubblicata non lo fissa.

| Comando | Che cosa fa | Uscita |
|---|---|---|
| `brief check <file>...` | dice se ogni testo indica il brief a cui risponde, nell'intestazione (`brief: <id>`) o nel campo `brief` di un file JSON, e se quel brief c'è, è valido ed è pensato per un testo | 0 ognuno lo fa, 1 uno no, 2 non misurabile |

Non dice che il testo rispetta il suo brief. Una pagina HTML non ha intestazione, quindi risulta sempre senza brief.

## `emberdoor rules`

| Comando | Che cosa fa | Uscita |
|---|---|---|
| `rules check` | dice se le regole del progetto si possono applicare e fanno ciò che dicono i loro esempi | 0 sì, 1 ci sono problemi, 2 non misurabile |
| `rules list` | mostra le stesse regole a parole, e quali sono in vigore | 0 mostrato, 2 non misurabile |
| `rules example` | stampa un file di regole da cui partire | 0 |
| `rules audit [<file.md>...]` | dice quali regole dei tuoi file `CLAUDE.md` sono imposte da un gate | 0 non ne resta nessuna che un hook potrebbe imporre, 1 ne resta una, 2 non misurabile |
| `rules install <pack.json> [--project]` | aggiunge un pacchetto di regole | 0 installato o già presente, 1 rifiutato, 2 non misurabile |
| `rules promote [<id> --rule <rule.json> --accepted-by "<nome>"]` | elenca le correzioni in attesa, o ne stampa una come regola; non scrive nulla | 0 mostrato, 1 la regola è sbagliata, 2 non misurabile |

Vedi [Far rispettare regole tue](/it/how-to/keep-your-own-rules/).

## `emberdoor memory`

```
emberdoor memory [index|search <query>|prune]
```

Il sottocomando è `index` quando viene omesso. Qualsiasi altro valore stampa
`Usage: emberdoor memory [index|search <query>|prune]` ed esce con `1`.

### `emberdoor memory index`

Ricostruisce `.emberdoor/memory/INDEX.md` e riporta quanto budget è stato usato.

```
12/15 facts listed, ~1840 tokens, 3 omitted.
```

I fatti esclusi non vengono cancellati: restano semplicemente fuori dall'indice sempre caricato e
rimangono recuperabili tramite `memory_search`.

### `emberdoor memory search <query>`

Tutti gli argomenti restanti vengono uniti con spazi e usati come query. Restituisce al massimo 10
risultati.

```
fact-0004  [decision/high]  Persistence layer uses Flyway, not Liquibase
fact-0009  [constraint/medium]  The reporting database is read-only for the API
```

Stampa `No match.` quando nulla supera la soglia di punteggio.

### `emberdoor memory prune`

Elenca i candidati. **Non cancella nulla.**

```
Prune candidates (nothing is deleted automatically):

  expired:
    - fact-0002 — expired 2026-06-30
  superseded:
    - fact-0005 — superseded by a newer fact
  missing reasoning:
    - fact-0011 — add a **Why:** line

Retire a fact by setting `expires`, not by deleting it: the history of a decision is part of its value.
```

Le sezioni senza voci vengono omesse del tutto.

## `emberdoor models audit`

```
emberdoor models audit [--agents <dir>]... [--registry <file>] [--classes <file>] [--scales <file>] [--today YYYY-MM-DD] [--json]
emberdoor models audit --diff <base> [--evals <file>] [--agents <dir>]... [--classes <file>] [--json]
```

Controlla `model` ed `effort` dichiarati da ogni agente rispetto al registro dei modelli (`data/models.json`) e alla sua classe di lavoro (`data/agent-classes.json`), e la matrice delle scale per gli override che toccano la classe avversariale. Senza `--agents` legge `plugins/*/agents` e `.claude/agents` sotto la radice del progetto. `--json` stampa un documento `check-result.v1` invece di righe. `--diff <base>` confronta le dichiarazioni con il riferimento git `<base>` e fallisce per una modifica a una classe con gate senza una valutazione registrata.

Codici di uscita: `0` ogni modello dichiarato coincide con la sua classe, `1` rilievi, `2` non misurabile (per esempio nessun file di agente trovato, registro illeggibile o scaduto). Un'opzione sconosciuta o un `--today` malformato stampa un messaggio ed esce con `1`.

## `emberdoor memory candidates`

Elenca i candidati di correzione in attesa, le frasi che `prompt-context` ha catturato dai tuoi prompt. Non sono memoria: l'agente `memory-curator` li smista, e uno diventa un fatto solo dopo il tuo sì esplicito. L'eccezione, spenta finché non la accendi con `learning.correctionSessions`: una preferenza innocua (lingua, formato, nomi o strumento) che esprimi in quel numero di sessioni diverse [diventa un fatto da sola](/it/concepts/memory/#una-correzione-che-ripeti). Ogni riga dice quante sessioni ha raggiunto. `0 candidates pending.` quando non ce ne sono. Vedi l'output catturato qui sotto.

## `emberdoor usage ingest`

```
emberdoor usage ingest <otlp-metrics.jsonl | transcript.jsonl> [--wave <name>] [--workflow <name>]
```

Registra conteggi di token misurati in `.emberdoor/metrics/`, così `emberdoor tokens` può stampare un blocco `[measured]` accanto alle cifre `[estimated]`.

| Argomento | Significato |
|---|---|
| `<file>` | Obbligatorio. Un file che il comando legge da disco; nulla viene letto in rete. Il formato è rilevato dalla forma del primo record, mai da una sottostringa: un oggetto con una chiave `resourceMetrics` al primo livello è metriche OTLP/JSON, un oggetto con un `type` stringa è una riga di trascrizione di sessione. Qualunque altra cosa non viene acquisita. |
| `--wave <name>` | Etichetta facoltativa salvata su ogni evento e raggruppata in `emberdoor tokens`. |
| `--workflow <name>` | Etichetta facoltativa, stesso trattamento. |

Sorgenti e limiti:

- **OTLP/JSON** (un exporter `file` di OpenTelemetry Collector, una richiesta per riga): legge la metrica `claude_code.token.usage`. Esporta con temporalità DELTA, perché i punti dati vengono sommati e un output cumulativo conterebbe di nuovo ogni intervallo. Gli eventi portano sessione, agente, skill, plugin e modello.
- **Trascrizione** (`~/.claude/projects/...`): legge `message.id`, `message.model` e `message.usage` delle righe assistant. La forma di usage non è documentata da Claude Code, quindi è un ripiego. Le trascrizioni dei subagent non portano il nome dell'agente, perciò le cifre per agente richiedono la sorgente OTLP.
- **Solo conteggi.** Ogni evento passa per una allowlist di chiavi: conteggi di input, output, cache-read e cache-write più campi identificatore. Un'etichetta che non è un identificatore (da 1 a 128 caratteri tra lettere, cifre e `._:/[]@-`) viene scartata in silenzio.
- **Idempotente.** I primi 16 caratteri esadecimali dello sha256 del file identificano un lotto. Rieseguire con lo stesso contenuto stampa `Already ingested (same content)` e non scrive nulla.

Codici di uscita: `0` quando sono stati registrati eventi, in caso di duplicato e per una trascrizione che non contiene record di utilizzo (la riga allora dice `No usage records in <file> ...: nothing was measured, nothing written.`, mai `Recorded 0`); `1` con la riga di utilizzo se manca l'argomento file; `2` (non misurabile) con una riga `could-not-measure:` su stderr che nomina il file quando non può essere letto (inesistente, una directory, permessi mancanti), quando non è né metriche OTLP/JSON né una trascrizione, o quando è metriche OTLP/JSON senza nemmeno un data point `claude_code.token.usage`. Con uscita `2` nulla viene registrato e nulla viene creato sotto `.emberdoor/`.

## `emberdoor tokens`

Nessun argomento. Riporta quanto costa per sessione la configurazione di memoria del progetto.

```
Emberdoor token accounting

  memory index (always loaded)   ~1840 tokens  (budget 4000) [estimated]
  facts, retrieved on demand     ~9210 tokens across 15 facts [estimated]
  runbooks, retrieved on demand  ~6400 tokens [estimated]
  blackboard artifacts           ~24800 tokens (never loaded wholesale) [estimated]

  eager loading would cost       ~40410 tokens per session [estimated]
  index-first costs              ~1840 tokens per session [estimated]
  saving                         ~38570 tokens per session (95%) [estimated]

Estimates use ~4 characters per token. For billed usage see /cost and /usage.

Measured usage (from OpenTelemetry metrics or transcripts you ingested)
  none recorded, so every figure above is [estimated]. ...
```

Every figure carries `[estimated]` or `[measured]`. After `emberdoor usage ingest`, a measured block lists
totals per session, agent, model, plugin, skill, wave and workflow with the cache-read ratio
(`could-not-measure` when the source has no cache counts). See
[Token accounting](/it/reference/token-accounting/).

La riga `saving` viene stampata solo quando c'è qualcosa da caricare. La percentuale è
`1 - indice / eager`, arrotondata.

## `emberdoor runbooks`

Nessun argomento. Elenca ogni runbook con lo slug allineato a 28 caratteri, il titolo, e il trigger
su una seconda riga rientrata quando ne è dichiarato uno.

```
deploy-production            Deploy to production
                             trigger: deploy, release to prod
rotate-api-keys              Rotate third-party API keys
```

Senza runbook:

```
No runbooks. Create one with the `runbook` skill after any task worth repeating.
```

## `emberdoor gates report`

```
emberdoor gates report [--json]
```

Conta quante volte ciascun gate ha bloccato una chiamata, l'ha rimandata a te, oppure è stato
superato con un override registrato. Legge il log locale delle metriche
(`.emberdoor/metrics/events.jsonl` e l'unica generazione ruotata accanto, `events.1.jsonl`) e stampa
sul terminale. **Non viene trasmesso nulla**: il comando non apre connessioni di rete e non scrive
file. Esiste perché un tester possa incollare il risultato in una issue di feedback, ed è per questo
che stampa così poco.

```
Emberdoor gates report
Counts and rule ids only. Nothing is transmitted: this reads the local metrics log and prints here.

rule                   blocked  escalated  override-used
protected-path               0          1              0
rm-recursive-force           2          0              1
secret:aws-access-key        1          0              0
other                        1          1              0
total                        4          2              1

gate events: 7
warned: 1
  read-before-write: 1
auto-mode classifier denied: 1, approved: 0, timeout: 0
malformed lines: 1
other: gate events whose id is not a built-in Emberdoor gate id. The id is never printed.
```

**Che cosa stampa, e nient'altro.** Le etichette fisse qui sopra, gli id dei gate integrati e numeri
interi. L'output è costruito da una lista di ciò che è ammesso; non è il log con alcuni campi tolti.

| Parte dell'output | Da dove viene |
|---|---|
| una riga per gate | il campo `gate` dell'evento, solo quando è uno degli id di gate integrati in Emberdoor: gli id delle regole di `guard-bash` e `command-too-long`, `secret:<id>` per ogni forma di credenziale del gate di scrittura, `emberdoor-config`, `protected-path`, `read-before-write`, `connector`, `connector-approver`, `verify-before-claiming`, `unreadable-input` e `growth-claim-substantiation`. Un gate che non è mai scattato non ha riga |
| `blocked`, `escalated`, `override-used` | il campo `kind` dell'evento: `gate_blocked`, `gate_escalated`, `gate_override_used` |
| `other` | gli eventi di gate il cui `gate` è qualsiasi altra cosa: il nome di una regola che Emberdoor non distribuisce, un valore che non è affatto un id. Vengono contati; il valore non viene mai stampato |
| `total`, `gate events` | somme delle righe |
| `warned` | gli eventi `gate_warned`: un gate che ha avvisato e ha lasciato passare la chiamata, una riga per id di gate integrato. Non fanno parte di `gate events` |
| `auto-mode classifier` | gli eventi `gate_decision`, secondo il loro `decision`: `denied`, `approved` o `timeout`. La decisione è di Claude Code, non di un gate |
| `malformed lines` | le righe che non sono un oggetto JSON. Vengono contate e mai stampate |

**Che cosa non stampa mai.** Quei campi (`kind`, `gate`, `decision`) sono gli unici che il comando legge da un evento, quindi
nient'altro di ciò che un evento contiene può arrivare all'output: né il percorso del file (`file`),
né il nome dello strumento o del server MCP (`tool`), né il motivo dell'override (`reason`), né la
skill, l'agente o la query di ricerca (`skill`, `agent`, `query`), né il testo del comando, né la
marca temporale (`ts`). Il report non contiene date né orari, e nessun nome di progetto, di
directory, di host o di utente, tanto nel report quanto nelle sue righe di errore. Gli eventi che
non sono decisioni di un gate (ricerche in memoria, uso di token, scritture sulla blackboard) non
vengono contati né menzionati. Il log è trattato come input non fidato: le sequenze di escape del
terminale che contiene non possono raggiungere il tuo terminale, perché nessun testo del log viene
mai riprodotto.

`--json` stampa le stesse cifre e rispetta la stessa lista:

```json
{
  "report": "emberdoor-gates-report",
  "version": 1,
  "status": "measured",
  "rules": [
    { "id": "rm-recursive-force", "blocked": 2, "escalated": 0, "overrideUsed": 1 }
  ],
  "other": { "blocked": 0, "escalated": 0, "overrideUsed": 0 },
  "totals": { "blocked": 2, "escalated": 0, "overrideUsed": 1 },
  "gateEvents": 3,
  "malformedLines": 0,
  "warned": {
    "total": 1,
    "rules": [{ "id": "read-before-write", "warned": 1 }],
    "other": 0
  },
  "classifierDecisions": { "denied": 1, "approved": 0, "timeout": 0 }
}
```

I codici di uscita seguono la convenzione dei controlli. «Non ho potuto guardare» non viene mai
riportato come «nessun gate è scattato»:

| Uscita | Significato |
|---|---|
| `0` | misurato. Un log che esiste ed è vuoto è uno zero reale: ogni conteggio è `0` |
| `1` | errore d'uso: qualsiasi cosa diversa da `gates report [--json]`. Stampa `usage: emberdoor gates report [--json]` su stderr e non riproduce alcun argomento |
| `2` | impossibile misurare: il log delle metriche non c'è, oppure una sua generazione non è un file regolare, non si può leggere o supera i 64 MB. Stampa una sola riga, `could-not-measure: <motivo>`, e nessuna cifra. Con `--json`, `status` è `could-not-measure` e `reason` è `no-log`, `unreadable-log`, `log-too-large` o `internal-error` |

Limiti. I conteggi sono ciò che il log contiene: il comando non verifica che un evento sia stato
scritto da un hook, quindi un log modificato a mano restituisce quello che contiene. Un conteggio
dice quante volte un gate è scattato, non su che cosa. Il log è locale a un progetto e a una
macchina, e `.emberdoor/metrics/` è messo in `.gitignore` da `emberdoor init`. Leggi l'output prima di
incollarlo: è abbastanza breve da controllarlo a occhio.

## `emberdoor transcript`

```
emberdoor transcript stats <file>
emberdoor transcript slice <file> <from> [<to>]
emberdoor transcript diagnose <file> [--excerpts] [--json] [--out <file>]
```

Legge una trascrizione locale di Claude Code. Il comando non trasmette nulla; il testo che Claude legge con
`slice` o `--excerpts` entra però nel suo contesto e arriva al modello.

**`stats` e `diagnose` non stampano testo della trascrizione.** Stampano riferimenti a righe, nomi presi da
elenchi chiusi e numeri:

```
2. [high] first-failing-step: The first failing tool call is Bash running cd, npm (call at line 1, result at line 2). Computed from the result: error class test-failure, exit code 1, 3 lines, 29 characters, 4.0 s after the call.
   cite: transcript.jsonl:1, transcript.jsonl:2
```

| Che cosa stampa | Da dove viene |
|---|---|
| nome del file | il nome, quando è l'UUID che Claude Code dà a una trascrizione; altrimenti `transcript.jsonl` |
| strumento | uno strumento integrato di Claude Code; `other (MCP)` per lo strumento di un server MCP; `other` per tutto il resto |
| programma | la prima parola di ogni parte di un comando di shell, quando è in un elenco chiuso; altrimenti `other`. Mai un argomento |
| classe di errore | una voce di un elenco chiuso, scelta per parole chiave. È un indizio, non un giudizio |
| codice di uscita, dimensioni, secondi, token, conteggi, compattazioni | numeri |
| regola di guardia | l'id di un gate integrato |

Quando una chiamata risulta rifiutata o interrotta, o il suo errore non rientra in nessuna classe nota, il passo di
recupero non propone mai di ripeterla. **Non verificato:** le formule di un rifiuto vengono dalla documentazione
pubblica, da una segnalazione di bug e, in alcuni casi, solo dalla conoscenza del prodotto. Non sono state
confrontate con sessioni registrate; la skill `diagnose-session` indica l'origine di ciascuna. Quanto una sessione si
sia avvicinata al limite del contesto è elencato tra le cose non misurate, perché la trascrizione non dice quanto
è grande la finestra.

**`slice` e `diagnose --excerpts` stampano testo.** Il testo passa da un redattore che oscura le credenziali, ma
**oscurato non vuol dire sicuro**: il redattore trova le forme che conosce.

| Credenziali inventate | Ancora stampate con `--excerpts` |
|---|---|
| Mai usate per provarlo o correggerlo, scelte dal suo autore | 7 su 52 |
| Mai usate per provarlo o correggerlo, scelte da un revisore indipendente | 10 su 24 |
| Usate per costruirlo: i casi di un revisore | 1 su 136 |

I due comandi iniziano con un avviso, e `--json` lo riporta in `summary` e in `metrics.excerpts`, prima dei risultati. Leggi l'output prima di
condividerlo. Può ancora comparire un valore senza un nome accanto, una parola comune dopo «the password is»
o un nome in un'altra lingua.

`--out` scrive un file solo quando `diagnose.export` è `true` nella configurazione, e non ne sostituisce mai uno. Il file è leggibile solo dal proprietario (su Windows non è garantito).

| Uscita | Significato |
|---|---|
| `0` | prodotto |
| `1` | errore d'uso |
| `2` | impossibile misurare: file illeggibile o troppo grande, nessuna riga JSON, esportazione disattivata, oppure l'output finito corrispondeva ancora a un controllo sulle credenziali |

## `emberdoor delivery`

```
emberdoor delivery check [--online] [--plans] [--json]
```

Lo fornisce il plugin [`emberdoor-delivery`](/it/plugins/delivery/), in incubazione e spento per impostazione predefinita. Il kernel
lo avvia solo se il plugin è installato e attivo; altrimenti lo dice ed esce con `2`. La pagina
[Controllare una consegna](/it/how-to/check-a-delivery/) mostra come usarlo.

## `emberdoor packs`

Legge i pacchetti attraverso il loader del kernel (`lib/packs.mjs`), dalla cartella `packs/` di ogni
plugin abilitato. È così che `compliance-engine` legge i pacchetti.

| Comando | Che cosa fa |
|---|---|
| `emberdoor packs [list] [--json]` | ogni pacchetto caricato (`kind/id`, formato, plugin, numero di controlli, genitore) e ogni problema di caricamento |
| `emberdoor packs show <ref> [--profile <file>] [--control <id>]` | un pacchetto risolto in JSON: dati del genitore uniti, controlli ereditati e delle suddivisioni elencati, ciascuno con `allowedStatuses` e, con un profilo, la sua `applicability`. `in-scope` vuol dire che il profilo corrisponde; quando un obbligo inizia più avanti lo dice `applicability.start`, per esempio `scope only; from 2027-12-02` |
| `emberdoor packs check <ref> [--control <id>]` | esegue i `checks[]` dei controlli con il runner e stampa JSON `check-result.v1` |

`<ref>` è `kind/id`, oppure `id` quando un solo tipo lo usa. `--plugins-dir <dir>` legge un'altra
cartella di plugin. Codici di uscita: `0` pulito, `1` un pacchetto non caricato o un controllo
fallito, `2` impossibile misurare (nessun pacchetto, con il motivo sullo standard error, riferimento sconosciuto, profilo illeggibile,
un controllo che non ha potuto misurare).

## `emberdoor stacks`

Dice quali stack usa un repository ed esegue il pacchetto di uno, con gli strumenti che il progetto ha già. Non
scarica nulla. [Come controllare un progetto Node.js](/it/how-to/check-a-stack/) spiega le risposte.

| Comando | Che cosa fa |
|---|---|
| `emberdoor stacks [list]` | gli stack trovati, i file che lo mostrano e il pacchetto di ciascuno |
| `emberdoor stacks show <pacchetto>` | che cosa esegue il pacchetto in questo progetto, e che cosa lascia a chi legge |
| `emberdoor stacks check [<pacchetto>]` | lo esegue; senza un nome, i pacchetti elencati in `stacks.packs` della configurazione |

Tutti e tre accettano `--at <cartella>`, `--json` e `--plugins-dir <cartella>`; `check` accetta anche
`--timeout <secondi>`. Codici di uscita di `check`: `0` nulla trovato, `1` almeno un rilievo, `2` qualcosa non si è
potuto misurare, anche quando nessun pacchetto è stato scelto. `list` esce con `1` se un pacchetto non si carica.

## `emberdoor register`

Controlla gli elenchi che un progetto tiene. Il formato, i campi e le regole sono in
[Registri](/it/reference/registers/).

| Comando | Che cosa fa |
|---|---|
| `emberdoor register [list]` | tutti i registri descritti dai plugin attivi, e quali tiene questo progetto |
| `emberdoor register show <id>` | i suoi campi e le sue regole, a parole |
| `emberdoor register example <id> [--csv]` | un file da cui partire, o l'intestazione di un foglio di calcolo |
| `emberdoor register check [<id>] [--file <path>] [--on YYYY-MM-DD] [--json]` | controlla un registro, o tutti quelli di questo progetto |

Codici di uscita: `0` pulito, `1` segnalazioni, `2` non misurabile. Un registro vuoto o assente dà `2`.

## `emberdoor decisions`, `emberdoor decide` e `emberdoor signoff`

Che cosa aspetta una persona, la sua risposta e i documenti che ha firmato. I passi sono in
[Rispondere a ciò che ti aspetta](/it/how-to/answer-what-waits/).

| Comando | Codici di uscita |
|---|---|
| `emberdoor decisions [--json]` | `0` non aspetta nulla, `1` qualcosa aspetta, `2` qualcosa non si è potuto leggere, e viene nominato |
| `emberdoor decide <id> --choose <risposta> --by "Il tuo nome" [--reason "..."] [--expires YYYY-MM-DD]` | `0` registrata, `1` non confermata, `2` rifiutata: id sconosciuto, risposta mancante, nome di un agente, nessun terminale, o una shell aperta da Claude Code |
| `emberdoor signoff check [<file>]` | `0` ogni documento è firmato così com'è ora, `1` uno non lo è, `2` nulla è stato presentato o un file non si è potuto leggere |

## `emberdoor notice`

Trova le frasi che rivendicano un atto riservato a una professione e aggiunge l'avviso che quel lavoro porta.

| Comando | Che cosa fa |
|---|---|
| `emberdoor notice [list] [--json]` | gli atti riservati, chi può compierli e l'avviso di ciascuno |
| `emberdoor notice check <file> [--acts <id,...>] [--json]` | `1` quando trova una frase elencata o manca un avviso |
| `emberdoor notice stamp <file> --acts <id,...>` | aggiunge gli avvisi, una volta sola |

Il codice di uscita `0` di `check` significa che nessuna frase elencata è stata trovata. Non è una revisione.

## `emberdoor departments`

Stampa i reparti per area di lavoro, ciascuno con il suo responsabile e se il plugin è attivo, installato o
previsto. `--json` lo stampa per un programma; `--plugins-dir <dir>` controlla invece un albero di sorgenti.
Un progetto aggiunge i propri in `.emberdoor/departments.json`:

```json
{ "departments": [{ "id": "night-shift", "owner": "Ada Example", "line": "people" }] }
```

Codici di uscita: `0` pulito, `1` un problema, per esempio una riga che ridefinisce un reparto di Emberdoor,
`2` un file illeggibile.

## `emberdoor eol`

Confronta le versioni con la tabella datata del supporto in `data/stack-lifecycle.json`. Non usa la rete.
[Come controllare un progetto](/it/how-to/check-runtime-support/) spiega le risposte.

| Comando | Che cosa fa |
|---|---|
| `emberdoor eol check [--root <dir>]` | ogni versione dichiarata dal progetto; `--root` sostituisce la radice del progetto |
| `emberdoor eol query <prodotto> <versione>` | una versione o un intervallo, senza leggere un progetto |
| `emberdoor eol list` | i prodotti che conosce, la fonte, il giorno in cui è stata letta e quello in cui scade |

`check` e `query` accettano `--on <AAAA-MM-GG>` (il giorno per cui giudicare), `--soon <giorni>` e `--snapshot <file>`;
`check` accetta anche `--only <a,b>` e `--exclude <dir,dir>`. Tutti e tre accettano `--json`. Codici di uscita: `0` supportata,
`1` una versione è fuori supporto o sotto un minimo di uno store, `2` impossibile misurare. `2` prevale su `1`.

## `emberdoor validate <schema-id> <percorso-json>`

Entrambi gli argomenti sono obbligatori. `<schema-id>` è un id di contratto come `finding.v1`;
`<percorso-json>` è il percorso dell'artefatto.

```
$ emberdoor validate finding.v1 .emberdoor/blackboard/audit/appsec-reviewer.json
VALID against finding.v1
```

Quando l'artefatto viola il contratto, l'output va su stderr e il codice di uscita è `1`:

```
INVALID against finding.v1:
  - missing required property "failureScenario"
  - severity: must be one of critical, high, medium, low, info
```

Con un argomento mancante: `Usage: emberdoor validate <schema-id> <path-to-json>`, uscita `1`.
Con un contratto sconosciuto: `Unknown contract "x". Available: adr.v1, compliance-check.v1, …`,
uscita `1`.
Anche un file letto che non è JSON è una violazione: `INVALID against <id>: <file> is not valid
JSON (...)`, uscita `1`. Un file che non può essere letto (inesistente, una directory, permessi
mancanti) non è stato validato affatto: `could-not-measure: cannot read <file> (...). Nothing was
validated.`, uscita `2`.

## `emberdoor uninstall` e `emberdoor repair`

Al termine di ogni installazione, `scripts/install.mjs` scrive `.emberdoor/install-state.json`. Il file
elenca ogni file che l'installer ha copiato in `.claude/` (modalità local), come percorso POSIX
relativo alla radice del progetto con il suo sha256, e ciò che ha unito in `.claude/settings.json` e
`.mcp.json`. Questi due comandi agiscono su quel registro e su nient'altro.

```
emberdoor uninstall [--dry-run | --apply]
emberdoor repair    [--dry-run | --apply]
```

`uninstall --apply` spegne tutti i gate di Emberdoor, quindi viene eseguito solo quando sono già
spenti: si rifiuta finché un `.emberdoor/config.json` che governa il progetto (quello del progetto e
ogni `.emberdoor/` sopra di esso fino alla radice del repository) ha un `enforcement` diverso da
`"off"` (un file assente vale come il predefinito, `"gate"`) o un `lateralStrike` diverso da `"off"`,
e li elenca uno per uno. Imposta prima quei valori nel tuo editor; Claude Code chiede conferma prima
di ogni scrittura su `config.json`. Nessuna opzione e nessun terminale aggira questo controllo. Una
prova a secco (dry run) non viene mai rifiutata.

Entrambi usano `--dry-run` come predefinito: stampano ciò che farebbero e non modificano nulla.
Passare entrambi i flag è un errore (uscita `1`). Il registro è trattato come input non fidato:
`emberdoor init` lo aggiunge a `.gitignore` e i suoi percorsi vengono verificati a ogni lettura e di
nuovo subito prima di ogni eliminazione o copia. Un percorso assoluto, un segmento `..`, un percorso
fuori da `.claude/agents/` o `.claude/skills/`, o un percorso che passa per un symlink o una
junction è segnalato come `unsafe` e non viene mai toccato. Un registro raggiunto a sua volta
tramite symlink è illeggibile (uscita `2`). Un file modificato non viene mai eliminato, e non esiste
un flag per forzarlo.

Ogni azione stampa una riga, `  <verbo> <percorso>`:

| Verbo | Significato |
|---|---|
| `remove` | (`uninstall`) registrato e invariato dall'installazione: con `--apply` viene eliminato |
| `keep` | (`uninstall`) il file esisteva prima dell'installazione, quindi non viene mai eliminato |
| `missing` | (`uninstall`) già assente |
| `restore` | (`repair`) eliminato dopo l'installazione: viene ricopiato dalla release a cui appartiene la CLI `emberdoor` in esecuzione (il campo `repo` del registro è ignorato), solo se l'origine ha ancora l'hash registrato |
| `unrestorable` | (`repair`) eliminato, ma l'origine non c'è più o è cambiata: riesegui l'installer |
| `drift` | modificato dopo l'installazione. **Non viene mai eliminato né sovrascritto.** Controllalo tu |
| `unsafe` | il registro indica un percorso fuori dal progetto o raggiunto tramite symlink, oppure `.claude/settings.json` / `.mcp.json` è un symlink: lasciato intatto. Anche un file che la release in esecuzione dei nostri plugin non distribuisce |

I due comandi funzionano anche da un plugin installato. In quel caso usano i plugin dello stesso
marketplace e della stessa versione, e nessun'altra copia nella cache. Se il progetto contiene file di
un plugin non installato in quella versione, sono `unsafe` e la riga lo dice: installa quel plugin,
oppure esegui il comando dal clone con cui il progetto è stato configurato.

`uninstall --apply` annulla anche esattamente ciò che l'installer ha aggiunto a
`.claude/settings.json` (le sue chiavi in `enabledPlugins`, il marketplace `emberdoor`, le sue voci di
hook) e a `.mcp.json` (i suoi server). Elimina uno dei due file solo se l'installer lo ha creato e non
rimane altro. Lascia al loro posto `CLAUDE.md`, le regole di permesso aggiunte da un profilo e tutta
la directory `.emberdoor/` (memoria, runbook, configurazione), elencandoli sotto `Left in place:`.
Elimina il registro quando non resta nulla di registrato, e lo conserva finché esiste un file in
`drift`.

I codici di uscita seguono la convenzione dei controlli:

| Uscita | Significato |
|---|---|
| `0` | tutto a posto: ogni file registrato è stato gestito, oppure l'installazione corrisponde al registro |
| `1` | rilievi: `drift`, `unsafe`, `unrestorable` oppure (dry run di `repair`) danni da ripristinare |
| `2` | impossibile misurare: manca un `.emberdoor/install-state.json` leggibile. Nulla è stato toccato |

Un'installazione in modalità marketplace non copia file, quindi il suo registro non ne elenca e
`uninstall` annulla soltanto le voci in settings.

---

## `emberdoor migrate`

Porta al nome attuale ciò che un progetto conserva sotto un nome precedente del plugin, o sotto il
percorso di un checkout che si è spostato. È un'anteprima finché non passi `--apply`.

```
emberdoor migrate [--dry-run | --apply]
```

Con `--apply` scrive, mai attraverso un link:

- ogni regola `deny` e `ask` su un nostro strumento, skill, agente o comando riceve una regola uguale
  con il nome attuale, nello stesso file di impostazioni: `settings.json` e `settings.local.json` del
  progetto, e il tuo `settings.json` personale. La regola vecchia resta;
- un elenco che lì rifiuta il nostro server per nome, come `disabledMcpjsonServers`, riceve il nome
  attuale. Se quell'elenco è in un file che il comando non scrive, o se un file di impostazioni non si
  può leggere, il server in `.mcp.json` conserva il nome precedente;
- le voci di hook, MCP e `CLAUDE.md` di un'installazione locale puntano a questo checkout.

Il contenuto precedente di ogni file modificato viene conservato dove git non lo mostra, e il comando
stampa dove. Se un posto così non c'è, il file non viene modificato.

Le regole `allow` sono solo stampate, in JSON e con il nome attuale: niente è consentito finché non le
aggiungi tu.

Elencate per prime, con file e riga, perché le cambi tu: le regole `deny` e `ask` che non si possono
tradurre, le regole nelle impostazioni delle cartelle interne al progetto, e i tuoi hook e agenti che
nominano un nostro strumento con il nome precedente.

Solo elencati: le cartelle di memoria dei nostri agenti con entrambi i nomi, mai copiate; le impostazioni gestite, i nomi in `config.json`, `overrides.json` e `approvals.json`,
e la cartella di stato, che continua a funzionare con il suo nome.

| Uscita | Significato |
|---|---|
| `0` | non resta niente da fare |
| `1` | c'è qualcosa da fare, o qualcosa non è stato fatto |
| `2` | uso sbagliato |

---

## `emberdoor profile [nome]`

Senza argomento elenca i profili trovati in `profiles/` con l'id allineato a 26 caratteri:

```
Available profiles:

  angular-spring-enterprise  Full-stack enterprise product: Angular frontend, Spring Boot services, relational database, strict gates.
  full                       Every stable plugin and emberdoor-workflow; the other incubating ones are enabled one by one. Use to explore Emberdoor; in a real project pick a narrower profile to keep discovery cheap.
  oss-library                A public library or tool: governance, documentation, semantic versioning, contributor workflow.
  pa-italia                  Software for the Italian public sector: AgID guidelines, accessibility obligations, reuse, procurement evidence.
  startup-mvp                Move fast without setting fire to the future: lighter gates, economics on, heavy process off.

Apply one with: emberdoor profile <id>
```

Con un nome, fonde il profilo in `.claude/settings.json` — registrando il marketplace `emberdoor`,
unendo `enabledPlugins` e unendo le liste di permessi `allow`, `ask` e `deny` — poi fonde il
`emberdoorConfig` del profilo in `.emberdoor/config.json`.

```
Applied profile "angular-spring-enterprise".
  plugins: emberdoor-core, emberdoor-dev, emberdoor-quality, emberdoor-ops, emberdoor-pmo, emberdoor-legal
  settings: .claude/settings.json

Restart Claude Code, or run /reload-plugins, for the change to take effect.
```

Un nome sconosciuto stampa `No profile "<nome>".` ed esce con `1`. Se `.claude/settings.json`,
`.claude/settings.local.json` o `config.json` non è un oggetto JSON, il comando indica il file, non
scrive nulla ed esce con `1`. Se non può stabilire con quale nome è registrato il marketplace su questo
computer, non scrive nulla ed esce con `2`.

`--scale <id>` (oppure `--scale=<id>`) scrive anche `scale` in `.emberdoor/config.json` e abilita i
plugin che quella scala elenca in `profiles/scales.json` (`sme` ed `enterprise` aggiungono
`emberdoor-business`). Viene validato prima di scrivere qualsiasi cosa: una scala sconosciuta, o un
`scales.json` assente, esce con `1` e lascia intatti entrambi i file. Senza `--scale`, una `scale`
già presente viene mantenuta. `scales.json` non è un profilo di contesto: l'elenco lo salta e
`emberdoor profile scales` esce con `1`. Vedi [Profili](/it/start/profiles/#scala-solo-pmi-enterprise).

**Un profilo rende soltanto più severo il progetto, in ogni progetto.** Che il progetto sia nuovo
o già inizializzato, `emberdoor profile` (e `scripts/install.mjs --profile`) applica solo ciò che sa
classificare come più severo o neutro: plugin, regole `ask` e `deny`, un `defaultMode` strettamente
più severo di quello che `settings.json` indica già, un `enforcement`, un
`lateralStrike` o una `scale` più severi (classificati con il `profiles/scales.json` distribuito),
altri percorsi protetti (i due elenchi vengono uniti), classi di strumenti `outward` e
`irreversible`, interruttori che si accendono, e `indexTokenBudget`, `memoryRetrieval` e
`tokenBudgets`. Tutto il resto viene trattenuto: un livello o una scala più bassi, un interruttore
che si spegne a qualunque profondità (`growth.claimGuard`, `lateral.enabled`, `connectors.gate`, …),
classi `read` o `local`, un `handoffSummaryTokenBudget` più grande, ogni chiave che non sa
classificare, ogni regola `allow` e qualunque altro `defaultMode`. Un progetto nuovo parte quindi da
`enforcement: "gate"`, qualunque cosa chieda il profilo. Le elenca sotto `Not applied` e stampa,
per `.emberdoor/config.json` e per `.claude/settings.json`, le chiavi di primo livello esatte con i
valori JSON che le applicherebbero. Quella modifica la fai tu, nel tuo editor: una scrittura su
`config.json` da Claude Code richiede sempre una conferma, e `settings.json` è un tuo file. Nessuna
opzione, nessun terminale e nessuna variabile d'ambiente fa sì che la CLI le applichi, perché un
programma che pilota la CLI può fornire tutti e tre; `--force` non esiste più. In un progetto
inizializzato `EMBERDOOR_PROFILES_DIR` e una cartella `./profiles/` del progetto vengono ignorate,
quindi il profilo è sempre uno di quelli distribuiti con Emberdoor. Prima di scrivere qualunque cosa,
entrambi rifiutano una radice che è la tua cartella home (confrontando i percorsi reali), una radice
il cui `.claude/settings.json` porta al tuo file di impostazioni utente, e una radice senza `.git` né
`.emberdoor/`: eseguili dentro il repository che vuoi configurare. Elencare i profili (`emberdoor profile`
da solo) non viene mai rifiutato. La regola `emberdoor-config-write` di `guard-bash` nega ancora, accanto a
`emberdoor profile` o `emberdoor uninstall`, un comando che toglie l'export a `CLAUDECODE`, imposta
`EMBERDOOR_PROFILES_DIR`, passa `--force` o avvolge la CLI in uno pseudo-terminale, ma solo come
difesa in profondità: non vede una CLI raggiunta tramite un link simbolico, una variabile, un glob o
un carattere di escape, e la CLI non fa affidamento su di essa.

### Profili

| Profilo | Plugin | `enforcement` |
|---|---|---|
| `angular-spring-enterprise` | core, dev, quality, ops, pmo, legal | `gate` |
| `oss-library` | core, oss, research, quality, dev | `gate` |
| `pa-italia` | core, legal, dev, quality, pmo, oss, economics | `gate` |
| `startup-mvp` | core, dev, economics, research | `warn` |
| `full` | tutti i plugin stabili e `emberdoor-workflow` | `gate`, con `indexTokenBudget: 6000` |

## Output catturato

Ogni blocco qui sotto è prodotto da `site/scripts/gen-cli.mjs`, che esegue la CLI in un progetto usa e getta con una home vuota e incolla stdout, stderr e codice di uscita. `emberdoor` sta per `node plugins/emberdoor-core/bin/emberdoor.mjs` (vedi la nota in cima a questa pagina). La directory usa e getta è mostrata come `/home/me/project`.

### init, eseguito due volte

<!-- gen:init -->
```text
$ emberdoor init
Initialised Emberdoor state in .emberdoor
Stacks: none that this tool knows was found here.
Next: seed memory with the `emberdoor-init` skill, then run `emberdoor doctor`.
[exit 0]

$ emberdoor init
Repaired Emberdoor state in .emberdoor
Stacks: none that this tool knows was found here.
Next: seed memory with the `emberdoor-init` skill, then run `emberdoor doctor`.
[exit 0]
```
<!-- /gen:init -->

### memory

Un fatto e nessun candidato di correzione. `memory bogus` mostra la riga d'uso, che elenca tutti e quattro i sottocomandi.

<!-- gen:memory -->
```text
$ emberdoor memory index
1/1 facts listed, ~69 tokens, 0 omitted.
[exit 0]

$ emberdoor memory search flyway
fact-0001  [decision/high]  Persistence layer uses Flyway, not Liquibase
[exit 0]

$ emberdoor memory search kubernetes
No match.
[exit 0]

$ emberdoor memory candidates
0 candidates pending.
[exit 0]

$ emberdoor memory prune
Prune candidates (nothing is deleted automatically):


Retire a fact by setting `expires`, not by deleting it: the history of a decision is part of its value.
[exit 0]

$ emberdoor memory bogus
Usage: emberdoor memory [index|search <query>|prune|candidates]
[exit 1]
```
<!-- /gen:memory -->

### runbooks

<!-- gen:runbooks -->
```text
$ emberdoor runbooks
deploy-production            Deploy to production
                             trigger: deploy, release to prod
[exit 0]
```
<!-- /gen:runbooks -->

### validate

`validate` esce con `1` per un artefatto non valido e anche per un file che non riesce a leggere o analizzare (`Cannot read <path>: ...`) e per un contratto sconosciuto; il messaggio li distingue. Un argomento mancante stampa la riga d'uso.

<!-- gen:validate -->
```text
$ emberdoor validate strike.v1 tmp/good.json
VALID against strike.v1
[exit 0]

$ emberdoor validate strike.v1 tmp/bad.json
INVALID against strike.v1:
  - #: missing required property "class"
  - #: missing required property "why"
  - #/mode: must be one of ["skip","scan"]
[exit 1]

$ emberdoor validate strike.v1 tmp/broken.json
INVALID against strike.v1: tmp/broken.json is not valid JSON
[exit 1]

$ emberdoor validate nope.v9 tmp/good.json
Unknown contract "nope.v9". Available: adr.v1, brief.v1, change-impact.v1, check-result.v1, compliance-check.v1, debug.v1, design.v1, engagement.v1, environment.v1, estimate.v1, evidence-index.v1, fact.v1, finding.v1, handoff.v1, handoff.v2, pack.v2, pack.v3, plan.v1, plan.v2, receipt.v1, requirement.v1, review.v1, review.v2, risk.v1, rules.v1, signal.v1, strike.v1, tenant.v1, tracker-item.v1, workpaper.v1
[exit 1]

$ emberdoor validate strike.v1
Usage: emberdoor validate <schema-id> <path-to-json>
[exit 1]
```
<!-- /gen:validate -->

### usage ingest

<!-- gen:usageIngest -->
```text
$ emberdoor usage ingest tmp/metrics.jsonl --wave w1 --workflow delivery
Recorded 1 usage event(s) from the otel source. Counts only; no prompt or tool content is read.
[exit 0]

$ emberdoor usage ingest tmp/metrics.jsonl
Already ingested (same content): otel source, nothing written.
[exit 0]

$ emberdoor usage ingest tmp/session.jsonl
Recorded 1 usage event(s) from the transcript source. Counts only; no prompt or tool content is read.
[exit 0]

$ emberdoor tokens
…
Measured usage (from OpenTelemetry metrics or transcripts you ingested)
  total                          in 2000  out 460  cache-read 13000  cache-write 450  cache-read ratio 0.841 [measured]
  session sess-1                 in 1200  out 340  cache-read 9000  cache-write 450  cache-read ratio 0.845 [measured]
  session sess-2                 in 800  out 120  cache-read 4000  cache-write 0  cache-read ratio 0.833 [measured]
  model claude-sonnet-5          in 2000  out 460  cache-read 13000  cache-write 450  cache-read ratio 0.841 [measured]
  wave w1                        in 1200  out 340  cache-read 9000  cache-write 450  cache-read ratio 0.845 [measured]
  workflow delivery              in 1200  out 340  cache-read 9000  cache-write 450  cache-read ratio 0.845 [measured]
  Cost: run the ai-spend-report aggregate script; with no pricing.json it prints <<UNPRICED>>.
[exit 0]
```
<!-- /gen:usageIngest -->

### Errori e codici di uscita

<!-- gen:errors -->
```text
$ emberdoor frobnicate
emberdoor — Emberdoor for Claude Code
…
[exit 1]

$ emberdoor usage
usage: emberdoor usage ingest <otlp-metrics.jsonl | transcript.jsonl> [--wave <name>] [--workflow <name>]
[exit 1]

$ emberdoor models
usage: emberdoor models audit [--agents <dir>]... [--registry <file>] [--classes <file>] [--scales <file>] [--today YYYY-MM-DD] [--json] | --diff <base> [--evals <file>]
[exit 1]

$ emberdoor models audit
could-not-measure: no agent files found (looked in plugins/*/agents and .claude/agents; pass --agents <dir>)
[exit 2]

$ emberdoor uninstall
No install record at .emberdoor/install-state.json: nothing to uninstall. Emberdoor cannot tell which files it wrote; none were touched.
[exit 2]
```
<!-- /gen:errors -->

### profile con un nome sconosciuto

<!-- gen:profile -->
```text
$ emberdoor profile no-such-profile
No profile "no-such-profile". Available: angular-spring-enterprise, full, oss-library, pa-italia, startup-mvp
[exit 1]
```
<!-- /gen:profile -->

## Limiti

- La fusione dei permessi è additiva. `emberdoor profile` non rimuove mai una voce già presente, il
  che significa che applicare due profili in sequenza lascia l'unione di entrambi.
- I valori di token sono stime a circa quattro caratteri per token, non output di un tokenizer.
- `emberdoor profile` scrive `.claude/settings.json`; non installa i plugin. Li installa Claude Code
  al caricamento successivo delle impostazioni.
