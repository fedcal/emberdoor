---
title: Analizza la configurazione del tuo agente
description: Scopri senza rete che cosa la configurazione del tuo agente permette al codice, e controlla un plugin o un repository prima di installarlo o aprirlo.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Usa questa pagina prima di lasciare un agente a lavorare da solo, prima di installare un plugin e prima
di aprire un repository che non hai scritto tu. Serve Node.js 22 o successivo. Lo scanner non fa
richieste di rete, non chiama modelli, non esegue nulla di ciò che legge e non modifica alcun permesso.

Gli esempi scrivono `foundry`; il comando completo è nel [riferimento della CLI](/foundry/it/reference/cli/).

## Analizza questa macchina e il progetto

```bash
foundry scan
```

Legge le impostazioni utente, quelle di progetto e locali, `.mcp.json`, i file di istruzioni, la memoria
e i plugin abilitati. Ogni rilievo indica il livello, il file e la riga, e dice che cosa consente.

| Uscita | Significato |
|---|---|
| 0 | Nessun rilievo pari o superiore alla soglia, e tutto è stato letto |
| 1 | Almeno un rilievo pari o superiore alla soglia, anche se altro non è leggibile |
| 2 | Nulla pari o superiore alla soglia, ma una parte della superficie non è misurabile |

`--scope user` o `--scope project` restringe l'analisi. `--fail-on medium` abbassa la soglia, che di
norma è `high`. Una regola euristica non cambia mai il codice di uscita.

## Controlla qualcosa prima di installarlo

```bash
foundry scan --path ./un-plugin --rules strict
```

Viene letta solo quella cartella, e i collegamenti che ne escono sono segnalati, non seguiti. Il rapporto
elenca i comandi degli hook, gli script che eseguono, le chiamate di rete, i percorsi delle credenziali,
i permessi richiesti, i caratteri invisibili e le istruzioni che cercano di pilotare un modello. Il suo
`scan.json`, la sua baseline e le sue soppressioni sono ignorati: un candidato non può accettare i
rilievi che lo riguardano.

Il testo trovato non viene mai stampato, e nemmeno i valori che sembrano credenziali. Leggi la riga
indicata dal rilievo come un dato.

## Vedi quali regole girano

```bash
foundry scan --list-rules
```

Il comando stampa il numero delle regole e ciascuna con la sua gravità. La gravità dipende da che cosa
il rilievo consente. Non c'è un punteggio.

## Accetta i rilievi che hai valutato

- **Baseline.** `foundry scan --write-baseline` registra i rilievi di oggi in
  `.foundry/scan-baseline.json`, così falliscono solo quelli nuovi. Le credenziali non vengono scritte.
- **Soppressioni.** `.foundry/scan-suppressions.json` contiene `{"version": 1, "entries": [...]}`. Ogni
  voce richiede `ruleId`, `reason`, `owner`, `expires` (al massimo 180 giorni) e un `fingerprint` oppure
  uno schema `path`. Una voce scaduta smette di valere. Una credenziale si accetta solo per
  `fingerprint`, e mai in un livello in esecuzione.
- **Configurazione.** `.foundry/scan.json` accetta `preset`, `disable` (ognuno con `rule`, `reason`,
  `expires`), `severity`, `failOn` ed `exampleRoots`. Abbassare una gravità richiede un motivo.

Un file non valido ferma l'analisi con uscita 2 prima che giri qualsiasi regola.

## Usalo in CI

```bash
foundry scan --scope project --format sarif --out agent-surface.sarif
```

L'uscita è SARIF 2.1.0. Non è stata convalidata con lo schema ufficiale, e non è stato provato alcun
caricamento nella scansione del codice di GitHub.

## Che cosa non vede

- Le impostazioni gestite dall'amministratore e gli altri strumenti agentici.
- Se una regola di negazione è davvero applicata nella modalità attiva.
- Il codice che compone un comando a pezzi, o usa una libreria che gli schemi non nominano. Un esito
  pulito non prova che il codice sia innocuo.
- Un commento o una stringa che cita un comando è segnalato come il comando.
- Le dipendenze incluse in `node_modules`: sono segnalate come non ispezionate.
- La baseline e le soppressioni versionate di un progetto sono considerate affidabili quando analizzi
  senza `--path`. Per un repository di cui non ti fidi, usa `--path`.
- `foundry doctor` non esegue ancora l'analisi.
