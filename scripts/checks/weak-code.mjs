/**
 * What GitHub's code scanning (CodeQL, default setup) says of one commit of main. It reads the analysis and starts none.
 * Not for a workflow: the logs and the files of a public repository are public, and this says whether an alert is open.
 *   node scripts/checks/weak-code.mjs <minutes to wait> <category>...
 * Exit 0 no open alert on main, 1 open alerts, 2 no complete analysis of this commit. Reads GITHUB_REPOSITORY, GITHUB_SHA, GH_TOKEN.
 */
import { spawnSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { codeVerdict, missingAnalyses } from '../lib/kept-checks.mjs';

const [minutes, ...wanted] = process.argv.slice(2);
const { GITHUB_REPOSITORY: repository, GITHUB_SHA: sha } = process.env;
const REF = 'ref=refs/heads/main';
const ask = (what) => {
  const r = spawnSync('gh', ['api', `repos/${repository}/code-scanning/${what}`], { encoding: 'utf8', timeout: 60_000, maxBuffer: 64 * 1024 * 1024 });
  try { return r.status === 0 ? JSON.parse(r.stdout) : null; } catch { return null; }
};
const until = Date.now() + Number(minutes) * 60_000;
let analyses = ask(`analyses?${REF}&per_page=100`);
while (missingAnalyses({ sha, wanted, analyses }).length && Date.now() < until) {
  await wait(30_000);
  analyses = ask(`analyses?${REF}&per_page=100`);
}
const { code, text } = codeVerdict({ sha, wanted, analyses, alerts: ask(`alerts?${REF}&state=open&per_page=1`) });
console.log(text);
process.exitCode = code;
