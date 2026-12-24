---
title: Sicurezza
description: Che cosa rientra nel perimetro di una segnalazione di sicurezza per Emberdoor, che cosa no, e come segnalare.
sidebar:
  order: 2
last_reviewed: "2026-12-24"
---

[`SECURITY.md`](https://github.com/fedcal/emberdoor/blob/main/SECURITY.md) nel repository è la
politica autorevole. Questa pagina la riassume.

## Segnalare

Segnala in privato, non in una issue pubblica. Usa la segnalazione privata di vulnerabilità di
GitHub sul [repository](https://github.com/fedcal/emberdoor) — scheda *Security*, *Report a
vulnerability*.

Includi, dove puoi:

- che cosa ottiene un attaccante;
- i passi esatti o l'input che innesca il problema;
- il file e la versione interessati;
- se richiede che l'utente abbia già accettato una chiamata a uno strumento.

L'ultimo punto conta qui più che nella maggior parte dei progetti: Emberdoor gira dentro Claude Code,
dove l'utente sta già concedendo a un modello la possibilità di eseguire comandi. Una segnalazione
dovrebbe dire che cosa Emberdoor aggiunge a quell'esposizione.

## Che cosa rientra nel perimetro

| Area | Esempi |
|---|---|
| Hook di guardia | Un pattern di comando distruttivo che aggira `guard-bash`; un formato di credenziale che sfugge a `guard-write`; un modo per far restituire *allow* a un gate che dovrebbe negare |
| Gestione dei percorsi | Uscire da `.emberdoor/blackboard/` tramite un argomento `wave` o `agent` costruito ad arte per `blackboard_write`; scrivere fuori dalla radice del progetto |
| Il server MCP | Leggere un file fuori dal progetto tramite l'argomento `path` di `contract_validate` o un URI di risorsa; far crollare il server in modo da disattivare i gate |
| Validazione dei contratti | Un artefatto che valida ma non dovrebbe, in modo tale da far agire un agente a valle su dati non verificati |
| Override | Far applicare un override scaduto, o far applicare un override a un gate che non nomina |
| Preparazione dei worktree | Collegare o scrivere fuori dal worktree previsto |
| Catena di fornitura di questo repository | Qualunque cosa in un workflow sotto `.github/workflows/` che possa eseguire input non fidato con permessi elevati |

## Che cosa non rientra nel perimetro

- **Il comportamento del modello.** Prompt injection contro Claude, un agente convinto a prendere
  una decisione sbagliata, o un modello che produce codice insicuro riguardano Claude Code e il
  modello, non sono vulnerabilità di Emberdoor. Segnalale ad Anthropic.
- **La qualità dei consigli.** Un agente che dà una raccomandazione architetturale, legale o di
  sicurezza sbagliata è un bug, non una vulnerabilità. Apri una issue normale.
- **L'accuratezza dei pacchetti di giurisdizione.** Ogni pacchetto ha `lastReviewed: null` e
  citazioni non verificate, per scelta e per dichiarazione. Una citazione errata è un problema di
  accuratezza: apri una issue normale con il testo ufficiale.
- **Il fatto che i gate siano aggirabili dall'utente.** `enforcement: off` e
  `.emberdoor/overrides.json` esistono deliberatamente. Un utente che disattiva i propri gate è il
  comportamento documentato, non una vulnerabilità.
- **Plugin di terze parti.** Segnalali a monte.

## Scelte progettuali rilevanti per la sicurezza

Alcuni comportamenti sembrano debolezze e sono deliberati. Sono documentati perché una segnalazione
possa riguardare se il compromesso sia quello giusto, e non se esista.

| Comportamento | Ragione |
|---|---|
| I gate `PreToolUse` (`guard-bash`, `guard-write`, `connector-gate` e `guard-claims` in `emberdoor-growth`) negano una chiamata il cui input dell'hook non è leggibile, dopo che `emberdoor init` è stato eseguito e il gate è attivo | Falliscono in modo chiuso, perché un gate che fallisce in modo aperto non protegge nulla. Gli altri hook non esprimono opinione su un input illeggibile, così un payload malformato non blocca una sessione. Vedi gli [Hook](/it/reference/hooks/). |
| I controlli sui segreti e sui percorsi protetti giudicano le scritture fatte con gli strumenti Write, Edit e NotebookEdit, e le scritture da shell solo quando la stringa del comando nomina la destinazione e il contenuto | Un hook riceve la stringa del comando e nient'altro. Una scrittura fatta da un processo figlio (`npm install`, uno script, `make`), dal codice in linea di un altro programma o tramite una variabile non è giudicata. La regola read-before-write non si applica alle scritture da shell. Vedi i [Limiti](/it/start/limits/) e l'elenco del residuo nei [Gate](/it/concepts/gates/). |
| I gate sono una cintura di sicurezza, non una sandbox | Cercano pattern nel testo del comando e non vedono i processi figli. Vedi i [Limiti](/it/start/limits/). |
| Per la ricevuta il gate `Stop` legge gli ultimi 64 KiB del trascritto, e fino a 4 MiB dove quelli non bastano; tutto il trascritto solo quando il messaggio contiene una delle sue frasi | Una lettura limitata nella maggior parte dei turni. Una dichiarazione la cui esecuzione sta più indietro viene registrata come non misurabile, non bloccata. |
| Il rilevamento di credenziali non ha override | Se è reale non dovrebbe stare in un file tracciato; se è un segnaposto, rendilo palesemente finto. |
| I percorsi protetti generano escalation anziché diniego | Modificare la CI o un lockfile è legittimo; farlo senza che nessuno se ne accorga no. |
| `.emberdoor/metrics/` è escluso da git | I log degli eventi registrano query e motivazioni dei gate e restano sulla macchina che li ha prodotti. |

## Come una modifica arriva nel codice rilasciato

| Branch o riferimento | Che cosa richiede GitHub | Che cosa non richiede |
|---|---|---|
| `main` | Una pull request con i controlli obbligatori verdi. Non si può forzare un push né cancellarlo | L'approvazione di una seconda persona. Il maintainer può unire una pull request prima che i controlli finiscano |
| Tag di release `v*`, `*--v*`, `desktop-v*` | Non si possono spostare né cancellare | Una firma |

I workflow possono usare solo action di proprietà di GitHub, fissate allo SHA del commit, e i
workflow di chi contribuisce dall'esterno aspettano un'approvazione. Queste impostazioni sono state
lette il 2026-12-24.

## Release corrente e tempi di risposta

La release corrente è la 0.3.5 (`version` in `plugins/emberdoor-core/.claude-plugin/plugin.json`; tutti e quattordici i plugin la condividono). Le correzioni di sicurezza arrivano solo nell'ultima versione rilasciata; non esiste un ramo con supporto a lungo termine. `SECURITY.md` indica questi obiettivi, che definisce onesti e non uno SLA contrattuale:

| Fase | Obiettivo |
|---|---|
| Prima risposta | entro 7 giorni |
| Advisory pubblico | dopo che una correzione è disponibile |

## Divulgazione

Le segnalazioni vengono riscontrate e gestite in privato. La correzione viene pubblicata come
release insieme a un GitHub Security Advisory, con credito al segnalante salvo diversa richiesta.

`emberdoor-oss` include la skill `security-advisory` che esegue questo stesso processo — raccolta,
punteggio CVSS, pianificazione di correzione e backport, embargo, pubblicazione GHSA, richiesta CVE
e credito al segnalante — per i progetti che adottano Emberdoor.

## Licenza e indipendenza

Apache-2.0. Emberdoor è un progetto open source indipendente. Non è affiliato ad Anthropic, non è
approvato né sponsorizzato da Anthropic.
