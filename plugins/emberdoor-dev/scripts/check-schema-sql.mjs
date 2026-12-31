#!/usr/bin/env node
/**
 * What a PostgreSQL schema leaves to chance. It reads the text of a schema and connects to nothing.
 *
 *   node check-schema-sql.mjs <schema.sql>...        best on the output of pg_dump --schema-only
 *
 * Exit 1 names: a table with no primary key, a foreign key whose columns no index starts with, a time with no zone, money
 * kept in a floating or `money` type, and a table with tenant_id whose row-level security is not both enabled and forced.
 * Exit 0: none of these. 2: could not measure: no table, or a statement whose effect this reader does not follow.
 * In a floating type, money is recognised by the English or Italian name of the column. It does not see a rule written only
 * in the application.
 */
import fs from 'node:fs';

import { oneLine, runCheck, unread } from '../lib/check-frame.mjs';

const NAME = String.raw`(?:(?:"[^"]+"|[\w$]+)\s*\.\s*)?(?:"[^"]+"|[\w$]+)`;
const MONEY = /(?:^|_)(?:price|amount|total|subtotal|cost|balance|fee|salary|discount|tax|prezzo|importo|totale|costo|saldo|sconto|stipendio|imposta)(?:_|$)/;
/** `unitPrice` and `unit_price` are one name. */
const inWords = (name) => name.replace(/([a-z\d])([A-Z])/g, '$1_$2').toLowerCase();
const TABLE_RULE = /^(?:constraint|primary\s+key|unique|foreign\s+key|check|exclude|like)\b/i;
/** Statements that change a table after its creation in a way this reader does not follow. */
const NOT_FOLLOWED = [
  [/\balter\s+table\b[^;]*\b(?:rename|drop\s+(?:column|constraint)|alter\s+(?:column\s+)?(?:"[^"]+"|\w+)\s+(?:set\s+data\s+)?type)\b/i, 'a statement that renames, drops or retypes'],
  [/\bdrop\s+(?:table|index)\b/i, 'a statement that drops a table or an index'],
  [/\bcreate\s+(?:\w+\s+)*table\s+[^;(]*\bas\b/i, 'a table made from a query'],
  [/`/, 'names in backticks: this reads PostgreSQL'],
];

const clean = (name) => name.replace(/\s+/g, '').replace(/^(?:"?public"?)\./i, '').split('.').map((p) => (p.startsWith('"') ? p.slice(1, -1) : p.toLowerCase())).join('.');
/** Comments, texts and bodies of functions become spaces, so that what they say is not read as SQL. */
const bare = (sql) => sql.replace(/--[^\n]*|\/\*[\s\S]*?\*\/|\$(\w*)\$[\s\S]*?\$\1\$|'(?:[^']|'')*'/g, (m) => (m.startsWith("'") ? "''" : ' '));

/** The text between the bracket at `from` and the one that closes it. */
function inside(s, from) {
  let depth = 0;
  for (let i = from; i < s.length; i += 1) {
    if (s[i] === '(') depth += 1;
    if (s[i] === ')') { depth -= 1; if (!depth) return s.slice(from + 1, i); }
  }
  return null;
}
function parts(s) {
  const out = [''];
  let depth = 0;
  for (const c of s) {
    if (c === '(') depth += 1;
    if (c === ')') depth -= 1;
    if (c === ',' && !depth) out.push(''); else out[out.length - 1] += c;
  }
  return out.map((p) => p.trim()).filter(Boolean);
}
const columnsIn = (s) => parts(s).map((c) => clean(/^(?:"[^"]+"|[\w$]+)/.exec(c)?.[0] ?? c));

/** What one rule of a table adds: its key, its indexes, its foreign keys. */
function rule(text) {
  const at = (re) => { const m = re.exec(text); return m && inside(text, m.index + m[0].length - 1); };
  const [key, unique, foreign] = [at(/\bprimary\s+key\s*\(/i), at(/\bunique\s*(?:nulls\s+(?:not\s+)?distinct\s*)?\(/i), at(/\bforeign\s+key\s*\(/i)];
  return { key: key !== null, indexes: [key, unique].filter((c) => c !== null).map(columnsIn), foreign: foreign === null ? [] : [columnsIn(foreign)] };
}

function readTable(body) {
  const table = { columns: [], key: false, indexes: [], foreign: [], secured: new Set() };
  for (const part of parts(body)) addTo(table, part);
  return table;
}
function addTo(table, part) {
  if (TABLE_RULE.test(part)) {
    const r = rule(part);
    Object.assign(table, { key: table.key || r.key, indexes: [...table.indexes, ...r.indexes], foreign: [...table.foreign, ...r.foreign] });
    return;
  }
  const m = /^("[^"]+"|[\w$]+)\s+([\s\S]+)$/.exec(part);
  if (!m) return;
  const name = clean(m[1]);
  const type = m[2].toLowerCase();
  const key = /\bprimary\s+key\b/.test(type);
  Object.assign(table, {
    columns: [...table.columns, { name, type, words: inWords(m[1].replaceAll('"', '')) }], key: table.key || key,
    indexes: key || /\bunique\b/.test(type) ? [...table.indexes, [name]] : table.indexes,
    foreign: /\breferences\b/.test(type) ? [...table.foreign, [name]] : table.foreign,
  });
}

function readSchema(sql) {
  const tables = new Map();
  const unseen = NOT_FOLLOWED.filter(([re]) => sql.split(';').some((s) => re.test(s))).map(([, what]) => what);
  for (const m of sql.matchAll(new RegExp(String.raw`\bcreate\s+(?:(?:global|local|temp|temporary|unlogged)\s+)*table\s+(?:if\s+not\s+exists\s+)?(${NAME})\s*(\(|partition\s+of\b)`, 'gi'))) {
    if (m[2] !== '(') continue; // a partition takes its columns, its key and its indexes from the table it belongs to
    const body = inside(sql, m.index + m[0].length - 1);
    if (body === null) unseen.push('a table whose brackets do not close');
    else tables.set(clean(m[1]), { ...readTable(body), copied: /\blike\s/i.test(body.replace(/\([^()]*\)/g, '')) && parts(body).some((p) => /^like\s/i.test(p)) });
  }
  for (const statement of sql.split(';')) {
    const alter = new RegExp(String.raw`\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?(${NAME})\s+([\s\S]+)$`, 'i').exec(statement);
    const table = alter && tables.get(clean(alter[1]));
    for (const action of table ? parts(alter[2]) : []) {
      const secured = /^(enable|force)\s+row\s+level\s+security/i.exec(action);
      if (secured) table.secured.add(secured[1].toLowerCase());
      const added = /^add\s+(?:column\s+)?(?:if\s+not\s+exists\s+)?([\s\S]+)$/i.exec(action);
      if (added) addTo(table, added[1]);
    }
    const index = new RegExp(String.raw`\bcreate\s+(?:unique\s+)?index\b[\s\S]*?\bon\s+(?:only\s+)?(${NAME})\s*(?:using\s+(\w+)\s*)?\(`, 'i').exec(statement);
    const where = /\bwhere\b([\s\S]*)$/i.exec(statement)?.[1];
    if (index && tables.has(clean(index[1])) && /^(?:btree|hash)?$/i.test(index[2] ?? '') && (!where || /^[\s(]*"?\w+"?\s+is\s+not\s+null[\s)]*$/i.test(where))) {
      tables.get(clean(index[1])).indexes.push(columnsIn(inside(statement, index.index + index[0].length - 1) ?? ''));
    }
  }
  return { tables, unseen };
}

function problems(name, t) {
  const served = (columns) => t.indexes.some((i) => columns.every((c) => i.slice(0, columns.length).includes(c)));
  return [
    ...(t.key ? [] : ['has no primary key']),
    ...t.foreign.filter((f) => !served(f)).map((f) => `has a foreign key on ${f.join(', ')} and no index that starts with it`),
    ...t.columns.filter((c) => /^timestamp\b(?!.*\bwith\s+time\s+zone)(?!tz)/.test(c.type)).map((c) => `keeps ${c.name} as a time with no zone`),
    ...t.columns.filter((c) => /^money\b/.test(c.type) || (MONEY.test(c.words) && /^(?:real|float\d?|double\s+precision)\b/.test(c.type))).map((c) => `keeps ${c.name} in a type that rounds: use numeric`),
    ...(t.columns.some((c) => c.name === 'tenant_id') && t.secured.size < 2 ? ['has tenant_id, and row-level security is not both enabled and forced'] : []),
  ].map((p) => `${name} ${p}`);
}

runCheck((files) => {
  if (!files.length || files.some((f) => f.startsWith('--'))) return unread('usage: check-schema-sql.mjs <schema.sql>...');
  const { tables, unseen } = readSchema(files.map((f) => bare(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))).join(';\n'));
  if (!tables.size) return unread([...unseen, 'no table in these files']);
  const copied = [...tables].filter(([, t]) => t.copied).map(([name]) => `${name} copies the columns of another table`);
  const found = [...tables].filter(([, t]) => !t.copied).flatMap(([name, t]) => problems(name, t));
  found.forEach((f) => console.log(oneLine(f)));
  console.log(`${tables.size} table(s) read, ${found.length} thing(s) to look at`);
  const missed = [...unseen.map((u) => `${u}: check the output of pg_dump --schema-only instead`), ...copied];
  if (missed.length) unread(missed);
  return found.length ? 1 : missed.length ? 2 : 0;
}, { unreadable: 'a schema file cannot be read' });
