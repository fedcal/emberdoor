#!/usr/bin/env node
// Five checks on the content calendar. It publishes nothing.
//
//   node check-calendar.mjs [--calendar content-calendar.csv] [--on YYYY-MM-DD] [--root <project>]
//
// Columns: date, slot, channel, owner, status, asset, text, sponsored, disclosure.
// status: draft, ready, approved, scheduled, published or cancelled.
// Character limits: the dated rows of data/channels.json. marketing.channelLimits { "<channel>": <number> }
// in config.json adds a channel that has no row, or sets a lower limit; it never raises a dated one.
import { check, isDay, isNumber } from '../lib/inputs.mjs';
import { DEFAULT_MAX_AGE_DAYS, exceeds, limit, loadChannels } from '../lib/channels.mjs';
import { COUNTERS } from '../lib/text.mjs';

const STATUSES = ['draft', 'ready', 'approved', 'scheduled', 'published', 'cancelled'];
const COLUMNS = ['date', 'slot', 'channel', 'owner', 'status', 'asset', 'text', 'sponsored', 'disclosure'];

check(import.meta.url, {
  title: 'content calendar',
  values: ['calendar'],
  notCovered: 'whether a text is true, whether the disclosure is worded and placed as a platform or a law asks, and what was really published.',
}, ({ args, on, config, report, csv, found, missing }) => {
  const rows = csv(args.calendar ?? 'content-calendar.csv', COLUMNS);
  const limits = config.channelLimits ?? {};
  const slots = new Map();
  const dated = { report, rows: loadChannels(report), on, maxAgeDays: config.limitMaxAgeDays ?? DEFAULT_MAX_AGE_DAYS };
  for (const [i, r] of (rows ?? []).entries()) {
    const at = `row ${i + 2}`;
    for (const k of ['date', 'channel', 'owner', 'status', 'asset']) if (!r[k]) found(at, `[complete] no ${k}`);
    if (r.date && !isDay(r.date)) found(at, `[complete] "${r.date}" is not a day written YYYY-MM-DD`);
    const status = r.status.toLowerCase();
    if (status && !STATUSES.includes(status)) missing(at, `[status] "${r.status}" is not one of ${STATUSES.join(', ')}`);
    if (status === 'scheduled' && isDay(r.date) && r.date < on) found(at, `[past-scheduled] ${r.date} is past and the row is still "scheduled"`);
    const key = JSON.stringify([r.channel.toLowerCase(), r.date, r.slot.replace(/^(\d):/, '0$1:')]);
    if (slots.has(key) && r.channel && r.date) found(at, `[collision] ${r.channel} ${r.date} ${r.slot} is already taken by row ${slots.get(key)}`);
    else slots.set(key, i + 2);
    const sponsored = r.sponsored.toLowerCase();
    if (!['yes', 'no'].includes(sponsored)) found(at, '[disclosure] "sponsored" must be yes or no');
    else if (sponsored === 'yes' && r.disclosure.toLowerCase() !== 'yes') found(at, '[disclosure] a sponsored row carries no disclosure flag');
    const channel = r.channel.toLowerCase();
    const set = limits[r.channel];
    const row = limit(dated, channel, 'text.max', { required: false });
    const weighed = row ? COUNTERS[row.unit](r.text) : 0;
    const over = row !== null && weighed > row.value;
    if (over) exceeds(dated, row, at, `[length] ${weighed} characters, the limit of ${channel} is ${row.value}`);
    const length = [...r.text].length;
    if (!row && !isNumber(set)) missing(at, `[length] no limit for "${r.channel}": set marketing.channelLimits in config.json`);
    else if (isNumber(set) && !over && (!row || set < row.value) && length > set) found(at, `[length] ${length} characters, the limit of ${channel} is ${set}`);
  }
});
