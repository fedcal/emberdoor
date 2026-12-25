---
title: Controllare una consegna
description: Descrivere tracker, chat, CI e ambienti in un solo file, e leggere cosa manca, cosa il tuo piano non impone e cosa costa.
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

Usa questa pagina per sapere se la strada da un'attività alla produzione è configurata, prima del primo rilascio o quando
nessuno ne è sicuro. Serve il plugin [`emberdoor-delivery`](/it/plugins/delivery/), che è in incubazione: il formato del
file può ancora cambiare.

Prerequisiti: un progetto con `.emberdoor/` (esegui `emberdoor init`) e il plugin installato e attivo. Il controllo offline non
richiede account né rete.

## 1. Scrivi il file

Crea `.emberdoor/delivery.json`. Questo è il file più piccolo che viene accettato; non è completo, e il controllo lo dirà:

```json title=".emberdoor/delivery.json"
{
  "schema": "tenant.v1",
  "tenant": "orders",
  "components": [{ "id": "api", "path": "backend", "stack": "maven" }],
  "environments": [
    { "schema": "environment.v1", "id": "development", "role": "development", "order": 1 }
  ]
}
```

Uno completo, per Spring Boot, Angular e tre ambienti, è in
`plugins/emberdoor-delivery/examples/spring-boot-angular/delivery.json`. Puoi anche usare la skill
`/emberdoor-delivery:check-delivery`: legge il repository e chiede ciò che non trova.

Gli ambienti possono avere qualsiasi nome e numero. Conta il `role`: `development`, `acceptance`, `production`, oppure `other` per gli altri.
Dei primi tre ne serve almeno uno ciascuno. Più ambienti possono essere `development` o `acceptance`: il lavoro deve allora passare in tutti, nell'ordine
dato da `order`. Un solo ambiente può essere di produzione. Anche il `kind` di un risultato dei test può avere qualsiasi nome, per esempio `security-scan`: ogni tipo che indichi deve passare.

**Non scrivere mai una credenziale in questo file.** Una chiave come `credentials.token` contiene il *nome* di una variabile.
Il valore resta tra i segreti della tua piattaforma.

## 2. Esegui il controllo

```bash
emberdoor delivery check
```

| Codice di uscita | Significato |
|---|---|
| `0` | tutto ciò che questo comando può controllare è in ordine |
| `1` | qualcosa manca, è sbagliato o non è imposto |
| `2` | qualcosa non si è potuto misurare. Non è un esito positivo |

Ogni riga ha uno stato, la parte e chi svolge il lavoro. Le parti da sistemare sono segnate, con sotto le chiavi mancanti.
`configured` vuol dire che il file contiene ciò che serve. Non vuol dire che funzioni, né che un'approvazione sia imposta.

## 3. Chiedi alla tua forge

Offline, un'approvazione è solo ciò che dice il file. Per leggere la regola vera, su GitHub:

1. Crea un token personale di tipo fine-grained, limitato a questo repository, con i permessi di sola lettura **Metadata** e
   **Actions**.
2. Mettilo in una variabile del terminale o della CI, e scrivi il **nome** della variabile in `forge.credentials.token`.
3. Esegui `emberdoor delivery check --online`.

Il comando fa una chiamata per il repository e una per ogni ambiente di accettazione o di produzione. Non scrive nulla.

| Stato di `approval:<ambiente>` | Che cosa significa |
|---|---|
| `enforced` | GitHub ferma il rilascio finché un revisore non approva. Le note dicono se gli amministratori possono aggirare la regola |
| `manual` | niente lo ferma: chiunque possa avviare il workflow può pubblicare. Se il tuo piano non offre la regola, viene indicato quello che la offre |
| `could-not-measure` | non c'è stata una risposta utilizzabile. Non viene mai mostrato come imposto |

Se accetti un'approvazione `manual`, scrivi `"approval": "manual"` in quell'ambiente. Il controllo continua a mostrarla e smette
di contarla tra le cose da sistemare.

## 4. Leggi che cosa costa

L'ultima parte elenca che cosa si paga e su quale account: minuti di CI, uso dei modelli e consumi degli agenti del fornitore.
Emberdoor non paga nulla e non conta i minuti. Imposta sulla piattaforma un budget che fermi l'uso, dalla pagina che il controllo indica.

`limits.modelUsdPerRun` è il massimo che può spendere un'esecuzione di Claude Code avviata da Emberdoor. Nessun comando di questa
versione ne avvia una.

## Gli account che servono

Il tracker, la chat, la forge e i loro piani sono tuoi. Per una parte mancante il controllo indica l'account da creare e la pagina
del fornitore. Il tracker e la chat sono facoltativi.

Sono le automazioni delle piattaforme a spostare i ticket e a inviare gli avvisi; Emberdoor non fa né l'uno né l'altro. Le righe `automation:tracker` e `automation:chat` dicono come attivarle e
quale permesso serve. Sono `configured`, `missing`, oppure `not-checkable` quando nessun programma ha potuto leggerle. Questa versione non ne legge alcuna, quindi controllale tu: il controllo le elenca alla fine.

## Per un altro programma

`emberdoor delivery check --json` stampa lo stesso resoconto come un solo documento JSON. I campi sono in
`plugins/emberdoor-delivery/references/json-output.md`.
