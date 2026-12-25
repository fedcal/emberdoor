---
title: Emberdoor e superpowers
description: "Un confronto requisito per requisito tra Emberdoor e superpowers 7.0.2: cosa Emberdoor fa oggi, cosa è pianificato con la sua milestone, cosa non è ripreso."
sidebar:
  order: 6
last_reviewed: "2026-12-08"
---

## Che cos'è questa pagina

Questa pagina confronta Emberdoor con [superpowers](https://github.com/obra/superpowers), un plugin con licenza MIT di Jesse Vincent che dà a un agente di programmazione un insieme di discipline ingegneristiche. Risponde a una sola domanda: Emberdoor ha assorbito ciò che fa superpowers, e a che punto è oggi ciascuna parte?

I fatti su superpowers vengono da due fonti. La prima è il plugin stesso, versione 7.0.2, letto il 2026-12-08 dalla cache locale dei plugin: tutti i quindici file `SKILL.md`, i file di supporto, `hooks/`, `scripts/`, `AGENTS.md`, `README.md` e `RELEASE-NOTES.md`. La seconda è l'analisi di parità in `docs/research/parity/superpowers.md`, di cui questa pagina riusa gli id dei requisiti e i verdetti. I fatti su Emberdoor vengono dai file indicati in ogni riga, elencati e letti nella stessa data.

:::note[Cambiato dopo questo conteggio]
La milestone M92 è stata pubblicata con la release 0.3.1. Nessun asset sotto `plugins/` nomina più una skill `superpowers:` (`grep -rn 'superpowers:' plugins | wc -l` ha stampato 0 il 2026-12-24) e Emberdoor non delega più a quel plugin. La release 0.3.5 contiene la prima parte di M93, il plugin in incubazione `emberdoor-workflow` con sette skill; M93 non è completa. Il resto della pagina è il confronto contato il 2026-12-08 e non è stato ricontato.
:::

## La risposta

Emberdoor ha adottato come propri tutti i requisiti funzionali di superpowers. L'analisi ha registrato quindici skill, 39 meccanismi e file di supporto, e 31 requisiti con id della forma `REQ-SP-nnn`. Ogni requisito ha una sola sede in `ROADMAP.md`: una milestone, oppure un rifiuto dichiarato. <!-- count-exempt -->

Gran parte di quel lavoro non è ancora costruita. Al 2026-12-08 tre delle quindici skill hanno una capacità di base in Emberdoor e nessuno dei 31 requisiti è soddisfatto per intero. Emberdoor delega ancora sei discipline a superpowers quando è installato, e 211 righe sotto `plugins/` nominano una skill `superpowers:`. La milestone M92 elimina quella delega e la milestone M93 rilascia le sostituzioni proprie. Nessuna delle due è iniziata. <!-- count-exempt -->

## Totali per stato

Contati il 2026-12-08. Rilancia i comandi per verificare le cifre.

| Che cosa si conta | In Emberdoor oggi | Pianificato | Non ripreso | Totale |
|---|---|---|---|---|
| Skill (capacità di base) | 3 | 12 | 0 | 15 |
| Meccanismi e file di supporto | 3 | 22 | 14 | 39 |
| Requisiti `REQ-SP-*` (soddisfatti per intero) | 0 | 29 | 2 | 31 |
| Plugin sorelle del marketplace | 0 | 1 | 8 | 9 |

```bash
grep -c '^| REQ-SP-' docs/requirements/parity-register.md                                              # 31
grep '^| REQ-SP-' docs/requirements/parity-register.md | awk -F'|' '{print $7}' | grep -c '^ M[0-9]'  # 29 pianificati
grep '^| REQ-SP-' docs/requirements/parity-register.md | awk -F'|' '{print $7}' | grep -c '§9'        # 2 non ripresi
grep -rn 'superpowers:' plugins | wc -l                                                              # 211
```

"In Emberdoor oggi" significa che in questo repository un file realizza la capacità. "Pianificato" significa che un id di milestone in `ROADMAP.md` la prevede e non c'è ancora codice rilasciato. Le cifre di skill e meccanismi vengono da `docs/research/parity/superpowers.md`, che conta le proprie tabelle con uno script. La riga delle plugin sorelle segue il registro: `episodic-memory` è rifiutato (REQ-SP-030) e `double-shot-latte` è pianificato (REQ-SP-020).

## Le quindici skill in dettaglio <!-- count-exempt -->

Ogni sottosezione dice che cosa la skill fa fare all'agente, quando scatta, che cosa è imposto da un meccanismo e che cosa è solo chiesto al modello. Poi riporta gli id dei requisiti di Emberdoor, che cosa esiste oggi in Emberdoor, che cosa è pianificato e che cosa si tiene o si perde oggi senza superpowers. I criteri di uscita delle milestone sono riassunti dalla sezione 5.14 di `ROADMAP.md`.

### brainstorming

**Che cosa fa.** L'agente decide prima se la richiesta dice già tutto ciò che conta. Se no, legge il progetto prima di chiedere qualunque cosa, poi apre con un messaggio di circa 200 parole che riformula la richiesta, riferisce ciò che ha trovato e pone una domanda sul motivo della richiesta. Alterna brevi ripetizioni di ciò che ha capito a ulteriori domande. Prima di scrivere qualcosa espone due o tre approcci reali in un messaggio a sé e ne raccomanda uno. Valuta la dimensione del lavoro, scrive un documento di design breve o completo con una parte Approcci e, per un progetto completo, manda un subagent nuovo a leggere il documento come lo leggerebbe chi lo realizza. Può proporre un compagno visivo nel browser per i mockup, e un esperimento usa e getta.

**Quando scatta.** La descrizione dice di usarla prima di qualunque lavoro creativo. Anche `using-superpowers` la richiede prima del plan mode.

**Imposto o chiesto.** Chiesto. Un blocco della skill dichiara un cancello rigido ("nulla si costruisce finché il design non è approvato"), ma è testo che il modello segue. Nessun hook lo controlla.

**Requisiti.** REQ-SP-011 (design prima del codice), REQ-SP-029 (compagno visivo).

**In Emberdoor oggi.** `plugins/emberdoor-pmo/skills/write-requirements/SKILL.md` raccoglie e registra i requisiti come artefatti `requirement.v1` con una checklist sull'ambiguità. Usa l'agente requirements-analyst. Non esiste un passaggio di approvazione del design prima del codice.

**Pianificato.** M93: una skill `shape-change`, un record `design.v1` e un gate di design in `guard-write`. I criteri di uscita richiedono che, con la disciplina di design a `gate`, una sessione di prova che modifica il sorgente prima di un `design.v1` approvato sia negata, e che la stessa sessione sotto la soglia di piccola modifica non lo sia. Il compagno visivo è REQ-SP-029 in M66.

**Differenza di meccanismo.** Oggi nessuna. Quando M93 sarà rilasciata, l'approvazione sarà un artefatto che un hook legge, non una riga della chat.

**Senza superpowers oggi.** Tieni la raccolta dei requisiti (`write-requirements`) e, per le flotte di ruoli, il file in quattro passi `plugins/emberdoor-business/skills/design-role-fleet/references/brainstorm-fallback.md`. Quel file chiede un intento in tre frasi, da tre a cinque non-obiettivi, al massimo cinque domande che cambiano il design e le assunzioni registrate. Perdi il confronto tra approcci, il controllo di chi realizza, il documento di design scritto e l'arresto prima di costruire.

### writing-plans

**Che cosa fa.** L'agente trasforma una specifica approvata in un piano per un ingegnere che non ha visto il codice. Il piano inizia con un'intestazione (obiettivo, architettura, percorso della specifica), una sezione Vincoli globali copiata dalla specifica e una sezione Focus di revisione che nomina le classi di input non coperte dai test. Ogni task elenca i suoi file, un blocco Interfacce (che cosa consuma e che cosa produce) e passi di una sola azione: scrivere il test che fallisce, eseguirlo, implementare, eseguirlo, fare commit. Poi l'agente esegue un'autorevisione in cinque parti: copertura della specifica, scansione dei passi, coerenza dei tipi, focus di revisione e proporzione. Salva il piano sotto `docs/superpowers/plans/` e chiede all'umano di scegliere l'esecuzione con subagent o in linea.

**Quando scatta.** Quando c'è una specifica per un lavoro a più passi, prima di toccare il codice. `brainstorming` passa il testimone a questa skill.

**Imposto o chiesto.** Chiesto. Il piano è Markdown.

**Requisiti.** REQ-SP-012 (piani come contratto validato).

**In Emberdoor oggi.** `plan.v1` (`plugins/emberdoor-core/schemas/plan.v1.schema.json`) descrive ondate, non task con interfacce e passi di test.

**Pianificato.** M93: una skill `write-plan`, un contratto `plan.v2` e `emberdoor plan lint`. I criteri di uscita richiedono che `plan lint` termini con codice 1 su un task senza passo di test e su un task che contraddice un fatto di decisione accettato, e con codice 0 su un piano di riferimento. `plan.v1` resta identico byte per byte.

**Differenza di meccanismo.** Pianificato: un piano è letto da un parser contro uno schema, mentre superpowers si affida alle intestazioni Markdown e all'autorevisione del modello.

**Senza superpowers oggi.** La sezione "planning and elicitation" di `plugins/emberdoor-quality/references/tdd-fallback.md` dice di organizzare il lavoro in ondate, ciascuna con un gate che un revisore può eseguire come comando e una soglia numerica, e di mettere per primo il passo più probabile a invalidare il piano. Perdi le interfacce dei task, l'elenco del focus di revisione e l'autorevisione strutturata.

### executing-plans

**Che cosa fa.** L'agente esegue il piano da sé, nella sessione corrente, senza un subagent per task. Crea uno spazio di lavoro per piano e un file di registro `progress.md`, cerca nel piano conflitti tra task che condividono interfacce e carica la skill test-first. Per ogni task esegue `task-start` per ottenere la scheda, lavora i passi in ordine, confronta l'esito di ogni comando con la riga `Expected:` del piano ed esegue `task-done`, che lancia i test e aggiunge la riga di completamento al registro solo se passano. Non si ferma tra un task e l'altro. Registra ogni decisione su un conflitto come riga `Ruling:`. Quattro situazioni lo fermano: un'operazione irreversibile, un'azione sensibile per la sicurezza, un effetto collaterale fuori dal worktree e un piano troppo rotto per essere seguito. Alla fine un revisore nuovo esamina l'intero branch, l'agente corregge i rilievi Critical e Important in un solo passaggio con un test che fallisce per ogni correzione ed elenca all'umano ogni decisione e ogni minore rinviato.

**Quando scatta.** Quando l'umano ha scelto l'esecuzione in linea, o l'ambiente non ha uno strumento per subagent.

**Imposto o chiesto.** In gran parte chiesto. Una parte è un meccanismo: lo script `task-done` scrive la riga di registro solo con un'esecuzione riuscita. Il modello deve comunque chiamarlo.

**Requisiti.** REQ-SP-013 (registro a macchina), REQ-SP-020 (esecutore con condizioni di arresto), REQ-SP-028 (le decisioni arrivano all'umano e alla memoria).

**In Emberdoor oggi.** Nulla. `plugins/emberdoor-core/workflows/feature-delivery.js` esegue ondate, non un registro di task.

**Pianificato.** M93: un workflow `execute-plan.js` e un registro reiniettato dopo la compattazione. I criteri di uscita richiedono che un'esecuzione di prova interrotta dopo due task riprenda dal terzo solo dal registro e che il registro non contenga alcuna voce per un task il cui controllo è fallito.

**Differenza di meccanismo.** Pianificato: il registro è scritto dal codice e riletto da un hook dopo la compattazione. In superpowers lo script esiste, ma è il modello a decidere di invocarlo.

**Senza superpowers oggi.** Perdi il registro, la scansione preliminare dei conflitti, le schede per task e il registro delle decisioni. Il file `plugins/emberdoor-quality/references/tdd-fallback.md` non ha un equivalente.

### test-driven-development

**Che cosa fa.** L'agente scrive un test che fallisce, lo esegue e legge l'errore per confermare che fallisce per il motivo atteso, scrive il codice minimo che lo fa passare, lo riesegue e poi rifattorizza con la suite verde. Il codice scritto prima del suo test viene cancellato e riscritto. La skill richiede di eseguire l'intera suite del progetto, non solo il nuovo test, e di riferire ogni errore che quell'esecuzione mostra. Un file di supporto, `writing-good-tests.md`, elenca regole per test onesti: nominare la modifica di produzione che farebbe fallire il test, verificare il comportamento e non i mock, tenere il codice solo di test fuori dalle classi di produzione.

**Quando scatta.** Qualunque funzionalità, correzione, refactoring o cambio di comportamento. Prototipi usa e getta, codice generato e configurazione sono eccezioni che l'agente discute con l'umano.

**Imposto o chiesto.** Chiesto.

**Requisiti.** REQ-SP-014 (gate sulle prove di test-first), REQ-SP-032 (controlli sulla qualità dei test).

**In Emberdoor oggi.** La sezione "Test-first, reduced" di `plugins/emberdoor-quality/references/tdd-fallback.md`: sei passi dal criterio di accettazione al refactoring, più una checklist. Il playbook `plugins/emberdoor-core/playbooks/feature-delivery.yaml` nomina un flag `tests_written_before_implementation`; nessun file `.js` o `.mjs` sotto `plugins/` lo legge.

**Pianificato.** M93 rilascia una skill `test-first` e M94 rilascia il gate. I criteri di uscita di M94 richiedono che, con la disciplina test-first a `gate`, una sessione riprodotta che scrive il sorgente prima di un'esecuzione di test fallita sia negata, che la riproduzione stampi il numero di falsi blocchi e che una correzione di prova il cui test non è mai fallito sia segnalata come "no fail-first proof".

**Differenza di meccanismo.** Pianificato: l'ordine (test scritto, esecuzione fallita, sorgente scritto, esecuzione riuscita) è letto dalla trascrizione da un hook.

**Senza superpowers oggi.** Tieni la checklist in sei passi. Perdi la regola del cancellare e ricominciare, le tabelle di razionalizzazioni, le regole sulla qualità dei test e qualunque imposizione.

### systematic-debugging

**Che cosa fa.** L'agente indaga prima di correggere. La fase 1 legge gli errori per intero, riproduce il guasto, controlla le modifiche recenti e, nei sistemi a più componenti, aggiunge un'uscita diagnostica a ogni confine per trovare dove i dati vanno storti. La fase 2 trova un esempio funzionante ed elenca ogni differenza. La fase 3 enuncia una sola ipotesi, la verifica con la modifica più piccola e, se fallisce, formula una nuova ipotesi invece di accumulare correzioni. La fase 4 scrive un test che fallisce, applica una sola correzione e la verifica. Dopo tre correzioni fallite l'agente si ferma e mette in discussione l'architettura. I file di supporto trattano il tracciamento all'indietro della causa radice, la difesa in profondità, l'attesa su condizioni e uno script che trova il test che inquina lo stato.

**Quando scatta.** Qualunque bug, test fallito o comportamento inatteso, prima di proporre una correzione e soprattutto sotto pressione di tempo.

**Imposto o chiesto.** Chiesto. Il limite di tre correzioni è contato dal modello.

**Requisiti.** REQ-SP-016.

**In Emberdoor oggi.** La sezione "Debugging without superpowers" di `plugins/emberdoor-quality/references/tdd-fallback.md`: sette passi (riprodurre, convinzione falsificabile, esperimento più economico, una modifica registrata in un file, bisezione, dimostrare la causa due volte, test di regressione prima della correzione). L'attesa su condizioni è coperta da `plugins/emberdoor-quality/skills/quarantine-flaky/SKILL.md` e da `plugins/emberdoor-quality/agents/e2e-engineer.md`.

**Pianificato.** M93: una skill `debug-root-cause`, un record `debug.v1` e un contatore di correzioni fallite. I criteri di uscita richiedono che, con la disciplina di debug a `gate`, il quarto tentativo dopo tre correzioni fallite sia fermato dall'hook e che esista un record `debug.v1` con almeno un'ipotesi.

**Differenza di meccanismo.** Pianificato: il contatore sta in un hook, non nella memoria del modello.

**Senza superpowers oggi.** Tieni il ciclo in sette passi. Perdi la guida alla strumentazione dei sistemi a più componenti, la fase di analisi dei modelli, l'arresto sull'architettura e i file di tracciamento e ricerca dell'inquinatore.

### verification-before-completion

**Che cosa fa.** Prima che l'agente dica che il lavoro è completo, corretto o superato, identifica il comando che prova l'affermazione, lo esegue per intero, legge l'output e il codice di uscita e solo allora enuncia l'affermazione con la prova. Una tabella associa le affermazioni a ciò che le prova (per esempio "la build riesce" richiede il comando di build, non un linter). La skill dice anche all'agente di controllare il successo riferito da un subagent confrontandolo con il diff del controllo versione.

**Quando scatta.** Prima di qualunque dichiarazione di successo, commit, pull request o consegna.

**Imposto o chiesto.** Chiesto.

**Requisiti.** REQ-SP-015.

**In Emberdoor oggi.** `plugins/emberdoor-core/hooks/stop-verify.mjs` è un hook Stop. Nella sessione principale rifiuta una frase di un breve elenco in inglese quando nel turno non è riuscito alcun controllo che conosce. Per ogni altra dichiarazione, su `Stop` e `SubagentStop`, ricostruisce una `receipt.v1` dalla trascrizione e da git, che dice `verified` solo quando un comando del tipo dichiarato è stato eseguito ed è riuscito dopo l'ultima modifica. La ricevuta non viene mostrata se `verify.warnings` è spento, e `verify.refuse: "claims"` rifiuta di più. Un comando che si limita a stampare o cercare (`echo`, `grep`, `git commit`) non conta, e un'esecuzione il cui risultato è marcato come errore non conta. Si ritira quando il progetto non è inizializzato o l'impostazione è spenta. La pagina del gate è [verify-before-claiming](/it/reference/gates/verify-before-claiming/). La checklist "Verification before claiming completion, reduced" è in `plugins/emberdoor-quality/references/tdd-fallback.md`.

**Pianificato.** Una skill `verify-completion`. Il gate a ricevute di M94 è nel codice; con `verify.refuse: "claims"` blocca anche un'esecuzione di solo lint accanto a "all tests pass" e una dichiarazione non provata di un subagent a `SubagentStop`, che per impostazione predefinita sono soltanto scritte nella ricevuta.

**Differenza di meccanismo.** È l'unica differenza che esiste oggi nel codice: un hook controlla l'affermazione, mentre superpowers chiede al modello di seguire una skill. L'hook chiede una ricevuta di verifica: un comando del tipo dichiarato, letto per intero, eseguito nel progetto dopo l'ultima modifica, terminato, con un output che non contraddice il successo, sulla sessione principale e sui subagenti. Non giudica se i test coprono la modifica.

**Senza superpowers oggi.** Tieni l'hook e la checklist in sei punti. Perdi la tabella affermazione-prova e l'elenco delle razionalizzazioni.

### requesting-code-review

**Che cosa fa.** Dopo un task o prima del merge, l'agente ottiene gli hash dei commit di base e di testa, poi invia un subagent revisore nuovo con un file di prompt compilato con una descrizione, i requisiti e i due hash. Il revisore restituisce i punti di forza, i problemi classificati Critical, Important e Minor e una valutazione. L'agente corregge subito i Critical, corregge gli Important prima di proseguire, annota i Minor e può contestare con prove.

**Quando scatta.** Dopo ogni task nello sviluppo con subagent, dopo una funzionalità importante, prima del merge sul branch principale.

**Imposto o chiesto.** Chiesto.

**Requisiti.** REQ-SP-017 (revisore generale da un pacchetto con intervallo vincolato), REQ-SP-018 (disposizioni).

**In Emberdoor oggi.** Solo revisori di dominio: l'agente `appsec-reviewer` (`plugins/emberdoor-dev/agents/appsec-reviewer.md`) e la skill `security-review` (`plugins/emberdoor-dev/skills/security-review/SKILL.md`). Non esiste un revisore generale di conformità alla specifica e qualità del codice.

**Pianificato.** M93: una skill `request-review` e un agente generale `code-reviewer` che lavora da un pacchetto di revisione con intervallo vincolato. I criteri di uscita richiedono un contratto `review.v2` e che un `review.v2` con un rilievo senza disposizione faccia fallire `finish-branch`.

**Differenza di meccanismo.** Pianificato: il pacchetto di revisione è costruito dal codice con un intervallo di commit fisso e i rilievi sono record strutturati.

**Senza superpowers oggi.** La tabella in `tdd-fallback.md` nomina le skill di revisione come quelle delegate e il file non contiene una procedura di revisione ridotta. Tieni i revisori di sicurezza. Perdi un passaggio di revisione generale.

### receiving-code-review

**Che cosa fa.** L'agente legge tutto il commento, riformula ogni voce, la confronta con il codice e poi decide: implementare, chiedere o contestare con motivi tecnici. Chiede su ogni voce poco chiara prima di implementarne una qualsiasi, perché le voci possono essere collegate. Non apre con elogi o ringraziamenti. Quando un revisore chiede una funzionalità "fatta bene", cerca con grep un uso reale e può proporre di rimuoverla. Implementa una voce alla volta in un ordine fissato (bloccanti, semplici, complesse) e prova ciascuna.

**Quando scatta.** Quando arriva un commento di revisione, prima di agire.

**Imposto o chiesto.** Chiesto.

**Requisiti.** REQ-SP-018.

**In Emberdoor oggi.** Nulla.

**Pianificato.** M93: una skill `receive-review` e una disposizione registrata per ogni rilievo: accettato, respinto con prove o rinviato. Un rilievo non può essere scartato in silenzio.

**Differenza di meccanismo.** Pianificato: la disposizione è un campo che il passo finale controlla.

**Senza superpowers oggi.** Perdi l'intera procedura.

### using-git-worktrees

**Che cosa fa.** L'agente controlla prima se è già in un worktree collegato e, in tal caso, non ne crea un altro. Altrimenti chiede il consenso, poi usa lo strumento nativo dell'ambiente se esiste. Solo in sua assenza esegue `git worktree add`, scegliendo `.worktrees/` o `worktrees/`, verificando che la directory sia ignorata e, se non lo è, facendo commit di una voce in `.gitignore`. Poi esegue la preparazione del progetto e un'esecuzione di base dei test e ne riferisce l'esito.

**Quando scatta.** Prima di un lavoro su una funzionalità che richiede isolamento e prima di eseguire un piano.

**Imposto o chiesto.** Chiesto.

**Requisiti.** REQ-SP-022; REQ-ORCH-002 per il controllo dell'isolamento registrato.

**In Emberdoor oggi.** Gli agenti che scrivono file dichiarano `isolation: worktree` e il runtime crea il worktree ([`AUTHORING.md`](https://github.com/fedcal/emberdoor/blob/main/AUTHORING.md) sezione 8). La sezione sull'isolamento di `plugins/emberdoor-core/skills/orchestrate/SKILL.md` spiega quando usarlo. Emberdoor non esegue i test di base alla creazione.

**Pianificato.** M101: prova di isolamento registrata ed esecuzione dei test di base. I criteri di uscita richiedono che un agente avviato con `isolation: worktree` che scrive fuori dal proprio worktree sia segnalato con entrambi i percorsi. È accaduto il 2026-12-08.

**Differenza di meccanismo.** Pianificato: un hook rileva una scrittura fuori dal worktree. Superpowers si affida al controllo dell'agente stesso.

**Senza superpowers oggi.** Tieni l'isolamento in worktree degli agenti. Perdi il passaggio di consenso, il controllo della directory ignorata e l'esecuzione di base.

### subagent-driven-development

**Che cosa fa.** L'agente avvia un subagent implementatore nuovo per task e un revisore di task dopo ciascuno, poi una revisione dell'intero branch alla fine. Tiene uno spazio di lavoro per piano con un registro, esegue una scansione preliminare dei conflitti, non si ferma mai tra un task e l'altro e registra le decisioni. Ogni task ha un ciclo di correzione di al massimo cinque round: i primi tre riprendono l'implementatore originale, i round quattro e cinque usano un implementatore nuovo su un modello più capace. La scelta del modello segue il task: un modello economico per i task meccanici, uno capace per la revisione. I rilievi Minor vanno nel registro e non entrano mai nel ciclo.

**Quando scatta.** Esecuzione di un piano con task indipendenti nella sessione corrente.

**Imposto o chiesto.** In gran parte chiesto. Gli script di supporto (`sdd-workspace`, `task-brief`, `review-package`) sono meccanismi che il modello sceglie di chiamare. Il limite di cinque round è prosa, e le note di rilascio riportano una sessione che l'ha perso dopo la compattazione ed è arrivata a 18 round.

**Requisiti.** REQ-SP-019 (cicli limitati), REQ-SP-020 (esecutore).

**In Emberdoor oggi.** `plugins/emberdoor-core/workflows/feature-delivery.js` esegue ondate di agenti con un'ondata di revisione. Non ha un ciclo di revisione per task.

**Pianificato.** M93: `execute-plan.js` con implementatore e revisore per task, un ciclo di correzione limitato con salita di livello del modello e aggiudicazione registrata. I criteri di uscita richiedono che un ciclo di correzione si fermi al limite di round configurato e scriva un record di aggiudicazione.

**Differenza di meccanismo.** Pianificato: il limite è codice. In superpowers 7.0.2 è una regola in prosa dentro una skill che l'ambiente tronca dopo la compattazione.

**Senza superpowers oggi.** Tieni la consegna a ondate e l'isolamento in worktree per chi scrive. Perdi i cicli di revisione a livello di task.

### dispatching-parallel-agents

**Che cosa fa.** Per due o più problemi indipendenti, come file di test che falliscono per motivi non collegati, l'agente scrive un prompt mirato per problema (ambito, obiettivo, vincoli, output atteso), emette tutti gli invii in una sola risposta così che girino in parallelo, poi legge ogni sintesi, controlla i conflitti ed esegue la suite completa. Non usa lo schema quando i guasti sono collegati o condividono stato.

**Quando scatta.** Due o più task indipendenti senza stato condiviso.

**Imposto o chiesto.** Chiesto.

**Requisiti.** REQ-SP-021.

**In Emberdoor oggi.** `plugins/emberdoor-core/skills/orchestrate/SKILL.md` e `plugins/emberdoor-core/workflows/feature-delivery.js` (che usa `parallel`). L'orchestrazione è una funzionalità di primo piano di Emberdoor.

**Pianificato.** M101: una ripartizione i cui insiemi di file dichiarati si sovrappongono è rifiutata o segnalata, con i file nominati.

**Differenza di meccanismo.** Pianificato: la sovrapposizione è calcolata dagli insiemi di file dichiarati, non giudicata dal modello.

**Senza superpowers oggi.** Per lo schema di base non si perde nulla. Emberdoor lo possiede.

### finishing-a-development-branch

**Che cosa fa.** A lavoro completo l'agente esegue la suite completa e si ferma se fallisce. Rileva se è in un checkout normale, in un worktree con branch nominato o in un HEAD staccato, conferma il branch di base e offre esattamente tre opzioni: merge locale, push e apertura di una pull request, oppure tenere il branch. Per un merge locale riesegue i test sul risultato unito prima di pulire. Scartare il lavoro avviene solo se lo chiede l'umano, dopo una conferma digitata.

**Quando scatta.** L'implementazione è completa e i test passano.

**Imposto o chiesto.** Chiesto.

**Requisiti.** REQ-SP-023.

**In Emberdoor oggi.** Il runbook `publish-release` (`.foundry/runbooks/publish-release.md`) copre i rilasci, non la chiusura di un branch. `plugins/emberdoor-core/hooks/guard-bash.mjs` blocca il force-push (`git-push-force`) e il reset hard remoto (`git-reset-hard-remote`).

**Pianificato.** M93: una skill `finish-branch` e una regola di `guard-bash`. La decisione è fissa e con prove: rilievi aperti 0, risultato unito verde, decisioni elencate. Un `review.v2` con un rilievo senza disposizione fa fallire `finish-branch`.

**Differenza di meccanismo.** Pianificato: il passo finale legge i record di revisione e i risultati dei test. Oggi esistono solo i gate sui comandi distruttivi.

**Senza superpowers oggi.** Tieni i gate sui comandi distruttivi. Perdi il menu, il test sul risultato unito e la procedura di pulizia.

### writing-skills

**Che cosa fa.** L'agente tratta una skill come codice da collaudare. Esegue prima uno scenario di pressione con un subagent senza la skill, per registrare il guasto e le scuse che l'agente adduce. Scrive la skill minima che risponde a quelle scuse, riesegue lo scenario e chiude le nuove scappatoie. Prima degli scenari completi collauda la formulazione con micro-test: un campione a contesto nuovo per chiamata, un controllo senza l'indicazione, cinque o più ripetizioni per variante e ogni corrispondenza segnalata letta a mano. Classifica il guasto di base prima di scegliere la forma: una regola saltata riceve un divieto più una tabella di razionalizzazioni, un output di forma sbagliata riceve una ricetta positiva, un elemento omesso riceve un campo obbligatorio. Una descrizione dice solo quando usare la skill, mai quale sia il suo flusso, perché un modello che legge un riassunto del flusso segue il riassunto. I diversi tipi di skill (disciplina, tecnica, schema, riferimento) si collaudano in modo diverso. I file di supporto trattano i principi di persuasione, il rafforzamento, le convenzioni dei diagrammi di flusso e le migliori pratiche pubblicate da Anthropic.

**Quando scatta.** Creazione o modifica di una skill.

**Imposto o chiesto.** Chiesto, con test automatici di dimensione e struttura nel repository di superpowers.

**Requisiti.** REQ-SP-024 (test di pressione), REQ-SP-025 (razionalizzazioni come dati).

**In Emberdoor oggi.** `AUTHORING.md` e `scripts/validate-assets.mjs` controllano la struttura, non il comportamento. La regola di Emberdoor sulle descrizioni è l'opposto di quella di superpowers: `AUTHORING.md` chiede che dica che cosa fa l'asset e quando usarlo.

**Pianificato.** M93: almeno tre scenari di pressione per asset di disciplina sotto `evals/assets/`, con hash fissato, e un tetto di byte che il validatore stampa. M103 verifica se le descrizioni basate solo sul quando aiutano sugli asset di Emberdoor prima di cambiare qualunque regola.

**Differenza di meccanismo.** Pianificato: le prove di comportamento stanno nel repository e sono controllate in CI. L'elenco delle razionalizzazioni è un file di dati usato da asset e gate.

**Senza superpowers oggi.** Non perdi nulla a runtime. Questa skill interessa chi scrive skill.

### using-superpowers

**Che cosa fa.** Stabilisce la regola per cui, se c'è anche solo l'uno per cento di probabilità che una skill si applichi, l'agente deve invocarla prima di qualunque risposta, domande di chiarimento comprese, ed elenca dodici scuse che indicano che l'agente si sta razionalizzando. Le skill di processo (brainstorming, debug) vengono prima di quelle di implementazione. I subagent hanno l'istruzione di ignorarla. Le istruzioni dell'utente prevalgono.

**Quando scatta.** A ogni avvio di sessione. Il file `hooks/hooks.json` del plugin registra un hook `SessionStart` per `startup`, `clear` e `compact`, e `hooks/session-start` incorpora il testo di questa skill nel contesto iniettato.

**Imposto o chiesto.** L'iniezione è un meccanismo. Ciò che inietta è una regola che al modello è chiesto di seguire.

**Requisiti.** REQ-SP-010 (instradamento iniettato, con budget e misurato), REQ-SP-027 (impostazioni nel file di configurazione di Emberdoor).

**In Emberdoor oggi.** `plugins/emberdoor-core/hooks/session-start.mjs` inietta uno stato compatto del progetto e l'elenco dei runbook. Non inietta l'instradamento delle discipline. `plugins/emberdoor-core/hooks/prompt-context.mjs` esiste ed è dove M93 aggiunge l'instradamento.

**Pianificato.** M93. I criteri di uscita richiedono che su un corpus di instradamento versionato il controllo stampi precisione e richiamo con i denominatori, che il testo iniettato sia identico byte per byte in due esecuzioni e che `emberdoor doctor` stampi una matrice delle discipline.

**Differenza di meccanismo.** Pianificato: l'instradamento è iniettato a ogni prompt, con un budget di token, un testo stabile per la cache dei prompt e un tasso di riuscita misurato, e non è inviato ai subagent.

**Senza superpowers oggi.** Perdi il promemoria a ogni sessione di cercare una skill. Le skill di Emberdoor si trovano attraverso le loro descrizioni.

### diagnosing-superpowers

**Che cosa fa.** Quando una sessione è andata male, l'agente intervista l'umano finché il problema diventa un'affermazione (quale sessione, che cosa si aspettava, che cosa è successo, che cosa è osservabile), individua le trascrizioni su disco e avvia un analista per dimensione (cronologia delle skill, aderenza al piano, lavoro ripetuto, inciampi, prove di qualità, conflitti di richiesta, costo e tempo). Ogni rilievo deve citare `path:line`. Scrive un rapporto, può cercare corrispondenze tra le issue di GitHub e costruisce un pacchetto ripulito solo su richiesta.

**Quando scatta.** Una sessione di superpowers è andata male e l'umano vuole capire perché.

**Imposto o chiesto.** Chiesto. La regola della citazione e i passi di oscuramento sono prompt per il modello e per i suoi subagent.

**Requisiti.** REQ-SP-026.

**In Emberdoor oggi.** Nessun equivalente. La skill `token-budget` (`plugins/emberdoor-core/skills/token-budget/SKILL.md`) misura solo il costo.

**Pianificato.** M100: una skill `diagnose-session`. Il criterio di uscita richiede che su una trascrizione di prova citi la riga di ogni affermazione e che il suo output non contenga segreti della prova.

**Differenza di meccanismo.** Pianificato: oscuramento tramite lista di consentiti, collaudato su una prova. L'apertura di issue non è mai automatica.

**Senza superpowers oggi.** Perdi la diagnosi di sessione. La misura del costo resta.

## I 39 meccanismi

L'analisi ha censito hook, script, test, forme per gli ambienti e file di politica. Ogni riga dà il verdetto e il motivo come li riporta il registro. Ogni riga è stata verificata il 2026-12-08 sui file di superpowers 7.0.2: il file nominato è stato aperto in `hooks/`, `scripts/`, `tests/`, `docs/`, `skills/`, `.opencode/`, `.pi/` o `.hermes-plugin/`, oppure in `AGENTS.md`, `README.md` e `RELEASE-NOTES.md`, e ne è stato confermato il comportamento. Dove la fonte differiva dalla formulazione del registro, la riga qui sopra dice che cosa fa la fonte. Gli id di riga da M1 a M39 sono quelli dell'analisi, scritti con prefisso a lettera solo dentro questa tabella.

| Riga | Meccanismo | Verdetto | Motivo o sede |
|---|---|---|---|
| M1 | `hooks/session-start` inietta la skill di avvio | Pianificato | REQ-SP-010, M93. Emberdoor inietta l'instradamento, con budget e misurato. |
| M2 | Lanciatore poliglotta `hooks/run-hook.cmd` | Non ripreso | Gli hook di Emberdoor sono comandi Node con argomenti (`plugins/emberdoor-core/hooks/hooks.json`), quindi un solo comando gira su tre sistemi operativi. |
| M3 | Una sola forma di output JSON per ambiente (`hooks/session-start` si ramifica sulle variabili d'ambiente per Cursor, Claude Code, Muse, Copilot CLI e altri) | Non ripreso | Emberdoor è pensato per Claude Code (decisione rinviata D24). La lezione, emettere esattamente una forma, è conservata in REQ-SP-031 (M105). |
| M4 | `hooks-cursor.json` | Non ripreso | Cursor è un altro ambiente; stesso rinvio. |
| M5 | `executing-plans/scripts/task-start` | Pianificato | REQ-SP-013, M93. |
| M6 | `executing-plans/scripts/task-done` | Pianificato | REQ-SP-013, M93: il registro è scritto solo con un controllo verde. |
| M7 | `sdd-repo` | Pianificato | REQ-SP-013, M93, nella libreria standard di Node. |
| M8 | `sdd-workspace` | Pianificato | REQ-SP-013, M93: spazio di lavoro per piano con marcatore di proprietà. |
| M9 | `task-brief` | Pianificato | REQ-SP-012 e REQ-SP-013, M93: Emberdoor legge un contratto, non intestazioni Markdown. |
| M10 | `review-package` | Pianificato | REQ-SP-017, M93: file di diff con intervallo vincolato. |
| M11 | File di prompt di implementatore, revisore di task, ri-revisione e code-reviewer | Pianificato | REQ-SP-017, 019, 020, M93, come agenti di Emberdoor. |
| M12 | Riferimenti SDD (ciclo di correzione, preflight, raggruppamento, ripresa, cannot-verify, gestione dei rapporti, revisione finale) | Pianificato | REQ-SP-019 e REQ-SP-020, M93. |
| M13 | Scelta del modello per ruolo, per invio, con salita di livello | Pianificato | REQ-SP-019 e REQ-SP-020, M93, sopra il registro dei modelli della milestone M68, che controlla il modello dichiarato di ogni agente ma non sceglie per invio. |
| M14 | `brainstorming/builder-check-prompt.md` | Pianificato | REQ-SP-011, M93. |
| M15 | Server del compagno visivo e helper | Pianificato | REQ-SP-029, M66, dopo il gate della Track V. |
| M16 | `root-cause-tracing.md`, `defense-in-depth.md` | Pianificato | REQ-SP-016, M93. |
| M17 | `condition-based-waiting.md` ed esempio | In Emberdoor oggi | `plugins/emberdoor-quality/skills/quarantine-flaky/SKILL.md` e `plugins/emberdoor-quality/agents/e2e-engineer.md` (attese basate sullo stato, niente sleep). |
| M18 | `find-polluter.sh` | Pianificato | REQ-SP-016, M93, come bisettore in Node. |
| M19 | `writing-good-tests.md` | Pianificato | REQ-SP-014 e REQ-SP-032, M93 e M94. |
| M20 | Riferimenti sul collaudo delle skill (test con subagent, rafforzamento, test su CLAUDE.md) | Pianificato | REQ-SP-024 e REQ-SP-025, M93. |
| M21 | `persuasion-principles.md` | Non ripreso | Il pilastro di Emberdoor è meccanismi prima dei prompt. I contrappesi alle razionalizzazioni derivano da dati osservati (REQ-SP-025). |
| M22 | `anthropic-best-practices.md` (guida di terzi inclusa) | Non ripreso | `AUTHORING.md` vieta contenuti di terzi inclusi. Emberdoor cita, non copia. |
| M23 | `discovery.md` (descrizioni basate solo sul quando) | Pianificato | M103: verificato prima sugli asset di Emberdoor, perché la regola di Emberdoor è l'opposto. |
| M24 | `flowcharts.md`, convenzioni Graphviz, `render-graphs.js` | Non ripreso | Richiede Graphviz, una dipendenza esterna. Il kernel non ne ha. |
| M25 | `tests/skill-size` (taglio a 20.000 caratteri) | Pianificato | REQ-SP-024, M93: un tetto di byte nel validatore. |
| M26 | `tests/skill-layout` | Pianificato | REQ-SP-024, M93. |
| M27 | `tests/explicit-skill-requests` | Pianificato | REQ-SP-010, M93: valutazione di accettazione dell'instradamento. |
| M28 | Harness di valutazione esterno (`superpowers-evals`, clonato in `evals/`; `docs/testing.md` descrive sessioni reali guidate via tmux) | In Emberdoor oggi | `evals/outcome/` e `evals/lateral-strike/`. REQ-SP-024 aggiunge scenari per asset. |
| M29 | `docs/porting-to-a-new-harness.md` | Non ripreso | Il multi-ambiente è rinviato (D24). REQ-SP-031 mantiene gli asset pronti al porting. |
| M30 | Politica di contributo di `AGENTS.md` per le pull request scritte da agenti | Pianificato | REQ-SP-033, M92. |
| M31 | `bump-version.sh` e `.version-bump.json` (una sola versione su dodici campi di manifest, con un audit di deriva) | In Emberdoor oggi | `plugins/emberdoor-oss/skills/version-bump/SKILL.md` e i controlli di deriva delle versioni. |
| M32 | `lint-shell.sh` | Non ripreso | Emberdoor non include script di shell (`AUTHORING.md` sezione 0, regola 5: libreria standard di Node). |
| M33 | Script di pacchettizzazione per Codex | Non ripreso | Codex è un altro ambiente; rinviato (D24). |
| M34 | `render-antigravity-logo.sh` | Non ripreso | Branding del marketplace, e richiede `rsvg-convert`. |
| M35 | Iniettore in-process per OpenCode | Non ripreso | Rinviato (D24). Lezione conservata in REQ-SP-010: il testo di instradamento deve raggiungere anche le richieste di compattazione. |
| M36 | Estensione pi | Non ripreso | Rinviato (D24). Lezione conservata in REQ-SP-010: il testo iniettato deve essere stabile byte per byte perché la cache dei prompt non sia riscritta. |
| M37 | Plugin Hermes | Non ripreso | Rinviato (D24). Lezione conservata in REQ-SP-010: i subagent non ricevono il testo di instradamento. |
| M38 | Riferimenti di mappatura degli strumenti per altri sei ambienti | Non ripreso | Rinviato (D24). REQ-SP-031 mantiene il testo delle skill in un vocabolario di azioni. |
| M39 | File di caso, rapporto, issue e pacchetto di `diagnosing-superpowers`, e `references/github-issues.md` | Pianificato | REQ-SP-026, M100. L'apertura di issue è facoltativa. |

Conteggio di questa tabella da comando: 3 in Emberdoor oggi (M17, M28, M31), 22 pianificati, 14 non ripresi.

```bash
grep -c '^| M\([1-9]\|[12][0-9]\|3[0-9]\) ' site/src/content/docs/it/project/emberdoor-and-superpowers.md
```

## Iniezione all'avvio, tecnica anti-salto e pacchettizzazione per gli ambienti

**Iniezione all'avvio.** Il plugin registra un solo hook `SessionStart` che gira su `startup`, `clear` e `compact`. Lo script legge `skills/using-superpowers/SKILL.md` e lo restituisce come contesto aggiuntivo, così la regola "cerca prima una skill" è nel contesto dal primo turno. Il `session-start.mjs` di Emberdoor inietta stato del progetto e runbook. L'instradamento è pianificato in M93 (REQ-SP-010).

**Tecnica anti-salto.** Le skill portano tabelle di scuse con le relative confutazioni ("testerò dopo", "solo questa volta") e l'istruzione che la lettera di una regola e il suo spirito coincidono. Emberdoor prevede di tenere le confutazioni in un unico file di dati usato sia dagli asset sia dai gate (REQ-SP-025, M93), così che un gate e una skill citino lo stesso elenco.

**Pacchettizzazione per più ambienti.** Il README della 7.0.2 elenca l'installazione per Claude Code, Antigravity, l'app e la CLI di Codex, Cursor, Devin CLI, Factory Droid, Gemini CLI, GitHub Copilot CLI, Grok Build CLI, Kimi Code, OpenCode, Pi, Qwen Code, Hermes Agent e Muse. Emberdoor è pensato solo per Claude Code. La milestone M105 decide sulla base di prove se cambiarlo e intanto conserva le lezioni (REQ-SP-031).

## Plugin sorelle

Nella cache del `superpowers-marketplace` sono presenti in locale due plugin: `superpowers` ed `episodic-memory`. Le altre otto sono state lette il 2026-12-08 dai loro repository pubblici, prendendo l'URL di ciascun repository dal manifest del marketplace in `~/.claude/plugins/marketplaces/superpowers-marketplace/.claude-plugin/marketplace.json`. Per ciascuna sono stati scaricati il README, il manifest del plugin e l'elenco dei file con un nome di client generico, senza inviare dati personali. Ogni scaricamento è riuscito. I verdetti sono quelli del registro, riformulati con ciò che dicono le fonti. <!-- count-exempt -->

**`episodic-memory` 1.6.0 (letto per intero in locale, MIT, stesso autore).** Indicizza le conversazioni passate di Claude Code, Codex, Cursor, opencode e Oh My Pi in un archivio locale ricercabile, esegue una sincronizzazione in background da un hook `SessionStart` su `startup`, `resume` e `clear`, espone strumenti di ricerca e lettura via MCP e include una skill `remembering-conversations` e un agente `search-conversations`. Verdetto: non ripreso così com'è (REQ-SP-030). Dipende da moduli nativi e modelli di embedding, che il kernel di Emberdoor non ammette, e la lettura delle trascrizioni grezze aggiunge una superficie di privacy che la sezione 9 della roadmap registra come scambio rinviato deliberatamente. Il richiamo sui record curati di Emberdoor è pianificato a parte in M102.

**`superpowers-chrome` (https://github.com/obra/superpowers-chrome, scaricato il 2026-12-08).** Il manifest del repository dice versione 3.3.0 mentre il marketplace elenca 3.0.5. La descrizione del manifest lo definisce beta e provato molto poco. Offre il controllo diretto del browser tramite il Chrome DevTools Protocol in due modalità: una skill `browsing` con uno strumento a riga di comando di 17 comandi e un server MCP con un solo strumento `use_browser`. Il README dichiara zero dipendenze. Include anche un agente `browser-user`. Verdetto: non ripreso. L'automazione del browser è fuori dall'ambito delle discipline, e Claude-in-Chrome e Playwright sono già disponibili.

**`elements-of-style` (https://github.com/obra/the-elements-of-style, scaricato il 2026-12-08).** Versione 1.0.0, licenza Public Domain nel manifest. Impacchetta il testo di William Strunk del 1918: una skill `writing-clearly-and-concisely` che elenca le regole a colpo d'occhio e il riferimento completo, che il README stima in circa 12.000 token e apre solo mentre si scrive o si modifica. Verdetto: non ripreso. L'agente `technical-writer` porta lo stile editoriale proprio di Emberdoor, e lo stile della prosa non è una lacuna di disciplina.

**`superpowers-lab` (https://github.com/obra/superpowers-lab, scaricato il 2026-12-08).** Versione 0.5.0, MIT. Il README definisce le skill sperimentali e ancora in affinamento. Sono `finding-duplicate-functions` (un controllo in due fasi: estrazione delle funzioni, poi raggruppamento basato su modello delle funzioni con lo stesso intento), `mcp-cli` (usare server MCP su richiesta tramite uno strumento a riga di comando), `using-tmux-for-interactive-commands` e `windows-vm`. Verdetto: non ripreso. Le skill sono sperimentali, nessuna è una disciplina e l'analisi segna il plugin per un nuovo controllo in una versione successiva.

**`superpowers-developing-for-claude-code` (https://github.com/obra/superpowers-developing-for-claude-code, scaricato il 2026-12-08).** Versione 0.3.1. Il suo README descrive una skill `working-with-claude-code` con 42 file di documentazione copiati dalla documentazione ufficiale e uno script di aggiornamento automatico, e una skill `developing-claude-code-plugins` con flussi per costruire plugin, più plugin di esempio. Verdetto: non ripreso. `AUTHORING.md` e la skill `design-agent-tools` sono gli equivalenti propri, e `AUTHORING.md` vieta contenuti di terzi inclusi nel repository.

**`superpowers-dev` (il branch `dev` di https://github.com/obra/superpowers, scaricato il 2026-12-08).** La voce del marketplace punta allo stesso repository con `ref` impostato a `dev`. Alla data di scaricamento i manifest di `dev` e `main` riportavano entrambi la versione 7.0.2 e la testa del branch `dev` era il commit `d3fd711`. Verdetto: non ripreso. È un canale di distribuzione, non una capacità.

**`claude-session-driver` (https://github.com/obra/claude-session-driver, scaricato il 2026-12-08).** Versione 4.0.1, MIT. Una sessione controllore avvia sessioni lavoratrici in tmux tramite uno strumento a riga di comando chiamato `csd`, assegna a ciascuna un task e legge i loro eventi di ciclo di vita da un file JSONL. Il README nomina Claude Code, Codex e Pi come lavoratori supportati e dice che i lavoratori girano con i permessi aggirati e che gli eventi sono di sola osservazione, quindi il plugin non filtra le chiamate agli strumenti. Verdetto: non ripreso. Emberdoor orchestra con subagent e workflow, e i lavoratori a livello di processo sono un affare dell'ambiente. L'analisi lo segna per un nuovo controllo.

**`private-journal-mcp` (https://github.com/obra/private-journal-mcp, scaricato il 2026-12-08).** Versione 2.0.2, MIT. Un server MCP per tenere un diario in più sezioni, con le note di progetto nel progetto e quelle personali nella directory home, più una ricerca semantica su embedding locali calcolati con una libreria transformers e senza chiamate esterne. Verdetto: non ripreso. Si sovrappone alla memoria governata, e gli embedding locali richiedono dipendenze a runtime che il kernel non ammette.

**`double-shot-latte` (https://github.com/obra/double-shot-latte, scaricato il 2026-12-08).** Versione 1.2.0, MIT. Un hook Stop intercetta il tentativo dell'agente di fermarsi e un'istanza separata di Claude giudica, dal contesto recente, se il lavoro debba proseguire. Richiede Claude Code e `jq`. Verdetto: pianificato. REQ-SP-020 in M93 offre un'esecuzione continua con condizioni di arresto deterministiche invece di una decisione giudicata da un modello.

## Dove Emberdoor delega oggi

Contato il 2026-12-08 su `plugins/`. M92 deve sostituire ognuna di queste righe, e il suo criterio di uscita è che il conteggio arrivi a 0.

```bash
grep -rn 'superpowers:' plugins | wc -l                       # 211 righe
grep -rl 'superpowers:' plugins | wc -l                       # 132 file
grep -rl 'superpowers' plugins | wc -l                        # 144 file nominano superpowers in qualunque forma
grep -rno 'superpowers:[a-z-]*' plugins | wc -l               # 213 occorrenze (alcune righe nominano due skill) <!-- count-exempt -->
```

Per plugin di Emberdoor:

| Plugin | Righe | File | Percorsi rappresentativi |
|---|---|---|---|
| `emberdoor-dev` | 54 | 33 | `plugins/emberdoor-dev/agents/fastapi-engineer.md`, `plugins/emberdoor-dev/agents/domain-modeler.md` |
| `emberdoor-quality` | 33 | 12 | `plugins/emberdoor-quality/agents/test-strategist.md`, `plugins/emberdoor-quality/references/tdd-fallback.md` |
| `emberdoor-growth` | 26 | 13 | `plugins/emberdoor-growth/agents/audience-builder.md`, `plugins/emberdoor-growth/agents/launch-strategist.md` |
| `emberdoor-pmo` | 16 | 9 | `plugins/emberdoor-pmo/agents/risk-manager.md`, `plugins/emberdoor-pmo/skills/roadmap/SKILL.md` |
| `emberdoor-ops` | 14 | 12 | `plugins/emberdoor-ops/agents/cloud-architect.md`, `plugins/emberdoor-ops/skills/containerise/SKILL.md` |
| `emberdoor-economics` | 13 | 9 | `plugins/emberdoor-economics/agents/business-case-analyst.md`, `plugins/emberdoor-economics/skills/ai-spend-report/SKILL.md` |
| `emberdoor-data` | 13 | 8 | `plugins/emberdoor-data/agents/mlops-engineer.md`, `plugins/emberdoor-data/agents/model-evaluator.md` |
| `emberdoor-ai` | 12 | 8 | `plugins/emberdoor-ai/agents/llm-evaluator.md`, `plugins/emberdoor-ai/skills/build-rag-pipeline/SKILL.md` |
| `emberdoor-oss` | 11 | 9 | `plugins/emberdoor-oss/agents/community-manager.md`, `plugins/emberdoor-oss/agents/governance-architect.md` |
| `emberdoor-research` | 10 | 10 | `plugins/emberdoor-research/agents/technical-writer.md`, `plugins/emberdoor-research/agents/domain-researcher.md` |
| `emberdoor-business` | 5 | 5 | `plugins/emberdoor-business/agents/evidence-grader.md`, `plugins/emberdoor-business/skills/design-role-fleet/SKILL.md` |
| `emberdoor-legal` | 2 | 2 | `plugins/emberdoor-legal/agents/privacy-engineer.md`, `plugins/emberdoor-legal/agents/compliance-engine.md` |
| `emberdoor-core` | 2 | 2 | `plugins/emberdoor-core/workflows/feature-delivery.js`, `plugins/emberdoor-core/test/outcome-judge.test.mjs` |
| Totale | 211 | 132 | |

Per skill di superpowers:

| Skill nominata | Occorrenze | File | Percorsi rappresentativi | Sostituzione in Emberdoor |
|---|---|---|---|---|
| `superpowers:verification-before-completion` | 64 | 64 | `plugins/emberdoor-economics/agents/business-case-analyst.md`, `plugins/emberdoor-economics/skills/ai-spend-report/SKILL.md` | `verify-completion`, M94 |
| `superpowers:brainstorming` | 46 | 43 | `plugins/emberdoor-economics/skills/business-plan/SKILL.md`, `plugins/emberdoor-economics/agents/cost-engineer.md` | `shape-change`, M93 |
| `superpowers:systematic-debugging` | 39 | 34 | `plugins/emberdoor-ops/agents/container-engineer.md`, `plugins/emberdoor-ops/agents/kubernetes-engineer.md` | `debug-root-cause`, M93 |
| `superpowers:test-driven-development` | 27 | 24 | `plugins/emberdoor-core/workflows/feature-delivery.js`, `plugins/emberdoor-dev/agents/angular-engineer.md` | `test-first`, M93 e M94 |
| `superpowers:writing-plans` | 24 | 23 | `plugins/emberdoor-ops/skills/provision-environment/SKILL.md`, `plugins/emberdoor-dev/agents/identity-engineer.md` | `write-plan`, M93 |
| `superpowers:requesting-code-review` | 11 | 11 | `plugins/emberdoor-dev/agents/appsec-reviewer.md`, `plugins/emberdoor-ops/agents/iac-engineer.md` | `request-review`, M93 |
| `superpowers:receiving-code-review` | 1 | 1 | `plugins/emberdoor-quality/references/tdd-fallback.md` | `receive-review`, M93 |
| `superpowers:` senza nome di skill | 1 | 1 | `plugins/emberdoor-quality/references/tdd-fallback.md` (il comando di rilevamento stampa "superpowers: not installed") | non serve |

Per tipo di file, i 132 file sono 66 file di agenti, 63 file di skill, 1 file di riferimento (`tdd-fallback.md`), 1 workflow (`feature-delivery.js`) e 1 test. Altre settanta righe nominano superpowers senza la forma con i due punti, per esempio in prosa. La regola del validatore che M92 aggiunge fallisce su `superpowers:` sotto `plugins/` e tiene un elenco decrescente dei punti ancora ammessi.

## Come Emberdoor migliora ciascun requisito

Ogni riga lega un requisito al testo della sezione 4 di `docs/research/parity/superpowers.md` e dice se il miglioramento esiste oggi nel codice. "Pianificato" porta sempre l'id della milestone.

| Id | Miglioramento rispetto a ciò che fa superpowers | Nel codice oggi? |
|---|---|---|
| REQ-SP-001 | I testi che governano i contributori dicono che Emberdoor possiede le proprie discipline, invece di dichiarare una dipendenza. | Pianificato, M92 |
| REQ-SP-002 | Nessun asset nomina una skill `superpowers:` e il validatore fallisce se lo fa. | Pianificato, M92 |
| REQ-SP-003 | I due file di ripiego sono cancellati quando esistono le skill proprie, quindi non resta alcun percorso ridotto. | Pianificato, M92 |
| REQ-SP-004 | La valutazione di esito confronta Emberdoor con e senza se stesso, non Emberdoor più superpowers. | Pianificato, M84 |
| REQ-SP-005 | Rifiutato: nessun rilevamento della convivenza (D28). | Non ripreso |
| REQ-SP-006 | Sito, README e NOTICE descrivono Emberdoor come autosufficiente. | Pianificato, M92 |
| REQ-SP-010 | Il testo di instradamento è iniettato a ogni prompt, con budget di token, stabile byte per byte, misurato per precisione e richiamo e non inviato ai subagent. | Pianificato, M93 |
| REQ-SP-011 | L'approvazione del design è un record validato che un hook legge, non una riga di chat. | Pianificato, M93 |
| REQ-SP-012 | Un piano è letto e controllato contro `plan.v2`, quindi un piano malformato fallisce prima dell'esecuzione. | Pianificato, M93 |
| REQ-SP-013 | Il registro di esecuzione è scritto a macchina e reiniettato dopo la compattazione. | Pianificato, M93 |
| REQ-SP-014 | L'ordine test-first è letto dalla trascrizione da un gate, e il suo numero di falsi blocchi è stampato. | Pianificato, M94 |
| REQ-SP-015 | Un'affermazione di completamento richiede una ricevuta: il tipo giusto di comando, riuscito, avviato dopo l'ultima modifica, subagent coperti. Il gate Stop di base esiste oggi nel codice. | Gate di base nel codice oggi (`plugins/emberdoor-core/hooks/stop-verify.mjs`); anche le ricevute; ogni dichiarazione non provata è rifiutata solo con `verify.refuse: "claims"`; M94 non è finita |
| REQ-SP-016 | Le ipotesi sono registrate e l'arresto dopo N correzioni fallite è contato da un hook. | Pianificato, M93 |
| REQ-SP-017 | Un solo revisore copre specifica e qualità da un pacchetto di revisione con intervallo di commit fisso. | Pianificato, M93 |
| REQ-SP-018 | Ogni rilievo finisce come accettato, respinto con prove o rinviato. | Pianificato, M93 |
| REQ-SP-019 | I cicli di correzione hanno un limite nel codice, salgono di livello di modello e finiscono in un'aggiudicazione registrata. | Pianificato, M93 |
| REQ-SP-020 | L'esecutore di piani ha revisione per task e condizioni di arresto deterministiche. | Pianificato, M93 |
| REQ-SP-021 | Gli insiemi di file sovrapposti in una ripartizione parallela sono rifiutati o segnalati, con i file nominati. La ripartizione in sé esiste oggi nel codice. | Ripartizione nel codice oggi (`plugins/emberdoor-core/skills/orchestrate/SKILL.md`); controllo di sovrapposizione pianificato, M101 |
| REQ-SP-022 | La creazione di un worktree registra la prova di isolamento e un'esecuzione dei test di base. L'isolamento in sé esiste oggi nel codice. | Isolamento nel codice oggi (`AUTHORING.md` sezione 8); prova pianificata, M101 |
| REQ-SP-023 | La chiusura è una decisione fissa con prove: rilievi aperti 0, risultato unito verde, decisioni elencate. | Pianificato, M93 |
| REQ-SP-024 | Ogni asset di disciplina esce con scenari di pressione a hash fissato, eseguiti in CI. | Pianificato, M93 |
| REQ-SP-025 | Le confutazioni delle razionalizzazioni sono un unico file di dati condiviso da asset e gate. | Pianificato, M93 |
| REQ-SP-026 | La diagnosi di sessione cita le prove, oscura tramite lista di consentiti e non apre mai issue in automatico. | Pianificato, M100 |
| REQ-SP-027 | Tutte le impostazioni di disciplina stanno sotto una sola chiave del file di configurazione di Emberdoor, con profili. | Pianificato, M93 |
| REQ-SP-028 | Le decisioni prese a nome dell'umano gli sono elencate e scritte in memoria. | Pianificato, M93 |
| REQ-SP-029 | Un compagno visivo che riusa lo schema del server dell'ufficio. | Pianificato, M66 |
| REQ-SP-030 | Rifiutato per motivi di privacy. | Non ripreso |
| REQ-SP-031 | Gli asset di disciplina usano un lessico neutro rispetto all'ambiente, così un porting futuro costa poco. | Pianificato, M105 |
| REQ-SP-032 | I controlli sulla qualità dei test (asserzioni speculari, asserzioni sui mock) alimentano il gate test-first. | Pianificato, M94 |
| REQ-SP-033 | `CONTRIBUTING.md` riceve una politica per le pull request scritte da agenti. | Pianificato, M92 |
| REQ-SP-034 | I limiti pubblicati dicono che cosa le discipline non possono imporre. | Pianificato, M89 |

Gli id da 007 a 009 non sono mai stati emessi dall'analisi.

## Che cosa ha Emberdoor che superpowers non ha

Questi elementi esistono oggi nel repository. Sono un ambito diverso, non l'affermazione che un plugin sia migliore.

- **Gate come hook.** Gli hook di guardia di Emberdoor (`plugins/emberdoor-core/hooks/guard-bash.mjs`, `plugins/emberdoor-core/hooks/guard-write.mjs`, `plugins/emberdoor-core/hooks/stop-verify.mjs`) negano un'azione nel codice invece di chiedere al modello di astenersi. Ogni gate ha una pagina di riferimento. Parti dal [riferimento dei gate](/it/reference/gates/) e dalla [pagina concettuale sui gate](/it/concepts/gates/).
- **Memoria governata.** I fatti sono salvati con un tipo e uno stato, indicizzati per primi e recuperati su richiesta. Vedi [memoria](/it/concepts/memory/).
- **Contratti tra agenti.** I passaggi di consegne sono artefatti validati, non testo libero. Vedi [contratti](/it/concepts/contracts/).
- **Plugin verticali.** Emberdoor include plugin per qualità, operazioni, aspetti legali, economia e altre aree che superpowers non copre.

## Che cosa non è ripreso, e perché

- **REQ-SP-005, convivenza.** Il maintainer ha deciso che Emberdoor non rileva, non collauda e non si configura attorno a un superpowers installato (decisione D28 della roadmap).
- **REQ-SP-030, richiamo delle trascrizioni.** Leggere le trascrizioni grezze aggiunge una superficie di privacy. La sezione 9 della roadmap lo registra come scambio rinviato deliberatamente, da rivedere dopo un modello delle minacce.
- **Pacchettizzazione multi-ambiente, nove meccanismi (M2, M3, M4, M29, M33, M35, M36, M37, M38).** Emberdoor è pensato per Claude Code (D24). REQ-SP-031 mantiene portabile il lessico.
- **M21, principi di persuasione.** La regola di Emberdoor è meccanismi prima dei prompt, quindi i contrappesi derivano da dati osservati.
- **M22, guida di terzi copiata.** `AUTHORING.md` vieta contenuti di terzi inclusi nel repository.
- **M24, diagrammi di flusso Graphviz.** Richiedono una dipendenza esterna, e il kernel non ne ha.
- **M32, lint degli script di shell.** Emberdoor non include script di shell.
- **M34, resa del logo.** È branding del marketplace, non una capacità.
- **Otto plugin sorelle.** Ogni motivo è nella sezione sulle plugin sorelle qui sopra. <!-- count-exempt -->

## Prove e misure

Nessuno dei due progetti ha pubblicato una misura di esito che questa pagina possa citare per dire che uno è migliore.

- **superpowers.** Il `README.md` della 7.0.2 nomina un harness di valutazione esterno, `superpowers-evals`, per i test sul comportamento delle skill e non contiene alcun confronto degli esiti dei task con e senza il plugin. `RELEASE-NOTES.md` registra incidenti osservati che hanno guidato modifiche, come una sessione in cui lo sviluppo con subagent ha perso il limite di cinque round dopo la compattazione ed è arrivato a 18 round di correzione. Il README di `episodic-memory` porta una testimonianza scritta da un modello, che non è una misura.
- **Emberdoor.** `evals/outcome/README.md` dichiara lo stato senza giri di parole: progettata, non eseguita. Nessun braccio è stato eseguito, non esiste alcun risultato e dal contenuto di quella directory non si può trarre alcuna affermazione sull'effetto di Emberdoor sugli esiti dei task. La milestone M84 pianifica l'esecuzione e dice che la risposta può essere "nel rumore" o "peggiore". I gate di Emberdoor citati in questa pagina sono meccanismi che esistono; se migliorino gli esiti non è stato misurato.

Questa pagina confronta quindi meccanismi e requisiti, non risultati.

## Usare Emberdoor oggi senza superpowers

Emberdoor rileva superpowers a runtime. Quando è installato, gli asset di qualità gli delegano il lavoro. Quando manca, seguono checklist ridotte e dicono quale percorso hanno preso. Esistono due file di ripiego:

- `plugins/emberdoor-quality/references/tdd-fallback.md`. Contiene una tabella di delega e quattro procedure ridotte: test-first (sei passi e una checklist), debug (sette passi), verifica prima di dichiarare il completamento (sei controlli, con una consegna `partial` quando uno fallisce) e pianificazione e raccolta dei requisiti (domande con esempio concreto, criteri given/when/then, ondate con gate eseguibili). È più sottile delle skill di superpowers e lo dichiara.
- `plugins/emberdoor-business/skills/design-role-fleet/references/brainstorm-fallback.md`. Contiene una procedura in quattro passi per fissare l'intento prima di disegnare una flotta di ruoli: tre frasi di intento, da tre a cinque non-obiettivi, al massimo cinque domande che cambiano il design e le assunzioni registrate. Non sostituisce una sessione completa di brainstorming, e il rapporto della skill lo dice.

Mantieni memoria, contratti, ogni gate, orchestrazione, isolamento in worktree per gli agenti e ogni verticale. Perdi la profondità dei metodi completi di test-first e debug, l'arresto per l'approvazione del design, i piani per task con interfacce, il registro di esecuzione, i cicli di revisione e la diagnosi di sessione, finché non saranno rilasciate le milestone indicate sopra. Le [FAQ](/it/project/faq/) rispondono alla stessa domanda in breve.

## Milestone nominate in questa pagina

Ogni id di milestone qui sotto è stato controllato in `ROADMAP.md` il 2026-12-08: l'id esiste e la descrizione corrisponde al titolo. L'ultima colonna conta le caselle spuntate rispetto a tutte le caselle della sua sezione.

| Id | Titolo in `ROADMAP.md` | Caselle spuntate |
|---|---|---|
| M66 | Agent office | 0 di 13 |
| M68 | Registro dei modelli e politica di instradamento | 6 di 8 |
| M84 | Valutazione di esito su circa 50 voci, eseguita | 0 di 16 |
| M89 | Limiti pubblicati | 0 di 6 |
| M92 | Indipendenza da superpowers | 0 di 7 |
| M93 | Pipeline di discipline di proprietà di Emberdoor | 0 di 11 |
| M94 | Ricevute di verifica e gate di completamento consapevole dello stack | 3 di 8 (2026-12-24) |
| M100 | Telemetria dei gate e costo a runtime, misurati | 0 di 10 |
| M101 | Orchestrazione che si ferma in sicurezza: budget, punti di controllo, motivi di arresto, recupero | 0 di 8 |
| M102 | Apprendimento dentro l'unico modello di memoria, e memoria che resta veloce | 0 di 6 |
| M103 | Gate di qualità del catalogo: test di attivazione, collisioni, freschezza | 0 di 8 |
| M105 | Harness pilota e decisione sulla portabilità | 0 di 4 |

```bash
for m in 66 68 84 89 92 93 94 100 101 102 103 105; do
  awk -v m="#### M$m " 'index($0,m)==1{f=1;print;next} f&&/^#### /{exit} f{ if($0 ~ /^- \[x\]/)t++; if($0 ~ /^- \[[ x]\]/)a++ } END{print "   ticked/total:", t+0 "/" a+0}' ROADMAP.md
done
```

Solo M68 è iniziata, ed è per questo che questa pagina la cita come un registro esistente che controlla il modello dichiarato di ogni agente. Ogni altra milestone qui è non iniziata.

## Versioni confrontate

| Voce | Valore |
|---|---|
| superpowers | 7.0.2, letto il 2026-12-08 dalla cache locale dei plugin. `package.json`, `.claude-plugin/plugin.json` e `gemini-extension.json` riportano ciascuno `7.0.2`, e la prima intestazione di `RELEASE-NOTES.md` è `v7.0.2 (2026-11-03)`. Nessun hash di commit è verificabile: la cache non contiene la cronologia git, quindi la stringa di versione e quell'intestazione sono gli unici riferimenti. |
| Licenza di superpowers | MIT, autore Jesse Vincent. Nessun codice di superpowers è copiato in Emberdoor e `NOTICE` riporta l'attribuzione. |
| Marketplace | `superpowers-marketplace`, versione dei metadati 1.0.13 |
| `episodic-memory` | 1.6.0, letto il 2026-12-08 dalla cache locale |
| Altre otto plugin sorelle | Lette dai loro repository pubblici il 2026-12-08, come elencato nella sezione sulle plugin sorelle. Il repository di `superpowers-chrome` riporta 3.3.0 dove il marketplace elenca 3.0.5; gli altri manifest coincidono con l'elenco. | <!-- count-exempt -->
| Emberdoor | `main` alla versione 0.2.10 il 2026-12-08 |
| Fonte dei requisiti | `docs/research/parity/superpowers.md` e `docs/requirements/parity-register.md` |
| Fonte della mappatura | `ROADMAP.md` sezione 5.14 |

Una versione successiva di superpowers può aggiungere capacità che questo confronto non copre.
