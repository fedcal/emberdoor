# Informativa sulla privacy di Foundry Desktop

> **BOZZA, non pubblicata.** Scritta il 24 dicembre 2026 leggendo il codice del ramo
> `work/desktop-stores`. Non è stata rivista da un legale. Vanno compilati i campi tra parentesi
> quadre. Prima di pubblicarla: registrare il traffico di rete dell'app compilata sui tre sistemi e
> confrontare il testo con la versione che esce. Un aggiornamento automatico o una chat con gli
> agenti rendono falso questo testo.

**Chi pubblica l'app:** Federico Calò, <https://federicocalo.dev>. Contatto: [indirizzo e-mail].

## In breve

Foundry Desktop non ha account, pubblicità, statistiche d'uso né invio di errori. Chi la pubblica non
riceve alcun dato dall'app.

## Che cosa l'app conserva sul tuo computer

| Che cosa | Dove |
|---|---|
| Lingua e tema scelti | un file di impostazioni nella cartella dati dell'app |
| Per ogni progetto configurato: percorso della cartella, nome e identificativo del cliente (tenant), indirizzi di strumenti e ambienti, nomi dei canali, **nomi e contatti degli approvatori** che scrivi, e i **nomi** con cui sono conservate le credenziali | un file per progetto nella cartella dati dell'app |
| Copia di un file di configurazione che l'app non è riuscita a leggere | accanto a quel file |
| File che il motore del browser incluso nell'app crea per sé | cartella dati dell'app |

L'app è fatta per rifiutare valori che sembrano password o token: è un aiuto, non una garanzia. La
cartella dati è di norma: macOS `~/Library/Application Support/Foundry Desktop`, Windows
`%APPDATA%\Foundry Desktop` (l'installazione dallo Store può conservarla altrove), Linux
`~/.config/Foundry Desktop`. I file restano finché non li cancelli; disinstallare l'app può lasciarli.

L'app legge il nome del tuo utente del computer e lo mostra nella conferma di una decisione. In questa
versione le decisioni sono dati dimostrativi inventati e non vengono salvate.

## Che cosa l'app fa sul tuo computer

Per trovare i tuoi strumenti, su macOS e Linux avvia la tua shell di accesso e legge due valori,
`PATH` e `CLAUDE_CONFIG_DIR`. La shell esegue i propri file di avvio. L'app avvia Node.js e Claude
Code per chiederne la versione, chiede a Claude Code l'elenco dei plugin ed esegue `foundry doctor`
nella cartella scelta. A questi programmi passa un elenco fisso di variabili d'ambiente, non le tue
chiavi o i tuoi token.

## Rete

La finestra dell'app non può fare richieste di rete. Quando premi un collegamento, lo apre il tuo
browser. Quando chiedi di aprire Claude Code, lo apre il sistema nel tuo terminale. I programmi citati
seguono le proprie regole e le informative dei loro editori, e possono collegarsi alla rete; Claude
Code è di Anthropic, che non pubblica questa app.

## Diritti e scelte

I dati stanno sul tuo computer: puoi leggerli, modificarli e cancellarli. Chi pubblica l'app non ne ha
copia. Se scrivi a chi la pubblica o apri una segnalazione su GitHub, il messaggio è trattato per
risponderti; GitHub ha la propria informativa. Per domande: [indirizzo e-mail]. Puoi anche rivolgerti
al Garante per la protezione dei dati personali.

## Modifiche

Le modifiche sono pubblicate qui con la data. Data di questa versione: [data].
