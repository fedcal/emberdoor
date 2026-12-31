/**
 * Switched off in a terminal, with no session open, the plugin runs nothing and its files stay. The kernel deletes
 * them at the start of a session, and only when it is sure and has told the person (M66, clean removal). The rows
 * of the table are those of the review that found the first version deleting the record of a person with the office on.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { dataFolder, hook, payload, PLUGIN, recordOf } from './helpers.mjs';
import { putIn } from './project-folder.mjs';

const KERNEL = path.join(PLUGIN, '..', 'emberdoor-core');
const skip = fs.existsSync(KERNEL) ? false : 'not measured: the kernel is not beside this plugin';
const { tidySwitchedOffOffice, WAIT_MS } = skip ? {} : await import(new URL(`file://${path.join(KERNEL, 'lib', 'office-switched-off.mjs')}`));
const KEY = 'emberdoor-office@emberdoor';
const ON = { enabledPlugins: { [KEY]: true } };
const OFF = { enabledPlugins: { [KEY]: false } };
const DAY = 86_400_000;
const NOW = Date.parse('2027-01-10T09:00:00Z');
const noRights = process.platform === 'win32' || process.getuid?.() === 0;

/** A person with the office off in their settings, one project, and a record. `change` then makes the case. */
function person(t, change = () => ({})) {
  const home = fs.realpathSync(dataFolder(t));
  const mine = path.join(home, 'mine');
  fs.mkdirSync(path.join(mine, '.git'), { recursive: true });
  const put = (rel, content) => putIn(home, rel, content);
  const projects = (...more) => put('.claude.json', { projects: Object.fromEntries([mine, ...more].map((p) => [p, {}])) });
  put('.claude/settings.json', OFF);
  projects();
  const { data = '.claude/plugins/data/emberdoor-office-emberdoor', env = {}, managed = [], after } = change({ home, mine, put, projects }) ?? {};
  const folder = path.join(home, data);
  const kernelData = path.join(home, 'kernel-data');
  fs.mkdirSync(kernelData);
  put(`${data}/events.jsonl`, 'x\n');
  const start = (session, now = NOW, more = {}) => tidySwitchedOffOffice({ root: mine, session, now, home, managedDirs: managed, env: { CLAUDE_PLUGIN_DATA: kernelData, ...env }, ...more });
  return { after, home, mine, put, projects, folder, kernelData, start, isThere: () => fs.existsSync(recordOf(folder)) };
}

test('off for the person: told first, deleted a week later, and both are said', { skip }, (t) => {
  const p = person(t);
  putIn(p.folder, 'events.1.jsonl', 'y\n');
  putIn(p.folder, 'notes.txt', 'a file the plugin never wrote\n');
  const [told, ...more] = p.start('s-1');
  assert.deepEqual(more, []);
  assert.match(told, /switched off in your settings.*still in .*emberdoor-office-emberdoor\. .*after 2027-01-17.*`emberdoor uninstall`/);
  assert.deepEqual(p.start('s-1', NOW + 2 * WAIT_MS), [], 'the same session, compacted later, is not a later start');
  assert.deepEqual(p.start('s-2', NOW + WAIT_MS - 1), []);
  assert.deepEqual(p.start('s-3', NOW - DAY), [], 'a clock put back');
  assert.ok(p.isThere());
  const [deleted] = p.start('s-4', NOW + WAIT_MS);
  assert.match(deleted, /was deleted from .*`emberdoor uninstall`/);
  assert.deepEqual(fs.readdirSync(p.folder), ['notes.txt']);
  assert.deepEqual(p.start('s-5', NOW + 2 * WAIT_MS), []);
});

test('a record that grew after the warning stays for good, said once: the office is on in a way the settings do not show', { skip }, (t) => {
  const p = person(t);
  p.start('s-1');
  fs.appendFileSync(recordOf(p.folder), 'a session with --settings\n');
  const [grew] = p.start('s-2', NOW + WAIT_MS);
  assert.match(grew, /something wrote in its record.*keeps the record.*`emberdoor uninstall`/);
  for (const i of [2, 3, 4]) assert.deepEqual(p.start(`s-${i + 1}`, NOW + i * WAIT_MS), []);
  p.put('.claude/remote-settings.json', 'not json');
  assert.deepEqual(p.start('s-8', NOW + 8 * WAIT_MS), []);
  p.put('.claude/remote-settings.json', {});
  for (const i of [9, 10, 11]) assert.deepEqual(p.start(`s-${i}`, NOW + i * WAIT_MS), []);
  assert.ok(p.isThere());
});

test('the same size with another time is a record that changed', { skip }, (t) => {
  const p = person(t);
  p.start('s-1');
  fs.utimesSync(recordOf(p.folder), new Date(NOW), new Date(NOW));
  assert.match(p.start('s-2', NOW + WAIT_MS)[0], /something wrote/);
  assert.ok(p.isThere());
});

test('switched on again and off again, the wait starts from the beginning', { skip }, (t) => {
  const p = person(t);
  p.start('s-1');
  p.put('.claude/settings.json', ON);
  assert.deepEqual(p.start('s-2', NOW + WAIT_MS), []);
  p.put('.claude/settings.json', OFF);
  assert.match(p.start('s-3', NOW + WAIT_MS)[0], /after 2027-01-24/);
  assert.ok(p.isThere());
});

/* Each row: what the person has, and what is said at the first start. `on` says nothing, `doubt` says once that the record stays. */
const linked = ({ home, projects }) => { fs.mkdirSync(path.join(home, 'other', '.git'), { recursive: true }); projects(path.join(home, 'other')); };
/** Closed now, and opened again before the folder of the test is removed. */
const closed = (file) => { fs.chmodSync(file, 0); return () => fs.chmodSync(file, 0o755); };
const ROWS = {
  'on for the person': ['on', ({ put }) => put('.claude/settings.json', ON)],
  'off for the person, on in this project': ['on', ({ put }) => put('mine/.claude/settings.local.json', ON)],
  'on in another listed project': ['on', (p) => { linked(p); p.put('other/.claude/settings.json', ON); }],
  'on in managed-settings.json': ['on', ({ home, put }) => { put('m/managed-settings.json', ON); return { managed: [path.join(home, 'm')] }; }],
  'on in managed-settings.d': ['on', ({ home, put }) => { put('m/managed-settings.d/a.json', ON); return { managed: [path.join(home, 'm')] }; }],
  'on in the settings the server sent': ['on', ({ put }) => put('.claude/remote-settings.json', ON)],
  'on from a marketplace with another name': ['on', ({ put }) => { put('.claude/settings.json', { enabledPlugins: { [KEY]: false, 'emberdoor-office@my-tools': true } }); return { data: '.claude/plugins/data/emberdoor-office-my-tools' }; }],
  'no key for the plugin anywhere': ['doubt', ({ put }) => put('.claude/settings.json', {})],
  'off by the key of another marketplace': ['doubt', () => ({ data: '.claude/plugins/data/emberdoor-office-my-tools' })],
  'off in one project only, not for the person': ['doubt', ({ put }) => { put('.claude/settings.json', {}); put('mine/.claude/settings.json', OFF); }],
  'gone from the list of installed plugins, its data kept': ['doubt', ({ put }) => { put('.claude/settings.json', {}); put('.claude/plugins/installed_plugins.json', { version: 2, plugins: {} }); }],
  'managed-settings.d cannot be listed': ['doubt', ({ home, put }) => { put('m/managed-settings.d/a.json', ON); return { managed: [path.join(home, 'm')], after: closed(path.join(home, 'm', 'managed-settings.d')) }; }, noRights],
  'managed-settings.json cannot be read': ['doubt', ({ home, put }) => { put('m/managed-settings.json', ON); return { managed: [path.join(home, 'm')], after: closed(path.join(home, 'm', 'managed-settings.json')) }; }, noRights],
  'a listed project is on a disk that is not here': ['doubt', ({ home, projects }) => projects(path.join(home, 'NotMounted', 'p'))],
  'a folder of plugins shared with another configuration': ['doubt', ({ home, put }) => { put('work/.claude.json', { projects: {} }); put('work/settings.json', OFF); put('.claude/settings.json', ON); return { env: { CLAUDE_CONFIG_DIR: path.join(home, 'work'), CLAUDE_CODE_PLUGIN_CACHE_DIR: path.join(home, 'pc') }, data: 'pc/data/emberdoor-office-emberdoor' }; }],
  'no list of the projects': ['doubt', ({ put }) => put('.claude.json', {})],
  'the projects are a list': ['doubt', ({ put }) => put('.claude.json', { projects: [] })],
  'no .claude.json': ['doubt', ({ home }) => fs.rmSync(path.join(home, '.claude.json'))],
  '.claude.json is not JSON': ['doubt', ({ put }) => put('.claude.json', 'not json')],
  'enabledPlugins is a list that names it': ['doubt', ({ put }) => put('.claude/settings.json', { enabledPlugins: [KEY] })],
  'the value is neither true nor false': ['doubt', ({ put }) => put('.claude/settings.json', { enabledPlugins: { [KEY]: ['1.x'] } })],
  'settings.json is a folder': ['doubt', ({ home }) => { const f = path.join(home, '.claude', 'settings.json'); fs.rmSync(f); fs.mkdirSync(f); }],
  'settings.json is a link that leads nowhere': ['doubt', ({ home, put }) => { put('.claude/remote-settings.json', {}); const f = path.join(home, 'mine', '.claude', 'settings.json'); fs.mkdirSync(path.dirname(f)); fs.symlinkSync(path.join(home, 'gone.json'), f); }, process.platform === 'win32'],
  'the .claude folder of a project is a link that leads nowhere': ['doubt', ({ home }) => fs.symlinkSync(path.join(home, 'gone'), path.join(home, 'mine', '.claude')), process.platform === 'win32'],
  'settings.json is empty': ['doubt', ({ put }) => put('.claude/settings.json', '')],
  'settings.json has comments': ['doubt', ({ put }) => put('.claude/settings.json', `// x\n${JSON.stringify(OFF)}`)],
  'settings.json of another project is not JSON': ['doubt', (p) => { linked(p); p.put('other/.claude/settings.json', 'not json'); }],
};
for (const [name, [answer, change, cannot]] of Object.entries(ROWS)) {
  test(`kept, ${answer === 'on' ? 'in silence' : 'and said once'}: ${name}`, { skip: skip || (cannot && 'not possible on this system') }, (t) => {
    const p = person(t, change);
    let said;
    let later;
    try {
      said = p.start('s-1');
      later = [1, 2, 3].flatMap((i) => p.start(`later-${i}`, NOW + i * 5 * WAIT_MS));
    } finally { p.after?.(); }
    assert.deepEqual(later, []);
    if (answer === 'on') assert.deepEqual(said, []);
    else { assert.equal(said.length, 1); assert.match(said[0], /cannot tell whether that plugin is off everywhere, so it keeps the record.*`emberdoor uninstall`/); }
    assert.ok(p.isThere());
  });
}

/* What no file shows. The office that is on there writes in its record, and that alone keeps it. */
const UNSEEN = {
  'on with --settings': () => {},
  'on in a subfolder of a listed repository': (p) => { linked(p); p.put('other/pkg/.claude/settings.json', ON); },
  'on in a worktree Claude Code has no note of': (p) => { linked(p); p.put('wt/.claude/settings.local.json', ON); },
};
for (const [name, change] of Object.entries(UNSEEN)) {
  test(`warned, then kept because it is in use: ${name}`, { skip }, (t) => {
    const p = person(t, change);
    assert.match(p.start('s-1')[0], /switched off in your settings/);
    fs.appendFileSync(recordOf(p.folder), 'a session there\n');
    assert.match(p.start('s-2', NOW + WAIT_MS)[0], /something wrote in its record/);
    assert.deepEqual(p.start('s-3', NOW + 9 * WAIT_MS), []);
    assert.ok(p.isThere());
  });
}

test('a second configuration, with its own folder of plugins, is asked about its own record only', { skip }, (t) => {
  const p = person(t, ({ home, put }) => { put('.claude/settings.json', ON); put('work/.claude.json', { projects: {} }); put('work/settings.json', OFF); return { env: { CLAUDE_CONFIG_DIR: path.join(home, 'work') }, data: 'work/plugins/data/emberdoor-office-emberdoor' }; });
  p.put('.claude/plugins/data/emberdoor-office-emberdoor/events.jsonl', 'x\n');
  p.start('s-1');
  assert.match(p.start('s-2', NOW + WAIT_MS)[0], /was deleted from .*work/);
  assert.ok(fs.existsSync(path.join(p.home, '.claude/plugins/data/emberdoor-office-emberdoor/events.jsonl')));
});

test('without a place for its note, or with a note it cannot read, nothing is deleted', { skip }, (t) => {
  const p = person(t);
  p.start('s-1');
  const none = path.join(p.home, 'none');
  assert.deepEqual(p.start('s-2', NOW + WAIT_MS, { env: {} }), []);
  assert.deepEqual(p.start('s-2', NOW + WAIT_MS, { env: { CLAUDE_PLUGIN_DATA: none } }), []);
  assert.deepEqual(p.start(undefined, NOW + WAIT_MS), []);
  for (const wrong of ['not json', '[]', JSON.stringify({ [p.folder]: 'told' }), JSON.stringify({ [p.folder]: { state: 'told' } })]) {
    putIn(p.kernelData, 'office-record.json', wrong);
    p.start('s-3', NOW + WAIT_MS);
    assert.ok(p.isThere(), wrong);
  }
});

test('a plugin given on the command line is in no settings file, so its record stays, in silence', { skip }, (t) => {
  const p = person(t, () => ({ data: '.claude/plugins/data/emberdoor-office-inline' }));
  for (const i of [0, 1, 2]) assert.deepEqual(p.start(`s-${i}`, NOW + i * WAIT_MS), []);
  assert.ok(p.isThere());
});

test('a link in the place of the record is not followed', { skip: skip || (process.platform === 'win32' && 'links need a permission on Windows') }, (t) => {
  const p = person(t);
  putIn(p.mine, 'theirs.jsonl', 'mine\n');
  putIn(p.folder, 'events.1.jsonl', 'y\n');
  fs.rmSync(recordOf(p.folder));
  fs.symlinkSync(path.join(p.mine, 'theirs.jsonl'), recordOf(p.folder));
  p.start('s-1');
  p.start('s-2', NOW + WAIT_MS);
  assert.deepEqual(fs.readdirSync(p.folder), ['events.jsonl']);
  assert.equal(fs.readFileSync(path.join(p.mine, 'theirs.jsonl'), 'utf8'), 'mine\n');
});

/** The hooks as Claude Code starts them. */
function hooks(t, settings) {
  const p = person(t, ({ put }) => put('.claude/settings.json', settings));
  const { CLAUDE_CONFIG_DIR: _c, CLAUDE_CODE_PLUGIN_CACHE_DIR: _p, CLAUDE_PROJECT_DIR: _d, CLAUDE_PLUGIN_ROOT: _r, CLAUDE_PLUGIN_DATA: _a, ...env } = process.env;
  const kernel = (session, more = { CLAUDE_PLUGIN_ROOT: KERNEL, CLAUDE_PLUGIN_DATA: p.kernelData }) => {
    const r = spawnSync(process.execPath, [path.join(KERNEL, 'hooks', 'session-start.mjs')], {
      cwd: p.mine, env: { ...env, HOME: p.home, USERPROFILE: p.home, ...more }, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'SessionStart', session_id: session, cwd: p.mine }), timeout: 30_000,
    });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout ? JSON.parse(r.stdout).systemMessage ?? '' : '';
  };
  return { ...p, kernel, office: () => assert.equal(hook(p.folder, payload('SessionStart')).status, 0) };
}

test('the hook tells the person, in a project with Emberdoor and in one without, and says nothing by hand', { skip }, (t) => {
  const p = hooks(t, {});
  assert.equal(p.kernel('s-0', {}), '');
  assert.match(p.kernel('s-1'), /keeps the record/);
  assert.equal(p.kernel('s-2'), '');
  const q = hooks(t, {});
  fs.mkdirSync(path.join(q.mine, '.emberdoor'));
  assert.match(q.kernel('s-1'), /keeps the record/);
  assert.doesNotMatch(q.kernel('s-2'), /keeps the record/);
});

test('sessions of an office that is on with --settings lose nothing', { skip }, (t) => {
  for (const settings of [{}, OFF]) {
    const p = hooks(t, settings);
    for (const i of [1, 2, 3]) { p.office(); p.kernel(`s-${i}`); }
    assert.equal(fs.readFileSync(recordOf(p.folder), 'utf8').trim().split('\n').length, 4, JSON.stringify(settings));
  }
});

test('it is quick: with two hundred projects a session starts within the usual time', { skip }, (t) => {
  const p = person(t);
  const more = Array.from({ length: 200 }, (_, i) => path.join(p.home, `p${i}`));
  for (const dir of more) putIn(dir, '.claude/settings.json', {});
  p.projects(...more);
  const from = performance.now();
  assert.match(p.start('s-1')[0], /switched off in your settings/);
  const took = performance.now() - from;
  t.diagnostic(`200 projects: ${took.toFixed(0)} ms`);
  assert.ok(took < 1000, `${took} ms`);
});
