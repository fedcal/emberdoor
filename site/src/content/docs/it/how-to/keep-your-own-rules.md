---
title: Far rispettare regole tue
description: Trasformare una regola scritta in CLAUDE.md in una che i gate applicano, con un messaggio tuo, e vedere quali regole non si potranno mai imporre.
sidebar:
  order: 3
last_reviewed: "2026-12-31"
---

Usa questa pagina quando Claude continua a non rispettare una regola che hai scritto, per esempio «non modificare mai `generated/`».
Metti la regola in un file, come dato, e il gate di scrittura e il gate della shell la applicano. Non scrivi nessun hook.

Prerequisiti: un progetto con `.emberdoor/` (esegui `emberdoor init`) e un editor di testo.

## Vedere quali regole sono già imposte

```bash
emberdoor rules audit
```

Il comando legge i file `CLAUDE.md` che Claude Code carica per questo progetto. Mette ogni regola che trova in uno di tre elenchi, con titoli in inglese:

| Elenco | Che cosa significa |
|---|---|
| Enforced by a gate | La sola chiamata provata per questa regola viene fermata, o arriva una domanda. Il gate è indicato |
| A hook could enforce it, and none does | Una regola tua può riconoscerla. È indicato il tipo di regola |
| It names no file, command or text that a hook could look for | Resta una richiesta al modello |

Il codice di uscita è `0` quando il secondo elenco è vuoto, `1` quando contiene almeno una regola, `2` quando non si è potuto misurare nulla.
Nessun modello viene chiamato. Le regole si trovano con degli schemi di testo, in inglese e in italiano, quindi una frase può finire nell'elenco sbagliato: leggili.

## Scrivere una regola

1. Stampa un esempio e salvalo come `.emberdoor/rules.json`:

   ```bash
   emberdoor rules example
   ```

   Se chiedi a Claude di salvarlo, Claude Code ti chiede di confermare la modifica. Con un comando di shell viene rifiutata.

2. Tieni le regole che ti servono. Questa ferma le scritture sotto `generated/`:

   ```json
   {
     "schema": "rules.v1",
     "rules": [
       {
         "id": "no-generated-edits",
         "kind": "path",
         "action": "block",
         "paths": ["generated/**"],
         "message": "I file in generated/ li scrive la build. Modifica il sorgente ed esegui la build.",
         "reason": "Una modifica a mano si perde alla build successiva.",
         "examples": { "stops": ["generated/client.ts"], "passes": ["src/client.ts"] }
       }
     ]
   }
   ```

3. Controlla che ogni regola faccia ciò che dicono i suoi esempi:

   ```bash
   emberdoor rules check
   ```

I tipi di regola sono quattro:

| `kind` | Che cosa riconosce | Che cosa richiede |
|---|---|---|
| `path` | Una scrittura su un file | `paths` |
| `command` | Il testo di un comando di shell | `pattern` |
| `content` | Il testo che una scrittura aggiunge | `pattern`, e `paths` se vuoi limitarla |
| `mode` | Ogni scrittura di file mentre è attiva una modalità di lavoro, come `review` | `mode`. La modalità è attiva quando il file ha `"mode": "review"` al primo livello |

`"action": "block"` ferma la chiamata. `"warn"` la lascia eseguire e dà a Claude il tuo messaggio. `expires` è l'ultimo giorno in cui la regola vale.
Una regola può solo fermare o avvisare: nessuna può permettere ciò che un gate di Emberdoor ferma.
I glob di `paths` partono dalla cartella del progetto. Uno che lì non può corrispondere a nulla, come `/etc/hosts` o `~/.claude/**`, viene
rifiutato: per un file fuori dal progetto usa una regola dei permessi di Claude Code.

Se il file non si può leggere, o una sua regola è sbagliata, i gate negano la chiamata e dicono che cosa non va. Anche uno schema che impiega troppo
tempo viene interrotto: una regola `block` allora blocca la chiamata, una regola `warn` lo segnala. `onTimeout` cambia questo comportamento per una regola.

`emberdoor gates report --rules` conta quante volte è scattata ogni regola. Per lasciar passare una chiamata, aggiungi un
[override a scadenza](/it/how-to/override-a-gate/) con l'id `rule:<id>`.

## Installare un pacchetto di regole

Un pacchetto è un file di regole con un nome e una versione, per esempio `"pack": { "name": "web-basics", "version": "1.0.0" }`.

```bash
emberdoor rules install web-basics.json
```

Il comando aggiunge le sue regole a quelle che tieni per tutti i progetti. Con `--project` vanno nel file di questo progetto.

- Due pacchetti i cui `paths` possono indicare lo stesso file vengono rifiutati, con entrambi i nomi, e non viene scritto nulla. Per tenerli
  entrambi, rendi tue le regole di uno dei due: nel file delle regole togli `pack` da ognuna, e togli la sua voce da `packs`.
- Una versione nuova si installa quando aggiunge soltanto regole. Se ne toglie o ne cambia una, modifica tu il file.
- Nessun comando rimuove un pacchetto. È una persona a togliere le sue regole dal file, e la sua voce da `packs`.

## Ricavare una regola da una correzione

Emberdoor conserva come candidate le correzioni che dai a Claude. Per elencarle:

```bash
emberdoor rules promote
```

Poi scrivi una bozza di regola in un file a parte, con un esempio che ferma e uno che lascia passare, e unisci le due cose:

```bash
emberdoor rules promote c-0123456789ab --rule rule.json --accepted-by "Il tuo nome"
```

Il comando esegue gli esempi e stampa la regola con la candidata, il tuo nome e la data. Non scrive nulla. La regola
vale quando è in `.emberdoor/rules.json`, e confermare quella modifica è il modo in cui la accetti.

## Messaggi di commit

Un controllo non ha bisogno di regole. Quando il titolo di un commit non segue
[Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), il commit viene eseguito e Claude riceve un avviso. In `.emberdoor/config.json`,
`"commitMessage": "deny"` rifiuta il commit e `"commitMessage": "off"` spegne il controllo.

## Che cosa una regola tua non può fare

**È un confronto di testo, e si può aggirare negli stessi modi dei gate di Emberdoor.** Una regola legge la chiamata che fa Claude. Non
vede ciò che scrive uno script o un programma, né un comando composto mentre è in esecuzione. Una regola contro `npm publish` non
ferma `npm run release` quando è quello script a pubblicare. Per l'isolamento usa un container o una macchina virtuale.

**Un repository porta con sé le sue regole.** Il file delle regole di un repository vale dalla prima volta che lo apri, senza domande, e i suoi
messaggi arrivano a Claude parola per parola. Chi vuole ingannare Claude può scrivere in uno di quei messaggi. Leggi `.emberdoor/`
prima di lavorare in un repository di cui non ti fidi. Una regola che si trova lì
può solo fermare una chiamata o aggiungervi una nota. Non può annullare una regola che tieni per tutti i progetti: le tue si leggono per prime,
con un limite di tempo tutto loro, e le loro note vengono prima. Claude riceve al massimo 10 note per chiamata, e gli viene detto quante altre ce ne sono.

Entrambe le cose sono nella [pagina dei limiti](/it/start/limits/#i-limiti-in-breve), ai numeri 1 e 22.
