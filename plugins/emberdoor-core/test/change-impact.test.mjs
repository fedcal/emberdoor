// check-change-impact (ROADMAP M15): one deliberate change, and the files each department owes it.
// Every project here is a real git repository with a branch; the script is started as a process.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { spawnSync } from './bounded-spawn.mjs';
import { runCheck } from '../lib/checks.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.join(CORE, '..', '..');
const SCRIPT = path.join(CORE, 'scripts', 'check-change-impact.mjs');
const ON = '2026-06-15';
const plain = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
const AS = { GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.org', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.org' };

const START = {
  'accounting/price-list.json': '{ "team": 12 }\n', 'sales/price-book.json': '{ "team": 12 }\n', 'marketing/pricing.md': 'Team: 12\n',
  'legal/terms.md': 'The team plan costs 12.\n', 'support/macros/refunds.md': 'The team plan costs 12.\n', 'README.md': 'A project.\n',
};
const DEPARTMENTS = { accounting: 'accounting/price-list.json', sales: 'sales/price-book.json', marketing: 'marketing/pricing.md', legal: 'legal/terms.md', support: 'support/macros/refunds.md' };
const waiver = (over = {}) => ({ owner: 'Test Owner', reason: 'The macro names no price after the next edit.', until: '2026-06-30', ...over });

/** A repository on the branch `price`, with `changes` committed after main. */
function project(t, changes = {}, start = START) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-impact-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
  const git = (...args) => {
    const r = spawnSync('git', args, { cwd: root, env: { ...plain, ...AS, HOME: root, USERPROFILE: root }, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  };
  const put = (files) => {
    for (const [name, text] of Object.entries(files)) {
      const file = path.join(root, name);
      if (text === null) { fs.rmSync(file); continue; }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text);
    }
  };
  git('init', '-q', '-b', 'main');
  put(start); git('add', '-A'); git('commit', '-qm', 'start');
  git('switch', '-qc', 'price');
  put(changes); git('add', '-A'); git('commit', '-qm', 'price', '--allow-empty');
  return { root, git, put };
}
const manifest = (departments, change = {}) => ({
  schema: 'change-impact.v1', producedBy: 'requirements-analyst', id: 'CHG-1',
  change: { event: Object.keys(DEPARTMENTS).every((d) => departments[d]) ? 'pricing-change' : 'a-test-change', summary: 'The team plan costs more.', ...change },
  departments: Object.entries(departments).map(([department, a]) => ({ department, artefacts: [a].flat().map((x) => (typeof x === 'string' ? { path: x } : x)) })),
});
/** The manifest is kept out of the repository, as one on the blackboard is. */
function check(p, doc, args = [], cwd = p.root) {
  const file = path.join(p.root, '.git', 'manifest.json');
  fs.writeFileSync(file, typeof doc === 'string' ? doc : JSON.stringify(doc));
  const r = spawnSync(process.execPath, [SCRIPT, file, '--on', ON, ...args], { cwd, env: plain, encoding: 'utf8' });
  assert.equal(r.stderr, '');
  return { code: r.status, out: r.stdout };
}
const changed = (...names) => Object.fromEntries(names.map((n) => [DEPARTMENTS[n], `${START[DEPARTMENTS[n]]}now 15\n`]));

describe('exit 1 and exit 0: a listed file changed on the branch, or carries a waiver', () => {
  test('a pricing manifest that lists support/macros/refunds.md without changing it exits 1 and names it', (t) => {
    const r = check(project(t, changed('accounting', 'sales', 'marketing', 'legal')), manifest(DEPARTMENTS));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /support: support\/macros\/refunds\.md has not changed/);
    assert.doesNotMatch(r.out, /legal\/terms\.md has not/);
  });

  test('a dated waiver with an owner makes it exit 0, and is printed', (t) => {
    const r = check(project(t, changed('accounting', 'sales', 'marketing', 'legal')), manifest({ ...DEPARTMENTS, support: { path: DEPARTMENTS.support, waiver: waiver() } }));
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /waived until 2026-06-30 by Test Owner/);
  });

  test('the last day of the waiver still holds, the day after does not', (t) => {
    const p = project(t);
    const until = (day) => check(p, manifest({ support: { path: DEPARTMENTS.support, waiver: waiver({ until: day }) } }));
    assert.equal(until(ON).code, 0);
    const late = until('2026-06-14');
    assert.equal(late.code, 1);
    assert.match(late.out, /waiver .*ended on 2026-06-14/);
  });

  test('a pricing change passes only when all five departments changed: each one missing fails, and passes with a waiver', (t) => {
    const all = Object.keys(DEPARTMENTS);
    assert.equal(check(project(t, changed(...all)), manifest(DEPARTMENTS)).code, 0);
    for (const one of all) {
      const p = project(t, changed(...all.filter((d) => d !== one)));
      const r = check(p, manifest(DEPARTMENTS));
      assert.equal(r.code, 1, one);
      assert.equal(check(p, manifest({ ...DEPARTMENTS, [one]: { path: DEPARTMENTS[one], waiver: waiver() } })).code, 0, one);
      assert.ok(r.out.includes(`${one}: ${DEPARTMENTS[one]}`), r.out);
    }
  });

  test('a pricing manifest that leaves one of the five out fails and says what it owes, whatever else it lists', (t) => {
    const all = Object.keys(DEPARTMENTS);
    const p = project(t, changed(...all));
    for (const one of all) {
      const { [one]: _, ...rest } = DEPARTMENTS;
      const r = check(p, manifest({ ...rest, product: 'README.md' }, { event: 'pricing-change' }));
      assert.equal(r.code, 1, one);
      assert.match(r.out, new RegExp(`FAIL ${one} is not listed`));
    }
    // A department with no such file yet says so with a dated waiver.
    const none = { path: 'support/macros/none.md', waiver: waiver({ reason: 'There is no support desk.' }) };
    assert.equal(check(p, manifest({ ...DEPARTMENTS, support: none })).code, 0);
    assert.match(check(p, manifest({ ...DEPARTMENTS, support: { ...none, waiver: waiver({ until: '2026-06-01' }) } })).out, /ended on 2026-06-01/);
    // Another event proposes and obliges nothing.
    assert.equal(check(p, manifest({ legal: DEPARTMENTS.legal }, { event: 'new-market' })).code, 0);
  });

  test('a new file and a deleted file count as changed; a new mode, an edit not committed and a missing file do not', (t) => {
    assert.equal(check(project(t, { 'support/faq.md': 'x\n' }), manifest({ support: 'support/faq.md' })).code, 0);
    assert.equal(check(project(t, { [DEPARTMENTS.support]: null }), manifest({ support: DEPARTMENTS.support })).code, 0);

    const mode = project(t);
    mode.git('update-index', '--chmod=+x', DEPARTMENTS.support); mode.git('commit', '-qm', 'mode');
    assert.equal(check(mode, manifest({ support: DEPARTMENTS.support })).code, 1);

    const loose = project(t);
    loose.put({ [DEPARTMENTS.support]: 'edited\n' });
    const r = check(loose, manifest({ support: DEPARTMENTS.support }));
    assert.equal(r.code, 1);
    assert.match(r.out, /only commits are compared/i);

    const typo = check(project(t), manifest({ support: 'support/macros/refund.md' }));
    assert.equal(typo.code, 1);
    assert.match(typo.out, /there is no such file/);
    assert.match(check(project(t), manifest({ support: 'support/macros' })).out, /is a folder/);
  });

  test('a change on main after the branch left it does not count for the branch', (t) => {
    const p = project(t, changed('sales'));
    p.git('switch', '-q', 'main'); p.put(changed('support')); p.git('commit', '-qam', 'later'); p.git('switch', '-q', 'price');
    assert.equal(check(p, manifest({ support: DEPARTMENTS.support })).code, 1);
    assert.equal(check(p, manifest({ sales: DEPARTMENTS.sales })).code, 0);
  });

  test('without --base, the nearest of main and origin/main counts: work merged in between is not of this branch', (t) => {
    const p = project(t);
    p.git('switch', '-q', 'main');
    p.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    p.put(changed('support')); p.git('commit', '-qam', 'work of somebody else');
    // On main itself, what was not pushed is the change.
    assert.equal(check(p, manifest({ support: DEPARTMENTS.support })).code, 0);
    p.git('switch', '-qc', 'later'); p.put(changed('sales')); p.git('commit', '-qam', 'mine');
    assert.equal(check(p, manifest({ support: DEPARTMENTS.support })).code, 1);
    // The other way round: the local main is the old one.
    p.git('update-ref', 'refs/remotes/origin/main', 'later~1'); p.git('branch', '-qf', 'main', 'later~2');
    assert.equal(check(p, manifest({ support: DEPARTMENTS.support })).code, 1);
    assert.equal(check(p, manifest({ sales: DEPARTMENTS.sales })).code, 0);
  });

  test('paths start from the folder of the project, also when it is a part of the repository', (t) => {
    const p = project(t, { 'app/.emberdoor/config.json': '{}\n', 'app/support/a.md': 'x\n', 'support/a.md': 'y\n' });
    const inside = path.join(p.root, 'app');
    assert.equal(check(p, manifest({ support: 'support/a.md' }), [], inside).code, 0);
    assert.equal(check(p, manifest({ support: 'app/support/a.md' }), [], inside).code, 1);
  });
});

describe('a file that cites the policy that changed', () => {
  const start = { ...START, 'policies/refunds.md': 'Fourteen days.\n', 'support/macros/late.md': 'You have 14 days.\npolicy: policies/refunds.md@3\n', 'support/macros/other.md': 'policy: policies/refunds.md.old@1\n', 'policies/other.md': 'x\n' };
  const policy = (departments = { legal: DEPARTMENTS.legal }) => manifest(departments, { event: 'refund-policy-change', files: ['policies/refunds.md'] });
  const edit = { 'policies/refunds.md': 'Thirty days.\n', ...changed('legal') };

  test('a policy change makes the macro that cites it fail, though nobody listed it', (t) => {
    const r = check(project(t, edit, start), policy());
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /support\/macros\/late\.md cites policies\/refunds\.md/);
    assert.doesNotMatch(r.out, /other\.md/);
  });
  test('it passes when the macro changed too, or is listed with a waiver', (t) => {
    const both = { ...edit, 'support/macros/late.md': 'You have 30 days.\npolicy: policies/refunds.md@4\n' };
    assert.equal(check(project(t, both, start), policy()).code, 0);
    const listed = policy({ legal: DEPARTMENTS.legal, support: { path: 'support/macros/late.md', waiver: waiver() } });
    assert.equal(check(project(t, edit, start), listed).code, 0);
  });
  test('a policy that did not change asks nothing, and one that is not there is a mistake in the manifest', (t) => {
    const same = check(project(t, changed('legal'), start), policy());
    assert.equal(same.code, 0, same.out);
    assert.match(same.out, /policies\/refunds\.md has not changed on this branch/);
    const wrong = manifest({ legal: DEPARTMENTS.legal }, { files: ['policies/refund.md'] });
    assert.equal(check(project(t, edit, start), wrong).code, 1);
  });
  test('the citation is found in quotes, in a deep folder and with letters git grep could read as a pattern', (t) => {
    const odd = 'policies/refunds (eu)+[1].md';
    const p = project(t, { [odd]: 'new\n', ...changed('legal') }, { ...start, [odd]: 'old\n', 'a/b/c.yaml': `policy: "${odd}@1"\n` });
    const r = check(p, manifest({ legal: DEPARTMENTS.legal }, { files: [odd] }));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /a\/b\/c\.yaml cites/);
  });
});

describe('what the matrix proposes', () => {
  test('a department the matrix marks and the manifest leaves out is named, and does not change the exit unless the row obliges it', (t) => {
    const r = check(project(t, changed('support')), manifest({ support: DEPARTMENTS.support }, { event: 'new-market' }));
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /not listed: accounting, marketing, legal, product, strategy/);
    assert.match(r.out, /signal\.v1[^\n]*finance, sales, people/);
  });
  test('an event the matrix does not know is said', (t) => {
    const r = check(project(t, changed('support')), manifest({ support: DEPARTMENTS.support }, { event: 'office-move' }));
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /no row "office-move"/);
  });
  test('data/change-links.json is the table of ROADMAP section 6', () => {
    const data = JSON.parse(fs.readFileSync(path.join(CORE, 'data', 'change-links.json'), 'utf8'));
    const text = fs.readFileSync(path.join(REPO, 'ROADMAP.md'), 'utf8').split('\n');
    const head = text.findIndex((l) => l.startsWith('| Change event | Acct |'));
    const cells = (l) => l.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim());
    const columns = cells(text[head]).slice(1, -1);
    assert.deepEqual(data.departments.map((d) => d.column), columns);
    const rows = [];
    for (let i = head + 2; text[i].startsWith('|'); i += 1) rows.push(cells(text[i]));
    assert.equal(data.events.length, rows.length);
    rows.forEach((row, i) => {
      const e = data.events[i];
      assert.equal(`${i + 1}. ${e.title}`, row[0]);
      const marked = (sign) => data.departments.filter((d, k) => row[k + 1] === sign).map((d) => d.id);
      assert.deepEqual([e.act, e.signal], [marked('●'), marked('○')], e.id);
      for (const d of Object.keys(e.must ?? {})) assert.ok(e.act.includes(d), `${e.id}: ${d} is obliged and not marked`);
    });
    const known = new Set(JSON.parse(fs.readFileSync(path.join(CORE, 'data', 'departments.json'), 'utf8')).departments.map((d) => d.id));
    for (const d of data.departments) assert.ok(known.has(d.plugin), d.plugin);
  });
});

describe('exit 2: could not measure', () => {
  const cnm = (r, why) => { assert.equal(r.code, 2, r.out); assert.match(r.out, /could not measure/); assert.match(r.out, why); };
  test('a manifest that is not there, not JSON, or breaks its contract', (t) => {
    const p = project(t, changed('support'));
    cnm(check(p, '{ "schema": '), /not valid JSON/);
    cnm(check(p, { ...manifest({ support: DEPARTMENTS.support }), departments: [] }), /change-impact\.v1/);
    cnm(check(p, manifest({ support: { path: DEPARTMENTS.support, waiver: waiver({ until: '2026-02-30' }) } })), /not a day/);
    const gone = spawnSync(process.execPath, [SCRIPT, 'none.json'], { cwd: p.root, env: plain, encoding: 'utf8' });
    cnm({ code: gone.status, out: gone.stdout }, /ENOENT/);
  });
  test('no repository, no base to compare with, a base that is not a commit', (t) => {
    const p = project(t, changed('support'));
    const doc = manifest({ support: DEPARTMENTS.support });
    cnm(check(p, doc, ['--base', 'nowhere']), /nowhere/);
    cnm(check(p, doc, ['--base', '--output=x']), /usage|needs a value/);
    p.git('branch', '-qm', 'main', 'trunk');
    cnm(check(p, doc), /--base/);
    assert.equal(check(p, doc, ['--base', 'trunk']).code, 0);
    const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-impact-none-'));
    t.after(() => fs.rmSync(bare, { recursive: true, force: true }));
    cnm(check(p, doc, [], bare), /git/);
  });
  test('a branch with no commit of its own has nothing to compare', (t) => {
    const p = project(t, changed('support'));
    p.git('switch', '-q', 'main');
    cnm(check(p, manifest({ support: DEPARTMENTS.support })), /no commit/);
  });
  test('usage: no manifest, an unknown option, a day that is not one', (t) => {
    const { root } = project(t);
    for (const args of [[], ['a.json', 'b.json'], ['a.json', '--force'], ['a.json', '--on', 'soon']]) {
      const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, env: plain, encoding: 'utf8' });
      assert.equal(r.status, 2, args.join(' '));
      assert.match(r.stdout, /usage:/);
    }
  });
});

describe('the same check from its two other doors', () => {
  const run = (p, ...args) => spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'impact', ...args], { cwd: p.root, env: { ...plain, EMBERDOOR_PROJECT_DIR: p.root }, encoding: 'utf8' });
  test('`emberdoor impact check` has the same exits, and `impact links` prints a row', (t) => {
    const p = project(t, changed('support'));
    fs.writeFileSync(path.join(p.root, 'm.json'), JSON.stringify(manifest({ support: DEPARTMENTS.support })));
    assert.equal(run(p, 'check', 'm.json').status, 0);
    assert.equal(run(p, 'check').status, 2);
    const links = run(p, 'links', 'pricing-change');
    assert.equal(links.status, 0);
    assert.match(links.stdout, /must act: accounting \(emberdoor-accounting\)/);
    assert.match(links.stdout, /fails without: accounting \(the price list\), sales \(the price book\)/);
    assert.equal(run(p, 'links', 'nothing').status, 2);
    assert.equal(run(p, 'links').stdout.trim().split('\n').length, 21);
  });
  test('the kernel runner records pass, fail and could-not-measure', async (t) => {
    const p = project(t, changed('support'));
    const status = async (doc, base = 'main') => {
      const file = path.join(p.root, '.git', 'm.json');
      fs.writeFileSync(file, JSON.stringify(doc));
      return (await runCheck({ plugin: 'emberdoor-core', checkId: 'change-impact', kind: 'script', target: 'scripts/check-change-impact.mjs', args: [file, '--base', base, '--on', ON] }, { pluginDir: CORE, cwd: p.root, env: plain })).status;
    };
    assert.equal(await status(manifest({ support: DEPARTMENTS.support })), 'pass');
    assert.equal(await status(manifest({ sales: DEPARTMENTS.sales })), 'fail');
    assert.equal(await status(manifest({ sales: DEPARTMENTS.sales }), 'nowhere'), 'could-not-measure');
  });
});
