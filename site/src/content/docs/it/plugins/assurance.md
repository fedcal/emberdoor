---
title: emberdoor-assurance
description: "Prepara il lavoro per una verifica: i documenti chiesti da chi controlla, le prove sui controlli e il piano di audit. Non dà giudizi."
sidebar:
  order: 15
last_reviewed: "2026-12-24"
---

`emberdoor-assurance` è **in incubazione** e spento in partenza. Serve quando qualcuno sta per esaminare il
tuo lavoro, o quando vuoi esaminarlo tu per primo. Tiene tre elenchi e li controlla.

:::caution[Non dà alcuna garanzia]
Non emette mai un giudizio di revisione, un certificato o una conclusione, e non sceglie mai un campione.
Spettano al revisore o alla persona che risponde della prova.
:::

Ogni elenco è un file del tuo progetto, `.emberdoor/registers/<nome>.json`, oppure un `.csv` salvato da un
foglio di calcolo. Ogni controllo finisce allo stesso modo: **0** tutte le regole sono rispettate, **1** c'è
qualcosa da guardare, **2** non è stato possibile misurare. Un 2 non vale mai come un esito positivo.

Il nome nel PATH è `emberdoor.mjs`. [Come lanciare il comando](/it/start/installation/) mostra il percorso e l'alias.

## I documenti chiesti da chi controlla

Skill `/emberdoor-assurance:prepare-audit-file`, elenco `audit-requests`.

```bash
emberdoor.mjs register check audit-requests
```

Una riga per ogni voce della richiesta. Il controllo indica la voce senza file, quella messa da parte senza
un motivo e un nome, il giorno già passato e il documento cambiato dopo che l'hai registrato (quando la riga
contiene la sua impronta).

```text
.emberdoor/registers/audit-requests.json:16  pbc-07  file  ready-without-file: is empty. Ready means the file is here.
```

## Un controllo è stato fatto davvero?

Skill `/emberdoor-assurance:test-controls`, elenco `control-tests`. Una riga è una prova su un controllo in un
periodo. Vengono segnalati chi prova un controllo di cui è responsabile, un campione più grande del numero di
casi e un risultato che non torna con il numero di eccezioni. Chi ha scelto il campione è registrato per nome,
e il nome di un agente non è accettato.

## Che cosa esaminare, e quando

Skill `/emberdoor-assurance:plan-internal-audit`, elenco `audit-units`. Una riga per ogni parte dell'attività che
si può esaminare. Il controllo indica la parte senza un livello di rischio, l'esaminatore che è anche
responsabile di quella parte, il giorno previsto già passato e la parte esclusa dal piano senza un motivo e un nome.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-assurance@emberdoor
/plugin enable emberdoor-assurance@emberdoor
```
<!-- gen:enable:end -->

Con `emberdoor-business` attivo, le skill di questo plugin partono solo su un lavoro che una persona ha accettato: `/emberdoor-business:open-engagement`
scrive chi lo ha chiesto, perché e fino a quando. Senza, proseguono, e dicono in una riga che il lavoro non è legato a un incarico.

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `plan-internal-audit` | `/emberdoor-assurance:plan-internal-audit [year]` | `/emberdoor-assurance:plan-internal-audit 2027` |
| `prepare-audit-file` | `/emberdoor-assurance:prepare-audit-file [request list file]` | `/emberdoor-assurance:prepare-audit-file audit/request-list.csv` |
| `test-controls` | `/emberdoor-assurance:test-controls [control]` | `/emberdoor-assurance:test-controls "payments are approved by a second person"` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `plan-internal-audit` | Use for a yearly internal audit plan, when someone asks "what should we check first", or when a planned examination is late. Not for testing one control (test-controls), for the documents an examiner asked for (prepare-audit-file) or for a review of code (emberdoor-core audit sweep). | the owner's answers + project files -> .emberdoor/registers/audit-units.json, checked |
| `prepare-audit-file` | Use when someone sends a request list ("prepared by client", PBC list, documents for the audit, documents for the grant check) or when an examination has a date. It sends nothing and gives no opinion. Not for testing whether a control works (test-controls), for deciding what to examine (plan-internal-audit) or for checking code against a law (emberdoor-legal compliance-scan). | request list + project files -> .emberdoor/registers/audit-requests.json, checked |
| `test-controls` | Use when someone asks "does this approval really happen", "test our controls", or before an examiner tests them. The person chooses the sample; this skill never picks or sizes one. Not for collecting requested documents (prepare-audit-file), for deciding what to examine (plan-internal-audit) or for testing software (emberdoor-quality test-plan). | one control + its records -> .emberdoor/registers/control-tests.json, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `plan-internal-audit` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `prepare-audit-file` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `test-controls` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `audit-file-preparer` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `controls-tester` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `internal-audit-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `audit-file-preparer` | Use when an auditor, grant examiner or customer sent a list of requested documents and each item needs its file and fingerprint, or a reason. Do not use to test a control (controls-tester), to plan examinations (internal-audit-analyst), or to send anything. | `handoff.v2` → `.emberdoor/blackboard/<wave>/audit-file-preparer.json` |
| `controls-tester` | Use to re-perform one control over one period from the records and write the test down so a second person can repeat it. Do not use to choose or size a sample (a person does), to plan what gets examined (internal-audit-analyst), or to test software. | `handoff.v2` → `.emberdoor/blackboard/<wave>/controls-tester.json` |
| `internal-audit-analyst` | Use to examine another team's work against a named written criterion that you did not help produce, or to plan which areas are examined. Do not use to test one control over a period (controls-tester), to assemble an examiner's request list (audit-file-preparer), or to review code. | `handoff.v2` → `.emberdoor/blackboard/<wave>/internal-audit-analyst.json` |
<!-- gen:agents:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Che cosa non fa

- Non giudica se un documento è corretto, se un campione basta o se un livello di rischio è giusto.
- Non manda nulla a chi controlla. Lo fai tu.
- Non scrive ancora relazioni di revisione o carte di lavoro.
- Un file registrato senza impronta passa il controllo, e le modifiche successive non si vedono.
