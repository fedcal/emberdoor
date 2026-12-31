/** The README and the home pages (ROADMAP M90): the mission first, the vision as an aim, no discipline as a rule. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPages, checkPromise } from '../../../scripts/home-mission-check.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const PAGES = ['README.md', 'README.it.md', 'site/src/content/docs/en/index.mdx', 'site/src/content/docs/it/index.mdx'];
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

test('every one of the four pages opens with the mission, and a page that does not is named', () => {
  assert.deepEqual(checkPages(ROOT), []);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mission-'));
  made.push(root);
  for (const rel of PAGES) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), read(rel));
  }
  fs.writeFileSync(path.join(root, 'README.md'), read('README.md').replace('**The departments', '**Rules applied, not suggested.** The departments'));
  fs.writeFileSync(path.join(root, PAGES[3]), read(PAGES[3]).replace(/^ {2}title: .*$/m, '  title: Regole applicate.'));
  assert.deepEqual(checkPages(root).map((f) => f.split(':')[0]), ['README.md', PAGES[3]]);
});

test('a first heading that leads with something else is named', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'heading-'));
  made.push(root);
  for (const rel of PAGES) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), read(rel));
  }
  fs.writeFileSync(path.join(root, 'README.md'), read('README.md').replace('# Emberdoor', '# Rules applied, not suggested'));
  assert.deepEqual(checkPages(root).map((f) => f.split(':')[0]), ['README.md']);
});

test('what stands under the promise is a rule that is on by default and refuses, and one that asks says so', () => {
  const page = (body) => `## The gates\n\nRules applied, not suggested: the gates below.\n\n${body}\n\n## Next\n\nMemory is governed, and there are 22 gates.\n`;
  const row = (id, more = '') => `| [\`${id}\`](https://x.invalid/en/reference/gates/${id}/) | ${more} |`;
  assert.deepEqual(checkPromise(page([row('secrets'), row('git-push-force'), row('verify-before-claiming'), row('connector', 'asks first')].join('\n'))), []);
  for (const [text, what] of [
    [page(row('strike-check')), /strike-check is off by default/],
    [page(row('connector')), /connector asks and is not named as asking/],
    [page('| [Contract validation](https://x.invalid/en/concepts/contracts/) | x |').replace('| [C', '| Gate |\n|---|\n| [C'), /a row names no gate/],
    [page(row('secrets')).replace('the gates below.', 'gates deny and memory is governed.'), /memory is not a gate/],
    ['## Rules applied, not suggested\n\nEmberdoor enforces {status.gates} gates.\n', /counts every gate/],
  ]) assert.match(checkPromise(text).join('\n'), what, text);
});

// The box also asks the claim gate to be silent on these pages. It is not: see the area's ledger.
test('the words that would claim a result are on none of the four pages', () => {
  for (const rel of PAGES) assert.doesNotMatch(read(rel), /better work|more secure|the only/i, rel);
});

test('wherever the vision stands, it stands as an aim', () => {
  const docs = [...PAGES, ...fs.readdirSync(path.join(ROOT, 'site/src/content/docs'), { recursive: true })
    .filter((f) => /\.mdx?$/.test(f)).map((f) => `site/src/content/docs/${f.split(path.sep).join('/')}`)];
  let seen = 0;
  for (const rel of new Set(docs)) {
    const lines = read(rel).split('\n');
    lines.forEach((line, i) => {
      if (!/makes every project stronger|rende più forte ogni progetto/i.test(line)) return;
      seen += 1;
      assert.match(lines.slice(Math.max(0, i - 3), i + 3).join(' '), /\b(aim|obiettivo|punta|mira)/i, `${rel}:${i + 1}`);
    });
  }
  assert.ok(seen >= 2);
});

test('no README, home or plugin page presents tdd, design or debug as enforced', () => {
  const plugins = fs.readdirSync(path.join(ROOT, 'site/src/content/docs/en/plugins')).flatMap((f) => ['en', 'it'].map((l) => `site/src/content/docs/${l}/plugins/${f}`));
  const readmes = fs.readdirSync(path.join(ROOT, 'plugins')).map((p) => `plugins/${p}/README.md`);
  for (const rel of [...PAGES, ...plugins, ...readmes].filter((p) => fs.existsSync(path.join(ROOT, p)))) {
    for (const line of read(rel).split('\n')) {
      if (!/`(tdd|design|debug)`|test-first|\bTDD\b/.test(line) || !/\b(enforce[sd]?|blocks?|blocked|blocking|denie[sd]|deny|refuse[sd]?|blocca|impone|nega|rifiuta)\b/i.test(line)) continue;
      // Naming the word is allowed where the line says it is advice, at `warn`.
      assert.match(line, /block nothing|non blocc|`warn`/i, `${rel}: ${line.slice(0, 200)}`);
    }
  }
});
