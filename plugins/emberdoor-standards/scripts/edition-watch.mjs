#!/usr/bin/env node
// Is a row of the standards catalogue past its day, and did a publisher bring out a newer edition?
//
//   node edition-watch.mjs                                    only the days: rows and packs that must be read again
//   node edition-watch.mjs --online                           ask ISO Open Data and the public repositories too
//   node edition-watch.mjs --iso <file.jsonl> --tags <dir>    the same from saved files: <dir>/<row id>.txt
//   options: [--catalogue <file>] [--packs <dir>] [--on YYYY-MM-DD] [--propose <new folder>] [--json]
//
// No page of a publisher is opened: the terms of several forbid programs. Those rows are reminders, with a day and an
// address, for a person. It never changes the catalogue. --propose writes, for each new edition whose standard has a pack, a second pack and a
// signal.v1 for its owner. A source that cannot be read is never taken as "still current".
// Exit 0 nothing to do; 1 a row or pack is past its day, or an edition changed; 2 a source could not be read. 2 wins over 1.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { isDay } from '../lib/catalogue.mjs';
import { readArgs, report, runCommand } from '../lib/check-command.mjs';
import { compareIso, compareTags, expired, isIso, openFile, readLater, readOpenData, wantedNumbers } from '../lib/edition-watch.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { textOf } from '../lib/files.mjs';
import { packOfNewEdition, signalOf } from '../lib/new-edition.mjs';
import { siblingPlugin } from '../lib/siblings.mjs';
import { CATALOGUE, PLUGIN_ROOT, readJson } from '../lib/standards-catalogue.mjs';

const BOUNDARY = 'a program compares the edition of the rows it may ask about. The others are for a person to read, and until then nobody knows whether something newer is out.';
const TIMEOUT_MS = 60_000;
const ISO_TIMEOUT_MS = 600_000;
const HEADERS = { 'user-agent': 'standards-edition-watch', 'accept-language': 'en-US,en' };
const today = () => new Date().toISOString().slice(0, 10);

async function get(url, timeout) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout), headers: HEADERS });
  if (!res.ok) throw new Error(`answered ${res.status}`);
  if (new URL(res.url).protocol !== 'https:') throw new Error('redirected away from https');
  return res;
}

async function openData(args, sources, rows) {
  try {
    const input = args.iso ? openFile(args.iso) : Readable.fromWeb((await get(sources['iso-open-data'].url, ISO_TIMEOUT_MS)).body);
    return await readOpenData(input, wantedNumbers(rows));
  } catch (e) { return { why: `ISO Open Data could not be read (${e.code ?? e.message})` }; }
}

/** The version tags of a public repository, as git itself asks for them, or those of a saved file. */
function tagsOf(args, row) {
  if (args.tags) return textOf(path.join(args.tags, `${row.id}.txt`));
  const r = spawnSync('git', ['ls-remote', '--tags', '--refs', `https://github.com/${row.edition.tags}`], { encoding: 'utf8', timeout: TIMEOUT_MS, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  return r.status === 0 ? { text: r.stdout } : { why: `could not be asked for its tags (${r.error?.code ?? `git ended with ${r.status}`})` };
}

/** What a program may ask about. The rest is for a person, on the day in the row. */
const asked = (r) => r.edition.value !== 'unknown' && (isIso(r) || Boolean(r.edition.tags));

/** Each row that may be asked about, against its source: { newer, findings, unmeasured }. */
async function compared(args, { rows, sources }) {
  const out = { newer: [], findings: [], unmeasured: [] };
  const take = (row, r) => { if (r.newer) out.newer.push({ row, edition: r.newer }); if (r.finding) out.findings.push(r.finding); if (r.why) out.unmeasured.push(r.why); };
  const known = rows.filter(asked);
  if (known.some(isIso)) {
    const iso = await openData(args, sources, rows);
    if (iso.why) out.unmeasured.push(iso.why); else for (const r of known.filter(isIso)) take(r, compareIso(r, iso.byNumber));
  }
  for (const r of known.filter((x) => !isIso(x))) {
    const got = tagsOf(args, r);
    take(r, got.why ? { why: `${r.id}: ${r.edition.tags} ${got.why}` } : compareTags(r, got.text));
  }
  return out;
}

/** Writes a pack and a signal for each new edition that has a pack. Returns the names. */
function propose(dir, newer, packs, { on, source }) {
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error(`${dir} is not empty: name a new folder`);
  return newer.flatMap(({ row, edition }) => {
    const about = { reference: edition.reference, published: edition.published, source, on };
    const put = (name, value) => { const to = path.join(dir, name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' }); return name; };
    const signal = put(`signals/${row.id}.json`, signalOf(row, about));
    const pack = packs.find((p) => `shipped:${p.id}` === row.pack);
    if (!pack || pack.header.edition !== row.edition.value.slice(0, 4)) return [signal];
    return [signal, put(`packs/${pack.id}-${edition.year}.json`, packOfNewEdition(readJson(pack.file).value, { ...about, from: pack.header.edition, to: edition.year }))];
  });
}

export async function run(argv) {
  const args = readArgs(argv, { flags: ['--online'], values: ['--catalogue', '--packs', '--on', '--iso', '--tags', '--propose'] });
  if (args.paths.length) args.problems.push(`${args.paths[0]} is not expected`);
  if (args.on !== undefined && !isDay(args.on)) args.problems.push(`--on needs a day as YYYY-MM-DD, not "${args.on}"`);
  if (Boolean(args.iso) !== Boolean(args.tags)) args.problems.push('--iso and --tags go together');
  if (args.problems.length) throw new Error(args.problems.join('; '));
  const { value, why } = readJson(args.catalogue ?? CATALOGUE);
  if (why || !Array.isArray(value?.rows) || !value.rows.length) throw new Error(why ?? 'the catalogue holds no row');
  const { loadPacks } = await import(pathToFileURL(path.join(siblingPlugin('emberdoor-core') ?? '', 'lib', 'packs.mjs')).href);
  const { packs } = loadPacks({ sources: [{ plugin: 'emberdoor-standards', root: PLUGIN_ROOT, packsDir: args.packs ?? path.join(PLUGIN_ROOT, 'packs') }] });
  const on = args.on ?? today();
  const past = expired(value.rows, packs, on, value.sources);
  const asks = Boolean(args.online || args.iso);
  const read = asks ? await compared(args, value) : { newer: [], findings: [], unmeasured: [] };
  const written = args.propose && read.newer.length ? propose(path.resolve(args.propose), read.newer, packs, { on, source: value.sources['iso-open-data'].url }) : [];
  const reminders = value.rows.filter((r) => !asked(r)).map((r) => ({ id: r.id, by: r.expires ?? null, read: value.sources[r.edition?.source]?.url ?? null }));
  const findings = [...past, ...read.findings, ...read.newer.map(({ row, edition }) => `${row.id}: ${edition.reference} was published on ${edition.published}, and the row holds ${row.edition.value}`)];
  const unmeasured = [...readLater(value.rows, on), ...read.unmeasured];
  const next = reminders.map((r) => r.by).filter(Boolean).sort()[0];
  return report({ on, rows: value.rows.length, compared: asks ? value.rows.length - reminders.length : 0, reminders, packs: packs.length, findings, unmeasured, written, boundary: BOUNDARY }, {
    json: args.json, say: (f) => f,
    last: `${value.rows.length} rows and ${packs.length} packs: ${asks ? `${value.rows.length - reminders.length} rows compared, ` : 'days only, nothing compared, '}${reminders.length} rows for a person to read${next ? `, the first by ${next}` : ''}, ${findings.length} finding(s), ${unmeasured.length} not measured${written.length ? `. Wrote ${written.join(', ')}` : ''}`,
  });
}

if (startedDirectly(import.meta.url)) runCommand(run);
