---
title: Change the lateral protocol ("Scan wide, strike narrow")
trigger: change the lateral protocol, edit the Card, lateral.enabled, lateral-pilot, lateral-exempt, widen the pilot set, roll back the lateral protocol, strike-check, M13, M14, M67
owner: maintainer
lastVerified: 2026-12-05
risk: medium
---

# Change the lateral protocol

## When to use

Editing `plugins/emberdoor-core/references/lateral-strike.md` (especially its `## Card`), the pilot
set `plugins/emberdoor-core/data/lateral-pilot.json`, `scripts/lateral-exempt.json`, the injection
hook, or the `lateral` / `lateralStrike` config keys. Also for rolling the protocol back.

## When not to use

Not for flipping the `lateral.enabled` default to `true`. That is milestone M67: it needs the M13
decision rule to pass on data from opted-in real projects (E1 rows), and the maintainer's go-ahead
(decision D3). Not for running the M13 eval itself: that spends real sessions; see
`evals/lateral-strike/README.md`.

## How it fits together

- The Card is the `## Card` section of the reference. It is sent by
  `hooks/lateral-inject.mjs` (`SubagentStart`) only when `.foundry/config.json` has
  `lateral.enabled: true`, and only to agents in `lateral-pilot.json`. No agent file carries it.
- `lateralStrike` (`off` | `warn` | `block`) is separate: it controls `hooks/strike-check.mjs`,
  which inspects pilot agents' replies. It ships `off` and only acts when `lateral.enabled` is true.

## Steps

1. Edit the reference, pilot set or exempt list. Keep the reference at 120 lines or fewer and the
   Card at 10 or fewer. Never add a copy of the Card, or the `emberdoor:lateral-strike` sentinels,
   to an agent file.
2. `node scripts/sync-lateral-card.mjs --check` must exit 0.
3. Adding an agent to the pilot set: it must exist, with the same `file` path. Exempting one: give
   a non-empty `reason`, and keep it out of the pilot set.
4. Widening to every agent: set `enforceAllAgents: true` in `lateral-pilot.json` only after the
   M13 eval justifies it; then every agent must be in the pilot set or in `lateral-exempt.json`.
5. If a hook file changed, regenerate the manifests: `node scripts/hook-integrity.mjs --write`,
   and review the diff of every `hooks/integrity.json`.
6. Run the three gates: `node scripts/validate-assets.mjs`,
   `node --test --test-timeout=600000 'plugins/*/test/*.test.mjs' </dev/null`,
   `(cd site && npm run build)`.
7. Update the English and Italian site pages you touched, and the CHANGELOG.

## Rollback

- Configuration: set `lateral.enabled` to `false` in `.foundry/config.json`. The very next
  subagent receives no protocol text.
- Code: `node scripts/sync-lateral-card.mjs --rollback` removes a static block from every agent
  file (a branch that reintroduced one). Exercised in
  `plugins/emberdoor-core/test/lateral.test.mjs`.
- To disable the checker only, set `lateralStrike` to `off`.

## Known traps

- A static copy of the Card in an agent file costs about 190 tokens per run even when the protocol
  is off. That is why the Card is injected instead (M13 recorded conflict).
- Claude Code may skip a `SubagentStart` hook's `additionalContext` for an agent with an isolated
  context (ROADMAP §4.1, spike answer 1, from a static read, not observed live). Such an agent
  receives no Card even when enabled; check it live before claiming the protocol reached anyone.
- `lateral.enabled` must be exactly `true`; `"true"`, `1` and `"on"` do nothing.
- Editing a hook script without regenerating `hooks/integrity.json` fails `validate-assets`.
- A `strike.v1` skip record in a real wave, and a review of 20 records for theatre, are M14
  release evidence that needs live sessions. Do not tick them from tests.

## Definition of done

- [ ] The three gates are green.
- [ ] `sync-lateral-card.mjs --check` exits 0.
- [ ] No agent file carries protocol text.
- [ ] Both languages of any touched site page are updated.
- [ ] This runbook is updated with anything new learned.
