#!/usr/bin/env node
// Is a row of the standards catalogue past its day, and did a publisher bring out a newer edition?
//
//   node edition-watch.mjs                                    only the days: rows and packs that must be read again
//   node edition-watch.mjs --online                           ask ISO Open Data and the public repositories too
//   node edition-watch.mjs --iso <file.jsonl> --tags <dir>    the same from saved answers: <dir>/<row id>.json
//   options: [--catalogue <file>] [--packs <dir>] [--on YYYY-MM-DD] [--propose <new folder>] [--json]
//
// No page of a publisher is opened: the terms of several forbid programs. Those rows are reminders, with a day and an
// address, for a person. The version tags come from the public service of GitHub, at the addresses written in the data file, with no
// account and no token; it answers a limited number of calls an hour. It never changes the catalogue. --propose writes, for each new edition whose standard has a pack, a second pack and a
// signal.v1 for its owner. A source that cannot be read is never taken as "still current".
// Exit 0 nothing to do; 1 a row or pack is past its day, or an edition changed; 2 a source could not be read. 2 wins over 1.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDay } from '../lib/catalogue.mjs';
import { readArgs, report, runCommand } from '../lib/check-command.mjs';
import { compareIso, compareTags, expired, isIso, openFile, readLater, readOpenData, repositoryOf, tagNames, wantedNumbers } from '../lib/edition-watch.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { textOf } from '../lib/files.mjs';
import { packOfNewEdition, signalOf } from '../lib/new-edition.mjs';
import { siblingPlugin } from '../lib/siblings.mjs';
import { CATALOGUE, PLUGIN_ROOT, readJson } from '../lib/standards-catalogue.mjs';

const BOUNDARY = 'a program compares the edition of the rows it may ask about. The others are for a person to read, and until then nobody knows whether something newer is out.';
const MB = 1024 * 1024;
/** Today the ISO file is 80 MB and the longest list of tags 9 KB. */
const ISO_LIMITS = { timeout: 600_000, max: 400 * MB };
const TAG_LIMITS = { timeout: 60_000, max: MB };
const MAX_REDIRECTS = 3;
const HEADERS = { 'user-agent': 'standards-edition-watch', 'accept-language': 'en-US,en' };
const today = () => new Date().toISOString().slice(0, 10);

/** Why an answer is of no use. A service that limits the calls says when it answers again, in seconds since 1970. */
function refused(res) {
  const limits = res.status === 429 || (res.status === 403 && (res.headers.has('retry-after') || res.headers.get('x-ratelimit-remaining') === '0'));
  if (!limits) return new Error(`answered ${res.status}`);
  const reset = /^\d{10}$/.exec(res.headers.get('x-ratelimit-reset') ?? '')?.[0];
  return Object.assign(new Error(`answered ${res.status}: it limits the calls${reset ? `, until ${new Date(reset * 1000).toISOString().slice(0, 16)}Z` : ''}`), { limited: true });
}

const inTime = (e) => (e.name === 'TimeoutError' ? new Error('gave no whole answer in time') : e);

/** The bytes of an answer, up to a limit. */
async function* upTo(body, max) {
  let size = 0;
  try {
    for await (const chunk of body ?? []) {
      size += chunk.length;
      if (size > max) throw new Error(`is larger than ${max / MB} MB`);
      yield chunk;
    }
  } catch (e) { throw inTime(e); }
}

/** Reads a public address: no token, a time and a size limit, and a redirect only to the same host by the same protocol. */
export async function askPublic(url, { timeout, max }) {
  const signal = AbortSignal.timeout(timeout);
  let at = new URL(url);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const res = await fetch(at, { signal, headers: HEADERS, redirect: 'manual' }).catch((e) => { throw inTime(e); });
    if (res.ok) return { chunks: upTo(res.body, max), more: /rel="next"/.test(res.headers.get('link') ?? '') };
    await res.body?.cancel();
    if (res.status < 300 || res.status > 399) throw refused(res);
    const location = res.headers.get('location');
    const to = location && URL.canParse(location, at) ? new URL(location, at) : null;
    if (to?.origin !== at.origin) throw new Error('sends to another host');
    at = to;
  }
  throw new Error('redirects too often');
}

const reason = (e) => e.cause?.code ?? e.code ?? e.message;

async function openData(args, sources, rows, ask) {
  try {
    const { url } = sources['iso-open-data'];
    if (!args.iso && !/^https:\/\//.test(url)) throw new Error('its address is not https');
    return await readOpenData(args.iso ? openFile(args.iso) : (await ask(url, ISO_LIMITS)).chunks, wantedNumbers(rows));
  } catch (e) { return { why: `ISO Open Data could not be read (${reason(e)})` }; }
}

/** The version tags of a public repository, or the same answer from a saved file: { names } or { why }. */
async function tagsOf(args, row, ask) {
  if (!repositoryOf(row)) return { why: 'the address of its version tags is not an address this program asks' };
  if (args.tags) { const { text, why } = textOf(path.join(args.tags, `${row.id}.json`)); return why ? { why: `the saved tags: ${why}` } : tagNames(text); }
  try {
    const { chunks, more } = await ask(row.edition.tags, TAG_LIMITS);
    const parts = [];
    for await (const c of chunks) parts.push(c);
    return more ? { why: 'has more pages of tags than were read' } : tagNames(Buffer.concat(parts).toString('utf8'));
  } catch (e) { return { why: `the version tags could not be read (${reason(e)})`, limited: e.limited }; }
}

/** What a program may ask about. The rest is for a person, on the day in the row. */
const asked = (r) => r.edition.value !== 'unknown' && (isIso(r) || Boolean(r.edition.tags));

/** Each row that may be asked about, against its source: { newer, findings, unmeasured }. */
export async function compared(args, { rows, sources }, ask = askPublic) {
  const out = { newer: [], findings: [], unmeasured: [] };
  const take = (row, r) => { if (r.newer) out.newer.push({ row, edition: r.newer }); if (r.finding) out.findings.push(r.finding); if (r.why) out.unmeasured.push(r.why); };
  const known = rows.filter(asked);
  if (known.some(isIso)) {
    const iso = await openData(args, sources, rows, ask);
    if (iso.why) out.unmeasured.push(iso.why); else for (const r of known.filter(isIso)) take(r, compareIso(r, iso.byNumber));
  }
  let limited; // the service said that it answers no more for now: it is not asked again
  for (const r of known.filter((x) => !isIso(x))) {
    const got = limited ?? await tagsOf(args, r, ask);
    if (got.limited) limited = got;
    take(r, got.why ? { why: `${r.id}: ${got.why}` } : compareTags(r, got.names));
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

export async function run(argv, ask = askPublic) {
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
  const read = asks ? await compared(args, value, ask) : { newer: [], findings: [], unmeasured: [] };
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
