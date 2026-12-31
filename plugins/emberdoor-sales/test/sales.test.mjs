import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkRows } from '../../emberdoor-core/lib/registers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const description = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'registers', `${id}.json`), 'utf8'));

function project({ prices, offers, sales, files = {} }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sales-'));
  fs.mkdirSync(path.join(dir, '.emberdoor', 'registers'), { recursive: true });
  const put = (rel, body) => fs.writeFileSync(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body));
  if (prices) put('.emberdoor/registers/price-book.json', { register: 'price-book', rows: prices });
  if (offers) put('.emberdoor/registers/promotions.json', { register: 'promotions', rows: offers });
  if (sales) put('.emberdoor/config.json', { sales });
  for (const [rel, body] of Object.entries(files)) put(rel, body);
  return dir;
}
const run = (script, ...args) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', script), ...args], { encoding: 'utf8' });
const floor = (dir) => run('check-price-floor.mjs', '--root', dir, '--on', '2026-12-24');

const mug = { id: 'mug', product: 'MUG-1', price: 20, currency: 'EUR', setBy: 'Ada Example' };
const offer = (id, extra) => ({ id, offer: id, products: ['MUG-1'], kind: 'percent', value: 20, starts: '2027-01-01', ends: '2027-01-31', terms: 'https://example.com/t', state: 'draft', ...extra });
const rule = { promotions: { priceFloor: { percentOfPrice: 60 } } };

test('offers on different products stay above the floor: 0', () => {
  const r = floor(project({ prices: [mug, { ...mug, id: 'pen', product: 'PEN-1' }], offers: [offer('a'), offer('b', { products: ['PEN-1'] })], sales: rule }));
  assert.equal(r.status, 0, r.stdout);
});

test('two stacked offers under the floor are reported while still drafts: 1', () => {
  const r = floor(project({ prices: [mug], offers: [offer('a'), offer('b', { kind: 'amount', value: 5, currency: 'EUR', stacksWith: ['a'] })], sales: rule }));
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /reaches 11 EUR, under the floor of 12/);
});

test('exactly at the floor is not under it: 0', () => {
  const r = floor(project({ prices: [mug], offers: [offer('a'), offer('b', { value: 25, stacksWith: ['a'] })], sales: { promotions: { ...rule.promotions, percentCombination: 'one-after-another' } } }));
  assert.equal(r.status, 0, r.stdout);
});

test('offers that do not stack, or never share a day, are not added up', () => {
  const big = { value: 35 };
  assert.equal(floor(project({ prices: [mug], offers: [offer('a', big), offer('b', big)], sales: rule })).status, 0);
  const apart = offer('b', { ...big, stacksWith: ['a'], starts: '2027-02-01', ends: '2027-02-28' });
  assert.equal(floor(project({ prices: [mug], offers: [offer('a', big), apart], sales: rule })).status, 0);
});

test('the worst set of three is found, and a floor on the row wins over the rule', () => {
  const offers = [offer('a', { value: 10 }), offer('b', { value: 10, stacksWith: ['a'] }), offer('c', { value: 10, stacksWith: ['a', 'b'] })];
  const r = floor(project({ prices: [{ ...mug, floor: 15 }], offers, sales: { promotions: { ...rule.promotions, percentCombination: 'one-after-another' } } }));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /a \+ b \+ c reaches 14\.58 EUR, under the floor of 15/);
});

test('an ended offer no longer counts', () => {
  const r = floor(project({ prices: [mug], offers: [offer('a', { value: 90, starts: '2026-01-01', ends: '2026-01-31', state: 'ended' })], sales: rule }));
  assert.equal(r.status, 0, r.stdout);
});

test('no floor, no price book, an unpriced product or a broken row: 2, never a pass', () => {
  assert.equal(floor(project({ prices: [mug], offers: [offer('a')] })).status, 2);
  assert.equal(floor(project({ offers: [offer('a')], sales: rule })).status, 2);
  assert.equal(floor(project({ prices: [mug], offers: [offer('a', { products: ['CUP-9'] })], sales: rule })).status, 2);
  assert.equal(floor(project({ prices: [mug], offers: [offer('a', { value: 'half' })], sales: rule })).status, 2);
});

test('the promotion register reports an ended offer still live, no terms and no approver', () => {
  const d = description('promotions');
  const bad = offer('a', { starts: '2026-12-01', ends: '2026-12-23', state: 'live', terms: undefined });
  const r = checkRows(d, [bad], { on: '2026-12-24', files: false });
  assert.equal(r.code, 1);
  for (const id of ['ended-still-live', 'live-unapproved', 'missing-field']) assert.ok(r.findings.some((f) => f.rule === id), id);
});

test('the price book reports two prices for one product and a floor above the price', () => {
  const r = checkRows(description('price-book'), [mug, { ...mug, id: 'mug-2', floor: 25 }], { on: '2026-12-24' });
  assert.equal(r.code, 1);
  assert.deepEqual([...new Set(r.findings.map((f) => f.rule))].sort(), ['floor-above-price', 'two-prices']);
});

const catalogue = { catalogue: { requiredAttributes: ['title'], availability: ['in-stock', 'out-of-stock'] } };
const sheet = (line) => `product;title;price;currency;availability\n${line}\n`;
const listing = (line, extra = {}) => {
  const dir = project({ prices: [mug], sales: catalogue, files: { 'shop.csv': sheet(line) }, ...extra });
  return run('check-catalogue.mjs', '--root', dir, '--export', 'shop.csv');
};

test('catalogue: matching price 0, comma decimals accepted', () => {
  const r = listing('MUG-1;Mug;20,00;EUR;in-stock');
  assert.equal(r.status, 0, r.stdout);
});

test('catalogue: a different price prints both, no currency and unknown availability are findings: 1', () => {
  const r = listing('MUG-1;Mug;18;EUR;in-stock');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /shows 18 EUR, the price book says 20/);
  assert.equal(listing('MUG-1;Mug;20;;in-stock').status, 1);
  assert.equal(listing('MUG-1;Mug;20;EUR;maybe').status, 1);
  assert.equal(listing('MUG-1;Mug;1.299,00;EUR;in-stock').status, 1);
});

test('catalogue: no price book, no settings or no export: 2', () => {
  assert.equal(listing('MUG-1;Mug;20;EUR;in-stock', { prices: undefined }).status, 2);
  assert.equal(listing('MUG-1;Mug;20;EUR;in-stock', { sales: undefined }).status, 2);
  assert.equal(run('check-catalogue.mjs', '--root', project({ prices: [mug], sales: catalogue })).status, 2);
});

test('the promotion register check exits 0, 1 and 2 through the kernel command', () => {
  const cli = path.join(ROOT, '..', 'emberdoor-core', 'bin', 'emberdoor.mjs');
  const check = (dir) => spawnSync(process.execPath, [cli, 'register', 'check', 'promotions', '--plugins-dir', path.join(ROOT, '..'), '--on', '2026-12-24'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } });
  assert.equal(check(project({ offers: [offer('a')] })).status, 0);
  assert.equal(check(project({ offers: [offer('a', { starts: '2026-12-01', ends: '2026-12-23', state: 'live', approvedBy: 'Ada Example' })] })).status, 1);
  assert.equal(check(project({})).status, 2);
});
