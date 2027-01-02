---
title: Aggirare o disattivare un gate
description: "Consentire un solo comando, percorso o scrittura bloccati con un override a scadenza, o spegnere un gate con la sua impostazione, e cosa resta non protetto."
sidebar:
  order: 2
last_reviewed: "2026-12-24"
---

Usa questa pagina quando un gate di Emberdoor ha bloccato qualcosa che ti serve. Scegli l'opzione più
stretta che funziona. Per scoprire quale gate è scattato cerca il messaggio in
[Risolvere un errore di Emberdoor](/it/how-to/troubleshooting/).

Prerequisiti: un progetto con `.emberdoor/` (esegui `emberdoor init`) e un editor di testo. Ogni modifica
qui sotto la fai tu. La regola `emberdoor-config-write` impedisce a Claude di scrivere
`.emberdoor/config.json`, `overrides.json`, `approvals.json` e `decisions.jsonl` tramite Bash, e il gate di scrittura ti
passa come richiesta una Edit su questi file.

## Scegli un'opzione

| Obiettivo | Opzione |
|---|---|
| Consentire un tipo di comando Bash o PowerShell bloccato | [Aggiungi un override a scadenza](#aggiungi-un-override-a-scadenza) con l'id della regola |
| Consentire scritture su un percorso protetto | id di override `protected-path`, oppure togli il glob da `protectedPaths` |
| Consentire la prima scrittura su un file mai letto nella sessione | id di override `read-before-write`, oppure `readBeforeWrite: false` |
| Smettere di cercare segreti | `secretScan: false` (non esiste override) |
| Disattivare il controllo delle dichiarazioni di completamento | `verifyOnStop: false` (non esiste override) |
| Consentire ritorni più grandi dai subagenti | alza `handoffSummaryTokenBudget` (default `300`) |
| Spegnere il gate dei connettori | `connectors.gate: false` |
| Trasformare i rifiuti Bash in richieste | `enforcement: "warn"` |
| Spegnere il gate sui test di sicurezza attivi | `testAuthorizationGate` con `disabled: true` e un `reason` (non esiste override) |
| Spegnere la domanda prima di una modifica in produzione | `service.changeGate.enabled: false` (non esiste override) |
| Spegnere gli altri gate | `enforcement: "off"` |

## Aggiungi un override a scadenza

Gli id sovrascrivibili sono otto delle nove regole Bash (`rm-recursive-force`,
`git-push-force`, `git-reset-hard-remote`, `git-clean-force`, `db-drop`, `chmod-777`,
`curl-pipe-shell`, `history-rewrite`) più `git-discard-work`,
`git-commit-default-branch`, `protected-path` e `read-before-write`. La nona,
`emberdoor-config-write`, non ha override: protegge lo stesso `overrides.json`, quindi una voce che
la nomina non ha alcun effetto. Il rilevamento dei
segreti, il controllo di completamento, il firewall dei subagenti e il gate dei connettori non hanno
un id di override. Un altro tipo di id non è di un gate: `old-edition:<id>` tiene di proposito una citazione
nella ricerca di [emberdoor-standards](/it/plugins/standards/#tenere-una-citazione-di-proposito).

1. Apri `.emberdoor/overrides.json` nel tuo editor. Crealo se non esiste.
2. Aggiungi una voce con l'id del messaggio di blocco. In pratica servono tutti e tre i campi:

   ```json
   {"overrides":[{"gate":"git-push-force","reason":"release branch rewrite agreed in #123","expires":"2026-12-31"}]}
   ```

   `expires` è una data `YYYY-MM-DD`. Una voce senza `expires` non è valida e non viene onorata. Una
   voce con data precedente a oggi è scaduta e non viene onorata, e `emberdoor doctor` fallisce con
   `no expired gate overrides still in the file`.
3. Riesegui il comando bloccato. Il gate lo lascia passare. Per una regola Bash registra anche un
   evento `gate_override_used` in `.emberdoor/metrics/events.jsonl`, con la lunghezza e un hash del
   tuo motivo, mai il testo.
4. Cancella la voce quando hai finito. Progetti annidati: l'override deve essere attivo in ogni
   directory `.emberdoor/` tra la directory di lavoro e la cima della catena di policy, quindi un
   override nel solo progetto interno non libera un gate che il progetto esterno applica.

Un override libera la regola per ogni comando che la soddisfa fino a `expires`, non per un solo
comando. Non libera le altre regole che lo stesso comando soddisfa.

## Cambia invece un'impostazione

Modifica `.emberdoor/config.json`. Un valore del tipo sbagliato viene ignorato con un messaggio di
`emberdoor doctor`, e resta in vigore il default.

| Chiave | Tipo | Default | Effetto |
|---|---|---|---|
| `enforcement` | `"gate"`, `"warn"`, `"off"` | `"gate"` | `warn` trasforma i rifiuti delle regole Bash in richieste; nega comunque le scritture di segreti e non tocca il controllo di completamento né il firewall. `off` disattiva le regole Bash, il gate di scrittura (segreti, percorsi protetti, read-before-write), il controllo di completamento, il firewall dei subagenti e il gate dei connettori. |
| `secretScan` | booleano | `true` | `false` spegne ogni rilevatore di segreti. |
| `verifyOnStop` | booleano | `true` | `false` spegne il controllo delle dichiarazioni di completamento. |
| `readBeforeWrite` | booleano | `true` | `false` spegne l'escalation read-before-write. |
| `defaultBranchCommit` | `"off"`, `"ask"`, `"deny"` | `"ask"` | Che cosa succede quando Claude fa un commit sul ramo predefinito. `deny` rifiuta anche con `enforcement: "warn"`; `off` non dice nulla. |
| `protectedPaths` | array di glob | circa 40 glob integrati | Sostituisce la lista. Un profilo può aggiungere ma mai rimuovere i default. |
| `handoffSummaryTokenBudget` | numero positivo | `300` | Una risposta di un subagente oltre tre volte questo valore viene rifiutata. |
| `connectors.gate` | booleano | attivo se assente | `false` spegne il gate dei connettori. |
| `lateralStrike` | `"off"`, `"warn"`, `"block"` | `"off"` | Modalità dello strike check. Agisce solo con `lateral.enabled: true`, ed `enforcement: "off"` non lo spegne. |

## Che cosa resta non protetto

- Un override o `off` fa cessare i controlli sul pattern corrispondente. Erano comunque corrispondenze
  di pattern sul testo del comando; vedi [Limiti](/it/start/limits/).
- `enforcement: "off"` silenzia anche il firewall dei subagenti e il gate dei connettori, cosa che il
  nome "enforcement" non lascia prevedere.
- `secretScan: false` toglie l'unico controllo sulle credenziali in Write ed Edit.

## Verifica

Esegui `emberdoor doctor`. Controlla che `no expired gate overrides still in the file` e
`every setting in config.json has the right type` passino; esce con `0` solo quando passa ogni
controllo.
