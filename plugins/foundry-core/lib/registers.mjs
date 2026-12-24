/**
 * Registers with a check: one engine for every department (ROADMAP §5.15). Node standard library only.
 *
 * A plugin ships a DESCRIPTION, registers/<id>.json: fields, rules, an example. A project keeps the
 * ROWS, .foundry/registers/<id>.json or <id>.csv. Neither contains code.
 *
 *   loadDescriptions({ root, pluginsDir, enabled })   { registers: Map id -> { d, plugin, file }, problems }
 *   readRows(file, d)                                 { rows, lines, emptyBecause } or { error }
 *   checkRows(d, rows, opts)                          { code, findings, unmeasured, rows }. Touches the
 *                                                     disk only to see the files a row names.
 *   checkExample(d)                                   the example rows, with no file system question
 *   checkRegister(id, opts)                           load, read and check one register of a project
 *
 * CODES: 0 the rows keep every rule · 1 findings · 2 could not measure. 2 wins over 1, and the
 * findings are still returned: an incomplete answer is never reported as a complete one.
 */

import fs from 'node:fs';
import path from 'node:path';

import { matchFiles, confineTarget } from './check-kinds.mjs';
import { config, paths } from './foundry.mjs';
import { parseCsv } from './parse/index.mjs';
import { defaultPluginsDir, enabledPluginNames, pluginRoots } from './plugins.mjs';
import { BUILT_IN, descriptionProblems } from './register-description.mjs';
import { DAY_MS, compare, instant, isDate, isFilled, isObject, isPast, matches, normal, show, valueProblems } from './register-values.mjs';
import { actIds } from './reserved-acts.mjs';

const HOUR_MS = 3_600_000;
const strip = (s) => s.replace(/^\uFEFF/, '');
const pad = (n) => String(n).padStart(2, '0');
/** Today where the person is, not in UTC: at half past midnight in Rome, today is already today. */
export const today = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

/* ---------------------------------------------------------- descriptions */

export function loadDescriptions({ root = process.cwd(), pluginsDir = defaultPluginsDir(), enabled = enabledPluginNames({ root }) } = {}) {
  const registers = new Map();
  const problems = [];
  const agents = new Set();
  const acts = actIds();
  for (const p of pluginRoots(pluginsDir)) {
    if (enabled !== null && !enabled.has(p.name)) continue;
    for (const f of list(path.join(p.root, 'agents'), '.md')) agents.add(f.slice(0, -3));
    for (const name of list(path.join(p.root, 'registers'), '.json')) {
      const file = path.join(p.root, 'registers', name);
      let d;
      try { d = JSON.parse(strip(fs.readFileSync(file, 'utf8'))); } catch (e) { problems.push({ file, message: `cannot be read: ${e.message}` }); continue; }
      const found = descriptionProblems(d, { acts });
      if (!found.length && `${d.id}.json` !== name) found.push(`its id is "${d.id}", so the file must be named ${d.id}.json`);
      if (!found.length && registers.has(d.id)) found.push(`the id "${d.id}" is already used by ${registers.get(d.id).plugin}`);
      if (found.length) problems.push(...found.map((message) => ({ file, id: name.slice(0, -5), message })));
      else registers.set(d.id, { d, plugin: p.name, file });
    }
  }
  return { registers, problems, agents };
}

function list(dir, ext) {
  try { return fs.readdirSync(dir).filter((f) => f.endsWith(ext)).sort(); } catch { return []; }
}

/* ------------------------------------------------------------------ rows */

/** The line each element of the top-level "rows" array starts on. */
function rowLines(text) {
  const lines = [];
  let line = 1;
  let depth = 0;
  let inRows = false;
  let key = null;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '\n') line += 1;
    else if (c === '"') {
      const from = i;
      for (i += 1; text[i] !== '"'; i += 1) if (text[i] === '\\') i += 1;
      if (depth === 1) key = text.slice(from + 1, i);
    } else if (c === '{' || c === '[') {
      if (inRows && depth === 2) lines.push(line);
      if (depth === 1) inRows = c === '[' && key === 'rows';
      depth += 1;
    } else if (c === '}' || c === ']') depth -= 1;
  }
  return lines;
}

/** A spreadsheet cell as the value its field expects. What does not fit stays text and is reported. */
function fromCell(cell, spec, comma) {
  const s = cell.trim();
  if (s === '') return undefined;
  if (spec?.type === 'number' && (comma ? /^-?\d+([.,]\d+)?$/ : /^-?\d+(\.\d+)?$/).test(s)) return Number(s.replace(',', '.'));
  if (spec?.type === 'boolean' && /^(true|false)$/i.test(s)) return s.toLowerCase() === 'true';
  if (spec?.type === 'list') return s.split(';').map((x) => fromCell(x, spec.of, comma)).filter((x) => x !== undefined);
  return s;
}

function rowsFromCsv(text, d) {
  // A spreadsheet set to a European language separates cells with ";" and writes 3,5 for 3.5.
  const head = text.split(/\r?\n|\r/, 1)[0];
  const comma = !head.includes(',') && head.includes(';');
  const parsed = parseCsv(text, { header: true, delimiter: comma ? ';' : ',' });
  if (!parsed.ok) return { error: `${parsed.reason}: ${parsed.detail ?? ''}${parsed.line ? ` (row ${parsed.line})` : ''}` };
  const names = parsed.header.map((h) => h.trim());
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice !== undefined) return { error: `two columns are named ${show(twice)}` };
  const known = { ...BUILT_IN, ...d.fields };
  const rows = [];
  const lines = [];
  // The file line is only known when no cell holds a line break; otherwise the row number is enough.
  const plain = text.replace(/(\r?\n|\r)$/, '').split(/\r?\n|\r/).length === parsed.value.length + 1;
  parsed.value.forEach((rec, i) => {
    const row = {};
    for (const [name, cell] of Object.entries(rec)) {
      const [field, part] = [name.trim().split('.')[0], name.trim().split('.').slice(1).join('.')];
      const value = fromCell(cell, part ? null : known[field], comma);
      if (value === undefined) continue;
      if (part) row[field] = { ...row[field], [part]: value };
      else row[field] = value;
    }
    if (!Object.keys(row).length) return; // a blank line at the end of a spreadsheet
    rows.push(row);
    lines.push(plain ? i + 2 : null);
  });
  return { rows, lines, emptyBecause: null };
}

export function readRows(file, d) {
  let text;
  try { text = strip(fs.readFileSync(file, 'utf8')); } catch (e) { return { error: `cannot be read (${e.code ?? e.message})` }; }
  if (/\.csv$/i.test(file)) return rowsFromCsv(text, d);
  let doc;
  try { doc = JSON.parse(text); } catch (e) { return { error: `is not valid JSON: ${e.message}` }; }
  if (!isObject(doc) || doc.register !== d.id) return { error: `must be an object with "register": "${d.id}"` };
  const extra = Object.keys(doc).filter((k) => !['register', 'rows', 'emptyBecause'].includes(k));
  if (extra.length) return { error: `does not know ${extra.map(show).join(', ')}` };
  if (!Array.isArray(doc.rows) || !doc.rows.every(isObject)) return { error: '"rows" must be a list of objects' };
  return { rows: doc.rows, lines: rowLines(text), emptyBecause: isFilled(doc.emptyBecause) ? String(doc.emptyBecause) : null };
}

/** Where a project keeps a register. { file } or { error }. */
export function rowsFile(root, id) {
  const dir = path.join(paths(root).base, 'registers');
  const found = ['json', 'csv'].map((e) => path.join(dir, `${id}.${e}`)).filter((f) => fs.existsSync(f));
  if (found.length > 1) return { error: `both ${id}.json and ${id}.csv exist: keep one, so that they cannot disagree` };
  return found.length ? { file: found[0] } : { missing: true, error: `this project does not keep it yet (.foundry/registers/${id}.json or .csv)` };
}

/* ----------------------------------------------------------------- rules */

const keyOf = (row, fields, known) => JSON.stringify(fields.map((f) => {
  const v = row[f];
  return Array.isArray(v) ? v.map((x) => normal(x, known[f]?.of)) : normal(v, known[f]) ?? null;
}));
const named = (row, fields) => fields.map((f) => `${f} ${show(row[f])}`).join(', ');

function groups(rows, by, known) {
  const out = new Map();
  for (const r of rows) {
    const k = keyOf(r.row, by, known);
    out.set(k, [...(out.get(k) ?? []), r]);
  }
  return [...out.values()];
}

/** Each kind returns [{ r?, field?, message }]; a null row is a finding on the register as a whole. */
const RULES = {
  need: (rule, c) => c.hit.flatMap((r) => rule.fields.filter((f) => !isFilled(r.row[f])).map((field) => ({ r, field, message: 'is empty' }))),
  forbid: (rule, c) => c.hit.map((r) => ({ r, field: Object.keys(rule.when)[0], message: named(r.row, Object.keys(rule.when)) })),
  due: (rule, c) => c.hit.filter((r) => isPast(r.row[rule.field], c.on)).map((r) => {
    const days = Math.ceil((instant(c.on) - instant(r.row[rule.field])) / DAY_MS);
    return { r, field: rule.field, message: `${r.row[rule.field]}, ${days} day${days === 1 ? '' : 's'} ago` };
  }),
  age: (rule, c) => {
    const [size, end] = rule.unit === 'hours' ? [HOUR_MS, c.now] : [DAY_MS, instant(c.on)];
    return c.hit.flatMap((r) => {
      const t = instant(r.row[rule.field]);
      const age = t === null ? null : (end - t) / size;
      return age !== null && age > c.val(rule.max) ? [{ r, field: rule.field, message: `${Math.floor(age)} ${rule.unit} old, the limit is ${c.val(rule.max)}` }] : [];
    });
  },
  compare: (rule, c) => c.hit.flatMap((r) => {
    const spec = c.known[rule.field];
    const [a, b] = [normal(r.row[rule.field], spec), normal(rule.than?.field ? r.row[rule.than.field] : c.val(rule.than), spec)];
    if (!isFilled(a) || !isFilled(b) || compare(a, rule.is, b) !== false) return [];
    return [{ r, field: rule.field, message: `${show(r.row[rule.field])} must be ${rule.is} ${rule.than?.field ? `${rule.than.field} ${show(r.row[rule.than.field])}` : show(b)}` }];
  }),
  unique: (rule, c) => groups(c.hit.filter((r) => rule.fields.every((f) => isFilled(r.row[f]))), rule.fields, c.known)
    .flatMap(([first, ...more]) => more.map((r) => ({ r, field: rule.fields[0], message: `${named(r.row, rule.fields)} is already in row ${first.label}` }))),
  agree: (rule, c) => groups(c.hit, rule.by, c.known).flatMap(([first, ...more]) => more
    .filter((r) => keyOf(r.row, rule.fields, c.known) !== keyOf(first.row, rule.fields, c.known))
    .map((r) => ({ r, field: rule.fields[0], message: `${named(r.row, rule.fields)}, but row ${first.label} says ${named(first.row, rule.fields)}` }))),
  count: (rule, c) => (rule.by ? groups(c.rows, rule.by, c.known) : [c.rows]).flatMap((g) => {
    const n = g.filter((r) => c.hit.includes(r)).length;
    const [min, max] = [c.val(rule.min) ?? 0, c.val(rule.max) ?? Infinity];
    if (n >= min && n <= max) return [];
    const where = rule.by ? `${named(g[0].row, rule.by)}: ` : '';
    return [{ r: rule.by ? g[0] : null, field: rule.by?.[0], message: `${where}${n} found, ${n < min ? `at least ${min}` : `at most ${max}`} expected` }];
  }),
  total: (rule, c) => (rule.by ? groups(c.hit, rule.by, c.known) : [c.hit]).flatMap((g) => {
    const sum = Math.round(g.reduce((s, r) => s + (typeof r.row[rule.field] === 'number' ? r.row[rule.field] : 0), 0) * 1e6) / 1e6;
    if (compare(sum, rule.is, c.val(rule.than)) !== false) return [];
    return [{ r: rule.by ? g[0] : null, field: rule.field, message: `${rule.by ? `${named(g[0].row, rule.by)}: ` : ''}the sum is ${sum}, it must be ${rule.is} ${c.val(rule.than)}` }];
  }),
  covered: (rule, c) => {
    const names = new Set(c.rows.flatMap((r) => [].concat(r.row[rule.field] ?? [])).map((v) => normal(v)));
    return c.others[rule.register].filter((o) => matches(rule.when, o, c.on) && !names.has(normal(o.id)))
      .map((o) => ({ r: null, field: rule.field, message: `no row names ${show(o.id)} of the register ${rule.register}` }));
  },
  files: (rule, c) => {
    const rowsPaths = c.rows.flatMap((r) => [].concat(r.row[rule.field] ?? [])).map((v) => confineTarget(isObject(v) ? v.path : v)).filter(Boolean);
    const found = c.val(rule.match).map((g) => matchFiles(c.root, confineTarget(g) ?? ''));
    if (found.some((m) => m.overflow)) return { unmeasured: 'there are too many files to look through: use narrower globs' };
    const all = [...new Set(found.flatMap((m) => m.files))];
    if (!all.length) return { unmeasured: `no file matches ${c.val(rule.match).join(', ')}, so nothing was compared` };
    return all.filter((f) => !rowsPaths.some((p) => f === p || f.startsWith(`${p}/`))).map((f) => ({ r: null, field: rule.field, message: `${f} has no row` }));
  },
};

/** The names of the settings a rule reads. */
const settingsOf = (rule) => ['max', 'min', 'than', 'match'].map((k) => rule[k]?.setting).filter(Boolean);
const fits = (v, type) => (type === 'list' ? Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string') : typeof v === (type === 'text' ? 'string' : type));

/**
 * Check rows against a description that descriptionProblems() accepts.
 * opts: on, now, root, settings { name: value }, others { registerId: rows[] }, agents Set of agent
 * names, lines[], emptyBecause, and `files: false` to ask the file system nothing.
 */
export function checkRows(d, rows, opts = {}) {
  const { on = today(), root = process.cwd(), settings = {}, others = {}, agents = new Set(), lines = [], files = true } = opts;
  const now = opts.now ?? (opts.on ? instant(on) + DAY_MS : Date.now());
  const known = { ...BUILT_IN, ...d.fields };
  const findings = [];
  const unmeasured = [];
  const wrapped = rows.map((row, i) => ({ row, n: i + 1, line: lines[i] ?? null, label: isFilled(row.id) ? String(row.id) : `number ${i + 1}` }));
  const add = (r, field, rule, message, why) => findings.push({
    row: r?.n ?? null, line: r?.line ?? null, id: r ? r.label : null, field: field ?? null, rule, message, ...(why ? { why } : {}),
  });

  if (!rows.length && !opts.emptyBecause) unmeasured.push('the register has no rows, and does not say why (emptyBecause)');
  const own = { ...others, [d.id]: rows };
  const missing = new Set();
  const hasOther = (id) => {
    if (own[id]) return true;
    if (!missing.has(id)) { missing.add(id); unmeasured.push(`it points at the register "${id}", which could not be read`); }
    return false;
  };

  const seen = new Map();
  for (const r of wrapped) {
    const id = normal(r.row.id);
    if (isFilled(id)) {
      if (seen.has(id)) add(r, 'id', 'duplicate-id', `is already used by row number ${seen.get(id)}`);
      else seen.set(id, r.n);
    }
    for (const f of Object.keys(r.row)) if (!Object.hasOwn(known, f)) add(r, f, 'unknown-field', 'is not a field of this register');
    for (const [f, spec] of Object.entries(known)) {
      const v = r.row[f];
      if (!isFilled(v)) { if (spec.required) add(r, f, 'missing-field', `is empty: ${spec.about}`); continue; }
      const found = valueProblems(spec, v, { on, root, files });
      for (const p of found) add(r, f, p.rule, p.message);
      if (found.length) continue;
      const one = spec.type === 'list' ? spec.of : spec;
      for (const x of [].concat(v)) {
        if (one.type === 'person' && agents.has(x.trim())) add(r, f, 'not-a-person', `${show(x)} is the name of an agent`);
        if (one.type === 'ref' && hasOther(one.to) && !own[one.to].some((o) => normal(o.id) === normal(x))) add(r, f, 'unknown-reference', `${show(x)} is not in the register ${one.to}`);
      }
    }
  }

  const unset = new Set();
  for (const rule of d.rules) {
    const absent = settingsOf(rule).filter((s) => !fits(settings[s], d.settings[s].type));
    for (const s of absent) if (!unset.has(s)) { unset.add(s); unmeasured.push(`${d.settings[s].ask} (set ${d.settings[s].key} in .foundry/config.json)`); }
    if (absent.length || (rule.kind === 'covered' && !hasOther(rule.register)) || (rule.kind === 'files' && !files)) continue;
    const ctx = {
      rows: wrapped, on, now, root, known, others: own, val: (v) => (isObject(v) ? settings[v.setting] : v),
      hit: rule.kind === 'covered' ? [] : wrapped.filter((r) => matches(rule.when, r.row, on)),
    };
    const found = RULES[rule.kind](rule, ctx);
    if (found.unmeasured) { unmeasured.push(found.unmeasured); continue; }
    for (const f of found) add(f.r, f.field, rule.id, f.message, rule.why);
  }
  findings.sort((a, b) => (a.row ?? Infinity) - (b.row ?? Infinity) || 0);
  return { code: unmeasured.length ? 2 : findings.length ? 1 : 0, rows: rows.length, findings, unmeasured };
}

/** The example keeps its rules. Files, other registers and unset limits are not asked about. */
export function checkExample(d) {
  return checkRows(d, d.example, { on: d.exampleOn ?? today(), files: false }).findings;
}

/* --------------------------------------------------------------- project */

const dig = (o, key) => key.split('.').reduce((cur, k) => (isObject(cur) && Object.hasOwn(cur, k) ? cur[k] : undefined), o);

/** Load, read and check one register of a project. */
export function checkRegister(id, { root = process.cwd(), on, file = null, loaded = loadDescriptions({ root }) } = {}) {
  const entry = loaded.registers.get(id);
  const fail = (message) => ({ id, code: 2, rows: 0, findings: [], unmeasured: [message], file: null, d: entry?.d ?? null });
  if (!entry) {
    const why = loaded.problems.filter((p) => p.id === id).map((p) => p.message);
    return fail(why.length ? `its description cannot be used: ${why.join('; ')}` : `no enabled plugin describes a register "${id}" (see foundry register list)`);
  }
  if (on !== undefined && !isDate(on)) return fail(`--on must be a real day as YYYY-MM-DD, got ${show(on)}`);
  const { d } = entry;
  const at = file ? { file: path.resolve(root, file) } : rowsFile(root, id);
  if (at.error) return fail(at.error);
  const read = readRows(at.file, d);
  const shown = path.relative(root, at.file).split(path.sep).join('/');
  if (read.error) return { ...fail(`${shown} ${read.error}`), file: shown };
  const wanted = new Set([
    ...Object.values(d.fields).map((s) => (s.type === 'list' ? s.of : s)).filter((s) => s.type === 'ref').map((s) => s.to),
    ...d.rules.filter((r) => r.kind === 'covered').map((r) => r.register),
  ]);
  const others = {};
  for (const other of wanted) {
    const target = other === id ? null : loaded.registers.get(other);
    const place = target ? rowsFile(root, other) : {};
    const got = place.file ? readRows(place.file, target.d) : {};
    if (got.rows) others[other] = got.rows;
  }
  const cfg = config(root);
  const settings = Object.fromEntries(Object.entries(d.settings ?? {}).map(([name, s]) => [name, dig(cfg, s.key)]));
  const r = checkRows(d, read.rows, { on, root, settings, others, agents: loaded.agents, lines: read.lines, emptyBecause: read.emptyBecause });
  return { id, file: shown, d, ...r };
}
