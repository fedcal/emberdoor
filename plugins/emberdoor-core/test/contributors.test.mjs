// Tests for scripts/contributors.mjs and its data. `gh` is a fake, so no test reads GitHub.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { run, merge, leaveOut } from '../../../scripts/contributors.mjs';
import { validate } from '../../../scripts/lib/contributors.mjs';
import { kindsOfFiles } from '../../../scripts/lib/contributors-github.mjs';
import { pageEn, pageIt } from '../../../site/scripts/lib/contributors-pages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const PUBLISHED = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/data/contributors.json'), 'utf8'));
// The published list grows with every contributor, so the tests below start from the creator alone.
const REAL = { ...PUBLISHED, people: PUBLISHED.people.filter((p) => p.github === PUBLISHED.creator.github) };
const user = (login, type = 'User') => ({ login, type, html_url: `https://github.com/${login}` });
const FED = user('fedcal');
const AT = '2027-01-05T10:00:00Z';

/** GitHub as a map from path (query removed) to its answer; lists are wrapped as `--slurp` does. */
function fake(answers = {}) {
  const all = { contributors: [FED], pulls: [], issues: [], 'pulls/comments': [], ...answers };
  const calls = [];
  const gh = async (args) => {
    const url = args.at(-1);
    calls.push(url);
    const [route, query = ''] = url.replace('repos/fedcal/emberdoor/', '').split('?');
    const author = new URLSearchParams(query).get('author');
    const key = author ? `${route}:${author}` : route;
    if (!(key in all)) throw new Error(`unexpected gh ${url}`);
    if (typeof all[key] === 'string') return all[key];
    return JSON.stringify(args.includes('--slurp') ? [all[key]] : all[key]);
  };
  return { gh, calls };
}

function copy(t, data = REAL) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'contributors-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'c.json');
  fs.writeFileSync(file, JSON.stringify(data));
  return file;
}

async function go(t, world, argv = [], data = REAL) {
  const file = copy(t, data);
  const out = [];
  const code = await run(['--data', file, ...argv], { gh: world.gh, log: (l) => out.push(l), today: () => '2027-02-01' });
  return { code, text: out.join('\n'), data: JSON.parse(fs.readFileSync(file, 'utf8')) };
}

const EVERYONE = {
  contributors: [FED, user('dependabot[bot]', 'Bot'), user('direct'), user('claude')],
  pulls: [
    { number: 1, user: user('ada'), merged_at: AT, created_at: '2027-01-02T00:00:00Z' },
    { number: 2, user: user('closed-only'), merged_at: null, created_at: AT },
    { number: 3, user: FED, merged_at: AT, created_at: AT },
    { number: 4, user: user('renovate[bot]', 'Bot'), merged_at: null, created_at: AT },
    { number: 5, user: null, merged_at: AT, created_at: AT },
  ],
  'pulls/1/files': [{ filename: 'plugins/x/test/a.test.mjs' }, { filename: 'site/src/content/docs/it/a.md' }, { filename: 'scripts/a.mjs' }],
  issues: [
    { user: user('bea'), labels: [{ name: 'bug' }], created_at: AT },
    { user: user('bea'), labels: [{ name: 'enhancement' }], created_at: '2027-01-01T00:00:00Z' },
    { user: user('spammer'), labels: [{ name: 'invalid' }], created_at: AT },
    { user: user('dup'), state_reason: 'duplicate', created_at: AT },
    { user: user('ada'), pull_request: {}, created_at: AT },
  ],
  'pulls/comments': [
    { user: user('cy'), pull_request_url: 'https://api.github.com/repos/o/r/pulls/1', created_at: AT },
    { user: user('ada'), pull_request_url: 'https://api.github.com/repos/o/r/pulls/1', created_at: AT },
  ],
  'commits:direct': [{ sha: 'abc', commit: { committer: { date: AT } } }],
  'commits/abc': { files: [{ filename: 'docs/a.md' }] },
};

describe('contributors proposal', () => {
  test('the committed file is publishable: the creator first, and each person once with their own profile', () => {
    assert.deepEqual(validate(PUBLISHED), []);
    const logins = PUBLISHED.people.map((p) => p.github);
    assert.equal(logins[0], 'fedcal');
    assert.equal(new Set(logins.map((l) => l.toLowerCase())).size, logins.length);
    for (const p of PUBLISHED.people) assert.equal(p.profile, `https://github.com/${p.github}`);
  });

  test('a dry run prints the difference, exits 1 and writes nothing', async (t) => {
    const r = await go(t, fake(EVERYONE));
    assert.equal(r.code, 1);
    assert.match(r.text, /\+ ada: code, tests, translation, since 2027-01-02/);
    assert.match(r.text, /\+ bea: ideas, reports, since 2027-01-01/);
    assert.match(r.text, /\+ cy: review/);
    assert.match(r.text, /\+ direct: documentation/);
    assert.match(r.text, /renovate\[bot\] \(automation\)/);
    assert.doesNotMatch(r.text, /closed-only|spammer|dup:|claude|fedcal/);
    assert.deepEqual(r.data, REAL);
  });

  test('--apply writes, and a second run has nothing to change (exit 0)', async (t) => {
    const r = await go(t, fake(EVERYONE), ['--apply']);
    assert.equal(r.code, 0);
    assert.equal(r.data.checkedOn, '2027-02-01');
    assert.deepEqual(validate(r.data), []);
    assert.equal(r.data.people[0].github, 'fedcal');
    assert.equal((await go(t, fake(EVERYONE), [], r.data)).code, 0);
  });

  test('it only adds: a given name, link and kind stay', () => {
    const old = { github: 'Ada', profile: 'https://github.com/Ada', name: 'Ada L.', link: 'https://example.org', contributions: ['design'], since: '2027-01-09' };
    const data = { ...REAL, people: [...REAL.people, old] };
    const out = merge(data, { people: [{ ...old, name: undefined, contributions: ['code'], since: '2027-01-01' }], automations: [] });
    assert.deepEqual(out.data.people[1], { ...old, contributions: ['code', 'design'] });
    assert.deepEqual(out.lines, ['~ Ada: add code']);
    assert.deepEqual(data.people[1], old);
  });

  test('a person left out is removed and not proposed again, with no trace of who in the data file', async (t) => {
    const listed = { ...REAL, people: [...REAL.people, { github: 'ada', profile: 'https://github.com/ada', contributions: ['code'], since: '2027-01-02' }] };
    const file = copy(t, listed);
    const local = path.join(path.dirname(file), 'contributors.leave-out');
    const at = async (argv, world = fake(EVERYONE)) => {
      const out = [];
      const code = await run(['--data', file, ...argv], { gh: world.gh, log: (l) => out.push(l), today: () => '2027-02-01' });
      return { code, text: out.join('\n'), data: fs.readFileSync(file, 'utf8') };
    };
    assert.equal((await at(['--leave-out', 'Ada'])).code, 1);
    assert.equal(fs.existsSync(local), false, 'a dry run writes nothing');
    const out = await at(['--leave-out', 'Ada', '--apply']);
    assert.equal(out.code, 0);
    assert.doesNotMatch(out.data, /ada|leftOut/i);
    assert.equal(fs.readFileSync(local, 'utf8'), 'ada\n');
    assert.doesNotMatch((await at([])).text, /\bada\b/);
    assert.equal((await at(['--leave-out', 'ada', '--apply'])).code, 0);
    assert.equal(fs.readFileSync(local, 'utf8'), 'ada\n');
    assert.throws(() => leaveOut(REAL, [], 'FedCal'), /creator/);
  });

  test('the local list takes comments and any case; an unreadable one is exit 2, never "nobody"', async (t) => {
    const file = copy(t);
    const local = path.join(path.dirname(file), 'contributors.leave-out');
    const out = [];
    const at = () => run(['--data', file], { gh: fake(EVERYONE).gh, log: (l) => out.push(l) });
    fs.writeFileSync(local, '# asked by mail\r\nADA\r\n\r\n');
    assert.equal(await at(), 1);
    assert.doesNotMatch(out.join('\n'), /\bada\b/);
    fs.writeFileSync(local, 'two words\n');
    assert.equal(await at(), 2);
    fs.rmSync(local);
    fs.mkdirSync(local);
    assert.equal(await at(), 2);
  });

  test('the repository keeps no list of who said no', () => {
    assert.equal('leftOut' in PUBLISHED, false);
    assert.match(validate({ ...REAL, leftOut: [] }).join('; '), /leftOut/);
    assert.match(fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8'), /^scripts\/data\/contributors\.leave-out$/m);
  });

  test('an unreadable answer is exit 2, never "nobody"', async (t) => {
    const broken = [
      fake({ contributors: [] }),
      fake({ contributors: '' }),
      fake({ contributors: '{"message":"rate limited"}' }),
      fake({ pulls: 'not json' }),
      fake({ contributors: [{ id: 1 }] }),
      fake({ pulls: [{ number: 1, user: user('ada'), merged_at: AT }], 'pulls/1/files': [{}] }),
      fake({ contributors: [FED, user('direct')], 'commits:direct': [{ sha: 'abc' }], 'commits/abc': {} }),
      { gh: async () => { throw new Error('gh is not installed'); } },
    ];
    for (const world of broken) {
      const r = await go(t, world, ['--apply']);
      assert.equal(r.code, 2, r.text);
      assert.match(r.text, /could not measure/);
      assert.deepEqual(r.data, REAL);
    }
  });

  test('a bad argument or an invalid data file is exit 2', async (t) => {
    for (const argv of [['--nope'], ['--leave-out'], ['--leave-out', 'a b']]) assert.equal((await go(t, fake(), argv)).code, 2);
    for (const bad of [{}, { ...REAL, checkedOn: 'today' }]) assert.equal((await go(t, fake(), [], bad)).code, 2);
  });

  test('run as a program it reports the same exit code', () => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/contributors.mjs'), '--nope'], { encoding: 'utf8' });
    assert.equal(r.status, 2);
  });

  test('validate refuses what must not be published', () => {
    const [fed] = REAL.people;
    const says = (patch, re) => assert.match(validate({ ...REAL, ...patch }).join('; '), re);
    says({ people: [{ ...fed, name: 'a@example.org' }] }, /e-mail/);
    says({ people: [fed, fed] }, /twice/);
    says({ people: [] }, /creator is not among/);
    says({ people: [{ ...fed, profile: 'http://x', link: 'ftp://x', contributions: [], since: '', name: ' ' }] }, /profile.*kind.*since.*link.*name/);
    says({ automations: [{ github: 'x y' }] }, /automation/);
    says({ repository: 'x', creator: {}, kinds: {} }, /repository.*creator.*label/);
  });

  test('paths give kinds', () => {
    assert.deepEqual(kindsOfFiles(['README.it.md', 'README.md', 'site/src/content/docs/en/a.md', 'plugins/a/agents/b.md', 'e2e/x.ts']),
      ['translation', 'documentation', 'documentation', 'code', 'tests']);
  });

  test('both pages are generated from the data, with no picture and escaped names', () => {
    const data = { ...REAL, people: [...REAL.people, { github: 'ada', profile: 'https://github.com/ada', name: 'Ada [x](y)', link: 'https://example.org', contributions: ['reports'], since: '2027-01-02' }] };
    for (const [page, word, lang] of [[pageEn(data), 'reports', 'en'], [pageIt(data), 'segnalazioni', 'it']]) {
      assert.match(page, new RegExp(`Ada \\\\\\[x\\\\\\]\\(y\\).*${word}`));
      const homes = page.match(/https:\/\/federicocalo\.dev[^)]*/g);
      assert.ok(homes.length > 0);
      assert.deepEqual([...new Set(homes)], [`https://federicocalo.dev/${lang}/`]);
      assert.doesNotMatch(page, /!\[|<img|avatars\./);
    }
  });

  test('a name with line breaks adds no heading and no link of its own', () => {
    const name = 'Ada\n\n## Injected\r\n\u2028www.evil.example\thttps://evil.example';
    const data = { ...REAL, people: [...REAL.people, { github: 'ada', profile: 'https://github.com/ada', name, contributions: ['reports'], since: '2027-01-02' }] };
    for (const page of [pageEn(data), pageIt(data)]) {
      const line = page.split('\n').find((l) => l.includes('@ada'));
      assert.ok(line.startsWith('- **Ada ## Injected www\u2060.evil.example https\u2060://evil.example ([@ada]'), line);
      assert.doesNotMatch(page, /^## Injected|www\.evil|https:\/\/evil/m);
    }
  });
});
