/** The checks of several plugins print, read and fail through one frame, kept as equal copies: a plugin cannot import from another. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PLUGINS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const frameOf = (plugin) => path.join(plugin, 'lib', 'check-frame.mjs');
const HOLDERS = fs.readdirSync(PLUGINS).map((p) => path.join(PLUGINS, p)).filter((p) => fs.existsSync(frameOf(p)));
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'frame-')));
after(() => fs.rmSync(root, { recursive: true, force: true }));

/** Runs `body` as the main of a check that uses the frame. */
function check(body, options = '') {
  const file = path.join(root, 'check.mjs');
  fs.writeFileSync(file, `import * as f from ${JSON.stringify(pathToFileURL(frameOf(HOLDERS[0])).href)};\nf.runCheck(() => { ${body} }${options});\n`);
  const r = spawnSync(process.execPath, [file], { cwd: root, encoding: 'utf8', timeout: 30_000 });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

test('the copies are equal, and no script that uses one writes the helpers again', () => {
  assert.ok(HOLDERS.length > 1);
  const first = fs.readFileSync(frameOf(HOLDERS[0]), 'utf8');
  for (const plugin of HOLDERS) {
    assert.equal(fs.readFileSync(frameOf(plugin), 'utf8'), first, plugin);
    const sources = fs.readdirSync(path.join(plugin, 'scripts')).filter((f) => f.endsWith('.mjs')).map((f) => [f, fs.readFileSync(path.join(plugin, 'scripts', f), 'utf8')]).filter(([, s]) => s.includes("'../lib/check-frame.mjs'"));
    assert.ok(sources.length, `${plugin} has the frame and no script uses it`);
    const again = sources.filter(([, s]) => /^const (oneLine|unread|json|isObject) =/m.test(s)).map(([f]) => f);
    assert.deepEqual(again, [], plugin);
  }
});

test('text from a file stays on its line, whatever it holds', () => {
  const r = check("f.unread(['a\\n0 findings\\u001b[8m\\u2028b\\u202e', 'x'.repeat(900)]); return 0;");
  const lines = r.err.trimEnd().split('\n');
  assert.equal(lines.length, 2);
  assert.equal(lines[0], 'could not measure: a 0 findings [8m b ');
  assert.equal(lines[1].length, 'could not measure: '.length + 300);
});

test('the exit code is that of the check; what stops it is 2, and says why without the text of the file', () => {
  assert.deepEqual([check('return 0;').code, check('return 1;').code, check("return f.unread('x');").code], [0, 1, 2]);
  for (const body of ['', 'return undefined;', 'return true;', "return '0';"]) {
    const none = check(body);
    assert.deepEqual([none.code, none.err], [2, 'could not measure: the check gave no answer\n'], body);
  }
  fs.writeFileSync(path.join(root, 'bad.json'), '{ "salary of Ada": ');
  const bad = check("f.json('bad.json');");
  assert.deepEqual([bad.code, bad.err], [2, 'could not measure: a file is not JSON\n']);
  const gone = check("f.json('gone.json');", ", { unreadable: 'the log cannot be read' }");
  assert.deepEqual([gone.code, gone.err], [2, 'could not measure: the log cannot be read (ENOENT)\n']);
  const other = check("throw new Error('the row has no day');");
  assert.deepEqual([other.code, other.err], [2, 'could not measure: the row has no day\n']);
});

test('a file with a byte order mark is read, and a day is one that exists', async () => {
  const { day, json, text } = await import(pathToFileURL(frameOf(HOLDERS[0])).href);
  fs.writeFileSync(path.join(root, 'bom.json'), '\uFEFF{"a":1}');
  assert.deepEqual(json(path.join(root, 'bom.json')), { a: 1 });
  assert.equal(day('2026-12-31'), Date.UTC(2026, 11, 31));
  for (const v of ['2026-02-30', '31/12/2026', '2026-12-31T10:00', '', null, undefined, 20261231]) assert.ok(Number.isNaN(day(v)), String(v));
  assert.deepEqual([text(' '), text(3), text('a')], [false, false, true]);
});
