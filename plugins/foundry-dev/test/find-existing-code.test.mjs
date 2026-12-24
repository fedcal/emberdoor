/**
 * find-existing-code (ROADMAP M149): what already does the job, and what was copied.
 * The repositories are written by the tests; one language is added at a time.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { definitions, tokenise } from '../skills/find-existing-code/scripts/lexer.mjs';
import { findDuplicates, main as duplicates } from '../skills/find-existing-code/scripts/find-duplicates.mjs';
import { main as existing } from '../skills/find-existing-code/scripts/find-existing.mjs';
import { pathMatcher, readSources } from '../skills/find-existing-code/scripts/sources.mjs';

const SCRIPTS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'find-existing-code', 'scripts');
const temps = [];
after(() => temps.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
function repo(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'reuse-')); temps.push(root);
  for (const [f, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), body); }
  return root;
}
function run(main, root, ...argv) {
  const out = []; const err = [];
  const code = main([...argv, '--root', root], (l) => out.push(l), (l) => err.push(l));
  return { code, out: out.join('\n'), err: err.join('\n') };
}

const BASKET = `export function basketTotal(items, vat) {
  let total = 0;
  for (const item of items) {
    if (item.removed) continue;
    const price = item.price * item.quantity;
    total += item.discount ? price - item.discount : price;
  }
  if (total < 0) throw new Error("negative");
  return Math.round(total * (1 + vat) * 100) / 100;
}
`;
const RENAMED = BASKET.replace(/basketTotal/g, 'orderSum').replace(/\bitems\b/g, 'rows').replace(/\bitem\b/g, 'row').replace(/\btotal\b/g, 'sum').replace(/\bvat\b/g, 'tax').replace(/negative/, 'below zero');
const UNRELATED = `export function readSettings(file, defaults) {
  if (!existsSync(file)) return { ...defaults };
  const raw = readFileSync(file, "utf8").trim();
  const parsed = raw ? JSON.parse(raw) : {};
  const unknown = Object.keys(parsed).filter((key) => !(key in defaults));
  if (unknown.length) throw new Error(\`unknown: \${unknown.join(", ")}\`);
  return Object.freeze({ ...defaults, ...parsed, file });
}
`;

describe('find-existing: what already does this', () => {
  const root = repo({
    'src/ui/labels.js': '/** Shown next to an order. */\nexport function prettyDay(value) {\n  return value.toLocaleDateString("it-IT");\n}\n',
    'src/orders.js': 'import { prettyDay } from "./ui/labels.js";\nexport const row = (o) => [o.id, prettyDay(o.at), prettyDay(o.paid)];\n',
    'src/net.js': 'export async function loadOrders(id) {\n  return fetch(`/orders/${id}`);\n}\n',
  });

  test('a date formatter under another name is found, with its place, its uses and the reason', () => {
    const r = run(existing, root, 'format a date');
    assert.equal(r.code, 0, r.err);
    assert.match(r.out.split('\n')[1], /src\/ui\/labels\.js:2 {2}prettyDay\(value\)/);
    assert.match(r.out, /its name appears 3 more times, in 1 files; "pretty" in its name \(for "format"\); "day" in its name \(for "date"\)/);
    assert.ok(!r.out.includes('loadOrders'));
  });
  test('a signature works as well as a description', () => {
    assert.match(run(existing, root, 'formatDate(d: Date): string').out, /prettyDay/);
  });
  test('with no match it says what was searched, and which words no code uses', () => {
    const r = run(existing, root, 'encrypt a password');
    assert.equal(r.code, 0);
    assert.match(r.out, /^Nothing found for: encrypt, password\nNo code here uses: encrypt, password\. .*\nRead 3 files \(3 \.js\)\.\nLooked at \d+ functions/);
  });
  test('a language it cannot read is named and the exit code is 2, unless the person leaves it out', () => {
    const mixed = repo({ 'a.js': 'export function formatDate(d) { return d; }\n', 'b.rb': 'def format_date(d)\nend\n' });
    const r = run(existing, mixed, 'format a date');
    assert.equal(r.code, 2);
    assert.match(r.out, /NOT SEARCHED, no reader for the language: 1 Ruby/);
    const without = run(existing, mixed, 'format a date', '--exclude', '*.rb');
    assert.equal(without.code, 0);
    assert.match(without.out, /Left out: 1 excluded/);
  });
  test('an empty folder was not searched, and a request without words is refused', () => {
    assert.equal(run(existing, repo({ 'README.md': '# x' }), 'format a date').code, 2);
    assert.equal(run(existing, root, 'a the of').code, 1);
    assert.equal(run(existing, root, 'x', '--nope', '1').code, 1);
  });
  test('the folder of shared code comes first; a test comes last', () => {
    const r = repo({ 'app/a.js': 'export function formatDate(d) { return d; }\n', 'shared/b.js': 'export function formatDate(d) { return d; }\n', 'app/a.test.js': 'function formatDate(d) { return d; }\n' });
    const lines = run(existing, r, 'format a date', '--shared', 'shared').out.split('\n').filter((l) => l.includes('formatDate('));
    assert.deepEqual(lines.map((l) => l.trim().split(':')[0]), ['shared/b.js', 'app/a.js', 'app/a.test.js']);
    assert.match(lines[0], /\[shared\]/); assert.match(lines[2], /\[test\]/);
  });
  test('a design token is found by its name', () => {
    const r = run(existing, repo({ 'a.css': ':root { --space-small: 4px; }\n.x { padding: var(--space-small); }\n' }), 'small padding');
    assert.match(r.out, /a\.css:1 {2}--space-small\n.*appears 1 more times/);
  });
});

describe('definitions, one language at a time', () => {
  const names = (lang, text) => definitions({ lang, text }).map((d) => `${d.name}:${d.line}`);
  const cases = {
    js: ['// function no() {}\nconst s = "function no() {}";\nexport async function one<T>(a: T) {}\nexport const two = async (a = f(1)) => a;\nclass Three {\n  static four(x) { return x; }\n  if (x) { }\n}\nconst five = 5;\n', ['one:3', 'two:4', 'Three:5', 'four:6']],
    python: ['# def no(): pass\nclass One:\n    async def two(self, a=(1, 2)):\n        """def no()"""\n        return a\n', ['One:2', 'two:3']],
    go: ['type One struct{}\nfunc (o *One) Two(a int) int { return a }\nfunc Three() {}\n', ['One:1', 'Two:2', 'Three:3']],
    java: ['public final class One {\n  private static <T> List<T> two(List<T> a) { return a; }\n  public One(int a) { this.a = a; }\n  void x() { return two(a); }\n}\n', ['One:1', 'two:2', 'One:3']],
    csharp: ['public record One(int A);\ninternal class Two {\n  public async Task<int> Three(int a) => a;\n}\n', ['One:1', 'Two:2', 'Three:3']],
    kotlin: ['data class One(val a: Int)\nfun String.two(): String = this\nsuspend fun <T> three(a: T) {}\n', ['One:1', 'two:2', 'three:3']],
    rust: ["pub struct One<'a> { a: &'a str }\npub async fn two<'a>(a: &'a str) -> &'a str { a }\n", ['One:1', 'two:2']],
    php: ['<?php\n# function no() {}\nfinal class One {\n  public function two($a) { return $a; }\n}\n', ['One:3', 'two:4']],
    css: [':root {\n  --one: 1px;\n  color: var(--one);\n}\n', ['--one:2']],
  };
  for (const [lang, [text, want]] of Object.entries(cases)) test(lang, () => assert.deepEqual(names(lang, text), want));

  test('the comment above and the docstring are read', () => {
    assert.equal(definitions({ lang: 'js', text: '// far away\n\n// Adds one.\nfunction inc(a) { return a + 1; }\n' })[0].doc, 'Adds one.');
    assert.equal(definitions({ lang: 'python', text: 'def inc(a):\n    """Adds one."""\n    return a + 1\n\ndef dec(a):\n    return a - 1\n' })[0].doc, 'Adds one.');
  });
  test('a body ends with its function', () => {
    const [a, b] = definitions({ lang: 'python', text: 'def a(x):\n    if x:\n\n        return 1\n    return 2\n\ndef b(y):\n    return y\n' });
    assert.ok(a.body.includes('return 2') && !a.body.includes('def b')); assert.ok(b.body.includes('return y'));
    const [c] = definitions({ lang: 'js', text: 'const c = (x) => { return "}" + x; };\nconst other = 1;\n' });
    assert.ok(c.body.includes('+ x') && !c.body.includes('other'));
  });
  test('quotes, templates, regular expressions and lifetimes do not confuse the reader', () => {
    const kinds = (lang, s) => tokenise(s, lang).map((t) => t.kind);
    assert.deepEqual(kinds('js', '`a ${b ? `c ${"}"}` : ""} d` + /["/]\\//g'), ['string', 'symbol', 'string']);
    assert.deepEqual(kinds('js', 'a / b / c'), ['name', 'symbol', 'name', 'symbol', 'name']);
    assert.deepEqual(kinds('rust', "&'a x 'b'"), ['symbol', 'symbol', 'name', 'string']);
    assert.deepEqual(kinds('python', "'''a\n'b'\n''' # c"), ['string', 'comment']);
  });
});

describe('find-duplicates: what was copied', () => {
  test('an exact copy and a renamed copy are found with both places and length; an unrelated function is not', () => {
    const root = repo({ 'a.js': BASKET, 'b/a-copy.js': `// moved here in a hurry\n\n${BASKET}`, 'c.js': RENAMED, 'd.js': UNRELATED });
    const r = run(duplicates, root);
    assert.equal(r.code, 1, r.err);
    assert.match(r.out, /3 places, 10 lines, the same with other names or values\n +a\.js:1-10\n +b\/a-copy\.js:3-12\n +c\.js:1-10/);
    assert.ok(!r.out.includes('d.js'));
  });
  test('"the same" is said only of an exact copy', () => {
    const r = run(duplicates, repo({ 'a.js': BASKET, 'b.js': BASKET }));
    assert.match(r.out, /2 places, 10 lines, the same\n/);
  });
  test('names that do not correspond one to one are not a copy', () => {
    const files = (a, b) => [{ file: 'a.js', lang: 'js', text: a }, { file: 'b.js', lang: 'js', text: b }];
    assert.equal(findDuplicates(files(BASKET, RENAMED)).length, 1);
    const mixed = RENAMED.replace('sum += row.discount ? price - row.discount : price', 'tax += sum.discount ? row - price.discount : rows');
    assert.equal(findDuplicates(files(BASKET, mixed)).length, 0);
  });
  test('generated, vendored and fixture files are left out and counted', () => {
    const root = repo({ 'a.js': BASKET, 'node_modules/x/a.js': BASKET, 'vendor/a.js': BASKET, 'gen.js': `// Code generated by x. DO NOT EDIT.\n${BASKET}`, 'a.min.js': BASKET, 'test/fixtures/a.js': BASKET });
    const r = run(duplicates, root);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /Left out: 2 generated, 2 vendored, 1 fixture\./);
  });
  test('a file that only mentions generated code is read', () => {
    const { files } = readSources(repo({ 'a.js': 'const marker = "@generated";\nconst note = "automatically generated";\n' }));
    assert.equal(files.length, 1);
  });
  test('a table of values and a list of imports are not logic', () => {
    const table = `export const T = [\n${Array.from({ length: 40 }, (_, i) => `  { id: ${i}, name: "n${i}" },`).join('\n')}\n];\n`;
    const imports = Array.from({ length: 30 }, (_, i) => `import { a${i}, b${i} } from "./m${i}.js";`).join('\n');
    assert.equal(run(duplicates, repo({ 'a.js': table, 'b.js': table.replace(/n\d+/g, 'x'), 'c.js': imports, 'd.js': imports })).code, 0);
  });
  test('copies in tests are listed last', () => {
    const other = UNRELATED.replace(/readSettings/g, 'loadSettings');
    const r = run(duplicates, repo({ 'a.test.js': BASKET, 'b.test.js': BASKET, 'z1.js': UNRELATED, 'z2.js': other }), '--min-tokens', '60');
    assert.match(r.out, /2 stretches .* 1 of them only in tests/);
    assert.ok(r.out.indexOf('z1.js') < r.out.indexOf('a.test.js'));
  });
  test('an unread language alone is exit 2; a copy found is exit 1 and still names it; a bad length is refused', () => {
    assert.equal(run(duplicates, repo({ 'a.js': BASKET, 'b.rb': 'x' })).code, 2);
    const both = run(duplicates, repo({ 'a.js': BASKET, 'c.js': BASKET, 'b.rb': 'x' }));
    assert.equal(both.code, 1); assert.match(both.out, /NOT SEARCHED.*1 Ruby/);
    assert.equal(run(duplicates, repo({ 'a.js': BASKET }), '--min-tokens', '5').code, 2);
  });
});

test('git decides which files belong: an ignored one is not read', () => {
  const root = repo({ '.gitignore': 'out/\n', 'a.js': BASKET, 'out/a.js': BASKET });
  spawnSync('git', ['init', '-q', root]);
  assert.deepEqual(readSources(root).files.map((f) => f.file), ['a.js']);
});

test('a path to leave out names a folder, a file or a pattern, from the root or anywhere', () => {
  const hit = (p, f) => pathMatcher(p)(f);
  assert.ok(hit('legacy', 'src/legacy/a.js') && hit('src/legacy/', 'src/legacy/a.js') && hit('*.sh', 'bin/x.sh') && hit('src/**/old.js', 'src/a/b/old.js'));
  assert.ok(!hit('legacy', 'src/legacy2/a.js') && !hit('src/legacy', 'app/src/legacy/a.js') && !hit('a.js', 'aXjs'));
});

test('the commands run as they are printed in the skill', () => {
  const page = fs.readFileSync(path.join(SCRIPTS, '..', 'SKILL.md'), 'utf8');
  const root = repo({ 'src/a.js': BASKET, 'src/shared/b.js': BASKET });
  const commands = [...page.matchAll(/^node "\$\{CLAUDE_SKILL_DIR\}\/scripts\/([\w-]+\.mjs)"(.*)$/gm)];
  assert.ok(commands.length >= 2);
  for (const [, script, rest] of commands) {
    const argv = [...rest.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3]);
    const r = spawnSync(process.execPath, [path.join(SCRIPTS, script), ...argv], { cwd: root, encoding: 'utf8' });
    assert.ok([0, 1].includes(r.status) && !r.stderr, `${script} ${rest}: ${r.stderr}`);
  }
});
