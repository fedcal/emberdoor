# Foundry Desktop negli store: che cosa serve (24 dicembre 2026)

Rapporto per il maintainer. La pagina completa, con fonti e citazioni, è
[desktop-stores.md](desktop-stores.md) (in inglese); in [desktop/](desktop/) ci sono informativa
privacy IT ed EN, descrizione per gli store, note per il revisore (tutte bozze) e le modifiche che
servono all'app. Nulla è stato inviato o pubblicato, nessun account aperto, `desktop/` del codice non
toccato.

## In breve

- **Oggi l'app non si può inviare a nessuno store**: dati inventati, nessuna icona, versione 0.0.0.
- Percorso consigliato: GitHub Releases firmate, poi **Microsoft Store (MSIX)**, winget, AppImage, un
  tap Homebrew tuo, e Snap "classic" solo se qualcuno lo chiede.

## Store per store

| Store | Si può? | Che cosa blocca | Costo |
|---|---|---|---|
| Microsoft Store (MSIX) | Sì dopo le correzioni comuni, non provato | Va giustificata la capacità `runFullTrust`; manca il pacchetto MSIX | 0 per account individuale |
| winget | Sì quando c'è una release pubblica | Manca la release | non trovato |
| Mac App Store | No così com'è | La sandbox non fa eseguire `node` e `claude`; aggiornamenti solo dallo store | 99 USD l'anno |
| Homebrew ufficiale | No per ora | 0 stelle, 1 fork; per un invio proprio servono 90 fork, 90 watcher o 225 stelle; serve la notarizzazione | programma Apple |
| Snap | Solo "classic", su richiesta | Approvazione manuale | non trovato |
| Flathub | Improbabile | Dipende da programmi del computer; storia breve; regole sull'IA | non trovato |
| AppImage | Sì | Manca la build | nessuno indicato |
| Debian, Fedora, AUR | Archivi ufficiali sconsigliati; AUR possibile | Compilazione con i loro pacchetti | non trovato |
| Apple App Store (telefoni) | No | Un telefono non esegue i programmi del computer: serve un'altra app | 99 USD l'anno |
| Google Play | No così com'è | Come sopra; account personali nuovi: 12 tester per 14 giorni | 25 USD una volta |

Firma fuori dagli store (Windows): da privato in Italia Azure Artifact Signing non è disponibile; un
certificato OV costa di norma 150-300 USD l'anno; SignPath è gratuito per progetti open source che si
qualificano (non verificato se Foundry si qualifica).

## Che cosa devi decidere o fare

1. **Nome.** "Foundry" è molto affollato (anche "Microsoft Foundry" e la formula Homebrew `foundry`).
   Decidi prima della prima release firmata. I registri dei marchi non li ho potuti leggere: cerca a
   mano su TMview, USPTO, EUIPO, UIBM (classi 9 e 42).
2. **Identificativo** `io.github.fedcal.foundry-desktop`: Flathub ne ricava un repository
   `fedcal/foundry-desktop`, che non è quello del progetto (serve un'eccezione, o un altro id). Anche
   questo si decide prima della prima release.
3. **Commercialista o legale**: sei un "trader" ai sensi del DSA, dato che l'app è gratuita ma citata
   insieme al tuo sito professionale? Ne dipende la pubblicazione di indirizzo, telefono ed e-mail; su
   Microsoft, se la distribuzione è legata alla professione, serve un account aziendale. Chiedi anche
   del CRA (c'è monetizzazione indiretta?) e del GDPR.
4. **Anthropic, prima di costruire la chat con gli agenti**: eseguire Claude Code nel tuo prodotto
   richiede i Commercial Terms; non è permesso offrire il login claude.ai né far passare richieste con
   le credenziali Pro o Max degli utenti. Resta consentito che l'utente acceda da sé nel Claude Code
   non modificato.
5. **Flathub**: manifest e testi di invio li deve scrivere una persona, senza IA. Non copiare lì le
   mie bozze.
6. Compilare i campi delle bozze (e-mail di contatto, data) e pubblicare l'informativa.

## Che cosa deve cambiare nell'app

In ordine: niente dati inventati nella build distribuita; una dimostrazione che funziona senza nulla
installato; nella pagina About i link a privacy, documentazione e supporto (sito, repository e
collaboratori ci sono già); dipendenze dichiarate al primo avvio; icone; versione vera; aggiornamento
automatico spento nelle build Store e Snap; build MSIX provata. Elenco completo in
[app-changes.md](desktop/app-changes.md).

## Limiti di questa verifica

- Non trovato: tempi di verifica dell'identità (Apple, Microsoft individuale), limiti di immagini e
  costo per Snap, regole di ritiro di winget, Snap e Flathub.
- Non letti: elenchi delle categorie degli store, recepimento italiano dell'European Accessibility Act.
- Il traffico di rete dell'app compilata non è stato registrato: va fatto prima di pubblicare
  l'informativa.
- Controlli: `validate-assets` superato, 2882 test superati, build del sito non eseguita (mancano le
  dipendenze; `site/` non è stato toccato).
