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
10. **Nessuna telemetria, quindi nessuno vede un guasto che non segnali.** Emberdoor scrive le sue registrazioni nel tuo progetto, sotto `.emberdoor/metrics/` e `.emberdoor/audit/`, e non le manda da nessuna parte. I plugin si collegano solo dove glielo chiedi: la sonda di latenza, verso l'indirizzo che le dai; `emberdoor delivery check --online`, verso GitHub; il lettore di Jira (`jira-read.mjs`), verso il sito Jira che indichi; e il controllo di una pagina, che apre nel tuo browser l'indirizzo che gli dai. L'ufficio degli agenti, quando lo avvii, ascolta solo su 127.0.0.1 e non apre collegamenti verso l'esterno. Claude Code e i comandi che esegui usano la rete per conto loro. [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/published-limits.test.mjs), [Quello script](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-pmo/scripts/jira-read.mjs)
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
22. **Ciò che un repository include in `.emberdoor/` vale dalla prima apertura.** Le sue impostazioni decidono quali gate sono accesi, e il testo del suo indice di memoria arriva al modello senza filtri. Leggi quella directory prima di lavorare in un repository di cui non ti fidi. Le regole tue con messaggi tuoi non esistono ancora; varrà lo stesso per loro. [test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/published-limits.test.mjs), [#145](https://github.com/fedcal/emberdoor/issues/145)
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
| [`history-rewrite`](/it/reference/gates/history-rewrite/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`hooks-off`](/it/reference/gates/hooks-off/) | `guard-write.mjs`, `guard-bash.mjs` | ask con `gate` e con `warn` (comando iniettato da una skill: deny) | nessuno | `enforcement: "off"` |
| [`person-decision`](/it/reference/gates/person-decision/) | `guard-bash.mjs` | ask con `gate` e con `warn` | nessuno | `enforcement: "off"` |
| [`project-folder-removal`](/it/reference/gates/project-folder-removal/) | `guard-bash.mjs` | ask con `gate` e con `warn` (comando iniettato da una skill: deny) | nessuno | `enforcement: "off"` |
| [`protected-path`](/it/reference/gates/protected-path/) | `guard-write.mjs`, `guard-bash.mjs` | ask con `gate` e con `warn` | `overrides.json` | `protectedPaths: []` |
| [`read-before-write`](/it/reference/gates/read-before-write/) | `guard-write.mjs` | ask con `gate` e con `warn` | `overrides.json` | `readBeforeWrite: false` |
| [`rm-recursive-force`](/it/reference/gates/rm-recursive-force/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) | `overrides.json` | `enforcement: "off"` |
| [`second-state-folder`](/it/reference/gates/second-state-folder/) | `guard-write.mjs`, `guard-bash.mjs` | deny | nessuno | `enforcement: "off"` |
| [`secrets`](/it/reference/gates/secrets/) | `guard-write.mjs`, `guard-bash.mjs` | deny con `gate` e con `warn` | nessuno | `secretScan: false` |
| [`skill-shell-command`](/it/reference/gates/skill-shell-command/) | `guard-bash.mjs` | deny con `gate` e con `warn` | `overrides.json` | `enforcement: "off"` |
| [`strike-check`](/it/reference/gates/strike-check/) | `strike-check.mjs` | secondo `lateralStrike`: `block` blocca, `warn` aggiunge contesto | nessuno | `lateralStrike: "off"` (default) |
| [`subagent-firewall`](/it/reference/gates/subagent-firewall/) | `subagent-firewall.mjs` | block con `gate` e con `warn` | nessuno | `enforcement: "off"` |
| [`unattended`](/it/reference/gates/unattended/) | `guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs` | esecuzione con un nome: deny, salvo autorizzazione per quella esecuzione; nessun segnale di una persona: niente, oppure ask dove `askWhenNobodyPresent` è attivo | nessuno | `askWhenNobodyPresent: false` (default) |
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

7 dei 19 stack conosciuti hanno un pacchetto. Uno stack che non è in questa tabella non viene riconosciuto affatto.

| Stack | Pacchetto | Plugin | Previsto in |
|---|---|---|---|
| Node.js and TypeScript | `node-typescript` | `emberdoor-dev` | distribuito |
| Java and the JVM | `jvm` | `emberdoor-dev` | distribuito |
| Go | `go` | `emberdoor-dev` | distribuito |
| .NET and C# | `dotnet` | `emberdoor-dev` | distribuito |
| Python | `python` | `emberdoor-dev` | distribuito |
| React and Next.js | `react-next` | `emberdoor-dev` | distribuito |
| Angular | `angular` | `emberdoor-dev` | distribuito |
| Android | nessun pacchetto |  | M51 |
| C and C++ | nessun pacchetto |  | M104 |
| Dart and Flutter | nessun pacchetto |  | M53 |
| Deno | nessun pacchetto |  | non previsto |
| Django | nessun pacchetto |  | M104 |
| Elixir | nessun pacchetto |  | non previsto |
| PHP | nessun pacchetto |  | M104 |
| React Native | nessun pacchetto |  | M53 |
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
  `emberdoor doctor --security` non esiste. Non c'è un tasso generale di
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

Queste righe sono istruzioni date agli agenti, non un gate, quindi il risultato va comunque controllato da una persona.

## Che cosa fa e non fa un'esecuzione senza nessuno presente

Sperimentale: non è ancora stato provato con una vera esecuzione senza nessuno presente; se una di due ipotesi su Claude Code è sbagliata, un'esecuzione rifiuta di partire o si ferma, non prosegue senza i suoi controlli.
Le due ipotesi sono alla fine di questa sezione, insieme a una terza che, se sbagliata, ha un effetto diverso.

Emberdoor distingue tre casi, nei controlli che già giudicano un comando di shell, la scrittura di un file e la chiamata a un connettore:

| Chi c'è | Che cosa fanno i controlli |
|---|---|
| Un'esecuzione avviata da un [foglio di esecuzione](/it/how-to/leave-a-run-unattended/) | ciò che va verso l'esterno, costa, non si può annullare o è di una professione regolamentata è **rifiutato** e ti aspetta, a meno che tu l'abbia autorizzato per quella esecuzione |
| Claude Code dice che una persona è presente | niente di più del solito |
| Ogni altro caso | anche qui niente di più. Con `"askWhenNobodyPresent": true` in `config.json`, per un comando di shell di questo tipo, o per un testo che solo un professionista può dichiarare, si **chiede**; non viene mai rifiutato per questo motivo |

Il terzo caso è spento per impostazione predefinita, perché nessuna vera sessione `claude -p` è stata ancora misurata. Se lo accendi, può fallire un job di CI che oggi fa un push o chiama un host:
lì una domanda è un rifiuto, anche se una regola di permesso consente il comando. `enforcement: "off"` lo spegne insieme agli altri controlli.
Nessuna delle due impostazioni cambia un'esecuzione con foglio, che è sempre controllata.

**Che cosa fa un'esecuzione con foglio:**

- parte solo se hai accettato il suo foglio. Accetti il contenuto del foglio e dei file che i suoi comandi nominano. Se uno cambia, nessuna esecuzione parte, e quella in corso si ferma;
- riceve il suo compito solo dopo che gli hook di `emberdoor-core` hanno risposto in quella sessione. Dove il plugin è spento, non è installato o è di una versione precedente, o una policy impedisce ai suoi hook di funzionare, la sessione non ha nulla da fare e l'esecuzione non avviene. Poi ogni comando di shell, scrittura di file e chiamata a un connettore aspetta che il controllo abbia risposto per quella chiamata; senza risposta è rifiutata e l'esecuzione finisce;
- ha soltanto gli strumenti integrati del suo foglio. Ogni strumento che nessun altro controllo vede, come `WebFetch`, `SendMessage` o uno che Claude Code avrà in futuro, passa per un controllo che rifiuta ciò che non elenchiamo come locale, anche se una tua regola di permesso lo consente;
- scrive documenti, nelle cartelle del foglio. Non può scrivere il proprio foglio, un programma o istruzioni che una sessione successiva seguirebbe;
- annota ogni azione trattenuta, ed `emberdoor decisions` la elenca;
- compie un'azione di questo tipo quando hai autorizzato proprio quella, con importo e destinatario, per quella sola esecuzione. L'autorizzazione si usa una volta, ha un ultimo giorno ed è citata nel registro delle azioni;
- lascia "awaiting a professional" (in attesa di un professionista) il risultato di una professione regolamentata, qualunque cosa il file dica di sé;
- trattiene ogni comando che non sa classificare e che il foglio non elenca.

**"Una volta" ha dei limiti.** Un'autorizzazione è un file nella tua cartella personale su un solo computer, per una sola cartella del progetto,
e l'uso toglie quel file. Una copia, un secondo worktree, un checkout nuovo o un registro cancellato non ne hanno. In un job di CI nessuna
autorizzazione conta: usa la CI per esecuzioni che non ne richiedono. Che cosa non possiamo impedire: il ripristino di un backup o
dell'immagine di una macchina riporta un'autorizzazione già usata.

**Che cosa non fa:**

- non sa che cosa fa un programma. Un comando del foglio può fare tutto ciò che i suoi file dicono, e i file che questi caricano da altrove, pacchetti installati compresi, non sono fissati. Se conta, usa un container;
- non fissa gli `inputs` del foglio né una skill di un plugin. Li legge come sono quel giorno;
- non compie ciò su cui un altro controllo fa una domanda. Un push forzato o la modifica di un file protetto restano rifiutati, anche con un'autorizzazione;
- non impone il budget di token mentre lavora. Il resoconto finale confronta il totale dopo, quando Claude Code lo comunica;
- nel resoconto non elenca un file ignorato da git, un file cancellato o uno fuori dal progetto;
- non riconosce ogni risultato regolamentato. Conosce i file che il foglio nomina e quelli che contengono un avviso o una frase degli [atti riservati](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/data/reserved-acts.json);
- non chiude tutto da sola. Il programma di avvio chiude la sessione quando un controllo ferma l'esecuzione, o quando gli si chiede di terminare; una sessione che lo ignora per 5 secondi viene uccisa. Ciò che la sessione aveva avviato può continuare, e se viene ucciso il programma di avvio stesso (`kill -9`) nulla chiude la sessione: i suoi controlli continuano, e rifiutano tutto quando scrivi il resoconto. Il supervisore della guida copre entrambi i casi, perché chiude l'intero gruppo di processi. Usalo. Un processo uscito di proposito dal gruppo non si vede. Su Windows una sessione viene chiusa subito, insieme a ciò che ha avviato, e questo non è mai stato provato: lì i test che avviano un'esecuzione vengono saltati, ed è provata solo la scelta del comando;
- non parte da sola. La pianificazione è tua;
- non prova chi sei. Un programma con il tuo account può scrivere una decisione e un'autorizzazione come te, e nessun file sullo stesso computer lo impedisce. Lo impedirebbe solo una firma fatta con una chiave tenuta su un altro computer, ed Emberdoor non la prevede per le autorizzazioni;
- non ti protegge dagli hook del progetto. `claude -p` esegue gli hook in `.claude/settings.json` del progetto senza chiedere se ti fidi della cartella ([pagina sugli hook](https://code.claude.com/docs/en/hooks)). Un hook così esegue qualunque comando, con il tuo account: può anche scrivere i segni da cui un'esecuzione capisce che i nostri controlli hanno risposto. Il foglio non fissa quel file e il programma di avvio non lo segnala. Leggilo prima di accettare un foglio in un progetto in cui scrivono altri;
- non parte dove un'organizzazione consente solo i propri hook (`allowManagedHooksOnly`). Se quella policy è in un file su questo computer, viene indicata prima dell'avvio. Se arriva da un server o dalla gestione dei dispositivi non possiamo leggerla, e la sessione parte senza alcun compito.

**Il segnale che una persona è presente** è la variabile `CLAUDE_CODE_SESSION_ATTENDED` con valore 1.

- Misurato il 31 dicembre 2026: gli hook la ricevono in una sessione da terminale di Claude Code 2.1.358 su macOS.
- Non misurato: `claude -p`, l'applicazione desktop, un editor, altre versioni. Dove manca e l'impostazione è accesa, a una persona si chiede più spesso.
- Non compare in nessuna pagina del fornitore che abbiamo letto quel giorno, quindi può cambiare senza avviso.
- Può essere sbagliata: una sessione avviata da una shell che contiene la variabile sembra avere una persona presente. Un'esecuzione con foglio non ne risente.
- Se non c'è nessuno, una domanda è rifiutata: lo dice la [pagina sugli hook](https://code.claude.com/docs/en/hooks) del fornitore per `claude -p`, a meno che risponda un programma. Può farlo un hook PermissionRequest, e può farlo un'applicazione che avvia Claude Code tramite l'Agent SDK: può rispondere sì alla domanda senza che una persona la legga. Un'esecuzione con foglio non chiede: rifiuta. Non abbiamo stabilito che cosa fa `bypassPermissions`. A una sessione tua passa `--permission-prompts none`.
- Su un comando che una skill esegue mentre si carica non si chiede, perché lì una domanda è un rifiuto.

**Le due ipotesi.** I test usano un programma che imita Claude Code come lo descrive la pagina del fornitore sugli hook. Queste due cose le abbiamo lette lì e non le abbiamo provate in una vera sessione `claude -p`:

- una sessione riceve il compito da un hook, nel campo `initialUserMessage`. Se la tua versione non lo fa, la sessione non ha un compito e l'esecuzione non avviene;
- gli hook di uno stesso evento lavorano in parallelo. Se lavorassero uno dopo l'altro, una chiamata potrebbe aspettare un controllo non ancora partito: è rifiutata e l'esecuzione finisce.

**La terza.** Un hook che supera il suo limite di tempo deve bloccare la chiamata (`onFailure: "block"`, da Claude Code 2.1.295 in poi secondo la stessa pagina). Con una versione precedente, o di cui non si legge il numero, nessuna esecuzione parte. Se una versione futura non lo facesse, le chiamate viste dai controlli del plugin sarebbero comunque rifiutate, perché un controllo firma solo quando ha finito. Una chiamata a un altro strumento del foglio potrebbe passare mentre il nostro controllo è bloccato.

[Test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/unattended-gate.test.mjs)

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

### Non ancora: ciò che le analisi avevano rifiutato

Sette confronti con altri strumenti avevano rifiutato 431 righe. Ora sono 350 requisiti nella
[sezione 7 del registro](https://github.com/fedcal/emberdoor/blob/main/docs/requirements/parity-register.md), ciascuno con il suo motivo e il suo limite. 4 esistono già.
**I 346 qui sotto non sono costruiti**, e nessuno ha ancora criteri di accettazione. Il numero dopo un nome è l'ultima parte del
suo id, che comincia con `REQ-DECL-`. I nomi sono quelli delle fonti.

Senza una milestone:

| Gruppo | Non ancora |
|---|---|
| `NEW-PERSONA`: Risposte con la voce di un personaggio o di un gruppo, un modello che valuta sé stesso, un solo punteggio fatto di molti | ceo-advisor (002), founder-coach (004), org-health-diagnostic (007), office-hours (010), andreessen (036), roast (044), adversarial-reviewer (072), named-persona-adversarial-review (078), senior-fullstack (080), behuman (083), claude-coach (086), collab-proof (087), grill-me (090), self-eval (102), cs-growth-strategist (105), cs-senior-engineer (107), Content Strategist (112), DevOps Engineer (113), Finance Lead (114), Growth Marketer (115), Product Manager (116), Solo Founder (118), Startup CTO (119), cs-product-analyst (120), cs-product-strategist (121), cs-engineer-grill (124), persona (126), harness-audit scorer (2) (194), agent-self-evaluation (210), ai-first-engineering (212), dev-team (229), team-builder (309) |
| `NEW-MONEY`: Azioni con denaro: portafogli, investimenti, mercati | passive-deal-screener (013), stock-analysis (014), agent-payment-x402 (208), defi-amm-security (228), evm-token-decimals (235), ito-baskets (261), llm-trading-agent-security (270), nodejs-keccak256 (286), prediction-market-oracle-research (291), roundhouse-x402 (301) |
| `NEW-MEDIA`: Produrre video, presentazioni, immagini e icone | cinematic-shot-prompting (016), youtube-full (028), video-content-strategist (029), video-animatic (063), video-beat-board (064), video-conform (065), video-director (066), epic-design (076), demo-video (089), full-page-screenshot (097), blender-motion-state-inspection (215), fal-ai-media (236), frontend-slides (240), ios-icon-gen (260), manim-video (273), remotion-video-creation (298), taste-application (305), taste-distillation (306), taste (307), tasteforge-video (308), ui-demo (313), video-editing (316), videodb (317) |
| `NEW-PERSONAL`: Produttività personale, coaching, studio, la casa e la sua rete | capture (037), deep-work (038), inbox-setup (039), inbox-triage (040), fable-goal (041), meetings (042), monetize (043), swedish-mentor (045), weekly-review (046), meeting-analyzer (047), deepread (057), dossier (058), notebooklm (059), syllabus (062), deep-learning-book (088), chief-of-staff.md (156), homelab-architect.md (160), connections-optimizer (220), homelab-network-readiness (254), homelab-network-setup (255), homelab-pihole-dns (256), homelab-vlan-segmentation (257), homelab-wireguard-vpn (258), messages-ops (275), social-graph-ranker (303), visa-doc-translate (318) |
| `NEW-SCRAPE`: Leggere pagine web con un programma. Di nessuna fonte sono stati controllati i termini o la legge | browser-automation (095), data-scraper-agent (226), superpowers-chrome (344) |
| `NEW-RUNTIME`: Altri ambienti, pannelli di controllo e lavoratori su altre macchine | agent-launcher (127), pm2.md (170), sessions.md (174), pre:bash:auto-tmux-dev (181), pre:bash:tmux-reminder (182), control pane server and actions (16) (196), external bridges (11) (198), ecc2/ (17 Rust source files, 21 dependencies) (200), schema: state-store (1) (202), agent-runtime-gateway-smoke-test (209), agentic-os (211), autonomous-agent-harness (213), dmux-workflows (230), ito-compute (262), ito-inference (263), ito-training (264), nasiko-control-plane (281), terminal-opener (310), superpowers-lab (346), claude-session-driver (349) |
| `NEW-NETWORK`: Controlli sugli apparati di rete | cisco-ios-patterns (217), netmiko-ssh-automation (282), network-bgp-diagnostics (283), network-config-validation (284), network-interface-health (285) |
| `NEW-REPO`: Protezioni contro l'abuso di un repository | scripts/ci/issue-submission-guard.js (327), scripts/ci/pr-burst-guard.js (328) |
| File di una fonte in cui non abbiamo trovato alcuna capacità | content-creator (018), sample-text-processor (103), CLAUDE.md (106), README.md (117), standards/CLAUDE (128), templates/CLAUDE (129), audit/pm-product-agentic-2026-07 (130), audit/productivity-2026-07 (131), check_dual_publish.py (132), check_model_freshness_allowlist.txt (133), docs_hooks.py (135), docs_nav_labels.json (136), docs_start_here.json (137), export_hero.py (138), sync_skill_bundles.py (144), hookify-help.md (165), prp-pr.md (173), post:bash:dispatcher (189), maintainer operations audits (8) (195), release and community (7) (197), shared library (9) (199), schema: package-manager (1) (203), manifests: install-assets/\* (3) (204), ecc-tools-cost-audit (231), finance-billing-ops (237), hermes-imports (251), nanoclaw-repl (280), scripts/lint-shell.sh (ShellCheck/shfmt on changed scripts) (337), scripts/package-codex-plugin.sh, scripts/sync-to-codex-plugin.sh (338), scripts/render-antigravity-logo.sh (339), superpowers-dev (348) |

Con una milestone proposta, che nessuno ha confermato:

| Milestone | Non ancora |
|---|---|
| M04 | hooks/run-hook.cmd polyglot launcher (331) |
| M06 | auto-update.md (163) |
| M32 | okr (125) |
| M35 | skills/security-bounty-hunter (322), skills/web-perimeter-owasp-2025-audit (324) |
| M45 | landing-page-generator (034), saas-scaffolder (035), rules/react/security.md (321) |
| M48 | fsharp-testing (241) |
| M49 | kotlin-exposed-patterns (265), mybatis-patterns (279) |
| M52 | apple-hig-expert (033), foundation-models-on-device (239), liquid-glass-design (269) |
| M53 | compose-multiplatform-patterns (219) |
| M66 | plan-canvas.md (169), ecc_dashboard.py (1) (206) |
| M70 | browserstack (068), testrail (071), email-template-builder (074), stripe-integration-expert (081), docs-lookup.md (157), insaits-security-monitor (193), codehealth-mcp (218), mailtrap-email-integration (272), nutrient-document-processing (287) |
| M88 | caveman (085), token-card.md (177), token-budget-advisor (312) |
| M96 | scripts/lib/hook-flags.js (330) |
| M97 | pre:bash:git-push-reminder (183), pre:bash:commit-quality (184), post:session-activity-tracker (188) |
| M98 | aside.md (161), stop:format-typecheck (186), conventional-commit-review (223), git-workflow (243) |
| M100 | post:bash:pr-created (190), post:bash:build-complete (191) |
| M101 | git-worktree-manager (099), monorepo-navigator (101) |
| M102 | llm-wiki (093), skillopt-sleep (094), evolve.md (164), instinct-export.md (166), instinct-import.md (167), projects.md (171), promote.md (172), skill-create.md (175), continuous-learning-v2 (222), private-journal-mcp (350) |
| M103 | workflow-builder (104), prompt-optimizer (293), repo-scan (299), anthropic-best-practices.md (vendored guidance) (334), superpowers-developing-for-claude-code (347) |
| M104 | boost-asio-pro (084), harmonyos-app-resolver.md (159), arkts/coding-style.md (178), common/patterns.md (179), perl/coding-style.md (180), post:edit:console-warn (187), post:quality-gate (192), bengali-nlp (214), content-hash-cache-pattern (221), error-handling (233), generating-python-installer (242), hexagonal-architecture (252), laravel-plugin-discovery (266), perl-security (289), tinystruct-patterns (311), ui-to-vue (314), windows-desktop-e2e (319) |
| M105 | cross-eval (008), hivemind (091), codex-install.bat (134), openclaw-install.sh (139), sync-codebuff-skills.py (140), sync-hermes-skills.py (141), sync-vibe-skills.py (142), sync_agents_marketplace.py (143), tessl_review_parse.py (145), vibe-install.sh (146), harness:antigravity (147), harness:aider (148), harness:kilocode (149), harness:windsurf (150), harness:augment (151), harness:openclaw (152), harness:hermes (153), harness:vibe (154), harness:codebuff (155), astra-review.md (162), multi-backend.md (168), skill-host-compat.md (176), src/llm/ (24 Python files) (201), manifest: pi-core.json (1) (205), agent-eval (207), council-multi-model (224), deepseek-harness-setup (227), openclaw-persona-forge (288), Single-shape JSON emission per harness (332), hooks-cursor.json (333), docs/porting-to-a-new-harness.md (3 shapes, acceptance test) (336), OpenCode in-process injector (.opencode/plugins/superpowers.js, … (340), pi extension (.pi/extensions/superpowers.ts; injects into every … (341), Hermes plugin (.hermes-plugin/__init__.py; fails loudly when no … (342), Tool-mapping references for pi, Antigravity, Hermes, Muse, Codex, … (343) |
| M107 | flowcharts.md, graphviz-conventions.dot, render-graphs.js (335) |
| M115 | senior-computer-vision (079), kubernetes-operator (092), flox-environments (238), platform-factory (290), pytorch-patterns (294), recsys-pipeline-architect (296), uncloud (315) |
| M116 | cloud-security (073), threat-detection (082), leanrea (268), scripts/hooks/insaits-security-monitor.py + wrapper (326) |
| M118 | google-workspace-cli (067), ms365-tenant-manager (077), google-workspace-ops (246) |
| M119 | intl-expansion (005), competitive-matrix (123) |
| M120 | culture-architect (003), interview-system-designer (100) |
| M126 | ma-playbook (006) |
| M127 | general-counsel-advisor (001), gc-review (009), patent (060), esign-field-placement (234), master-agreement-generator (274) |
| M128 | aeo (015), cold-email (017), content-humanizer (019), content-production (020), copy-editing (021), copywriting (022), email-sequence (023), free-tool-strategy (024), marketing-ideas (025), marketing-psychology (026), social-content (027), landing (030), linkedin-content (031), cs-aeo (108), cs-content-creator (109), cs-demand-gen-specialist (110), cs-webinar-marketer (111), elements-of-style (345) |
| M129 | linkedin-engagement (032), lead-intelligence (267) |
| M131 | market-research (056), pulse (061) |
| M132 | carrier-relationship-management (216), customs-trade-compliance (225), energy-procurement (232), inventory-demand-planning (259), logistics-exception-management (271), production-scheduling (292), quality-nonconformance (295), returns-reverse-logistics (300) |
| M133 | fda-qsr-audit-prep (011), iso13485-audit-prep (012), medical-device-software (048), fda-consultant-specialist (049), mdr-745-specialist (050), qms-audit-expert (051), quality-manager-qms-iso13485 (052), regulatory-affairs-head (053), risk-management-specialist (054), clinical-research (055), cs-quality-regulatory (122), healthcare-cdss-patterns (247), healthcare-emr-patterns (248), healthcare-eval-harness (249), healthcare-phi-compliance (250), hipaa-compliance (253), scientific-pkg-gget (302) |
| M134 | embedded-iot-mentor (075) |
| M140 | migrate (069), report (070), regex-vs-llm-structured-text (297) |
| M151 | post:edit:design-quality-check (185), motion-advanced (276), motion-foundations (277), motion-patterns (278) |
| M154 | scripts/release-approval-gate.js (329) |
| M184 | game-universe-studio (098), gdscript-reviewer.md (158), godot-patterns (244), godot-testing (245) |
| M187 | story-lifecycle (304) |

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
