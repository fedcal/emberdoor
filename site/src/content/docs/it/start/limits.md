---
title: Limiti
description: "Cosa fanno rispettare i gate di Emberdoor, cosa non vedono e cosa Emberdoor non è. Un controllo sul testo non può riconoscere ogni forma."
sidebar:
  order: 5
last_reviewed: "2026-12-31"
---

Emberdoor applica un insieme fisso di regole tramite gli hook di Claude Code. Questa pagina dice dove
quelle regole si fermano. L'elenco delle classi di aggiramento è stato rivisto l'ultima volta il
2026-12-05; le correzioni di sicurezza dei commit `fdbe3cf`, `c1ea8c2` e `e42bd85` di quel giorno
mostrano che la superficie si sta ancora chiudendo. L'elenco non è stato rivisto di nuovo per la release 0.3.5.

## I limiti in breve

Ventiquattro limiti, ciascuno con il posto dove verificarlo. Sono stati controllati sul codice il 2026-12-24, e i limiti 4, 5, 10, 12, 13 e 20 di nuovo il 2026-12-25. Le sezioni che seguono danno i dettagli.

1. **Gli hook non sono una sandbox.** Le regole leggono il testo di un comando. Un comando che una regola dovrebbe fermare può superarla, e un testo innocuo può farla scattare. Per l'isolamento usa un container o una macchina virtuale. [Test con comandi innocui](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/false-block-corpus.test.mjs), [il gate Bash](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/hooks/guard-bash.mjs)
2. **Non tutte le scritture da shell sono giudicate.** I controlli su segreti e percorsi protetti ne giudicano una quando il comando stesso nomina la destinazione e il contenuto. Ciò che scrive un processo figlio non si vede. [Test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/shell-writes-gate.test.mjs), [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/shell-writes.test.mjs)
3. **Claude Code può cambiare sotto Emberdoor.** È Claude Code a decidere quali hook scattano e con quale strumento il modello modifica un file. [La segnalazione aperta sulle modifiche fatte da shell](https://github.com/anthropics/claude-code/issues/89251)
4. **Il gate di completamento non giudica i tuoi test.** Controlla che un comando di verifica sia stato eseguito e sia passato, non che abbia provato la tua modifica. Per impostazione predefinita rifiuta solo un breve elenco di frasi in inglese. [Test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/stop-verify-receipt.test.mjs), [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/hooks.test.mjs), [#141](https://github.com/fedcal/emberdoor/issues/141)
5. **Un gate che non gira non protegge nulla.** I gate che precedono una chiamata negano ciò che non riescono a leggere. Un gate spento, non inizializzato o non eseguito da Claude Code non decide nulla, e se un hook `Stop` va in crash il turno finisce lo stesso. [Test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/gate-fail-closed.test.mjs), [#231](https://github.com/fedcal/emberdoor/issues/231)
6. **Le regole su stile, lunghezza o giudizio non sono fatte rispettare.** Un hook non può deciderle da una chiamata a uno strumento. [Gli hook che girano](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/hooks/hooks.json), [insieme di regole](https://github.com/fedcal/emberdoor/blob/main/evals/rule-enforcement/README.md), [#110](https://github.com/fedcal/emberdoor/issues/110)
7. **Nessuna affermazione sui risultati.** Nessuno ha misurato se le sessioni con Emberdoor danno risultati migliori. La valutazione è progettata e non è stata eseguita. [La valutazione](https://github.com/fedcal/emberdoor/blob/main/evals/outcome/README.md), [#111](https://github.com/fedcal/emberdoor/issues/111)
8. **Solo Claude Code.** Emberdoor è un marketplace di plugin per Claude Code; gli altri agenti di programmazione non sono supportati. [Il file del marketplace](https://github.com/fedcal/emberdoor/blob/main/.claude-plugin/marketplace.json), [roadmap, sezione 9](https://github.com/fedcal/emberdoor/blob/main/ROADMAP.md)
9. **Un solo maintainer**, e nessun piano di successione. [Chi rivede le modifiche](https://github.com/fedcal/emberdoor/blob/main/.github/CODEOWNERS), [governance](https://github.com/fedcal/emberdoor/blob/main/GOVERNANCE.md)
10. **Nessuna telemetria, quindi nessuno vede un guasto che non segnali.** Emberdoor scrive le sue registrazioni nel tuo progetto, sotto `.emberdoor/metrics/` e `.emberdoor/audit/`, e non le manda da nessuna parte. I plugin si collegano solo dove glielo chiedi: la sonda di latenza, verso l'indirizzo che le dai; `emberdoor delivery check --online` ed `emberdoor delivery read`, verso GitHub; `emberdoor delivery reconcile`, verso GitHub e il remote del tuo repository, dove scrive anche il registro e un controllo; `status`, `why` e `verify-ledger` con `--fetch`, verso quel remote; i programmi per Jira, verso il sito Jira che indichi: `jira-read.mjs` legge, `jira-task.mjs` scrive anche; `live-verify.mjs`, quando lo accendi, verso gli host che dichiari; e il controllo di una pagina, che apre nel tuo browser l'indirizzo che gli dai. L'ufficio degli agenti, quando lo avvii, ascolta solo su 127.0.0.1 e non apre collegamenti verso l'esterno. Claude Code e i comandi che esegui usano la rete per conto loro. [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/published-limits.test.mjs), [Quello script](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-pmo/scripts/jira-read.mjs)
11. **Nessun gate dimostra le discipline.** Se un test è buono o una revisione abbastanza approfondita è un giudizio. L'instradamento di una richiesta verso una disciplina è previsto e non realizzato. [La milestone M93 nella roadmap](https://github.com/fedcal/emberdoor/blob/main/ROADMAP.md), [#140](https://github.com/fedcal/emberdoor/issues/140)
12. **Alcuni domini e stack non sono coperti.** Ciò che è stato rifiutato è [elencato sotto](#richiesti-e-rifiutati). La maggior parte degli stack non ha un proprio pacchetto: [questa tabella](#stack-senza-pacchetto) mostra quali lo hanno. Emberdoor non dà consulenza legale, non ha titoli per esercitare una professione e non offre strumenti di produttività personale. [Che cosa è stato chiesto, con la decisione](https://github.com/fedcal/emberdoor/blob/main/docs/requirements/parity-register.md), [#151](https://github.com/fedcal/emberdoor/issues/151)
13. **I controlli di sicurezza sono parziali.** Non c'è un firewall in uscita: la regola di rete cerca pattern nel testo di un comando, e in modalità headless (`claude -p`) una domanda non può essere mostrata, quindi diventa un rifiuto. `emberdoor scan` legge la configurazione e non esegue né hook né server. Su Windows la sua regola sui permessi dei file riferisce di non aver potuto misurare. [Test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/scan.test.mjs), [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/connector-gate.test.mjs), [#144](https://github.com/fedcal/emberdoor/issues/144)
14. **Un artefatto valido può essere sbagliato.** Un contratto controlla la forma di un passaggio di consegne, non che ciò che dice sia vero. [Test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/contracts.test.mjs)
15. **L'attivazione non è misurata.** Nessuno ha misurato se una richiesta fatta con parole tue carica una certa skill o un certo agente. [La milestone M103 nella roadmap](https://github.com/fedcal/emberdoor/blob/main/ROADMAP.md), [#150](https://github.com/fedcal/emberdoor/issues/150)
16. **Nulla mostra ancora che un gate sia servito.** In nove giorni di uso su questo repository, una persona ha etichettato 23 eventi dei gate (2026-12-08): su 11 blocchi, 5 sono scattati su testo mai eseguito. [La misura](https://github.com/fedcal/emberdoor/blob/main/docs/research/benchmarks/2026-12-08-measurement-quality.md), [#147](https://github.com/fedcal/emberdoor/issues/147)
17. **Il manifest di integrità rileva le differenze, non le manomissioni.** Non protegge da chi può scrivere nella cartella del plugin. [Che cosa copre](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/lib/integrity.mjs), [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/integrity.test.mjs), [#146](https://github.com/fedcal/emberdoor/issues/146)
18. **Su un Claude Code più vecchio alcuni controlli non girano.** `emberdoor doctor` e l'avvio della sessione lo segnalano; per impostazione predefinita nessuna chiamata viene negata per questo. [Test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/preflight.test.mjs), [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/preflight-cli.test.mjs), [#142](https://github.com/fedcal/emberdoor/issues/142)
19. **Il lavoro di un subagente che si ferma presto può andare perso.** Il 2026-12-08, 6 subagenti su 8 hanno raggiunto il limite di turni, diversi prima di aver salvato qualcosa. Salvarlo è previsto e non realizzato. [La milestone M101 nella roadmap](https://github.com/fedcal/emberdoor/blob/main/ROADMAP.md), [osservazione](https://github.com/fedcal/emberdoor/blob/main/docs/research/benchmarks/2026-12-08-measurement-quality.md), [#148](https://github.com/fedcal/emberdoor/issues/148)
20. **La memoria rallenta, e il richiamo si restringe, al crescere dei fatti.** Il 2026-12-08, su una sola macchina, una scrittura richiedeva 0,49 ms con 19 fatti e 56,6 ms con 2.000 (mediana). Da 25 fatti in su, una domanda la cui unica parola utile compare in più di cinque fatti può non trovare nulla da sola; `memory_search` li trova ancora. [La misura](https://github.com/fedcal/emberdoor/blob/main/docs/research/benchmarks/2026-12-08-performance.md), [#149](https://github.com/fedcal/emberdoor/issues/149)
21. **Indipendente, e un progetto personale.** Non è affiliato ad Anthropic. Emberdoor è gratuito, con licenza Apache-2.0. Non esiste una versione a pagamento e non è prevista. [FAQ](https://github.com/fedcal/emberdoor/blob/main/site/src/content/docs/en/project/faq.md), [avviso](https://github.com/fedcal/emberdoor/blob/main/NOTICE)
22. **Ciò che un repository include in `.emberdoor/` vale dalla prima apertura.** Le sue impostazioni decidono quali gate sono accesi e, con `service.liveVerify`, se `live-verify` manda richieste agli host che nominano, e il testo del suo indice di memoria arriva al modello senza filtri. Leggi quella directory prima di lavorare in un repository di cui non ti fidi. Le regole tue con messaggi tuoi non esistono ancora; varrà lo stesso per loro. [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/published-limits.test.mjs), [#145](https://github.com/fedcal/emberdoor/issues/145)
23. **Una segnalazione di sicurezza riceve una prima risposta entro 7 giorni. Non è promesso altro**, nemmeno una data per la correzione. [politica di sicurezza](https://github.com/fedcal/emberdoor/blob/main/SECURITY.md)
24. **Le norme sanitarie degli Stati Uniti non sono coperte.** Il pacchetto Nord America ne nomina alcune, con citazioni che nessuno ha verificato. [#209](https://github.com/fedcal/emberdoor/issues/209)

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
| [`git-commit-default-branch`](/it/reference/gates/git-commit-default-branch/) | `guard-bash.mjs` | secondo `defaultBranchCommit`: ask (predefinito) o deny (comando iniettato da una skill: deny) | `overrides.json` | `defaultBranchCommit: "off"` |
| [`git-discard-work`](/it/reference/gates/git-discard-work/) | `guard-bash.mjs` | ask con `gate` e con `warn` (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`git-push-force`](/it/reference/gates/git-push-force/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`git-reset-hard-remote`](/it/reference/gates/git-reset-hard-remote/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`guard-test-authorization`](/it/reference/gates/guard-test-authorization/) | `guard-test-authorization.mjs` | deny, qualunque sia `enforcement` | nessuno | `testAuthorizationGate: {"disabled": true, "reason": "…"}` |
| [`history-rewrite`](/it/reference/gates/history-rewrite/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`hooks-off`](/it/reference/gates/hooks-off/) | `guard-write.mjs`, `guard-bash.mjs` | ask con `gate` e con `warn` (comando iniettato da una skill: deny) | nessuno | `enforcement: "off"` |
| [`person-decision`](/it/reference/gates/person-decision/) | `guard-bash.mjs` | ask con `gate` e con `warn` | nessuno | `enforcement: "off"` |
| [`production-change`](/it/reference/gates/production-change/) | `guard-test-authorization.mjs` | ask, qualunque sia `enforcement` (comando iniettato da una skill: deny) | nessuno | `service.changeGate.enabled: false` (default) |
| [`project-folder-removal`](/it/reference/gates/project-folder-removal/) | `guard-bash.mjs` | ask con `gate` e con `warn` (comando iniettato da una skill: deny) | nessuno | `enforcement: "off"` |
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

11 dei 19 stack conosciuti hanno un pacchetto. Uno stack che non è in questa tabella non viene riconosciuto affatto.

| Stack | Pacchetto | Plugin | Previsto in |
|---|---|---|---|
| Node.js and TypeScript | `node-typescript` | `emberdoor-dev` | distribuito |
| Java and the JVM | `jvm` | `emberdoor-dev` | distribuito |
| Go | `go` | `emberdoor-dev` | distribuito |
| .NET and C# | `dotnet` | `emberdoor-dev` | distribuito |
| Python | `python` | `emberdoor-dev` | distribuito |
| React and Next.js | `react-next` | `emberdoor-dev` | distribuito |
| Angular | `angular` | `emberdoor-dev` | distribuito |
| Rust | `rust` | `emberdoor-dev` | distribuito |
| Swift and iOS | `swift` | `emberdoor-dev` | distribuito |
| C and C++ | `cpp` | `emberdoor-dev` | distribuito |
| Dart and Flutter | `flutter` | `emberdoor-dev` | distribuito |
| Android | nessun pacchetto |  | M51 |
| Deno | nessun pacchetto |  | non previsto |
| Django | nessun pacchetto |  | M104 |
| Elixir | nessun pacchetto |  | non previsto |
| PHP | nessun pacchetto |  | M104 |
| React Native | nessun pacchetto |  | M53 |
| Ruby and Rails | nessun pacchetto |  | M104 |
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
- **Le pagine dell'app desktop per attività e agenti su Windows.** Non fanno parte dell'anteprima. Su Windows il loro uso di git sui rami di un'attività è controllato solo dalle prove delle risposte, e un'esecuzione il cui programma chiude l'uscita e resta aperto non è provata.

Per la ricevuta legge gli ultimi 64 KiB del trascritto, e fino a 4 MiB dove quelli non bastano. Una dichiarazione la cui esecuzione sta più indietro viene registrata come non misurabile. Un messaggio con una delle frasi dell'elenco gli fa leggere le ultime 400 righe del turno, e mai più di 16 MiB: un controllo più indietro non viene contato, e lo stop è rifiutato. Un trascritto illeggibile non dà alcun parere e registra una metrica `gate_could_not_measure`. Rifiuta uno stop una volta per turno; con `"claims"` al massimo due, poi lo rilascia con una ricevuta `completed` e un avviso. `verify.gate: "phrase"` lascia solo il gate della 0.3.5, senza ricevuta.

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
22 su 22 forme giudicabili con segreto sono negate (0 e 0 prima della modifica). La CI esegue la suite di test su Linux, macOS e Windows.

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
  shell analizzata. Le regole leggono le scritture più comuni e non tutte quelle che la
  shell consente, e uno script scritto ed eseguito dalla stessa chiamata non è giudicato per intero da ogni regola. Una parola che
  arriva solo da una variabile, da un alias o da un comando in esecuzione può eluderle, e
  una prosa che somiglia a un comando può attivarle: `python3 -c "print('chmod 777 x')"` viene
  negato da `chmod-777`. Il corpo di un heredoc che viene solo scritto in un file
  (`cat > notes.md <<'EOF'`) non è letto come comandi, purché ogni altro comando della stessa
  chiamata sia uno che non può eseguire testo o un file; un heredoc passato a una shell o a
  qualunque altro programma, mandato in pipe o scritto in uno script che la stessa chiamata
  esegue, è giudicato per intero. [rm-recursive-force](/it/reference/gates/rm-recursive-force/)
  indica le condizioni esatte. Un comando troppo grande da giudicare in tempo, per esempio con diverse centinaia
  di heredoc, è rifiutato: dividilo. Vedi i [Gate](/it/concepts/gates/).
- **La regola sulle impostazioni di Emberdoor è una protezione, non un muro.** Un comando di shell che nomina
  `.emberdoor/config.json`, `overrides.json` o `approvals.json` passa solo quando il gate può provare che si
  limita a leggerli, quindi rifiuta anche alcuni comandi innocui. Non vede uno script che li scrive senza
  nominarli nella riga di comando, né uno script scritto in una chiamata e avviato in una successiva, né un
  comando git che riscrive l'intero progetto. **Non vede nemmeno
  tutti i nomi che il comando compone da più pezzi o ricava da un testo più lungo**. Segue i valori semplici
  dati nello stesso comando e rifiuta le forme consuete del secondo tipo. Attraverso un link simbolico con un altro nome rifiuta i modi consueti di scrivere e non vede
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
- **Un comando lunghissimo è rifiutato senza essere letto.** Un comando di shell oltre i 100.000 caratteri è
  negato anche quando è innocuo. Scrivilo in un file di script ed esegui lo script: il gate vede allora solo il
  comando che lo avvia.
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
- Gli sfuggono i passaggi descritti a parole; le regole sulle frasi valgono solo per l'inglese. Un agente
  mandato a un indirizzo è riconosciuto da un comando, uno strumento o un ordine in inglese e in italiano; un indirizzo dietro un link può passare in silenzio. Le regole
  su persistenza, distruzione e impostazioni indebolite coprono poche forme.
- Un'accettazione è legata al file o al valore che indica, non a ciò che quel file importa.
- Ciò che non riesce a leggere lo indica per nome, con uscita 2; i file che identifica e non valuta sono
  contati, e danno uscita 0 quando nessuno li nomina e sono dati, documenti o fuori dalle cartelle
  dell'agente.
- La prima parte non è finita (M96): il criterio sui codici di uscita attende una revisione indipendente;
  lo schema del SARIF è scaricato dalla CI e non è nel repository; l'analisi di Emberdoor stesso in CI non è bloccante.
  Non c'è un tasso generale di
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

## Che cosa `emberdoor platform` non fa

Non scarica nulla e non esegue file del progetto: il changelog è un file che salvi tu, e la versione
installata viene chiesta solo a un breve elenco di programmi. Legge versioni scritte come numeri sotto
un titolo Markdown. `places` guarda solo le righe che nominano la piattaforma. La classe data a una voce è il giudizio di un modello o di una persona; il controllo
conferma che ogni voce ne abbia una, sia citata com'è scritta e sia sostenuta, non che la classe sia
giusta.

## Che cosa il convertitore di documenti non fa

La skill `docs-site` converte un documento in Markdown solo quando ogni suo costrutto è
nell'[elenco pubblicato](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-research/skills/docs-site/references/constructs.md).
Qualsiasi altra cosa lascia l'intero documento com'è. Con HTML succede alla maggior parte delle pagine
reali: basta un elemento `<title>` o un attributo su `<meta>`. L'anteprima maschera un valore solo
quando una chiave che contiene `password`, `passwd`, `pwd`, `passphrase`, `secret`, `token` o `api_key`
è seguita da `:`, `=`, `:=`, `==` o `=>`, oppure quando segue `Bearer`. Un valore senza virgolette è
mascherato fino al primo spazio. Un segreto scritto in altro modo, per esempio in una frase o in una
tabella, viene stampato.

## Che cosa la provenienza non dimostra

Una firma, un'attestazione o un registro concatenato possono mostrare da dove viene un file o una
registrazione, e che non è stato cambiato dopo. **Non** dimostrano che il codice pubblicato sia
corretto, sicuro o faccia quello che dicono le sue pagine. Per questo ci sono i test, le revisioni e
la tua lettura.

`emberdoor doctor --verify-release` confronta i file degli hook sul tuo computer con un elenco attestato dal
flusso di rilascio. Richiede `gh`, con l'accesso fatto, e la rete. Senza, o per un rilascio precedente
all'elenco, esce con 2 e non stabilisce nulla. Copre ciò che gli hook eseguono, i manifesti dei plugin e
`.mcp.json`, non il testo di agenti e skill. Il controllo sta nella cartella che controlla: chi può scrivere
in quella cartella può cambiare anche il controllo, quindi nel dubbio eseguilo da una copia nuova.

## Che cosa `emberdoor impact check` e i segnali non fanno

- [`emberdoor impact check`](/it/how-to/trace-a-change/) dice che un file è cambiato, non che è cambiato nel modo giusto.
- Confronta i commit. Una modifica non ancora in un commit non conta.
- Indica un reparto che il manifesto tralascia, ed esce comunque con 0.
- Trova un file che cita una politica solo dal testo `policy: <file>@<versione>`. Un prezzo copiato in una pagina non viene trovato.
- A un agente si chiedono i segnali, ma nulla lo obbliga a inviarne uno. Lo smistamento è stato provato su ondate inventate, non in un'esecuzione con un modello.

## Che cosa il grafo del progetto non vede

- Il [grafo del progetto](/it/plugins/graph/#limiti) (`emberdoor-graph`, in incubazione) legge gli import con delle espressioni: una relazione può essere sbagliata in entrambi i sensi, e non esistono relazioni di simboli o chiamate.
- Il suo elenco di ciò che una modifica tocca dice dove guardare, non prova che il resto funzioni ancora. Ogni suo limite nomina il test che lo mostra.
- `python -m <modulo>` in uno script di shell, e un import attraverso un collegamento con un altro nome, non sono
  seguiti. Il grafo esce comunque con 0, con un avviso e la ricerca di testo da eseguire.
- Non è stato misurato che effetto abbia il grafo sul consumo di token.

## Che cosa un reparto non fa mai

Ogni pagina di reparto dice che cosa non fa mai. Queste sono le righe raccolte finora, dei reparti che hanno
agenti di ruolo o controlli in funzione; un reparto può ancora ricevere altri agenti di ruolo.

- **Marketing** (`emberdoor-marketing`). Non pubblica, non invia e non spende, e non dice mai che un’affermazione, un’indicazione di sponsorizzazione o una base di consenso è lecita.
- **Vendite** (`emberdoor-sales`). Non decide un prezzo, non approva uno sconto, non contatta un cliente e non invia una risposta.
- **Assistenza clienti** (`emberdoor-support`). Non parla con un cliente, non promette un rimborso e non dà un valore a un saldo fedeltà.
- **Persone** (`emberdoor-people`). Non valuta, non mette in classifica e non confronta nessuno, e non
  dice mai chi assumere, pagare, promuovere, tenere o allontanare.
- **Revisione interna** (`emberdoor-assurance`). Non emette mai un giudizio di revisione, un certificato
  o una conclusione, e non sceglie mai un campione.
- **Legale e conformità** (`emberdoor-legal`). Non dice mai che una clausola, un contratto o un prodotto è
  valido, lecito o conforme, e non firma, non deposita e non dà mai disdette.
- **Piattaforme** (`emberdoor-platforms`). Non afferma mai quali siano le licenze, la roadmap o le
  condizioni di supporto di un fornitore senza una fonte datata che puoi aprire. Non accede a un tenant.
- **Contabilità** (`emberdoor-accounting`). Non emette mai un bilancio, una relazione professionale o una
  fattura, e non dice mai che i conti sono corretti o revisionati.
  Il maintainer riferisce che un commercialista italiano ha letto i suoi quattro elenchi fiscali il 31 dicembre 2026. Le
  correzioni fatte dopo quella lettura non sono state rilette. La lettura non è un parere legale o fiscale e non riguarda il tuo caso. Per il Regno Unito
  e gli Stati Uniti, tieni conto che chi li ha letti è abilitato in Italia.
- **Finanza e bandi** (`emberdoor-economics`). Non dice mai che un'azienda è solvente o insolvente, né quale
  creditore viene prima. Non decide mai un finanziamento e non dice mai che un progetto è ammissibile.
- **Fisco** (`emberdoor-tax`). Non dice mai che un'imposta è dovuta, che un costo si può dedurre, quanto pagare o
  che un'autorità accetterà qualcosa. Non invia nulla.
- **Strategia e organizzazione** (`emberdoor-business`). Non sceglie mai al posto della persona che decide, non firma
  mai per lei, e non dà mai consigli di investimento, legali o fiscali. Non trasferisce mai un repository, un nome o un accesso.
- **Acquisti** (`emberdoor-procurement`). Non sceglie mai un fornitore, non ordina, non paga, non firma e non gli
  scrive, e non dice mai che un fornitore è sicuro.
- **Sostenibilità** (`emberdoor-sustainability`). Non dice mai che un progetto, un prodotto o un'azienda è
  sostenibile, a impatto zero o in linea con uno standard di rendicontazione, e non riempie mai un vuoto con una stima.

Altri due reparti hanno un solo agente di ruolo ciascuno, e skill per il resto del lavoro:

- **Sicurezza** (`emberdoor-security`). Non afferma mai che un sistema è sicuro, sorvegliato o non
  compromesso. Non scansiona, non prova e non contatta mai una macchina, e non scrive né firma mai un permesso.
- **Gestione dei servizi** (`emberdoor-service`). Non dichiara mai un valore di disponibilità che non abbia
  calcolato dai tuoi dati, e non gestisce nulla mentre non ci sei.

Queste righe sono istruzioni date agli agenti, non un gate, quindi il risultato va comunque controllato da una persona.

## Richiesti e rifiutati

Sono stati proposti come requisiti e non sono previsti. Il [registro dei requisiti](https://github.com/fedcal/emberdoor/blob/main/docs/requirements/parity-register.md) li riporta uno per uno.

| Id | Che cosa | Perché | Si riesamina quando |
|---|---|---|---|
| `REQ-SP-005` | Lavorare accanto al plugin di terze parti le cui discipline Emberdoor ora ha in proprio | rifiutato in via definitiva | mai |
| `REQ-ECCA-013` | Coordinamento di epic tra agenti e persone | prove di valore insufficienti | lo chiede un utente o un progetto |
| `REQ-ECCA-014` | Revisori per domini regolamentati, di rete e di elaborazione del testo | prove di valore insufficienti | li chiede un utente |
| `REQ-ECCS-012` | Analisi d'impatto sul codice e registro delle regressioni | mancanza di capacità | dopo M15, se un utente la chiede |
| `REQ-ECCS-017` | Controlli su un sistema in esercizio dopo un rilascio | mancanza di capacità | dopo M94, quando un progetto rilascia con Emberdoor |
| `REQ-ECCS-020` | Ricerca generale con fonti citate e registro ripetibile delle ricerche | prove di valore insufficienti | un utente chiede il registro |
| `REQ-ECCP-013` | Una memoria comune a tutti i tuoi progetti | rinvio voluto | dopo la 1.0, con un modello delle minacce |
| `REQ-K410E-020` | Controlli sul ciclo di vita dei feature flag | oltre l'orizzonte di pianificazione | dopo M54 |
| `REQ-K410E-021` | Esperimenti di resilienza su sistemi in esercizio | rinvio voluto | dopo M34 |
| `REQ-K410E-023` | Un registro del debito tecnico ricavato dal codice | prove di valore insufficienti | lo chiede un progetto |
| `REQ-K410B-031` | Revisione sistematica della letteratura | prove di valore insufficienti | la chiede un utente |
| `REQ-MKT-015` | Usare un altro metodo come ingresso facoltativo | rifiutato in via definitiva per quel plugin | per altri metodi, solo come nuovo requisito dopo la validazione di mercato |

## Che cosa Emberdoor non è

- **Non è una sandbox.** Vedi le classi di aggiramento qui sopra.
- **Non è una misura di lavoro migliore.** La valutazione dei risultati è progettata e non è stata
  eseguita. Questo sito non afferma che Emberdoor dia risultati migliori, più rapidi o più sicuri.
- **Non è misurato se si attiva la skill giusta.** Nessuno ha misurato quante volte una richiesta a parole
  proprie attiva la skill o l'agente di Emberdoor che dovrebbe. Se resta in silenzio, chiamala con il nome
  completo. Il [programma di misura](https://github.com/fedcal/emberdoor/blob/main/evals/activation/README.md) è pronto e non è stato eseguito.
- **Non è multi-harness.** Funziona solo con Claude Code. Per Cursor, Codex o Gemini CLI usa uno
  strumento fatto per loro.
- **Non è una libreria di prompt.** Per un catalogo ampio da cui copiare, ECC è più grande.
- **Non sostituisce** i plugin di Anthropic o il tuo `CLAUDE.md`. Si compone con loro.
- **Non è un certificatore.** Nessun pacchetto, controllo o agente dice «conforme». Riportano
  evidenze oppure `undetermined`.
- **Non è ospitato e non ha telemetria.** Ciò che Emberdoor registra resta sul tuo computer. Alcuni comandi che lanci si collegano a un servizio indicato da te (limite 10).
- **Non ha un team alle spalle.** Lo mantiene una sola persona, quindi il bus factor è uno.
- **Non è affiliato ad Anthropic.**
