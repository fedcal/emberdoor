/**
 * scripts/refresh-lifecycle.mjs and its workflow (ROADMAP M44). No network: every page is a short text in the
 * shape the vendor uses. Each reader is tried on that shape, then on the page with its key statement gone.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { PLUGIN } from './eol-helpers.mjs';
import { SOURCES } from '../../../scripts/lib/lifecycle-sources.mjs';
import { plain, rowsOf, vendorDate } from '../../../scripts/lib/lifecycle-parse.mjs';
import { lifecycleProblems } from '../lib/eol/lifecycle.mjs';
import { buildSnapshot, renderSnapshot, sourceUrls, stampResolver, summarise } from '../../../scripts/lib/lifecycle-refresh.mjs';

const REPO = path.join(PLUGIN, '..', '..');
const DEV = path.join(REPO, 'plugins', 'emberdoor-dev');
const SCRIPT = path.join(REPO, 'scripts', 'refresh-lifecycle.mjs');
const TODAY = '2026-12-24';
const temps = [];
after(() => temps.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-refresh-')); temps.push(d); return d; };

const table = (rows) => `<table>${rows.map((r) => `<tr>${r.map((c) => `<td><p>${c}</p></td>`).join('')}</tr>`).join('\n')}</table>`;
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const spring = JSON.stringify({ _embedded: { generations: [['4.1.x', '2026-06-30', '2027-07-31'], ['3.5.x', '2025-05-31', '2026-06-30'], ['Hoxton.x', '2019-11-30', '2021-05-31'], ['3.4.x', '2024-11-30', '2025-12-31'], ['3.3.x', '2024-05-31', '2025-06-30']].map(([name, initialReleaseDate, ossSupportEndDate]) => ({ name, initialReleaseDate, ossSupportEndDate, commercialSupportEndDate: '2032-06-30' })) } });
const apple = '<h2>iOS and iPadOS minimum system requirements</h2><p>Since September 9, 2026</p><p>iOS and iPadOS apps uploaded to App Store Connect must target iOS 13 or later.</p><p>Since April 28, 2026</p><p>Apps uploaded to App Store Connect must be built with Xcode 26 or later using an SDK for iOS 26.</p>';
const xcode = table([['Xcode 27.3', 'iOS 27.3', 'iOS 15–27'], ['Xcode 26.6', 'iOS 26.5', 'iOS 15–26.5']]);

/** The pages of each entry, in the order of SOURCES[id].urls. */
const PAGES = {
  node: [JSON.stringify(Object.fromEntries([['v27', { start: '2027-04-22', end: '2030-04-30' }], ['v24', { start: '2025-05-06', end: '2028-04-30', codename: 'Krypton' }], ...many(15, (i) => [`v${i + 6}`, { start: '2020-01-01', end: '2024-01-01' }])]))],
  java: [table([...[['Java 26', 'Mar 2026', 'Aug 2026', 'EOSL<sup>[2]</sup>', 'Sep 2026'], ['Java 25 (LTS)', 'Sep 2025', 'Nov 2026', 'Jan 2027', 'At least Sep 2033']], ...many(6, (i) => [`Java ${16 + i}`, 'Mar 2021', 'Jul 2021', 'EOSL[2]', 'Sep 2021'])])],
  springBoot: ['', spring], springCloud: ['', spring],
  php: ['Each release branch of PHP is fully supported for two years from its initial stable release. After this two year period, each branch is then supported for two additional years for critical security issues only.',
    JSON.stringify({ 8: Object.fromEntries([['8.6', 'stable', '2030-12-31'], ['8.2', 'security', '2026-12-31'], ['8.1', 'eol', '2025-12-31'], ...many(7, (i) => [`7.${i}`, 'eol', '2020-01-01'])].map(([k, state, end]) => [k, { state, initial_release: '2020-11-26T00:00:00+00:00', security_support_end: `${end}T00:00:00+00:00` }])), 3: { '3.0': { state: null, initial_release: null, security_support_end: '2000-10-20T00:00:00+00:00' } } })],
  postgresql: ['The PostgreSQL Global Development Group supports a major version for 5 years after its initial release.', JSON.stringify(many(12, (i) => ({ major: String(8 + i), supported: i > 7, firstRelDate: '2020-01-01', eolDate: i > 7 ? '2029-11-08' : '2024-11-08' })))],
  angular: ['', '| ^22.0.0 | Active | 2026-06-03 | 2027-06     | 2028-06  |\n| ^21.0.0 | LTS    | 2025-11-19 | 2026-06-03  | 2027-06  |\n\nIMPORTANT: Angular versions v2 to v20 are no longer supported.\n'],
  react: ['<p>If we learn of a security vulnerability in React, we release a backported fix for all major versions that are affected by the vulnerability.</p><p>Both Latest and Canary channels are officially supported</p>', '<h2>Latest version: 19.3</h2>'],
  nextjs: [`<p>Each major version will remain in Maintenance LTS for two years following the initial release.</p><p>We'll continue publishing security releases for Next.js 15 through Jan. 31, 2027.</p>${table([['16.x (<strong>Active LTS</strong>)', 'Oct. 21, 2025'], ['15.x (<strong>Maintenance LTS</strong>)', 'Oct. 21, 2024'], ...many(7, (i) => [`${14 - i}.x`, 'Sept. 19, 2018'])])}`],
  reactNative: [`<p>we’re committed to maintain the latest 3 minor series</p><table><tbody><tr><td>0.90.x<td>2027-01-04<td>2027-02-08<td>Future<td><tr><td>0.89.x<td>2026-11-02<td>2026-12-09<td>Active<td><tr><td>0.87.x<td>2026-07-06<td>2026-08-11<td>End of Cycle<td>${many(6, (i) => `<tr><td>0.${86 - i}.x<td>2025-01-01<td>2025-02-02<td>Unsupported<td>`).join('')}</table>`],
  flutter: ['We commit to publishing security updates for the version of\nFlutter currently on the stable branch.', JSON.stringify({ current_release: { stable: 'b' }, releases: [{ hash: 'a', channel: 'beta', version: '3.51.0' }, { hash: 'b', channel: 'stable', version: '3.50.4' }] })],
  dart: ['We commit to publishing security updates for the version of Dart currently for the most recent stable Dart release.', '{"version":"3.14.5"}'],
  go: [`Each major Go release is supported until there are two newer major releases. ${many(10, (i) => `<h2>go1.${27 - i}${i < 6 ? '.0' : ''} (released 20${26 - Math.floor(i / 2)}-0${i % 2 ? 2 : 8}-1${i % 2})</h2><p>go1.${27 - i}.1 (released 2026-09-09)</p>`).join('')}`],
  dotnet: ['LTS releases are supported for three years after the initial release.', JSON.stringify({ 'releases-index': [['10.0', 'active', '2028-11-14'], ['8.0', 'eol', '2026-11-10'], ['12.0', 'preview', null], ...many(8, (i) => [`${i}.1`, 'eol', '2020-01-01'])].map(([v, phase, eol]) => ({ 'channel-version': v, 'release-type': 'lts', 'support-phase': phase, 'eol-date': eol })) })],
  python: ['Five years after a release, support ends.', JSON.stringify(Object.fromEntries([['3.16', 'feature', '2032-10'], ['3.12', 'security', '2028-10'], ['3.10', 'end-of-life', '2026-10-01'], ...many(8, (i) => [`3.${i}`, 'end-of-life', '2020-01-01'])].map(([k, status, end]) => [k, { status, first_release: '2019-01-01', end_of_life: end }])))],
  kotlin: [`<p>Starting with Kotlin 2.4.0, the Kotlin standard library for the JVM has an 18&ndash;month support window for each release line.</p>${table([['<b>2.5</b>', 'December 2, 2026', 'June 2, 2028', '2.5.0'], ['<b>2.4</b>', 'June 3, 2026', 'December 3, 2027', '2.4.21']])}`],
  gradle: ['each minor Gradle release causes the previous minor releases in the same major version to become end-of-life (EOL). For major versions, Gradle will backport critical fixes and security fixes to the last minor in the previous major version.', JSON.stringify([{ version: '10.0-rc-1', rcFor: '10.0' }, { version: '9.10' }, { version: '9.9.4' }, { version: '8.14.9' }, { version: '8.9' }, { version: '9.11', broken: true }])],
  maven: ['The Apache Maven team maintains the last version of the last two series of GA releases. These are currently 3.10.3 and 3.9.16. Older versions have reached their end of life and are no longer supported in any way.'],
  quarkus: [`<svg><title>Quarkus 3.40: Released 30 Sep 2026; Community maintenance until 30 Sep 2027; Latest</title>${many(10, (i) => `<title>Quarkus 3.${20 + i}: Released 1 Jan 2025; Community maintenance until 05 Feb 2025; Latest</title>`).join('')}<title>Quarkus 3.40: Red Hat build of Quarkus: Red Hat support until 30 Sep 2028</title></svg>`],
  agp: [`Each Android Studio version will support AGP versions released within the\n previous 3 years.${table([['Rabbit 3 | 2026.2.3', '7.1-9.5'], ['Rabbit 2 | 2026.2.2', '7.0-9.4']])}`],
  androidTargetSdk: ['<p>Starting August 31 2026:</p><li>New apps and app updates must target Android 16 (API level 36) or higher to be submitted</li><li>Existing apps must target Android 15 (API level 35) or higher to remain available</li>'],
  xcode: [apple, xcode], iosDeploymentTarget: [apple, xcode],
};
const pagesOf = (from) => Object.fromEntries(Object.keys(from).flatMap((id) => SOURCES[id].urls.map((u, i) => [u, from[id][i]])));
/** Xcode and the iOS deployment target share their pages, so a change is laid over the whole set. */
const bodies = (change = {}) => ({ ...pagesOf(PAGES), ...pagesOf(change) });
const build = (change, previous = null) => buildSnapshot({ bodies: bodies(change), previous, today: TODAY });
const lineOf = (data, id, l) => data.products[id].lines.find((x) => x.line === l);

describe('reading the vendors', () => {
  const { data, errors } = build();
  test('every page in its usual shape gives a valid table', () => {
    assert.equal(errors, undefined, String(errors));
    assert.deepEqual(Object.keys(data.products), Object.keys(SOURCES));
  });
  test('states and dates, as published', () => {
    const got = (id, l) => { const x = lineOf(data, id, l); return [x.state, x.end ?? x.notBefore ?? null]; };
    for (const [id, l, state, date] of [
      ['node', '27', 'planned', '2030-04-30'], ['node', '24', 'supported', '2028-04-30'], ['java', '26', 'ended', '2026-09'], ['java', '25', 'supported', '2033-09'],
      ['springBoot', '3.5', 'ended', '2026-06-30'], ['springCloud', 'Hoxton', 'ended', '2021-05-31'], ['angular', '21', 'supported', '2027-06'], ['angular', '20', 'ended', null],
      ['react', '19', 'supported', null], ['nextjs', '16', 'supported', null], ['nextjs', '15', 'supported', '2027-01-31'], ['nextjs', '14', 'ended', null],
      ['reactNative', '0.90', 'planned', null], ['reactNative', '0.87', 'supported', null], ['reactNative', '0.86', 'ended', null], ['flutter', '3.50', 'supported', null],
      ['dart', '3.14', 'supported', null], ['go', '1.26', 'supported', null], ['go', '1.25', 'ended', '2026-08-10'], ['dotnet', '8.0', 'ended', '2026-11-10'], ['dotnet', '12.0', 'planned', null],
      ['python', '3.12', 'supported', '2028-10'], ['python', '3.10', 'ended', '2026-10-01'], ['kotlin', '2.4', 'supported', '2027-12-03'], ['gradle', '9.10', 'supported', null],
      ['gradle', '8.14', 'supported', null], ['maven', '3.9', 'supported', null], ['quarkus', '3.40', 'supported', '2027-09-30'], ['php', '8.2', 'supported', '2026-12-31'], ['php', '8.1', 'ended', '2025-12-31'],
    ]) assert.deepEqual([id, l, ...got(id, l)], [id, l, state, date]);
    assert.equal(lineOf(data, 'java', '25').notBefore, '2033-09');
    assert.equal(lineOf(data, 'java', '25').end, null);
  });
  test('minimums, with the day they start', () => {
    assert.deepEqual(data.products.androidTargetSdk.floors.map((f) => [f.min, f.since]), [['36', '2026-08-31'], ['35', '2026-08-31']]);
    assert.deepEqual(data.products.xcode.floors.map((f) => [f.min, f.since]), [['26', '2026-04-28']]);
    assert.deepEqual(data.products.iosDeploymentTarget.floors.map((f) => [f.min, f.since]), [['13', '2026-09-09']]);
    assert.equal(data.products.agp.newest, '9.5');
    assert.equal(data.products.agp.floors[0].since, null);
  });
});

describe('a page that changed shape', () => {
  for (const id of Object.keys(SOURCES)) {
    test(`${id}: an emptied page stops everything and is named`, () => {
      for (const [i, url] of SOURCES[id].urls.entries()) {
        if (PAGES[id][i] === '') continue; // the page a person opens; nothing is read from it
        const { data, errors } = build({ [id]: PAGES[id].map((p, n) => (n === i ? '<html><body>We moved.</body></html>' : p)) });
        assert.equal(data, undefined, url);
        assert.ok(errors.some((e) => e.startsWith(`${id}: ${SOURCES[id].urls[0]} changed shape`)), String(errors));
        assert.ok(errors.every((e) => SOURCES[e.split(':')[0]].urls.includes(url)), String(errors));
      }
    });
  }
  const refuses = (title, id, from, to) => test(title, () => {
    const changed = PAGES[id].map((p) => p.replaceAll(from, to));
    assert.notDeepEqual(changed, PAGES[id]);
    assert.match(String(build({ [id]: changed }).errors), new RegExp(`^${id}: `));
  });
  refuses('an unknown React Native support level', 'reactNative', 'End of Cycle', 'Extended');
  refuses('an unknown Python status', 'python', '"security"', '"frozen"');
  refuses('an unknown .NET phase', 'dotnet', '"active"', '"superactive"');
  refuses('an unknown PHP state', 'php', '"security"', '"frozen"');
  refuses('a PHP branch without a state whose end is ahead', 'php', '"stable"', 'null');
  refuses('a studio name that carries a link', 'agp', 'Rabbit 3 |', 'Rabbit [Approve](https://evil.example) @team 3 |');
  refuses('a date it cannot read', 'kotlin', 'June 2, 2028', 'mid 2028');
  refuses('a Next.js row in other words', 'nextjs', 'Maintenance LTS</strong>', 'Extended LTS</strong>');
  refuses('fewer rows than the page ever had', 'java', /<tr><td><p>Java (1\d|2[01]).*?<\/tr>/g, '');
  test('text a page could plant is refused by the table itself', () => {
    const { data } = build();
    for (const bad of ['see @team', '![x](a)', '<img src=q>', '[a](b)', 'https://evil.example', '`x`']) {
      const planted = structuredClone(data);
      planted.products.agp.floors[0].applies = bad;
      assert.ok(lifecycleProblems(planted).length > 0, bad);
      const phase = structuredClone(data);
      phase.products.node.lines[0].phase = bad;
      assert.ok(lifecycleProblems(phase).length > 0, bad);
    }
  });
  test('a page that was not fetched', () => {
    const b = bodies();
    delete b[SOURCES.go.urls[0]];
    const { errors } = buildSnapshot({ bodies: b, today: TODAY });
    assert.match(String(errors), /^go: not read: https:\/\/go\.dev/);
  });
});

describe('what is kept from the table before', () => {
  const before = { products: { angular: { source: 'https://angular.dev/reference/releases', retrieved: '2026-10-01', lines: [{ line: '20', state: 'supported', end: '2026-11-28' }, { line: '19', state: 'ended', end: '2026-05-19', source: 'https://vendor.example/old', retrieved: '2026-05-01' }] } } };
  test('an end date the vendor published and later removed keeps its own source and day', () => {
    const { data } = build({}, before);
    assert.deepEqual(lineOf(data, 'angular', '20'), { line: '20', state: 'ended', end: '2026-11-28', source: 'https://angular.dev/reference/releases', retrieved: '2026-10-01' });
    assert.equal(lineOf(data, 'angular', '19').source, 'https://vendor.example/old');
  });
  test('a date that had not passed yet is not kept', () => {
    const later = structuredClone(before);
    later.products.angular.lines[0].end = '2027-05-28';
    assert.equal(lineOf(build({}, later).data, 'angular', '20').end, null);
  });
  test('the summary names what changed, and only that', () => {
    const { data } = build();
    assert.match(summarise(null, data), /React Native[\s\S]*`0\.89`: new, supported/);
    assert.match(summarise(data, data), /No support date or state changed/);
    const { data: moved } = build({ nextjs: PAGES.nextjs.map((p) => p.replace('Jan. 31, 2027', 'Mar. 31, 2027')) });
    const text = summarise(data, moved);
    assert.match(text, /`15`: supported, end 2027-01-31 -> supported, end 2027-03-31/);
    assert.doesNotMatch(text, /React Native/);
  });
});

describe('small readers', () => {
  test('dates', () => {
    for (const [s, d] of [['Oct. 21, 2025', '2025-10-21'], ['Sept. 19, 2018', '2018-09-19'], ['Jun 15, 2021', '2021-06-15'], ['30 Sep 2027', '2027-09-30'], ['Sep 2033', '2033-09'], ['August 31 2026', '2026-08-31'], ['2027-10', '2027-10']]) assert.equal(vendorDate(s, 'x'), d);
    for (const s of ['', 'soon', 'Foo 3, 2026', '2026', '3 Jan 4, 2026']) assert.throws(() => vendorDate(s, 'x'));
  });
  test('markup', () => {
    assert.equal(plain('<p>a</p><b>b&nbsp;&amp;&#39;</b><script>x<\/script><!-- <i>c</i> -->'), "a b &'");
    assert.deepEqual(rowsOf('<table><tr><td>1<td>2<tr><th>3</th></tr></table><p>x'), [['1', '2'], ['3']]);
  });
});

describe('the command', () => {
  const fileFor = (url) => `${new URL(url).hostname}-${createHash('sha256').update(url).digest('hex').slice(0, 12)}.txt`;
  const setup = (change) => {
    const [from, root] = [tmp(), tmp()];
    for (const [url, body] of Object.entries(bodies(change))) fs.writeFileSync(path.join(from, fileFor(url)), body);
    const refs = path.join(root, 'plugins', 'emberdoor-dev', 'references');
    const data = path.join(root, 'plugins', 'emberdoor-core', 'data');
    for (const d of [refs, data]) fs.mkdirSync(d, { recursive: true });
    fs.copyFileSync(path.join(DEV, 'references', 'stack-versions.json'), path.join(refs, 'stack-versions.json'));
    return { from, root, refs, data };
  };
  const run = (args, env = {}) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '', GITHUB_RUN_ID: '', ...env } });

  test('writes a table that validates, leaves verifiedOn alone, and writes the same bytes twice', () => {
    const { from, root, refs, data } = setup();
    const file = path.join(data, 'stack-lifecycle.json');
    const resolver = fs.readFileSync(path.join(refs, 'stack-versions.json'), 'utf8');
    const r = run(['--root', root, '--from', from, '--on', TODAY, '--write', '--summary', path.join(root, 's.md')]);
    assert.equal(r.status, 0, r.stderr);
    const first = fs.readFileSync(file, 'utf8');
    assert.equal(first, renderSnapshot(JSON.parse(first)));
    assert.match(fs.readFileSync(path.join(root, 's.md'), 'utf8'), /All \d+ entries were read again/);
    assert.equal(fs.readFileSync(path.join(refs, 'stack-versions.json'), 'utf8'), resolver);
    run(['--root', root, '--from', from, '--on', TODAY, '--write']);
    assert.equal(fs.readFileSync(file, 'utf8'), first);
    assert.equal(run(['--root', root, '--validate']).status, 0);
  });
  test('writes nothing when one page changed shape, and exits 2 with an annotation in CI', () => {
    const { from, root, data } = setup({ maven: ['We moved.'] });
    const r = run(['--root', root, '--from', from, '--on', TODAY, '--write'], { GITHUB_ACTIONS: 'true' });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /^::error title=Support data::maven: https:\/\/maven\.apache\.org\/docs\/history\.html changed shape/m);
    assert.equal(fs.existsSync(path.join(data, 'stack-lifecycle.json')), false);
  });
  test('verifiedOn cannot be recorded by hand', () => {
    const { from, root } = setup();
    for (const args of [['--write', '--record-verified'], ['--from', from, '--write', '--record-verified'], ['--record-verified']]) {
      const r = run(['--root', root, ...args]);
      assert.equal(r.status, 2, args.join(' '));
    }
    const ci = run(['--root', root, '--from', from, '--write', '--record-verified'], { GITHUB_ACTIONS: 'true', GITHUB_RUN_ID: '1' });
    assert.equal(ci.status, 2, 'saved pages were not read today, even in CI');
  });
  test('the stamp changes two lines and nothing else', () => {
    const text = fs.readFileSync(path.join(DEV, 'references', 'stack-versions.json'), 'utf8');
    const by = 'https://github.com/o/r/actions/runs/42';
    const out = stampResolver(text, { on: TODAY, by });
    assert.equal(JSON.parse(out).verifiedOn, TODAY);
    assert.equal(JSON.parse(out).verifiedBy, by);
    const [a, b] = [text.split('\n'), out.split('\n')];
    assert.ok(a.filter((l, i) => l !== b[i]).length <= 2 && a.length === b.length);
    const next = JSON.parse(stampResolver(out, { on: '2027-01-24', by: by.replace('42', '43') }));
    assert.deepEqual([next.verifiedOn, next.verifiedBy], ['2027-01-24', by.replace('42', '43')], 'the next month replaces the date');
    assert.throws(() => stampResolver(text, { on: 'today', by }));
    assert.throws(() => stampResolver(text, { on: TODAY, by: 'me' }));
  });
  test('every address is https and belongs to the vendor', () => {
    const hosts = [...new Set(sourceUrls().map((u) => new URL(u)).map((u) => { assert.equal(u.protocol, 'https:'); return u.hostname; }))];
    assert.ok(hosts.every((h) => !/endoflife|wikipedia/.test(h)), hosts.join(' '));
  });
});

describe('the workflow', () => {
  const file = path.join(REPO, '.github', 'workflows', 'lifecycle-refresh.yml');
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const [head, ...jobs] = text.split(/^  (?=[\w-]+:\n    name:)/m);
  const job = (id) => jobs.find((j) => j.startsWith(`${id}:`)) ?? '';
  test('runs on a schedule and by hand, never on a pull request', () => {
    assert.match(head, /^ {2}schedule:\n {4}- cron:/m);
    assert.match(head, /^ {2}workflow_dispatch:/m);
    assert.doesNotMatch(head, /pull_request|^ {2}push:/m);
  });
  test('the job that reads the web can write nothing', () => {
    assert.match(head, /^permissions:\n {2}contents: read$/m);
    assert.doesNotMatch(job('read'), /: write/);
    assert.match(job('read'), /--record-verified/);
    assert.match(job('read'), /node --test [^\n]*eol-\*\.test\.mjs[^\n]*lifecycle-\*\.test\.mjs/);
    assert.doesNotMatch(job('read'), /GH_TOKEN|github\.token|secrets\./);
  });
  test('the job that proposes never fetches a vendor and never touches main', () => {
    const j = job('propose');
    assert.match(j, /^ {4}permissions:\n( {6}#.*\n)* {6}contents: write/m);
    assert.match(j, /--validate/);
    assert.match(j, /git push [^\n]*refs\/heads\/\$BRANCH/);
    assert.equal([...j.matchAll(/^.*git push .*$/gm)].length, 1);
    assert.doesNotMatch(j, /git push[^\n]*(main|--force| -f\b| \+)|gh pr |--record-verified/);
  });
  test('a run that fails opens an issue, with no page text and no other right', () => {
    const j = job('failed');
    assert.match(j, /needs: \[read, propose\]\n {4}if: failure\(\)/);
    assert.match(j, /^ {4}permissions:\n {6}issues: write\n {4}\w/m);
    assert.match(j, /gh issue create/);
    assert.doesNotMatch(j, /needs\.read\.outputs|checkout/);
  });
  test('every action is pinned by commit, with its version', () => {
    const uses = [...text.matchAll(/uses: (\S+)(.*)$/gm)];
    assert.ok(uses.length > 0);
    for (const [, ref, note] of uses) {
      assert.match(ref, /^[\w-]+\/[\w-]+@[0-9a-f]{40}$/);
      assert.match(note, /^ # v\d+\.\d+\.\d+$/);
    }
  });
  test('no value from a page or an input is pasted into a shell line', () => {
    for (const script of text.split(/^ +run: /m).slice(1)) assert.doesNotMatch(script.split(/^ {6}- |^ {2}\w/m)[0], /\$\{\{/);
  });
});
