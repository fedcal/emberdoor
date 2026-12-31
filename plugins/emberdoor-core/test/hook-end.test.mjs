/**
 * lib/hook-end.mjs: a hook ends by running out of work, and loses nothing on the way.
 *
 * The fixtures are real processes reading through real pipes, with a reader that starts late, so a
 * message larger than the pipe's buffer has to survive the wait.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { spawn } from './bounded-spawn.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS = path.join(HERE, '..', '..');
const LIB = pathToFileURL(path.join(HERE, '..', 'lib', 'emberdoor.mjs')).href;
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-hook-end-'));
after(() => fs.rmSync(DIR, { recursive: true, force: true }));

const LONG = 1_000_000;
let count = 0;

/** Run `body` as a hook-like module; the parent reads nothing for the first `delayMs`. */
function run(body, delayMs = 300) {
  const file = path.join(DIR, `fixture-${(count += 1)}.mjs`);
  fs.writeFileSync(file, `import * as e from '${LIB}';\nconst long = 'x'.repeat(${LONG}) + 'END';\n${body}\n`);
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [file], { cwd: DIR, stdio: ['ignore', 'pipe', 'pipe'] });
    const out = [];
    const err = [];
    // Listen at once, so nothing is dropped when the child ends; read nothing until later.
    for (const [stream, chunks] of [[child.stdout, out], [child.stderr, err]]) {
      stream.on('data', (d) => chunks.push(d));
      stream.pause();
      setTimeout(() => stream.resume(), delayMs);
    }
    child.on('close', (status) => resolve({ status, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8') }));
  });
}

// Reading process.stdout or .stderr first makes the pipe non-blocking: writeSync then stops short.
const PIPES = { 'blocking pipe': '', 'non-blocking pipe': 'process.stdout; process.stderr;\n' };

describe('a long decision arrives whole', () => {
  for (const [kind, setup] of Object.entries(PIPES)) {
    test(`deny on PreToolUse: exit 2, all of the reason (${kind})`, async () => {
      const r = await run(`${setup}e.decide('PreToolUse', 'deny', long);`);
      assert.equal(r.status, 2);
      assert.equal(r.stdout, '');
      assert.equal(r.stderr, `${'x'.repeat(LONG)}END\n`);
    });
    test(`ask, a Stop block and added context: exit 0, all of the JSON (${kind})`, async () => {
      for (const [call, read] of [
        [`e.decide('PreToolUse', 'ask', long)`, (j) => j.hookSpecificOutput.permissionDecisionReason],
        [`e.decide('Stop', 'deny', long)`, (j) => j.reason],
        [`e.addContext('SessionStart', long)`, (j) => j.hookSpecificOutput.additionalContext],
      ]) {
        const r = await run(`${setup}${call};`);
        assert.equal(r.status, 0, r.stderr);
        assert.equal(read(JSON.parse(r.stdout)).length, LONG + 3, call);
      }
    });
  }
});

describe('an ending adds nothing to the answer', () => {
  test('the marker is a real Error, which Node never describes on stderr by itself', async () => {
    const r = await run(`import { isNativeError } from 'node:util/types';
try { e.noOpinion(); } catch (err) { process.stdout.write(String(isNativeError(err))); }`);
    assert.deepEqual(r, { status: 0, stdout: 'true', stderr: '' });
  });

  test('stderr is the reason alone: at top level, after an await and inside an async function', async () => {
    const deny = `e.decide('PreToolUse', 'deny', 'no')`;
    for (const body of [`${deny};`, `await null;\n${deny};`, `async function main() { await null; ${deny}; }\nawait main();`]) {
      assert.deepEqual(await run(body), { status: 2, stdout: '', stderr: 'no\n' }, body);
    }
  });
});

describe('an ending is final', () => {
  const MARK = `import fs from 'node:fs';\nconst mark = () => fs.writeFileSync('ran-on', '');\n`;
  const ranOn = () => fs.existsSync(path.join(DIR, 'ran-on'));

  test('nothing after the call runs, at top level and inside an async function', async () => {
    for (const [body, status] of [
      [`e.noOpinion(); mark();`, 0],
      [`async function main() { await null; e.decide('PreToolUse', 'deny', 'no'); mark(); }\nawait main(); mark();`, 2],
    ]) {
      assert.equal((await run(`${MARK}${body}`)).status, status, body);
      assert.equal(ranOn(), false, body);
    }
  });

  test('a later decision or crash changes nothing, even when the marker is swallowed', async () => {
    const swallow = (call) => `try { ${call}; } catch { /* a careless catch */ }\n`;
    const denied = await run(`${swallow(`e.decide('PreToolUse', 'deny', 'first')`)}e.noOpinion();`);
    assert.deepEqual(denied, { status: 2, stdout: '', stderr: 'first\n' });
    const silent = await run(`${swallow('e.noOpinion()')}e.decide('PreToolUse', 'deny', 'second');`);
    assert.deepEqual(silent, { status: 0, stdout: '', stderr: '' });
    const crashed = await run(`e.failClosedOnCrash('probe');\n${swallow(`e.decide('PreToolUse', 'ask', 'asked')`)}throw new Error('late');`);
    assert.equal(crashed.status, 0, crashed.stderr);
    assert.equal(JSON.parse(crashed.stdout).hookSpecificOutput.permissionDecision, 'ask');
  });
});

describe('a gate that fails before its input ends', () => {
  test('it refuses and ends although stdin is still open', async () => {
    const root = fs.mkdtempSync(path.join(DIR, 'armed-'));
    for (const dir of ['.git', '.emberdoor']) fs.mkdirSync(path.join(root, dir));
    const file = path.join(root, 'gate.mjs');
    fs.writeFileSync(file, `import * as e from '${LIB}';\ne.failClosedOnCrash('probe');\nsetTimeout(() => { throw new Error('early'); }, 100);\nawait e.readGateInput();\ne.noOpinion();\n`);
    // stdin is a pipe that is never closed.
    const child = spawn(process.execPath, [file], { cwd: root, stdio: ['pipe', 'ignore', 'ignore'] });
    assert.equal(await new Promise((resolve) => child.on('close', resolve)), 2);
  });
});

/** The text of the block that opens at the first `{` from `at`, and where it ends. */
function block(src, at) {
  let i = src.indexOf('{', at);
  const from = i;
  for (let depth = 0; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}' && (depth -= 1) === 0) break;
  }
  return { text: src.slice(from, i + 1), end: i + 1 };
}

describe('every hook ends this way', () => {
  const plugins = fs.readdirSync(PLUGINS).filter((p) => fs.existsSync(path.join(PLUGINS, p, 'hooks', 'hooks.json')));

  test('no hook or hook library calls process.exit', () => {
    const files = plugins.flatMap((p) => ['hooks', 'lib'].flatMap((d) => {
      const dir = path.join(PLUGINS, p, d);
      return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.mjs')).map((f) => path.join(dir, f)) : [];
    }));
    // check-preload.mjs is preloaded into checks, which are not hooks.
    const calls = files.filter((f) => path.basename(f) !== 'check-preload.mjs')
      .filter((f) => /^(?!\s*(?:\*|\/\/)).*process\.(?:really)?[eE]xit\s*\(/m.test(fs.readFileSync(f, 'utf8')));
    assert.deepEqual(calls, []);
  });

  test('a catch around a call that can end the hook passes the ending on', () => {
    const swallowing = [];
    for (const plugin of plugins) {
      const dir = path.join(PLUGINS, plugin, 'hooks');
      for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.mjs') && f !== 'hook-end.mjs')) {
        const src = fs.readFileSync(path.join(dir, name), 'utf8');
        const enders = new Set(['endHook', 'emit', 'decide', 'noOpinion', 'addContext', 'failClosed']);
        const calls = (text) => [...enders].some((f) => new RegExp(`(?<![.\\w])${f}\\(`).test(text));
        // A function of the hook that can end it counts as an ending call too.
        for (let size = 0; size !== enders.size;) {
          size = enders.size;
          for (const m of src.matchAll(/^(?:async )?function (\w+)\([^)]*\)/gm)) {
            if (calls(block(src, m.index + m[0].length).text)) enders.add(m[1]);
          }
        }
        for (const m of src.matchAll(/\btry \{/g)) {
          const tried = block(src, m.index);
          const caught = /^\s*catch(?: \((\w+)\))? \{/.exec(src.slice(tried.end));
          if (!caught || !calls(tried.text)) continue;
          const body = block(src, tried.end).text;
          if (!new RegExp(`^\\{\\s*if \\(isHookEnd\\(${caught[1]}\\)\\) throw ${caught[1]};`).test(body)) swallowing.push(`${plugin}/${name}`);
        }
      }
    }
    assert.deepEqual(swallowing, []);
  });

  test('the copy in the growth plugin is byte-identical', () => {
    const read = (...parts) => fs.readFileSync(path.join(PLUGINS, ...parts), 'utf8');
    assert.equal(read('emberdoor-growth', 'hooks', 'hook-end.mjs'), read('emberdoor-core', 'lib', 'hook-end.mjs'));
  });
});
