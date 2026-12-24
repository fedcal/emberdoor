<div align="center">

# Foundry

**I reparti di una grande società di consulenza informatica, che lavorano insieme sul tuo progetto.**

Foundry è un framework costruito su Claude. Riproduce i reparti tecnici, economici, sociali e di altro tipo di una grande società di consulenza informatica e li fa comunicare tra loro, per sviluppare e rafforzare progetti personali. L'obiettivo è il framework che rende più forte ogni progetto.

[Limiti](https://fedcal.github.io/foundry/it/start/limits/) ·
[Documentazione](https://fedcal.github.io/foundry/it/) ·
[Guida rapida](https://fedcal.github.io/foundry/it/start/quickstart/) ·
[FAQ](https://fedcal.github.io/foundry/it/project/faq/) ·
[Risoluzione dei problemi](https://fedcal.github.io/foundry/it/how-to/troubleshooting/) ·
[Roadmap](https://fedcal.github.io/foundry/it/project/roadmap/) ·
[English](./README.md)

[![Validate](https://github.com/fedcal/foundry/actions/workflows/validate.yml/badge.svg)](https://github.com/fedcal/foundry/actions/workflows/validate.yml)
[![Licenza](https://img.shields.io/badge/licenza-Apache--2.0-blue.svg)](./LICENSE)

</div>


Versione 0.3.4, pre-1.0, un solo maintainer. Foundry non è [foundry-rs](https://github.com/foundry-rs/foundry), il toolkit per Ethereum.

## I reparti

Ogni plugin è un reparto con i propri agenti e le proprie skill; tutti condividono il kernel, `foundry-core`. Ogni plugin tranne `foundry-workflow` è stabile nel suo manifest, che descrive l'interfaccia, non un risultato misurato: la valutazione dei risultati (milestone M84) non è stata eseguita. La [pagina dei plugin](https://fedcal.github.io/foundry/it/plugins/) indica lo stato di ciascuno.

- **Kernel:** `foundry-core`, i gate, i contratti tra agenti, la memoria governata e il comando `foundry`.
- **Tecnici:** `foundry-dev` (ingegneria), `foundry-quality` (test, prestazioni, affidabilità), `foundry-workflow` (dal design al branch chiuso; in incubazione), `foundry-ops` (pipeline, container, cloud, rilasci), `foundry-ai` (sistemi LLM), `foundry-data` (data science).
- **Economici e di gestione:** `foundry-economics` (costi, business case, finanziamenti), `foundry-pmo` (roadmap, backlog, rischi, reportistica), `foundry-business` (una flotta di agenti gestita come attività).
- **Sociali e di comunità:** `foundry-growth` (posizionamento, lancio, pubblico), `foundry-oss` (governance, RFC, triage, avvisi).
- **Conoscenza e conformità:** `foundry-research` (ricerca di dominio, documentazione), `foundry-legal` (pack di conformità).

## Per chi è, e per chi non è

**Per:** chi usa Claude Code su un repository con test, oggi rivede a mano il lavoro dell'agente e vuole che un hook neghi un «fatto» non verificato.

**Non per:**

- Chi usa Cursor, Codex, Gemini CLI o Copilot. Foundry è solo per Claude Code.
- Chi ha bisogno di una sandbox o di un controllo certificato. Gli hook sono una cintura di sicurezza: usa un container o una VM.
- Chi vuole più di un maintainer dietro uno strumento. Foundry ne ha uno.
- Chi vuole la prova che le sessioni producano lavoro migliore. La valutazione degli esiti è progettata e non è stata eseguita.

Foundry inoltre non trasforma il testo del tuo `CLAUDE.md` in regole: fa rispettare i propri gate, elencati qui sotto.

## I gate

Regole applicate, non suggerite: così è garantito il lavoro dei reparti. I gate negano, i contratti tra agenti sono validati e la memoria è governata.

| Gate | Scatta quando | Non rileva |
|---|---|---|
| [`verify-before-claiming`](https://fedcal.github.io/foundry/it/reference/gates/verify-before-claiming/) | Un messaggio finale contiene una frase di un elenco fisso di dichiarazioni in inglese («all tests pass», «ready to ship») e nel turno nessun comando di test, build o lint è andato a buon fine | Se i test eseguiti coprono la modifica; un semplice «Done.»; dichiarazioni in altre lingue; runner come `bazel` o `rspec` |
| Le nove regole Bash, da [`rm-recursive-force`](https://fedcal.github.io/foundry/it/reference/gates/rm-recursive-force/) a [`git-push-force`](https://fedcal.github.io/foundry/it/reference/gates/git-push-force/) | Un comando Bash o PowerShell corrisponde nel testo a un pattern distruttivo | Indirezione tramite variabile, alias o heredoc; ciò che fa un processo figlio |
| [`secrets`](https://fedcal.github.io/foundry/it/reference/gates/secrets/) | Il contenuto di Write, Edit o NotebookEdit, o il contenuto che un comando di shell scrive in linea (`echo`, `printf`, un heredoc, uno script di `sed -i`), corrisponde a uno di dieci formati di segreto | Un segreto in un altro formato; il contenuto che un comando di shell prende da una variabile, da un file o da un processo figlio |
| [`subagent-firewall`](https://fedcal.github.io/foundry/it/reference/gates/subagent-firewall/) | La risposta di un subagente supera 900 token stimati (tre volte `handoffSummaryTokenBudget`, predefinito 300) | Una risposta sotto quella soglia, per quanto lunga sembri |
| [Validazione dei contratti](https://fedcal.github.io/foundry/it/concepts/contracts/) | `blackboard_write` riceve un artefatto che non rispetta il suo JSON Schema versionato (diciannove schemi) | Se un artefatto valido è vero |

Tutti i 20 gate sono elencati in [Gate](https://fedcal.github.io/foundry/it/reference/gates/). Leggi i [Limiti](https://fedcal.github.io/foundry/it/start/limits/) prima di affidarti a uno di essi: le regole Bash cercano nel testo grezzo del comando, e le modalità auto e bypassPermissions di Claude Code instradano molte modifiche tramite Bash ([anthropics/claude-code#89251](https://github.com/anthropics/claude-code/issues/89251), aperta). Un file scritto tramite la shell è giudicato dalle regole dei segreti e dei percorsi protetti solo quando il comando stesso nomina la destinazione e il contenuto (`sed -i`, un heredoc, `tee`, una redirezione, `cp`, `mv`); una scrittura fatta da un processo figlio (`npm install`, uno script, `make`), dal codice in linea di un altro programma o tramite una variabile non è giudicata.

## Installazione

Dentro una sessione di Claude Code:

```bash
/plugin marketplace add fedcal/foundry
/plugin install foundry-core@foundry
/plugin install foundry-dev@foundry
/plugin enable  foundry-dev@foundry
```

`foundry-core` è il kernel ed è abilitato all'installazione. Ogni altro plugin ha `defaultEnabled: false`: installalo e poi abilitalo, altrimenti nessuno dei suoi agenti e skill viene caricato. Requisiti: Claude Code e Node.js 22 o successivo. Non si dichiara una versione minima di Claude Code (vedi [Requisiti](#requisiti)).

## Primo successo

Non serve una sessione di Claude Code: clona il repository, crea lo stato di Foundry in un progetto usa e getta, poi esegue a mano il gate del force push con il JSON che Claude Code invia all'hook.

```bash
git clone https://github.com/fedcal/foundry.git
mkdir demo && cd demo && git init -q
node ../foundry/plugins/foundry-core/bin/foundry.mjs init
echo '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"git push --force origin main"},"session_id":"demo"}' \
  | node ../foundry/plugins/foundry-core/hooks/guard-bash.mjs
echo "exit $?"
```

Output reale:

```text
Initialised Foundry state in .foundry
Next: seed memory with the `foundry-init` skill, then run `foundry doctor`.
Foundry gate `git-push-force` blocked this command.
Force push rewrites shared history. Use --force-with-lease, and never on the default branch.

If it is genuinely required, add an override to `.foundry/overrides.json`:
{"overrides":[{"gate":"git-push-force","reason":"<why>","expires":"<YYYY-MM-DD>"}]}
exit 2
```

Misurato il 2026-12-08 su macOS con Node v26.13.1: il clone ha richiesto 1,7 s, `init` più il gate 0,07 s. Solo macOS ha eseguito questa sequenza esatta; non è stato usato un container pulito. L'hook ha negato il comando con codice di uscita 2 e ha nominato la regola e l'override. In una sessione lo stesso hook gira a ogni chiamata Bash senza che tu lo invochi.

## La riga di comando

Non esiste un comando `foundry` nudo. Claude Code mette la directory `bin/` di ogni plugin nel `PATH` dello strumento Bash che esegue per Claude, e il file mantiene il nome `foundry.mjs`. In una sessione Claude può eseguire `foundry.mjs doctor`. Nel tuo terminale quel nome non si risolve, e un alias verso `foundry.mjs` non vi cambia nulla. Usa la forma esplicita, come sopra: `node /path/to/foundry/plugins/foundry-core/bin/foundry.mjs <command>`.

## Profili

Un profilo abilita un insieme di plugin e può solo restringere le impostazioni. Dalla 0.2.9 non aggiunge mai regole `allow`, non imposta mai `defaultMode` e non abbassa mai `enforcement`; stampa come JSON la parte che allenta, da applicare tu nel tuo editor. I profili stanno nella directory `profiles/` del repository, non dentro un plugin installato, quindi un'installazione dal marketplace non li trova. Esegui il comando da un clone, dentro il tuo progetto:

```bash
node /path/to/foundry/plugins/foundry-core/bin/foundry.mjs profile oss-library
```

Senza nome elenca i cinque profili. Il comando rifiuta di girare fuori da un repository git o da un progetto Foundry. Da un'installazione dal marketplace usa invece le righe `/plugin install` e `/plugin enable` qui sopra. Vedi [Profili](https://fedcal.github.io/foundry/it/start/profiles/).

## Che cosa c'è nel repository

Quattordici plugin, 82 agenti, 94 skill e diciannove schemi di contratto. La vetrina è `foundry-core` (kernel: gate, contratti, memoria governata, server MCP, CLI), `foundry-dev` e `foundry-quality`. Ogni altro plugin è un'estensione, elencata nella [pagina Estensioni](https://fedcal.github.io/foundry/it/plugins/extensions/). Ogni plugin dichiara `dependencies: [foundry-core]`.

Dalla radice del repository, ogni comando produce il numero accanto:

```bash
ls plugins | wc -l                      # 14 plugins
ls -d plugins/*/agents/* | wc -l        # 82 agents
ls -d plugins/*/skills/* | wc -l        # 94 skills
ls plugins/foundry-core/schemas | wc -l # 19 schemas
node --test 'plugins/*/test/*.test.mjs' # 4424 tests, 0 failures
```

Il conteggio dei test è stato misurato il 2026-12-24 (macOS, Node v26.13.1, 100 s). La CI gira su Linux, Windows e macOS. I test che passano mostrano che i gate fanno ciò per cui sono scritti. Non mostrano che i gate migliorino gli esiti: non esiste alcuna esecuzione sugli esiti.

## Quanto costa in token

`foundry tokens --budget` stampa quanto aggiunge Foundry stesso. Il 2026-12-24, con **tutti i tredici plugin** abilitati, nomi, descrizioni e testo di avvio fanno circa 22.300 token per sessione, oltre il tetto di 5.000 che il progetto si è dato. Con il solo `foundry-core` sono circa 1.130: abilita solo i plugin che usi. Un prompt che non riguarda nessun fatto registrato ne aggiunge circa altri 100 (media di 20 prompt fissi sui 43 fatti di questo repository; tetto 150). Sono stime a quattro caratteri per token; i token fatturati di una sessione reale non sono stati misurati. Il [costo di ogni plugin](https://fedcal.github.io/foundry/it/concepts/token-economy/#quanto-aggiunge-foundry-stesso-rispetto-a-un-budget) è accanto alla stima di Claude Code.

## Requisiti

- Claude Code **2.1.358**, la versione più recente su cui Foundry è stato controllato (2026-12-24: solo validazione dei manifest e lettura). Il contratto degli hook è stato letto dal binario l'ultima volta sulla 2.1.332. Sono state controllate solo le versioni 2.1.247, 2.1.250, 2.1.330, 2.1.332, 2.1.337, 2.1.339, 2.1.352 e 2.1.358, quindi non si dichiara alcuna versione minima. I comandi che le skill iniettano durante il caricamento (`PreSkillShellCommand`) richiedono la 2.1.332 o successiva; le versioni precedenti li eseguono senza gate, e `foundry doctor` e l'avvio della sessione lo dicono (il preflight di compatibilità).
- Node.js **22+**. Il kernel non ha dipendenze a runtime e `npm install` non serve mai per usare Foundry.
- Nessun altro plugin è richiesto. Foundry è autosufficiente: sviluppo guidato dai test, debugging, progettazione, pianificazione, revisione e verifica del completamento sono discipline proprie, e nulla viene rilevato o installato accanto a Foundry.

## Dove andare dopo

- Imparare il modello in una sola seduta: [Guida rapida](https://fedcal.github.io/foundry/it/start/quickstart/)
- Risolvere un messaggio di errore visto: [Risolvere un errore di Foundry](https://fedcal.github.io/foundry/it/how-to/troubleshooting/)
- Far passare un comando attraverso un gate: [Override di un gate](https://fedcal.github.io/foundry/it/how-to/override-a-gate/)
- Verificare che cosa un gate non vede: [Limiti](https://fedcal.github.io/foundry/it/start/limits/)
- Aggiornare un plugin installato: [Aggiornare Foundry](https://fedcal.github.io/foundry/it/start/updating/)
- Fare una domanda rapida: [FAQ](https://fedcal.github.io/foundry/it/project/faq/)
- Vedere che cosa è pianificato e a che punto è: [Roadmap](https://fedcal.github.io/foundry/it/project/roadmap/)
- Segnalare un problema di sicurezza: [SECURITY.md](./SECURITY.md)

## Contribuire

Segnalazioni e traduzioni contano quanto il codice: in [Collaboratori](https://fedcal.github.io/foundry/it/project/contributors/) trovi l'elenco e come dare il primo contributo. Leggi prima [AUTHORING.md](./AUTHORING.md): è normativo e la CI lo fa rispettare. Poi [CONTRIBUTING.md](./CONTRIBUTING.md). Prima di un commit devono passare tutti e tre:

```bash
node scripts/validate-assets.mjs
node --test 'plugins/*/test/*.test.mjs'
cd site && npm ci && npm run build
```

## Stato, licenza e supporto

Pre-1.0 e mantenuto da una persona; le interfacce possono ancora cambiare fra una release e l'altra. Tutti i plugin escono in lockstep con un solo tag `vX.Y.Z`. Le domande vanno nelle [Discussions di GitHub](https://github.com/fedcal/foundry/discussions) e i bug nelle [issue](https://github.com/fedcal/foundry/issues), con il massimo impegno e nessuna promessa sui tempi di risposta; vedi [SUPPORT.md](./SUPPORT.md). Licenza: [Apache-2.0](./LICENSE); vedi [NOTICE](./NOTICE).

Creato da [federicocalo.dev](https://federicocalo.dev/it/).

Foundry è un progetto open source indipendente. Non è affiliato, approvato né sponsorizzato da Anthropic.
