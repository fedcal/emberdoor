/**
 * `foundry register`: the commands over lib/registers.mjs. Exit codes: 0 the rows keep every rule,
 * 1 findings, 2 could not measure (see that module). `list`, `show` and `example` answer 0 or 2.
 */

import fs from 'node:fs';
import path from 'node:path';

import { paths } from './foundry.mjs';
import { ID } from './register-description.mjs';
import { checkRegister, loadDescriptions, rowsFile } from './registers.mjs';
import { noticesFor } from './reserved-acts.mjs';

const USAGE = `usage: foundry register list [--json]
       foundry register show <id>
       foundry register example <id> [--csv]
       foundry register check [<id>] [--file <path>] [--on YYYY-MM-DD] [--json]
       every command takes --plugins-dir <dir>
exit 0 the rows keep every rule | 1 findings | 2 could not measure`;

function parse(args) {
  const o = { json: false, csv: false, pluginsDir: null, file: null, on: undefined, rest: [], error: null };
  const values = { '--plugins-dir': 'pluginsDir', '--file': 'file', '--on': 'on' };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--json' || a === '--csv') o[a.slice(2)] = true;
    else if (values[a]) {
      if (args[i + 1] === undefined || args[i + 1].startsWith('--')) o.error = `${a} needs a value`;
      else { i += 1; o[values[a]] = args[i]; }
    } else if (a.startsWith('--')) o.error = `unknown option ${a}`;
    else o.rest.push(a);
  }
  if (o.rest.length > 2) o.error = `unexpected argument ${o.rest[2]}`;
  return o;
}

function describe(d) {
  const kind = (s) => (s.type === 'choice' ? s.values.join(' | ') : s.type === 'list' ? `list of ${kind(s.of)}` : s.type === 'ref' ? `a row of ${s.to}` : s.type);
  return [
    `${d.title} (${d.id})`, d.purpose, '', 'Fields',
    ...Object.entries(d.fields).map(([n, s]) => `  ${n}${s.required ? ' (required)' : ''}: ${s.about} [${kind(s)}]`),
    '  id (required), notes: in every register', '', 'Rules',
    ...d.rules.map((r) => `  ${r.id}: ${r.why}`),
    ...(d.settings ? ['', 'You choose', ...Object.values(d.settings).map((s) => `  ${s.key}: ${s.ask}`)] : []),
    '', d.boundary, ...noticesFor(d.regulated).map((n) => `Notice: ${n}`),
  ].join('\n');
}

const cell = (v) => (/[",;\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

/** The header and the example rows as a spreadsheet reads them. */
function toCsv(d) {
  const flat = d.example.map((row) => Object.fromEntries(Object.entries(row).flatMap(([k, v]) => {
    if (Array.isArray(v)) return [[k, v.join(';')]];
    return typeof v === 'object' ? Object.entries(v).map(([p, x]) => [`${k}.${p}`, String(x)]) : [[k, String(v)]];
  })));
  const parts = { source: ['title', 'url', 'checkedOn'] };
  const used = new Set(flat.flatMap(Object.keys));
  const names = ['id', ...Object.entries(d.fields).flatMap(([n, s]) => {
    const inUse = [...used].filter((u) => u === n || u.startsWith(`${n}.`));
    return inUse.length ? inUse : (parts[s.type] ?? ['']).map((p) => (p ? `${n}.${p}` : n));
  }), 'notes'];
  return [names, ...flat.map((r) => names.map((n) => r[n] ?? ''))].map((r) => r.map(cell).join(',')).join('\n');
}

/** Registers this project keeps: every <id>.json or <id>.csv in .foundry/registers. */
function kept(root) {
  let names = [];
  try { names = fs.readdirSync(path.join(paths(root).base, 'registers')); } catch { return []; }
  return [...new Set(names.filter((n) => /\.(json|csv)$/.test(n)).map((n) => n.replace(/\.(json|csv)$/, '')))].filter((n) => ID.test(n)).sort();
}

function render(r) {
  const out = r.findings.map((f) => {
    const at = f.line ? `:${f.line}` : f.row ? ` row ${f.row}` : '';
    return `${r.file}${at}  ${f.id ?? '(whole register)'}  ${f.field ?? ''}  ${f.rule}: ${f.message}${f.why ? `. ${f.why}` : ''}`;
  });
  out.push(...r.unmeasured.map((u) => `could not measure: ${u}`));
  const verdict = ['every rule holds', 'there is something to look at', 'COULD NOT MEASURE, this is not a pass'][r.code];
  out.push(`${r.id}: ${r.rows} row${r.rows === 1 ? '' : 's'}, ${r.findings.length} finding${r.findings.length === 1 ? '' : 's'} -> ${verdict}`);
  if (r.d) out.push(r.d.boundary, ...noticesFor(r.d.regulated).map((n) => `Notice: ${n}`));
  return out.join('\n');
}

/** Run a subcommand and return its exit code. `out` and `errOut` take one string each. */
export function registerCommand(args, { root, out = console.log, errOut = console.error } = {}) {
  const o = parse(args);
  const [sub = 'list', id] = o.rest;
  if (o.error || !['list', 'show', 'example', 'check'].includes(sub) || (!id && ['show', 'example'].includes(sub))) {
    errOut(o.error ? `${o.error}\n${USAGE}` : USAGE);
    return 2;
  }
  const loaded = loadDescriptions({ root, ...(o.pluginsDir ? { pluginsDir: path.resolve(o.pluginsDir), enabled: null } : {}) });
  if (sub === 'list') {
    const rows = [...loaded.registers.values()].map(({ d, plugin }) => ({ id: d.id, title: d.title, plugin, kept: !rowsFile(root, d.id).missing }));
    if (o.json) out(JSON.stringify({ registers: rows, problems: loaded.problems }, null, 2));
    else {
      for (const r of rows) out(`${r.kept ? 'kept ' : '     '}${r.id.padEnd(26)} ${r.title}  (${r.plugin})`);
      for (const p of loaded.problems) out(`not loaded: ${p.file}: ${p.message}`);
      if (!rows.length) out('no enabled plugin describes a register');
    }
    return loaded.problems.length || !rows.length ? 2 : 0;
  }
  if (sub !== 'check') {
    const entry = loaded.registers.get(id);
    if (!entry) { errOut(checkRegister(id, { root, loaded }).unmeasured[0]); return 2; }
    out(sub === 'show' ? describe(entry.d) : o.csv ? toCsv(entry.d) : JSON.stringify({ register: id, rows: entry.d.example }, null, 2));
    return 0;
  }
  if (o.file && !id) { errOut('--file needs the id of a register'); return 2; }
  const ids = id ? [id] : kept(root);
  if (!ids.length) { errOut('could not measure: this project keeps no register in .foundry/registers'); return 2; }
  const results = ids.map((x) => checkRegister(x, { root, on: o.on, file: o.file, loaded }));
  if (o.json) out(JSON.stringify(results.map(({ d, ...r }) => ({ ...r, boundary: d?.boundary ?? null, notices: noticesFor(d?.regulated) })), null, 2));
  else out(results.map(render).join('\n\n'));
  return Math.max(...results.map((r) => r.code));
}
