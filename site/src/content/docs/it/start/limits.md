---
title: Limiti
description: "Cosa fanno rispettare i gate di Emberdoor, cosa non vedono, i modi noti per aggirarli e cosa Emberdoor non è. Leggila prima di fare affidamento su un gate."
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Emberdoor applica un insieme fisso di regole tramite gli hook di Claude Code. Questa pagina dice dove
quelle regole si fermano. L'elenco delle classi di aggiramento è stato rivisto l'ultima volta il
2026-12-05; le correzioni di sicurezza dei commit `fdbe3cf`, `c1ea8c2` e `e42bd85` di quel giorno
mostrano che la superficie si sta ancora chiudendo. L'elenco non è stato rivisto di nuovo per la release 0.3.5.

## I limiti noti, ciascuno con la sua prova

Verificati sul codice il 2026-12-24. Ogni riga rimanda al test, al file o alla issue che mostra il
limite. Un limite con una issue resta qui finché quella issue non è chiusa.

| # | Limite | Prova |
|---:|---|---|
| 1 | **Gli hook non sono una sandbox.** I gate cercano pattern nel testo di un comando. Per l'isolamento usa un container o una macchina virtuale. | [il gate Bash](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/hooks/guard-bash.mjs) |
| 2 | **Non tutte le scritture di file dalla shell sono giudicate**, e nessun hook vede che cosa scrive un processo figlio. | [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/shell-writes.test.mjs) |
| 3 | **Claude Code può cambiare sotto Emberdoor.** Con quale strumento il modello modifica i file, e quali hook partono, si decide lì. | [anthropics/claude-code#89251](https://github.com/anthropics/claude-code/issues/89251) |
| 4 | **Il gate di completamento controlla che un comando di verifica sia stato eseguito e sia passato**, non che abbia provato la tua modifica. | [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/hooks.test.mjs), [#141](https://github.com/fedcal/emberdoor/issues/141) |
| 5 | **Un gate che non parte non protegge nulla.** I gate che precedono una chiamata negano ciò che non riescono a leggere. Un gate spento, non inizializzato o non eseguito da Claude Code non decide nulla, e se un hook `Stop` va in crash il turno finisce lo stesso. | [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/gate-fail-closed.test.mjs), [#231](https://github.com/fedcal/emberdoor/issues/231) |
| 6 | **Le regole su stile, lunghezza o giudizio non sono fatte rispettare.** Un hook non può deciderle da una chiamata a uno strumento. | [insieme di regole](https://github.com/fedcal/emberdoor/blob/main/evals/rule-enforcement/README.md), [#110](https://github.com/fedcal/emberdoor/issues/110) |
| 7 | **Nessuno ha misurato se con Emberdoor il lavoro viene meglio.** La valutazione è progettata e non è stata eseguita. | [valutazione](https://github.com/fedcal/emberdoor/blob/main/evals/outcome/README.md), [#111](https://github.com/fedcal/emberdoor/issues/111) |
| 8 | **Solo Claude Code.** Gli altri agenti di programmazione non sono supportati. | [roadmap, sezione 9](https://github.com/fedcal/emberdoor/blob/main/ROADMAP.md) |
| 9 | **Un solo maintainer**, e nessun piano di successione. | [governance](https://github.com/fedcal/emberdoor/blob/main/GOVERNANCE.md) |
| 10 | **Nessuna telemetria, quindi nessuno vede un guasto che non segnali.** Emberdoor scrive le sue registrazioni nel tuo progetto, sotto `.emberdoor/metrics/` e `.emberdoor/audit/`, e non le manda da nessuna parte. I plugin si collegano solo dove glielo chiedi: la sonda di latenza, verso l'indirizzo che le dai; `emberdoor delivery check --online`, verso GitHub; e il controllo di una pagina, che apre nel tuo browser l'indirizzo che gli dai. Claude Code e i comandi che esegui usano la rete per conto loro. | [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/published-limits.test.mjs) |
| 11 | **Nessun gate giudica se un test è buono o se una revisione è approfondita.** | [#140](https://github.com/fedcal/emberdoor/issues/140) |
| 12 | **Alcuni domini e stack non sono coperti.** Sono [elencati sotto](#che-cosa-non-è-coperto). Non ci sono ancora pacchetti per stack. | [registro](https://github.com/fedcal/emberdoor/blob/main/docs/requirements/parity-register.md), [#151](https://github.com/fedcal/emberdoor/issues/151) |
| 13 | **Non c'è un firewall in uscita.** La regola di rete cerca pattern nel testo di un comando. In modalità headless (`claude -p`) una domanda non può essere mostrata, quindi diventa un rifiuto. | [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/connector-gate.test.mjs), [#144](https://github.com/fedcal/emberdoor/issues/144) |
| 14 | **Un artefatto valido non è un artefatto corretto.** Il controllo di un contratto dimostra la forma, non che il contenuto sia vero. | [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/contracts.test.mjs) |
| 15 | **Nessuno ha misurato quanto spesso una richiesta a parole comuni carica la skill o l'agente giusto.** | [#150](https://github.com/fedcal/emberdoor/issues/150) |
| 16 | **Le registrazioni non mostrano se un gate è servito.** In nove giorni di uso su questo repository, 5 blocchi su 11 sono scattati su testo mai eseguito (etichettati da una sola persona, 2026-12-08). | [misura](https://github.com/fedcal/emberdoor/blob/main/docs/research/benchmarks/2026-12-08-measurement-quality.md), [#147](https://github.com/fedcal/emberdoor/issues/147) |
| 17 | **Il controllo di integrità trova un hook cambiato, non un attaccante.** Chi può scrivere nella directory del plugin può scrivere anche il suo manifesto. | [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/integrity.test.mjs), [#146](https://github.com/fedcal/emberdoor/issues/146) |
| 18 | **Su un Claude Code più vecchio alcune protezioni non partono.** Emberdoor te lo dice e, se non lo configuri, non ti ferma. | [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/preflight-cli.test.mjs), [#142](https://github.com/fedcal/emberdoor/issues/142) |
| 19 | **Il lavoro di un subagente che si ferma prima può andare perso.** Il 2026-12-08, 6 subagenti su 8 hanno raggiunto il limite di turni, diversi prima di aver salvato qualcosa. | [osservazione](https://github.com/fedcal/emberdoor/blob/main/docs/research/benchmarks/2026-12-08-measurement-quality.md), [#148](https://github.com/fedcal/emberdoor/issues/148) |
| 20 | **La memoria rallenta a ogni fatto in più.** Una scrittura ha richiesto 0,49 ms con 19 fatti e 56,6 ms con 2.000 (mediana, una macchina, 2026-12-08). | [misura](https://github.com/fedcal/emberdoor/blob/main/docs/research/benchmarks/2026-12-08-performance.md), [#149](https://github.com/fedcal/emberdoor/issues/149) |
| 21 | **Indipendente, e un progetto personale.** Non è affiliato ad Anthropic. Non esiste una versione a pagamento. | [avviso](https://github.com/fedcal/emberdoor/blob/main/NOTICE), [FAQ](https://github.com/fedcal/emberdoor/blob/main/site/src/content/docs/it/project/faq.md) |
| 22 | **Ciò che un repository include in `.emberdoor/` vale dalla prima apertura.** Le sue impostazioni decidono quali gate sono accesi, e il testo del suo indice di memoria arriva al modello senza filtri. Leggi quella directory prima di lavorare in un repository di cui non ti fidi. Le regole tue con messaggi tuoi non esistono ancora; varrà lo stesso per loro. | [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/published-limits.test.mjs), [#145](https://github.com/fedcal/emberdoor/issues/145) |
| 23 | **Una segnalazione di sicurezza riceve una prima risposta entro 7 giorni. Non è promesso altro**, nemmeno una data per la correzione. | [politica di sicurezza](https://github.com/fedcal/emberdoor/blob/main/SECURITY.md) |
| 24 | **Le norme sanitarie degli Stati Uniti non sono coperte.** Il pacchetto Nord America ne nomina alcune, con citazioni che nessuno ha verificato. | [#209](https://github.com/fedcal/emberdoor/issues/209) |

### Che cosa non è coperto

Sono cose chieste, o trovate in altri strumenti, e per ora rifiutate. Gli id sono quelli del
[registro](https://github.com/fedcal/emberdoor/blob/main/docs/requirements/parity-register.md), che
riporta il motivo di ciascuna.

| Id | Non coperto | Si riguarda quando |
|---|---|---|
| `REQ-SP-005` | Lavorare accanto a un altro plugin installato di metodi di sviluppo: non provato | mai |
| `REQ-MKT-015` | Leggere i file di altri metodi come input | dopo la validazione di mercato, come nuovo requisito |
| `REQ-ECCA-013` | Coordinare un lavoro grande tra agenti e persone | lo chiede un utente o un progetto |
| `REQ-ECCA-014` | Revisori per codice clinico, di apparati di rete o di elaborazione testi | lo chiede un utente |
| `REQ-ECCS-012` | Trovare che cosa risente a valle di una modifica al codice | lo chiede un utente, dopo M15 |
| `REQ-ECCS-017` | Controllare un sistema in produzione dopo un rilascio | un progetto rilascia con Emberdoor |
| `REQ-ECCS-020` | Ricerca generale con un registro delle ricerche ripetibile | lo chiede un utente |
| `REQ-K410B-031` | Una revisione sistematica della letteratura | lo chiede un utente |
| `REQ-ECCP-013` | Una memoria unica per tutti i tuoi progetti | dopo la 1.0 |
| `REQ-K410E-020` | Controllare la vita dei feature flag | dopo M54 |
| `REQ-K410E-021` | Esperimenti di resilienza su un sistema in funzione | dopo M34 |
| `REQ-K410E-023` | Un registro del debito tecnico ricavato dal codice | lo chiede un progetto |

Emberdoor non dà consulenza legale e non ha alcuna abilitazione professionale: un risultato dice che
cosa è stato trovato, oppure `undetermined`.

## Quali regole sono applicate

Emberdoor fa rispettare i propri gate: il gate sulle dichiarazioni di completamento, le regole sui
comandi distruttivi, i rilevatori di segreti, l'escalation sui percorsi protetti, il budget di
risposta dei subagenti e la validazione dei contratti in `blackboard_write`. Non trasforma testo
arbitrario del tuo `CLAUDE.md`, di una skill o di un file di regole in una regola applicata. Pochi
gate sono configurabili (`protectedPaths`, `connectors.toolClasses` e gli override); gli altri sono
fissi. I [Gate](/it/concepts/gates/) li elencano tutti.

## Ogni regola, il suo interruttore e la sua deroga

<!-- gen:gates:start -->

Generata dalle pagine sotto [Gate](/it/reference/gates/). Una regola con un id di deroga accetta una voce a scadenza in `.emberdoor/overrides.json`; una regola "nessuno" no. Le regole Bash (9) sono `emberdoor-config-write`, `rm-recursive-force`, `git-push-force`, `git-reset-hard-remote`, `git-clean-force`, `db-drop`, `chmod-777`, `curl-pipe-shell` e `history-rewrite`.

| Regola | Script hook | Decisione | Deroga | Interruttore |
|---|---|---|---|---|
| [`chmod-777`](/it/reference/gates/chmod-777/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`command-too-long`](/it/reference/gates/command-too-long/) | `guard-bash.mjs` | deny | nessuno | `enforcement: "off"` |
| [`connector`](/it/reference/gates/connector/) | `connector-gate.mjs` | ask con `gate` e con `warn`; deny con `scale: enterprise` senza approvatore | nessuno | `connectors.gate: false` |
| [`curl-pipe-shell`](/it/reference/gates/curl-pipe-shell/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`db-drop`](/it/reference/gates/db-drop/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`emberdoor-config`](/it/reference/gates/emberdoor-config/) | `guard-write.mjs` | ask con `gate` e con `warn` | nessuno | `enforcement: "off"` |
| [`emberdoor-config-write`](/it/reference/gates/emberdoor-config-write/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | nessuno | `enforcement: "off"` |
| [`git-clean-force`](/it/reference/gates/git-clean-force/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`git-push-force`](/it/reference/gates/git-push-force/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`git-reset-hard-remote`](/it/reference/gates/git-reset-hard-remote/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`history-rewrite`](/it/reference/gates/history-rewrite/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`protected-path`](/it/reference/gates/protected-path/) | `guard-write.mjs`, `guard-bash.mjs` | ask con `gate` e con `warn` | `overrides.json` | `protectedPaths: []` |
| [`read-before-write`](/it/reference/gates/read-before-write/) | `guard-write.mjs` | ask con `gate` e con `warn` | `overrides.json` | `readBeforeWrite: false` |
| [`rm-recursive-force`](/it/reference/gates/rm-recursive-force/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`second-state-folder`](/it/reference/gates/second-state-folder/) | `guard-write.mjs`, `guard-bash.mjs` | deny | nessuno | `enforcement: "off"` |
| [`secrets`](/it/reference/gates/secrets/) | `guard-write.mjs`, `guard-bash.mjs` | deny con `gate` e con `warn` | nessuno | `secretScan: false` |
| [`skill-shell-command`](/it/reference/gates/skill-shell-command/) | `guard-bash.mjs` | deny con `gate` e con `warn` | `overrides.json` | `enforcement: "off"` |
| [`strike-check`](/it/reference/gates/strike-check/) | `strike-check.mjs` | secondo `lateralStrike`: `block` blocca, `warn` aggiunge contesto | nessuno | `lateralStrike: "off"` (default) |
| [`subagent-firewall`](/it/reference/gates/subagent-firewall/) | `subagent-firewall.mjs` | block con `gate` e con `warn` | nessuno | `enforcement: "off"` |
| [`unreadable-input`](/it/reference/gates/unreadable-input/) | `guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs` | deny con `gate` e con `warn` | nessuno | `enforcement: "off"` |
| [`verify-before-claiming`](/it/reference/gates/verify-before-claiming/) | `stop-verify.mjs` | block con `gate` e con `warn` | nessuno | `verifyOnStop: false` |

<!-- gen:gates:end -->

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

Quattro registrazioni `PreToolUse` e le due `PreSkillShellCommand` in `hooks.json` del kernel, e il gate sulle affermazioni di `emberdoor-growth`, portano `"onFailure": "block"`: matcher `Bash`, `PowerShell`, `Write|Edit|NotebookEdit` e `mcp__.*` su `PreToolUse`, e `Bash` e `PowerShell` su `PreSkillShellCommand`. Se uno di questi hook va in crash o in timeout, Claude Code blocca la chiamata. Gli altri hook (`Stop`, `SubagentStop`, `PostToolUse`, `UserPromptSubmit`, `SessionStart`) non hanno `onFailure`, quindi un crash lì lascia passare l'azione.

## Scritture di file tramite la shell: che cosa è giudicato e che cosa no

Le modalità auto e bypassPermissions di Claude Code instradano molte modifiche tramite Bash
([anthropics/claude-code#89251](https://github.com/anthropics/claude-code/issues/89251), aperta),
dove un hook sugli strumenti Write ed Edit non scatta mai. Dalla milestone M82 della
[roadmap](https://github.com/fedcal/emberdoor/blob/main/ROADMAP.md), i controlli sui segreti e sui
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

I [Gate](/it/concepts/gates/) elencano tutte le 36 forme residue del corpus. La regola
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
  esegue, è giudicato per intero. [rm-recursive-force](/it/reference/gates/rm-recursive-force/)
  indica le condizioni esatte. Vedi i [Gate](/it/concepts/gates/).
- **La regola sulle impostazioni di Emberdoor è una protezione, non un muro.** Un comando di shell che nomina
  `.emberdoor/config.json`, `overrides.json` o `approvals.json` passa solo quando il gate può provare che si
  limita a leggerli, quindi rifiuta anche alcuni comandi innocui. Non vede uno script che li scrive senza
  nominarli nella riga di comando, né un comando git che riscrive l'intero progetto. **Non vede nemmeno un
  nome di file che il comando compone da più pezzi**, tranne quando i pezzi sono valori semplici dati
  nello stesso comando. Attraverso un link simbolico con un altro nome rifiuta i modi consueti di scrivere e non vede
  quelli più rari; un hard link vale come il file stesso. Vedi [emberdoor-config-write](/it/reference/gates/emberdoor-config-write/).
- **Comandi iniettati dalle skill.** I comandi che una skill inietta al caricamento girano senza gate su Claude Code precedente alla 2.1.332. Dalla 2.1.332, `hooks.json` registra `PreSkillShellCommand` con un matcher `Bash` e uno `PowerShell`, e `PreToolUse` con `Bash|Monitor` e `PowerShell`, tutti con `guard-bash.mjs`. Un comando eseguito dallo strumento PowerShell è giudicato dalle stesse nove regole Bash. Vedi [Hook](/it/reference/hooks/).
- **Code Mode.** Con il Code Mode sperimentale di Claude Code, Claude scrive del JavaScript che chiama gli strumenti. La sua documentazione dice che gli hook girano per ognuna di quelle chiamate, quindi i gate le leggono; Emberdoor non lo ha provato, e nessun gate legge il JavaScript stesso. Vedi [Hook](/it/reference/hooks/).
- **Un Claude Code più vecchio viene segnalato, non corretto.** Emberdoor non può far eseguire una protezione a una versione vecchia. Te lo dice: `emberdoor doctor` stampa `protection INACTIVE on Claude Code <versione>` ed esce con 1, e l'hook session-start nomina la lacuna una volta per sessione. Per impostazione predefinita si limita a dirlo (`runtime.unsupported: "warn"`); nega le chiamate solo con `"block"`. La versione è letta da `AI_AGENT`, una variabile che Claude Code imposta ma non documenta, misurata in un hook solo sulla 2.1.339, e altrimenti da `claude --version`, che è il `claude` nel PATH e può non essere la sessione in esecuzione. Quando nessuna delle due risponde il risultato è could-not-measure, non una lacuna con un nome. Tra la 2.1.332 e la 2.1.336 `emberdoor doctor` esce con 2, perché il comportamento di `ask` in headless è stato misurato solo sulla 2.1.337. Vedi [Compatibilità](/it/reference/compatibility/#il-preflight).
- **Un comando in background può passare per finito.** Claude Code sposta un comando in background quando
  raggiunge il timeout, quando lo chiedi tu o per consegnare un messaggio, e il risultato non riporta errori.
  Il gate sulle dichiarazioni di completamento accetta quell'esecuzione di test come se fosse riuscita: il
  caso è stato riprodotto il 2026-12-17 con un payload scritto a mano. Se conta che i test passino davvero, guarda il loro
  output.
- **Il gate sulle dichiarazioni di completamento è stretto.** Scatta solo su un elenco fisso di
  frasi, quindi un semplice «Done.» passa. Accetta qualsiasi comando di test, build o lint che nel
  turno non abbia restituito un errore, quindi un lint riuscito lo soddisfa. Legge al massimo le
  ultime 400 righe del trascritto e si astiene quando il trascritto non è leggibile. Non può sapere
  se i test eseguiti coprono la modifica. Vedi i [Gate](/it/concepts/gates/).
- **Il gate sui segreti copre dieci formati: `aws-access-key`, `aws-secret-key`, `github-token`, `anthropic-key`, `openai-key`, `stripe-key`, `slack-token`, `private-key`, `jwt` e `connection-string`.** I file che finiscono in `.example`, `.sample` o
  `.template` sono saltati, tre valori di documentazione AWS sono ammessi e `secretScan: false`
  spegne tutti i rilevatori. Un segreto in un altro formato passa.
- **I gate si possono disattivare, per scelta.** `enforcement: off` e `.emberdoor/overrides.json`
  esistono apposta. Un utente che spegne i propri gate è un comportamento documentato.
- **Se `node` non parte, ogni chiamata sottoposta a gate viene bloccata.** I gate eseguono `node`
  dal tuo `PATH`. Gli [Hook](/it/reference/hooks/) descrivono il ripristino.
- **È Claude Code a scegliere quale `node` avvia gli hook e il server MCP.** Emberdoor scrive `node`, e
  il sistema lo trova dal `PATH`; Windows può guardare prima nella cartella corrente. Emberdoor non può
  cambiarlo. `emberdoor doctor` nomina un `node` che appartiene al progetto, senza avviarlo.
- **git obbedisce alla configurazione dentro il progetto.** Un progetto ricevuto come archivio può
  portare un `.git/config` che nomina dei programmi, e git li avvia con comandi comuni come `git status`.
  Le chiamate a git di Emberdoor non ne avviano nessuno: per questo l'avvio della sessione non conta i
  file modificati. Un comando git lanciato da te o dal modello non è protetto: **i gate non
  vedono un programma nominato nelle impostazioni di git**, né che quel comando lo avvia.
- **I collegamenti sono controllati appena prima di scrivere.** Emberdoor non scrive attraverso un
  collegamento che un progetto [porta con sé](/it/reference/cli/#collegamenti-in-un-progetto).
  Un programma già in esecuzione con il tuo utente potrebbe ancora scambiare una cartella con un
  collegamento nell'istante tra il controllo e la scrittura.
- **Un programma è del progetto in base alla cartella in cui si trova.** Emberdoor non avvia un `git` o un
  `claude` preso dalla cartella corrente, o da una cartella superiore che contiene `.git` o `.emberdoor`. In
  un progetto senza nessuna delle due, aperto da una sottocartella, una cartella accanto non viene
  riconosciuta. La tua cartella home qui non conta mai come progetto, nemmeno sotto git, perché ciò che vi
  è installato è tuo. Se la tua cartella home è proprio il progetto, Emberdoor può quindi avviare un `git`
  o un `claude` che si trova lì.
- **Processi figli.** Un processo avviato da un comando può scrivere file che nessun hook vede. Per il gate `node build.js` è un solo comando, anche se lo script chiama `fs.rmSync` su un albero di directory.

Gli hook sono una cintura di sicurezza, non una sandbox. Se ti serve isolamento, esegui Claude Code
in un container o in una macchina virtuale.

## Che cosa `emberdoor scan` non vede

[`emberdoor scan`](/it/how-to/scan-agent-surface/) legge la configurazione di un agente senza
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
  il SARIF non è convalidato con uno schema versionato; l'analisi di Emberdoor stesso in CI non è bloccante;
  nulla è mai girato su Windows; `emberdoor doctor --security` non esiste. Non c'è un tasso generale di
  rilevamento o di falsi positivi: l'unica misura sono i campioni di un revisore, e di quelli scritti per le
  regole più recenti ne sono stati colti 16 su 70.

L'elenco completo è nella [pagina sull'analisi](/it/how-to/scan-agent-surface/#che-cosa-non-vede).

## Che cosa Emberdoor non è

- **Non è una sandbox.** Vedi le classi di aggiramento qui sopra.
- **Non è una misura di lavoro migliore.** La valutazione dei risultati è progettata e non è stata
  eseguita. Questo sito non afferma che Emberdoor dia risultati migliori, più rapidi o più sicuri.
- **Non è multi-harness.** Funziona solo con Claude Code. Per Cursor, Codex o Gemini CLI usa uno
  strumento fatto per loro.
- **Non è una libreria di prompt.** Per un catalogo ampio da cui copiare, ECC è più grande.
- **Non sostituisce** i plugin di Anthropic o il tuo `CLAUDE.md`. Si compone con loro.
- **Non è un certificatore.** Nessun pacchetto, controllo o agente dice «conforme». Riportano
  evidenze oppure `undetermined`.
- **Non è ospitato e non ha telemetria.** Nulla lascia la tua macchina.
- **Non ha un team alle spalle.** Lo mantiene una sola persona, quindi il bus factor è uno.
- **Non è affiliato ad Anthropic.**
