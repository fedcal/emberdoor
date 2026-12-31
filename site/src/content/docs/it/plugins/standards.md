---
title: emberdoor-standards
description: "Trova i file che citano ancora un'edizione ritirata di una norma, con un elenco di norme e atti UE che dice quando ogni voce è stata letta."
sidebar:
  order: 16
last_reviewed: "2026-12-25"
---

`emberdoor-standards` è **in incubazione** e spento in partenza. Risponde a due domande: quali tuoi file citano
ancora un'edizione che l'editore ha ritirato, e quali voci dell'elenco vanno rilette.

I due controlli finiscono allo stesso modo: **0** niente da segnalare, **1** c'è qualcosa da guardare, **2** non
si è potuto misurare. Un 2 non vale mai come esito positivo.

## Trovare le vecchie edizioni nei tuoi file

Skill `/emberdoor-standards:check-editions`, oppure solo lo script, dalla radice del progetto:

```bash
node <cartella del plugin>/scripts/find-old-editions.mjs --root . docs
```

Stampa il file, la riga e l'edizione più recente. Una cartella che indichi viene letta tutta. Senza cartella legge
i file del progetto che git conosce; l'ultima riga nomina quelli che git ignora, che restano fuori dalla ricerca.

Legge solo testo semplice, in UTF-8 o UTF-16. Ogni altro file viene nominato e la risposta è 2: file Word, PDF e
immagini, file oltre 16 MB, un repository dentro il progetto, un collegamento che porta fuori, un file che non c'è più.

Aggiungi `--allow images` quando hai guardato le immagini, o sai che non citano nulla. La risposta può allora essere 0,
e l'ultima riga dice comunque quante non sono state lette. Un'immagine si riconosce da tutto il contenuto, non dal
nome: un file tagliato, o con altro dopo la fine, non lo è. I TIFF restano un 2.

Ogni citazione di un'edizione ritirata è una segnalazione, anche quando la riga dice che è stata ritirata o
sostituita: quelle parole possono riguardare altro, per esempio un certificato. Queste righe sono stampate in un
secondo gruppo, da leggere.

Un gruppo viene stampato e non è una segnalazione:

- **Esiste un'edizione più recente.** L'editore non ha ritirato la precedente, e una legge o un contratto può
  nominarla. Un esempio è EN 301 549 V3.2.1: la V4.1.1 è pubblicata, e il 24 dicembre 2026 la Gazzetta ufficiale
  nominava la V3.2.1 per la direttiva sull'accessibilità dei siti web.

Aggiungi `--all` per vedere chi cita ogni voce dell'elenco, comprese le edizioni attuali.

Un'edizione nuova è un altro documento. I numeri dei punti cambiano, quindi correggere solo l'anno può rendere
sbagliato un testo.

### Tenere una citazione di proposito

Scrivi a mano un'eccezione in `.emberdoor/overrides.json`, dove stanno gli override dei gate:

```json
{"overrides":[{"gate":"old-edition:iso-27001-2013","reason":"la nomina il contratto del 2016","expires":"2027-06-30"}]}
```

Dopo `old-edition:` c'è l'`id` della voce nell'elenco. L'eccezione vale per ogni citazione di quell'edizione nel
progetto, fino al suo ultimo giorno. Senza un motivo o senza un ultimo giorno non scusa nulla. Quello che scusa viene
comunque stampato, e l'ultima riga lo conta: `excused by hand: 1`.

Se è finita si giudica sul giorno reale. `--on` sceglie solo il giorno su cui giudicare le edizioni, e quando non è
oggi l'ultima riga lo dice.

Quando una esecuzione ha sia segnalazioni sia qualcosa che non ha potuto misurare, esce con 2 e le segnalazioni vengono comunque stampate.

## L'elenco

L'elenco è `data/standards.json` nel plugin. Ogni voce ha il numero, l'edizione, il titolo, l'editore, lo
stato, l'indirizzo dell'editore, il giorno in cui è stata letta e il giorno entro cui va riletta. `withdrawn`
(ritirata) si scrive solo quando lo dice l'editore.

```bash
emberdoor.mjs register check standards --file <cartella del plugin>/data/standards.json
```

Segnala una voce senza fonte, una voce oltre il suo giorno, due edizioni attuali della stessa norma e una
legge che non rimanda a nessun controllo. Una legge sta in un pacchetto di giurisdizione di
[emberdoor-legal](/it/plugins/legal/); l'elenco vi rimanda e basta.

Per tenere un tuo elenco, copia il file in `.emberdoor/registers/standards.json`, modificalo e passalo alla
ricerca con `--catalogue`.

| Che cosa si legge | Dove |
|---|---|
| Edizioni e stato delle norme ISO | ISO Open Data, metadati dei documenti, con licenza [ODC Attribution License](https://opendatacommons.org/licenses/by/1-0/) |
| Titoli e date degli atti UE | l'Ufficio delle pubblicazioni dell'Unione europea |
| Tutto il resto | la pagina dell'editore, collegata in ogni voce |

Contiene informazioni di ISO Open Data, disponibili con la
[ODC Attribution License](https://opendatacommons.org/licenses/by/1-0/). Le righe ISO restano sotto quella licenza e non sono
coperte dalla Apache License 2.0.

Le norme sono opere protette. L'elenco contiene numeri, titoli e brevi parole nostre, mai il testo di un punto
né una tabella di controlli.

## Pacchetti di norme

Il plugin porta anche 25 pacchetti, uno per norma o famiglia: sicurezza delle informazioni (ISO/IEC 27001, 27002,
27005, 27017, 27018, 27035, 27701), garanzia verso terzi (SOC 2, PCI DSS, NIST CSF), qualità e ingegneria (ISO 9001,
ISO/IEC 25010, 25012, 29119, 12207, 15288, 20000-1), continuità e rischio (ISO 22301, 31000), intelligenza artificiale
(`std-ai`), ambiente, sicurezza sul lavoro, energia e integrità (ISO 14001, 45001, 50001, 37001, 37301).

Un pacchetto vale solo quando dici che la norma è adottata, con un fatto come `adopts.iso27001` nel profilo di
[emberdoor-legal](/it/plugins/legal/), il cui motore legge i pacchetti. L'elenco di ciò che è caricato:

```bash
emberdoor.mjs packs list
```

Due pacchetti hanno un controllo che puoi lanciare anche da solo:

| Script | 1 quando | 2 quando |
|---|---|---|
| `scripts/check-card-numbers.mjs` | un numero simile a quello di una carta di pagamento supera la cifra di controllo di Luhn; ne stampa solo le ultime quattro cifre | un file non è stato letto |
| `scripts/check-nfr-targets.mjs` | un `requirement.v1` non funzionale non ha un obiettivo misurabile | non ce n'è nessuno da giudicare, o un file non è stato letto |

- I testi delle norme ISO sono a pagamento e non sono stati letti. Ogni controllo di questo tipo lo dice ed è segnato
  `unverifiedCitation`: è un nostro controllo, non quello che dice un punto della norma.
- Nessuna persona qualificata ha confermato un pacchetto, e nessuno porta a un certificato.
- Quello che un repository non può mostrare, come gli infortuni o i consumi di energia, resta `undetermined` con una
  domanda per una persona. ISO 14001, 45001 e 50001 chiedono anche un fatto sulla sede: `site.operates-premises` o
  `site.has-employees`.

## Registrazioni, flussi e cartella per l'auditor

Una sola serie di registrazioni in `.emberdoor/ims/` serve a tutte le norme sui sistemi di gestione che hai adottato: campo di
applicazione, politiche, obiettivi, competenze, programma di audit, riesami della direzione e non conformità.
`/emberdoor-standards:ims-setup` scrive i file vuoti e li compila con te. Gli script qui sotto leggono queste registrazioni e
i registri degli altri plugin. Si avviano con `node <cartella del plugin>/scripts/<nome> --root .`.

Una competenza che è già nel registro delle competenze di [`emberdoor-people`](/it/plugins/people/) non si scrive due volte: la riga di
`competence.json` ha `evidenceIn: skills-register` e, in `skill`, l'identificativo della riga del registro. Se a coprirla è
un agente, non vale.

| Script | A che cosa risponde |
|---|---|
| `ims-check.mjs` | Le nove registrazioni comuni ci sono, sono complete e non sono scadute? |
| `flow-map-check.mjs --all` | Il lavoro ha lasciato le sue registrazioni? Stampa uno stato per ognuno dei 41 flussi e per le nove registrazioni comuni. Per una parte sola, `--domain infra`: sdlc, product, infra, finance, customers, people, leadership. |
| `evidence-index.mjs --period 2026-01-01..2026-12-31` | Per ogni controllo, quali registrazioni ci sono nel periodo? Le pull request unite e le release vengono da esportazioni che salvi tu. |
| `gap-analysis.mjs` | Per ogni controllo delle norme adottate: una registrazione, una lacuna, la dichiarazione di una persona o una domanda aperta. |
| `soa-build.mjs --check` | Ogni controllo dell'Allegato A della ISO/IEC 27001 è stato deciso, e ogni esclusione è motivata? |
| `evidence-pack.mjs --out <cartella nuova>` | Cinque documenti, le copie delle registrazioni e un indice con lo SHA-256 di ogni file. |

Ognuno termina con 0 se non trova lacune, con 1 se ne trova e con 2 se qualcosa non si è potuto leggere o se non si è misurato
niente: in quel caso il rapporto comincia con "NOTHING MEASURED". Una domanda per una persona viene sempre stampata e, accanto a
qualcosa che è stato misurato, termina con 0: uno 0 non vuol dire che la norma sia rispettata. Se nessuno ha confermato il
profilo del progetto, il rapporto comincia con "DRAFT PROFILE" (profilo in bozza).

Il flusso di una build cerca i risultati di quattro controlli: i test, il codice debole, le dipendenze deboli e i segreti.
Conosce i nomi esatti degli strumenti più usati, come `vitest`, `codeql`, `npm-audit` e `gitleaks`. Non prova a indovinare
dalle parole di un altro nome: te lo chiede, e tu rispondi in `.emberdoor/config.json`. Una lista vuota dice che quel
controllo non c'è:

```json
{ "standards": { "buildChecks": { "tests": ["shop-tests"], "weakCode": [], "weakDependencies": ["parts-watch"], "secrets": ["key-search"] } } }
```

La dichiarazione di una persona su qualcosa che un repository non può mostrare vale al massimo un anno. È un valore predefinito
di Emberdoor, non una regola di una norma.

Per chi se n'è andato scrivi in `joiners-leavers` le iniziali o il nome, mai un ruolo: un ruolo con due maiuscole, come "Sales
Manager", viene preso per un nome. Un login che non è in un'esportazione è stato rimosso oppure è stato scritto male, e il flusso
F21 non può distinguere i due casi: fa una domanda se una riga potrebbe essere di quella persona, altrimenti risponde
`evidence-complete`.

**Nessun auditor ha controllato questo materiale.** I cinque documenti sono stati scritti partendo dalle registrazioni e da
pagine pubbliche. Nessun lead auditor ISO/IEC 27001 li ha esaminati, né su un'organizzazione reale né su una inventata.

Emberdoor non contiene l'Allegato A, perché il testo della norma è a pagamento. Conosce i 91 numeri citati in un file pubblico
del NIST, che non sono tutti. Scrivi quelli della tua copia in `.emberdoor/ims/annex-controls.csv`, con le colonne `id`,
`control` ed `edition`. Se nessun file pubblico conferma un numero, la domanda viene ripetuta ogni volta. La cartella per l'auditor può
contenere nomi di persone: guardala prima di inviarla.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-standards@emberdoor
/plugin enable emberdoor-standards@emberdoor
```
<!-- gen:enable:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `check-editions` | `/emberdoor-standards:check-editions [folder or file]` | `/emberdoor-standards:check-editions docs` |
| `ims-setup` | `/emberdoor-standards:ims-setup [check]` | `/emberdoor-standards:ims-setup check` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `check-editions` | Use when someone asks "do our documents cite old standards", before a tender, a policy or a contract that names standards goes out, or when an entry of the list is past its day. Not for deciding whether a standard or a law applies, for assessing a project against one (emberdoor-legal compliance-scan), or for the text of a standard, which is a protected work. | project files + the dated standards list -> files that cite a withdrawn edition, entries to read again |
| `ims-setup` | Use when someone says "we want ISO 9001 or ISO 27001", "set up a management system", "prepare the management review" or "is our audit programme complete". Not for saying that a standard is met, for the text of a standard, or for a control-by-control assessment (emberdoor-legal compliance-scan). | project profile + answers of the person -> records in .emberdoor/ims/ and the list of what is missing |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `check-editions` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `ims-setup` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(node *ims-start.mjs *)`, `Bash(node *ims-check.mjs *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Agenti

<!-- gen:agents:start -->
Questo plugin non ha agenti.
<!-- gen:agents:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Che cosa non fa

- Non dice che una norma si applica a te, che la rispetti o che sei certificato.
- Non vede un'edizione citata senza l'anno, una norma che l'elenco non contiene o un testo racchiuso in un altro
  formato.
- Non legge da solo le pagine degli editori, perché le condizioni di alcuni lo vietano: una persona legge ogni pagina entro il
  giorno scritto nella voce. Un programma confronta solo ISO Open Data e i tag di versione di otto repository pubblici.
- L'elenco parte dalle norme che Emberdoor stesso cita. Non è completo per nessun settore.
