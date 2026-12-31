/** REQ-CONS-FIN-032 (criteria 1, 2, 3 and 5): the data room index and the fingerprints of its documents. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkRows } from '../../emberdoor-core/lib/registers.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const description = json(path.join(PLUGIN, 'registers', 'data-room.json'));
const template = json(path.join(PLUGIN, 'skills', 'build-data-room', 'templates', 'data-room.json'));
const ON = '2026-12-24';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'room-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

let n = 0;
/** A project whose room holds one document per given row number; the other rows do not exist. */
function room(rows, inRoom = []) {
  const root = path.join(tmp, `p${n += 1}`);
  fs.mkdirSync(path.join(root, 'data-room'), { recursive: true });
  fs.mkdirSync(path.join(root, '.emberdoor', 'registers'), { recursive: true });
  const answered = rows.map((r, i) => {
    if (!inRoom.includes(i)) return { ...r, state: 'none-exists', confirmedBy: 'Ada Example' };
    fs.writeFileSync(path.join(root, 'data-room', `${r.id}.txt`), `document ${r.id}\n`);
    return { ...r, state: 'in-room', document: `data-room/${r.id}.txt`, mayOpen: ['buyer, finance'], personalData: 'none' };
  });
  save(root, answered);
  return root;
}
const file = (root) => path.join(root, '.emberdoor', 'registers', 'data-room.json');
const save = (root, rows) => fs.writeFileSync(file(root), JSON.stringify({ register: 'data-room', rows }));
const rowsOf = (root) => json(file(root)).rows;
const check = (root, rows = rowsOf(root)) => checkRows(description, rows, { on: ON, root, settings: { roomFiles: ['data-room/**'] } });
const index = (root, ...args) => {
  const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'index-data-room.mjs'), '--root', root, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout + r.stderr };
};
const thirty = template.rows.slice(0, 29).concat(template.rows.at(-1));

test('the request list is a valid register with every section, and all of it still to answer', () => {
  const r = checkRows(description, template.rows, { on: ON, files: false });
  assert.deepEqual([...new Set(r.findings.map((f) => f.rule))], ['item-open']);
  assert.equal(r.findings.length, template.rows.length);
  assert.deepEqual(new Set(template.rows.map((x) => x.section)), new Set(description.fields.section.values));
  const said = fs.readFileSync(path.join(PLUGIN, 'skills', 'build-data-room', 'SKILL.md'), 'utf8').match(/It holds (\d+) items/)[1];
  assert.equal(Number(said), template.rows.length, 'the skill states the number of items');
});

test('AC1: thirty items, twenty-nine answered: exit 1, the open one named', () => {
  assert.equal(thirty.length, 30);
  const root = room(thirty, [0]);
  assert.equal(check(root).code, 0, JSON.stringify(check(root)));
  const rows = rowsOf(root).map((r, i) => (i === 7 ? { id: r.id, item: r.item, section: r.section, state: 'open' } : r));
  const r = check(root, rows);
  assert.equal(r.code, 1);
  assert.deepEqual(r.findings.map((f) => [f.rule, f.id]), [['item-open', thirty[7].id]]);
});

test('AC2: "none exists" with no name, or with the name of an agent: exit 1', () => {
  const root = room(thirty, [0]);
  const bare = rowsOf(root).map((r, i) => { if (i !== 3) return r; const { confirmedBy, ...rest } = r; return rest; });
  assert.deepEqual(check(root, bare).findings.map((f) => [f.rule, f.id]), [['none-exists-unconfirmed', thirty[3].id]]);
  const agent = rowsOf(root).map((r, i) => (i === 3 ? { ...r, confirmedBy: 'Claude' } : r));
  assert.equal(check(root, agent).code, 1);
});

test('AC3: a document changed after indexing is named by both commands, and never re-recorded in silence', () => {
  const root = room(thirty, [0, 1]);
  assert.equal(index(root, '--check').code, 1, 'no fingerprint yet');
  assert.equal(rowsOf(root)[0].document, `data-room/${thirty[0].id}.txt`, '--check wrote nothing');
  assert.equal(index(root).code, 0);
  assert.match(rowsOf(root)[0].document.sha256, /^[0-9a-f]{64}$/);
  assert.equal(index(root, '--check').code, 0);
  assert.equal(check(root).code, 0);

  fs.appendFileSync(path.join(root, 'data-room', `${thirty[1].id}.txt`), 'one more line\n');
  const before = fs.readFileSync(file(root), 'utf8');
  const r = check(root);
  assert.equal(r.code, 1);
  assert.deepEqual(r.findings.map((f) => [f.rule, f.id]), [['evidence-changed', thirty[1].id]]);
  const again = index(root);
  assert.equal(again.code, 1);
  assert.match(again.out, new RegExp(`^${thirty[1].id} {2}.* changed after it was indexed`, 'm'));
  assert.equal(fs.readFileSync(file(root), 'utf8'), before);
  assert.equal(index(root, '--accept', thirty[1].id).code, 0);
  assert.equal(check(root).code, 0);
});

test('AC5: an empty request list, or none: exit 2 from both', () => {
  const root = room(thirty, []);
  save(root, []);
  assert.equal(check(root).code, 2);
  assert.equal(index(root).code, 2);
  fs.rmSync(file(root));
  assert.equal(index(root).code, 2);
  assert.equal(index(root, '--nope').code, 2);
});

test('an extra file in the room, a missing section and undecided personal data are findings', () => {
  const root = room(thirty, [0]);
  fs.writeFileSync(path.join(root, 'data-room', 'salaries.csv'), 'x\n');
  assert.deepEqual(check(root).findings.map((f) => f.rule), ['file-not-indexed']);
  fs.rmSync(path.join(root, 'data-room', 'salaries.csv'));
  assert.deepEqual(check(root, rowsOf(root).filter((r) => r.section !== 'tax')).findings.map((f) => f.rule), ['no-tax-item']);
  const personal = rowsOf(root).map((r, i) => (i === 0 ? { ...r, personalData: 'present' } : r));
  assert.deepEqual(check(root, personal).findings.map((f) => [f.rule, f.field]), [['personal-data-undecided', 'releasedBy'], ['personal-data-undecided', 'notes']]);
  assert.equal(checkRows(description, rowsOf(root), { on: ON, root }).code, 2, 'nobody said which folder is the room');
});

test('a document outside the project is refused, not fingerprinted', () => {
  const root = room(thirty, [0]);
  fs.writeFileSync(path.join(tmp, 'outside.txt'), 'x');
  save(root, rowsOf(root).map((r, i) => (i === 0 ? { ...r, document: '../outside.txt' } : r)));
  const r = index(root);
  assert.equal(r.code, 1);
  assert.match(r.out, /outside the project/);
});

test('a document that cannot be read is not measured: 2, not 1', () => {
  const root = room(thirty, [0]);
  fs.rmSync(path.join(root, 'data-room', `${thirty[0].id}.txt`));
  const r = index(root);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /cannot be read/);
});

test('the row id printed after --accept is one literal word for a shell, or it is not printed', (t) => {
  const shells = [['sh'], ['dash'], ['bash', '--noprofile', '--norc'], ['zsh', '-f']]
    .filter(([name]) => process.platform !== 'win32' && !spawnSync(name, ['-c', ':']).error);
  if (!shells.length) return t.skip('no such shell here');
  const hint = (id) => {
    const root = room([thirty[0]], [0]);
    save(root, [{ ...rowsOf(root)[0], id }]);
    assert.equal(index(root).code, 0);
    fs.appendFileSync(path.join(root, 'data-room', `${thirty[0].id}.txt`), 'more\n');
    const r = index(root);
    assert.equal(r.code, 1, r.out);
    return r.out;
  };
  for (const id of ['tax-01', 'tax 01', "l'atto (2) [b]", '=a']) {
    const words = hint(id).match(/--accept .*$/m)[0];
    for (const [name, ...options] of shells) {
      const r = spawnSync(name, [...options, '-c', `f() { printf '%s\\n' "$@"; }\nf ${words}`], { encoding: 'utf8', timeout: 5000 });
      assert.deepEqual([r.status, r.stdout], [0, `--accept\n${id}\n`], `${name}: ${words} ${r.stderr}`);
    }
  }
  for (const id of ['a;b', 'a$b', 'a`b', 'a"b', 'a\\', 'a|b', 'a&b', 'a!b', '--root', 'a\nb', '']) {
    const out = hint(id);
    assert.doesNotMatch(out, /--accept/, JSON.stringify(id));
    assert.match(out, /give the row a plain id/);
    assert.equal(out.trim().split('\n').length, 2, 'the id adds no line of its own');
  }
  return undefined;
});
