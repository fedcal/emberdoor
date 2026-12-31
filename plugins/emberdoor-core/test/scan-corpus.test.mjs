// REQ-ECCX-015: per rule, a fixture that must fire and a lookalike that must not. Cases are
// labelled in fixtures/scan-corpus/cases.json and written to a temporary tree at run time.
import './fixtures/own-home.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { scan } from '../lib/scan/engine.mjs';
import { tmpDir, materialise, cleanup, POSIX } from './scan-helpers.mjs';

after(cleanup);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { cases } = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'scan-corpus', 'cases.json'), 'utf8'));
const { rules } = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'data', 'scan-rules.json'), 'utf8'));
const win = process.platform === 'win32';

function fired(c) {
  const dir = materialise(tmpDir(), c.files ?? {});
  for (const [from, to] of c.links ?? []) fs.symlinkSync(to, path.join(dir, from));
  const home = tmpDir();
  const base = { home, root: tmpDir(), ...POSIX, today: '2027-01-10', preset: 'strict' };
  if (c.home) {
    materialise(home, JSON.parse(JSON.stringify(c.home).replaceAll('{{HOME}}', home.replaceAll('\\', '/'))));
    return new Set(scan({ ...base, scope: 'all' }).findings.map((f) => f.ruleId));
  }
  return new Set(scan({ ...base, target: dir }).findings.map((f) => f.ruleId));
}

test('detection corpus: per-rule true and false positives', () => {
  const tally = new Map(rules.map((r) => [r.id, { tp: 0, pos: 0, fp: 0, neg: 0 }]));
  const wrong = [];
  for (const c of cases) {
    if (win && c.posix) continue;
    const got = fired(c);
    for (const [ids, positive] of [[c.fires ?? [], true], [c.silent ?? [], false]]) {
      for (const id of ids) {
        const t = tally.get(id);
        assert.ok(t, `${c.name}: unknown rule ${id}`);
        t[positive ? 'pos' : 'neg'] += 1;
        if (got.has(id)) t[positive ? 'tp' : 'fp'] += 1;
        if (got.has(id) !== positive) wrong.push(`${c.name}: ${id} ${positive ? 'did not fire' : 'fired'}`);
      }
    }
  }
  const sum = [...tally.values()].reduce((a, t) => ({ tp: a.tp + t.tp, pos: a.pos + t.pos, fp: a.fp + t.fp, neg: a.neg + t.neg }), { tp: 0, pos: 0, fp: 0, neg: 0 });
  for (const [id, t] of tally) console.log(`${id}: true positives ${t.tp}/${t.pos}, false positives ${t.fp}/${t.neg}`);
  console.log(`positives ${sum.tp}/${sum.pos}, negatives ${sum.fp}/${sum.neg}, cases ${cases.length}`);
  assert.deepEqual(wrong, []);
  if (!win) for (const [id, t] of tally) assert.ok(t.pos > 0 && t.neg > 0, `${id} needs a positive and a negative case`);
});
