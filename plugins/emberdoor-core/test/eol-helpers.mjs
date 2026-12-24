/** Shared by the `emberdoor eol` tests: a small table with invented sources, throwaway projects, the command. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eolCommand } from '../lib/eol-cli.mjs';

export const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BIN = path.join(PLUGIN, 'bin', 'emberdoor.mjs');
export const TODAY = '2026-12-24';

const about = { means: 'it gets fixes', rule: 'the vendor says so', source: 'https://vendor.example/support', retrieved: '2026-12-20', expires: '2027-03-20' };
const support = (name, lines, extra = {}) => ({ name, type: 'support', ...about, endDates: 'some', unlisted: 'unknown', lines, ...extra });
const line = (l, end, extra = {}) => ({ line: l, state: end && end < '2026-12-20' ? 'ended' : 'supported', end, ...extra });

export const SNAPSHOT = Object.freeze({
  kind: 'emberdoor.stack-lifecycle', formatVersion: 1, license: 'Apache-2.0', soonDays: 180, validDays: 90,
  products: {
    node: support('Node.js', [{ line: '27', state: 'planned', released: '2027-04-22', end: '2030-04-30' }, line('26', '2029-04-30'), line('24', '2028-04-30', { codename: 'Krypton' }), line('22', '2027-04-30', { codename: 'Jod' }), line('20', '2026-04-30', { codename: 'Iron' })]),
    python: support('Python', [line('3.14', '2030-10'), line('3.12', '2028-10'), line('3.11', '2027-10'), line('3.10', '2026-10-01'), line('3.9', '2025-10-31')]),
    java: support('Java', [line('26', '2026-09'), { line: '21', state: 'supported', end: null, notBefore: '2031-09' }, { line: '17', state: 'supported', end: null, notBefore: '2029-01' }, { line: '8', state: 'supported', end: null, notBefore: '2032-12' }]),
    go: support('Go', [line('1.27', null), line('1.26', null), line('1.25', '2026-08-19', { endBy: 'the day Go 1.27 was released' })], { unlisted: 'ended' }),
    dotnet: support('.NET', [line('10.0', '2028-11-14'), line('8.0', '2026-11-10'), line('3.1', '2022-12-13')]),
    react: support('React', [line('19', null)], { endDates: 'none' }),
    nextjs: support('Next.js', [line('16', null), line('15', '2027-01-31'), { line: '14', state: 'ended', end: null }]),
    reactNative: support('React Native', [{ line: '0.90', state: 'planned', released: '2027-02-08', end: null }, line('0.89', null), { line: '0.86', state: 'ended', end: null }], { unlisted: 'ended' }),
    angular: support('Angular', [line('22', '2028-06'), line('20', '2026-11-28')], { unlisted: 'ended' }),
    springBoot: support('Spring Boot', [line('4.1', '2027-07-31'), line('3.5', '2026-06-30', { paidEnd: '2032-06-30' })]),
    springCloud: support('Spring Cloud', [line('2025.1', '2027-07-31'), line('Hoxton', '2021-05-31')]),
    quarkus: support('Quarkus', [line('3.33', '2027-03-25'), line('3.27', '2026-09-24')]),
    kotlin: support('Kotlin', [line('2.4', '2027-12-03')]),
    gradle: support('Gradle', [line('9.9', null), line('8.14', null)], { unlisted: 'ended' }),
    maven: support('Maven', [line('3.10', null), line('3.9', null)], { unlisted: 'ended' }),
    flutter: support('Flutter', [line('3.50', null)], { unlisted: 'ended' }),
    dart: support('Dart', [line('3.14', null)], { unlisted: 'ended' }),
    php: support('PHP', [line('8.6', '2030-12-31'), line('8.2', '2026-12-31'), line('8.1', '2025-12-31'), line('7.4', '2022-11-28')]),
    postgresql: support('PostgreSQL', [line('16', '2028-11-09'), line('14', '2026-11-12')]),
    agp: { name: 'Android Gradle plugin', type: 'floor', ...about, newest: '9.5', floors: [{ min: '7.1', since: null, applies: 'to open in Android Studio' }] },
    androidTargetSdk: { name: 'targetSdk', type: 'floor', ...about, floors: [{ min: '36', since: '2026-08-31', applies: 'to submit an update' }, { min: '35', since: '2026-08-31', applies: 'to stay available' }] },
    xcode: { name: 'Xcode', type: 'floor', ...about, newest: '27.3', floors: [{ min: '26', since: '2026-04-28', applies: 'to upload an app' }, { min: '27', since: '2027-04-27', applies: 'to upload an app' }] },
    iosDeploymentTarget: { name: 'iOS deployment target', type: 'floor', ...about, floors: [{ min: '13', since: '2026-09-09', applies: 'to upload an app' }] },
  },
});

/** Throwaway directories; call done() from after(). */
export function sandbox() {
  const dirs = [];
  const make = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-eol-')); dirs.push(d); return d; };
  const snapshot = (data) => { const f = path.join(make(), 'snapshot.json'); fs.writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data)); return f; };
  const standard = snapshot(SNAPSHOT);
  const project = (files) => {
    const root = make();
    for (const [rel, body] of Object.entries(files)) {
      const full = path.join(root, ...rel.split('/'));
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, body);
    }
    return root;
  };
  /** The command in this process, which is what bin/emberdoor.mjs calls; eol-check.test.mjs also starts the real one. */
  const cli = (...args) => {
    const [out, err] = [[], []];
    const code = eolCommand(args, { root: process.cwd(), out: (s) => out.push(s), errOut: (s) => err.push(s) });
    return { code, out: out.join('\n'), err: err.join('\n'), all: [...out, ...err].join('\n') };
  };
  /** Run on a project given as { 'path': 'content' }, with JSON output. */
  const check = (files, ...args) => {
    const r = cli('check', '--root', project(files), '--snapshot', standard, '--on', TODAY, '--json', ...args);
    let json = null;
    try { json = JSON.parse(r.out); } catch { /* the test reads r.all */ }
    const of = (id) => (json?.results ?? []).filter((x) => x.product === id);
    return { ...r, json, of };
  };
  return { make, snapshot, standard, project, cli, check, done: () => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })) };
}
