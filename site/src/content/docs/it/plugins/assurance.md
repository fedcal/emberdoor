---
title: foundry-assurance
description: "Prepara il lavoro per una verifica: i documenti chiesti da chi controlla, le prove sui controlli e il piano di audit. Non dà giudizi."
sidebar:
  order: 15
last_reviewed: "2026-12-24"
---

`foundry-assurance` è **in incubazione** e spento in partenza. Serve quando qualcuno sta per esaminare il
tuo lavoro, o quando vuoi esaminarlo tu per primo. Tiene tre elenchi e li controlla.

:::caution[Non dà alcuna garanzia]
Non emette mai un giudizio di revisione, un certificato o una conclusione, e non sceglie mai un campione.
Spettano al revisore o alla persona che risponde della prova.
:::

Ogni elenco è un file del tuo progetto, `.foundry/registers/<nome>.json`, oppure un `.csv` salvato da un
foglio di calcolo. Ogni controllo finisce allo stesso modo: **0** tutte le regole sono rispettate, **1** c'è
qualcosa da guardare, **2** non è stato possibile misurare. Un 2 non vale mai come un esito positivo.

Il nome nel PATH è `foundry.mjs`. [Come lanciare il comando](/foundry/it/start/installation/) mostra il percorso e l'alias.

## I documenti chiesti da chi controlla

Skill `/foundry-assurance:prepare-audit-file`, elenco `audit-requests`.

```bash
foundry register check audit-requests
```

Una riga per ogni voce della richiesta. Il controllo indica la voce senza file, quella messa da parte senza
un motivo e un nome, il giorno già passato e il documento cambiato dopo che l'hai registrato (quando la riga
contiene la sua impronta).

```text
.foundry/registers/audit-requests.json:16  pbc-07  file  ready-without-file: is empty. Ready means the file is here.
```

## Un controllo è stato fatto davvero?

Skill `/foundry-assurance:test-controls`, elenco `control-tests`. Una riga è una prova su un controllo in un
periodo. Vengono segnalati chi prova un controllo di cui è responsabile, un campione più grande del numero di
casi e un risultato che non torna con il numero di eccezioni. Chi ha scelto il campione è registrato per nome,
e il nome di un agente non è accettato.

## Che cosa esaminare, e quando

Skill `/foundry-assurance:plan-internal-audit`, elenco `audit-units`. Una riga per ogni parte dell'attività che
si può esaminare. Il controllo indica la parte senza un livello di rischio, l'esaminatore che è anche
responsabile di quella parte, il giorno previsto già passato e la parte esclusa dal piano senza un motivo e un nome.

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

- Non giudica se un documento è corretto, se un campione basta o se un livello di rischio è giusto.
- Non manda nulla a chi controlla. Lo fai tu.
- Non ha ancora agenti di ruolo e non scrive relazioni di revisione o carte di lavoro.
- Un file registrato senza impronta passa il controllo, e le modifiche successive non si vedono.
