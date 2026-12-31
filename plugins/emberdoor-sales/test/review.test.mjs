// Review of 2026-12-24, M6 and L3.
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

function project({ prices, offers = [], sales, files = {} }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sales-'));
  fs.mkdirSync(path.join(dir, '.emberdoor', 'registers'), { recursive: true });
  const put = (rel, body) => fs.writeFileSync(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body));
  put('.emberdoor/registers/price-book.json', { register: 'price-book', rows: prices });
  put('.emberdoor/registers/promotions.json', { register: 'promotions', rows: offers });
  put('.emberdoor/config.json', { sales });
  for (const [rel, body] of Object.entries(files)) put(rel, body);
  return dir;
}
const run = (name, ...args) => spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${name}`, import.meta.url)), ...args], { encoding: 'utf8', timeout: 20000 });
const floor = (dir) => run('check-price-floor.mjs', '--root', dir, '--on', '2026-12-24');
const mug = { id: 'mug', product: 'MUG-1', price: 100, currency: 'EUR', setBy: 'Ada Example', floor: 45 };
const offer = (id, extra) => ({ id, offer: id, products: ['MUG-1'], kind: 'percent', value: 30, starts: '2027-01-01', ends: '2027-01-31', terms: 'https://example.com/t', state: 'draft', ...extra });
const two = [offer('a'), offer('b', { stacksWith: ['a'] })];

test('two percentages that stack need to be told how the shop combines them', () => {
  const unsaid = floor(project({ prices: [mug], offers: two, sales: {} }));
  assert.equal(unsaid.status, 2, unsaid.stdout);
  assert.match(unsaid.stdout, /percentCombination/);
  const added = floor(project({ prices: [mug], offers: two, sales: { promotions: { percentCombination: 'added' } } }));
  assert.equal(added.status, 1, added.stdout);
  assert.match(added.stdout, /reaches 40 EUR/);
  const inTurn = floor(project({ prices: [mug], offers: two, sales: { promotions: { percentCombination: 'one-after-another' } } }));
  assert.equal(inTurn.status, 0, inTurn.stdout);
});

test('a product of the price book that the export does not have is named', () => {
  const dir = project({
    prices: [mug, { ...mug, id: 'pen', product: 'PEN-1' }],
    sales: { catalogue: { requiredAttributes: ['product'], availability: ['in-stock'] } },
    files: { 'p.csv': 'product,price,currency,availability\nMUG-1,100,EUR,in-stock\n' },
  });
  const r = run('check-catalogue.mjs', '--root', dir, '--export', 'p.csv');
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /PEN-1.*not in the export/);
});

test('too many offers that stack answer 2 instead of running for a long time', () => {
  const many = Array.from({ length: 30 }, (_, i) => offer(`o${i}`, { value: 1, stacksWith: Array.from({ length: i }, (__, j) => `o${j}`) }));
  const r = floor(project({ prices: [mug], offers: many, sales: { promotions: { percentCombination: 'added' } } }));
  assert.equal(r.status, 2, `${r.status} ${r.signal}`);
});

test('M12: an offer that is already over is left out', () => {
  const offers = [offer('a', { value: 60, starts: '2026-01-01', ends: '2026-01-31' })];
  const r = floor(project({ prices: [mug], offers, sales: {} }));
  assert.equal(r.status, 0, r.stdout);
});

test('M12: a register kept as .csv cannot be read here: 2', () => {
  const dir = project({ prices: [mug], offers: [], sales: {}, files: { '.emberdoor/registers/promotions.csv': 'id\n' } });
  const r = floor(dir);
  assert.equal(r.status, 2, r.stdout);
  assert.match(r.stdout, /promotions\.csv/);
});
