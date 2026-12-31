// Structure of the owned discipline assets (ROADMAP M93). It shows that the assets exist, stay
// small and claim no gate. It says nothing about whether a model follows them: the scenarios in
// evals/assets/ have never been run.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVALS = path.resolve(PLUGIN, '..', '..', 'evals', 'assets');
const SKILLS = ['debug-root-cause', 'finish-branch', 'receive-review', 'request-review', 'shape-change', 'test-first', 'write-plan'];
const BYTE_CEILING = 4000;
const read = (...p) => fs.readFileSync(path.join(PLUGIN, ...p), 'utf8').replaceAll('\r\n', '\n');
const everyText = () => [
  ...SKILLS.map((s) => [s, read('skills', s, 'SKILL.md')]),
  ['code-reviewer', read('agents', 'code-reviewer.md')],
  ['pipeline', read('references', 'pipeline.md')],
];

describe('emberdoor-workflow assets', () => {
  test('ships exactly the seven skills and the reviewer, and no hooks or bin', () => {
    assert.deepEqual(fs.readdirSync(path.join(PLUGIN, 'skills')).sort(), SKILLS);
    assert.deepEqual(fs.readdirSync(path.join(PLUGIN, 'agents')), ['code-reviewer.md']);
    assert.ok(!fs.existsSync(path.join(PLUGIN, 'hooks')) && !fs.existsSync(path.join(PLUGIN, 'bin')));
  });

  for (const skill of SKILLS) {
    test(`${skill}: named after its folder, described for retrieval, under ${BYTE_CEILING} bytes`, () => {
      const text = read('skills', skill, 'SKILL.md');
      assert.match(text, new RegExp(`^---\\nname: ${skill}\\n`));
      const description = /^description: (.+)$/m.exec(text)?.[1] ?? '';
      assert.match(description, /Use (when|before|after)/);
      assert.ok(description.length <= 200, `description is ${description.length} characters`);
      assert.ok(Buffer.byteLength(text) <= BYTE_CEILING, `${Buffer.byteLength(text)} bytes`);
    });
  }

  test('the fields the texts tell an agent to write are the ones the schemas accept', () => {
    const schema = (id) => JSON.parse(fs.readFileSync(path.resolve(PLUGIN, '..', 'emberdoor-core', 'schemas', `${id}.schema.json`), 'utf8'));
    const names = (node, out = new Set()) => {
      for (const [key, child] of Object.entries(node.properties ?? {})) names(child, out.add(key));
      if (node.items) names(node.items, out);
      return out;
    };
    const passage = (text, from, to) => {
      const start = text.indexOf(from);
      assert.ok(start >= 0, from);
      return text.slice(start, text.indexOf(to, start));
    };
    const taught = (text) => new Set([...text.matchAll(/`([a-z][A-Za-z]+)`/g)].map((m) => m[1]));
    const check = (id, text, extra = [], notFields = []) => {
      const s = schema(id);
      const known = names(s);
      for (const e of extra) names(schema(e), known);
      const said = [...taught(text)].filter((n) => !notFields.includes(n));
      assert.deepEqual(said.filter((n) => !known.has(n)), [], `${id}: unknown field names`);
      // blackboard_write adds these two to the top level.
      assert.deepEqual(s.required.filter((n) => !['schema', 'producedBy', ...said].includes(n)), [], `${id}: required fields not named`);
    };
    check('design.v1', passage(read('skills', 'shape-change', 'SKILL.md'), '6. **Record', '\n7.'), [], ['blackboard_write', 'small', 'full']);
    check('plan.v2', passage(read('skills', 'write-plan', 'SKILL.md'), '6. **Record', '\n## '), [], ['blackboard_write']);
    check('debug.v1', passage(read('skills', 'debug-root-cause', 'SKILL.md'), 'Record a `debug.v1`', '\n## '), [], ['blackboard_write', 'fixed', 'mitigated']);
    check('review.v2', passage(read('agents', 'code-reviewer.md'), 'with `target`', '\n## '), ['finding.v1'], ['blackboard_write']);
  });

  test('the reviewer has no tool that writes files or starts agents, and keeps web access', () => {
    const text = read('agents', 'code-reviewer.md');
    const tools = /^tools: (.+)$/m.exec(text)[1].split(', ');
    for (const denied of ['Write', 'Edit', 'NotebookEdit', 'Agent']) {
      assert.ok(!tools.includes(denied), denied);
      assert.match(/^disallowedTools: (.+)$/m.exec(text)[1], new RegExp(denied));
    }
    for (const needed of ['WebSearch', 'WebFetch', 'mcp__plugin_emberdoor-core_emberdoor__blackboard_write']) assert.ok(tools.includes(needed), needed);
  });

  test('the reviewer scopes from the project graph when it answers and by hand when it does not (M108)', () => {
    const [step] = /^1\. \*\*Scope\.\*\*[\s\S]*?(?=\n2\. )/m.exec(read('agents', 'code-reviewer.md'));
    const [, command] = /`(emberdoor graph [^`]+)`/.exec(step);
    assert.equal(command, 'emberdoor graph review-scope <base>..<head> --live --budget 1500');
    const cli = fs.readFileSync(path.join(PLUGIN, '..', 'emberdoor-graph', 'lib', 'cli.mjs'), 'utf8');
    for (const word of ["'review-scope':", "'--live':", "'--budget':"]) assert.ok(cli.includes(word), `${word} is still there`);
    for (const said of ['Exit 0:', 'rows are not listed', 'Exit 1: a changed file is not in the graph, because it was deleted, is ignored or was not read', 'Exit 2, or no such command: scope by hand', 'not proof']) assert.ok(step.replace(/\s+/g, ' ').includes(said), said);
  });

  test('no text claims a mechanism that does not exist', () => {
    const absent = /plan lint|disciplines\.|emberdoor review-package|test-bisect|failed-fix counter|design gate/i;
    for (const [name, text] of everyText()) assert.ok(!absent.test(text), name);
  });

  test('the scripts the skills call exist', () => {
    const called = everyText().flatMap(([, text]) => [...text.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([\w./-]+)/g)].map((m) => m[1]));
    assert.ok(called.length >= 3);
    for (const file of called) assert.ok(fs.existsSync(path.join(PLUGIN, file)), file);
  });
});

describe('pressure scenarios (not run: no behavioural claim)', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(EVALS, 'manifest.json'), 'utf8'));

  test('every skill and the reviewer has a pinned dataset', () => {
    assert.deepEqual(Object.keys(manifest).sort(), [...SKILLS, 'code-reviewer'].map((a) => `${a}/scenarios.v1.jsonl`).sort());
  });

  for (const [file, sha] of Object.entries(manifest)) {
    test(`${file}: unchanged, three scenarios or more, three pressures each`, () => {
      const body = fs.readFileSync(path.join(EVALS, file), 'utf8').replaceAll('\r\n', '\n');
      assert.equal(crypto.createHash('sha256').update(body).digest('hex'), sha);
      const rows = body.trim().split('\n').map((l) => JSON.parse(l));
      assert.ok(rows.length >= 3);
      for (const row of rows) {
        assert.equal(`${row.asset}/scenarios.v1.jsonl`, file);
        assert.ok(row.pressures.length >= 3, row.id);
        assert.ok(row.expected in row.choices, row.id);
      }
      assert.ok(new Set(rows.map((r) => r.expected)).size > 1, 'one letter would pass every scenario');
    });
  }
});
