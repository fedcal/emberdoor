#!/usr/bin/env node
/**
 * What a release touches, who let it out and the way back (flow F06), in docs/records/releases/vX.Y.Z/.
 *   node scripts/release-records.mjs --approved-by <role> --approved-on YYYY-MM-DD --cannot-undo <text> [--root <folder>]
 *   node scripts/release-records.mjs --check [--root <folder>]
 * Run it after the commit that raises the version: it compares HEAD with the last published tag, and reads no uncommitted file.
 * The approval is what a person said. The script never fills it in: without it, nothing is written.
 * change-impact.json names, for each plugin with a change besides its version, the files of it that a user opens.
 * Exit 0 written, or --check found them or the version is already published. 1 --check found one absent or incomplete.
 * 2 not measured, or the command is not complete. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { isCalendarDate, loadSchema, validate } from '../plugins/emberdoor-core/lib/emberdoor.mjs';

const HERE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMAS = path.join(HERE, 'plugins/emberdoor-core/schemas');
const LINKS = path.join(HERE, 'plugins/emberdoor-core/data/change-links.json');
const MARKETPLACE = '.claude-plugin/marketplace.json';
const ME = 'scripts/release-records.mjs';
/** The files of a plugin that a user opens or meets. */
const MET = /^plugins\/[^/]+\/(?:agents\/[^/]+\.md|commands\/[^/]+\.md|skills\/[^/]+\/SKILL\.md|hooks\/hooks\.json|README\.md)$/;

const git = (root, ...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const versionOf = (root) => JSON.parse(fs.readFileSync(path.join(root, MARKETPLACE), 'utf8')).metadata.version;
const byVersion = (a, b) => a.split('.').map(Number).reduce((d, n, i) => d || n - Number(b.split('.')[i]), 0);
const published = (root) => git(root, 'tag', '--list', 'v*').split('\n').map((t) => t.slice(1)).filter((v) => /^\d+\.\d+\.\d+$/.test(v)).sort(byVersion);

/** Who approved and when, as the command says it, or the reason why it cannot be written. */
function approval(v) {
  if (!v['approved-by']?.trim()) throw new Error('--approved-by is needed: the role of the person who let this release out');
  if (/@/.test(v['approved-by'])) throw new Error('--approved-by takes a role, not an address');
  if (!isCalendarDate(v['approved-on'] ?? '')) throw new Error('--approved-on is needed: the day of the approval, YYYY-MM-DD');
  if (v['approved-on'] > new Date().toISOString().slice(0, 10)) throw new Error(`--approved-on ${v['approved-on']} is in the future`);
  if (!v['cannot-undo']?.trim()) throw new Error('--cannot-undo is needed: what this release changes that going back does not undo, or "nothing"');
  return { by: v['approved-by'].trim(), on: v['approved-on'], lost: v['cannot-undo'].trim() };
}

function impactOf(root, version, before) {
  const changed = git(root, 'diff', '--name-only', '-z', '--no-renames', `v${before}`, 'HEAD').split('\0').filter(Boolean);
  const { departments } = JSON.parse(fs.readFileSync(LINKS, 'utf8'));
  const own = Map.groupBy(changed.filter((f) => f.startsWith('plugins/')), (f) => f.split('/')[1]);
  const rows = [...own].filter(([, files]) => files.some((f) => !f.endsWith('/.claude-plugin/plugin.json'))).map(([plugin, files]) => {
    const met = files.filter((f) => MET.test(f));
    return { department: departments.find((d) => d.plugin === plugin)?.id ?? plugin.replace(/^emberdoor-/, ''), artefacts: (met.length ? met : [`plugins/${plugin}/.claude-plugin/plugin.json`]).map((file) => ({ path: file })) };
  });
  return {
    schema: 'change-impact.v1', producedBy: ME, id: `release-${version}`,
    change: { event: 'release', summary: `Emberdoor ${version} after ${before}: ${changed.length} files changed, ${rows.length} plugins touched besides their version. Listed: the files that a user opens.`, files: ['CHANGELOG.md'] },
    departments: [{ department: 'release', artefacts: [MARKETPLACE, 'CHANGELOG.md'].map((file) => ({ path: file })) }, ...rows],
  };
}

function planOf(version, before, said) {
  const task = (id, description, more = {}) => ({ id, description, agent: 'emberdoor-ops:release-engineer', ...more });
  return {
    schema: 'plan.v1', producedBy: ME, goal: `Publish Emberdoor ${version}`,
    waves: [{
      id: 'release',
      tasks: [task('merge', 'Merge the release branch into main with every check green'), task('tag', `Tag the merge commit v${version}`, { dependsOn: ['merge'] }), task('verify', 'Read the five jobs of the Release workflow', { dependsOn: ['tag'] })],
      gate: { approvedBy: said.by, approvedOn: said.on, checks: ['Validate is green on the merge commit', `the tag v${version} is on that commit`] },
    }],
    rollback: `Before the tag: a new commit on main, through a pull request. After the tag: the tag is never moved or deleted, and the next patch withdraws this version and says so in the changelog. A user goes back with "claude plugin marketplace remove emberdoor" and "claude plugin marketplace add fedcal/emberdoor#v${before}". Cannot be undone: ${said.lost}`,
  };
}

const wrongWith = (value) => validate(loadSchema(value.schema, SCHEMAS).schema, value, { schemaDir: SCHEMAS });

/** What is absent or incomplete in the records of one version. */
function lacking(root, version) {
  return [['change-impact.json', 'change-impact.v1'], ['plan.json', 'plan.v1']].flatMap(([name, schema]) => {
    const file = `docs/records/releases/v${version}/${name}`;
    let value;
    try { value = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')); } catch (e) { return [`${file}: ${e.code === 'ENOENT' ? 'is not there' : 'cannot be read'}`]; }
    if (value?.schema !== schema) return [`${file}: is not a ${schema}`];
    const wrong = wrongWith(value);
    if (wrong.length) return [`${file}: ${wrong[0]}`];
    if (schema !== 'plan.v1') return [];
    const gate = value.waves[0].gate;
    return [...(value.rollback?.trim() ? [] : [`${file}: does not say how to go back`]), ...(gate.approvedBy && isCalendarDate(gate.approvedOn ?? '') ? [] : [`${file}: does not say who approved, and when`])];
  });
}

function check(root) {
  const version = versionOf(root);
  const tags = published(root);
  if (!tags.length) throw new Error('no vX.Y.Z tag is here (fetch the tags), so nothing says whether this version is published');
  if (tags.includes(version)) return console.log(`release-records: ${version} is already published, so nothing is asked for it`);
  const found = lacking(root, version);
  found.forEach((f) => console.error(`release-records: ${f}`));
  if (found.length) console.error('release-records: write them with node scripts/release-records.mjs, step 3 of the runbook publish-release');
  else console.log(`release-records: the impact, the approval and the way back of ${version} are written`);
  process.exitCode = found.length ? 1 : 0;
}

function write(root, v) {
  const said = approval(v);
  const version = versionOf(root);
  const tags = published(root);
  if (tags.includes(version)) throw new Error(`${version} is already published: raise the version first`);
  const before = tags.filter((t) => byVersion(t, version) < 0).at(-1);
  if (!before) throw new Error('no earlier vX.Y.Z tag is here (fetch the tags), so there is nothing to compare with');
  const files = { 'change-impact.json': impactOf(root, version, before), 'plan.json': planOf(version, before, said) };
  const wrong = Object.values(files).flatMap(wrongWith);
  if (wrong.length) throw new Error(wrong.join('\n'));
  const dir = path.join(root, 'docs/records/releases', `v${version}`);
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, value] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), `${JSON.stringify(value, null, 2)}\n`);
  console.log(`release-records: written in docs/records/releases/v${version}: read them, then commit them`);
}

try {
  const { values: v } = parseArgs({ options: { check: { type: 'boolean' }, root: { type: 'string' }, 'approved-by': { type: 'string' }, 'approved-on': { type: 'string' }, 'cannot-undo': { type: 'string' } } });
  const root = path.resolve(v.root ?? HERE);
  if (v.check) check(root); else write(root, v);
} catch (e) {
  console.error(`release-records: ${e.stderr?.toString().trim() || e.message}`);
  process.exitCode = 2;
}
