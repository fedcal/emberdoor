# XXXX. Emberdoor works with Claude Code only, and no pilot harness is chosen

<!-- adr.v1: number + title. The integrator gives the number. -->

- **Status:** accepted
- **Date:** 2026-12-31
- **Deciders:** maintainer (decision D54 of 2026-12-08, which this record writes out)
- **Decision class:** two-way door (nothing is built, so nothing has to be undone)
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** when `1.0.0` has shipped and issues from outside ask for another harness, as `mission.md` says, or earlier if the maintainer reopens portability

## Context

<!-- adr.v1: context -->

People who use another coding assistant ask whether Emberdoor works there. D24 allowed one or two pilot harnesses after
the validation gate. D54 then answered: Claude Code only, for now. M105 stays in the roadmap and does not start.
M105 asks that the stance be written with its options scored, and that it name the pilot harnesses or say "none".

What Emberdoor enforces, it enforces in hooks. The kernel registers 22 of them on 13 events of Claude Code
(`plugins/emberdoor-core/hooks/hooks.json`, 2026-12-31). A gate moved to a tool without the same event becomes advice.

**What is not known.** Nobody has read the hook documentation of the other assistants for this record, and no Emberdoor
gate has been run on one. The table that REQ-ECCP-029 and REQ-MKT-011 ask for, harness by harness with dated sources,
does not exist. This record says nothing about what another assistant can or cannot do.

## Decision drivers

<!-- adr.v1: drivers -->

The maintainer took the decision; the weights and the scores are the author's, and no one has confirmed them. The
weights add up to 100.

| Driver | Measure | ISO/IEC 25010:2023 | Weight |
|---|---|---|---|
| A protection that is claimed holds | gates claimed on a harness where no test has run them: 0 | Security | 35 |
| One maintainer can support it | harnesses whose changes must be followed | Maintainability | 30 |
| People on other assistants can use it | harnesses on which it installs | Flexibility | 20 |
| The work already promised is finished | work taken from the current milestones | Functional suitability | 15 |

Performance efficiency, compatibility, interaction capability, reliability and safety weigh 0 here.

## Options

<!-- adr.v1: options -->

Scores go from 0 to 5; the total is out of 500.

| Option | What differs | Security | Upkeep | Reach | Focus | Total |
|---|---|---|---|---|---|---|
| A. Claude Code only, no pilot | nothing is built; people on other assistants are told no | 5 | 5 | 0 | 5 | 400 |
| B. One or two pilot harnesses now | a neutral form, an emitter and a matrix of what is lost | 2 | 1 | 3 | 2 | 190 |
| C. Only the command and secret guards, as a script on their own | a second product with a smaller promise | 3 | 3 | 2 | 3 | 280 |

B and C score low on security because their protections are unproven today, not because they are known to fail.

**Sensitivity.** With the weights of security and reach exchanged, A still wins (325, against 265 for C and 205 for B).
A stops winning when reach weighs more than half of the total. So the decision rests on one judgement: that reach is
worth less than the other three together until people outside ask for it.

## Decision

<!-- adr.v1: decision -->

Option A. Emberdoor works with Claude Code only. **Pilot harnesses: none.**

Nothing is emitted for another assistant, and no page says that Emberdoor works or partly works on one. When the review
point comes, the first work is the table with dated sources, and D24's limit of one or two pilots holds.

## Consequences

<!-- adr.v1: consequences -->

- **Positive:** every gate that is claimed runs on the one harness where it is tested. No second set of assets can drift.
- **Negative:** we accept flexibility at the lowest level in exchange for security and maintainability. A team that uses
  several assistants cannot adopt Emberdoor for all of them.
- **Risks:** Emberdoor depends on the hook events of one vendor. Signal: a hook test or a compatibility check fails after an
  update of Claude Code. Exposure: every gate on the event that changed.

## Fitness function

```bash
grep -q "Emberdoor targets Claude Code only" README.md && test -z "$(git ls-files .codex .cursor .gemini .opencode)"
```

It fails when the README stops stating the limit, or when files made for another assistant enter the repository. It does
not find a claim made elsewhere in other words.
