/**
 * data/stacks.json, read and compiled, with the stacks a project declares ahead of it (ROADMAP M94).
 *
 *   loadStacks()             the data, with its command patterns compiled
 *   stacksFor(cfg, data)     the same with `verify.stacks` of .foundry/config.json first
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
  const runners = Object.fromEntries(Object.entries(raw.runners ?? {}).map(([id, spec]) => [id, Object.fromEntries(
    Object.entries(spec).map(([k, source]) => [k, new RegExp(source, 'gm')]),
  )]));
  const data = {
    ...raw,
    patterns,
    runnerPatterns: runners,
    wrappers: (raw.wrappers ?? []).map((w) => w.map((t) => t.toLowerCase())).sort((a, b) => b.length - a.length),
    docExtensions: new Set(raw.docExtensions ?? []),
    scratchPrefixes: raw.scratchPrefixes ?? [],
  };
  if (file === STACKS_FILE) cached = data;
  return data;
}

/**
 * The data with the project's own stacks ahead of it. `verify.stacks` in .foundry/config.json is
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
