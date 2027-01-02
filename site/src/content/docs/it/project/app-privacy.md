---
title: Privacy dell'app Emberdoor
description: Che cosa l'app desktop Emberdoor conserva sul computer, quali programmi esegue e che cosa arriva in rete.
last_reviewed: "2027-01-02"
---

Questa pagina riguarda la prima anteprima dell'app desktop (versione 0.1.0, anteprima 1), per Linux e Windows. Non riguarda
questo sito, né i plugin quando li usi in Claude Code.

## Chi la pubblica

Federico Calò, come persona privata, è il titolare del trattamento dei dati. Scrivi a
[info@federicocalo.dev](mailto:info@federicocalo.dev).

Via Italia 292, 73010 Soleto (LE), Italia

## Dati d'uso

L'app non raccoglie e non invia dati d'uso. Non ha statistiche e non invia rapporti sugli arresti.
Non ti chiede un account, una password o un token.

La finestra dell'app non può collegarsi alla rete. Il codice dell'app fa un solo tipo di richiesta:
cerca una versione nuova, come spiega [Scaricare e versioni nuove](#scaricare-e-versioni-nuove). I
programmi che l'app avvia sono un'altra cosa: vedi
[Programmi del tuo computer](#programmi-del-tuo-computer).

## Che cosa resta sul computer

L'app salva i suoi dati in una cartella, `~/.config/dev.federicocalo.emberdoor`, o sotto
`$XDG_CONFIG_HOME` se l'hai impostata. Su Windows la cartella dei dati sta sotto AppData, non sotto
`~/.config`. L'app ci salva:

- le tue impostazioni;
- dimensione, posizione e zoom della finestra, e se era ingrandita o a schermo intero;
- le ultime operazioni, al massimo 200: quando, quale operazione e com'è finita;
- le tue due scelte sugli aggiornamenti, e la data dell'elenco di versioni più recente che ha visto;
- un nome casuale fatto per gli aggiornamenti. Decide quando questa copia viene avvisata di una
  versione che va prima ad alcune copie soltanto, e non viene mai inviato;
- se ne salvi una, la bozza di un progetto: l'idea, i nomi delle persone come li hai scritti e il
  percorso della sua cartella. Per toglierla, svuota i due campi e salva.
- mentre è aperta, un piccolo file di nome `running`, tolto quando si chiude nel modo consueto. Uno che
  resta contiene al massimo perché quell'esecuzione è finita, come errore o codice di uscita, e la sua ora.

Electron e Chromium, su cui l'app è costruita, tengono nella stessa cartella anche file loro.

## Come cancellare

Per eliminare l'elenco delle operazioni, premi **Elimina questo elenco** nella pagina Informazioni.
Per cancellare il resto, chiudi l'app ed elimina la cartella. Se rimuovi il pacchetto Linux, la
cartella resta. Su Windows non abbiamo misurato che cosa resta dopo la disinstallazione.

I plugin che installi o togli con i pulsanti dell’app restano così in Claude Code anche se disinstalli l’app.

## Nei tuoi progetti

Della cartella che apri, l'app legge il file di consegna del progetto. Guarda anche se il progetto ha
una cartella `.emberdoor`, o una cartella `.foundry` di prima del cambio di nome.

L'app scrive il file di consegna solo dopo la tua conferma, e crea la sua cartella se non c'è. Poi
chiede al plugin installato di controllare il file.

I controlli eseguono il plugin installato dentro il progetto. Nelle nostre prove con i plugin 0.3.5
e 0.3.6 non hanno modificato nessun file del progetto.

I comandi che confermi per questo progetto, nella pagina Plugin, li esegue Claude Code, e possono
fargli modificare le sue impostazioni in quel progetto, nella cartella `.claude`.

## Programmi del tuo computer

Quando apri una cartella, l'app esegue:

- la tua shell di accesso, con i tuoi file di avvio, per leggere `PATH` e dove Claude Code tiene i
  suoi file. Dalla shell non prende altro. Su Windows l'app non esegue la shell di accesso;
- `node --version` e `claude --version`, per il numero di versione;
- `claude plugin list --json`, nella cartella che hai aperto, per l'elenco dei plugin: quali sono
  installati, la versione, se sono accesi e dove si trovano.

Anche la pagina Plugin esegue la shell, `claude --version` e l'elenco dei plugin. Senza un progetto
chiede dalla tua cartella personale. L'app non salva l'elenco.

Quando premi un pulsante:

- **Esegui i controlli**, e il controllo del file di consegna, chiedono di nuovo le versioni e
  l'elenco, poi eseguono il programma del plugin. Quel programma può avviare `node`, `claude` e il
  server locale del plugin;
- **Leggi da GitHub** esegue `gh`, con il tuo accesso;
- **Verifica ora**, in Collegamenti, esegue `gh auth status` o `glab auth status`;
- **Installa per questo progetto**, **Accendi**, **Aggiorna**, **Aggiorna tutti**, **Rimuovi** e
  **Cerca versioni nuove**, nella pagina Plugin, eseguono `claude plugin marketplace list --json`, poi
  ti mostrano ogni comando e chiedono un sì. Dopo il sì l'app esegue `claude plugin install`, `enable`,
  `update`, `uninstall` o `marketplace update`, e rilegge l'elenco dei plugin. Per questo Claude Code
  può scaricare file da dove si trova il marketplace;
- **Apri Claude Code in questa cartella** chiede al sistema di aprirlo. L'app non gli manda messaggi.

I programmi ricevono un elenco breve di variabili d'ambiente. Chiavi e token presenti nell'ambiente
dell'app non vengono passati. L'app chiede a `claude` di ridurre il traffico non essenziale e a `gh`
di non inviare telemetria. Non invia prompt a Claude.

Che cosa la tua shell, `gh`, `glab` e `claude` scrivono, inviano e conservano dipende da loro, dalle
tue impostazioni e dai tuoi account. Questa pagina non lo copre.

## Collegamenti

I pulsanti che aprono una pagina la aprono nel tuo browser. Da lì valgono le regole di quel sito.

## Scaricare e versioni nuove

Se scarichi l'app da GitHub, GitHub riceve la richiesta del tuo browser. Se scarichi l'app dal
Microsoft Store, Microsoft riceve la richiesta di scaricamento.

Quando cerca una nuova versione, l'app chiede a `emberdoor.federicocalo.dev` un elenco firmato delle
versioni, e nient'altro: non scarica alcun aggiornamento. Il sito che risponde vede il tuo indirizzo
internet, l'ora, che si tratta di Emberdoor e quale file viene chiesto. L'app non invia
identificativi, dati su di te o sui tuoi progetti, né statistiche.

È attivo quando installi l'app. Una copia scaricata controlla circa mezzo minuto dopo l'apertura, e
poi ogni quattro ore finché resta aperta. Per fermarlo, apri **Informazioni** e, alla voce **Cerca gli
aggiornamenti da sola**, scegli **No, solo quando lo chiedo**. Allora chiede solo quando premi
**Controlla ora** in **Informazioni**. Una copia che arriva da uno store non chiede nulla: la tiene aggiornata lo store.

## Segnalare un problema

La segnalazione si fa su GitHub, serve un account ed è pubblica. L'app non la compila per te. Prima
di inviare, togli password, nomi e percorsi che non vuoi mostrare.

Quando il problema è risolto, la segnalazione viene chiusa e resta pubblica. Se contiene dati
personali, scrivi a [info@federicocalo.dev](mailto:info@federicocalo.dev) per farli togliere.

## Scrivere un'e-mail

Federico Calò riceve il tuo indirizzo e quello che scrivi. Nessun altro li legge, e servono solo per
risponderti. La casella è su un server gestito da Federico Calò. I messaggi vengono cancellati 12
mesi dopo l'ultimo, tranne quelli su un problema di sicurezza ancora aperto.

## Perché i dati vengono usati

I dati che l'app salva sul tuo computer restano lì: Federico Calò non li riceve. Quello che segue
riguarda i dati che arrivano a Federico Calò, con un'e-mail o con una segnalazione, e la richiesta di
una versione nuova.

- **Messaggi per e-mail.** La base giuridica è il legittimo interesse a rispondere a chi scrive e a
  gestire le segnalazioni di sicurezza, per proteggere chi usa l'app (art. 6, paragrafo 1, lettera f,
  del [GDPR](https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=CELEX:32016R0679)).
- **Segnalazioni su GitHub.** La base giuridica è il legittimo interesse a correggere i problemi
  dell'app e a tenerne pubblico l'esito (stesso articolo, stessa lettera).
- **Richiesta di una versione nuova.** La base giuridica è il legittimo interesse ad avvisare chi usa
  l'app che c'è una versione nuova, con le sue correzioni, comprese quelle di sicurezza (stesso
  articolo, stessa lettera). Puoi spegnere la richiesta, come detto sopra.

Non hai l'obbligo di scrivere né di segnalare. Senza un tuo indirizzo non si può risponderti per
e-mail.

## Chi riceve i dati

Per i messaggi, l'azienda che ospita il server. Le segnalazioni su GitHub sono pubbliche: le può
leggere chiunque, e le ospita GitHub. La richiesta di una versione nuova arriva al sito del progetto,
ospitato su GitHub Pages: GitHub [registra l'indirizzo IP di chi lo visita](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) e lo conserva per
motivi di sicurezza. Federico Calò non riceve quei registri.

GitHub, GitLab e Anthropic trattano i dati che ricevono secondo le loro informative sulla privacy:
[GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement), [GitLab](https://about.gitlab.com/privacy/), [Anthropic](https://www.anthropic.com/legal/privacy).

## I tuoi diritti

Scrivi a [info@federicocalo.dev](mailto:info@federicocalo.dev) per:

- sapere se ci sono dati su di te, vederli e averne una copia (art. 15);
- correggerli o completarli (art. 16);
- farli cancellare, nei casi previsti dalla legge (art. 17);
- limitarne l'uso, nei casi previsti dalla legge (art. 18);
- opporti al loro uso, per motivi legati alla tua situazione particolare (art. 21). In quel caso non
  vengono più usati, salvo motivi legittimi cogenti che prevalgono sui tuoi, o se servono per
  accertare, esercitare o difendere un diritto in giudizio.

La portabilità dei dati (art. 20) vale per i dati trattati in base al consenso o a un contratto. Qui
non si usa nessuna delle due basi, quindi non si applica.

Ricevi una risposta entro un mese dalla richiesta. Se la richiesta è complessa o ce ne sono molte, il
termine può essere prorogato di due mesi: in quel caso lo vieni a sapere entro il primo mese, con i
motivi.

Puoi proporre reclamo al Garante per la protezione dei dati personali, o all'autorità di controllo
del paese in cui risiedi abitualmente, lavori o in cui ritieni sia avvenuta la violazione (art. 77).
