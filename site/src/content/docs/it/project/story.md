---
title: Storia del progetto
description: Come Emberdoor è nato da un audit di una flotta di agenti, poi una cronologia datata di ogni rilascio da 0.1.0 a 0.4.1 e le due svolte di dicembre 2026.
sidebar:
  order: 3
last_reviewed: "2026-12-08"
---

## Da dove è partito

L'unica origine documentata è un audit di una flotta di agenti, registrato il 2026-10-29 nella memoria di progetto (`fact-0011`) e citato nella sezione 1 di `ROADMAP.md`. La flotta era attiva da quattro mesi. L'audit ha trovato:

| Esito | Cifra |
|---|---|
| File di ruolo | 121, in 30.716 righe |
| Ruoli mai usati | 47 dormienti, il 37,4% del testo dei ruoli |
| Ruoli mai avviati | al massimo 25 |
| Una modifica di protocollo che richiedeva interventi su ogni ruolo | 121 interventi necessari, 0 eseguiti |
| Il validatore della flotta | 621 violazioni alla sua unica esecuzione |

La lezione, con le parole della roadmap: le regole che reggevano erano quelle fatte rispettare da un formato di file o da un controllo. Una regola che nessuno può verificare converge a zero uso nel giro di giorni. Ne è nato l'ordine di lavoro: una nuova capacità entra in Emberdoor prima come controllo deterministico, poi come contratto o gate se serve, e solo per ultima come agente.

Recupera il fatto con `node plugins/emberdoor-core/bin/emberdoor.mjs memory search fleet`.

## Cronologia

Fino alla release 0.3.5 il prodotto si chiamava Foundry e i nomi di plugin e comandi iniziavano con `foundry`; le righe usano i nomi attuali. Le date sono quelle dei tag git (`git tag --sort=creatordate`). Ogni riga riporta la modifica che un utente noterebbe, presa da `CHANGELOG.md`. Il repository non ha commit tra il 2026-09-03 e il 2026-11-29.

| Data | Rilascio | Che cosa è cambiato per un utente |
|---|---|---|
| 2026-09-03 | 0.1.0 | Primo commit e primo rilascio: il kernel `emberdoor-core`, undici plugin verticali, cinque profili, `AUTHORING.md` e il sito di documentazione bilingue. Lo stesso giorno si scrive la revisione 1 della roadmap, «Roadmap to 1.0.0». <!-- count-exempt --> |
| 2026-11-29 | 0.2.0 | La CI fa rispettare la copertura dei test. Rilasciata il 2026-09-03 secondo `CHANGELOG.md` e taggata retroattivamente il 2026-11-29. |
| 2026-11-29 | 0.2.1 | `emberdoor-business` diventa il tredicesimo plugin, `handoff.v2` entra tra i contratti e `guard-bash` controlla i comandi che le skill iniettano mentre si caricano. Tutti i plugin hanno la stessa versione (ADR-0001). Lo stesso giorno arrivano la revisione 2 della roadmap e gli ADR da 0001 a 0004. |
| 2026-11-30 | 0.2.2 | Le affermazioni pubblicate sono corrette dopo verifica: la soglia di Node, un obiettivo SLSA e nove controlli dell'EU AI Act. |
| 2026-11-30 | 0.2.3 | `scripts/validate-assets.mjs` confronta ogni cifra e versione in prosa con l'albero, ogni pagina porta una data di revisione e `CODEOWNERS` instrada le modifiche a hook e schemi verso la revisione. |
| 2026-12-05 | 0.2.4 | Una pagina «Perché Emberdoor», tempi misurati del quickstart e un README che dichiara un meccanismo invece di una cura. |
| 2026-12-05 | 0.2.5 | Contabilità e budget misurati dei token, profili di scala, il formato `pack.v2` e un registro dei modelli. |
| 2026-12-05 | 0.2.6 | `emberdoor models audit --json` controlla l'instradamento dei modelli. |
| 2026-12-05 | 0.2.7 | Il protocollo di pensiero laterale è distribuito opt-in e spento di default. |
| 2026-12-05 | 0.2.8 | I livelli dei connettori classificano quali strumenti MCP agiscono verso l'esterno. |
| 2026-12-05 | 0.2.9 | Sette revisioni di sicurezza dei gate in un giorno. Profili e installer non scrivono più impostazioni attraverso collegamenti simbolici e la CLI non ha un percorso di fiducia che allenti un gate dall'interno di Claude Code. |
| 2026-12-08 | 0.2.10 | La maggior parte delle pagine di riferimento è generata dal codice e controllata in CI, ogni plugin ha un README generato, ed esistono `SUPPORT.md` e i moduli di issue sulla documentazione. |
| 2026-12-08 | 0.3.0 | Il sito guadagna una barra di navigazione, una pagina della roadmap e un registro delle decisioni. Un controllo di compatibilità dice quali protezioni un Claude Code più vecchio non esegue. Ogni plugin richiede ora `emberdoor-core` `^0.3.0`. |
| 2026-12-08 | 0.3.1 | Emberdoor non nomina più il plugin superpowers e non ne dipende. |
| 2026-12-17 | 0.3.2 | `/emberdoor-research:docs-site` include un controllo di coerenza dei documenti. |
| 2026-12-18 | 0.3.3 | Ogni agente può cercare sul web e citare ciò che trova. Controllato su Claude Code 2.1.352. |
| 2026-12-18 | 0.3.4 | `/emberdoor-dev:design-palette` e `/emberdoor-dev:apply-visual-style`, con verificatori di contrasto, distanza per daltonismo e superfici traslucide. |
| 2026-12-24 | 0.3.5 | Il progetto prende il nome Emberdoor; i gate leggono comandi e file in modo più severo; `migrate` porta con sé i permessi |
| 2026-12-25 | 0.3.6 | `emberdoor scan` legge che cosa una configurazione lascia fare al codice; il gate di completamento scrive una ricevuta di verifica; nuove skill per l’aspetto e la tipografia di una pagina. |
| 2026-12-25 | 0.3.7 | `emberdoor inventory` e il primo stack pack; registri con un controllo; quattordici reparti in incubazione; una persona viene interpellata prima che si registri la sua decisione. |
| 2026-12-25 | 0.3.8 | I controlli sulle credenziali riconoscono più forme scritte e più nomi di campo. |
| 2026-12-31 | 0.3.9 | Una preferenza ripetuta può diventare una regola, spenta finché non la accendi; `memory_write` rifiuta ciò che sembra contenere un segreto; nuovi agenti di ruolo, tra cui `typescript-engineer`, e due nuove skill. |
| 2026-12-31 | 0.3.10 | Claude chiede prima di un commit sul ramo principale e prima che i gate vengano spenti; il controllo sulle impostazioni di Emberdoor è corretto; `doctor` nomina un plugin abilitato e non installato. |
| 2027-01-01 | 0.4.1 | Controlli per assistenza, vendite e marketing, pacchetti fiscali e regole sulle fatture, contabilità e bandi, pacchetti per gli stack e il plugin mobile; Claude chiede in più casi prima che un plugin venga spento, e il testo letto da un controllo non può più falsificare una riga del suo rapporto. |

I tag per plugin (`foundry-core--v0.2.9` e gli altri dodici analoghi) sono stati creati il 2026-12-07 e di nuovo per 0.2.10 il 2026-12-08, così che gli intervalli di dipendenza si risolvano su di essi.

## Punti di svolta

### 2026-12-05: validare prima di allargare

In questo giorno il progetto ha rilasciato da 0.2.4 a 0.2.9 e ha eseguito le sette revisioni di sicurezza dei gate. Ogni revisione ha riesaminato le correzioni della precedente e trovato altre lacune, ciascuna chiusa con un test di regressione.

Lo stesso giorno uno studio di posizionamento non ha trovato utenti osservati: 0 stelle, 0 fork, 6 visualizzazioni da 5 visitatori in 14 giorni e ogni issue aperta dal maintainer. Il maintainer ha deciso di validare prima di allargare. La revisione 2d della roadmap ha registrato le decisioni da D22 a D25: il titolo «regole applicate, non suggerite», una vetrina limitata a `emberdoor-core`, `emberdoor-dev` e `emberdoor-quality`, la Track V (validazione di mercato) davanti alle Fasi da 2 a 5 e il maintainer come persona che esegue la validazione.

### 2026-12-08: possedere le discipline e riformulare la missione

In questo giorno è stato rilasciato 0.2.10. La revisione 2e della roadmap ha registrato altre quattro decisioni:

- D26: il lavoro che rende Emberdoor indipendente parte subito, accanto alla Track V, mentre l'ampiezza del catalogo aspetta ancora.
- D27: è approvato un progetto pilota a pagamento per la valutazione dei risultati.
- D28: la dipendenza da un altro plugin è rimossa e le sue capacità diventano di Emberdoor. Vedi [Emberdoor e superpowers](/it/project/emberdoor-and-superpowers/).
- D29: configurazione per i team su tre livelli, con blocchi impostati dal livello del team.

Sempre il 2026-12-08 il maintainer ha riformulato la missione e l'ha messa in testa alla presentazione del progetto: i dipartimenti, che comunicano, come guida, con «regole applicate, non suggerite» come prova di come il loro lavoro è garantito.

## Dove sono i fatti

- Rilasci: [Changelog](/it/project/changelog/) e `git tag --sort=creatordate`.
- Revisioni della roadmap: sezione 11 di [`ROADMAP.md`](https://github.com/fedcal/emberdoor/blob/main/ROADMAP.md).
- Decisioni: il [registro delle decisioni](/it/project/decisions/) e l'[indice degli ADR](https://github.com/fedcal/emberdoor/blob/main/docs/adr/README.md).
- Piani e avanzamento: la [roadmap](/it/project/roadmap/).
