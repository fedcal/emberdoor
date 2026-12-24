---
title: foundry-industry
description: "Pacchetti di settore: le domande che un settore pone e i documenti che si aspetta. Un solo pacchetto, commercio al dettaglio e beni di consumo. In incubazione."
sidebar:
  order: 7.9
last_reviewed: "2026-12-24"
---

`foundry-industry` è **in incubazione** e disattivato per impostazione predefinita. Un pacchetto di
settore dice quali domande vengono poste a un progetto di quel settore e quali documenti ci si
aspetta che tenga. Non contiene testo di leggi o standard: rimanda ai controlli dei pacchetti
normativi e a standard con data di lettura.

Non classifica mai un prodotto e non dice mai che un progetto rispetta una legge o uno standard.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `foundry-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/foundry
/plugin install foundry-industry@foundry
/plugin enable foundry-industry@foundry
```
<!-- gen:enable:end -->

## Consultare un pacchetto

```bash
node plugins/foundry-core/bin/foundry.mjs packs show industry/retail --profile .foundry/compliance/profile.json
```

L'output dice se il pacchetto si applica e quale fatto l'ha deciso; la domanda dietro ogni fatto
ancora sconosciuto; ogni documento atteso con il ruolo responsabile e dove cercarlo; quanti
documenti ha nascosto la scala (senza impostazione vale `solo`); ogni riferimento; e i limiti del
pacchetto. Ciò che è sconosciuto non viene mai letto come un no.

## Il pacchetto distribuito: commercio al dettaglio e beni di consumo

Si carica con `sector.retail` o `sector.consumer-goods`. L'elenco dei documenti è una proposta di
partenza di Foundry: non è tratto da una legge o da uno standard e nessun professionista del
settore l'ha rivisto. Rimanda a tre controlli UE (accessibilità, base giuridica, memorizzazione sul
dispositivo) e a PCI DSS 4.0.1 come annunciato sul
[blog di PCI SSC](https://blog.pcisecuritystandards.org/just-published-pci-dss-v4-0-1), letto il
24 dicembre 2026.

Non coperti: le regole sugli annunci di riduzione del prezzo, le norme sui contratti con i
consumatori, sicurezza ed etichettatura dei prodotti, imposte e fatturazione.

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
| `show-industry` | `/foundry-industry:show-industry [industry id]` | `/foundry-industry:show-industry retail` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `show-industry` | Use when a project sells to consumers or belongs to a named industry, or when asking what records a shop should have. It looks for no record, classifies no product and never says a project meets anything. Retail and consumer is the one pack shipped. Not for assessing a law control (foundry-legal). | project facts -> questions and expected records |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `show-industry` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Limiti

- Nessuno cerca ancora i documenti: non esiste un indice che dica quali ci sono.
- Non realizzati: le note di ruolo, le proposte di glossario, la skill e il comando di controllo per
  scrivere pacchetti, le proposte di `foundry init`, le due regole del kernel sui percorsi con dati
  sanitari e sull'azionamento fisico, la skill di profilazione del settore con la registrazione di
  chi ha risposto, e gli altri pacchetti.
- `pack.v3` prevede i campi per queste parti; un pacchetto che ne usa uno viene rifiutato finché
  qualcosa non li legge.
