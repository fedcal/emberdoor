---
title: emberdoor-office
description: "Quali agenti lavorano nelle tue sessioni di Claude Code, con quale strumento, da quanto tempo e quale aspetta te, da un registro locale che non contiene testi."
sidebar:
  order: 17
last_reviewed: "2026-12-31"
---

`emberdoor-office` è **in incubazione** e spento di default. Quando più agenti lavorano insieme, dice chi
lavora, con quale strumento, da quanto tempo e chi aspetta un permesso.

**Guarda e basta.** Niente qui avvia, ferma, consente o rifiuta qualcosa, e spegnerlo non cambia nulla di
ciò che Emberdoor impone. Mostra quello che è stato riferito e non prova nulla sul lavoro.

:::note
Provato su macOS, con dati scritti a partire dalla documentazione degli hook e in un browser senza finestra; il riquadro
nell'ambiente di prova di Claude Code. Niente di tutto questo è ancora stato osservato in una sessione vera, né usato da
una persona su Windows o Linux.
:::

## Vedere chi lavora

Abilita il plugin, riavvia Claude Code, lavora, poi chiedi *"Chi sta lavorando?"* oppure esegui
`/emberdoor-office:office show`. Questo è l'ufficio come testo, in inglese; la pagina e il riquadro più sotto disegnano lo stesso stato:

```text
Session s-1, project 00aa11bb22cc33dd, last news 2 s ago
  session        main conversation  idle                              5 s
  emberdoor-dev  spring-engineer    waiting for a permission  (Bash)  4 s
```

La prima colonna è la stanza: il plugin da cui viene l'agente, oppure `lobby` per gli agenti di Claude Code.

| Dice | Significa |
|---|---|
| using a tool (`Bash`) | la chiamata è iniziata e il risultato non è stato riferito |
| waiting for a permission | la sessione ti ha chiesto un permesso. Rispondi lì; se hai già detto sì, la chiamata è in corso e questa voce resta finché non finisce |
| unknown, was using a tool | nessuna notizia da un minuto. L'agente può essere dentro un comando lungo. Il silenzio non è mai mostrato come lavoro |
| start not seen | il registratore era spento quando l'agente ha iniziato |

`export <session>` stampa una sessione in JSON, per la segnalazione di un difetto. Leggila prima di inviarla.

## La pagina e il riquadro

Disegnano entrambi lo stesso stato, dallo stesso registro e con lo stesso codice. Ogni agente siede a una scrivania nella
stanza del suo plugin; la figura nasce dal nome dell'agente, e un segno e una parola dicono come sta. Accanto al disegno
le stesse cose sono scritte in un elenco, quindi nulla è detto solo dal disegno. I testi dell'interfaccia sono in inglese.

| | La pagina | Il riquadro |
|---|---|---|
| Per aprirlo | `/emberdoor-office:office open` stampa un indirizzo per il tuo browser | scrivi `/office-pane` |
| Mostra | tutte le sessioni recenti, oppure una | la sessione in cui si trova |
| Inoltre | rivede una sessione passata, dice che cosa è installato e se i suoi hook sono intatti | |
| Richiede | un piccolo server su questo computer, solo mentre guardi | nulla: nessuna porta, nessun processo |
| Limiti | si chiude dopo dieci minuti senza nessuno che guardi, e quando il plugin viene spento | serve un Claude Code con i riquadri (provato con 2.1.358); non c'è nelle sessioni Desktop via WSL o SSH; il suo codice gira dentro Claude Code, senza isolamento |

La pagina ascolta solo su `127.0.0.1`. Il suo indirizzo contiene una chiave creata per quella esecuzione: non
condividerlo. Una richiesta con un altro `Host`, un altro `Origin` o un'altra chiave è rifiutata, e la pagina non può
chiedere nulla a nessun altro indirizzo.

Per una sessione, entrambi mostrano anche ciò che Emberdoor ha scritto nel progetto:

- **I gate**: quale ha fermato o chiesto, a chi, e la pagina che lo spiega. Mai il comando, il percorso o il motivo.
- **Token e contesto**: *measured* (misurati) o *estimated* (stimati); il costo solo con il tuo listino, altrimenti
  `UNPRICED`. Quanto è pieno il contesto si sa solo mentre `emberdoor statusline` è in uso.
- **Memoria e passaggi di consegne**: quante lezioni e quanti segnali aspettano, e lo stato di ogni passaggio.

Ciò che nessuno ha misurato appare come *not measured*, mai come 0.

## Essere avvisati, e la riga di stato

`emberdoor notify` gira in un terminale e ti avvisa quando un agente ti aspetta da più di un minuto, o quando finisce un
turno lungo. Usa le notifiche del sistema, oppure il segnale acustico del terminale dove non ci sono, e riporta solo nomi e
identificativi. La pagina aperta fa lo stesso se il progetto lo chiede in `.emberdoor/config.json`:

```json
{ "office": { "notify": true, "notifyAfterSeconds": 60, "quietHours": "22:00-07:00" } }
```

`emberdoor statusline` stampa una riga per la barra di stato di Claude Code: se i gate sono attivi, chi aspetta, quanto è
pieno il contesto, l'ultimo gate intervenuto. `emberdoor statusline --help` stampa l'impostazione da aggiungere; la aggiungi
tu. Funziona anche senza questo plugin, e in quel caso non dice chi aspetta.

## Scegliere tra bozze disegnate

`/emberdoor-office:office mockups` mostra fianco a fianco le alternative di un documento di progetto (`design.v1`), ognuna
con il suo disegno, e scrive in quel documento quella che scegli. I disegni non eseguono script e non chiedono nulla a
nessuno. Scegliere non approva nulla, e un progetto già approvato non viene modificato. La pagina dimostra che la scelta
viene da questo computer; non può provare che l'abbia fatta una persona.

## Che cosa viene registrato

Finché il plugin è abilitato, i suoi hook scrivono una riga per ogni evento di **ogni sessione su questo
computer**, nella cartella dati del plugin (`~/.claude/plugins/data/`), mai in un progetto.

| Registrato | Mai registrato |
|---|---|
| l'ora e il nome dell'evento | richieste e risposte |
| gli identificativi di sessione, agente, chiamata e attività | ciò che uno strumento ha ricevuto o restituito |
| i nomi dell'agente e dello strumento | il titolo e la descrizione di un'attività |
| la durata di una chiamata | i messaggi di errore e il motivo di un rifiuto |
| una tra poche parole: `failed`, `limit`, `sign-in`, `refused`, `permission` | i percorsi. Il progetto è un segno calcolato dal suo percorso |

Due cose da sapere prima di abilitarlo:

- **I nomi vengono registrati.** Se il nome di un tuo agente o di un server di strumenti è di per sé un segreto, non abilitare il plugin.
- Il segno nasconde il percorso di un progetto a chi legge, non a chi conosce già quel percorso e calcola lo stesso segno.

Il registro occupa due file di circa 2 MB. `/emberdoor-office:office check` rilegge ogni riga: **0** ogni
riga contiene solo ciò che è nell'elenco, **1** qualche riga no, con il suo numero e mai il suo testo, **2** non
c'è nulla da leggere o non è stato possibile leggerlo. `check` trova un campo o una frase fuori posto. Non
può sapere che un nome è riservato.

**Per cancellarlo.** Spegnere il plugin dentro una sessione aperta cancella anche il registro, dove Claude Code esegue il
modulo del riquadro; se lo spegni in altro modo, la registrazione si ferma e i file restano. Claude Code cancella la cartella quando
[disinstalli il plugin](https://code.claude.com/docs/en/plugins/cli-reference#plugin-uninstall) dall'ultimo posto
in cui è installato, senza `--keep-data`. Per cancellare solo il registro, elimina `events.jsonl` ed `events.1.jsonl` in
quella cartella. `emberdoor uninstall` elenca i due file ed `emberdoor uninstall --apply` li rimuove, per tutti i progetti.

## Che cosa non può dire

- Che Claude Code si è interrotto: un programma che si interrompe non riferisce nulla, quindi i suoi agenti diventano *unknown*.
- Come è finito un agente e chi lo ha chiamato. Nessun hook lo dice. I rifiuti dei gate di Emberdoor vengono dalle metriche del progetto, e si vedono solo nella pagina e nel riquadro.
- A quale chiamata si riferisce un permesso, quando un agente chiama più volte insieme lo stesso strumento. Se un'altra di quelle chiamate finisce prima, l'agente risulta al lavoro anche se aspetta ancora.
- Gli ultimi istanti di `claude -p`, dove Claude Code ferma gli hook che girano in background.
- Che hai detto sì a un permesso. Nessun hook lo riferisce.
- Quando inizia e finisce l'agente `web-fetch` di Claude Code: per questi due eventi non esegue gli hook dei plugin.

Il formato completo, con la fonte di ogni affermazione, è in
[`references/event-format.md`](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-office/references/event-format.md).
Perché esiste accanto ad altri strumenti, e quando non verrà sviluppato oltre, è nella
[tabella dei progetti esistenti](https://github.com/fedcal/emberdoor/blob/main/docs/research/agent-office-prior-art.md). Se
vuoi un ufficio con cui giocare, o da cui comandare gli agenti, quella pagina ne indica di migliori.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-office@emberdoor
/plugin enable emberdoor-office@emberdoor
```
<!-- gen:enable:end -->

## Agenti

<!-- gen:agents:start -->
Questo plugin non ha agenti.
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `office` | `/emberdoor-office:office [show \| check \| export <session>]` | `/emberdoor-office:office show` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `office` | Use when someone asks who is working, whether an agent is stuck or waiting, or what a past session did. Not for judging the work of an agent, and not for commanding one. | local event record -> who is working, as text (0/1/2) |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `office` | `haiku` | `low` | tu o Claude | Strumenti consentiti: `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/office-record.mjs *)`; Strumenti vietati: `mcp__*`, `Write`, `Edit`, `NotebookEdit` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
| Evento | Matcher | Script | Timeout | In caso di errore | Cosa fa |
|---|---|---|---|---|---|
| `SessionStart` | (ogni occorrenza) | `record.mjs` | nessuno |  | Scrive una riga sull'evento per l'ufficio degli agenti: nomi, ora, esito; mai un testo o un percorso. Gira in background, non stampa e non blocca mai. |
| `UserPromptSubmit` | (ogni occorrenza) | `record.mjs` | nessuno |  | Scrive una riga sull'evento per l'ufficio degli agenti: nomi, ora, esito; mai un testo o un percorso. Gira in background, non stampa e non blocca mai. |
| `SubagentStart` | (ogni occorrenza) | `record.mjs` | nessuno |  | Scrive una riga sull'evento per l'ufficio degli agenti: nomi, ora, esito; mai un testo o un percorso. Gira in background, non stampa e non blocca mai. |
| `SubagentStop` | (ogni occorrenza) | `record.mjs` | nessuno |  | Scrive una riga sull'evento per l'ufficio degli agenti: nomi, ora, esito; mai un testo o un percorso. Gira in background, non stampa e non blocca mai. |
| `PreToolUse` | (ogni occorrenza) | `record.mjs` | nessuno |  | Scrive una riga sull'evento per l'ufficio degli agenti: nomi, ora, esito; mai un testo o un percorso. Gira in background, non stampa e non blocca mai. |
| `PostToolUse` | (ogni occorrenza) | `record.mjs` | nessuno |  | Scrive una riga sull'evento per l'ufficio degli agenti: nomi, ora, esito; mai un testo o un percorso. Gira in background, non stampa e non blocca mai. |
| `PostToolUseFailure` | (ogni occorrenza) | `record.mjs` | nessuno |  | Scrive una riga sull'evento per l'ufficio degli agenti: nomi, ora, esito; mai un testo o un percorso. Gira in background, non stampa e non blocca mai. |
| `PostToolBatch` | (ogni occorrenza) | `record.mjs` | nessuno |  | Scrive una riga sull'evento per l'ufficio degli agenti: nomi, ora, esito; mai un testo o un percorso. Gira in background, non stampa e non blocca mai. |
| `PermissionRequest` | (ogni occorrenza) | `record.mjs` | nessuno |  | Scrive una riga sull'evento per l'ufficio degli agenti: nomi, ora, esito; mai un testo o un percorso. Gira in background, non stampa e non blocca mai. |
| `PermissionDenied` | (ogni occorrenza) | `record.mjs` | nessuno |  | Scrive una riga sull'evento per l'ufficio degli agenti: nomi, ora, esito; mai un testo o un percorso. Gira in background, non stampa e non blocca mai. |
| `TaskCreated` | (ogni occorrenza) | `record.mjs` | nessuno |  | Scrive una riga sull'evento per l'ufficio degli agenti: nomi, ora, esito; mai un testo o un percorso. Gira in background, non stampa e non blocca mai. |
| `TaskCompleted` | (ogni occorrenza) | `record.mjs` | nessuno |  | Scrive una riga sull'evento per l'ufficio degli agenti: nomi, ora, esito; mai un testo o un percorso. Gira in background, non stampa e non blocca mai. |
| `Stop` | (ogni occorrenza) | `record.mjs` | nessuno |  | Scrive una riga sull'evento per l'ufficio degli agenti: nomi, ora, esito; mai un testo o un percorso. Gira in background, non stampa e non blocca mai. |
| `StopFailure` | (ogni occorrenza) | `record.mjs` | nessuno |  | Scrive una riga sull'evento per l'ufficio degli agenti: nomi, ora, esito; mai un testo o un percorso. Gira in background, non stampa e non blocca mai. |
| `SessionEnd` | (ogni occorrenza) | `record.mjs` | 5 s |  | Scrive una riga sull'evento per l'ufficio degli agenti: nomi, ora, esito; mai un testo o un percorso. Gira in background, non stampa e non blocca mai. |
<!-- gen:hooks:end -->
