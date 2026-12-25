/**
 * Page 1 of the path of a person who wants a site (site/src/content/docs/<lang>/tutorials/from-idea-to-checked-page.md):
 * its example files pass every check, and each output it prints is what the checks print.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findBrowser } from '../skills/check-rendered-page/scripts/browser.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DEV = path.join(REPO, 'plugins', 'emberdoor-dev', 'skills');
const CLAIMS = path.join(REPO, 'plugins', 'emberdoor-growth', 'skills', 'check-claim-sources', 'scripts', 'check-claims.mjs');
const RULES_DAY = JSON.parse(fs.readFileSync(path.join(DEV, 'design-direction', 'data', 'look-rules.json'), 'utf8')).rules[0].date;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-path-page-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

/** What the first version of the page had wrong, one fault for each check. */
const FAULTS = {
  en: ['<p data-proof-slot="empty">[empty: a quote from a customer]</p>', '<p>Loved by over 2,000 customers.</p>'],
  it: ['<p data-proof-slot="empty">[vuoto: la frase di un cliente]</p>', '<p>Oltre 2.000 clienti soddisfatti.</p>'],
};
const swap = (text, [from, to]) => { assert.ok(text.includes(from), from); return text.replace(from, () => to); };

const run = (cwd, script, ...args) => {
  const r = spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout}${r.stderr}`.replace(/\\/g, '/') };
};

for (const lang of ['en', 'it']) describe(`from the idea to the checked page, ${lang}`, () => {
  const text = fs.readFileSync(path.join(REPO, 'site', 'src', 'content', 'docs', lang, 'tutorials', 'from-idea-to-checked-page.md'), 'utf8').replace(/\r\n/g, '\n');
  const file = (name) => new RegExp(`\`\`\`\\w+ title="${name.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')}"\\n([\\s\\S]*?)\`\`\``).exec(text)[1];
  const outputs = [...text.matchAll(/```text\n([\s\S]*?)```/g)].flatMap((m) => m[1].trim().split('\n'));
  const printed = (start) => { const l = outputs.filter((o) => o.startsWith(start)); assert.ok(l.length, `the page prints no "${start}"`); return l; };
  const project = (edit = {}) => {
    const root = fs.mkdtempSync(path.join(tmp, `${lang}-`));
    for (const name of ['docs/direction.md', 'site/index.html', 'site/style.css']) {
      fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      fs.writeFileSync(path.join(root, name), edit[name] ? swap(file(name), edit[name]) : file(name));
    }
    return root;
  };
  const shows = (result, lines) => { for (const l of lines) assert.ok(result.out.includes(l), `not printed: ${l}\n${result.out}`); };
  const type = (root) => run(root, path.join(DEV, 'design-typography', 'scripts', 'check-type.mjs'), 'site');

  test('the direction is approved and concrete', () => {
    const r = run(project(), path.join(DEV, 'design-direction', 'scripts', 'check-direction.mjs'), 'docs/direction.md');
    assert.equal(r.code, 0, r.out);
    shows(r, [...printed('approved by'), ...printed('five answers')]);
  });
  test('the text passes, and without a line length it is not measured', () => {
    assert.equal(type(project()).code, 0);
    const r = type(project({ 'site/style.css': [' max-width: 62ch;', ''] }));
    assert.equal(r.code, 2);
    shows(r, printed('NOT MEASURED'));
  });
  test('the claims pass with an empty slot, and an invented number is found', () => {
    const good = run(project(), CLAIMS, 'site');
    assert.equal(good.code, 0, good.out);
    shows(good, printed('EMPTY SLOT'));
    const bad = run(project({ 'site/index.html': FAULTS[lang] }), CLAIMS, 'site');
    assert.equal(bad.code, 1);
    shows(bad, printed('FINDING  no source'));
  });
  test('the band kept on purpose is not a sign', () => {
    const r = run(project(), path.join(DEV, 'design-direction', 'scripts', 'check-look.mjs'), 'site', '--direction', 'docs/direction.md', '--today', RULES_DAY);
    assert.equal(r.code, 0);
    shows(r, printed('OFF'));
    assert.doesNotMatch(r.out, /^LOOK/m);
  });
  test('the price list is too wide for a phone, then it is not', { skip: findBrowser().error ?? false }, (t) => {
    const page = (root) => run(root, path.join(DEV, 'check-rendered-page', 'scripts', 'check-page.mjs'), 'site/index.html', '--root', 'site', '--out', 'pictures');
    const bad = page(project({ 'site/style.css': ['table { width: 100%; max-width: 40rem; }', 'table { width: 40rem; }'] }));
    if (bad.code === 2) { t.skip(`the browser could not measure: ${bad.out.slice(0, 200)}`); return; }
    assert.equal(bad.code, 1);
    // The width of a table depends on the fonts of the machine by a pixel or so: compare all but the figures.
    const shape = (s) => s.replace(/\d+ px/g, 'N px');
    assert.ok(shape(bad.out).includes(shape(printed('FINDING  sideways-scroll')[0])), bad.out);
    const good = page(project());
    assert.equal(good.code, 0, good.out);
    shows(good, printed('result: clean'));
  });
  test('it uses each skill of the path, in order', () => {
    const at = ['design-direction', 'design-typography', 'check-rendered-page', 'check-claim-sources'].map((s) => text.search(new RegExp(`^/emberdoor-\\w+:${s}\\b`, 'm')));
    assert.ok(at.every((x, i) => x > 0 && (i === 0 || x > at[i - 1])), at.join());
  });
});
