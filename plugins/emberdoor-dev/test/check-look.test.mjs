/** Dated, advisory rules for the generated look (design-direction). */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SKILL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'design-direction');
const RULES = path.join(SKILL, 'data', 'look-rules.json');
const shipped = JSON.parse(fs.readFileSync(RULES, 'utf8'));
const TODAY = '2026-12-24';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-look-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
const write = (name, text) => {
  const f = path.join(dir, `${n += 1}`, name);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, typeof text === 'string' ? text : JSON.stringify(text));
  return f;
};
const run = (...args) => {
  const r = spawnSync(process.execPath, [path.join(SKILL, 'scripts', 'check-look.mjs'), ...args], { encoding: 'utf8' });
  assert.ok(!(r.status === 0 && /NOT MEASURED/.test(r.stdout + r.stderr)), `clean, with something not measured: ${r.stderr}`);
  return { code: r.status, all: r.stdout + r.stderr };
};
const look = (files, ...args) => run(...files, '--today', TODAY, ...args);
const css = (text) => write('s.css', text);
const fired = (r, id) => new RegExp(`^LOOK {2}${id}\\b`, 'm').test(r.all);

const SIGNS = {
  'violet-gradient': css('.hero{background:linear-gradient(135deg,#6366f1 0%,#a855f7 100%)}'),
  'side-stripe': css('.card{border-left:4px solid #2563eb;border-radius:12px}'),
  'colour-glow': css('.cta{box-shadow:0 0 40px rgb(99 102 241 / .5)}'),
  'emoji-icon': write('p.html', '<h3>🚀 Fast</h3><h3>🔒 Safe</h3><div class="icon">💡</div>'),
};
const PLAIN = css('body{color:#222;background:#fff}.card{border:1px solid #ccc;border-radius:4px;box-shadow:0 1px 3px rgb(0 0 0 / .2)}.hero{background:linear-gradient(#fff,#eee)}');

describe('each sign is found, and none changes the exit code', () => {
  test('there is a fixture for every shipped rule', () => assert.deepEqual(Object.keys(SIGNS).sort(), shipped.rules.map((r) => r.id).sort()));
  for (const [id, file] of Object.entries(SIGNS)) {
    test(id, () => {
      const r = look([file]);
      assert.equal(r.code, 0, r.all);
      assert.ok(fired(r, id), r.all);
      for (const other of Object.keys(SIGNS).filter((x) => x !== id)) assert.ok(!fired(r, other), `${other} fired too: ${r.all}`);
    });
  }
  test('all of them at once still exit 0', () => {
    const r = look(Object.values(SIGNS));
    assert.equal(r.code, 0);
    for (const id of Object.keys(SIGNS)) assert.ok(fired(r, id), id);
  });
  test('a plain page has none', () => {
    const r = look([PLAIN]);
    assert.equal(r.code, 0);
    assert.doesNotMatch(r.all, /^LOOK/m);
  });
  test('each line gives the reason, the source and how to switch it off', () => {
    const r = look([SIGNS['violet-gradient']]);
    assert.match(r.all, /https:\/\//);
    assert.match(r.all, /Kept on purpose/);
  });
});

describe('the same sign in other spellings and stacks', () => {
  for (const [what, id, name, text] of [
    ['a token', 'violet-gradient', 's.css', ':root{--a:#6366f1;--b:var(--a)}.x{background-image:linear-gradient(to right,var(--b),#fff)}'],
    ['oklch', 'violet-gradient', 's.css', '.x{background:radial-gradient(oklch(0.6 0.2 295),white)}'],
    ['utility classes in JSX', 'violet-gradient', 'a.jsx', '<div className="bg-gradient-to-r from-indigo-500 to-purple-600">x</div>'],
    ['a style block in Vue', 'colour-glow', 'a.vue', '<template><p>x</p></template><style scoped>.a{box-shadow:0 0 60px 10px #a855f7}</style>'],
    ['a logical property', 'side-stripe', 's.scss', '.card{border-inline-start:6px solid tomato;border-radius:8px}'],
    ['utility classes on a rounded box', 'side-stripe', 'a.svelte', '<div class="rounded-lg border-l-4 border-blue-500">x</div>'],
    ['a style attribute', 'violet-gradient', 'a.php', '<div style="background: linear-gradient(90deg, #7c3aed, #4f46e5)">x</div>'],
  ]) test(what, () => { const r = look([write(name, text)]); assert.ok(fired(r, id), r.all); assert.equal(r.code, 0); });

  for (const [what, id, name, text] of [
    ['one emoji in running text', 'emoji-icon', 'a.html', '<p>See you soon 🙂</p><h2>🎂 Cakes</h2>'],
    ['a quotation with a stripe', 'side-stripe', 's.css', 'blockquote{border-left:4px solid #2563eb;border-radius:4px}'],
    ['a message with a stripe', 'side-stripe', 's.css', '.alert-error{border-left:4px solid #b3261e;border-radius:4px}'],
    ['a grey stripe', 'side-stripe', 's.css', '.card{border-left:4px solid #999;border-radius:4px}'],
    ['a soft neutral shadow', 'colour-glow', 's.css', '.card{box-shadow:0 20px 40px rgb(0 0 0 / .1)}'],
    ['a blue gradient', 'violet-gradient', 's.css', '.x{background:linear-gradient(#0ea5e9,#fff)}'],
  ]) test(`not a sign: ${what}`, () => { const r = look([write(name, text)]); assert.equal(r.code, 0, r.all); assert.ok(!fired(r, id), r.all); });
});

describe('the brand and the project decide', () => {
  test('a violet brand wins over the violet rule, and the run says so', () => {
    const r = look([css(':root{--brand-seed:#7c3aed}.x{background:linear-gradient(#7c3aed,#4f46e5)}')]);
    assert.ok(!fired(r, 'violet-gradient'), r.all);
    assert.match(r.all, /BRAND {2}violet-gradient/);
    assert.ok(fired(look([css(':root{--brand-seed:#0b5fff}.x{background:linear-gradient(#7c3aed,#4f46e5)}')]), 'violet-gradient'));
  });
  const kept = (line, heading = 'Kept on purpose') => write('direction.md', `# Direction\n\n## ${heading}\n\n${line}\n`);
  test('a rule switched off with a reason is not applied and the reason is printed', () => {
    for (const h of ['Kept on purpose', 'Scelte volute']) {
      const r = look([SIGNS['side-stripe']], '--direction', kept('- side-stripe: the red band is on our vans since 1998', h));
      assert.ok(!fired(r, 'side-stripe'), r.all);
      assert.match(r.all, /OFF {2}side-stripe.*vans since 1998/);
    }
  });
  test('no reason, or an unknown rule, switches nothing off and is reported', () => {
    for (const line of ['- side-stripe', '- side-stripe: ok']) {
      const r = look([SIGNS['side-stripe']], '--direction', kept(line));
      assert.equal(r.code, 0);
      assert.ok(fired(r, 'side-stripe'), r.all);
      assert.match(r.all, /NOT SWITCHED OFF {2}side-stripe/);
    }
    assert.match(look([PLAIN], '--direction', kept('- no-such-rule: we like it this way')).all, /NOT SWITCHED OFF {2}no-such-rule/);
  });
  test('all rules off by decision is a decision, not a failure to measure', () => {
    const all = shipped.rules.map((r) => `- ${r.id}: we decided this together`).join('\n');
    assert.equal(look([PLAIN], '--direction', kept(all)).code, 0);
  });
});

describe('rules expire', () => {
  const withRule = (change) => write('rules.json', { rules: [{ ...shipped.rules.find((r) => r.id === 'side-stripe'), ...change }] });
  test('a rule past its expiry is not applied and is reported', () => {
    const two = write('rules.json', { rules: shipped.rules.map((r) => (r.id === 'side-stripe' ? { ...r, date: '2026-01-01', expiry: '2026-12-23' } : r)) });
    const r = look([SIGNS['side-stripe']], '--rules', two);
    assert.equal(r.code, 0, r.all);
    assert.ok(!fired(r, 'side-stripe'));
    assert.match(r.all, /EXPIRED {2}side-stripe/);
  });
  test('the last day still counts, the day after does not', () => {
    assert.ok(fired(look([SIGNS['side-stripe']], '--rules', withRule({ date: '2026-01-01', expiry: TODAY })), 'side-stripe'));
  });
  test('a skipped folder that holds stylesheets is said, and is not a pass', () => {
    const page = write('s.css', 'p{color:#123}');
    const inside = path.join(path.dirname(page), 'build', 's.css');
    fs.mkdirSync(path.dirname(inside));
    fs.writeFileSync(inside, 'p{color:#123}');
    const r = look([path.dirname(page)]);
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT MEASURED .*build/);
  });
  test('when every rule has expired it is said, and the advice still stops nothing', () => {
    const r = look([SIGNS['side-stripe']], '--rules', withRule({ date: '2026-01-01', expiry: '2026-06-01' }));
    assert.equal(r.code, 0, r.all);
    assert.match(r.all, /EXPIRED/);
    assert.match(r.all, /every rule has expired, so nothing was looked for/);
  });

  test('the shipped rules are valid: this is what fails the build', () => {
    const r = run('--validate', '--today', TODAY);
    assert.equal(r.code, 0, r.all);
    assert.ok(shipped.rules.length >= 1);
  });
  for (const [what, change] of [
    ['no source', { source: undefined }],
    ['an empty source list', { source: [] }],
    ['a source with no address', { source: [{ title: 'x', read: '2026-12-24' }] }],
    ['a source with no date read', { source: [{ title: 'x', url: 'https://example.org/a' }] }],
    ['no expiry', { expiry: undefined }],
    ['an expiry that is not a day', { expiry: '2027-02-31' }],
    ['an expiry before its date', { expiry: '2025-01-01' }],
    ['a life longer than a year', { expiry: '2099-01-01' }],
    ['no date', { date: undefined }],
    ['a date in the future', { date: '2027-01-01', expiry: '2027-06-01' }],
    ['no reason', { reason: ' ' }],
    ['advisory not true', { advisory: false }],
    ['an id that is not one', { id: 'Side Stripe' }],
    ['a detector that does not exist', { detect: { kind: 'vibes' } }],
  ]) test(`invalid: ${what}`, () => {
    const file = withRule(change);
    assert.equal(run('--validate', '--rules', file, '--today', TODAY).code, 1);
    const r = look([PLAIN], '--rules', file);
    assert.equal(r.code, 2, 'an invalid rule file is not used in a normal run');
  });
  test('the same id twice is invalid, and so is an empty or unreadable list', () => {
    assert.equal(run('--validate', '--rules', write('r.json', { rules: [shipped.rules[0], shipped.rules[0]] }), '--today', TODAY).code, 1);
    assert.equal(run('--validate', '--rules', write('r.json', { rules: [] }), '--today', TODAY).code, 2);
    assert.equal(run('--validate', '--rules', write('r.json', '{'), '--today', TODAY).code, 2);
  });
});

describe('could not measure', () => {
  test('nothing to read, a missing path and an unknown option exit 2', () => {
    assert.equal(run().code, 2);
    assert.equal(look([path.join(dir, 'none')]).code, 2);
    assert.equal(look([path.dirname(write('notes.txt', 'x'))]).code, 2);
    assert.equal(look([PLAIN], '--strict').code, 2);
    assert.equal(look([PLAIN], '--direction', path.join(dir, 'none.md')).code, 2);
  });
  test('an unreadable file beside a readable one exits 2 and is named', () => {
    const big = write('big.css', 'a'.repeat(4 * 1024 * 1024 + 1));
    const r = look([PLAIN, big]);
    assert.equal(r.code, 2);
    assert.match(r.all, /big\.css/);
  });
  test('hostile input ends', () => {
    assert.equal(look([css(`.a{background:${'linear-gradient('.repeat(20000)}`), write('h.html', `${'<h3 class="'.repeat(20000)}`)]).code, 0);
  });
});
