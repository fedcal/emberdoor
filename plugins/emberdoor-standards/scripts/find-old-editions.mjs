#!/usr/bin/env node
// Which files of a project still cite an edition that its publisher has withdrawn? Reads, changes nothing.
//
//   node find-old-editions.mjs [--root <project>] [--catalogue <file>] [--on YYYY-MM-DD] [--allow images] [--all] [--json] [path ...]
//
// With no path: every file git knows in the project; what git ignores is left out and named. A path is
// taken from the project's folder and read whole. --all also lists who cites every other edition.
// Without --on the day is today in UTC. --on chooses the day the editions are judged on, and the last line says
// when it is another day than today; an exception is always judged on the real day. --allow images accepts that images are not read; they are still named,
// and a finding stays a finding.
// Whatever stands beside it, a withdrawn edition that is cited is a finding. Only a person excuses one, in the
// project's .emberdoor/overrides.json (lib/exceptions.mjs); the last line counts what was excused.
// Exit 0 every file asked for was read, or is an image that was allowed, and no withdrawn edition is cited, or
// each one is excused; 1 at least one is not; 2 something could not be measured. 1 wins over 2, and an error
// nobody expected is 2.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDay, readCatalogue } from '../lib/catalogue.mjs';
import { citationsIn, searchable } from '../lib/citations.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { readExceptions } from '../lib/exceptions.mjs';
import { listFiles, realPathOf, textOf } from '../lib/files.mjs';
import { namedAsImage } from '../lib/images.mjs';
import { clean } from '../lib/printable.mjs';

const SHIPPED = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'standards.json');
const BOUNDARY = 'Boundary: this finds the spellings the catalogue lists, on one line or across a line break. It does not see an edition cited without its year, a standard the catalogue does not hold, text packed inside another format, or whether a text agrees with what it cites.';
const SHOWN = 40;
const CAN_ALLOW = ['images'];
const today = () => new Date().toISOString().slice(0, 10);
const real = (p) => { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } };

export function parseArgs(argv) {
  const out = { root: process.cwd(), catalogue: SHIPPED, on: today(), allow: [], json: false, all: false, paths: [], problems: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json' || a === '--all') out[a.slice(2)] = true;
    else if (['--root', '--catalogue', '--on'].includes(a) && argv[i + 1] !== undefined) out[a.slice(2)] = argv[(i += 1)];
    else if (a === '--allow' && argv[i + 1] !== undefined) out.allow.push(...argv[(i += 1)].split(','));
    else if (a.startsWith('-')) out.problems.push(`unknown argument ${a}, or it needs a value`);
    else out.paths.push(a);
  }
  for (const c of out.allow) if (!CAN_ALLOW.includes(c)) out.problems.push(`--allow takes ${CAN_ALLOW.join(', ')}, not "${c}"`);
  if (!isDay(out.on)) out.problems.push(`--on must be a real day as YYYY-MM-DD, not ${out.on}`);
  return out;
}

/** Every listed file ends in `read`, in `problems`, in `allowed`, or is the catalogue itself. */
function scan(root, files, entries, { catalogue, allow }) {
  const cited = [];
  const problems = [];
  const allowed = [];
  let read = 0;
  let ownList = null;
  for (const name of files) {
    const place = realPathOf(root, name);
    if (place.file === catalogue) { ownList = name; continue; }
    const { text, why, image } = place.why ? { text: '', why: place.why } : textOf(place.file);
    if (!why) read += 1;
    else if (image && allow.includes('images')) allowed.push(name);
    else problems.push(`${name} ${why}`);
    for (const c of citationsIn(text, entries)) cited.push({ file: name, ...c });
  }
  return { cited, problems, allowed, read, ownList };
}

function measure(args) {
  const root = real(args.root);
  const { rows, problems } = readCatalogue(path.resolve(args.catalogue), args.on);
  const now = today();
  const exceptions = readExceptions(root, rows, now);
  const listed = listFiles(root, args.paths);
  const seen = scan(root, listed.files, searchable(rows), { catalogue: real(args.catalogue), allow: args.allow });
  const newest = new Map(rows.map((r) => [r.id, r.citedAs[0] ?? null]));
  const cited = seen.cited.map(({ row, ...c }) => ({ ...c, id: row.id, status: row.status, now: newest.get(row.replacedBy) ?? null }));
  const unmeasured = [...args.problems, ...problems, ...exceptions.problems, ...listed.problems, ...seen.problems];
  if (seen.read === 0 && !unmeasured.length) unmeasured.push('no file was read');
  const old = cited.filter((c) => c.status === 'withdrawn');
  const findings = old.filter((c) => !exceptions.byId.has(c.id));
  return {
    // A wrong call answers nothing, and an exception nobody could read may excuse what was found.
    code: findings.length && !args.problems.length && !exceptions.problems.length ? 1 : unmeasured.length ? 2 : 0,
    on: args.on,
    aboutToday: args.on === now,
    read: seen.read,
    findings,
    excused: old.filter((c) => exceptions.byId.has(c.id)).map((c) => ({ ...c, ...exceptions.byId.get(c.id) })),
    unusedExceptions: exceptions.unused,
    newerExists: cited.filter((c) => c.status === 'newer-exists'),
    cited,
    unmeasured,
    allowed: seen.allowed,
    leftOut: listed.ignored,
    ownList: seen.ownList,
    boundary: BOUNDARY,
  };
}

const some = (all, what) => `${all.length} ${what} (${all.slice(0, 5).join(', ')}${all.length > 5 ? ', ...' : ''})`;

function asText(r, all) {
  const say = (label, c) => `${label}: ${c.file}:${c.line} cites ${c.text}${c.now ? `; the newer edition is ${c.now}` : ''}`;
  return [
    ...r.findings.filter((c) => !c.withWords).map((c) => say('withdrawn', c)),
    ...r.findings.filter((c) => c.withWords).map((c) => say('withdrawn, cited together with words of withdrawal, read them', c)),
    ...r.newerExists.map((c) => say('newer edition exists, not a finding', c)),
    ...(all ? r.cited.filter((c) => c.status === 'current').map((c) => `current: ${c.file}:${c.line} ${c.text}`) : []),
    ...r.unmeasured.slice(0, SHOWN).map((u) => `could not measure: ${u}`),
    ...(r.unmeasured.length > SHOWN ? [`could not measure: ${r.unmeasured.length - SHOWN} more, --json names them all`] : []),
    ...(r.ownList ? [`not searched, because it is the list itself: ${r.ownList}`] : []),
    r.boundary,
    ...r.allowed.filter((name) => !namedAsImage(name)).map((name) => `allowed, not read, an image under another name: ${name}`),
    ...r.unusedExceptions.map((x) => `exception not used: ${x}`),
    ...r.excused.map((c) => `excused by hand: ${c.file}:${c.line} cites ${c.text}: ${c.reason} (until ${c.expires})`),
    [
      `${r.read} files read on ${r.on}, ${r.findings.length} finding(s), ${r.unmeasured.length} not measured`,
      ...(r.allowed.length ? [`allowed, not read: ${some(r.allowed, 'images')}`] : []),
      ...(r.leftOut.length ? [`outside the scope, not read: ${some(r.leftOut, 'that git ignores')}`] : []),
      ...(r.excused.length ? [`excused by hand: ${r.excused.length}`] : []),
      ...(r.aboutToday ? [] : [`this answer is about ${r.on}, not about today`]),
    ].join('; '),
  ];
}

/** Control and direction characters, written as JSON escapes: a name stays true and cannot redraw the terminal. */
const UNSAFE = /(?!\n)[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/gu;
const inJson = (v) => JSON.stringify(v, null, 2).replace(UNSAFE, (c) => c.split('').map((u) => `\\u${u.charCodeAt(0).toString(16).padStart(4, '0')}`).join(''));

export function run(argv) {
  const args = parseArgs(argv);
  const { cited, ...result } = measure(args);
  if (args.json) console.log(inJson(args.all ? { ...result, cited } : result));
  else console.log(asText({ ...result, cited }, args.all).map(clean).join('\n'));
  return result.code;
}

if (startedDirectly(import.meta.url)) {
  const failed = (e) => { // a crash would end with 1, which means findings
    try { fs.writeSync(2, `could not measure: ${clean(e?.message ?? e)}\n`); } catch { /* nobody listens */ }
    process.exit(2);
  };
  process.on('uncaughtException', failed);
  try { process.exitCode = run(process.argv.slice(2)); } catch (e) { failed(e); }
}
