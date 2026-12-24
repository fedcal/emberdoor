---
title: foundry-delivery
description: "In incubazione. Controlla la consegna che le tue piattaforme eseguono: cosa è configurato, cosa manca, cosa il tuo piano non impone e cosa costa."
sidebar:
  order: 6.5
last_reviewed: "2026-12-24"
---

`foundry-delivery` è per un gruppo che ha già un tracker, una chat, una CI e degli ambienti, ma dove nessuno sa dire
in un solo posto se sono pronti a portare un'attività in produzione. Li descrivi in un file. Un comando dice
che cosa è configurato, che cosa manca, che cosa il tuo piano non impone e che cosa costerà.

:::caution[In incubazione]
Questo plugin non è finito ed è spento per impostazione predefinita. Il formato del file e quello dell'output possono
cambiare fino al primo rilascio del ciclo di consegna. Il ciclo **non è disponibile**: leggi
[che cosa non fa ancora](#che-cosa-non-fa-ancora).
:::

## Attivarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `foundry-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/foundry
/plugin install foundry-delivery@foundry
/plugin enable foundry-delivery@foundry
```
<!-- gen:enable:end -->

## Che cosa fa oggi

- Legge `.foundry/delivery.json`, la descrizione della tua consegna, e lo rifiuta quando una chiave è sconosciuta, quando
  due ambienti sono di produzione o quando un valore sembra una credenziale. Il valore non viene mai mostrato.
- Elenca ogni parte con il suo stato e con chi la svolge: la tua piattaforma, Foundry, una persona o nessuno.
- Dice quale piano del tuo fornitore offre ciò che manca, con la pagina che lo afferma e il giorno in cui è stata letta.
- Con `--online` legge da GitHub se un ambiente ferma davvero un rilascio in attesa di una persona. Fa chiamate di sola
  lettura, con il tuo token.
- Chiede conferma prima che Claude scriva `.foundry/delivery.json`, ogni volta. Un override non elimina la domanda.

[Controllare una consegna](/foundry/it/how-to/check-a-delivery/) lo spiega passo per passo.

## Che cosa non fa ancora

- Non tiene un registro delle attività e dei rilasci.
- Non rifiuta una build che non è stata provata. Finché non lo farà, la produzione è protetta solo dalle regole della tua forge.
- Non dà un database o dei file separati a ogni attività.
- `--online` legge solo GitHub. GitLab e Azure DevOps risultano non supportati, con codice di uscita 2.

## Che cosa non farà mai

Sono le tue piattaforme a eseguire la consegna, sui tuoi account e a tue spese. Il plugin non pubblica, non approva, non
fa merge, non sposta un ticket e non invia messaggi. Non ha un proprio account né una chiave condivisa, e non chiama alcun
server di Foundry.

## Agenti

<!-- gen:agents:start -->
Questo plugin non ha agenti.
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `check-delivery` | `/foundry-delivery:check-delivery [--online]` | `/foundry-delivery:check-delivery --online` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `check-delivery` | Use when a project is about to get its first environments, when nobody can say whether the approval of production is enforced, or before a release. Do not use it to deploy, to approve, to write a pipeline or to change a platform's settings. | project + tenant.v1 -> delivery check report |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `check-delivery` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

La domanda su `.foundry/delivery.json` arriva dai gate di scrittura di
[`foundry-core`](/foundry/it/plugins/core/), quindi funziona anche quando questo plugin è spento. Quei gate non vedono un
programma che scrive il file da sé, come `node -e` o `python -c`.

## Contratti

Il file segue `tenant.v1` e ogni suo ambiente segue `environment.v1`. I campi sono in
[Contratti](/foundry/it/reference/contracts/). Un esempio per Spring Boot, Angular e tre ambienti è in
`plugins/foundry-delivery/examples/spring-boot-angular/delivery.json`. L'output di `--json` è descritto in
`plugins/foundry-delivery/references/json-output.md`.
