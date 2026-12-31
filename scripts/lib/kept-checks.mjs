/**
 * The four checks of flow F04: { code, text }, code 0 clean, 1 found, 2 not measured. Every build keeps the result of three. That of
 * code scanning is asked for by a maintainer on his own machine: a build of a public repository has no private place for it.
 * The text ends in a public record, so it never holds a credential or the place of an open weakness. Node standard library only.
 */
import { spawnSync } from 'node:child_process';

const verdict = (code, text) => ({ code, text });

/** The results of the jobs before this one, as GitHub writes them. */
export function testsVerdict(results) {
  const all = String(results ?? '').split(/\s+/).filter(Boolean);
  if (!all.length) return verdict(2, 'no job gave a result');
  if (all.includes('failure')) return verdict(1, `a job of the tests failed: ${all.join(' ')}`);
  const other = all.filter((r) => r !== 'success');
  return other.length ? verdict(2, `a job of the tests did not finish: ${all.join(' ')}`) : verdict(0, `every job of the tests succeeded (${all.length})`);
}

/** The reports of `npm audit --json`, one for each folder: [{ folder, report }]. */
export function auditVerdict(reports) {
  if (!reports.length) return verdict(2, 'no folder to look at');
  const unread = reports.filter(({ report: r }) => r?.auditReportVersion !== 2 || !Number.isInteger(r.metadata?.vulnerabilities?.total) || !(r.metadata?.dependencies?.total > 0));
  if (unread.length) return verdict(2, `npm audit gave no answer for ${unread.map((r) => r.folder).join(', ')}`);
  const found = reports.filter(({ report: r }) => r.metadata.vulnerabilities.total > 0);
  if (!found.length) return verdict(0, reports.map(({ folder, report: r }) => `${folder}: ${r.metadata.dependencies.total} packages, no known weakness`).join('; '));
  return verdict(1, found.map(({ folder, report: r }) => `${folder}: ${Object.entries(r.vulnerabilities ?? {}).map(([name, v]) => `${name} (${v.severity})`).join(', ')}`).join('; '));
}

/** Which analyses of the commit are still to come. */
export const missingAnalyses = ({ sha, wanted, analyses }) => wanted.filter((c) => !(analyses ?? []).some((a) => a.commit_sha === sha && a.category === c));

/** The answers of GitHub's code scanning. How many alerts are open, and where, is for the maintainers only. */
export function codeVerdict({ sha, wanted, analyses, alerts }) {
  if (!Array.isArray(analyses) || !Array.isArray(alerts)) return verdict(2, 'code scanning did not answer');
  const missing = missingAnalyses({ sha, wanted, analyses });
  if (!wanted.length || missing.length) return verdict(2, `no analysis of this commit for ${missing.join(', ') || 'any language'}`);
  const broken = wanted.filter((c) => analyses.find((a) => a.commit_sha === sha && a.category === c).error);
  if (broken.length) return verdict(2, `the analysis ended with an error for ${broken.join(', ')}`);
  return alerts.length ? verdict(1, 'code scanning has open alerts on main: a maintainer reads them in the Security tab') : verdict(0, `CodeQL analysed ${wanted.join(', ')}, and no alert is open on main`);
}

const SECRETS = 'AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{36,}|sk-ant-[A-Za-z0-9_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----';
/** Examples that the vendors publish. They are left out by value: a file left out would be a place where a real key can hide. */
const EXAMPLES = ['AKIAIOSFODNN7EXAMPLE', 'AKIAI44QH8DHBEXAMPLE'];

/** The tracked files of a repository. `-o` gives each match alone, so a key beside an example is still seen. */
export function secretVerdict(root) {
  const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const tracked = git('ls-files', '-z');
  const files = tracked.status === 0 ? tracked.stdout.split('\0').filter(Boolean).length : 0;
  if (!files) return verdict(2, 'git lists no tracked file here');
  const r = git('grep', '-nIoE', '-e', SECRETS, '--', '.');
  if (r.status !== 0 && r.status !== 1) return verdict(2, 'git grep could not search the tracked files');
  const places = r.stdout.split('\n').map((l) => /^(.*?):(\d+):(.*)$/.exec(l)).filter((m) => m && !EXAMPLES.includes(m[3])).map((m) => `${m[1]}:${m[2]}`);
  return places.length ? verdict(1, `a possible credential in ${[...new Set(places)].join(', ')}`) : verdict(0, `no credential in ${files} tracked files`);
}
