---
title: emberdoor-platforms
description: "Piattaforme dei fornitori: quali tocca un progetto, di chi sono i tenant e ogni personalizzazione con l'impatto sugli aggiornamenti."
sidebar:
  order: 13
last_reviewed: "2026-12-24"
---

`emberdoor-platforms` è `incubating` e spento di default.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-platforms@emberdoor
/plugin enable emberdoor-platforms@emberdoor
```
<!-- gen:enable:end -->

## Registrare una piattaforma

Esegui `/emberdoor-platforms:record-platform`. Tiene due registri.

| Registro | Una riga è |
|---|---|
| `platform-profile` | un ambiente di una piattaforma: prodotto, edizione, scopo, di chi è il tenant, strumento di esportazione |
| `customisations` | uno scostamento dal prodotto standard: motivo, decisione, responsabile, impatto sugli aggiornamenti |

Le famiglie note sono `sap`, `oracle`, `salesforce`, `servicenow`, `workday` e `microsoft-business`. Una piattaforma
che non riesci a identificare si scrive `not-known` e viene segnalata; non viene mai indovinata. Un tenant di
produzione non tuo richiede un documento di autorizzazione.

```bash
emberdoor.mjs register check platform-profile
emberdoor.mjs register check customisations
```

I controlli escono con 0 se sono puliti, 1 con rilievi e 2 quando non possono misurare.

Quando una esecuzione ha sia segnalazioni sia qualcosa che non ha potuto misurare, esce con 2 e le segnalazioni vengono comunque stampate.
I due script qui sotto in quel caso escono con 1, e dicono anche che cosa non hanno potuto misurare.

## Chi ha quali permessi

Esporta dalla piattaforma l'elenco degli utenti, poi:

```bash
node <plugin>/scripts/check-platform-access.mjs --users users.csv --policy access-policy.json
```

Scrivi tu quali due ruoli una persona non deve mai avere insieme, quali ruoli sono da amministratore e dopo quanti giorni senza
accessi il loro account va segnalato. Non si collega a nulla. Un elenco più vecchio di quanto accetti risponde 2.
Lo stesso vale per un ruolo indicato da te che nell'elenco non ha nessuno, perché lì potrebbe essere scritto in un altro modo: mettilo in
`unusedRoles` dopo aver controllato.

## Prima della prossima versione del fornitore

Il registro `platform-retests` tiene una nuova prova per ogni personalizzazione, con la pagina del fornitore che dà il giorno.

```bash
emberdoor.mjs register check platform-retests
node <plugin>/scripts/plan-platform-release.mjs --release "<nome>" --out plan.json
```

Il controllo trova la personalizzazione che nessuno riprova, la prova in ritardo o fallita e quella eseguita in produzione. Lo
script scrive il piano solo quando ogni personalizzazione ha la sua prova, e ogni estensione o integrazione ha un file di test
che la nomina.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `platform-configuration-engineer` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `platform-fit-analyst` | `opus` | `high` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `platform-configuration-engineer` | Use when metadata, configuration or extension code of a packaged platform is being changed, in the project's files, to record it with its reason and a test. Do not use to deploy, to sign in to a tenant, or to decide whether to customise (platform-fit-analyst). | `handoff.v2` → `.emberdoor/blackboard/<wave>/platform-configuration-engineer.json` |
| `platform-fit-analyst` | Use when a requirement is about to be met by customising a packaged platform (SAP, Salesforce, ServiceNow and the like): use the standard, configure, extend, or change the process. Do not use to make the change (platform-configuration-engineer) or choose a platform. | `handoff.v2` → `.emberdoor/blackboard/<wave>/platform-fit-analyst.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `record-platform` | `/emberdoor-platforms:record-platform` (nessun argomento) | `/emberdoor-platforms:record-platform` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `record-platform` | Use before working on a packaged platform or before the vendor's next release. It reads project files only and never signs in to a tenant. | repository and owner answers -> platform-profile and customisations registers |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `record-platform` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Mai

Non afferma mai quali siano le licenze, la roadmap o le condizioni di supporto di un fornitore senza una fonte
datata che puoi aprire. Non accede a un tenant, e il registro non viene confrontato con il tenant.
