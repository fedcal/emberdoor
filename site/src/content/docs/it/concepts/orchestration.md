---
title: Orchestrazione
description: "Tre meccanismi di esecuzione e quando usarli, ondate e gate, limite di annidamento a tre livelli, SendMessage, context firewall e isolamento in worktree."
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

L'orchestrazione costa token veri: un piano, un prompt di dispatch per agente, una passata di
sintesi. Pagala solo quando il lavoro si divide davvero. La prima decisione è sempre se orchestrare
oppure no.

| Segnale | Che cosa fare |
|---|---|
| Un solo specialista copre tutto il compito | Delega una volta. Niente orchestrazione |
| Aree indipendenti che non hanno bisogno dell'output l'una dell'altra | Orchestra, una sola ondata |
| Fasi in cui ciascuna ha bisogno del risultato della precedente | Orchestra, più ondate |
| Scoperta di dimensione ignota — sottoporre ad audit ogni rotta, migrare ogni modulo | Prima una ricognizione, poi un workflow dinamico |

Se la risposta è no, dillo in una riga e procedi. La cerimonia intorno a un compito da un passo è un
difetto, non diligenza.

## Tre meccanismi

Non sono intercambiabili. Sceglierne uno sbagliato è il modo più comune in cui un'esecuzione
orchestrata finisce per costare più che fare il lavoro direttamente.

| Meccanismo | Come gira | Giusto quando | Sbagliato quando |
|---|---|---|---|
| **Fan-out in sessione** | Chiamate `Agent` dall'agente `emberdoor-orchestrator` | 2-6 specialisti e vuoi intervenire fra un'ondata e l'altra | L'elenco degli elementi si conosce solo a runtime, o il lavoro eccede un contesto |
| **Workflow dinamico** | Uno script in `workflows/`, eseguito con lo strumento `Workflow` | L'elenco si scopre a runtime e a ogni elemento si applica lo stesso trattamento: audit sweep, migrazione, revisione file per file | I passi richiedono giudizio umano nel mezzo |
| **Fan-out headless** | Processi `claude -p` | CI, oppure lavoro più grande del contesto di una singola sessione | Vuoi intervenire durante l'esecuzione; la CLI non è autenticata |

`emberdoor-core` distribuisce tre workflow — `feature-delivery.js`, `audit-sweep.js` e
`compliance-sweep.js` — e due playbook, `feature-delivery.yaml` e `audit.yaml`.

Il driver headless è distribuito con il kernel in `${CLAUDE_PLUGIN_ROOT}/scripts/fanout.mjs`. Legge
un array JSON di elementi di lavoro, avvia un processo `claude -p` per ciascuno a concorrenza fissa
e raccoglie i risultati in un file JSON — nulla viene riversato in una conversazione padre.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fanout.mjs" \
  --items rotte.json \
  --prompt "Verifica {{item}} per controlli di autorizzazione mancanti" \
  --concurrency 4 \
  --allowed-tools "Read,Grep,Glob" \
  --out risultati-audit.json
```

`--items` accetta un file oppure `-` per lo stdin. `{{item}}` e `{{index}}` vengono sostituiti nel
prompt. `--dry-run` stampa i comandi senza eseguirli, `--model` e `--mcp-config` vengono inoltrati,
e il processo esce con 1 se qualche elemento è fallito; `--concurrency` vale 4 di default e l'output è `{ items, failures, results }`. Passo per passo: [Eseguire un fan-out headless](/it/how-to/run-headless-fanout/).

:::caution[Serve una CLI autenticata]
Ogni elemento è un vero processo `claude -p`, quindi `claude` deve essere nel `PATH` e autenticata —
in CI significa fornire le credenziali al runner. La lista di strumenti consentiti vale per
impostazione predefinita `Read,Grep,Glob`: allargala con intenzione, perché ogni processo avviato
eredita quello che concedi.
:::

### Che cosa può e non può fare un workflow

Un workflow è JavaScript semplice con `await` a livello di modulo e un export `meta` di soli
letterali che nomina le fasi. Viene eseguito come corpo di una funzione async, quindi un `return`
di primo livello è lecito. Dentro hai `agent(prompt, opts)`, `parallel(thunks)`,
`pipeline(items, ...stages)`, `phase(title)`, `log(msg)`, `args`, `budget` e
`workflow(nameOrRef, args)`.

`Date.now()`, `new Date()` e `Math.random()` **sollevano un'eccezione**. Il determinismo è il punto:
un workflow che non può osservare l'orologio produce due volte la stessa esecuzione, ed è questo a
renderlo ripetibile. Passa un timestamp attraverso `args` quando ti serve.

Preferisci `pipeline()` a `parallel()`. Una barriera che attende ogni risultato precedente è giusta
solo quando una fase ha davvero bisogno di tutti insieme; `audit-sweep.js` usa una pipeline su ogni
coppia (sottosistema × lente), così una lente lenta non blocca mai una veloce.

## Ondate e gate

Un'**ondata** è un insieme di compiti nessuno dei quali ha bisogno dell'output di un altro. Due
compiti stanno nella stessa ondata solo se nessuno dei due consuma il risultato dell'altro.
Sbagliare qui è ciò che produce agenti in attesa di file che ancora non esistono.

Un **gate** è la condizione per avanzare. Ha due parti:

1. Ogni artefatto prodotto dall'ondata è valido rispetto al suo contratto. L'hook
   `validate-contract` segnala le violazioni automaticamente; l'orchestratore rilancia l'agente
   che ha fallito **insieme agli errori di validazione**, invece di riparare l'artefatto da sé.
2. I criteri di uscita dell'ondata stessa, presi da `plan.v1`, che lo schema descrive come
   verificabili da una macchina: un conteggio, una soglia, un comando che deve passare, non "sembra
   a posto".

Le istruzioni dell'orchestratore dicono che se un gate fallisce due volte l'esecuzione si ferma e passa la questione all'utente (nessun hook applica questo conteggio), dicendo che cosa è
fallito, che cosa è stato tentato e le due o tre opzioni disponibili. Abbassare l'asticella in silenzio è
esattamente il fallimento che i gate esistono per impedire.

`feature-delivery.js` ne mostra la forma: Analisi produce requisiti, un ADR e un threat model in
parallelo; Implementazione parte solo quando i contratti sono concordati; Convergenza rivede il
risultato rispetto a ciò che Analisi aveva deciso.

## Annidamento, e che cosa i subagenti non possono fare

I subagenti si annidano **fino a tre livelli** sotto la conversazione principale. Al limite di
profondità lo strumento `Agent` viene semplicemente sottratto, quindi uno spawn di quarto livello
non produce un errore vistoso: lo strumento non c'è. Puoi abbassare il limite con
`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`.

Spendi quella profondità deliberatamente. Uno specialista che deve dividere il proprio lavoro può
fare fan-out una volta ancora; un terzo livello quasi sempre significa che la decomposizione sopra
di esso era sbagliata.

Questi strumenti sono **sempre sottratti** ai subagenti, a qualsiasi profondità:

`AskUserQuestion`, `CodeHost`, `EndConversation`, `EnterPlanMode`, `ExitPlanMode`, `propose_skills`,
`ScheduleWakeup`, `WaitForMcpServers`, `Workflow` (pagina sui subagenti, letta il 2026-12-17). Un subagente che gira
in background ne conserva ancora meno: li elenca il §1.3 di `AUTHORING.md`.

`TaskOutput` è stato rimosso del tutto da Claude Code (2.1.332); il file di output di un task in
background si legge con `Read`.

Due conseguenze che modellano ogni progetto qui. Un subagente non può chiedere nulla all'utente,
quindi una domanda deve risalire come domanda aperta nel suo handoff ed essere posta dalla
conversazione principale. E un subagente non può avviare un workflow, quindi il meccanismo dei
workflow appartiene solo alla conversazione principale: non puoi annidare un workflow dentro un
fan-out.

### SendMessage

Gli agenti comunicano con `SendMessage`; `emberdoor-orchestrator` non dichiara una lista `tools`,
quindi lo eredita dalla sessione insieme ad `Agent`. La regola che conta non riguarda lo strumento ma che cosa ci metti
dentro: passa **percorsi** di artefatto, mai contenuti. Incollare un file in un prompt di dispatch
lo fa pagare al genitore e poi di nuovo al figlio.

Ogni assegnazione porta tre cose: i percorsi esatti da leggere, l'id del contratto di output e
l'istruzione di scrivere i risultati con `blackboard_write` e restituire al massimo 300 token.

## Il context firewall

Un subagente ha una finestra di contesto propria, ed è l'intera ragione per usarne uno. Se
restituisce tutto ciò che ha letto, il genitore paga tutto e l'isolamento non è servito a nulla.

L'hook `SubagentStop` misura il messaggio restituito e nega qualunque cosa superi tre volte
`handoffSummaryTokenBudget` — 900 token di default — con l'istruzione di scrivere l'output completo
sul blackboard e rispondere con il percorso, un riassunto dentro il budget e le eventuali domande
bloccanti.

Gira con `enforcement: gate` e `warn`, non con `off`. L'orchestratore restituisce `handoff.v2`. Vedi [Gate](/it/concepts/gates/) per la matrice completa.

## Isolamento in worktree per chi scrive in concorrenza

Gli agenti che scrivono file **mentre altri agenti stanno scrivendo file** devono dichiarare
`isolation: worktree`. Gli agenti in sola lettura — audit, ricerca, revisione — non devono: il costo
di preparazione non compra nulla quando non c'è nulla su cui entrare in conflitto.

I worktree vengono creati in `.claude/worktrees/<nome>/`. I file in gitignore che servono comunque
al loro interno vanno elencati in `.worktreeinclude` alla radice del repository.

**Emberdoor non registra alcun hook `WorktreeCreate`, e nulla collega lo stato di Emberdoor dentro un
worktree.** L'evento esiste, ma un hook su di esso annulla la creazione del worktree a ogni uscita
diversa da zero: un modo di fallire troppo pesante per una comodità. Quindi conviene sapere che
cosa arriva davvero:

- Ciò che di `.emberdoor/` è **committato** — memoria, runbook, configurazione — arriva tramite git,
  come qualunque altro file tracciato.
- `.emberdoor/blackboard/` è in gitignore, quindi è **assente da un worktree appena creato e, una volta
  creato, è per-worktree**. Un artefatto che un agente ci scrive dentro è invisibile al checkout
  principale e agli agenti fratelli. Un agente isolato deve perciò restituire il proprio artefatto
  nel valore di ritorno, oppure scriverlo sotto il checkout principale, che risolve dal `cwd`
  dell'hook — non da `${CLAUDE_PROJECT_DIR}`, che non segue un worktree.
- In un progetto dove `.emberdoor/` è interamente in gitignore, un agente in worktree parte **senza
  alcuno stato di Emberdoor**. Elenca in `.worktreeinclude` ciò che deve viaggiare, come file veri: il
  runtime copia le voci una per una e **salta i symlink**, registrando `Skipping symlink in
  .worktreeinclude`, perciò una directory che ne contenga arriva incompleta pur sembrando copiata.

La conseguenza pratica: usa `isolation: worktree` per gli agenti che scrivono **file sorgente** in
parallelo, che è ciò per cui serve. Non usarlo per agenti il cui compito è scambiarsi artefatti
attraverso il blackboard — scriverebbero ciascuno in una copia privata.

## File affidati a due subagenti

Il prompt con cui si lancia un subagente può dichiarare che cosa può scrivere, su una riga a sé:
`Writes: src/api/**, docs/api.md`, oppure `Writes: none`. Un percorso con uno spazio va tra apici inversi. Prima del
lancio il gate `fan-out-overlap` confronta quella riga con quelle dei subagenti ancora al lavoro nella stessa
sessione:

| L'altro subagente | Che cosa succede |
|---|---|
| sta lavorando su uno di quei file | il lancio viene rifiutato e i file vengono nominati |
| potrebbe ancora scriverli, e non si può sapere | viene chiesto a te |
| ha finito | il lancio parte |

Non si può sapere in quattro casi. L'altro ha chiuso il suo turno, ma un comando o un subagente che ha lasciato in
background non è finito, e quando finisce lo risveglia. Non scrive nulla da 30 minuti (`orchestration.silentMinutes`). Ti
è stato chiesto di lui e non è partito. La sua trascrizione non si può leggere. In un'esecuzione senza nessuno che
risponda, Claude Code prende la domanda come un no. Un subagente può affidare una parte dei propri file a uno che
lancia lui.

Che cosa non fa:

- **Vale per una sessione.** Due sessioni aperte sullo stesso progetto non vedono i subagenti l'una dell'altra.
- **I percorsi si separano con la virgola.** Dopo il duecentesimo, gli altri vengono nominati e non confrontati.
- **È una dichiarazione, non un recinto.** Un subagente che scrive altrove non viene fermato, e un lancio che non
  dichiara nulla non viene guardato. Una parte della riga che non si capisce viene nominata e non confrontata.
- **Un lancio mai diventato un subagente** tiene i suoi file per due minuti, perché il gate non viene a sapere che lo
  hai rifiutato.
- `orchestration.overlap` impostato a `"warn"` avvisa soltanto, e `"off"` non guarda.

Un subagente che ha finito non tiene più nulla, e un messaggio lo fa ripartire. Perciò lo stesso gate guarda
`SendMessage`: il subagente riprende i suoi file, oppure il messaggio viene rifiutato, oppure viene chiesto a te, secondo
la tabella qui sopra. Un messaggio con una riga `Writes:` viene confrontato anche quando il subagente è ancora al lavoro;
senza quella riga, un messaggio a un subagente al lavoro passa.

Il subagente si può indicare con il suo id o con il nome che gli è stato dato all'avvio. In una sessione in cui sono stati dichiarati dei
file, viene chiesto a te quando lo stesso nome è di due subagenti. Un nome che nessun subagente ha produce una nota, perché può essere
un'altra sessione, e quelle non vengono guardate.

La documentazione di Claude Code dice che gli hook vedono tutti gli strumenti integrati tranne uno, che non è `SendMessage`.
L'hook è stato provato da solo. In una sessione reale non si è ancora visto passare né un messaggio né un nome.

## Prima che finiscano i turni o il contesto

Al 70% del suo limite di turni (`orchestration.checkpointAt`) un subagente viene invitato a mettere per iscritto ciò che ha, come
handoff `partial`, e di nuovo due turni prima della fine se non l'ha fatto. Quando il contesto di un'esecuzione supera
l'80% della sua finestra (`orchestration.contextPressure.at`), le viene chiesto di scrivere un handoff, e finché non lo fa il gate
`context-checkpoint` rifiuta il suo passo successivo, qualunque sia: un comando, una modifica, una lettura, un lancio. Anche le
letture, perché riempiono lo spazio che resta.

- **Che cosa passa**: la scrittura dell'handoff, la chiusura con il resoconto, l'arresto di un'attività, una domanda a te, un messaggio.
- **Come si scrive**: con `blackboard_write`, oppure come file sulla blackboard per un agente che non ha quello strumento. Un file
  che non rispetta il contratto `handoff.v2` viene rifiutato, e il motivo dice che cosa non va. All'agente viene dato
  un nome che contiene un pezzo dell'id della sua esecuzione, per esempio `scout-d407ea1a-checkpoint`: due esecuzioni dello stesso
  agente nella stessa ondata non si sostituiscono a vicenda. Un handoff che sostituirebbe altro dal proprio checkpoint viene rifiutato.
- **Dopo**, ogni passo passa di nuovo, finché il contesto non è stato compattato e si è riempito un'altra volta.
- **Per cambiarlo**: `orchestration.contextPressure.checkpoint` parte da `required`. `advised` lascia la nota e non rifiuta nulla,
  `off` non dice nulla. Neanche `enforcement: warn` rifiuta.

Il gate controlla che un handoff sia stato scritto, non che sia completo. Gira prima di ogni chiamata a uno strumento e ogni
volta avvia un processo: circa 65 ms su un Mac carico, con una trascrizione di 20 MB (misurato il 31 dicembre 2026).

L'80% si riferisce all'intera finestra. Se imposti un limite più basso per la compattazione automatica, il contesto può
essere compattato prima di quel punto, e allora non viene detto nulla. Quando Claude Code non comunica la dimensione
della finestra, non viene misurato nulla.

`emberdoor orchestration report` stampa per ogni ondata quanti subagenti hanno lasciato lavoro su disco, quanti sono stati
fermati al loro limite e quanto lavoro interrotto è stato recuperato. Il lavoro conta come recuperato solo se il subagente, o uno
successivo, lo ha finito e se quando lanci il report il lavoro c'è tutto: ogni artefatto sulla blackboard, ogni commit su un branch.
Se di due commit uno è stato buttato, il report scrive «a part of its work: 1 of 2» e non lo conta come recuperato.

Un commit è del subagente solo se valgono tutte queste condizioni:

- non c'era quando il subagente è partito, e nemmeno il suo contenuto era su un altro branch;
- è stato fatto mentre girava un comando del subagente;
- git lo ha nominato nell'output di quel comando, oppure è stato fatto nel worktree creato per il subagente. Un commit soltanto
  scaricato da altri non conta.

Dopo un amend, uno squash o un rebase il report cerca il contenuto invece dell'id. Quando nessuno può saperlo, il report scrive «not
known» e lascia il subagente fuori dalla percentuale. Succede:

- con un `git commit --quiet` o un merge in una cartella usata anche da altri;
- quando viene fatto un commit nel checkout principale, o in un worktree non creato per un subagente, mentre gira un comando del
  subagente. Allora diventano «not known» anche i commit del subagente, perfino nel suo worktree. Con ondate in parallelo è normale;
- quando due commit hanno modificato lo stesso file e poi sono stati uniti in uno con uno squash;
- con un commit in un repository dentro questo;
- quando il worktree è stato rimosso prima che l'arresto fosse registrato.

Un caso non si vede affatto: un commit silenzioso in un repository altrove sul disco, o in un worktree che il subagente ha creato e
poi rimosso insieme al suo branch. In quel caso sembra che il subagente non abbia lasciato nulla.

## Cicli che hanno una fine

`emberdoor orchestration loop` conta le iterazioni di un lavoro ripetuto finché vale una condizione, e dà al ciclo una fine con un
nome: obiettivo raggiunto, rinuncia, fallimento o limite raggiunto. Il limite lo fissa chi avvia il ciclo. Se una riga
del suo registro non si può leggere, non viene concessa nessun'altra iterazione finché non la ripari, perché quella
riga può essere la fine del ciclo.

## La procedura, dall'inizio alla fine

1. **Richiama.** `memory_search` per le decisioni precedenti su quest'area. Un piano che contraddice
   una decisione registrata senza riconoscerlo è sbagliato per costruzione.
2. **Pianifica.** Carica un playbook o deriva le ondate. Scrivi `plan.v1` in
   `.emberdoor/blackboard/plan/orchestrator.json`.
3. **Assegna.** Un agente per compito, il più specifico disponibile, con i percorsi e un contratto
   di output. Non generare mai un agente il cui output non sai descrivere in anticipo: se non sai
   enunciarne il contratto, il compito non è ancora definito.
4. **Applica il gate.** Verifica che ogni artefatto sia valido. Rilancia quelli falliti, passando gli errori.
5. **Sintetizza.** Leggi i riassunti con `blackboard_read`, non con `full`. Scrivi tu la risposta.
   Dove due specialisti sono in disaccordo, dillo e di' quale è meglio supportato — non fare una
   media.
6. **Registra.** `memory_write` per ogni decisione, vincolo e rischio prodotto dall'esecuzione. È il
   passo che rende più economica l'esecuzione successiva, ed è quello che si salta più spesso.
