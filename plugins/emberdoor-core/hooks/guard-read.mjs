#!/usr/bin/env node
/**
 * PreToolUse(Read|Grep) — a read of a file that usually holds credentials (REQ-ECCX-018, ROADMAP M97).
 *
 * What these tools return goes to the model. The files are judged by name (lib/secret-paths.mjs), the same list that
 * guard-bash applies to `cat` and its like. The answer is the level of the category `secrets` (ADR-0005): recorded at
 * `relaxed` and `standard`, asked at `strict`, denied at `locked`. No file is opened here.
 *
 * Glob is not watched: it returns names, not text. A Grep over a folder is judged by that folder and by its `glob`.
 */
import path from 'node:path';
import { readGateInput, failClosedOnCrash, setGateCwd, toolInputOf, payloadCwd, failClosed, gatePolicy, policyOverride, decide, noOpinion, recordMetric } from '../lib/emberdoor.mjs';
import { SECRET_READ, SECRET_READ_WHY, isSecretPath, fromProject } from '../lib/secret-paths.mjs';
import { levelFor, levelNote } from '../lib/security-levels.mjs';
import { UNWATCHED } from '../lib/shell-questions.mjs';
import { secretsScanned, shown } from '../lib/write-rules.mjs';

failClosedOnCrash('guard-read');
const { input, problem, tooLarge } = await readGateInput();
setGateCwd(payloadCwd(input));
const cwd = payloadCwd(input) || process.cwd();
const policy = gatePolicy(payloadCwd(input));
if (!policy || !secretsScanned(policy.cfg)) noOpinion();

const ti = toolInputOf(input);
const tool = typeof input?.tool_name === 'string' ? input.tool_name.slice(0, 200) : '';
const file = tool === 'Grep' ? ti?.path : ti?.file_path;
const missing = !ti ? 'tool_input is missing or not an object'
  : tool === 'Grep' ? (file !== undefined && typeof file !== 'string' ? 'tool_input.path is not a string' : null)
    : typeof file !== 'string' ? 'tool_input.file_path is missing or not a string' : null;
if (problem || missing) failClosed(policy.root, 'guard-read', problem || missing, input, { tooLarge });

const more = fromProject(policy.cfg.secretPaths, policy.chain);
// Names only, or a count: no line of the file comes back.
const namesOnly = tool === 'Grep' && ti.output_mode !== 'content';
const folder = tool === 'Grep' ? path.resolve(cwd, file || '.') : cwd;
const words = namesOnly ? [] : [file, tool === 'Grep' && typeof ti.glob === 'string' ? path.join(folder, path.basename(ti.glob)) : null];
const hit = words.find((w) => w && isSecretPath(w, { cwd, more }));
if (!hit) noOpinion();

const { root } = policy;
const at = levelFor(policy, SECRET_READ, { always: true });
if (!at || at.decision === 'off') noOpinion();
if (at.decision === 'record') {
  recordMetric(root, { kind: 'gate_recorded', gate: 'secret-path-read', tool });
  noOpinion();
}
const override = at.override ? policyOverride(policy, SECRET_READ) : null;
if (override) {
  recordMetric(root, { kind: 'gate_override_used', gate: 'secret-path-read', reason: override.reason });
  noOpinion();
}
const why = SECRET_READ_WHY(`\`${shown(path.relative(root, path.resolve(cwd, hit)).startsWith('..') ? hit : path.relative(root, path.resolve(cwd, hit)))}\``);
if (at.decision === 'deny') {
  recordMetric(root, { kind: 'gate_blocked', gate: 'secret-path-read', tool });
  decide('PreToolUse', 'deny', `Emberdoor gate \`${SECRET_READ}\` blocked this read.\n${why}\n${levelNote(at)}`);
}
recordMetric(root, { kind: 'gate_escalated', gate: 'secret-path-read', tool });
decide('PreToolUse', 'ask', `Emberdoor gate \`${SECRET_READ}\`: ${why}\n${UNWATCHED}\nTo stop the question, a person adds an override for \`${SECRET_READ}\` to the project's overrides.json.`);
