/**
 * The programs this plugin can start for a person, none of which it needs or brings. Which program runs is decided
 * by the person's PATH outside the project or by their own layers, never by a file of the project. No shell is used.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { planCommand } from '../../scripts/win-spawn.mjs';
import { askPerson } from '../ask.mjs';
import { readLayers } from '../layers.mjs';
import { clean } from '../query.mjs';
import { redact } from '../redact.mjs';
import { needsState, saveSource, slug } from '../sources.mjs';
import { authorise, destination, NotSent, setting } from './consent.mjs';

const TIMEOUT_MS = 30 * 60 * 1000;

/** The program a person chose for `name`, or `name` itself to be looked for on PATH. */
export function chosen(root, name, seam) {
  const { value, layer } = readLayers(root, seam).value(`graph.tools.${name}`);
  if (value === undefined || value === null) return null;
  if (layer === 'team') throw new NotSent(`graph.tools.${name} is in the settings of the project, which may not choose a program: put it in your local or global settings`);
  if (typeof value !== 'string' || !path.isAbsolute(value)) throw new NotSent(`graph.tools.${name} must be the whole path of a program`);
  return value;
}

/** Starts it and returns what it wrote. Its error text is not passed on: it can hold an address with a password. */
function start(root, program, args, { env = {}, seam, show = false }) {
  if (seam.start) return seam.start(program, args, env);
  const inside = path.relative(fs.realpathSync(root), program);
  if (path.isAbsolute(program) && !inside.startsWith('..') && !path.isAbsolute(inside)) throw new NotSent(`${program} is inside the project and was not started`);
  let plan;
  try { plan = path.isAbsolute(program) && !/\.(?:cmd|bat)$/i.test(program) ? { command: program, args, options: {} } : planCommand(program, args, { cwd: root, avoid: root }); } catch (err) { throw new NotSent(err.message); }
  const r = spawnSync(plan.command, plan.args, { ...plan.options, cwd: os.tmpdir(), env: { ...process.env, ...env }, encoding: 'utf8', timeout: TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024, windowsHide: true, stdio: ['ignore', show ? 'inherit' : 'pipe', show ? 'inherit' : 'pipe'] });
  if (r.error || r.status !== 0) throw new NotSent(`${path.basename(program)} ended with ${r.error?.code ?? `exit code ${r.status}`}; run it yourself to see why`);
  return r.stdout ?? '';
}
const shown = (program, args) => clean([program, ...args].map((a) => (/^[\w./:@%+=,-]+$/.test(a) ? a : `'${a.replaceAll("'", "'\\''")}'`)).join(' '));

/** Names, types and keys. Defaults, comments and enumerated values can hold data, so they are not asked for. */
const SCHEMA_QUERY = `SELECT json_build_object('columns', (SELECT coalesce(json_agg(c), '[]') FROM (SELECT table_schema AS s, table_name AS t, column_name AS n, data_type AS d FROM information_schema.columns WHERE table_schema NOT IN ('pg_catalog', 'information_schema') ORDER BY table_schema, table_name, ordinal_position) c), 'keys', (SELECT coalesce(json_agg(k), '[]') FROM (SELECT DISTINCT a.table_schema AS s, a.table_name AS t, a.column_name AS n, b.table_schema AS rs, b.table_name AS rt FROM information_schema.table_constraints x JOIN information_schema.key_column_usage a ON a.constraint_schema = x.constraint_schema AND a.constraint_name = x.constraint_name JOIN information_schema.constraint_column_usage b ON b.constraint_schema = x.constraint_schema AND b.constraint_name = x.constraint_name WHERE x.constraint_type = 'FOREIGN KEY' ORDER BY 1, 2, 3, 4, 5) k))`;

/** The schema as a Markdown page: each table is a heading, so it is a node of the next graph. */
export function schemaPage(name, { columns, keys }) {
  const word = (s) => { if (typeof s !== 'string' || !s) throw new NotSent('psql answered with something that is no schema'); return redact(clean(s)).text.replace(/[`|\\]/g, ' '); };
  const tables = new Map();
  const of = (r) => { const t = `${word(r.s)}.${word(r.t)}`; if (!tables.has(t)) tables.set(t, []); return tables.get(t); };
  for (const c of columns) of(c).push(`- ${word(c.n)}: ${word(c.d)}`);
  for (const k of keys) of(k).push(`- ${word(k.n)} refers to ${word(k.rs)}.${word(k.rt)}`);
  return [`# Database ${word(name)}`, '', 'Table, column and key names only. Read by `emberdoor graph schema`.', ...[...tables].flatMap(([t, l]) => ['', `## ${t}`, '', ...l]), ''].join('\n');
}

export async function schema(root, args, options, { out, seam }) {
  const conf = setting(root, 'database', seam);
  const url = destination(conf.to, ['postgresql:', 'postgres:']);
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!/^[\w-]{1,63}$/.test(name)) throw new NotSent('"to" must end with the name of the database');
  needsState(root);
  const program = chosen(root, 'psql', seam) ?? 'psql';
  const argv = ['--no-psqlrc', '--no-password', '--quiet', '--no-align', '--tuples-only', '--dbname', url.href, '--command', SCHEMA_QUERY];
  await authorise({ root, id: 'database', to: url.href, sends: 'one read-only question about table, column and key names; no row is read', details: ['psql signs in with its own credential (a password file, a service or its variables)'], out, seam });
  const text = start(root, program, argv, { env: { PGOPTIONS: '-c default_transaction_read_only=on' }, seam });
  let found;
  try { found = JSON.parse(text); } catch { /* below */ }
  if (!Array.isArray(found?.columns) || !Array.isArray(found.keys)) throw new NotSent('psql answered with something that is no schema');
  if (!found.columns.length) throw new NotSent('no table is visible to this sign-in, and nothing was kept');
  out(`kept ${saveSource(root, `database-${slug(name)}.md`, schemaPage(name, found))}: ${new Set(found.columns.map((c) => `${c.s}.${c.t}`)).size} table(s). Build the graph again to see them`);
  return 0;
}

const EXPORTED = ['md', 'txt', 'html', 'pdf'];
export async function exportShortcut(root, [file], options, { out, seam }) {
  const conf = setting(root, 'workspace', seam);
  if (conf.layer === 'team') throw new NotSent('graph.outward.workspace names a program, so it must be in your local or global settings and not in those of the project');
  const to = destination(conf.to, ['https:']);
  const as = conf.as ?? 'txt';
  const good = typeof conf.program === 'string' && Array.isArray(conf.args) && conf.args.every((a) => typeof a === 'string') && ['{id}', '{out}'].every((w) => conf.args.some((a) => a.includes(w)));
  if (!good || !EXPORTED.includes(as)) throw new NotSent(`workspace needs "program", "args" with {id} and {out} in them, and "as" (${EXPORTED.join(', ')})`);
  needsState(root);
  const full = path.resolve(root, file);
  let link;
  try { if (fs.statSync(full).size > 100_000) throw new Error(); link = JSON.parse(fs.readFileSync(full, 'utf8')); } catch { throw new NotSent(`${file} is not a shortcut file`); }
  const url = typeof link?.url === 'string' && URL.canParse(link.url) ? new URL(link.url) : null;
  if (url && url.origin !== to.origin) throw new NotSent(`workspace is on for ${to.origin} only, and this shortcut leads to ${url.origin}`);
  const id = typeof link?.doc_id === 'string' ? link.doc_id : /\/d\/([^/?#]+)/.exec(url?.pathname ?? '')?.[1];
  if (!/^[A-Za-z0-9_][\w-]{9,199}$/.test(id ?? '')) throw new NotSent(`${file} names no document`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-export-'));
  try {
    const target = path.join(dir, `document.${as}`);
    const args = conf.args.map((a) => a.replaceAll('{id}', id).replaceAll('{out}', target));
    await authorise({ root, id: 'workspace', to: to.origin, sends: `the id of the document of ${file}`, details: [`runs: ${shown(conf.program, args)}`], out, seam });
    start(root, conf.program, args, { seam });
    if (!fs.existsSync(target)) throw new NotSent('the program wrote no document, and nothing was kept');
    if (fs.statSync(target).size > 20 * 1024 * 1024) throw new NotSent('the document is larger than 20 MB and was not kept');
    out(`kept ${saveSource(root, `${slug(path.basename(file, path.extname(file)))}.${as}`, fs.readFileSync(target), `${to.origin}/document/d/${id}`)}. Build the graph again to see it`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return 0;
}

export async function clone(root, [address, folder], { branch }, { out, seam }) {
  const conf = setting(root, 'clone', seam);
  const to = destination(conf.to, ['https:']);
  if (!URL.canParse(address) || new URL(address).origin !== to.origin) throw new NotSent(`clone is on for ${to.origin} only`);
  const url = destination(address, ['https:']);
  if (branch !== undefined && (branch.startsWith('-') || !branch)) throw new NotSent('that is not a branch name');
  const target = path.resolve(root, folder);
  if (fs.existsSync(target)) throw new NotSent(`${folder} is already there, and nothing was written`);
  const args = ['-c', 'core.hooksPath=/dev/null', 'clone', '--no-recurse-submodules', ...(branch === undefined ? [] : ['--branch', branch]), '--', url.href, target];
  await authorise({ root, id: 'clone', to: to.origin, sends: `a request for ${url.pathname}${branch === undefined ? '' : `, branch ${branch}`}`, details: [`runs: ${shown('git', args)}`], out, seam });
  start(root, chosen(root, 'git', seam) ?? 'git', args, { env: { GIT_ALLOW_PROTOCOL: 'https', GIT_TERMINAL_PROMPT: '0' }, seam });
  out(`cloned into ${folder}. To see it beside this project: emberdoor graph together . ${folder}`);
  return 0;
}

/** Speech to text with the tool of the person. It is asked at every use, because such a tool may download the model it is given. */
export async function transcribe(root, [file], { model }, { out, seam }) {
  const program = chosen(root, 'whisper', seam);
  if (program === null) throw new NotSent('transcription is off: it starts a program of yours, and none is named. Run `emberdoor graph tools find`, or set graph.tools.whisper in your local settings');
  const name = model ?? readLayers(root, seam).value('graph.transcriptionModel').value;
  if (typeof name !== 'string' || !name || name.startsWith('-')) throw new NotSent('name the model with --model: none is chosen for you');
  const full = path.resolve(root, file);
  if (!fs.existsSync(full)) throw new NotSent(`${file} is not there`);
  needsState(root);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-transcript-'));
  try {
    const args = [full, '--model', name, '--output_format', 'txt', '--output_dir', dir];
    out(`runs: ${shown(program, args)}`);
    out('the file stays on this machine; the program may download the model when it does not have it');
    const { yes, why } = await (seam.ask ?? askPerson)('Start it?');
    if (!yes) throw new NotSent(`nothing was started: ${why ?? 'the answer was no'}`);
    start(root, program, args, { seam, show: true });
    const made = path.join(dir, `${path.basename(file, path.extname(file))}.txt`);
    if (!fs.existsSync(made)) throw new NotSent('the program wrote no text');
    out(`kept ${saveSource(root, `${slug(path.basename(file))}.txt`, fs.readFileSync(made))}. A machine wrote it down: check a sentence before you quote it`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return 0;
}

/** Tools that can be installed with pip: the name of the package, read on https://pypi.org/project/openai-whisper/ . */
const PACKAGES = Object.freeze({ whisper: 'openai-whisper' });
export async function install(root, [, name], options, { out, seam }) {
  if (!Object.hasOwn(PACKAGES, name ?? '')) throw new NotSent(`install knows ${Object.keys(PACKAGES).join(', ')}; install any other program yourself and run: tools find`);
  const conf = setting(root, 'install', seam);
  const to = destination(conf.to, ['https:']);
  const force = options['break-system-packages'] === true;
  const program = chosen(root, 'python3', seam) ?? 'python3';
  const args = ['-m', 'pip', 'install', '--user', '--index-url', `${to.origin}/simple`, ...(force ? ['--break-system-packages'] : []), PACKAGES[name]];
  await authorise({ root, id: 'install', to: to.origin, sends: `the name of the package ${PACKAGES[name]}`, details: [`runs: ${shown(program, args)}`], out, seam });
  if (force) {
    const { yes, why } = await (seam.ask ?? askPerson)('This also overrides the protection of the Python your system uses, and can break programs that need it. Override it?');
    if (!yes) throw new NotSent(`nothing was installed: ${why ?? 'the answer was no'}`);
  }
  start(root, program, args, { seam, show: true });
  out(`installed ${PACKAGES[name]}. Next: emberdoor graph tools find`);
  return 0;
}
