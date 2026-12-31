---
title: Controllare una consegna
description: Descrivere tracker, chat, pipeline e ambienti in un solo file, e leggere cosa manca, cosa la tua piattaforma non impone e cosa costa.
sidebar:
  order: 6
last_reviewed: "2026-12-31"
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

Sono le automazioni delle piattaforme a spostare i ticket e a inviare gli avvisi; Emberdoor non fa né l'uno né l'altro. Le righe `automation:tracker` e `automation:chat` dicono come attivarle e
quale permesso serve. Sono `configured`, `missing`, oppure `not-checkable` quando nessun programma ha potuto leggerle. Questa versione non ne legge alcuna, quindi controllale tu: il controllo le elenca alla fine.

## Ottenere il registro delle consegne da GitHub

`emberdoor delivery reconcile` scrive il registro di un'attività a partire da ciò che GitHub mostra. Un progetto si prepara in
quattro passi, in quest'ordine. La prova è stata fatta solo contro un GitHub simulato.

### Passo 1. Metti il file di consegna nel ramo predefinito

Questo è un file piccolo con cui un'attività arriva a `mergeable`. Scrivici i tuoi nomi, il tuo repository e il numero del tuo account.

```json title=".emberdoor/delivery.json"
{
  "schema": "tenant.v2",
  "tenant": "orders",
  "components": [{ "id": "api", "path": "backend", "stack": "maven" }],
  "tracker": { "provider": "github", "project": "example/orders" },
  "forge": { "provider": "github", "repository": "example/orders", "credentials": { "token": "FORGE_READ_TOKEN" } },
  "oneEnvironment": true,
  "environments": [
    { "schema": "environment.v1", "id": "production", "role": "production", "order": 1, "approvers": [{ "provider": "github", "accountId": "1002" }] }
  ]
}
```

`oneEnvironment` dice che la produzione è l'unico ambiente. Se c'è un ramo in cui il lavoro viene unito prima di essere provato,
indicalo invece in `branches.development`. Con un ambiente di sviluppo un'attività si ferma a `dev_queued`.

### Passo 2. Fai dire alla pipeline quanti test sono stati eseguiti

Un controllo verde non lo dice. Per ogni commit pubblica uno stato `emberdoor/tests/<tipo>` per `unit`, per `end-to-end` (a meno
che `endToEnd.skip` dica perché no) e per ogni tipo che i componenti indicano in `results`. La descrizione è
`ran N, failed 0, skipped 0`, con i numeri riportati dal tuo esecutore di test. **Dai un tipo in `results` a ogni pipeline che deve
girare.** Una che non parte, per esempio per un filtro sui percorsi, lascia il suo tipo senza conteggio e l'attività aspetta.
Questa è la parte per `unit`:

```yaml
permissions:
  contents: read # for actions/checkout in a private repository
  statuses: write
steps:
  - uses: actions/checkout@<SHA> # <TAG>
    with:
      ref: ${{ github.event.pull_request.head.sha || github.sha }}
  - id: unit
    run: ./scripts/unit-tests.sh # yours: writes counts=ran N, failed N, skipped N to $GITHUB_OUTPUT
  - if: ${{ !cancelled() }}
    env:
      GH_TOKEN: ${{ github.token }}
      COMMIT: ${{ github.event.pull_request.head.sha || github.sha }}
      COUNTS: ${{ steps.unit.outputs.counts }}
    run: gh api "repos/$GITHUB_REPOSITORY/statuses/$COMMIT" -f state=success -f context=emberdoor/tests/unit -f description="$COUNTS"
```

Sostituisci `<SHA>` e `<TAG>` con il commit e la versione del rilascio di `actions/checkout` che usi.

- Indicare un permesso porta tutti gli altri a nessuno: in un repository privato per il checkout serve `contents: read`
  ([GitHub: permessi](https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions#permissions),
  [actions/checkout](https://github.com/actions/checkout#recommended-permissions)).
- `ref` scarica il commit della pull request. Senza, il job prova il commit che risulterebbe dall'unione e dichiara i
  conteggi per un altro.
- In una pull request da un fork il token può solo leggere: lo stato non viene pubblicato e l'attività aspetta.

### Passo 3. Dai a `reconcile` il modo di leggere GitHub e di scrivere il registro

Sul tuo computer esegui `gh auth login` con un account che può scrivere nel repository e lascia vuota `FORGE_READ_TOKEN`. Anche
git deve poter fare push nel repository (`gh auth setup-git` usa lo stesso accesso).

In un workflow usa un file a parte nel ramo predefinito, come questo:

```yaml title=".github/workflows/delivery-record.yml"
name: delivery-record
on:
  workflow_run:
    workflows: [ci] # il nome della tua pipeline
    types: [completed]
  schedule:
    - cron: '17 * * * *'
  workflow_dispatch:
    inputs:
      task:
        description: Numero di una issue da registrare
permissions:
  contents: read
concurrency:
  group: delivery-record
  cancel-in-progress: false
  queue: max
jobs:
  record:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    permissions:
      contents: write
      actions: read
      checks: read
      statuses: read
      issues: read
      pull-requests: read
      deployments: read
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 0
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          repository: fedcal/emberdoor
          ref: <SHA> # <TAG>
          path: emberdoor-tool
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: 22
      - env:
          GH_TOKEN: ${{ github.token }}
          TASK: ${{ inputs.task }}
        run: |
          if [ -n "$TASK" ]; then
            node emberdoor-tool/plugins/emberdoor-core/bin/emberdoor.mjs delivery reconcile --task "$TASK"
          else
            node emberdoor-tool/plugins/emberdoor-core/bin/emberdoor.mjs delivery reconcile
          fi
```

- **Non avviarlo su `pull_request` o su un `push` al branch della modifica.** Il job sarebbe una pipeline non finita su quel commit
  e l'attività lo aspetterebbe per sempre. `workflow_run`, `schedule` e `workflow_dispatch` girano sul ramo predefinito.
- **Qui non fare mai il checkout del codice della pull request.** Questo job può scrivere nel repository.
- **Emberdoor nel workflow** è un secondo checkout del suo repository, a un commit preciso. Sostituisci `<SHA>` e `<TAG>` con un
  rilascio che ha `delivery reconcile` per GitHub (lo dice il [changelog](/it/project/changelog/)) e ricava il commit con
  `gh api repos/fedcal/emberdoor/commits/<TAG> --jq .sha`. Se il `.claude/settings.json` del progetto elenca dei plugin, abilita lì
  `emberdoor-delivery`, altrimenti il comando risponde che non è abilitato.
- Un'esecuzione senza attività guarda quelle che il registro ha già. Per ognuna nuova avvia il workflow a mano con il numero.

### Passo 4. Esegui un'attività

Assegna la issue. Apri una pull request da un ramo dello stesso repository, con `Closes #142` nella descrizione. Quando la
pipeline è terminata:

```bash
emberdoor delivery reconcile --task 142
emberdoor delivery status
```

Un'esecuzione rilanciata, uno stato in attesa e una nuova pipeline sul commit tolgono l'attività da `mergeable` finché tutto non è
di nuovo passato. Un'esecuzione annullata da `concurrency` va rilanciata, anche se una più recente dello stesso workflow è passata.

Dopo un rilascio aggiungi `--release <tag>`. Un rilascio resta `cut`. Che cosa significa `mergeable` e che cosa non significa è
nella [pagina del plugin](/it/plugins/delivery/#che-cosa-riceve-il-registro-da-github).

## Per un altro programma

`emberdoor delivery check --json` stampa lo stesso resoconto come un solo documento JSON. Ogni frase ha un codice, così un programma può
mostrarla in un'altra lingua. I campi e i codici sono in `plugins/emberdoor-delivery/references/json-output.md`.
