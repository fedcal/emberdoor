# Stato di ripresa: prova su Ubuntu

Interrotta su richiesta il 25 dicembre 2026, verso le 20:25. **La prova non è finita: 5 prove su 12.** L'app non è ancora da considerare provata.

Gli esiti sono in [`prova-ubuntu.md`](prova-ubuntu.md), i dati del computer in [`dati-tecnici.txt`](dati-tecnici.txt).

## A che punto siamo

- Pacchetto della build `51832130293` scaricato, impronta SHA-256 giusta, installato con `apt`.
- Prove 1 e 2 fatte sul desktop vero, 3 con lo script, 4 e 5 su uno schermo virtuale.
- Prova 6 cominciata: la finestra per scegliere la cartella si apre. Nessuna cartella è stata scelta.
- Prove da 7 a 12 non fatte.
- I cinque compiti non sono fatti: servono a capire se una **persona** se la cava da sola, e Claude Code non può farli al suo posto.

**Chi ha guidato la finestra.** Le prove 1, 2, 4 e 5 le ha fatte Claude Code, su richiesta della persona, e non una persona che guardava la finestra. L'app installata è quella vera, senza `--no-sandbox` e senza modifiche.

## Come riprendere, sul computer Linux

1. `cd ~/emberdoor-machines && git pull`, poi leggere questo file.
2. L'app è già installata e la cartella vuota `~/prova-emberdoor` è pronta: contiene solo `.git`.
3. L'app è rimasta sul tema scuro, scelto nella prova 5. Per tornare indietro: Impostazioni, Tema, «Come il sistema».
4. Ripartire dalla prova 6: Inizio, «Apri la cartella di un progetto», scegliere `prova-emberdoor`.
5. Poi le prove da 7 a 12, e i cinque compiti con una persona.

Da sapere per le prove che mancano:

- `emberdoor-delivery` non è installato. Gli altri plugin Emberdoor (0.3.7) sono installati solo per un'altra cartella: in `prova-emberdoor` l'app potrebbe non trovarli (prove 6 e 7). Prima di installare qualcosa, chiedere alla persona.
- `node` viene da nvm e `gh` da snap: è un buon caso per vedere se l'app li trova quando parte dal menu.
- Al link `claude-cli://` della prova 12 risponde già un programma, quello di Claude Code.

### Guidare l'app senza una persona

La build rifiuta i debugger, ed è giusto. Si può usare l'interfaccia di accessibilità (AT-SPI) su uno schermo virtuale. Gli strumenti sono solo su questo computer, in `~/prova-app/strumenti/`: `session.sh`, `ui.py`, `lib2.py`.

**Trappola:** `GSETTINGS_BACKEND=memory` va messo **prima** di `dbus-run-session`. Al primo tentativo era dentro la sessione, e ha acceso due impostazioni vere di GNOME: `toolkit-accessibility` e il lettore di schermo. Sono state rimesse subito su `false` e ricontrollate alla fine.

## Che cosa è stato notato, da valutare sul Mac

Il Mac valuta ogni riga e decide che cosa entra nella roadmap. La gravità è una proposta.

| N. | Che cosa | Come si vede | Gravità proposta |
|---|---|---|---|
| 1 | Il pulsante «Leggi la pagina sulla privacy» porta a una pagina che non c'è | `https://emberdoor.federicocalo.dev/it/project/app-privacy/` e la versione `/en/` rispondono 404. I file sono già in `release/0.3.8`: il sito va pubblicato **prima** dell'app | Alta: blocca la pubblicazione |
| 2 | Il gate `emberdoor-config-write` ferma un comando che legge la cartella dei dati dell'app | La cartella si chiama `dev.federicocalo.emberdoor`. Un comando di shell che ne leggeva i file `.json` è stato rifiutato come scrittura della configurazione. Ipotesi, non verificata nel codice: la fine del nome viene presa per la cartella `.emberdoor` | Media: falso positivo, plugin 0.3.7 |
| 3 | Avviso di `apt` alla fine dell'installazione: «Lo scaricamento è eseguito come root, ma non in una sandbox, poiché l'utente "_apt" non ha accesso al file… (13: Permesso negato)» | Innocuo. `apt` legge i file con l'utente senza privilegi `_apt`, che non può entrare nella cartella personale, e allora li legge come root. L'installazione è completa. Proposta: spiegarlo nella guida, o far installare il `.deb` da una cartella leggibile da tutti, come `/tmp`. Non consigliare di aprire i permessi della cartella personale | Bassa, ma spaventa |
| 4 | In Collegamenti, senza nessun progetto aperto, GitHub dice «Non verificata da quando hai aperto questo progetto» | Aprire l'app e andare in Collegamenti | Bassa: testo sbagliato |
| 5 | Nella pagina Plugin i plugin con il nome vecchio, spenti, stanno mescolati a quelli nuovi: 24 schede da scorrere | Su questo computer ci sono 12 `emberdoor-*` e 12 `foundry-*` spenti. Proposta: raccogliere in fondo quelli vecchi e spenti | Bassa |
| 6 | Apostrofo diverso dagli altri in «un'integrazione» | Collegamenti, «Non ancora disponibili»: dritto lì, curvo altrove | Minima |
| 7 | `raccogli.sh` maschera il nome utente anche dove non serve | Il file di menu diventa `dev.UTENTE.emberdoor.desktop`. Quello vero è giusto | Minima: difetto dello script |
| 8 | Messaggio di Chromium su Wayland: `Server does not support parametric color descriptions` | Comparso in un solo avvio del controllo automatico su due. Il controllo riesce lo stesso | Solo da sapere |
| 9 | Le istruzioni di scambio sono in due copie diverse | Il ramo `machines` e la cartella `machines/` del ramo `docs/machines` indicano cartelle e modi di inviare i risultati diversi. Tenerne una sola | Media: si rischia di perdere risultati |

Che cosa è andato bene: tutte le nove pagine si aprono, l'app parte in italiano, i pulsanti hanno un nome leggibile dal lettore di schermo, il tema resta dopo la riapertura.

## Per il Mac

Si può già lavorare sulle righe qui sopra, a partire dalla 1. Prima di pubblicare l'app aspettare il resto della prova.
