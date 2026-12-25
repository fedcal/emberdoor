#!/usr/bin/env node
/**
 * PostToolUse(Write|Edit) — validate blackboard artifacts against their contract.
 * A non-conforming handoff is reported straight back to the agent, which then
 * corrects itself without human intervention. This is what keeps nine verticals
 * interoperable.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readHookInput, projectRoot, validate, loadSchema, emit, noOpinion, recordMetric } from '../lib/emberdoor.mjs';
import { contractProblems } from '../lib/contract-rules.mjs';
import { readPlain } from '../lib/safe-write.mjs';
import { STATE_DIRS } from '../lib/names.mjs';
import { shown } from '../lib/write-rules.mjs';

const SCHEMA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'schemas');
const input = await readHookInput();
const rawFile = String(input.tool_input?.file_path || '');
if (!rawFile) noOpinion();

const root = projectRoot(input.cwd);
// A relative file_path never matched the substring check, so the same artifact was
// validated when written with an absolute path and waved through otherwise.
const file = path.resolve(root, rawFile);
const rel = path.relative(root, file).split(path.sep).join('/');
if (!STATE_DIRS.some((dir) => rel.startsWith(`${dir}/blackboard/`))) noOpinion();
if (!file.endsWith('.json')) noOpinion();
const fileName = shown(path.basename(file));
let payload;
try {
  payload = JSON.parse(readPlain(file));
} catch {
  // Never the parser's own message: Node puts a piece of the file in it.
  emit({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext:
    `Emberdoor: ${fileName} is not valid JSON, or not a plain file. Blackboard artifacts must be parseable JSON — rewrite it.` } });
}

if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
  emit({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext:
    `Emberdoor: ${fileName} must contain a JSON object declaring its contract, not ${Array.isArray(payload) ? 'an array' : shown(payload)}.` } });
}

if (!payload.schema) {
  emit({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext:
    'Emberdoor: this blackboard artifact has no `schema` field. Every artifact must declare its contract id (e.g. "finding.v1") and `producedBy`.' } });
}

const loaded = loadSchema(payload.schema, SCHEMA_DIR);
if (!loaded) {
  const available = fs.readdirSync(SCHEMA_DIR).filter((f) => f.endsWith('.schema.json')).map((f) => f.replace('.schema.json', ''));
  emit({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext:
    `Emberdoor: unknown contract "${shown(payload.schema)}". Available contracts: ${available.join(', ')}.` } });
}

const errors = [...validate(loaded.schema, payload, { schemaDir: loaded.dir }), ...contractProblems(payload.schema, payload)];
if (errors.length) {
  recordMetric(root, { kind: 'contract_violation', schema: payload.schema, count: errors.length });
  emit({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext:
    `Emberdoor: ${fileName} violates ${payload.schema}. Fix it before continuing:\n${errors.map((e) => `- ${e}`).join('\n')}` } });
}
recordMetric(root, { kind: 'contract_valid', schema: payload.schema });
noOpinion();
