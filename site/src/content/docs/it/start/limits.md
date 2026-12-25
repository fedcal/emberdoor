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

Verificati sul codice il 2026-12-24, e i limiti 4, 5, 10 e 12 di nuovo il 2026-12-25. Ogni riga rimanda al test, al file o alla issue che mostra il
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
| 10 | **Nessuna telemetria, quindi nessuno vede un guasto che non segnali.** Emberdoor scrive le sue registrazioni nel tuo progetto, sotto `.emberdoor/metrics/` e `.emberdoor/audit/`, e non le manda da nessuna parte. I plugin si collegano solo dove glielo chiedi: la sonda di latenza, verso l'indirizzo che le dai; `emberdoor delivery check --online`, verso GitHub; il lettore di Jira, verso il sito Jira che indichi; e il controllo di una pagina, che apre nel tuo browser l'indirizzo che gli dai. Claude Code e i comandi che esegui usano la rete per conto loro. | [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/published-limits.test.mjs) |
| 11 | **Nessun gate giudica se un test è buono o se una revisione è approfondita.** | [#140](https://github.com/fedcal/emberdoor/issues/140) |
| 12 | **Alcuni domini e stack non sono coperti.** Sono [elencati sotto](#che-cosa-non-è-coperto). La maggior parte degli stack non ha un proprio pacchetto: [questa tabella](#stack-senza-pacchetto) mostra quali lo hanno. | [registro](https://github.com/fedcal/emberdoor/blob/main/docs/requirements/parity-register.md), [#151](https://github.com/fedcal/emberdoor/issues/151) |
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
| [`person-decision`](/it/reference/gates/person-decision/) | `guard-bash.mjs` | ask con `gate` e con `warn` | nessuno | `enforcement: "off"` |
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

## Che cosa rifiuta il gate di completamento

Per impostazione predefinita `verify-before-claiming` rifiuta esattamente gli stop che il gate della 0.3.5 rifiutava, decisi dallo stesso codice: una frase di un breve elenco in inglese, come "all tests pass" o "ready to merge", nella sessione principale, senza alcun controllo a sostegno. Le rifiuta anche in un repository annidato senza impostazioni proprie, dentro un progetto che ha Emberdoor, dove la 0.3.5 taceva. Cerca la frase e non il suo significato, quindi rifiuta anche "it is not ready to merge" e "fixed the bug, I did not run the tests", una volta; lo stop successivo passa. Conosce pochi strumenti: anche un vero successo di `tox`, `rspec` o `python -m unittest` accanto a una delle sue frasi viene rifiutato una volta.

Per ogni altro stop cerca una dichiarazione nel messaggio finale e scrive una ricevuta sotto `.emberdoor/`, che dice `verified` solo quando la sostiene un controllo eseguito che non mostra fallimenti che riconosce. Non viene mostrato nulla. Quindi una dichiarazione falsa in un'altra lingua, con altre parole o fatta da un subagente è registrata come `not-verified`, e il turno può chiudersi.

Il motivo è una misura. Il 2026-12-24 la regola è stata rieseguita su 628 stop registrati su una sola macchina, nelle sessioni che hanno costruito Emberdoor. La regola nuova, che rifiuta un messaggio che dice che test, build o controlli sono passati quando la registrazione lo contraddice o non contiene nulla, ne ha rifiutati 6. Sono stati letti tutti e 6: 1 era giusto e 5 no, per esempio una frase che descriveva un piano o un progetto. La soglia fissata prima era 8 giusti su 10. Sei casi di un solo progetto dicono poco sul tuo, ma non bastano per fermare il tuo lavoro. Con il valore predefinito gli stessi stop hanno dato 0 rifiuti. Con gli avvisi accesi ne hanno dati 167: 164 `not-verified` e 3 `partly`, che pure avvisa. Di un campione di 30 estratto dai 164, 8 erano giusti (27%, e con un campione così piccolo la quota vera sta all'incirca fra 14% e 44%). Sono troppo pochi per mostrarli, quindi gli avvisi sono spenti.

`verify.refuse` in `.emberdoor/config.json` chiede di più:

| Valore | Che cosa viene rifiutato | Rifiutati dei 628 |
|---|---|---|
| `"phrases"` (predefinito) | ciò che rifiutava il gate della 0.3.5 | 0 |
| `"claims"` | anche un messaggio che dice che test, build o controlli sono passati, quando la registrazione lo contraddice o non contiene nulla; subagenti compresi | 6 |

`verify.warnings: true` mostra ciò che dice la ricevuta, a te e, per un subagente, all'agente che lo ha avviato. È sperimentale, con la cifra qui sopra: circa 1 avviso su 4 era giusto.

## Stack senza pacchetto

Un pacchetto di stack contiene i controlli per una tecnologia. `emberdoor init` propone i pacchetti che corrispondono a un
repository, e [`emberdoor stacks check`](/it/how-to/check-a-stack/) ne esegue uno quando lo nomini.

<!-- gen:stacks:start -->

Generata dalle cartelle `packs/`, da `data/known-stacks.json` e da `data/stacks.json`. "Nessun pacchetto" significa che lo stack è riconosciuto e nominato, e che nessun controllo suo viene eseguito: possono comunque esistere agenti che lo conoscono. "Non riconosciuto" significa che nemmeno `init` lo nomina.

1 dei 19 stack conosciuti ha un pacchetto. Uno stack che non è in questa tabella non viene riconosciuto affatto.

| Stack | Pacchetto | Plugin | Previsto in |
|---|---|---|---|
| Node.js and TypeScript | `node-typescript` | `emberdoor-dev` | distribuito |
| .NET and C# | nessun pacchetto |  | M48 |
| Android | nessun pacchetto |  | M51 |
| Angular | nessun pacchetto |  | non previsto |
| C and C++ | nessun pacchetto |  | M104 |
| Dart and Flutter | nessun pacchetto |  | M53 |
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

In una ricevuta di `verify-before-claiming` (`hooks/stop-verify.mjs`), `verified` significa soltanto che un comando che controlla questo tipo di dichiarazione è stato eseguito ed è riuscito in questa sessione: nel checkout modificato, dopo l'ultima modifica che il gate ha visto, con codice di uscita 0 o con il riepilogo completo di un runner noto. Dove quel comando era una parte dei controlli, può esserlo stato, o ha eseguito meno test di un conteggio che riconosce nel messaggio, la parola è `partly`. Nel dubbio è `not-verified`. La [pagina del gate](/it/reference/gates/verify-before-claiming/) riporta la regola. Non dimostra:

- **Che i test siano quelli pertinenti.** Per "fatto" conta qualunque comando di test del progetto, anche l'esecuzione di un solo file, e la ricevuta dice allora che ne è stata eseguita solo una parte. Non sa se i test coprono la modifica.
- **Che ogni requisito sia coperto.** Non legge ticket né diff; i criteri di accettazione contano solo quando alla ricevuta è collegato un `requirement.v1`.
- **Scritture che non vede.** Un processo figlio che scrive un file che la riga di comando non nomina; una modifica fatta da un altro agente tramite lo strumento Agent, che il trascritto della sessione non mostra; uno strumento MCP il cui input non nomina un percorso.
- **Che cosa conta come controllo, quando il progetto non lo dichiara.** Senza `verify.profiles` lo decidono gli script del manifest e i workflow di CI del progetto, e un agente che può modificarli può cambiarlo. `.emberdoor/config.json` è l'unica fonte protetta in scrittura.
- **Che cosa uno script chiama test.** Per uno script come `npm test` o `make test` il codice di uscita 0 non basta: l'output deve mostrare un test riuscito. Uno script che stampa una riga del genere senza eseguire alcun test viene creduto.
- **I linguaggi che i suoi dati non elencano.** Un file modificato conta come provato solo quando lo stack di un test riuscito ne elenca il linguaggio. Nessuno stack elenca css, html, sql o Lua, quindi una modifica lì finisce come `not-verified`. `make test`, `bazel test` e un comando dichiarato in `verify.profiles` sono considerati validi per ogni file, e il gate non può controllare che lo siano.
- **Turni spezzati da un messaggio.** Un semplice messaggio dell'utente registrato a metà turno viene letto come l'inizio di un nuovo turno, quindi le modifiche fatte prima non vengono giudicate. Una notifica di un task non spezza il turno.
- **Un risultato che non può leggere.** Quando un controllo è certamente partito e non mostra fallimenti, ma la riga ne nasconde il risultato o lo manda in un file, la ricevuta dice `not-verified`. Un log stampato da un comando successivo non viene letto come risultato. Lo stesso accade quando un'esecuzione è fallita e il messaggio non dichiara nulla a parole. Con `verify.warnings` acceso, dove il runtime mostri l'avviso per un subagente non è documentato; l'agente padre viene informato.
- **Programmi per cui non ha dati.** Una rimozione, un'installazione, uno script o un subagente dopo un'esecuzione riuscita la mettono in dubbio. Un programma con un nome proprio, come `protoc`, `terraform fmt` o `docker run`, no, e il successo resta valido.
- **Meson e Ninja con `-C`.** Per `meson test -C build` o `ninja -C build test` la ricevuta dice `partly`, cioè una parte dei controlli, anche quando era l'intera suite.
- **Chi ha scritto la ricevuta.** È un semplice file sotto `.emberdoor/`; nulla al suo interno prova che l'abbia scritta l'hook.
- **Modifiche di cui la riga non nomina la directory.** `$D/a.js`, con D calcolato, da solo non dichiara nulla. Rende soltanto superati i successi precedenti.
- **Output grandi.** Giudica l'anteprima che il trascritto conserva, non un output che Claude Code ha salvato in un file.
- **Stack senza dati, o senza un comando di test noto.** sbt non ha una voce in `data/stacks.json`: dichiara i suoi comandi in `verify.profiles`, altrimenti contano i suoi passi di CI. Uno stack può anche essere riconosciuto senza un comando che ne dimostri i test, come un `go.work` senza un modulo accanto o un'app nota solo per il suo `Podfile`: la ricevuta lo dice, e nulla viene chiamato verificato.
- **Opzioni senza regola.** Le opzioni che saltano i test, li filtrano fino a nessuno o ignorano i fallimenti sono lette con un pattern generale e una tabella. Un'opzione di un runner fuori da entrambi non viene riconosciuta, e l'unica rete è il controllo dell'output.
- **Una sessione dal vivo su Windows o con PowerShell.** Le regole sui percorsi (lettere di unità, maiuscole, entrambi i separatori) e quelle sulle scritture PowerShell sono provate con payload registrati, non in una sessione dal vivo.

Per la ricevuta legge gli ultimi 64 KiB del trascritto, e fino a 4 MiB dove quelli non bastano. Una dichiarazione la cui esecuzione sta più indietro viene registrata come non misurabile. Un messaggio con una delle frasi dell'elenco gli fa leggere tutto il trascritto. Un trascritto illeggibile non dà alcun parere e registra una metrica `gate_could_not_measure`. Rifiuta uno stop una volta per turno; con `"claims"` al massimo due, poi lo rilascia con una ricevuta `completed` e un avviso. `verify.gate: "phrase"` lascia solo il gate della 0.3.5, senza ricevuta.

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
  `find -exec`, `xargs` o `eval`. Per i file della cartella di stato che chiedono sempre conferma,
  `find` e `xargs` sono letti: vedi il [gate protected-path](/it/reference/gates/protected-path/).
- **Una destinazione o un contenuto tenuti in una variabile o prodotti da un comando**, come
  `> "$OUT"` o `echo "$CONTENT" > file`.
- **Una parola sconosciuta senza virgolette**, come `rm docs/$X.md`. La shell può dividerla in più parole, e
  ognuna può essere un altro percorso. Il gate la legge come una parola sola.
- **Una cartella che si conosce solo quando il comando gira**, dopo un cambio di directory. Quello che la segue
  è giudicato dalla radice del progetto.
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

## Che cosa `emberdoor inventory` non fa

[`emberdoor inventory`](/it/how-to/inventory-a-repository/) registra i file di un repository. Non li
comprende.

- I documenti esistenti sono elencati e non convertiti.
- Conserva nomi di variabili, non valori. In un file insolito un pezzo di valore può ancora essere preso per un
  nome.
- Il suo elenco di lettura lascia fuori i file d'ambiente, i file il cui nome è in un elenco fisso di file di
  credenziali e quelli in cui lo scanner di segreti trova qualcosa. Ogni altro nome non viene riconosciuto. Una password in un file sorgente tracciato, in una forma che lo
  scanner non conosce, non viene riconosciuta, e ogni agente che apre quel file la legge. Lo stesso vale per un file
  `.env` che un agente apre da sé.
- Può non vedere una modifica dentro un file senza identificativo di git: uno che non è nel commit così com'è, o che
  non può stare nell'elenco di lettura, come `.env`. `status --all` indica questi file. Senza git non può dire se è
  aggiornato.
- Non guarda dentro immagini, audio, video, caratteri tipografici e archivi.
- Dice "not complete" (non completo) ed esce con 2 quando qualcosa non è stato letto per intero, come un testo
  oltre 4.000.000 di byte.
- Le letture di una variabile sono testo confrontato: i due elenchi delle differenze indicano dove
  guardare, non sono una prova.
- Le interfacce pubbliche non sono misurate, e i comandi sono letti solo da `package.json`.
- Non è mai stato eseguito su Windows.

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
