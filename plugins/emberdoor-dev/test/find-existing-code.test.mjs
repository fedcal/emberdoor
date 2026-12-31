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
import { definitions } from '../skills/find-existing-code/scripts/definitions.mjs';
import { tokenise } from '../skills/find-existing-code/scripts/lexer.mjs';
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
    assert.match(r.out, /NOT SEARCHED: 1 Ruby \(b\.rb\)/);
    const without = run(existing, mixed, 'format a date', '--exclude', '*.rb');
    assert.equal(without.code, 0);
    assert.match(without.out, /Left out: 1 excluded/);
  });
  test('an empty folder was not searched, and a request without words is refused', () => {
    assert.equal(run(existing, repo({ 'README.md': '# x' }), 'format a date').code, 2);
    assert.equal(run(existing, root, 'a the of').code, 2);
    assert.equal(run(existing, root, 'x', '--nope', '1').code, 2);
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

/** The word is there: the answer is a candidate, or "not read" with the place and exit 2. Never "nothing found". */
describe('find-existing: every form in which code gets a name', () => {
  const FORMS = {
    'a wrapped component': ['Button.tsx', 'export const Button = forwardRef<HTMLButtonElement, Props>((props, ref) => {\n  return <button ref={ref} {...props} />;\n});\n', 'button', 'Button'],
    'a wrapped named function': ['Dialog.tsx', 'export const Dialog = memo(function Inner(props) { return null; });\n', 'dialog', 'Dialog'],
    'a wrapped arrow': ['Tooltip.jsx', 'const Tooltip = memo((props) => <span>{props.text}</span>);\n', 'tooltip', 'Tooltip'],
    'module.exports.x': ['money.js', 'module.exports.formatMoney = function (cents) { return cents / 100; };\n', 'format money', 'formatMoney'],
    'exports.x': ['money.js', 'exports.formatMoney = (cents) => cents / 100;\n', 'format money', 'formatMoney'],
    'an exported value': ['money.js', 'exports.formatMoney = curry(format, "EUR");\n', 'format money', 'formatMoney'],
    'a function in an object': ['helpers.js', 'export const helpers = {\n  formatDate: (d) => d.toISOString(),\n  parseDay(d) { return new Date(d); },\n};\n', 'format date', 'formatDate'],
    'a method in an object': ['helpers.js', 'module.exports = { parseDay(d) { return new Date(d); } };\n', 'parse day', 'parseDay'],
    'a type': ['types.ts', 'export type Order = { id: string } | { draft: true };\n', 'order', 'Order'],
    'an interface': ['types.ts', 'interface Customer {\n  id: string;\n}\n', 'customer', 'Customer'],
    'an enum': ['types.ts', 'export const enum Currency { EUR, USD }\n', 'currency', 'Currency'],
    'a declared type': ['types.d.ts', 'declare interface Customer { id: string }\n', 'customer', 'Customer'],
    'a default export without a name': ['invoice-total.js', 'export default (lines) => lines.length;\n', 'invoice total', 'invoice-total'],
    'a prototype method': ['old.js', 'Basket.prototype.netPrice = function () { return 1; };\n', 'net price', 'netPrice'],
    'a class field': ['store.ts', 'export class Store {\n  #netPrice = async (a: number) => a;\n}\n', 'net price', '#netPrice'],
    'names taken out of a call': ['api.ts', 'export const { useGetOrdersQuery } = createApi({});\n', 'get orders', '{ useGetOrdersQuery }'],
    'a constant': ['c.ts', 'export const DATE_PATTERN: string = "yyyy";\nfunction x() {}\n', 'date pattern', 'DATE_PATTERN'],
    'a Java method without a modifier': ['DateLabels.java', 'class DateLabels {\n  String formatInvoice(Date d) throws IOException {\n    return "";\n  }\n}\n', 'format invoice', 'formatInvoice'],
    'a Java interface method': ['Labels.java', 'interface Labels {\n  String formatInvoice(Date d);\n}\n', 'format invoice', 'formatInvoice'],
    'a C# method without a modifier': ['Labels.cs', 'class Labels {\n  string FormatInvoice(DateTime d) => d.ToString();\n}\n', 'format invoice', 'FormatInvoice'],
    'a Python name for a function': ['dates.py', 'format_date = partial(render, "iso")\n', 'format date', 'format_date'],
    'a Go variable': ['dates.go', 'package dates\nvar FormatDate = func(t time.Time) string { return "" }\n', 'format date', 'FormatDate'],
    'a Kotlin value': ['Dates.kt', 'val formatDate = { d: Date -> d.toString() }\n', 'format date', 'formatDate'],
    'a Rust constant': ['dates.rs', 'pub const DATE_FORMAT: &str = "iso";\n', 'date format', 'DATE_FORMAT'],
    'a PHP closure': ['dates.php', '<?php\n$formatDate = function ($d) { return $d; };\n', 'format date', '$formatDate'],
    'a CSS class': ['a.css', '.price-tag:hover, .x {\n  color: red;\n}\n', 'price tag', '.price-tag'],
    'a Sass mixin': ['a.scss', '@mixin price-tag($c) {\n  color: $c;\n}\n', 'price tag', 'price-tag'],
  };
  for (const [what, [file, text, query, name]] of Object.entries(FORMS)) {
    test(what, () => {
      const r = run(existing, repo({ [file]: text }), query);
      assert.equal(r.code, 0, r.out + r.err);
      const first = r.out.split('\n')[1];
      assert.ok(first.includes(`  ${name}`), r.out);
      assert.ok(!/Nothing found|No code here/.test(r.out), r.out);
    });
  }

  const NOT_READ = {
    'a list of Go variables': ['dates.go', 'package dates\nvar (\n\tformatDate = isoLayout\n)\n', 'format date', 3],
    'a macro': ['dates.js', 'defineHelper(formatDate, "iso");\n', 'format date', 1],
    'a name given as a string': ['dates.js', 'Object.defineProperty(exports, "formatDate", { value: make() });\n', 'format date', 1],
    'a custom element': ['tag.js', "customElements.define('price-tag', class extends HTMLElement {});\n", 'price tag', 1],
    'a name that is the only argument': ['dates.js', 'registerFilter("formatDate");\n', 'format date', 1],
    'a quoted key': ['dates.js', 'install({ "formatDate": make() });\n', 'format date', 1],
    'a name passed on from a library': ['index.js', 'export { format as formatDate } from "some-library";\n', 'format date', 1],
    'a name passed on over several lines': ['index.js', 'export {\n  formatDate,\n} from "some-library";\n', 'format date', 2],
    'code inside a handler': ['server.js', 'app.get("/x", (req, res) => {\n  const formatDate = req.query.d;\n  res.send(formatDate);\n});\n', 'format date', 2],
  };
  for (const [what, [file, text, query, line]] of Object.entries(NOT_READ)) {
    test(`not recognised, so said with its place: ${what}`, () => {
      const r = run(existing, repo({ [file]: text }), query);
      assert.equal(r.code, 2, r.out);
      assert.match(r.out, new RegExp(`NOT READ[^\\n]*\\n {2}${file.replace('.', '\\.')}:${line} `));
      assert.ok(!/Nothing found/.test(r.out), r.out);
    });
  }
  test('a call of something that is defined here, or imported, is a use and not a form that was missed', () => {
    const r = run(existing, repo({ 'a.js': 'import { formatDate } from "x";\nregister(formatDate);\napi.parseDate("x");\n', 'b.js': 'export function printDay() {}\nstart(printDay);\n' }), 'print day');
    assert.equal(r.code, 0, r.out);
    assert.ok(!r.out.includes('NOT READ'));
  });
  test('what the language itself brings is a use, and one name is listed once per file, tests last', () => {
    const inside = 'run(() => {\n  const dayLabel = JSON.parse(x);\n  show(dayLabel, new Date());\n  clearInterval(dayLabel);\n});\n';
    const root = repo({ 'a.test.js': inside, 'b.js': inside, Dockerfile: 'FROM scratch\n', 'x.Dockerfile': 'FROM scratch\n' });
    assert.deepEqual(JSON.parse(run(existing, root, 'day', '--json').out).notRead, [{ file: 'b.js', line: 2, name: 'dayLabel' }, { file: 'a.test.js', line: 2, name: 'dayLabel' }]);
    assert.equal(run(existing, root, 'json interval').code, 0);
  });
  test('a word that is only in text or in an import is shown with its place, not called absent', () => {
    const r = run(existing, repo({ 'a.js': 'import tooltip from "tooltip-lib";\nexport function f() {}\n' }), 'tooltip');
    assert.match(r.out, /^No definition recognised for: tooltip\n"tooltip" is in a\.js:1, but no definition with it was recognised/);
    assert.ok(!r.out.includes('No code here uses'));
  });
  for (const [file, text, query, name] of [
    ['a.js', 'export function formatdate(d) { return d; }\n', 'format date', 'formatdate'], ['a.js', 'export class Datepicker {}\n', 'date picker', 'Datepicker'],
    ['a.js', 'export function toslugtext(d) { return d; }\n', 'to slug text', null], ['a.js', 'export class DatePicker {}\n', 'datepicker', 'DatePicker'], ['a.py', 'def formatdatetime(d):\n    return d\n', 'format date time', 'formatdatetime'],
  ]) test(`words written as one: "${query}" and ${name ?? 'a name with a word the search ignores'}`, () => {
    const r = run(existing, repo({ [file]: text }), query);
    assert.equal(r.code, 0, r.out);
    if (name) assert.match(r.out, new RegExp(`${file}:1 {2}${name}`)); else assert.doesNotMatch(r.out, /No code here uses/);
  });
  test('words written as one in code that was not recognised', () => {
    const r = run(existing, repo({ 'a.js': 'registerFilter(formatdate);\n' }), 'format date');
    assert.equal(r.code, 2, r.out); assert.match(r.out, /NOT READ[^]*a\.js:1 {2}formatdate/);
  });
  test('a name set through a string or a bracket is said', () => {
    for (const [file, text] of [['a.py', 'setattr(lib, "format_date", make())\n'], ['a.py', 'globals()["format_date"] = make()\n'], ['a.php', '<?php\nadd_shortcode("format_date", make());\n']]) {
      const r = run(existing, repo({ [file]: text }), 'format date');
      assert.equal(r.code, 2, r.out); assert.match(r.out, /NOT READ[^]*format_date/);
    }
  });
  test('a quoted word handed to any other call is a value, not a name', () => {
    const r = run(existing, repo({ 'a.js': 'git("rev-parse", "date-order");\n' }), 'date order');
    assert.equal(r.code, 0, r.out); assert.ok(!r.out.includes('NOT READ'));
  });
  test('a big file that says it is generated is left out, not unread', () => {
    const r = run(existing, repo({ 'a.js': 'export function f() {}\n', 'big.js': `// Code generated by x. DO NOT EDIT.\n${'// x\n'.repeat(260000)}` }), 'format date');
    assert.equal(r.code, 0, r.out); assert.match(r.out, /1 generated/);
  });
  test('an apostrophe in the text of a page does not hide the rest of the line', () => {
    const r = run(existing, repo({ 'a.jsx': 'export default function Page() {\n  return <p>Don\'t {formatPrice(1)}</p>;\n}\n' }), 'format price');
    assert.match(r.out, /a\.jsx:1 {2}Page/);
  });
  test('a type or a class is not shown with the parameters of its first method', () => {
    const r = run(existing, repo({ 'A.java': 'class DateLabels {\n  int x(Date d) { return 1; }\n}\n' }), 'date labels');
    assert.match(r.out.split('\n')[1], /DateLabels$/);
  });
  test('a function longer than 6000 characters is read to its end', () => {
    const r = run(existing, repo({ 'a.js': `export function big() {\n${'  step();\n'.repeat(900)}  return makeInvoice();\n}\n` }), 'make invoice');
    assert.match(r.out, /a\.js:1 {2}big/);
  });
  test('four times the functions do not take sixteen times the work', () => {
    // The processor clock may move in steps (about 16 ms on Windows), so one short call reads as nothing or as a
    // whole step. Each size is run again and again until half a second is used, and the cost is the time of one run.
    const ENOUGH = 500_000; // microseconds, about thirty of the coarsest steps
    const costOfOne = (n) => {
      const text = Array.from({ length: n }, (_, i) => `/** ${i} */\nexport function f${i}(a) {\n  return a + ${i};\n}\n`).join('');
      const from = process.cpuUsage();
      for (let runs = 1; ; runs += 1) {
        assert.equal(definitions({ lang: 'js', text }).length, n);
        const { user, system } = process.cpuUsage(from);
        if (user + system >= ENOUGH) return (user + system) / runs;
      }
    };
    costOfOne(1500); // the first runs also compile the code
    const [small, large] = [costOfOne(1500), costOfOne(6000)];
    assert.ok(large < 10 * small, `processor time of one run, compared with itself: ${Math.round(small)} then ${Math.round(large)} microseconds`);
  });
});

/** A file that git lists and nobody read is not an empty file. */
describe('what was not read is said, and is never exit 0', () => {
  const both = (files, prepare = () => {}) => {
    const root = repo({ 'a.js': BASKET, ...files }); prepare(root);
    return [run(existing, root, 'format a date'), run(duplicates, root)];
  };
  const refused = (results, name) => { for (const r of results) { assert.equal(r.code, 2, r.out + r.err); assert.match(r.out + r.err, name); assert.match(r.out + r.err, /NOT SEARCHED/); } };

  for (const ext of ['kts', 'pyi', 'zig', 'vb', 'sol', 'jl', 'ipynb', 'razor', 'erb', 'erl', 'ml', 'proto', 'somethingnew']) {
    test(`.${ext}`, () => refused(both({ [`x.${ext}`]: 'fun formatDate() {}\n' }), new RegExp(`x\\.${ext}`)));
  }
  test('a script without an extension is read when its first line names a language we know, and named when not', () => {
    const [found] = both({ 'bin/tool': '#!/usr/bin/env python3\ndef format_date(d):\n    return d\n' });
    assert.equal(found.code, 0, found.out); assert.match(found.out, /bin\/tool:2 {2}format_date/);
    refused(both({ 'bin/tool': '#!/bin/sh\nformat_date() { :; }\n' }), /Shell.*bin\/tool/);
    refused(both({ Rakefile: 'task :x\n' }), /Rakefile/);
  });
  test('a file over the size limit', () => refused(both({ 'big.js': `export function formatDate() {}\n${'// x\n'.repeat(260000)}` }), /over 1 MB.*big\.js/));
  test('a page with a script inside', () => refused(both({ 'p.html': '<script>function formatDate() {}</script>' }), /p\.html/));
  test('an MDX page that defines something', () => {
    refused(both({ 'a.mdx': '# Dates\n\nexport function FormatDate({ d }) {\n  return <b>{d}</b>;\n}\n' }), /MDX with code.*a\.mdx/);
    refused(both({ 'a.mdx': 'export const formatDate = (d) => d;\n' }), /a\.mdx/);
  });
  test('an MDX page without code and a JSON file are named as left out, and do not make the answer incomplete', () => {
    const results = both({ 'a.mdx': 'import X from "./x";\n\nText.\n\n```js\nexport const y = 1;\n```\n', 'tokens.json': '{"color": 1}\n' });
    assert.deepEqual(results.map((r) => r.code), [0, 0]);
    for (const r of results) assert.match(r.out, /Left out: .*1 \.mdx/);
    for (const r of results) assert.match(r.out, /Left out: .*1 \.json/);
  });
  test('a git submodule or a repository inside this one', () => {
    const git = (cwd, ...a) => assert.equal(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd }).status, 0, a.join(' '));
    refused(both({}, (root) => {
      const inner = path.join(root, 'libs', 'dates'); fs.mkdirSync(inner, { recursive: true });
      fs.writeFileSync(path.join(inner, 'd.js'), 'export function formatDate() {}\n');
      git(inner, 'init', '-q'); git(inner, 'add', '.'); git(inner, 'commit', '-qm', 'x');
      git(root, 'init', '-q'); git(root, 'add', '.');
    }), /repository.*libs\/dates/);
  });
  const locked = process.platform === 'win32' || process.getuid?.() === 0;
  test('a file that may not be opened: no stack trace, exit 2, and its name', { skip: locked }, () => {
    refused(both({ 'secret.js': BASKET }, (root) => fs.chmodSync(path.join(root, 'secret.js'), 0o000)), /could not be opened.*secret\.js/);
  });
  test('a folder that may not be opened', { skip: locked }, () => {
    let dir;
    refused(both({ 'closed/b.js': BASKET }, (root) => { dir = path.join(root, 'closed'); fs.chmodSync(dir, 0o000); }), /could not be opened.*closed/);
    fs.chmodSync(dir, 0o700);
    refused(both({ 'closed/b.js': BASKET }, (root) => { spawnSync('git', ['init', '-q', root]); dir = path.join(root, 'closed'); fs.chmodSync(dir, 0o000); }), /could not be opened.*closed/);
    fs.chmodSync(dir, 0o700);
  });
  test('a link that leads out of the repository', { skip: process.platform === 'win32' }, () => {
    const away = repo({ 'd.js': 'export function formatDate() {}\n' });
    refused(both({}, (root) => fs.symlinkSync(path.join(away, 'd.js'), path.join(root, 'd.js'))), /link.*d\.js/);
  });
  test('--root that is a file is exit 2 for both, with a sentence', () => {
    const root = repo({ 'a.js': BASKET });
    for (const main of [existing, duplicates]) {
      const err = []; const code = main([...(main === existing ? ['format'] : []), '--root', path.join(root, 'a.js')], () => {}, (l) => err.push(l));
      assert.equal(code, 2); assert.match(err.join(), /is not a folder/);
    }
  });
  test('documents, pictures and data are not source code', () => {
    const [a, b] = both({ 'README.md': '# x', LICENSE: 'x', '.gitignore': 'x', 'p.png': '\0', 'd.json': '{}', 'c.yml': 'a: 1', 'p.html': '<p>x</p>', 'blob.xyz': 'a\0b' });
    assert.equal(a.code, 0, a.out); assert.equal(b.code, 0, b.out);
  });
  test('a length that no file reaches compares nothing, and says so', () => {
    const r = run(duplicates, repo({ 'a.js': BASKET, 'b.js': BASKET }), '--min-tokens', '100000');
    assert.equal(r.code, 2); assert.match(r.out, /Nothing was compared/);
    assert.equal(run(duplicates, repo({ 'README.md': '# x' })).code, 2);
  });
  test('style sheets are compared too, and only the very same rules are a copy', () => {
    const css = `.card {\n${Array.from({ length: 24 }, (_, i) => `  --p${i}: ${i}px;`).join('\n')}\n}\n`;
    assert.equal(run(duplicates, repo({ 'a.css': css, 'b.css': css })).code, 1);
    assert.equal(run(duplicates, repo({ 'a.css': css, 'b.css': css.replace(/(\d+)px/g, '9$1px') })).code, 0);
  });
  test('a call that starts on the line of a require or an import() is code, not an import', () => {
    const wrap = (s) => `const x = require("y")(() => {\n${s.replace('export ', '')}});\n`;
    assert.equal(run(duplicates, repo({ 'a.js': wrap(BASKET), 'b.js': wrap(BASKET) })).code, 1);
  });
});

describe('definitions, one language at a time', () => {
  const names = (lang, text) => definitions({ lang, text }).map((d) => `${d.name}:${d.line}`);
  const cases = {
    js: ['// function no() {}\nconst s = "function no() {}";\nexport async function one<T>(a: T) {}\nexport const two = async (a = f(1)) => a;\nclass Three {\n  static four(x) { return x; }\n  if (x) { }\n}\nconst five = 5;\n', ['s:2', 'one:3', 'two:4', 'Three:5', 'four:6', 'five:9']],
    python: ['# def no(): pass\nclass One:\n    async def two(self, a=(1, 2)):\n        """def no()"""\n        return a\n', ['One:2', 'two:3']],
    go: ['type One struct{}\nfunc (o *One) Two(a int) int { return a }\nfunc Three() {}\n', ['One:1', 'Two:2', 'Three:3']],
    java: ['public final class One {\n  private static <T> List<T> two(List<T> a) { return a; }\n  public One(int a) { this.a = a; }\n  void x() { return two(a); }\n}\n', ['One:1', 'two:2', 'One:3', 'x:4']],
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
  const root = repo({ 'src/a.js': BASKET, 'src/shared/b.js': BASKET, 'case.json': /```json\n([\s\S]*?)```/.exec(page)[1], 'handover.md': 'Found: nothing' });
  for (const args of [['init', '-q', '-b', 'main'], ['add', '-A'], ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'x']]) assert.equal(spawnSync('git', args, { cwd: root }).status, 0);
  const commands = [...page.matchAll(/^node "\$\{CLAUDE_SKILL_DIR\}\/scripts\/([\w-]+\.mjs)"(.*)$/gm)];
  assert.ok(commands.length >= 2);
  for (const [, script, rest] of commands) {
    const argv = [...rest.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3]);
    const r = spawnSync(process.execPath, [path.join(SCRIPTS, script), ...argv], { cwd: root, encoding: 'utf8' });
    assert.ok([0, 1].includes(r.status) && !r.stderr, `${script} ${rest}: ${r.stderr}`);
  }
});
