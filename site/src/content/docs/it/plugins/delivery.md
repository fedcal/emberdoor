---
title: emberdoor-delivery
description: "In incubazione. Controlla la consegna che le tue piattaforme eseguono: cosa è configurato, cosa manca, cosa la tua piattaforma non impone e cosa costa."
sidebar:
  order: 6.5
last_reviewed: "2026-12-24"
---

`emberdoor-delivery` risponde in un solo posto a una domanda: prima della produzione viene davvero chiesto a una persona? È per un gruppo che
ha già un tracker, una chat, una pipeline e degli ambienti. Li descrivi in un file. Un comando dice che cosa è configurato, che cosa manca,
che cosa la tua piattaforma non impone e che cosa costa.

:::caution[In incubazione]
Questo plugin è spento per impostazione predefinita, e oggi è un controllo. Il ciclo di consegna che prepara **non è disponibile**: leggi
[che cosa non fa ancora](#che-cosa-non-fa-ancora). Il formato del file è fissato; altre parti lo useranno.
:::

## Attivarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-delivery@emberdoor
/plugin enable emberdoor-delivery@emberdoor
```
<!-- gen:enable:end -->

## Che cosa fa oggi

- Legge `.emberdoor/delivery.json`, la descrizione della tua consegna. Rifiuta una chiave sconosciuta, due ambienti di produzione e un
  valore che sembra una credenziale, senza mostrarlo. Riconosce i tipi di credenziale noti, non tutti.
- Guarda se le cartelle, gli script e i runbook indicati nel file sono nel progetto, e se il file nomina il repository da cui viene
  questa cartella. Non esegue nulla.
- Elenca ogni parte con il suo stato e con chi la svolge: la tua piattaforma, Emberdoor, una persona o nessuno.
- Dice quale piano del tuo fornitore offre ciò che manca, con la pagina che lo afferma e il giorno in cui è stata letta.
- Con `--online` legge da GitHub se un ambiente ha una regola che ferma un job finché una persona non approva. Fa chiamate di sola
  lettura, con il tuo token. Non legge i tuoi workflow: aspetta solo un job che nomina l'ambiente.
- Chiede conferma prima che Claude scriva `.emberdoor/delivery.json` con uno strumento per i file o con un comando che nomina il file. Un
  override non elimina la domanda. [Alcuni modi non vengono visti](#hook).

[Controllare una consegna](/it/how-to/check-a-delivery/) lo spiega passo per passo.

Quando una esecuzione ha sia segnalazioni sia qualcosa che non ha potuto misurare, esce con 1.

## Che cosa non fa ancora

- Non tiene un registro delle attività e dei rilasci.
- Non rifiuta una build che non è stata provata. Finché non lo farà, la produzione è protetta solo dalle regole della tua piattaforma del codice.
- Non dà un database o dei file separati a ogni attività.
- `--online` legge solo il sito pubblico di GitHub. Con GitLab, Azure DevOps, un tuo server o un'altra pipeline il codice di uscita è 2.
- Non legge se le automazioni del tracker e della chat sono attive. Le elenca perché tu le guardi.
- Accetta un solo ambiente di produzione.

## Che cosa non farà mai

Sono le tue piattaforme a eseguire la consegna, sui tuoi account e a tue spese. Il plugin non pubblica, non approva, non
fa merge, non sposta un ticket e non invia messaggi. Non ha un proprio account né una chiave condivisa, e non chiama alcun
server di Emberdoor.

## Agenti

<!-- gen:agents:start -->
Questo plugin non ha agenti.
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `check-delivery` | `/emberdoor-delivery:check-delivery [--online]` | `/emberdoor-delivery:check-delivery --online` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `check-delivery` | Use when a project is about to get its first environments, when nobody can say whether the approval of production is enforced, or before a release. Do not use it to deploy, to approve, to write a pipeline or to change a platform's settings. | project + tenant.v1 -> delivery check report |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `check-delivery` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

La domanda su `.emberdoor/delivery.json` arriva dai gate di scrittura di
[`emberdoor-core`](/it/plugins/core/), quindi funziona anche quando questo plugin è spento. Quei gate leggono il testo di un
comando: non chiedono quando un programma scrive il file da sé (`node -e`, `python -c`), quando il nome del file arriva da una variabile o
da un altro comando, o quando lo cambia git (`git apply`, `git checkout`). Rivedi il file in una pull request come ogni altro.

## Contratti

Il file segue `tenant.v1` e ogni suo ambiente segue `environment.v1`. I campi sono in
[Contratti](/it/reference/contracts/). Entrambi sono pubblicati: una modifica è una nuova versione. Per un campo che non hanno,
usa `extra`: nulla lo legge, e il controllo lo nomina. Un esempio per Spring Boot, Angular e tre ambienti è in
`plugins/emberdoor-delivery/examples/spring-boot-angular/delivery.json`. L'output di `--json` è descritto in
`plugins/emberdoor-delivery/references/json-output.md`.
