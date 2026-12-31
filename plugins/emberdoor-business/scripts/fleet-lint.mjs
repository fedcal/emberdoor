#!/usr/bin/env node
/**
 * fleet-lint — lint a fleet of agent role files for the drift classes that were measured.
 *
 *   node fleet-lint.mjs [<dir>...] [--json] [--roster <file>]
 *
 * With no <dir> it reads `.claude/agents` under the current directory. Directories are read
 * recursively for `*.md`. Every finding names the file and the line.
 *
 * Checks (the id is what appears in the output and in --json):
 *   name-frontmatter   1. `name:` missing, not kebab-case, or different from the filename
 *   name-duplicate     2. the same `name:` in more than one scanned file: one is unreachable
 *   description        3a. missing, or shorter than 40 characters (structural: an error)
 *   description-when   3b. no "when to use" clause (a heuristic over prose: a WARNING by default)
 *   dormancy-mismatch  4. `## Status: dormant — trigger:` section and `DORMANT until:`
 *                         description prefix must both be present or both absent
 *   trigger-unverifiable 5. a dormancy trigger must carry `verify:` naming a command or a file
 *   roster-drift       6. with --roster: every role in the roster exists, every file is in it
 *   forbidden-key      7. permissionMode, mcpServers or hooks in frontmatter (the loader
 *                         discards all three and warns on every load)
 *   frontmatter        a file with no frontmatter block, or one never closed
 *
 * CONFIGURABLE MARKERS. The English defaults below are what this repository uses; a fleet
 * written in another language declares the same things in other words, and a lexical check
 * that fires on 100% of a foreign-language fleet is measuring the language, not the defect.
 * Each is a case-insensitive regular expression, set (CLI beats config beats default) by:
 *
 *   --dormant-marker <re>   business.fleetLint.dormantMarker   body heading, matched at line
 *                           start. default: ##\s+Status:\s*dormant\b
 *   --dormant-prefix <re>   business.fleetLint.dormantPrefix   description prefix.
 *                           default: DORMANT until:
 *   --when-pattern <re>     business.fleetLint.whenPattern     the "when to use" clause. A
 *                           description that starts with the dormant prefix also counts.
 *   --trigger-label <re>    business.fleetLint.triggerLabel    word before the trigger in the
 *                           dormancy heading. default: trigger
 *   --verify-label <re>     business.fleetLint.verifyLabel     word before the verification
 *                           in a trigger. default: verify
 *   --strict-descriptions   business.fleetLint.strictDescriptions: true   makes check 3b an error
 *
 * The config is read from the nearest `.emberdoor/config.json` at or above the current
 * directory, when there is one. An expression that does not compile exits 2: a typo in a
 * marker must not silently turn a check off.
 *
 * WHY 3b IS A WARNING. Of the three description checks, two are structural (present, long
 * enough) and one is a heuristic over prose. Run against a real 121-role fleet written in
 * Italian it flagged 121 of 121 files, every one of which carried its when/when-NOT clause in
 * Italian. A heuristic that cannot tell a language from a defect must not fail a build by itself;
 * it is reported, and --strict-descriptions (or the config key) restores the failure.
 *
 * "0 DORMANT" IS NOT A FINDING. When no dormant role is detected, the output says "detected
 * with these markers", and when a non-default marker is in force, or a file or the roster
 * contains dormancy-like text the markers did not match, it says so and names the files. Absence
 * of input is not a result - the same principle as exit 2, applied to this sub-check.
 *
 * EXIT CODES — the reason this script exists rather than a grep:
 *   0  clean: everything named was measured and no ERROR was found (warnings are printed)
 *   1  at least one error-severity violation
 *   2  could not measure: a directory is missing or unreadable, a file cannot be read, a symbolic
 *      link may lead to an agent (links are not followed), a directory holds zero agents,
 *      the roster cannot be read, or the arguments are unusable
 *   A check must never go green because its input moved. A typo in a path, a renamed folder or
 *   an empty glob produces 2, never 0. When both happen in one run it is 1, and the
 *   lines "could-not-measure" say what the run did not see.
 *
 * --json prints one object: { dirs, agents[], violations[], unmeasured[], dormancy, counts, exit }.
 * Each violation has a `severity` of "error" or "warning". `dormancy` is
 * { detected, markers, suspected[] }.
 * `agents` (name, file, description, dormant, trigger) is the input a roster generator needs:
 * a roster should be generated from the fleet, never typed.
 *
 * Node >= 22, standard library only. Self-contained: no import from any sibling plugin.
 */

import fs from 'node:fs';
import path from 'node:path';
import { stateFiles } from '../hooks/state-folders.mjs';
import { printJson, visibleLine } from '../lib/printable.mjs';

const MIN_DESCRIPTION = 40;
const FORBIDDEN_KEYS = ['permissionMode', 'mcpServers', 'hooks'];
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_DEPTH = 8;
const TRIGGER_LOOKAHEAD = 6; // lines after a dormancy heading that still belong to its trigger

/**
 * A routing key says when to delegate. These are the phrasings a "when to use" clause takes;
 * a description with none of them describes the role but does not route to it.
 */
const DEFAULT_WHEN = [
  String.raw`\buse\b[^.]{0,40}\b(when|before|after|whenever|if|for|to|proactively|instead|first|at)\b`,
  String.raw`\b(invoke|delegate|call|run|launch|trigger(?:ed)?)\b[^.]{0,40}\b(when|before|after|whenever|if|on|for)\b`,
  String.raw`\bwhen(ever)?\s+(the|a|an|you|someone|asked|there|your|any|one|work|it|they|we|users?)\b`,
  String.raw`\b(before|after)\s+(you|the|a|an|any|starting|finishing|writing|merging|releasing|shipping|editing|planning|implementing|opening)\b`,
  String.raw`\bproactively\b`,
  String.raw`^\s*dormant until:`,
].join('|');

const DEFAULT_RULES = {
  dormantMarker: String.raw`##\s+Status:\s*dormant\b`,
  dormantPrefix: String.raw`DORMANT until:`,
  whenPattern: DEFAULT_WHEN,
  triggerLabel: 'trigger',
  verifyLabel: 'verify',
  strictDescriptions: false,
};
const RULE_FLAGS = {
  '--dormant-marker': 'dormantMarker', '--dormant-prefix': 'dormantPrefix', '--when-pattern': 'whenPattern',
  '--trigger-label': 'triggerLabel', '--verify-label': 'verifyLabel',
};
/** Dormancy-like words in several languages, used only to notice what the markers missed. */
const DORMANCY_WORDS = /\b(dormant|dormiente|dormente|dormido|inactive|inattivo|suspended|sospeso|ruhend|inaktiv|inactif|latent)\b/i;
const DORMANCY_DESC = /^\s*["']?[A-Z\u00C0-\u00DD]{5,}\s+(until|fino a|bis|jusqu|hasta|ate)\b/;

/** A verify clause names a command or a file predicate if it has a code span, a path, or a test. */
const NAMES_COMMAND_OR_FILE = /`[^`]+`|\b(?:test|exists?|grep|git|node|npm|npx|curl|gh|ls|cat|diff|stat)\s+\S|\b[\w.-]+\/[\w./-]+|\b[\w-]+\.(?:md|json|jsonl|ya?ml|mjs|cjs|js|ts|sh|toml|txt|lock)\b/i;

/* ----------------------------------------------------------------- argv */

function parseArgs(argv) {
  const opts = { dirs: [], json: false, roster: null, help: false, errors: [], cli: {} };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') opts.json = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--roster') {
      const v = argv[i + 1];
      if (!v || v.startsWith('--')) opts.errors.push('--roster needs a file');
      else { opts.roster = v; i += 1; }
    } else if (a.startsWith('--roster=')) opts.roster = a.slice('--roster='.length);
    else if (a === '--strict-descriptions') opts.cli.strictDescriptions = true;
    else if (RULE_FLAGS[a.split('=')[0]]) {
      const flag = a.split('=')[0];
      const inline = a.includes('=');
      const v = inline ? a.slice(flag.length + 1) : argv[i + 1];
      if (v === undefined || (!inline && v.startsWith('--'))) opts.errors.push(`${flag} needs a value`);
      else { opts.cli[RULE_FLAGS[flag]] = v; if (!inline) i += 1; }
    } else if (a.startsWith('-')) opts.errors.push(`unknown option ${a}`);
    else opts.dirs.push(a);
  }
  return opts;
}

const USAGE = 'usage: node fleet-lint.mjs [<dir>...] [--json] [--roster <file>] [--strict-descriptions]\n'
  + '  [--dormant-marker <re>] [--dormant-prefix <re>] [--when-pattern <re>] [--trigger-label <re>] [--verify-label <re>]\n'
  + 'exit 0 clean | 1 violations | 2 could not measure (missing dir, unreadable file, zero agents)\n';

/* ---------------------------------------------------------------- rules */

function findConfig(start) {
  let dir = path.resolve(start);
  for (;;) {
    const file = stateFiles(dir, 'config.json').find((f) => fs.existsSync(f));
    if (file) return file;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** Defaults, then `business.fleetLint` from config, then the CLI. Throws on an invalid expression. */
export function buildRules(cli = {}, cwd = process.cwd()) {
  let fromConfig = {};
  const file = findConfig(cwd);
  if (file) {
    try {
      const j = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (j && typeof j.business === 'object' && j.business && typeof j.business.fleetLint === 'object' && j.business.fleetLint) fromConfig = j.business.fleetLint;
    } catch { /* an unreadable config is the same as none: the defaults apply */ }
  }
  const merged = { ...DEFAULT_RULES };
  const custom = [];
  for (const key of Object.keys(DEFAULT_RULES)) {
    const v = key in cli ? cli[key] : fromConfig[key];
    if (key === 'strictDescriptions') { if (v === true) merged[key] = true; continue; }
    if (typeof v === 'string' && v.trim() && v !== DEFAULT_RULES[key]) { merged[key] = v; custom.push(key); }
  }
  const re = {};
  for (const key of ['dormantMarker', 'dormantPrefix', 'whenPattern', 'triggerLabel', 'verifyLabel']) {
    try { re[key] = new RegExp(merged[key], 'i'); } catch (err) {
      throw new Error(`${key} is not a valid regular expression (${err.message})`);
    }
  }
  return {
    strict: merged.strictDescriptions,
    custom,
    source: merged,
    marker: new RegExp(`^(?:${merged.dormantMarker})`, 'i'),
    prefix: new RegExp(`^\\s*(?:${merged.dormantPrefix})\\s*`, 'i'),
    when: re.whenPattern,
    triggerLabel: new RegExp(`(?:${merged.triggerLabel})\\**\\s*:`, 'i'),
    verify: new RegExp(`(?:${merged.verifyLabel})\\**\\s*:\\s*(.*)`, 'i'),
  };
}

/* ------------------------------------------------------------- scanning */

const isMarkdown = (name) => name.toLowerCase().endsWith('.md');

/** Can an agent be behind this link? Not when it leads to a file of another kind. */
function mayHoldAgent(link) {
  if (isMarkdown(link)) return true;
  try { return isMarkdown(fs.realpathSync(link)) || !fs.statSync(link).isFile(); } catch { return true; }
}

function listMarkdown(dir, depth, found, unmeasured) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    unmeasured.push({ path: dir, reason: `cannot read directory (${err.code || 'error'})` });
    return;
  }
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, e.name);
    const notRead = e.name === 'node_modules' || e.name.startsWith('.');
    if (e.isDirectory() && depth < MAX_DEPTH && !notRead) listMarkdown(full, depth + 1, found, unmeasured);
    else if (e.isFile() && isMarkdown(e.name)) found.push(full);
    else if (e.isSymbolicLink() && (isMarkdown(e.name) || !notRead) && mayHoldAgent(full)) unmeasured.push({ path: full, reason: 'a symbolic link, which is not followed: what it points to was not read' });
  }
}

/**
 * Parse a role file. Frontmatter keys are top-level `key: value` lines; a value continues on
 * following indented lines (folded or literal scalars, wrapped plain scalars). Line numbers are
 * 1-based and refer to the file, not to the frontmatter.
 */
function parseRole(text) {
  const lines = text.split(/\r?\n/);
  const result = { lines, fm: null, fmEnd: -1, keys: new Map() };
  if (lines[0] !== '---') return result;
  let end = -1;
  for (let i = 1; i < lines.length; i += 1) if (lines[i].trimEnd() === '---') { end = i; break; }
  if (end < 0) { result.fm = 'unterminated'; return result; }
  result.fm = 'ok';
  result.fmEnd = end;
  let currentKey = null;
  for (let i = 1; i < end; i += 1) {
    const line = lines[i];
    const m = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (m && !/^\s/.test(line)) {
      let value = m[2].trim();
      if (/^[>|][+-]?$/.test(value)) value = '';
      currentKey = m[1];
      result.keys.set(currentKey, { line: i + 1, value });
    } else if (currentKey && /^\s+\S/.test(line)) {
      const k = result.keys.get(currentKey);
      k.value = `${k.value} ${line.trim()}`.trim();
    }
  }
  for (const k of result.keys.values()) k.value = k.value.replace(/^(["'])(.*)\1$/s, '$2');
  return result;
}

/** First dormancy heading in the body, with the text that belongs to its trigger. */
function bodyDormancy(role, rules) {
  for (let i = role.fmEnd + 1; i < role.lines.length; i += 1) {
    if (!rules.marker.test(role.lines[i])) continue;
    const parts = [role.lines[i]];
    for (let j = i + 1; j < role.lines.length && j <= i + TRIGGER_LOOKAHEAD; j += 1) {
      if (/^#{1,6}\s/.test(role.lines[j])) break;
      parts.push(role.lines[j]);
    }
    const text = parts.join('\n');
    const t = rules.triggerLabel.exec(text);
    return { line: i + 1, hasTriggerLabel: Boolean(t), trigger: t ? text.slice(t.index + t[0].length).trim() : '' };
  }
  return null;
}

function checkTrigger(trigger, rules) {
  const m = rules.verify.exec(trigger);
  if (!m) return 'has no `verify:` clause';
  const clause = m[1];
  if (!NAMES_COMMAND_OR_FILE.test(clause)) return `has a \`verify:\` clause that names neither a command nor a file predicate ("${clause.trim().slice(0, 60)}")`;
  return null;
}

/* --------------------------------------------------------------- roster */

function rosterNames(text) {
  try {
    const j = JSON.parse(text);
    const arr = Array.isArray(j) ? j : (j && Array.isArray(j.agents) ? j.agents : null);
    if (arr) return arr.map((x) => (typeof x === 'string' ? x : x && x.name)).filter((x) => typeof x === 'string' && x);
  } catch { /* not JSON: read it as text */ }
  const names = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const isHeaderRow = /^\s*\|/.test(line) && /^\s*\|[\s:|-]+\|?\s*$/.test(lines[i + 1] || '');
    if (/^\s*\|[\s:|-]+\|?\s*$/.test(line) || isHeaderRow) continue;
    const ticks = [...line.matchAll(/`([a-z0-9]+(?:-[a-z0-9]+)*)`/g)].map((m) => m[1]);
    if (/^\s*(?:[-*+]\s+|\d+[.)]\s+|\|)/.test(line) && ticks.length) { names.push(ticks[0]); continue; }
    const bare = /^\s*(?:[-*+]\s+|\|\s*)([a-z0-9]+(?:-[a-z0-9]+)*)\s*(?:$|[|:—–-]\s|\s)/.exec(line);
    if (bare) names.push(bare[1]);
  }
  return names;
}

/* ------------------------------------------------------------------ run */

export function lintFleet(dirs, rosterFile, rules = buildRules({}, process.cwd())) {
  const violations = [];
  const unmeasured = [];
  const agents = [];
  const add = (file, line, check, message) => {
    const severity = check === 'description-when' && !rules.strict ? 'warning' : 'error';
    violations.push({ file, line, check, severity, message });
  };
  let rosterSuspect = false;
  let unreadPlaces = 0; // where an agent of the roster may be, and nobody could look

  for (const dir of dirs) {
    let st;
    try { st = fs.statSync(dir); } catch (err) {
      unmeasured.push({ path: dir, reason: err.code === 'ENOENT' ? 'directory does not exist' : `cannot stat (${err.code || 'error'})` });
      unreadPlaces += 1;
      continue;
    }
    if (!st.isDirectory()) { unreadPlaces += 1; unmeasured.push({ path: dir, reason: 'not a directory' }); continue; }
    const files = [];
    const before = unmeasured.length;
    listMarkdown(dir, 0, files, unmeasured);
    unreadPlaces += unmeasured.length - before;
    let read = 0;
    for (const file of files) {
      let text;
      try { text = fs.readFileSync(file, 'utf8'); } catch (err) {
        unmeasured.push({ path: file, reason: `cannot read file (${err.code || 'error'})` });
        unreadPlaces += 1;
        continue;
      }
      read += 1;
      agents.push(lintOne(file, text, add, rules));
    }
    if (files.length === 0) unmeasured.push({ path: dir, reason: 'zero agents found (no *.md files)' });
    else if (read === 0) unmeasured.push({ path: dir, reason: 'no agent file could be read' });
  }

  // 2. duplicate names across every scanned directory
  const byName = new Map();
  for (const a of agents) if (a.name) byName.set(a.name, [...(byName.get(a.name) || []), a]);
  for (const [name, group] of byName) {
    if (group.length < 2) continue;
    for (const a of group) {
      const others = group.filter((o) => o !== a).map((o) => o.file).join(', ');
      add(a.file, a.nameLine, 'name-duplicate', `name "${name}" is also declared in ${others}; one of them is unreachable`);
    }
  }

  // 6. roster drift
  if (rosterFile) {
    let text = null;
    try { text = fs.readFileSync(rosterFile, 'utf8'); } catch (err) {
      unmeasured.push({ path: rosterFile, reason: `cannot read roster (${err.code || 'error'})` });
    }
    if (text !== null) {
      rosterSuspect = DORMANCY_WORDS.test(text);
      const named = new Set(rosterNames(text));
      if (named.size === 0) unmeasured.push({ path: rosterFile, reason: 'roster names no role (empty or unrecognised format)' });
      const onDisk = new Set(agents.map((a) => a.name || path.basename(a.file, '.md')));
      for (const n of [...named].sort()) {
        if (onDisk.has(n)) continue;
        if (unreadPlaces) unmeasured.push({ path: rosterFile, reason: `roster names "${n}", which may be in a file or a directory that could not be read` });
        else add(rosterFile, rosterLine(text, n), 'roster-drift', `roster names "${n}" but no such agent exists on disk`);
      }
      if (named.size > 0) for (const a of agents) {
        const n = a.name || path.basename(a.file, '.md');
        if (!named.has(n)) add(a.file, 1, 'roster-drift', `agent "${n}" exists on disk but is not named in ${rosterFile}`);
      }
    }
  }

  const detected = agents.filter((a) => a.dormant).length;
  const suspected = agents.filter((a) => a.suspectDormant).map((a) => a.file);
  const dormancy = { detected, markers: { ...rules.source, custom: rules.custom }, suspected, rosterMentionsDormancy: rosterSuspect };
  for (const a of agents) delete a.suspectDormant;
  return { dirs, agents, violations, unmeasured, dormancy };
}

function rosterLine(text, name) {
  const i = text.split(/\r?\n/).findIndex((l) => l.includes(name));
  return i < 0 ? 1 : i + 1;
}

function lintOne(file, text, add, rules) {
  const role = parseRole(text);
  const info = { name: null, nameLine: 1, file, description: null, dormant: false, trigger: null };
  const base = path.basename(file, '.md');
  if (role.fm === null) {
    add(file, 1, 'frontmatter', 'no frontmatter block: the file must start with `---`');
    add(file, 1, 'name-frontmatter', '`name:` is missing');
    return info;
  }
  if (role.fm === 'unterminated') {
    add(file, 1, 'frontmatter', 'frontmatter block is never closed with `---`');
    return info;
  }

  // 1. name
  const nameKey = role.keys.get('name');
  if (!nameKey || !nameKey.value) add(file, nameKey ? nameKey.line : 1, 'name-frontmatter', '`name:` is missing');
  else {
    info.name = nameKey.value;
    info.nameLine = nameKey.line;
    if (!KEBAB.test(nameKey.value)) add(file, nameKey.line, 'name-frontmatter', `name "${nameKey.value}" is not kebab-case`);
    if (nameKey.value !== base) add(file, nameKey.line, 'name-frontmatter', `name "${nameKey.value}" differs from the filename "${base}.md"`);
  }

  // 3. description
  const desc = role.keys.get('description');
  info.description = desc ? desc.value : null;
  const dormantPrefix = Boolean(desc && rules.prefix.test(desc.value));
  if (!desc || !desc.value) add(file, desc ? desc.line : 1, 'description', '`description:` is missing; it is the routing key');
  else {
    if (desc.value.length < MIN_DESCRIPTION) add(file, desc.line, 'description', `description is ${desc.value.length} characters; the minimum is ${MIN_DESCRIPTION}`);
    if (!rules.when.test(desc.value) && !dormantPrefix) add(file, desc.line, 'description-when', 'description has no "when to use" clause (for example "Use when …"); without it nothing routes to this role');
  }

  // 4 + 5. dormancy
  const body = bodyDormancy(role, rules);
  info.dormant = Boolean(body) || dormantPrefix;
  if (!info.dormant) {
    const headingLike = role.lines.slice(role.fmEnd + 1).some((l) => /^#{1,6}\s/.test(l) && DORMANCY_WORDS.test(l));
    if (headingLike || (desc && DORMANCY_DESC.test(desc.value))) info.suspectDormant = true;
  }
  if (body && !dormantPrefix) add(file, body.line, 'dormancy-mismatch', `body has a dormancy section (/${rules.source.dormantMarker}/) but the description does not begin with the dormant prefix (/${rules.source.dormantPrefix}/)`);
  if (dormantPrefix && !body) add(file, desc.line, 'dormancy-mismatch', `description begins with the dormant prefix (/${rules.source.dormantPrefix}/) but the body has no dormancy section (/${rules.source.dormantMarker}/ ... trigger:)`);
  if (body) {
    if (!body.hasTriggerLabel) add(file, body.line, 'trigger-unverifiable', 'dormancy heading carries no `trigger:`');
    else {
      info.trigger = body.trigger;
      const why = checkTrigger(body.trigger, rules);
      if (why) add(file, body.line, 'trigger-unverifiable', `dormancy trigger ${why}`);
    }
  }
  if (dormantPrefix) {
    const why = checkTrigger(desc.value, rules);
    if (why) add(file, desc.line, 'trigger-unverifiable', `dormancy trigger in the description ${why}`);
    if (!info.trigger) info.trigger = desc.value.replace(rules.prefix, '');
  }

  // 7. keys the loader discards
  for (const key of FORBIDDEN_KEYS) {
    const k = role.keys.get(key);
    if (k) add(file, k.line, 'forbidden-key', `\`${key}\` is set in frontmatter; the plugin loader discards it and warns on every load`);
  }
  return info;
}

/** The sentence that keeps "0 dormant" from being read as a finding; null when nothing needs saying. */
function dormancyNote(d) {
  if (d.detected > 0) return null;
  const m = d.markers;
  const used = `dormant-marker /${m.dormantMarker}/, dormant-prefix /${m.dormantPrefix}/`;
  const files = d.suspected.slice(0, 3).join(', ');
  if (d.suspected.length || d.rosterMentionsDormancy) {
    const where = [d.suspected.length ? `${d.suspected.length} file(s) (${files}${d.suspected.length > 3 ? ', ...' : ''})` : null, d.rosterMentionsDormancy ? 'the roster' : null].filter(Boolean).join(' and ');
    return `note: 0 dormant roles DETECTED with these markers (${used}), but ${where} contain dormancy-like text they did not match. That is not "no dormant roles": pass --dormant-marker/--dormant-prefix or set business.fleetLint in .emberdoor/config.json.`;
  }
  if (m.custom.length) return `note: 0 dormant roles detected with non-default markers (${used}); a fleet that declares dormancy in another form was not seen.`;
  return null;
}

/* ----------------------------------------------------------------- main */

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { process.stdout.write(USAGE); return 0; }
  if (opts.errors.length) { process.stderr.write(`fleet-lint: ${visibleLine(opts.errors.join('; '))}\n${USAGE}`); return 2; }
  const dirs = opts.dirs.length ? opts.dirs : [path.join(process.cwd(), '.claude', 'agents')];
  let rules;
  try { rules = buildRules(opts.cli, process.cwd()); } catch (err) {
    process.stderr.write(`fleet-lint: ${visibleLine(err.message)}\n`);
    return 2;
  }
  const result = lintFleet(dirs, opts.roster, rules);
  const errors = result.violations.filter((v) => v.severity === 'error').length;
  const warnings = result.violations.length - errors;
  const exit = errors ? 1 : (result.unmeasured.length ? 2 : 0);
  const counts = { agents: result.agents.length, dormant: result.dormancy.detected, violations: result.violations.length, errors, warnings, unmeasured: result.unmeasured.length };

  if (opts.json) {
    process.stdout.write(`${printJson({ ...result, counts, exit })}\n`);
    return exit;
  }
  for (const v of result.violations) process.stdout.write(`${visibleLine(`${v.file}:${v.line}: ${v.severity === 'warning' ? 'warning ' : ''}[${v.check}] ${v.message}`)}\n`);
  for (const u of result.unmeasured) process.stdout.write(`${visibleLine(`${u.path}: [could-not-measure] ${u.reason}`)}\n`);
  const note = dormancyNote(result.dormancy);
  if (note) process.stdout.write(`${visibleLine(note)}\n`);
  const verdict = exit === 0 ? (warnings ? 'clean (warnings only)' : 'clean') : exit === 1 ? `violations found${counts.unmeasured ? '; something was not measured, see above' : ''}` : 'COULD NOT MEASURE - this is not a pass';
  process.stdout.write(`fleet-lint: ${counts.agents} agents (${counts.dormant} dormant detected), ${errors} errors, ${warnings} warnings, ${counts.unmeasured} unmeasured -> ${verdict}\n`);
  return exit;
}

import { startedDirectly } from '../lib/entry.mjs';
if (startedDirectly(import.meta.url)) {
  try {
    process.exitCode = main();
  } catch (err) {
    process.stderr.write(`fleet-lint: unexpected failure, nothing was measured: ${visibleLine(err && err.message)}\n`);
    process.exitCode = 2;
  }
}
