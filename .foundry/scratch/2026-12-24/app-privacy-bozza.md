# Bozza: pagina privacy dell'app Emberdoor (REQ-DESK-056)

Bozza per il maintainer e per un avvocato. Non è stata pubblicata e nessun avvocato l'ha letta.
Descrive il codice del commit `2b972d3b` (ramo `work/desktop-small-reqs`), letto e non eseguito.

## Indirizzo proposto

- EN: https://emberdoor.federicocalo.dev/en/project/app-privacy/
- IT: https://emberdoor.federicocalo.dev/it/project/app-privacy/

File nel sito: `site/src/content/docs/{en,it}/project/app-privacy.md`. Lo schema `/<lingua>/project/<nome>/` è quello già usato, con lo stesso nome nelle due lingue. Nell'app servirebbe una voce `privacy` in `desktop/src/core/about.mjs`, che oggi non c'è.

---

## Testo italiano

### Privacy dell'app Emberdoor

#### Chi la pubblica

Federico Calò, come persona privata. Scrivi a info@federicocalo.dev.

#### Dati d'uso

L'app non raccoglie e non invia dati d'uso. Non ha statistiche e non invia rapporti sugli arresti. La finestra dell'app non può collegarsi alla rete. Non ti chiede un account, una password o un token.

#### Che cosa resta sul computer

L'app salva i suoi dati in una cartella:

- Linux: `~/.config/dev.federicocalo.emberdoor` (o sotto `$XDG_CONFIG_HOME`)
- macOS: `~/Library/Application Support/dev.federicocalo.emberdoor`
- Windows: `%APPDATA%\dev.federicocalo.emberdoor`

Qui ci sono le impostazioni, la posizione della finestra e le scelte sugli aggiornamenti. C'è un numero casuale, usato solo su questo computer per gli aggiornamenti. C'è l'elenco delle ultime operazioni, al massimo 200: quando, quale operazione, com'è finita.

#### Come cancellare

L'elenco si cancella dalla pagina Informazioni. Per cancellare il resto, chiudi l'app ed elimina la cartella. Se rimuovi il pacchetto Linux, la cartella resta.

#### Nei tuoi progetti

Della cartella che apri, l'app legge il file di consegna del progetto. Lo scrive solo dopo la tua conferma, poi fa controllare il file al plugin installato. I pulsanti di controllo eseguono lo stesso plugin, che può riscrivere l'indice della memoria del progetto. Questi file restano nel progetto.

#### Programmi del tuo computer

Quando apri una cartella, l'app esegue la tua shell (non su Windows), `node` e `claude`, per sapere che cosa è installato. Chiede a `claude` l'elenco dei plugin, anche quando apri la pagina Plugin.

Se lo chiedi tu:

- `gh` legge il progetto da GitHub, con il tuo accesso;
- `gh` o `glab` verificano che tu sia connesso a GitHub o GitLab;
- il tuo sistema apre Claude Code nella cartella.

L'app chiede a `claude` di ridurre il traffico non essenziale e a `gh` di non inviare telemetria. Ciò che `gh`, `glab` e `claude` inviano segue le condizioni di GitHub, GitLab e Anthropic, con il tuo account. L'app non invia prompt a Claude.

#### Collegamenti

Si aprono nel tuo browser, e da lì valgono le regole di quel sito.

#### Scaricare e aggiornare

Se scarichi l'app da GitHub, GitHub riceve la richiesta del tuo browser. Questa versione non cerca aggiornamenti, perché non contiene la chiave per verificarli. Una versione pubblicata con la chiave li cercherà poco dopo l'avvio e poi ogni quattro ore. Potrai disattivarlo. GitHub vedrà il tuo indirizzo internet, l'ora, che si tratta di Emberdoor e quale file viene chiesto. L'app non invierà identificativi.

#### Segnalare un problema

La segnalazione si fa su GitHub, serve un account ed è pubblica. L'app non la compila per te. Prima di inviare, togli password, nomi e percorsi che non vuoi mostrare.

#### Scrivere un'e-mail

Federico Calò riceve il tuo indirizzo e quello che scrivi.

---

## English text

### Emberdoor app privacy

#### Who publishes it

Federico Calò, as a private person. Write to info@federicocalo.dev.

#### Usage data

The app collects and sends no usage data. It has no statistics and sends no crash reports. The app's window cannot reach the network. It does not ask you for an account, a password or a token.

#### What stays on your computer

The app saves its data in one folder:

- Linux: `~/.config/dev.federicocalo.emberdoor` (or under `$XDG_CONFIG_HOME`)
- macOS: `~/Library/Application Support/dev.federicocalo.emberdoor`
- Windows: `%APPDATA%\dev.federicocalo.emberdoor`

It holds your settings, the window's position and your choices about updates. It holds a random number, used only on this computer for updates. It holds the list of the last operations, 200 at most: when, which operation, how it ended.

#### How to erase it

You can delete the list on the About page. To erase the rest, close the app and delete the folder. If you remove the Linux package, the folder stays.

#### In your projects

From the folder you open, the app reads the project's delivery file. It writes it only after you confirm, then has the installed plugin check it. The check buttons run the same plugin, which may rewrite the index of the project's memory. These files stay in the project.

#### Programs on your computer

When you open a folder, the app runs your shell (not on Windows), `node` and `claude`, to see what is installed. It asks `claude` for the list of plugins, also when you open the Plugins page.

When you ask:

- `gh` reads the project from GitHub, with your sign-in;
- `gh` or `glab` check that you are signed in to GitHub or GitLab;
- your system opens Claude Code in the folder.

The app asks `claude` to cut non-essential traffic and `gh` to send no telemetry. What `gh`, `glab` and `claude` send is under the terms of GitHub, GitLab and Anthropic, with your own account. The app sends no prompt to Claude.

#### Links

They open in your browser, and from there that site's rules apply.

#### Downloading and updating

If you download the app from GitHub, GitHub receives your browser's request. This version does not look for updates, because it holds no key to verify them. A version released with the key will look shortly after start, then every four hours. You will be able to turn this off. GitHub will see your internet address, the time, that this is Emberdoor, and which file is asked for. The app will send no identifier.

#### Reporting a problem

A report is made on GitHub, needs an account and is public. The app does not fill it in for you. Before you send it, remove passwords, names and paths you do not want to show.

#### Writing an e-mail

Federico Calò receives your address and what you write.

---

## Frase -> file che la prova

Percorsi sotto `desktop/src/` al commit `2b972d3b`, salvo diversa indicazione. Le frasi italiane dicono le stesse cose, nello stesso ordine.

| Frase (EN) | Prova |
|---|---|
| Federico Calò | `desktop/package.json` (author) |
| As a private person; write to info@federicocalo.dev | **Non nel codice.** Istruzione del maintainer |
| Collects and sends no usage data; no statistics | Ricerca testuale in `desktop/src` di `fetch`, `http`, `net.request`, `WebSocket`, `sendBeacon` e librerie di analisi: nessun uso fuori da `computer/update/`. `computer/update/transport.mjs` non invia credenziali. Anche per Chromium nessun nome si risolve tranne i tre host degli aggiornamenti (`main/main.mjs`, `resolverRules()` in `main/hardening.mjs`). Resta fuori ciò che fanno i programmi avviati dall'app |
| Sends no crash reports | Nessun `crashReporter` in `desktop/src` |
| The window cannot reach the network | `main/hardening.mjs` (`lockSession`, `NOWHERE`), `main/main.mjs` (`host-resolver-rules`); `desktop/docs/threat-model.md` T11 |
| No account, password or token | `parts/connect/words.mjs` (`connect.explain`); `desktop/README.md` |
| Saves its data in one folder, three paths | `core/identity.mjs` (`APP.id`), `computer/update/system.mjs` (`dataDirectory`), `main/main.mjs` (`chooseDataDirectory`). Significato di `appData`: https://www.electronjs.org/docs/latest/api/app (letta il 24-12-2026) |
| Settings, window position, update choices | `services/settings.mjs`, `services/window-memory.mjs`, `core/update/prefs.mjs`, `computer/json-store.mjs` |
| A random number, used only here | `computer/update/system.mjs` (`createBucket`, `randomUUID`); `computer/update/transport.mjs` non lo invia |
| List of last operations, 200 at most | `services/log.mjs`, `main/wiring.mjs`, `core/outcome.mjs` |
| Delete the list on the About page | `parts/about/screen.jsx`, `parts/about/computer.mjs` (`log.clear`) |
| Close the app and delete the folder | Conseguenza della riga sulla cartella; **non provato eseguendo** |
| Linux package removal keeps the folder | `desktop/release-notes/0.1.0-beta.1.en.md`; `desktop/scripts/release/deb.mjs` (solo `postinst`) |
| Reads the delivery file of the folder you open | `computer/delivery-file.mjs`, `computer/state-folder.mjs` (guarda anche se ci sono le cartelle di stato e `config.json`) |
| Writes the delivery file only after you confirm | `parts/config/form-computer.mjs` (`askToWrite`), `computer/delivery-writer.mjs` |
| Plugin check after writing and on the buttons; may rewrite the memory index | `parts/config/form.mjs` (`checkWritten`, `checkForm`), `parts/config/beside.jsx`, `parts/project/screen.jsx`, `computer/workbench.mjs`, `parts/project/words.mjs` (`doctor.explain`) |
| Asks `claude` and `gh` for less traffic and no telemetry | `computer/environment.mjs` (`QUIET`), `computer/own-program.mjs` (`SILENT`). Che obbediscano dipende da loro |
| On opening a folder: shell, `node`, `claude`; plugin list | `parts/project/part.mjs` (`onProject`), `computer/environment.mjs` (`readShell`), `computer/locate.mjs`, `parts/plugins/part.mjs` (`onShow`) |
| When you ask: each action is a button | `ui/remote-pieces.jsx` (`ask-remote`), `parts/connect/screen.jsx` (`check`), `parts/project/screen.jsx` (`start-claude`, `run-doctor`) |
| `gh` reads the project from GitHub | `parts/remote/part.mjs`, `computer/remote.mjs`, `computer/own-program.mjs`; `computer/environment.mjs` non passa le variabili con token; threat model T25 |
| `gh` or `glab` check the sign-in | `core/connection.mjs` (`CHECKS`), `computer/connections.mjs` |
| Opens Claude Code; sends no prompt | `main/main.mjs` (`openClaude`), `computer/claude-link.mjs` |
| Under the terms of GitHub, GitLab, Anthropic | **Non dimostrabile dal codice.** Da confermare con l'avvocato |
| Links open in your browser | `main/main.mjs` (`shell.openExternal`), `main/commands.mjs` (`openListed`), `core/about.mjs` |
| That site's rules apply; GitHub receives the browser's request | Fatto generale del web, non del codice |
| Download from GitHub | `data/update.json` (`page`). **Oggi non c'è nulla da scaricare** (REQ-DESK-063) |
| This version does not look: no key | `data/update.json` (`"keys": []`), `core/update/off.mjs`, `computer/update/assemble.mjs` (`startClock`) |
| With a key: after start, every four hours, can be turned off | `computer/update/assemble.mjs` (30 s, 4 h), `core/update/prefs.mjs` (acceso in partenza), `parts/updates/screen.jsx`. Eccezioni in `off.mjs`: amministratore, store, copia non firmata |
| GitHub sees address, time, app name, file; no identifier | `computer/update/assemble.mjs` (`lockedFetch`), `data/update.json` (host), `parts/updates/words.mjs` (`updates.what-is-sent`) |
| Report on GitHub, account, public | `core/about.mjs` (`problem`), `parts/about/words.mjs` |
| The app does not fill it in | `core/about.mjs`: indirizzo senza parametri |
| Remove passwords, names, paths | Consiglio. `.github/ISSUE_TEMPLATE/bug.yml` chiede l'output di `doctor` |
| Federico Calò receives your address and message | **Non nel codice.** Funzionamento ordinario dell'e-mail; in `desktop/src` non c'è un collegamento `mailto` |

## Domande aperte (fuori dal testo della pagina)

**Per l'avvocato**

1. Servono titolare, base giuridica, diritti della persona, reclamo, destinatari e trasferimenti? Il testo non ne parla e non dichiara conformità.
2. La frase sulle condizioni di GitHub, GitLab e Anthropic va bene? Servono i collegamenti alle loro informative?
3. Serve un indirizzo postale o un altro dato, oltre a nome ed e-mail?

**Per il maintainer**

4. E-mail: chi fornisce la casella, chi la legge, a che cosa serve il messaggio, per quanto si conserva? Niente è deciso.
5. Le segnalazioni su GitHub si cancellano o si chiudono soltanto? Per quanto restano?
6. Il sito (hosting, registri, eventuali statistiche) non è coperto. Serve una pagina separata o un capitolo?
7. Quale data e quale versione porta il testo?
8. Chi è il proprietario della pagina e quando si rivede? Il proprietario e il tipo di pagina non sono assegnati.

8 bis. Aprire una cartella esegue `claude`: il codice non dice se allora `claude` contatta Anthropic. Va verificato.

**Da sistemare prima di pubblicare**

9. In `core/about.mjs` manca il collegamento alla privacy. Va cambiata anche la frase "The first four open in your browser".
10. Quando entrano le chiavi di aggiornamento, va riscritto il paragrafo sugli aggiornamenti. In modalità automatica l'app scarica anche il file da sola.
11. In questo commit `data/update.json` punta ancora a `fedcal.github.io/foundry` e `github.com/fedcal/foundry`. Usano il vecchio nome anche `.github/ISSUE_TEMPLATE/config.yml` e il modulo dei bug.
12. Le note di rilascio `0.1.0-beta.1` (EN e IT) dicono che la configurazione è conservata fuori dal progetto. Il codice la scrive nel progetto. È un difetto da aprire.
13. Il modulo dei bug è pensato per i plugin: va bene per l'app?
14. Vanno provate le cartelle su un'app installata, su tutti e tre i sistemi. Non ho verificato se Electron o il sistema creano altri file fuori dalla cartella.
15. Se l'app arriva in uno store, il testo su download e aggiornamenti cambia.

## Note di lavorazione: due rifiuti

1. `cd /Users/federicocalo/Desktop/prj/foundry && git log ...; git ls-tree ...` rifiutato: "a worktree-isolated agent's git commands must stay in its own worktree. Run the equivalent there, without that path." Ho letto il commit dal mio worktree, come indica il messaggio.
2. `Write` su `/Users/federicocalo/Desktop/prj/foundry/.foundry/scratch/2026-12-24/app-privacy-bozza.md` rifiutato: "Edit the worktree copy of this file instead of the shared-checkout path." Non ho tentato altre vie. Il file è nella cartella scratch del mio worktree e **va copiato** in quella principale prima di rimuovere il worktree.

Nessun test eseguito, nessun commit, niente pubblicato.
