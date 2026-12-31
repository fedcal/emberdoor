/** ROADMAP M139, the pages: what they print is what the commands print, and their files, classes and exit codes are those of the code. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { CLASSES } from '../lib/platform/checks.mjs';
import { platformCommand } from '../lib/platform/cli.mjs';
import { project } from './inventory-helpers.mjs';
import { cleanup } from './scan-helpers.mjs';

after(cleanup);
const DOCS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'site', 'src', 'content', 'docs');
const LIMITS = { en: ['What `emberdoor platform` does not do', /judgement of a model/], it: ['Che cosa `emberdoor platform` non fa', /giudizio di un modello/] };
const CHANGELOG = '# Changelog\n\n## 3.0.1\n\n- `formatDate` is now built in.\n- Fixed a colour in the calendar.\n\n## 3.0.0\n\n- First release.\n';

for (const lang of ['en', 'it']) {
  describe(`follow-a-platform-update, ${lang}`, { skip: !fs.existsSync(DOCS) && 'an installed copy has no site' }, () => {
    const read = (...parts) => fs.readFileSync(path.join(DOCS, lang, ...parts), 'utf8').replace(/\r\n/g, '\n');
    const page = fs.existsSync(DOCS) ? read('how-to', 'follow-a-platform-update.md') : '';
    const blocks = (kind) => [...page.matchAll(new RegExp(`^\`\`\`${kind}\\n([\\s\\S]*?)^\`\`\``, 'gm'))].map((m) => m[1].trimEnd());
    const [platforms, classes, statements] = blocks('json');
    const make = (more = {}) => project({
      '.emberdoor/platforms.json': platforms,
      'package.json': '{ "dependencies": { "acme-ui": "3.0.1" } }\n',
      'node_modules/acme-ui/package.json': '{ "version": "3.0.1" }\n',
      'docs/platform.md': 'Last checked on Acme UI 3.0.0.\n',
      'README.md': 'Needs Acme UI 3.0.\n',
      'src/dates.js': 'export const formatDate = (d) => d.toISOString();\n',
      'vendor/acme-ui-changelog.md': CHANGELOG, 'classes.json': classes, 'statements.json': statements, ...more,
    });
    const call = (root, command) => {
      const out = [];
      const code = platformCommand(command.split(' '), { root, out: (l) => out.push(l), errOut: (l) => out.push(l) });
      return { code, said: out.join('\n') };
    };

    test('each command of the page prints what the page shows', () => {
      const root = make();
      const commands = blocks('bash').map((c) => c.replace('emberdoor platform ', ''));
      assert.deepEqual(commands.map((c) => c.split(' ')[0]), ['status', 'delta', 'check', 'places']);
      const shown = blocks('text');
      const codes = commands.map((c, i) => { const r = call(root, c); assert.equal(r.said, shown[i], c); return r.code; });
      assert.deepEqual(codes, [1, 0, 0, 1]);
      assert.match(page, /`emberdoor platform statements statements\.json`/);
      assert.equal(call(root, 'statements statements.json').code, 0);
    });

    test('the table of exit codes is true for each command', () => {
      const same = { 'docs/platform.md': 'Last checked on Acme UI 3.0.1.\n' };
      const record = '.emberdoor/platform/acme-ui-3.0.0-3.0.1.json';
      const cases = {
        status: [['status', same], ['status', {}], ['status', { ...same, 'package.json': '{}\n' }]],
        delta: [['delta acme-ui', {}], null, ['delta acme-ui', { 'vendor/acme-ui-changelog.md': CHANGELOG.slice(0, CHANGELOG.indexOf('## 3.0.0')) }]],
        check: [[`check ${record} classes.json`, {}], [`check ${record} classes.json`, { 'classes.json': '{}' }], ['check none.json classes.json', {}]],
        statements: [['statements statements.json', {}], ['statements statements.json', { 'statements.json': '{ "statements": [{ "text": "x" }] }' }], ['statements none.json', {}]],
        places: [['places', same], ['places', {}], ['places', { 'docs/platform.md': 'x\n', 'README.md': 'x\n' }]],
      };
      for (const [name, wanted] of Object.entries(cases)) {
        const row = page.match(new RegExp(`^\\| \`${name}\` \\|(.*)\\|$`, 'm'))?.[1].split('|').map((c) => c.trim());
        assert.equal(row?.length, 3, name);
        wanted.forEach((c, code) => {
          if (!c) { assert.match(row[code], /^(never|mai)$/, name); return; }
          const root = make(c[1]);
          if (name === 'check') call(root, 'delta acme-ui');
          const r = call(root, c[0]);
          assert.equal(r.code, code, `${name}: ${r.said}`);
        });
      }
    });

    test('the page names every class and every program that is asked, and no other', () => {
      assert.deepEqual([...page.matchAll(/^\| `([\w-]+)` \| [^|]+ \| [^|]+ \|$/gm)].map((m) => m[1]), CLASSES);
      const code = fs.readFileSync(fileURLToPath(new URL('../lib/platform/cli.mjs', import.meta.url)), 'utf8');
      const programs = [...code.match(/const PROGRAMS = \[(.*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
      assert.ok(page.replace(/\s+/g, ' ').includes(`${programs.map((p) => `\`${p}\``).join(', ')}.`));
    });

    test('the limits page says that a class is a judgement, and this page leads there', () => {
      const [title, words] = LIMITS[lang];
      const part = read('start', 'limits.md').split(`## ${title}\n`)[1]?.split('\n## ')[0].replace(/\s+/g, ' ');
      assert.match(part ?? '', words);
      const anchor = title.toLowerCase().replaceAll('`', '').replaceAll(' ', '-');
      assert.ok(page.includes(`(/${lang}/start/limits/#${anchor})`), anchor);
    });
  });
}
