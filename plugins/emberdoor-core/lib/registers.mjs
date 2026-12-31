/**
 * Registers with a check: one engine for every department (ROADMAP §5.15). Node standard library only.
 *
 * A plugin ships a DESCRIPTION, registers/<id>.json: fields, rules, an example. A project keeps the
 * ROWS, .emberdoor/registers/<id>.json or <id>.csv. Neither contains code.
 *
 *   loadDescriptions({ root, pluginsDir, enabled })   { registers: Map id -> { d, plugin, file }, problems }
 *   checkRows(d, rows, opts)                          { code, on, findings, unmeasured, rows }. Touches
 *                                                     the disk only to see the files a row names.
 *   checkExample(d)                                   the example rows, with no file system question
 *   checkRegister(id, opts)                           load, read and check one register of a project
 *
 * CODES: 0 the rows keep every rule · 1 findings · 2 could not measure. 2 wins over 1, and the
 * findings are still returned: an incomplete answer is never reported as a complete one.
 */

import fs from 'node:fs';
import path from 'node:path';

import { MAX_WALK, confineTarget, matchFiles } from './check-kinds.mjs';
import { config } from './emberdoor.mjs';
import { defaultPluginsDir, enabledPluginNames, pluginRoots } from './plugins.mjs';
import { readText, why } from './read-whole.mjs';
import { BUILT_IN, descriptionProblems, linkProblems } from './register-description.mjs';
import { parseJson, readRows, rowsFile, strip } from './register-rows.mjs';
import { DAY_MS, agentSlug, brief, compare, instant, isDate, isFilled, isObject, isPast, matches, normal, samePath, show, valueProblems } from './register-values.mjs';
import { actIds } from './reserved-acts.mjs';

export { readRows, rowsFile };

const HOUR_MS = 3_600_000;
const pad = (n) => String(n).padStart(2, '0');
/** Today where the person is, not in UTC: at half past midnight in Rome, today is already today. */
export const today = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

/* ---------------------------------------------------------- descriptions */

/** The names of the agents of every installed plugin and of the project: none of them is a person. */
export function agentNames({ root = process.cwd(), pluginsDir = defaultPluginsDir() } = {}) {
  const problems = [];
  const dirs = [...pluginRoots(pluginsDir).map((p) => path.join(p.root, 'agents')), path.join(root, '.claude', 'agents')];
  const names = dirs.flatMap((dir) => list(dir, '.md', problems)).map((f) => agentSlug(path.basename(f, '.md')));
  return { agents: new Set(names), problems };
}

export function loadDescriptions({ root = process.cwd(), pluginsDir = defaultPluginsDir(), enabled = enabledPluginNames({ root }) } = {}) {
  const named = agentNames({ root, pluginsDir });
  const problems = [...named.problems];
  const found = [];
  const acts = actIds();
  for (const p of pluginRoots(pluginsDir)) {
    if (enabled !== null && !enabled.has(p.name)) continue;
    for (const name of list(path.join(p.root, 'registers'), '.json', problems)) {
      const file = path.join(p.root, 'registers', name);
      const read = readDescription(file, acts);
      if (!read.wrong.length && `${read.d.id}.json` !== name) read.wrong.push(`its id is "${read.d.id}", so the file must be named ${read.d.id}.json`);
      if (read.wrong.length) problems.push(...read.wrong.map((message) => ({ file, id: name.slice(0, -5), message })));
      else found.push({ d: read.d, plugin: p.name, file });
    }
  }
  // Two descriptions of one id can disagree, and choosing one would hide the rules of the other.
  const byId = Map.groupBy(found, (f) => f.d.id);
  const single = new Map([...byId].filter(([, all]) => all.length === 1).map(([id, [only]]) => [id, only]));
  for (const [id, all] of byId) if (all.length > 1) problems.push({ file: all[1].file, id, message: `the id "${id}" is described by ${all.map((f) => f.plugin).join(' and ')}, so none of them is used` });
  const broken = [...single].flatMap(([id, { d, file }]) => linkProblems(d, (other) => single.get(other)?.d).map((message) => ({ file, id, message })));
  problems.push(...broken);
  return { registers: new Map([...single].filter(([id]) => !broken.some((b) => b.id === id))), problems, agents: named.agents, agentProblems: named.problems };
}

function readDescription(file, acts) {
  let text;
  try { text = strip(readText(file)); } catch (e) { return { wrong: [`cannot be read (${why(e)})`] }; }
  const { doc: d, error } = parseJson(text);
  return error ? { wrong: [error] } : { d, wrong: descriptionProblems(d, { acts }) };
}

/** The files of a folder with one ending. A folder that is there and cannot be opened is a problem. */
function list(dir, ext, problems) {
  try { return fs.readdirSync(dir).filter((f) => f.endsWith(ext)).sort(); } catch (e) {
    if (e.code !== 'ENOENT') problems.push({ file: dir, message: `cannot be read (${why(e)})` });
    return [];
  }
}

/* ----------------------------------------------------------------- rules */

const keyOf = (row, fields, known) => JSON.stringify(fields.map((f) => {
  const v = row[f];
  return Array.isArray(v) ? v.map((x) => normal(x, known[f]?.of)) : normal(v, known[f]) ?? null;
}));
const named = (row, fields) => fields.map((f) => `${f} ${show(row[f])}`).join(', ');

function groups(rows, by, known) {
  return [...Map.groupBy(rows, (r) => keyOf(r.row, by, known)).values()];
}

/** The groups a `count` looks at. One whose own key cannot meet `when` (no parent, for "each parent") is not one of them. */
function countable(rule, c) {
  const ofKey = Object.fromEntries(Object.entries(rule.when ?? {}).filter(([field]) => rule.by.includes(field)));
  return groups(c.rows, rule.by, c.known).filter((g) => matches(ofKey, g[0].row, c.on));
}

/** Dates from today to `within` days ahead, both ends included. A date already past is not here: that is `due` alone. */
function soon(rule, c) {
  const perRow = rule.within?.field;
  return c.hit.flatMap((r) => {
    const t = instant(r.row[rule.field]);
    const limit = perRow ? r.row[perRow] : c.val(rule.within);
    if (t === null || typeof limit !== 'number') return [];
    const days = Math.floor((t - instant(c.on)) / DAY_MS);
    if (days < 0 || days > limit) return [];
    return [{ r, field: rule.field, message: `${r.row[rule.field]}, ${days === 0 ? 'today' : `in ${days} day${days === 1 ? '' : 's'}`}` }];
  });
}

/**
 * Each kind returns [{ r?, field?, message }]; a null row is a finding on the register as a whole.
 * An entry { unmeasured } says what could not be compared.
 */
const RULES = {
  need: (rule, c) => c.hit.flatMap((r) => rule.fields.filter((f) => !isFilled(r.row[f])).map((field) => ({ r, field, message: 'is empty' }))),
  forbid: (rule, c) => c.hit.map((r) => ({ r, field: Object.keys(rule.when)[0], message: named(r.row, Object.keys(rule.when)) })),
  due: (rule, c) => (rule.within !== undefined ? soon(rule, c) : c.hit.filter((r) => isPast(r.row[rule.field], c.on)).map((r) => {
    const days = Math.ceil((instant(c.on) - instant(r.row[rule.field])) / DAY_MS);
    return { r, field: rule.field, message: `${r.row[rule.field]}, ${days} day${days === 1 ? '' : 's'} ago` };
  })),
  age: (rule, c) => {
    const [size, end] = rule.unit === 'hours' ? [HOUR_MS, c.now] : [DAY_MS, instant(c.on)];
    return c.hit.flatMap((r) => {
      const t = instant(r.row[rule.field]);
      const age = t === null ? null : (end - t) / size;
      return age !== null && age > c.val(rule.max) ? [{ r, field: rule.field, message: `${Math.floor(age)} ${rule.unit} old, the limit is ${c.val(rule.max)}` }] : [];
    });
  },
  compare: (rule, c) => {
    const spec = c.known[rule.field];
    const other = rule.than?.field;
    const limit = other ? null : normal(c.val(rule.than), spec);
    if (!other && compare(limit, rule.is, limit) === null) return [{ unmeasured: `${rule.field} must be ${rule.is} ${show(limit)}, which is neither a number nor a date` }];
    return c.hit.flatMap((r) => {
      const [a, b] = [normal(r.row[rule.field], spec), other ? normal(r.row[other], spec) : limit];
      if (!isFilled(a) || !isFilled(b)) return [];
      const twin = spec.type === 'path' && other && typeof a === 'string' && typeof b === 'string' && samePath(a, b, c.files === false ? null : c.root);
      if (twin === null) return [{ unmeasured: `row ${r.label}, ${rule.field}: it could not be compared with ${other}` }];
      if (compare(a, rule.is, twin ? a : b) !== false) return [];
      return [{ r, field: rule.field, message: `${show(r.row[rule.field])} must be ${rule.is} ${other ? `${other} ${show(r.row[other])}` : show(b)}` }];
    });
  },
  unique: (rule, c) => groups(c.hit.filter((r) => rule.fields.every((f) => isFilled(r.row[f]))), rule.fields, c.known)
    .flatMap(([first, ...more]) => more.map((r) => ({ r, field: rule.fields[0], message: `${named(r.row, rule.fields)} is already in row ${first.label}` }))),
  agree: (rule, c) => groups(c.hit, rule.by, c.known).flatMap(([first, ...more]) => more
    .filter((r) => keyOf(r.row, rule.fields, c.known) !== keyOf(first.row, rule.fields, c.known))
    .map((r) => ({ r, field: rule.fields[0], message: `${named(r.row, rule.fields)}, but row ${first.label} says ${named(first.row, rule.fields)}` }))),
  count: (rule, c, hit = new Set(c.hit)) => (rule.by ? countable(rule, c) : [c.rows]).flatMap((g) => {
    const n = g.filter((r) => hit.has(r)).length;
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
    const looked = c.val(rule.match).map((g) => ({ g, ...matchFiles(c.root, confineTarget(g) ?? '', { max: c.maxWalk }), inside: Boolean(confineTarget(g)) }));
    const all = [...new Set(looked.flatMap((m) => m.files))];
    const unmeasured = looked.flatMap(({ g, files, unread = [], overflow, inside }) => {
      if (!inside) return [`${show(g)} is not a path inside the project`];
      if (overflow) return [`there are too many files to look through for ${show(g)}: use a narrower glob`];
      if (unread.length) return [`${show(g)} may match more behind ${unread.slice(0, 3).map(show).join(', ')}, which was not opened (a link, or no permission)`];
      return files.length ? [] : [`no file matches ${show(g)}, so it compared nothing`];
    });
    return [
      ...unmeasured.map((u) => ({ unmeasured: u })),
      ...all.filter((f) => !rowsPaths.some((p) => f === p || f.startsWith(`${p}/`))).map((f) => ({ r: null, field: rule.field, message: `${brief(f)} has no row` })),
    ];
  },
};

/** The names of the settings a rule reads. */
const settingsOf = (rule) => ['max', 'min', 'than', 'match', 'within'].map((k) => rule[k]?.setting).filter(Boolean);
const fits = (v, type) => (type === 'list' ? Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string') : typeof v === (type === 'text' ? 'string' : type));

/**
 * Check rows against a description that descriptionProblems() accepts.
 * opts: on, now, root, settings { name: value }, others { registerId: rows[] }, whyNot { registerId:
 * why its rows are not there }, agents Set of agentSlug(name), lines[], emptyBecause, maxWalk, and
 * `files: false` to ask the file system nothing. realDay is the day it really is: the end of a permission
 * is judged on the later of the two, so an `on` in the past brings no ended one back.
 */
export function checkRows(d, rows, opts = {}) {
  const { on = today(), root = process.cwd(), settings = {}, others = {}, whyNot = {}, agents = new Set(), lines = [], files = true, maxWalk = MAX_WALK } = opts;
  const now = opts.now ?? (opts.on ? instant(on) + DAY_MS : Date.now());
  const known = { ...BUILT_IN, ...d.fields };
  const dayFor = (rule) => (rule.permission && opts.realDay > on ? opts.realDay : on);
  const findings = [];
  const advice = [];
  const unmeasured = [];
  const wrapped = rows.map((row, i) => ({ row, n: i + 1, line: lines[i] ?? null, label: isFilled(row.id) ? brief(row.id) : `number ${i + 1}` }));
  const add = (r, field, rule, message, why, to = findings) => to.push({
    row: r?.n ?? null, line: r?.line ?? null, id: r ? r.label : null, field: field ?? null, rule, message, ...(why ? { why } : {}),
  });

  if (!rows.length && !opts.emptyBecause) unmeasured.push('the register has no rows, and does not say why (emptyBecause)');
  const own = { ...others, [d.id]: rows };
  const missing = new Set();
  const hasOther = (id) => {
    if (Object.hasOwn(own, id)) return true;
    if (!missing.has(id)) { missing.add(id); unmeasured.push(`it points at the register "${id}", which ${whyNot[id] ?? 'could not be read'}`); }
    return false;
  };

  const ids = new Map();
  const idsOf = (id) => {
    if (!ids.has(id)) ids.set(id, new Set(own[id].map((o) => normal(o.id))));
    return ids.get(id);
  };

  /** A source with no address or no day it was read is no source: a condition that waits for one does not meet it. */
  const unsound = new Map();
  const seen = new Map();
  for (const r of wrapped) {
    const id = normal(r.row.id);
    if (isFilled(id)) {
      if (seen.has(id)) add(r, 'id', 'duplicate-id', `is already used by row number ${seen.get(id)}`);
      else seen.set(id, r.n);
    }
    for (const f of Object.keys(r.row)) if (!Object.hasOwn(known, f)) add(r, brief(f), 'unknown-field', 'is not a field of this register');
    for (const [f, spec] of Object.entries(known)) {
      const v = r.row[f];
      if (!isFilled(v)) { if (spec.required) add(r, f, 'missing-field', `is empty: ${spec.about}`); continue; }
      const found = valueProblems(spec, v, { on, root, files, agents });
      for (const p of found) if (p.unmeasured) unmeasured.push(`row ${r.label}, ${f}: ${p.message}`); else add(r, f, p.rule, p.message);
      if (found.length) { if (spec.type === 'source') unsound.set(r, { ...unsound.get(r), [f]: null }); continue; }
      const one = spec.type === 'list' ? spec.of : spec;
      for (const x of [].concat(v)) {
        if (one.type === 'ref' && hasOther(one.to) && !idsOf(one.to).has(normal(x))) add(r, f, 'unknown-reference', `${show(x)} is not in the register ${one.to}`);
      }
    }
  }

  const unset = new Set();
  for (const rule of d.rules) {
    const on = dayFor(rule);
    const absent = settingsOf(rule).filter((s) => !fits(settings[s], d.settings[s].type));
    for (const s of absent) if (!unset.has(s)) { unset.add(s); unmeasured.push(`${d.settings[s].ask} (set ${d.settings[s].key} in .emberdoor/config.json)`); }
    if (absent.length || (rule.kind === 'covered' && !hasOther(rule.register)) || (rule.kind === 'files' && !files)) continue;
    const ctx = {
      rows: wrapped, on, now, root, files: opts.files, known, maxWalk, others: own, val: (v) => (isObject(v) ? settings[v.setting] : v),
      hit: rule.kind === 'covered' ? [] : wrapped.filter((r) => matches(rule.when, { ...r.row, ...unsound.get(r) }, on)),
    };
    for (const f of RULES[rule.kind](rule, ctx)) if (f.unmeasured) unmeasured.push(f.unmeasured); else add(f.r, f.field, rule.id, f.message, rule.why, rule.advice ? advice : findings);
  }
  findings.sort((a, b) => (a.row ?? Infinity) - (b.row ?? Infinity) || 0);
  return { code: unmeasured.length ? 2 : findings.length ? 1 : 0, on, rows: rows.length, findings, unmeasured, ...(advice.length ? { advice } : {}) };
}

/** The example keeps its rules. Files, other registers and unset limits are not asked about. */
export function checkExample(d) {
  const r = checkRows(d, d.example, { on: d.exampleOn ?? today(), files: false });
  return [...r.findings, ...(r.advice ?? [])];
}

/* --------------------------------------------------------------- project */

const dig = (o, key) => key.split('.').reduce((cur, k) => (isObject(cur) && Object.hasOwn(cur, k) ? cur[k] : undefined), o);

/** Load, read and check one register of a project. */
export function checkRegister(id, { root = process.cwd(), on, realDay, file = null, loaded = loadDescriptions({ root }) } = {}) {
  const known = loaded.registers.get(id);
  const fail = (...unmeasured) => ({ id: brief(id), code: 2, on: on ?? today(), rows: 0, findings: [], unmeasured, file: null, d: known?.d ?? null });
  if (!known) {
    const wrong = loaded.problems.filter((p) => p.id === id).map((p) => p.message);
    const unread = loaded.problems.filter((p) => !p.id).map((p) => `${brief(p.file)} ${p.message}`);
    return fail(wrong.length ? `its description cannot be used: ${wrong.join('; ')}` : `no enabled plugin describes a register ${show(id)} (see emberdoor register list)`, ...unread);
  }
  if (on !== undefined && !isDate(on)) return { ...fail(`--on must be a real day as YYYY-MM-DD, got ${show(on)}`), on: null };
  const { d } = known;
  const at = file ? { file: path.resolve(root, file) } : rowsFile(root, id);
  if (at.error) return fail(at.error);
  const read = readRows(at.file, d);
  const shown = brief(path.relative(root, at.file).split(path.sep).join('/'));
  if (read.error) return { ...fail(`${shown} ${read.error}`), file: shown };
  const { others, whyNot } = otherRegisters(d, root, loaded);
  const cfg = config(root);
  const settings = Object.fromEntries(Object.entries(d.settings ?? {}).map(([name, s]) => [name, dig(cfg, s.key)]));
  const r = checkRows(d, read.rows, { on, realDay, root, settings, others, whyNot, agents: loaded.agents, lines: read.lines, emptyBecause: read.emptyBecause });
  // A name can only be compared with the names of the agents that were read.
  const unread = Object.values(d.fields).some((s) => (s.type === 'list' ? s.of : s).type === 'person') ? loaded.agentProblems ?? [] : [];
  return {
    id, file: shown, d, ...r, ...(read.emptyBecause && !read.rows.length ? { emptyBecause: brief(read.emptyBecause) } : {}),
    ...(unread.length ? { code: 2, unmeasured: [...r.unmeasured, ...unread.map((p) => `the names of the agents in ${brief(p.file)}: ${p.message}`)] } : {}),
  };
}

/** The rows of every register this one points at, or why they are not there. */
function otherRegisters(d, root, loaded) {
  const wanted = new Set([
    ...Object.values(d.fields).map((s) => (s.type === 'list' ? s.of : s)).filter((s) => s.type === 'ref').map((s) => s.to),
    ...d.rules.filter((r) => r.kind === 'covered').map((r) => r.register),
  ].filter((id) => id !== d.id));
  const got = [...wanted].map((id) => {
    const target = loaded.registers.get(id);
    if (!target) return [id, null, 'no enabled plugin describes'];
    const place = rowsFile(root, id);
    const read = place.file ? readRows(place.file, target.d) : place;
    if (!read.rows) return [id, null, `could not be read: ${read.error}`];
    return read.rows.length || read.emptyBecause ? [id, read.rows] : [id, null, 'has no rows, and does not say why (emptyBecause)'];
  });
  return {
    others: Object.fromEntries(got.filter(([, rows]) => rows)),
    whyNot: Object.fromEntries(got.filter(([, rows]) => !rows).map(([id, , reason]) => [id, reason])),
  };
}
