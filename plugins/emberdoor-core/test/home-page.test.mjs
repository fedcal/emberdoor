/** The README and the home pages (ROADMAP M90): the mission first, the vision as an aim, no discipline as a rule. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPages } from '../../../scripts/home-mission-check.mjs';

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

/** The pages that say what the disciplines are, and not only name them in a list. */
const DESCRIBE = ['README.md', 'README.it.md', 'plugins/emberdoor-workflow/README.md',
  ...['en', 'it'].flatMap((l) => ['quality', 'workflow'].map((p) => `site/src/content/docs/${l}/plugins/${p}.md`))];

test('where the disciplines are described, they are called advice at `warn`', () => {
  for (const rel of DESCRIBE) {
    assert.ok(read(rel).split('\n').some((l) => /\b(advice|consigli)\b/i.test(l) && l.includes('`warn`')), rel);
  }
});

test('"rules applied, not suggested" stands only beside the gates that block', () => {
  for (const rel of PAGES) {
    for (const section of read(rel).split(/^(?=## )/m)) {
      if (/^## (The gates|I gate|Rules applied|Regole applicate)/.test(section)) {
        assert.doesNotMatch(section, /`(tdd|design|debug)`|test-first|\bTDD\b|disciplin/i, rel);
      } else assert.doesNotMatch(section, /rules applied, not suggested|regole applicate, non suggerite/i, rel);
    }
  }
});
