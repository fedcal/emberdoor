---
title: emberdoor-ops
description: GitHub Actions pipelines, containers, Kubernetes, Terraform/OpenTofu, cloud and PaaS targets, release engineering.
sidebar:
  order: 5
last_reviewed: "2026-12-08"
---

`emberdoor-ops` covers everything between a merged commit and a running system: the pipeline, the
image, the cluster, the infrastructure code, the deployment target and the release train.

Four of its six agents declare `isolation: worktree` (the Notes column below lists them), because
they write files while other agents may also be writing files.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-ops@emberdoor
/plugin enable emberdoor-ops@emberdoor
```
<!-- gen:enable:end -->

## When to install it

- The repository has no CI, or PR feedback is slow enough that people stop reading it.
- The workflow uses long-lived cloud secrets or unpinned third-party actions.
- Images are large, slow to build, or a scanner reports vulnerabilities and nobody knows which
  ones matter.
- Pods are OOMKilled or CPU-throttled, or probes cause restart storms and 502s during deploys.
- Infrastructure code has grown by copy-paste across environments and drifts silently.

## When not to use it

- Do not install it to "get Kubernetes". `cloud-architect` exists partly to argue you out of
  Kubernetes when a PaaS target is sufficient; installing this plugin does not commit you to a
  cluster.
- It does not decide application architecture — that is `emberdoor-dev`.
- It does not set SLOs or design alerting. `sre-planner` and `observability-engineer` in
  `emberdoor-quality` do.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `cloud-architect` | `opus` | `high` | 70 | all tools except `Write`, `Edit` |  |
| `container-engineer` | `sonnet` | `medium` | 60 | all tools | isolation: worktree |
| `iac-engineer` | `opus` | `high` | 80 | all tools | isolation: worktree |
| `kubernetes-engineer` | `opus` | `high` | 80 | all tools | isolation: worktree |
| `pipeline-engineer` | `sonnet` | `medium` | 60 | all tools | isolation: worktree |
| `release-engineer` | `sonnet` | `medium` | 60 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `cloud-architect` | Use before building infrastructure, when a team assumes Kubernetes by default, when comparing managed services, or when someone needs the cost shape and the exit cost of a choice stated honestly. | `adr.v1` → `.emberdoor/blackboard/<wave>/cloud-architect.json` |
| `container-engineer` | Use when a Dockerfile is missing, when images are large or slow to build, when a scanner reports vulnerabilities and nobody knows which ones matter, when a container runs as root, or when a service ignores SIGTERM and drops connections on redeploy. | `review.v1` → `.emberdoor/blackboard/<wave>/container-engineer.json` |
| `iac-engineer` | Use when infrastructure code needs module boundaries, remote state and locking, environment separation without copy-paste, drift detection, plan review discipline, policy-as-code, or when deciding which apply operations are safe to automate and which must never be. | `risk.v1` → `.emberdoor/blackboard/<wave>/iac-engineer.json` |
| `kubernetes-engineer` | Use when sizing requests and limits, when pods are OOMKilled or CPU-throttled, when probes cause restart storms or 502s during deploys, when node drains hang, when choosing between rolling update, blue-green and canary, or when a rollback needs to be designed and rehearsed. | `adr.v1` → `.emberdoor/blackboard/<wave>/kubernetes-engineer.json` |
| `pipeline-engineer` | Use when a repository has no CI, when PR feedback is slow, when the workflow uses long-lived cloud secrets or unpinned third-party actions, or when build artefacts and SBOMs need to be published and attested. | `plan.v1` → `.emberdoor/blackboard/<wave>/pipeline-engineer.json` |
| `release-engineer` | Use for version decisions under SemVer, conventional-commit changelogs, tagging, promoting a single artefact across environments by digest, using feature flags to decouple deploy from release, and coordinating a multi-service release with version-skew handling. | `handoff.v1` → `.emberdoor/blackboard/<wave>/release-engineer.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `containerise` | `/emberdoor-ops:containerise [--stack node\|angular\|java\|python] [--registry <host>] [--no-compose]` | `/emberdoor-ops:containerise --stack node --registry ghcr.io` |
| `deploy-strategy` | `/emberdoor-ops:deploy-strategy [service] [--strategy rolling\|blue-green\|canary] [--dry-run]` | `/emberdoor-ops:deploy-strategy orders-service --strategy canary --dry-run` |
| `provision-environment` | `/emberdoor-ops:provision-environment [env-name] [--cloud aws\|azure\|gcp] [--layer network\|data\|platform\|apps] [--plan-only]` | `/emberdoor-ops:provision-environment staging --cloud aws --layer network --plan-only` |
| `release` | `/emberdoor-ops:release [--bump auto\|major\|minor\|patch] [--promote <env>] [--dry-run]` | `/emberdoor-ops:release --bump auto --promote staging --dry-run` |
| `scaffold-pipeline` | `/emberdoor-ops:scaffold-pipeline [--type node\|angular\|maven\|gradle\|container] [--deploy k8s\|paas\|none] [--dry-run]` | `/emberdoor-ops:scaffold-pipeline --type node --deploy none --dry-run` |

| Skill | Use it when | Input → output |
|---|---|---|
| `containerise` | Use when a project needs its first container, when an image is oversized or slow to build, when it runs as root, or when SIGTERM handling and local dev parity need fixing. | repository -> Dockerfile + .dockerignore + compose.dev.yaml + review.v1 |
| `deploy-strategy` | Use before the first production deploy, after a bad rollout, when adopting progressive delivery, or when nobody can state how a rollback happens. | service + measurements -> manifests + .emberdoor/runbooks/rollback-<service>.md + adr.v1 |
| `provision-environment` | Use when adding staging or production, splitting a shared account, moving from local state to remote, or replacing long-lived cloud keys with OIDC federation. | environment request -> IaC root module + backend + identity + risk.v1 |
| `release` | Use when cutting a release, promoting a build between environments, or coordinating a multi-service release with version skew. | commit range -> version + CHANGELOG + tag + artefacts + handoff.v1 |
| `scaffold-pipeline` | Use when a repository has no CI, when CI covers only tests, or when an existing pipeline needs OIDC, SHA-pinned actions and least-privilege permissions. | repository -> .github/workflows/*.yml + plan.v1 |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `containerise` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `deploy-strategy` | `opus` | `high` | you or Claude | all tools |  | no |
| `provision-environment` | `opus` | `high` | you or Claude | all tools |  | no |
| `release` | `sonnet` | `medium` | you only | all tools |  | no |
| `scaffold-pipeline` | `sonnet` | `medium` | you or Claude | all tools |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Move a live system

`/emberdoor-ops:plan-cutover` plans the move in waves that can each be undone, and rehearses the switch.

```bash
node <plugin>/scripts/check-cutover.mjs migration.json
```

It finds a wave with no way back, moved data that nobody reconciles, a rehearsal that skipped the rollback and one older than
`migration.rehearsal.maxAgeDays`, which you set and has no default. A rehearsal does not meet real traffic.

`node <plugin>/scripts/check-paved-path.mjs --provider <folder> --consumer <folder>` checks that a repository still uses your shared pipeline
and container files byte for byte, or says why not.

`node <plugin>/scripts/check-target-choice.mjs <adr.v1 file>` reads the choice that `cloud-architect` hands in: three targets, what drives
the cost of each, no amount of money without its page and the day it was read, and what leaving would cost. It does not say whether the choice is good.

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Deployment templates: what depends on your GitHub plan

The workflows `scaffold-pipeline` copies behave differently by plan. Read on 2026-12-24 in GitHub's
documentation and checked by tests on the templates. **They have never been run on GitHub.**

- **Waiting deployments.** Deploy and publish groups set `queue: max`, so a newer run does not
  replace one that is waiting. Up to 100 runs wait per group and the additional ones are
  cancelled; order is not guaranteed, so check the digest before you approve; a person can still
  cancel a run; an approval is waited on for at most 30 days.
  [Concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency),
  [limits](https://docs.github.com/en/actions/reference/limits). GitHub does not document `queue`
  for Enterprise Server.
- **Attestations.** Private and internal repositories have them only on GitHub Enterprise Cloud
  ([source](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations)).
  There, set the repository variable `ATTESTATIONS` to `enterprise-cloud` or `unavailable`; left
  unset, the run stops. With `unavailable` the pipeline builds, scans and deploys, and reports
  provenance as **NOT PROVEN**. Anyone with write access can change that variable through the API,
  an organisation variable of the same name applies too, and git records neither.
- **Approval.** On Free, Pro and Team, required reviewers exist only in public repositories
  ([source](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)).
  Where the environment has none, only `staging` deploys on its own (the
  `UNATTENDED_ENVIRONMENTS` list). For production, a person opens **Actions**, `deploy`, **Run
  workflow** and types the digest to deploy in `confirm-digest`. A call from another workflow is
  refused, also when a person started that run. This is not a second review.
- **A public repository made private on Free.** GitHub then ignores the protection rules. Delete
  them from the environment: whether the API still lists them was not checked, and if it does the
  workflow would believe a reviewer is asked.

## One build, several environments

The Node and Angular template builds once, packs the result into `app.tar` and records its
digest. The `runtime-settings.md` reference of `scaffold-pipeline` shows the rest:

- A browser application fetches `/config.json` before it starts; each environment serves its own
  copy from outside the artefact. A Node server reads `process.env` at startup and exits if a
  value is missing.
- Never in a file the browser can read: client secrets, keys or tokens that grant anything,
  passwords, connection strings, private keys, internal host names.
- Acceptance writes `release.json` with the digest after its smoke tests pass, and a step in the
  production job refuses any other build. You add that step to your deploy job: the deploy
  template does not include it. It shows what acceptance runs, not that a person approved it.

Never run on GitHub.

## Interaction with the guard hooks

`emberdoor-core` escalates a write to a protected path to a confirmation prompt (`PreToolUse`,
`ask`). The defaults that matter here are `.github/workflows/**`, `**/*.lock`,
`package-lock.json` and `db/migrations/**`; the full list is in the
[configuration reference](/en/reference/configuration/). `scaffold-pipeline` writing a
workflow therefore stops at a prompt, and that is intended: your CI changing should be a decision.
Approve it once, or remove the glob from `protectedPaths` in `.emberdoor/config.json`.

`cloud-architect` is the one ops agent that cannot write files: it declares
`disallowedTools: Write, Edit`, so its decision record comes back through the blackboard tool and
nothing in the repository changes.

## Limits

- Pipeline scaffolding targets **GitHub Actions**. Other CI systems are not generated.
- Infrastructure code targets Terraform and OpenTofu. CloudFormation, Pulumi and CDK are not.
- These agents write configuration; they do not hold your cloud credentials and do not apply
  anything. `terraform apply`, `kubectl apply` and `docker push` remain yours to run.
