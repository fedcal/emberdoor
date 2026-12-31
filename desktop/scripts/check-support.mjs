#!/usr/bin/env node
// check-support (ROADMAP M170): is the Electron this application is built with still supported?
//
//   node desktop/scripts/check-support.mjs [--package <package.json>] [--releases <releases.json>]
//
// Electron supports its latest three stable majors
// (https://www.electronjs.org/docs/latest/tutorial/electron-timelines, read 2026-12-31). The releases are
// read from the project's own list, so a new major moves the window on the day it is published.
// Exit 0 supported, 1 out of support, 2 could not learn it: no answer, a list it cannot read, or a version
// that is not pinned exactly.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LIST = 'https://releases.electronjs.org/releases.json';
const SUPPORTED_MAJORS = 3;
const EXACT = /^(\d+)\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

const option = (name) => { const at = process.argv.indexOf(name); return at === -1 ? null : process.argv[at + 1] ?? ''; };
const unknown = (why) => { process.stderr.write(`check-support: could not learn it: ${why}\n`); process.exitCode = 2; };

async function main() {
  const file = option('--package') ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'package.json');
  const version = JSON.parse(fs.readFileSync(file, 'utf8')).devDependencies?.electron;
  const used = EXACT.exec(version ?? '');
  if (!used) return unknown(`devDependencies.electron is not one exact version: ${version ?? 'absent'}`);

  const local = option('--releases');
  let text;
  if (local === null) {
    const answer = await fetch(LIST, { signal: AbortSignal.timeout(30_000) });
    if (!answer.ok) return unknown(`${LIST} answered HTTP ${answer.status}`);
    text = await answer.text();
  } else text = fs.readFileSync(local, 'utf8');

  const releases = JSON.parse(text);
  const stable = (Array.isArray(releases) ? releases : [])
    .map((r) => EXACT.exec(r?.version ?? ''))
    .filter((m) => m && !m[2])
    .map((m) => Number(m[1]));
  const window = [...new Set(stable)].sort((a, b) => b - a).slice(0, SUPPORTED_MAJORS);
  if (window.length < SUPPORTED_MAJORS) return unknown('the list does not name three stable majors');
  const major = Number(used[1]);
  if (major > window[0] && !used[2]) return unknown(`the list does not know Electron ${version} yet`);
  const supported = window.includes(major);
  process.stdout.write(`check-support: Electron ${version} is ${supported ? 'supported' : 'out of support'}: the supported majors are ${window.join(', ')}\n`);
  process.exitCode = supported ? 0 : 1;
  return undefined;
}

main().catch((err) => unknown(err.cause?.code ?? err.code ?? err.message));
