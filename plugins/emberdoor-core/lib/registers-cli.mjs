/**
 * `emberdoor register`: the commands over lib/registers.mjs. Exit codes: 0 the rows keep every rule,
 * 1 findings, 2 could not measure (see that module). `list`, `show` and `example` answer 0 or 2.
 */

import path from 'node:path';

import { keptRegisters } from './register-rows.mjs';
import { brief, isObject, printJson } from './register-values.mjs';
import { checkRegister, loadDescriptions, rowsFile, today } from './registers.mjs';
import { noticesFor } from './reserved-acts.mjs';
import { visibleLine } from './printable.mjs';

const USAGE = `usage: emberdoor register list [--json]
       emberdoor register show <id>
       emberdoor register example <id> [--csv]
       emberdoor register check [<id>] [--file <path>] [--on YYYY-MM-DD] [--json]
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

const cell = (v) => (/[",;\n\r]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
/** Text a spreadsheet would run as a formula gets a quote in front, which the spreadsheet does not show. */
const written = (v) => (typeof v === 'string' && /^[=+@\t\r-]/.test(v) ? `'${v}` : String(v));

/** The header and the example rows as a spreadsheet reads them, or null when cells cannot hold them. */
function toCsv(d) {
  const lists = d.example.flatMap((row) => Object.values(row)).filter(Array.isArray).flat();
  if (lists.some((v) => isObject(v) || String(v).includes(';'))) return null;
  const flat = d.example.map((row) => Object.fromEntries(Object.entries(row).flatMap(([k, v]) => {
    if (Array.isArray(v)) return [[k, written(v.join(';'))]];
    return isObject(v) ? Object.entries(v).map(([p, x]) => [`${k}.${p}`, written(x)]) : [[k, written(v)]];
  })));
  const parts = { source: ['title', 'url', 'checkedOn'] };
  const used = new Set(flat.flatMap(Object.keys));
  const names = ['id', ...Object.entries(d.fields).flatMap(([n, s]) => {
    const inUse = [...used].filter((u) => u === n || u.startsWith(`${n}.`));
    return inUse.length ? inUse : (parts[s.type] ?? ['']).map((p) => (p ? `${n}.${p}` : n));
  }), 'notes'];
  return [names, ...flat.map((r) => names.map((n) => r[n] ?? ''))].map((r) => r.map(cell).join(',')).join('\n');
}

function render(r) {
  const out = r.findings.map((f) => {
    const at = f.line ? `:${f.line}` : f.row ? ` row ${f.row}` : '';
    return `${r.file}${at}  ${f.id ?? '(whole register)'}  ${f.field ?? ''}  ${f.rule}: ${f.message}${f.why ? `. ${f.why}` : ''}`;
  });
  out.push(...r.unmeasured.map((u) => `could not measure: ${u}`));
  if (r.on && r.on !== today()) out.push(`judged as if it were ${r.on}, not today`);
  if (r.emptyBecause) out.push(`empty because: ${r.emptyBecause}`);
  const verdict = ['every rule holds', 'there is something to look at', 'COULD NOT MEASURE, this is not a pass'][r.code]
    + (r.code === 1 && r.unmeasured.length ? '; something was not measured, see above' : '');
  out.push(`${r.id}: ${r.rows} row${r.rows === 1 ? '' : 's'}, ${r.findings.length} finding${r.findings.length === 1 ? '' : 's'} -> ${verdict}`);
  if (r.d) out.push(r.d.boundary, ...noticesFor(r.d.regulated).map((n) => `Notice: ${n}`));
  return out.join('\n');
}

/** Run a subcommand and return its exit code. `out` and `errOut` take one string each. */
export function registerCommand(args, { root, out = console.log, errOut = console.error } = {}) {
  const o = parse(args);
  const [sub = 'list', id] = o.rest;
  if (o.error || !['list', 'show', 'example', 'check'].includes(sub) || (!id && ['show', 'example'].includes(sub))) {
    errOut(o.error ? `${visibleLine(o.error)}\n${USAGE}` : USAGE);
    return 2;
  }
  const loaded = loadDescriptions({ root, ...(o.pluginsDir ? { pluginsDir: path.resolve(o.pluginsDir), enabled: null } : {}) });
  if (sub === 'list') {
    const rows = [...loaded.registers.values()].map(({ d, plugin }) => ({ id: d.id, title: d.title, plugin, kept: !rowsFile(root, d.id).missing }));
    if (o.json) out(printJson({ registers: rows, problems: loaded.problems }));
    else {
      for (const r of rows) out(`${r.kept ? 'kept ' : '     '}${r.id.padEnd(26)} ${r.title}  (${r.plugin})`);
      for (const p of loaded.problems) out(`not loaded: ${brief(p.file)}: ${p.message}`);
      if (!rows.length) out('no enabled plugin describes a register');
    }
    return loaded.problems.length || !rows.length ? 2 : 0;
  }
  if (sub !== 'check') {
    const entry = loaded.registers.get(id);
    if (!entry) { errOut(checkRegister(id, { root, loaded }).unmeasured[0]); return 2; }
    const text = sub === 'show' ? describe(entry.d) : o.csv ? toCsv(entry.d) : printJson({ register: id, rows: entry.d.example });
    if (text === null) { errOut(`the rows of ${id} hold lists that a spreadsheet cell cannot: keep this register as JSON`); return 2; }
    out(text);
    return 0;
  }
  if (o.file && !id) { errOut('--file needs the id of a register'); return 2; }
  const { ids, strange } = id ? { ids: [id], strange: [] } : keptRegisters(root);
  if (!ids.length && !strange.length) { errOut('could not measure: this project keeps no register in .emberdoor/registers'); return 2; }
  const results = [
    ...ids.map((x) => checkRegister(x, { root, on: o.on, realDay: today(), file: o.file, loaded })),
    ...strange.map(({ name, message }) => ({ id: brief(name), code: 2, on: null, rows: 0, findings: [], unmeasured: [`${brief(name)} ${message}`], file: null, d: null })),
  ];
  if (o.json) out(printJson(results.map(({ d, ...r }) => ({ ...r, boundary: d?.boundary ?? null, notices: noticesFor(d?.regulated) }))));
  else out(results.map(render).join('\n\n'));
  return [1, 2].find((c) => results.some((r) => r.code === c)) ?? 0;
}
