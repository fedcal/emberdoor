#!/usr/bin/env node
/**
 * Offline check of the glossary pilot: structure, source ids, licence limits, expiry and the
 * arithmetic of every example. It does not open a URL, so links are reported "not checked".
 *
 *   node docs/research/context-sources/check-pilot.mjs [--today YYYY-MM-DD] [--glossary <file>] [--registry <file>]
 *
 * Exit: 0 no problem found, 1 problem found, 2 could not check.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const argOf = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const cannotCheck = (message) => {
  console.error(`not checked: ${message}`);
  process.exit(2);
};
const read = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    return cannotCheck(`${file}: ${error.message}`);
  }
};

const today = argOf('--today', new Date().toISOString().slice(0, 10));
if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) cannotCheck(`--today is not a date: ${today}`);
const glossary = read(argOf('--glossary', join(here, 'glossary.pilot.json')));
const registry = read(argOf('--registry', join(here, 'source-registry.pilot.json')));
if (!Array.isArray(glossary.entries) || !glossary.entries.length) cannotCheck('the glossary has no entries');
if (!Array.isArray(registry.sources) || !registry.sources.length) cannotCheck('the registry has no sources');

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_CONFIDENCE = { S1: 3, S2: 3, S3: 3, S4: 2, S5: 2, S6: 1 };
const RANK = { low: 1, medium: 2, high: 3 };

/** Arithmetic only: numbers, the entry's own names, + - * / and parentheses. No eval. */
function compute(expression, inputs) {
  const tokens = expression.match(/\d+(?:\.\d+)?|[A-Za-z]\w*|[-+*/(),]/g) ?? [];
  if (tokens.join('') !== expression.replace(/\s+/g, '')) throw new Error('unreadable expression');
  let at = 0;
  const take = (expected) => {
    if (tokens[at] !== expected) throw new Error(`expected "${expected}"`);
    at += 1;
  };
  const atom = () => {
    const token = tokens[at++];
    if (token === '(') {
      const value = sum();
      take(')');
      return value;
    }
    if (token === '-') return -atom();
    if (token === 'max') {
      take('(');
      const left = sum();
      take(',');
      const right = sum();
      take(')');
      return Math.max(left, right);
    }
    if (/^\d/.test(token ?? '')) return Number(token);
    if (!Object.hasOwn(inputs, token)) throw new Error(`unknown name "${token}"`);
    return inputs[token];
  };
  const product = () => {
    let value = atom();
    while (tokens[at] === '*' || tokens[at] === '/') value = tokens[at++] === '*' ? value * atom() : value / atom();
    return value;
  };
  const sum = () => {
    let value = product();
    while (tokens[at] === '+' || tokens[at] === '-') value = tokens[at++] === '+' ? value + product() : value - product();
    return value;
  };
  const value = sum();
  if (at !== tokens.length) throw new Error('unreadable expression');
  return value;
}

const sources = new Map(registry.sources.map((s) => [s.id, s]));
const ids = new Set(glossary.entries.map((e) => e.id));
const problems = [];
if (ids.size !== glossary.entries.length) problems.push('glossary: an id is used twice');

for (const entry of glossary.entries) {
  const bad = (message) => problems.push(`${entry.id}: ${message}`);
  for (const field of ['term', 'definition', 'notThis']) {
    for (const language of ['en', 'it']) if (!entry[field]?.[language]) bad(`${field}.${language} is empty`);
  }
  if (!entry.sources?.length) bad('no source');
  let ceiling = 0;
  for (const citation of entry.sources ?? []) {
    const source = sources.get(citation.source);
    if (!source) {
      bad(`unknown source "${citation.source}"`);
      continue;
    }
    if (source.allowed === 'none') bad(`source "${source.id}" may not be read by an agent`);
    if (!/^https?:\/\//.test(citation.url ?? '')) bad(`source "${source.id}" has no URL to open`);
    if (!ISO_DATE.test(citation.retrieved ?? '') || citation.retrieved > today) bad(`source "${source.id}" has no valid read date`);
    const limit = citation.published === 'undated' ? RANK.low : MAX_CONFIDENCE[citation.tier] ?? RANK.low;
    ceiling = Math.max(ceiling, limit);
  }
  if ((RANK[entry.confidence] ?? 9) > ceiling) bad(`confidence "${entry.confidence}" is above what its sources allow`);
  for (const link of entry.furtherReading ?? []) if (!sources.has(link.source)) bad(`unknown further-reading source "${link.source}"`);
  for (const other of entry.related ?? []) if (!ids.has(other)) bad(`related term "${other}" does not exist`);
  if (entry.collidesWith?.some((c) => c.name === entry.term.en)) bad('a colliding meaning needs a name of its own');
  if (!ISO_DATE.test(entry.expires ?? '')) bad('no expiry date');
  else if (entry.expires < today) bad(`expired on ${entry.expires}`);
  try {
    const value = compute(entry.example.expression, entry.example.inputs);
    if (!Number.isFinite(value) || Math.abs(value - entry.example.result) > 1e-6 * Math.max(1, Math.abs(value))) {
      bad(`example gives ${value}, the entry says ${entry.example.result}`);
    }
  } catch (error) {
    bad(`example not computable: ${error.message}`);
  }
}

for (const problem of problems) console.log(`FAIL ${problem}`);
const links = glossary.entries.reduce((n, e) => n + e.sources.length + (e.furtherReading?.length ?? 0), 0);
console.log(`${glossary.entries.length} entries, ${sources.size} sources, ${problems.length} problem(s); ${links} links not checked (offline)`);
process.exit(problems.length ? 1 : 0);
