#!/usr/bin/env node
// Emberdoor: the pattern catalogue, its check, and a check of one choice.
// Apache-2.0. Node >= 22, standard library only.
//
// Usage:
//   node patterns.mjs list [--family data]      the force of each pattern, one line each
//   node patterns.mjs show strategy [state ...] price, limits, idioms and source of the ones you name
//   node patterns.mjs check [--file patterns.json]
//   node patterns.mjs judge choice.json         is there a problem, a number, a simple option, a second case?
//
// Exit codes: 0 good, 1 something is missing, 2 the question could not be read.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { startedDirectly } from '../../../lib/entry.mjs';
import { isDay } from '../../../lib/plain-values.mjs';
import { visibleLine } from '../../../lib/printable.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CATALOGUE = path.join(HERE, '..', 'data', 'patterns.json');
export const FAMILIES = ['object', 'functional', 'concurrency', 'architectural', 'distributed', 'data', 'frontend-state', 'ai-agent'];
const TEXTS = { force: 'the force it resolves', cost: 'what it costs', notWhen: 'when not to use it', first: 'the simpler thing to try first', warning: 'the signs that it was the wrong choice' };
const LANGUAGES = ['python', 'go', 'typescript'];
const POINTER = ['id', 'name', 'family', 'owner'];
const MAX_ATTRIBUTES = 3;

const text = (v) => typeof v === 'string' && v.trim().length > 0;
/** A web address and the day the page was read. */
function sourceProblems(s, today) {
  const out = [];
  if (!s || !/^https:\/\/\S+$/.test(s.url ?? '')) out.push('no source address');
  if (!isDay(s?.read) || s.read > today) out.push(`no day on which the source was read${text(s?.read) ? `: "read" says ${s.read}` : ''}`);
  if (!text(s?.says)) out.push('not said what the source supports');
  return out;
}

const OWN_ROOT = path.join(HERE, '..', '..', '..');
const PLUGINS_DIR = path.join(OWN_ROOT, '..');
const ownName = () => readJson(path.join(OWN_ROOT, '.claude-plugin', 'plugin.json')).data?.name;

/** True when `plugin:name` is a skill or an agent of this plugin or of one beside it; null when that plugin is not here. */
function assetExists(id, pluginsDir) {
  const [plugin, name] = id.split(':');
  const dir = plugin === ownName() ? OWN_ROOT : path.join(pluginsDir, plugin);
  if (!name || !existsSync(dir)) return null;
  return existsSync(path.join(dir, 'agents', `${name}.md`)) || existsSync(path.join(dir, 'skills', name, 'SKILL.md'));
}

/** The owners nobody could check, because their plugin is not installed beside this one. */
export const uncheckedOwners = (patterns, pluginsDir = PLUGINS_DIR) => patterns.filter((p) => 'owner' in p && assetExists(String(p.owner), pluginsDir) === null).map((p) => p.owner);

/** Null for a catalogue whose entries can be read, otherwise what is wrong with the file. An object with no list is an empty one. */
function shapeProblem(data) {
  const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  return object(data) && (data.patterns === undefined || (Array.isArray(data.patterns) && data.patterns.every(object))) ? null : 'is not a catalogue: it needs { "patterns": [ { ... } ] }';
}

export function checkCatalogue(data, { today = new Date().toISOString().slice(0, 10), pluginsDir = PLUGINS_DIR } = {}) {
  const problems = []; const seen = new Set();
  const patterns = Array.isArray(data?.patterns) ? data.patterns : [];
  for (const p of patterns) {
    const say = (m) => problems.push(`${p.id ?? '(no id)'}: ${m}`);
    if (!/^[a-z][a-z-]*$/.test(p.id ?? '')) say('no id in small letters and hyphens');
    if (seen.has(p.id)) say('appears twice'); seen.add(p.id);
    if (!text(p.name)) say('no name');
    if (!FAMILIES.includes(p.family)) say(`unknown family "${p.family}"`);
    if ('owner' in p) {
      const extra = Object.keys(p).filter((k) => !POINTER.includes(k));
      if (extra.length) say(`belongs to ${p.owner}, so it must only point there; remove ${extra.join(', ')}`);
      if (assetExists(String(p.owner), pluginsDir) === false) say(`points to ${p.owner}, which does not exist`);
      continue;
    }
    for (const [k, what] of Object.entries(TEXTS)) if (!text(p[k])) say(`missing: ${what} (${k})`);
    if (typeof p.needsSecond !== 'boolean') say('missing: whether it is worth having only with a second implementation (needsSecond)');
    if (!['easy', 'hard'].includes(p.undo)) say('missing: whether it is easy or hard to undo (undo)');
    for (const l of LANGUAGES) if (!text(p.idiom?.[l])) say(`missing: how it is written in ${l} (idiom.${l})`);
    for (const m of sourceProblems(p.source, today)) say(m);
  }
  for (const f of FAMILIES) if (!patterns.some((p) => p.family === f && !('owner' in p))) problems.push(`family "${f}" has no complete entry`);
  return problems;
}

/**
 * Judges a written choice: { problem, forces: [], attributes: [{ name, number }], options: [{ id, implementations: [], ruledOutBy }], chosen, undo }.
 * `none` is the option "no pattern": a function, a module or a feature of the language. A pattern whose
 * use is to vary something (needsSecond), or that the catalogue does not know, has to name two implementations.
 */
export function judgeChoice(c, patterns) {
  const forces = Array.isArray(c?.forces) ? c.forces.filter(text) : [];
  if (!forces.length) return { verdict: 'ask', lines: ['No pattern yet. Say first: what changes, how often, who is hurt by it today, and what has already been tried.'] };
  const problems = [];
  const attributes = Array.isArray(c.attributes) ? c.attributes : [];
  if (!attributes.length || attributes.length > MAX_ATTRIBUTES) problems.push(`write one to ${MAX_ATTRIBUTES} quality attributes; there are ${attributes.length}`);
  for (const a of attributes) if (!text(a?.name) || !/\d/.test(String(a?.number ?? ''))) problems.push(`"${a?.name ?? '?'}" has no number: how much, how many or how fast`);
  const options = Array.isArray(c.options) ? c.options : [];
  const none = options.find((o) => o?.id === 'none');
  if (!none) problems.push('"none" is not among the options: compare with a function, a module or a feature of the language');
  if (options.length < 2) problems.push('one option is not a choice');
  const chosen = options.find((o) => o?.id === c.chosen);
  if (!chosen) problems.push(`"${c.chosen ?? ''}" was chosen but is not among the options`);
  if (chosen && chosen !== none) {
    const known = patterns.find((p) => p.id === chosen.id);
    const cases = new Set((Array.isArray(chosen.implementations) ? chosen.implementations : []).filter(text).map((x) => x.trim().toLowerCase()));
    if ((known?.needsSecond ?? !known?.owner) && cases.size < 2) problems.push(`refused: "${chosen.id}" has ${cases.size ? 'one named implementation' : 'no named implementation'}, so nothing varies. Name the second one that exists or is agreed, or choose "none"`);
    if (none && !attributes.some((a) => text(a?.name) && none.ruledOutBy === a.name)) problems.push('"none" is enough unless a number rules it out: set its "ruledOutBy" to the name of that attribute');
    if (known?.owner) problems.push(`"${chosen.id}" belongs to ${known.owner}: take the choice there`);
  }
  if (problems.length) return { verdict: 'refused', lines: problems };
  const undo = patterns.find((p) => p.id === c.chosen)?.undo ?? c.undo;
  return { verdict: 'accepted', lines: [`Accepted: ${c.chosen === 'none' ? 'no pattern' : c.chosen}.`, c.chosen !== 'none' && undo !== 'easy' ? 'Hard to undo: record it with emberdoor-dev:write-adr, with one command that fails when the code stops following it (prove-rule.mjs shows that it does).' : 'Easy to undo: one line in the change is enough.'] };
}

/** Every text of the file is made fit to be printed on one line, because this script only compares and prints it. */
const printed = (_key, value) => (typeof value === 'string' ? visibleLine(value) : value);

function readJson(file) { try { return { data: JSON.parse(readFileSync(file, 'utf8'), printed) }; } catch (e) { return { error: `${file}: ${e.message}` }; } }

export function main(argv, out = console.log, printError = console.error) {
  const err = (line) => printError(visibleLine(line));
  const at = argv.findIndex((a) => a === '--file' || a === '--family');
  const option = at < 0 ? null : { name: argv[at], value: argv[at + 1] };
  const [command, ...names] = at < 0 ? argv : argv.filter((_, i) => i !== at && i !== at + 1);
  if (option && !option.value) { err(`${option.name} needs a value`); return 2; }
  const source = option?.name === '--file' ? option.value : CATALOGUE;
  const { data, error } = readJson(source);
  if (error) { err(error); return 2; }
  if (shapeProblem(data)) { err(`${source} ${shapeProblem(data)}`); return 2; }
  const patterns = data.patterns ?? [];
  if (command === 'check') {
    const problems = checkCatalogue(data);
    const unchecked = uncheckedOwners(patterns);
    out(problems.length ? `${problems.length} problems:\n${problems.map((p) => `  ${p}`).join('\n')}` : `${patterns.length} patterns in ${FAMILIES.length} families; ${patterns.filter((p) => p.owner).length} of them point to another skill or agent.`);
    if (unchecked.length) out(`${unchecked.length} of these could not be checked, because their plugin is not installed beside this one: ${unchecked.join(', ')}`);
    return problems.length ? 1 : 0;
  }
  if (command === 'list') {
    const family = option?.name === '--family' ? option.value : null;
    if (family && !FAMILIES.includes(family)) { err(`families: ${FAMILIES.join(', ')}`); return 2; }
    for (const p of patterns.filter((x) => !family || x.family === family)) out(`${p.family.padEnd(15)} ${p.id.padEnd(22)} ${p.owner ? `see ${p.owner}` : p.force}`);
    return 0;
  }
  if (command === 'show' && names.length) {
    const unknown = names.filter((n) => !patterns.some((p) => p.id === n));
    for (const p of patterns.filter((x) => names.includes(x.id))) {
      out(p.owner ? `${p.name}: ask ${p.owner}, which owns it.\n` : [`${p.name} (${p.family}; ${p.undo} to undo)`, `  Try first:   ${p.first}`, `  Resolves:    ${p.force}`, `  Costs:       ${p.cost}`, `  Not when:    ${p.notWhen}`, `  Wrong if:    ${p.warning}`, ...LANGUAGES.map((l) => `  ${`${l}:`.padEnd(12)} ${p.idiom[l]}`), `  Source:      ${p.source.url} (read ${p.source.read}): ${p.source.says}`, ''].join('\n'));
    }
    if (unknown.length) err(`not in the catalogue: ${unknown.join(', ')}`);
    return unknown.length ? 1 : 0;
  }
  if (command === 'judge' && names.length === 1) {
    const choice = readJson(names[0]);
    if (choice.error) { err(choice.error); return 2; }
    const r = judgeChoice(choice.data, patterns);
    out(r.lines.join('\n'));
    return r.verdict === 'accepted' ? 0 : 1;
  }
  err('usage: patterns.mjs list [--family <name>] | show <id> ... | check [--file <json>] | judge <choice.json>');
  return 2;
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
