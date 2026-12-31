import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { project, graph, stored, jsSmall, write } from './helpers.mjs';
import { EXTRACTORS } from '../lib/extract.mjs';
import { validate, loadSchema } from '../../emberdoor-core/lib/emberdoor.mjs';

const SCHEMAS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'emberdoor-core', 'schemas');
const check = (g) => { const s = loadSchema('graph.v1', SCHEMAS); return validate(s.schema ?? s, g, { schemaDir: SCHEMAS }); };
const imports = (g, from) => g.edges.filter((e) => e.kind === 'imports' && e.from === `file:root/${from}`);
const build = (root) => { const r = graph(root, 'build'); assert.equal(r.code, 0, r.text); return stored(root); };

test('REQ-GRAPH-001: a built graph is valid graph.v1, and an edge without evidence is named by index', () => {
  const g = build(jsSmall());
  assert.deepEqual(check(g), []);
  delete g.edges[1].evidence;
  assert.match(check(g).join('\n'), /edges\/1.*evidence/);
});

test('REQ-GRAPH-001: ids come from the full path, and no string looks absolute', () => {
  const root = project({
    'a/util/x.mjs': "import y from '/etc/passwd'; import z from '~/lib';\n",
    'b/util/x.mjs': '',
    'doc.md': '# /api/users\n## ~approximately\n### C: drive\n',
    'package.json': '{ "name": "p", "main": "/abs.js" }',
  });
  const g = build(root);
  assert.equal(g.nodes.filter((n) => n.kind === 'file' && n.name === 'x.mjs').length, 2);
  const visit = (v) => {
    if (typeof v === 'string') assert.doesNotMatch(v, /^(\/|~|[A-Za-z]:)/);
    else if (v && typeof v === 'object') Object.values(v).forEach(visit);
  };
  visit(g);
  assert.deepEqual(check(g), []);
});

test('REQ-GRAPH-002: static, literal dynamic and computed imports', () => {
  const root = project({
    'x.mjs': '', 'y.mjs': '', 'z.mjs': '', 'd.mjs': '',
    'm.mjs': "import a from './x.mjs';\nimport './y.mjs';\nimport {\n  c,\n} from './z.mjs';\nawait import('./d.mjs');\nawait import(name);\n",
  });
  const g = build(root);
  assert.equal(imports(g, 'm.mjs').length, 4);
  assert.deepEqual(g.build.unresolved, [{ path: 'm.mjs', line: 7, reason: 'computed' }]);
});

test('REQ-GRAPH-002: import text in comments, strings, templates and regular expressions is not an import', () => {
  const root = project({
    'x.mjs': '',
    'm.mjs': "// import './x.mjs'\n/* require('./x.mjs') */\nconst s = \"import './x.mjs'\";\nconst t = `require('./x.mjs') ${1 + `${2}`.length}`;\nconst r = /require\\('.\\/x.mjs'\\)/g;\nobj.require('./x.mjs'); obj.import('./x.mjs');\nconst half = 4 / 2; // ' \n",
  });
  const g = build(root);
  assert.equal(imports(g, 'm.mjs').length, 0);
  assert.equal(g.build.complete, true);
});

test('REQ-GRAPH-002: a regular expression at the start of a substitution, and a division after a template', () => {
  const g = build(project({ 'a.mjs': '', 'b.mjs': "const t = `${/^'/.exec(x)[0]}`;\nconst u = `${x}-${/'/.test(x)}`;\nconst n = `${a}` / 2; const m = `${a}` / 3;\nimport './a.mjs';\n" }));
  assert.deepEqual(g.build.errors, []);
  assert.deepEqual(imports(g, 'b.mjs').map((e) => e.evidence.line), [4]);
});

test('REQ-GRAPH-002: TypeScript and JSX forms', () => {
  const root = project({
    'x.ts': '', 'y/index.tsx': '', 'C.tsx': "import type { T } from './x.js';\nimport y from './y';\nexport * from './x';\nimport z = require('./x');\nexport const C = () => <p>don't {y}</p>;\n",
  });
  const g = build(root);
  const e = imports(g, 'C.tsx');
  assert.equal(e.length, 4);
  assert.equal(e.find((x) => x.evidence.line === 1).typeOnly, true);
  assert.ok(e.some((x) => x.to === 'file:root/y/index.tsx'));
  assert.equal(g.build.complete, true);
});

test('REQ-GRAPH-002: one unreadable file does not fail the build', () => {
  const root = project({ 'ok.mjs': '', 'bad.mjs': 'const t = `never closed\n' });
  const g = build(root);
  assert.equal(g.build.complete, false);
  assert.equal(g.build.extractorErrors, 1);
  assert.ok(g.nodes.some((n) => n.id === 'file:root/bad.mjs'));
});

test('REQ-GRAPH-002: workflow, markdown and manifest edges, each with its evidence line', () => {
  const root = project({
    '.github/workflows/ci.yml': 'jobs:\n  t:\n    steps:\n      - run: node scripts/check.mjs # scripts/no.mjs\n',
    'scripts/check.mjs': '', 'scripts/no.mjs': '',
    'docs/a.md': '# Title\n\n[check](../scripts/check.mjs) and `scripts/no.mjs`\n```\n[x](b.md)\n```\n## Two\n', 'docs/b.md': '',
    'package.json': '{\n  "name": "p",\n  "bin": "scripts/check.mjs",\n  "dependencies": {\n    "left": "1"\n  }\n}\n',
  });
  const g = build(root);
  const find = (kind, from, to) => g.edges.find((e) => e.kind === kind && e.from === from && e.to === to);
  assert.equal(find('references', 'file:root/.github/workflows/ci.yml', 'file:root/scripts/check.mjs').basis, 'matched');
  assert.equal(find('references', 'file:root/.github/workflows/ci.yml', 'file:root/scripts/no.mjs'), undefined);
  assert.equal(find('references', 'file:root/docs/a.md', 'file:root/scripts/check.mjs').evidence.line, 3);
  assert.equal(find('references', 'file:root/docs/a.md', 'file:root/docs/b.md'), undefined);
  assert.equal(find('depends-on', 'file:root/package.json', 'package:root/npm/left').evidence.line, 5);
  assert.equal(find('exports', 'file:root/package.json', 'file:root/scripts/check.mjs').basis, 'declared');
  assert.equal(g.nodes.find((n) => n.name === 'Title').endLine, 8);
  for (const e of g.edges) assert.ok(e.basis && e.evidence.path && Number.isInteger(e.evidence.line) && e.extractor && !('score' in e) && !('confidence' in e));
});

test('REQ-GRAPH-002: every extractor states what it cannot see, and build prints it', () => {
  const { text } = graph(jsSmall(), 'build');
  for (const x of EXTRACTORS) {
    assert.ok(x.blind.length > 10, x.id);
    assert.ok(text.includes(x.blind), x.id);
  }
});

test('REQ-GRAPH-029: the graph holds names, not contents', () => {
  const marker = 'MARKER_q81x';
  const root = project({
    'a.mjs': `// ${marker}\nconst k = '${marker}';\nimport x from 'https://u:${marker}@h/x';\n`,
    'package.json': `{ "name": "p", "description": "${marker}", "dependencies": { "d": "git+https://${marker}@h/r" } }`,
    'c.yml': `token: ${marker}\n# ${marker}\n`,
    'd.md': `text ${marker} \`${marker}\` [l](${marker})\n`,
    '.env': `K=${marker}\n`,
    'secret.pem': marker,
  });
  build(root);
  assert.doesNotMatch(fs.readFileSync(path.join(root, '.emberdoor/graph/graph.json'), 'utf8'), new RegExp(marker));
});

test('the same tree gives the same bytes; build --check says when the stored graph differs', () => {
  const one = jsSmall();
  const two = jsSmall();
  build(one); build(two);
  const bytes = (r) => fs.readFileSync(path.join(r, '.emberdoor/graph/graph.json'), 'utf8');
  assert.equal(bytes(one), bytes(two));
  assert.equal(graph(one, 'build', '--check').code, 0);
  write(one, 'a.mjs', 'export const a = 2;\n');
  const before = bytes(one);
  const r = graph(one, 'build', '--check');
  assert.equal(r.code, 1);
  assert.equal(r.lines.length, 1);
  assert.equal(bytes(one), before);
});

test('REQ-GRAPH-029: no network module in the plugin, outside the one folder of the capabilities a person turns on', () => {
  const plugin = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const entries = ['lib', 'scripts'].flatMap((d) => fs.readdirSync(path.join(plugin, d), { withFileTypes: true }));
  // privacy.test.mjs holds that folder: nothing loads it before it is asked for, and one file of it opens connections.
  assert.deepEqual(entries.filter((e) => e.isDirectory()).map((e) => e.name), ['outward']);
  const sources = entries.filter((e) => !e.isDirectory()).map((e) => path.join(e.parentPath, e.name));
  for (const f of sources) {
    assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /(from|import\(|require\()\s*['"](node:)?(http2?|https|net|tls|dgram|dns)['"]|\bfetch\(|WebSocket/, f);
  }
});
