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
della protezione dei dati. Ogni pacchetto in questo repository ha `lastReviewed: null`: nessuno ne ha
confermato i controlli sui testi ufficiali, e il motore è tenuto a dichiararlo in ogni report.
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
| `licence-analyst` | `opus` | `high` | 100 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `privacy-engineer` | `opus` | `high` | 100 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `accessibility-compliance-analyst` | Use for the legal side of accessibility as distinct from technical testing — determine the scope of a conformance claim, decide what may honestly be claimed from the evidence available, draft accessibility statements and conformance reports for procurement (EN 301 549, Section 508 style reports), map WCAG success criteria to the instruments that reference them, and identify where a claim would overstate what was tested. Use before publishing an accessibility statement, before answering a tender accessibility section, or when a complaint or enforcement contact arrives. Do not use to run an accessibility audit, to fix markup, or to substitute for testing with disabled users. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/accessibility-compliance-analyst.json` |
| `ai-governance-analyst` | Use to govern AI features inside a product — classify the system and the organisation's role (provider, deployer, integrator), determine transparency and disclosure duties, verify human oversight is real rather than nominal, check data governance for training data and prompts, confirm evaluation and monitoring records exist and are current, and assemble the documentation trail a regulator, an enterprise customer or an insurer will ask for. Use before shipping an AI feature, before answering an AI section in a security questionnaire, or when an AI output causes a complaint. Do not use to evaluate model quality, to tune prompts, or to decide whether a system is legally high-risk. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/ai-governance-analyst.json` |
| `compliance-engine` | Use to assess a codebase against jurisdiction packs and emit one compliance-check.v1 per control. Determines which packs apply from project characteristics, evaluates each control's appliesWhen predicate against a project profile, gathers evidence from the repository, and returns compliant/partial/non-compliant/not-applicable/undetermined with citable evidence. Use when someone asks "are we GDPR/AI Act/SOC 2/WCAG compliant", before a security questionnaire, before a tender, or after a material architecture change. Do not use to draft contracts, to give legal advice, or to decide whether a legal threshold is met. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/compliance-engine.json` |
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
| `licence-audit` | `/emberdoor-legal:licence-audit [--conveyance saas\|binary\|container\|onprem\|library] [--notice-only] [--fail-on copyleft\|unknown]` | `/emberdoor-legal:licence-audit --conveyance saas --fail-on copyleft` |
| `privacy-review` | `/emberdoor-legal:privacy-review [path] [--flow entry\|storage\|logs\|deletion\|rights\|transfers] [--store-inventory-only]` | `/emberdoor-legal:privacy-review src --flow deletion` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `accessibility-statement` | Use before publishing or refreshing a statement, before a tender accessibility section, or after an accessibility complaint. Not legal advice. | audit evidence -> conformance claim + accessibility statement draft |
| `compliance-scan` | Use when asked whether a project is compliant with GDPR, the EU AI Act, SOC 2, WCAG or any packaged framework, before a tender or a security questionnaire, or after a material architecture change. Not legal advice. | project + packs/*.json -> compliance-check.v1[] + gap report |
| `entity-register` | Use when someone asks "what does my company have to file", "when are the accounts due", after a company is formed, moved or closed, or when a new country is added. It files and signs nothing. Not for contracts, for tax returns or for checking code against a law (compliance-scan). Not legal advice. | register extracts + official pages read today -> legal-entities.json and rows of obligations.json, checked |
| `licence-audit` | Use before a release, before funding or acquisition diligence, when adding a dependency with an unfamiliar licence, or when a customer asks for a licence report. Not legal advice. | lockfiles + artefact -> SBOM + licence inventory + conflicts + NOTICE draft |
| `privacy-review` | Use before launching a feature that touches personal data, when writing or updating a DPIA, when a data subject request cannot be fulfilled, or when preparing a record of processing activities. Not legal advice. | codebase -> store inventory + data flow map + compliance-check.v1[] |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `accessibility-statement` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:accessibility-compliance-analyst` | sì |
| `compliance-scan` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:compliance-engine` | sì |
| `entity-register` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `licence-audit` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:licence-analyst` | sì |
| `privacy-review` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:privacy-engineer` | sì |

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

## Pacchetti di giurisdizione

Sono distribuiti cinque pack, 147 controlli in tutto. L'elenco, l'ambito di ciascun pack, il numero di controlli e ogni
controllo con tema, severità e predicato di applicabilità sono nel
[riferimento generato dei pack di conformità](/it/reference/packs/). Per elencare ciò che il loader del kernel
ha davvero letto, esegui `node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" packs list`.

Il pack italiano è uno strato nazionale sopra il pack UE e copre strumenti come il Codice Privacy (D.Lgs. 196/2003), i
provvedimenti del Garante, la Legge 4/2004 (Stanca) e le linee guida AgID sull'accessibilità, il Codice
dell'Amministrazione Digitale (D.Lgs. 82/2005), il Codice dei contratti pubblici (D.Lgs. 36/2023) e il recepimento
italiano della NIS2 vigilato dall'ACN.

### Formato del pacchetto

I pacchetti sono letti dal loader del kernel in `emberdoor-core` (`emberdoor.mjs packs`), quindi qualunque
plugin abilitato può distribuirne. Due formati si caricano fianco a fianco (ADR-0003): `pack.v1`,
il formato di un file di pack senza marcatore `schema` (non esiste un file JSON Schema `pack.v1`; lo definiscono il loader e `packs/PACK-FORMAT.md`), e `pack.v2` (`packs/PACK-FORMAT.v2.md`), che aggiunge `kind` (`jurisdiction`, `tax`,
`standard`), una catena `parent`, `subdivisions`, edizioni, forza normativa (`guidance` non produce mai
`non-compliant`), responsabili, corrispondenze con fonte, `checks[]` eseguibili, ambito
dell'evidenza, `data` per i validatori, `changes` datati e un puntatore `rateTableSource`. Nessun
valore di aliquota viene mai distribuito. I cinque pacchetti distribuiti sono ancora `pack.v1`.

`packs/PACK-FORMAT.md` è la descrizione normativa di `pack.v1`. In sintesi:

| Campo di intestazione | Regola |
|---|---|
| `id` | kebab minuscolo, uguale al nome del file senza `.json`; diventa `compliance-check.v1.jurisdiction` |
| `name` | etichetta leggibile |
| `scope` | a chi si applica **e** che cosa esclude deliberatamente |
| `lastReviewed` | `null` in questo repository; un fork che verifica sui testi ufficiali imposta la data e riempie `sources` |
| `sources` | punti di partenza per chi verifica, `{ instrument, url, checkedOn }`; `checkedOn` registra che l'URL era raggiungibile, non che un controllo sia stato verificato |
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
| `unverifiedCitation` | no | `true` quando la citazione non è stata confermata sul testo ufficiale |

### Come vengono trattate le incognite

Il predicato `appliesWhen` viene valutato su un profilo di progetto fatto di booleani con namespace
puntato (`data.personal`, `markets.eu`, `product.genai-feature`, `org.controller` e così via) con
tre valori possibili: `true`, `false` e `"unknown"`. Ciò che manca dal profilo è `"unknown"`.

1. Se un fatto referenziato è `"unknown"` e il predicato non è già decidibile dai fatti noti, il
   controllo viene emesso con `status: "undetermined"` e una motivazione che nomina il fatto di
   profilo mancante. Non viene mai scartato in silenzio.
2. Se il predicato è decidibilmente falso, il controllo viene emesso come `not-applicable` con il
   fatto che lo ha deciso.
3. Altrimenti viene valutato sulle evidenze.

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

- Ogni pacchetto qui distribuito è **non verificato**: `lastReviewed` è `null`. Gli array `sources`
  dicono dove controllare, non che qualcuno l'abbia fatto. Le citazioni possono essere errate o superate, e il motore lo dichiara in ogni report.
- La copertura è disomogenea per scelta. I pacchetti europeo e di base globale sono i più
  approfonditi; APAC e America Latina sono raggruppati in un solo pacchetto di 26 controlli e non
  sono esaustivi.
- Il motore valuta le evidenze presenti nel repository. Gli obblighi assolti fuori dalla codebase —
  un DPA firmato, una DPIA completata, un registro tenuto in un altro sistema — risultano
  `undetermined` a meno che tu non punti il profilo verso di essi.
