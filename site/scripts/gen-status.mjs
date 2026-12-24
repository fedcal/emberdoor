#!/usr/bin/env node
// Generates site/src/data/project-status.json: the facts the home status line and the plugin
// pages read. Every value is taken from the repository, none is typed by hand.
//   node site/scripts/gen-status.mjs           write the file
//   node site/scripts/gen-status.mjs --check   exit 1 if the committed file differs
// Node standard library only.
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pluginFolders } from '../../plugins/emberdoor-core/lib/plugins.mjs';
import { emit, escapeRegExp, readRepo, repoRoot } from './lib/gen-util.mjs';
import { countSections, newestRevisionDate } from './lib/roadmap-site.mjs';
import { countGateRows, statusProblems } from './lib/status-counts.mjs';

const core = JSON.parse(readRepo('plugins/emberdoor-core/.claude-plugin/plugin.json'));
const version = core.version;

// Release date: the CHANGELOG heading of the current version, "## [0.2.10] — 2026-12-08".
const heading = readRepo('CHANGELOG.md').match(new RegExp(`^## \\[${escapeRegExp(version)}\\] [—-] (\\d{4}-\\d{2}-\\d{2})`, 'm'));
if (!heading) {
  console.error(`gen-status: CHANGELOG.md has no dated heading for ${version}`);
  process.exit(2);
}

const count = (dir) => (existsSync(join(repoRoot, dir)) ? readdirSync(join(repoRoot, dir)).length : 0);

const plugins = pluginFolders(join(repoRoot, 'plugins'))
  .filter((d) => existsSync(join(repoRoot, 'plugins', d, '.claude-plugin', 'plugin.json')))
  .map((name) => {
    const j = JSON.parse(readRepo(`plugins/${name}/.claude-plugin/plugin.json`));
    return {
      id: name,
      slug: name.replace(/^emberdoor-/, ''),
      version: j.version,
      status: j.metadata?.emberdoor?.status ?? 'unknown',
      defaultEnabled: j.defaultEnabled === true,
      agents: count(`plugins/${name}/agents`),
      skills: count(`plugins/${name}/skills`),
    };
  });

// Gate count: rows of the generated gates index.
const gatesIndex = readRepo('site/src/content/docs/en/reference/gates/index.md');
const gates = countGateRows(gatesIndex);
const gatePages = readdirSync(join(repoRoot, 'site/src/content/docs/en/reference/gates'))
  .filter((f) => f.endsWith('.md') && f !== 'index.md').length;

// Roadmap progress, recounted from ROADMAP.md by the roadmap's own rule (the same count gen-roadmap checks).
const roadmapText = readRepo('ROADMAP.md');
const roadmapTotals = countSections(roadmapText).reduce((a, s) => ({ ticked: a.ticked + s.ticked, total: a.total + s.total }), { ticked: 0, total: 0 });

// Test count: recorded by `npm run refresh:tests` (site/scripts/refresh-test-count.mjs), never by a build.
const tests = JSON.parse(readRepo('site/scripts/data/test-count.json'));

// Hand-typed counts elsewhere must match the recorded one, or the check fails.
const stale = [];
for (const file of ['README.md', 'README.it.md', 'site/src/content/docs/en/start/why-emberdoor.md', 'site/src/content/docs/it/start/why-emberdoor.md']) {
  for (const m of readRepo(file).matchAll(/\b(\d{3,5}) (?:tests, 0 failures|passing tests|test superati)/g)) {
    if (Number(m[1]) !== tests.passed) stale.push(`${file}: says ${m[1]}, the recorded count is ${tests.passed}`);
  }
}
if (stale.length > 0 && process.argv.includes('--check')) {
  console.error('gen-status: a test count typed by hand disagrees with site/scripts/data/test-count.json (run `npm run refresh:tests` in site/, then update the text):');
  for (const s of stale) console.error('  ' + s);
  process.exit(1);
}

const status = {
  version,
  releaseDate: heading[1],
  preRelease: /^0\./.test(version),
  roadmap: { ticked: roadmapTotals.ticked, total: roadmapTotals.total, revised: newestRevisionDate(roadmapText) },
  tests: { passed: tests.passed, failed: tests.failed, date: tests.date, platform: tests.platform, node: tests.node, seconds: tests.seconds },
  gates,
  pluginCount: plugins.length,
  plugins,
};

const problems = statusProblems(status, gatePages);
if (problems.length > 0) {
  console.error('gen-status: a count the site prints is zero, missing or inconsistent; nothing was written:');
  for (const p of problems) console.error('  ' + p);
  process.exit(2);
}

emit('gen-status', { 'site/src/data/project-status.json': JSON.stringify(status, null, 2) + '\n' }, process.argv.slice(2));
