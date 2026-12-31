/**
 * The React and Next.js pack (ROADMAP M45, research rows CW1 to CW11 and CW19 to CW22). Every row has a
 * case for 0, 1 and 2, and a row that reads code by its text is review, never pass, when the pack runs
 * it. git is the only program started, in temporary folders; no test needs Node packages or a network.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { cleanUp, cli, project, tree } from '../../emberdoor-core/test/stack-pack-helpers.mjs';
import { compare, inRanges } from '../scripts/react-next/versions.mjs';
import { advisoriesFrom, PACKAGES } from '../../../scripts/refresh-react-advisories.mjs';

// The dated tables expire: the pack is judged on a day they are known to hold, not on the day the test runs.
const ON_THE_DAY = { EMBERDOOR_TODAY: '2026-12-31' };

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS = path.join(HERE, '..', '..');
const SCRIPT = path.join(HERE, '..', 'scripts', 'react-next', 'check.mjs');
const PACK = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'packs', 'react-next.json'), 'utf8'));
const DATA = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'references', 'react-advisories.json'), 'utf8'));
after(cleanUp);

function at(root, name, today = DATA.checkedOn) {
  const r = spawnSync(process.execPath, [SCRIPT, name], { cwd: root, encoding: 'utf8', env: { ...process.env, EMBERDOOR_TODAY: today } });
  return { status: r.status, ...JSON.parse(r.stdout) };
}
const script = (name, files, today) => at(project(files), name, today);
const codes = (name, ...cases) => cases.map((files) => script(name, files).status);
const places = (r) => r.findings.map((f) => `${f.file}${f.line ? `:${f.line}` : ''}`);

/** A real repository with every file of `files` tracked. */
function repository(files) {
  const root = tree(files);
  const git = (...args) => assert.equal(spawnSync('git', ['-C', root, ...args]).status, 0, args.join(' '));
  git('init', '-q');
  git('add', '-A', '-f');
  return root;
}

const NEXT = { dependencies: { next: '^16.0.0', react: '^19.0.0' }, engines: { node: '24' } };
const app = (files = {}, manifest = {}) => ({ 'package.json': { ...NEXT, ...manifest }, ...files });
const lock = (packages) => ({ 'package-lock.json': { lockfileVersion: 3, packages: Object.fromEntries(Object.entries(packages).map(([n, version]) => [`node_modules/${n}`, { version }])) } });
const config = (body) => app({ 'next.config.mjs': `/** @type {import('next').NextConfig} */\nconst config = ${body};\nexport default config;\n` });

function pack(files) {
  const root = project(files);
  const r = cli(root, ['stacks', 'check', 'react-next', '--json', '--plugins-dir', PLUGINS], ON_THE_DAY);
  const report = JSON.parse(r.out).packs[0];
  return { code: r.code, item: (id) => report.items.find((i) => i.id === id), findings: (id) => report.findings.filter((f) => f.id.startsWith(`react-next-${id}-`)) };
}

describe('CW1: the installed next against the advisories', () => {
  test('in a range is 1, outside is 0, no lockfile is 2', () => {
    const vulnerable = script('next-advisories', app(lock({ next: '16.0.0' })));
    assert.deepEqual([vulnerable.status, vulnerable.findings[0].severity], [1, 'critical']);
    assert.match(vulnerable.findings.map((f) => f.text).join('\n'), /GHSA-9qr9/);
    const fixed = script('next-advisories', app(lock({ next: '16.4.1' })));
    assert.deepEqual([fixed.status, fixed.heuristic], [0, true]);
    assert.equal(script('next-advisories', app()).status, 2);
  });
  test('pnpm and yarn lockfiles are read, and expired data cannot clear a version', () => {
    assert.equal(script('next-advisories', app({ 'pnpm-lock.yaml': "packages:\n\n  next@14.2.0:\n    resolution: {}\n" })).status, 1);
    assert.equal(script('next-advisories', app({ 'yarn.lock': '"next@^15.0.0":\n  version "15.2.1"\n' })).status, 1);
    assert.equal(script('next-advisories', app(lock({ next: '16.4.1' })), '2099-01-01').status, 2);
    assert.equal(script('next-advisories', app(lock({ next: '16.0.0' })), '2099-01-01').status, 1);
  });
  // Critical advisories of the GitHub Advisory Database, each with a version it covers.
  const CRITICAL = { 'GHSA-xqc2-xf4c-x3h3': ['react-server-dom-webpack', '19.2.8'], 'GHSA-2464-fhr4-w9xw': ['next', '15.5.27'], 'GHSA-673q-mjm6-r5xr': ['next', '16.4.0'],
    'GHSA-vcvr-r3jv-pc5j': ['next', '16.2.0'], 'GHSA-2xp9-vwfh-vxw4': ['next', '14.2.35'], 'GHSA-p293-qw3h-jr36': ['next', '16.3.0'] };
  for (const [id, [name, version]] of Object.entries(CRITICAL)) {
    test(`${id}: ${name} ${version} is a critical finding`, () => {
      const r = script(name === 'next' ? 'next-advisories' : 'rsc-advisory', app(lock({ [name]: version })));
      assert.equal(r.status, 1, JSON.stringify(r));
      assert.ok(r.findings.some((f) => f.severity === 'critical' && f.text.includes(id)), JSON.stringify(r.findings));
    });
  }
  test('the newest releases of both lines are outside every range of the table', () => {
    for (const next of ['15.5.28', '16.4.1']) assert.equal(script('next-advisories', app(lock({ next }))).status, 0, next);
    assert.equal(script('rsc-advisory', app(lock({ 'react-server-dom-parcel': '19.3.1' }))).status, 0);
  });
  test('a range holds its first affected version and not its first fixed one', () => {
    assert.ok(inRanges('15.0.0', [['15.0.0', '15.0.5']]));
    assert.ok(!inRanges('14.9.9', [['15.0.0', '15.0.5']]));
    assert.equal(script('rsc-advisory', app(lock({ 'react-server-dom-webpack': '19.0.0' }))).status, 1);
  });
  test('a canary below the floor is in the range', () => {
    assert.ok(inRanges('15.0.0', [['15.0.0-canary.1', '15.0.5']]));
    assert.ok(!inRanges('15.0.5', [['14.3.0-canary.77', '15.0.5']]));
    assert.equal(compare('15.1.0-canary.2', '15.1.0-canary.10'), -1);
  });
});

describe('CW2: React Server Components packages', () => {
  test('0, 1 and 2', () => {
    assert.deepEqual(codes('rsc-advisory', app(lock({ 'react-server-dom-webpack': '19.2.9' })), app(lock({ 'react-server-dom-turbopack': '19.1.1' })), app()), [0, 1, 2]);
  });
});

describe('CW3 and CW4: environment files', () => {
  test('CW3: a public name that says secret is for review, a public id is not, no git is 2', () => {
    const bad = repository(app({ '.env.example': 'NEXT_PUBLIC_API_KEY=\n', 'app/a.ts': 'fetch(process.env.NEXT_PUBLIC_SERVICE_ROLE)\n' }));
    const r = at(bad, 'public-secret');
    assert.deepEqual([r.status, places(r)], [1, ['.env.example:1', 'app/a.ts:1']]);
    assert.equal(at(repository(app({ '.env': 'NEXT_PUBLIC_ANALYTICS_ID=1\n', 'app/a.ts': '' })), 'public-secret').status, 0);
    assert.equal(at(tree(app({ 'app/a.ts': '' })), 'public-secret').status, 2);
  });
  test('CW4: a tracked .env or .env.local is 1, .env.test and .env.example are 0, no git is 2', () => {
    const bad = at(repository({ '.env': 'A=1\n', 'web/.env.production.local': 'B=2\n' }), 'env-tracked');
    assert.deepEqual([bad.status, bad.findings.length], [1, 2]);
    assert.equal(at(repository({ '.env.test': '', '.env.example': '' }), 'env-tracked').status, 0);
    assert.equal(at(tree({ '.env': '' }), 'env-tracked').status, 2);
  });
});

describe('CW5 and CW6: Proxy and middleware', () => {
  const middleware = { 'src/middleware.ts': 'export function middleware() {}\n' };
  test('CW5: the old name from 16 is 1, before 16 is 0, an unknown major is 2', () => {
    assert.deepEqual(codes('middleware-name', app(middleware), app(middleware, { dependencies: { next: '^15.0.0' } }), app(middleware, { dependencies: { next: 'latest' } })), [1, 0, 2]);
  });
  const proxy = { 'proxy.ts': "export function proxy(req) {\n  if (!req.cookies.get('s')) return redirect('/login');\n}\n" };
  const action = (body) => ({ 'app/actions.ts': `'use server';\nexport async function remove(id) {\n${body}\n}\n` });
  test('CW6: a guard in Proxy with none in any Server Function is 1; with one is 0', () => {
    assert.deepEqual(codes('proxy-only', app({ ...proxy, ...action('  await db.remove(id);') }), app({ ...proxy, ...action('  const s = await auth();') })), [1, 0]);
    assert.equal(script('proxy-only', app({ 'proxy.ts': "export const proxy = () => import('./guard');\n" })).status, 2);
  });
});

describe('CW7: Server Actions', () => {
  const actions = (text) => app({ 'app/actions.ts': `"use server";\n${text}\n` });
  test('an action with no authentication call is listed for review', () => {
    const r = script('server-actions', actions("export async function a(id) {\n  // auth()\n  log('auth()');\n}\nexport const b = async (x) => {\n  await requireUser();\n};"));
    assert.deepEqual([r.status, places(r)], [1, ['app/actions.ts:2']]);
  });
  test('checked actions are 0 and review; a wrapper, an inline one and a braceless arrow are 2', () => {
    assert.equal(script('server-actions', actions('export async function a(): Promise<void> {\n  await verifySession();\n}')).status, 0);
    assert.deepEqual(codes('server-actions',
      actions('export const a = withAuth(async () => {});'),
      app({ 'app/page.tsx': "export default function P() {\n  async function save() {\n    'use server';\n  }\n}\n" }),
      actions('export const a = async (x) => db.remove(x);\nfunction other() { auth(); }'),
    ), [2, 2, 2]);
  });
});

describe('CW7: what the text cannot settle', () => {
  const actions = (text) => app({ 'app/actions.ts': `"use server";\n${text}\n` });
  test('an action exported in a list is 2, not passed over', () => {
    const r = script('server-actions', actions('async function del(id) {\n  await db.remove(id);\n}\nexport { del };'));
    assert.equal(r.status, 2, JSON.stringify(r));
    assert.match(r.unknown.join(' '), /export \{/);
  });
  test('a getUser of a database is not an authentication call, and one of an auth client is', () => {
    assert.equal(script('server-actions', actions('export async function a(id) {\n  await db.getUser(id);\n}')).status, 1);
    assert.equal(script('server-actions', actions('export async function a() {\n  await supabase.auth.getUser();\n}')).status, 0);
    assert.equal(script('server-actions', actions('export async function a() {\n  await getUser();\n}')).status, 0);
  });
  test('with no Proxy and no middleware the answer is nothing seen, never a pass', () => {
    const r = script('proxy-only', app({ 'app/a.ts': '' }));
    assert.deepEqual([r.status, r.heuristic], [0, true]);
  });
});

describe('CW8: the image settings', () => {
  const images = (body) => config(`{ images: ${body} }`);
  test('full patterns are 0', () => {
    assert.equal(script('image-config', images("{ remotePatterns: [{ protocol: 'https', hostname: 'a.test', pathname: '/p/**' }, new URL('https://b.test/x/**')] }")).status, 0);
  });
  test('no pathname, every host, domains, SVG served inline and local addresses are 1', () => {
    for (const body of ["{ remotePatterns: [{ hostname: 'a.test' }] }", "{ remotePatterns: [{ hostname: '**', pathname: '/**' }] }", "{ domains: ['a.test'] }", "{ dangerouslyAllowSVG: true, contentDispositionType: 'inline' }", '{ dangerouslyAllowLocalIP: true }']) {
      assert.equal(script('image-config', images(body)).status, 1, body);
    }
  });
  test('SVG under the default policy of Next.js is not a finding; an overwritten policy that lets scripts run is', () => {
    const svg = (more) => script('image-config', images(`{ dangerouslyAllowSVG: true${more} }`)).status;
    for (const more of ['', ", contentDispositionType: 'attachment'", `, contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;"`, `, contentSecurityPolicy: "sandbox;"`]) assert.equal(svg(more), 0, more);
    for (const more of [`, contentSecurityPolicy: "default-src 'self'"`, `, contentSecurityPolicy: "sandbox allow-scripts;"`, `, contentSecurityPolicy: ''`]) assert.equal(svg(more), 1, more);
    for (const more of [', contentSecurityPolicy: policy', ', contentSecurityPolicy: `default-src ${origin}`', ', contentDispositionType: how']) assert.equal(svg(more), 2, more);
  });
  test('settings built by code are 2', () => {
    for (const body of ['imageSettings', '{ remotePatterns: hosts }', '{ remotePatterns: [...hosts] }', '{ remotePatterns: hosts.map((h) => ({ hostname: h })) }', "{ dangerouslyAllowSVG: process.env.SVG === '1' }"]) {
      assert.equal(script('image-config', images(body)).status, 2, body);
    }
  });
});

describe('CW9 and CW10: actions and Strict Mode', () => {
  const origins = (list) => config(`{ experimental: { serverActions: { allowedOrigins: ${list} } } }`);
  test('CW9: a wildcard is 1, named hosts are 0, a computed list is 2', () => {
    assert.deepEqual(codes('action-origins', origins("['*']"), origins("['**.com']"), origins("['proxy.test', '*.proxy.test']"), origins('allowed'), origins('[process.env.HOST]')), [1, 1, 0, 2, 2]);
  });
  test('CW10: false is 1, true or absent is 0, computed is 2', () => {
    assert.deepEqual(codes('strict-mode', config('{ reactStrictMode: false }'), config('{ reactStrictMode: true }'), app(), config('{ reactStrictMode: !dev }')), [1, 0, 0, 2]);
  });
});

describe('CW11: TypeScript', () => {
  const ts = (doc) => app({ 'tsconfig.json': doc });
  test('an explicit false is 1, absent is 0, an extends that is not installed is 2', () => {
    const r = script('type-strict', ts({ compilerOptions: { strict: true, noImplicitAny: false } }));
    assert.deepEqual([r.status, r.findings[0].text], [1, 'noImplicitAny is false']);
    assert.deepEqual(codes('type-strict', ts({ compilerOptions: {} }), ts({ extends: '@acme/tsconfig' })), [0, 2]);
  });
});

describe('CW19: engines.node, judged by the support table', () => {
  test('only ended versions are a finding, a supported one is clean, none declared is 2', () => {
    const node = (engines) => ({ 'package.json': { ...NEXT, engines } });
    const old = pack(node({ node: '20.x' }));
    assert.deepEqual([old.item('support').status, old.findings('support')[0].location.file], ['findings', 'package.json']);
    assert.equal(pack(node({ node: '24' })).item('support').status, 'clean');
    const none = pack({ 'package.json': { dependencies: NEXT.dependencies } });
    assert.deepEqual([none.code, none.item('support').status], [2, 'could-not-measure']);
  });
});

describe('CW20: package manager and lockfiles', () => {
  test('0, 1 and 2', () => {
    const pm = (manager, files) => app(files, { packageManager: manager });
    assert.deepEqual(codes('package-manager', pm('pnpm@10.0.0', { 'pnpm-lock.yaml': '' }), pm('pnpm@10.0.0', { 'package-lock.json': '{}' }),
      app({ 'yarn.lock': '', 'package-lock.json': '{}' }), pm('pnpm@10.0.0', {}), app()), [0, 1, 1, 2, 2]);
  });
});

describe('CW21 and CW22: routes and images', () => {
  test('CW21: fragment routing is 1, history routing is 0, no source is 2', () => {
    assert.deepEqual(codes('hash-router', app({ 'src/a.tsx': 'const r = createHashRouter([]);\n' }), app({ 'src/a.tsx': '<BrowserRouter />; // HashRouter\n' }), app()), [1, 0, 2]);
  });
  const page = (jsx) => app({ 'app/page.tsx': `import Image from 'next/image';\nexport default () => (\n  ${jsx}\n);\n` });
  test('CW22: no alt is 1, an alt is 0, a spread is 2', () => {
    const r = script('image-alt', page('<Image src={a > b ? x : y} width={1} height={1} />'));
    assert.deepEqual([r.status, places(r)], [1, ['app/page.tsx:3']]);
    assert.deepEqual(codes('image-alt', page('<Image src="/a.png" alt="" width={1} height={1} />'), page('<Image {...props} />'), app()), [0, 2, 2]);
  });
});

describe('a row that reads code by its text is never a pass', () => {
  const clean = app({
    ...lock({ next: '16.4.1', 'react-server-dom-webpack': '19.2.9' }),
    'app/page.tsx': "import Image from 'next/image';\nexport default () => <Image alt=\"\" src=\"/a.png\" />;\n",
  });
  test('each heuristic item of a clean project is review', () => {
    const result = pack(clean);
    const heuristic = PACK.stack.checks.filter((c) => c.heuristic).map((c) => c.id);
    assert.equal(heuristic.length, 10);
    assert.deepEqual(heuristic.map((id) => `${id}: ${result.item(id).status}`), heuristic.map((id) => `${id}: review`));
  });
  test('every row of the box is an item of the pack', () => {
    assert.deepEqual(PACK.stack.checks.map((c) => c.id), ['next-advisories', 'rsc-advisory', 'public-secret', 'env-tracked', 'middleware-name', 'proxy-only', 'server-actions',
      'image-config', 'action-origins', 'strict-mode', 'type-strict', 'package-manager', 'hash-router', 'image-alt']);
    assert.ok(PACK.stack.lifecycle.includes('node'));
  });
});

test('the refresh refuses an answer that would empty or gut the advisory table', () => {
  const one = (name, id) => ({ ghsa_id: id, severity: 'high', published_at: '2026-01-01T00:00:00Z', summary: id, withdrawn_at: null, vulnerabilities: [{ package: { ecosystem: 'npm', name }, vulnerable_version_range: '< 1.0.0', first_patched_version: '1.0.0' }] });
  const good = (name) => [[one(name, `GHSA-${name}`)]];
  assert.equal(advisoriesFrom(good, 4).length, PACKAGES.length);
  for (const bad of [() => [[]], () => [], () => ({ message: 'Not Found' }), () => [{ message: 'API rate limit exceeded' }], () => null]) assert.throws(() => advisoriesFrom(bad, 0), /refresh stopped/);
  assert.throws(() => advisoriesFrom((name) => (name === PACKAGES[1] ? [[]] : good(name)), 0), /refresh stopped/);
  assert.throws(() => advisoriesFrom(good, 40), /refresh stopped.*40/);
});
