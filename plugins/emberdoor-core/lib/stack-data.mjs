/**
 * data/stacks.json, read and compiled, with the stacks a project declares ahead of it (ROADMAP M94).
 *
 *   loadStacks()             the data, with its command patterns compiled
 *   stacksFor(cfg, data)     the same with `verify.stacks` of .emberdoor/config.json first
 *
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { commandName } from './switchboard-write.mjs';

export const KINDS = Object.freeze(['test', 'build', 'lint', 'typecheck']);
/** What a command in a receipt can be: a KIND, or `check` — a check the project defines whose kind nothing names. */
export const RUN_KINDS = Object.freeze([...KINDS, 'check']);
export const STACKS_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'stacks.json');

export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const words = (cmd) => String(cmd).trim().split(/\s+/).filter(Boolean);

function compile(entry, kind, stack) {
  const cmd = typeof entry === 'string' ? entry : entry.cmd;
  const [head, ...rest] = words(cmd);
  return { name: commandName(head), rest, kind, stack, runner: typeof entry === 'string' ? null : entry.runner ?? null, cmd };
}

const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

/** One entry of `neutralisers.by`: an option or word, `{re}` on the whole word, `{option, value}`, or a legacy pair. */
function compileEntry(e) {
  if (typeof e === 'string') return { text: e };
  if (Array.isArray(e) && e.length === 2) return { pair: e };
  if (isObject(e) && typeof e.re === 'string') return { re: new RegExp(e.re) };
  if (isObject(e) && Array.isArray(e.option) && typeof e.value === 'string') return { option: strings(e.option), value: new RegExp(e.value) };
  throw new Error(`neutralisers.by: an entry that is not understood: ${JSON.stringify(e).slice(0, 80)}`);
}

function compileNeutralisers(n) {
  return {
    any: new Set(strings(n.any)),
    maySkip: new Set(strings(n.maySkip)),
    patterns: strings(n.patterns).map((s) => new RegExp(s, 'i')),
    filterOption: new RegExp(n.filterOption ?? '(?!)'),
    filterNothing: new RegExp(n.filterNothing ?? '(?!)'),
    by: Object.fromEntries(Object.entries(isObject(n.by) ? n.by : {}).map(([name, list]) => [name, (Array.isArray(list) ? list : []).map(compileEntry)])),
  };
}

function compileEnvironment(e) {
  return {
    program: new Set(strings(e.program)),
    optionVariables: isObject(e.optionVariables) ? e.optionVariables : {},
    optionName: new RegExp(e.optionName ?? '(?!)'),
    toolDirs: strings(e.toolDirs).map((s) => new RegExp(s, 'i')),
  };
}

let cached = null;
/** Read and compile the data. Throws when the file cannot be read or is not the expected shape. */
export function loadStacks(file = STACKS_FILE) {
  if (file === STACKS_FILE && cached) return cached;
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!isObject(raw) || !Array.isArray(raw.stacks) || !isObject(raw.runners ?? {})) throw new Error(`${file}: not a stacks file`);
  const patterns = [];
  for (const stack of raw.stacks) {
    for (const [kind, entries] of Object.entries(stack.recognise ?? {})) {
      if (!KINDS.includes(kind)) throw new Error(`${file}: stack ${stack.id} recognises unknown kind "${kind}"`);
      for (const entry of entries) patterns.push(compile(entry, kind, stack.id));
    }
  }
  // Longest pattern first: `tsc --build` is a build, `tsc` alone is a typecheck.
  patterns.sort((a, b) => b.rest.length - a.rest.length);
  // A runner's patterns are compiled; its flags (anchored, alwaysPrints, sum) are kept as they are.
  const runners = Object.fromEntries(Object.entries(raw.runners ?? {}).map(([id, spec]) => [id, Object.fromEntries(
    Object.entries(spec).map(([k, v]) => [k, typeof v === 'string' ? new RegExp(v, 'gm') : v]),
  )]));
  const data = {
    ...raw,
    patterns,
    runnerPatterns: runners,
    wrappers: (raw.wrappers ?? []).map((w) => w.map((t) => t.toLowerCase())).sort((a, b) => b.length - a.length),
    docExtensions: new Set(raw.docExtensions ?? []),
    scratchPrefixes: raw.scratchPrefixes ?? [],
    neutral_: compileNeutralisers(raw.neutralisers ?? {}),
    environment_: compileEnvironment(raw.environment ?? {}),
    programNames_: Object.entries(raw.programNames ?? {}).map(([name, s]) => [name, new RegExp(s)]),
    noTests_: (raw.noTests ?? []).map((s) => new RegExp(s, 'm')),
    testsRan_: (raw.testsRan ?? []).map((s) => new RegExp(s, 'm')),
    notChecks_: new Set(raw.neutral?.notChecks ?? []),
  };
  if (file === STACKS_FILE) cached = data;
  return data;
}

/**
 * The data with the project's own stacks ahead of it. `verify.stacks` in .emberdoor/config.json is
 * a list of entries shaped like those of data/stacks.json (`profile.<kind>` may also be a plain
 * command string): a stack is added without touching a plugin file, and one with the id of a
 * shipped stack replaces it. The configuration file is write-gated, so an agent cannot declare
 * `true` to be the project's test command.
 */
export function stacksFor(cfg = {}, data = loadStacks()) {
  const own = Array.isArray(cfg?.verify?.stacks) ? cfg.verify.stacks.filter((x) => isObject(x) && typeof x.id === 'string') : [];
  if (!own.length) return data;
  const stacks = own.map((stack) => ({
    ...stack,
    markers: Array.isArray(stack.markers) ? stack.markers : [],
    recognise: isObject(stack.recognise) ? stack.recognise : {},
    profile: Object.fromEntries(Object.entries(isObject(stack.profile) ? stack.profile : {}).map(([kind, v]) => [kind,
      (Array.isArray(v) ? v : [v]).map((e) => (typeof e === 'string' ? { cmd: e } : e)).filter((e) => typeof e?.cmd === 'string')])),
  }));
  const ids = new Set(stacks.map((x) => x.id));
  const patterns = [];
  for (const stack of stacks) {
    for (const [kind, entries] of Object.entries(stack.recognise)) {
      if (!KINDS.includes(kind) || !Array.isArray(entries)) continue;
      for (const entry of entries) if (typeof entry === 'string' || typeof entry?.cmd === 'string') patterns.push(compile(entry, kind, stack.id));
    }
    // What a stack proposes it also recognises: declaring the command once is enough.
    for (const [kind, entries] of Object.entries(stack.profile)) {
      if (KINDS.includes(kind)) for (const e of entries) patterns.push(compile(e.cmd, kind, stack.id));
    }
  }
  patterns.sort((x, y) => y.rest.length - x.rest.length);
  return { ...data, stacks: [...stacks, ...data.stacks.filter((x) => !ids.has(x.id))], patterns: [...patterns, ...data.patterns.filter((x) => !ids.has(x.stack))] };
}
