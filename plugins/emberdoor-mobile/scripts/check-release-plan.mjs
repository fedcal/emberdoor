#!/usr/bin/env node
// check-release-plan.mjs <plan.json> [--store] [--on YYYY-MM-DD] [--json]
// A store release plan. 0: no defect (for review). 1: it counts on a rollback, or names no kill
// switch or hotfix lane. 2: not a plan, or no store build recognised. Reads one file.
import { main } from '../lib/cli.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { checkReleasePlan } from '../lib/release-plan.mjs';

const NOT_LOOKED_AT = 'the pipeline, the store consoles, and whether what the plan names exists.';
export const check = (report, { target, store }) => checkReleasePlan(report, target, { store });

if (startedDirectly(import.meta.url)) main({ title: 'Store release plan', notLookedAt: NOT_LOOKED_AT, flags: ['--store'], check });
