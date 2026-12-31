---
title: Controllare una consegna
description: Descrivere tracker, chat, pipeline e ambienti in un solo file, e leggere cosa manca, cosa la tua piattaforma non impone e cosa costa.
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

Usa questa pagina per sapere se la strada da un'attività alla produzione è descritta per intero, prima del primo rilascio o quando
nessuno sa con certezza chi lo approva. Serve il plugin [`emberdoor-delivery`](/it/plugins/delivery/), che è in incubazione.

Prerequisiti: un progetto con `.emberdoor/` (esegui `emberdoor init`) e il plugin installato e attivo. Il controllo offline non
richiede account né rete.

Due parole usate qui: la **piattaforma del codice** è dove si trova il tuo repository, per esempio GitHub; un **ambiente** è un posto in
cui la tua applicazione è in funzione, per esempio un server di prova.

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

**I tuoi ambienti.** Possono essere quanti vuoi, con qualsiasi nome, e ognuno può avere una `label` nella tua lingua. Conta il `role`:
`development` (sviluppo), `acceptance` (collaudo, dove le persone provano un rilascio), `production` (produzione) oppure `other`. Più
ambienti possono avere lo stesso ruolo, ma uno solo può essere di produzione. Se ne hai uno per regione o per cliente, descrivine uno.

**Se fai a meno di un ruolo,** scrivi il perché. Il controllo smette di chiederlo:

```json
{ "notUsed": [{ "role": "acceptance", "reason": "un solo cliente, che lo prova in sviluppo" }] }
```

Più ambienti possono essere `development` o `acceptance`: il lavoro deve allora passare in tutti, nell'ordine dato da `order`. Anche il `kind` di un
risultato dei test può avere qualsiasi nome, per esempio `security-scan`; ogni tipo che indichi deve passare.

**Chi può approvare.** Elenca gli account in `approvers`, dentro ogni ambiente. Quando l'elenco manca o è vuoto, lì **nessuno** può
approvare, e per la produzione nessuno può confermare: [`reconcile`](/it/plugins/delivery/#il-registro) termina con codice di uscita 2 e dice perché.

```json
{ "id": "production", "approvers": [{ "provider": "github", "accountId": "1002" }] }
```

**Non scrivere mai una credenziale in questo file.** Una chiave come `credentials.token` contiene il *nome* di una variabile.
Il valore resta tra i segreti della tua piattaforma.

## 2. Esegui il controllo

```bash
emberdoor delivery check
```

| Codice di uscita | Significato |
|---|---|
| `0` | il file è completo. Non è stato provato nulla |
| `1` | c'è qualcosa da sistemare: una chiave o un file manca, è sbagliato o non è imposto |
| `2` | qualcosa non si è potuto misurare. Non è un esito positivo |

Non fare del codice di uscita `0` l'unica condizione per unire una modifica che può cambiare il file di consegna: chi modifica il file
decide che cosa vuol dire completo. Una persona deve rivederlo.

Il risultato e le cose da sistemare vengono per primi. Seguono ciò che il controllo non può sapere, poi ogni parte con il suo stato e con chi svolge il lavoro.

- Guarda se le cartelle, gli script e i runbook indicati nel file si trovano nel progetto. Non li esegue.
  Un comando parte dalla radice del repository, quindi i suoi percorsi iniziano da lì, anche se la tua pipeline lavora in un'altra cartella.
- Confronta il repository scritto nel file con i remote git di questa cartella. Se è diverso, è una cosa da sistemare.
- `configured` vuol dire che il file contiene ciò che serve. Non vuol dire che funzioni, né che un'approvazione sia imposta.

## 3. Chiedi alla tua piattaforma del codice

Offline, un'approvazione è solo ciò che dice il file. Per leggere la regola vera, su GitHub:

1. Crea un token personale di tipo fine-grained, limitato a questo repository, con i permessi di sola lettura **Metadata** e
   **Actions**.
2. Mettilo in una variabile del terminale o della pipeline, e scrivi il **nome** della variabile in `forge.credentials.token`.
3. Esegui `emberdoor delivery check --online`.

Il comando fa una chiamata per il repository e una per ogni ambiente che richiede un'approvazione. Non scrive nulla. Il resoconto indica
l'indirizzo, il repository e la variabile usati. Se la variabile non contiene una credenziale di GitHub, non viene inviata.

| Stato di `approval:<ambiente>` | Che cosa significa |
|---|---|
| `enforced` | GitHub ha una regola per questo ambiente: un job che lo nomina aspetta che un revisore approvi. Il controllo non legge i tuoi workflow, quindi verifica che il job che pubblica lo nomini |
| `manual` | niente lo ferma: chiunque possa avviare il workflow può pubblicare. Se il tuo piano non offre la regola, viene indicato quello che la offre |
| `could-not-measure` | non c'è stata una risposta utilizzabile, oppure i tuoi job girano su un'altra pipeline. Non viene mai mostrato come imposto |

Se accetti un'approvazione `manual`, scrivi `"approval": "manual"` in quell'ambiente, oppure `"ticket"` se una persona approva in un
ticket di modifica. Il controllo continua a mostrarla e smette di contarla tra le cose da sistemare.

## 4. Leggi che cosa costa

L'ultima parte elenca che cosa si paga e su quale account: i minuti della pipeline e i consumi degli agenti del fornitore. Emberdoor non
paga nulla e non conta i minuti. Imposta sulla piattaforma un budget che fermi l'uso, dalla pagina che il controllo indica. `--plans`
aggiunge ciò che offrono i piani dei fornitori, con la pagina e il giorno in cui è stata letta.

## Gli account che servono

Il tracker, la chat, la piattaforma del codice e i loro piani sono tuoi. Per una parte mancante il controllo indica l'account da creare e la
pagina del fornitore. Il tracker e la chat sono facoltativi.

## Le automazioni del tracker e della chat

Sono le automazioni delle piattaforme a spostare i ticket e a inviare gli avvisi; Emberdoor non fa né l'uno né l'altro. Ognuna la attiva una
persona. Le righe che iniziano con `automation:` dicono che cosa scrivere, quale permesso serve e, per Jira, quanti passaggi consente ogni piano.

- **Jira.** Una regola per ogni cambio di colonna che un evento può provocare: nome, attivazione, condizione e colonna. Le colonne sono
  quelle di `tracker.stateMap`: un nuovo branch sposta il ticket nella prima che significa `in-progress`, un rilascio in produzione
  nell'ultima che significa `done`. Dai alla regola esattamente quel nome. Il controllo dice per quali colonne non c'è una regola: lì il ticket lo sposta una persona.
- **Un altro tracker.** Il modo previsto dal fornitore, con la sua pagina.
- **Slack e Teams.** Il comando da scrivere nel canale, con il tuo repository e gli eventi che avviano una consegna, e che cosa mostra ogni avviso.
  Senza gli eventi [l'app di GitHub](https://docs.github.com/en/integrations/how-tos/slack/customize-notifications) avvisa solo delle esecuzioni avviate da una pull request, e nessuno sa di un rilascio che aspetta.

Senza rete sono `not-checkable`. Con `--online` ognuna è:

| Stato | Che cosa significa |
|---|---|
| `active` | la regola è stata vista: Jira ne ha una con quel nome, attiva, per questo progetto. Che cosa fa la regola non è stato letto. Oppure una persona ha detto che ha funzionato |
| `missing` | Jira non ha quella regola, oppure è spenta o riguarda un altro progetto; oppure il file non dice come è collegato il canale. Codice di uscita 1 |
| `could-not-measure` | nessun programma può leggerla. Codice di uscita 2 |

Jira mostra le sue regole solo a un amministratore, e a un indirizzo che contiene il cloud id del sito. Non dare quel diritto all'account di
lettura solo per questo. Sposta un ticket di prova, o aspetta un avviso di prova, e scrivi che cosa hai visto nelle impostazioni del progetto. Il controllo mostra la voce da copiare:

```json
{ "delivery": { "automationsSeen": [
  { "id": "automation:tracker:branch-created", "for": "Emberdoor: Branch created -> In Progress", "by": "Ada Example", "at": "2026-12-31" }
] } }
```

Vale per quella regola, parola per parola. Se rinomini la colonna, il controllo lo chiede di nuovo. Se è Jira a dire che la regola non c'è, la tua voce non conta.

## Per un altro programma

`emberdoor delivery check --json` stampa lo stesso resoconto come un solo documento JSON. Ogni frase ha un codice, così un programma può
mostrarla in un'altra lingua. I campi e i codici sono in `plugins/emberdoor-delivery/references/json-output.md`.
