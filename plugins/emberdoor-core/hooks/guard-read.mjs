#!/usr/bin/env node
/**
 * PreToolUse(Read, Grep): files declared as real personal data are not read into the conversation
 * (ROADMAP M132, REQ-CONS-IND-011). The same list is applied to shell commands by guard-bash.
 *
 * Silent in a project that declares no such path in `industry.protectedDataPaths`, which is every project by
 * default. `enforcement: "warn"` does not soften it, because what was read cannot be taken back; `"off"` switches
 * it off with the other gates. A payload that cannot be read is refused only where a path is declared.
 */
import path from 'node:path';

import { decide, failClosed, failClosedOnCrash, gatePolicy, noOpinion, payloadCwd, readGateInput, recordMetric, setGateCwd, toolInputOf } from '../lib/emberdoor.mjs';
import { GATE, protectedFile, protectedSets, protectedUnder, readReason } from '../lib/protected-data.mjs';

failClosedOnCrash('guard-read');
const { input, problem } = await readGateInput();
setGateCwd(payloadCwd(input));
const policy = gatePolicy(payloadCwd(input));
if (!policy || policy.cfg.enforcement === 'off') noOpinion();
const sets = protectedSets(policy);
if (!sets.length) noOpinion();

const grep = input.tool_name === 'Grep';
const args = toolInputOf(input) ?? {};
const named = grep ? args.path ?? '.' : args.file_path;
if (problem || typeof named !== 'string' || !named) failClosed(policy.root, 'guard-read', problem || 'the tool input names no file', input);

const target = path.resolve(payloadCwd(input) || process.cwd(), named);
const direct = protectedFile(target, sets);
// Grep shows names only unless it is asked for the lines; then every file below the folder counts.
const below = !direct && grep && args.output_mode === 'content' ? protectedUnder(target, sets) : null;
const declared = direct && !(grep && args.output_mode !== 'content') ? direct : below;
if (!declared) noOpinion();
const { root } = policy;
recordMetric(root, { kind: 'gate_blocked', gate: GATE, tool: grep ? 'Grep' : 'Read' });
decide('PreToolUse', 'deny', readReason(declared, direct ? 'this file' : 'the lines of this search'));
