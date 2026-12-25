import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseHolidays, createCalendar, toDay, fromDay } from '../lib/parse/index.mjs';
import { fixture, assertCnm } from './parse-helpers.mjs';

const cal = (name = 'holidays.txt', opts) => createCalendar(parseHolidays(fixture('calendar', name)).value, opts);

describe('holiday file', () => {
  test('basic, CRLF, BOM fixtures', () => {
    const basic = parseHolidays(fixture('calendar', 'holidays.txt'));
    assert.deepEqual([...basic.value.holidays.keys()], ['2026-01-01', '2026-12-25', '2026-12-28']);
    assert.equal(basic.value.holidays.get('2026-12-25'), 'Christmas');
    assert.deepEqual(basic.value.covers, { from: 2026, to: 2026 });
    assert.equal(parseHolidays(fixture('calendar', 'crlf.txt')).value.holidays.size, 2);
    assert.equal(parseHolidays(fixture('calendar', 'bom.txt')).value.holidays.size, 1);
  });
  test('empty file has no holidays and no declared coverage', () => {
    const r = parseHolidays(fixture('calendar', 'empty.txt'));
    assert.equal(r.value.holidays.size, 0);
    assert.equal(r.value.covers, null);
  });
  test('malformed', () => {
    assertCnm(parseHolidays(fixture('calendar', 'malformed.txt')), 'bad-date');
    assertCnm(parseHolidays('# covers: 2027-2026\n'), 'bad-covers');
    assertCnm(parseHolidays('tomorrow\n'), 'bad-date');
    assertCnm(parseHolidays(null), 'invalid-input');
  });
  test('date helpers', () => {
    assert.equal(fromDay(toDay('2026-02-28')), '2026-02-28');
    assert.equal(toDay('2026-02-29'), null);
    assert.equal(toDay('2028-02-29') !== null, true);
    assert.equal(toDay('2026-13-01'), null);
    assert.equal(toDay('26-1-1'), null);
    assert.equal(toDay(20260101), null);
  });
});

describe('business calendar', () => {
  test('isBusinessDay: weekends and holidays', () => {
    const c = cal();
    assert.equal(c.isBusinessDay('2026-11-30').value, true); // Monday
    assert.equal(c.isBusinessDay('2026-11-29').value, false); // Sunday
    assert.equal(c.isBusinessDay('2026-12-25').value, false); // Friday, holiday
    assert.equal(c.isBusinessDay('2026-12-28').value, false); // Monday, observed
    assertCnm(c.isBusinessDay('2026-02-30'), 'bad-date');
  });
  test('configurable weekend', () => {
    const c = cal('holidays.txt', { weekend: [5, 6] });
    assert.equal(c.isBusinessDay('2026-11-29').value, true); // Sunday works
    assert.equal(c.isBusinessDay('2026-11-27').value, false); // Friday does not
  });
  test('addBusinessDays skips weekends and holidays, both directions', () => {
    const c = cal();
    assert.equal(c.addBusinessDays('2026-12-24', 1).value, '2026-12-29');
    assert.equal(c.addBusinessDays('2026-12-29', -1).value, '2026-12-24');
    assert.equal(c.addBusinessDays('2026-11-27', 1).value, '2026-11-30');
    assert.equal(c.addBusinessDays('2026-11-28', 0).value, '2026-11-28');
    assert.equal(c.addBusinessDays('2026-11-30', 5).value, '2026-12-07');
  });
  test('businessDaysBetween counts (from, to]', () => {
    const c = cal();
    assert.equal(c.businessDaysBetween('2026-12-21', '2026-12-29').value, 4); // 22,23,24,29
    assert.equal(c.businessDaysBetween('2026-11-30', '2026-11-30').value, 0);
    assertCnm(c.businessDaysBetween('2026-12-02', '2026-12-01'), 'bad-range');
    assertCnm(c.businessDaysBetween('x', '2026-12-01'), 'bad-date');
  });
  test('years outside the declared coverage are could-not-measure, not "all business days"', () => {
    const c = cal();
    assertCnm(c.isBusinessDay('2027-01-01'), 'uncovered-year');
    assertCnm(c.addBusinessDays('2026-12-30', 3), 'uncovered-year');
    assertCnm(c.addBusinessDays('2027-01-04', 1), 'uncovered-year');
    assertCnm(c.addBusinessDays('2026-01-02', -2), 'uncovered-year');
    assertCnm(c.businessDaysBetween('2026-12-30', '2027-01-05'), 'uncovered-year');
    assertCnm(c.businessDaysBetween('2025-12-30', '2026-01-05'), 'uncovered-year');
  });
  test('without a covers directive every year is accepted', () => {
    const c = createCalendar(parseHolidays('2027-01-01\n').value);
    assert.equal(c.isBusinessDay('2027-01-01').value, false);
  });
  test('bad counts and dates', () => {
    const c = cal();
    assertCnm(c.addBusinessDays('2026-11-30', 1.5), 'bad-count');
    assertCnm(c.addBusinessDays('2026-11-30', 1e9), 'bad-count');
    assertCnm(c.addBusinessDays('nope', 1), 'bad-date');
  });
});
