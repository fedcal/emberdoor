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
Questo plugin è spento per impostazione predefinita. Oggi controlla la tua consegna e mostra ciò che mostra GitHub. Il ciclo di consegna (il registro, le promozioni e la pipeline) è **sperimentale: mai provato su piattaforme reali**, e resta spento finché non lo
[attivi](#attivare-il-ciclo). Leggi [che cosa non fa ancora](#che-cosa-non-fa-ancora).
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
- Dice, per il tracker e la chat, se l'automazione della piattaforma è configurata, mancante o non verificabile, come attivarla e quale permesso
  serve. In questa versione sono tutte `not-checkable`: devi controllarle tu.
- Mostra [che cosa mostra GitHub adesso](#che-cosa-mostra-github-adesso) di ticket, modifiche, controlli, rilasci e ambienti. Legge soltanto.
- Chiede conferma prima che Claude scriva `.emberdoor/delivery.json` con uno strumento per i file o con un comando che nomina il file. Un
  override non elimina la domanda. [Alcuni modi non vengono visti](#hook).

[Controllare una consegna](/it/how-to/check-a-delivery/) lo spiega passo per passo.

Quando una esecuzione ha sia segnalazioni sia qualcosa che non ha potuto misurare, esce con 1.

## Che cosa non fa ancora

- Non può riempire il registro da una piattaforma reale: `emberdoor delivery reconcile` risponde `unsupported`, codice di uscita 2. `read` mostra la piattaforma e non conserva nulla.
- Non rifiuta una build che non è stata provata. Finché non lo farà, la produzione è protetta solo dalle regole della tua piattaforma del codice.
- `--online` e `read` conoscono solo il sito pubblico di GitHub. Con GitLab, Azure DevOps, un tuo server o un'altra pipeline il codice di uscita è 2.
- Non legge se le automazioni del tracker e della chat sono attive. Le elenca perché tu le guardi.
- Accetta un solo ambiente di produzione.
- Il formato del [registro](#il-registro) e della pipeline che mostra può ancora cambiare finché il ciclo è sperimentale. Una versione successiva può chiederti di iniziare un nuovo registro.

## Che cosa mostra GitHub adesso

```bash
emberdoor delivery read                             # il repository indicato in .emberdoor/delivery.json
emberdoor delivery read --repository owner/nome     # un repository che puoi vedere, senza alcun file
emberdoor delivery read 142                         # un solo ticket, oppure un rilascio con il suo tag
```

Passa dal tuo `gh`, che tiene per sé la tua credenziale. Se il file della consegna indica una variabile per il token della forge e la variabile
è impostata, usa quel token. Emberdoor non chiede mai una credenziale, non la conserva e non la mostra.
Ogni chiamata è una GET e non viene scritto nulla: né registro, né controlli, né file.

Per ogni ticket vedi a chi è assegnato, la modifica che lo chiude, i suoi controlli e il rilascio che lo contiene. Per ogni rilascio vedi
il commit, i ticket e dove quel commit è stato distribuito.

**Non noto non vuol dire fatto.** GitHub non mostra tutto ciò che il ciclo chiede. Dice che un controllo è passato, non quanti test sono
stati eseguiti. Dice che una distribuzione è riuscita, non quale build è in funzione adesso. Quando ciò che è successo va oltre ciò che si può
mostrare, lo stato è *non noto*, con il motivo. Per questo un ticket chiuso con la modifica unita non risulta consegnato.

| Che cosa puoi vedere | Perché |
|---|---|
| meno controlli che sul sito | conta l'ultimo tentativo di ogni controllo. La pagina di GitHub conta ogni tentativo, e considera passato quello saltato |
| *no longer keeps them* | GitHub elimina i risultati vecchi. Nessun risultato non è un esito positivo |
| *not looked at closely* | un'esecuzione segue 10 ticket e 3 rilasci. Chiedi gli altri con la loro chiave |
| *reading stopped* | un'esecuzione legge le 200 voci cambiate per ultime |
| *not given*, codice di uscita 2 | manca un permesso, manca la rete, oppure il limite di chiamate è finito, con l'ora in cui riparte |
| una modifica *from a fork* | chiunque può scrivere "closes #1" in una modifica da un fork, quindi conta solo quando è stata unita |

Un ticket è collegato a una modifica dalle parole chiave di GitHub nella descrizione della modifica, per esempio `Closes #142`.

## I nomi del tuo progetto

Un progetto può dare un proprio nome a ogni stato e a ogni ambiente. Il nome appare accanto allo stato e non ne crea uno nuovo.

```json
{
  "stateLabels": [{ "kind": "task", "state": "in_functional_test", "label": "Prova con il cliente" }]
}
```

Un ambiente ha una propria `label`, accanto al suo `id`.

## Attivare il ciclo

Il ciclo è sperimentale: mai provato su piattaforme reali. Le sue regole sono provate solo su piattaforme simulate. Finché è spento, ogni suo comando termina con codice di uscita 2 e non fa nulla; `check` e `read` funzionano sempre.
Per attivarlo in un progetto, aggiungi questo a `.emberdoor/config.json` e fai un commit, così lo trova anche la tua pipeline. In una configurazione personale o globale la chiave non fa nulla, e `check` lo dice:

```json
{
  "delivery": { "experimental": true }
}
```

Per spegnerlo, metti `false`. Questo interruttore non allenta nessuna regola. La produzione richiede sempre il sì di una persona indicata per nome, e un ritorno indietro provato prima. Su GitHub questa versione legge le issue, le modifiche e la pipeline stampata, fino ai test in sviluppo. Non
legge Jira, il registro delle immagini, i blocchi di un ambiente né le approvazioni di un rilascio. Quindi in un progetto reale `promote` termina ancora con codice di uscita 2, e la pipeline stampata non distribuisce nulla. Per provare senza spendere nulla ciò che oggi funziona, segui [Provare il ciclo di consegna con i piani gratuiti](/it/how-to/try-the-delivery-cycle-for-free/).

## Il registro

Il registro è un'unica storia di ogni attività e rilascio, sul branch `emberdoor/delivery` del tuo repository. Ogni passo è un piccolo file, legato a quello
precedente. I comandi che lo usano sono costruiti e provati su una piattaforma simulata:

| Comando | Che cosa fa |
|---|---|
| `emberdoor delivery reconcile` | legge le piattaforme, ricalcola gli stati e aggiunge solo ciò che è nuovo. Non fa mai merge né push forzati |
| `emberdoor delivery status` | mostra lo stato di ogni attività e rilascio, da quando, e chi deve agire |
| `emberdoor delivery why <digest>` | mostra come un digest è arrivato dov'è: ticket, commit, test, ricevuta, chi ha approvato, ambienti, oppure `missing` |
| `emberdoor delivery verify-ledger` | trova un passo o un risultato modificato, rimosso o fuori ordine, e un branch riscritto dopo la tua ultima lettura |

**Un passo dichiara un fatto e non lo dimostra.** Chi può scrivere sul branch può aggiungere un passo ben formato. Per questo `reconcile` non parte mai dal solo stato
registrato: ricalcola la storia dalle piattaforme e non aggiunge nulla se queste non ridanno ogni passo registrato, con i suoi account, risultati e digest. `why` dà il link alla
piattaforma che conserva ogni fatto, e segna quelli che si trovano solo nel registro.

**Chi fa avanzare un rilascio.** I test superati da soli non accettano nulla: un rilascio aspetta una persona identificata, anche dove l'approvazione è `manual`. Dove il file di
delivery dice `platform`, conta solo l'approvazione della piattaforma. Un sì vale per l'ambiente che nomina, quando arriva dopo i test a cui si riferisce. Un rifiuto vale da chiunque,
in qualsiasi momento finché la produzione non sta cambiando. `status` mostra accanto a ogni rilascio se la parola era imposta da una piattaforma (`enforced`), solo dichiarata
(`stated`) o data a mano (`manual`), e chi l'ha data.

**Chi può approvare si legge per ogni ambiente,** nel suo `approvers`. Un elenco che manca o è vuoto vuol dire che lì **nessuno** può approvare, e per la produzione che
nessuno può confermare: non conta alcuna approvazione, nemmeno una imposta dalla piattaforma. Non è dimostrata nemmeno un'attività di un rilascio distribuito lo stesso. `reconcile` termina con codice di uscita 2 e nomina l'ambiente. Un elenco che non si può leggere ferma
l'intera esecuzione allo stesso modo, e non viene registrato nulla. `emberdoor delivery check` nomina un ambiente senza nessuno in elenco prima che ti serva.

**Che cosa gli serve.** Il job che scrive il registro ha bisogno del permesso di scrivere nel repository. Su GitHub è `contents: write`, più `checks: write` per il
controllo sul commit, e nient'altro. Il permesso vale per ogni branch non protetto: proteggi quello principale e tieni questo job separato da build e test.
Su GitHub solo un'app può scrivere un controllo, e il token di GitHub Actions vale come tale; un token personale non può. I comandi del registro richiedono git 2.31 o successivo.

**Da dove si legge il registro.** Solo dal repository che il file della consegna indica, via https o ssh, qualunque nome abbia il remote e qualunque cosa dica `--remote`. Per una cartella, `file:`, un fork o un altro
host il codice di uscita è 2, e un controllo che diceva `success` diventa `pending`. Il file della consegna sul branch predefinito deve indicare lo stesso repository. Un alias di host in `~/.ssh/config` è un altro nome, quindi viene rifiutato anche quello.

L'indirizzo deve essere semplice: `https://host/percorso`, `ssh://host/percorso` o `git@host:percorso`, con una porta, un utente o, per https, una password se servono. Nel percorso, nell'utente e nella password sono ammessi solo lettere senza accenti, cifre, `.`, `_` e `-`, più `~` nella password e `%20` per uno spazio nel percorso. Tutto il resto viene rifiutato, anche quando git potrebbe usarlo: per esempio `%40` in un utente. In quel caso togli utente e password dall'indirizzo e lascia che li fornisca il credential helper del tuo account.

Ciò che `git replace` o `.git/info/grafts` hanno cambiato nel clone non viene usato. Un clone che prende oggetti da un'altra cartella non viene letto affatto: lo creano `--reference` e `--shared`, e anche un collegamento dentro `.git/objects`. Il codice di uscita è 2.

`reconcile` si basa sugli oggetti che il clone contiene: git non li ricontrolla quando li legge. Eseguilo in un clone nuovo, preso dalla tua piattaforma, in cui possono scrivere solo tu o la tua pipeline.

**Impostazioni git nel repository.** Un'impostazione può avviare un programma o mandare git altrove. Per questo, prima di ogni chiamata al remote, si leggono i nomi delle impostazioni nei file del repository, mai i valori, e passano solo quelle che si sa essere innocue.
Con qualunque altra il comando termina con codice di uscita 2 e ne dice il nome. Toglila dal repository, oppure mettila nelle impostazioni del tuo account con `git config --global`: quelle sono una tua scelta. Nessun hook viene avviato, non si entra in nessun sottomodulo e nessuna variabile il cui nome comincia con `GIT_` viene passata a git. Quindi una chiave indicata in `GIT_SSH_COMMAND` o `GIT_SSH` non viene usata: indicala nel tuo account, con `git config --global core.sshCommand` o in `~/.ssh/config`.

| Come è stato fatto il clone | I comandi che interrogano il remote |
|---|---|
| `git clone`, anche con `--depth`, `--single-branch` o `--origin` | funzionano |
| `actions/checkout` con il suo token predefinito, anche con `submodules` | funzionano |
| `actions/checkout` con `ssh-key` | codice di uscita 2: scrive `core.sshCommand` nel repository. Usa il token predefinito |
| `git clone` con `--filter`, `--sparse` o `--recurse-submodules`, e `actions/checkout` con `filter`, `sparse-checkout` o `lfs` | codice di uscita 2 |
| `git clone` con `--reference` o `--shared` | codice di uscita 2, anche per i comandi che non interrogano il remote |

L'impostazione per un solo indirizzo, `http.<indirizzo>.extraheader`, passa soltanto per l'host del tuo repository via https: è così che `actions/checkout` passa il suo token.

**Se sei stato tu a riscrivere il branch.** Questo clone continua a segnalarlo e non viene aggiunto nulla. Controlla il branch, poi esegui
`git update-ref -d refs/emberdoor/delivery`: il clone riparte da ciò che il branch contiene ora.

Un'accettazione solo dichiarata non apre la produzione, e `status` lo dice. Dall'esterno non si può sapere se una persona ha approvato il proprio lavoro:
se per te conta, fallo vietare dalla piattaforma.

**Quali risultati dei test contano.** `reconcile` registra ogni risultato la prima volta che lo vede, per le attività e per i rilasci, qualunque cosa dica e anche quando si ferma per un altro motivo. Poi vale una sola regola:

| Un risultato registrato che | Codice di uscita | Che cosa lo rimedia |
|---|---|---|
| è fallito | 1 | un'esecuzione completa successiva dello stesso test |
| ha saltato un test, non ne ha eseguito nessuno o non si è potuto misurare | 2 | un'esecuzione completa successiva dello stesso test |
| non è più sulla tua piattaforma com'era | 2 | nulla, per l'attività o il rilascio a cui appartiene |

Fino ad allora un rilascio non diventa `live`, un'attività non diventa `mergeable` e il controllo sul commit non è `success`. Uno stato raggiunto prima resta nel registro. Un'esecuzione completa non salta nessun test e ne esegue almeno uno. Deve essere lo stesso test nello stesso
ambiente: per un rilascio sugli stessi digest, per un'attività sullo stesso commit o su uno successivo della sua modifica. Conta anche un test che il file della consegna non nomina.

**Il codice di uscita 1 per un'attività aperta vuol dire che un suo test è fallito.** Il comando ha funzionato: ha letto e registrato tutto. Succede anche mentre qualcuno sta ancora lavorando all'attività.
Se non indichi un'attività o un rilascio, basta un'attività aperta con un test fallito per avere il codice di uscita 1.

**Quando un'attività ha due modifiche,** un esito positivo su una vale per un risultato dell'altra solo dopo che l'altra è stata unita, e solo se è stato eseguito su codice che contiene quell'unione: su un'unione successiva, o su un
albero dei sorgenti che la piattaforma ha dato dopo. Se chiudi una modifica senza unirla, basta un esito positivo successivo sull'altra. Il controllo dell'attività segue la modifica aperta per ultima.
`success` vale solo per il commit che è stato provato. Un commit nuovo su un'attività già unita o consegnata è `pending` e resta così, anche se viene provato: apri un'attività per quel lavoro.
All'altra modifica `success` può solo essere tolto: per unirla dopo un risultato negativo, riaprila come modifica nuova.

**Quando un rilascio è in produzione e un suo risultato non è buono,** le sue attività restano `in_release` e non diventano `delivered`. Un'attività che era già `delivered` resta così, e il suo controllo non è più `success`.
Per l'attività lo rimediano due cose:

- un'esecuzione completa successiva dello stesso test sugli stessi digest, a meno che il risultato sia stato eliminato;
- un rilascio più recente che contiene la modifica dell'attività ed è in produzione, con ogni risultato richiesto positivo e nessuno saltato o non misurato. L'attività diventa allora `delivered` con quello più recente.

Il risultato negativo resta nel registro. `status` lo mostra nella storia dell'attività, per esempio `release 1.5.0 failed verify in production (run/1200); delivered with release 1.5.1`. Il vecchio rilascio risponde ancora con il codice di uscita 1 o 2 quando lo indichi.

`reconcile` chiede a git se il rilascio più recente contiene la modifica. Non basta che la piattaforma elenchi l'attività in quel rilascio.

| Il rilascio più recente in produzione | L'attività | Codice di uscita |
|---|---|---|
| contiene la modifica e non ha nulla contro | diventa `delivered`, anche se un rilascio successivo va male | 0 |
| contiene la modifica e un suo risultato non è buono | resta `in_release` | 1 se un test è fallito, altrimenti 2 |
| non la contiene: la modifica è stata annullata, è stata unita dopo, o il rilascio viene da un altro branch | resta `in_release` | quello del vecchio rilascio: 1 se lì un test è fallito, altrimenti 2 |
| non si può leggere: le righe della modifica sono state riscritte, ce n'è solo una parte, o il tuo clone non ha il commit | resta `in_release`, finché non decidi tu come descritto sotto o non risponde un rilascio successivo | 2 |

Un rilascio contiene una modifica quando ogni riga che la modifica ha scritto c'è ancora, com'era stata scritta, e nulla di ciò che ha tolto è tornato al suo posto. Le righe che tornano in un altro punto del file non vengono cercate. Il lavoro in altri punti degli stessi file non conta.

**Ripara un rilascio fallito con una modifica della stessa attività.** Quella modifica può riscrivere le righe della prima, e l'attività diventa `delivered` con il rilascio che le contiene entrambe. Quando a riscriverle è la modifica di un'altra attività, il codice di uscita è 2: git non può distinguere una riparazione da un annullamento con altro lavoro sopra.

**Quando un'altra attività ha riscritto le stesse righe, puoi decidere tu.** `reconcile` indica il rilascio, il file, le righe e ogni commit successivo, con la sua attività e la sua modifica se il registro le conosce. Mostra anche l'inizio della voce da scrivere. Guarda il rilascio, poi metti la voce in `.emberdoor/delivery.json`, in un commit revisionato sul branch predefinito:

```json
{
  "schema": "tenant.v2",
  "confirmations": [{
    "task": "ORD-142",
    "release": { "id": "r-8", "commit": "1111111111111111111111111111111111111111" },
    "laterCommits": ["2222222222222222222222222222222222222222"],
    "meaning": "still-there",
    "by": { "provider": "github", "accountId": "1002" },
    "at": "2026-12-24T10:00:00Z",
    "reason": "Ho fatto un ordine in produzione e parte come prima"
  }]
}
```

| `meaning` | L'attività | Codice di uscita |
|---|---|---|
| `still-there`: ciò che l'attività ha fatto funziona ancora in quel rilascio | `delivered`, mostrata sempre come *delivered, confirmed by* e l'account | 0 |
| `replaced`: un'altra attività lo fa apposta in un altro modo. Indicala in `replacedBy` | `replaced`: è uno stato finale, e non è `delivered`. Il controllo sui commit provati o uniti è `neutral`, mai `success` | 0 |

In questa versione nessuna conferma conta su un progetto reale: `reconcile` non legge ancora nessuna piattaforma.

- **Vale per un solo rilascio,** costruito da quel commit, e per quell'elenco completo di commit successivi. Quando un rilascio successivo in produzione ha un altro commit sulle stesse righe, la voce non conta più e il codice di uscita torna 2. Per il rilascio successivo puoi scrivere una voce nuova.
- **Non copre altro.** Un'unione che manca nel rilascio, un test fallito, saltato o eliminato e un clone senza tutta la storia restano quello che sono.
- **La scrive una persona.** L'account deve essere negli `approvers` dell'ambiente di produzione; se lì non c'è nessuno, nessuna voce conta. Nessun comando scrive la voce, e Claude ti chiede il permesso prima di scrivere in questo file: non fargli firmare al posto tuo. Nulla nella voce dimostra chi l'ha scritta, quindi ogni testo dice *not verified* (non verificato).
- **Conta solo finché la tua piattaforma protegge il file.** Ogni modifica di `.emberdoor/delivery.json` sul branch predefinito deve richiedere il sì di un `approver` di produzione, di nessun altro, e nessuno deve poterlo aggirare. Se `reconcile` non riesce a vedere questa regola, o vede che non c'è, la voce non conta e il codice di uscita è 2. Anche `emberdoor delivery check` risponde 2 per un file con una voce simile, perché non legge ancora la regola.
  Senza quella regola, chiunque possa scrivere sul branch può scrivere una voce, anche un agente. Un agente che lavora con l'account di una persona in elenco, per la piattaforma, è quella persona. La regola si guarda com'è oggi, non com'era quando la voce è stata unita.
  Una sola modifica può aggiungere un approvatore e una voce firmata da lui. Chi revisiona il file deve guardare entrambe le cose.
  Finché la regola non si vede, ogni `reconcile` senza un'attività o un rilascio indicati ricontrolla le attività concluse che si basano su una voce: il codice di uscita è 2 e il loro controllo diventa `pending`. Se indichi un'attività o un rilascio, guarda solo quello. Per questo eseguilo a intervalli regolari senza indicare nulla. Basta una sola domanda a cui la piattaforma non risponde: vale come una regola che non c'è. Quando la regola torna, o la piattaforma risponde di nuovo, indica ognuna di queste attività per riavere il suo controllo.
  `status` non interroga nessuna piattaforma. Mostra ancora `delivered, confirmed by`, come registrato, e sotto dice che la regola non è stata guardata.
  Indicala anche quando togli la voce di un'attività che un rilascio precedente aveva già consegnato: nessun'altra esecuzione se ne accorge.
- Dopo che il passo è registrato, la voce può uscire dal file. Un'attività che un rilascio precedente aveva già consegnato non riceve un passo nuovo: in quel caso lascia la voce nel file.

Che una persona abbia accettato il rilascio dopo averlo provato non vale come questa risposta. Potrebbe valere solo se il registro contenesse le condizioni di quella attività e il rilascio esatto che è stato provato. Oggi non le contiene.

Quando un'attività ha più di una modifica unita, il rilascio deve contenerle tutte. Se annulli la prima e rifai il lavoro in un altro modo, l'attività resta `in_release`: nessuno può distinguerla da un'attività a cui manca una parte.

**Conta anche una modifica che unisci dopo che il rilascio è andato in produzione.** L'attività non è `delivered` finché un rilascio senza nulla contro non contiene anche quella modifica, e `reconcile` dice quale manca. Un'attività già registrata come `delivered` prima di quell'unione mantiene lo stato. Se l'aveva consegnata un rilascio più recente dopo uno fallito, il codice di uscita torna quello del rilascio fallito e il suo controllo non è più `success`.

`reconcile` non vede che sei tornato a un rilascio più vecchio dopo che questo era `live`.

Per questo esegui `reconcile` in un clone con tutta la storia e con il commit del rilascio, fatto senza `--depth` e senza `--filter`. Una modifica che hai copiato su un altro branch, per esempio con `git cherry-pick`, per git è un commit diverso, quindi non viene riconosciuta.

Un rilascio più vecchio, che non è più l'ultimo andato in produzione, viene guardato solo se lo indichi, o finché una sua attività non è `delivered`.

**`neutral` permette di unire una modifica.** Per un controllo obbligatorio GitHub lo conta come `success`. Per questo `neutral` va solo ai commit provati o già uniti: un altro commit aperto di un'attività sostituita resta `pending`.

**Quando il registro non si può scrivere o usare,** nessun controllo diventa `success`. Chi era `success` lo perde se un risultato non è buono, e lo perde sempre se il registro è stato modificato, riscritto o è presente solo in parte.
La successiva esecuzione con il registro intero lo restituisce. Se non indichi un'attività e il branch del registro non c'è più, `reconcile` non conosce le attività: indicale.

Un caso è più severo. Prima della produzione, un'esecuzione fallita di un test nominato nel file della consegna rende il rilascio `rejected`, e ne serve uno nuovo. Dopo un'esecuzione che ha saltato un test, o che non si è potuta misurare, il rilascio va accettato e approvato di nuovo sul nuovo esito positivo.
Un'esecuzione che qualcuno elimina prima che `reconcile` la veda non lascia traccia.
Se non indichi un'attività o un rilascio, `reconcile` guarda sempre anche l'ultimo rilascio andato in produzione.

**Non usare il codice di uscita 0 come permesso per andare in produzione.** Dice che lo stato è stato letto, anche quando il rilascio è `rejected`: in quel caso la prima riga del testo lo dice e indica l'esecuzione.
Nessun comando di questa versione dà quel permesso. Resta all'approvazione sulla tua piattaforma.

**Quando cambi il file della consegna.** Ogni passo registrato è giudicato con il file del commit che indica: i passi vecchi restano validi e solo quelli nuovi seguono il file nuovo.
Un'accettazione che il file nuovo non ammette, per esempio di una persona che non è più nell'elenco di chi approva, non fa avanzare un rilascio in attesa: va accettato di nuovo.
Contano solo i commit del branch predefinito. Per questo `reconcile` ha bisogno di tutta la storia: in GitHub Actions imposta `fetch-depth: 0` per `actions/checkout`. Un clone parziale termina con codice di uscita 2.

**Quando la piattaforma ha eliminato una vecchia esecuzione.** `reconcile` si ferma con codice di uscita 2 e dice che cosa manca. Non puoi rimediare nel file della consegna.
Al posto di un rilascio serve un nuovo rilascio; fino ad allora vale anche per quello in produzione. Un'attività conserva l'ultimo stato registrato, e nuovi test non lo cambiano:
annulla il ticket e prosegui con uno nuovo. Per questo conserva i risultati sulla tua piattaforma più a lungo di quanto dura una consegna.

**Quando un fatto arriva in ritardo.** Un risultato può arrivare sulla piattaforma dopo che sono stati registrati passi successivi. `reconcile` si ferma con codice di uscita 1, o 2 se il risultato in ritardo non dimostra nulla, e mostra il fatto in ritardo e l'hash dell'ultimo passo.
Se è andata così, chiedi un nuovo calcolo nel file della consegna, in un commit revisionato:

```json
{
  "schema": "tenant.v2",
  "reconciliations": [{
    "subject": { "kind": "release", "id": "r-7" },
    "late": [{ "ref": "run/77", "at": "2026-12-24T09:00:00Z" }],
    "upTo": "sha256:0000000000000000000000000000000000000000000000000000000000000000",
    "by": { "provider": "github", "accountId": "1002" },
    "at": "2026-12-24T10:00:00Z",
    "reason": "Il risultato è stato scritto un'ora dopo"
  }]
}
```

L'esecuzione successiva aggiunge un passo che indica il fatto in ritardo, e ricalcola lo stato dai fatti. Lo stato non lo scegli tu. I passi vecchi restano nel registro e non contano più.
`status` mostra l'account come *said by* (così dice il file), perché nulla dimostra chi l'ha scritto. Un'attività contenuta nel rilascio ha bisogno di una richiesta propria.

**Quando le versioni sono diverse.** Il registro dice quale formato ha. Una versione di Emberdoor che ne trova uno più nuovo non legge nulla, termina con codice di uscita 2 e lo dice: aggiorna Emberdoor lì, oppure il commit che usa la tua pipeline. Non vuol dire che il registro è danneggiato.

**Quando una distribuzione ha rotto un ambiente.** Lì non si distribuisce più nulla finché una persona non ha guardato e avvia `resume` sulla tua piattaforma. Conta solo se c'è una versione sola, intera: quella di prima, o quella che si stava distribuendo.
Se la tua piattaforma ha eliminato l'esecuzione fallita, o qualcuno l'ha riavviata con lo stesso numero, il registro la ricorda ancora: il codice di uscita è 2 e serve un nuovo `resume`.

**Quando gli orologi sono diversi.** Un esito negativo che la tua piattaforma data dopo l'orologio del computer fa rifiutare la promozione. Uno positivo con una data simile non dimostra ancora nulla: il codice di uscita è 2 e la risposta dice quanto è grande la differenza.

**Quando la nuova versione non dà prova di funzionare.** Dove il file della consegna dice `previous-digest`, solo un esito pulito del comando `verify` conserva la nuova versione. Ogni altra fine riporta la versione di prima: un codice di uscita diverso da 0, un limite di tempo, un comando interrotto, o un'esecuzione che qualcuno annulla durante la verifica.
C'è un'eccezione: quando nessuno può dire che cosa gira lì, non si distribuisce più nulla e una persona deve guardare.

**Un hotfix salta lo sviluppo e nient'altro.** Deve partire dalla versione che gira in produzione e contenere solo la propria correzione. Un commit non rilasciato, che si trova anche nel branch predefinito o in qualsiasi altro branch del tuo clone, viene indicato e rifiutato, anche se è stato copiato con `cherry-pick` o unito in un solo commit. Il registro dice che lo sviluppo è stato saltato.
Emberdoor non può vedere il lavoro che non è mai stato in un altro branch, o che qualcuno ha riscritto a mano: tocca a chi revisiona la modifica. Conosce solo i branch del clone in cui viene eseguito, quindi il clone deve averli tutti.

**La tua piattaforma può chiedere due volte l'approvazione della produzione.** Nella pipeline che `emberdoor delivery pipeline` mostra, la distribuzione e il secondo controllo dopo i test usano entrambi i segreti della produzione, quindi la piattaforma può fermare ciascuno dei due in attesa di una persona. È sicuro: il secondo non distribuisce nulla. Guarda solo se c'è ancora la stessa versione.

**Da dove si può distribuire.** La pipeline stampata da Emberdoor distribuisce in produzione da un rilascio pubblicato, quindi dal suo tag. In questo caso, su GitHub la regola dell'ambiente deve nominare i tag dei tuoi rilasci, e il branch predefinito per `resume`: una regola con soli branch ferma ogni rilascio.
Se la tua pipeline distribuisce da un branch, una regola con soli branch è corretta. Indica quale dei due casi è il tuo in `.emberdoor/config.json`:

```json
{ "delivery": { "releasesFrom": "tag" } }
```

Scrivi `"branch"` se rilasci da un branch, e mantieni le altre impostazioni del file. Per accettazione e produzione, `check --online` termina con codice di uscita 1 se la regola ferma i tuoi rilasci. Se non lo indichi e la regola non nomina nessun tag, te lo chiede e termina con codice di uscita 2.

Limita anche chi può creare quei tag: chi ne crea uno sceglie il commit.

**Test end-to-end su ciò che è stato costruito.** Scrivi lo stack dei tuoi test in `ci/end-to-end.stack.yaml`, nel formato di Docker Compose. Indica le tue immagini con una variabile per ogni componente:

```yaml
services:
  api:
    image: ${EMBERDOOR_IMAGE_API}
  web:
    image: ${EMBERDOOR_IMAGE_WEB}
  database:
    image: postgres:17
```

`emberdoor delivery stack` lo avvia con i digest della build, esegue `endToEnd.command` e rimuove i container con i loro volumi, anche quando i test falliscono o qualcuno li ferma. Se una tua immagine ha un tag al posto della variabile, non parte nulla e il codice di uscita è 1. Se sulla macchina resta qualcosa, il codice di uscita è 2, anche se i test sono riusciti. Il tuo comando riceve le immagini e il nome dello stack, e nessuna credenziale. Il file dello stack può montare nei container cartelle del tuo computer, e la domanda prima dell'avvio lo dice. `stack` si rifiuta di partire da una shell che contiene una credenziale di un ambiente, e quando Docker lavora su un'altra macchina. Non vede i container che i tuoi test avviano in un altro modo. Con quel file la pipeline stampata usa questo comando; senza, una nota dice che nessuno ha controllato quali immagini sono state provate. Lo abbiamo provato una volta con Docker Compose su un Mac, e mai su GitHub.

**Preparare un repository.** `setup` legge il tuo file della consegna, guarda la tua piattaforma del codice ed elenca ciò che serve al ciclo: ambienti, etichette, due regole sui branch, il branch del registro, la pipeline e le automazioni che attivi tu nel tracker e nella chat.

```bash
emberdoor delivery setup --plan
```

`--plan` non scrive nulla. `--apply` crea ciò che manca, dopo un sì. Non cambia nulla di ciò che esiste già, quindi non toglie mai una protezione e non cambia chi può approvare. Un passo che richiede un piano che nessuno ha potuto confermare viene indicato, e lo fai tu. **Oggi `--apply` non può creare nulla su una piattaforma reale, GitHub compreso:** dà codice di uscita 2 e non fa nulla. Lo abbiamo provato solo su una piattaforma simulata. Su GitHub, `--plan` legge gli ambienti e i due branch. Non legge le etichette.

**Un database e una cartella per ogni attività.** Due attività sulla stessa macchina non dovrebbero leggere i dati di prova l'una dell'altra. Scrivi nel file della consegna quale server è usa e getta, con il nome della variabile che ne contiene l'indirizzo, e dai un modello con `{item}`:

```json
"tasks": {
  "throwaway": {
    "databaseUrl": "TEST_DATABASE_URL",
    "database": "orders_{item}",
    "files": "tmp/tasks/{item}"
  }
}
```

```bash
emberdoor delivery area ORD-142 -- npm test
emberdoor delivery clean ORD-142
```

`area` crea il database e la cartella, o ritrova quelli che ha già creato, e lì esegue il tuo comando. In quel comando `TEST_DATABASE_URL` è l'indirizzo del database dell'attività ed `EMBERDOOR_TASK_FILES` è la cartella. L'indirizzo non viene mai mostrato. Rifiuta un server usato da un ambiente e una shell che contiene la credenziale di un ambiente.

`clean` rimuove il database, la cartella e il worktree dell'attività, e solo ciò che `area` ha segnato per quell'attività. Un worktree con lavoro non salvato in un commit resta, e viene indicato. Il branch resta sempre. I file che git ignora vanno via con il worktree, per esempio un `.env` locale, e nessuno può recuperarli. Perciò `clean` mostra prima tutto ciò che verrà rimosso, con il nome di ognuno di questi file, e poi chiede conferma. Senza un sì non rimuove nulla. Per un worktree con file di questo tipo, o con commit che non sono su nessun remote, `--yes` non basta: una persona deve rispondere da un terminale. Un worktree in cui `area` non è mai stato eseguito resta sempre. `clean` non chiede al tuo tracker se l'attività è chiusa.

Funziona con PostgreSQL, tramite `psql` sulla tua macchina. Lo abbiamo provato una volta su PostgreSQL 16. Aggiungi la cartella a `.gitignore`.

**`observe` chiede prima di eseguire il tuo comando.** Il file della consegna può indicare un comando che dice quale versione gira in un ambiente. Quel comando sta in un file del repository: per questo `emberdoor delivery observe` lo mostra, con i nomi delle variabili che riceve, e lo esegue solo se scrivi `yes`. In una pipeline nessuno può rispondere: lì scrivi `--yes`, come fa la pipeline stampata. Senza risposta il codice di uscita è 2.
Il comando riceve le variabili normali del sistema, i nomi dell'ambiente e del componente, e le variabili che `credentials` indica per quell'ambiente. Se gliene serve un'altra, indicala lì, anche se non è un segreto. Questo non lo isola: gira con il tuo account e può leggere i tuoi file.

**Quando approva l'autore.** Se chi ha approvato un rilascio ha scritto un suo commit, o aveva per ultimo una sua attività, `promote`, `status`, `why` e `reconcile` dicono "approved by the author", cioè approvato dall'autore. Dicono che ha approvato un'altra persona solo quando la piattaforma del codice dà un account per ogni commit e ogni attività era assegnata a qualcuno con un account di quella stessa piattaforma. Altrimenti dicono che non si sa: per esempio quando un commit non ha un account, o quando le attività sono in Jira e l'approvazione è su GitHub, perché i due account non si possono confrontare. Emberdoor non rifiuta questa approvazione: se un autore può approvare è una regola della tua piattaforma.

**La produzione resta produzione.** Solo un ambiente con il ruolo `production` chiede un'approvazione. Se un commit dà a quell'ambiente un altro ruolo nel file della consegna, `promote` lo rifiuta e indica il commit in cui era produzione. Se davvero non lo usi più per la produzione, dai al nuovo ambiente un altro id e un altro ambiente della tua piattaforma. Su GitHub `Production` e `production` sono lo stesso ambiente, ed Emberdoor li tratta così. Per le altre piattaforme confronta i nomi come sono scritti, perché non ne abbiamo verificato la regola.

**Se l'immagine c'è ancora.** `promote` chiede al registro delle immagini ogni digest, ogni volta. Un digest che il registro non ha fa rifiutare la promozione, e uno che nessuno ha potuto leggere dà codice di uscita 2. Dice anche chi garantisce per la build: `verified` quando l'attestazione di ogni componente indica questo albero dei sorgenti, `unavailable` quando la tua piattaforma non offre attestazioni per questo repository. Con `unavailable`, chi può cambiare la build può pubblicare un'altra immagine: chiedi una revisione dei file della build. Questa versione non ha ancora una parte che legge un registro reale.

**Che cosa contiene.** Chiavi, commit, digest, riferimenti e id di account; nessun nome, indirizzo o messaggio. Su un repository pubblico il registro è pubblico.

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

Il file segue `tenant.v1`, o `tenant.v2` quando ha `reconciliations`, `confirmations` o `ci.credentials`: cambia il valore di `schema`, e nient'altro. Ogni
suo ambiente segue `environment.v1`. Un passo del registro segue `delivery-step.v1`, e la risposta di `promote --check` segue `promotion.v1`. Questi due sono sperimentali, come il ciclo: possono cambiare con un aggiornamento. Quando il registro cambia, un Emberdoor più vecchio dice che è più recente e non legge nulla, e potresti dover iniziare un registro nuovo. I campi sono in
[Contratti](/it/reference/contracts/). `tenant.v1` ed `environment.v1` sono pubblicati: una modifica è una nuova versione. Per un campo che non hanno,
usa `extra`: nulla lo legge, e il controllo lo nomina. Un esempio per Spring Boot, Angular e tre ambienti è in
`plugins/emberdoor-delivery/examples/spring-boot-angular/delivery.json`. L'output di `--json` è descritto in
`plugins/emberdoor-delivery/references/json-output.md`.
