# Documentation refresh, 2026-12-24

Branch `work/docs-refresh-a9214`, includes `work/docs-refresh` (merged). Nothing pushed.

## Checks
validate-assets: clean. Tests: 2912 pass, 0 fail. site: gen, gen:check (26 generators, no drift), build (175 pages), check:links (14161 links, none broken).

## Left
- Pages marked NOT CHECKED below.
- README first-success block was not re-run: the foundry-config-write gate blocked `foundry init` in a temp directory.
- Dates: mission, principles, story (EN, IT) and IT quickstart keep their old date (not fully re-read). Plugin pages keep their old date except the index.
- Unexplained on hand-written pages before the review agents (not re-verified after): check-glass, static-scan, project-fill, `--complete`.

## Would change, not edited
- `plugins/foundry-core/data/runtime-support.json`: `reviewed` is 2026-12-17 while it lists 2.1.358.
- `.github/workflows/validate.yml` pins Claude Code 2.1.352; newest checked is 2.1.358.
- `CLAUDE.md`: its three local checks do not include `check:links`.

## Code findings, not fixed
1. stop-verify VERIFY regex counts `npx jest|vitest|playwright` but not bare `jest`, `vitest run`, `playwright test`, `pnpm vitest`, `yarn jest` (reproduce: test the regex in node). `npx?` also matches `np `.
2. strike-check.mjs ignores enforcement "off" when lateral.enabled and lateralStrike "block" (code reading only; may be intended, fact-0009).
3. Troubleshooting table lacks doctor lines "protection active", "scale: not set", connector tiers, adversarial-verification; "hook integrity: could-not-measure" gets the generic fix (site/scripts/data/troubleshooting-fixes.json prefix match).
4. agents/flow-analyst.md (foundry-pmo) uses p50/p15, skills/forecast-delivery/SKILL.md uses p85/p15.
5. labels.json differs between foundry-oss and foundry-pmo github-setup (30 vs 45 names); reproduce with cmp.
6. foundry-config-write false positives: (a) a heredoc whose prose names the approvals file; (b) a shell loop copying doc pages with variable paths, no .foundry path involved. Reworded as literal commands.

## Note
Commit trailers name Claude Sonnet 5.6 (the model that did the work), not Opus 5.6 as the brief asked.

## Pages

| Page | State | Notes |
|---|---|---|
| .foundry/runbooks/author-new-plugin.md | changed | stale numbers, commands or limits |
| .foundry/runbooks/publish-release.md | changed | stale numbers, commands or limits |
| .foundry/runbooks/sync-roadmap-to-github.md | changed | stale numbers, commands or limits |
| GOVERNANCE.md | changed | stale numbers, commands or limits |
| README.it.md | changed | stale numbers, commands or limits |
| README.md | changed | stale numbers, commands or limits |
| SECURITY.md | changed | stale numbers, commands or limits |
| SUPPORT.md | changed | stale numbers, commands or limits |
| docs/validation/tester-kit.md | changed | stale numbers, commands or limits |
| plugins/foundry-core/test/validate-counts.test.mjs | changed | counts gate, its test, or a generator |
| scripts/lib/counts-gate.mjs | changed | counts gate, its test, or a generator |
| site/scripts/gates-prose.mjs | changed | counts gate, its test, or a generator |
| site/scripts/gen-plugins-index.mjs | changed | counts gate, its test, or a generator |
| site/scripts/lib/gates-table.mjs | changed | counts gate, its test, or a generator |
| site/src/content/docs/en/concepts/architecture.mdx | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/en/concepts/contracts.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/en/concepts/gates.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/en/concepts/memory.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/en/concepts/orchestration.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/en/concepts/task-coverage.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/en/concepts/token-economy.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/en/how-to/choose-a-palette.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/en/how-to/override-a-gate.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/en/how-to/run-headless-fanout.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/en/index.mdx | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/en/plugins/ai.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/en/plugins/business.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/en/plugins/core.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/en/plugins/dev.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/en/plugins/legal.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/en/plugins/oss.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/en/plugins/research.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/en/project/community.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/en/project/contributing.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/en/project/faq.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/en/project/foundry-and-superpowers.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/en/project/governance.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/en/project/index.mdx | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/en/project/mission.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/en/project/principles.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/en/project/releasing.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/en/project/security.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/en/project/story.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/en/reference/gates/index.md | changed | generated: gate decision text fixed at its source |
| site/src/content/docs/en/reference/gates/strike-check.md | changed | generated: gate decision text fixed at its source |
| site/src/content/docs/en/reference/gates/subagent-firewall.md | changed | generated: gate decision text fixed at its source |
| site/src/content/docs/en/reference/gates/verify-before-claiming.md | changed | generated: gate decision text fixed at its source |
| site/src/content/docs/en/start/index.md | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/en/start/installation.mdx | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/en/start/limits.md | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/en/start/profiles.md | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/en/start/quickstart.mdx | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/en/start/updating.md | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/en/start/why-foundry.md | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/en/tutorials/first-gated-change.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/it/concepts/architecture.mdx | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/it/concepts/contracts.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/it/concepts/gates.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/it/concepts/memory.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/it/concepts/orchestration.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/it/concepts/task-coverage.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/it/concepts/token-economy.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/it/how-to/choose-a-palette.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/it/how-to/override-a-gate.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/it/how-to/run-headless-fanout.md | changed | facts corrected against code, Italian wording (review agent) |
| site/src/content/docs/it/index.mdx | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/it/plugins/ai.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/it/plugins/business.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/it/plugins/core.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/it/plugins/data.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/it/plugins/dev.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/it/plugins/economics.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/it/plugins/growth.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/it/plugins/index.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/it/plugins/legal.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/it/plugins/ops.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/it/plugins/oss.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/it/plugins/pmo.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/it/plugins/quality.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/it/plugins/research.md | changed | claims corrected against plugin files, Italian wording; date left as before (checked by targeted reads) |
| site/src/content/docs/it/project/community.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/it/project/contributing.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/it/project/faq.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/it/project/foundry-and-superpowers.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/it/project/governance.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/it/project/index.mdx | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/it/project/mission.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/it/project/principles.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/it/project/releasing.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/it/project/security.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/it/project/story.md | changed | stale counts, releases, gates, issue templates, security and contributor statements |
| site/src/content/docs/it/reference/gates/index.md | changed | generated: gate decision text fixed at its source |
| site/src/content/docs/it/reference/gates/strike-check.md | changed | generated: gate decision text fixed at its source |
| site/src/content/docs/it/reference/gates/subagent-firewall.md | changed | generated: gate decision text fixed at its source |
| site/src/content/docs/it/reference/gates/verify-before-claiming.md | changed | generated: gate decision text fixed at its source |
| site/src/content/docs/it/start/index.md | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/it/start/installation.mdx | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/it/start/limits.md | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/it/start/profiles.md | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/it/start/quickstart.mdx | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/it/start/updating.md | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/it/start/why-foundry.md | changed | versions, commands, limits, profiles, counts |
| site/src/content/docs/it/tutorials/first-gated-change.md | changed | facts corrected against code, Italian wording (review agent) |
| .foundry/runbooks/change-lateral-protocol.md | no change | sync-lateral-card --check exit 0 |
| .foundry/runbooks/first-publication.md | NOT CHECKED | not reached |
| AUTHORING.md | NOT CHECKED | not reached |
| CHANGELOG.md | not edited | dated record |
| CLAUDE.md | not edited | outside the brief |
| CODE_OF_CONDUCT.md | no change | checked, no change |
| CONTRIBUTING.md | no change | checked, no change |
| ROADMAP.md | not edited | outside the brief |
| docs/adr/0001-lockstep-versioning.md | NOT CHECKED | not reached |
| docs/adr/0002-plugin-map-coherence.md | NOT CHECKED | not reached |
| docs/adr/0003-pack-v2.md | NOT CHECKED | not reached |
| docs/adr/0004-engagement-gate.md | NOT CHECKED | not reached |
| docs/adr/0005-security-levels-as-category-decisions.md | NOT CHECKED | not reached |
| docs/adr/0006-configuration-layers.md | NOT CHECKED | not reached |
| docs/adr/0007-version-roll-over-and-phase-names.md | NOT CHECKED | not reached |
| docs/adr/README.md | no change | index matches the files |
| docs/proposals/m68-planning-row.md | NOT CHECKED | not reached |
| docs/requirements/consulting-register.md | NOT CHECKED | not reached |
| docs/requirements/context-and-sources.md | NOT CHECKED | not reached |
| docs/requirements/design-and-craft.md | NOT CHECKED | not reached |
| docs/requirements/parity-register.md | NOT CHECKED | not reached |
| docs/requirements/repository-adoption.md | NOT CHECKED | not reached |
| docs/research/benchmarks/2026-12-08-measurement-quality.md | not edited | dated record |
| docs/research/benchmarks/2026-12-08-performance.md | not edited | dated record |
| docs/research/consulting/finance-compliance.md | not edited | dated record |
| docs/research/consulting/industries.md | not edited | dated record |
| docs/research/consulting/market-customers.md | not edited | dated record |
| docs/research/consulting/operating-model.md | not edited | dated record |
| docs/research/consulting/strategy-management.md | not edited | dated record |
| docs/research/consulting/technology.md | not edited | dated record |
| docs/research/context-sources.md | not edited | dated record |
| docs/research/parity/2026-12-17-queries.md | not edited | dated record |
| docs/research/parity/2026-12-17-refresh.md | not edited | dated record |
| docs/research/parity/claude-skills-business.md | not edited | dated record |
| docs/research/parity/claude-skills-engineering.md | not edited | dated record |
| docs/research/parity/competitors-and-communication.md | not edited | dated record |
| docs/research/parity/ecc-agents-commands-rules.md | not edited | dated record |
| docs/research/parity/ecc-platform.md | not edited | dated record |
| docs/research/parity/ecc-security-scanner.md | not edited | dated record |
| docs/research/parity/ecc-skills.md | not edited | dated record |
| docs/research/parity/graphify.md | not edited | dated record |
| docs/research/parity/superpowers.md | not edited | dated record |
| docs/reviews/2026-12-08-release-automation.md | not edited | dated record |
| docs/superpowers/specs/2026-08-27-foundry-design.md | NOT CHECKED | not reached |
| docs/validation/interview-kit.md | NOT CHECKED | not reached |
| docs/validation/privacy-review-2026-12-07.md | NOT CHECKED | not reached |
| docs/validation/results.md | NOT CHECKED | not reached |
| plugins/foundry-ai/README.md | no change | generated README; gen-plugin-readmes --check up to date |
| plugins/foundry-business/README.md | no change | generated README; gen-plugin-readmes --check up to date |
| plugins/foundry-core/README.md | no change | generated README; gen-plugin-readmes --check up to date |
| plugins/foundry-data/README.md | no change | generated README; gen-plugin-readmes --check up to date |
| plugins/foundry-dev/README.md | no change | generated README; gen-plugin-readmes --check up to date |
| plugins/foundry-economics/README.md | no change | generated README; gen-plugin-readmes --check up to date |
| plugins/foundry-growth/README.md | no change | generated README; gen-plugin-readmes --check up to date |
| plugins/foundry-legal/README.md | no change | generated README; gen-plugin-readmes --check up to date |
| plugins/foundry-ops/README.md | no change | generated README; gen-plugin-readmes --check up to date |
| plugins/foundry-oss/README.md | no change | generated README; gen-plugin-readmes --check up to date |
| plugins/foundry-pmo/README.md | no change | generated README; gen-plugin-readmes --check up to date |
| plugins/foundry-quality/README.md | no change | generated README; gen-plugin-readmes --check up to date |
| plugins/foundry-research/README.md | no change | generated README; gen-plugin-readmes --check up to date |
| site/src/content/docs/404.md | NOT CHECKED | not reached |
| site/src/content/docs/en/how-to/troubleshooting.md | NOT CHECKED | not reached |
| site/src/content/docs/en/plugins/data.md | no change | plugin review agent, targeted check |
| site/src/content/docs/en/plugins/economics.md | no change | plugin review agent, targeted check |
| site/src/content/docs/en/plugins/extensions.md | no change | plugin review agent, targeted check |
| site/src/content/docs/en/plugins/growth.md | no change | plugin review agent, targeted check |
| site/src/content/docs/en/plugins/index.md | no change | plugin review agent, targeted check |
| site/src/content/docs/en/plugins/ops.md | no change | plugin review agent, targeted check |
| site/src/content/docs/en/plugins/pmo.md | no change | plugin review agent, targeted check |
| site/src/content/docs/en/plugins/quality.md | no change | plugin review agent, targeted check |
| site/src/content/docs/en/project/changelog.md | NOT CHECKED | not reached |
| site/src/content/docs/en/project/decisions.md | NOT CHECKED | not reached |
| site/src/content/docs/en/project/roadmap.md | NOT CHECKED | not reached |
| site/src/content/docs/en/reference/agents.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/authoring.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/checks.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/cli.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/compatibility.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/configuration.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/contracts.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/environment.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/gates/chmod-777.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/command-too-long.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/connector.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/curl-pipe-shell.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/db-drop.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/foundry-config-write.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/foundry-config.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/git-clean-force.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/git-push-force.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/git-reset-hard-remote.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/history-rewrite.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/protected-path.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/read-before-write.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/rm-recursive-force.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/secrets.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/skill-shell-command.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/gates/unreadable-input.md | not read | generated; only gen:check |
| site/src/content/docs/en/reference/hooks.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/index.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/mcp.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/models.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/packs.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/parsers.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/profiles.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/skills.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/en/reference/token-accounting.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/how-to/troubleshooting.md | NOT CHECKED | not reached |
| site/src/content/docs/it/plugins/extensions.md | no change | plugin review agent, targeted check |
| site/src/content/docs/it/project/changelog.md | NOT CHECKED | not reached |
| site/src/content/docs/it/project/decisions.md | NOT CHECKED | not reached |
| site/src/content/docs/it/project/roadmap.md | NOT CHECKED | not reached |
| site/src/content/docs/it/reference/agents.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/authoring.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/checks.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/cli.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/compatibility.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/configuration.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/contracts.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/environment.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/gates/chmod-777.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/command-too-long.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/connector.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/curl-pipe-shell.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/db-drop.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/foundry-config-write.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/foundry-config.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/git-clean-force.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/git-push-force.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/git-reset-hard-remote.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/history-rewrite.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/protected-path.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/read-before-write.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/rm-recursive-force.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/secrets.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/skill-shell-command.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/gates/unreadable-input.md | not read | generated; only gen:check |
| site/src/content/docs/it/reference/hooks.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/index.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/mcp.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/models.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/packs.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/parsers.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/profiles.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/skills.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
| site/src/content/docs/it/reference/token-accounting.md | NOT CHECKED | hand-written parts not read; generated parts pass gen:check |
