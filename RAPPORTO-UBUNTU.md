# Rapporto della prova su Ubuntu

Prova del 1° gennaio 2027, seguendo `PROVA-UBUNTU.md`. **È un rapporto parziale**: l'app è stata costruita e installata
senza errori, ma nessuno l'ha ancora aperta. I plugin 0.4.1 non si potevano provare, perché non sono ancora pubblicati.

## Il computer

| Voce | Valore |
|---|---|
| Sistema | Ubuntu 26.04.1 LTS |
| Processore | x86_64 |
| Sessione grafica | Wayland, GNOME |
| Node / npm | 24.11.0 / 11.6.3 |
| Git | 2.53.0 |
| Claude Code | 2.1.358 |

Non era un computer pulito. C'erano già i dodici plugin di Emberdoor 0.3.7, attivi per un solo progetto, un vecchio
marketplace `foundry` con i plugin disattivati, e l'app 0.1.0~beta.1. Plugin e marketplace non sono stati toccati.

## Gli esiti

| Passo | Esito | Che cosa si è visto |
|---|---|---|
| 0. Requisiti | **funziona** | Node è più recente del minimo richiesto |
| 1. Installazione dei plugin 0.4.1 | **non misurato** | Il marketplace pubblico offre la 0.3.10 |
| 1. `doctor`, `init`, `doctor` | **non misurato** | Parte saltata, come dice la guida |
| 1. I tre controlli degli hook | **non misurato** | Parte saltata, come dice la guida |
| 2. Progetto di prova, `npm test` | **funziona** | Un test, superato |
| 2. `npm ci` ed Electron | **funziona** | Nessun errore |
| 2. Costruzione dell'app e del pacchetto | **funziona** | Un `.deb` di circa 98 MB, non firmato |
| 2. Installazione | **funziona** | Comando scritto dalla persona, con `--reinstall` in più |
| 2. File installati | **funziona** | Identici a quelli costruiti; `dpkg --verify` non segnala nulla |
| 2. Permessi di `chrome-sandbox` | **funziona** | `root:root`, `4755` |
| 2. Voce di menu | **funziona** | `desktop-file-validate` non segnala nulla; che si veda nel menu non è stato controllato |
| 2. I dieci passi dentro l'app | **non misurato** | L'app non è ancora stata aperta |
| 2. Isolamento della pagina (`Seccomp`) | **non misurato** | Si legge solo con l'app aperta |

Impronta SHA-256 del pacchetto provato:
`064f7271d44a15b3b6abb08948c19d52e518ccd23242e348e0319c37b27d6354`

Alla fine dell'installazione `apt` ha scritto questa nota. Non è un errore e l'installazione è riuscita: l'utente `_apt`
non può leggere dentro una cartella personale.

```text
N: Lo scaricamento è eseguito come root, ma non in una sandbox, poiché l'utente "_apt" non ha accesso al file "~/…/desktop/out/emberdoor_0.1.0-beta.1_amd64.deb". - pkgAcquire::Run (13: Permesso negato)
```

## I punti poco chiari

La persona non ha ancora dato giudizi sull'app. Questi punti li ha notati chi ha eseguito i comandi:

- il file della guida sta solo nel ramo `prova/ubuntu`: con un semplice `git pull` su `main` non si trova;
- la nota di `apt` contiene «Permesso negato» e può sembrare un errore. La guida potrebbe avvisare, oppure far copiare il
  pacchetto in una cartella leggibile da tutti prima di installarlo.

## I tre problemi più importanti

1. **La 0.4.1 non è pubblicata**, quindi tutta la parte 1 resta da fare.
2. **L'app non è ancora stata aperta**: non si sa se parte, se si usa bene e se la pagina è isolata.
3. **La versione provata ha lo stesso numero di quella già installata** (0.1.0~beta.1): dal numero non si distinguono. Qui è
   stato aggiunto `--reinstall` per prudenza; il comando della guida, senza, non è stato provato in questo caso.

## Che cosa resta da fare

- Aprire l'app dal menu, seguire i dieci passi e controllare `Seccomp` mentre è aperta.
- Rifare la parte 1 dopo la pubblicazione della 0.4.1.
