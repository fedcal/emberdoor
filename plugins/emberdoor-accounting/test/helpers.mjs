/** A copy of the invented month in a folder of its own, and the scripts run on it. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';

export const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = path.join(PLUGIN, 'test', 'fixtures');
/** A script that has not answered by then hangs: spawnSync stops it, and `exit` is null. */
const TIMEOUT_MS = 30_000;
const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

export const tempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'books-'));
  made.push(dir);
  return dir;
};

const start = (args) => spawnSync(process.execPath, args, { encoding: 'utf8', timeout: TIMEOUT_MS, maxBuffer: 1e9, input: '' });

/** The exit code of a run, and when it is another one, what the script said. */
export const exits = (r, code, what = '') => assert.equal(r.exit, code, `${what}\n${r.said ?? `${r.out}${r.err}`}`);

/** Run a few lines of module code in a process of its own, so that a loop without an end is stopped. */
export const inOwnProcess = (code) => start(['--input-type=module', '-e', code]);

/** A project that starts as test/fixtures/january, or as another folder there. */
export function month(fixture = 'january') {
  const root = tempDir();
  fs.cpSync(path.join(FIXTURES, fixture), root, { recursive: true });
  const at = (name) => path.join(root, '.emberdoor', name);
  const register = (id) => at(path.join('registers', id));
  return {
    root,
    remove: (name) => fs.rmSync(register(name)),
    config: (value) => fs.writeFileSync(at('config.json'), JSON.stringify(value)),
    /** Replace text in a register; it must be there, or the test would prove nothing. */
    edit(name, from, to) {
      const before = fs.readFileSync(register(name), 'utf8');
      if (!before.includes(from)) throw new Error(`${name} does not hold ${from}`);
      fs.writeFileSync(register(name), before.replace(from, to));
    },
    add: (name, lines) => fs.appendFileSync(register(name), `${lines.join('\n')}\n`),
    rows: (id) => JSON.parse(fs.readFileSync(register(`${id}.json`), 'utf8')).rows,
    put: (id, rows) => fs.writeFileSync(register(`${id}.json`), JSON.stringify({ register: id, rows })),
    has: (name) => fs.existsSync(register(name)),
    run(script, ...args) {
      const r = start([path.join(PLUGIN, 'scripts', script), ...args, '--root', root, '--json']);
      if (r.status === null) throw new Error(`${script} was stopped (${r.signal}): it did not answer in ${TIMEOUT_MS} ms`);
      const report = JSON.parse(r.stdout);
      return { exit: r.status, report, rules: report.findings.map((f) => f.rule), said: r.stdout };
    },
    /** The same, as a person reads it. */
    say(script, ...args) {
      const r = start([path.join(PLUGIN, 'scripts', script), ...args, '--root', root]);
      return { exit: r.status, out: r.stdout, err: r.stderr };
    },
  };
}

/** The month with its three entries sealed. */
export function sealedMonth() {
  const m = month();
  const r = m.run('seal-journal.mjs', 'entries', '--by', 'Ada Example');
  if (r.exit !== 0) throw new Error(r.said);
  return m;
}
