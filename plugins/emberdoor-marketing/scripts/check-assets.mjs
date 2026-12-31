#!/usr/bin/env node
// Does every asset the calendar (or the brand kit) uses have a right to be used there, today?
//
//   node check-assets.mjs [--calendar content-calendar.csv] [--kit marketing/brand-kit.json] [--root <project>]
//
// Reads the asset rights register. A channel must be among the permitted channels of the row; "social"
// there covers the social channels below (marketing.socialChannels replaces the list) and nothing else.
// Copy files (--copy <folder>, or marketing.paths.copy) are read for the media files they reference;
// a `channel:` line in their front matter is the channel of use. It interprets no licence.
import fs from 'node:fs';
import path from 'node:path';
import { check, isDay, isText } from '../lib/inputs.mjs';
import { stateBase } from '../lib/state-folders.mjs';

const SOCIAL = ['linkedin', 'x', 'twitter', 'instagram', 'facebook', 'threads', 'tiktok', 'youtube', 'mastodon', 'bluesky', 'reddit', 'pinterest'];
const MEDIA = /[^\s()<>\[\]"'`]+\.(?:png|jpe?g|gif|svg|webp|avif|mp4|mov|webm|mp3|wav|woff2?|ttf|otf)(?![\w.])/giu;

const copies = (target) => (fs.statSync(target).isFile() ? [target] : fs.readdirSync(target, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() || /\.(md|mdx|txt|html?)$/i.test(e.name) ? copies(path.join(target, e.name)) : [])));

/** The media files of the project a copy file names: a link to another site is not one of them. */
function referenced(root, file) {
  const text = fs.readFileSync(file, 'utf8');
  const channel = /^---\n[\s\S]*?^channel:\s*["']?([\w-]+)[\s\S]*?^---$/mu.exec(text)?.[1] ?? null;
  const names = (text.replace(/\bhttps?:\/\/\S+/gi, ' ').match(MEDIA) ?? []).map((name) => {
    const beside = path.resolve(path.dirname(file), name);
    return path.relative(root, fs.existsSync(beside) ? beside : path.resolve(root, name.replace(/^\//, ''))).split(path.sep).join('/');
  });
  return [...new Set(names)].map((name) => ({ file: name, channel, at: path.relative(root, file).split(path.sep).join('/') }));
}

check(import.meta.url, {
  title: 'asset use',
  values: ['calendar', 'kit', 'copy'],
  notCovered: 'what a licence means (emberdoor-legal:licence-analyst), and assets used outside the calendar and the kit.',
}, ({ args, root, config, on, json, csv, found, missing }) => {
  const calendar = args.calendar ?? 'content-calendar.csv';
  const folders = args.copy ? [args.copy] : config.paths?.copy ?? [];
  // A project that has copy files and no calendar yet has its copy checked.
  const rows = !args.calendar && folders.length && !fs.existsSync(path.join(root, calendar)) ? [] : csv(calendar, ['channel', 'asset']);
  const register = json(path.relative(root, path.join(stateBase(root), 'registers', 'asset-rights.json')));
  if (!rows || !register) return;
  const rights = new Map((register.rows ?? []).map((r) => [r?.file, r]));
  const uses = rows.map((r, i) => ({ file: r.asset, channel: r.channel, at: `${calendar} row ${i + 2}` }));
  const kit = args.kit ?? (fs.existsSync(path.join(root, 'marketing/brand-kit.json')) ? 'marketing/brand-kit.json' : null);
  if (kit) for (const file of json(kit)?.identity ?? []) uses.push({ file, channel: null, at: kit });
  for (const folder of folders) {
    try { for (const file of copies(path.resolve(root, folder))) uses.push(...referenced(root, file)); } catch (e) { missing(folder, `cannot be read (${e.code})`); }
  }
  const social = new Set((config.socialChannels ?? SOCIAL).map((c) => c.toLowerCase()));
  const permits = (row, channel) => {
    const listed = new Set((row.channels ?? []).map((c) => String(c).toLowerCase()));
    return listed.has(channel) || (listed.has('social') && social.has(channel));
  };
  for (const { file, channel, at } of uses) {
    if (!isText(file)) continue;
    const row = rights.get(file);
    if (!row) { found(at, `${file} has no row in the asset rights register`); continue; }
    if (row.expires && !isDay(row.expires)) missing(at, `${file}: the expiry "${row.expires}" is not a day written YYYY-MM-DD`);
    else if (row.expires && row.expires < on) found(at, `the right to ${file} ended on ${row.expires}`);
    if (channel && !permits(row, channel.toLowerCase())) found(at, `${file} is not permitted on ${channel}`);
  }
});
