---
title: Limiti
description: "Cosa fanno rispettare i gate di Foundry, cosa non vedono, i modi noti per aggirarli e cosa Foundry non è. Leggila prima di fare affidamento su un gate."
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Foundry applica un insieme fisso di regole tramite gli hook di Claude Code. Questa pagina dice dove
quelle regole si fermano. L'elenco delle classi di aggiramento è stato rivisto l'ultima volta il
2026-12-05; le correzioni di sicurezza dei commit `fdbe3cf`, `c1ea8c2` e `e42bd85` di quel giorno
mostrano che la superficie si sta ancora chiudendo.

## Quali regole sono applicate

Foundry fa rispettare i propri gate: il gate sulle dichiarazioni di completamento, le regole sui
comandi distruttivi, i rilevatori di segreti, l'escalation sui percorsi protetti, il budget di
risposta dei subagenti e la validazione dei contratti in `blackboard_write`. Non trasforma testo
arbitrario del tuo `CLAUDE.md`, di una skill o di un file di regole in una regola applicata. Pochi
gate sono configurabili (`protectedPaths`, `connectors.toolClasses` e gli override); gli altri sono
fissi. I [Gate](/foundry/it/concepts/gates/) li elencano tutti.

## Ogni regola, il suo interruttore e la sua deroga

<!-- gen:gates:start -->

Generata dalle pagine sotto [Gate](/foundry/it/reference/gates/). Una regola con un id di deroga accetta una voce a scadenza in `.foundry/overrides.json`; una regola "nessuno" no. Le regole Bash (9) sono `foundry-config-write`, `rm-recursive-force`, `git-push-force`, `git-reset-hard-remote`, `git-clean-force`, `db-drop`, `chmod-777`, `curl-pipe-shell` e `history-rewrite`.

| Regola | Script hook | Decisione | Deroga | Interruttore |
|---|---|---|---|---|
| [`chmod-777`](/foundry/it/reference/gates/chmod-777/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`command-too-long`](/foundry/it/reference/gates/command-too-long/) | `guard-bash.mjs` | deny | nessuno | `enforcement: "off"` |
| [`connector`](/foundry/it/reference/gates/connector/) | `connector-gate.mjs` | ask con `gate` e con `warn`; deny con `scale: enterprise` senza approvatore | nessuno | `connectors.gate: false` |
| [`curl-pipe-shell`](/foundry/it/reference/gates/curl-pipe-shell/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`db-drop`](/foundry/it/reference/gates/db-drop/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`foundry-config`](/foundry/it/reference/gates/foundry-config/) | `guard-write.mjs` | ask con `gate` e con `warn` | nessuno | `enforcement: "off"` |
| [`foundry-config-write`](/foundry/it/reference/gates/foundry-config-write/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | nessuno | `enforcement: "off"` |
| [`git-clean-force`](/foundry/it/reference/gates/git-clean-force/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`git-push-force`](/foundry/it/reference/gates/git-push-force/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`git-reset-hard-remote`](/foundry/it/reference/gates/git-reset-hard-remote/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`history-rewrite`](/foundry/it/reference/gates/history-rewrite/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`protected-path`](/foundry/it/reference/gates/protected-path/) | `guard-write.mjs`, `guard-bash.mjs` | ask con `gate` e con `warn` | `overrides.json` | `protectedPaths: []` |
| [`read-before-write`](/foundry/it/reference/gates/read-before-write/) | `guard-write.mjs` | ask con `gate` e con `warn` | `overrides.json` | `readBeforeWrite: false` |
| [`rm-recursive-force`](/foundry/it/reference/gates/rm-recursive-force/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`second-state-folder`](/foundry/it/reference/gates/second-state-folder/) | `guard-write.mjs`, `guard-bash.mjs` | deny | nessuno | `enforcement: "off"` |
| [`secrets`](/foundry/it/reference/gates/secrets/) | `guard-write.mjs`, `guard-bash.mjs` | deny con `gate` e con `warn` | nessuno | `secretScan: false` |
| [`skill-shell-command`](/foundry/it/reference/gates/skill-shell-command/) | `guard-bash.mjs` | deny con `gate` e con `warn` | `overrides.json` | `enforcement: "off"` |
| [`strike-check`](/foundry/it/reference/gates/strike-check/) | `strike-check.mjs` | secondo `lateralStrike`: `block` blocca, `warn` aggiunge contesto | nessuno | `lateralStrike: "off"` (default) |
| [`subagent-firewall`](/foundry/it/reference/gates/subagent-firewall/) | `subagent-firewall.mjs` | block con `gate` e con `warn` | nessuno | `enforcement: "off"` |
| [`unreadable-input`](/foundry/it/reference/gates/unreadable-input/) | `guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs` | deny con `gate` e con `warn` | nessuno | `enforcement: "off"` |
| [`verify-before-claiming`](/foundry/it/reference/gates/verify-before-claiming/) | `stop-verify.mjs` | block con `gate` e con `warn` | nessuno | `verifyOnStop: false` |

<!-- gen:gates:end -->

## Che cosa rifiuta il gate di completamento

Per impostazione predefinita `verify-before-claiming` rifiuta poco. Legge ogni dichiarazione, scrive `verified` solo davanti a una prova e per il resto ti avvisa; rifiuta soltanto uno stop che il gate della 0.3.4 rifiutava: una frase di un breve elenco in inglese, come "all tests pass" o "ready to merge", nella sessione principale, senza alcun controllo a sostegno. Quindi una dichiarazione falsa in un'altra lingua, con altre parole o fatta da un subagente finisce come `not-verified` con un avviso, e il turno può chiudersi.

Il motivo è una misura. Il 2026-12-24 la regola è stata rieseguita su 628 stop registrati su una sola macchina, nelle sessioni che hanno costruito Foundry. La regola nuova, che rifiuta un messaggio che dice che test, build o controlli sono passati quando la registrazione lo contraddice o non contiene nulla, ne ha rifiutati 6. Sono stati letti tutti e 6: 1 era giusto e 5 no, per esempio una frase che descriveva un piano o un progetto. La soglia fissata prima era 8 giusti su 10. Sei casi di un solo progetto dicono poco sul tuo, ma non bastano per fermare il tuo lavoro. Con il valore predefinito gli stessi stop hanno dato 0 rifiuti e 164 avvisi; gli avvisi non sono stati giudicati uno per uno.

`verify.refuse` in `.foundry/config.json` chiede di più:

| Valore | Che cosa viene rifiutato | Rifiutati dei 628 |
|---|---|---|
| `"phrases"` (predefinito) | ciò che rifiutava il gate della 0.3.4 | 0 |
| `"claims"` | anche un messaggio che dice che test, build o controlli sono passati, quando la registrazione lo contraddice o non contiene nulla; subagenti compresi | 6 |
| `"edits"` | anche un turno che ha modificato codice e non ha avviato alcun controllo dopo, qualunque cosa dica il messaggio | 20 |

## Che cosa il gate di completamento non dimostra

`verify-before-claiming` (`hooks/stop-verify.mjs`) dimostra una cosa sola: per ogni tipo di dichiarazione, un comando del tipo richiesto è stato eseguito nel checkout modificato, dopo l'ultima modifica del turno, è terminato ed è riuscito: codice di uscita 0, oppure il riepilogo completo di un runner noto che nessun altro comando della riga può aver stampato. Nel dubbio dice `not-verified`. La [pagina del gate](/foundry/it/reference/gates/verify-before-claiming/) riporta la regola. Non dimostra:

- **Che i test siano quelli pertinenti.** Per "fatto" conta qualunque comando di test del progetto, anche l'esecuzione di un solo file, e la ricevuta dice allora che ne è stata eseguita solo una parte. Non sa se i test coprono la modifica.
- **Che ogni requisito sia coperto.** Non legge ticket né diff; i criteri di accettazione contano solo quando alla ricevuta è collegato un `requirement.v1`.
- **Scritture che non vede.** Un processo figlio che scrive un file che la riga di comando non nomina; una modifica fatta da un altro agente tramite lo strumento Agent, che il trascritto della sessione non mostra; uno strumento MCP il cui input non nomina un percorso.
- **Che cosa conta come controllo, quando il progetto non lo dichiara.** Senza `verify.profiles` lo decidono gli script del manifest e i workflow di CI del progetto, e un agente che può modificarli può cambiarlo. `.foundry/config.json` è l'unica fonte protetta in scrittura.
- **Che cosa uno script chiama test.** Per uno script come `npm test` o `make test` il codice di uscita 0 non basta: l'output deve mostrare un test riuscito. Uno script che stampa una riga del genere senza eseguire alcun test viene creduto.
- **I linguaggi che i suoi dati non elencano.** Un file modificato conta come provato solo quando lo stack di un test riuscito ne elenca il linguaggio. Nessuno stack elenca css, html, sql o Lua, quindi una modifica lì finisce come `not-verified` con un avviso. `make test`, `bazel test` e un comando dichiarato in `verify.profiles` sono considerati validi per ogni file, e il gate non può controllare che lo siano.
- **Turni spezzati da un messaggio.** Un semplice messaggio dell'utente registrato a metà turno viene letto come l'inizio di un nuovo turno, quindi le modifiche fatte prima non vengono giudicate. Una notifica di un task non spezza il turno.
- **Un risultato che non può leggere.** Quando un controllo è certamente partito e non mostra fallimenti, ma la riga ne nasconde il risultato o lo manda in un file, lo stop non viene rifiutato: vedi un avviso e la ricevuta dice `not-verified`. Un log stampato da un comando successivo non viene letto come risultato. Lo stesso accade quando un'esecuzione è fallita e il messaggio non dichiara nulla a parole. Fa eccezione uno stop che il gate della 0.3.4 rifiutava: resta rifiutato finché un'esecuzione non dimostra la dichiarazione. Dove il runtime mostri quell'avviso per un subagente non è documentato; l'agente padre viene informato.
- **Programmi per cui non ha dati.** Una rimozione, un'installazione, uno script o un subagente dopo un'esecuzione riuscita la mettono in dubbio. Un programma con un nome proprio, come `protoc`, `terraform fmt` o `docker run`, no, e il successo resta valido.
- **Chi ha scritto la ricevuta.** È un semplice file sotto `.foundry/`; nulla al suo interno prova che l'abbia scritta l'hook.
- **Modifiche di cui la riga non nomina la directory.** `$D/a.js`, con D calcolato, da solo non dichiara nulla. Rende soltanto superati i successi precedenti.
- **Output grandi.** Giudica l'anteprima che il trascritto conserva, non un output che Claude Code ha salvato in un file.
- **Stack senza dati, o senza un comando di test noto.** sbt non ha una voce in `data/stacks.json`: dichiara i suoi comandi in `verify.profiles`, altrimenti contano i suoi passi di CI. Uno stack può anche essere riconosciuto senza un comando che ne dimostri i test, come un `go.work` senza un modulo accanto o un'app nota solo per il suo `Podfile`: vedi un avviso che lo dice, e nulla viene chiamato verificato.
- **Opzioni senza regola.** Le opzioni che saltano i test, li filtrano fino a nessuno o ignorano i fallimenti sono lette con un pattern generale e una tabella. Un'opzione di un runner fuori da entrambi non viene riconosciuta, e l'unica rete è il controllo dell'output.
- **Una sessione dal vivo su Windows o con PowerShell.** Le regole sui percorsi (lettere di unità, maiuscole, entrambi i separatori) e quelle sulle scritture PowerShell sono provate con payload registrati, non in una sessione dal vivo.

Legge gli ultimi 64 KiB del trascritto, e fino a 4 MiB prima di bloccare. Una dichiarazione la cui esecuzione sta più indietro viene registrata come non misurabile, non bloccata. Un trascritto illeggibile non dà alcun parere e registra una metrica `gate_could_not_measure`. Rifiuta uno stop al massimo due volte per turno, poi lo rilascia con una ricevuta `completed` e un avviso. `verify.gate: "phrase"` seleziona il gate che questo ha sostituito, che non ha nessuna di queste regole.

## Quando un hook non riesce a girare

Quattro registrazioni `PreToolUse` e le due `PreSkillShellCommand` in `hooks.json` del kernel, e il gate sulle affermazioni di `foundry-growth`, portano `"onFailure": "block"`: matcher `Bash`, `PowerShell`, `Write|Edit|NotebookEdit` e `mcp__.*` su `PreToolUse`, e `Bash` e `PowerShell` su `PreSkillShellCommand`. Se uno di questi hook va in crash o in timeout, Claude Code blocca la chiamata. Gli altri hook (`Stop`, `SubagentStop`, `PostToolUse`, `UserPromptSubmit`, `SessionStart`) non hanno `onFailure`, quindi un crash lì lascia passare l'azione.

## Scritture di file tramite la shell: che cosa è giudicato e che cosa no

Le modalità auto e bypassPermissions di Claude Code instradano molte modifiche tramite Bash
([anthropics/claude-code#89251](https://github.com/anthropics/claude-code/issues/89251), aperta),
dove un hook sugli strumenti Write ed Edit non scatta mai. Dalla milestone M82 della
[roadmap](https://github.com/fedcal/foundry/blob/main/ROADMAP.md), i controlli sui segreti e sui
percorsi protetti giudicano anche una scrittura da shell **quando la destinazione e il contenuto si
leggono dalla stringa del comando**: una redirezione, `tee`, `sed -i`, `perl -i`, `cp`, `mv`,
`install`, `dd of=`, un heredoc, `echo` o `printf`, con `cd`, virgolette e glob risolti, e i cmdlet
di scrittura di PowerShell.

È stato misurato su un corpus di 126 forme, etichettate prima di qualsiasi esecuzione, il
2026-12-07 su una sola macchina macOS: 55 su 55 forme giudicabili su percorso protetto risalgono e
22 su 22 forme giudicabili con segreto sono negate (0 e 0 prima della modifica). Le esecuzioni su
Linux e Windows della matrice di test non erano ancora avvenute quando questa pagina è stata
scritta.

Non è giudicata quando la stringa del comando non dice che cosa viene scritto:

- **Un processo figlio.** `npm install`, `make`, uno script, un interprete che esegue un file
  (`node scripts/gen-workflows.js`), un container. Nessun hook vede che cosa scrivono.
- **Il codice in linea di un altro programma**, come `python3 -c`, `node -e`, `awk`,
  `find -exec`, `xargs` o `eval`.
- **Una destinazione o un contenuto tenuti in una variabile o prodotti da un comando**, come
  `> "$OUT"` o `echo "$CONTENT" > file`.
- **File non nominati**: una copia ricorsiva, un archivio, una patch, la rinomina di una directory.
- **Forme PowerShell** diverse dai cmdlet di scrittura e dalle redirezioni, come
  `[IO.File]::WriteAllText(…)` o `Invoke-WebRequest -OutFile`.

I [Gate](/foundry/it/concepts/gates/) elencano tutte le 36 forme residue del corpus. La regola
read-before-write non si applica alle scritture da shell.

## Classi di aggiramento note

Ogni limite indica dove il comportamento è documentato.

- **Un programma può avviarne un altro in modi che il gate non conosce.** Le regole leggono i comandi dentro un comando e quelli nelle opzioni che la maggior parte dei programmi usa per questo. Un'opzione in un'altra forma, o un comando che un programma legge da un file, non si vede.
- **Pattern sul testo grezzo.** Le regole Bash cercano pattern nella stringa del comando, non in una
  shell analizzata. Una variabile, un alias o un'altra indirezione possono eluderle, e
  una prosa che somiglia a un comando può attivarle: `python3 -c "print('chmod 777 x')"` viene
  negato da `chmod-777`. Il corpo di un heredoc che viene solo scritto in un file
  (`cat > notes.md <<'EOF'`) non è letto come comandi, purché ogni altro comando della stessa
  chiamata sia uno che non può eseguire testo o un file; un heredoc passato a una shell o a
  qualunque altro programma, mandato in pipe o scritto in uno script che la stessa chiamata
  esegue, è giudicato per intero. [rm-recursive-force](/foundry/it/reference/gates/rm-recursive-force/)
  indica le condizioni esatte. Vedi i [Gate](/foundry/it/concepts/gates/).
- **La regola sulle impostazioni di Foundry è una protezione, non un muro.** Un comando di shell che nomina
  `.foundry/config.json`, `overrides.json` o `approvals.json` passa solo quando il gate può provare che si
  limita a leggerli, quindi rifiuta anche alcuni comandi innocui. Non vede uno script che li scrive senza
  nominarli nella riga di comando, né un comando git che riscrive l'intero progetto. **Non vede nemmeno un
  nome di file che il comando compone da più pezzi**, tranne quando i pezzi sono valori semplici dati
  nello stesso comando. Attraverso un link simbolico con un altro nome rifiuta i modi consueti di scrivere e non vede
  quelli più rari; un hard link vale come il file stesso. Vedi [foundry-config-write](/foundry/it/reference/gates/foundry-config-write/).
- **Comandi iniettati dalle skill.** I comandi che una skill inietta al caricamento girano senza gate su Claude Code precedente alla 2.1.332. Dalla 2.1.332, `hooks.json` registra `PreSkillShellCommand` con un matcher `Bash` e uno `PowerShell`, e `PreToolUse` con `Bash|Monitor` e `PowerShell`, tutti con `guard-bash.mjs`. Un comando eseguito dallo strumento PowerShell è giudicato dalle stesse nove regole Bash. Vedi [Hook](/foundry/it/reference/hooks/).
- **Code Mode.** Con il Code Mode sperimentale di Claude Code, Claude scrive del JavaScript che chiama gli strumenti. La sua documentazione dice che gli hook girano per ognuna di quelle chiamate, quindi i gate le leggono; Foundry non lo ha provato, e nessun gate legge il JavaScript stesso. Vedi [Hook](/foundry/it/reference/hooks/).
- **Un Claude Code più vecchio viene segnalato, non corretto.** Foundry non può far eseguire una protezione a una versione vecchia. Te lo dice: `foundry doctor` stampa `protection INACTIVE on Claude Code <versione>` ed esce con 1, e l'hook session-start nomina la lacuna una volta per sessione. Per impostazione predefinita si limita a dirlo (`runtime.unsupported: "warn"`); nega le chiamate solo con `"block"`. La versione è letta da `AI_AGENT`, una variabile che Claude Code imposta ma non documenta, misurata in un hook solo sulla 2.1.339, e altrimenti da `claude --version`, che è il `claude` nel PATH e può non essere la sessione in esecuzione. Quando nessuna delle due risponde il risultato è could-not-measure, non una lacuna con un nome. Tra la 2.1.332 e la 2.1.336 `foundry doctor` esce con 2, perché il comportamento di `ask` in headless è stato misurato solo sulla 2.1.337. Vedi [Compatibilità](/foundry/it/reference/compatibility/#il-preflight).
- **Il gate sui segreti copre dieci formati: `aws-access-key`, `aws-secret-key`, `github-token`, `anthropic-key`, `openai-key`, `stripe-key`, `slack-token`, `private-key`, `jwt` e `connection-string`.** I file che finiscono in `.example`, `.sample` o
  `.template` sono saltati, tre valori di documentazione AWS sono ammessi e `secretScan: false`
  spegne tutti i rilevatori. Un segreto in un altro formato passa.
- **I gate si possono disattivare, per scelta.** `enforcement: off` e `.foundry/overrides.json`
  esistono apposta. Un utente che spegne i propri gate è un comportamento documentato.
- **Se `node` non parte, ogni chiamata sottoposta a gate viene bloccata.** I gate eseguono `node`
  dal tuo `PATH`. Gli [Hook](/foundry/it/reference/hooks/) descrivono il ripristino.
- **È Claude Code a scegliere quale `node` avvia gli hook e il server MCP.** Foundry scrive `node`, e
  il sistema lo trova dal `PATH`; Windows può guardare prima nella cartella corrente. Foundry non può
  cambiarlo. `foundry doctor` nomina un `node` che appartiene al progetto, senza avviarlo.
- **git obbedisce alla configurazione dentro il progetto.** Un progetto ricevuto come archivio può
  portare un `.git/config` che nomina dei programmi, e git li avvia con comandi comuni come `git status`.
  Le chiamate a git di Foundry non ne avviano nessuno: per questo l'avvio della sessione non conta i
  file modificati. Un comando git lanciato da te o dal modello non è protetto: **i gate non
  vedono un programma nominato nelle impostazioni di git**, né che quel comando lo avvia.
- **I collegamenti sono controllati appena prima di scrivere.** Foundry non scrive attraverso un
  collegamento che un progetto [porta con sé](/foundry/it/reference/cli/#collegamenti-in-un-progetto).
  Un programma già in esecuzione con il tuo utente potrebbe ancora scambiare una cartella con un
  collegamento nell'istante tra il controllo e la scrittura.
- **Un programma è del progetto in base alla cartella in cui si trova.** Foundry non avvia un `git` o un
  `claude` preso dalla cartella corrente, o da una cartella superiore che contiene `.git` o `.foundry`. In
  un progetto senza nessuna delle due, aperto da una sottocartella, una cartella accanto non viene
  riconosciuta. La tua cartella home qui non conta mai come progetto, nemmeno sotto git, perché ciò che vi
  è installato è tuo. Se la tua cartella home è proprio il progetto, Foundry può quindi avviare un `git`
  o un `claude` che si trova lì.
- **Processi figli.** Un processo avviato da un comando può scrivere file che nessun hook vede. Per il gate `node build.js` è un solo comando, anche se lo script chiama `fs.rmSync` su un albero di directory.

Gli hook sono una cintura di sicurezza, non una sandbox. Se ti serve isolamento, esegui Claude Code
in un container o in una macchina virtuale.

## Che cosa Foundry non è

- **Non è una sandbox.** Vedi le classi di aggiramento qui sopra.
- **Non è una misura di lavoro migliore.** La valutazione dei risultati è progettata e non è stata
  eseguita. Questo sito non afferma che Foundry dia risultati migliori, più rapidi o più sicuri.
- **Non è multi-harness.** Funziona solo con Claude Code. Per Cursor, Codex o Gemini CLI usa uno
  strumento fatto per loro.
- **Non è una libreria di prompt.** Per un catalogo ampio da cui copiare, ECC è più grande.
- **Non sostituisce** i plugin di Anthropic o il tuo `CLAUDE.md`. Si compone con loro.
- **Non è un certificatore.** Nessun pacchetto, controllo o agente dice «conforme». Riportano
  evidenze oppure `undetermined`.
- **Non è ospitato e non ha telemetria.** Nulla lascia la tua macchina.
- **Non ha un team alle spalle.** Lo mantiene una sola persona, quindi il bus factor è uno.
- **Non è affiliato ad Anthropic.**
