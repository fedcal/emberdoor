---
title: emberdoor-service
description: "Gestione dei servizi: cosa promette ogni servizio in funzione e una revisione di prontezza prima di dichiararlo in esercizio."
sidebar:
  order: 12
last_reviewed: "2026-12-24"
---

`emberdoor-service` è `incubating` e spento di default. Usa il registro `landscape` di `emberdoor-dev`, che installa
come dipendenza.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core, emberdoor-dev`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-service@emberdoor
/plugin enable emberdoor-service@emberdoor
```
<!-- gen:enable:end -->

## Portare un sistema in esercizio

Esegui `/emberdoor-service:transition-to-run`. Tiene due registri.

| Registro | Una riga è |
|---|---|
| `services` | un servizio: sistema, responsabile, orari, obiettivi, canale di supporto, runbook di ripristino, dipendenze |
| `readiness` | una delle sette cose che servono: obiettivi, percorso degli allarmi, ripristino provato, rollback provato, runbook, responsabile raggiungibile, errori noti |

```bash
emberdoor.mjs register check services
emberdoor.mjs register check readiness
```

Un sistema segnato `run` nel landscape senza una voce di servizio è un rilievo. Nella revisione di prontezza una
riga è `evidence-present`, con un file o l'output di un comando, oppure `gap`. Una lacuna resta un rilievo finché
una persona non la accetta con un motivo e una data di scadenza. Anche un servizio dichiarato `in-service` senza
revisione è un rilievo.

I controlli escono con 0 se sono puliti, 1 con rilievi e 2 quando non possono misurare.

Quando una esecuzione ha sia segnalazioni sia qualcosa che non ha potuto misurare, esce con 2 e le segnalazioni vengono comunque stampate.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `service-manager` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `service-manager` | Use when a system is about to be, or already is, relied on by someone other than its author: its service definition, readiness review and periodic review. Do not use to set objectives (sre-planner), deploy, run an incident, or write a change record. | `handoff.v2` → `.emberdoor/blackboard/<wave>/service-manager.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `review-service` | `/emberdoor-service:review-service` (nessun argomento) | `/emberdoor-service:review-service` |
| `transition-to-run` | `/emberdoor-service:transition-to-run` (nessun argomento) | `/emberdoor-service:transition-to-run` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `review-service` | Use for a monthly service review, after a deployment, or when the same thing broke twice. It deploys and repairs nothing. | tracker-item.v1 export, incident rows, addresses to look at -> report, live check, problems register, exit codes |
| `transition-to-run` | Use before declaring a system in service, or when a system others use has no written contract. Not for writing the objectives (use define-slo), deploying, or running an incident. | landscape, runbooks and SLO files -> services and readiness registers |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `review-service` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `transition-to-run` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Mai

Non dichiara mai un valore di disponibilità che non abbia calcolato dai tuoi dati, e non gestisce nulla mentre non
ci sei. Un controllo pulito non dice che l'evidenza è sufficiente.

## Rivedere un servizio in funzione

`/emberdoor-service:review-service` guarda indietro. Ogni limite lo scegli tu, e nessuno ha un valore predefinito.

- `service-level-report.mjs --file <items.json>` legge un export salvato del tuo tracker: gli incidenti per gravità, il tempo
  fino alla prima risposta e al ripristino, e i cambiamenti seguiti da un incidente. Ogni cifra ha accanto il numero di casi.
  Una voce appartiene a un servizio con l'etichetta `service:<id>`. I tempi sono i minuti dentro `service.hours`:
  `"always"`, cioè sempre, oppure per esempio `{ "timeZone": "Europe/Rome", "days": ["mon", "tue", "wed", "thu", "fri"], "from": "09:00", "to": "18:00", "closedOn": ["2026-12-25"] }`.
  I giorni festivi contano, se non li scrivi in `closedOn`. Ogni obiettivo di `service.review.objectives`, per esempio
  `{ "service": "shop", "figure": "restore", "statistic": "p85", "atMostMinutes": 240 }`, risulta raggiunto (`met`) o mancato (`missed`), con il
  valore misurato. I documenti SLO di un servizio sono indicati come non misurati: un tracker non li mostra.
- `live-verify.mjs` manda una sola GET a ogni indirizzo del registro `live-probes`. È spento finché non scrivi
  `service.liveVerify.enabled`, e chiede solo agli host di `service.targets.production`. Ogni richiesta è scritta in
  `.emberdoor/audit/live-verify.jsonl` prima di partire, senza ciò che segue `?`: non tenere chiavi nel percorso. Un host il cui nome porta
  al tuo computer o a una rete privata viene rifiutato, a meno che tu non scriva `service.liveVerify.allowPrivate: true`.
- `problem-check.mjs` trova una causa che è tornata senza una scheda del problema, e una correzione definitiva che non ha retto.

Ognuno risponde 0 quando non c'è nulla da correggere e 2 quando non ha potuto misurare. Gli ultimi due rispondono 1 con i rilievi.

## Chiedere prima di una modifica in produzione

`emberdoor-core` ha un blocco per questo, `production-change`, posto dall'hook `guard-test-authorization.mjs`. È spento finché non lo accendi ed elenchi i tuoi comandi:

```json title=".emberdoor/config.json"
{
  "service": {
    "changeGate": {
      "enabled": true,
      "commands": [
        { "command": "kubectl apply", "target": "shop", "when": ["shop-prod"], "unless": ["--dry-run=client"] },
        { "command": "npm run deploy:prod", "target": "shop" }
      ]
    }
  }
}
```

| Chiave | Che cosa scrivere |
|---|---|
| `command` | il programma e le parole che lo rendono una modifica |
| `target` | il nome del sistema, come lo scrivi nel registro `production-changes` |
| `when` | parole di cui almeno una compare nel comando quando riguarda la produzione. Se manca, conta ogni comando simile |
| `unless` | parole con cui il comando non cambia nulla |

`enabled` è `true` o `false`, senza virgolette. Se manca o è `null`, il gate è spento. Con qualsiasi altro valore non si considera spento: chiede
conferma per ogni comando di shell, e dice che cosa correggere.

Un comando che sta prima di quello elencato, come `git switch main`, conta per `when`. Il testo di un messaggio di commit fra virgolette
non conta, e nemmeno il ramo da cui ne parte uno nuovo. Un comando avviato dentro il messaggio con `$( … )` conta.

Scrivi ogni modifica nel registro `production-changes`: che cosa e perché, come si torna indietro, da quando a quando, chi l'ha chiesta e
chi l'ha approvata. `emberdoor.mjs register show production-changes` elenca i campi, `register example` stampa una prima riga.

- Con una modifica concordata che nomina il sistema ed è nel suo orario, il comando parte, e una riga con l'id della modifica va in
  `.emberdoor/audit/actions.jsonl`.
- Senza, Claude Code ti chiede conferma, e la domanda dice che cosa manca. Dove nessuno può rispondere (`claude -p`, un comando
  iniettato da una skill) il comando è rifiutato.
- Un'emergenza richiede una riga con il tipo `emergency`, lo stato `open`, un orario e un motivo, e nessuna approvazione.
  `service-level-report.mjs` conta queste righe come `emergency changes`.

Che cosa non vede: un comando che non hai elencato, ciò che uno script o un task esegue al suo interno, un programma rinominato, e il
contesto scelto prima da uno strumento, a meno che tu non ometta `when`. Quando la parola che decide sta in una variabile, chiede.
Confronta ciò che è scritto, e chi può scrivere nel progetto può scrivere una modifica.

`emberdoor.mjs gates corpus` stampa quante volte chiede senza motivo: con il suo elenco di esempio, 2 comandi ordinari su 27, entrambi con
un ramo o un task in una variabile. Il tuo elenco darà un'altra cifra.
