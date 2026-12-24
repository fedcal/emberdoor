// cross-changelog.mjs <worktree> <base commit> <branch commit> <main commit> <out file>
// Proposes the changelog of a crossed branch: main's, with what the branch added since <base> under
// [Unreleased], by kind (Added, Fixed...). Writes only <out file>. Exit 1 when the branch also removed
// or changed lines, or when main already has unreleased entries: then a person writes it.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const [dir, base, branch, main, to] = process.argv.slice(2);
const git = (...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', maxBuffer: 1 << 26 });
const kinds = new Map(); let kind = null; let removed = 0;
for (const l of git('diff', '--no-ext-diff', '--no-color', '-U100000', base, branch, '--', 'CHANGELOG.md').split('\n').slice(4)) {
  if (l[0] === '-') removed += 1;
  const text = l.slice(1);
  if (l[0] === '+' && !/^##/.test(text)) {
    if (!kind) process.exit(1);
    kinds.set(kind, [...(kinds.get(kind) ?? []), text]);
  } else if (/^## /.test(text)) kind = null;
  else if (/^### /.test(text)) kind = text;
}
const now = git('show', `${main}:CHANGELOG.md`);
const head = /^## \[Unreleased\]\n+(?=## \[)/m;
if (removed || !kinds.size || !head.test(now)) process.exit(1);
const body = [...kinds].map(([k, lines]) => `${k}\n\n${lines.join('\n').trim()}\n\n`).join('');
fs.writeFileSync(to, now.replace(head, () => `## [Unreleased]\n\n${body}`));
