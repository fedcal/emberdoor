---
title: emberdoor-mobile
description: "Controlli per progetti Android, iOS, React Native e Flutter, limiti delle schede degli store e piani di rilascio, letti dai file del repository."
sidebar:
  order: 16
last_reviewed: "2026-12-25"
---

`emberdoor-mobile` è **in incubazione** ed è spento di base. Legge i file di un progetto mobile prima
del caricamento. Non compila l'app, non la carica, non la pubblica e non modifica un rilascio.

:::caution
I controlli sono stati provati solo su casi di prova, mai su un'app vera. Leggono i file del
repository: non il manifesto unito, il pacchetto compilato o le console degli store.
:::

Ogni controllo termina allo stesso modo: **0** nessun difetto, **1** ci sono difetti, **2** qualcosa non
si è potuto misurare. Una riga da rivedere non è mai un esito positivo. La skill è
`emberdoor-mobile:check-mobile`.

| Controllo | Che cosa guarda |
|---|---|
| `check-android.mjs` | livello API di destinazione, manifesto e sicurezza di rete, chiavi di firma nel repository |
| `check-ios.mjs` | sicurezza del trasporto, esportazione, manifesto privacy, testi dei permessi, versione minima, versione di Xcode |
| `check-cross-platform.mjs` | la rinuncia alla New Architecture e le dipendenze native di React Native; pubspec, versione e lock di Flutter |
| `check-store-listing.mjs` | i campi della scheda contro il limite di ogni store, in byte dove lo store conta i byte |
| `check-account-deletion.mjs` | se un'app che crea account mostra un modo per cancellarli; sempre da rivedere |
| `check-release-plan.mjs` | un piano di rilascio che conta di tornare indietro su una build già installata, o senza interruttore di emergenza o corsia di correzione |

Livelli, limiti e versioni sono dati con data e fonte; quando la data è vecchia, rileggi la fonte.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-mobile@emberdoor
/plugin enable emberdoor-mobile@emberdoor
```
<!-- gen:enable:end -->

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `mobile-engineer` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `mobile-engineer` | Delegate here before a store submission or when writing a mobile release plan. It uploads and publishes nothing. For an adversarial security review use appsec-reviewer; for web React or Angular use the web engineers. | `review.v1` → `.emberdoor/blackboard/<wave>/mobile-engineer.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `check-mobile` | `/emberdoor-mobile:check-mobile [project folder]` | `/emberdoor-mobile:check-mobile ./my-app` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `check-mobile` | Use before a store submission or when writing a mobile release plan. It reads repository files only; it uploads and publishes nothing. | project folder -> findings per row, exit 0/1/2 |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `check-mobile` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->
