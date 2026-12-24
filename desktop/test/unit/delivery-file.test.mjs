import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { constants, existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, open, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDelivery } from '../../src/computer/delivery-file.mjs';
import { configFrom, emptyConfig, environmentsOf, namesOthers } from '../../src/core/config.mjs';
import { addressIn, readDelivery } from '../../src/core/delivery-file.mjs';
import { createCommands } from '../../src/main/commands.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { testHost } from '../host.mjs';

const text = readFileSync(new URL('../delivery.fixture.json', import.meta.url), 'utf8');
const change = (edit) => { const file = JSON.parse(text); edit(file); return readDelivery(JSON.stringify(file)); };
const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'foundry-delivery-')));
after(() => rm(root, { recursive: true, force: true }));

test('the environments have the names and the order of the project', () => {
  const { state, tenant, platform, environments, pages } = readDelivery(text);
  assert.deepEqual([state, tenant, platform], ['found', 'room-booking', 'GitHub']);
  assert.deepEqual(environments.map((e) => [e.id, e.name, e.role, e.approval, e.opens]), [['sviluppo', 'sviluppo', 'development', null, true], ['collaudo', 'Collaudo clienti', 'acceptance', 'manual', false], ['produzione', 'produzione', 'production', 'platform', true]]);
  assert.deepEqual(pages.map((p) => p.url), ['https://github.com/acme/room-booking/actions', 'https://github.com/acme/room-booking/deployments']);
});

test('a file that is wrong or newer is said, and shows nothing of itself', () => {
  for (const [state, wrong] of [['absent', null], ['unreadable', ''], ['unreadable', '{'], ['unreadable', '[]'], ['unreadable', '{}'], ['newer', text.replace('tenant.v1', 'tenant.v2')], ['unreadable', text.replace('"id": "sviluppo"', '"id": "collaudo"')], ['unreadable', text.replace('"id": "sviluppo"', '"id": "../x"')], ['unreadable', '{"schema":"tenant.v1","environments":[null]}'], ['unreadable', '{"schema":"tenant.v1"}']]) {
    const read = readDelivery(wrong);
    assert.deepEqual([read.state, read.environments, read.pages, read.tenant], [state, [], [], ''], String(wrong).slice(0, 60));
  }
});

test('whatever a field holds, the answer is a state, and every name is a text', () => {
  const wrong = [null, 5, true, '', [], ['x'], {}, { a: 1 }, 'constructor'];
  const environment = (field) => (file, value) => { file.environments[0][field] = value; };
  const forge = (field) => (file, value) => { file.forge[field] = value; };
  const whole = (field) => (file, value) => { file[field] = value; };
  const places = [...['schema', 'tenant', 'forge', 'environments'].map(whole), ...['provider', 'site', 'repository'].map(forge), ...['id', 'label', 'role', 'order', 'url', 'approval'].map(environment), (file, value) => { file.environments[1] = value; }];
  for (const [i, put] of places.entries()) for (const value of wrong) {
    const facts = change((file) => put(file, value));
    const where = `place ${i}, ${JSON.stringify(value)}`;
    assert.ok(['found', 'unreadable'].includes(facts.state), where);
    for (const one of facts.environments) assert.ok([one.id, one.name, one.role, one.url].every((t) => typeof t === 'string') && one.id !== '' && one.name !== '', where);
    assert.equal(typeof facts.tenant, 'string', where);
    configFrom(facts);
    namesOthers(facts, emptyConfig());
  }
});

test('only an address that is safe and seen whole can be opened, and only by an id', () => {
  const opens = (url) => change((f) => { f.environments[0].url = url; }).environments[2].opens;
  assert.deepEqual(['https://a.example/x', 'http://localhost:3000', 'http://[::1]:1'].map(opens), [true, true, true]);
  for (const url of ['http://a.example', 'javascript:alert(1)', 'file:///etc/passwd', 'https://u:p@a.example', 'https://a.example/?t=1', 'https://a.example/\u202Egnp', `https://a.example/${'x'.repeat(300)}`, 7]) assert.equal(opens(url), false, String(url));
  const facts = readDelivery(text);
  assert.equal(addressIn(facts, 'environment.produzione'), 'https://rooms.example.com');
  for (const id of ['produzione', 'environment.collaudo', 'environment.nowhere', 'https://a.example', 'constructor', undefined]) assert.equal(addressIn(facts, id), null, String(id));
});

test('an address is shown as the one that opens, and marked when its letters can look like others', () => {
  const read = (url) => { const { url: shown, unusual, opens } = change((f) => { f.environments[0].url = url; }).environments[2]; return [shown, unusual, opens]; };
  assert.deepEqual(read('https://g\u0456thub.com/login'), ['https://xn--gthub-n2e.com/login', true, true]);
  assert.deepEqual(read('https://xn--gthub-n2e.com'), ['https://xn--gthub-n2e.com', true, true]);
  assert.deepEqual(read('https://github.com\\@evil.example/'), ['https://github.com/@evil.example/', false, true]);
  assert.deepEqual(read('https://github.com%2eevil.example/'), ['https://github.com.evil.example/', false, true]);
  assert.deepEqual(read('https://rooms.example.com'), ['https://rooms.example.com', false, true], 'an ordinary one stays as the team wrote it');
  assert.deepEqual(read('not an address'), ['not an address', false, false]);
  const facts = change((f) => { f.environments[0].url = 'https://g\u0456thub.com/login'; });
  assert.equal(addressIn(facts, 'environment.produzione'), 'https://xn--gthub-n2e.com/login', 'what opens is what was shown');
});

test('a project cannot hold the app up with a very long name', () => {
  const started = performance.now();
  const facts = change((f) => { f.environments[0].label = 'eyJ-'.repeat(60_000); });
  configFrom(facts);
  environmentsOf(facts);
  assert.ok(performance.now() - started < 200);
});

test('the pages of a platform exist only for a repository the app knows how to find', () => {
  const pages = (forge) => change((f) => { f.forge = forge; }).pages.length;
  assert.equal(pages({ provider: 'github', site: 'https://github.com/', repository: 'a/b' }), 2);
  for (const forge of [undefined, null, 'github', { provider: 'github' }, { provider: 'constructor', repository: 'a/b' }, { provider: 'gitlab', repository: 'a/b' }, { provider: 'github', site: 'https://git.example', repository: 'a/b' }, { provider: 'github', site: 7, repository: 'a/b' }, { provider: 'github', repository: '../..' }, { provider: 'github', repository: 'a/b/../../c' }]) assert.equal(pages(forge), 0, JSON.stringify(forge));
});

test('the file is read only when it is a plain file inside the project', { skip: process.platform === 'win32' }, async () => {
  const { read } = createDelivery();
  assert.equal((await read(path.join(os.tmpdir(), 'nowhere-at-all'))).state, 'gone', 'the folder itself is not there');
  const make = async (name) => { const project = path.join(root, name); await mkdir(path.join(project, '.foundry'), { recursive: true }); return [project, path.join(project, '.foundry', 'delivery.json')]; };
  const [plainOne, file] = await make('plain');
  assert.equal((await read(plainOne)).state, 'absent');
  await writeFile(file, text);
  assert.equal((await read(plainOne)).state, 'found');
  await writeFile(file, `${text}${' '.repeat(300 * 1024)}`);
  assert.equal((await read(plainOne)).state, 'unreadable', 'too long');
  await writeFile(path.join(root, 'outside.json'), text);
  const [linked, link] = await make('linked');
  await symlink(path.join(root, 'outside.json'), link);
  assert.equal((await read(linked)).state, 'unreadable', 'a link that leaves the project');
  const [folder, place] = await make('folder');
  await mkdir(place);
  assert.equal((await read(folder)).state, 'unreadable');
  const [piped, pipe] = await make('piped');
  execFileSync('mkfifo', [pipe]);
  const answer = read(piped).then(({ state }) => state);
  const first = await Promise.race([answer, new Promise((resolve) => { setTimeout(resolve, 2000, 'it waits for ever'); })]);
  // Whoever waits to read it goes on, so that the test can end when it fails.
  await (await open(pipe, constants.O_RDWR | constants.O_NONBLOCK)).close();
  assert.equal(first, 'unreadable', 'a pipe, which would hold the app up');
});

test('an address is opened as it was shown, and not after another project is opened', async () => {
  const opened = [];
  let facts = readDelivery(text);
  let folder = '/one';
  const commands = await createCommands(PARTS, testHost({ cycle: { read() {} }, approvals: {}, delivery: { read: async () => facts }, chooseFolder: async () => folder, openPage: async (page) => { opened.push(page); } }));
  const open = (id) => commands['delivery.open']({ id });
  await assert.rejects(open('runs'), /unexpected/, 'nothing was shown yet');
  await commands['project.choose']();
  facts = change((f) => { f.environments[0].label = 'live\nEnforced by us'; });
  assert.equal((await commands['delivery.read']()).environments[2].name, 'live\uFFFDEnforced by us', 'the window gets it cleaned');
  facts = readDelivery(text);
  await commands['delivery.read']();
  facts = change((f) => { f.environments[0].url = 'https://elsewhere.example'; });
  await open('environment.produzione');
  assert.deepEqual(opened, ['https://rooms.example.com']);
  folder = '/two';
  await commands['project.choose']();
  await assert.rejects(open('environment.produzione'), /unexpected/);
});

test('a new configuration starts from the names of the project, and a saved one is not replaced', async () => {
  const saved = { state: 'saved', config: { ...emptyConfig(), tenant: { name: 'Mine', id: 'mine' } } };
  const load = async (store, facts) => {
    const commands = await createCommands(PARTS, testHost({ cycle: { read() {} }, approvals: {}, delivery: { read: async () => facts }, store: { load: async () => store }, chooseFolder: async () => '/p' }));
    await commands['project.choose']();
    return commands['config.load']({ project: '/p' });
  };
  const fresh = { state: 'new', config: emptyConfig() };
  const { state, config } = await load(fresh, readDelivery(text));
  assert.deepEqual([state, config.tenant.id], ['proposed', 'room-booking']);
  assert.deepEqual(config.environments.map((e) => [e.name, e.url, e.needsApproval]), [['sviluppo', 'http://127.0.0.1:4101', false], ['Collaudo clienti', '', true], ['produzione', 'https://rooms.example.com', true]]);
  assert.deepEqual(await load(saved, readDelivery(text)), saved);
  for (const nothing of [null, '{', text.replace('tenant.v1', 'tenant.v2')]) assert.deepEqual(await load(fresh, readDelivery(nothing)), fresh);
});

test('a delivery file that cannot be read never takes the saved configuration away', async () => {
  const saved = { state: 'saved', config: emptyConfig() };
  const commands = await createCommands(PARTS, testHost({ cycle: { read() {} }, approvals: {}, delivery: { read: async () => { throw new Error('disk'); } }, store: { load: async () => saved }, chooseFolder: async () => '/p' }));
  await commands['project.choose']();
  assert.deepEqual(await commands['config.load']({ project: '/p' }), saved);
});

test('taking the names of the project keeps what was written about an environment with the same name', () => {
  const facts = readDelivery(text);
  const mine = { ...configFrom(facts), environments: [{ name: 'Produzione', url: 'https://mine.example', needsApproval: true, credential: { store: 'env', name: 'DEPLOY' } }, { name: 'old', url: '', needsApproval: false, credential: { store: '', name: '' } }] };
  assert.equal(namesOthers(facts, mine), true);
  const taken = environmentsOf(facts, mine.environments);
  assert.deepEqual(taken.map((e) => e.url), ['http://127.0.0.1:4101', '', 'https://mine.example']);
  assert.equal(namesOthers(facts, { environments: taken }), false);
  for (const none of [null, readDelivery(null), readDelivery('{')]) assert.equal(namesOthers(none, mine), false);
});

/** The contracts are published by the plugins. Until they are on this branch there is nothing to compare with. */
const SCHEMAS = new URL('../../../plugins/foundry-core/schemas/', import.meta.url);
const schema = (name) => new URL(`${name}.v1.schema.json`, SCHEMAS);
test('the example in the tests has the form of the published contracts', { skip: !existsSync(schema('environment')) }, () => {
  const file = JSON.parse(text);
  for (const [name, items] of [['tenant', [file]], ['environment', file.environments]]) {
    const { properties, required } = JSON.parse(readFileSync(schema(name), 'utf8'));
    for (const item of items) {
      assert.deepEqual(Object.keys(item).filter((key) => !(key in properties)), [], name);
      assert.deepEqual(required.filter((key) => !(key in item)), [], name);
    }
  }
});
