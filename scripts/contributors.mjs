#!/usr/bin/env node
// Propose additions to scripts/data/contributors.json from GitHub's public contributors, pull
// requests, issues and review comments. It only adds: names, links and kinds already written stay.
//
// Usage:
//   node scripts/contributors.mjs                       dry run (default): prints the difference, writes nothing
//   node scripts/contributors.mjs --apply               write the difference
//   node scripts/contributors.mjs --leave-out <login>   someone asked not to be listed (add --apply to write)
//   --data <file>   another data file
//
// Who asked not to be listed is kept in `contributors.leave-out` beside the data file, one login per line
// (`#` starts a comment). Git ignores it: it exists only on the machine that runs this script, so copy it
// before running --apply anywhere else. The removal itself stays visible in the project's history.
//
// Exit codes: 0 nothing to change, or written; 1 there is a difference and nothing was written;
// 2 could not measure (gh, an unreadable answer, or an invalid data file).
// A review without a comment on a line, and design work, are not visible here: add them by hand.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { KINDS, LOGIN, validate } from './lib/contributors.mjs';
import { startedDirectly } from './lib/entry.mjs';
import { readGitHub } from './lib/contributors-github.mjs';
import { gh as runGh } from './github-roadmap-sync.mjs';
import { visibleLine } from '../plugins/emberdoor-core/lib/printable.mjs';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'contributors.json');

function parseArgs(argv) {
  const out = { apply: false, leaveOut: null, data: DATA };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--apply') { out.apply = true; continue; }
    const key = { '--leave-out': 'leaveOut', '--data': 'data' }[argv[i]];
    if (!key || argv[i + 1] === undefined || argv[i + 1].startsWith('--')) throw new Error(`unknown argument or missing value: ${argv[i]}`);
    out[key] = argv[i + 1];
    i += 1;
  }
  if (out.leaveOut !== null && !LOGIN.test(out.leaveOut)) throw new Error('--leave-out needs a GitHub login');
  return out;
}

function load(file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const errors = validate(data);
  if (errors.length) throw new Error(`${file}: ${errors.join('; ')}`);
  return data;
}

const leaveOutFile = (data) => path.join(path.dirname(data), 'contributors.leave-out');

/** The logins that must not be proposed. No file means nobody; a file that cannot be read is an error. */
function readLeftOut(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
  const logins = text.split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean);
  if (!logins.every((l) => LOGIN.test(l))) throw new Error(`${file}: every line must be a GitHub login`);
  return logins.map((l) => l.toLowerCase());
}

/** A new data object with the additions, and one line per addition. Nothing is removed. */
export function merge(data, found) {
  const known = new Map(data.people.map((p) => [p.github.toLowerCase(), p]));
  const lines = [];
  const updated = new Map();
  const added = [];
  for (const p of found.people) {
    const old = known.get(p.github.toLowerCase());
    if (!old) {
      added.push(p);
      lines.push(`+ ${p.github}: ${p.contributions.join(', ')}, since ${p.since}`);
      continue;
    }
    const fresh = p.contributions.filter((k) => !old.contributions.includes(k));
    if (fresh.length === 0) continue;
    updated.set(old.github, { ...old, contributions: KINDS.filter((k) => old.contributions.includes(k) || fresh.includes(k)) });
    lines.push(`~ ${old.github}: add ${fresh.join(', ')}`);
  }
  const bots = found.automations.filter((a) => !data.automations.some((b) => b.github === a.github));
  lines.push(...bots.map((a) => `+ ${a.github} (automation)`));
  const byDay = (a, b) => a.since.localeCompare(b.since) || a.github.localeCompare(b.github);
  return {
    lines,
    data: {
      ...data,
      people: [...data.people.map((p) => updated.get(p.github) ?? p), ...[...added].sort(byDay)],
      automations: [...data.automations, ...bots].sort((a, b) => a.github.localeCompare(b.github)),
    },
  };
}

/** A new data object and left-out list without that person. */
export function leaveOut(data, leftOut, login) {
  if (login.toLowerCase() === data.creator.github.toLowerCase()) throw new Error('the creator cannot be left out');
  const name = login.toLowerCase();
  const people = data.people.filter((p) => p.github.toLowerCase() !== name);
  const lines = [
    ...(people.length < data.people.length ? [`- ${login}: removed from the list`] : []),
    ...(leftOut.includes(name) ? [] : [`+ ${login}: noted in contributors.leave-out, which is not committed`]),
  ];
  return { lines, data: { ...data, people }, leftOut: [...new Set([...leftOut, name])] };
}

export async function run(argv, { gh = runGh, log = console.log, today = () => new Date().toISOString().slice(0, 10) } = {}) {
  try {
    const args = parseArgs(argv);
    const data = load(args.data);
    const local = leaveOutFile(args.data);
    const leftOut = readLeftOut(local);
    const change = args.leaveOut === null
      ? merge(data, await readGitHub({ gh, repository: data.repository, creator: data.creator.github, leftOut }))
      : leaveOut(data, leftOut, args.leaveOut);
    if (change.lines.length === 0) { log('Nothing to change.'); return 0; }
    change.lines.forEach((l) => log(visibleLine(l)));
    if (!args.apply) { log('Nothing was written. Add --apply to write it.'); return 1; }
    const next = { ...change.data, checkedOn: today() };
    const errors = validate(next);
    if (errors.length) throw new Error(`refusing to write: ${errors.join('; ')}`);
    // The note first: a removal that is not remembered would be proposed again.
    if (change.leftOut) fs.writeFileSync(local, `${change.leftOut.join('\n')}\n`);
    fs.writeFileSync(args.data, `${JSON.stringify(next, null, 2)}\n`);
    log(`Written to ${visibleLine(args.data)}. Run \`npm run gen\` in site/.`);
    return 0;
  } catch (e) {
    log(visibleLine(`contributors: could not measure: ${e.message}`));
    return 2;
  }
}

if (startedDirectly(import.meta.url)) {
  process.exitCode = await run(process.argv.slice(2));
}
