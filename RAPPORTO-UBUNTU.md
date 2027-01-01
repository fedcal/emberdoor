# Rapporto della prova su Ubuntu

Prova del 1° gennaio 2027, seguendo `PROVA-UBUNTU.md`. Questo è il file da leggere sul Mac.

**È un rapporto parziale.** L'app si costruisce, si installa e si apre. Restano da fare la configurazione, le
approvazioni, la leggibilità e la riapertura. I plugin 0.4.1 non si potevano provare: non sono ancora pubblicati.

## Da correggere sul Mac

Nessuna correzione è stata fatta qui. I percorsi dei file sono quelli del ramo `prova/ubuntu`.

### 1. L'app dice di accendere il plugin, ma non c'è modo di farlo

Che cosa ha visto la persona, premendo «Esegui i controlli» in un progetto dove il plugin non è installato:

> I controlli non sono partiti: il plugin Emberdoor è spento per questo progetto. Accendilo in Claude Code, poi cerca di
> nuovo.

Nella pagina Plugin, però, lo stesso plugin risulta «Solo per un'altra cartella». Parole della persona: «non vedo i toggle
per accenderlo».

Cause, lette nel codice:

- `whyNot` in `desktop/src/computer/workbench.mjs` risponde `disabled` ogni volta che `enabled` è `false`. Claude Code dà
  `enabled: false` anche a un plugin installato solo per un'altra cartella: qui non è spento, non è installato;
- `switchCommands` in `desktop/src/core/plugin-list.mjs` non dà nessun comando per lo stato `elsewhere`, e per quello stato
  manca anche il comando di aggiornamento. La persona resta senza un passo da fare;
- l'interruttore manca per scelta: l'app mostra i comandi e non li esegue. Nella pagina, però, non si capisce.

Proposta: distinguere «installato solo per un'altra cartella» da «spento», mostrare in quel caso il comando per installarlo
in questo progetto, e dire chiaramente che l'app non accende i plugin da sola.

### 2. Non si capisce qual è l'ultima versione

Parole della persona: «Perché ci sono diverse versioni? Devono seguire tutte l'ultima».

- Per i plugin 0.3.7 l'app scrive «Non si sa se esiste una versione più recente», ma la 0.3.10 è pubblica.
- Per i plugin con il vecchio nome scrive «Esiste una versione più recente: 0.3.5 o successiva». Il numero è fisso:
  `FIRST_GOOD` in `desktop/src/core/emberdoor-version.mjs`. È la prima versione adatta ai controlli, non l'ultima.

Le versioni diverse vengono da questo computer, non dalla pubblicazione: nel marketplace pubblico i plugin sono tutti alla
0.3.10. Su questo computer i dodici `emberdoor-*` sono fermi alla 0.3.7 dal 25 dicembre, e l'aggiornamento automatico non
risulta attivo per quel marketplace. I dodici `foundry-*`, spenti, sono letti da una vecchia cartella locale.

Proposta: dire qual è la versione più recente, oppure mostrare anche qui il comando per cercarla, e valutare come tenere
allineati tutti i plugin.

### 3. Non si trova dove aggiornare, né i plugin né l'app

Parole della persona: «non vedo dove poter aggiornare automaticamente il plugin e tutto».

- **Plugin.** L'app non li aggiorna e non spiega come attivare l'aggiornamento automatico. Ha una sezione «Cercare versioni
  più recenti di Emberdoor» con i comandi da copiare, ma secondo il codice su questo computer quei comandi non compaiono:
  `updateCommands` in `desktop/src/core/plugin-list.mjs` scarta i plugin installati solo per un'altra cartella e quelli letti
  da una cartella locale, cioè tutti quelli presenti. Resta un titolo senza un passo da fare.
- **Aggiornamento automatico dei plugin.** Esiste in Claude Code, non nell'app. È spiegato solo nella documentazione, in
  `site/src/content/docs/en/start/updating.md`, sezione «Turn on auto-update».
- **App.** La sezione «Aggiornamenti» c'è, nella pagina delle informazioni sull'app. In una copia non firmata come questa,
  secondo il codice, la scelta «Cerca gli aggiornamenti da sola» e il pulsante per cercare sono nascosti, e una frase dice
  perché. È voluto, ma la persona non ha trovato la sezione.

Proposta: un solo posto che risponda a «è tutto aggiornato?», per l'app e per i plugin, raggiungibile anche dalle
Impostazioni. Per i plugin: mostrare sempre i comandi adatti al caso e i passi per attivare l'aggiornamento automatico in
Claude Code. Se l'app debba anche eseguire gli aggiornamenti è una decisione da prendere: oggi, per scelta, non esegue
comandi sui plugin.

### 4. I plugin con il vecchio nome confondono l'elenco

Ci sono 24 schede, metà con il vecchio nome e spente, mescolate alle altre. Era già stato notato il 25 dicembre.

Proposta: raccoglierle in fondo e dire che sono state sostituite, con il comando per toglierle.

### 5. Le icone nei pulsanti principali vanno curate di più

Richiesta della persona: migliorare lo stile delle icone nei pulsanti di azione (CTA), tra margine e padding. Non ha indicato
un pulsante preciso, e non c'è un'immagine.

Da dove partire: `Button` in `desktop/src/ui/controls.jsx` mette insieme icona e testo, `Icon` in `desktop/src/ui/text.jsx`
disegna l'icona, e gli spazi sono in `desktop/src/ui/theme-styles.mjs`.

Da controllare: distanza tra icona e testo, spazio interno ai lati e sopra e sotto, allineamento verticale e grandezza
dell'icona rispetto al testo. Va guardato in tutti i tipi di pulsante, anche mentre lavora o è disattivato, con il testo
ingrandito, nella finestra stretta e nel tema scuro.

### 6. I pulsanti devono reagire meglio al passaggio del mouse

Richiesta della persona: «migliorare l'hover del mouse sui vari pulsanti». Non ha indicato un pulsante preciso.

Com'è oggi, letto nel codice: al passaggio del mouse cambiano solo il colore di fondo e, nei pulsanti principali e secondari,
quello del bordo (stili `...Over` in `desktop/src/ui/theme-styles.mjs`, usati da `Button` e `Link` in
`desktop/src/ui/controls.jsx`). Negli stili dei pulsanti non c'è un passaggio graduale né un cursore dichiarato.

**I pulsanti di pericolo non reagiscono affatto:** `Button` cerca gli stili `dangerOver` e `dangerDown`, che non esistono. Né il
passaggio del mouse né la pressione cambiano il loro aspetto.

Da controllare: che il cambiamento si veda bene in ogni tipo di pulsante, nei collegamenti, nel menu e in fondo alla finestra,
con il tema chiaro e scuro; che sia graduale, ma fermo per chi ha ridotto le animazioni; che un pulsante disattivato non
sembri premibile; che il segno della tastiera resti distinto da quello del mouse.

### 7. I caricamenti devono avere una barra ben visibile

Richiesta della persona: migliorare il caricamento dei plugin e, in generale, dare a **tutti** i caricamenti una barra
grafica ben visibile.

Com'è oggi, letto nel codice:

- nella pagina Plugin c'è solo una riga di testo in tono attenuato, «Chiedo a Claude Code i suoi plugin…»
  (`desktop/src/parts/plugins/screen.jsx`). La pagina del progetto fa lo stesso (`desktop/src/parts/project/screen.jsx`);
- nei pulsanti c'è una rotellina da 12 (`Button` in `desktop/src/ui/controls.jsx`, valore `busy` in `desktop/src/ui/look.mjs`);
- altre pagine usano già `PageState` con `kind="loading"`: i caricamenti non sono tutti uguali.

Proposta: un solo componente con la barra, usato in tutta l'app, con una frase che dice che cosa sta succedendo.

Da rispettare: `docs/design/desktop-app.md` ammette una percentuale solo quando i due numeri sono veri. Quando la durata non si
conosce, come per i plugin, la barra deve muoversi senza indicare una percentuale. Deve anche essere annunciata dal lettore di
schermo e avere una forma ferma per chi ha ridotto le animazioni. Lo stesso documento chiede che il caricamento disegni la
forma di ciò che arriva: va deciso come unire le due cose.

### Da chiarire con la persona prima di correggere

- «Bisogna anche togliere o modificare la scritta»: non ha detto quale. L'ha chiesto subito dopo la barra di caricamento, quindi
  potrebbe essere «Chiedo a Claude Code i suoi plugin…», ma è un'ipotesi.
- Quali pulsanti aveva in mente per le icone e per il passaggio del mouse (punti 5 e 6).

### Cose più piccole

- **Guida:** il file della prova sta solo nel ramo `prova/ubuntu`. Con un semplice `git pull` su `main` non si trova.
- **Guida:** alla fine dell'installazione `apt` scrive una nota con «Permesso negato» che sembra un errore. È innocua: l'utente
  `_apt` non può leggere in una cartella personale. Si può spiegarlo, o installare da una cartella leggibile da tutti.
- **Versione:** l'app provata ha lo stesso numero di quella già installata (0.1.0~beta.1), quindi dal numero non si
  distinguono. Per prudenza è stato aggiunto `--reinstall`; il comando della guida, senza, non è stato provato.

## Il computer

| Voce | Valore |
|---|---|
| Sistema | Ubuntu 26.04.1 LTS |
| Processore | x86_64 |
| Sessione grafica | Wayland, GNOME |
| Node / npm | 24.11.0 / 11.6.3 |
| Git | 2.53.0 |
| Claude Code | 2.1.358 |

Non era un computer pulito: c'erano già i plugin descritti sopra e l'app 0.1.0~beta.1. Plugin e marketplace non sono stati
toccati.

## Gli esiti

| Passo | Esito | Che cosa si è visto |
|---|---|---|
| 0. Requisiti | **funziona** | Node è più recente del minimo richiesto |
| 1. Installazione dei plugin 0.4.1 | **non misurato** | Il marketplace pubblico offre la 0.3.10 |
| 1. `doctor`, `init`, `doctor` | **non misurato** | Parte saltata, come dice la guida |
| 1. I tre controlli degli hook | **non misurato** | Parte saltata, come dice la guida |
| 2. Progetto di prova, `npm test` | **funziona** | Un test, superato |
| 2. Costruzione dell'app e del pacchetto | **funziona** | Un `.deb` di circa 98 MB, non firmato |
| 2. Installazione | **funziona** | File identici a quelli costruiti; `chrome-sandbox` è `root:root`, `4755` |
| 2. L'app si apre dal menu | **funziona** | Avviata da GNOME, nessun errore nel registro della sessione |
| 2. L'icona è giusta, anche nella barra | **non misurato** | La persona non l'ha ancora detto |
| 2. Apre il progetto e ne mostra il nome | **non misurato** | Un progetto è aperto; il nome mostrato non è stato riferito |
| 2. «Esegui i controlli», senza plugin | **funziona in parte** | Lo dice in modo leggibile, ma dà una causa sbagliata (punto 1) |
| 2. «Esegui i controlli», con il plugin | **non misurato** | Da rifare con la 0.4.1 |
| 2. Configurazione: anteprima, annulla, conferma | **non misurato** | Da fare |
| 2. Approvazioni, esempio | **non misurato** | Da fare |
| 2. Testo grande, finestra stretta, solo tastiera | **non misurato** | Da fare |
| 2. Tema scuro | **non misurato** | Da fare |
| 2. Chiude e riapre | **non misurato** | Da fare |
| 2. Isolamento della pagina | **funziona** | Una pagina, `Seccomp: 2`; nessun `--no-sandbox` |

Impronta SHA-256 del pacchetto provato:
`064f7271d44a15b3b6abb08948c19d52e518ccd23242e348e0319c37b27d6354`

## I risultati del 25 dicembre

Una prima prova parziale, su un pacchetto precedente, è nel commit `5cc6c48` del ramo `archive/2027-01-01`, file
`risultati/ripresa.md`. Il suo problema più grave risulta risolto: la pagina sulla privacy ora risponde, in italiano e in
inglese. Gli altri punti non sono stati ricontrollati, tranne quelli ripresi qui sopra.

## Che cosa resta da fare su Ubuntu

- I passi dell'app segnati «non misurato».
- La parte 1, dopo la pubblicazione della 0.4.1.
