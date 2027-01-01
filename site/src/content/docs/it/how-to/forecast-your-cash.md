---
title: Prevedere la cassa
description: "Settimana per settimana: quanto durano i soldi in banca e quanti incassi possono mancare, da un estratto conto e dai pagamenti che ti aspetti."
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Usa questa pagina quando devi sapere quanto durano i soldi, o se a marzo puoi permetterti una spesa. Ti
servono il plugin `emberdoor-economics`, Node.js 22 o successivo e un'esportazione CSV della tua banca con
una colonna per la data e una per il saldo. Nulla viene inviato in rete.

Non è una consulenza finanziaria, e non dice mai che qualcuno è solvibile.

## Chiedila

```text title="Prompt di Claude Code"
/emberdoor-economics:cash-forecast --weeks 13
```

La skill chiede l'estratto conto, che cosa entrerà e che cosa uscirà, e lo scrive in
`.emberdoor/economics/cash-plan.json`. Ogni riga ha bisogno di un **motivo** (`driver`): perché quei soldi si
muovono, e dove è scritto. I conti li fa uno script, non il modello.

Estratti conto e piani contengono nomi e importi. La skill controlla se git li ignora e ti avvisa se
non è così.

## Leggi la risposta

Questo è l'inizio dell'output reale per l'esempio che accompagna i test (gli output sono in inglese):

```text
Opening balance: 6187.50 EUR, the last balance of the bank export (2026-12-31).

Lowest week: week 13, ending 2027-04-04, closes at 2677.73 EUR.

If all receipts came in 42.1% lower, cash would be used up in week 13.
```

1. **La settimana più bassa** (`Lowest week`) è quella da guardare, non l'ultima.
2. **La percentuale** dice di quanto puoi sbagliarti sui clienti: qui la cassa finirebbe se entrasse il
   42,1% in meno. Quando è piccola, metti al sicuro l'incasso più grande prima di quella settimana: una
   telefonata, un acconto, un ordine firmato.
3. Sotto trovi la tabella per settimana, poi ogni riga con il suo giorno e il suo motivo.

## Ricontrollala

```bash
node <plugin>/scripts/cash-forecast-check.mjs
```

| Risultato | Significato |
|---|---|
| 0 | ogni settimana apre dove la precedente ha chiuso, ogni totale è la somma delle sue righe, e la settimana 1 apre al saldo della banca |
| 1 | qualcosa non torna, una riga non ha un motivo, oppure il piano o l'estratto conto sono cambiati |
| 2 | non misurabile: manca un file, oppure l'apertura è diversa dalla banca e non hai scelto un limite |

Una settimana che chiude sotto zero non fa fallire il controllo. È un fatto, e l'ultima riga la nomina. Qui lo
stesso esempio con uno stipendio di 4000 invece di 2400:

```text
signal negative-week: week 13, ending 2027-04-04, closes at -2122.27
```

## Impostazioni

Stanno in `.emberdoor/config.json` e nessuna delle due ha un valore predefinito.

| Chiave | Che cos'è |
|---|---|
| `finance.treasury.horizonWeeks` | quante settimane guardare avanti; `--weeks` fa lo stesso per una volta |
| `finance.tolerances.bankBalance` | la differenza massima che accetti tra il saldo di apertura e la banca |

## A chi devi quanto

Il registro `creditors` ha una riga per ogni debito: importo, scadenza, documento.

```bash
emberdoor register example creditors
emberdoor register check creditors
```

Non mette nessuno in ordine di precedenza. Una classe di priorità è accettata solo con la pagina o la
lettera che la stabilisce.

## Che cosa non fa

Calcola quello che dice il piano. Non conosce una tassa o un rinnovo che hai dimenticato, non converte le
valute e non sposta da solo i clienti in ritardo: scrivi il giorno in cui ti aspetti davvero i soldi.

Quando l'estratto della banca nomina una valuta diversa da quella del piano, la risposta è `2`, non viene scritto nulla e il
messaggio dice dove si trova e quale chiave di `bank`, nel piano, risolve il dubbio:

| Chiave | Che cosa dici con essa |
|---|---|
| `currencyColumn` | questa colonna contiene la valuta di ogni riga; si guardano solo lei e il saldo |
| `ignoreColumns` | queste colonne non dicono nulla sul saldo: la valuta originale di un pagamento con carta, una causale |
| `ignoreOutsideTable` | le righe sopra e sotto la tabella parlano d'altro |
| `currency` | l'estratto è in questa valuta; deve essere quella del piano |

La valuta del piano vale come dimostrata solo sul saldo stesso, in una colonna sulla valuta o in `currencyColumn`: una riga come
"Spese: 2,00 EUR" non dimostra nulla. Senza questa prova l'estratto è considerato nella valuta del piano, e ogni esecuzione stampa
una nota che lo dice, finché non scrivi `currency`. Quando un'impostazione esclude un segno di un'altra valuta, ogni esecuzione lo
nomina e dice dove si trova.
