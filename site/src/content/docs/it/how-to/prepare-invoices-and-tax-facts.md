---
title: Preparare fatture e dati fiscali
description: Confronta le fatture da emettere con l'elenco europeo o italiano, trova i passaggi a mano prima di una dichiarazione IVA britannica e raccogli i dati sulla sales tax.
sidebar:
  order: 20
last_reviewed: "2026-12-31"
---

Usa questa pagina per preparare il lavoro del tuo commercialista. I controlli trovano ciò che manca nei tuoi registri. Non
emettono fatture, non inviano dichiarazioni e non danno consulenza fiscale; un risultato pulito non dice che qualcosa è giusto.

Ti servono un progetto con `.emberdoor/` e il plugin [`emberdoor-accounting`](/it/plugins/accounting/). Indica quali regole usare
in `.emberdoor/config.json`:

```json title=".emberdoor/config.json"
{ "accounting": { "jurisdiction": "it" } }
```

## Che cosa c'è per ogni paese

| Valore | Che cosa viene confrontato | Comando |
|---|---|---|
| `eu` | i dati e le diciture che la direttiva IVA richiede in una fattura | `check-invoice-rules.mjs` |
| `it` | lo stesso, la versione FatturaPA valida quel giorno e quando una fattura si considera emessa | `check-invoice-rules.mjs`, `check-invoice-statuses.mjs` |
| `uk` | il percorso di una cifra dai registri alla dichiarazione IVA | `check-records-chain.mjs` |
| `us` | se ci sono i dati su ogni stato | `check-nexus-facts.mjs` |

Ogni altro valore risponde `not covered` ed esce con 2. Un paese dell'UE senza un elenco proprio può avere più regole della
direttiva: con `eu` non vengono controllate.

Un agente software ha confrontato ogni elenco con la pagina ufficiale. Ogni elenco porta il giorno entro cui qualcuno deve rileggerlo. Dopo quel giorno il
controllo esce con 2, invece di usare un elenco vecchio.

Il maintainer riferisce che un dottore commercialista italiano ha letto i quattro elenchi il 31 dicembre 2026. Le correzioni fatte
dopo quella lettura non sono state rilette. La lettura non è un parere legale o fiscale e non riguarda il tuo caso. Per il Regno Unito
e gli Stati Uniti, tieni conto che chi li ha letti è abilitato in Italia.

## Fatture da emettere, nell'UE e in Italia

1. Compila il registro `invoice-intents`. In `circumstances` indica che cosa ha di particolare la vendita, con una di queste parole: `none`,
   `customer-owes-tax`, `customer-issues-invoice`, `tax-due-on-payment`, `exempt`, `goods-to-another-member-state`,
   `new-means-of-transport`, `margin-travel-agent`, `margin-second-hand-goods`, `margin-works-of-art`,
   `margin-collectors-items`, `tax-representative`. Per una vendita in
   inversione contabile scrivi `customer-owes-tax`. L'Italia ne ha altre due: `customer-must-issue-invoice`, quando il cliente emette
   la fattura per un obbligo proprio, e `customer-without-number`, quando la legge non indica un numero per quel cliente.
   La seconda non può stare accanto a `customer-owes-tax` o `goods-to-another-member-state`, che richiedono il numero.
   In Italia ogni altra riga richiede `customerTaxId`: la partita IVA, oppure il codice fiscale di un cliente privato.
2. Copia ogni aliquota che usi nel registro `tax-rates`, con la pagina che hai letto. Il plugin non contiene aliquote.
3. Esegui il controllo dalla cartella del plugin:

```bash
node scripts/check-invoice-rules.mjs --root /percorso/del/progetto --jurisdiction it
```

Il comando elenca ogni dato che manca, ogni dicitura che manca e ogni salto nella numerazione. Trova anche l'imposta su una vendita
che hai indicato come esente o con imposta a carico del cliente, e l'imposta che non corrisponde a imponibile e aliquota. In Italia
segnala con una nota una fattura prevista più di dodici giorni dopo l'operazione.

In Italia una fattura si considera emessa attraverso il SdI, non quando un programma la genera. Descrivi gli stati del tuo
programma in `invoice-statuses`: `check-invoice-statuses.mjs` trova uno stato che la considera emessa prima della ricevuta. Il file
XML non viene confrontato con il suo schema.

## Il percorso verso la dichiarazione IVA, nel Regno Unito

Descrivi ogni passaggio nel registro `records-chain`: da dove, verso dove e come. Un totale che qualcuno digita o incolla da un
foglio di calcolo nel programma di invio è una segnalazione. Digitare un dato la prima volta non lo è, e non lo è
nemmeno una rettifica calcolata fuori dal programma: la risposta nomina questi passaggi, così puoi guardarli uno per uno.

Il controllo stampa anche ciò che è annunciato e non è ancora legge: fatture IVA elettroniche dal 1° aprile 2029.

## La sales tax negli Stati Uniti

**Nessuno stato degli Stati Uniti è coperto.** Il plugin non contiene soglie, aliquote o moduli di nessuno stato. Ti dà un posto per i
dati: per ogni stato, la legge che qualcuno ha letto e in che giorno, quanto hai venduto lì e chi ha deciso che cosa significa.

Uno stato senza fonte, o con una fonte senza data, è una segnalazione. Non copiare mai una soglia da una sentenza o da una
tabella: la legge del South Dakota è cambiata dopo la causa che l'ha resa nota.

## Risultati

| Codice | Significato |
|---|---|
| `0` | in ciò che è stato confrontato non c'è nulla da correggere |
| `1` | segnalazioni, ciascuna con la sua riga |
| `2` | non misurabile: manca un registro o un paese, oppure un elenco va riletto. Non è un esito positivo |

## Che cosa non è coperto

- Aliquote, dichiarazioni e scadenze, per qualsiasi paese.
- Fatture semplificate, e le regole nazionali dei paesi UE diversi dall'Italia.
- Principi contabili come ASC 606, che non è stato studiato.
