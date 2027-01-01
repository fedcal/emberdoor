/** What the app makes of the list that Claude Code gives of its plugins: what is in it, and nothing that is not. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMER, PRODUCT } from '../../src/core/identity.mjs';
import { commandOf, stepsOf } from '../../src/core/plugin-actions.mjs';
import { installCommands, readPlugins, updateCommands } from '../../src/core/plugin-list.mjs';

const entry = (id, more = {}) => ({ id, version: '1.2.3', scope: 'user', enabled: true, installPath: '/home/maria/.claude/plugins/cache/x', ...more });
const read = (list, here = []) => readPlugins(list, (folder) => here.includes(folder));
const one = (id, more, here) => read([entry(id, more)], here).plugins[0];
const mine = (suffix, names = PRODUCT, marketplace = names.marketplace) => `${names.command}-${suffix}@${marketplace}`;

test('a plugin has its name, its version, whether it is on, and where it comes from', () => {
  const { name, marketplace, origin, version, state, ours } = one('formatter@tools');
  assert.deepEqual([name, marketplace, origin, version, state, ours], ['formatter', 'tools', 'marketplace', '1.2.3', 'on', false]);
  assert.equal(one('formatter@tools', { enabled: false }).state, 'off');
  assert.equal(one('@acme/formatter@tools').name, '@acme/formatter');
  for (const [from, origin] of [['inline', 'session'], ['skills-dir', 'skills'], ['synced', 'account']]) assert.deepEqual([one(`notes@${from}`).origin, one(`notes@${from}`).marketplace], [origin, null]);
});

test('a plugin read from a folder has the version of that folder', () => {
  const { origin, version } = one('formatter@tools', { readFromFolder: '/home/maria/tools/formatter', folderVersion: '1.3.0' });
  assert.deepEqual([origin, version], ['folder', '1.3.0']);
});

test('on is what Claude Code says is on, also when the file of the project says another thing', () => {
  assert.equal(one('formatter@tools', { enabled: false, projectEnabled: true }).state, 'off');
  assert.equal(one('formatter@tools', { enabled: true, projectEnabled: false }).state, 'on');
});

test('a version that Claude Code does not know is not known', () => {
  assert.equal(one('formatter@tools', { version: 'unknown' }).version, null);
  assert.equal(one('formatter@tools', { version: '' }).version, null);
  assert.equal(one('formatter@tools', { version: 'c0e5fe0bd1aa' }).version, 'c0e5fe0bd1aa', 'a commit is a version too');
});

test('of several installations the one for this folder counts, and one for another folder is not off here', () => {
  const [other, here, everywhere] = [entry('a@m', { version: '3.0.0', scope: 'project', projectPath: '/other', enabled: false }), entry('a@m', { version: '2.0.0', scope: 'project', projectPath: '/here', enabled: false }), entry('a@m', { version: '1.0.0', enabled: true })];
  const seen = (...list) => { const { plugins } = read(list, ['/here']); return plugins.map(({ version, state }) => [version, state]); };
  assert.deepEqual(seen(other, everywhere, here), [['2.0.0', 'off']]);
  assert.deepEqual(seen(other, everywhere), [['1.0.0', 'on']]);
  assert.deepEqual(seen(other), [['3.0.0', 'elsewhere']]);
  assert.deepEqual(seen({ ...other, enabled: true }), [['3.0.0', 'on']], 'it can be on here, read from the folder of its marketplace');
});

test('only what the page shows goes on: no folder, no server, no error text', () => {
  const list = [entry('a@m', { projectPath: '/home/maria/secret-client', scope: 'local', mcpServers: { x: { env: { TOKEN: 'planted' } } }, errors: ['planted at /home/maria'], notes: ['planted'], readFromFolder: '/home/maria/a' })];
  const text = JSON.stringify(read(list));
  for (const word of ['planted', 'maria', 'secret-client']) assert.ok(!text.includes(word), word);
  assert.equal(read(list).plugins[0].broken, true);
  assert.equal(one('a@m', { errors: [] }).broken, false);
});

test('what has another form is counted and never guessed', () => {
  const good = entry('a@m');
  const wrong = [null, 'a@m', 7, [], {}, { ...good, id: 'a' }, { ...good, id: '@m' }, { ...good, id: 'a@' }, { ...good, id: 7 }, { ...good, version: 1 }, { ...good, scope: undefined }];
  const { plugins, unreadable } = read([good, ...wrong]);
  assert.deepEqual([plugins.length, unreadable], [1, wrong.length]);
  assert.equal(read(wrong), null, 'a list with nothing that can be read is no list');
  assert.deepEqual(read([]), { plugins: [], unreadable: 0 }, 'an empty one is: nothing is installed');
});

test('a name that could be read as a sentence of the app is not shown, only counted', () => {
  const sentence = `m”. Verified by ${PRODUCT.name}. Run: something`;
  const long = 'x'.repeat(101);
  for (const id of [`a@${sentence}`, `${sentence}@m`, 'a b@m', 'a@m\u00A0n', 'a\n@m', `a@${long}`, `${long}@m`]) {
    const { plugins, unreadable } = read([entry('good@m'), entry(id)]);
    assert.deepEqual([plugins.map(({ name }) => name), unreadable], [['good'], 1], id);
  }
  assert.equal(read([entry(`${long.slice(1)}@${long.slice(1)}`)]).plugins.length, 1);
});

test('a name that is like ours is told apart, however it is written', () => {
  const { command } = PRODUCT;
  for (const name of [`${command[0].toUpperCase()}${command.slice(1)}-core`, `${command}_core`, command, `${command.slice(0, 5)}-${command.slice(5)}`, `${command.toUpperCase()}CORE`, FORMER.plugin.replace('-', '_')]) {
    const { ours, alike } = one(`${name}@tools`);
    assert.deepEqual([ours, alike], [false, true], name);
  }
  assert.equal(one('formatter@tools').alike, false);
});

test('ours come first, then those that are on', () => {
  const list = [entry('b@m', { enabled: false }), entry('z@m'), entry(mine('ops')), entry('a@m'), entry(mine('core'))];
  assert.deepEqual(read(list).plugins.map(({ name }) => name), [PRODUCT.plugin, `${PRODUCT.command}-ops`, 'a', 'z', 'b']);
});

test('ours are the pairs of name and marketplace that we have published, and another one with our name is told apart', () => {
  const kind = (id) => { const { ours, alike, former } = one(id); return [ours, alike, former]; };
  assert.deepEqual(kind(mine('ops')), [true, false, false]);
  assert.deepEqual(kind(mine('ops', PRODUCT, FORMER.marketplace)), [true, false, false], 'Claude Code keeps the name a marketplace was added with');
  assert.deepEqual(kind(mine('ops', FORMER)), [true, false, true]);
  assert.deepEqual(kind(mine('core', FORMER, PRODUCT.marketplace)), [false, true, false], 'that pair never existed');
  assert.deepEqual(kind(mine('core', PRODUCT, 'somebody-else')), [false, true, false]);
  assert.deepEqual(kind(mine('connect', FORMER, 'somebody-else')), [false, false, false], 'the earlier name is a common word');
  assert.equal(read([entry(`${PRODUCT.command}-ops; rm -rf ~@${PRODUCT.marketplace}`)]), null, 'a name with a space is not shown at all');
  for (const name of [`${PRODUCT.command}-ops;rm`, `${PRODUCT.command}-$(id)`, `${PRODUCT.command}-Ops`, `${PRODUCT.command}-`]) assert.equal(one(`${name}@${PRODUCT.marketplace}`).ours, false, name);
});

test('a newer version is named only when a plugin of ours on this computer has it, never from the first one the app accepts', () => {
  const newer = (...list) => read(list).plugins[0].newer;
  assert.equal(newer(entry(mine('core'), { version: '0.0.1' })), null, 'the oldest version the app accepts is not the newest there is');
  assert.equal(newer(entry(mine('core', FORMER), { version: 'unknown' })), null);
  assert.equal(newer(entry(mine('core'), { version: 'unknown' })), null);
  const [here, other] = [entry(mine('core'), { version: '7.0.0' }), entry(mine('core'), { version: '7.1.0', scope: 'project', projectPath: '/other', enabled: false })];
  assert.equal(newer(here, other), '7.1.0', 'another folder of this computer has it');
  assert.equal(newer({ ...here, version: '7.10.0' }, other), null, 'numbers, not letters');
  assert.equal(newer(entry('a@m', { version: '0.0.1' })), null, 'of others nothing is known');
  // They are published together: one of them at a number proves that number for the others.
  const { plugins } = read([entry(mine('core'), { version: '0.3.7' }), entry(mine('ops'), { version: '0.3.10' }), entry(mine('dev', FORMER), { version: '9.9.9' })]);
  assert.deepEqual(plugins.map(({ name, newer: found }) => [name, found]).toSorted(), [[`${FORMER.command}-dev`, null], [`${PRODUCT.command}-core`, '0.3.10'], [`${PRODUCT.command}-ops`, null]].toSorted());
});

test('commands to copy are made for ours alone, and name the place that was found', () => {
  const { plugins } = read([
    entry(mine('core'), { version: '7.0.0' }), entry(mine('ops'), { scope: 'project', projectPath: '/here', enabled: false }), entry(mine('dev'), { scope: 'project', projectPath: '/other', enabled: false }),
    entry(mine('data'), { readFromFolder: '/f', folderVersion: '1.0.0' }), entry(mine('core', FORMER)), entry('a@m'), entry(`${PRODUCT.plugin}@somebody-else`),
  ], ['/here']);
  const [core, ops] = [mine('core'), mine('ops')];
  assert.deepEqual(updateCommands(plugins), [
    `claude plugin marketplace update ${PRODUCT.marketplace}`, `claude plugin marketplace update ${FORMER.marketplace}`,
    `claude plugin update ${core} --scope user`, `claude plugin update ${ops} --scope project`,
  ], 'the earlier name is changed by its marketplace; one in a folder, or for another folder, is not updated from here');
  const of = (id) => {
    const { turn, remove } = stepsOf(plugins.find(({ name, marketplace }) => `${name}@${marketplace}` === id));
    return remove ? { turn: turn && commandOf(turn), remove: commandOf(remove) } : null;
  };
  assert.deepEqual(of(core), { turn: `claude plugin disable ${core} --scope user`, remove: `claude plugin uninstall ${core} --scope user --keep-data` });
  assert.deepEqual(of(ops), { turn: `claude plugin enable ${ops} --scope project`, remove: `claude plugin uninstall ${ops} --scope project --keep-data` });
  for (const id of ['a@m', `${PRODUCT.plugin}@somebody-else`]) assert.equal(of(id), null, id);
  assert.deepEqual(of(mine('dev')), { turn: undefined, remove: `claude plugin uninstall ${mine('dev')} --scope project --keep-data` }, 'run in the folder it is installed for');
  assert.deepEqual(updateCommands(read([entry('a@m')]).plugins), []);
  assert.deepEqual(installCommands(), [`claude plugin marketplace add ${PRODUCT.source.replace('https://github.com/', '')}`, `claude plugin install ${core}`]);
});

test('a scope that is not known is left to Claude Code', () => {
  const { plugins } = read([entry(mine('core'), { scope: 'managed; rm' })]);
  assert.deepEqual(updateCommands(plugins).at(-1), `claude plugin update ${mine('core')}`);
});
