#!/usr/bin/env node
/**
 * Does a build take the same parts every time? It counts what is not fixed to one content, and downloads nothing.
 *
 *   node check-pins.mjs [<project folder>]
 *
 * Exit 1 names: a GitHub Action not fixed to a full commit, a base image with no digest, a script piped from the network
 * into a shell, an npm package in the lock file with no integrity hash or fetched over plain http, and a package.json with
 * dependencies and no lock file. Exit 0: none of these in the files that are there. 2: could not measure: none of these
 * files, one that cannot be read, or an image named by a variable. It does not say whether a part is safe, only whether
 * it can change under you. Lock files of other package managers are named as not read.
 */
import fs from 'node:fs';
import path from 'node:path';

import { isObject, runCheck, oneLine, unread } from '../lib/check-frame.mjs';
import { sources, workflows } from './shared/files.mjs';

const DOCKERFILE = /^(?:.*\.)?(?:Dockerfile|Containerfile)(?:\..+)?$/i;
const OTHER_LOCKS = ['yarn.lock', 'pnpm-lock.yaml', 'bun.lock', 'bun.lockb'];
const PIPED = /\b(?:curl|wget)\b[^|#\n]*\|\s*(?:sudo\s+(?:-\S+\s+)*)?(?:ba|z|da)?sh\b/;
const lines = (text) => text.split(/\r?\n/).map((line, i) => ({ line, n: i + 1 })).filter(({ line }) => !/^\s*#/.test(line));
const nothing = { found: [], unseen: [] };

function actions({ rel, text }) {
  const used = lines(text).flatMap(({ line, n }) => { const m = /^\s*(?:-\s+)?["']?uses["']?\s*:\s*["']?([^\s"'#]+)/.exec(line); return m ? [{ ref: m[1], n }] : []; });
  const loose = used.filter(({ ref }) => !ref.startsWith('./') && !(ref.startsWith('docker://') ? /@sha256:[0-9a-f]{64}$/ : /@[0-9a-f]{40}$/).test(ref));
  return { found: loose.map(({ ref, n }) => `${rel}:${n} ${ref} is not fixed to a commit`), unseen: [] };
}

function images({ rel, text }) {
  const stages = new Set();
  const out = { found: [], unseen: [] };
  for (const { line, n } of lines(text)) {
    const m = /^\s*FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+(\S+))?/i.exec(line);
    if (!m) continue;
    const [, image, stage] = m;
    if (/[<>]/.test(image)) out.unseen.push(`${rel}:${n} a template whose image is not filled in`);
    else if (image.includes('$') && !/@sha256:[0-9a-f]{64}$/.test(image)) out.unseen.push(`${rel}:${n} an image named by a variable`);
    else if (image !== 'scratch' && !stages.has(image.toLowerCase()) && !/@sha256:[0-9a-f]{64}$/.test(image)) out.found.push(`${rel}:${n} ${image} has no digest`);
    if (stage) stages.add(stage.toLowerCase());
  }
  return out;
}

const piped = ({ rel, text }) => ({ found: lines(text).filter(({ line }) => PIPED.test(line)).map(({ n }) => `${rel}:${n} runs a script from the network with no checksum`), unseen: [] });

function lockFile({ rel, text }) {
  let doc;
  try { doc = JSON.parse(text); } catch { return { found: [], unseen: [`${rel} is not JSON`] }; }
  if (!isObject(doc?.packages)) return { found: [], unseen: [`${rel} is in the old form, with no list of packages`] };
  const installed = Object.entries(doc.packages).filter(([where, p]) => where.includes('node_modules/') && isObject(p) && !p.link && !p.inBundle);
  return { unseen: [], found: installed.flatMap(([where, p]) => {
    const name = where.slice(where.lastIndexOf('node_modules/') + 13);
    if (/^http:/.test(p.resolved ?? '')) return [`${rel} ${name} comes over plain http`];
    return p.integrity ? [] : [`${rel} ${name} has no integrity hash`];
  }) };
}

/** A package.json with dependencies needs a lock file beside it or above it, up to the project folder. */
function unlocked(root, { rel, text }) {
  let doc;
  try { doc = JSON.parse(text); } catch { return { found: [], unseen: [`${rel} is not JSON`] }; }
  if (!['dependencies', 'devDependencies', 'optionalDependencies'].some((k) => Object.keys(doc?.[k] ?? {}).length)) return nothing;
  let folder = path.dirname(path.join(root, rel));
  for (;;) {
    if (['package-lock.json', 'npm-shrinkwrap.json'].some((f) => fs.existsSync(path.join(folder, f)))) return nothing;
    const other = OTHER_LOCKS.find((f) => fs.existsSync(path.join(folder, f)));
    if (other) return { found: [], unseen: [`${path.relative(root, path.join(folder, other)).split(path.sep).join('/')} was not read`] };
    if (folder === root || path.dirname(folder) === folder) return { found: [`${rel} has dependencies and no lock file`], unseen: [] };
    folder = path.dirname(folder);
  }
}

runCheck((argv) => {
  if (argv.length > 1 || argv[0]?.startsWith('--')) return unread('usage: check-pins.mjs [<project folder>]');
  const root = path.resolve(argv[0] ?? '.');
  if (!fs.statSync(root, { throwIfNoEntry: false })?.isDirectory()) return unread('that folder is not there');
  const flows = workflows(root);
  const rest = sources(root, (name) => DOCKERFILE.test(name) || /\.(?:sh|bash)$/.test(name) || ['package.json', 'package-lock.json', 'npm-shrinkwrap.json'].includes(name));
  const is = (re) => rest.files.filter((f) => re.test(path.posix.basename(f.rel)));
  const docker = rest.files.filter((f) => DOCKERFILE.test(path.posix.basename(f.rel)));
  const read = [...flows.files.map(actions), ...docker.map(images), ...[...flows.files, ...docker, ...is(/\.(?:sh|bash)$/)].map(piped), ...is(/^(?:package-lock|npm-shrinkwrap)\.json$/).map(lockFile), ...is(/^package\.json$/).map((f) => unlocked(root, f))];
  const found = read.flatMap((r) => r.found);
  const unseen = [...new Set([...flows.problems, ...rest.problems, ...read.flatMap((r) => r.unseen)])];
  if (!read.length) return unread([...unseen, 'no workflow, image file, shell script or package.json here']);
  found.forEach((f) => console.log(oneLine(f)));
  console.log(`${flows.files.length + rest.files.length} file(s) read, ${found.length} part(s) that can change under you`);
  if (unseen.length) unread(unseen);
  return found.length ? 1 : unseen.length ? 2 : 0;
});
