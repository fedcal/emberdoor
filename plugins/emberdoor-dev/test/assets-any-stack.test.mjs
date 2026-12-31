/** The older frontend assets on any stack: adoption, the flow, the verdict, the stack notes (REQ-CRAFT-109, -110, -115, -116, -119). */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { judgeValue, measure, rateOf } from '../skills/design-tokens/scripts/measure-adoption.mjs';
import { asksOf, mapFlow, table } from '../skills/ux-review/scripts/map-flow.mjs';
import { problemsOf, verdictOf } from '../skills/ux-review/scripts/check-review.mjs';
import { frontendStacks } from '../lib/frontend-stack.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = (rel) => fs.readFileSync(path.join(PLUGIN, rel), 'utf8').replace(/\r\n/g, '\n');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-any-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
const folder = (files) => { const root = path.join(dir, `r${n += 1}`); for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); } return root; };
const run = (rel, args, cwd) => { const r = spawnSync(process.execPath, [path.join(PLUGIN, rel), ...args], { cwd, encoding: 'utf8' }); return { code: r.status, all: r.stdout + r.stderr }; };
const posix = process.platform !== 'win32';

// ---------- token adoption ----------

const MIXED = {
  'lib/a.css': ':root{--c:#123456;--s:8px}\n.a{color:var(--c);margin:var(--s);padding:12px 0;border-radius:var(--r)}\n.b{margin:0 auto;width:40px}',
  'lib/b.scss': '.c { color: $ink; &:hover { background-color: #fff; } box-shadow: 0 1px 2px #0003; }',
  'lib/c.vue': '<template><p style="color: red">x</p></template>\n<style scoped>\n.d { transition: color var(--fast) var(--ease); border-radius: 4px }\n</style>',
  'lib/d.jsx': "const s = { style: { color: 'var(--c)', marginTop: 12 } };\nexport const T = styled.div`\n  box-shadow: ${(p) => p.theme.shadow};\n  animation: spin 2s linear;\n`;",
};

describe('token adoption', () => {
  test('five rates on a mixed fixture, from CSS, SCSS, Vue and JavaScript', () => {
    const { rates, files } = measure(folder(MIXED));
    const got = Object.fromEntries(Object.entries(rates).map(([k, v]) => [k, [v.token, v.literal]]));
    assert.deepEqual(got, { colour: [3, 2], spacing: [1, 2], radius: [1, 1], shadow: [1, 1], motion: [1, 1] }, JSON.stringify(rates, null, 1));
    assert.equal(files, 4);
    assert.deepEqual(rates.shadow.places, ['lib/b.scss:1  box-shadow: 0 1px 2px #0003']);
  });
  test('what has no name to take is not counted, a mixed value counts as written in place, a fallback does not', () => {
    for (const [category, value, kind] of [['spacing', '0 auto', null], ['spacing', '50%', null], ['colour', 'currentColor', null], ['colour', 'transparent', null], ['motion', 'none', null], ['spacing', 'var(--a) 12px', 'literal'], ['colour', 'var(--a, #fff)', 'token'], ['colour', '1px solid var(--line)', 'token'], ['spacing', 'calc(var(--a) * 2)', 'token'], ['colour', 'url(#fff.png)', null]]) assert.equal(judgeValue(category, value), kind, `${category}: ${value}`);
    assert.equal(rateOf({ token: 0, literal: 0 }), null);
  });
  test('a style block far down a long page is read in time, with its line', () => {
    const root = folder({ 'long.html': `${'<p>word</p>\n'.repeat(40_000)}<style>\n.a { color: #123456 }\n</style>` });
    const start = Date.now();
    assert.deepEqual(measure(root).rates.colour.places, ['long.html:40002  color: #123456']);
    assert.ok(Date.now() - start < 5000, `${Date.now() - start} ms`);
  });
  test('a font written inside a stylesheet does not make it slow', () => {
    const start = Date.now();
    assert.deepEqual(measure(folder({ 'font.css': `@font-face { src: url("data:font/woff2;base64,${'A'.repeat(600_000)}") }\n.a { color: red }` })).rates.colour.places, ['font.css:2  color: red']);
    assert.ok(Date.now() - start < 3000, `${Date.now() - start} ms`);
  });
  test('the command: 0 measured, 1 under a limit, 2 with nothing to read', () => {
    const script = 'skills/design-tokens/scripts/measure-adoption.mjs';
    const root = folder(MIXED);
    const ok = run(script, [root]);
    assert.equal(ok.code, 0, ok.all);
    assert.equal(ok.all.match(/^(colour|spacing|radius|shadow|motion) .*%/gm).length, 5);
    const under = run(script, [root, '--min', 'colour=90']);
    assert.equal(under.code, 1);
    assert.match(under.all, /colour is at 60%, under 90%/);
    assert.equal(run(script, [folder({ 'readme.txt': 'x' })]).code, 2);
    assert.equal(run(script, [folder({ 'a.styl': 'a\n  color red' })]).code, 2);
    assert.equal(run(script, [root, '--min', 'colours=90']).code, 2);
  });
  test('every command of the token skill completes on a project with no src/app', { skip: !posix }, () => {
    const root = folder({ 'web/styles/_semantic.css': ':root{\n  --color-ink: #111;\n  --unused: #222;\n}\n', 'web/page.css': '.a{color:var(--color-ink)}' });
    const text = page('skills/design-tokens/SKILL.md');
    assert.doesNotMatch(text.replace(/## Mode \d+ — [^\n]*Angular[\s\S]*?(?=\n## )/, ''), /src\/app/);
    const audit = /## Mode 1[\s\S]*?```bash\n([\s\S]*?)```/.exec(text)[1].replaceAll('${CLAUDE_SKILL_DIR}', path.join(PLUGIN, 'skills', 'design-tokens'));
    const r = spawnSync('bash', ['-c', audit], { cwd: root, encoding: 'utf8', env: { ...process.env, SRC: 'web' } });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /colour {4}100%/);
    const dead = /```bash\n(for t in[\s\S]*?done)\n/.exec(text)[1];
    const d = spawnSync('bash', ['-c', dead], { cwd: root, encoding: 'utf8', env: { ...process.env, SRC: 'web', TOKENS: 'web/styles/_semantic.css' } });
    assert.equal(d.stdout.trim(), 'UNUSED --unused', d.stderr);
  });
});

// ---------- the flow ----------

const FORM = (submit, extra = '') => `<form><input name="email" required><input type="hidden" name="t"><select name="c"></select>${extra}<button type="submit">${submit}</button></form>`;
const STACKS = {
  angular: { '--flow': '/checkout', files: {
    'projects/shop/checkout.routes.ts': "import { DetailsComponent } from './details.component';\nexport const routes: Routes = [\n  { path: 'checkout', children: [\n    { path: 'details', component: DetailsComponent },\n    { path: 'pay', loadComponent: () => import('./pay.component').then((m) => m.PayComponent) },\n  ] },\n  { path: 'help', component: DetailsComponent },\n];\n",
    'projects/shop/details.component.ts': "@Component({ templateUrl: './details.component.html' })\nexport class DetailsComponent {}",
    'projects/shop/details.component.html': FORM('Continue'),
    'projects/shop/pay.component.ts': `@Component({ template: \`${FORM('Pay now', '<input formControlName="card">')}\` })\nexport class PayComponent { ask() { return confirm('Leave?'); } }`,
  } },
  react: { '--flow': '/checkout', files: {
    'web/router.jsx': "import { lazy } from 'react';\nimport Details from './Details';\nconst Pay = lazy(() => import('./Pay'));\nexport default () => <Routes><Route path=\"/checkout/details\" element={<Details />} /><Route path=\"/checkout/pay\" element={<Pay />} /><Route path=\"/about\" element={<Details />} /></Routes>;",
    'web/Details.jsx': "import Fields from './Fields';\nexport default () => <form onSubmit={() => go(1)}><Fields /><button>Continue</button></form>;",
    'web/Fields.jsx': 'export default () => <><input name="email" required onChange={(e) => set(e.target.value)} /><select name="c" /></>;',
    'web/Pay.jsx': 'export default () => <form><TextField name="card" required /><input name="name" /><input name="zip" /><Dialog /><button>Pay now</button></form>;',
  } },
  svelte: { '--flow': '/checkout', files: {
    'src/routes/checkout/details/+page.svelte': FORM('Continue'),
    'src/routes/(shop)/checkout/pay/+page.svelte': FORM('Pay now', '<textarea name="note"></textarea><dialog></dialog>'),
    'src/routes/+page.svelte': '<h1>Home</h1>',
  } },
  'server templates': { '--flow': 'checkout', files: {
    'shop/templates/checkout/details.html': FORM('Continue'),
    'shop/templates/checkout/pay.html': `{% include "checkout/_card.html" %}${FORM('Pay now')}<dialog></dialog>`,
    'shop/templates/checkout/_card.html': '<input name="card">',
    'shop/templates/home.html': '<p>Hello</p>',
  } },
};

describe('the step table of a flow', () => {
  for (const [stack, { files, '--flow': flow }] of Object.entries(STACKS)) test(`is filled from ${stack}, with no path assumed`, () => {
    const screens = mapFlow(folder(files), { flow });
    const row = (word) => screens.find((s) => s.route.includes(word));
    assert.equal(screens.length, 2, table(screens));
    assert.deepEqual([row('details').fields, row('details').required, row('details').choices], [2, 1, ['Continue']], table(screens));
    assert.deepEqual([row('pay').fields, row('pay').confirmations, row('pay').choices], [3, 1, ['Pay now']], table(screens));
    assert.match(table(screens), /\| \d \| .*choose: Continue \| 2 \(1 marked required\)/);
  });
  test('Next.js, Nuxt and nested parameters are addresses, and api files are none', () => {
    const next = mapFlow(folder({ 'app/shop/[id]/page.tsx': FORM('Buy'), 'app/api/x/route.ts': 'x' }));
    assert.deepEqual(next.map((s) => s.route), ['/shop/:id']);
    const nuxt = mapFlow(folder({ 'pages/index.vue': '<template><p/></template>', 'pages/cart.vue': FORM('Go'), 'pages/api/a.ts': 'x' }));
    assert.deepEqual(nuxt.map((s) => s.route).sort(), ['/', '/cart']);
  });
  test('the route file of React Router 7, and labels without tags, values or control flow', () => {
    const seven = mapFlow(folder({ 'src/routes.ts': "import { index, route, prefix } from '@react-router/dev/routes';\nexport default [index('routes/home.tsx'), ...prefix('shop', [route('cart/:id', 'routes/cart.tsx')])];", 'src/routes/home.tsx': '<p/>', 'src/routes/cart.tsx': FORM('Pay') }));
    assert.deepEqual(seven.map((s) => [s.route, s.file, s.fields ?? 0]), [['/', 'src/routes/home.tsx', 0], ['/shop/cart/:id', 'src/routes/cart.tsx', 2]]);
    const label = '<button [class.on]="n() > 0">@if (open(a())) {<b>Hide</b>} @else {<b>Show</b>} {{ n() }}&nbsp;all</button>';
    assert.deepEqual(asksOf(label).choices, ['Hide Show all']);
  });
  test('a screen whose file is not found is no pass, and neither is a folder with no screen', () => {
    const script = 'skills/ux-review/scripts/map-flow.mjs';
    const lost = run(script, [folder({ 'router.ts': "const routes = [{ path: '/a', component: () => import('@app/a') }];" })]);
    assert.equal(lost.code, 2);
    assert.match(lost.all, /NOT READ {2}\/a/);
    assert.equal(run(script, [folder({ 'a.txt': 'x' })]).code, 2);
    assert.equal(run(script, [folder(STACKS.svelte.files)]).code, 0);
  });
});

// ---------- the verdict ----------

const finding = (id, severity, over = {}) => ({ schema: 'finding.v1', id, severity, failureScenario: 'A first-time visitor on a phone presses Pay twice and is charged twice.', ...over });
const review = (verdict, findings, over = {}) => ({ schema: 'review.v1', dimension: 'usability', verdict, findings, metrics: {}, ...over });

describe('the verdict follows from the findings', () => {
  for (const [what, r, ok] of [
    ['a pass with a critical finding', review('pass', [finding('a', 'critical')]), false],
    ['a block with a critical finding', review('block', [finding('a', 'critical')]), true],
    ['a high finding nobody placed counts as on the primary flow', review('pass-with-comments', [finding('a', 'high')]), false],
    ['a high finding on a secondary path', review('pass-with-comments', [finding('a', 'high')], { metrics: { secondaryPathFindings: ['a'] } }), true],
    ['a secondary path that names no finding', review('pass', [], { metrics: { secondaryPathFindings: ['zz'] } }), false],
    ['a block with nothing behind it', review('block', [finding('a', 'low')]), false],
    ['a pass with low findings', review('pass', [finding('a', 'low')]), true],
    ['a pass on static evidence', review('pass', [], { metrics: { evidenceBase: 'static-only' } }), false],
    ['a finding with no scenario', review('block', [finding('a', 'critical', { failureScenario: 'bad' })]), false],
    ['a Level A failure that does not block', review('pass-with-comments', [finding('a', 'medium', { standard: 'WCAG 2.2 SC 2.1.1 Keyboard (Level A)' })], { dimension: 'accessibility' }), false],
    ['a Level AA failure with comments', review('pass-with-comments', [finding('a', 'medium', { standard: 'WCAG 2.2 SC 1.4.3 Contrast (Level AA)' })], { dimension: 'accessibility' }), true],
  ]) test(`${ok ? 'accepted' : 'rejected'}: ${what}`, () => assert.equal(problemsOf(r).length === 0, ok, `${problemsOf(r).join()} ${JSON.stringify(verdictOf(r))}`));
  test('the command exits 1 on a pass with a critical finding, and 2 on what is no review', () => {
    const root = folder({ 'bad.json': JSON.stringify(review('pass', [finding('a', 'critical')])), 'good.json': JSON.stringify(review('pass', [])), 'x.json': '{}' });
    assert.deepEqual(['bad', 'good', 'x', 'none'].map((f) => run('skills/ux-review/scripts/check-review.mjs', [path.join(root, `${f}.json`)]).code), [1, 0, 2, 2]);
  });
  test('reflow and target size cite the tool, or say that they were done by hand', () => {
    const r = (ref) => review('pass-with-comments', [finding('a', 'medium', { standard: 'WCAG 2.2 SC 2.5.8 Target Size (Level AA)', evidence: [{ kind: 'command', ref }] })], { dimension: 'accessibility' });
    assert.match(problemsOf(r('20 by 20 px')).join(), /cite the report\.json/);
    assert.deepEqual(problemsOf(r('raw/page/report.json: button.close is 20 by 20 px at 390')), []);
    assert.deepEqual(problemsOf(r('20 by 20 px, measured by hand: no browser here')), []);
  });
  test('both review skills run it, on the file they write', () => {
    for (const s of ['ux-review', 'audit-accessibility']) assert.match(page(`skills/${s}/SKILL.md`), /ux-review\/scripts\/check-review\.mjs"|CLAUDE_SKILL_DIR\}\/scripts\/check-review\.mjs"/, s);
  });
});

// ---------- which notes a request gets ----------

/** An instruction that only an Angular project can follow. The word alone, in a list of owners or stacks, is none. */
const ANGULAR_ONLY = /@angular\/|\bcdk\w*|\bCDK\b|<mat-|\bmatTooltip\b|HostListener|\(click\)=|cdkTrapFocus|LiveAnnouncer|TitleStrategy|\*ngIf|`@if`|`@defer`|NgOptimizedImage|\bng (build|serve|test|version)\b|\bAngular Material\b|Angular component file/;
/** Everything a request about accessibility puts in front of the model in a project: the agent, its skill, the notes of the stack. */
const given = (root) => [page('agents/accessibility-engineer.md'), page('skills/audit-accessibility/SKILL.md'), ...fs.readdirSync(path.join(PLUGIN, 'skills/audit-accessibility/references')).map((f) => page(`skills/audit-accessibility/references/${f}`)), ...frontendStacks(root).filter((s) => s.notes).map((s) => fs.readFileSync(s.notes, 'utf8'))].join('\n');

describe('a request about accessibility is routed by the stack', () => {
  const project = (dep, file) => folder({ 'package.json': JSON.stringify({ dependencies: { [dep]: '1.0.0' } }), [file]: 'x' });
  test('React gets no Angular instruction', () => {
    const root = project('react', 'src/App.jsx');
    assert.deepEqual(frontendStacks(root).map((s) => [s.stack, s.notes]), [['react', null]]);
    const hit = ANGULAR_ONLY.exec(given(root));
    assert.equal(hit, null, hit?.[0]);
  });
  for (const [dep, file] of [['vue', 'src/App.vue'], ['svelte', 'src/App.svelte']]) test(`${dep} gets none either`, () => assert.doesNotMatch(given(project(dep, file)), ANGULAR_ONLY));
  test('a copy of another repository in a hidden folder does not hide the project', () => {
    const root = folder({ 'web/package.json': '{"dependencies":{"@angular/core":"1"}}', '.tools/copy/package.json': '{"dependencies":{"react":"1"}}' });
    assert.deepEqual(frontendStacks(root).map((x) => x.stack), ['angular']);
  });
  test('twin: Angular still gets its own page', () => {
    const root = project('@angular/core', 'src/main.ts');
    assert.match(given(root), /cdkTrapFocus/);
    assert.match(given(root), /LiveAnnouncer/);
  });
  test('the agent says where the notes are, and what to do when there are none', () => {
    assert.match(page('agents/accessibility-engineer.md'), /lib\/frontend-stack\.mjs/);
    assert.equal(run('lib/frontend-stack.mjs', [folder({ 'a.txt': 'x' })]).code, 2);
    assert.match(run('lib/frontend-stack.mjs', [project('react', 'a.jsx')]).all, /^react .*no page of its own/);
  });
});

// ---------- the assets use the checks that exist ----------

describe('each asset takes the figure from its tool', () => {
  const pathsIn = (text) => [...text.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([\w./-]+\.mjs)/g)].map((m) => m[1]);
  test('reflow and target size: the audit and the agent name the page check', () => {
    assert.match(page('skills/audit-accessibility/SKILL.md'), /check-page\.mjs" .*--targets --widths 320,390/);
    assert.match(page('agents/accessibility-engineer.md'), /check-page\.mjs --targets --widths 320,390/);
    assert.doesNotMatch(page('skills/audit-accessibility/SKILL.md'), /getBoundingClientRect/);
  });
  test('paint: the performance agent runs the blur budget, and gives no command of one stack', () => {
    const text = page('agents/frontend-performance-engineer.md');
    assert.ok(pathsIn(text).includes('skills/apply-visual-style/scripts/measure-blur.mjs'));
    assert.match(text, /--budget budget\.json/);
    assert.doesNotMatch(text, /@angular\/|\bng (build|version)|angular\.json|NgOptimizedImage|@defer/);
    for (const f of [...pathsIn(text), ...pathsIn(page('agents/accessibility-engineer.md'))]) assert.ok(fs.existsSync(path.join(PLUGIN, f)), f);
  });
  test('a design inside one process goes to the chooser, from both architects', () => {
    for (const a of ['solution-architect', 'integration-architect']) assert.match(page(`agents/${a}.md`), /skill\s+`choose-pattern`/, a);
    assert.match(page('skills/choose-pattern/SKILL.md'), /^description:.*inside one program/m);
  });
  test('a component that exists under another name is reported before one is written', () => {
    const text = page('skills/angular-component/SKILL.md');
    const command = /node "\$\{CLAUDE_PLUGIN_ROOT\}\/(\S+find-existing\.mjs)" "([^"]+)"/.exec(text);
    assert.ok(text.indexOf(command[0]) < text.indexOf('Refuse to guess'), 'the search comes first');
    const root = folder({ 'libs/ui/amount-label.component.ts': "@Component({ selector: 'app-amount-label', template: '<b>{{ value() }}</b>' })\nexport class AmountLabelComponent { readonly value = input.required<number>(); }\n", 'libs/ui/menu.component.ts': 'export class MenuComponent {}\n' });
    const r = run(command[1], [command[2]], root);
    assert.equal(r.code, 0, r.all);
    assert.match(r.all, /amount-label\.component\.ts:2 {2}AmountLabelComponent/);
    assert.doesNotMatch(r.all, /MenuComponent/);
  });
});

describe('classes of Tailwind in the adoption measure', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-tailwind-'));
  after(() => fs.rmSync(root, { recursive: true, force: true }));
  let k = 0;
  const measured = (files, ...args) => { const dir = path.join(root, `t${k += 1}`); for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); } const r = spawnSync(process.execPath, [path.join(PLUGIN, 'skills/design-tokens/scripts/measure-adoption.mjs'), dir, ...args], { encoding: 'utf8' }); return { code: r.status, all: r.stdout + r.stderr }; };
  test('a value in square brackets is written in place, with its line', () => {
    const r = measured({ 'A.tsx': 'export const A = () => (\n  <p className="text-[#ff0000] hover:bg-[rgb(1,2,3)] p-[13px] -mt-[2px] rounded-[5px] duration-[250ms] w-[300px] text-[13px]" />\n);\n' }, '--list', 'spacing', '--min', 'colour=90');
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, /colour +0% {2}\(0 with a token, 2 written in place\)/);
    assert.match(r.all, /spacing +0% {2}\(0 with a token, 2 written in place\)/);
    assert.match(r.all, /radius +0%.*\n.*\n?.*motion +0%/);
    assert.match(r.all, /A\.tsx:2 {2}p-\[13px\]/);
  });
  test('in a project with Tailwind the classes of the theme count as tokens, and a variable in brackets too', () => {
    const r = measured({ 'app.css': '@import "tailwindcss";\n', 'a.html': '<p class="p-4 gap-2 bg-brand-500 text-center text-[var(--ink)] m-[7px] rounded-md">x</p>\n' });
    assert.match(r.all, /colour +100% {2}\(2 with a token/);
    assert.match(r.all, /spacing +66\.6% {2}\(2 with a token, 1 written in place\)/);
    assert.match(r.all, /Tailwind/);
  });
  test('the classes of another library are not taken for Tailwind', () => assert.match(measured({ 'a.html': '<p class="p-4 m-2">x</p><style>a { color: red }</style>\n' }).all, /spacing +nothing to measure/));
  test('a template of a server is read, and an unread language is said', () => {
    assert.match(measured({ 'a.php': '<p style="color: #ff0000" class="p-[3px]">x</p>\n' }).all, /colour +0%[\s\S]*spacing +0%/);
    const r = measured({ 'a.css': 'a { color: red }\n', 'b.pug': 'p(style="color: red")\n' });
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT READ {2}Pug: b\.pug/);
  });
  test('a style object in a Vue, Angular or Svelte template counts, with its line', () => {
    for (const [file, text] of [
      ['A.vue', '<template>\n  <p :style="{ color: \'#f00\', padding: \'13px\' }">x</p>\n</template>\n'],
      ['a.component.html', '<p\n  [ngStyle]="{ color: \'#f00\', padding: \'13px\' }">x</p>\n'],
      ['b.component.html', '<p\n  [style.color]="\'#f00\'" [style.padding.px]="13">x</p>\n'],
      ['A.svelte', '\n<p style:color="#f00" style:padding="13px">x</p>\n'],
      ['A.astro', '\n<p style={{ color: "#f00", padding: "13px" }}>x</p>\n'],
    ]) {
      const r = measured({ [file]: text }, '--list', 'colour');
      assert.match(r.all, /colour +0% {2}\(0 with a token, 1 written in place\)/, `${file}: ${r.all}`);
      assert.match(r.all, /spacing +0% {2}\(0 with a token, 1 written in place\)/, file);
      assert.match(r.all, new RegExp(`${file.replaceAll('.', '\\.')}:2 {2}color`), file);
    }
  });
  test('every branch of a bound style counts, and a value that is computed is named', () => {
    const rates = (r) => ['colour', 'spacing'].map((c) => /\((\d+) with a token, (\d+) written/.exec(new RegExp(`${c} .*`).exec(r.all)?.[0] ?? '')?.slice(1).join('/') ?? '-');
    for (const [file, text, colour, spacing] of [
      ['a.html', `<p [style.color]="on ? '#f00' : 'var(--c)'" [style.padding.px]="on ? 13 : 0"></p>`, '1/1', '0/1'],
      ['b.html', `<p [style]="'color: #f00; padding: var(--s)'"></p>`, '0/1', '1/0'],
      ['c.component.ts', "@Component({ host: { '[style.color]': \"'#f00'\", style: 'padding: 13px' }, template: `<p style=\"color:#f00\" [ngStyle]=\"{ 'padding.px': 13 }\"></p>`, styles: [`a{color:var(--c)}`] })\nclass X { @HostBinding('style.color') c = '#f00'; }\n", '1/3', '0/2'],
      ['d.ts', "el.style.color = on ? '#f00' : 'var(--c)';\nel.style.setProperty('padding', '13px');\nr.setStyle(el, 'margin', '4px');\nel.setAttribute('style', 'gap: var(--s)');\n", '1/1', '1/2'],
      ['D.svelte', '<p style:color={"#f00"} style:padding="13px"></p>', '0/1', '0/1'],
      ['E.astro', '---\nconst s = { color: "#f00", padding: "13px" };\n---\n<p style={s}></p>', '0/1', '0/1'],
      ['F.vue', `<template><p :style="[on ? { color: '#f00' } : { color: 'var(--c)' }, { padding: on ? '13px' : '4px' }]"></p></template>`, '1/1', '0/2'],
    ]) {
      const r = measured({ [file]: text });
      assert.deepEqual(rates(r), [colour, spacing], `${file}: ${r.all}`);
      assert.equal(r.code, 0, `${file}: ${r.all}`);
    }
    const base = { 'a.css': 'a { color: var(--c) }\n' };
    for (const [file, text] of [['a.html', '<p [style.padding]="n + \'px\'"></p>'], ['b.html', '<p [style.color]="c"></p>'], ['c.html', '<p [ngStyle]="look()"></p>'], ['D.svelte', '<p style="padding:{w}px"></p>'], ['E.svelte', '<p style:color></p>'], ['F.vue', '<template><p :style="{ padding: `${n}px` }"></p></template>'], ['G.astro', '<p style={s}></p>'], ['i.ts', "el.style.marginTop = n + 'px';"], ['h.html', '<p style="color: {{ c }}"></p>']]) {
      const r = measured({ ...base, [file]: text });
      assert.equal(r.code, 2, `${file}: ${r.all}`);
      assert.match(r.all, new RegExp(`NOT READ {2}value computed when the page runs.*${file.replace('.', '\\.')}:1`), file);
    }
    assert.equal(measured({ ...base, 'a.html': '<p [style.width.%]="n" [style.padding]="on ? null : theme.space"></p>' }).code, 0, 'a width is not measured, and a theme is a token');
  });
  test('a back end beside a front end is named, exit 2, until the project says that it holds no interface', () => {
    const base = { 'a.css': 'a { color: red }\n' };
    const r = measured({ ...base, 'api/Main.java': 'class Main {}\n', Dockerfile: 'FROM node:22\n' });
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT READ {2}Java: api\/Main\.java/);
    const said = measured({ ...base, 'api/Main.java': 'class Main {}\n', Dockerfile: 'FROM node:22\n', '.emberdoor/config.json': '{"architecture":{"foldersWithoutInterface":["api"]}}' });
    assert.equal(said.code, 0, said.all);
    assert.match(said.all, /Excluded by the project.*api \(1 file\)/);
    assert.match(said.all, /No reader, and no colour or length noticed.*Dockerfile/);
    assert.equal(measured({ ...base, 'res/layout/a.xml': '<View android:padding="13dp"/>\n' }).code, 2);
    assert.match(measured({ ...base, 'b.css': 'a{}\0' }).all, /NOT READ {2}file with a NUL byte: b\.css/);
  });
  test('a language that draws with colours of its own is named, exit 2; data is not', () => {
    const base = { 'a.css': 'a { color: red }\n', 'a.json': '{}\n', 'a.yaml': 'a: 1\n' };
    assert.equal(measured(base).code, 0);
    const r = measured({ ...base, 'A.kt': 'Text(color = Color.Red)\n' });
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT READ {2}Kotlin: A\.kt/);
  });
});
