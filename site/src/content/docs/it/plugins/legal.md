---
title: emberdoor-legal
description: Un motore di conformità guidato da pacchetti di giurisdizione, più analisi di privacy, governance dell'AI, conformità di accessibilità e licenze.
sidebar:
  order: 8
last_reviewed: "2026-12-08"
---

:::caution[Valutazione tecnica automatica. Non è consulenza legale.]
Un pacchetto di giurisdizione è una checklist leggibile da una macchina, scritta da ingegneri. Non è
un enunciato di legge, non è esaustivo e non sostituisce un avvocato qualificato o un responsabile
della protezione dei dati. Ogni pacchetto in questo repository ha `lastReviewed: null`: nessuna persona
qualificata ne ha confermato i controlli sui testi ufficiali. Un software ha letto una parte di quei testi,
come dicono le tabelle qui sotto. Il motore è tenuto a dichiararlo in ogni report.
:::

`emberdoor-legal` separa i **dati** dal **ragionamento**. I controlli stanno in pacchetti JSON; il
giudizio sta negli agenti. Aggiungere un Paese significa aggiungere un file JSON in `packs/` —
nessuna modifica ad agenti, skill o codice.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-legal@emberdoor
/plugin enable emberdoor-legal@emberdoor
```
<!-- gen:enable:end -->

Con `emberdoor-business` attivo, la skill `entity-register` parte solo su un lavoro che una persona ha accettato: `/emberdoor-business:open-engagement`
scrive chi lo ha chiesto, perché e fino a quando. Senza, prosegue, e dice in una riga che il lavoro non è legato a un incarico.

## Quando installarlo

- Il prodotto tratta dati personali e nessuno ha tracciato dove entrano, come fluiscono, dove sono
  conservati, replicati, registrati e cancellati.
- Si sta rilasciando una funzionalità di AI e il ruolo dell'organizzazione — fornitore, deployer,
  integratore — non è mai stato classificato.
- Va resa pubblica una dichiarazione di conformità all'accessibilità e qualcuno deve decidere che
  cosa si possa onestamente dichiarare con le evidenze disponibili.
- Le licenze delle dipendenze non sono mai state inventariate, o potrebbe essersi attivata una
  clausola di copyleft.
- Stai costruendo per la pubblica amministrazione italiana o europea, dove gli obblighi sono
  espliciti.

## Quando non usarlo

- Non usarlo al posto di un legale. Produce evidenze e lacune, non pareri di diritto.
- Non usarlo per dichiarare conformità. I pacchetti dicono solo che cosa va *dimostrato*; nessun
  pacchetto afferma che qualcosa *è* conforme.
- Il test e la correzione tecnica dell'accessibilità spettano ad `accessibility-engineer` in
  `emberdoor-dev`. Questo plugin si occupa della dichiarazione di conformità, del suo perimetro e
  della sua onestà.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `accessibility-compliance-analyst` | `opus` | `high` | 90 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `ai-governance-analyst` | `opus` | `high` | 100 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `compliance-engine` | `opus` | `high` | 120 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `contract-reviewer` | `opus` | `high` | 40 | tutti gli strumenti |  |
| `entity-records-preparer` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `licence-analyst` | `opus` | `high` | 100 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `privacy-engineer` | `opus` | `high` | 100 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `accessibility-compliance-analyst` | Use for the legal side of accessibility as distinct from technical testing — determine the scope of a conformance claim, decide what may honestly be claimed from the evidence available, draft accessibility statements and conformance reports for procurement (EN 301 549, Section 508 style reports), map WCAG success criteria to the instruments that reference them, and identify where a claim would overstate what was tested. Use before publishing an accessibility statement, before answering a tender accessibility section, or when a complaint or enforcement contact arrives. Do not use to run an accessibility audit, to fix markup, or to substitute for testing with disabled users. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/accessibility-compliance-analyst.json` |
| `ai-governance-analyst` | Use to govern AI features inside a product — classify the system and the organisation's role (provider, deployer, integrator), determine transparency and disclosure duties, verify human oversight is real rather than nominal, check data governance for training data and prompts, confirm evaluation and monitoring records exist and are current, and assemble the documentation trail a regulator, an enterprise customer or an insurer will ask for. Use before shipping an AI feature, before answering an AI section in a security questionnaire, or when an AI output causes a complaint. Do not use to evaluate model quality, to tune prompts, or to decide whether a system is legally high-risk. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/ai-governance-analyst.json` |
| `compliance-engine` | Use to assess a codebase against jurisdiction packs and emit one compliance-check.v1 per control. Determines which packs apply from project characteristics, evaluates each control's appliesWhen predicate against a project profile, gathers evidence from the repository, and returns compliant/partial/non-compliant/not-applicable/undetermined with citable evidence. Use when someone asks "are we GDPR/AI Act/SOC 2/WCAG compliant", before a security questionnaire, before a tender, or after a material architecture change. Do not use to draft contracts, to give legal advice, or to decide whether a legal threshold is met. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/compliance-engine.json` |
| `contract-reviewer` | Use to read one contract draft against the user's own playbook and return a review.v1 whose findings each quote the clause and name the playbook topic. Do not use without a playbook, for the dates of signed contracts (keep-contracts), for code against a law (compliance-engine), or for a legal opinion. | `review.v1` → `.emberdoor/blackboard/<wave>/contract-reviewer.json` |
| `entity-records-preparer` | Use to record a business's legal entities, officers, addresses and statutory dates, each from the extract it came from. Do not use for contracts, tax returns, filing or signing, or to check code against a law (compliance-engine). | `handoff.v2` → `.emberdoor/blackboard/<wave>/entity-records-preparer.json` |
| `licence-analyst` | Use for open-source licence and IP hygiene — build the dependency licence inventory, reason about compatibility between permissive, weak copyleft, strong copyleft and network copyleft terms, determine which obligations are actually triggered by how the software is conveyed (distributed binary, container image, SaaS, embedded device), produce attribution and NOTICE output, use the SBOM as evidence, and check contributor IP through CLA or DCO. Use before a release, before a funding or acquisition diligence, when adding a dependency with an unfamiliar licence, or when a customer asks for a licence report. Do not use to opine on infringement, to interpret a licence in a dispute, or to choose a licence for a business. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/licence-analyst.json` |
| `privacy-engineer` | Use for data protection by design in the code, not on paper — trace where personal data enters, flows, is stored, replicated, logged and deleted; map each purpose to a lawful basis; check that retention and erasure are executed by a mechanism rather than described in a document; verify subject-rights endpoints for access, erasure and portability actually cover every store; check consent capture and withdrawal, legitimate interest assessments, international transfers and logging that leaks personal data. Use before a launch that touches personal data, when writing a DPIA, or when a data subject request cannot be fulfilled. Do not use to draft a privacy policy for publication or to decide whether a legal basis is legally sound. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/privacy-engineer.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `accessibility-statement` | `/emberdoor-legal:accessibility-statement [--instrument en301549\|section508\|wcag] [--scope path-or-url-pattern] [--audit-existing]` | `/emberdoor-legal:accessibility-statement --instrument en301549 --scope https://example.com/app/*` |
| `compliance-scan` | `/emberdoor-legal:compliance-scan [--packs eu,it,global-baseline] [--profile path] [--theme privacy\|ai\|accessibility\|licensing] [--dry-run]` | `/emberdoor-legal:compliance-scan --packs eu,it,global-baseline --theme privacy` |
| `entity-register` | `/emberdoor-legal:entity-register [entity name]` | `/emberdoor-legal:entity-register "Example S.r.l."` |
| `keep-contracts` | `/emberdoor-legal:keep-contracts [contract file] [--check]` | `/emberdoor-legal:keep-contracts contracts/hosting.md` |
| `licence-audit` | `/emberdoor-legal:licence-audit [--conveyance saas\|binary\|container\|onprem\|library] [--notice-only] [--fail-on copyleft\|unknown]` | `/emberdoor-legal:licence-audit --conveyance saas --fail-on copyleft` |
| `privacy-review` | `/emberdoor-legal:privacy-review [path] [--flow entry\|storage\|logs\|deletion\|rights\|transfers] [--store-inventory-only]` | `/emberdoor-legal:privacy-review src --flow deletion` |
| `review-contract` | `/emberdoor-legal:review-contract <contract file> [--buying\|--selling]` | `/emberdoor-legal:review-contract drafts/supplier-agreement.md --buying` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `accessibility-statement` | Use before publishing or refreshing a statement, before a tender accessibility section, or after an accessibility complaint. Not legal advice. | audit evidence -> conformance claim + accessibility statement draft |
| `compliance-scan` | Use when asked whether a project is compliant with GDPR, the EU AI Act, SOC 2, WCAG or any packaged framework, before a tender or a security questionnaire, or after a material architecture change. Not legal advice. | project + packs/*.json -> compliance-check.v1[] + gap report |
| `entity-register` | Use when someone asks "what does my company have to file", "when are the accounts due", after a company is formed, moved or closed, or when a new country is added. It files and signs nothing. Not for contracts, for tax returns or for checking code against a law (compliance-scan). Not legal advice. | register extracts + official pages read today -> legal-entities.json and rows of obligations.json, checked |
| `keep-contracts` | Use when a contract is signed, when someone asks "what renews soon", "can we still cancel this" or "which law applies", and once a month as a sweep. It gives no notice, signs nothing and does not say what a clause means. Not for reading a draft against your positions (review-contract), for suppliers' data and prices (emberdoor-procurement keep-vendors), or for company filings (entity-register). Not legal advice. | signed contracts -> contracts.json and rows of obligations.json, checked |
| `licence-audit` | Use before a release, before funding or acquisition diligence, when adding a dependency with an unfamiliar licence, or when a customer asks for a licence report. Not legal advice. | lockfiles + artefact -> SBOM + licence inventory + conflicts + NOTICE draft |
| `privacy-review` | Use before launching a feature that touches personal data, when writing or updating a DPIA, when a data subject request cannot be fulfilled, or when preparing a record of processing activities. Not legal advice. | codebase -> store inventory + data flow map + compliance-check.v1[] |
| `review-contract` | Use before signing a supplier or customer agreement, or when a counterparty sends its own paper. Stops when there is no playbook. It never says a clause is valid, lawful or enforceable, and it drafts nothing to sign. Not for the dates of signed contracts (keep-contracts) or for checking code against a law (compliance-scan). Not legal advice. | contract text + contract-playbook register -> review.v1, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `accessibility-statement` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:accessibility-compliance-analyst` | sì |
| `compliance-scan` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:compliance-engine` | sì |
| `entity-register` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `keep-contracts` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `licence-audit` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:licence-analyst` | sì |
| `privacy-review` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:privacy-engineer` | sì |
| `review-contract` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs notice check *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/contract-review-check.mjs *)`, `mcp:blackboard_write` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Flag delle skill da conoscere

`compliance-scan` viene eseguita in un fork dall'agente `compliance-engine` (`context: fork`). `--dry-run` valida i pack stessi:
unicità di `controlId`, enum di `theme` e `severity`, e ogni fatto di profilo citato da un pack che non è nel vocabolario
pubblicato. `--packs` prende id di pack (`eu,it,global-baseline`), `--profile` un file di profilo del progetto.
`accessibility-statement --audit-existing` valuta una dichiarazione già esistente invece di redigerne una;
`licence-audit --notice-only` produce solo l'output di attribuzione e NOTICE. Gli argument hint esatti sono nella tabella Skill qui sopra.

## Le società e le loro scadenze di legge

Skill `/emberdoor-legal:entity-register`, elenco `legal-entities` in `.emberdoor/registers/`. Una riga per ogni
società o ente: forma, numero di registrazione, cariche, indirizzo, fine dell'esercizio e la visura da cui vengono.
Ognuna rimanda alle sue righe nell'unico calendario degli obblighi, che arriva con `emberdoor-core`.

```bash
emberdoor.mjs register check legal-entities
emberdoor.mjs register check obligations
```

**0** tutte le regole sono rispettate, **1** manca qualcosa o una data è passata, **2** non è stato possibile
misurare, per esempio perché il calendario non c'è. Il controllo non si accorge di un Paese che nessun pacchetto copre:
te lo dice la skill. Emberdoor non contiene date di deposito. Ogni data viene da una pagina ufficiale letta quel giorno e
aspetta la conferma di chi ha la carica o di un consulente. Nulla viene depositato o firmato.

Per `register check`, quando valgono entrambi vince il 2 sull'1. Per `emberdoor.mjs packs check` è il contrario: un controllo fallito dà 1, anche se un altro non si è potuto misurare.

## Contratti

Skill `/emberdoor-legal:keep-contracts`, elenco `contracts`: una riga per ogni contratto, con la durata, che cosa succede
alla scadenza, l'ultimo giorno per la disdetta, la legge applicabile, chi ne risponde e la decisione. Gli obblighi con una data vanno nello stesso calendario.

```bash
emberdoor.mjs register check contracts
```

Esce con **1** quando l'ultimo giorno per la disdetta è passato, o arriva entro `legal.noticeWindowDays` giorni, e nessuno ha
deciso. Una decisione vale solo per il giorno di disdetta scritto in `decisionFor`: quella di un periodo precedente viene segnalata, mai usata. Quel numero di giorni lo scegli tu: senza, la risposta è **2**. Il giorno della disdetta lo ricava una persona dalla clausola; il controllo conta e basta.

La skill `/emberdoor-legal:review-contract` confronta una bozza con le tue posizioni, tenute nell'elenco `contract-playbook`:
che cosa chiedi, che cosa accetti e dove ti fermi. Senza queste posizioni non procede. Ogni rilievo cita la clausola e finisce
con una domanda per il tuo avvocato. Uno script controlla che le parole citate siano davvero in quella riga del testo, e
`emberdoor.mjs notice check` cerca le frasi che solo un avvocato può scrivere. Entrambi cercano testo: non dicono se un rilievo è giusto.

## L'elenco dei tuoi sistemi di AI

```bash
node <plugin>/scripts/check-ai-systems.mjs docs/ai/systems.json
```

Nomina un file che chiama un modello e non è in nessun sistema dell'elenco, un sistema senza responsabile, una valutazione fatta su una versione diversa da
quella in uso, e revisori che hanno meno tempo di quanto le revisioni richiedano. Un sistema può indicare una cartella per tutti i file che contiene. Conosce le librerie più comuni di JavaScript e Python: una chiamata HTTP diretta non si vede. Non
dice mai quali obblighi valgono né in quale classe di rischio è un sistema. L'inizio dello script mostra i campi.

## Che cosa non fa mai

Non dice mai che una clausola, un contratto o un prodotto è valido, lecito o conforme, e non firma, non deposita e non dà mai disdette.

Mandare un contratto a un servizio di firma, o un documento al registro delle imprese, attraverso un connettore richiede prima la
tua conferma, come ogni chiamata verso l'esterno quando il progetto è stato preparato con `emberdoor init` e il gate dei connettori è attivo. Un caricamento che fai dal browser non viene visto.

## Pacchetti di giurisdizione

Sono distribuiti cinque pack, 157 controlli in tutto. L'elenco, l'ambito di ciascun pack, il numero di controlli e ogni
controllo con tema, severità e predicato di applicabilità sono nel
[riferimento generato dei pack di conformità](/it/reference/packs/). Per elencare ciò che il loader del kernel
ha davvero letto, esegui `node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" packs list`.

Il pack italiano è uno strato nazionale sopra il pack UE e copre strumenti come il Codice Privacy (D.Lgs. 196/2003), i
provvedimenti del Garante, la Legge 4/2004 (Stanca) e le linee guida AgID sull'accessibilità, il Codice
dell'Amministrazione Digitale (D.Lgs. 82/2005), il Codice dei contratti pubblici (D.Lgs. 36/2023) e il recepimento
italiano della NIS2 vigilato dall'ACN.

### Obblighi UE: chi, da quando, tranne

Un obbligo con una data di inizio futura non è applicabile prima di quella data, e fino ad allora nulla di ciò che manca è
una lacuna: la scansione lo riporta come «si applica da» quel giorno, separato dalle lacune. Un pack non ha un campo per la data di inizio, perciò ogni controllo la dice in `requirement`. Un software ha
letto questi articoli nei testi ufficiali il 2026-12-24, perciò i loro controlli non hanno più `unverifiedCitation`; la
EN 301 549 lo mantiene, perché le sue clausole non sono state lette. Non è consulenza legale.

| Obbligo | Chi | Da quando | Principali eccezioni e limiti |
|---|---|---|---|
| AI Act, pratiche vietate (art. 5) | chiunque immetta sul mercato, metta in servizio o usi il sistema | 2 febbraio 2025; lettere b bis) e b ter), nel testo inglese (ba) e (bb), 2 dicembre 2026 (art. 113) | le eccezioni scritte nell'art. 5 |
| AI Act, alfabetizzazione in materia di IA (art. 4) | fornitori e deployer | 2 febbraio 2025 (art. 113) | sistemi open source, salvo che siano ad alto rischio o ricadano negli art. 5 o 50 (art. 2, par. 12) |
| AI Act, sistemi ad alto rischio (art. 6, da 9 a 15, 18, 19) | soprattutto i fornitori | dal 2 dicembre 2027 per l'allegato III, dal 2 agosto 2028 per l'allegato I (art. 113) | allegato I, sezione B (art. 2, par. 2); art. 6, par. 3; sistemi già sul mercato, salvo modifiche significative della progettazione, ed entro il 2 agosto 2030 quelli per le autorità pubbliche (art. 111, par. 2) |
| AI Act, trasparenza (art. 50) | fornitori per i par. 1 e 2, deployer per i par. 3 e 4 | 2 agosto 2026; marcatura per i sistemi precedenti 2 dicembre 2026 (art. 111, par. 4) | assistenza all'editing, testi sotto responsabilità editoriale, usi autorizzati dalla legge contro i reati |
| AI Act, modelli per finalità generali (art. 53, 55) | fornitori del modello | 2 agosto 2025; modelli precedenti entro il 2 agosto 2027 (art. 111, par. 3) | modelli open source senza rischio sistemico: l'art. 53, par. 1, lettere a) e b), non li vincola; le lettere c) e d) sì (art. 53, par. 2) |
| NIS2, misure e notifiche (art. 20, 21, 23) | soggetti essenziali e importanti, per lo più medi o più grandi (art. 2) | tramite la legge nazionale, che gli Stati membri dovevano applicare dal 18 ottobre 2024 (art. 41) | notifiche: 24 e 72 ore da quando si viene a conoscenza dell'incidente, relazione finale un mese dopo la notifica; prestatori di servizi fiduciari 24 ore (art. 23, par. 4) |
| DORA (art. da 5 a 16, da 24 a 30) | entità finanziarie (art. 2) | 17 gennaio 2025 (art. 64) | quadro semplificato (art. 16); le microimprese fanno i test senza un programma (art. 25, par. 3); diritti di audit e strategie di uscita solo per funzioni essenziali o importanti (art. 30, par. 3) |
| Cyber Resilience Act, segnalazioni (art. 14) | fabbricanti | 11 settembre 2026, compresi i prodotti precedenti (art. 69, par. 3, e art. 71) | senza indebito ritardo, ed entro 24 e 72 ore da quando se ne viene a conoscenza; relazione finale 14 giorni dopo una misura correttiva o di attenuazione, o un mese dopo la notifica dell'incidente |
| Cyber Resilience Act, altri obblighi (art. 13, allegato I) | fabbricanti | dall'11 dicembre 2027 (art. 71) | prodotti precedenti, salvo modifica sostanziale (art. 69, par. 2); software fuori da un'attività commerciale (art. 3, punto 22); prodotti esclusi dall'art. 2, par. da 2 a 4, 6 e 7 |
| European Accessibility Act (art. 4, 7, 13) | operatori dei prodotti elencati, e dei servizi elencati forniti ai consumatori (art. 2) | tramite la legge nazionale, dopo il 28 giugno 2025 (art. 2, 31) | microimprese che forniscono servizi (art. 4, par. 5); modifica sostanziale e onere sproporzionato (art. 14); periodi transitori (art. 32) |
| Direttiva sull'accessibilità del web (art. 4, 7) | enti pubblici; la procedura di attuazione spetta allo Stato membro (art. 9, par. 1) | tramite la legge nazionale: siti nuovi 23 settembre 2019, altri siti 23 settembre 2020, app 23 giugno 2021 (art. 12, par. 3) | art. 1, par. da 3 a 5; onere sproporzionato (art. 5) |
| EN 301 549 | chi vi è tenuto da un contratto, una gara o una legge nazionale | nessuna data propria | volontaria; la versione citata nella Gazzetta ufficiale (V3.2.1) dà una presunzione ai sensi della direttiva sull'accessibilità del web (art. 6, par. 1) |

### Obblighi italiani e standard globali: chi, da quando, tranne

Un software ha letto i testi qui indicati il 2026-12-24, e le note delle fonti in ciascun pack dicono quali parti. I due
controlli sulla ISO/IEC 27701:2025 mantengono `unverifiedCitation` e dicono «non verificato: il testo è a pagamento»; ciò
che controllano è nostro, non il contenuto di una clausola. Non è consulenza legale.

| Obbligo o standard | Chi | Da quando | Principali eccezioni e limiti |
|---|---|---|---|
| Garante, cookie (10 giugno 2021) | chi gestisce un sito che usa strumenti di tracciamento | in vigore | nessuna nuova richiesta di consenso, salvo i casi indicati, come dopo sei mesi |
| Garante, amministratori di sistema (27 novembre 2008) | titolari del trattamento | trattato ancora come linea guida, nei limiti di compatibilità con il GDPR | trattamenti per ordinarie finalità amministrative e contabili |
| Garante, log della posta dei dipendenti (6 giugno 2024) | datori di lavoro | documento di indirizzo, non vincolante | 21 giorni come orientamento; di più con condizioni particolari documentate |
| Legge 300/1970, art. 4, controllo a distanza | datori di lavoro | in vigore | strumenti di lavoro e registrazione degli accessi senza accordo (comma 2), ma con l'informazione (comma 3) |
| Legge 4/2004 e linee guida AgID, accessibilità | enti pubblici, gli altri soggetti dell'art. 3, comma 1, e i privati sopra i 500 milioni di euro di fatturato medio | in vigore; dichiarazione rivista entro il 23 settembre di ogni anno | dal 28 giugno 2025 regole tecniche, dichiarazione e clausole contrattuali non valgono per chi eroga i servizi soggetti al D.Lgs. 82/2022 (art. 25, comma 3); onere sproporzionato (art. 3-ter) |
| AgID, acquisizione e riuso di software (9 maggio 2019) | pubbliche amministrazioni, non i loro fornitori | in vigore | ordine e sicurezza pubblica, difesa nazionale, consultazioni elettorali (CAD art. 69) |
| CAD art. 50-ter, interoperabilità | soggetti a cui si applica il CAD | in vigore | i sistemi già attivi possono restare (art. 50-ter, comma 7) |
| Contratti pubblici (D.Lgs. 36/2023; Legge 136/2010) | concorrenti e appaltatori | in vigore | controllare l'esecuzione spetta alla stazione appaltante |
| ACN, cloud per la pubblica amministrazione (27 giugno 2024) | pubbliche amministrazioni; i fornitori privati si qualificano | in vigore | dati nell'UE, con eccezioni documentate |
| NIS2 in Italia (D.Lgs. 138/2024) | soggetti essenziali e importanti | soggetti elencati per la prima volta nel 2026: notifiche dal 1° gennaio 2027 e misure entro il 31 luglio 2027; registrazione, o aggiornamento se i dati sono cambiati, dal 1° gennaio al 28 febbraio di ogni anno | fuori dal decreto: art. 3, comma 15; senza misure né notifiche, ma con la registrazione: art. 3, comma 14, e art. 32, comma 3, che chiede comunque un livello di sicurezza coerente |
| AgID, conservazione digitale (maggio 2021) | chi deve conservare documenti e li tiene in formato digitale, privati compresi | in vigore | il servizio di conservazione esterno è facoltativo |
| OWASP ASVS 5.0.0 | chi lo sceglie o lo accetta in un contratto | nessuna data propria | applicazioni e servizi web; ciò che chiede dipende dal livello |
| WCAG 2.2 livello AA | chi vi è tenuto da una legge o da un contratto | nessuna data propria | la ISO/IEC 40500:2025 è la versione di ottobre 2023; le eccezioni sono in ciascun criterio |
| CISA, elementi minimi di un SBOM (2026) | nessuno, di per sé | indicazioni volontarie | un contratto o una legge possono chiedere un SBOM |
| SLSA v1.2, Build L2 | chi lo sceglie | nessuna data propria | una firma senza provenienza non raggiunge alcun livello di build |

### Altri paesi: chi, da quando, tranne

La stessa lettura ha riguardato 35 controlli dei due pack degli altri paesi. Sedici mantengono `unverifiedCitation`,
perché si basano su almeno un testo che non è stato aperto, e un passo di ciascun controllo dice quale. Dieci sono nelle
righe segnate con \*. Sei non hanno una riga: la legge 25 del Québec, i trasferimenti dal Regno Unito, la
discriminazione per disabilità in Australia e, in Cina, consenso, valutazione d'impatto e sicurezza dei dati.
I testi brasiliani, giapponesi e cinesi sono stati letti nella loro lingua: le parole usate nei pack sono nostre.

| Obbligo | Chi | Da quando | Principali eccezioni e limiti |
|---|---|---|---|
| USA, Colorado SB26-189, decisioni automatizzate | sviluppatori e utilizzatori del sistema | decisioni prese dal 1° gennaio 2027 | sostituisce da quel giorno il testo del 2024, partito il 30 giugno 2026; non è stato accertato se al 24 dicembre 2026 quel testo venisse fatto rispettare; assicuratori e soggetti HIPAA (6-1-1708) |
| USA, regola web dell'ADA Title II \* | amministrazioni statali e locali | dal 26 aprile 2027, o dal 26 aprile 2028 per gli enti con meno di 50.000 abitanti e i distretti speciali | 28 CFR 35.201 e 35.204; il Title III non parla di web |
| USA, Section 508 | agenzie federali, non enti statali e locali | in vigore | onere eccessivo, sistemi precedenti non modificati, sistemi di sicurezza nazionale |
| USA, conservazione dei documenti di revisione | revisori di chi emette titoli («issuer»), quotato o no | in vigore, sette anni | non fissa un periodo generale di conservazione per chi emette i titoli |
| USA, Safeguards Rule della FTC | istituti finanziari sotto la giurisdizione della FTC | in vigore | meno di 5.000 consumatori: niente valutazione scritta del rischio, piano per gli incidenti e relazione al consiglio |
| USA, chiamate, messaggi ed email commerciali | mittenti | in vigore | consenso preventivo per compositori automatici e voci artificiali o preregistrate, non per ogni chiamata |
| USA, leggi statali su privacy, salute, biometria e violazioni \* | chi rientra nel campo di applicazione di ciascuno stato, che non è sempre un numero di persone | stato per stato | gli obblighi cambiano: lo Utah non prevede ricorso né valutazioni, il Texas non chiede un consenso biometrico scritto |
| New York City, Local Law 144 \* | datori di lavoro e agenzie per l'impiego | in vigore; modifiche successive non accertate | solo gli strumenti che assistono in modo sostanziale o sostituiscono la decisione |
| Canada, accessibilità digitale federale \* | soggetti a regolazione federale | dal 5 dicembre 2027 per le pagine web del settore pubblico federale e per la formazione di chi sviluppa, mantiene o acquista tecnologie informatiche; dal 5 dicembre 2028 per le pagine web dei privati e per nuove app e nuovi documenti destinati al pubblico | privati sotto i 100 dipendenti (web e formazione) o i 500 (nuove app e documenti); emittenti, telecomunicazioni e trasporti (pagine web pubbliche, app e documenti); consigli delle bande (First Nations) fino al 31 dicembre 2033; pagine web né create né aggiornate da quelle date in poi |
| Regno Unito, Data (Use and Access) Act 2025 | titolari e responsabili | 5 febbraio 2026; reclami al titolare dal 19 giugno 2026 | il registro dei trattamenti (art. 30) non è cambiato |
| Regno Unito, PECR | chi salva o legge informazioni su un dispositivo, o invia marketing diretto | Schedule A1 dal 5 febbraio 2026 | stretta necessità, trasmissione, statistiche, aspetto, assistenza di emergenza |
| Brasile, LGPD \* | titolari del trattamento; le misure di sicurezza anche i responsabili (art. 46) | in vigore | i piccoli operatori possono offrire un canale di contatto invece dell'encarregado |
| India, Digital Personal Data Protection Act | Data Fiduciary | dal 13 maggio 2027, la lettura che il governo dà di un termine di diciotto mesi | sezione 17; obblighi ulteriori solo per i soggetti notificati dal governo |
| Giappone, APPI \* | chi tratta informazioni personali | in vigore; sanzioni modificate dalla legge 56 del 2026 dal 17 gennaio 2027; le altre sue modifiche partono in una data stabilita dal governo, al più tardi il 16 luglio 2028 | eccezioni elencate al consenso; paesi designati come equivalenti |
| Australia, decisioni automatizzate nell'informativa | soggetti agli APP | 10 dicembre 2026 | molte imprese con fatturato fino a 3 milioni di dollari australiani |
| Australia, comunicazione all'estero | soggetti agli APP | in vigore | APP 8.2 e 8.3 |
| Cina, PIPL, invio all'estero \* | chi tratta i dati | in vigore, alleggerito dal 22 marzo 2024 | contratto, gestione del personale, emergenza, meno di 100.000 persone senza dati sensibili; non per i dati importanti |

I soli dati sanitari non portano un progetto sotto l'HIPAA. I suoi tre controlli si applicano quando il profilo
dice che l'organizzazione è una covered entity o un business associate (`org.us-hipaa-regulated`); quello sulla
Health Breach Notification Rule della FTC quando dice che lavora con cartelle sanitarie personali fuori
dall'HIPAA (`org.us-health-records-vendor`). Finché un fatto manca, l'esito è `undetermined`, con la domanda da
fare. Conta anche un fornitore che conserva soltanto i dati, senza guardarli, perfino per un solo cliente. Solo per
questi quattro controlli, un sì prevale sugli altri fatti: se il profilo dice che non ci sono dati sanitari o che non c'è
un mercato negli Stati Uniti, si applicano lo stesso, e `applicability.implied` lo mostra. Un sì non cambia nessun altro
controllo, per esempio quelli su CCPA e NIS2.

| Regola | Termini | Eccezioni |
|---|---|---|
| HIPAA, richiesta di accesso | 30 giorni fino al 18 luglio 2027, 15 giorni di calendario dal 19 luglio 2027 | una sola proroga di 30 giorni al massimo, con il motivo e la data per iscritto; dal 19 luglio 2027 prevale un termine più breve di un'altra legge federale o statale |
| HIPAA, violazione | 60 giorni di calendario verso le persone colpite, e 60 giorni di calendario dal business associate alla covered entity | informazioni rese illeggibili, per esempio cifrate; un rinvio chiesto da un funzionario delle forze dell'ordine, al massimo 30 giorni se soltanto a voce |
| FTC, violazione di cartelle sanitarie | 60 giorni di calendario verso le persone colpite | informazioni rese illeggibili, per esempio cifrate; l'accesso vale come acquisizione, salvo prove affidabili del contrario; un rinvio chiesto da un funzionario delle forze dell'ordine |

Un software ha letto questi testi il 2026-12-31.

### Formato del pacchetto

I pacchetti sono letti dal loader del kernel in `emberdoor-core` (`emberdoor.mjs packs`), quindi qualunque
plugin abilitato può distribuirne. Più formati si caricano fianco a fianco (ADR-0003): `pack.v1`,
il formato di un file di pack senza marcatore `schema` (non esiste un file JSON Schema `pack.v1`; lo definiscono il loader e `packs/PACK-FORMAT.md`), e `pack.v2` (`packs/PACK-FORMAT.v2.md`), che aggiunge `kind` (`jurisdiction`, `tax`,
`standard`), una catena `parent`, `subdivisions`, edizioni, forza normativa (`guidance` non produce mai
`non-compliant`), responsabili, corrispondenze con fonte, `checks[]` eseguibili, ambito
dell'evidenza, `data` per i validatori, `changes` datati e un puntatore `rateTableSource`. Nessun
valore di aliquota viene mai distribuito. I cinque pacchetti distribuiti usano `pack.v4`
(`packs/PACK-FORMAT.v4.md`): `pack.v2` più, su un controllo, il giorno dell'ultima lettura di un testo ufficiale e il suo indirizzo. Un controllo che nessuno ha riletto non ha un giorno.

`packs/PACK-FORMAT.md` è la descrizione normativa di `pack.v1`. In sintesi:

| Campo di intestazione | Regola |
|---|---|
| `id` | kebab minuscolo, uguale al nome del file senza `.json`; diventa `compliance-check.v1.jurisdiction` |
| `name` | etichetta leggibile |
| `scope` | a chi si applica **e** che cosa esclude deliberatamente |
| `lastReviewed` | `null` in questo repository; un fork che verifica sui testi ufficiali imposta la data e riempie `sources` |
| `sources` | punti di partenza per chi verifica, `{ instrument, url, checkedOn, note }`; `checkedOn` è il giorno in cui l'URL è stato aperto, e una `note` nomina i controlli e le parti lette da un software quel giorno; nessuno dei due è la conferma di una persona qualificata |
| `verificationRequired` | frase di avvertimento obbligatoria, presente in ogni pacchetto |

| Campo del controllo | Obbligatorio | Note |
|---|---|---|
| `controlId` | sì | `<packId>-<instrument-slug>-<short-name>`, unico fra tutti i pacchetti |
| `theme` | sì | uno fra `governance` `privacy` `security` `ai` `accessibility` `licensing` `records` `resilience` `consumer` |
| `instrument` | sì | copiato alla lettera in `compliance-check.v1.instrument` |
| `requirement` | sì | l'obbligo in termini generali, una o due frasi, senza soglie inventate |
| `appliesWhen` | sì | predicato: `always`, `allOf`, `anyOf`, `noneOf` |
| `evidenceHints` | sì | almeno due, ciascuna con prefisso `code:` `doc:` `cmd:` `config:` `ask:` |
| `severity` | sì | `critical` \| `high` \| `medium` \| `low` — esposizione se non affrontato, non sforzo |
| `unverifiedCitation` | no | `true` quando almeno un testo citato dal controllo non è stato aperto e confrontato |

### Come vengono trattate le incognite

Il predicato `appliesWhen` viene valutato su un profilo di progetto fatto di booleani con namespace
puntato (`data.personal`, `markets.eu`, `product.genai-feature`, `org.controller` e così via) con
tre valori possibili: `true`, `false` e `"unknown"`. Ciò che manca dal profilo è `"unknown"`.

1. Se un fatto referenziato è `"unknown"` e il predicato non è già decidibile dai fatti noti, il
   controllo viene emesso con `status: "undetermined"` e una motivazione che nomina il fatto di
   profilo mancante. Non viene mai scartato in silenzio.
2. Se il predicato è decidibilmente falso, il controllo viene emesso come `not-applicable` con il
   fatto che lo ha deciso.
3. Se ogni obbligo del controllo inizia dopo oggi, il controllo viene emesso come `not-applicable` con una
   motivazione che comincia con «Applies from» e il giorno. Il report lo elenca a parte, per giorno, e non fra le lacune.
   `emberdoor packs show` non lo decide: dice `in-scope` e aggiunge `scope only; from` con il giorno.
4. Altrimenti viene valutato sulle evidenze.

"Unknown" non viene mai ridotto a "false". Quella riduzione è il modo più comune in cui uno
strumento di conformità automatico produce una risposta sbagliata con sicurezza.

## Output secondari

`compliance-engine` scrive anche un `risk.v1` (`category: "compliance"`) per ogni controllo valutato `non-compliant` con severità
`critical` o `high`, e un `handoff.v1`. `accessibility-statement` genera un `risk.v1` quando una dichiarazione sovrastima la
conformità. Il contratto primario di ogni agente legal è `compliance-check.v1`, elencato nella tabella Agenti.

## Aggiungere una giurisdizione

1. Copia un pacchetto esistente, mantieni la forma dell'intestazione, imposta `lastReviewed: null` e
   `sources: []`.
2. Scrivi i controlli usando il vocabolario di profilo pubblicato; non aggiungere fatti se non è
   davvero necessario.
3. Esegui `/emberdoor-legal:compliance-scan --packs <nuovo-id> --dry-run`.
4. Apri una PR che dichiari, controllo per controllo, se la citazione è stata confermata su un testo
   ufficiale. Ciò che non è confermato mantiene `unverifiedCitation: true`.

Non inventare mai un numero di articolo, una scadenza, una soglia monetaria o l'entità di una
sanzione. Se non sei certo, nomina soltanto lo strumento e imposta `unverifiedCitation: true`.

## Limiti

- Considera ogni pacchetto qui distribuito **non verificato**: `lastReviewed` è `null`. Gli array `sources`
  dicono dove controllare; una `note` dice quali parti ha letto un software, e `checkedOn` in quale giorno. Le citazioni possono essere errate o superate, e il motore lo dichiara in ogni report.
- La copertura è disomogenea per scelta. I pacchetti europeo e di base globale sono i più
  approfonditi; APAC e America Latina sono raggruppati in un solo pacchetto di 26 controlli e non
  sono esaustivi.
- Il motore valuta le evidenze presenti nel repository. Gli obblighi assolti fuori dalla codebase —
  un DPA firmato, una DPIA completata, un registro tenuto in un altro sistema — risultano
  `undetermined` a meno che tu non punti il profilo verso di essi.
