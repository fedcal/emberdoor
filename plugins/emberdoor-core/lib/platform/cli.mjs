/**
 * `emberdoor platform`: what moved between the version a project was checked on and the current one
 * (ROADMAP M139). The platforms are those of `platforms.json` in the state folder. Nothing is fetched
 * and no file of the project is run: an installed version is asked only of a program of a fixed list.
 *
 *   status                 pinned, installed, last checked and newest, each with where it was read
 *   delta <id>             every upstream entry of the interval, word for word, written to a record
 *   check <record.json> <classes.json>   each entry has a class, the text of the record and its proof
 *   statements <file.json> each statement has a version, a date and a basis
 *   places                 every line of the project that states a version of a platform
 *
 * EXIT CODES  0 agrees or clean · 1 differs or found · 2 could not measure.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { paths } from '../emberdoor.mjs';
import { REFUSED, safeWrite } from '../safe-write.mjs';
import { safe } from '../scan/safe-text.mjs';
import { readBounded, decode } from '../scan/safe-fs.mjs';
import { SECRETS } from '../secrets.mjs';
import { scanEntries } from '../inventory/build.mjs';
import { CouldNotMeasure } from '../inventory/files.mjs';
import { DATE, VERSION, compare, interval, releasesOf } from './versions.mjs';
import { checkClasses, checkStatements } from './checks.mjs';

export const USAGE = 'usage: emberdoor platform status | delta <id> | check <record> <classes> | statements <file> | places';
/** The only programs asked for their version; each is found on PATH, from a folder outside the project. */
const PROGRAMS = ['claude', 'node', 'npm', 'python3', 'go', 'java', 'rustc', 'ruby', 'php', 'dotnet', 'swift', 'docker'];
const show = (s) => safe(String(s), 400);

function fileReader(root) {
  const real = fs.realpathSync(root);
  return (rel) => {
    if (typeof rel !== 'string' || path.isAbsolute(rel) || rel.split(/[\\/]/).includes('..')) return null;
    const got = readBounded(path.join(real, rel), real, 8_000_000);
    return got.status === 'ok' ? decode(got.buffer) : null;
  };
}

function json(read, file, what) {
  const text = read(file);
  if (text === null) throw new CouldNotMeasure(`${what} ${show(file)} cannot be read`);
  try { return JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new CouldNotMeasure(`${what} ${show(file)} is not valid JSON`); }
}

function platformsOf(root, read) {
  const file = path.relative(root, path.join(paths(root).base, 'platforms.json'));
  const list = read(file) === null ? [] : json(read, file, 'the list of platforms').platforms;
  if (!Array.isArray(list) || !list.length || !list.every((p) => /^[a-z][a-z0-9-]{0,40}$/.test(p?.id ?? ''))) {
    throw new CouldNotMeasure(`no platform is configured: ${file.split(path.sep).join('/')} needs "platforms": [{ "id": ... }]`);
  }
  return list;
}

/** How a program writes its version, where the first number of the output is not it. */
const ITS_VERSION = { go: /\bgo(\d+(?:\.\d+)+)/, swift: /Swift version (\d+(?:\.\d+)+)/ };
export const versionIn = (program, output) => (ITS_VERSION[program] ?? VERSION).exec(output)?.[1] ?? null;

/** One version and where it was read; `version` is null with the reason in `where`. */
function versionAt(source, read, { newest = false } = {}) {
  const no = (why) => ({ version: null, where: why });
  if (source?.program !== undefined) {
    if (!PROGRAMS.includes(source.program)) return no(`${show(source.program)} is not on the list of programs that are asked`);
    const r = spawnSync(source.program, [source.program === 'go' ? 'version' : '--version'], { cwd: os.tmpdir(), encoding: 'utf8', timeout: 20_000, shell: false });
    const found = r.status === 0 ? versionIn(source.program, `${r.stdout}${r.stderr}`) : null;
    return found ? { version: found, where: `${source.program} --version` } : no(`${source.program} gave no version`);
  }
  if (!source?.file) return no('not configured');
  const text = read(source.file);
  if (text === null) return no(`${show(source.file)} cannot be read`);
  if (newest) {
    const versions = releasesOf(text).map((r) => r.version).sort(compare);
    return versions.length ? { version: versions.at(-1), where: `${show(source.file)}, its newest heading` } : no(`${show(source.file)} has no version heading`);
  }
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((l) => l.includes(source.after ?? ''));
  const found = at < 0 ? null : VERSION.exec(lines[at].slice(lines[at].indexOf(source.after ?? '') + (source.after ?? '').length))?.[1];
  return found ? { version: found, where: `${show(source.file)}:${at + 1}` } : no(`${show(source.file)} has no version ${source.after ? `after "${show(source.after)}"` : ''}`);
}

const fourOf = (p, read) => ({
  pinned: versionAt(p.pinned, read), installed: versionAt(p.installed, read), 'last checked': versionAt(p.checked, read), newest: versionAt(p.changelog, read, { newest: true }),
});

function status(root, read, args, { out }) {
  let code = 0;
  for (const p of platformsOf(root, read)) {
    const found = fourOf(p, read);
    out(`${p.id}:`);
    for (const [name, v] of Object.entries(found)) out(`  ${name.padEnd(13)} ${v.version ?? 'not read'}  (${v.where})`);
    const values = Object.values(found).map((v) => v.version);
    const result = values.includes(null) ? 2 : values.some((v) => compare(v, values[0])) ? 1 : 0;
    out(`  ${['they agree', 'they differ', 'could not measure: a version was not read'][result]}`);
    code = Math.max(code, result);
  }
  return code;
}

function delta(root, read, [id], { out, errOut }) {
  const p = platformsOf(root, read).find((x) => x.id === id);
  if (!p) throw new CouldNotMeasure(`no platform named ${show(id)} is configured`);
  const found = fourOf(p, read);
  const from = found['last checked'].version ?? found.pinned.version;
  const to = found.newest.version;
  if (!from || !to) throw new CouldNotMeasure(`the interval is not known: ${found['last checked'].where}; ${found.newest.where}`);
  const source = read(p.changelog.file);
  const { releases, gaps } = interval(releasesOf(source), from, to, p.changelog.skipped);
  if (gaps.length) { errOut(`could-not-measure: the source is not whole, so no record was written:\n${gaps.map((g) => `  ${show(g)}`).join('\n')}`); return 2; }
  const entries = releases.flatMap((r) => r.entries.map((e, i) => ({ id: `${r.version}#${i + 1}`, version: r.version, line: e.line, text: e.text })));
  if (!entries.length) { out(`${id}: nothing after ${from}; no entry to record.`); return 0; }
  if (entries.some((e) => SECRETS.some((s) => s.re.test(e.text)))) throw new CouldNotMeasure('an entry holds what looks like a credential; no record was written');
  const dir = path.join(paths(root).base, 'platform');
  const file = path.join(dir, `${id}-${from}-${to}.json`);
  safeWrite(root, file, `${JSON.stringify({ platform: id, from, to, source: p.changelog.file, entries }, null, 1)}\n`);
  out(`${id}: ${entries.length} entries after ${from} up to ${to}, word for word, in ${path.relative(root, file).split(path.sep).join('/')}`);
  return 0;
}

function check(root, read, [recordFile, classesFile], { out }) {
  const record = json(read, recordFile, 'the record');
  if (!Array.isArray(record.entries) || !record.entries.length) throw new CouldNotMeasure('the record has no entry');
  // The record says what it holds; what it has to hold comes from the project's own configuration.
  const p = platformsOf(root, read).find((x) => x.id === record.platform);
  if (!p) throw new CouldNotMeasure(`the record's platform ${show(record.platform)} is not configured`);
  const found = fourOf(p, read);
  const from = found['last checked'].version ?? found.pinned.version;
  const to = found.newest.version;
  const source = read(p.changelog?.file);
  if (source === null || !from || !to) throw new CouldNotMeasure('the source or the interval of this platform cannot be read, so the record cannot be compared');
  const releases = releasesOf(source);
  const written = new Set(releases.flatMap((r) => r.entries.map((e) => e.text)));
  const altered = record.entries.filter((e) => !written.has(e.text)).map((e) => `${e.id}: the record's text is not in ${p.changelog.file}`);
  if (record.from !== from) altered.push(`the record starts after ${String(record.from)} and the project was last checked on ${from}`);
  if (record.to !== to) altered.push(`the record ends at ${String(record.to)} and the newest version of the source is ${to}: run delta again`);
  const recorded = new Set(record.entries.map((e) => e.id));
  for (const r of interval(releases, from, to, p.changelog.skipped).releases) {
    r.entries.forEach((e, i) => { if (!recorded.has(`${r.version}#${i + 1}`)) altered.push(`${r.version}#${i + 1}: is in the source and not in the record`); });
  }
  const real = fs.realpathSync(root);
  const { findings, groups } = checkClasses(record, json(read, classesFile, 'the classes'), (f) => typeof f === 'string' && f !== '' && !f.includes('..') && !path.isAbsolute(f) && fs.statSync(path.join(real, f), { throwIfNoEntry: false })?.isFile() === true);
  for (const g of groups) out(`reversed: ${g.earlier.id} (${show(g.earlier.text)}) by ${g.later.id} (${show(g.later.text)}): class ${show(g.class)}`);
  const all = [...altered, ...findings];
  out([...all.map(show), `${record.entries.length} entries, ${all.length} finding(s). A class is the judgement of whoever wrote it.`].join('\n'));
  return all.length ? 1 : 0;
}

function statements(root, read, [file], { out }) {
  const list = json(read, file, 'the statements').statements;
  if (!Array.isArray(list) || !list.length) throw new CouldNotMeasure('there is no statement to check');
  const findings = checkStatements(list);
  out([...findings, `${list.length} statement(s), ${findings.length} finding(s).`].join('\n'));
  return findings.length ? 1 : 0;
}

const literal = (s) => s.replace(/[.+*?^${}()|[\]\\]/g, '\\$&');

/** On a line that names the platform, in any case: every version, and a whole number right after the name. */
function versionsBeside(line, names) {
  const named = names.map((n) => new RegExp(`(?<![A-Za-z0-9])${literal(n)}(?![A-Za-z_])`, 'i')).filter((re) => re.test(line));
  if (!named.length) return [];
  const full = [...line.replace(new RegExp(DATE.source, 'g'), ' ').matchAll(new RegExp(VERSION.source, 'g'))].map((m) => m[1]);
  // "Node 22.", "node:22-alpine", "node-version: 22", "Node.js 22", "Node (22)", "22.x".
  const after = `(?:\\.js)?(?:[-_ ]?version)?["']?[ \\t:=@^~<>v"'(\\[]{0,8}(\\d{1,4})(?!\\d|\\.\\d|[A-Za-z_])`;
  const short = named.flatMap((re) => [...line.matchAll(new RegExp(`${re.source}${after}`, 'gi'))].map((m) => m[1]));
  return [...full, ...short];
}

/** Every line that names a platform with a version: current, a dated statement left as written, or stale. */
function places(root, read, args, { out }) {
  const platforms = platformsOf(root, read).filter((p) => Array.isArray(p.names) && p.names.length);
  if (!platforms.length) throw new CouldNotMeasure('no platform has "names", the words that stand before its version');
  const scanned = scanEntries(root).entries.filter((e) => e.state === 'scanned' && e.leftOut !== 'credential' && e.class !== 'environment');
  let stale = 0;
  let total = 0;
  for (const p of platforms) {
    const newest = versionAt(p.changelog, read, { newest: true }).version ?? versionAt(p.pinned, read).version;
    if (!newest) throw new CouldNotMeasure(`${p.id}: neither the newest nor the pinned version can be read`);
    for (const e of scanned) {
      if (e.path === p.changelog?.file) continue;
      for (const [i, line] of (read(e.path) ?? '').split(/\r?\n/).entries()) {
        for (const found of versionsBeside(line, p.names)) {
          total += 1;
          // "3" and "3.2" are current while the newest version begins with them.
          const current = compare(found, newest) === 0 || newest.startsWith(`${found}.`);
          const state = current ? 'current' : DATE.test(line) ? 'dated, left as written' : 'STALE';
          stale += Number(state === 'STALE');
          out(`${p.id}  ${show(e.path)}:${i + 1}  ${found}  ${state}`);
        }
      }
    }
  }
  if (!total) throw new CouldNotMeasure('no line of the project states a version of a configured platform');
  out(`${total} place(s), ${stale} stale.`);
  return stale ? 1 : 0;
}

export function platformCommand([sub, ...args], { root, out = console.log, errOut = console.error }) {
  const commands = { status: [status, 0], delta: [delta, 1], check: [check, 2], statements: [statements, 1], places: [places, 0] };
  const [run, count] = commands[sub] ?? [];
  if (!run || args.length !== count) { (sub === '--help' ? out : errOut)(USAGE); return sub === '--help' ? 0 : 2; }
  try {
    return run(root, fileReader(root), args, { out, errOut });
  } catch (e) {
    errOut(`could-not-measure: ${e instanceof CouldNotMeasure || e?.code === REFUSED ? show(e.message) : `emberdoor platform stopped (${/^[A-Z_0-9]{1,40}$/.test(e?.code ?? '') ? e.code : 'internal error'})`}`);
    return 2;
  }
}
