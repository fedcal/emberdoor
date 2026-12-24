---
title: Installare, aggiornare e rimuovere l'app desktop
description: Come ottenere Foundry Desktop su macOS, Windows e Linux, controllare ciò che hai scaricato, tenerla aggiornata o fermare gli aggiornamenti, e rimuoverla. L'app non è ancora disponibile.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

:::caution[Non ancora disponibile]
Nessuna versione di Foundry Desktop è stata rilasciata. Non c'è niente da scaricare, le pagine negli store
non esistono e le firme descritte qui non sono state fatte. Questa pagina dice come dovrà funzionare.
:::

Usa questa pagina per installare l'app, controllare un download e decidere come si aggiorna. L'app è
gratuita e non richiede un proprio account. Non serve per usare i plugin di Foundry.

## Ottenerla

| Sistema | Dove | Che cosa devi vedere |
|---|---|---|
| macOS (Apple silicon) | più avanti: arriva quando l’app sarà firmata e notarizzata da Apple | per ora non c’è niente da scaricare |
| Windows | Microsoft Store | la installa lo Store |
| Linux (Debian, Ubuntu, 64 bit) | `foundry-desktop_<versione>_amd64.deb` dalla pagina dei rilasci | si installa con il gestore dei pacchetti |

Quando ci sarà la versione per macOS: apri lo zip e sposta **Foundry Desktop** nella cartella Applicazioni. Su Linux:

```bash
sudo apt install ./foundry-desktop_<versione>_amd64.deb
```

I rilasci dell'app sono quelli con un tag che inizia per `desktop-v`. Gli altri sono i plugin di Foundry.

**Se il sistema si rifiuta di aprirla, o la segnala come pericolosa, non disattivare la protezione.** Elimina
il file, controlla da dove viene e [segnalalo](https://github.com/fedcal/foundry/issues).

## Controllare ciò che hai scaricato

Ogni rilascio ha un file `SHA256SUMS` e una registrazione, fatta da GitHub, del flusso di lavoro che ha
costruito ciascun file. Nella cartella del download:

```bash
shasum -a 256 -c SHA256SUMS --ignore-missing     # Linux: sha256sum -c SHA256SUMS --ignore-missing
gh attestation verify <file> --repo fedcal/foundry \
  --signer-workflow fedcal/foundry/.github/workflows/desktop-release.yml
```

Il primo dice che il file è quello del rilascio. Il secondo dice che è stato costruito dal flusso di lavoro
di questo repository; richiede la [GitHub CLI](https://cli.github.com/). Su macOS puoi anche chiedere al
sistema, dopo l'installazione:

```bash
spctl --assess --type execute -vv "/Applications/Foundry Desktop.app"
```

## Aggiornarla

Le prime versioni di anteprima si limitano a dirti che ce n'è una più recente: **Informazioni** ne mostra il
numero e le note, e **Apri la pagina di download** ti porta lì. Il download e l'installazione automatici,
descritti sotto, arrivano quando i rilasci saranno firmati. Un’anteprima può uscire senza le chiavi degli aggiornamenti: in quel caso
non dice niente, le sue note lo scrivono e devi guardare la pagina delle release.

Su macOS e Linux l'app cerca una nuova versione all'avvio e ogni quattro ore. La scarica in sottofondo e la
controlla con una firma incorporata nell'app. **Non si riavvia mai da sola** e non torna mai a una versione
precedente.

- **macOS:** apri **Informazioni** e premi **Riavvia per aggiornare** quando ti è comodo. Il pulsante non
  agisce mentre qualcosa è in corso o hai modifiche non salvate. L'app deve stare nella cartella
  Applicazioni: da un'immagine disco o da un posto in sola lettura non può essere sostituita, e lo dice.
- **Linux:** l'app scarica il pacchetto e lo verifica. Premi **Mostra il file scaricato**, poi installalo con
  `sudo apt install ./<file>`.
- **Windows:** la aggiorna il Microsoft Store. L'app non cerca aggiornamenti da sé.

In **Informazioni** puoi premere **Controlla ora**, scegliere le versioni **Stabili** o **Beta** e
disattivare il controllo automatico.

### Sui computer amministrati

Un amministratore può disattivare gli aggiornamenti per tutti con un file che contiene
`{"updates":"disabled"}`:

| Sistema | File |
|---|---|
| macOS | `/Library/Application Support/Foundry Desktop/policy.json` |
| Windows | `%ProgramData%\Foundry Desktop\policy.json` |
| Linux | `/etc/foundry-desktop/policy.json` |

Il file può solo disattivare. Se c'è ma non si può leggere o capire, gli aggiornamenti restano disattivati.
Su Windows gli aggiornamenti dello Store dipendono dai criteri dello Store, non da questo file.

### Quando un aggiornamento non riesce

La versione installata resta com'è. Il messaggio dice perché: nessuna connessione, spazio su disco
insufficiente, download interrotto o danneggiato (rimosso e ritentato più tardi), oppure informazioni
sull'aggiornamento senza una firma valida (ignorate).

## Che cosa viene inviato

Per cercare una versione l'app chiede a `fedcal.github.io`; per scaricare, a `github.com`, che passa il
download a `release-assets.githubusercontent.com`. GitHub vede il tuo indirizzo internet, l'ora, che la
richiesta viene da Foundry Desktop e quale file è chiesto.
[GitHub Pages registra l'indirizzo del visitatore](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages).
L'app non invia identificativi, niente su di te o sui tuoi progetti, né statistiche.

## Se non si avvia più

Chiudila, scarica l'ultima versione dalla pagina dei rilasci e installala sopra la vecchia. Le impostazioni
restano: non fanno parte dell'app. Controlla nei rilasci se una versione è indicata come ritirata.

## Rimuoverla

| Sistema | L'app | Impostazioni, elenco di ciò che ha fatto, aggiornamenti scaricati |
|---|---|---|
| macOS | spostala da Applicazioni nel Cestino | `~/Library/Application Support/dev.federicocalo.foundry` |
| Windows | Impostazioni, App, App installate, Disinstalla | rimossi con il pacchetto dello Store |
| Linux | `sudo apt remove foundry-desktop` | `~/.config/dev.federicocalo.foundry` |

Rimuovere l'app non cambia niente nei tuoi progetti né in Claude Code.
