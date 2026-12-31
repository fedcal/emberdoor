#!/usr/bin/env node
/**
 * What a release touches, who let it out and the way back (flow F06), in docs/records/releases/vX.Y.Z/.
 *   node scripts/release-records.mjs --approved-by <role> --approved-on YYYY-MM-DD [--named X.Y.Z] --cannot-undo <text> [--security yes|no] [--root <folder>]
 *   node scripts/release-records.mjs --standing YYYY-MM-DD --given-by <role> --cannot-undo <text> [--security yes|no] [--root <folder>]
 *   node scripts/release-records.mjs --check [--root <folder>]
 * Run it after the commit that raises the version: it compares HEAD with the last published tag, and reads no uncommitted file.
 * The approval is what a person said: a yes to this release, or --standing for an instruction given in advance, which is written as such.
 * The script never fills it in: without it, nothing is written. A yes from before the day of the last release counts only
 * when it named this version: --named says so, and so does the record. --security says whether the release repairs a security fault, and is asked
 * when the changelog of the version has a part Security. The records hold for the plugins as they are at HEAD: a later change needs new ones.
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
import { today } from '../plugins/emberdoor-core/lib/registers.mjs';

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

/** The plugins at HEAD, as git names their tree. */
const pluginsAt = (root) => git(root, 'rev-parse', 'HEAD:plugins').trim();
const pluginsDirty = (root) => git(root, 'status', '--porcelain', '--', 'plugins').trim() !== '';

/** Has the changelog of this version a part Security? Then somebody says whether going back brings a fault back. */
function namesSecurity(root, version) {
  const text = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8').replace(/\r\n/g, '\n');
  const own = text.split(/^(?=## )/m).find((s) => s.startsWith(`## [${version}]`)) ?? '';
  return /^### Security\b/m.test(own);
}

function aDay(option, value) {
  if (!isCalendarDate(value ?? '')) throw new Error(`${option} is needed as a day, YYYY-MM-DD`);
  if (value > today()) throw new Error(`${option} ${value} is in the future`);
  return value;
}

/** The sentences that say how a release was let out. --check takes these and no other. */
const APPROVED = { say: (role, day) => `this release was approved by the ${role} on ${day}`, read: /^this release was approved by the (.*) on (\d{4}-\d{2}-\d{2})$/ };
const NAMED = { say: (role, day, version, before) => `${APPROVED.say(role, day)}, by its number ${version}, before ${before} was published`, read: /^this release was approved by the (.*) on (\d{4}-\d{2}-\d{2}), by its number (\S+), before (\S+) was published$/ };
const STANDING = { say: (role, day) => `authorised in advance by the ${role}, standing instruction of ${day}`, read: /^authorised in advance by the (.*), standing instruction of (\d{4}-\d{2}-\d{2})$/ };
const ROLE = /^\p{L}[\p{L}\p{N} '&/.()-]{0,59}$/u;
/** Words that would make of a role a second statement, so that an instruction given in advance reads as a yes to this release. */
const MORE_THAN_A_ROLE = /\bapproved\b|\byes\b|\bthis release\b|\d{4}-\d{2}-\d{2}/i;
const isRole = (text) => ROLE.test(text) && !MORE_THAN_A_ROLE.test(text);

function aRole(option, value) {
  const role = (value ?? '').trim().replace(/^the /i, '');
  if (!role) throw new Error(`${option} is needed: the role of the person who let this release out. For a yes to this release use --approved-by, for an instruction given in advance --standing and --given-by`);
  if (!isRole(role)) throw new Error(`${option} takes a role in a few words, such as maintainer, and not an address or a sentence`);
  return role;
}

/** The day of the tag of a version: in UTC or where whoever made it was, the earlier one. So a yes of today is not refused because it is tomorrow in one of the two. */
function dayOf(root, version) {
  const [there, seconds] = git(root, 'for-each-ref', '--format=%(creatordate:short) %(creatordate:unix)', `refs/tags/v${version}`).trim().split(' ');
  return [there, new Date(Number(seconds) * 1000).toISOString().slice(0, 10)].sort()[0];
}
/** The last version published before this one. */
const lastBefore = (tags, version) => tags.filter((t) => byVersion(t, version) < 0).at(-1);

/** Does this text say who let the release out, and when, in a way that this script writes? A line break in it changes nothing. */
function saysWho(value, root, version, before) {
  if (typeof value !== 'string') return false;
  const text = value.replace(/\s+/g, ' ').trim();
  const [named, approved, standing] = [NAMED, APPROVED, STANDING].map((s) => s.read.exec(text));
  const [, role, day] = named ?? approved ?? standing ?? [];
  // This may run on a machine where the new day has not begun yet, so tomorrow is accepted here.
  const tomorrow = new Date(Date.parse(today()) + 86_400_000).toISOString().slice(0, 10);
  if (!isRole(role ?? '') || !isCalendarDate(day) || day > tomorrow) return false;
  if (named) return named[3] === version && named[4] === before && day < dayOf(root, before);
  return !approved || !before || day >= dayOf(root, before);
}

/** How a person let the release out, in words that say no more than that, or the reason why it cannot be written. */
function authorisation(root, version, before, v) {
  if (v.standing !== undefined) {
    if (v['approved-by'] ?? v['approved-on'] ?? v.named) throw new Error('--standing is for an instruction given in advance: leave out --approved-by, --approved-on and --named');
    return STANDING.say(aRole('--given-by', v['given-by']), aDay('--standing', v.standing));
  }
  if (v['given-by'] !== undefined) throw new Error('--given-by goes with --standing. For a yes to this release use --approved-by');
  const role = aRole('--approved-by', v['approved-by']);
  const day = aDay('--approved-on', v['approved-on']);
  if (v.named !== undefined && v.named !== version) throw new Error(`--named ${v.named} is not the version of this release, ${version}: ask for a yes to this one`);
  const lastDay = dayOf(root, before);
  if (day >= lastDay) return APPROVED.say(role, day);
  if (v.named === undefined) throw new Error(`--approved-on ${day} is before ${before} was published, on ${lastDay}, so nothing says that this yes was for ${version}. If the person named ${version} that day, add --named ${version}, and the record says so. If not, ask for a yes to this release`);
  return NAMED.say(role, day, version, before);
}

function answers(root, version, before, v) {
  const said = { authorisation: authorisation(root, version, before, v), lost: v['cannot-undo']?.trim() };
  if (!said.lost) throw new Error('--cannot-undo is needed: what this release changes that going back does not undo, or "nothing"');
  if (v.security !== undefined && !['yes', 'no'].includes(v.security)) throw new Error('--security takes yes or no');
  if (v.security === undefined && namesSecurity(root, version)) throw new Error(`--security is needed: the changelog of ${version} has a part Security. Does this release repair a security fault: yes or no?`);
  return { ...said, security: v.security ?? 'no', answered: v.security !== undefined };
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

function planOf(version, before, said, plugins) {
  const task = (id, description, more = {}) => ({ id, description, agent: 'emberdoor-ops:release-engineer', ...more });
  return {
    schema: 'plan.v1', producedBy: ME, goal: `Publish Emberdoor ${version}`,
    waves: [{
      id: 'release',
      tasks: [task('merge', 'Merge the release branch into main with every check green'), task('tag', `Tag the merge commit v${version}`, { dependsOn: ['merge'] }), task('verify', 'Read the five jobs of the Release workflow', { dependsOn: ['tag'] })],
      gate: { authorisation: said.authorisation, ...(said.answered ? { repairsSecurityFault: said.security === 'yes' } : {}), pluginsTree: plugins, checks: ['Validate is green on the merge commit', `the tag v${version} is on that commit`] },
    }],
    rollback: `Before the tag: a new commit on main, through a pull request. After the tag: the tag is never moved or deleted, and the next patch withdraws this version and says so in the changelog. A user goes back with "claude plugin marketplace remove emberdoor" and "claude plugin marketplace add fedcal/emberdoor#v${before}".${said.security === 'yes' ? ` ${before} has the security fault that ${version} repairs: going back brings the fault back.` : ''} Cannot be undone: ${said.lost}`,
  };
}

const wrongWith = (value) => validate(loadSchema(value.schema, SCHEMAS).schema, value, { schemaDir: SCHEMAS });

/** What is absent or incomplete in the records of one version. */
function lacking(root, version, before) {
  return [['change-impact.json', 'change-impact.v1'], ['plan.json', 'plan.v1']].flatMap(([name, schema]) => {
    const file = `docs/records/releases/v${version}/${name}`;
    let value;
    try { value = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return [`${file}: ${e.code === 'ENOENT' ? 'is not there' : 'cannot be read'}`]; }
    if (value?.schema !== schema) return [`${file}: is not a ${schema}`];
    const wrong = wrongWith(value);
    if (wrong.length) return [`${file}: ${wrong[0]}`];
    if (schema !== 'plan.v1') return [];
    const gate = value.waves[0].gate;
    return [...(value.rollback?.trim() ? [] : [`${file}: does not say how to go back`]), ...(saysWho(gate.authorisation, root, version, before) ? [] : [`${file}: does not say who let the release out, and when, in words that this script writes`]),
      ...(namesSecurity(root, version) && typeof gate.repairsSecurityFault !== 'boolean' ? [`${file}: the changelog has a part Security, and the plan does not say whether the earlier version has a fault`] : []),
      ...(gate.pluginsTree === pluginsAt(root) && !pluginsDirty(root) ? [] : [`${file}: the plugins changed after these records were written, so write them again`])];
  });
}

function check(root) {
  const version = versionOf(root);
  const tags = published(root);
  if (!tags.length) throw new Error('no vX.Y.Z tag is here (fetch the tags), so nothing says whether this version is published');
  if (tags.includes(version)) return console.log(`release-records: ${version} is already published, so nothing is asked for it`);
  const found = lacking(root, version, lastBefore(tags, version));
  found.forEach((f) => console.error(`release-records: ${f}`));
  if (found.length) console.error('release-records: write them with node scripts/release-records.mjs, step 3 of the runbook publish-release');
  else console.log(`release-records: the impact, the approval and the way back of ${version} are written`);
  process.exitCode = found.length ? 1 : 0;
}

function write(root, v) {
  const version = versionOf(root);
  const tags = published(root);
  if (tags.includes(version)) throw new Error(`${version} is already published: raise the version first`);
  const before = lastBefore(tags, version);
  if (!before) throw new Error('no earlier vX.Y.Z tag is here (fetch the tags), so there is nothing to compare with');
  const said = answers(root, version, before, v);
  if (pluginsDirty(root)) throw new Error('some files of plugins/ are not committed: commit them first, because the records describe HEAD');
  const files = { 'change-impact.json': impactOf(root, version, before), 'plan.json': planOf(version, before, said, pluginsAt(root)) };
  const wrong = Object.values(files).flatMap(wrongWith);
  if (wrong.length) throw new Error(wrong.join('\n'));
  const dir = path.join(root, 'docs/records/releases', `v${version}`);
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, value] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), `${JSON.stringify(value, null, 2)}\n`);
  console.log(`release-records: written in docs/records/releases/v${version}: read them, then commit them`);
}

try {
  const { values: v } = parseArgs({ options: { check: { type: 'boolean' }, root: { type: 'string' }, 'approved-by': { type: 'string' }, 'approved-on': { type: 'string' }, 'cannot-undo': { type: 'string' }, standing: { type: 'string' }, 'given-by': { type: 'string' }, named: { type: 'string' }, security: { type: 'string' } } });
  const root = path.resolve(v.root ?? HERE);
  if (v.check) check(root); else write(root, v);
} catch (e) {
  console.error(`release-records: ${e.stderr?.toString().trim() || e.message}`);
  process.exitCode = 2;
}
