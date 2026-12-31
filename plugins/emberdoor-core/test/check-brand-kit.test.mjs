// scripts/check-brand-kit.mjs: the exit codes, on a small kit.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';

import { pressReport } from '../../../scripts/lib/press-texts.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'scripts', 'check-brand-kit.mjs');
const ROW = { path: 'kit/', author: 'A. Person', source: 'drawn for this kit', licence: 'CC-BY-4.0', uses: ['press'], madeWithModel: 'not stated' };

const HEAD = '---\ntitle: "Press"\ndescription: "Words."\nsidebar:\n  order: 9\n---\n\n';
const PAGE = { en: `${HEAD}## Descriptions\n\n> A framework.\n`, it: `${HEAD}## Descrizioni\n\n> Un framework.\n` };
const ROADMAP = `### 5.21 The cycle\n\n#### M156 · Release · x\n\n- [ ] *Script.* A forced failure returns.\n\n### 5.22 Other\n\n#### M165 · Not here · x\n\n- [ ] Open.\n\n### 5.24 The app\n\n#### M175 · Preview · x\n\n- [x] Done.\n\n### 5.25 End\n`;
const OPEN = [{ milestone: 'M156', box: '*Script.* A forced failure', en: ['rolls? back', 'to production'], it: ['torna indietro', 'in produzione'] }];

function check(rows, { manifest = { files: [{ path: 'logo/mark.svg' }, { path: 'press/sheet.html' }] }, en = '', it = '', claims = [], roadmap = ROADMAP, open = OPEN, pages = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-'));
  after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
  if (manifest) put('brand/kit/manifest.json', JSON.stringify(manifest));
  if (rows) put('brand/asset-rights.json', JSON.stringify({ rows }));
  put('brand/press-claims.json', JSON.stringify({ claims }));
  put('brand/press-open.json', JSON.stringify({ capabilities: open }));
  put('LICENSE', 'text');
  if (roadmap) put('ROADMAP.md', roadmap);
  if (pages) for (const [lang, more] of [['en', en], ['it', it]]) put(`site/src/content/docs/${lang}/project/press.md`, `${PAGE[lang]}\n${more}\n`);
  return spawnSync(process.execPath, [SCRIPT, '--root', root], { encoding: 'utf8' });
}

test('a complete row for every picture is 0, and text files need none', () => {
  const r = check([ROW]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^1 files, 0 problems/m);
});

test('no row, a row with a gap, or a licence that does not allow the use is 1', () => {
  for (const [rows, said] of [
    [null, /logo\/mark\.svg: no row/],
    [[{ ...ROW, author: '' }], /no author/],
    [[{ ...ROW, madeWithModel: 'maybe' }], /madeWithModel/],
    [[{ ...ROW, uses: ['social'] }], /does not allow the use/],
  ]) {
    const r = check(rows);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, said);
  }
});

test('a kit that cannot be read is 2', () => {
  assert.equal(check([ROW], { manifest: null }).status, 2);
  assert.equal(check([ROW], { manifest: { files: [] } }).status, 2);
});

const row = (text) => ({ text, source: { path: 'LICENSE', checkedOn: '2026-12-31' } });
const says = (options, code, words) => {
  const r = check([ROW], options);
  assert.equal(r.status, code, `${JSON.stringify(options)}\n${r.stdout}${r.stderr}`);
  if (words) assert.match(r.stdout, words);
};

test('a number or a quotation in the press texts with no source is 1, and with one it is 0', () => {
  for (const text of ['Used on 120 projects.', 'Usato su 120 progetti.', '“It changed how our whole team works” — Ada Rossi', 'They call it “a tool that changed how we work every day”.']) {
    says({ en: text }, 1, /press\.md:12: /);
    says({ it: text, claims: [row(text)] }, 0);
  }
  says({ en: '## Words of others\n\n> It is good.' }, 1, /quotation/);
});

test('a source has to exist, and to carry the day it was read', () => {
  const en = 'Used on 120 projects.';
  says({ en, claims: [{ text: en, source: { path: 'gone.md', checkedOn: '2026-12-31' } }] }, 1, /gone\.md does not exist/);
  says({ en, claims: [{ text: en, source: { path: 'LICENSE' } }] }, 1, /checkedOn/);
  says({ en, claims: [{ text: en }] }, 1, /no source/);
});

test('a row of a table is sourced by its own source column, when the source exists', () => {
  const table = (link) => `| Fact | Value | Source |\n| --- | --- | --- |\n| Plugins | 35 | ${link} |`;
  says({ en: table('[`LICENSE`](https://github.com/a/b/blob/main/LICENSE)') }, 0);
  says({ en: table('[page](/en/project/press/)') }, 0);
  says({ en: table('[`gone`](https://github.com/a/b/blob/main/gone.md)') }, 1, /gone\.md/);
  says({ en: table('') }, 1, /35/);
  says({ en: '| Colour | RGB |\n| --- | --- |\n| Red | 194, 1, 2 |' }, 1, /194/);
});

test('a comparison with no source is 1', () => {
  for (const en of ['It is safer than the others.', 'Unlike other tools, it stops.', 'An alternative to Acme.', 'It costs less than Acme.']) says({ en }, 1, /comparison/);
  for (const it of ['È più sicuro di altri strumenti.', 'A differenza degli altri, si ferma.', 'Costa meno di Acme.', 'È meglio di Acme.']) says({ it }, 1, /comparison/);
  says({ en: 'Rather read the limits first.', it: 'Più avanti arriva altro. Ci sono più di un modo per usarlo.' }, 0);
});

test('a sentence that calls available what the roadmap still has open is 1', () => {
  says({ en: 'It rolls back by itself.' }, 1, /M156/);
  says({ it: 'Rilascia in produzione.' }, 1, /M156/);
  says({ en: 'It is not a sandbox, and it deploys to production.' }, 1, /M156/);
  says({ en: 'It does not only deploy to production.' }, 1, /M156/);
  says({ en: 'It deploys to production without a click.' }, 1, /M156/);
  for (const en of ['It does not deploy to production.', 'It never rolls back.', 'Deploys to production are planned.']) says({ en }, 0);
  for (const it of ['Non rilascia in produzione.', 'Il rilascio in produzione è previsto più avanti.']) says({ it }, 0);
});

test('once the box is ticked the sentence may be written', () => {
  says({ en: 'It rolls back by itself.', roadmap: ROADMAP.replace('- [ ] *Script.*', '- [x] *Script.*') }, 0);
});

test('what cannot be compared with the roadmap is 2, never clean', () => {
  says({ roadmap: null }, 2, /ROADMAP/);
  says({ pages: false }, 2, /press\.md/);
  says({ open: [] }, 2, /M156/);
  says({ open: [{ ...OPEN[0], box: '*Script.* Another box' }] }, 2, /M156/);
  says({ open: [{ ...OPEN[0], it: [] }] }, 2, /M156/);
  says({ roadmap: ROADMAP.replace('### 5.24', '### 5.99') }, 2, /5\.24/);
});

test('a finding is 1 also when something else could not be measured', () => {
  says({ en: 'Used on 120 projects.', open: [] }, 1, /M156/);
});

test('the press texts of this repository pass', () => {
  const found = pressReport(path.join(path.dirname(SCRIPT), '..'));
  assert.deepEqual(found.findings, []);
  assert.deepEqual(found.unmeasured, []);
});

// One sentence or more for each milestone of the two sections, in the words of a post and not of the lists.
const CLAIMED = { en: [
  'It stops at a spending limit.',
  'It keeps one record of every release.',
  'It refuses to promote what was not tested.',
  'It deploys your pull request to development.',
  'It releases to production after your yes.',
  'If it fails, it rolls back.',
  'It turns requirements into Jira items.',
  'Approvals arrive in Slack.',
  'Notices appear in Teams.',
  'Each task has its own data.',
  'It sets up a new project for you.',
  'It releases .NET services.',
  'It works on GitLab.',
  'The app shows every approval of a release.',
  'It covers the whole delivery cycle.',
  'From the request to production, in one tool.',
  'Download the app today.',
  'The app is available for Linux.',
  'The app fits any screen.',
  'The app runs your agents.',
  'Chat with your agents.',
  'Get it from the Microsoft Store.',
  'Emberdoor Desktop starts agents and shows them.',
  'The preview is out for Linux.',
  'You can install Emberdoor Desktop now.',
], it: [
  'Si ferma al limite di spesa.',
  'Tiene un registro di ogni rilascio: registra ogni rilascio.',
  'Rifiuta di promuovere ciò che non è stato provato.',
  'Pubblica ogni pull request in sviluppo.',
  'Rilascia in produzione dopo il tuo sì.',
  'Se fallisce torna indietro da solo.',
  'Trasforma i requisiti in attività su Jira.',
  'Le approvazioni arrivano su Slack.',
  'Gli avvisi arrivano su Teams.',
  'Ogni attività ha i suoi dati.',
  'Prepara il tuo progetto.',
  'Rilascia servizi .NET.',
  'Funziona su GitLab.',
  'L’app mostra le approvazioni di un rilascio.',
  'Copre l’intero ciclo di consegna.',
  'Dalla richiesta alla produzione.',
  'Scarica l’app oggi.',
  'L’app è disponibile per Linux.',
  'L’app si adatta a ogni schermo.',
  'L’app avvia i tuoi agenti.',
  'Parla con i tuoi agenti.',
  'È sul Microsoft Store.',
  'Emberdoor Desktop avvia agenti e li mostra.',
  'L’anteprima è uscita per Linux.',
  'Ora puoi installare Emberdoor Desktop.',
] };

test('the words listed for this repository find each open capability, in both languages', () => {
  const real = path.join(path.dirname(SCRIPT), '..');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-'));
  after(() => fs.rmSync(root, { recursive: true, force: true }));
  // Every box is open here, so that the test holds as the boxes are ticked.
  fs.writeFileSync(path.join(root, 'ROADMAP.md'), fs.readFileSync(path.join(real, 'ROADMAP.md'), 'utf8').replaceAll('- [x]', '- [ ]'));
  fs.mkdirSync(path.join(root, 'brand'));
  fs.copyFileSync(path.join(real, 'brand', 'press-open.json'), path.join(root, 'brand', 'press-open.json'));
  fs.writeFileSync(path.join(root, 'brand', 'press-claims.json'), '{"claims":[]}');
  for (const lang of ['en', 'it']) {
    const file = path.join(root, 'site/src/content/docs', lang, 'project/press.md');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${CLAIMED[lang].join('\n')}\n`);
  }
  const report = pressReport(root);
  assert.deepEqual(report.unmeasured, []);
  const found = new Set(report.findings.filter((f) => /calls available/.test(f.message)).map((f) => f.where));
  for (const lang of ['en', 'it']) assert.deepEqual(CLAIMED[lang].filter((_, i) => !found.has(`site/src/content/docs/${lang}/project/press.md:${i + 1}`)), []);
});
