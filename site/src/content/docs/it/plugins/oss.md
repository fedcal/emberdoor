---
title: emberdoor-oss
description: Governance open source — diritti di decisione, processo RFC, triage delle issue, versionamento semantico, comunicazione dei rilasci e disclosure coordinata.
sidebar:
  order: 9
last_reviewed: "2026-12-08"
---

`emberdoor-oss` serve a chi mantiene un progetto open source e vuole che la metà non di codice sia decisa e registrata: chi decide, come una proposta diventa una decisione, come una casella di issue diventa un elenco di azioni, come un numero di versione segue il diff reale e come si gestisce una segnalazione di sicurezza privata. Contiene 4 agenti e 5 skill.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-oss@emberdoor
/plugin enable emberdoor-oss@emberdoor
```
<!-- gen:enable:end -->

## Quando installarlo

- Un progetto sta per diventare pubblico e non ha CONTRIBUTING, CODE_OF_CONDUCT, SECURITY né GOVERNANCE.
- Nessuno sa dire chi decide o quando una modifica richiede una RFC.
- Le issue arrivano più in fretta di quanto vengano esaminate.
- Le versioni si scelgono per intenzione invece che per ciò che è cambiato.
- Arriva privatamente una segnalazione di sicurezza e non esiste un processo di disclosure.

## Scegliere l'agente

| Se la domanda è… | Usa | Non |
|---|---|---|
| chi decide, come entrano e escono i maintainer, CLA vs DCO, bus factor | `governance-architect` (`adr.v1`, `risk.v1`) | `community-manager` |
| il funnel dei contributori: good-first-issue, tempi di risposta, procedura del Codice di condotta | `community-manager` | `governance-architect` (diritti di decisione) |
| su quali issue e pull request aperte agire e come | `issue-triager` (un `finding.v1` per voce, riepilogo `review.v1`, comandi `gh` esatti) | `community-manager` |
| numero di versione, changelog, guida alla migrazione, deprecazioni, testo dell'advisory | `release-communicator` | `issue-triager`; non conduce la fase privata di una disclosure |

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `community-manager` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `governance-architect` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `issue-triager` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `release-communicator` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `community-manager` | Use to design and repair the contributor funnel — good-first-issue curation that is genuinely completable, publicly stated response-time expectations, review etiquette, recognition, Code of Conduct enforcement as a written procedure with named handlers, and maintainer burnout controls. Measures the funnel with CHAOSS metrics computed from real repository data. Do not use for deciding governance rights, triaging a specific issue's technical validity, or writing release notes. | `plan.v1` → `.emberdoor/blackboard/<wave>/community-manager.json` |
| `governance-architect` | Use when an open source project must decide who decides — BDFL vs maintainer council vs consensus, when a change requires an RFC, how maintainers are onboarded and removed, how conflicts are resolved, CLA vs DCO, and who takes over when the lead disappears. Sizes governance to measured project scale (contributor count, bus factor, dependent count) instead of copying a foundation charter. Emits adr.v1 plus a bus-factor risk.v1. Do not use for triaging issues, writing release notes, or drafting the day-to-day CONTRIBUTING guide. | `adr.v1` → `.emberdoor/blackboard/<wave>/governance-architect.json` |
| `issue-triager` | Use to triage open issues and pull requests as a repeatable protocol — reproducibility check, label taxonomy, severity separated from priority, duplicate detection, converting a vague report into an actionable one, closing politely with a stated reason, and a stale policy with humane windows. Emits one finding.v1 per item plus a review.v1 roll-up and exact gh commands to apply. Do not use to design governance, curate the contributor funnel, or write release notes. | `review.v1` → `.emberdoor/blackboard/<wave>/issue-triager.json` |
| `release-communicator` | Use to decide and communicate a release — SemVer 2.0.0 applied to the real diff including behavioural and performance regressions, a changelog written for humans from Conventional Commits, upgrade and migration guides, deprecation notices with dated timelines, and security advisories published as GHSA. Reads the actual diff and tags, never the author's stated intent. Do not use to triage issues, design governance, or run the private phase of a vulnerability disclosure. | `handoff.v1` → `.emberdoor/blackboard/<wave>/release-communicator.json` |
<!-- gen:agents:end -->

## Skill e sottocomandi

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `bootstrap-oss` | `/emberdoor-oss:bootstrap-oss [repo-path] [--band B0\|B1\|B2\|B3] [--dry-run]` | `/emberdoor-oss:bootstrap-oss . --band B1 --dry-run` |
| `rfc` | `/emberdoor-oss:rfc <new\|discuss\|decide\|record> [rfc-number-or-slug]` | `/emberdoor-oss:rfc new retry-budget` |
| `security-advisory` | `/emberdoor-oss:security-advisory <intake\|score\|plan\|publish> [report-id]` | `/emberdoor-oss:security-advisory intake report-2026-014` |
| `triage-inbox` | `/emberdoor-oss:triage-inbox [--limit 100] [--since 30d] [--apply\|--dry-run] [--only issues\|prs]` | `/emberdoor-oss:triage-inbox --limit 50 --since 30d --dry-run --only issues` |
| `version-bump` | `/emberdoor-oss:version-bump [--from <tag>] [--to HEAD] [--write-changelog]` | `/emberdoor-oss:version-bump --from v0.2.8 --to HEAD --write-changelog` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `bootstrap-oss` | Use when a repository is going public, when its community files are missing or stale, or when an audit reports a governance gap. Not for triaging issues or cutting a release. | repository state -> tailored community health files |
| `rfc` | Use when a change needs a major release, adds a dependency, changes a format or a default, or is too large to review as a pull request. Not for bug fixes, docs or refactors with no observable change. | proposal -> accepted/rejected RFC + adr.v1 + fact.v1 |
| `security-advisory` | Use when a vulnerability is reported privately, when one is found internally, or when a public issue turns out to contain an undisclosed flaw. Not for routine bug triage or for publishing a normal release. | private vulnerability report -> fix, GHSA advisory, credited disclosure |
| `triage-inbox` | Use for a backlog sweep, a triage rota shift, or before a release when the inbox must be cleared. Not for fixing the bugs, reviewing code, or changing policy. | open issues + PRs -> review.v1 + prioritised action script |
| `version-bump` | Use before tagging a release, when reviewing whether a change is breaking, or when a release-please style bot proposes a version you do not trust. Not for publishing, tagging or signing artifacts. | git diff -> version decision (review.v1) + CHANGELOG + migration guide |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `bootstrap-oss` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `rfc` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `security-advisory` | `sonnet` | `medium` | solo tu | tutti gli strumenti |  | no |
| `triage-inbox` | `sonnet` | `medium` | tu o Claude | Strumenti vietati: `Edit` |  | no |
| `version-bump` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

Due skill prendono un sottocomando come primo argomento: <!-- count-exempt -->

| Skill | Sottocomandi | Forma |
|---|---|---|
| `rfc` | `new`, `discuss`, `decide`, `record` | `/emberdoor-oss:rfc <new\|discuss\|decide\|record> [rfc-number-or-slug]` |
| `security-advisory` | `intake`, `score`, `plan`, `publish` | `/emberdoor-oss:security-advisory <intake\|score\|plan\|publish> [report-id]` |

`security-advisory` dichiara `disable-model-invocation: true`: lo digita una persona e il modello non avvia mai una disclosure di sua iniziativa.

## Esempio 1: ricavare la prossima versione dal diff

```text title="Prompt di Claude Code"
/emberdoor-oss:version-bump --from v1.4.0 --to HEAD --write-changelog
```

La skill usa il modello `sonnet`. Passi:

1. Stabilire il tag di partenza.
2. Fare il diff della superficie pubblica, non dei messaggi di commit.
3. Classificare ogni modifica: la deriva di comportamento (validazione, default, ordinamento, tipi di errore) si legge dal diff, non si presume.
4. Decidere la versione: una modifica incompatibile dà MAJOR (MINOR finché `0.y.z`), altrimenti una funzionalità dà MINOR, altrimenti una correzione dà PATCH, altrimenti nessun rilascio. Riporta sia la versione implicata dai Conventional Commits sia quella implicata dal diff; quando differiscono vince il diff e i commit etichettati male vengono nominati.
5. Scrivere il changelog (`--write-changelog`).
6. Per un major, scrivere le note di migrazione.
7. Emettere il contratto.

Output: un `review.v1` con `dimension: "semver"` e `target: "v1.4.0..HEAD"` in `.emberdoor/blackboard/<wave>/version-bump.json`, un `finding.v1` per ogni modifica classificata (`critical` per una rottura silenziosa, `high` per una rottura esplicita, `medium` per deriva di comportamento) e `metrics` `{ previous, proposedFromDiff, proposedFromCommits, breaking, features, fixes, mislabelledCommits }`. `verdict` è `block` quando una modifica incompatibile non ha una sezione di migrazione. Poi la skill passa il lavoro a `release-communicator`.

## Esempio 2: valutare una segnalazione di vulnerabilità privata

```text title="Prompt di Claude Code"
/emberdoor-oss:security-advisory score SA-2026-001
```

La skill usa il modello `sonnet`. Quattro regole non si piegano: nulla di rilevante per la sicurezza entra in un canale pubblico prima della pubblicazione (nessuna issue, titolo di PR, messaggio di commit, nome di test o di branch); chi segnala è un collaboratore; un advisory non si pubblica prima che la release corretta sia scaricabile; lo stato del repository non si inventa. Le fasi sono: intake, riproduzione e determinazione dell'impatto, punteggio CVSS, piano di correzione e backport, embargo, pubblicazione, riconoscimenti e chiusura. Il punteggio produce un vettore e una motivazione che rivedi prima della pubblicazione. Gli appunti privati vanno in `.emberdoor/scratch/<session>/advisory-<id>.md`.

La pubblicazione non la fa mai il modello: la skill scrive i comandi, comprese le chiamate `gh` che completano il GHSA e richiedono un CVE, in `.emberdoor/blackboard/release/publish.sh` perché li esegua una persona, e ti chiede di verificare la fascia derivata da GitHub invece di darla per scontata.

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Hook e gate che toccano il lavoro di questo plugin

Questo plugin non registra hook. `emberdoor-core` agisce così ([riferimento hook](/it/reference/hooks/)): `guard-bash` valuta ogni comando `gh`, quindi un force push o una riscrittura della cronologia in un passo di rilascio viene bloccato; `guard-write` chiede conferma prima di scrivere su un percorso di `protectedPaths`; `validate-contract` controlla gli artefatti `review.v1` e `adr.v1`.

## Configurazione

Nessuna chiave è specifica di questo plugin. Segue `enforcement`, `protectedPaths`, `secretScan` e `handoffSummaryTokenBudget` ([riferimento configurazione](/it/reference/configuration/)). Il profilo `oss-library` lo abilita.

## Che cosa contiene

Tredici template di governance in `templates/` (contati dalla directory: dieci file di primo livello e tre sotto `ISSUE_TEMPLATE/`, più `labels.json`), usati da `bootstrap-oss`:

| File | Scopo |
|---|---|
| `README.md` | scheletro del README del progetto |
| `CONTRIBUTING.md` | flusso di contribuzione |
| `CODE_OF_CONDUCT.md` | politica di condotta |
| `SECURITY.md` | canale di segnalazione e versioni supportate |
| `GOVERNANCE.md` | diritti di decisione e ciclo di vita dei maintainer |
| `SUPPORT.md` | dove chiedere che cosa |
| `MAINTAINERS.md` | chi è responsabile di che cosa |
| `CODEOWNERS` | instradamento delle revisioni |
| `FUNDING.yml` | metadati di finanziamento |
| `PULL_REQUEST_TEMPLATE.md` | checklist per le PR |
| `ISSUE_TEMPLATE/bug_report.yml` | raccolta strutturata dei bug |
| `ISSUE_TEMPLATE/feature_request.yml` | raccolta strutturata delle proposte |
| `ISSUE_TEMPLATE/config.yml` | configurazione del selettore di issue |

`templates/labels.json` è la tassonomia di label da cui parte `triage-inbox`. La skill `emberdoor-pmo:github-setup` ha un proprio `labels.json`, diverso (per esempio `type:feat` dove questo ha `type:feature`). Scegline uno prima di usarle entrambe sullo stesso repository.

## Limiti

- Solo GitHub. Template di issue, advisory GHSA, Projects v2 e ruleset non hanno qui un equivalente GitLab o Codeberg. Senza `gh` autenticato, `triage-inbox`, `version-bump` e `security-advisory` descrivono le azioni invece di applicarle.
- Il punteggio CVSS è un giudizio strutturato, non una consultazione. `security-advisory score` produce un vettore e una motivazione da rivedere.
- Non esegue i rilasci in CI: `release-engineer` in `emberdoor-ops` rilascia la versione che questo plugin decide e comunica.
- Non conduce la fase privata di una disclosure oltre le fasi della skill e non pubblica mai.
- I template sono punti di partenza, non artefatti di conformità. Un progetto con obblighi normativi esegue anche `emberdoor-legal`.
- Su un progetto interno a codice chiuso la maggior parte non si applica.
