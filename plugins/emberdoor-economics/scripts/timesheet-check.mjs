#!/usr/bin/env node
/**
 * timesheet-check: do the hours of each person fit in the day, and did somebody else approve them?
 *
 *   node timesheet-check.mjs [--period YYYY-MM] [--root <dir>] [--on YYYY-MM-DD] [--json]
 *
 * Reads the registers grant-timesheets and grant-call-rules. How many hours a day holds comes from the call
 * or the contract: you write it in finance.grants.dailyCapacityHours.
 *
 * EXIT CODES: 0 the hours fit · 1 findings · 2 could not measure (no rules, no timesheet for the period, or
 * no limit chosen). 2 wins over 1. Node >= 22, standard library and the kernel.
 */
import { hoursLimit } from '../lib/grant-paper.mjs';
import { timesheetFindings } from '../lib/grants.mjs';
import { compare, run } from '../lib/ledger-command.mjs';
import { openRegisters } from '../lib/ledger.mjs';

run({
  usage: 'timesheet-check.mjs [--period YYYY-MM] [--root <dir>] [--on YYYY-MM-DD] [--json]',
  names: ['period'],
  boundary: 'This adds up hours. It does not say that the work was done, or that the funder accepts it.',
  work: ({ root, args, on }) => {
    const got = openRegisters(root, ['grant-call-rules', 'grant-timesheets'], on);
    return compare(got, () => {
      const rows = got.rows['grant-timesheets'].filter((r) => !args.period || String(r.day).startsWith(`${args.period}-`));
      const limit = hoursLimit(root);
      if (limit.unmeasured) return limit;
      return rows.length ? { findings: timesheetFindings(rows, limit), notes: [`${rows.length} ${rows.length === 1 ? 'row' : 'rows'} added up.`] } : { unmeasured: [`no timesheet for ${args.period ?? 'any day'}`] };
    });
  },
});
