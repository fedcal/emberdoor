#!/usr/bin/env node
// Five checks on the content calendar. It publishes nothing.
//
//   node check-calendar.mjs [--calendar content-calendar.csv] [--on YYYY-MM-DD] [--root <project>]
//
// Columns: date, slot, channel, owner, status, asset, text, sponsored, disclosure.
// Character limits: marketing.channelLimits { "<channel>": <number> } in config.json.
import { check, isDay, isNumber } from '../lib/inputs.mjs';

const COLUMNS = ['date', 'slot', 'channel', 'owner', 'status', 'asset', 'text', 'sponsored', 'disclosure'];

check(import.meta.url, {
  title: 'content calendar',
  values: ['calendar'],
  notCovered: 'whether a text is true, whether the disclosure is worded and placed as a platform or a law asks, and what was really published.',
}, ({ args, on, config, csv, found, missing }) => {
  const rows = csv(args.calendar ?? 'content-calendar.csv', COLUMNS);
  const limits = config.channelLimits ?? {};
  const slots = new Map();
  for (const [i, r] of (rows ?? []).entries()) {
    const at = `row ${i + 2}`;
    for (const k of ['date', 'channel', 'owner', 'status', 'asset']) if (!r[k]) found(at, `[complete] no ${k}`);
    if (r.date && !isDay(r.date)) found(at, `[complete] "${r.date}" is not a day written YYYY-MM-DD`);
    if (r.status === 'scheduled' && isDay(r.date) && r.date < on) found(at, `[past-scheduled] ${r.date} is past and the row is still "scheduled"`);
    const key = JSON.stringify([r.channel.toLowerCase(), r.date, r.slot]);
    if (slots.has(key) && r.channel && r.date) found(at, `[collision] ${r.channel} ${r.date} ${r.slot} is already taken by row ${slots.get(key)}`);
    else slots.set(key, i + 2);
    const sponsored = r.sponsored.toLowerCase();
    if (!['yes', 'no'].includes(sponsored)) found(at, '[disclosure] "sponsored" must be yes or no');
    else if (sponsored === 'yes' && r.disclosure.toLowerCase() !== 'yes') found(at, '[disclosure] a sponsored row carries no disclosure flag');
    const limit = limits[r.channel];
    const length = [...r.text].length;
    if (!isNumber(limit)) missing(at, `[length] no limit for "${r.channel}": set marketing.channelLimits in config.json`);
    else if (length > limit) found(at, `[length] ${length} characters, the limit of ${r.channel} is ${limit}`);
  }
});
