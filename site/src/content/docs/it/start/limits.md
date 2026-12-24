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

## Stack senza pacchetto

Un pacchetto di stack contiene i controlli per una tecnologia. `foundry init` propone i pacchetti che corrispondono a un
repository, e [`foundry stacks check`](/foundry/it/how-to/check-a-stack/) ne esegue uno quando lo nomini.

<!-- gen:stacks:start -->

Generata dalle cartelle `packs/`, da `data/known-stacks.json` e da `data/stacks.json`. "Nessun pacchetto" significa che lo stack è riconosciuto e nominato, e che nessun controllo suo viene eseguito: possono comunque esistere agenti che lo conoscono. "Non riconosciuto" significa che nemmeno `init` lo nomina.

1 dei 19 stack conosciuti ha un pacchetto. Uno stack che non è in questa tabella non viene riconosciuto affatto.

| Stack | Pacchetto | Plugin | Previsto in |
|---|---|---|---|
| Node.js and TypeScript | `node-typescript` | `foundry-dev` | distribuito |
| .NET and C# | nessun pacchetto |  | M48 |
| Android | nessun pacchetto |  | M51 |
| Angular | nessun pacchetto |  | non previsto |
| C and C++ | nessun pacchetto, non riconosciuto |  | M104 |
| Dart and Flutter | nessun pacchetto, non riconosciuto |  | M53 |
| Deno | nessun pacchetto |  | non previsto |
| Django | nessun pacchetto |  | M104 |
| Elixir | nessun pacchetto |  | non previsto |
| Go | nessun pacchetto |  | M47 |
| Java and the JVM | nessun pacchetto |  | M49 |
| PHP | nessun pacchetto |  | M104 |
| Python | nessun pacchetto |  | M50 |
| React Native | nessun pacchetto |  | M53 |
| React and Next.js | nessun pacchetto |  | M45 |
| Ruby and Rails | nessun pacchetto |  | M104 |
| Rust | nessun pacchetto |  | M104 |
| Swift and iOS | nessun pacchetto |  | M52 |
| Vue and Nuxt | nessun pacchetto |  | M104 |

<!-- gen:stacks:end -->

## Che cosa il gate di completamento non dimostra

`verify-before-claiming` (`hooks/stop-verify.mjs`) dimostra una cosa sola: un comando Bash con la forma di un test, di una build o di un lint è terminato senza risultato d'errore prima, nello stesso turno. Non dimostra:

- **Che i test siano quelli pertinenti.** Conta qualunque comando corrispondente, quindi `npm run lint` soddisfa un'affermazione su una correzione. Non sa se i test coprono la modifica.
- **Che la suite completa sia stata eseguita.** Conta anche l'esecuzione di un solo file.
- **Che ogni requisito sia coperto.** Non legge requisiti, ticket o diff.
- **Che l'esecuzione sia successiva all'ultima modifica.** Il gate risale fino al messaggio utente che ha aperto il turno e accetta qualunque comando di verifica riuscito in quel turno, anche eseguito prima di modifiche successive.
- **Affermazioni in altre lingue.** Il pattern è un'espressione regolare inglese, senza distinzione tra maiuscole e minuscole, su queste frasi: `all tests pass`, `tests are passing`, `everything works`, `it works now`, `fixed the bug`, `fixed the issue`, `build is green`, `build green`, `build is passing`, `build passing`, `verified and working`, `verified and passing`, `verified that it works`, `verified that they pass`, `verified that everything works`, `ready to merge`, `ready to ship`, `ready to deploy`, `fully working` e `done and tested`. "Fatto." o un'affermazione in italiano non lo attivano.
- **Runner non riconosciuti.** Riconosce `npm`, `pnpm`, `yarn`, `mvn`, `gradle`, `cargo` e `make` seguiti da `test`, `verify`, `check`, `build`, `lint`, `e2e` o `ci`, più `pytest`, `go test`, `dotnet test`, `ng test`, `bun test`, `node --test`, `./gradlew`, `./mvnw`, `npx jest`, `npx vitest` e `npx playwright`. Un'esecuzione di `jest`, `vitest` o `playwright` senza prefisso, di `bazel`, `tox`, `rspec` o `swift test` non conta. Un comando che inizia con `echo`, `grep`, `cat` o un sottocomando `git` di sola lettura non conta mai.

Legge le ultime 400 righe della trascrizione, si astiene se la trascrizione non è leggibile e si fa da parte in un turno che è già la continuazione di un blocco precedente.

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
- **Un comando in background può passare per finito.** Claude Code sposta un comando in background quando
  raggiunge il timeout, quando lo chiedi tu o per consegnare un messaggio, e il risultato non riporta errori.
  Il gate sulle dichiarazioni di completamento accetta quell'esecuzione di test come se fosse riuscita: il
  caso è stato riprodotto il 2026-12-17 con un payload scritto a mano. Se conta che i test passino davvero, guarda il loro
  output.
- **Il gate sulle dichiarazioni di completamento è stretto.** Scatta solo su un elenco fisso di
  frasi, quindi un semplice «Done.» passa. Accetta qualsiasi comando di test, build o lint che nel
  turno non abbia restituito un errore, quindi un lint riuscito lo soddisfa. Legge al massimo le
  ultime 400 righe del trascritto e si astiene quando il trascritto non è leggibile. Non può sapere
  se i test eseguiti coprono la modifica. Vedi i [Gate](/foundry/it/concepts/gates/).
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

## Che cosa `foundry scan` non vede

[`foundry scan`](/foundry/it/how-to/scan-agent-surface/) legge la configurazione di un agente senza
eseguirla. L'uscita 0 significa che non è stato trovato alcuno schema noto e che nulla di incontrato è
rimasto non letto. Non significa che il codice sia innocuo: sui 127 campioni malevoli di un revisore, una
versione precedente ne ha lasciati uscire con 0 ben 70.

- Riconosce ciò che un comando fa dopo averlo scomposto, non ciò che calcola: gli sfuggono un comando o un
  indirizzo composto a pezzi o tenuto in una variabile, una libreria che nessuna regola nomina e un file
  scaricato ed eseguito da un altro.
- Non legge il codice dei server MCP in pacchetto, remoti o installati, i programmi installati che un hook
  nomina, le impostazioni gestite né gli altri strumenti agentici, e non verifica se una regola di
  negazione è applicata.
- Gli sfuggono i passaggi descritti a parole; le regole sulle frasi valgono solo per l'inglese. Le regole
  su persistenza, distruzione e impostazioni indebolite coprono poche forme.
- Un'accettazione è legata al file o al valore che indica, non a ciò che quel file importa.
- Ciò che non riesce a leggere lo indica per nome, con uscita 2; i file che identifica e non valuta sono
  contati, e danno uscita 0 quando nessuno li nomina e sono dati, documenti o fuori dalle cartelle
  dell'agente.
- La prima parte non è finita (M96): il criterio sui codici di uscita attende una revisione indipendente;
  il SARIF non è convalidato con uno schema versionato; l'analisi di Foundry stesso in CI non è bloccante;
  nulla è mai girato su Windows; `foundry doctor --security` non esiste. Non c'è un tasso generale di
  rilevamento o di falsi positivi: l'unica misura sono i campioni di un revisore, e di quelli scritti per le
  regole più recenti ne sono stati colti 16 su 70.

L'elenco completo è nella [pagina sull'analisi](/foundry/it/how-to/scan-agent-surface/#che-cosa-non-vede).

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
