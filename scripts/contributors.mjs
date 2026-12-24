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
// Exit codes: 0 nothing to change, or written; 1 there is a difference and nothing was written;
// 2 could not measure (gh, an unreadable answer, or an invalid data file).
// A review without a comment on a line, and design work, are not visible here: add them by hand.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { KINDS, LOGIN, loginHash, validate } from './lib/contributors.mjs';
import { readGitHub } from './lib/contributors-github.mjs';
import { gh as runGh } from './github-roadmap-sync.mjs';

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

/** A new data object without that person, remembering not to propose them again. */
export function leaveOut(data, login) {
  if (login.toLowerCase() === data.creator.github.toLowerCase()) throw new Error('the creator cannot be left out');
  const hash = loginHash(login);
  const people = data.people.filter((p) => p.github.toLowerCase() !== login.toLowerCase());
  const lines = [
    ...(people.length < data.people.length ? [`- ${login}: removed from the list`] : []),
    ...(data.leftOut.includes(hash) ? [] : [`+ ${login}: recorded as left out`]),
  ];
  return { lines, data: { ...data, people, leftOut: [...new Set([...data.leftOut, hash])] } };
}

export async function run(argv, { gh = runGh, log = console.log, today = () => new Date().toISOString().slice(0, 10) } = {}) {
  try {
    const args = parseArgs(argv);
    const data = load(args.data);
    const change = args.leaveOut === null
      ? merge(data, await readGitHub({ gh, repository: data.repository, creator: data.creator.github, leftOut: data.leftOut }))
      : leaveOut(data, args.leaveOut);
    if (change.lines.length === 0) { log('Nothing to change.'); return 0; }
    change.lines.forEach((l) => log(l));
    if (!args.apply) { log('Nothing was written. Add --apply to write it.'); return 1; }
    const next = { ...change.data, checkedOn: today() };
    const errors = validate(next);
    if (errors.length) throw new Error(`refusing to write: ${errors.join('; ')}`);
    fs.writeFileSync(args.data, `${JSON.stringify(next, null, 2)}\n`);
    log(`Written to ${args.data}. Run \`npm run gen\` in site/.`);
    return 0;
  } catch (e) {
    log(`contributors: could not measure: ${e.message}`);
    return 2;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await run(process.argv.slice(2));
}
