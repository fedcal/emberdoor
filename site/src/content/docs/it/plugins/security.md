---
title: emberdoor-security
description: "Sicurezza operativa difensiva: la coda degli allarmi, il triage delle vulnerabilità, il registro di un incidente e il permesso per un test attivo."
sidebar:
  order: 11
last_reviewed: "2026-12-24"
---

`emberdoor-security` è `incubating` e spento di default. Contiene la coda degli allarmi, il triage delle
vulnerabilità segnalate, il registro di un incidente, il permesso per un test attivo con un gate che lo legge, e i registri di un
reparto di sicurezza. Non contiene strumenti offensivi né exploit.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-security@emberdoor
/plugin enable emberdoor-security@emberdoor
```
<!-- gen:enable:end -->

## Smistare gli allarmi

Esegui `/emberdoor-security:triage-alerts` con gli allarmi che hai salvato o incollato. Ogni allarme finisce come
`true-positive`, `benign-true-positive`, `false-positive`, `duplicate` o `escalated`, con una riga che dice cosa è
stato guardato.

Prima scegli tre limiti sotto `security.alertQueue` nella configurazione del progetto: `maxOpenAgeHours`,
`maxFalsePositives` ed `escalationMaxHours`. Non esiste un valore predefinito. Poi:

```bash
emberdoor.mjs register check alert-queue
```

| Rilievo | Significato |
|---|---|
| `open-too-long` | nessun esito entro il tuo limite |
| `disposed-without-evidence` | chiuso senza nulla che dica perché |
| `rule-needs-tuning` | la stessa regola è stata un falso positivo più volte del tuo limite, senza una modifica registrata |
| `escalation-incomplete` | manca chi lo ha in carico, cosa è coinvolto, cosa è stato raccolto o cosa non è stato fatto |
| `escalation-unanswered` | inoltrato da più tempo del tuo limite, senza scheda di incidente e non chiuso |

Il controllo esce con 0 se è pulito, 1 con rilievi e 2 quando non può misurare.

Per ogni controllo di questo plugin: quando una esecuzione ha sia segnalazioni sia qualcosa che non ha potuto misurare, esce con 2 e le segnalazioni vengono comunque stampate.

## Smistare le vulnerabilità segnalate

Il rapporto di uno scanner o l'avviso di un fornitore elenca molte voci. `/emberdoor-security:triage-vulnerabilities` mette
ciascuna in uno di tre gruppi: raggiungibile, nessuno lo sa ancora, non raggiungibile. L'ultimo chiede una prova, un
motivo e un giorno in cui guardare di nuovo; se la prova non c'è più o il giorno è passato, la riga conta come "nessuno lo
sa ancora".

Riguarda macchine, pacchetti del sistema operativo e apparati di confine. Le dipendenze del tuo codice spettano
all'agente `supply-chain-guardian` di `emberdoor-dev`.

Scarichi tu due elenchi pubblici e registri ogni copia, con l'ultimo giorno in cui ti fidi, nel registro
`vulnerability-snapshots`. Nulla viene scaricato al posto tuo:

- [KEV](https://www.cisa.gov/known-exploited-vulnerabilities-catalog), il catalogo CISA delle vulnerabilità già
  sfruttate, in JSON;
- [EPSS](https://www.first.org/epss/data), la stima di FIRST della probabilità di sfruttamento nei prossimi 30 giorni, in
  CSV. Conserva il file `.csv.gz` così com'è: se è tagliato non si apre, mentre un testo tagliato sembra solo un elenco
  più corto.

Conta la data scritta dentro ogni elenco, non il giorno in cui l'hai scaricato. Un elenco più vecchio di 7 giorni dà il
codice 2, qualunque ultimo giorno tu abbia registrato. Cambi il limite con `maxKevAgeDays` e `maxEpssAgeDays` sotto
`security.vulnerabilityLists`; la risposta stampa il limite in uso. Quando CISA non pubblica nulla
per più di 7 giorni, anche una copia scaricata oggi dà 2: alza il limite se lo accetti.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/triage-vulnerabilities.mjs"
```

| Codice | Significato |
|---|---|
| `0` | ogni riga ha una risposta con una prova, oppure una persona e un giorno per trovarla |
| `1` | rilievi, per esempio `answer-without-evidence`, `nobody-has-it`, `exploited-and-nobody-looked` |
| `2` | non misurabile: nessuna riga, oppure un elenco assente, troppo vecchio, senza data, tagliato o illeggibile |

L'ordine segue lo sfruttamento noto, l'esposizione pubblica e la probabilità EPSS; una riga senza punteggio EPSS sta prima
di quelle che lo hanno. Ogni riga dice se la macchina è esposta al pubblico, anche quando la risposta è "non
raggiungibile": su una macchina esposta leggi quella risposta due volte. Il punteggio CVSS è scritto con il suo
suffisso (`CVSS-B` quando non ne ha) e non cambia né l'ordine né la gravità: la gravità la scrive una persona, che dice su
che cosa si basa. Con `--json` ottieni anche un `finding.v1` per ogni riga raggiungibile ancora aperta.

## Tenere il registro di un incidente

`/emberdoor-security:record-incident` scrive mentre le persone agiscono: quando si è visto il primo segno e quando una
persona ha saputo, chi guida, una cronologia di fatti con la loro fonte, le decisioni con un nome e un motivo, le prove con
il loro `sha256` e le mani per cui sono passate, e chi va avvisato. Non cambia nessun sistema e non invia nulla.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-incident.mjs" --incident inc-1
```

| Codice | Significato |
|---|---|
| `0` | nulla da guardare in ciò che è registrato. Stampa quanto manca per ogni notifica |
| `1` | rilievi, elencati qui sotto |
| `2` | non misurabile: manca un registro, un limite, il file dei giorni di chiusura o il momento in cui qualcuno ha saputo, oppure una data non può essere giusta. Le scadenze sono stampate lo stesso |

| Rilievo | Significato |
|---|---|
| `gap-in-timeline` | oltre il tuo limite senza nulla di registrato, dal primo segno alla chiusura o a adesso |
| `evidence-without-hash`, `evidence-changed` | nessuna impronta, oppure una copia che non ce l'ha più |
| `custody-broken` | qualcuno ha trattato una prova mentre l'aveva un'altra persona |
| `erased-before-saved` | un riavvio, una reinstallazione o una cancellazione prima di salvare memoria e processi |
| `not-judged-by-a-person` | nessuno ha detto se una notifica è dovuta. Stampa quando finirebbe il suo termine |
| `deadline-missed`, `sent-late` | termine passato senza invio, oppure invio in ritardo senza un motivo |
| `later-than-the-text` | `dueBy` è più tardi del momento contato dalla legge. Vale quello più vicino finché una persona non decide |

Scegli due valori sotto `security.incidents` nella configurazione del progetto, nessuno ha un valore predefinito:
`maxTimelineGapMinutes` e `regimes`, le regole che potrebbero riguardarti:

| Valore | Termini | Letti il 24 dicembre 2026 in |
|---|---|---|
| `gdpr` | 72 ore da quando se ne viene a conoscenza, all'autorità di controllo; senza ingiustificato ritardo alle persone interessate, quando il rischio per loro è probabilmente elevato, e al titolare, quando tratti i dati per conto di altri | [Regolamento (UE) 2016/679, articoli 33 e 34](http://publications.europa.eu/resource/celex/32016R0679) |
| `nis2` | da quando se ne viene a conoscenza, 24 ore per il preallarme e 72 ore per la notifica; un mese dopo la notifica per la relazione finale. Se quel giorno l'incidente è ancora in corso: una relazione sui progressi entro quel giorno, e la relazione finale entro un mese dalla gestione dell'incidente | [Direttiva (UE) 2022/2555, articolo 23, paragrafo 4](http://publications.europa.eu/resource/celex/32022L2555) |
| `sec` | quattro giorni lavorativi da quando l'incidente è giudicato rilevante, contati a New York e con la fine alle 17:30 di lì. Richiede `businessHolidays`, un file con i giorni di chiusura dell'ufficio | [Form 8-K, General Instruction B.1](https://www.sec.gov/files/form8-k.pdf) e la [pagina della SEC sulle date di deposito](https://www.sec.gov/submit-filings/filer-support-resources/how-do-i-guides/determine-status-my-filing) |
| `none` | nessuna regola potrebbe riguardarti | |

Un termine si conta dal momento stesso, nel fuso orario della regola: scrivere lo stesso momento in UTC o nella tua ora dà
la stessa scadenza. Un mese senza un fuso orario noto prende il primo giorno in cui può cadere. Ogni invio chiude solo un
obbligo del suo tipo. Un invio con una data precedente al momento da cui si conta, o di oltre 300 giorni dopo, dà il codice 2.
Lo stesso vale per un `dueBy` di oltre 300 giorni dopo che qualcuno ha saputo: l'errore più probabile è l'anno sbagliato.

Il controllo calcola e non decide mai. Se un termine vale lo giudica una persona, con un avvocato quando serve. Le leggi
nazionali non sono state lette: un altro momento, fissato da una legge, un contratto o un assicuratore, va in `dueBy` con
la sua fonte.

Se hai già una procedura scritta per gli incidenti, controlla che salvi la memoria prima di un passo che la cancella, come
una reinstallazione, un riavvio o una nuova immagine del disco. L'ordine segue
[RFC 3227, sezioni 2.1 e 2.2](https://www.rfc-editor.org/rfc/rfc3227.txt):

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-ir-runbook.mjs" runbooks/incident.md
```

`0` significa che la memoria è salvata per prima o che nulla la cancella, `1` indica ogni passo che la cancella troppo
presto, `2` significa che nessun passo è stato riconosciuto, che un passo dice entrambe le cose o che il file non si è potuto
leggere. Conosce parole inglesi e non sa di quale macchina parla un passo.

Per vedere passare un incidente intero prima di averne uno, esegui la prova da una copia del repository. È inventata, dal
primo segno alla relazione finale, e stampa che cosa risponde il controllo a ogni passo:

```bash
REHEARSAL=show node --test plugins/emberdoor-security/test/incident-rehearsal.test.mjs
```

Finché l'incidente può essere in corso, non riavviare e non reinstallare una macchina: cancella ciò che mostra chi c'è
stato ([RFC 3227](https://www.rfc-editor.org/rfc/rfc3227.txt), sezioni 2.1 e 2.2). La revisione successiva è
`/emberdoor-quality:postmortem`.

## Registrare il permesso per un test attivo

Prima che qualcuno prepari una scansione o un penetration test, esegui `/emberdoor-security:authorise-security-test`. Copia
il documento firmato nel registro `test-authorisations` e il test previsto in `security-tests`, poi li confronta:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-test-authorisation.mjs" --test test-1
```

| Codice | Significato |
|---|---|
| `0` | il permesso copre questo test. Stampa, anche con `--json`, quando fermarsi, chi chiamare e che cosa è vietato |
| `1` | non coperto, con tutti i motivi |
| `2` | non si può dire: nessun permesso, nessun test previsto, un file illeggibile, o un dubbio che solo il responsabile può sciogliere. Non è un permesso |

Un test è coperto solo se vale tutto questo:

- il permesso è in vigore e non è stato ritirato, qui o in un'altra riga per lo stesso documento. Un ritiro senza
  `sha256` ritira ogni riga di quel file;
- la sua finestra dura al massimo 366 giorni (una più lunga dà il codice 2), non è finita e l'intero test sta dentro la finestra, i giorni e gli orari consentiti del luogo;
- il file firmato esiste e ha lo `sha256` registrato;
- l'attività è una di quelle che il documento nomina;
- ogni bersaglio sta dentro qualcosa scritto nel perimetro e non tocca nulla di ciò che ne è escluso;
- sono registrati il responsabile dei sistemi, chi conduce il test e il contatto di emergenza, con la regola che ferma il
  test e, per i sistemi ospitati, che cosa ha detto il fornitore.

I bersagli sono indirizzi, blocchi, nomi di host completi o indirizzi web. Ciò che si può leggere in due modi dà il codice
2: un carattere jolly, un intervallo come `192.0.2.1-20`, un host scritto come numero, un percorso con `..`, un fuso orario
come `BST` invece di `Europe/London`. Un'esclusione comincia con ciò che è:

| Esclusione | Che cosa tiene fuori |
|---|---|
| `host:pay.example.com` | quel nome e i nomi sotto di esso |
| `address:192.0.2.10` | quell'indirizzo |
| `range:192.0.2.8/29` | il blocco |
| `path:/payments` | quel percorso su qualunque bersaglio web |
| `path:https://shop.example.com/payments` | quel percorso su quell'host |

I nomi non vengono mai risolti. Quando un bersaglio è un nome e un'esclusione è un indirizzo, o uno è in versione 4 e
l'altro in versione 6, il controllo risponde 2 finché la risposta del responsabile non è registrata in `addresses`, per
esempio `shop.example.com = 192.0.2.3`, con chi l'ha data. Le risposte vengono seguite dall'una all'altra, quindi una
macchina esclusa resta esclusa anche sotto gli altri suoi nomi e indirizzi. Due nomi diversi contano come due sistemi, con
una nota: chiedi al responsabile quando potrebbero essere la stessa macchina.

Un'esclusione vince ovunque sia scritta, anche in un'altra riga dello stesso documento. Le parole di `prohibited` possono
rifiutare un bersaglio e non ne approvano mai uno:

- un bersaglio nominato lì è rifiutato;
- ogni altro sistema, intervallo, modello di nome o percorso nominato lì dà il codice 2, a meno che sia anche in
  `outOfScope` e la frase si legga in un solo modo. "198.51.100.5 to 198.51.100.9" non lo fa: scrivi un intervallo come
  blocchi in `outOfScope`;
- un nome di una sola parola o una descrizione, come "il server di staging" o "i primi otto indirizzi", non vengono riconosciuti. La frase la legge una persona, e viene
  stampata con ogni risposta pulita.

L'ora è quella del tuo computer e non c'è un'opzione per giudicare in un altro momento.

Il controllo parte quando lo chiami tu o la skill. Non dice
che la firma è autentica, che chi ha firmato ne aveva il diritto o che un test è lecito: il documento lo legge una
persona, e un avvocato quando serve.

Questi registri nominano persone e dicono dove i sistemi sono deboli: tieni `.emberdoor/registers/` fuori da git, come
spiega [Registri](/it/reference/registers/).

## Il gate sui test attivi

Il gate fa parte del kernel, `emberdoor-core`: funziona anche con questo plugin spento. Il suo hook legge ogni comando di shell della sessione. Un comando che avvia un programma di test conosciuto è rifiutato, a
meno che un test pianificato, coperto dal suo permesso, sia iniziato, non sia finito e contenga ogni bersaglio del comando. Ogni esecuzione
coperta è scritta in `.emberdoor/audit/actions.jsonl` con l'id del permesso. La riga contiene solo le parole del programma di test, con `***` al
posto di una password, di un cookie, di un'intestazione o di un valore in un indirizzo web.

Giudica ciò che un comando esegue, non ciò che nomina:

1. Trova il programma avviato davvero, dietro gli intermediari che conosce, come `sudo`, `timeout`, `docker run` o `npx`.
2. Un testo passato a qualcosa che lo esegue, come `sh -c`, `ssh host "…"` o una pipe verso una shell, è letto allo stesso modo. Lo è
   anche l'input di una shell o di un interprete aperti senza un comando, pure da `sudo -s`, `su`, `wsl`, `docker run -i` o `ssh host`. Una variabile è
   letta quando lo stesso comando le dà il valore una volta sola. Un testo che non si può leggere è rifiutato se il comando nomina un programma
   di test.
3. Un nome che è solo un file, un argomento o un testo non è un motivo per rifiutare: `pytest -k nmap -x` e `npx eslint src/nmap --fix` passano.

Per un programma di test, ciò che il gate non riesce a leggere è rifiutato: un'opzione che non conosce, una variabile, bersagli presi da un file,
uno script di `nmap` fuori dal suo breve elenco, e un'esecuzione dopo `sleep`, `at` o `watch`. Ogni
esecuzione di `nuclei` chiede un permesso per `exploitation`, qualunque cosa selezioni, a meno che non aggiorni solo se stesso (`nuclei -update-templates`): la sua documentazione, letta il 31 dicembre 2026
([esecuzione](https://docs.projectdiscovery.io/opensource/nuclei/running), [FAQ](https://docs.projectdiscovery.io/opensource/nuclei/faq)), non definisce innocuo
nessun tag, livello di gravità o cartella di modelli. Quindi un cliente che permette solo di guardare non può essere servito con `nuclei`: il
documento firmato deve permettere `exploitation`, oppure guarda un altro programma.

Un comando che nomina un programma di test è rifiutato anche quando supera i 64.000 caratteri, avvia più di 50 esecuzioni diverse o chiede troppo lavoro
per essere letto. Il messaggio dice quale dei tre è il motivo. Vale anche quando il permesso c'è: dividi il comando, e scrivi
un testo lungo in un file con lo strumento Write.

Uno script che ha il nome di un programma di test riceve la stessa risposta sia se è dato al suo interprete sia se è avviato dal suo percorso:
`python3 sqlmap.py` e `./sqlmap.py`. Quindi anche un tuo script chiamato `tools/hydra.py` è rifiutato, con il motivo: se non è il programma di test, dagli un nome suo; se lo è, scrivi il permesso.

Non ha eccezioni, e `enforcement` non lo cambia. Per un laboratorio di esercizio su una rete isolata, scrivi
`"testAuthorizationGate": {"disabled": true, "reason": "…", "since": "AAAA-MM-GG"}` in `.emberdoor/config.json`: ogni esecuzione è allora registrata
con quel motivo, un comando troppo lungo o troppo pesante da leggere riceve una riga che lo dice, nulla è rifiutato finché la riga si può scrivere, e ogni sessione e `emberdoor doctor` dicono che il gate è spento, da quando, e quante esecuzioni sono state registrate.

È una cintura di sicurezza. Non vede:

- un programma rinominato, un file di script o un target di make che ne avvia uno, un nome composto a pezzi, un'immagine o un servizio con
  un altro nome;
- un intermediario che non è nel suo elenco, e le parole che un progetto passa a un proprio programma, come `cargo run -- nmap …`;
- un programma avviato da codice in un linguaggio che non legge, o attraverso una libreria di uno che legge;
- un programma avviato dall'interno di un altro che ha una propria shell, come `psql` o `less`, o in una nuova finestra di terminale;
- una differenza fra shell: un testo per un altro sistema, come in `ssh host "…"`, è letto come lo legge `sh`, anche quando là rispondono
  Windows o `fish`;
- un programma generico come `curl`, e quello che scrivi fuori da Claude Code;
- la fine di un'esecuzione: le ore sono giudicate quando il comando parte, e un'esecuzione lunga, o che aspetta in un modo che il gate non
  conosce, può proseguire oltre;
- un reindirizzamento che porta un programma coperto su un altro sistema. Le opzioni che lo accendono sono rifiutate, i valori predefiniti non
  sono noti;
- un permesso scritto a mano da qualcuno: chi può scrivere nel progetto può scrivere il registro.

## Accordarsi su un test, e farne il rapporto

- `/emberdoor-security:write-test-rules` prepara il documento che le due parti firmano, con ogni sezione dell'Appendice B di NIST
  SP 800-115. Una bozza non permette nulla. Dopo il test scrive il rapporto, con il comando, l'ora e il sistema di ogni rilievo.
- `/emberdoor-security:run-test-phase` guida una di cinque fasi: che cosa chiarire, coprire, registrare e quando fermarsi. Non dice nulla finché
  nessun permesso copre il test. Non contiene comandi né payload.

## Il lavoro del reparto

| Skill | Che cosa fa |
|---|---|
| `plan-security-programme` | mette in un solo ordine i rischi di sicurezza aperti e i rilievi gravi di ogni reparto, con una decisione e una persona |
| `check-cloud-and-cryptography` | confronta un piano o un export salvato con ciò che vieti, ed elenca ogni algoritmo nominato nel codice |
| `check-detection-rules` | controlla le regole Sigma e le loro etichette ATT&CK con una copia che hai salvato |
| `rehearse-an-attack` | registra una caccia nei log salvati, un'esercitazione a tavolino (anche come `review.v1`, con un `plan.v1` per i passi mancanti) e che cosa la rilevazione ha visto di un test autorizzato |

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `alert-triager` | `haiku` | `low` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `alert-triager` | Use when saved security alerts from a host, pipeline or provider have no disposition. Each gets one, with the line of evidence, and real ones are escalated. Do not use to write detection rules, run an incident, or probe a system. | `handoff.v2` → `.emberdoor/blackboard/<wave>/alert-triager.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `authorise-security-test` | `/emberdoor-security:authorise-security-test` (nessun argomento) | `/emberdoor-security:authorise-security-test` |
| `check-cloud-and-cryptography` | `/emberdoor-security:check-cloud-and-cryptography` (nessun argomento) | `/emberdoor-security:check-cloud-and-cryptography` |
| `check-detection-rules` | `/emberdoor-security:check-detection-rules` (nessun argomento) | `/emberdoor-security:check-detection-rules` |
| `plan-security-programme` | `/emberdoor-security:plan-security-programme` (nessun argomento) | `/emberdoor-security:plan-security-programme` |
| `record-incident` | `/emberdoor-security:record-incident [incident-id]` | `/emberdoor-security:record-incident inc-1` |
| `rehearse-an-attack` | `/emberdoor-security:rehearse-an-attack` (nessun argomento) | `/emberdoor-security:rehearse-an-attack` |
| `run-test-phase` | `/emberdoor-security:run-test-phase` (nessun argomento) | `/emberdoor-security:run-test-phase` |
| `triage-alerts` | `/emberdoor-security:triage-alerts` (nessun argomento) | `/emberdoor-security:triage-alerts` |
| `triage-vulnerabilities` | `/emberdoor-security:triage-vulnerabilities` (nessun argomento) | `/emberdoor-security:triage-vulnerabilities` |
| `write-test-rules` | `/emberdoor-security:write-test-rules` (nessun argomento) | `/emberdoor-security:write-test-rules` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `authorise-security-test` | Use before anybody prepares a scan, a penetration test or any test that touches a running system, and when someone asks "may we test this". Without a covered test it stops. It prepares no test, runs none and contacts nothing. Not for reviewing source code or saved files, which need no permission. | signed document, planned test -> test-authorisations and security-tests registers, covered or not with reasons |
| `check-cloud-and-cryptography` | Use for a cloud posture review, before applying a plan, or when somebody asks which cryptography a project uses. It reads files only, never an account. | saved plan or export, source tree -> forbidden settings, inventory of cryptography, exit codes |
| `check-detection-rules` | Use when detection rules are written, imported or changed, or when a new ATT&CK release comes out. It reads files only, downloads nothing and runs no rule. Not for judging whether a rule catches what it promises, and not for triaging the alerts it fires. | Sigma rules, saved ATT&CK release -> findings per rule file |
| `plan-security-programme` | Use when security work is spread over several reviews, when somebody asks what to fix first or which risks we accept, and before a planning meeting. It decides nothing for the user and does not look for new problems. | risk.v1, finding.v1, review.v1 on the blackboard -> register security-programme, ordered list with exit code, plan.v1 |
| `record-incident` | Use when an account, a machine or data may be in the wrong hands, when somebody asks "do we have to report this", or to put a finished incident in order. It changes no system, sends nothing and never decides whether a notification is due. Not for an outage with no sign of an intruder, and not for the review afterwards, which emberdoor-quality's postmortem does. | what people saw, decided and collected -> incidents, incident-timeline, incident-evidence, evidence-handling and incident-notices registers, gaps and deadlines |
| `rehearse-an-attack` | Use for threat hunting, incident exercises and purple teaming. It attacks nothing and replays nothing on a system. | saved logs, incident runbook, findings and alerts -> hunt, exercise and detection records with exit codes, review.v1 and plan.v1 of an exercise |
| `run-test-phase` | Use only when a written permission is recorded and a test is planned under it. A program refuses, and this skill with it, when no permission covers the test now. It gives no commands, payloads or ways to avoid detection. | planned test, phase -> checklist of the phase or a refusal, rows of test-findings |
| `triage-alerts` | Use when alerts arrive and nobody can tell the ignored ones from the judged ones. Defensive only, it reads saved alerts and logs, changes nothing and probes nothing. Not for writing detection rules or running an incident. | saved alerts -> alert-queue register, escalations as handoffs |
| `triage-vulnerabilities` | Use when a scanner report, a provider notice or an advisory arrives and nobody can tell which entries matter. It scans nothing, downloads nothing and changes no machine. Not for dependencies of your own code, which emberdoor-dev's supply-chain-guardian triages. | saved vulnerability report, saved KEV and EPSS lists -> vulnerabilities register, three groups, finding.v1 for what can be reached |
| `write-test-rules` | Use before a penetration test or a red-team exercise is agreed, when somebody asks for rules of engagement, and when a test ends. It signs nothing, permits nothing and runs no test. | answers of the two sides, record of the runs -> test-rules and test-findings registers, document to sign, report |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `authorise-security-test` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `check-cloud-and-cryptography` | `sonnet` | `low` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `check-detection-rules` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `plan-security-programme` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`, `mcp:blackboard_write` |  | no |
| `record-incident` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `rehearse-an-attack` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`, `mcp:blackboard_write` |  | no |
| `run-test-phase` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)` |  | no |
| `triage-alerts` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `mcp:blackboard_write`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `triage-vulnerabilities` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `write-test-rules` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Mai

Non afferma mai che un sistema è sicuro, sorvegliato o non compromesso. Un controllo pulito non dice che un esito è
corretto né che ogni allarme è arrivato in coda. Non scansiona, non prova e non contatta nessuna macchina, e non scrive
né firma mai un permesso.

Non ci sono ancora la prova del giorno in cui una copia KEV o EPSS è stata scaricata e regole di rilevamento proprie.
