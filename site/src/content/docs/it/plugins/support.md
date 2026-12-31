---
title: emberdoor-support
description: "Indicatori di soddisfazione calcolati dalle risposte grezze, ognuno con numero di risposte, periodo e tasso di risposta. In incubazione."
sidebar:
  order: 7.8
last_reviewed: "2026-12-31"
---

`emberdoor-support` è **in incubazione** e disattivato per impostazione predefinita. La prima parte
risponde a una domanda: che cosa si può dire a partire dalle risposte che i clienti hanno dato?

Non si rivolge mai a un cliente e non riporta mai un indicatore con meno risposte di quelle che
hai stabilito.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-support@emberdoor
/plugin enable emberdoor-support@emberdoor
```
<!-- gen:enable:end -->

## Come si usa

Una soglia come `satisfiedFrom` deve dividere la scala: se conterebbe tutte le risposte, o nessuna, l'esito
è 2. Le righe con una data fuori dalla finestra vengono contate e dichiarate.

```bash
node plugins/emberdoor-support/scripts/experience-metrics.mjs --study study.json --root .
```

`study.json` indica un CSV di risposte grezze con esattamente tre colonne (`date`, `question`,
`score`), il periodo, quante persone sono state interpellate e la scala di ogni domanda. I calcoli
disponibili sono tre: la quota di risposte pari o superiori a un livello, la quota in alto meno la
quota in basso e la media. Ogni riga stampata porta la sua definizione, il numero di risposte, il
periodo e il tasso di risposta.

Il minimo è `support.experience.minResponses` in `.emberdoor/config.json`. Non ha un valore
predefinito.

| Uscita | Significato |
|---|---|
| 0 | tutti gli indicatori stampati |
| 1 | un difetto: un valore scritto a mano, un voto fuori scala, più risposte che persone interpellate, o una colonna che potrebbe contenere dati personali. Non viene stampato nulla |
| 2 | un indicatore è stato trattenuto o non è calcolabile. Non è un esito positivo. Prevale su 1, e i difetti vengono comunque stampati |

Questa tabella vale per `experience-metrics.mjs`. Quando un altro controllo di questo plugin ha sia segnalazioni sia qualcosa che non ha potuto misurare, esce con 1 e dice che cosa non ha misurato.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `journey-designer` | `sonnet` | `medium` | 40 | tutti gli strumenti tranne `NotebookEdit` |  |
| `support-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti tranne `NotebookEdit` |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `journey-designer` | Use when a customer journey map or service blueprint is created or revised across departments, each stage with an owner, a metric and graded evidence, each step with a failure path. Do not use for the flow inside an interface (ux-architect) or to learn an unfamiliar business domain (domain-researcher). | `review.v1` → `.emberdoor/blackboard/<wave>/journey-designer.json` |
| `support-analyst` | Use when a support-ticket export needs triage, ticket service levels checking, or customer replies drafting from a versioned policy. Do not use for repository issues and pull requests (issue-triager) or public social replies (social-manager). | `review.v1` → `.emberdoor/blackboard/<wave>/support-analyst.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `report-experience` | `/emberdoor-support:report-experience [study file]` | `/emberdoor-support:report-experience study.json` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `report-experience` | Use before quoting a satisfaction score in a report, a page or a message, after exporting survey answers, or when someone gives a score with no file behind it. It sends no survey and contacts no customer. Not for research with a brief and a sample (emberdoor-research report-survey). | raw answers and study -> figures with their base |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `report-experience` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Limiti

- Un periodo alla volta; nessun confronto tra periodi e nessuna verifica di una differenza.
- Il numero di persone interpellate è quello che dichiari.
- Non realizzati: il controllo della base di conoscenza, le condizioni del programma fedeltà, la
  mappa del percorso e il service blueprint, il controllo degli stati dell'interfaccia e
  l'assistente rivolto ai clienti.

## Altri controlli

Ogni script sta nella cartella `scripts/` del plugin, si esegue con `node`, non scrive alcun file e risponde 0, 1 o 2. L’intestazione dice quali file e colonne legge.

| Script | Che cosa controlla |
|---|---|
| `check-policy-refs.mjs --path <dir>` | un prezzo o un periodo di rimborso cita `policy: <file>@<versione>` |
| `sla-breaches.mjs --tickets <csv> --calendar <json>` | violazioni in ore lavorative, festività comprese |
| `health-score.mjs --accounts <csv> --weights <json>` | un punteggio con ogni componente in vista |
| `staffing.mjs --arrivals <csv> --model <json>` | persone per intervallo con Erlang C |
| `check-journey.mjs --departments <json>` | ogni fase del percorso ha un responsabile, una metrica e problemi graduati |
| `check-blueprint.mjs` | ogni passo ha un percorso di errore coperto da qualcosa |
| `check-ui-states.mjs` | ogni schermata ha gli stati vuoto, caricamento ed errore |
| `check-knowledge-base.mjs --export <csv>` | articoli scaduti e categorie senza articolo |
| `check-loyalty-terms.mjs` | ogni regola cita una clausola; un cambio raggiunge tre reparti |
| `check-assistant.mjs` | una dichiarazione di assistente è attiva solo con una prova registrata, le cui conversazioni mostrano il passaggio a una persona entro i turni fissati; non esegue alcun assistente |

## Che cosa il reparto non fa mai

Non parla con un cliente, non promette un rimborso e non dà un valore a un saldo fedeltà.
Sono istruzioni e limiti degli script, non un blocco: una persona controlla comunque il risultato.
