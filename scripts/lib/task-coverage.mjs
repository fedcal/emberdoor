/**
 * Real-task coverage (ROADMAP §2.2, M11). Node standard library only.
 *
 *   assessPlugin(pluginsDir, name)   read plugins/<name>/references/tasks.json and check every entry.
 *   taskCoverage({ root, plugins })  assess the named plugins, or every plugin when none is named.
 *   formatReport(results)            the lines the CLI prints.
 *
 * A task is COVERED when a check or a skill exists for it (assets[] of type check or skill; the
 * strict reading of §2.2, so a hook or an agent alone never covers a task) AND a test exercises it: at least one listed test file exists and mentions one of those
 * assets by file name (for a skill, by its directory name; for a check, also by its name without the ending, in quotes, as the tests call it). A comment, a title and a skipped test mention nothing (test-code.mjs). The mention is an approximation of
 * "exercises it on a fixture"; it catches a test that was renamed away from its asset.
 *
 * Statuses per plugin: 'measured' (errors[] may be non-empty), 'no-catalogue', 'could-not-measure'.
 * Exit code: 2 when anything named could not be measured (or nothing at all was measured), else 1
 * when any catalogue has an error, else 0. 2 wins over 1, as in every Emberdoor check (§2.3).
 */

import fs from 'node:fs';
import path from 'node:path';
import { pluginFolders } from '../../plugins/emberdoor-core/lib/plugins.mjs';
import { liveCode } from './test-code.mjs';

export const CATALOGUE_REL = 'references/tasks.json';
export const ASSET_TYPES = Object.freeze(['check', 'skill', 'hook', 'agent']);
const COUNTABLE = new Set(['check', 'skill']);
const DRIVERS = ['R', 'H'];
const ID = /^[a-z0-9][a-z0-9-]*$/;
const TASK_KEYS = new Set(['id', 'title', 'driver', 'source', 'covered', 'reason', 'assets', 'tests', 'notes']);
const TOP_KEYS = new Set(['plugin', 'updated', 'coverageRule', 'tasks']);

const nonEmpty = (v) => typeof v === 'string' && v.trim() !== '';

/** Resolve a catalogue path inside the plugin, or null when it leaves the plugin. */
function inside(pluginDir, rel) {
  if (!nonEmpty(rel) || path.isAbsolute(rel) || path.win32.isAbsolute(rel)) return null;
  const normal = path.posix.normalize(rel.replace(/\\/g, '/'));
  if (normal === '..' || normal.startsWith('../')) return null;
  return path.join(pluginDir, ...normal.split('/'));
}

function readCatalogue(file) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
  } catch (e) {
    return { problem: `cannot be read as JSON (${e.message})` };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { problem: 'must be a JSON object' };
  if (!Array.isArray(data.tasks) || data.tasks.length === 0) return { problem: '"tasks" must be a non-empty array' };
  return { data };
}

/** Check one asset pointer; return its absolute path when it exists. */
function checkAsset(pluginDir, asset, where, errors) {
  if (!asset || typeof asset !== 'object') { errors.push(`${where}: an asset must be { type, path }`); return null; }
  if (!ASSET_TYPES.includes(asset.type)) errors.push(`${where}: asset type must be one of ${ASSET_TYPES.join(', ')}`);
  const full = inside(pluginDir, asset.path);
  if (!full) { errors.push(`${where}: asset path ${JSON.stringify(asset.path)} must be a relative path inside the plugin`); return null; }
  if (!fs.existsSync(full)) { errors.push(`${where}: asset ${asset.path} does not exist`); return null; }
  return full;
}

/** The names of an asset, one of which a test must mention to count as exercising it. A test often calls a check without its ending. */
function mentionsOf(asset) {
  if (asset.type === 'skill') return [path.posix.basename(path.posix.dirname(asset.path))];
  const file = path.posix.basename(asset.path);
  const name = file.slice(0, file.length - path.posix.extname(file).length);
  return asset.type === 'check' ? [file, `'${name}'`, `"${name}"`] : [file];
}

function checkTests(pluginDir, task, where, errors) {
  const texts = [];
  for (const t of Array.isArray(task.tests) ? task.tests : []) {
    const full = inside(pluginDir, t);
    if (!full) errors.push(`${where}: test path ${JSON.stringify(t)} must be a relative path inside the plugin`);
    else if (!fs.existsSync(full)) errors.push(`${where}: test ${t} does not exist`);
    else texts.push(/\.m?js$/.test(full) ? liveCode(fs.readFileSync(full, 'utf8')) : '');
  }
  return texts;
}

function checkTask(pluginDir, task, seen, errors) {
  const where = `task "${task?.id ?? '?'}"`;
  if (!task || typeof task !== 'object' || Array.isArray(task)) { errors.push('every task must be an object'); return; }
  for (const key of Object.keys(task)) if (!TASK_KEYS.has(key)) errors.push(`${where}: unknown key "${key}"`);
  if (typeof task.id !== 'string' || !ID.test(task.id)) errors.push(`${where}: id must be kebab-case`);
  else if (seen.has(task.id)) errors.push(`${where}: duplicate id`);
  seen.add(task.id);
  if (!nonEmpty(task.title)) errors.push(`${where}: title is required`);
  if (!DRIVERS.includes(task.driver)) errors.push(`${where}: driver must be R or H`);
  if (!nonEmpty(task.source)) errors.push(`${where}: source is required (§2.2: every task carries its source)`);
  if (typeof task.covered !== 'boolean') errors.push(`${where}: covered must be true or false`);
  const assets = Array.isArray(task.assets) ? task.assets : [];
  if (task.assets !== undefined && !Array.isArray(task.assets)) errors.push(`${where}: assets must be an array`);
  const present = assets.filter((a, i) => checkAsset(pluginDir, a, `${where} asset ${i}`, errors));
  const texts = checkTests(pluginDir, task, where, errors);
  if (task.covered === false && !nonEmpty(task.reason)) errors.push(`${where}: an uncovered task needs a reason`);
  if (task.covered !== true) return;
  if (task.reason !== undefined) errors.push(`${where}: reason only belongs on an uncovered task`);
  const countable = present.filter((a) => COUNTABLE.has(a.type));
  if (!assets.some((a) => COUNTABLE.has(a?.type))) errors.push(`${where}: a covered task needs a check or skill asset (ROADMAP §2.2: a hook or an agent alone does not cover a task)`);
  if (!Array.isArray(task.tests) || task.tests.length === 0) errors.push(`${where}: a covered task needs at least one test`);
  else if (texts.length && countable.length && !texts.some((s) => countable.some((a) => mentionsOf(a).some((m) => s.includes(m))))) {
    errors.push(`${where}: its tests mention none of its assets, so nothing shows they exercise them`);
  }
}

function tally(tasks) {
  const byDriver = { R: { covered: 0, total: 0 }, H: { covered: 0, total: 0 } };
  for (const t of tasks) {
    if (!byDriver[t?.driver]) continue;
    byDriver[t.driver].total += 1;
    if (t.covered === true) byDriver[t.driver].covered += 1;
  }
  return { covered: tasks.filter((t) => t?.covered === true).length, total: tasks.length, byDriver };
}

export function assessPlugin(pluginsDir, name) {
  const pluginDir = path.join(pluginsDir, name);
  if (!fs.existsSync(pluginDir) || !fs.statSync(pluginDir).isDirectory()) {
    return { plugin: name, status: 'could-not-measure', reason: `plugins/${name} does not exist`, errors: [] };
  }
  const file = path.join(pluginDir, ...CATALOGUE_REL.split('/'));
  if (!fs.existsSync(file)) return { plugin: name, status: 'no-catalogue', reason: `no ${CATALOGUE_REL}`, errors: [] };
  const { data, problem } = readCatalogue(file);
  if (problem) return { plugin: name, status: 'could-not-measure', reason: `${CATALOGUE_REL} ${problem}`, errors: [] };
  const errors = [];
  for (const key of Object.keys(data)) if (!TOP_KEYS.has(key)) errors.push(`unknown top-level key "${key}"`);
  if (data.plugin !== name) errors.push(`the catalogue names plugin "${data.plugin}", not "${name}"`);
  const seen = new Set();
  for (const task of data.tasks) checkTask(pluginDir, task, seen, errors);
  return { plugin: name, status: 'measured', ...tally(data.tasks), errors };
}

export function taskCoverage({ root, plugins = [] } = {}) {
  const pluginsDir = path.join(root, 'plugins');
  if (!fs.existsSync(pluginsDir)) {
    return { results: [{ plugin: '(all)', status: 'could-not-measure', reason: `${pluginsDir} does not exist`, errors: [] }], exitCode: 2 };
  }
  const named = plugins.length > 0;
  const names = named ? plugins : pluginFolders(pluginsDir);
  const results = names.map((n) => assessPlugin(pluginsDir, n));
  const unmeasured = results.some((r) => r.status === 'could-not-measure' || (named && r.status === 'no-catalogue'));
  const nothing = !results.some((r) => r.status === 'measured');
  const broken = results.some((r) => r.errors.length > 0);
  return { results, exitCode: unmeasured || nothing ? 2 : broken ? 1 : 0 };
}

export function formatReport(results) {
  const width = Math.max(...results.map((r) => r.plugin.length));
  const lines = [];
  for (const r of results) {
    const name = r.plugin.padEnd(width);
    if (r.status === 'no-catalogue') { lines.push(`  ${name}  no catalogue`); continue; }
    if (r.status !== 'measured') { lines.push(`  ${name}  could not measure: ${r.reason}`); continue; }
    const pct = Math.round((100 * r.covered) / r.total);
    const { R, H } = r.byDriver;
    lines.push(`  ${name}  ${r.covered}/${r.total} covered (${pct}%)  R ${R.covered}/${R.total} · H ${H.covered}/${H.total}`);
    for (const e of r.errors) lines.push(`    ✗ ${r.plugin}: ${e}`);
  }
  return lines;
}
