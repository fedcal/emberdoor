---
title: foundry-risk
description: "Rischi, obblighi e continuità dell'intera attività, come righe con un responsabile e una data che un controllo sa leggere."
sidebar:
  order: 16
last_reviewed: "2026-12-24"
---

`foundry-risk` è **in incubazione** e spento in partenza. Guarda l'attività nel suo insieme. I rischi della
consegna di un singolo progetto restano a [foundry-pmo](/foundry/it/plugins/pmo/).

Ogni elenco è un file del tuo progetto, `.foundry/registers/<nome>.json`, oppure un `.csv` salvato da un
foglio di calcolo. Ogni controllo finisce allo stesso modo: **0** tutte le regole sono rispettate, **1** c'è
qualcosa da guardare, **2** non è stato possibile misurare. Un 2 non vale mai come un esito positivo.

Il nome nel PATH è `foundry.mjs`. [Come lanciare il comando](/foundry/it/start/installation/) mostra il percorso e l'alias.

## Che cosa può danneggiare l'attività

Skill `/foundry-risk:enterprise-risk-register`, elenco `enterprise-risks`.

```bash
foundry.mjs register check enterprise-risks
```

Ogni rischio dice che cosa è vero oggi, che cosa può succedere e che cosa provocherebbe. Ha un responsabile,
una scelta su come trattarlo e un giorno in cui riguardarlo. Il controllo indica il rischio il cui giorno è
passato, la scelta senza un lavoro che la realizzi e il rischio che nessuno ha accettato. Se nessuno sa
difendere una cifra in euro, il costo si scrive in giorni.

## Quali regole valgono, e che cosa fai per ciascuna

Skill `/foundry-risk:map-obligations`, elenco `obligation-controls`. Ogni riga lega una regola alla sua fonte, al
responsabile, al controllo e a ciò che mostra che il controllo funziona. Una regola senza controllo viene
segnalata, e così un controllo che non ha nulla da mostrare. Se una regola vale per te lo dice una persona, per nome.
Le scadenze restano nell'unico calendario degli obblighi, che arriva con [foundry-core](/foundry/it/plugins/core/).

Non è consulenza legale, e un controllo senza segnalazioni non significa mai che sei in regola.

## Che cosa deve continuare a funzionare

Skill `/foundry-risk:plan-continuity`, elenco `critical-activities`. Ogni attività ha le ore entro cui deve
ripartire, ciò da cui dipende e l'ultima volta che qualcuno ci ha provato. Ogni quanto provare lo scegli tu, e
non c'è un valore predefinito:

```json title=".foundry/config.json"
{ "risk": { "exerciseIntervalDays": 180 } }
```

Finché non scrivi un numero il controllo risponde 2. Il 180 qui sopra mostra solo la forma.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `foundry-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/foundry
/plugin install foundry-risk@foundry
/plugin enable foundry-risk@foundry
```
<!-- gen:enable:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `enterprise-risk-register` | `/foundry-risk:enterprise-risk-register [--review]` | `/foundry-risk:enterprise-risk-register --review` |
| `map-obligations` | `/foundry-risk:map-obligations [law, contract or area]` | `/foundry-risk:map-obligations contracts/example-customer.pdf` |
| `plan-continuity` | `/foundry-risk:plan-continuity [activity]` | `/foundry-risk:plan-continuity "taking orders"` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `enterprise-risk-register` | Use when someone asks "what could go wrong with the company", before a board meeting, a loan, an insurance renewal or a new market, and when a review day has passed. Not for the risks of one project's delivery (foundry-pmo risk-review), for security threats in a system (foundry-dev threat-model) or for deciding whether a law applies. | the owner's answers + project files -> .foundry/registers/enterprise-risks.json, checked |
| `map-obligations` | Use when someone asks "which rules apply to us and are we doing something about each", before an inspection, a big customer's questionnaire or a new market, or when a law or a contract changed. Not for assessing code against a packaged law (foundry-legal compliance-scan), for due dates (the obligations calendar) or for deciding what a law requires. Not legal advice. | sources read today + the owner's answers -> .foundry/registers/obligation-controls.json, checked |
| `plan-continuity` | Use when someone asks "what happens if the supplier, the server or the only person who knows goes away", for a continuity plan a customer asked for, or when a recovery exercise is old. Not for service targets of software (foundry-quality define-slo), an incident that is happening now, or backup configuration. | the owner's answers + exercise records -> .foundry/registers/critical-activities.json, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `enterprise-risk-register` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)`; Strumenti vietati: `mcp__*` |  | no |
| `map-obligations` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)`; Strumenti vietati: `mcp__*` |  | no |
| `plan-continuity` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|

| Agente | Quando usarlo | Scrive |
|---|---|---|
<!-- gen:agents:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Che cosa non fa

- Non può vedere un rischio, una regola o un'attività che nessuno ha scritto.
- Non dice che sei in regola, che un controllo basta o che ripartiresti in tempo.
- Non moltiplica e non ordina: probabilità per costo la mostra la skill, non il controllo.
- Il fascicolo per le regole contro i reati finanziari, quello delle indagini e i registri dei modelli non sono
  ancora costruiti, e non ci sono agenti di ruolo.
