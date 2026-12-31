// ROADMAP M90: the home pages show every plugin of the marketplace with its status, and the
// departments that have no plugin yet, marked planned, each with its milestone.
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (...p) => fs.readFileSync(path.join(REPO, ...p), 'utf8');
const json = (...p) => JSON.parse(read(...p));

const data = json('site', 'src', 'data', 'departments.json');
const status = json('site', 'src', 'data', 'project-status.json');
const market = json('.claude-plugin', 'marketplace.json').plugins.map((p) => p.name).sort();
const roadmap = read('ROADMAP.md');
const component = read('site', 'src', 'components', 'Departments.astro');

describe('home pages: the departments', () => {
  test('the names shown are those of the marketplace', () => {
    assert.deepEqual(data.groups.flatMap((g) => g.plugins).map((p) => `emberdoor-${p}`).sort(), market);
  });
  test('each plugin shown has a status the component prints', () => {
    for (const p of status.plugins) assert.ok(['stable', 'incubating'].includes(p.status), `${p.id}: ${p.status}`);
    assert.match(component, /status\[p\.status\]|\[x\.status\]|words\[.*status/);
  });
  test('planned departments have no plugin and name a milestone of the roadmap', () => {
    assert.ok(data.planned?.length > 0, 'no planned department');
    for (const d of data.planned) {
      if (d.slug) assert.ok(!market.includes(`emberdoor-${d.slug}`), `${d.slug} exists`);
      else assert.ok(d.name?.en && d.name?.it, 'a department with no plugin name needs a name in both languages');
      assert.match(roadmap, new RegExp(`^#### ${d.milestone} `, 'm'), d.milestone);
    }
  });
  test('the component marks them planned in both languages', () => {
    assert.match(component, /dep\.planned\.map/);
    assert.match(component, /planned: 'planned'/);
    assert.match(component, /planned: 'previsto'/);
  });
  for (const loc of ['en', 'it']) {
    test(`${loc}: the home page shows the departments`, () => {
      assert.match(read('site', 'src', 'content', 'docs', loc, 'index.mdx'), /^<Departments \/>$/m);
    });
  }
});
