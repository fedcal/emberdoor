// Shape of data/integrations.json, the one source of the integration guides (site and desktop app).
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadOutwardTools, classifyTool, compileToolClasses } from '../lib/outward-tools.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.join(CORE, '..', '..');
const RAW = fs.readFileSync(path.join(CORE, 'data', 'integrations.json'), 'utf8');
const DOC = JSON.parse(RAW);
const LANGS = ['en', 'it'];
const REQUIRED = ['id', 'name', 'summary', 'assets', 'plugins', 'connects', 'can', 'cannot', 'prerequisites',
  'permissions', 'steps', 'verify', 'disconnect', 'paid', 'errors', 'sources', 'unverified'];
// Keys whose string values are identifiers, commands or product names, never translated.
const PLAIN = new Set(['schema', '_README', 'checkedOn', 'id', 'url', 'title', 'read', 'kind', 'commands',
  'assets', 'sources', 'secretSources', 'languages', 'tool', 'class',
  'run', 'where', 'os', 'placeholders', 'check']);

const nonEmpty = (v) => typeof v === 'string' && v.trim() !== '';

/** Returns the problems found: a string outside {en, it}, or a language missing or empty. */
export function languageProblems(node, at = '$', key = '') {
  if (PLAIN.has(key)) return [];
  if (typeof node === 'string') {
    // permissions[].name and platforms[].name are provider strings.
    return key === 'name' ? [] : [`${at}: text without languages`];
  }
  if (Array.isArray(node)) return node.flatMap((v, i) => languageProblems(v, `${at}[${i}]`, key));
  if (node === null || typeof node !== 'object') return [];
  if (LANGS.some((l) => l in node)) {
    const extra = Object.keys(node).filter((k) => !LANGS.includes(k));
    return [
      ...LANGS.filter((l) => !nonEmpty(node[l])).map((l) => `${at}: missing "${l}"`),
      ...extra.map((k) => `${at}: unexpected key "${k}"`),
    ];
  }
  // `sources` at the top level is a map of records, every field of which is plain.
  return Object.entries(node).flatMap(([k, v]) => languageProblems(v, `${at}.${k}`, k));
}

test('every text exists in English and Italian', () => {
  assert.deepEqual(languageProblems(DOC), []);
});

test('the language check does detect a missing language', () => {
  assert.equal(languageProblems({ summary: { en: 'x' } }).length, 1);
  assert.equal(languageProblems({ summary: { en: 'x', it: ' ' } }).length, 1);
  assert.equal(languageProblems({ summary: 'x' }).length, 1);
});

test('every platform has every field, filled', () => {
  assert.equal(DOC.schema, 'integrations.v1');
  assert.deepEqual(DOC.platforms.map((p) => p.id), ['github', 'jira', 'slack', 'gitlab', 'linear']);
  for (const p of DOC.platforms) {
    for (const k of REQUIRED) assert.ok(p[k] && (p[k].length === undefined || p[k].length > 0), `${p.id}.${k}`);
    assert.ok(p.verify.commands.length > 0, `${p.id}.verify.commands`);
    for (const c of p.connects) assert.ok(['MCP', 'CLI', 'API'].includes(c.kind), `${p.id} kind ${c.kind}`);
    for (const a of p.assets) assert.ok(fs.existsSync(path.join(REPO, a)), `${p.id}: ${a} does not exist`);
  }
});

/** The permissions of a guide that do not say, in both languages, why they are asked. */
const unexplained = (platform) => platform.permissions.filter((x) => !LANGS.every((l) => nonEmpty(x.why?.[l]))).map((x) => `${platform.id}: ${x.name}`);

test('every permission says why it is asked', () => {
  assert.deepEqual(DOC.platforms.flatMap(unexplained), []);
  assert.deepEqual(unexplained({ id: 'x', permissions: [{ name: 'repo' }] }), ['x: repo']);
});

test('what is not available carries no steps', () => {
  assert.deepEqual(DOC.unavailable.map((u) => u.id), ['teams', 'azure-devops', 'delivery-cycle']);
  for (const u of DOC.unavailable) assert.deepEqual(Object.keys(u).sort(), ['id', 'name', 'reason']);
});

test('every cited source exists, is https and says when it was read', () => {
  const cited = new Set();
  (function walk(n) {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n !== 'object') return;
    for (const [k, v] of Object.entries(n)) {
      if ((k === 'sources' || k === 'secretSources') && Array.isArray(v)) v.forEach((id) => cited.add(id));
      else walk(v);
    }
  }(DOC));
  for (const id of cited) assert.ok(DOC.sources[id], `unknown source ${id}`);
  for (const [id, s] of Object.entries(DOC.sources)) {
    assert.match(s.url, /^https:\/\//, id);
    assert.match(s.read, /^\d{4}-\d{2}-\d{2}$/, id);
    assert.ok(cited.has(id), `source ${id} is cited nowhere`);
  }
});

test('no token value, and no command that types a token on its line', () => {
  assert.doesNotMatch(RAW, /(ghp_|gho_|github_pat_|glpat-|lin_api_|ATATT)[A-Za-z0-9_-]{4,}|xox[abp]-[0-9A-Za-z]{4,}/);
  // NAME_TOKEN=value or NAME_KEY=value, unless the value is read at a hidden prompt.
  assert.doesNotMatch(RAW, /[A-Z]+_(TOKEN|(?<!PROJECT_)KEY)\s?=\s?(?!Read-Host -MaskInput)\\?["']?[A-Za-z0-9]/);
  assert.doesNotMatch(RAW, /export [A-Z_]*(TOKEN|API_KEY)=/);
});

test('the gate examples match what the connector gate does today', () => {
  const table = loadOutwardTools(path.join(CORE, 'data', 'outward-tools.json')).table;
  for (const { tool, class: expected } of DOC.common.gate.examples) {
    assert.equal(classifyTool(tool, table, compileToolClasses(undefined)).class, expected, tool);
  }
});

const commandsOf = (p) => [...p.steps, ...p.disconnect].flatMap((s) => s.commands ?? []).concat(p.verify.commands);

test('every platform starts with the plugins it needs: install, enable and a way to see them', () => {
  for (const p of DOC.platforms) {
    assert.ok(p.plugins.some((x) => x.name === 'emberdoor-pmo'), p.id);
    for (const { name, commands } of p.plugins) {
      const runs = commands.map((c) => c.run);
      for (const verb of ['install', 'enable']) assert.ok(runs.includes(`/plugin ${verb} ${name}@emberdoor`), `${p.id}: ${verb} ${name}`);
    }
    for (const s of commandsOf(p)) {
      const skill = s.run.match(/^\/(emberdoor-[a-z]+):/)?.[1];
      if (skill) assert.ok(p.plugins.some((x) => x.name === skill), `${p.id}: ${s.run} without ${skill}`);
    }
  }
  assert.ok(DOC.common.plugins.check);
});

test('the check comes before Claude Code starts, after going to the project folder', () => {
  for (const p of DOC.platforms) {
    const checks = p.steps.findIndex((s) => s.check);
    const starts = p.steps.findIndex((s) => s.commands?.some((c) => c.run === 'claude'));
    const folder = p.steps.findIndex((s) => s.commands?.some((c) => c.run.startsWith('cd ')));
    assert.ok(folder >= 0 && folder < checks && checks < starts, `${p.id}: ${folder} ${checks} ${starts}`);
  }
});

test('every command says where it is typed, and each shell variable has its PowerShell line', () => {
  const groups = [DOC.existingProject.steps, DOC.existingProject.remove].flat().flatMap((s) => s.commands ?? [])
    .concat(DOC.platforms.flatMap(commandsOf));
  for (const c of groups) {
    assert.ok(['terminal', 'powershell', 'claude', 'browser'].includes(c.where), c.run);
    assert.equal(c.where === 'claude', c.run.startsWith('/'), c.run);
  }
  for (const p of DOC.platforms) {
    const runs = commandsOf(p);
    const unix = runs.filter((c) => c.os === 'unix');
    if (unix.length) assert.ok(runs.some((c) => c.os === 'windows'), `${p.id}: no PowerShell`);
  }
});

test('an empty Jira search has its error row', () => {
  const jira = DOC.platforms.find((p) => p.id === 'jira');
  assert.ok(jira.errors.some((e) => /empty list/.test(e.symptom.en)));
  assert.ok(jira.verify.commands.some((c) => c.run.includes('/project/')));
});
