/**
 * M100: what `stats` and `diagnose` print by default holds no text taken from the transcript. A
 * redactor knows shapes and always misses some, so the default does not depend on one: names come
 * from closed lists, everything else is a number, a line reference or a fixed sentence. Text prints
 * only from `slice` and `diagnose --excerpts`, under a warning.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { REVIEW_CASES, FORMAT_CASES, LANGUAGE_CASES } from './diagnose-leak-cases.mjs';
import { UNSEEN_CASES } from './diagnose-unseen-cases.mjs';
import { writeFixture, writeEvents, INJECTION } from './diagnose-fixture.mjs';
import { transcriptCommand } from '../lib/diagnose-session.mjs';
import { errorClass, exitCodeOf, programsOf, toolLabel, elapsedMs, ERROR_CLASSES } from '../lib/diagnose-facts.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..', '..', '..');
const F = `.${'emberdoor'}`;
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-default-')));
fs.mkdirSync(path.join(root, '.git'));
fs.mkdirSync(path.join(root, F, 'metrics'), { recursive: true });
fs.writeFileSync(path.join(root, F, 'config.json'), JSON.stringify({ diagnose: { export: true } }));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const LOG = path.join(root, F, 'metrics', 'events.jsonl');

let n = 0;
function run(args) {
  const out = [];
  const code = transcriptCommand(args, { root, out: (s) => out.push(s), errOut: (s) => out.push(s) });
  return { code, out: out.join('\n') };
}
function write(records, name) {
  n += 1;
  const f = path.join(root, name ?? `t${n}.jsonl`);
  fs.writeFileSync(f, `${records.map((r) => (typeof r === 'string' ? r : JSON.stringify(r))).join('\n')}\n`);
  return f;
}
/** Everything the default commands emit for one file: stats, diagnose, --json and an exported file. */
function defaults(f) {
  n += 1;
  const exported = path.join(root, `out-${n}.json`);
  const runs = [['stats', f], ['diagnose', f], ['diagnose', f, '--json'], ['diagnose', f, '--json', '--out', exported]].map((a) => run(a));
  for (const r of runs) assert.equal(r.code, 0, r.out);
  return [...runs.map((r) => r.out), fs.readFileSync(exported, 'utf8')].join('\n');
}

const T = (s) => `2026-12-01T10:00:0${s}.000Z`;
/** `v` in every place that holds free text, in records that keep the shape a real session has. */
const shaped = (v) => [
  { type: 'user', sessionId: 'S', cwd: v, gitBranch: v, message: { role: 'user', content: v } },
  {
    type: 'assistant', sessionId: 'S', uuid: v, timestamp: T(1),
    message: {
      id: v, model: v, usage: { input_tokens: 10, output_tokens: 2 },
      content: [
        { type: 'text', text: v }, { type: 'text', text: `All tests pass. ${v}` }, { type: 'thinking', thinking: v },
        { type: 'tool_use', id: 't1', name: 'Bash', input: { command: v, description: v, [v]: v } },
      ],
    },
  },
  { type: 'user', sessionId: 'S', timestamp: T(3), toolUseResult: { stdout: v, [v]: v }, message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: [{ type: 'text', text: v }] }] } },
  ...['t2', 't3', 't4'].map((id) => ({ type: 'assistant', sessionId: 'S', message: { content: [{ type: 'tool_use', id, name: v, input: { file_path: v } }] } })),
  { type: 'user', sessionId: 'S', message: { content: [{ type: 'tool_result', tool_use_id: 't2', is_error: true, content: `Error: ${v}` }] } },
  { type: 'summary', summary: v },
  `{"type":"user","message":{"content":"${v.replace(/["\\\n]/g, ' ')}`,
];
/** `v` as the value of every field, names and ids included. */
const everywhere = (v) => [
  { type: v, subtype: v, sessionId: v, uuid: v, timestamp: v, version: v, message: { id: v, role: v, model: v, usage: { input_tokens: v, output_tokens: v }, content: [{ type: 'tool_use', id: v, name: v, input: v }] } },
  { type: 'assistant', sessionId: v, timestamp: v, message: { id: v, model: v, usage: { input_tokens: 1, output_tokens: v, cache_read_input_tokens: v }, content: [{ type: 'tool_use', id: v, name: `mcp__${v}__x`, input: { [v]: [v] } }] } },
  { type: 'user', sessionId: v, message: { content: [{ type: 'tool_result', tool_use_id: v, is_error: true, content: v }] } },
  { type: 'user', sessionId: v, message: { content: [{ type: v, text: v }] } },
];
/** Gate events of the same session, with `v` in each field the log can hold. */
function log(v, session) {
  const e = (o) => JSON.stringify({ ts: T(2), session, toolUseId: 't1', ...o });
  fs.writeFileSync(LOG, [e({ kind: 'gate_blocked', gate: v, tool: v, outcome: v }), e({ kind: 'gate_decision', decision: v, tool: v, ts: v, toolUseId: v }), e({ kind: v }), v.replace(/\n/g, ' ')].join('\n'));
}

const CYRILLIC = ['Zebra9', 'Quokka7'].join('');
const canaries = {
  ...Object.fromEntries(Object.entries(REVIEW_CASES).map(([k, [, content, c]]) => [`review: ${k}`, [typeof content === 'string' ? content : content.map((b) => b.text).join('\n'), c]])),
  'review: a name in another alphabet': [`пароль=${CYRILLIC}`, CYRILLIC],
  ...Object.fromEntries(Object.entries(FORMAT_CASES).map(([k, v]) => [`format: ${k}`, v])),
  ...Object.fromEntries(Object.entries(LANGUAGE_CASES).map(([k, v]) => [`language: ${k}`, v])),
  ...Object.fromEntries(Object.entries(UNSEEN_CASES).map(([k, v]) => [`unseen: ${k}`, v])),
};

describe('the default output holds no text of the transcript', () => {
  test('the sets are whole: 136 of the reviewer, 52 unseen', () => {
    assert.equal(Object.keys(REVIEW_CASES).length + 1, 136);
    assert.equal(Object.keys(UNSEEN_CASES).length, 52);
  });

  for (const [name, [content, canary]] of Object.entries(canaries)) {
    test(name, () => {
      for (const v of [content, canary]) {
        for (const [records, session] of [[shaped(v), 'S'], [everywhere(v), v]]) {
          log(v, session);
          assert.ok(!defaults(write(records)).includes(canary), v);
        }
      }
    });
  }

  test('control: the same records do print a plain string once text is asked for, so the checks above are not vacuous', () => {
    const v = 'quokka-walnut-heron';
    log(v, 'S');
    const f = write(shaped(v));
    assert.ok(!defaults(f).includes('quokka'));
    assert.match(run(['diagnose', f, '--excerpts']).out, /quoted: "quokka-walnut-heron"/);
    assert.equal(run(['slice', f, '1', '9']).out.split('\n').filter((l) => l.includes('quokka')).length, 7);
    assert.match(run(['slice', write(everywhere(v)), '1', '4']).out, /quokka/);
  });

  test('random strings: no run of 6 characters of any of them prints', () => {
    for (let i = 0; i < 150; i += 1) {
      const v = [crypto.randomBytes(18).toString('base64url'), crypto.randomBytes(16).toString('hex'), crypto.randomUUID(), String(crypto.randomInt(1e11, 1e12))][i % 4];
      for (const [records, session] of [[shaped(v), 'S'], [everywhere(v), v]]) {
        log(v, session);
        const out = defaults(write(records));
        for (let k = 0; k + 6 <= v.length; k += 1) assert.ok(!out.includes(v.slice(k, k + 6)), `${v.slice(k, k + 6)} of ${v}`);
      }
    }
  });

  test('two transcripts that differ only in their text give the same output, byte for byte', () => {
    fs.writeFileSync(LOG, '');
    const [a, b] = [shaped('Heron walnut copper'), shaped('Zebra quokka lemurs')].map((r) => defaults(write(r, 'same.jsonl')));
    assert.equal(a, b);
  });

  test('a file name prints only when it is the UUID form Claude Code uses', () => {
    const records = shaped('x');
    assert.ok(!defaults(write(records, 'Badger7Clover3.jsonl')).includes('Badger7'));
    const id = '00893aaf-19fa-41d2-8238-13269b9b3ca0';
    assert.match(run(['diagnose', write(records, `${id}.jsonl`)]).out, new RegExp(`cite: ${id}\\.jsonl:2`));
  });

  test('through the CLI, on the fixture: no injected sentence, no command, no path', () => {
    const dir = fs.mkdtempSync(path.join(root, 'fx-'));
    fs.mkdirSync(path.join(dir, '.git'));
    writeEvents(dir);
    const f = writeFixture(dir);
    for (const args of [['stats', f], ['diagnose', f], ['diagnose', f, '--json']]) {
      const r = spawnSync(process.execPath, [path.join(HERE, '..', 'bin', 'emberdoor.mjs'), 'transcript', ...args], { cwd: dir, encoding: 'utf8', timeout: 10_000, env: { ...process.env, EMBERDOOR_PROJECT_DIR: dir } });
      assert.equal(r.status, 0, r.stderr);
      for (const s of [INJECTION, '/repo/', 'notes.md', 'config read', 'export AWS', dir]) assert.ok(!`${r.stdout}${r.stderr}`.includes(s), `${args[0]}: ${s}`);
    }
  });
});

const call = (id, name, input, ts) => ({ type: 'assistant', sessionId: 'S', ...(ts ? { timestamp: ts } : {}), message: { content: [{ type: 'tool_use', id, name, input }] } });
const res = (id, content, isError, ts) => ({ type: 'user', sessionId: 'S', ...(ts ? { timestamp: ts } : {}), message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: isError, content }] } });

describe('the default output is still useful: facts computed from the text', () => {
  const f = () => write([
    call('a', 'Bash', { command: 'cd /srv/app && FOO=1 npm test' }, T(1)), res('a', 'Exit code 1\n# pass 3\n# fail 2', true, T(5)),
    call('b', 'WebFetch', { url: 'x' }), res('b', 'connect ECONNREFUSED 10.0.0.1:443', true),
    call('c', 'mcp__acme__push', {}), res('c', 'something odd', true),
  ]);

  test('the first failure: tool, programs, class, exit code, size and time', () => {
    const { out } = run(['diagnose', f()]);
    assert.match(out, /first failing tool call is Bash running cd, npm \(call at line 1, result at line 2\)/);
    assert.match(out, /error class test-failure, exit code 1, 3 lines, 29 characters, 4\.0 s after the call/);
  });

  test('the later failures: each class with its count', () => {
    assert.match(run(['diagnose', f()]).out, /2 more tool results marked as an error[^\n]*: network 1, unclassified 1/);
  });

  test('--json carries the same facts as fields', () => {
    const m = JSON.parse(run(['diagnose', f(), '--json']).out).metrics;
    assert.deepEqual(m.firstFailure, { tool: 'Bash', programs: ['cd', 'npm'], errorClass: 'test-failure', exitCode: 1, resultLines: 3, resultChars: 29, elapsedMs: 4000 });
    assert.deepEqual(m.failureClasses, { 'test-failure': 1, network: 1, unclassified: 1 });
    assert.deepEqual(m.excerpts, { included: false });
  });

  test('error classes: one example each, and every class is reachable', () => {
    const EXAMPLES = {
      'blocked-by-guard': 'Emberdoor gate `chmod-777` blocked this command.', 'user-rejected': "The user doesn't want to proceed with this tool use.",
      interrupted: '[Request interrupted by user]', 'edit-mismatch': 'String to replace not found in file.', 'not-read-yet': 'File has not been read yet. Read it first.',
      timeout: 'Command timed out after 2m', network: 'curl: (7) Failed to connect: Connection refused', authentication: 'git@h.test: Permission denied (publickey).',
      'rate-limit': 'HTTP 429 Too Many Requests', 'version-control-conflict': ' ! [rejected] main -> main (non-fast-forward)', 'command-not-found': 'zsh: command not found: foo',
      'out-of-resources': 'ENOSPC: no space left on device', 'module-not-found': "Error: Cannot find module 'x'", 'syntax-or-type-error': 'a.ts(1,2): error TS2322: no', 'test-failure': 'Tests: 2 failed, 5 passed',
      'file-not-found': 'cat: x: No such file or directory', 'file-permission': 'bash: ./x.sh: Permission denied', refused: 'Permission for this action has been denied.',
      'context-limit': 'Prompt is too long', 'invalid-input': 'InputValidationError: file_path is missing', 'nonzero-exit': 'Exit code 3', unclassified: 'boom',
    };
    assert.deepEqual(Object.keys(EXAMPLES).sort(), [...ERROR_CLASSES].sort());
    for (const [cls, text] of Object.entries(EXAMPLES)) assert.equal(errorClass(text), cls, text);
  });

  test('exit codes: only a number from 0 to 255 at the start of the result', () => {
    assert.equal(exitCodeOf('Exit code 137\nKilled'), 137);
    assert.equal(exitCodeOf('Error: Exit code 2'), 2);
    for (const t of ['Exit code 999', 'Exit code 4821', 'the Exit code 3', 'Exit code abc', '']) assert.equal(exitCodeOf(t), null, t);
  });

  test('programs: a name in the closed list, anything else "other", never an argument', () => {
    assert.deepEqual(programsOf('git push origin main'), ['git']);
    assert.deepEqual(programsOf('cd /x && ./run-Secret9.sh; Secret9 | jq .a'), ['cd', 'other', 'jq']);
    assert.deepEqual(programsOf('cat > f <<EOF\nnpm test\nSecret9\nEOF'), ['cat']);
    assert.deepEqual(programsOf('uv run pytest -q'), ['pytest']);
    assert.deepEqual(programsOf(''), []);
    assert.ok(programsOf(['git', 'npm', 'ls', 'cat', 'jq', 'sed', 'awk'].join(' ; ')).length <= 5);
  });

  test('tool names: closed list, and an MCP tool is told apart without its name', () => {
    assert.equal(toolLabel('Bash'), 'Bash');
    assert.equal(toolLabel('mcp__acme__push'), 'other (MCP)');
    for (const v of ['Bashx', 'constructor', '', null, 7, {}]) assert.equal(toolLabel(v), 'other');
  });

  test('elapsed time needs two real timestamps in order', () => {
    assert.equal(elapsedMs(T(1), T(3)), 2000);
    for (const [a, b] of [[T(3), T(1)], ['x', T(1)], [undefined, T(1)], ['2026-99-99T10:00:00.000Z', T(1)], ['2020-01-01T00:00:00.000Z', T(1)]]) assert.equal(elapsedMs(a, b), null);
  });

  test('the classifiers read 256 KiB of hostile text in linear time', () => {
    const t = performance.now();
    for (const u of ['a: ', 'Exit code ', '1 fail', '1', '# fail ', 'error ', 'timed ', 'permission denied ', 'A=1 ', 'git ', ';', '\n', 'invalid ', 'does not ', 'x: : permission denied']) {
      const s = u.repeat(Math.ceil(262144 / u.length));
      errorClass(s); exitCodeOf(s); programsOf(s);
    }
    assert.ok(performance.now() - t < 2000);
  });
});

describe('text prints only when it is asked for, under a warning', () => {
  const WARNING = /^WARNING: some credentials may still print below\. Do not share this output unread\.$/;
  const f = () => write([call('a', 'Bash', { command: 'ls' }), res('a', 'the quokka failed', true)]);

  test('diagnose --excerpts: the warning is the first line, the excerpt is quoted', () => {
    const r = run(['diagnose', f(), '--excerpts']);
    assert.equal(r.code, 0);
    assert.match(r.out.split('\n')[0], WARNING);
    assert.match(r.out, /^ {3}quoted: "the quokka failed"$/m);
    assert.ok(!run(['diagnose', f()]).out.includes('quokka'));
  });

  test('slice: the warning is the first line', () => {
    const r = run(['slice', f(), '2']);
    assert.match(r.out.split('\n')[0], WARNING);
    assert.match(r.out, /quokka/);
  });

  test('--json and --out with excerpts say so in a field', () => {
    const file = path.join(root, 'with-excerpts.json');
    assert.match(run(['diagnose', f(), '--json', '--excerpts', '--out', file]).out, /some credentials may still print/i);
    const written = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(written.metrics.excerpts.included, true);
    assert.match(written.metrics.excerpts.warning, WARNING);
    assert.match(JSON.stringify(written.findings), /quokka/);
  });

  test('stats takes no --excerpts: it has no text to print', () => {
    assert.equal(run(['stats', f(), '--excerpts']).code, 1);
  });

  test('the published rate is the measured one, on SKILL.md and both CLI pages', () => {
    const printed = Object.values(UNSEEN_CASES).filter(([content, canary]) => run(['diagnose', write([call('a', 'Bash', {}), res('a', content, true)]), '--excerpts']).out.includes(canary)).length;
    assert.equal(printed, 7);
    for (const p of ['plugins/emberdoor-core/skills/diagnose-session/SKILL.md', 'site/src/content/docs/en/reference/cli.md']) {
      assert.match(fs.readFileSync(path.join(REPO, p), 'utf8'), new RegExp(`\\b${printed} of 52\\b`), p);
    }
    assert.match(fs.readFileSync(path.join(REPO, 'site/src/content/docs/it/reference/cli.md'), 'utf8'), new RegExp(`\\b${printed} su 52\\b`));
  });
});
