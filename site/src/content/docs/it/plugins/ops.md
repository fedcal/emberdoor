---
title: emberdoor-ops
description: Pipeline GitHub Actions, container, Kubernetes, Terraform/OpenTofu, target cloud e PaaS, release engineering.
sidebar:
  order: 5
last_reviewed: "2026-12-08"
---

`emberdoor-ops` copre tutto ciò che sta fra il merge di un commit e un sistema in esecuzione: la pipeline,
l'immagine, il cluster, il codice dell'infrastruttura, il target di deployment e il treno dei
rilasci.

Quattro dei suoi sei agenti dichiarano `isolation: worktree` (la colonna Note qui sotto li
elenca), perché scrivono file mentre altri agenti potrebbero a loro volta scrivere file.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-ops@emberdoor
/plugin enable emberdoor-ops@emberdoor
```
<!-- gen:enable:end -->

## Quando installarlo

- Il repository non ha CI, oppure il feedback sulle PR è così lento che la gente smette di
  leggerlo.
- Il workflow usa segreti cloud di lunga durata o action di terze parti non fissate a un digest.
- Le immagini sono grandi, lente da costruire, o uno scanner segnala vulnerabilità e nessuno sa
  quali contino davvero.
- I pod vengono terminati per OOM o rallentati dal throttling della CPU, oppure le probe causano
  tempeste di riavvii e 502 durante i deploy.
- Il codice dell'infrastruttura è cresciuto per copia-incolla fra ambienti e va in deriva in
  silenzio.

## Quando non usarlo

- Non installarlo per "avere Kubernetes". `cloud-architect` esiste anche per dissuaderti da
  Kubernetes quando un target PaaS basta; installare questo plugin non ti impegna a un cluster.
- Non decide l'architettura applicativa — quello è `emberdoor-dev`.
- Non fissa gli SLO e non progetta gli allarmi. Lo fanno `sre-planner` e `observability-engineer`
  in `emberdoor-quality`.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `cloud-architect` | `opus` | `high` | 70 | tutti gli strumenti tranne `Write`, `Edit` |  |
| `container-engineer` | `sonnet` | `medium` | 60 | tutti gli strumenti | isolation: worktree |
| `iac-engineer` | `opus` | `high` | 80 | tutti gli strumenti | isolation: worktree |
| `kubernetes-engineer` | `opus` | `high` | 80 | tutti gli strumenti | isolation: worktree |
| `pipeline-engineer` | `sonnet` | `medium` | 60 | tutti gli strumenti | isolation: worktree |
| `release-engineer` | `sonnet` | `medium` | 60 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `cloud-architect` | Use before building infrastructure, when a team assumes Kubernetes by default, when comparing managed services, or when someone needs the cost shape and the exit cost of a choice stated honestly. | `adr.v1` → `.emberdoor/blackboard/<wave>/cloud-architect.json` |
| `container-engineer` | Use when a Dockerfile is missing, when images are large or slow to build, when a scanner reports vulnerabilities and nobody knows which ones matter, when a container runs as root, or when a service ignores SIGTERM and drops connections on redeploy. | `review.v1` → `.emberdoor/blackboard/<wave>/container-engineer.json` |
| `iac-engineer` | Use when infrastructure code needs module boundaries, remote state and locking, environment separation without copy-paste, drift detection, plan review discipline, policy-as-code, or when deciding which apply operations are safe to automate and which must never be. | `risk.v1` → `.emberdoor/blackboard/<wave>/iac-engineer.json` |
| `kubernetes-engineer` | Use when sizing requests and limits, when pods are OOMKilled or CPU-throttled, when probes cause restart storms or 502s during deploys, when node drains hang, when choosing between rolling update, blue-green and canary, or when a rollback needs to be designed and rehearsed. | `adr.v1` → `.emberdoor/blackboard/<wave>/kubernetes-engineer.json` |
| `pipeline-engineer` | Use when a repository has no CI, when PR feedback is slow, when the workflow uses long-lived cloud secrets or unpinned third-party actions, or when build artefacts and SBOMs need to be published and attested. | `plan.v1` → `.emberdoor/blackboard/<wave>/pipeline-engineer.json` |
| `release-engineer` | Use for version decisions under SemVer, conventional-commit changelogs, tagging, promoting a single artefact across environments by digest, using feature flags to decouple deploy from release, and coordinating a multi-service release with version-skew handling. | `handoff.v1` → `.emberdoor/blackboard/<wave>/release-engineer.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `containerise` | `/emberdoor-ops:containerise [--stack node\|angular\|java\|python] [--registry <host>] [--no-compose]` | `/emberdoor-ops:containerise --stack node --registry ghcr.io` |
| `deploy-strategy` | `/emberdoor-ops:deploy-strategy [service] [--strategy rolling\|blue-green\|canary] [--dry-run]` | `/emberdoor-ops:deploy-strategy orders-service --strategy canary --dry-run` |
| `provision-environment` | `/emberdoor-ops:provision-environment [env-name] [--cloud aws\|azure\|gcp] [--layer network\|data\|platform\|apps] [--plan-only]` | `/emberdoor-ops:provision-environment staging --cloud aws --layer network --plan-only` |
| `release` | `/emberdoor-ops:release [--bump auto\|major\|minor\|patch] [--promote <env>] [--dry-run]` | `/emberdoor-ops:release --bump auto --promote staging --dry-run` |
| `scaffold-pipeline` | `/emberdoor-ops:scaffold-pipeline [--type node\|angular\|maven\|gradle\|container] [--deploy k8s\|paas\|none] [--dry-run]` | `/emberdoor-ops:scaffold-pipeline --type node --deploy none --dry-run` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `containerise` | Use when a project needs its first container, when an image is oversized or slow to build, when it runs as root, or when SIGTERM handling and local dev parity need fixing. | repository -> Dockerfile + .dockerignore + compose.dev.yaml + review.v1 |
| `deploy-strategy` | Use before the first production deploy, after a bad rollout, when adopting progressive delivery, or when nobody can state how a rollback happens. | service + measurements -> manifests + .emberdoor/runbooks/rollback-<service>.md + adr.v1 |
| `provision-environment` | Use when adding staging or production, splitting a shared account, moving from local state to remote, or replacing long-lived cloud keys with OIDC federation. | environment request -> IaC root module + backend + identity + risk.v1 |
| `release` | Use when cutting a release, promoting a build between environments, or coordinating a multi-service release with version skew. | commit range -> version + CHANGELOG + tag + artefacts + handoff.v1 |
| `scaffold-pipeline` | Use when a repository has no CI, when CI covers only tests, or when an existing pipeline needs OIDC, SHA-pinned actions and least-privilege permissions. | repository -> .github/workflows/*.yml + plan.v1 |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `containerise` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `deploy-strategy` | `opus` | `high` | tu o Claude | tutti gli strumenti |  | no |
| `provision-environment` | `opus` | `high` | tu o Claude | tutti gli strumenti |  | no |
| `release` | `sonnet` | `medium` | solo tu | tutti gli strumenti |  | no |
| `scaffold-pipeline` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Spostare un sistema in uso

`/emberdoor-ops:plan-cutover` divide lo spostamento in fasi che si possono annullare una per una, e prova il passaggio prima del giorno.

```bash
node <plugin>/scripts/check-cutover.mjs migration.json
```

Trova una fase senza ritorno, dati spostati che nessuno confronta, una prova che ha saltato il ritorno indietro e una più vecchia di
`migration.rehearsal.maxAgeDays`, che scegli tu e non ha un valore predefinito. Una prova non incontra il traffico reale.

`node <plugin>/scripts/check-paved-path.mjs --provider <cartella> --consumer <cartella>` controlla che un repository usi ancora i tuoi file
condivisi di pipeline e container identici byte per byte, o dica perché no.

`node <plugin>/scripts/check-target-choice.mjs <file adr.v1>` legge la scelta consegnata da `cloud-architect`: tre destinazioni, che cosa fa
crescere il costo di ognuna, nessuna cifra in denaro senza la sua pagina e il giorno di lettura, e quanto costerebbe andarsene. Non dice se la scelta è buona.

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Template di deployment: cosa dipende dal tuo piano GitHub

I workflow copiati da `scaffold-pipeline` si comportano in modo diverso secondo il piano. Letto il
2026-12-24 nella documentazione GitHub e verificato con test sui template. **Non sono mai stati
eseguiti su GitHub.**

- **Deployment in attesa.** I gruppi di deploy e pubblicazione impostano `queue: max`, quindi
  un'esecuzione più recente non sostituisce quella in attesa. Possono attendere fino a 100
  esecuzioni per gruppo e quelle in più vengono annullate; l'ordine non è garantito, perciò
  controlla il digest prima di approvare; una persona può comunque annullare un'esecuzione;
  un'approvazione si attende al massimo 30 giorni.
  [Concorrenza](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency),
  [limiti](https://docs.github.com/en/actions/reference/limits). GitHub non documenta `queue` per
  Enterprise Server.
- **Attestazioni.** I repository privati e interni le hanno solo con GitHub Enterprise Cloud
  ([fonte](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations)).
  In quei repository imposta la variabile `ATTESTATIONS` a `enterprise-cloud` o `unavailable`; se
  manca, l'esecuzione si ferma. Con `unavailable` la pipeline compila, scansiona e distribuisce, e
  dichiara la provenienza **NOT PROVEN** (non dimostrata). Chiunque abbia accesso in scrittura può
  cambiare quella variabile tramite API, vale anche una variabile di organizzazione con lo stesso
  nome, e git non registra né l'una né l'altra.
- **Approvazione.** Con i piani Free, Pro e Team i revisori obbligatori esistono solo nei
  repository pubblici
  ([fonte](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)).
  Se l'ambiente non ne ha, si distribuisce da solo soltanto `staging` (l'elenco
  `UNATTENDED_ENVIRONMENTS`). Per la produzione una persona apre **Actions**, `deploy`, **Run
  workflow** e scrive in `confirm-digest` il digest da distribuire. Una chiamata da un altro
  workflow viene rifiutata, anche se quell'esecuzione l'ha avviata una persona. Non è una seconda
  revisione.
- **Un repository pubblico reso privato con il piano Free.** GitHub ignora allora le regole di
  protezione. Cancellale dall'ambiente: non è stato verificato se l'API le elenchi ancora, e in tal
  caso il workflow crederebbe che un revisore venga interpellato.

## Una sola build per più ambienti

Il template Node e Angular compila una volta, impacchetta il risultato in `app.tar` e ne registra
il digest. Il riferimento `runtime-settings.md` di `scaffold-pipeline` mostra il resto:

- Un'applicazione nel browser scarica `/config.json` prima di avviarsi; ogni ambiente serve la
  propria copia da fuori dell'artefatto. Un server Node legge `process.env` all'avvio ed esce se
  manca un valore.
- Mai in un file leggibile dal browser: client secret, chiavi o token che concedono qualcosa,
  password, stringhe di connessione, chiavi private, nomi di host interni.
- Dopo che i suoi smoke test sono passati, l'ambiente di accettazione scrive `release.json` con il
  digest, e un passo del job di produzione rifiuta qualsiasi altra build. Quel passo va aggiunto
  al tuo job di deploy: il template di deploy non lo include. Dimostra cosa sta eseguendo
  l'accettazione, non che una persona l'abbia approvato.

Mai eseguito su GitHub.

## Interazione con gli hook di guardia

`emberdoor-core` trasforma la scrittura su un percorso protetto in una richiesta di conferma
(`PreToolUse`, `ask`). I default che contano qui sono `.github/workflows/**`, `**/*.lock`,
`package-lock.json` e `db/migrations/**`; l'elenco completo è nel
[riferimento della configurazione](/it/reference/configuration/). Se `scaffold-pipeline`
scrive un workflow, quindi, si ferma a una richiesta di conferma ed è voluto: la tua CI che cambia
dev'essere una decisione. Approvala una volta, oppure togli il glob da `protectedPaths` in
`.emberdoor/config.json`.

`cloud-architect` è l'unico agente ops che non può scrivere file: dichiara
`disallowedTools: Write, Edit`, quindi il suo record di decisione torna tramite lo strumento
blackboard e nel repository non cambia nulla.

## Limiti

- Lo scaffolding delle pipeline è rivolto a **GitHub Actions**. Altri sistemi di CI non vengono
  generati.
- Il codice dell'infrastruttura è rivolto a Terraform e OpenTofu. CloudFormation, Pulumi e CDK no.
- Questi agenti scrivono configurazione; non detengono le tue credenziali cloud e non applicano
  nulla. `terraform apply`, `kubectl apply` e `docker push` restano da eseguire a te.
