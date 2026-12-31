#!/usr/bin/env node
// Does every asset the calendar (or the brand kit) uses have a right to be used there, today?
//
//   node check-assets.mjs [--calendar content-calendar.csv] [--kit marketing/brand-kit.json] [--root <project>]
//
// Reads the asset rights register. A social channel needs "social" (or its own name) among the permitted
// channels of the row. It interprets no licence.
import fs from 'node:fs';
import path from 'node:path';
import { check, isText } from '../lib/inputs.mjs';
import { stateBase } from '../lib/state-folders.mjs';

check(import.meta.url, {
  title: 'asset use',
  values: ['calendar', 'kit'],
  notCovered: 'what a licence means (emberdoor-legal:licence-analyst), and assets used outside the calendar and the kit.',
}, ({ args, root, on, json, csv, found }) => {
  const calendar = args.calendar ?? 'content-calendar.csv';
  const rows = csv(calendar, ['channel', 'asset']);
  const register = json(path.relative(root, path.join(stateBase(root), 'registers', 'asset-rights.json')));
  if (!rows || !register) return;
  const rights = new Map((register.rows ?? []).map((r) => [r?.file, r]));
  const uses = rows.map((r, i) => ({ file: r.asset, channel: r.channel, at: `${calendar} row ${i + 2}` }));
  const kit = args.kit ?? (fs.existsSync(path.join(root, 'marketing/brand-kit.json')) ? 'marketing/brand-kit.json' : null);
  if (kit) for (const file of json(kit)?.identity ?? []) uses.push({ file, channel: null, at: kit });
  for (const { file, channel, at } of uses) {
    if (!isText(file)) continue;
    const row = rights.get(file);
    if (!row) { found(at, `${file} has no row in the asset rights register`); continue; }
    if (row.expires && row.expires < on) found(at, `the right to ${file} ended on ${row.expires}`);
    if (channel && !row.channels?.includes(channel) && !row.channels?.includes('social')) found(at, `${file} is not permitted on ${channel}`);
  }
});
