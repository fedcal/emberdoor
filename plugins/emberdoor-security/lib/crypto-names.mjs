/**
 * Which cryptography does a project name in its source and configuration?
 *
 *   namesIn(text, patterns)      [{ line, name }]
 *   sourceFiles(root, rules)     { files, skipped: [why], others: [[ending, how many]] }: links are not followed, large files are said,
 *                                and so is every ending that is not read, unless it is known to hold no text
 *   verdictOf(name, policy)      'allowed' | 'disallowed' | null; disallowed wins
 *
 * It finds names, not use: a comment counts, and what a library chooses by itself does not show.
 */
import fs from 'node:fs';
import path from 'node:path';

const MAX_BYTES = 1_000_000;

export function compile({ names }) {
  // A name is not a part of a longer word: "nodes-cbc" is no algorithm. In "SHA256withRSA" both sides are one.
  return names.map(({ name, pattern }) => ({ name, regex: new RegExp(`(?:(?<![a-z0-9])(?:hmac[-_]?)?|(?<=with))${pattern}(?:(?![a-z0-9])|(?=with))`, 'gi') }));
}
const filled = (name, m) => name.replace(/\$(\d)/g, (_x, n) => (m[Number(n)] ?? '').toUpperCase());

export function namesIn(text, compiled) {
  return text.split('\n').flatMap((line, i) => {
    const taken = [];
    const free = (from, to) => taken.every(([a, b]) => to <= a || from >= b);
    for (const { name, regex } of compiled) for (const m of line.matchAll(regex)) if (free(m.index, m.index + m[0].length)) taken.push([m.index, m.index + m[0].length, filled(name, m)]);
    return [...new Set(taken.sort((a, b) => a[0] - b[0]).map(([, , name]) => name))].map((name) => ({ line: i + 1, name }));
  });
}

export function sourceFiles(root, { extensions, fileNames, notText, skipFolders, skipFiles }) {
  const [files, skipped, others] = [[], [], new Map()];
  const [byName, noText] = [fileNames.map((n) => new RegExp(`^(?:${n})$`, 'i')), new Set(notText)];
  const [wanted, folders, names] = [new Set(extensions), new Set(skipFolders), new Set(skipFiles)];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = path.join(dir, e.name);
      const rel = path.relative(root, full).split(path.sep).join('/');
      if (e.isDirectory()) { if (!folders.has(e.name)) walk(full); continue; }
      const ext = e.name.startsWith('.env') ? 'env' : path.extname(e.name).slice(1).toLowerCase();
      if (!e.isFile() || names.has(e.name)) continue;
      if (!wanted.has(ext) && !byName.some((n) => n.test(e.name))) {
        if (!noText.has(ext)) others.set(ext || e.name, (others.get(ext || e.name) ?? 0) + 1);
        continue;
      }
      if (fs.statSync(full).size > MAX_BYTES) skipped.push(`${rel} is larger than ${MAX_BYTES} bytes`); else files.push(rel);
    }
  };
  walk(root);
  return { files, skipped, others: [...others].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)) };
}

export function verdictOf(name, policy) {
  const mine = policy.filter((p) => { const a = String(p.algorithm).trim().toUpperCase(); return a.endsWith('*') ? name.startsWith(a.slice(0, -1)) : name === a; });
  return mine.some((p) => p.verdict === 'disallowed') ? 'disallowed' : mine.length ? 'allowed' : null;
}
