// M159 · each task has its own database, files and worktree on one machine, and they can be removed: REQ-DELIV-029. The database client of these
// tests is a script, first on PATH, that keeps each database as a folder: no server is asked.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

import { addressFor, areaOf } from '../lib/task-area.mjs';
import { run } from '../lib/cli.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { git } from './fixtures/platform.mjs';
import { EMBERDOOR, cleanEnv, cleanTemps, emberdoor, emberdoorJson, project, tempDir, tenant } from './fixtures/project.mjs';

after(cleanTemps);
const [ONE, TWO] = ['ORD-142', 'ORD-143'];
const PASSWORD = ['MARKER', 'word'].join('-');
const addressOf = (name) => Object.assign(new URL(`postgresql://db.example.test:5433/${name}`), { username: 'tester', password: PASSWORD }).href;
const ADDRESS = addressOf('postgres');
const THROWAWAY = { databaseUrl: 'TEST_DATABASE_URL', database: 'orders_{item}', files: 'tmp/tasks/{item}' };

const CLIENT = `import fs from 'node:fs'; import path from 'node:path';
const state = STATE;
const args = process.argv.slice(2);
const sql = fs.readFileSync(0, 'utf8');
fs.appendFileSync(path.join(state, 'calls'), JSON.stringify({ args, sql, host: process.env.PGHOST, port: process.env.PGPORT, password: process.env.PGPASSWORD, own: 'OTHER_SECRET' in process.env }) + '\\n');
if (fs.existsSync(path.join(state, 'down'))) process.exit(2);
const mark = args.find((a) => a.startsWith('mark='))?.slice(5) ?? '';
const [, name] = /"([a-z0-9_]+)"/.exec(sql) ?? /datname = '([a-z0-9_]+)'/.exec(sql);
const at = path.join(state, 'databases', name);
if (sql.startsWith('SELECT')) { if (fs.existsSync(at)) console.log('found:' + fs.readFileSync(path.join(at, 'mark'), 'utf8')); }
else if (sql.startsWith('CREATE')) { try { fs.mkdirSync(at); } catch { process.exit(3); } fs.writeFileSync(path.join(at, 'mark'), ''); }
else if (sql.startsWith('COMMENT')) fs.writeFileSync(path.join(at, 'mark'), mark);
else if (sql.startsWith('DROP')) { if (fs.existsSync(path.join(at, 'busy'))) process.exit(3); fs.rmSync(at, { recursive: true }); }
else process.exit(64);
`;

/** A clone with a worktree for each of the two items, as \`pick\` makes them, and a server that is a folder. */
function machine({ throwaway = THROWAWAY, edit = (t) => t, env = {} } = {}) {
  const [bin, state] = [tempDir('fake-client-'), tempDir('server-')];
  fs.mkdirSync(path.join(state, 'databases'));
  const script = path.join(bin, 'client.mjs');
  fs.writeFileSync(script, CLIENT.replace('STATE;', `${JSON.stringify(state)};`));
  fs.writeFileSync(path.join(bin, 'psql'), `#!/bin/sh\nexec '${process.execPath}' '${script}' "$@"\n`, { mode: 0o755 });
  const root = project(tenant((t) => { t.tasks = { throwaway }; return edit(t) ?? t; }));
  fs.writeFileSync(path.join(root, '.gitignore'), 'tmp/\n');
  git(root, ['init', '-q', '-b', 'main']);
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'start']);
  const origin = tempDir('origin-');
  git(origin, ['init', '-q', '--bare']);
  git(root, ['remote', 'add', 'origin', origin]);
  git(root, ['push', '-q', '-u', 'origin', 'main']);
  const places = Object.fromEntries([ONE, TWO].map((item) => {
    const at = path.join(tempDir('work-'), item);
    git(root, ['worktree', 'add', '-q', '-b', `feature/${item}`, at]);
    return [item, fs.realpathSync(at)];
  }));
  const PATH = `${bin}${path.delimiter}${process.env.PATH ?? process.env.Path}`;
  const shell = { PATH, TEST_DATABASE_URL: ADDRESS, OTHER_SECRET: 'x', ...env };
  return {
    root, places, state, shell,
    call: (at, args) => emberdoorJson(at, args, { env: shell }),
    databases: () => fs.readdirSync(path.join(state, 'databases')).sort(),
    calls: () => { try { return fs.readFileSync(path.join(state, 'calls'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; } },
  };
}
/** The tests of the project: each writes one row and one file, waits until the other did too, and says what it sees. */
const SUITE = `import fs from 'node:fs'; import path from 'node:path';
const [state] = process.argv.slice(2);
const own = path.join(state, 'databases', new URL(process.env.TEST_DATABASE_URL).pathname.slice(1));
fs.writeFileSync(path.join(own, 'row-' + process.env.EMBERDOOR_TASK), '');
fs.writeFileSync(path.join(process.env.EMBERDOOR_TASK_FILES, 'file-' + process.env.EMBERDOOR_TASK), '');
fs.writeFileSync(path.join(state, 'met-' + process.env.EMBERDOOR_TASK), '');
const until = Date.now() + 30000;
while (fs.readdirSync(state).filter((f) => f.startsWith('met-')).length < 2) { if (Date.now() > until) process.exit(9); await new Promise((r) => setTimeout(r, 20)); }
fs.writeFileSync(path.join(state, 'saw-' + process.env.EMBERDOOR_TASK), JSON.stringify({ rows: fs.readdirSync(own).filter((f) => f.startsWith('row-')), files: fs.readdirSync(process.env.EMBERDOOR_TASK_FILES).filter((f) => f.startsWith('file-')) }));
`;
const inBackground = (m, at, args) => new Promise((resolve) => {
  const child = spawn(process.execPath, [EMBERDOOR, 'delivery', ...args], { cwd: at, env: cleanEnv({ EMBERDOOR_PROJECT_DIR: at, ...m.shell }), stdio: 'ignore' });
  child.on('close', resolve);
});
/** On Windows only a real program is started without a shell, and a script is none. */
const skip = process.platform === 'win32' ? 'a script cannot stand in for the client there' : false;

describe('two tasks on one machine (-029)', { skip }, () => {
  test('they run their suites at the same time, and neither sees the rows or the files of the other', async () => {
    const m = machine();
    const suite = path.join(tempDir(), 'suite.mjs');
    fs.writeFileSync(suite, SUITE);
    const ends = await Promise.all([ONE, TWO].map((item) => inBackground(m, m.places[item], ['area', item, '--', process.execPath, suite, m.state])));
    assert.deepEqual(ends, [0, 0]);
    for (const item of [ONE, TWO]) assert.deepEqual(JSON.parse(fs.readFileSync(path.join(m.state, `saw-${item}`), 'utf8')), { rows: [`row-${item}`], files: [`file-${item}`] });
    assert.deepEqual(m.databases(), ['orders_ord_142', 'orders_ord_143']);
  });

  test('asked again it finds the same area; the end of the command is told; the address is never on a command line or printed', () => {
    const m = machine();
    const at = m.places[ONE];
    const first = m.call(at, ['area', ONE]);
    assert.deepEqual([first.status, first.data.database, first.data.files.status], [0, { name: 'orders_ord_142', status: 'made', variable: 'TEST_DATABASE_URL' }, 'made'], first.all);
    const again = m.call(at, ['area', ONE]);
    assert.deepEqual([again.status, again.data.database.status, again.data.files.status], [0, 'there', 'there']);
    const red = emberdoor(at, ['area', ONE, '--', process.execPath, '-e', 'process.exit(process.argv.includes("--yes") ? 7 : 8)', 'x', '--yes'], { env: m.shell });
    assert.equal(red.status, 1);
    assert.match(red.out, /Failed: the command ended with exit 7/, 'what stands after -- is of the command');
    assert.ok(![first, again, red].some((r) => r.all.includes(PASSWORD)));
    const calls = m.calls();
    assert.ok(calls.every((c) => c.password === PASSWORD && c.host === 'db.example.test' && c.port === '5433' && !c.own && !JSON.stringify(c.args).includes(PASSWORD)));
  });
});

describe('clean (-029)', { skip }, () => {
  test('it removes the database, the files and the worktree of one task, and nothing of the other', () => {
    const m = machine();
    for (const item of [ONE, TWO]) assert.equal(m.call(m.places[item], ['area', item]).status, 0);
    const r = m.call(m.root, ['clean', ONE, '--yes']);
    assert.deepEqual([r.status, r.data.verdict, r.data.database.status, r.data.worktrees.map((w) => w.status)], [0, 'cleaned', 'removed', ['removed']], r.all);
    assert.deepEqual([m.databases(), fs.existsSync(m.places[ONE]), fs.existsSync(path.join(m.places[TWO], 'tmp', 'tasks', TWO))], [['orders_ord_143'], false, true]);
    assert.match(git(m.root, ['branch', '--list', `*${ONE}`]), /feature\/ORD-142/, 'a commit is never lost');
    assert.deepEqual([m.call(m.root, ['clean', TWO, '--yes']).status, m.databases()], [0, []]);
    assert.equal(m.call(m.root, ['clean', TWO, '--yes']).status, 0, 'a second time there is nothing to do');
  });

  test('a worktree with work that is not committed stays and is named, and the data is gone all the same', () => {
    for (const change of [(at) => fs.writeFileSync(path.join(at, 'new.txt'), 'x'), (at) => fs.appendFileSync(path.join(at, '.gitignore'), 'x\n')]) {
      const m = machine();
      const at = m.places[ONE];
      assert.equal(m.call(at, ['area', ONE]).status, 0);
      change(at);
      const r = m.call(m.root, ['clean', ONE, '--yes']);
      assert.deepEqual([r.status, r.data.verdict, fs.existsSync(at), m.databases()], [1, 'kept', true, []], r.all);
      assert.ok(r.data.reason.includes(at) && /not committed/.test(r.data.reason), r.data.reason);
      assert.ok(!fs.existsSync(path.join(at, 'tmp', 'tasks', ONE)));
    }
    const inside = machine();
    assert.match(inside.call(inside.places[ONE], ['clean', ONE, '--yes']).data.reason, /runs in it/);
  });

  /** `clean` with a person who answers; `during` happens between the list and the answer. */
  const asPerson = async (m, answer, during = () => {}) => {
    const said = [];
    const person = { interactive: answer !== null, ask: async () => { said.push('?'); during(); return answer; } };
    const exit = await run(['clean', ONE], { root: m.root, kernel, person, env: cleanEnv({ ...m.shell }), out: (s) => said.push(s), errOut: () => {} });
    return { exit, before: said.slice(0, said.indexOf('?')).join('\n'), all: said.join('\n') };
  };

  test('what git ignores goes with the worktree, so every name is shown before the yes; without a yes nothing goes', async () => {
    const m = machine();
    const at = m.places[ONE];
    assert.equal(m.call(at, ['area', ONE]).status, 0);
    fs.appendFileSync(path.join(m.root, '.git', 'info', 'exclude'), '.env\nnode_modules/\n');
    fs.writeFileSync(path.join(at, '.env'), PASSWORD);
    fs.mkdirSync(path.join(at, 'node_modules', 'a'), { recursive: true });
    fs.writeFileSync(path.join(at, 'node_modules', 'a', 'index.js'), '');
    // The folder of the task stands in a folder that git ignores whole, and so does something else.
    fs.writeFileSync(path.join(at, 'tmp', 'notes.txt'), 'x');
    const everything = () => [fs.existsSync(path.join(at, '.env')), fs.existsSync(path.join(at, 'tmp', 'tasks', ONE)), m.databases().length];
    for (const answer of ['no', '', null]) {
      const r = await asPerson(m, answer);
      assert.deepEqual([r.exit, everything()], [1, [true, true, 1]], r.all);
    }
    const unasked = m.call(m.root, ['clean', ONE]);
    assert.deepEqual([unasked.status, unasked.data.verdict, unasked.data.worktrees[0].ignored.sort()], [1, 'refused', ['.env', 'node_modules/', 'tmp/notes.txt']], unasked.all);
    const r = await asPerson(m, 'yes');
    assert.deepEqual([r.exit, fs.existsSync(at), m.databases()], [0, false, []], r.all);
    for (const name of [at, '.env', 'node_modules/', 'tmp/notes.txt', 'orders_ord_142', path.join('tmp', 'tasks', ONE)]) assert.ok(r.before.includes(name), `${name}: ${r.before}`);
    assert.ok(!r.all.includes(PASSWORD), 'the name, and never what is in it');
  });

  test('a worktree in which `area` never ran is of a person: it stays, with its .env, whatever is answered', async () => {
    const m = machine();
    const at = m.places[ONE];
    fs.appendFileSync(path.join(m.root, '.git', 'info', 'exclude'), '.env\n');
    fs.writeFileSync(path.join(at, '.env'), PASSWORD);
    // The data of the task was made from the clone itself.
    assert.equal(m.call(m.root, ['area', ONE]).status, 0);
    const r = m.call(m.root, ['clean', ONE, '--yes']);
    assert.deepEqual([r.status, r.data.verdict, fs.existsSync(path.join(at, '.env')), m.databases()], [1, 'kept', true, []], r.all);
    assert.match(r.data.reason, /`area` never ran in it/);
    assert.equal((await asPerson(m, 'yes')).exit, 1);
    // One of another task does not count for this one.
    assert.equal(m.call(at, ['area', TWO]).status, 0);
    assert.equal(m.call(m.root, ['clean', ONE, '--yes']).status, 1);
    assert.ok(fs.existsSync(path.join(at, '.env')));
  });

  test('--yes is not enough for a file that git ignores, or for a commit that is on no remote: a person has to read them', async () => {
    const more = {
      '.env': (m, at) => { fs.appendFileSync(path.join(m.root, '.git', 'info', 'exclude'), '.env\n'); fs.writeFileSync(path.join(at, '.env'), 'x'); },
      '1 commits that are on no remote': (m, at) => { fs.writeFileSync(path.join(at, 'work.txt'), 'x'); git(at, ['add', '-A']); git(at, ['commit', '-q', '-m', 'work']); },
    };
    for (const [name, make] of Object.entries(more)) {
      const m = machine();
      const at = m.places[ONE];
      assert.equal(m.call(at, ['area', ONE]).status, 0);
      make(m, at);
      const script = m.call(m.root, ['clean', ONE, '--yes']);
      assert.deepEqual([script.status, script.data.verdict, fs.existsSync(at)], [1, 'kept', true], script.all);
      assert.match(script.data.reason, /--yes is not enough/);
      const read = await asPerson(m, 'yes');
      assert.deepEqual([read.exit, fs.existsSync(at)], [0, false], read.all);
      assert.ok(read.before.includes(name), read.before);
      assert.match(git(m.root, ['branch', '--list', `*${ONE}`]), /feature\/ORD-142/);
    }
  });

  test('a file that appears after the list was shown was not agreed to: the worktree stays', async () => {
    const m = machine();
    const at = m.places[ONE];
    assert.equal(m.call(at, ['area', ONE]).status, 0);
    fs.appendFileSync(path.join(m.root, '.git', 'info', 'exclude'), '.env\n');
    const r = await asPerson(m, 'yes', () => fs.writeFileSync(path.join(at, '.env'), 'x'));
    assert.deepEqual([r.exit, fs.existsSync(path.join(at, '.env'))], [1, true]);
    assert.match(r.all, /not shown before the yes: \.env/);
  });

  test('more names than a person can read, or a worktree that was moved by hand: it stays, and why is said', () => {
    const m = machine();
    const at = m.places[ONE];
    assert.equal(m.call(at, ['area', ONE]).status, 0);
    fs.appendFileSync(path.join(m.root, '.git', 'info', 'exclude'), '*.local\n');
    for (let i = 0; i < 101; i += 1) fs.writeFileSync(path.join(at, `${i}.local`), '');
    const many = m.call(m.root, ['clean', ONE, '--yes']);
    assert.deepEqual([many.status, fs.existsSync(at)], [1, true]);
    assert.match(many.data.reason, /101 files and folders that git ignores/);
    fs.renameSync(m.places[TWO], `${m.places[TWO]}-moved`);
    const moved = m.call(m.root, ['clean', TWO, '--yes']);
    assert.equal(moved.status, 1);
    assert.match(moved.data.reason, /moved or removed by hand/);
  });

  test('a database or a folder that was not made for this task is left alone', () => {
    const m = machine();
    const at = path.join(m.state, 'databases', 'orders_ord_142');
    fs.mkdirSync(at);
    for (const mark of ['', 'emberdoor another ORD-142']) {
      fs.writeFileSync(path.join(at, 'mark'), mark);
      for (const command of ['area', 'clean']) assert.deepEqual([m.call(m.places[ONE], [command, ONE]).status, m.databases()], [1, ['orders_ord_142']], `${command} ${mark}`);
    }
    const n = machine();
    const folder = path.join(n.places[ONE], 'tmp', 'tasks', ONE);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'mine.txt'), 'x');
    assert.deepEqual([n.call(n.places[ONE], ['area', ONE]).status, n.databases()], [1, []]);
    assert.equal(n.call(n.root, ['clean', ONE, '--yes']).status, 1);
    assert.ok(fs.existsSync(path.join(folder, 'mine.txt')));
  });

  test('a link on the way is not followed, and a folder with files that git follows is not throwaway', () => {
    const m = machine();
    const elsewhere = tempDir();
    fs.mkdirSync(path.join(elsewhere, ONE));
    fs.writeFileSync(path.join(elsewhere, ONE, '.emberdoor-task'), `emberdoor ${tenant().tenant} ${ONE}\n`);
    fs.mkdirSync(path.join(m.root, 'tmp'));
    fs.symlinkSync(elsewhere, path.join(m.root, 'tmp', 'tasks'));
    assert.equal(m.call(m.root, ['clean', ONE, '--yes']).status, 1);
    assert.ok(fs.existsSync(path.join(elsewhere, ONE, '.emberdoor-task')));
    const n = machine({ throwaway: { files: 'backend/{item}' } });
    fs.mkdirSync(path.join(n.root, 'backend', ONE), { recursive: true });
    fs.writeFileSync(path.join(n.root, 'backend', ONE, 'Main.java'), 'x');
    git(n.root, ['add', '-A']);
    const r = n.call(n.root, ['area', ONE]);
    assert.equal(r.status, 1);
    assert.match(r.data.reason, /git follows files/);
  });

  test('a server that does not answer, or a database that is in use, is exit 2 and never "clean"', () => {
    const m = machine();
    assert.equal(m.call(m.places[ONE], ['area', ONE]).status, 0);
    fs.writeFileSync(path.join(m.state, 'databases', 'orders_ord_142', 'busy'), '');
    const busy = m.call(m.root, ['clean', ONE, '--yes']);
    assert.deepEqual([busy.status, m.databases()], [2, ['orders_ord_142']]);
    assert.match(busy.data.reason, /still connected/);
    fs.writeFileSync(path.join(m.state, 'down'), '');
    assert.equal(m.call(m.places[TWO], ['area', TWO]).status, 2);
    assert.equal(m.call(m.root, ['clean', TWO, '--yes']).status, 2);
  });
});

describe('an address that is not marked throwaway is refused (-029)', () => {
  const refusal = (throwaway, { env = { TEST_DATABASE_URL: ADDRESS }, edit = () => {} } = {}) => {
    const t = tenant((x) => { if (throwaway) x.tasks = { throwaway }; edit(x); });
    const r = areaOf(t, ONE, env);
    return [r.status, r.reason ?? ''];
  };
  const production = (names) => ({ edit: (t) => { t.environments.find((e) => e.role === 'production').credentials = names; } });
  const cases = [
    ['nothing is marked', null, {}, 'refused', /marks no server and no folder/],
    ['the address is not named', { database: 'orders_{item}' }, {}, 'refused', /not marked as throwaway/],
    ['no {item} in the database', { ...THROWAWAY, database: 'orders' }, {}, 'refused', /same database/],
    ['no {item} in the folder', { ...THROWAWAY, files: 'tmp' }, {}, 'refused', /same folder/],
    ['a name that is too long', { ...THROWAWAY, database: `${'a'.repeat(57)}{item}` }, {}, 'refused', /at most 63/],
    ['the variable is one of an environment', THROWAWAY, production(['TEST_DATABASE_URL']), 'refused', /production/],
    ['another variable leads to the same server', THROWAWAY, { ...production(['LIVE_URL']), env: { TEST_DATABASE_URL: ADDRESS, LIVE_URL: 'postgresql://x@DB.example.test:5433/live' } }, 'refused', /LIVE_URL/],
    ['the variable is empty', THROWAWAY, { env: {} }, 'could-not-measure', /TEST_DATABASE_URL.*not set/],
    ['it is no address', THROWAWAY, { env: { TEST_DATABASE_URL: PASSWORD } }, 'could-not-measure', /not the address/],
  ];
  for (const [name, throwaway, options, status, why] of cases) {
    test(name, () => {
      const [found, reason] = refusal(throwaway, options);
      assert.equal(found, status);
      assert.match(reason, why);
      assert.ok(!reason.includes(PASSWORD));
    });
  }

  test('both commands refuse it, and the server is not asked', { skip }, () => {
    const m = machine({ throwaway: { database: 'orders_{item}' } });
    for (const command of ['area', 'clean']) assert.equal(m.call(m.root, [command, ONE]).status, 1, command);
    const live = machine({ edit: (t) => { t.environments.find((e) => e.role === 'production').credentials = ['LIVE_TOKEN']; }, env: { LIVE_TOKEN: 'x' } });
    const held = live.call(live.root, ['area', ONE]);
    assert.equal(held.status, 1);
    assert.match(held.data.reason, /LIVE_TOKEN/);
    const other = machine({ env: { TEST_DATABASE_URL: 'mysql://root@localhost/x' } });
    assert.match(other.call(other.root, ['area', ONE]).data.reason, /knows no database server of the kind mysql/);
    assert.deepEqual([...m.calls(), ...live.calls(), ...other.calls()], []);
  });

  test('the address of the task keeps the rest of the address', () => {
    assert.equal(addressFor({ url: new URL(`${ADDRESS}?sslmode=require`), name: 'orders_ord_142' }), `${addressOf('orders_ord_142')}?sslmode=require`);
  });
});
