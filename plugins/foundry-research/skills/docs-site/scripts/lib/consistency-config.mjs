/**
 * Configuration for doc-consistency.mjs. A mistake here must not switch a check off, so an unknown
 * key, a missing reason or an expression that does not compile throws a ConfigError (exit 2).
 */
import fs from 'node:fs';
import path from 'node:path';
import { stateFiles } from './state-folders.mjs';

export class ConfigError extends Error {}

export const CHECKS = ['broken-link', 'broken-anchor', 'orphan', 'duplicate-id', 'stale-range', 'retired-term'];
const CONFIG_FILE = 'doc-consistency.json';
const SEVERITIES = ['error', 'warning', 'off'];
const DEFINED_BY = ['file-name', 'heading', 'table-row'];

const fail = (message) => { throw new ConfigError(message); };
const escapeRegExp = (s) => s.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');

function onlyKeys(object, allowed, where) {
  if (object === null || typeof object !== 'object' || Array.isArray(object)) fail(`${where} must be an object`);
  for (const key of Object.keys(object)) {
    if (!allowed.includes(key)) fail(`${where}: unknown key "${key}" (allowed: ${allowed.join(', ')})`);
  }
}

function text(value, where) {
  if (typeof value !== 'string' || value.trim() === '') fail(`${where} must be a non-empty string`);
  return value;
}

function list(value, where) {
  if (!Array.isArray(value)) fail(`${where} must be an array`);
  return value;
}

/** Glob over forward-slash paths: `**` crosses directories, `*` and `?` do not. */
function globToRegExp(glob) {
  const body = glob.split(/(\*\*\/|\*\*|\*|\?)/).map((part) => {
    if (part === '**/') return '(?:[^/]+/)*';
    if (part === '**') return '.*';
    if (part === '*') return '[^/]*';
    return part === '?' ? '[^/]' : escapeRegExp(part);
  }).join('');
  return new RegExp(`^${body}$`);
}

/** One predicate for a list of globs. */
function matcher(globs, where) {
  const expressions = list(globs, where).map((g, i) => globToRegExp(text(g, `${where}[${i}]`)));
  return (file) => expressions.some((re) => re.test(file));
}

function familyOf(raw, i) {
  const where = `idFamilies[${i}]`;
  onlyKeys(raw, ['name', 'prefix', 'files', 'definedBy'], where);
  const prefix = text(raw.prefix, `${where}.prefix`);
  if (!DEFINED_BY.includes(raw.definedBy)) fail(`${where}.definedBy must be one of ${DEFINED_BY.join(', ')}`);
  return {
    name: raw.name === undefined ? prefix.replace(/[-_]$/, '') : text(raw.name, `${where}.name`),
    prefix,
    prefixSource: escapeRegExp(prefix),
    inFamily: matcher(raw.files, `${where}.files`),
    definedBy: raw.definedBy,
  };
}

function termSource(raw, where) {
  if ((raw.term === undefined) === (raw.pattern === undefined)) fail(`${where} needs exactly one of "term" and "pattern"`);
  if (raw.pattern !== undefined) return text(raw.pattern, `${where}.pattern`);
  return `(?<![\\p{L}\\p{N}_])${escapeRegExp(text(raw.term, `${where}.term`))}(?![\\p{L}\\p{N}_])`;
}

function compile(source, flags, where) {
  let re;
  try { re = new RegExp(source, flags); } catch (e) { fail(`${where}: ${e.message}`); }
  if (re.test('')) fail(`${where}: the expression matches the empty string`);
  return re;
}

function termOf(raw, i) {
  const where = `retiredTerms[${i}]`;
  onlyKeys(raw, ['term', 'pattern', 'reason', 'replacement', 'allow', 'caseSensitive'], where);
  const allow = list(raw.allow ?? [], `${where}.allow`).map((entry, j) => {
    onlyKeys(entry, ['path', 'reason'], `${where}.allow[${j}]`);
    text(entry.reason, `${where}.allow[${j}].reason`);
    return text(entry.path, `${where}.allow[${j}].path`);
  });
  return {
    label: raw.term ?? raw.pattern,
    expression: compile(termSource(raw, where), raw.caseSensitive === true ? 'u' : 'iu', where),
    reason: text(raw.reason, `${where}.reason`),
    replacement: raw.replacement === undefined ? null : text(raw.replacement, `${where}.replacement`),
    isAllowed: matcher(allow, `${where}.allow`),
  };
}

function severityOf(raw) {
  onlyKeys(raw, CHECKS, 'severity');
  for (const [check, level] of Object.entries(raw)) {
    if (!SEVERITIES.includes(level)) fail(`severity.${check} must be one of ${SEVERITIES.join(', ')}`);
  }
  return { ...Object.fromEntries(CHECKS.map((c) => [c, 'error'])), ...raw };
}

function parseConfig(raw) {
  onlyKeys(raw, ['indexes', 'exclude', 'idFamilies', 'retiredTerms', 'severity'], 'configuration');
  return {
    isEntry: matcher(raw.indexes ?? ['README.md', 'index.md', 'index.mdx'], 'indexes'),
    isExcluded: matcher(raw.exclude ?? [], 'exclude'),
    families: list(raw.idFamilies ?? [], 'idFamilies').map(familyOf),
    terms: list(raw.retiredTerms ?? [], 'retiredTerms').map(termOf),
    severity: severityOf(raw.severity ?? {}),
  };
}

/** The nearest configuration at or above `start`, or null. */
function findConfig(start) {
  for (let dir = path.resolve(start); ; dir = path.dirname(dir)) {
    const candidate = stateFiles(dir, CONFIG_FILE).find((file) => fs.existsSync(file));
    if (candidate) return candidate;
    if (path.dirname(dir) === dir) return null;
  }
}

function readJson(source) {
  try { return JSON.parse(fs.readFileSync(source, 'utf8')); } catch (e) { return fail(`${source}: ${e.message}`); }
}

export function loadConfig({ file, start }) {
  const source = file ?? findConfig(start);
  if (source === null) return { source: null, ...parseConfig({}) };
  const raw = readJson(source);
  try { return { source, ...parseConfig(raw) }; } catch (e) {
    if (e instanceof ConfigError) fail(`${source}: ${e.message}`);
    throw e;
  }
}
