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
foundry register check enterprise-risks
```

Ogni rischio dice che cosa è vero oggi, che cosa può succedere e che cosa provocherebbe. Ha un responsabile,
una scelta su come trattarlo e un giorno in cui riguardarlo. Il controllo indica il rischio il cui giorno è
passato, la scelta senza un lavoro che la realizzi e il rischio che nessuno ha accettato. Se nessuno sa
difendere una cifra in euro, il costo si scrive in giorni.

## Quali regole valgono, e che cosa fai per ciascuna

Skill `/foundry-risk:map-obligations`, elenco `obligation-controls`. Ogni riga lega una regola alla sua fonte, al
responsabile, al controllo e a ciò che mostra che il controllo funziona. Una regola senza controllo viene
segnalata, e così un controllo che non ha nulla da mostrare. Se una regola vale per te lo dice una persona, per nome.
Le scadenze restano nell'unico calendario degli obblighi di [foundry-business](/foundry/it/plugins/business/).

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
<!-- gen:enable:end -->

## Skill

<!-- gen:skills:start -->
<!-- gen:skills:end -->

## Agenti

<!-- gen:agents:start -->
<!-- gen:agents:end -->

## Hook

<!-- gen:hooks:start -->
<!-- gen:hooks:end -->

## Che cosa non fa

- Non può vedere un rischio, una regola o un'attività che nessuno ha scritto.
- Non dice che sei in regola, che un controllo basta o che ripartiresti in tempo.
- Non moltiplica e non ordina: probabilità per costo la mostra la skill, non il controllo.
- Il fascicolo per le regole contro i reati finanziari, quello delle indagini e i registri dei modelli non sono
  ancora costruiti, e non ci sono agenti di ruolo.
