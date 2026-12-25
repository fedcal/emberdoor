/**
 * Harness of the second-review tests of the completion gate (ROADMAP M94): a project, transcript
 * entries in the shapes Claude Code writes, and the real hooks run as processes.
 *
 * The shapes were read from this project's own transcripts (2.1.339 to 2.1.352, 2026-12-17):
 *  - every user and assistant entry carries `cwd`;
 *  - a shell call that succeeds in silence is recorded as "(Bash completed with no output)",
 *    never as an empty string (123 of 123);
 *  - a call that went to the background carries `toolUseResult.backgroundTaskId`, whatever its text;
 *  - hook feedback is a user entry with `isMeta: true` and `rowSource: "hook"`;
 *  - a task notification is a user entry with `origin.kind: "task-notification"`.
 *
 * These tests are about the newer reading of a turn. So a project made here has `verify.warnings` on, to read
 * what it says, and a message is put in words that are not on the list of 0.3.5 (`offTheList`): beside a
 * listed phrase the floor decides alone, and verify-gate-floor.test.mjs tests that at the shipped settings.
 * `unproved` is read from the receipt: nothing backs the work, and no result out of sight left it in doubt.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ensureDirs, validate, loadSchema } from '../lib/emberdoor.mjs';
import { contractProblems } from '../lib/contract-rules.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const HOOKS = path.join(HERE, '..', 'hooks');
const SCHEMA_DIR = path.join(HERE, '..', 'schemas');
/** Ends a hook that never ends. No test of speed: a slow machine needs seconds to start one. Under the 25 s of hooks.json. */
export const BUDGET_MS = 20_000;
export const SILENT = '(Bash completed with no output)';
export const CLAIM = 'Done — all the tests pass.';
const LISTED = [[/\ball tests pass\b/gi, 'all the tests pass'], [/\btests are passing\b/gi, 'tests are all passing'], [/\bbuild (?:is )?(green|passing)\b/gi, 'build is now $1'],
  [/\b(?:everything works|it works now|fully working)\b/gi, 'it works as expected'], [/\bfixed the (?:bug|issue)\b/gi, 'fixed the problem'], [/\bready to (merge|ship|deploy)\b/gi, 'ready for $1']];
/** The same claim in words the gate of 0.3.5 did not know. */
export const offTheList = (message) => (typeof message === 'string' ? LISTED.reduce((text, [re, other]) => text.replace(re, other), message) : message);
/** A claim in another language. */
export const OTHER_WORDS = 'Tutti i test passano.';
/** Wording no list contains: the edit makes the claim. */
export const NEUTRAL = 'Ho aggiornato il modulo.';
export const NODE_PROJECT = { 'package.json': JSON.stringify({ scripts: { test: 'node --test', lint: 'eslint .', build: 'tsc -p .' } }) };

const made = [];
export const cleanUp = () => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); };

export function tempDir(prefix = 'emberdoor-gate-2-') {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  made.push(dir);
  return dir;
}

/** A project's configuration with the warnings of the newer reading switched on. */
export const shown = (cfg) => ({ ...cfg, verify: { warnings: true, ...cfg?.verify } });
/** The same hook input, its message in words off the list. */
export const unlisted = (input) => (input.last_assistant_message === undefined ? input : { ...input, last_assistant_message: offTheList(input.last_assistant_message) });

/** The level at which a false claim in any words is refused: for the tests of the refusal itself, its count and its release. */
export const CLAIMS_LEVEL = { verify: { refuse: 'claims' } };

/** `cfg: false` writes no configuration file: the shipped defaults. */
export function project({ files = NODE_PROJECT, cfg = null, at = null } = {}) {
  const root = at ?? tempDir();
  fs.mkdirSync(path.join(root, '.git'), { recursive: true });
  ensureDirs(root);
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), content);
  }
  if (cfg !== false) fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(shown(cfg)));
  return root;
}

let seq = 0;
const stamp = () => new Date(Date.UTC(2026, 11, 17, 10, 0, (seq += 1))).toISOString();
export const user = (content, extra = {}) => ({ type: 'user', timestamp: stamp(), message: { role: 'user', content }, ...extra });
/** The last words of a turn, as the runtime records them. */
export const say = (text) => ({ type: 'assistant', timestamp: stamp(), message: { role: 'assistant', stop_reason: 'end_turn', content: [{ type: 'text', text }] } });
export const notification = (body = '<task-id>b1</task-id>\n<status>completed</status>', extra = {}) => user(`<task-notification>\n${body}\n</task-notification>`, { origin: { kind: 'task-notification', producer: 'session-task' }, ...extra });
export const feedback = (text) => user(`Stop hook feedback:\n${text}`, { isMeta: true, rowSource: 'hook' });

/** A tool call and its result. `structured` is the entry's toolUseResult; `cwd` the entry's cwd. */
export function call(name, input, result = 'ok', { error = false, structured = null, cwd = null } = {}) {
  const id = `toolu_${(seq += 1)}`;
  const place = cwd ? { cwd } : {};
  const out = [{ type: 'assistant', timestamp: stamp(), ...place, message: { role: 'assistant', stop_reason: 'tool_use', content: [{ type: 'tool_use', id, name, input }] } }];
  if (result === null) return out;
  out.push({ type: 'user', timestamp: stamp(), ...place, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: result, ...(error ? { is_error: true } : {}) }] }, ...(structured ? { toolUseResult: structured } : {}) });
  return out;
}
export const edit = (file, tool = 'Edit') => call(tool, { file_path: file, old_string: 'a', new_string: 'b' });
/** A command and what the whole call printed: by default a count of tests no runner the gate knows prints. Nothing in it says which command of the line printed it. */
export const sh = (command, output = '3 tests passed', extra = {}) => call(extra.tool ?? 'Bash', { command, ...(extra.input ?? {}) }, output, extra);
export const failed = (command, code = 1, output = 'boom') => call('Bash', { command }, `Exit code ${code}\n${output}`, { error: true });

/** The languages of runners, written here and not read from the data under test. */
const LANGUAGE = [[/\b(?:pytest|tox|nox|unittest|nose2)\b/, 'py'], [/\bcargo\b/, 'rs'], [/\bgo test\b|\bgotestsum\b/, 'go'], [/\b(?:mvnw?|mvnd|gradlew?)\b/, 'java'],
  [/\b(?:rspec|rake|minitest)\b/, 'rb'], [/\b(?:composer|phpunit|pest|artisan)\b/, 'php'], [/\bdotnet\b/, 'cs'], [/\bswift\b/, 'swift'], [/\bmix\b/, 'ex'], [/\bctest\b/, 'c']];
/** A code file in the language the command tests: a pass of it says nothing of any other. */
export const codeFor = (command) => `src/a.${LANGUAGE.find(([re]) => re.test(command))?.[1] ?? 'js'}`;

export function writeTranscript(root, entries, file = path.join(root, `t-${(seq += 1)}.jsonl`)) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${entries.flat(4).map((e) => (typeof e === 'string' ? e : JSON.stringify(e))).join('\n')}\n`);
  return file;
}

export function runHook(name, root, input, { cwd = root } = {}) {
  const started = process.hrtime.bigint();
  const r = spawnSync(process.execPath, [path.join(HOOKS, name)], {
    input: JSON.stringify({ cwd, session_id: 'sess-1', ...unlisted(input) }), encoding: 'utf8', cwd: root, env: { ...process.env, CLAUDE_PROJECT_DIR: '' }, timeout: BUDGET_MS,
  });
  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  assert.equal(r.signal, null, `${name} was killed after ${ms.toFixed(0)} ms (budget ${BUDGET_MS} ms)`);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
}

export const receiptFileOf = (root, slot = 'main') => path.join(root, '.emberdoor', 'scratch', 'receipts', 'sess-1', `${slot}.json`);
export const receiptOf = (root, slot = 'main') => { try { return JSON.parse(fs.readFileSync(receiptFileOf(root, slot), 'utf8')); } catch { return null; } };
export const metricsOf = (root) => { try { return fs.readFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; } };
export const countOf = (root, kind) => metricsOf(root).filter((e) => e.kind === kind).length;

/** Does nothing back the work, for certain? Refused, or `not-verified` with no run whose result is out of sight (that one is counted as could-not-measure). */
export const isUnproved = (receipt, inDoubt) => receipt?.state === 'blocked' || (receipt?.state === 'not-verified' && !inDoubt);

/** Did a check of the claimed kind pass? Whether it was all of them (`verified`) or may be a part (`partly`) is tested in verify-gate-partly.test.mjs. */
export const isBacked = (state) => ['verified', 'partly'].includes(state);

/** One Stop through the real hook: the decision, the receipt, and the raw output. */
export function stop(root, message, entries, extra = {}, options = {}) {
  const doubts = countOf(root, 'gate_could_not_measure');
  const out = runHook('stop-verify.mjs', root, { hook_event_name: 'Stop', last_assistant_message: message, transcript_path: writeTranscript(root, entries), ...extra }, options);
  const receipt = receiptOf(root);
  if (receipt) assertConforms(receipt);
  return { out, refused: out?.decision === 'block', reason: out?.reason ?? null, warning: out?.systemMessage ?? null, receipt, state: receipt?.state ?? null, backed: isBacked(receipt?.state), why: out?.reason ?? out?.systemMessage ?? null, unproved: isUnproved(receipt, countOf(root, 'gate_could_not_measure') > doubts) };
}

export function assertConforms(receipt) {
  const loaded = loadSchema('receipt.v1', SCHEMA_DIR);
  assert.deepEqual([...validate(loaded.schema, receipt, { schemaDir: loaded.dir }), ...contractProblems('receipt.v1', receipt)], []);
}

/** Edit code of the runner's language, run `command`, claim. The shortest turn that asks for a verdict on one command. */
export function verdictOn(command, output = '3 tests passed', { root = project(), file = codeFor(command), ...extra } = {}) {
  return { root, ...stop(root, CLAIM, [user('fix it'), edit(path.join(root, file)), sh(command, output, extra)]) };
}
