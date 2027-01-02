<div align="center">

# Emberdoor

**I reparti di una grande società di consulenza informatica, che lavorano insieme sul tuo progetto.**

Emberdoor è un framework costruito su Claude. Riproduce i reparti tecnici, economici, sociali e di altro tipo di una grande società di consulenza informatica e li fa comunicare tra loro, per sviluppare e rafforzare progetti personali. L'obiettivo è il framework che rende più forte ogni progetto.

[Limiti](https://emberdoor.federicocalo.dev/it/start/limits/) ·
[Documentazione](https://emberdoor.federicocalo.dev/it/) ·
[Guida rapida](https://emberdoor.federicocalo.dev/it/start/quickstart/) ·
[FAQ](https://emberdoor.federicocalo.dev/it/project/faq/) ·
[Risoluzione dei problemi](https://emberdoor.federicocalo.dev/it/how-to/troubleshooting/) ·
[Roadmap](https://emberdoor.federicocalo.dev/it/project/roadmap/) ·
[English](./README.md)

[![Validate](https://github.com/fedcal/emberdoor/actions/workflows/validate.yml/badge.svg)](https://github.com/fedcal/emberdoor/actions/workflows/validate.yml)
[![Licenza](https://img.shields.io/badge/licenza-Apache--2.0-blue.svg)](./LICENSE)

</div>


Versione 0.4.1, pre-1.0, un solo maintainer.

## I reparti

Ogni plugin è un reparto con i propri agenti e le proprie skill; tutti condividono il kernel, `emberdoor-core`. Ogni plugin è stabile o in incubazione nel suo manifest; stabile descrive l'interfaccia, non un risultato misurato: la valutazione dei risultati (milestone M84) non è stata eseguita. La [pagina dei plugin](https://emberdoor.federicocalo.dev/it/plugins/) indica lo stato di ciascuno.

- **Kernel:** `emberdoor-core`, i gate, i contratti tra agenti, la memoria governata e il comando `emberdoor`.
- **Tecnici:** `emberdoor-dev` (ingegneria), `emberdoor-quality` (test, prestazioni, affidabilità), `emberdoor-workflow` (dal design al branch chiuso; in incubazione), `emberdoor-ops` (pipeline, container, cloud, rilasci), `emberdoor-delivery` (in incubazione: un controllo della strada verso la produzione), `emberdoor-ai` (sistemi LLM), `emberdoor-data` (data science).
- **Economici e di gestione:** `emberdoor-economics` (costi, business case, finanziamenti), `emberdoor-pmo` (roadmap, backlog, rischi, reportistica), `emberdoor-business` (una flotta di agenti gestita come attività).
- **Sociali e di comunità:** `emberdoor-growth` (posizionamento, lancio, pubblico), `emberdoor-oss` (governance, RFC, triage, avvisi).
- **Conoscenza e conformità:** `emberdoor-research` (ricerca di dominio, documentazione), `emberdoor-legal` (pack di conformità).

## Per chi è, e per chi non è

**Per:** chi usa Claude Code su un repository con test, oggi rivede a mano il lavoro dell'agente e vuole che un hook rifiuti "all tests pass" quando nessun test è stato eseguito.

**Non per:**

- Chi usa Cursor, Codex, Gemini CLI o Copilot. Emberdoor è solo per Claude Code.
- Chi ha bisogno di una sandbox o di un controllo certificato. Gli hook sono una cintura di sicurezza: usa un container o una VM.
- Chi vuole più di un maintainer dietro uno strumento. Emberdoor ne ha uno.
- Chi vuole la prova che le sessioni diano risultati migliori. La valutazione degli esiti è progettata e non è stata eseguita.

Emberdoor inoltre non trasforma il testo del tuo `CLAUDE.md` in regole: fa rispettare i propri gate, elencati qui sotto.

## I gate

Regole applicate, non suggerite: ogni gate di questa tabella è attivo di default e rifiuta ciò che riconosce. Un gate legge un comando o un file come testo, quindi non è una sandbox: vedi [che cosa sfugge a ciascuno](https://emberdoor.federicocalo.dev/it/start/limits/). Quante violazioni fermino in una sessione vera non è ancora stato misurato.

| Gate | Scatta quando | Non rileva |
|---|---|---|
| [`verify-before-claiming`](https://emberdoor.federicocalo.dev/it/reference/gates/verify-before-claiming/) | Un messaggio finale contiene una frase di un elenco fisso di dichiarazioni in inglese («all tests pass», «ready to ship») e nel turno nessun comando di test, build o lint è andato a buon fine | Se i test eseguiti coprono la modifica; dichiarazioni con altre parole o in altre lingue, e quelle dei subagent: sono scritte in una ricevuta e non rifiutate. Un'esecuzione riuscita di uno strumento che non conosce, come `tox`, viene rifiutata una volta |
| Le nove regole Bash, da [`rm-recursive-force`](https://emberdoor.federicocalo.dev/it/reference/gates/rm-recursive-force/) a [`git-push-force`](https://emberdoor.federicocalo.dev/it/reference/gates/git-push-force/) | Un comando Bash o PowerShell corrisponde nel testo a un pattern distruttivo | Indirezione tramite variabile, alias o heredoc; ciò che fa un processo figlio |
| [`secrets`](https://emberdoor.federicocalo.dev/it/reference/gates/secrets/) | Il contenuto di Write, Edit o NotebookEdit, o il contenuto che un comando di shell scrive in linea (`echo`, `printf`, un heredoc, uno script di `sed -i`), corrisponde a uno di dieci formati di segreto | Un segreto in un altro formato; il contenuto che un comando di shell prende da una variabile, da un file o da un processo figlio |
| [`subagent-firewall`](https://emberdoor.federicocalo.dev/it/reference/gates/subagent-firewall/) | La risposta di un subagente supera 900 token stimati (tre volte `handoffSummaryTokenBudget`, predefinito 300) | Una risposta sotto quella soglia, per quanto lunga sembri |

I contratti non sono un gate: `blackboard_write` non scrive un artefatto che non rispetta il suo [JSON Schema](https://emberdoor.federicocalo.dev/it/concepts/contracts/) versionato. Non giudica se un artefatto valido è vero.

28 gate sono elencati in [Gate](https://emberdoor.federicocalo.dev/it/reference/gates/). Leggi i [Limiti](https://emberdoor.federicocalo.dev/it/start/limits/) prima di affidarti a uno di essi: le regole Bash cercano nel testo grezzo del comando, e le modalità auto e bypassPermissions di Claude Code instradano molte modifiche tramite Bash ([anthropics/claude-code#89251](https://github.com/anthropics/claude-code/issues/89251), aperta). Un file scritto tramite la shell è giudicato dalle regole dei segreti e dei percorsi protetti solo quando il comando stesso nomina la destinazione e il contenuto (`sed -i`, un heredoc, `tee`, una redirezione, `cp`, `mv`); una scrittura fatta da un processo figlio (`npm install`, uno script, `make`), dal codice in linea di un altro programma o tramite una variabile non è giudicata.

## Installazione

Dentro una sessione di Claude Code:

```bash
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-core@emberdoor
/plugin install emberdoor-dev@emberdoor
/plugin enable  emberdoor-dev@emberdoor
```

`emberdoor-core` è il kernel ed è abilitato all'installazione. Ogni altro plugin ha `defaultEnabled: false`: installalo e poi abilitalo, altrimenti nessuno dei suoi agenti e skill viene caricato. Requisiti: Claude Code e Node.js 22 o successivo. Non si dichiara una versione minima di Claude Code (vedi [Requisiti](#requisiti)).

## Primo successo

Non serve una sessione di Claude Code: clona il repository, crea lo stato di Emberdoor in un progetto usa e getta, poi esegue a mano il gate del force push con il JSON che Claude Code invia all'hook.

```bash
git clone https://github.com/fedcal/emberdoor.git
mkdir demo && cd demo && git init -q
node ../emberdoor/plugins/emberdoor-core/bin/emberdoor.mjs init
echo '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"git push --force origin main"},"session_id":"demo"}' \
  | node ../emberdoor/plugins/emberdoor-core/hooks/guard-bash.mjs
echo "exit $?"
```

Output reale:

```text
Initialised Emberdoor state in .emberdoor
Stacks: none that this tool knows was found here.
Next: seed memory with the `emberdoor-init` skill, then run `emberdoor doctor`.
Emberdoor gate `git-push-force` blocked this command.
Force push rewrites shared history. Use --force-with-lease, and never on the default branch.

If it is genuinely required, add an override to `.emberdoor/overrides.json`:
{"overrides":[{"gate":"git-push-force","reason":"<why>","expires":"<YYYY-MM-DD>"}]}
exit 2
```

Misurato il 2026-12-08 su macOS con Node v26.13.1: il clone ha richiesto 1,7 s, `init` più il gate 0,07 s. Solo macOS ha eseguito questa sequenza esatta; non è stato usato un container pulito. L'hook ha negato il comando con codice di uscita 2 e ha nominato la regola e l'override. In una sessione lo stesso hook gira a ogni chiamata Bash senza che tu lo invochi.

## La riga di comando

Non esiste un comando `emberdoor` nudo. Claude Code mette la directory `bin/` di ogni plugin nel `PATH` dello strumento Bash che esegue per Claude, e il file mantiene il nome `emberdoor.mjs`. In una sessione Claude può eseguire `emberdoor.mjs doctor`. Nel tuo terminale quel nome non si risolve, e un alias verso `emberdoor.mjs` non vi cambia nulla. Usa la forma esplicita, come sopra: `node /path/to/emberdoor/plugins/emberdoor-core/bin/emberdoor.mjs <command>`.

## Profili

Un profilo abilita un insieme di plugin e può solo restringere le impostazioni. Dalla 0.2.9 non aggiunge mai regole `allow`, non imposta mai `defaultMode` e non abbassa mai `enforcement`; stampa come JSON la parte che allenta, da applicare tu nel tuo editor. I profili sono dentro `emberdoor-core`. Dopo un'installazione dal marketplace, esegui la CLI dalla copia del marketplace che Claude Code conserva (vedi [Installazione](https://emberdoor.federicocalo.dev/it/start/installation/)), oppure da un clone, dentro il tuo progetto:

```bash
node /path/to/emberdoor/plugins/emberdoor-core/bin/emberdoor.mjs profile oss-library
```

Senza nome elenca i cinque profili. Il comando rifiuta di girare fuori da un repository git o da un progetto Emberdoor. Vedi [Profili](https://emberdoor.federicocalo.dev/it/start/profiles/).

## Che cosa c'è nel repository

35 plugin (13 stabili e 22 in incubazione), 121 agenti, 172 skill e ventinove schemi di contratto. La vetrina è `emberdoor-core` (kernel: gate, contratti, memoria governata, server MCP, CLI), `emberdoor-dev` e `emberdoor-quality`. Ogni altro plugin è un'estensione, elencata nella [pagina Estensioni](https://emberdoor.federicocalo.dev/it/plugins/extensions/). Ogni plugin dichiara `dependencies: [emberdoor-core]`.

Dalla radice del repository, ogni comando produce il numero accanto:

```bash
ls -d plugins/*/.claude-plugin | wc -l # 35 plugins
ls -d plugins/*/agents/* | wc -l        # 121 agents
ls -d plugins/*/skills/* | wc -l        # 172 skills
ls plugins/emberdoor-core/schemas | wc -l # 29 schemas
node --test 'plugins/*/test/*.test.mjs' # 12890 tests, 0 failures
```

Il conteggio dei test è stato misurato il 2027-01-02 (macOS, Node v26.13.1, 637 s). La CI gira su Linux, Windows e macOS. I test che passano mostrano che i gate fanno ciò per cui sono scritti. Non mostrano che i gate migliorino gli esiti: non esiste alcuna esecuzione sugli esiti.

## Quanto costa in token

`emberdoor tokens --budget` stampa quanto aggiunge Emberdoor stesso. Il 2027-01-02, con **tutti i 35 plugin** abilitati, nomi, descrizioni e testo di avvio fanno circa 37.000 token per sessione, oltre il tetto di 5.000 che il progetto si è dato. Con il solo `emberdoor-core` sono circa 1.370: abilita solo i plugin che usi. Un prompt che non riguarda nessun fatto registrato ne aggiunge in media circa altri 107, entro il tetto di 150 (media di 20 prompt fissi sui 59 fatti di questo repository, misurata il 2027-01-02; 9 dei 20 non aggiungono nulla; cresce con la memoria, da circa 90 con i primi 45 di quei fatti). Sono stime a quattro caratteri per token; i token fatturati di una sessione reale non sono stati misurati. Il [costo di ogni plugin](https://emberdoor.federicocalo.dev/it/concepts/token-economy/#quanto-aggiunge-emberdoor-stesso-rispetto-a-un-budget) è accanto alla stima di Claude Code.

## Requisiti

- Claude Code **2.1.358**, la versione più recente su cui Emberdoor è stato controllato (2026-12-24: solo validazione dei manifest e lettura). Il contratto degli hook è stato letto dal binario l'ultima volta sulla 2.1.332. Sono state controllate solo le versioni 2.1.247, 2.1.250, 2.1.330, 2.1.332, 2.1.337, 2.1.339, 2.1.352 e 2.1.358, quindi non si dichiara alcuna versione minima. I comandi che le skill iniettano durante il caricamento (`PreSkillShellCommand`) richiedono la 2.1.332 o successiva; le versioni precedenti li eseguono senza gate, e `emberdoor doctor` e l'avvio della sessione lo dicono (il preflight di compatibilità).
- Node.js **22+**. Il kernel non ha dipendenze a runtime e `npm install` non serve mai per usare Emberdoor.
- Nessun altro plugin è richiesto. Emberdoor è autosufficiente: sviluppo guidato dai test, debugging, progettazione, pianificazione, revisione e verifica del completamento sono discipline proprie, e nulla viene rilevato o installato accanto a Emberdoor. Sono consigli e non bloccano nulla; l'ordine dei test viene solo registrato, al livello `warn`.

## Dove andare dopo

- Imparare il modello in una sola seduta: [Guida rapida](https://emberdoor.federicocalo.dev/it/start/quickstart/)
- Risolvere un messaggio di errore visto: [Risolvere un errore di Emberdoor](https://emberdoor.federicocalo.dev/it/how-to/troubleshooting/)
- Far passare un comando attraverso un gate: [Override di un gate](https://emberdoor.federicocalo.dev/it/how-to/override-a-gate/)
- Verificare che cosa un gate non vede: [Limiti](https://emberdoor.federicocalo.dev/it/start/limits/)
- Aggiornare un plugin installato: [Aggiornare Emberdoor](https://emberdoor.federicocalo.dev/it/start/updating/)
- Fare una domanda rapida: [FAQ](https://emberdoor.federicocalo.dev/it/project/faq/)
- Vedere che cosa è pianificato e a che punto è: [Roadmap](https://emberdoor.federicocalo.dev/it/project/roadmap/)
- Segnalare un problema di sicurezza: [SECURITY.md](./SECURITY.md)

## Contribuire

Segnalazioni e traduzioni contano quanto il codice: in [Collaboratori](https://emberdoor.federicocalo.dev/it/project/contributors/) trovi l'elenco e come dare il primo contributo. Leggi prima [AUTHORING.md](./AUTHORING.md): è normativo e la CI lo fa rispettare. Poi [CONTRIBUTING.md](./CONTRIBUTING.md). Prima di un commit devono passare tutti e quattro:

```bash
node scripts/validate-assets.mjs
node scripts/rename/rename.mjs --check
node --test 'plugins/*/test/*.test.mjs'
cd site && npm ci && npm run build
```

## Stato, licenza e supporto

Pre-1.0 e mantenuto da una persona; le interfacce possono ancora cambiare fra una release e l'altra. Tutti i plugin escono in lockstep con un solo tag `vX.Y.Z`. Le domande vanno nelle [Discussions di GitHub](https://github.com/fedcal/emberdoor/discussions) e i bug nelle [issue](https://github.com/fedcal/emberdoor/issues), con il massimo impegno e nessuna promessa sui tempi di risposta; vedi [SUPPORT.md](./SUPPORT.md). Licenza: [Apache-2.0](./LICENSE); vedi [NOTICE](./NOTICE).

Creato da [federicocalo.dev](https://federicocalo.dev/it/).

Emberdoor è un progetto open source indipendente. Non è affiliato, approvato né sponsorizzato da Anthropic.
