/** ROADMAP M136: the sheet printed in the guide can be used, and the limits page says what such a run does and does not do. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';
import { sheetProblems } from '../lib/unattended/sheet.mjs';

const DOCS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'site', 'src', 'content', 'docs');
const read = (loc, ...p) => fs.readFileSync(path.join(DOCS, loc, ...p), 'utf8').replace(/\r\n/g, '\n');
const SAYS = { en: ['What a run with nobody present does and does not do', '**A run with a sheet does this:**', '**It does not:**', 'Not measured', 'a restored backup', '`WebFetch`', 'askWhenNobodyPresent', 'Agent SDK', 'a key kept on another computer', 'only after the hooks of `emberdoor-core` have answered', 'allowManagedHooksOnly', 'hooks of the project', 'onFailure: "block"', '2.1.295', 'kill -9'], it: ["Che cosa fa e non fa un'esecuzione senza nessuno presente", "**Che cosa fa un'esecuzione con foglio:**", '**Che cosa non fa:**', 'Non misurato', 'ripristino di un backup', '`WebFetch`', 'askWhenNobodyPresent', 'Agent SDK', 'una chiave tenuta su un altro computer', 'solo dopo che gli hook di `emberdoor-core` hanno risposto', 'allowManagedHooksOnly', 'hook del progetto', 'onFailure: "block"', '2.1.295', 'kill -9'] };
for (const loc of ['en', 'it']) {
  test(`${loc}: the sheet of the guide passes the check`, () => {
    const sheet = JSON.parse(/```json\n([\s\S]+?)```/.exec(read(loc, 'how-to', 'leave-a-run-unattended.md'))[1]);
    assert.deepEqual(sheetProblems(sheet, 'weekly-review'), []);
  });
  test(`${loc}: the limits page`, () => { const page = read(loc, 'start', 'limits.md'); for (const s of SAYS[loc]) assert.ok(page.includes(s), s); });
}

const EXPERIMENTAL = {
  en: 'experimental: not yet tried with a real unattended run; if one of two assumptions about Claude Code is wrong, a run refuses to start or stops, it does not go on without its checks',
  it: "sperimentale: non è ancora stato provato con una vera esecuzione senza nessuno presente; se una di due ipotesi su Claude Code è sbagliata, un'esecuzione rifiuta di partire o si ferma, non prosegue senza i suoi controlli",
};
test('experimental, in the guide, the limits page and the help', () => {
  for (const loc of ['en', 'it']) for (const p of [['how-to', 'leave-a-run-unattended.md'], ['start', 'limits.md']]) assert.ok(read(loc, ...p).toLowerCase().includes(EXPERIMENTAL[loc].toLowerCase()), `${loc} ${p.join('/')}`);
  const help = spawnSync(process.execPath, [path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'unattended-run.mjs')], { encoding: 'utf8' });
  assert.equal(help.status, 2);
  assert.ok(help.stderr.includes(EXPERIMENTAL.en), help.stderr);
});
