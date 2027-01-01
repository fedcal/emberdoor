/**
 * The versions a lockfile fixed, and how two versions compare. Node standard library only.
 *
 *   installed(dir, name)   { versions, file } from the nearest lockfile, or { problem }.
 *   inRanges(version, ranges)   true when version is in one [from, before) range.
 */

import path from 'node:path';

import { readJson, readText, upwards } from '../node-typescript/project.mjs';

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

function fromNpm(file, name) {
  const { doc, problem, missing } = readJson(file);
  if (missing) return null;
  if (problem) return { problem };
  if (!doc.packages) return { problem: 'package-lock.json is of the old form, without "packages"' };
  const suffix = `node_modules/${name}`;
  const versions = Object.entries(doc.packages).filter(([key]) => key === suffix || key.endsWith(`/${suffix}`)).map(([, p]) => p.version);
  return { versions: versions.filter((v) => typeof v === 'string') };
}

/** pnpm writes "name@1.2.3:" as a key; yarn writes the range as a key and `version` under it. */
const PATTERNS = {
  'pnpm-lock.yaml': (name) => new RegExp(`^ {2}['"]?/?${escaped(name)}[@/](\\d+\\.\\d+\\.\\d+[\\w.-]*)`, 'gm'),
  'yarn.lock': (name) => new RegExp(`^"?${escaped(name)}@[^\\n]*:\\n {2}version:? "?(\\d+\\.\\d+\\.\\d+[\\w.-]*)`, 'gm'),
};

function fromText(file, name, pattern) {
  const { text, problem, missing } = readText(file);
  if (missing) return null;
  if (problem) return { problem };
  return { versions: [...text.replace(/\r\n/g, '\n').matchAll(pattern(name))].map((m) => m[1]) };
}

export function installed(dir, name) {
  for (const folder of upwards(dir)) {
    const readers = [['package-lock.json', fromNpm], ['npm-shrinkwrap.json', fromNpm], ...Object.entries(PATTERNS).map(([f, p]) => [f, (file, n) => fromText(file, n, p)])];
    for (const [lock, read] of readers) {
      const answer = read(path.join(folder, lock), name);
      if (answer) return answer.problem ? answer : { versions: [...new Set(answer.versions)], file: path.relative(dir, path.join(folder, lock)).split(path.sep).join('/') };
    }
  }
  return { problem: 'there is no lockfile, so the version that is installed is not known' };
}

const parts = (v) => {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([\w.-]+))?/.exec(v);
  return m ? { numbers: [1, 2, 3].map((i) => Number(m[i])), pre: m[4]?.split('.') ?? null } : null;
};

function comparePre(a, b) {
  if (!a || !b) return a ? -1 : b ? 1 : 0;
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if (a[i] === undefined || b[i] === undefined) return a[i] === undefined ? -1 : 1;
    if (a[i] === b[i]) continue;
    const [x, y] = [Number(a[i]), Number(b[i])];
    return Number.isNaN(x) || Number.isNaN(y) ? (a[i] < b[i] ? -1 : 1) : Math.sign(x - y);
  }
  return 0;
}

export function compare(a, b) {
  const [x, y] = [parts(a), parts(b)];
  const at = x.numbers.findIndex((n, i) => n !== y.numbers[i]);
  return at === -1 ? comparePre(x.pre, y.pre) : Math.sign(x.numbers[at] - y.numbers[at]);
}

export const inRanges = (version, ranges) => parts(version) !== null && ranges.some(([from, before]) => compare(version, from) >= 0 && compare(version, before) < 0);
