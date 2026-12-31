---
title: emberdoor-people
description: "Competenze mancanti, piani di apprendimento, paga negli annunci, selezione dei candidati e revisione degli accessi. Non valuta persone né dice chi assumere."
sidebar:
  order: 10.1
last_reviewed: "2026-12-31"
---

`emberdoor-people` confronta un piano con ciò che il progetto sa fare. Indica ogni competenza che nessuno
ha, ognuna che poggia su una sola persona o un solo agente, e ogni periodo che chiede più ore di quelle che
ci sono.

È **in incubazione**: nuovo, piccolo e spento finché non lo abiliti.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-people@emberdoor
/plugin enable emberdoor-people@emberdoor
```
<!-- gen:enable:end -->

## Quando installarlo

- Stai per promettere una milestone, e nessuno ha chiesto chi sa farne ogni parte.
- Una sola persona, o un solo agente, ha qualcosa su cui poggia tutto il piano.
- Il piano è pieno e nessuno ha sommato le ore.

## Quando non usarlo

- **Per giudicare le persone.** Non valuta, non mette in classifica e non confronta nessuno, e non dice mai
  chi assumere, pagare, promuovere, tenere o allontanare. I registri non hanno un campo per farlo, e il
  controllo rifiuta una colonna aggiunta a mano.
- Per trovare la persona che colma una mancanza: lo fa `find-collaborators` in `emberdoor-growth`.
- Per buste paga, contratti o fascicoli del personale.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `capability-planner` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `capability-planner` | Use to compare the skills and hours a plan asks for with what its holders can show, naming gaps and single holders. Do not use to rate or compare people, to choose who to hire or keep, to find a collaborator (collaborator-scout), or to forecast a date (flow-analyst). | `handoff.v2` → `.emberdoor/blackboard/<wave>/capability-planner.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `check-hiring` | `/emberdoor-people:check-hiring [ad.md ...] [--screening <folder>]` | `/emberdoor-people:check-hiring jobs/backend-engineer.md --screening prompts` |
| `plan-capacity` | `/emberdoor-people:plan-capacity [--plan <path>] [--check]` | `/emberdoor-people:plan-capacity --plan ROADMAP.md` |
| `plan-learning` | `/emberdoor-people:plan-learning <id of the need>` | `/emberdoor-people:plan-learning postgres-m3` |
| `review-access` | `/emberdoor-people:review-access [--campaign <name>] [--check]` | `/emberdoor-people:review-access --campaign 2027-Q1` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `check-hiring` | Use before publishing a job ad, before using a tool or a prompt in hiring, and when pay bands change. It never reads, ranks or compares applicants, and never says who to hire. Not for an opinion on employment law, or for assessing the whole project against a law (emberdoor-legal compliance-scan). Not legal advice. | job ads, pay-bands register, hiring scripts -> findings and signal.v1 |
| `plan-capacity` | Use before committing to a milestone, when a plan leans on one person, or when someone asks what is missing to deliver it. Never rates, ranks or compares people, and never says who to hire, keep or let go. Not for finding a collaborator (emberdoor-growth find-collaborators), forecasting a date (emberdoor-pmo forecast-delivery), or designing agent roles (emberdoor-business design-role-fleet). | a plan + what holders can show -> skill-needs, skill-holders and skills-held, checked |
| `plan-learning` | Use when plan-capacity named a skill nobody holds and somebody has chosen to learn it. Stops when the skill has no recorded gap. It rates nobody and recommends no course as a requirement. Not for finding the gaps (plan-capacity) or a person who already has the skill (emberdoor-growth find-collaborators). | one gap of skills-held -> plan.v1 with exercises and checks |
| `review-access` | Use when somebody joins or leaves, before an audit, or when a review period you set has passed. It opens no system and revokes nothing. Not for file permissions of a server (emberdoor-infra), for access control in code (emberdoor-dev appsec-reviewer), or for rating people. | account exports + decisions -> joiners-leavers, access-campaigns and access-decisions, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `check-hiring` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `plan-capacity` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `plan-learning` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `review-access` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## I tre registri delle competenze

Sono file semplici in `.emberdoor/registers/`. Puoi compilarli a mano o da un foglio di calcolo:
`emberdoor.mjs register example <id> --csv` stampa l'intestazione.

| Registro | Una riga è | Il controllo segnala |
|---|---|---|
| `skill-needs` | una cosa che il piano chiede di saper fare, in un periodo, con le sue ore | un periodo con più ore di quelle che hai |
| `skill-holders` | una persona o un agente su cui il piano conta | una persona non informata, o più persone di quante ne hai ammesse |
| `skills-held` | un bisogno che qualcuno dichiara di poter coprire | un bisogno che nessuno copre, o una dichiarazione senza niente da mostrare |

La registrazione delle competenze di [`emberdoor-standards`](/it/plugins/standards/) rimanda alle righe di `skills-held` e non le copia.

```bash
emberdoor.mjs register check skills-held
```

L'uscita `0` dice che le righe rispettano ogni regola, `1` che c'è qualcosa da guardare, `2` che non è
stato possibile misurare, e non vale come superato. Risponde `2` finché non scegli questi due numeri in
`.emberdoor/config.json`. Nessuno dei due ha un valore predefinito:

| Chiave | La domanda a cui risponde |
|---|---|
| `people.hoursPerWeek` | Su quante ore a settimana può contare l'intero progetto? |
| `people.maxPeople` | Quante persone possono comparire nei file prima che qualcuno li riveda per la privacy e il diritto del lavoro? |

## Colmare una competenza mancante

`/emberdoor-people:plan-learning <id>` scrive un piano breve per una competenza che nessuno ha. Ogni passo è un esercizio nel
tuo repository, con un comando che mostra che è stato fatto. Se la competenza non manca, si ferma e non scrive nulla.

## Prima di assumere

`/emberdoor-people:check-hiring` esegue due controlli:

| Controllo | Che cosa segnala |
|---|---|
| `job-ad-check.mjs <annuncio.md>` | un annuncio senza retribuzione quando l'attività opera nell'UE, una domanda sulla retribuzione passata, un intervallo fuori dal registro `pay-bands` |
| `screening-check.mjs <cartella>` | uno script o un prompt che mette in classifica, dà punteggi o scarta candidati |

La direttiva (UE) 2023/970, art. 5, dà ai candidati la retribuzione o il suo intervallo prima del colloquio, per esempio
nell'annuncio. Che cosa ti obbliga lo decide la legge nazionale, ed Emberdoor non ne ha letta nessuna: un rilievo è una domanda.

Uno strumento che classifica i candidati diventa una segnalazione a `emberdoor-legal`: che cosa è stato visto, e una domanda. Non è
mai un giudizio. Uno strumento comprato da altri non viene visto: fatti la stessa domanda anche su quello.

## Chi può ancora entrare

`/emberdoor-people:review-access` tiene tre registri ed esegue due controlli:

- `emberdoor.mjs register check joiners-leavers`: gli accessi rimasti aperti dopo l'ultimo giorno di qualcuno.
- `access-review.mjs --campaign <nome>`: nell'esportazione di un sistema, ogni account senza una decisione, senza una persona che
  ne risponde, o non usato da più tempo di quanto ammetti.

Scegli tu due periodi in `.emberdoor/config.json`. Senza, la revisione risponde `2`:

| Chiave | La domanda a cui risponde |
|---|---|
| `people.accessInactiveDays` | Dopo quanti giorni senza uso qualcuno deve scrivere perché un account resta? |
| `people.accessReviewDays` | Quanti giorni possono passare tra due revisioni dello stesso sistema? |

## Che cosa scrive sulle persone

Il minimo che serve. Un solo file elenca le persone, bastano le iniziali, e per ognuna c'è la data in cui
ha visto che cosa è scritto su di lei. Una dichiarazione su una competenza è di chi la possiede: Emberdoor
non la ricava dai commit o dai messaggi di qualcuno.

I file restano nel tuo progetto. Se riguardano più di una persona, non metterli in un repository pubblico.
Oltre il numero che scegli, il controllo ti chiede di fermarti finché non li ha letti una persona che
conosce la privacy e il diritto del lavoro.

`node plugins/emberdoor-people/scripts/check-names.mjs` rifiuta questi file finché git non li ignora (esito 1;
2 quando git non può dirlo). Indica anche chi deve leggerli prima che li veda qualcuno di esterno: `emberdoor-legal:privacy-engineer`. Non legge identificativi né note, quindi non vede un nome completo o un giudizio
scritto lì.

## Limiti

- Non confronta il livello richiesto con il lavoro mostrato. Lo giudica una persona.
- Una competenza con un solo titolare la conta `plan-capacity` quando lo esegui. Il controllo non la segnala.
- I controlli sugli annunci e sulla classifica dei candidati cercano parole e cifre in inglese e in italiano.
- La revisione degli accessi legge un'esportazione che hai salvato. Un account che non c'è nell'esportazione non viene visto.
