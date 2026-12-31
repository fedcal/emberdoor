/** The professional boundary: acts are data, notices are stamped by the tool, a phrase is found and not judged. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { actProblems, findClaims, loadActs, noticesFor, stampNotices } from '../lib/reserved-acts.mjs';
import { noticeCommand } from '../lib/notice-cli.mjs';
import { today } from '../lib/registers.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'acts-'));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const doc = loadActs();
const change = (i, more) => ({ ...doc, acts: doc.acts.map((a, n) => (n === i ? { ...a, ...more } : a)) });
const put = (name, text) => { fs.writeFileSync(path.join(root, name), text); return name; };
const run = (args, more) => { const lines = []; const code = noticeCommand(args, { root, out: (s) => lines.push(s), errOut: (s) => lines.push(s), ...more }); return { code, text: lines.join('\n') }; };

test('the shipped register: every act has a profession, phrases, a notice and a dated source', () => {
  assert.deepEqual(actProblems(doc, today()), []);
  for (const a of doc.acts) for (const s of a.sources) if (s.path) assert.ok(fs.existsSync(path.join(REPO, s.path)), s.path);
});

test('an act with no source, no date, an expired source, or a country with no quotation is refused', () => {
  const us = doc.acts.findIndex((a) => a.jurisdiction === 'US');
  const src = doc.acts[us].sources[0];
  const says = (more) => actProblems(change(us, more), '2026-12-24').join();
  assert.match(says({ sources: [] }), /tax-representation.*no source/);
  assert.match(says({ sources: [{ ...src, checkedOn: undefined }] }), /no checkedOn/);
  assert.match(says({ sources: [{ ...src, expires: '2026-12-23' }] }), /expired/);
  assert.equal(says({ sources: [{ ...src, expires: '2026-12-24' }] }), '');
  assert.match(says({ sources: [{ ...src, quoted: '' }] }), /the words it says/);
});

test('no agent carries the title of a profession', () => {
  const plugins = path.join(REPO, 'plugins');
  const agents = fs.readdirSync(plugins).flatMap((p) => { try { return fs.readdirSync(path.join(plugins, p, 'agents')); } catch { return []; } });
  assert.ok(agents.length > 50);
  assert.deepEqual(agents.filter((a) => a.replace('.md', '').split('-').some((w) => doc.protectedTitles.includes(w))), []);
});

test('a phrase is found across a line break, emphasis and capitals; inside a word or in our own notice it is not', () => {
  const at = (t) => findClaims(t).map((h) => `${h.line}:${h.act}`);
  assert.deepEqual(at('In our opinion the financial statements give a true and fair view.'), ['1:audit-opinion', '1:audit-opinion']);
  assert.deepEqual(at('# x\n\nWe are **GDPR**\n> compliant now'), ['3:legal-advice']);
  assert.deepEqual(at('This expense is\r\ndeductible'), ['1:tax-return-filing']);
  assert.deepEqual(at('misrepresent fairly small groups'), []);
  assert.deepEqual(at(doc.acts.map((a) => `> **Notice.** ${a.notice}`).join('\n')), []);
  assert.deepEqual(findClaims('The moon is cheese', [{ ...doc.acts[0], mustNeverClaim: ['moon is cheese'] }]).length, 1, 'a phrase added to the data needs no code');
});

test('the notice is stamped once, after the front matter, and keeps the line endings', () => {
  const once = stampNotices('---\ntitle: x\n---\n\n# T\n', ['legal-advice', 'tax-return-filing']);
  assert.match(once, /^---\ntitle: x\n---\n\n> \*\*Notice\.\*\* Draft for review by a qualified lawyer\. Not legal advice\.\n>\n> \*\*Notice\.\*\* Prepared for review by a tax practitioner.*\n\n# T\n$/);
  assert.equal(stampNotices(once, ['legal-advice', 'tax-return-filing']), once);
  assert.equal(stampNotices('a\r\nb', ['legal-advice']).replaceAll('\r\n', '').includes('\n'), false);
  assert.deepEqual(noticesFor([]), []);
});

test('the command: missing notice 1, stamped 0, a claim 1, not text 2, no register 2', () => {
  const f = put('a.md', '# Terms\n');
  assert.equal(run(['check', f]).code, 0);
  assert.equal(run(['check', f, '--acts', 'legal-advice']).code, 1);
  assert.equal(run(['stamp', f, '--acts', 'legal-advice']).code, 0);
  const clean = run(['check', f, '--acts', 'legal-advice']);
  assert.equal(clean.code, 0);
  assert.match(clean.text, /does not make a text safe to rely on/);
  fs.appendFileSync(path.join(root, f), 'This clause is enforceable.');
  assert.match(run(['check', f]).text, /a\.md:4 {2}legal-advice {2}"this clause is enforceable"/);
  assert.equal(run(['check', put('b.png', 'x')]).code, 2);
  put('c.md', '');
  fs.writeFileSync(path.join(root, 'c.md'), Buffer.from([0xff, 0xfe, 0x00]));
  assert.equal(run(['check', 'c.md']).code, 2);
  assert.equal(run(['check', 'none.md']).code, 2);
  assert.equal(run(['check', f, '--acts', 'nothing']).code, 2);
  assert.equal(run(['stamp', f]).code, 2);
  assert.equal(run(['check', f], { actsFile: path.join(root, 'none.json') }).code, 2);
});

test('L2: a notice no reader sees is not a notice, and a tag does not hide a phrase', () => {
  const notice = noticesFor(['legal-advice'])[0];
  const check = (name, text, ...more) => run(['check', put(name, text), ...more]).code;
  const acts = ['--acts', 'legal-advice'];
  assert.equal(check('d.md', `${notice}\n`, ...acts), 0);
  assert.equal(check('d.md', `<!-- ${notice} -->\n`, ...acts), 1);
  assert.equal(check('d.md', `<!--\n${notice}`, ...acts), 1);
  assert.equal(check('d.md', `---\nnote: ${notice}\n---\n`, ...acts), 1);
  assert.equal(check('d.md', `[//]: # (${notice})\n`, ...acts), 1);
  assert.equal(check('d.html', `<p>${notice}</p>`, ...acts), 0);
  assert.equal(check('d.html', `<p title="${notice}">x</p>`, ...acts), 1);
  assert.equal(check('d.html', '<p>This clause is <b>enforce</b>able</p>'), 1);
  assert.equal(check('d.html', '<p>This clause<br>is enforceable</p>'), 1);
  assert.equal(check('d.md', '<!-- this clause is enforceable -->'), 1, 'a claim in a comment is still said');
  const text = `<!-- ${notice} -->\n`;
  assert.notEqual(stampNotices(text, ['legal-advice']), text);
});

test('L3: a notice is never written through a link or outside the project', { skip: process.platform === 'win32' }, () => {
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'acts-out-'));
  after(() => fs.rmSync(other, { recursive: true, force: true }));
  fs.writeFileSync(path.join(other, 'o.md'), 'o');
  fs.writeFileSync(path.join(root, 'config.json'), '{}');
  fs.symlinkSync(path.join(root, 'config.json'), path.join(root, 'l.md'));
  fs.symlinkSync(other, path.join(root, 'way'));
  for (const f of ['l.md', 'way/o.md', path.join(other, 'o.md')]) assert.equal(run(['stamp', f, '--acts', 'legal-advice']).code, 2, f);
  assert.equal(fs.readFileSync(path.join(root, 'config.json'), 'utf8'), '{}');
  assert.equal(fs.readFileSync(path.join(other, 'o.md'), 'utf8'), 'o');
});

test('one unread file among several gives 2, and the claim found is still printed', () => {
  put('claim.md', 'This clause is enforceable');
  const r = run(['check', 'claim.md', 'none.md']);
  assert.equal(r.code, 2);
  assert.match(r.text, /claim\.md:1/);
});

test('an expired or unusable register of acts is not used', () => {
  put('claim.md', 'x');
  const file = path.join(root, 'acts.json');
  fs.writeFileSync(file, JSON.stringify(change(0, { sources: [{ ...doc.acts[0].sources[0], expires: '2020-01-01' }] })));
  assert.equal(run(['check', 'claim.md'], { actsFile: file }).code, 2);
  assert.equal(run(['list'], { actsFile: file }).code, 2);
  fs.writeFileSync(file, '{}');
  assert.equal(run(['check', 'claim.md'], { actsFile: file }).code, 2);
});

test('bare notice lists the acts, --json for a program, and a file name cannot redraw the terminal', () => {
  assert.equal(run([]).code, 0);
  assert.equal(JSON.parse(run(['--json']).text).length, doc.acts.length);
  assert.equal(JSON.parse(run(['list', '--json']).text)[0].id, doc.acts[0].id);
  assert.equal(/[\p{Cc}\p{Cf}]/u.test(run(['check', 'a\u001b[2K\u202e.md']).text.replaceAll('\n', '')), false);
});

test('a letter written in another width is the same letter', () => {
  assert.equal(findClaims('this clause is \uff45nforceable').length, 1);
});

test('#442: a tax amount or a deduction is found in the usual wordings, and honest sentences are left alone', () => {
  const { claims, honest } = JSON.parse(fs.readFileSync(new URL('./fixtures/tax-sentences.json', import.meta.url), 'utf8'));
  const found = (t) => findClaims(`# Notes\n\n${t}\n`);
  assert.deepEqual(claims.filter((t) => found(t).length !== 1 || found(t)[0].act !== 'tax-return-filing'), []);
  assert.deepEqual(honest.filter((t) => found(t).length), []);
  assert.deepEqual(findClaims(honest.join('\n')), [], 'nor one after the other');
  assert.equal(findClaims(claims.join('\n\n')).length, claims.length);
  assert.doesNotMatch(found('You owe 1200 EUR of VAT.')[0].phrase, /1200/, 'the phrase names the gap, not the figure');
  assert.equal(run(['check', put('owed.md', 'You owe 1200 EUR of VAT.\n')]).code, 1);
});

test('#442: a sentence with a gap nobody knows is refused, and a long text is read in time', () => {
  const at = doc.acts.findIndex((a) => a.id === 'tax-return-filing');
  for (const mustNeverSay of [['you owe {money}'], [''], 'you owe', [1]]) assert.match(actProblems(change(at, { mustNeverSay }), today()).join(), /mustNeverSay/);
  const start = Date.now();
  findClaims(`${'tax due for 1 1 1 1 you can deduct x '.repeat(20_000)}\n${'1,'.repeat(100_000)}`);
  assert.ok(Date.now() - start < 15_000, // it took minutes before; a slow machine needs seconds
    `${Date.now() - start} ms`);
});
