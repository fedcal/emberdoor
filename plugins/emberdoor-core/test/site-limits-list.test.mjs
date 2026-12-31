// ROADMAP M89: the numbered limits of start/limits.md each link to something in this repository or
// to an issue, in both languages, and every requirement the parity register declines is on the page.
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (...p) => fs.readFileSync(path.join(REPO, ...p), 'utf8').replace(/\r\n/g, '\n');
const page = (loc) => read('site', 'src', 'content', 'docs', loc, 'start', 'limits.md');

const HEADINGS = {
  en: { limits: 'The limits in short', declined: 'Asked for and declined' },
  it: { limits: 'I limiti in breve', declined: 'Richiesti e rifiutati' },
};
const section = (doc, heading) => {
  const start = doc.indexOf(`\n## ${heading}\n`);
  assert.notEqual(start, -1, `no section "${heading}"`);
  const end = doc.indexOf('\n## ', start + 4);
  return doc.slice(start, end === -1 ? undefined : end);
};
const items = (loc) => section(page(loc), HEADINGS[loc].limits).split('\n').filter((l) => /^\d+\. /.test(l));
const targets = (line) => [...line.matchAll(/\]\((https:\/\/github\.com\/[^)\s]+)\)/g)].map((m) => m[1]);

const IN_TREE = /^https:\/\/github\.com\/fedcal\/emberdoor\/blob\/main\/([^#]+)(#.*)?$/;
const ISSUE = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/;

describe('start/limits: the numbered limits', () => {
  for (const loc of ['en', 'it']) {
    test(`${loc}: twenty-four limits, numbered in order`, () => {
      assert.deepEqual(items(loc).map((l) => Number(l.split('.')[0])), Array.from({ length: 24 }, (_, i) => i + 1));
    });
    test(`${loc}: each limit links to a file of this repository or to an issue`, () => {
      for (const line of items(loc)) {
        const links = targets(line);
        assert.ok(links.length > 0, `no link: ${line.slice(0, 60)}`);
        for (const url of links) {
          const file = IN_TREE.exec(url)?.[1];
          if (file) assert.ok(fs.existsSync(path.join(REPO, file)), `no such file: ${file}`);
          else assert.match(url, ISSUE);
        }
      }
    });
  }
  test('both languages link the same things, limit by limit', () => {
    assert.deepEqual(items('it').map(targets), items('en').map(targets));
  });
});

describe('start/limits: what the parity register declines', () => {
  const declined = read('docs', 'requirements', 'parity-register.md').split('\n')
    .filter((l) => l.startsWith('| REQ-'))
    .map((l) => l.split('|').map((c) => c.trim()))
    .filter((c) => c[6]?.startsWith('§9'))
    .map((c) => c[1]);
  test('the register still has declined rows to compare with', () => assert.ok(declined.length > 0));
  for (const loc of ['en', 'it']) {
    test(`${loc}: every declined requirement is listed, and no other`, () => {
      const listed = section(page(loc), HEADINGS[loc].declined).match(/REQ-[A-Z0-9]+-\d+/g) ?? [];
      assert.deepEqual([...listed].sort(), [...declined].sort());
    });
  }
});
