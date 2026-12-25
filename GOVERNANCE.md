# Governance

Emberdoor has one maintainer, Federico Calò (`@fedcal`), who decides everything. The full page, with
the same content in more detail, is
[Governance](https://emberdoor.federicocalo.dev/en/project/governance/).

Changes reach `main` through a pull request with green checks. No second person has to approve one,
and the maintainer can merge before the checks end.

## What is not defined

- **Succession.** There is no succession plan and no second person with commit rights. The
  roadmap rates this as risk R1, "existential" (`ROADMAP.md` section 7).
- **A human-in-the-loop decision plan.** The maintainer will define one later. It does not exist
  yet, and no date is promised.

## How a decision is recorded

| Record | Where | Rule |
|---|---|---|
| D-numbers | `ROADMAP.md` section 7.2 | A superseded decision stays in the table, marked superseded. |
| ADRs | [`docs/adr/`](./docs/adr/README.md) | Never edited after acceptance, except the status line. A change is a new record that supersedes the old one. |
| Roadmap revisions | `ROADMAP.md` section 11 | Nothing is deleted or renumbered. |

The re-planning triggers (`T1` onwards) in `ROADMAP.md` section 8 say what reopens a decision.

## How to propose a change

Ask in [GitHub Discussions](https://github.com/fedcal/emberdoor/discussions), or open an
[issue](https://github.com/fedcal/emberdoor/issues/new/choose). The maintainer records an accepted
change as a D-number row, an ADR or a roadmap revision. Pull requests follow
[`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`AUTHORING.md`](./AUTHORING.md). Conduct is covered by
[`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md); support by [`SUPPORT.md`](./SUPPORT.md).
