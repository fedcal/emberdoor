/** How often a line of the cash plan comes back, and in which week of the forecast it lands. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildForecast } from '../lib/cash-forecast.mjs';

const line = (id, every, first, more = {}) => ({ id, name: id, direction: 'out', amount: '1.00', every, first, driver: 'contract', ...more });
const dates = (l, weeks) => buildForecast({ currency: 'EUR', start: '2026-01-05', bank: {}, lines: [l] }, { minor: 100000, date: '2026-01-04' }, weeks)
  .forecast.weeks.flatMap((w) => w.items.map((i) => i.date));

test('once, every week and every two weeks', () => {
  assert.deepEqual(dates(line('o', 'once', '2026-01-07'), 8), ['2026-01-07']);
  assert.deepEqual(dates(line('w', 'week', '2026-01-07', { until: '2026-01-21' }), 8), ['2026-01-07', '2026-01-14', '2026-01-21']);
  assert.deepEqual(dates(line('f', 'two-weeks', '2026-01-07'), 6), ['2026-01-07', '2026-01-21', '2026-02-04']);
});

test('every month, quarter and year, also when the first day is before the forecast', () => {
  assert.deepEqual(dates(line('m', 'month', '2025-12-15'), 10), ['2026-01-15', '2026-02-15', '2026-03-15']);
  assert.deepEqual(dates(line('q', 'quarter', '2026-01-10'), 30), ['2026-01-10', '2026-04-10', '2026-07-10']);
  assert.deepEqual(dates(line('y', 'year', '2025-02-01'), 60), ['2026-02-01', '2027-02-01']);
});

test('a payment lowers the closing balance of its week', () => {
  const { forecast } = buildForecast({ currency: 'EUR', start: '2026-01-05', bank: {}, lines: [line('w', 'week', '2026-01-06')] }, { minor: 1000, date: '2026-01-04' }, 2);
  assert.deepEqual(forecast.weeks.map((w) => [w.payments, w.closing]), [['1.00', '9.00'], ['1.00', '8.00']]);
});
