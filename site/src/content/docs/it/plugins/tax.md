---
title: emberdoor-tax
description: "Ti porta dal commercialista con fatti, testi ufficiali datati, scadenze e domande. Non dà pareri fiscali e non presenta nulla. In incubazione."
sidebar:
  order: 7.3
last_reviewed: "2026-12-31"
---

`emberdoor-tax` è **in incubazione** e spento di default. La sua prima parte fa una cosa sola: trasforma i tuoi
dubbi fiscali in un elenco a cui il consulente può rispondere.

Non dice mai che un'imposta è dovuta, che un costo si può dedurre, quanto pagare o che un'autorità accetterà
qualcosa. Non apre portali fiscali, non invia dichiarazioni e non fa pagamenti.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-tax@emberdoor
/plugin enable emberdoor-tax@emberdoor
```
<!-- gen:enable:end -->

Con `emberdoor-business` attivo, la skill di questo plugin parte solo su un lavoro che una persona ha accettato: `/emberdoor-business:open-engagement`
scrive chi lo ha chiesto, perché e fino a quando. Senza, prosegue, e dice in una riga che il lavoro non è legato a un incarico.

## Preparare le domande

```text title="Prompt di Claude Code"
/emberdoor-tax:prepare-tax-questions 2026
```

La skill chiede chi è il contribuente e in quali paesi vende, assume o tiene server. Poi tiene tre registri, l'ultimo solo
se i paesi sono più di uno:

| Registro | Che cosa contiene |
|---|---|
| `obligations` | le scadenze fiscali, sull'unico calendario del progetto, ognuna con la pagina dell'autorità e il giorno in cui è stata letta |
| `tax-positions` | ogni scelta che tocca le imposte: i fatti, il testo ufficiale, quanto è sicura una persona nominata, e la domanda per il consulente |
| `cross-border-facts` | che cosa hai in altri paesi: persone, server, merce, clienti, contratti. `crossborder-facts-check.mjs` elenca le domande ancora aperte e, con `--wave`, risponde **1** finché una segnalazione non ha informato `emberdoor-legal` di ogni paese nuovo. In un progetto che tiene questo registro, vale per le ondate di ogni piano |

```bash
emberdoor.mjs register check obligations
emberdoor.mjs register check tax-positions
```

Il risultato è **0** quando le righe rispettano ogni regola, **1** quando c'è qualcosa da guardare, **2** quando
non si è potuto misurare.

Il calendario `obligations` arriva con `emberdoor-core`, che l'installazione ha già portato con sé.

### Un paese senza pacchetto fiscale

`emberdoor-accounting` porta pacchetti fiscali per Italia, Unione europea, Regno Unito e Stati Uniti, che contano finché è attivo. Quando un registro nomina un altro paese, Emberdoor non può dire se
un'aliquota, una data o una frase come "lì non è dovuta nessuna imposta" sia giusta, e non ci prova. Un'ondata in cui un agente di questo plugin consegna un
documento si chiude solo quando ciascuno di quei documenti:

- ha una fonte, con indirizzo e giorno di lettura, accanto a ogni aliquota, importo e data che il controllo trova;
- dice di ogni fonte che nessun professionista l'ha letta;
- ha la tua risposta che un professionista lo leggerà, data con `emberdoor decide` in un tuo terminale. Un agente non può darla, e non vale più se il
  documento cambia.

```bash
node scripts/uncovered-papers-check.mjs --wave <ondata> --root /percorso/del/progetto
```

Risponde **1** finché manca qualcosa, e scrive che cosa. La regola vale per ogni documento dell'ondata, anche se parla di un altro paese.

Un'ondata resta ferma allo stesso modo per un paese che ha un pacchetto, come l'Italia, quando quel pacchetto non è in uso. La prima riga dice quale dei due casi è:

| Che cosa dice | Che cosa lo risolve |
|---|---|
| `emberdoor-accounting` ha il pacchetto e non è attivo | attiva `emberdoor-accounting`; oppure completa ogni documento come sopra, con il tuo sì dato con `emberdoor decide` |
| il pacchetto andava riletto entro un giorno già passato | completa ogni documento come sopra, con il tuo sì dato con `emberdoor decide`, finché una versione di `emberdoor-accounting` non porta il pacchetto riletto |

Due strade aggirano questo controllo, e il controllo non lo segnala. Non vede un documento che l'agente non elenca negli `artifacts` della consegna, né uno
scritto sotto `.emberdoor/blackboard/`. Non vede neppure il lavoro fatto fuori da un'ondata.

Se questo plugin è spento, nessuna ondata di un altro piano aspetta questi controlli. `playbook-gate.mjs` dice allora, una volta per piano, quali registri ci sono ancora e non sono stati controllati.

## Preparare le cifre e i documenti

`prepare-tax-workpapers` prende le cifre che il tuo consulente chiede dalla contabilità chiusa, o da un documento che indichi tu:

```bash
node scripts/tax-figures.mjs 2026 --workpaper --root /percorso/del/progetto
node scripts/tax-workpaper-check.mjs .emberdoor/workpapers/tax-figures-2026.json --root /percorso/del/progetto
```

Prima la contabilità va chiusa con [`emberdoor-accounting`](/it/plugins/accounting/): senza fascicolo di chiusura la risposta è 2.
Un'aliquota vuota non viene mai presa per zero. Se il bilancio di verifica cambia dopo la chiusura, i due script escono con 1. Il documento
chiede la revisione di un professionista e non calcola nessuna imposta.

Nessuna cifra viene scritta per supposizione. L'importo di un documento deve avere la sua valuta: se non è quella della contabilità la
risposta è 2, e non viene convertito nulla. Lo stesso vale per un conto azzerato dalle scritture di chiusura dell'anno, perché il suo
saldo non dice nulla dell'anno. Un conto nominato due volte nella stessa cifra dà 1.

`personal-tax-pack` è per chi ha un'attività in proprio. Elenca ogni file di un anno con la sua impronta e dice quale tipo di documento è
vuoto. Un mese mancante non lo può vedere.

```bash
node scripts/records-index.mjs 2026 --folder records --need income,expenses,bank --workpaper --root /percorso/del/progetto
```

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `tax-position-analyst` | `opus` | `high` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `tax-position-analyst` | Use when a choice touches tax and an adviser needs the facts, the official text read today and the question to answer. Do not use to give tax advice, fill or file a return, or assess code against a law (compliance-engine). | `handoff.v2` → `.emberdoor/blackboard/<wave>/tax-position-analyst.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `prepare-tax-questions` | `/emberdoor-tax:prepare-tax-questions [year or period]` | `/emberdoor-tax:prepare-tax-questions 2026` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `prepare-tax-questions` | Use when someone asks "what do I have to pay and when", "can I deduct this", "do I charge VAT to this customer", before a meeting with the accountant, or at the first sale, employee or server in a new country. | contracts + official pages -> tax-positions + obligations registers |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `prepare-tax-questions` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Limiti

- Un controllo pulito non dice che una posizione è giusta, né che un'autorità la accetterà.
- Questo plugin non contiene imposte, aliquote o scadenze di nessun paese. Gli elenchi per UE, Italia, Regno Unito e Stati Uniti sono
  in [`emberdoor-accounting`](/it/plugins/accounting/#limiti).
- Segnala ciò che è in ritardo, non ciò che è vicino: non c'è ancora una finestra di preavviso.
- Le persone nominate in questi registri sono reali. Tieni i file fuori da git, salvo tua decisione diversa.
