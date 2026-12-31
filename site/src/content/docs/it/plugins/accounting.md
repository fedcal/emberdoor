---
title: emberdoor-accounting
description: "Controlla la tua contabilità prima che la veda il commercialista: scritture in pareggio, periodi chiusi, conti che tornano. Non presenta nulla. In incubazione."
sidebar:
  order: 7.1
last_reviewed: "2026-12-31"
---

`emberdoor-accounting` è **in incubazione** e spento di default. Controlla un libro giornale in partita doppia come
comincerebbe un commercialista: ogni scrittura è in pareggio, c'è un documento dietro, ed è cambiato qualcosa dopo che
era definitiva?

È una preparazione, non la contabilità ufficiale. I controlli sul libro giornale non conoscono le regole di nessun
paese; per alcune giurisdizioni c'è un breve elenco di regole su fatture e registri, [descritto più sotto](#fatture-da-emettere).
Non contiene aliquote, non presenta nulla e non dice che una scrittura è giusta. Lo dice il tuo commercialista.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-accounting@emberdoor
/plugin enable emberdoor-accounting@emberdoor
```
<!-- gen:enable:end -->

Con `emberdoor-business` attivo, le skill di questo plugin partono solo su un lavoro che una persona ha accettato: `/emberdoor-business:open-engagement`
scrive chi lo ha chiesto, perché e fino a quando. Senza, proseguono, e dicono in una riga che il lavoro non è legato a un incarico.

## Tenere il giornale

```text title="Prompt di Claude Code"
/emberdoor-accounting:keep-journal invoices/2026-01
```

La skill copia i fatti dai tuoi documenti nei registri, in JSON o in un foglio di calcolo salvato come CSV:

| Registro | Che cosa contiene |
|---|---|
| `chart-of-accounts` | il piano dei conti: ogni conto è un'attività, una passività, patrimonio netto, un ricavo o un costo |
| `accounting-periods` | il primo e l'ultimo giorno di ogni periodo |
| `journal` | una riga per ogni riga di scrittura: giorno, conto, dare o avere, documento, persone |
| `journal-seals` | quali scritture e quali periodi sono definitivi. Lo scrive lo script, non tu; nessun controllo impedisce una modifica |

Scegli la valuta una volta sola, in `.emberdoor/config.json`:

```json title=".emberdoor/config.json"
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

Il nome deve essere quello di una persona: il nome di un agente viene rifiutato. Da quel momento il controllo nomina ogni
scrittura sigillata che è stata modificata o cancellata, finché il suo sigillo è al suo posto. Un errore si corregge
con una scrittura nuova di tipo `correction`, che nomina quella sbagliata e ha la data in un periodo aperto.

Ogni sigillo contiene il precedente. Manda l'ultimo al tuo commercialista: con `--kept-seal` il controllo mostra se
qualcuno ha tolto o riscritto dei sigilli dopo quel giorno. Senza una copia tenuta altrove niente lo mostra: se togli
l'ultimo sigillo di un periodo chiuso, il periodo sembra di nuovo aperto. Il nome su un sigillo è quello scritto con il
comando. Non è una firma.

## Chiudere un periodo

```text title="Prompt di Claude Code"
/emberdoor-accounting:close-period 2026-01
```

L'ordine è fisso. Il controllo si ferma dopo il giornale se quello non regge, poi segnala tutto il resto insieme:

1. il controllo del giornale risponde 0 e ogni scrittura fino all'ultimo giorno è sigillata;
2. i periodi precedenti sono chiusi e questo è finito;
3. il bilancio di verifica (`trial-balance`) copiato dal programma di contabilità concorda con il giornale, conto per conto;
4. ogni conto di attività, passività e patrimonio netto con scritture ha una riga in `account-reconciliations`: un estratto
   che viene da fuori, il saldo dell'ultimo giorno e una differenza non più grande di quella che accetti **tu**;
5. una persona, con il suo nome, chiude il periodo.

Nessun comando lo riapre. Una scrittura aggiunta dopo, con un giorno al suo interno, viene trovata finché l'ultimo sigillo è
al suo posto, oppure se ne hai tenuto una copia altrove e la passi con `--kept-seal`. Una chiusura pulita stampa anche il
giorno usato e ogni differenza che hai accettato.

Per un conto bancario, `reconcile-account` confronta l'estratto con il giornale riga per riga:

```bash
node scripts/match-statement.mjs 2026-01 --account 1000 --file bank/january.csv --root /percorso/del/progetto
```

Elenca ciò che è solo sull'estratto e ciò che è solo nel giornale. Due pagamenti che potrebbero essere l'uno o l'altro vengono mostrati,
non scelti. Come la tua banca scrive giorni e importi, la valuta del conto, e quanti giorni possono passare tra i due, lo dici tu in
`accounting.statements`. Un estratto che nomina una valuta diversa da quella della contabilità dà 2: non viene convertito né abbinato nulla. Il
messaggio dice dove si trova quella valuta e quale impostazione aggiungere quando riguarda altro, come la valuta originale di un
pagamento con carta: `currencyColumn`, `ignoreColumns` o `ignoreOutsideTable`.
Quando l'estratto non mostra la sua valuta sugli importi o in una colonna che ne parla, ogni esecuzione stampa una nota: gli
importi sono considerati nella valuta che hai dichiarato. Un segno di un'altra valuta escluso da un'impostazione è nominato a
ogni esecuzione, con il punto in cui si trova.

`check-close.mjs 2026-01 --workpaper` conserva il fascicolo di chiusura: le cifre e l'impronta di ogni file da cui vengono. Se uno di essi
cambia, `close-file-check.mjs 2026-01` esce con 1, e così il controllo di tutto ciò che ne è stato ricavato.

## Fatture da emettere

Il registro `invoice-intents` contiene le fatture che intendi inviare, con le colonne che nessun paese deve definire.
Un'aliquota è accettata solo con la tabella ufficiale o la lettera da cui è copiata. `check-invoice-intents.mjs` somma
imponibile e imposta, e trova due righe con lo stesso emittente, serie, numero e aliquota, anche quando la serie o
l'aliquota non è stata scritta. Un'intenzione non è una fattura: non viene emesso nulla.

Per ciò che aggiungono l'UE, l'Italia, il Regno Unito e gli Stati Uniti, vedi [Preparare fatture e dati fiscali](/it/how-to/prepare-invoices-and-tax-facts/).
Per ogni altro paese la risposta è «non coperto», con uscita 2 e le domande per un consulente di quel paese. Le regole di un paese vicino
non vengono mai usate al loro posto.

## Una bozza per il commercialista

Tre controlli facoltativi, ciascuno con il suo registro:

| Script | Registro | Che cosa segnala |
|---|---|---|
| `close-checklist-check.mjs <periodo>` | `close-checklist` | un passo ancora aperto prima di uno già fatto |
| `statements-tie-check.mjs <periodo>` | `statement-lines` | un conto che non è in nessuna riga della bozza, o una riga che non è la somma dei suoi conti |
| `policy-pointer-check.mjs` | `accounting-policies` | una scelta contabile senza paragrafo o fonte, o più di 25 parole citate da un principio |

`draft-statements` unisce il secondo al fascicolo di chiusura e conserva la bozza, con l'avviso che non è una revisione né una relazione di
compilazione. Senza fascicolo di chiusura si ferma. `record-accounting-policy` scrive una scelta nel registro e come decisione motivata.

Scegli la differenza accettata in `accounting.tolerances.statements`; senza, la bozza non è misurabile. Lo schema lo scegliete tu o
il tuo commercialista.

## Mai

Non emette mai un bilancio, una relazione professionale o una fattura. Non dice mai che i conti sono corretti o revisionati, e non
chiude mai un periodo se una persona non lo ha chiesto.

## I tre risultati

| Codice | Significato |
|---|---|
| `0` | ogni regola è rispettata; leggi le frasi finali, che dicono che cosa è stato confrontato e che cosa questo non dimostra |
| `1` | segnalazioni, ciascuna con la sua scrittura o il suo conto |
| `2` | non misurabile: un registro manca, ha un nome strano o [supera un limite](#limiti), oppure nessuno ha scelto la valuta o la differenza accettata |

Quando una esecuzione ha sia segnalazioni sia qualcosa che non ha potuto misurare, esce con 2 e le segnalazioni vengono comunque stampate.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `close-controller` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `ledger-preparer` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `close-controller` | Use to close a month, quarter or year in order: journal, trial balance, then each account against its statement, stopping at the first failed check. Do not use to record entries (ledger-preparer) or to produce financial statements. | `handoff.v2` → `.emberdoor/blackboard/<wave>/close-controller.json` |
| `ledger-preparer` | Use when invoices, receipts, bank lines or an accounting export must become journal entries that balance and point to their document. Do not use to close a period (close-controller), for tax questions (tax-position-analyst), or to plan cash (treasury-analyst). | `handoff.v2` → `.emberdoor/blackboard/<wave>/ledger-preparer.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `close-period` | `/emberdoor-accounting:close-period <period, for example 2026-01>` | `/emberdoor-accounting:close-period 2026-01` |
| `keep-journal` | `/emberdoor-accounting:keep-journal [folder of documents, or an export]` | `/emberdoor-accounting:keep-journal invoices/2026-01` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `close-period` | Use when someone asks "close January", "is the month ready for the accountant", "reconcile the bank", or "why does the trial balance differ". Every sum is made by a tested script, never by the model. | journal + trial-balance + account-reconciliations registers -> a closed period in journal-seals |
| `keep-journal` | Use when someone asks "record these invoices", "check my bookkeeping before I send it to the accountant", "why does this not balance", "correct this entry", or hands over a pile of receipts. Every sum is made by a tested script, never by the model. | documents or an export -> journal + chart-of-accounts + accounting-periods registers |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `close-period` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `keep-journal` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Limiti

- Un controllo pulito dice che le cifre concordano tra loro. Non dice che una scrittura è giusta, completa o permessa.
- Il plugin contiene quattro elenchi fiscali: UE, Italia, Regno Unito e Stati Uniti. Non contiene aliquote, e nessuno stato degli
  Stati Uniti è coperto.
- Ogni elenco porta il giorno entro cui qualcuno deve rileggerlo. Dopo quel giorno non viene usato: ogni controllo che ne ha bisogno,
  compresi quelli sulle fatture, esce con `2` e nomina l'elenco e il giorno. Sulle tue fatture non viene detto nulla finché l'elenco
  non è stato confrontato di nuovo con le sue fonti, o finché una versione più recente del plugin non ne porta uno.
- Il maintainer riferisce che un commercialista italiano ha letto i quattro elenchi il 31 dicembre 2026. Le correzioni fatte
  dopo quella lettura non sono state rilette. La lettura non è un parere legale o fiscale e non riguarda il tuo caso. Per il Regno Unito
  e gli Stati Uniti, tieni conto che chi li ha letti è abilitato in Italia.
- Un giornale, una valuta. Gli importi si leggono come `1234.50`; un'esportazione che scrive `1.234,50` va preparata prima.
- Il saldo di un conto è la somma di tutte le sue righe, quindi il giornale deve partire da una scrittura di apertura.
- `match-statement.mjs` abbina le righe di un estratto bancario alle scritture ed elenca quelle che non riesce ad abbinare. Le partite
  aperte le scrivi tu.
- Un'attività di una persona sola ha bisogno di qualcun altro, per esempio il commercialista, per le scritture che non
  seguono un documento.
- Un registro che supera uno di questi limiti non viene giudicato e la risposta è `2`: 16 MiB per il CSV e 64 MiB per il
  JSON; 10.000 caratteri in un valore; 100 colonne in una riga o campi in un oggetto; 200.000 righe; 2.500.000 celle; 12 punti nei
  nomi delle colonne di un CSV, come in `document.path`; 20 livelli nel JSON. Di molte segnalazioni sono elencate le prime
  1.000, e le altre sono contate.
- Un documento con `sha256` viene riletto per ogni riga che lo nomina: molte righe su un solo file grande richiedono più tempo.
- Un registro che è un link viene letto dove porta il link, anche fuori dal progetto.
- I file nominano persone e contengono importi e saldi bancari. Tienili fuori da git, salvo tua decisione diversa.
  `scripts/ignore-lines.mjs` stampa le righe, che coprono ogni registro; i documenti, le esportazioni e la pagina per il
  commercialista non sono coperti, perché solo tu sai dove stanno. Vedi
  [File che nominano persone](/it/reference/registers/#file-che-nominano-persone).
