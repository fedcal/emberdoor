#!/usr/bin/env node
/**
 * Is each region where our data live, recorded or declared in an infrastructure file, one that we accept?
 *
 *   node check-residency.mjs [--root <project>]
 *
 * The regions come from `architecture.residency.allowedRegions` in .emberdoor/config.json: your own policy, not a law. It
 * reads the register `data-residency`, then Terraform, Bicep, TOML and YAML files. A Terraform variable is followed to its
 * default or to a .tfvars file; one with no value in the project is not measured. Exit 0: each region is accepted. 1: one
 * is not; the row, or the file and line, is named. 2: could not measure. It does not read an availability zone
 * ("us-east-1a"), a region inside an address, a CloudFormation file in JSON, a Dockerfile or an .env file, and says so.
 */
import fs from 'node:fs';
import path from 'node:path';

import { stateBase } from '../lib/state-folders.mjs';

const SKIP = new Set(['node_modules', 'vendor', 'dist', 'build', 'target', 'coverage', 'test', 'tests', 'fixtures']);
const KINDS = ['.tf', '.tfvars', '.bicep', '.toml', '.yml', '.yaml'];
const MAX_FILES = 20_000;
/** A key that names a region, and its value. `location` means a place only in Terraform and Bicep. */
const REGION = /^\s*(?:-\s*)?["']?(?:[a-z0-9]{1,30}[_-]){0,5}regions?["']?\s*[:=]\s*(.+)$/i;
const LOCATION = /^\s*(?:param\s+)?(?:location|region)\b[^=:]*[:=]\s*(.+)$/i;
const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').slice(0, 200);
const unread = (s) => { console.error(`could not measure: ${oneLine(s)}`); return 2; };
const same = (s) => String(s).trim().toLowerCase().replace(/\s+/g, '');
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));

function files(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory() && !SKIP.has(e.name) && (!e.name.startsWith('.') || e.name === '.github')) files(path.join(dir, e.name), out);
    else if (e.isFile() && KINDS.includes(path.extname(e.name))) out.push(path.join(dir, e.name));
    if (out.length > MAX_FILES) throw new Error(`more than ${MAX_FILES} infrastructure files`);
  }
  return out;
}

/** The values Terraform variables have in the project: name -> [value]. */
function variables(sources) {
  const pairs = sources.flatMap(({ file, text }) => {
    if (file.endsWith('.tfvars')) return [...text.matchAll(/^\s*([\w-]+)\s*=\s*"([^"]+)"/gm)].map((m) => [m[1], m[2]]);
    if (!file.endsWith('.tf')) return [];
    return [...text.matchAll(/variable\s+"([^"]+)"\s*\{([^}]*)\}/g)].map((m) => [m[1], /default\s*=\s*"([^"]+)"/.exec(m[2])?.[1]]).filter(([, value]) => value);
  });
  return new Map(pairs.map(([name]) => [name, pairs.filter(([n]) => n === name).map(([, value]) => value)]));
}

/** The regions one value names, or null when it is a reference with no value in the project. */
function values(raw, known) {
  const text = raw.replace(/\s+(?:#|\/\/).*$/, '').replace(/[,;]\s*$/, '').trim();
  const variable = /^(?:"\$\{)?var\.([\w-]+)(?:\}")?$/.exec(text);
  if (variable) return known.get(variable[1]) ?? null;
  const quoted = [...text.matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
  const list = quoted.length ? quoted : [text];
  return list.every((v) => /^[A-Za-z][\w -]*$/.test(v)) ? list : null;
}

function declared(sources) {
  const known = variables(sources);
  return sources.flatMap(({ file, text }) => text.split(/\r?\n/).flatMap((line, i) => {
    if (/^\s*(#|\/\/)/.test(line)) return [];
    const m = REGION.exec(line) ?? (/\.(tf|bicep)$/.test(file) ? LOCATION.exec(line) : null);
    return m ? [{ at: `${file}:${i + 1}`, regions: values(m[1], known) }] : [];
  }));
}

function main(argv) {
  if (argv.length && (argv.length !== 2 || argv[0] !== '--root')) { console.error('usage: check-residency.mjs [--root <project>]'); return 2; }
  const root = path.resolve(argv[1] ?? '.');
  const config = path.join(stateBase(root), 'config.json');
  const allowed = fs.existsSync(config) ? json(config)?.architecture?.residency?.allowedRegions : undefined;
  if (!Array.isArray(allowed) || !allowed.length) return unread('declare the regions you accept (architecture.residency.allowedRegions in the project configuration)');
  const register = path.join(stateBase(root), 'registers', 'data-residency.json');
  if (!fs.existsSync(register)) return unread('the register data-residency is not there (it is read as JSON)');
  const rows = json(register)?.rows;
  if (!Array.isArray(rows) || !rows.length) return unread('the register data-residency has no rows');
  const ok = new Set(allowed.map(same));
  const sources = files(root).map((file) => ({ file: path.relative(root, file).split(path.sep).join('/'), text: fs.readFileSync(file, 'utf8') }));
  const places = [...rows.map((r) => ({ at: `data-residency ${r?.id}`, regions: typeof r?.region === 'string' ? [r.region] : null })), ...declared(sources)];
  const outside = places.flatMap((p) => (p.regions ?? []).filter((r) => !ok.has(same(r))).map((r) => `${p.at}  ${r} is not a region you accept`));
  const unknown = places.filter((p) => p.regions === null);
  for (const f of outside) console.log(oneLine(f));
  for (const p of unknown) unread(`${p.at}: the region has no value that can be read here`);
  if (unknown.length) return 2;
  if (outside.length) return 1;
  console.log(`${rows.length} rows and ${places.length - rows.length} regions in ${sources.length} infrastructure files, each one you accept. Not read: availability zones, regions inside an address, JSON templates, Dockerfiles, .env files. Where a provider really keeps the data was not looked at.`);
  return 0;
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.exitCode = unread(e.code ? `a file cannot be read (${e.code})` : e instanceof SyntaxError ? 'a file is not JSON' : e.message); }
