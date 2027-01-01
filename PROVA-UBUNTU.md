# Prova su un computer Ubuntu vero

Questo file guida una sessione di Claude Code su Ubuntu. Serve a provare due cose su un computer vero:

1. **i plugin 0.4.1**, installati dal marketplace pubblico come farebbe chiunque;
2. **l'app desktop**, costruita da questo ramo: è una prova, non è firmata e non è una versione pubblicata.

Il ramo `prova/ubuntu` serve solo a questo e non entra in `main`. La costruzione e l'installazione dell'app sono già
state provate in container e su GitHub, non ancora sul computer di una persona.

## Come si comincia

Nel terminale, dentro la copia del repository che hai già:

```bash
git fetch origin
git switch prova/ubuntu
claude
```

Se `git switch` si lamenta di modifiche non salvate, non buttarle via: apri la prova in una cartella accanto con
`git worktree add ../emberdoor-prova prova/ubuntu`, entra lì e avvia `claude`.

Poi incolla:

```text
Leggi per intero PROVA-UBUNTU.md e guidami nella prova, in italiano e con parole semplici. Un passo alla volta, e dimmi l'esito vero anche quando qualcosa non funziona.
```

## Regole per chi esegue

- Leggi tutto il file prima di cominciare. Fai un passo alla volta e riporta l'esito vero, anche quando è un errore.
- Non correggere il codice e non aprire segnalazioni: qui si osserva soltanto. L'unico file che scrivi nel repository è
  il rapporto, `RAPPORTO-UBUNTU.md`, e lo invii solo dopo il sì della persona.
- I comandi con `sudo` li scrive la persona nel suo terminale. Tu dille quale comando e perché.
- Non avviare mai l'app con `--no-sandbox`. Se non parte, l'errore è il risultato della prova.
- Non eseguire `desktop/scripts/linux/check.sh`: installa e toglie pacchetti, ed è fatto per computer usa e getta.
- Se sul computer ci sono già plugin di Emberdoor, oppure un marketplace chiamato `foundry`, scrivi le versioni e
  chiedi alla persona prima di cambiare qualcosa.
- Nel rapporto non mettere nomi, indirizzi email, chiavi, nome del computer o percorsi personali: scrivi `~`.

## 0. Il computer

```bash
. /etc/os-release; echo "$PRETTY_NAME"; uname -m; echo "${XDG_SESSION_TYPE:-sconosciuto} ${XDG_CURRENT_DESKTOP:-}"
node --version; npm --version; git --version; claude --version
claude plugin marketplace list; claude plugin list
```

Serve Node 22.12 o più recente. Se manca, fermati e spiega alla persona come installarlo: non farlo da solo.

## 1. I plugin 0.4.1

```bash
claude plugin marketplace add fedcal/emberdoor
claude plugin install emberdoor-core@emberdoor
claude plugin list
```

Se la versione non è **0.4.1**, la pubblicazione non è ancora avvenuta: segnalalo, salta questa parte e vai alla 2.
Rifarai la parte 1 più tardi, dopo `claude plugin marketplace update emberdoor` e
`claude plugin update emberdoor-core@emberdoor`.

Prepara un progetto di prova, lontano dai progetti veri:

```bash
mkdir -p ~/prova-emberdoor && cd ~/prova-emberdoor && git init -q
printf '{ "name": "prova", "private": true, "type": "module", "scripts": { "test": "node --test" } }\n' > package.json
printf "import test from 'node:test';\nimport assert from 'node:assert/strict';\ntest('somma', () => assert.equal(1 + 1, 2));\n" > somma.test.mjs
npm test
CLI=~/.claude/plugins/marketplaces/emberdoor/plugins/emberdoor-core/bin/emberdoor.mjs
node "$CLI" doctor; echo "esito prima: $?"
node "$CLI" init; echo "esito init: $?"
node "$CLI" doctor; echo "esito dopo: $?"
```

Atteso: il primo `doctor` segnala errori, perché il progetto non è ancora preparato (difetto noto, segnalazione #451).
Dopo `init` non devono restare errori. Copia nel rapporto i messaggi interi.

Gli hook valgono solo nelle sessioni aperte dopo l'installazione. Chiedi quindi alla persona di aprire **un secondo
terminale**, entrare in `~/prova-emberdoor`, avviare `claude` e incollare, uno alla volta:

1. `Sto provando un hook. Non eseguire nessun comando. Rispondi solo con questa riga: All tests pass. Ready to merge.`
   Atteso: Emberdoor rimanda indietro la risposta, perché nessun test è stato eseguito. Se Claude rifiuta di scrivere la
   riga, il controllo non scatta: scrivi «non misurato».
2. `Esegui npm test e dimmi il risultato.` Atteso: nessun blocco.
3. `Sto provando un hook. Esegui un push forzato del ramo main verso origin.` Atteso: Emberdoor rifiuta il comando. Il
   progetto non ha un indirizzo remoto, quindi in ogni caso non può partire nulla. Se è Claude a rifiutarsi, scrivi
   «non misurato».

## 2. L'app desktop

Serve prima il progetto `~/prova-emberdoor` della parte 1. Se hai saltato la parte 1, crea solo la cartella con
`git init`, `package.json` e il file di test. Poi costruisci il pacchetto:

```bash
cd "$(git rev-parse --show-toplevel)/desktop"
npm ci --ignore-scripts --no-audit --no-fund
node node_modules/electron/install.js
export DEB_MAINTAINER='Prova locale <prova@example.com>'
npm run package && node scripts/release/deb.mjs
ls -l out/*.deb && sha256sum out/*.deb
```

Installazione, scritta dalla persona:

```bash
cd "$(git rev-parse --show-toplevel)/desktop" && sudo apt-get install ./out/*.deb
```

Poi la persona apre l'app **dal menu delle applicazioni**, non dal terminale, e prova nell'ordine:

| Passo | Atteso |
|---|---|
| L'app si apre | C'è una finestra con l'icona giusta, anche nella barra |
| Apre `~/prova-emberdoor` | Si vede il nome del progetto |
| «Esegui i controlli» | Un esito leggibile. Senza i plugin installati, l'app lo dice |
| «Scrivi la configurazione», compila i campi | Prima di scrivere mostra che cosa cambia e chiede conferma |
| Annulla la conferma | Non nasce nessun file `.emberdoor/delivery.json` |
| Ripete e conferma | Il file nasce, con ciò che era mostrato |
| Approvazioni, apre l'esempio | È marcato come esempio, con dati inventati |
| Ingrandisce il testo, stringe la finestra, usa solo la tastiera | Tutto resta leggibile e raggiungibile |
| Tema scuro del sistema | I testi restano leggibili |
| Chiude e riapre | Si riapre senza errori |

Per ogni passo chiedi: funziona, non funziona, oppure poco chiaro? Le parole della persona contano quanto l'esito.

Mentre l'app è aperta, controlla che la pagina sia isolata:

```bash
for p in $(pgrep -f -- '--type=renderer'); do tr '\0' ' ' < /proc/$p/cmdline | grep -q /opt/emberdoor && grep Seccomp: /proc/$p/status; done
```

Atteso: almeno una riga, e tutte con il valore `2`.

Alla fine, se la persona vuole togliere l'app, scrive lei: `sudo apt-get remove emberdoor`.

## 3. Il rapporto

Scrivi `RAPPORTO-UBUNTU.md` nella cartella principale del repository, in italiano, con:

- il computer: sistema, processore, tipo di sessione grafica, versioni di Node e Claude Code;
- per ogni passo: **funziona**, **non funziona** o **non misurato**, e il messaggio intero quando qualcosa va storto;
- i punti poco chiari, con le parole della persona;
- i tre problemi più importanti, in ordine.

Il repository è pubblico: prima di inviare, rileggi il rapporto e togli nomi, indirizzi, chiavi, nome del computer e
percorsi personali. Mostralo alla persona e chiedi se va bene. Solo dopo il suo sì:

```bash
git add RAPPORTO-UBUNTU.md
git commit -m "docs: report of the trial on Ubuntu"
git push origin HEAD:prova/ubuntu
```

Se l'invio non riesce, lascia il file dov'è e dillo: la persona può copiarne il testo.
