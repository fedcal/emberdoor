---
title: foundry-accounting
description: "Controlla la tua contabilità prima che la veda il commercialista: scritture in pareggio, periodi chiusi, conti che tornano. Non presenta nulla. In incubazione."
sidebar:
  order: 7.1
last_reviewed: "2026-12-24"
---

`foundry-accounting` è **in incubazione** e spento di default. Controlla un libro giornale in partita doppia come
comincerebbe un commercialista: ogni scrittura è in pareggio, c'è un documento dietro, ed è cambiato qualcosa dopo che
era definitiva?

È una preparazione, non la contabilità ufficiale. Non conosce le regole di nessun paese, non contiene aliquote, non
presenta nulla e non dice che una scrittura è giusta. Lo dice il tuo commercialista.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `foundry-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/foundry
/plugin install foundry-accounting@foundry
/plugin enable foundry-accounting@foundry
```
<!-- gen:enable:end -->

## Tenere il giornale

```text title="Prompt di Claude Code"
/foundry-accounting:keep-journal invoices/2026-01
```

La skill copia i fatti dai tuoi documenti nei registri, in JSON o in un foglio di calcolo salvato come CSV:

| Registro | Che cosa contiene |
|---|---|
| `chart-of-accounts` | il piano dei conti: ogni conto è un'attività, una passività, patrimonio netto, un ricavo o un costo |
| `accounting-periods` | il primo e l'ultimo giorno di ogni periodo |
| `journal` | una riga per ogni riga di scrittura: giorno, conto, dare o avere, documento, persone |
| `journal-seals` | quali scritture e quali periodi sono definitivi. Lo scrive lo script, non tu |

Scegli la valuta una volta sola, in `.foundry/config.json`:

```json title=".foundry/config.json"
{ "accounting": { "currency": "EUR", "decimals": 2, "tolerances": { "reconciliation": "0" } } }
```

Poi il controllo fa le somme:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-journal.mjs"
```

Gli importi si scrivono come testo, `1234.50`, e si sommano in centesimi interi: niente viene arrotondato e nessuna
somma è fatta dal modello. Una scrittura che non torna per un centesimo viene nominata con la sua differenza.

Una scrittura che non segue un documento esterno (tipo `manual`, `correction`, `opening` o `closing`) richiede una
seconda persona.

## Le correzioni sono scritture nuove

Quando hai letto le scritture, sigillale:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/seal-journal.mjs" entries --by "Ada Example"
```

Da quel momento il controllo nomina ogni scrittura sigillata che è stata modificata o cancellata. Un errore si corregge
con una scrittura nuova di tipo `correction`, che nomina quella sbagliata e ha la data in un periodo aperto.

Ogni sigillo contiene il precedente. Manda l'ultimo al tuo commercialista: con `--kept-seal` il controllo mostra se
qualcuno ha tolto o riscritto dei sigilli dopo quel giorno. Senza una copia tenuta altrove niente lo mostra: se togli
l'ultimo sigillo di un periodo chiuso, il periodo sembra di nuovo aperto. Il nome su un sigillo è quello scritto con il
comando. Non è una firma.

## Chiudere un periodo

```text title="Prompt di Claude Code"
/foundry-accounting:close-period 2026-01
```

L'ordine è fisso e si ferma al primo passo che non regge:

1. il controllo del giornale risponde 0 e ogni scrittura fino all'ultimo giorno è sigillata;
2. i periodi precedenti sono chiusi e questo è finito;
3. il bilancio di verifica (`trial-balance`) copiato dal programma di contabilità concorda con il giornale, conto per conto;
4. ogni conto di attività, passività e patrimonio netto con scritture ha una riga in `account-reconciliations`: un estratto
   che viene da fuori, il saldo dell'ultimo giorno e una differenza non più grande di quella che accetti **tu**;
5. una persona, con il suo nome, chiude il periodo.

Nessun comando lo riapre. Una scrittura aggiunta dopo, con un giorno al suo interno, viene segnalata.

## Fatture da emettere

Il registro `invoice-intents` contiene le fatture che intendi inviare, con le colonne che nessun paese deve definire.
Un'aliquota è accettata solo con la tabella ufficiale o la lettera da cui è copiata. `check-invoice-intents.mjs` somma
imponibile e imposta. Un'intenzione non è una fattura: non viene emesso nulla.

## I tre risultati

| Codice | Significato |
|---|---|
| `0` | ogni regola è rispettata; leggi la frase finale, che dice che cosa questo non dimostra |
| `1` | segnalazioni, ciascuna con la sua scrittura o il suo conto |
| `2` | non misurabile: manca un registro, oppure nessuno ha scelto la valuta o la differenza accettata |

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|

| Agente | Quando usarlo | Scrive |
|---|---|---|
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `close-period` | `/foundry-accounting:close-period <period, for example 2026-01>` | `/foundry-accounting:close-period 2026-01` |
| `keep-journal` | `/foundry-accounting:keep-journal [folder of documents, or an export]` | `/foundry-accounting:keep-journal invoices/2026-01` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `close-period` | Use when someone asks "close January", "is the month ready for the accountant", "reconcile the bank", or "why does the trial balance differ". Every sum is made by a tested script, never by the model. | journal + trial-balance + account-reconciliations registers -> a closed period in journal-seals |
| `keep-journal` | Use when someone asks "record these invoices", "check my bookkeeping before I send it to the accountant", "why does this not balance", "correct this entry", or hands over a pile of receipts. Every sum is made by a tested script, never by the model. | documents or an export -> journal + chart-of-accounts + accounting-periods registers |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `close-period` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)`; Strumenti vietati: `mcp__*` |  | no |
| `keep-journal` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Limiti

- Un controllo pulito dice che le cifre concordano tra loro. Non dice che una scrittura è giusta, completa o permessa.
- Il plugin non contiene regole di fatturazione, aliquote o scadenze di nessun paese: non esiste ancora un pacchetto
  fiscale per UE, Italia, Regno Unito o Stati Uniti.
- Un giornale, una valuta. Gli importi si leggono come `1234.50`; un'esportazione che scrive `1.234,50` va preparata prima.
- Il saldo di un conto è la somma di tutte le sue righe, quindi il giornale deve partire da una scrittura di apertura.
- Le righe di un estratto bancario non vengono ancora abbinate alle scritture: le partite aperte le scrivi tu.
- Un'attività di una persona sola ha bisogno di qualcun altro, per esempio il commercialista, per le scritture che non
  seguono un documento.
- I file nominano persone e contengono importi. Tienili fuori da git, salvo tua decisione diversa: vedi
  [File che nominano persone](/foundry/it/reference/registers/#file-che-nominano-persone).
