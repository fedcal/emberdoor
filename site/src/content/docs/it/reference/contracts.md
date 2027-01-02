---
title: Schemi dei contratti
description: I trentasei schemi JSON versionati con cui gli agenti si passano il lavoro, con i campi obbligatori e un esempio valido per ciascuno.
sidebar:
  order: 4
last_reviewed: "2026-12-08"
---

Gli agenti non si passano prosa. Si passano JSON che valida su uno schema, e un hook `PostToolUse`
rispedisce ciò che non valida all'agente che l'ha scritto, con l'elenco delle violazioni.

Gli schemi stanno in `plugins/emberdoor-core/schemas/*.schema.json`, sono JSON Schema 2020-12 e sono
versionati nel nome del file. **Rompere uno schema significa aggiungere `*.v2`, mai modificare
`*.v1`.** L'unica eccezione è uno schema segnato come sperimentale nella tabella qui sotto: può cambiare finché
non è congelato.

Due campi sono obbligatori in ogni artefatto:

| Campo | Significato |
|---|---|
| `schema` | L'id del contratto. È una `const`, quindi deve corrispondere esattamente al file, ad esempio `"finding.v1"` |
| `producedBy` | Il nome dell'agente che ha prodotto l'artefatto |

`blackboard_write` li imposta per te a partire dai suoi argomenti `schema` e `agent`. Ogni schema
imposta inoltre `additionalProperties: false`, quindi un campo imprevisto è un errore di validazione
e non qualcosa di ignorato in silenzio.

Puoi validare qualsiasi cosa in qualsiasi momento:

```bash
node plugins/emberdoor-core/bin/emberdoor.mjs validate finding.v1 .emberdoor/blackboard/audit/appsec-reviewer.json
```

## I trentasei contratti

| Contratto | Scopo | Produttore tipico |
|---|---|---|
| `fact.v1` | Un fatto di progetto atomico e durevole, livello T1 | `memory-curator` |
| `finding.v1` | Un singolo difetto, lacuna o rischio trovato da un agente di audit, revisione o ricerca | agenti di audit e revisione |
| `review.v1` | L'esito di un passaggio di revisione, che incapsula i risultati con un verdetto | agenti di revisione |
| `adr.v1` | Una decisione, i suoi driver, le opzioni valutate e le conseguenze accettate | agenti di architettura |
| `plan.v1` | Un piano a ondate con gate espliciti, prodotto prima dell'implementazione | agenti di pianificazione |
| `requirement.v1` | Un requisito tracciabile con criteri di accettazione come comportamento verificabile | `requirements-analyst`, `domain-modeler` |
| `risk.v1` | Un rischio con esposizione quantificata e una mitigazione con responsabile | `risk-manager`, `security-architect`, `iac-engineer` |
| `estimate.v1` | Una stima a tre punti con le assunzioni esplicitate | agenti di economia |
| `compliance-check.v1` | Un controllo valutato su un pacchetto di giurisdizione | agenti legali |
| `handoff.v1` | Ciò che un'ondata passa alla successiva; incarna il firewall di contesto | ogni confine fra ondate |
| `handoff.v2` | Ciò che un agente passa al successivo, con un destinatario e uno stato come `awaiting-reply`; sostituisce `handoff.v1` per i nuovi emittenti | `emberdoor-orchestrator`, `context-broker` |
| `tracker-item.v1` | Un'unità di lavoro normalizzata da uno specifico issue tracker in una forma indipendente dal fornitore | `tracker-operator`, `github-operator` |
| `check-result.v1` | Un'esecuzione di un controllo deterministico, con il codice di uscita tradotto in uno stato | il runner dei controlli del kernel, `lib/checks.mjs` |
| `pack.v2` | Un pacchetto di giurisdizione, fiscale o di standard: controlli, forza normativa, corrispondenze, controlli eseguibili, dati per i validatori | la cartella `packs/` di qualunque plugin, letta dal loader del kernel `lib/packs.mjs` |
| `pack.v3` | La forma precedente di un pacchetto di stack, ancora letta; non dice quale codice del progetto viene eseguito | la cartella `packs/` di un plugin, letta da `lib/packs.mjs` ed eseguita da `emberdoor stacks` |
| `pack.v6` | Sperimentale: può ancora cambiare senza una nuova versione, in ogni rilascio, finché non è congelato. Un pacchetto di stack: come si riconosce lo stack, i controlli e gli strumenti del progetto che esegue, quale codice del progetto fanno partire, e che cosa lascia a chi legge | la cartella `packs/` di un plugin, letta da `lib/packs.mjs` ed eseguita da `emberdoor stacks` |
| `strike.v1` | La traccia di un passaggio "Scan wide, strike narrow"; pilota opzionale, spento per default | un agente pilota, con `blackboard_write` sotto `<agente>.strike` |
| `tenant.v1` | Il file di consegna di un progetto | una persona; lo legge `emberdoor-delivery` |
| `tenant.v2` | In incubazione. `tenant.v1` con ciò che le persone dicono del registro della consegna | una persona; lo legge `emberdoor-delivery` |
| `environment.v1` | Un ambiente dentro `tenant.v1` | una persona; lo legge `emberdoor-delivery` |
| `signal.v1` | Una conseguenza per un altro ambito, come domanda a chi ne risponde | qualsiasi agente di un'ondata, con `blackboard_write` sotto `<agente>.signals`; l'orchestratore aggiunge `disposition` |
| `test-authorization.v1` | Il permesso scritto per un test di sicurezza attivo | il kernel, da una riga del registro `test-authorisations`; letto dal gate dei test attivi |
| `change-impact.v1` | I file che ogni reparto deve cambiare per una modifica voluta | una persona o un agente; letto da `emberdoor impact check` |

---

## `fact.v1`

Un fatto di progetto atomico e durevole, conservato nel livello T1. Va scritto tramite lo strumento
MCP `memory_write`, mai a mano.

**Obbligatori:** `schema`, `producedBy`, `id`, `type`, `scope`, `title`, `body`, `confidence`,
`source`, `created`.

`id` deve corrispondere a `^fact-[0-9]{4,}$`. `title` è limitato a 80 caratteri e `body` a 900.
`type` è uno fra `decision`, `constraint`, `convention`, `domain`, `risk`, `metric`, `glossary`.
Facoltativi: `tags`, `expires` (data o `null`), `supersedes` (stringa o `null`), `links`.

```json
{
  "schema": "fact.v1",
  "producedBy": "memory-curator",
  "id": "fact-0004",
  "type": "decision",
  "scope": "project",
  "title": "Database migrations use Flyway, not Liquibase",
  "body": "**Why:** the team already reads plain SQL and the XML changelog format was slowing reviews.\n**How to apply:** new migrations go in db/migrations as V<n>__<slug>.sql; never edit an applied file.",
  "tags": ["persistence", "migrations"],
  "confidence": "high",
  "source": "adr-0007",
  "created": "2026-08-14",
  "expires": null,
  "supersedes": null,
  "links": ["fact-0009"]
}
```

## `finding.v1`

Un singolo difetto, lacuna o rischio. `failureScenario` è obbligatorio perché un risultato che ne è
privo è una supposizione.

**Obbligatori:** `schema`, `producedBy`, `id`, `severity`, `title`, `summary`, `failureScenario`,
`confidence`.

`severity` è uno fra `critical`, `high`, `medium`, `low`, `info`. `title` è limitato a 120
caratteri, `summary` a 600. Facoltativi: `category`, `location` (`file`, `line`, `component`),
`standard`, `remediation`, `effortHours`, `verdict` (`confirmed` \| `plausible` \| `refuted`),
`evidence`.

Ogni voce di `evidence` richiede `kind` - uno fra `file`, `command`, `url`, `standard`,
`measurement` - e `ref`, con un `excerpt` facoltativo limitato a 600 caratteri.

```json
{
  "schema": "finding.v1",
  "producedBy": "appsec-reviewer",
  "id": "F-014",
  "severity": "high",
  "category": "authentication",
  "title": "No rate limiting or lockout on the login endpoint",
  "summary": "POST /api/login accepts unlimited attempts per account and per source address. Neither the controller nor the gateway applies a limit.",
  "failureScenario": "An attacker sends 10k requests/min to /api/login with a common-password list against a known address; no lockout, no delay and no alert occurs.",
  "location": { "file": "src/main/java/app/auth/LoginController.java", "line": 42 },
  "standard": "OWASP ASVS V2.2.1",
  "remediation": "Apply a per-account and per-IP limiter with exponential backoff, and emit an auth.failure metric consumed by the existing alert rule.",
  "effortHours": 6,
  "confidence": "high",
  "verdict": "confirmed",
  "evidence": [
    { "kind": "file", "ref": "src/main/java/app/auth/LoginController.java:42" },
    { "kind": "command", "ref": "grep -r RateLimiter src/main/java", "excerpt": "no matches" }
  ]
}
```

## `review.v1`

L'esito di un passaggio di revisione, con i risultati ordinati per severità. Gli elementi di
`findings` sono oggetti `finding.v1` completi per riferimento, quindi tutto quanto sopra vale per
ciascuno di essi.

**Obbligatori:** `schema`, `producedBy`, `target`, `dimension`, `verdict`, `findings`, `summary`.

`verdict` è uno fra `pass`, `pass-with-comments`, `block`. `summary` è limitato a 900 caratteri.
Facoltativo: `metrics`, un oggetto libero usato da agenti come `persistence-engineer` per portare i
numeri prima/dopo.

```json
{
  "schema": "review.v1",
  "producedBy": "appsec-reviewer",
  "target": "src/main/java/app/auth",
  "dimension": "application-security",
  "verdict": "block",
  "findings": [
    {
      "schema": "finding.v1",
      "producedBy": "appsec-reviewer",
      "id": "F-014",
      "severity": "high",
      "title": "No rate limiting or lockout on the login endpoint",
      "summary": "POST /api/login accepts unlimited attempts per account and per source address.",
      "failureScenario": "An attacker sends 10k requests/min to /api/login; no lockout occurs.",
      "confidence": "high"
    }
  ],
  "metrics": { "filesReviewed": 23, "asvsControlsChecked": 41 },
  "summary": "One high finding blocks the release: the login endpoint has no throttle. Everything else in the auth package passed."
}
```

## `adr.v1`

Una decisione con le opzioni valutate. `options` richiede **almeno due** voci, ciascuna con nome,
pro e contro: un ADR che presenta una sola opzione è una giustificazione, non una decisione.

**Obbligatori:** `schema`, `producedBy`, `number`, `title`, `status`, `date`, `context`, `options`,
`decision`.

`status` è uno fra `proposed`, `accepted`, `rejected`, `deprecated`, `superseded`. `number` è un
intero maggiore o uguale a 1. Facoltativi: `deciders`, `drivers`, `consequences` (`positive`,
`negative`, `risks`), `supersedes` (intero o `null`), e `cost` su ciascuna opzione.

```json
{
  "schema": "adr.v1",
  "producedBy": "database-architect",
  "number": 7,
  "title": "Use Flyway for database migrations",
  "status": "accepted",
  "date": "2026-08-14",
  "deciders": ["platform-team"],
  "context": "Migrations were applied by hand against staging and drifted from production twice in six months.",
  "drivers": ["Reviewability by the whole team", "No new build-time dependency", "Works with the existing Spring Boot starter"],
  "options": [
    {
      "name": "Flyway",
      "pros": ["Plain SQL the team already reads", "First-class Spring Boot integration"],
      "cons": ["No native rollback; contract phase must be a separate migration"],
      "cost": "half a day to wire, no licence"
    },
    {
      "name": "Liquibase",
      "pros": ["Database-agnostic changelogs", "Built-in rollback statements"],
      "cons": ["XML/YAML changelogs slowed reviews in the previous project"],
      "cost": "one day to wire, no licence"
    }
  ],
  "decision": "Adopt Flyway with V<n>__<slug>.sql files under db/migrations, applied on startup in non-production and by the pipeline in production.",
  "consequences": {
    "positive": ["Migrations are reviewed as SQL in the same PR as the code"],
    "negative": ["Rollback needs an explicit contract migration"],
    "risks": ["A long-running migration can block startup; the pipeline applies them out-of-band in production"]
  },
  "supersedes": null
}
```

## `plan.v1`

Un piano a ondate con gate verificabili da una macchina. Almeno un'ondata; ogni ondata richiede un
`id`, almeno un task e un `gate`. Ogni task richiede `id`, `description` e `agent`.

**Obbligatori:** `schema`, `producedBy`, `goal`, `waves`.

Facoltativi per task: `dependsOn`, `estimateHours`, `isolation` (`none` \| `worktree`).
Facoltativi al livello superiore: `rollback`, `outOfScope`.

```json
{
  "schema": "plan.v1",
  "producedBy": "roadmap-planner",
  "goal": "Ship self-service password reset behind a feature flag",
  "waves": [
    {
      "id": "analysis",
      "tasks": [
        { "id": "a1", "description": "Write requirements with acceptance criteria", "agent": "requirements-analyst", "estimateHours": 4 },
        { "id": "a2", "description": "Threat model the reset token flow", "agent": "security-architect", "dependsOn": ["a1"], "estimateHours": 6 }
      ],
      "gate": { "requirements_have_acceptance_criteria": true, "every_threat_has_a_mitigation_and_a_test": true }
    },
    {
      "id": "implementation",
      "tasks": [
        { "id": "i1", "description": "Reset endpoint and token store", "agent": "spring-engineer", "isolation": "worktree", "estimateHours": 16 },
        { "id": "i2", "description": "Reset request and confirm screens", "agent": "angular-engineer", "isolation": "worktree", "estimateHours": 12 }
      ],
      "gate": { "project_test_command_passes": true, "no_stubbed_acceptance_criteria": true }
    }
  ],
  "rollback": "Disable the password-reset flag; the endpoint returns 404 and the routes are not registered.",
  "outOfScope": ["Account recovery by support agents", "SMS as a second factor"]
}
```

## `requirement.v1`

Un requisito tracciabile. `acceptanceCriteria` richiede almeno una terna Dato/Quando/Allora, con
tutte e tre le parti obbligatorie: un requisito senza criterio testabile non può essere scritto.

**Obbligatori:** `schema`, `producedBy`, `id`, `kind`, `title`, `acceptanceCriteria`, `priority`.

`kind` è uno fra `functional`, `non-functional`, `constraint`, `regulatory`. `priority` è MoSCoW:
`must`, `should`, `could`, `wont`. Facoltativi: `userStory`, `tracesTo` (numeri di ADR, id di test,
controlli di conformità), `owner`.

```json
{
  "schema": "requirement.v1",
  "producedBy": "requirements-analyst",
  "id": "REQ-021",
  "kind": "functional",
  "title": "A user can reset their password from the sign-in screen",
  "userStory": "As a returning user who has forgotten my password, I want to set a new one from the sign-in screen so that I do not have to contact support.",
  "acceptanceCriteria": [
    {
      "given": "an account exists for the submitted address",
      "when": "the user submits the reset form",
      "then": "a single-use token valid for 30 minutes is emailed and the response is identical to the unknown-address case"
    },
    {
      "given": "a reset token older than 30 minutes",
      "when": "the user submits a new password with it",
      "then": "the request is rejected with a 400 and the token is deleted"
    }
  ],
  "priority": "must",
  "tracesTo": ["adr-0011", "e2e/password-reset.spec.ts"],
  "owner": "identity-team"
}
```

## `risk.v1`

Un rischio con esposizione quantificata e una mitigazione con responsabile. Un rischio senza
responsabile non può essere scritto.

**Obbligatori:** `schema`, `producedBy`, `id`, `title`, `category`, `probability`, `impactEur`,
`mitigation`, `owner`, `status`.

`probability` è un numero fra 0 e 1. `category` è uno fra `technical`, `schedule`, `cost`,
`security`, `compliance`, `operational`, `vendor`, `people`. `status` è uno fra `open`,
`mitigating`, `accepted`, `closed`. Facoltativi: `exposureEur` (probabilità per impatto),
`detection`, `contingency`, `reviewBy`.

```json
{
  "schema": "risk.v1",
  "producedBy": "risk-manager",
  "id": "R-006",
  "title": "The single Postgres instance has no tested restore path",
  "category": "operational",
  "probability": 0.15,
  "impactEur": 120000,
  "exposureEur": 18000,
  "detection": "Nightly backup job reports success; no restore has ever been attempted.",
  "mitigation": "Restore the latest backup into a scratch instance monthly and record the wall-clock RTO in the runbook.",
  "contingency": "Rebuild from the read replica, accepting the replication lag as data loss.",
  "owner": "platform-team",
  "reviewBy": "2026-10-01",
  "status": "mitigating"
}
```

## `estimate.v1`

Una stima a tre punti. Almeno una voce, ciascuna con `optimistic`, `likely` e `pessimistic`, e
almeno un'assunzione: una stima senza assunzioni dichiarate viene respinta.

**Obbligatori:** `schema`, `producedBy`, `scope`, `items`, `assumptions`.

Facoltativi: `currency` (predefinito `EUR`), `expected` (PERT, `(o + 4m + p) / 6`),
`confidenceInterval` (`p50`, `p80`, `p95`), `excluded`. Ogni voce può dichiarare un `role` e una
`unit` fra `hours`, `days` o `eur`.

```json
{
  "schema": "estimate.v1",
  "producedBy": "cost-engineer",
  "scope": "Self-service password reset, end to end",
  "currency": "EUR",
  "items": [
    { "label": "Backend endpoint and token store", "role": "backend", "optimistic": 12, "likely": 16, "pessimistic": 30, "unit": "hours" },
    { "label": "Frontend screens and states", "role": "frontend", "optimistic": 8, "likely": 12, "pessimistic": 22, "unit": "hours" },
    { "label": "E2E coverage of both journeys", "role": "qa", "optimistic": 4, "likely": 6, "pessimistic": 12, "unit": "hours" }
  ],
  "expected": 35.7,
  "confidenceInterval": { "p50": 34, "p80": 44, "p95": 56 },
  "assumptions": [
    "The existing transactional email provider is used; no new vendor is onboarded.",
    "Design is reused from the sign-in screens; no new design work is priced."
  ],
  "excluded": ["Support tooling for agent-initiated resets", "Localisation beyond English and Italian"]
}
```

## `compliance-check.v1`

Un controllo valutato su un pacchetto di giurisdizione. Il campo `disclaimer` è una `const`: il suo
unico valore ammesso è `"Automated technical assessment. Not legal advice."`, il che rende la
clausola strutturalmente non rimovibile.

**Obbligatori:** `schema`, `producedBy`, `controlId`, `jurisdiction`, `instrument`, `requirement`,
`status`, `rationale`, `assessedOn`, `disclaimer`.

`status` è uno fra `compliant`, `partial`, `non-compliant`, `not-applicable`, `undetermined`.
Facoltativi: `gap`, `remediation`, `evidence` (stessa forma di `finding.v1`).

```json
{
  "schema": "compliance-check.v1",
  "producedBy": "privacy-engineer",
  "controlId": "eu-gdpr-30-ropa",
  "jurisdiction": "eu",
  "instrument": "GDPR (Regulation (EU) 2016/679) Art. 30",
  "requirement": "Maintain a record of processing activities covering purposes, categories of data subjects and data, recipients, transfers, retention and security measures.",
  "status": "partial",
  "rationale": "A register exists at docs/privacy/ropa.md and covers purposes and categories, but lists no recipients and no retention period for the analytics export.",
  "gap": "Recipients and retention are absent for the analytics processing activity.",
  "remediation": "Add the analytics processor, the transfer basis and a stated retention period to the register, and link it to the deletion job.",
  "evidence": [
    { "kind": "file", "ref": "docs/privacy/ropa.md" },
    { "kind": "file", "ref": "src/analytics/export.ts:88", "excerpt": "no retention window applied" }
  ],
  "assessedOn": "2026-08-27",
  "disclaimer": "Automated technical assessment. Not legal advice."
}
```

L'enum di `evidence.kind` è `file`, `command`, `url`, `standard`, `measurement`.

## `handoff.v1`

Ciò che un'ondata passa alla successiva. È lo schema che codifica il firewall di contesto: va
elencato almeno un artefatto, e `summary` è limitato a 1200 caratteri con la nota che è l'**unica**
narrazione che attraversa il confine verso il contesto del chiamante.

**Obbligatori:** `schema`, `producedBy`, `wave`, `status`, `artifacts`, `summary`.

`status` è uno fra `complete`, `partial`, `blocked`. Ogni artefatto richiede `path` e `schema`, e
facoltativamente `sizeBytes`. Facoltativi al livello superiore: `openQuestions`, `blockedBy`,
`tokensSpent`.

```json
{
  "schema": "handoff.v1",
  "producedBy": "emberdoor-orchestrator",
  "wave": "analysis",
  "status": "partial",
  "artifacts": [
    { "path": ".emberdoor/blackboard/analysis/requirements-analyst.json", "schema": "requirement.v1", "sizeBytes": 4821 },
    { "path": ".emberdoor/blackboard/analysis/security-architect.json", "schema": "risk.v1", "sizeBytes": 3109 }
  ],
  "summary": "Six requirements written, all with acceptance criteria. Threat model produced four risks; three have a mitigation and a test, one does not because the token store has not been chosen yet. Implementation can start on the frontend but not on the token flow.",
  "openQuestions": ["Redis or Postgres for the reset token store?"],
  "blockedBy": ["Decision on the token store"],
  "tokensSpent": 41200
}
```

## `handoff.v2`

Ciò che un agente passa al successivo, con un destinatario. Sostituisce `handoff.v1` per i nuovi
emittenti. `handoff.v1` non cambia e resta valido, quindi nulla va spostato. Lo schema è stato
costruito su 128 handoff reali fra agenti, e il conteggio di ogni campo è riportato nella sua
descrizione.

**Obbligatori:** `schema`, `producedBy`, `to`, `wave`, `status`, `artifacts`, `summary`.

`to` è un elenco di almeno un destinatario: gli agenti o i ruoli che devono agire sull'handoff.
`status` è uno fra `complete`, `partial`, `awaiting-reply`, `blocked` o `in-progress`. Usa
`awaiting-reply` quando il mittente ha finito la propria parte e il destinatario ha la mossa
successiva, `blocked` quando il mittente non può andare avanti, e `in-progress` mentre sta ancora
lavorando. Ogni artefatto richiede un `path`; `schema` e `sizeBytes` sono facoltativi. `summary` è
limitato a 1200 caratteri.

Facoltativi: `cc`, `unit`, `inReplyTo`, `reviewBy`, `requestedAction`, `expectedOutput`,
`assumptions`, `openQuestions`, `blockedBy` e `tokensSpent`. `reviewBy` è facoltativo di proposito:
reso obbligatorio in un progetto reale, è stato fornito in 7 messaggi su 128. Nessuna scansione
periodica lo legge ancora. `review-due.mjs` di `emberdoor-business` legge gli artefatti `blocked` e
`partial`, e non legge `reviewBy`. Negli stessi 128 handoff, `awaiting-reply` copriva 74 casi e
`blocked` 1.

```json
{
  "schema": "handoff.v2",
  "producedBy": "requirements-analyst",
  "to": ["roadmap-planner"],
  "cc": ["product-manager"],
  "wave": "analysis",
  "unit": "product",
  "status": "awaiting-reply",
  "artifacts": [
    { "path": ".emberdoor/blackboard/analysis/requirements-analyst.json", "schema": "requirement.v1", "sizeBytes": 4821 },
    { "path": "docs/requirements/password-reset.md" }
  ],
  "summary": "Six requirements written, all with Given/When/Then acceptance criteria. The token lifetime is the open question; the roadmap can sequence everything else.",
  "requestedAction": "Sequence REQ-021 to REQ-026 into the next plan",
  "expectedOutput": "A plan.v1 with the requirements placed in waves",
  "assumptions": ["A token lifetime of 30 minutes, as agreed at kickoff"],
  "reviewBy": "2026-11-05",
  "inReplyTo": null,
  "openQuestions": ["Should a reset invalidate existing sessions?"],
  "tokensSpent": 18400
}
```

Per portare un emittente alla v2, imposta `schema` a `handoff.v2`, aggiungi `to` e mappa lo stato.
Un handoff il cui mittente ha finito la propria parte e attende il destinatario diventa
`awaiting-reply`. Uno ancora in lavorazione è `in-progress`. `blocked` conserva il suo significato: il
mittente non può andare avanti.

## `tracker-item.v1`

Un'unità di lavoro normalizzata da uno specifico issue tracker in una forma indipendente dal
fornitore. Le metriche di flusso, le previsioni e i report di sprint leggono questo e mai il
payload del fornitore, così una squadra può cambiare tracker senza riscrivere ogni agente a valle.

**Obbligatori:** `schema`, `producedBy`, `provider`, `sourceId`, `title`, `type`, `state`,
`nativeState`.

`provider` è uno fra `github`, `jira`, `linear`, `gitlab`. `title` è limitato a 200 caratteri.
`type` è uno fra `epic`, `story`, `task`, `bug`, `spike`, `chore`, `unmapped`; `state` è uno fra
`triage`, `ready`, `in-progress`, `in-review`, `blocked`, `done`, `cancelled`, `unmapped`.

Ogni campo normalizzato conserva accanto a sé il valore grezzo del fornitore - `type` accanto a
`nativeType`, `state` accanto a `nativeState`. Questo accoppiamento è il senso del contratto: una
normalizzazione che scarta in silenzio ciò che non è riuscita a mappare è un difetto, quindi tutto
ciò che non rientra nell'enum viene registrato come `unmapped` conservando l'originale, invece di
essere forzato nella casella più vicina.

`flow.historyRead` dichiara se la cronologia delle transizioni del fornitore è stata davvero
leggibile. Quando vale `false` i timestamp in `flow` sono assenti anziché indovinati, e il cycle
time non è calcolabile da questo elemento: un agente a valle deve dirlo, non riportare un numero.

Facoltativi: `sourceUrl`, `nativeType`, `assignees`, `labels`, `estimate` (`{value, unit}`),
`parent`, `sprint` (`{id, name, startedAt, endsAt, state}`), `createdAt`, `updatedAt`, `closedAt`,
`flow`, `blockedBy`, `tracesTo`.

```json
{
  "schema": "tracker-item.v1",
  "producedBy": "tracker-operator",
  "provider": "jira",
  "sourceId": "PAY-418",
  "sourceUrl": "https://example.atlassian.net/browse/PAY-418",
  "title": "Refund a captured payment without re-authorising the card",
  "type": "story",
  "nativeType": "Story",
  "state": "in-review",
  "nativeState": "In Code Review",
  "assignees": ["a.rossi"],
  "labels": ["payments", "regulatory"],
  "estimate": { "value": 5, "unit": "point" },
  "parent": "PAY-400",
  "sprint": {
    "id": "42",
    "name": "Payments 24.9",
    "startedAt": "2026-08-24T08:00:00Z",
    "endsAt": "2026-09-07T08:00:00Z",
    "state": "active"
  },
  "createdAt": "2026-08-19T09:12:00Z",
  "updatedAt": "2026-09-01T16:40:00Z",
  "flow": {
    "enteredInProgress": "2026-08-26T09:05:00Z",
    "enteredReview": "2026-09-01T16:40:00Z",
    "blockedDays": 1,
    "historyRead": true
  },
  "blockedBy": ["PAY-407"],
  "tracesTo": ["req-0031"]
}
```

## `pack.v2`

Un file di pacchetto che un plugin distribuisce nella propria cartella `packs/`, letto dal loader del
kernel `plugins/emberdoor-core/lib/packs.mjs`. È un dato, non un artefatto della lavagna: porta `schema`
ma non `producedBy`. `pack.v1` (senza chiave `schema`, `plugins/emberdoor-legal/packs/PACK-FORMAT.md`)
resta congelato e caricabile (ADR-0003). Il formato completo è in
`plugins/emberdoor-legal/packs/PACK-FORMAT.v2.md`.

Obbligatori: `schema`, `pack` (`id`, `kind`, `name`, `scope`, `lastReviewed`, `sources`,
`verificationRequired`) e `controls`. Ogni controllo richiede `controlId`, `theme`, `instrument`,
`requirement`, `appliesWhen`, `evidenceHints`, `severity`, `normative` e `repoObservable`.

Le regole che il sottoinsieme del validatore non esprime sono applicate da `packProblems()` in
`lib/pack-rules.mjs`, chiamata sia dal loader sia da `validate-assets`:

- una voce `mapsTo` senza `source` e `sourceDate` è `[UNVERIFIED]`: il loader la etichetta e
  `validate-assets` rifiuta un pacchetto distribuito che ne contiene una;
- nessun valore di aliquota in `data`: le aliquote stanno dietro `rateTableSource`;
- la conservazione è un puntatore alla fonte, mai un numero di anni;
- un pacchetto `kind: standard` si applica per adozione (`pack.appliesWhen` nomina un fatto
  `adopts.*`) e non usa mai `always: true`;
- i campi di un controllo eseguibile appartengono al suo tipo, e i target restano dentro il plugin
  (script) o il progetto (gli altri).

L'esempio valido è lo stesso della pagina inglese.

```json
{
  "schema": "pack.v2",
  "pack": {
    "id": "fx-std", "kind": "standard", "name": "Fixture standard (fictitious)",
    "scope": "Test fixture only.", "lastReviewed": null, "sources": [],
    "verificationRequired": "Fictitious fixture.", "edition": "2026",
    "appliesWhen": { "allOf": ["adopts.fx-std"] }
  },
  "controls": [{
    "controlId": "std-fxstd-2026-g1-advice", "theme": "quality",
    "instrument": "Fixture Standard 0000:2026 guidance G1 (fictitious)",
    "requirement": "Fixture guidance: keep a changelog.",
    "appliesWhen": { "allOf": ["adopts.fx-std"] },
    "evidenceHints": ["doc: CHANGELOG.md", "ask: is a changelog kept elsewhere"],
    "severity": "low", "normative": "guidance", "repoObservable": "none",
    "checks": [{ "id": "changelog", "kind": "glob", "target": "CHANGELOG.md" }]
  }]
}
```

## `check-result.v1`

Un'esecuzione di un controllo deterministico da parte del runner del kernel,
`plugins/emberdoor-core/lib/checks.mjs`. Il codice di uscita del controllo diventa uno stato, e ogni
terminazione anomala è `could-not-measure` con un `reason`, mai `pass`. La mappatura completa, i
codici di `reason` e le regole che lo schema non può esprimere sono nella pagina
[Controlli e copertura dei task](/it/reference/checks/).

**Obbligatori:** `schema`, `producedBy`, `checkId`, `plugin`, `kind`, `target`, `status`, `exitCode`,
`reason`, `evidence`, `startedAt`, `finishedAt`, `durationMs`, `tool`.

`status` vale `pass`, `review` (un controllo euristico uscito con 0), `fail` o
`could-not-measure`. `exitCode` è un intero o `null`. `reason` è `null` per `pass` e `fail`,
altrimenti uno dei codici chiusi. Gli estratti delle evidenze sono
limitati a 600 caratteri.

```json
{
  "schema": "check-result.v1",
  "producedBy": "emberdoor-core/lib/checks.mjs",
  "checkId": "review-due",
  "plugin": "emberdoor-business",
  "kind": "script",
  "target": "scripts/review-due.mjs",
  "args": ["--root", "."],
  "status": "could-not-measure",
  "exitCode": 2,
  "signal": null,
  "reason": "exit-2",
  "reasonDetail": "The check exited 2: it could not measure its input.",
  "evidence": [{ "kind": "command", "ref": "node scripts/review-due.mjs --root ." }],
  "startedAt": "2026-11-30T10:00:00.000Z",
  "finishedAt": "2026-11-30T10:00:00.140Z",
  "durationMs": 140,
  "timeoutMs": 60000,
  "tool": { "name": "emberdoor-core/lib/checks.mjs", "version": "0.2.3" },
  "runtime": { "node": "v22.12.0", "platform": "linux" }
}
```

## `strike.v1`

La traccia di un passaggio "Scan wide, strike narrow" (`plugins/emberdoor-core/references/lateral-strike.md`). Il protocollo è un pilota M13 opzionale, spento per default, e nessuna eval lo ha ancora misurato. Obbligatori: `schema`, `producedBy`, `mode` (`skip` o `scan`), `class`, `why`. Le regole tra campi (uno scan ha 3 o più angoli, 2 con `effort: medium`; un angolo cross-domain ha `carriesOver` e `breaks`; `chosen` indica un angolo esistente) stanno in `lib/strike.mjs` `strikeProblems()`, perché il validatore non implementa parole chiave condizionali.

```json
{
  "schema": "strike.v1",
  "producedBy": "context-broker.strike",
  "agent": "context-broker",
  "mode": "skip",
  "class": "clear",
  "why": "single lookup of a recorded fact"
}
```

## `tenant.v1`

Il file di consegna di un progetto, `.emberdoor/delivery.json`. Lo scrive una persona e lo legge `emberdoor delivery check`;
nessun agente lo produce, quindi non ha `producedBy`. Obbligatori: `schema`, `tenant`, `components`, `environments`. `credentials` contiene nomi
di variabili, mai valori. Le regole tra campi (al massimo un ambiente di produzione, nessun id o ordine ripetuto, un motivo per ogni
esclusione) stanno in `plugins/emberdoor-delivery/lib/tenant.mjs`, perché il validatore non implementa parole chiave condizionali.

Dove un elenco di valori può crescere (un fornitore, un formato dei risultati, un tipo di artefatto, un tipo di approvazione, un modo per
tornare indietro), il contratto accetta qualsiasi nome e il controllo dice quali conosce. Un campo che il contratto non ha va in `extra`: nulla
lo legge, vi si cercano comunque le credenziali, e il controllo ne elenca le chiavi. `notUsed` dice di quali ruoli il progetto fa a meno, e perché.

```json
{
  "schema": "tenant.v1",
  "tenant": "orders",
  "components": [{ "id": "api", "path": "backend", "stack": "maven" }],
  "environments": [
    { "schema": "environment.v1", "id": "development", "role": "development", "order": 1 }
  ]
}
```

## `delivery-step.v1`

**In incubazione.** Un passo di un'attività o di un rilascio: un file sul branch `emberdoor/delivery`, legato al passo precedente dal suo hash.
Contiene chiavi, commit, digest, riferimenti e id di account, e nessun nome, indirizzo o messaggio. Un passo dichiara ciò che è stato letto dalle
piattaforme. Da solo non è una prova, perché chi può scrivere sul branch può aggiungerne uno.

```json
{
  "schema": "delivery-step.v1",
  "tenant": "orders",
  "subject": { "kind": "task", "id": "ORD-142" },
  "seq": 1,
  "previous": null,
  "from": null,
  "to": "planned",
  "assignment": 0,
  "at": "2026-12-01T08:00:00Z",
  "cause": { "kind": "item", "ref": "item/ORD-142" },
  "actor": { "kind": "engine" },
  "evidence": [{ "kind": "item", "ref": "item/ORD-142" }]
}
```

## `tenant.v2`

**In incubazione.** `tenant.v1` con due elenchi in più, `reconciliations` e `confirmations`: ciò che una persona dice del registro della
consegna. Contiene anche l'ordine del progetto: `branches` e `oneEnvironment`. Un file `tenant.v1` resta valido, e cambia solo il valore di `schema` quando gli serve una di queste quattro chiavi. La
[pagina del plugin](/it/plugins/delivery/) dice quando ciascuno conta.

```json
{
  "schema": "tenant.v2",
  "tenant": "orders",
  "components": [{ "id": "api", "path": "backend", "stack": "maven" }],
  "environments": [{ "schema": "environment.v1", "id": "development", "role": "development", "order": 1 }],
  "confirmations": [{
    "task": "ORD-142",
    "release": { "id": "r-8", "commit": "1111111111111111111111111111111111111111" },
    "laterCommits": ["2222222222222222222222222222222222222222"],
    "meaning": "still-there",
    "by": { "provider": "github", "accountId": "1002" },
    "at": "2026-12-24T10:00:00Z",
    "reason": "Ho fatto un ordine in produzione e parte come prima"
  }]
}
```

## `environment.v1`

Un ambiente dentro `tenant.v1`. Obbligatori: `schema`, `id`, `role`, `order`. Un comando è un elenco di argomenti, mai una riga
per una shell. `label` è il nome che gli dà il progetto.
`approvers` contiene id di account, mai nomi. Ciò che serve in più a un ruolo (un ambiente di accettazione richiede `forgeEnvironment`, `commands` e un modo per fare le prove)
viene segnalato da `emberdoor delivery check`, e non rifiutato qui.

```json
{
  "schema": "environment.v1",
  "id": "production",
  "role": "production",
  "order": 3,
  "forgeEnvironment": "production",
  "commands": { "deploy": ["node", "deploy/deploy.mjs"], "observe": ["node", "deploy/observe.mjs"] },
  "approval": "platform",
  "credentials": ["PROD_DEPLOY_ROLE"]
}
```

## `signal.v1`

Ciò che un agente ha notato per un ambito che non è il suo. È una domanda per chi risponde di quell'ambito, mai un verdetto: per
questo `asksFor` finisce con un punto interrogativo e non c'è una severità. `trigger` dice che cosa, nel lavoro di chi scrive, l'ha fatta emergere.

Un agente scrive i suoi segnali in un solo elenco, sotto il nome `<agente>.signals`, e `blackboard_write` rifiuta:

- un quarto segnale dello stesso agente nella stessa ondata;
- un elenco che tralascia un segnale già inviato, perché lo cancellerebbe;
- un segnale con `basis: "observed"` e nessuna prova.

Finché un segnale è in attesa, `disposition` manca. La aggiunge l'agente che conduce l'ondata: `dispatched` (inoltrato, richiede `to`),
`finding` (diventato un finding, richiede `ref`) o `discarded` (scartato, richiede `reason`). Chi ha inviato il segnale non può farlo da sé,
e un segnale con `basis: "analogy"` non può essere `dispatched`. `emberdoor doctor` elenca quelli in attesa. Queste regole sono in `lib/signals.mjs`.

```json
{
  "schema": "signal.v1",
  "producedBy": "spring-engineer.signals",
  "id": "SIG-1",
  "domain": "legal",
  "suggestedOwner": "emberdoor-legal",
  "claim": "The customer export now contains the date of birth.",
  "basis": "observed",
  "evidence": [{ "kind": "file", "ref": "src/export/CustomerExport.java:42" }],
  "asksFor": "Does the record of processing cover the date of birth?",
  "urgency": "before-release",
  "trigger": "Adding the column to the export query.",
  "disposition": { "outcome": "dispatched", "by": "emberdoor-orchestrator", "to": "privacy-engineer" }
}
```

## `test-authorization.v1`

Il permesso scritto per un test di sicurezza attivo: chi ha firmato per il proprietario, il documento firmato con la sua impronta, il periodo e le
ore, che cosa si può provare e che cosa è escluso, i tipi di attività, quando fermarsi, chi chiamare, la risposta di un fornitore e che cosa succede
ai dati. Una persona scrive una riga del registro `test-authorisations`; il kernel ne ricava questo documento, e una riga che non rispetta il
contratto non copre nulla. Un documento completo non dimostra che la firma è autentica o che un test è lecito.
Vedi [il plugin di sicurezza](/it/plugins/security/).

```json
{
  "schema": "test-authorization.v1",
  "producedBy": "the register test-authorisations",
  "authorizationId": "auth-2027-01",
  "client": "Example Shop",
  "authorizer": { "name": "Ada Example", "role": "managing director" },
  "signedDocument": { "path": "docs/security/authorisation-2027-01.pdf", "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" },
  "signedOn": "2026-12-20",
  "window": { "start": "2027-01-11T08:00:00Z", "end": "2027-01-15T17:00:00Z", "timeZone": "Europe/Rome", "allowedHours": "09:00-18:00", "allowedDays": ["mon", "tue"] },
  "inScope": ["192.0.2.0/28"],
  "exclude": ["address:192.0.2.10"],
  "allowedActivities": ["network-scanning"],
  "haltingCriteria": "A service stops answering.",
  "contacts": [
    { "role": "owner", "name": "Ada Example", "reach": "ada@example.com" },
    { "role": "emergency", "name": "Grace Example", "reach": "oncall@example.com" },
    { "role": "tester", "name": "Alan Example", "reach": "alan@example.com" }
  ],
  "thirdPartyNotices": [],
  "dataHandling": "Deleted 30 days after the report.",
  "state": "in-force"
}
```

## `change-impact.v1`

I file che ogni reparto deve cambiare per una modifica voluta: un prezzo, un nuovo mercato, una politica di rimborso. Un percorso parte
dalla cartella del progetto e indica un solo file. Una deroga (`waiver`) lascia un file com'è fino a una data, e ha un responsabile e un motivo.
`change.event` è una riga di `emberdoor impact links`. `change.files` sono i file in cui si fa la modifica stessa: quando uno è cambiato,
viene richiesto anche ogni file che lo cita come `policy: <file>@<versione>`.
Vedi [Segui una modifica nei reparti](/it/how-to/trace-a-change/).

```json
{
  "schema": "change-impact.v1",
  "producedBy": "requirements-analyst",
  "id": "CHG-7",
  "change": { "event": "refund-policy-change", "summary": "Refunds within 30 days, not 14.", "files": ["policies/refunds.md"] },
  "departments": [
    { "department": "support", "artefacts": [{ "path": "support/macros/refunds.md" }] },
    { "department": "legal", "artefacts": [{ "path": "legal/terms.md", "waiver": { "owner": "Jane Doe", "reason": "The new terms are with the lawyer.", "until": "2027-01-31" } }] }
  ]
}
```

## Aggiungere un contratto

1. Aggiungi `<sostantivo>.v<major>.schema.json` a `plugins/emberdoor-core/schemas/`, JSON Schema
   2020-12, con `additionalProperties: false` e `schema`/`producedBy` obbligatori.
2. Referenzialo alla lettera nella sezione `## Output contract` dell'agente.
3. Diventa disponibile automaticamente per `emberdoor validate`, `contract_validate`,
   `blackboard_write` e il validatore `PostToolUse` - tutti e quattro enumerano la directory anziché
   un elenco fisso.

Non modificare mai un file `.v1` in modo che respinga un artefatto prima valido. Aggiungi `.v2`.

## Riferimento dei campi

Generato da `plugins/emberdoor-core/schemas/*.schema.json` con `site/scripts/gen-contracts.mjs`. Sono elencati
tutti gli schemi della directory; `handoff.v1` resta valido accanto a `handoff.v2`.

<!-- gen:index -->
| Contratto | File | Campi obbligatori | Campi |
|---|---|---|---|
| `adr.v1` | `schemas/adr.v1.schema.json` | `schema`, `producedBy`, `number`, `title`, `status`, `date`, `context`, `options`, `decision` | 13 |
| `approval.v1` | `schemas/approval.v1.schema.json` | `schema`, `subject`, `answer`, `by`, `ownWork`, `at`, `enforcement` | 9 |
| `change-impact.v1` | `schemas/change-impact.v1.schema.json` | `schema`, `producedBy`, `id`, `change`, `departments` | 5 |
| `check-result.v1` | `schemas/check-result.v1.schema.json` | `schema`, `producedBy`, `checkId`, `plugin`, `kind`, `target`, `status`, `exitCode`, `reason`, `evidence`, `startedAt`, `finishedAt`, `durationMs`, `tool` | 20 |
| `compliance-check.v1` | `schemas/compliance-check.v1.schema.json` | `schema`, `producedBy`, `controlId`, `jurisdiction`, `instrument`, `requirement`, `status`, `rationale`, `assessedOn`, `disclaimer` | 13 |
| `debug.v1` | `schemas/debug.v1.schema.json` | `schema`, `producedBy`, `symptom`, `reproduction`, `hypotheses`, `status` | 10 |
| `delivery-step.v1` | `schemas/delivery-step.v1.schema.json` | `schema`, `tenant`, `subject`, `seq`, `previous`, `from`, `to`, `at`, `cause`, `actor`, `evidence` | 12 |
| `design.v1` | `schemas/design.v1.schema.json` | `schema`, `producedBy`, `intent`, `why`, `size`, `goals`, `approaches` | 15 |
| `environment.v1` | `schemas/environment.v1.schema.json` | `schema`, `id`, `role`, `order` | 17 |
| `estimate.v1` | `schemas/estimate.v1.schema.json` | `schema`, `producedBy`, `scope`, `items`, `assumptions` | 9 |
| `fact.v1` | `schemas/fact.v1.schema.json` | `schema`, `producedBy`, `id`, `type`, `scope`, `title`, `body`, `confidence`, `source`, `created` | 14 |
| `finding.v1` | `schemas/finding.v1.schema.json` | `schema`, `producedBy`, `id`, `severity`, `title`, `summary`, `failureScenario`, `confidence` | 15 |
| `graph.v1` | `schemas/graph.v1.schema.json` | `schema`, `producedBy`, `roots`, `build`, `nodes`, `edges`, `groups` | 7 |
| `handoff.v1` | `schemas/handoff.v1.schema.json` | `schema`, `producedBy`, `wave`, `status`, `artifacts`, `summary` | 9 |
| `handoff.v2` | `schemas/handoff.v2.schema.json` | `schema`, `producedBy`, `to`, `wave`, `status`, `artifacts`, `summary` | 17 |
| `handoff.v3` | `schemas/handoff.v3.schema.json` | `schema`, `producedBy`, `to`, `wave`, `status`, `artifacts`, `summary` | 20 |
| `pack.v2` | `schemas/pack.v2.schema.json` | `schema`, `pack`, `controls` | 7 |
| `pack.v3` | `schemas/pack.v3.schema.json` | `schema`, `pack`, `boundary` | 9 |
| `pack.v4` | `schemas/pack.v4.schema.json` | `schema`, `pack`, `controls` | 7 |
| `pack.v6` | `schemas/pack.v6.schema.json` | `schema`, `pack`, `boundary`, `stack` | 4 |
| `plan.v1` | `schemas/plan.v1.schema.json` | `schema`, `producedBy`, `goal`, `waves` | 6 |
| `plan.v2` | `schemas/plan.v2.schema.json` | `schema`, `producedBy`, `goal`, `reuseSearch`, `tasks` | 11 |
| `receipt.v1` | `schemas/receipt.v1.schema.json` | `schema`, `producedBy`, `createdAt`, `event`, `taskId`, `agent`, `session`, `state`, `reason`, `claim`, `git`, `lastEdit`, `commands`, `testOrder`, `failFirst`, `defects`, `limitations`, `acceptedBy` | 22 |
| `requirement.v1` | `schemas/requirement.v1.schema.json` | `schema`, `producedBy`, `id`, `kind`, `title`, `acceptanceCriteria`, `priority` | 10 |
| `review.v1` | `schemas/review.v1.schema.json` | `schema`, `producedBy`, `target`, `dimension`, `verdict`, `findings`, `summary` | 8 |
| `review.v2` | `schemas/review.v2.schema.json` | `schema`, `producedBy`, `author`, `target`, `base`, `head`, `dimension`, `mergeVerdict`, `findings`, `declinedToJudge`, `summary` | 12 |
| `risk.v1` | `schemas/risk.v1.schema.json` | `schema`, `producedBy`, `id`, `title`, `category`, `probability`, `impactEur`, `mitigation`, `owner`, `status` | 14 |
| `signal.v1` | `schemas/signal.v1.schema.json` | `schema`, `producedBy`, `id`, `domain`, `suggestedOwner`, `claim`, `basis`, `evidence`, `asksFor`, `urgency`, `trigger` | 12 |
| `strike.v1` | `schemas/strike.v1.schema.json` | `schema`, `producedBy`, `mode`, `class`, `why` | 13 |
| `task-proofs.v1` | `schemas/task-proofs.v1.schema.json` | `schema`, `producedBy`, `task`, `analysis`, `conditions` | 5 |
| `task-rules.v1` | `schemas/task-rules.v1.schema.json` | `schema`, `members`, `approvers` | 6 |
| `task-team.v1` | `schemas/task-team.v1.schema.json` | `schema`, `task`, `analysis`, `changes` | 4 |
| `tenant.v1` | `schemas/tenant.v1.schema.json` | `schema`, `tenant`, `components`, `environments` | 14 |
| `tenant.v2` | `schemas/tenant.v2.schema.json` | `schema`, `tenant`, `components`, `environments` | 18 |
| `test-authorization.v1` | `schemas/test-authorization.v1.schema.json` | `schema`, `producedBy`, `authorizationId`, `client`, `authorizer`, `signedDocument`, `signedOn`, `window`, `inScope`, `exclude`, `allowedActivities`, `haltingCriteria`, `contacts`, `thirdPartyNotices`, `dataHandling`, `state` | 20 |
| `tracker-item.v1` | `schemas/tracker-item.v1.schema.json` | `schema`, `producedBy`, `provider`, `sourceId`, `title`, `type`, `state`, `nativeState` | 21 |
<!-- /gen:index -->

<!-- gen:fields -->
### `adr.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "adr.v1"` | sì | — |
| `producedBy` | `string` | sì | — |
| `number` | `integer` | sì | 1–∞ |
| `title` | `string` | sì | length 0–120 |
| `status` | `string` | sì | `proposed` \| `accepted` \| `rejected` \| `deprecated` \| `superseded` |
| `date` | `string` | sì | format date |
| `deciders` | `array<string>` | no | — |
| `context` | `string` | sì | — |
| `drivers` | `array<string>` | no | — |
| `options` | `array<object>` | sì | items 2–∞ |
| `decision` | `string` | sì | — |
| `consequences` | `object` | no | — |
| `supersedes` | `integer\|null` | no | — |

### `approval.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "approval.v1"` | sì | — |
| `subject` | `object` | sì | — |
| `answer` | `any` | sì | `yes` \| `no` \| `withdrawn` |
| `by` | `object` | sì | — |
| `ownWork` | `boolean` | sì | — |
| `at` | `string` | sì | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$` |
| `enforcement` | `const "stated"` | sì | — |
| `reason` | `string` | no | length 0–500 |
| `points` | `array<object>` | no | items 0–200 |

### `change-impact.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "change-impact.v1"` | sì | — |
| `producedBy` | `string` | sì | length 1–120 |
| `id` | `string` | sì | pattern `^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$` |
| `change` | `object` | sì | — |
| `departments` | `array<object>` | sì | items 1–50 |

### `check-result.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "check-result.v1"` | sì | — |
| `producedBy` | `string` | sì | length 1–∞ |
| `checkId` | `string` | sì | pattern `^[a-z0-9][a-z0-9-]*$`; length 0–80 |
| `plugin` | `string` | sì | pattern `^[a-z0-9][a-z0-9-]*$`; length 0–80 |
| `kind` | `string` | sì | `script` \| `glob` \| `regex` \| `json-path` |
| `target` | `string` | sì | length 1–300 |
| `args` | `array<string>` | no | — |
| `heuristic` | `boolean` | no | — |
| `status` | `string` | sì | `pass` \| `review` \| `fail` \| `could-not-measure` |
| `exitCode` | `integer\|null` | sì | — |
| `signal` | `string\|null` | no | — |
| `reason` | `string\|null` | sì | `null` \| `heuristic` \| `exit-2` \| `unexpected-exit-code` \| `crash` \| `timeout` \| `signal` \| `output-overflow` \| `spawn-error` \| `script-missing` \| `unsupported-kind` \| `invalid-spec` |
| `reasonDetail` | `string` | no | length 0–600 |
| `evidence` | `array<object>` | sì | — |
| `startedAt` | `string` | sì | format date-time |
| `finishedAt` | `string` | sì | format date-time |
| `durationMs` | `integer` | sì | 0–∞ |
| `timeoutMs` | `integer` | no | 1–∞ |
| `tool` | `object` | sì | — |
| `runtime` | `object` | no | — |

### `compliance-check.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "compliance-check.v1"` | sì | — |
| `producedBy` | `string` | sì | — |
| `controlId` | `string` | sì | — |
| `jurisdiction` | `string` | sì | — |
| `instrument` | `string` | sì | — |
| `requirement` | `string` | sì | — |
| `status` | `string` | sì | `compliant` \| `partial` \| `non-compliant` \| `not-applicable` \| `undetermined` |
| `rationale` | `string` | sì | — |
| `gap` | `string` | no | — |
| `remediation` | `string` | no | — |
| `evidence` | `array<object>` | no | — |
| `assessedOn` | `string` | sì | format date |
| `disclaimer` | `const "Automated technical assessment. Not legal advice."` | sì | — |

### `debug.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "debug.v1"` | sì | — |
| `producedBy` | `string` | sì | — |
| `symptom` | `string` | sì | length 1–∞ |
| `reproduction` | `object` | sì | — |
| `hypotheses` | `array<object>` | sì | items 1–∞ |
| `fixAttempts` | `array<object>` | no | — |
| `status` | `string` | sì | `investigating` \| `root-caused` \| `fixed` \| `mitigated` \| `not-reproduced` \| `unresolved` |
| `rootCause` | `string` | no | length 1–∞ |
| `regressionTest` | `object` | no | — |
| `layersValidated` | `array<string>` | no | — |

### `delivery-step.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "delivery-step.v1"` | sì | — |
| `tenant` | `string` | sì | pattern `^[a-z0-9][a-z0-9-]{0,62}$` |
| `subject` | `object` | sì | — |
| `seq` | `integer` | sì | 1–∞ |
| `previous` | `string\|null` | sì | pattern `^sha256:[a-f0-9]{64}$` |
| `from` | `string\|null` | sì | pattern `^[a-z][a-z_]{1,30}$` |
| `to` | `string` | sì | pattern `^[a-z][a-z_]{1,30}$` |
| `assignment` | `integer` | no | 0–∞ |
| `at` | `string` | sì | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$` |
| `cause` | `object` | sì | — |
| `actor` | `object` | sì | — |
| `evidence` | `array<object>` | sì | items 0–1000 |

### `design.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "design.v1"` | sì | — |
| `producedBy` | `string` | sì | — |
| `intent` | `string` | sì | length 1–∞ |
| `why` | `string` | sì | length 1–∞ |
| `size` | `string` | sì | `small` \| `full` |
| `goals` | `array<string>` | sì | items 1–∞ |
| `nonGoals` | `array<string>` | no | — |
| `antiGoals` | `array<string>` | no | — |
| `constraints` | `array<string>` | no | — |
| `approaches` | `array<object>` | sì | items 2–∞ |
| `decisions` | `array<object>` | no | — |
| `observedBehaviour` | `array<object>` | no | — |
| `openQuestions` | `array<string>` | no | — |
| `approval` | `object` | no | — |
| `draft` | `boolean` | no | — |

### `environment.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "environment.v1"` | sì | — |
| `id` | `string` | sì | pattern `^[a-z0-9][a-z0-9-]{0,62}$` |
| `label` | `string` | no | pattern `^[^\u0000-\u001f\u007f]+$`; length 1–60 |
| `role` | `string` | sì | `development` \| `acceptance` \| `production` \| `other` |
| `order` | `integer` | sì | 1–99 |
| `components` | `array<string>` | no | items 1–50 |
| `url` | `string` | no | pattern `^https?://[A-Za-z0-9.-]+(:[0-9]{1,5})?(/[A-Za-z0-9._~/-]*)?$`; length 0–300 |
| `forgeEnvironment` | `string` | no | pattern `^(?!\.{1,2}$)[^\u0000-\u001f\u007f]+$`; length 1–255 |
| `commands` | `object` | no | — |
| `timeoutMinutes` | `integer` | no | 1–1440 |
| `observationMinutes` | `integer` | no | 0–10080 |
| `functional` | `object` | no | — |
| `credentials` | `array<string>` | no | items 0–30 |
| `approval` | `string` | no | pattern `^[a-z0-9][a-z0-9-]{0,62}$` |
| `approvers` | `array<object>` | no | items 1–20 |
| `rollback` | `object` | no | — |
| `extra` | `object` | no | — |

### `estimate.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "estimate.v1"` | sì | — |
| `producedBy` | `string` | sì | — |
| `scope` | `string` | sì | — |
| `currency` | `string` | no | — |
| `items` | `array<object>` | sì | items 1–∞ |
| `expected` | `number` | no | — |
| `confidenceInterval` | `object` | no | — |
| `assumptions` | `array<string>` | sì | items 1–∞ |
| `excluded` | `array<string>` | no | — |

### `fact.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "fact.v1"` | sì | — |
| `producedBy` | `string` | sì | — |
| `id` | `string` | sì | pattern `^fact-[0-9]{4,}$` |
| `type` | `string` | sì | `decision` \| `constraint` \| `convention` \| `domain` \| `risk` \| `metric` \| `glossary` |
| `scope` | `string` | sì | — |
| `title` | `string` | sì | length 0–80 |
| `body` | `string` | sì | length 0–900 |
| `tags` | `array<string>` | no | — |
| `confidence` | `string` | sì | `high` \| `medium` \| `low` |
| `source` | `string` | sì | — |
| `created` | `string` | sì | format date |
| `expires` | `string\|null` | no | format date |
| `supersedes` | `string\|null` | no | — |
| `links` | `array<string>` | no | — |

### `finding.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "finding.v1"` | sì | — |
| `producedBy` | `string` | sì | — |
| `id` | `string` | sì | — |
| `severity` | `string` | sì | `critical` \| `high` \| `medium` \| `low` \| `info` |
| `category` | `string` | no | — |
| `title` | `string` | sì | length 0–120 |
| `summary` | `string` | sì | length 0–600 |
| `failureScenario` | `string` | sì | — |
| `location` | `object` | no | — |
| `standard` | `string` | no | — |
| `remediation` | `string` | no | — |
| `effortHours` | `number` | no | 0–∞ |
| `confidence` | `string` | sì | `high` \| `medium` \| `low` |
| `verdict` | `string` | no | `confirmed` \| `plausible` \| `refuted` |
| `evidence` | `array<object>` | no | — |

### `graph.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "graph.v1"` | sì | — |
| `producedBy` | `string` | sì | length 1–∞ |
| `roots` | `array<object>` | sì | items 1–∞ |
| `build` | `object` | sì | — |
| `nodes` | `array<object>` | sì | — |
| `edges` | `array<object>` | sì | — |
| `groups` | `array<object>` | sì | — |

### `handoff.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "handoff.v1"` | sì | — |
| `producedBy` | `string` | sì | — |
| `wave` | `string` | sì | — |
| `status` | `string` | sì | `complete` \| `partial` \| `blocked` |
| `artifacts` | `array<object>` | sì | items 1–∞ |
| `summary` | `string` | sì | length 0–1200 |
| `openQuestions` | `array<string>` | no | — |
| `blockedBy` | `array<string>` | no | — |
| `tokensSpent` | `integer` | no | — |

### `handoff.v2` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "handoff.v2"` | sì | — |
| `producedBy` | `string` | sì | — |
| `to` | `array<string>` | sì | items 1–∞ |
| `cc` | `array<string>` | no | — |
| `wave` | `string` | sì | — |
| `unit` | `string` | no | — |
| `status` | `string` | sì | `complete` \| `partial` \| `awaiting-reply` \| `blocked` \| `in-progress` |
| `inReplyTo` | `string\|null` | no | — |
| `reviewBy` | `string` | no | format date |
| `requestedAction` | `string` | no | — |
| `expectedOutput` | `string` | no | — |
| `assumptions` | `array<string>` | no | — |
| `artifacts` | `array<object>` | sì | items 1–∞ |
| `summary` | `string` | sì | length 0–1200 |
| `openQuestions` | `array<string>` | no | — |
| `blockedBy` | `array<string>` | no | — |
| `tokensSpent` | `integer` | no | — |

### `handoff.v3` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "handoff.v3"` | sì | — |
| `producedBy` | `string` | sì | — |
| `to` | `array<string>` | sì | items 1–∞ |
| `cc` | `array<string>` | no | — |
| `wave` | `string` | sì | — |
| `unit` | `string` | no | — |
| `status` | `string` | sì | `complete` \| `partial` \| `awaiting-reply` \| `blocked` \| `in-progress` |
| `inReplyTo` | `string\|null` | no | — |
| `reviewBy` | `string` | no | format date |
| `requestedAction` | `string` | no | — |
| `expectedOutput` | `string` | no | — |
| `assumptions` | `array<string>` | no | — |
| `artifacts` | `array<object>` | sì | items 1–∞ |
| `summary` | `string` | sì | length 0–1200 |
| `openQuestions` | `array<string>` | no | — |
| `blockedBy` | `array<string>` | no | — |
| `tokensSpent` | `integer` | no | — |
| `task` | `string` | no | pattern `^(?!.*\.\.)(?!.*\.(?:[Ll][Oo][Cc][Kk])?$)(?![Hh][Ee][Aa][Dd]$)(?!(?:[Cc][Oo][Nn]\|[Pp][Rr][Nn]\|[Aa][Uu][Xx]\|[Nn][Uu][Ll]\|(?:[Cc][Oo][Mm]\|[Ll][Pp][Tt])[0-9])(?:\.\|$))[A-Za-z0-9][A-Za-z0-9._-]{0,62}$` |
| `run` | `string` | no | — |
| `round` | `integer` | no | 1–∞ |

### `pack.v2` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "pack.v2"` | sì | — |
| `pack` | `object` | sì | — |
| `controls` | `array<object>` | sì | — |
| `subdivisions` | `array<object>` | no | — |
| `data` | `object` | no | — |
| `changes` | `array<object>` | no | — |
| `rateTableSource` | `object` | no | — |

### `pack.v3` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "pack.v3"` | sì | — |
| `pack` | `object` | sì | — |
| `boundary` | `object` | sì | — |
| `stack` | `object` | no | — |
| `scale` | `object` | no | — |
| `questions` | `array<object>` | no | items 1–∞ |
| `references` | `array<object>` | no | — |
| `pendingStandards` | `array<object>` | no | — |
| `records` | `array<object>` | no | items 1–∞ |

### `pack.v4` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "pack.v4"` | sì | — |
| `pack` | `object` | sì | — |
| `controls` | `array<object>` | sì | — |
| `subdivisions` | `array<object>` | no | — |
| `data` | `object` | no | — |
| `changes` | `array<object>` | no | — |
| `rateTableSource` | `object` | no | — |

### `pack.v6` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "pack.v6"` | sì | — |
| `pack` | `object` | sì | — |
| `boundary` | `object` | sì | — |
| `stack` | `object` | sì | — |

### `plan.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "plan.v1"` | sì | — |
| `producedBy` | `string` | sì | — |
| `goal` | `string` | sì | — |
| `waves` | `array<object>` | sì | items 1–∞ |
| `rollback` | `string` | no | — |
| `outOfScope` | `array<string>` | no | — |

### `plan.v2` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "plan.v2"` | sì | — |
| `producedBy` | `string` | sì | — |
| `goal` | `string` | sì | length 1–∞ |
| `spec` | `array<string>` | no | — |
| `globalConstraints` | `array<string>` | no | — |
| `reviewFocus` | `array<object>` | no | items 0–5 |
| `reuseSearch` | `array<object>` | sì | items 1–∞ |
| `tasks` | `array<object>` | sì | items 1–∞ |
| `closingChecks` | `array<object>` | no | — |
| `rollback` | `string` | no | — |
| `outOfScope` | `array<string>` | no | — |

### `receipt.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "receipt.v1"` | sì | — |
| `producedBy` | `string` | sì | length 1–∞ |
| `createdAt` | `string` | sì | format date-time |
| `event` | `string` | sì | `Stop` \| `SubagentStop` \| `replay` |
| `taskId` | `string\|null` | sì | — |
| `agent` | `string\|null` | sì | — |
| `session` | `string\|null` | sì | — |
| `state` | `string` | sì | `completed` \| `verified` \| `partly` \| `accepted` \| `blocked` \| `not-verified` |
| `reason` | `string\|null` | sì | length 0–2000 |
| `claim` | `object` | sì | — |
| `git` | `object` | sì | — |
| `lastEdit` | `object\|null` | sì | — |
| `commands` | `array<object>` | sì | — |
| `acceptance` | `object` | no | — |
| `testOrder` | `object` | sì | — |
| `failFirst` | `object` | sì | — |
| `defects` | `array<object>` | sì | — |
| `limitations` | `array<string>` | sì | — |
| `acceptedBy` | `string\|null` | sì | — |
| `blocks` | `integer` | no | 0–∞ |
| `turn` | `string\|null` | no | — |
| `turnStart` | `string\|null` | no | length 0–100 |

### `requirement.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "requirement.v1"` | sì | — |
| `producedBy` | `string` | sì | — |
| `id` | `string` | sì | — |
| `kind` | `string` | sì | `functional` \| `non-functional` \| `constraint` \| `regulatory` |
| `title` | `string` | sì | length 0–120 |
| `userStory` | `string` | no | — |
| `acceptanceCriteria` | `array<object>` | sì | items 1–∞ |
| `priority` | `string` | sì | `must` \| `should` \| `could` \| `wont` |
| `tracesTo` | `array<string>` | no | — |
| `owner` | `string` | no | — |

### `review.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "review.v1"` | sì | — |
| `producedBy` | `string` | sì | — |
| `target` | `string` | sì | — |
| `dimension` | `string` | sì | — |
| `verdict` | `string` | sì | `pass` \| `pass-with-comments` \| `block` |
| `findings` | `array<$ref finding.v1>` | sì | — |
| `metrics` | `object` | no | — |
| `summary` | `string` | sì | length 0–900 |

### `review.v2` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "review.v2"` | sì | — |
| `producedBy` | `string` | sì | — |
| `author` | `object` | sì | — |
| `target` | `string` | sì | length 1–∞ |
| `base` | `string` | sì | pattern `^[0-9a-f]{7,64}$` |
| `head` | `string` | sì | pattern `^[0-9a-f]{7,64}$` |
| `dimension` | `string` | sì | length 1–∞ |
| `mergeVerdict` | `string` | sì | `ready` \| `ready-with-fixes` \| `not-ready` |
| `findings` | `array<$ref finding.v1>` | sì | — |
| `declinedToJudge` | `array<object>` | sì | — |
| `dispositions` | `object` | no | — |
| `summary` | `string` | sì | length 0–900 |

### `risk.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "risk.v1"` | sì | — |
| `producedBy` | `string` | sì | — |
| `id` | `string` | sì | — |
| `title` | `string` | sì | length 0–120 |
| `category` | `string` | sì | `technical` \| `schedule` \| `cost` \| `security` \| `compliance` \| `operational` \| `vendor` \| `people` |
| `probability` | `number` | sì | 0–1 |
| `impactEur` | `number` | sì | 0–∞ |
| `exposureEur` | `number` | no | 0–∞ |
| `detection` | `string` | no | — |
| `mitigation` | `string` | sì | — |
| `contingency` | `string` | no | — |
| `owner` | `string` | sì | — |
| `reviewBy` | `string` | no | format date |
| `status` | `string` | sì | `open` \| `mitigating` \| `accepted` \| `closed` |

### `signal.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "signal.v1"` | sì | — |
| `producedBy` | `string` | sì | length 1–120 |
| `id` | `string` | sì | pattern `^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$` |
| `domain` | `string` | sì | pattern `^[a-z0-9][a-z0-9-]{0,79}$` |
| `suggestedOwner` | `string` | sì | pattern `^[a-z0-9][a-z0-9-]{0,79}(:[a-z0-9][a-z0-9-]{0,79})?$` |
| `claim` | `string` | sì | length 1–300 |
| `basis` | `string` | sì | `observed` \| `inferred` \| `analogy` |
| `evidence` | `array<object>` | sì | items 0–10 |
| `asksFor` | `string` | sì | pattern `\?$`; length 2–300 |
| `urgency` | `string` | sì | `blocking` \| `before-release` \| `informational` |
| `trigger` | `string` | sì | length 1–300 |
| `disposition` | `object` | no | — |

### `strike.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "strike.v1"` | sì | — |
| `producedBy` | `string` | sì | length 1–120 |
| `agent` | `string` | no | pattern `^[a-z0-9][a-z0-9-]*$`; length 0–80 |
| `effort` | `any` | no | `low` \| `medium` \| `high` \| `xhigh` \| `max` |
| `mode` | `any` | sì | `skip` \| `scan` |
| `class` | `any` | sì | `clear` \| `complicated` \| `complex` \| `chaotic` \| `unsure` |
| `why` | `string` | sì | length 1–300 |
| `reframe` | `string` | no | length 1–600 |
| `angles` | `array<object>` | no | items 0–6 |
| `chosen` | `integer` | no | 0–∞ |
| `rejected` | `array<object>` | no | items 0–6 |
| `invertChecks` | `array<object>` | no | items 0–5 |
| `reScans` | `integer` | no | 0–1 |

### `task-proofs.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "task-proofs.v1"` | sì | — |
| `producedBy` | `string` | sì | length 1–100 |
| `task` | `string` | sì | length 0–63 |
| `analysis` | `object` | sì | — |
| `conditions` | `array<object>` | sì | items 1–999 |

### `task-rules.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "task-rules.v1"` | sì | — |
| `members` | `array<object>` | sì | items 0–500 |
| `approvers` | `object` | sì | — |
| `automatic` | `object` | no | — |
| `limits` | `object` | no | — |
| `analysisLanguage` | `any` | no | `en` \| `it` |

### `task-team.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "task-team.v1"` | sì | — |
| `task` | `string` | sì | length 0–63 |
| `analysis` | `string` | sì | pattern `^sha256:[a-f0-9]{64}$` |
| `changes` | `array<object>` | sì | items 0–100 |

### `tenant.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "tenant.v1"` | sì | — |
| `tenant` | `string` | sì | pattern `^[a-z0-9][a-z0-9-]{0,62}$` |
| `tracker` | `object` | no | — |
| `chat` | `array<object>` | no | items 0–10 |
| `forge` | `object` | no | — |
| `ci` | `object` | no | — |
| `components` | `array<object>` | sì | items 1–50 |
| `endToEnd` | `object` | no | — |
| `environments` | `array<$ref environment.v1>` | sì | items 0–50 |
| `notUsed` | `array<object>` | no | items 0–3 |
| `limits` | `object` | no | — |
| `tasks` | `object` | no | — |
| `stateLabels` | `array<object>` | no | items 0–60 |
| `extra` | `object` | no | — |

### `tenant.v2` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "tenant.v2"` | sì | — |
| `tenant` | `string` | sì | pattern `^[a-z0-9][a-z0-9-]{0,62}$` |
| `tracker` | `object` | no | — |
| `chat` | `array<object>` | no | items 0–10 |
| `forge` | `object` | no | — |
| `ci` | `object` | no | — |
| `components` | `array<object>` | sì | items 1–50 |
| `endToEnd` | `object` | no | — |
| `environments` | `array<$ref environment.v1>` | sì | items 0–50 |
| `notUsed` | `array<object>` | no | items 0–3 |
| `limits` | `object` | no | — |
| `tasks` | `object` | no | — |
| `stateLabels` | `array<object>` | no | items 0–60 |
| `extra` | `object` | no | — |
| `branches` | `object` | no | — |
| `oneEnvironment` | `const true` | no | — |
| `reconciliations` | `array<object>` | no | items 0–200 |
| `confirmations` | `array<object>` | no | items 0–200 |

### `test-authorization.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "test-authorization.v1"` | sì | — |
| `producedBy` | `string` | sì | length 1–∞ |
| `authorizationId` | `string` | sì | length 1–∞ |
| `client` | `string` | sì | length 1–∞ |
| `authorizer` | `object` | sì | — |
| `signedDocument` | `object` | sì | — |
| `signedOn` | `string` | sì | format date |
| `window` | `object` | sì | — |
| `inScope` | `array<string>` | sì | items 1–∞ |
| `exclude` | `array<string>` | sì | — |
| `addresses` | `object` | no | — |
| `allowedActivities` | `array<string>` | sì | items 1–∞; items: `network-scanning` \| `web-scanning` \| `credential-testing` \| `exploitation` \| `wireless-testing` \| `post-exploitation` |
| `prohibited` | `string` | no | — |
| `haltingCriteria` | `string` | sì | length 1–∞ |
| `contacts` | `array<object>` | sì | items 3–∞ |
| `testers` | `array<string>` | no | — |
| `thirdPartyNotices` | `array<object>` | sì | — |
| `dataHandling` | `string` | sì | length 1–∞ |
| `state` | `string` | sì | `in-force` \| `ended` \| `withdrawn` |
| `withdrawnOn` | `string` | no | format date |

### `tracker-item.v1` campi

proprietà aggiuntive rifiutate.

| Campo | Tipo | Obbligatorio | Vincoli |
|---|---|---|---|
| `schema` | `const "tracker-item.v1"` | sì | — |
| `producedBy` | `string` | sì | — |
| `provider` | `string` | sì | `github` \| `jira` \| `linear` \| `gitlab` |
| `sourceId` | `string` | sì | — |
| `sourceUrl` | `string` | no | — |
| `title` | `string` | sì | length 0–200 |
| `type` | `string` | sì | `epic` \| `story` \| `task` \| `bug` \| `spike` \| `chore` \| `unmapped` |
| `nativeType` | `string` | no | — |
| `state` | `string` | sì | `triage` \| `ready` \| `in-progress` \| `in-review` \| `blocked` \| `done` \| `cancelled` \| `unmapped` |
| `nativeState` | `string` | sì | — |
| `assignees` | `array<string>` | no | — |
| `labels` | `array<string>` | no | — |
| `estimate` | `object` | no | — |
| `parent` | `string` | no | — |
| `sprint` | `object` | no | — |
| `createdAt` | `string` | no | format date-time |
| `updatedAt` | `string` | no | format date-time |
| `closedAt` | `string` | no | format date-time |
| `flow` | `object` | no | — |
| `blockedBy` | `array<string>` | no | — |
| `tracesTo` | `array<string>` | no | — |
<!-- /gen:fields -->

## Cosa verifica il validatore

Il validatore in `lib/emberdoor.mjs` implementa un sottoinsieme di JSON Schema 2020-12. **Rifiuta uno schema che
usa qualunque altra parola chiave** (`oneOf`, `allOf`, `not`, `uniqueItems`, `if`, `items` in forma di tupla e
così via) invece di ignorarla, così un contratto non può mai validare più di quanto dichiara. È implementato solo
`additionalProperties: false`, non un sottoschema.

<!-- gen:keywords -->
16 parole chiave: `$ref`, `type`, `const`, `enum`, `required`, `properties`, `additionalProperties`, `items`, `minItems`, `maxItems`, `minLength`, `maxLength`, `pattern`, `format`, `minimum`, `maximum`.
<!-- /gen:keywords -->

<!-- gen:formats -->
Formati verificati: `date`, `date-time`, `uri`. Un `format` che non è in questo elenco non viene verificato.
<!-- /gen:formats -->

Una `date`, `date-time` o `uri` malformata viene quindi rifiutata con `is not a valid <format>`. `date` richiede
`YYYY-MM-DD` e una data interpretabile; `uri` richiede solo uno schema seguito da due punti.

## Limiti

- `plan.v1.gate` e `review.v1.metrics` sono oggetti liberi. Il loro contenuto è una convenzione fra agenti, non
  una struttura validata.
- Le regole fra più campi non sono esprimibili. `strike.v1` tiene le sue in `lib/strike.mjs` `strikeProblems()`, `signal.v1` in `lib/signals.mjs`.
- `emberdoor validate` esce con `1` sia per un artefatto non valido sia per un file che non riesce a leggere; il
  messaggio (`INVALID against <id>:` oppure `Cannot read <path>: ...`) li distingue.
