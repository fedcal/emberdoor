#!/usr/bin/env node
// Which files of a project still cite an edition that its publisher has withdrawn? Reads, changes nothing.
//
//   node find-old-editions.mjs [--root <project>] [--catalogue <file>] [--on YYYY-MM-DD] [--all] [--json] [path ...]
//
// The files are the ones git knows, limited to the paths you give. --all also lists who cites every other edition.
// Exit 0 no file cites a withdrawn edition, 1 at least one does, 2 something could not be measured.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { citationsIn, searchable } from '../lib/citations.mjs';
import { startedDirectly } from '../lib/entry.mjs';

const SHIPPED = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'standards.json');
const BOUNDARY = 'Boundary: this finds the spellings the catalogue lists, on one line or across a line break. It does not see an edition cited without its year, a standard the catalogue does not hold, or whether a text agrees with what it cites.';
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const real = (p) => { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } };

export function parseArgs(argv) {
  const out = { root: process.cwd(), catalogue: SHIPPED, on: new Date().toISOString().slice(0, 10), json: false, all: false, paths: [], problems: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json' || a === '--all') out[a.slice(2)] = true;
    else if (['--root', '--catalogue', '--on'].includes(a) && argv[i + 1] !== undefined) out[a.slice(2)] = argv[(i += 1)];
    else if (a.startsWith('-')) out.problems.push(`unknown argument ${a}, or it needs a value`);
    else out.paths.push(a);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out.on)) out.problems.push('--on must be a day as YYYY-MM-DD');
  return out;
}

function readCatalogue(file, on) {
  let value;
  try { value = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (e) {
    return { rows: [], problems: [`the catalogue ${file} cannot be read (${e.code ?? e.message})`] };
  }
  const rows = Array.isArray(value?.rows) ? value.rows.filter(isObject) : [];
  const problems = [];
  const withdrawn = rows.filter((r) => r.status === 'withdrawn');
  if (!withdrawn.length) problems.push('the catalogue holds no withdrawn edition, so there is nothing to look for');
  for (const r of withdrawn) if (!Array.isArray(r.citedAs) || !r.citedAs.length) problems.push(`${r.id}: withdrawn, but the catalogue does not say how it is cited`);
  const late = rows.filter((r) => typeof r.expires !== 'string' || r.expires < on);
  if (late.length) problems.push(`${late.length} of ${rows.length} entries had to be read again before ${on}, so an edition may have been withdrawn since: ${late.slice(0, 5).map((r) => r.id).join(', ')}${late.length > 5 ? ', ...' : ''}`);
  return { rows: rows.map((r) => ({ ...r, citedAs: Array.isArray(r.citedAs) ? r.citedAs.filter((x) => typeof x === 'string' && x.trim()) : [] })), problems };
}

function projectFiles(root, paths) {
  const git = spawnSync('git', ['-C', root, 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...(paths.length ? paths : ['.'])], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (git.error || git.status !== 0) return { files: [], problems: [`git could not list the files of ${root}`] };
  const files = [...new Set(git.stdout.split('\0').filter(Boolean))];
  return { files, problems: files.length ? [] : ['git lists no file there'] };
}

function scan(root, files, entries, skip) {
  const cited = [];
  const problems = [];
  let read = 0;
  for (const rel of files) {
    const file = path.join(root, rel);
    let stat;
    try { stat = fs.lstatSync(file); } catch (e) {
      if (e.code !== 'ENOENT') problems.push(`${rel} cannot be read (${e.code})`);
      continue; // deleted in the working tree, still in the index
    }
    if (!stat.isFile() || real(file) === skip) continue;
    let bytes;
    try { bytes = fs.readFileSync(file); } catch (e) { problems.push(`${rel} cannot be read (${e.code})`); continue; }
    if (bytes.subarray(0, 8000).includes(0)) continue; // not text
    read += 1;
    for (const c of citationsIn(bytes.toString('utf8'), entries)) cited.push({ file: rel, ...c });
  }
  return { cited, problems, read };
}

export function run(argv) {
  const args = parseArgs(argv);
  const { rows, problems: catalogueProblems } = readCatalogue(path.resolve(args.catalogue), args.on);
  const { files, problems: fileProblems } = projectFiles(path.resolve(args.root), args.paths);
  const seen = scan(path.resolve(args.root), files, searchable(rows), real(args.catalogue));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const withStatus = seen.cited.map((c) => ({ ...c, status: byId.get(c.id).status, now: byId.get(byId.get(c.id).replacedBy)?.citedAs?.[0] ?? null }));
  const findings = withStatus.filter((c) => c.status === 'withdrawn' && !c.saysOld);
  const namedAsOld = withStatus.filter((c) => c.status === 'withdrawn' && c.saysOld);
  const newerExists = withStatus.filter((c) => c.status === 'newer-exists' && !c.saysOld);
  const unmeasured = [...args.problems, ...catalogueProblems, ...fileProblems, ...seen.problems];
  const code = unmeasured.length ? 2 : findings.length ? 1 : 0;
  if (args.json) {
    console.log(JSON.stringify({ code, read: seen.read, findings, namedAsOld, newerExists, ...(args.all ? { cited: withStatus } : {}), unmeasured, boundary: BOUNDARY }, null, 2));
    return code;
  }
  const say = (label, c) => console.log(`${label}: ${c.file}:${c.line} cites ${c.text}${c.now ? `; the newer edition is ${c.now}` : ''}`);
  for (const c of findings) say('withdrawn', c);
  for (const c of newerExists) say('newer edition exists, not a finding', c);
  for (const c of namedAsOld) console.log(`named as old, not a finding: ${c.file}:${c.line} ${c.text}`);
  if (args.all) for (const c of withStatus.filter((x) => x.status === 'current')) console.log(`current: ${c.file}:${c.line} ${c.text}`);
  for (const u of unmeasured) console.log(`could not measure: ${u}`);
  console.log(`${seen.read} files read, ${findings.length} finding(s), ${unmeasured.length} not measured`);
  console.log(BOUNDARY);
  return code;
}

if (startedDirectly(import.meta.url)) process.exitCode = run(process.argv.slice(2));
