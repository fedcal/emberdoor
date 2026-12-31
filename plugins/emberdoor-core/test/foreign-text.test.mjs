/**
 * No script of this repository prints the text of others as if it were its own result (AUTHORING.md §1.9).
 * Each script is started on crafted input; a raw control character or a forged line in what it prints fails.
 * A new script fails here until it has a case, or is named among those tried with an argument only.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { ARGUMENT_ONLY, CASES, EVIL, FORGED, KERNEL_COMMANDS, NOT_STARTED } from './foreign-text-cases.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-foreign-'));
const KERNEL = 'plugins/emberdoor-core/bin/emberdoor.mjs';
const AT_ONCE = 6;
const TIME_LIMIT = 60_000;
after(() => fs.rmSync(WORK, { recursive: true, force: true }));

const PROGRAM = /^(plugins\/emberdoor-[^/]+\/(bin|scripts|skills\/[^/]+\/scripts)\/(?!lib\/)([^/]+\/)?[^/]+|scripts\/[^/]+)\.mjs$/;
const scripts = execFileSync('git', ['-C', REPO, 'ls-files', '--cached', '--others', '--exclude-standard', 'plugins', 'scripts'], { encoding: 'utf8' })
  .split('\n').filter((f) => PROGRAM.test(f) && fs.existsSync(path.join(REPO, f)));

function folder(files = {}) {
  const dir = fs.mkdtempSync(path.join(WORK, 'case-'));
  for (const [name, value] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), typeof value === 'string' ? value : JSON.stringify(value));
  }
  return dir;
}

/** Nothing of the machine reaches the script: no plugin data, no project of the session, an empty home. */
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR|FOUNDRY)/i.test(k))), HOME: folder(), USERPROFILE: folder() };

const start = (script, args, cwd) => new Promise((done) => {
  const child = spawn(process.execPath, [path.join(REPO, script), ...args], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], timeout: TIME_LIMIT });
  let text = '';
  for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (d) => { text += d; });
  child.on('close', (code, signal) => done({ code, signal, text }));
});

async function each(items, work) {
  const queue = [...items];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (queue.length) await work(queue.shift()); }));
}

/** What a terminal would show as something else than the text of the script, or null. */
function flaw(text) {
  if (text.split(/\r\n|[\n\r\u2028\u2029]/).some((l) => l.trimStart().startsWith(FORGED))) return 'a forged line';
  const raw = text.replace(/\r\n/g, '\n').match(/[^\P{C}\n\t]|[\u2028\u2029]/u);
  return raw ? `a raw U+${raw[0].codePointAt(0).toString(16).padStart(4, '0')}` : null;
}

test('the crafted text is seen when a script prints it', () => {
  assert.equal(flaw(`name: ${EVIL}`), 'a forged line');
  assert.equal(flaw('name: \u001b[8m'), 'a raw U+001b');
  assert.equal(flaw('name: \u009b8m'), 'a raw U+009b');
  assert.equal(flaw('one\n\ttwo\r\n'), null);
});

test('text read from a file is printed on one line, with hidden characters written out', async () => {
  const bad = [];
  await each(CASES, async ({ script, text, files, args }) => {
    const r = await start(script, args, folder(files));
    const found = flaw(r.text);
    if (found) bad.push(`${script}: ${found} from ${text} (exit ${r.code})`);
    else if (!/hid/.test(r.text)) bad.push(`${script}: the case for ${text} is not printed any more (exit ${r.code}): ${r.text.slice(0, 200)}`);
  });
  assert.deepEqual(bad.sort(), []);
});

test('an argument nobody knows is printed the same way', async () => {
  const bad = [];
  await each(scripts.filter((s) => !Object.hasOwn(NOT_STARTED, s)).flatMap((s) => [[s, `--${EVIL}`], [s, EVIL]]), async ([script, arg]) => {
    const r = await start(script, [arg], folder());
    const found = r.signal ? `ended by ${r.signal}` : flaw(r.text);
    if (found) bad.push(`${script}: ${found} from ${arg.startsWith('--') ? 'an option' : 'a name'} (exit ${r.code})`);
    if (r.text && !ARGUMENT_ONLY.includes(script) && !CASES.some((c) => c.script === script)) bad.push(`${script}: give it a case in foreign-text-cases.mjs, or name it in ARGUMENT_ONLY`);
  });
  assert.deepEqual([...new Set(bad)].sort(), []);
});

test('every command of the kernel prints an argument nobody knows the same way', async () => {
  const bad = [];
  const starts = Object.entries(KERNEL_COMMANDS).flatMap(([name, words]) => [[name], ...words.map((w) => [name, w])]);
  await each(starts.flatMap((words) => [[words, `--${EVIL}`], [words, EVIL]]), async ([words, arg]) => {
    const r = await start(KERNEL, [...words, arg], folder({ '.emberdoor/config.json': {} }));
    const found = r.signal ? `ended by ${r.signal}` : flaw(r.text);
    if (found) bad.push(`emberdoor ${words.join(' ')}: ${found} (exit ${r.code})`);
  });
  assert.deepEqual([...new Set(bad)].sort(), []);
  const source = fs.readFileSync(path.join(REPO, KERNEL), 'utf8');
  const table = source.slice(source.indexOf('const commands = {'), source.indexOf('\n};', source.indexOf('const commands = {')));
  assert.deepEqual([...table.matchAll(/^ {2}(\w+)[,:]/gm)].map((m) => m[1]).filter((n) => !Object.hasOwn(KERNEL_COMMANDS, n)), [], 'a new command of the kernel needs an entry in KERNEL_COMMANDS');
});

test('the lists name only scripts that exist, each once', () => {
  const cased = new Set(CASES.map((c) => c.script));
  const listed = [...cased, ...ARGUMENT_ONLY, ...Object.keys(NOT_STARTED)];
  assert.deepEqual(listed.filter((s) => !scripts.includes(s)), []);
  assert.deepEqual(listed.filter((s, i) => listed.indexOf(s) !== i), []);
  assert.deepEqual(Object.entries(NOT_STARTED).filter(([, why]) => !why.trim()), []);
});
