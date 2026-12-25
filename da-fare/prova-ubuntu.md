# Prova dell'app su Ubuntu

Scopo: sapere se l'anteprima dell'app funziona su un vero computer. Finora il pacchetto è stato installato e avviato solo su una macchina di GitHub.

Scrivi gli esiti in [`risultati/prova-ubuntu.md`](../risultati/prova-ubuntu.md).

## 1. Che cosa serve

- Ubuntu 24.04 o successivo, processore Intel o AMD: `uname -m` deve rispondere `x86_64`.
- La password di amministratore del computer.
- Per le prove 6, 7 e 12: Claude Code, Node.js 22 o successivo e git. Per le prove 8 e 11: `gh` con l'accesso fatto. Se manca qualcosa, scrivi «non fatto» e che cosa manca.

I plugin si installano dentro Claude Code, che poi va riavviato:

```text
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-core@emberdoor
/plugin install emberdoor-delivery@emberdoor
/plugin enable emberdoor-delivery@emberdoor
```

## 2. Scarica e installa

```bash
mkdir -p ~/prova-app && cd ~/prova-app
gh run download 51832130293 -R fedcal/emberdoor -n UNSIGNED-linux
echo "2ac2937a30d8a9d8fbaf3ef079c5da8f76c2d3b0f4f9d87961ea6a6654b1ca32  emberdoor_0.1.0-beta.1_amd64-UNSIGNED.deb" | sha256sum -c
sudo apt install ./emberdoor_0.1.0-beta.1_amd64-UNSIGNED.deb
```

Il terzo comando deve rispondere `OK`. Se non risponde `OK`, fermati e scrivilo.

«UNSIGNED» vuol dire senza firma: è un file di prova, non quello che verrà pubblicato. Sulla [pagina di GitHub](https://github.com/fedcal/emberdoor/actions/runs/51832130293) c'è una croce rossa: è normale, riguarda solo il passo che prepara la pubblicazione.

Prepara una cartella vuota. Non usare un progetto vero: l'app può scriverci un file, se le dici di sì.

```bash
mkdir -p ~/prova-emberdoor && git -C ~/prova-emberdoor init
```

## 3. Cinque compiti, senza leggere oltre

Servono a capire se l'app si spiega da sola.

1. Apri il progetto `prova-emberdoor`.
2. Crea la configurazione del progetto con i suoi ambienti.
3. Trova che cosa, secondo GitHub, è in corso o in attesa.
4. Scopri come si collega una piattaforma.
5. Trova chi ha fatto l'app e dove sta la documentazione.

## 4. Dodici prove

| N. | Che cosa fare | Che cosa deve succedere |
|---|---|---|
| 1 | Apri «Emberdoor» dal menu delle applicazioni | Compare una finestra con la pagina «Inizio» |
| 2 | Con l'app aperta, avvia lo script qui sotto | Ogni riga `Seccomp` finisce con 2 |
| 3 | Lo stesso script | Il controllo automatico dice `"good":true` ed esce con 0 |
| 4 | Apri la pagina Informazioni | Versione 0.1.0-beta.1, licenza, e che non è affiliata ad Anthropic |
| 5 | In Impostazioni scegli il tema «Scuro», chiudi e riapri | È ancora scura |
| 6 | In Inizio apri `prova-emberdoor` | Per ogni programma dice se c'è o che cosa manca |
| 7 | Guarda la pagina Plugin, poi premi «Esegui i controlli» | Entro circa un minuto compare un risultato |
| 8 | In Collegamenti apri la guida di GitHub e premi «Verifica ora» | Dice collegata, non collegata, o perché non lo sa |
| 9 | In Configurazione cambia qualcosa, premi «Mostra la differenza», poi «Lascia il file com'è» | Il file non cambia. Come repository puoi usare `fedcal/emberdoor` |
| 10 | Ripeti, ma premi «Scrivi il file» e conferma. Poi cambia un altro campo e chiudi la finestra | Esiste `~/prova-emberdoor/.emberdoor/delivery.json`, e alla chiusura chiede «Chiudere senza salvare?» |
| 11 | Premi «Leggi da GitHub» | Entro circa un minuto e mezzo compaiono le notizie, o il motivo per cui mancano |
| 12 | In Inizio premi «Apri Claude Code in questa cartella» | Si apre un terminale, oppure l'app dice che non sa come fare |

Lo script raccoglie da solo la parte tecnica. Non tocca nulla e non scrive il nome utente:

```bash
cd ~/emberdoor-machines && bash da-fare/raccogli.sh | tee risultati/dati-tecnici.txt
```

## 5. Se l'app non parte

Forse è già aperta: cerca la sua finestra. Altrimenti avviala dal terminale con `emberdoor`, e copia quello che scrive nel file dei risultati. Avvia lo script anche in questo caso.

**Non usare mai `--no-sandbox`**, anche se lo trovi consigliato in rete: toglie la protezione.

## 6. Alla fine

Prima manda i risultati, come dice il [README](../README.md). Per togliere l'app: chiudila, poi `sudo apt remove emberdoor`.
