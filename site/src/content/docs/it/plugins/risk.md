---
title: emberdoor-risk
description: "Rischi, obblighi e continuità dell'intera attività, come righe con un responsabile e una data che un controllo sa leggere."
sidebar:
  order: 16
last_reviewed: "2026-12-24"
---

`emberdoor-risk` è **in incubazione** e spento in partenza. Guarda l'attività nel suo insieme. I rischi della
consegna di un singolo progetto restano a [emberdoor-pmo](/it/plugins/pmo/).

Ogni elenco è un file del tuo progetto, `.emberdoor/registers/<nome>.json`, oppure un `.csv` salvato da un
foglio di calcolo. Ogni controllo finisce allo stesso modo: **0** tutte le regole sono rispettate, **1** c'è
qualcosa da guardare, **2** non è stato possibile misurare. Un 2 non vale mai come un esito positivo.

Il nome nel PATH è `emberdoor.mjs`. [Come lanciare il comando](/it/start/installation/) mostra il percorso e l'alias.

## Che cosa può danneggiare l'attività

Skill `/emberdoor-risk:enterprise-risk-register`, elenco `enterprise-risks`.

```bash
emberdoor.mjs register check enterprise-risks
```

Ogni rischio dice che cosa è vero oggi, che cosa può succedere e che cosa provocherebbe. Ha un responsabile,
una scelta su come trattarlo e un giorno in cui riguardarlo. Il controllo indica il rischio il cui giorno è
passato, la scelta senza un lavoro che la realizzi e il rischio che nessuno ha accettato. Se nessuno sa
difendere una cifra in euro, il costo si scrive in giorni.

## Quali regole valgono, e che cosa fai per ciascuna

Skill `/emberdoor-risk:map-obligations`, elenco `obligation-controls`. Ogni riga lega una regola alla sua fonte, al
responsabile, al controllo e a ciò che mostra che il controllo funziona. Una regola senza controllo viene
segnalata, e così un controllo che non ha nulla da mostrare. Se una regola vale per te lo dice una persona, per nome.
Le scadenze restano nell'unico calendario degli obblighi, che arriva con [emberdoor-core](/it/plugins/core/).

La skill chiede anche in quali Paesi lavori, e indica come non coperto ogni Paese per cui non c'è un pacchetto di regole installato.
Non usa mai al suo posto quello di un altro Paese.

Non è consulenza legale, e un controllo senza segnalazioni non significa mai che sei in regola.

## Che cosa deve continuare a funzionare

Skill `/emberdoor-risk:plan-continuity`, elenco `critical-activities`. Ogni attività ha le ore entro cui deve
ripartire, ciò da cui dipende e l'ultima volta che qualcuno ci ha provato. Ogni quanto provare lo scegli tu, e
non c'è un valore predefinito:

```json title=".emberdoor/config.json"
{ "risk": { "exerciseIntervalDays": 180 } }
```

Finché non scrivi un numero il controllo risponde 2. Il 180 qui sopra mostra solo la forma.

## I controlli sui pagamenti funzionano

Skill `/emberdoor-risk:keep-screening-rules`, elenco `financial-crime-rules`. Ogni regola del codice che ferma o segnala un pagamento è
legata al suo obbligo, alla persona che ne ha scelto il limite e a un test. Una regola senza un test superato viene segnalata.
Se questi obblighi valgono per te lo decide una persona.

## Quando qualcosa non torna nei soldi o nei registri

Skill `/emberdoor-risk:open-investigation-file`, elenco `investigation-findings`. Tiene separati ciò che è stato segnalato, ciò che è
stato raccolto e ciò che si è trovato.

```bash
node <plugin>/scripts/evidence-log.mjs add <cartella del caso> <file> --collector "<persona>" --source "<da dove viene>" --last <impronta>
node <plugin>/scripts/evidence-log.mjs check <cartella del caso> --last <impronta>
```

Ogni riga del registro contiene l'impronta della riga precedente, quindi un file cambiato si vede, e anche una riga, tranne l'ultima.
Chi può scrivere nella cartella può anche ricostruire tutto il registro. Perciò annota altrove l'ultima impronta ogni volta che aggiungi un
file, e dalla a entrambi i comandi (il primo file non ne ha): senza, la risposta è 2, non misurato. Un file che nessuno ha registrato viene indicato. Di ogni conclusione si
scrive come si è provato a smentirla, e una riga con dati personali esce solo se lo decide una persona.

## Ci si può fidare di questo modello

Skill `/emberdoor-risk:review-quant-model`, elenco `model-assumptions`. Ogni ipotesi ha una fonte, oppure una persona e un motivo.
`check-model-runs.mjs` confronta due esecuzioni con lo stesso seme e gli stessi dati. Chi non ha costruito il modello rifà il
calcolo per un'altra strada.

## Che cosa non fa mai

Non dice mai che sei in regola, che una persona ha commesso un fatto, o che la cifra di un modello è attuariale o
regolamentare. Sono istruzioni date agli agenti, e il risultato lo legge comunque una persona.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-risk@emberdoor
/plugin enable emberdoor-risk@emberdoor
```
<!-- gen:enable:end -->

Con `emberdoor-business` attivo, le skill di questo plugin partono solo su un lavoro che una persona ha accettato: `/emberdoor-business:open-engagement`
scrive chi lo ha chiesto, perché e fino a quando. Senza, proseguono, e dicono in una riga che il lavoro non è legato a un incarico.

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `enterprise-risk-register` | `/emberdoor-risk:enterprise-risk-register [--review]` | `/emberdoor-risk:enterprise-risk-register --review` |
| `map-obligations` | `/emberdoor-risk:map-obligations [law, contract or area]` | `/emberdoor-risk:map-obligations contracts/example-customer.pdf` |
| `plan-continuity` | `/emberdoor-risk:plan-continuity [activity]` | `/emberdoor-risk:plan-continuity "taking orders"` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `enterprise-risk-register` | Use when someone asks "what could go wrong with the company", before a board meeting, a loan, an insurance renewal or a new market, and when a review day has passed. Not for the risks of one project's delivery (emberdoor-pmo risk-review), for security threats in a system (emberdoor-dev threat-model) or for deciding whether a law applies. | the owner's answers + project files -> .emberdoor/registers/enterprise-risks.json, checked |
| `map-obligations` | Use when someone asks "which rules apply to us and are we doing something about each", before an inspection, a big customer's questionnaire or a new market, or when a law or a contract changed. Not for assessing code against a packaged law (emberdoor-legal compliance-scan), for due dates (the obligations calendar) or for deciding what a law requires. Not legal advice. | sources read today + the owner's answers -> .emberdoor/registers/obligation-controls.json, checked |
| `plan-continuity` | Use when someone asks "what happens if the supplier, the server or the only person who knows goes away", for a continuity plan a customer asked for, or when a recovery exercise is old. Not for service targets of software (emberdoor-quality define-slo), an incident that is happening now, or backup configuration. | the owner's answers + exercise records -> .emberdoor/registers/critical-activities.json, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `enterprise-risk-register` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `map-obligations` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `plan-continuity` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `obligations-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `resilience-planner` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `obligations-analyst` | Use to tie each rule a business must follow to a control, an owner and evidence, and list the rules with nothing behind them. Do not use to decide what a law requires, assess code against a packaged law (compliance-engine) or keep due dates. | `handoff.v2` → `.emberdoor/blackboard/<wave>/obligations-analyst.json` |
| `resilience-planner` | Use to record what a business cannot stop doing, how fast each activity must return, what it depends on and when a recovery was last tried. Do not use for software service targets (sre-planner), a live incident or backup configuration. | `handoff.v2` → `.emberdoor/blackboard/<wave>/resilience-planner.json` |
<!-- gen:agents:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Che cosa non fa

- Non può vedere un rischio, una regola o un'attività che nessuno ha scritto.
- Non dice che sei in regola, che un controllo basta o che ripartiresti in tempo.
- Non moltiplica e non ordina: probabilità per costo la mostra la skill, non il controllo.
