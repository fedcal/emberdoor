#!/usr/bin/env node
// Release consistency gate and per-plugin tags.
//
// Why this exists: a plugin dependency range such as `emberdoor-core ^0.4.0` resolves against git tags
// named `<plugin-name>--v<version>` on the repository that hosts the plugin (Claude Code docs,
// https://code.claude.com/docs/en/plugins/dependencies, retrieved 2026-12-07). This marketplace
// uses relative-path sources, so those tags live in this repository, next to the `vX.Y.Z` tag.
// `vX.Y.Z` itself is not this script's job; the `<plugin>--vX.Y.Z` tags, one per plugin, are.
//
// A plugin may also ship a file that an old core cannot read: a pack in a newer format, a register rule. Its range must
// then leave that core out. --check compares the files with the lowest published core the range allows. It fails once the
// version is raised, and only warns on a work branch, where the version is one already published.
//
// Usage:
//   node scripts/release-tags.mjs --check [--tag vX.Y.Z] [--commit <sha>]
//   node scripts/release-tags.mjs [--list] [--commit <sha>]
//   node scripts/release-tags.mjs --create [--push] [--dry-run] [--commit <sha>] [--root <dir>]
//
// --check also compares every released CHANGELOG section with the one at its own tag `vX.Y.Z`, so it
// needs the tags (in CI, `fetch-depth: 0`).
//
// Exit codes follow the repository convention: 0 clean, 1 violations, 2 could not measure.
// Node standard library only. Tags are never moved, re-pointed or deleted, and nothing is forced.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { onlyStubs, pluginFolders } from '../plugins/emberdoor-core/lib/plugins.mjs';
import { satisfies } from './lib/counts-gate.mjs';
import { startedDirectly } from './lib/entry.mjs';

const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const MARKETPLACE = '.claude-plugin/marketplace.json';
const REMOTE = 'origin';
const CORE = 'emberdoor-core';

/** An input could not be read or understood: the check cannot be measured (exit 2). */
export class MeasureError extends Error {}
/** A rule was broken (exit 1). */
export class ViolationError extends Error {}

/* ------------------------------------------------------------------ arguments */

const FLAGS = new Set(['--check', '--list', '--create', '--push', '--dry-run']);
const VALUED = new Set(['--tag', '--commit', '--root']);

export function parseArgs(argv) {
  const parsed = argv.reduce((acc, arg, i) => {
    if (acc.skip) return { ...acc, skip: false };
    if (FLAGS.has(arg)) return { ...acc, flags: [...acc.flags, arg] };
    if (VALUED.has(arg)) {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) {
        throw new MeasureError(`${arg} needs a value`);
      }
      return { ...acc, values: { ...acc.values, [arg]: value }, skip: true };
    }
    throw new MeasureError(`unknown argument: ${arg}`);
  }, { flags: [], values: {}, skip: false });
  const has = (f) => parsed.flags.includes(f);
  const mode = has('--check') ? 'check' : has('--create') ? 'create' : 'list';
  if (has('--check') && has('--create')) throw new MeasureError('--check and --create are exclusive');
  if (has('--push') && mode !== 'create') throw new MeasureError('--push only applies to --create');
  if (has('--dry-run') && mode !== 'create') throw new MeasureError('--dry-run only applies to --create');
  if (parsed.values['--tag'] !== undefined && mode !== 'check') throw new MeasureError('--tag only applies to --check');
  return {
    mode,
    push: has('--push'),
    dryRun: has('--dry-run'),
    tag: parsed.values['--tag'],
    commit: parsed.values['--commit'],
    root: parsed.values['--root'],
  };
}

/* -------------------------------------------------------------------- sources */

function git(root, args) {
  return execFileSync('git', ['-C', root, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

/** Read the working tree. `rel` is always a POSIX path relative to the repository root. */
export function fsSource(root) {
  return {
    label: 'working tree',
    list: (dir) => {
      const walk = (rel) => fs.readdirSync(path.join(root, ...rel.split('/')), { withFileTypes: true })
        .flatMap((e) => (e.isDirectory() ? walk(`${rel}/${e.name}`) : [`${rel}/${e.name}`]));
      try { return walk(dir); }
      catch (e) { if (e.code === 'ENOENT') return []; throw new MeasureError(`${dir}: cannot list (${e.code ?? e.message})`); }
    },
    read: (rel) => {
      try { return fs.readFileSync(path.join(root, ...rel.split('/')), 'utf8'); }
      catch (e) { throw new MeasureError(`${rel}: cannot read (${e.code ?? e.message})`); }
    },
    listPluginDirs: () => {
      try {
        return pluginFolders(path.join(root, 'plugins')).map((d) => `plugins/${d}`);
      } catch (e) { throw new MeasureError(`plugins: cannot list (${e.code ?? e.message})`); }
    },
  };
}

/** Is `dir` at this commit made only of stubs at old paths? A folder with a manifest never is. */
function stubsInCommit(root, sha, dir) {
  const files = git(root, ['ls-tree', '-r', '-z', '--name-only', sha, `${dir}/`]).split('\0').filter(Boolean);
  if (files.includes(`${dir}/.claude-plugin/plugin.json`)) return false;
  return onlyStubs(path.posix.basename(dir), files.map((f) => git(root, ['show', `${sha}:${f}`])));
}

/** Read one commit's tree, so a tag is derived from what is tagged and not from a dirty checkout. */
export function gitSource(root, sha) {
  return {
    label: `commit ${sha.slice(0, 12)}`,
    list: (dir) => git(root, ['ls-tree', '-r', '-z', '--name-only', sha, `${dir}/`]).split('\0').filter(Boolean),
    read: (rel) => {
      try { return git(root, ['show', `${sha}:${rel}`]); }
      catch (e) { throw new MeasureError(`${rel}: not present at ${sha.slice(0, 12)}`); }
    },
    listPluginDirs: () => {
      try {
        return git(root, ['ls-tree', '-d', '--name-only', sha, 'plugins/'])
          .split('\n').filter(Boolean).map((p) => p.replace(/\/$/, '')).filter((dir) => !stubsInCommit(root, sha, dir)).sort();
      } catch (e) { throw new MeasureError(`plugins: cannot list at ${sha.slice(0, 12)}`); }
    },
  };
}

function parseJson(source, rel) {
  try { return JSON.parse(source.read(rel)); }
  catch (e) {
    if (e instanceof MeasureError) throw e;
    throw new MeasureError(`${rel}: invalid JSON (${e.message})`);
  }
}

/* ------------------------------------------------------------------ the model */

/** Everything the gate compares: plugin manifests, the marketplace and the changelog headings. */
export function readRelease(source) {
  const marketplace = parseJson(source, MARKETPLACE);
  const plugins = source.listPluginDirs().map((dir) => {
    const file = `${dir}/.claude-plugin/plugin.json`;
    const json = parseJson(source, file);
    const core = (json.dependencies ?? []).find((d) => d?.name === CORE);
    return { dir, file, name: json.name, version: json.version, core: core?.version };
  });
  if (plugins.length === 0) throw new MeasureError('plugins/: no plugin directories found');
  return { marketplace, plugins, changelog: source.read('CHANGELOG.md') };
}

function hasChangelogSection(changelog, version) {
  return changelog.split(/\r?\n/).some((line) => line.startsWith(`## [${version}]`));
}

/** Pure: returns one message per violation, each beginning with the offending file. */
export function findViolations(release, { tag } = {}) {
  const { marketplace, plugins, changelog } = release;
  const version = marketplace.metadata?.version;
  const out = [];
  if (typeof version !== 'string' || !SEMVER.test(version)) {
    return [`${MARKETPLACE}: metadata.version "${version}" is not a SemVer version`];
  }
  for (const p of plugins) {
    if (typeof p.version !== 'string' || !SEMVER.test(p.version)) {
      out.push(`${p.file}: version "${p.version}" is not a SemVer version`);
    } else if (p.version !== version) {
      out.push(`${p.file}: version ${p.version} differs from ${MARKETPLACE} metadata.version ${version}`);
    }
    if (typeof p.name !== 'string' || p.name.length === 0) out.push(`${p.file}: missing name`);
  }
  const entries = Array.isArray(marketplace.plugins) ? marketplace.plugins : [];
  if (entries.length === 0) out.push(`${MARKETPLACE}: lists no plugins`);
  for (const entry of entries) {
    const dir = typeof entry.source === 'string' ? entry.source.replace(/^\.\//, '').replace(/\/$/, '') : null;
    const plugin = plugins.find((p) => p.dir === dir);
    if (plugin === undefined) out.push(`${MARKETPLACE}: entry "${entry.name}" points at ${entry.source}, which holds no plugin.json`);
    else if (plugin.name !== entry.name) out.push(`${MARKETPLACE}: entry name "${entry.name}" differs from ${plugin.file} name "${plugin.name}"`);
    if (entry.version !== undefined && entry.version !== plugin?.version) {
      out.push(`${MARKETPLACE}: entry "${entry.name}" declares version ${entry.version}, which plugin.json overrides silently`);
    }
  }
  for (const p of plugins) {
    if (!entries.some((e) => e.name === p.name)) out.push(`${MARKETPLACE}: no entry for plugin "${p.name}" (${p.dir})`);
  }
  if (!hasChangelogSection(changelog, version)) out.push(`CHANGELOG.md: no "## [${version}]" section`);
  if (tag !== undefined && tag !== `v${version}`) out.push(`tag ${tag} does not match version ${version} (expected v${version})`);
  return out;
}

/* ---------------------------------------------------- what the core must read */

/** What one file asks of the core: { what, file, holds(text) }, where `file` belongs to the core. pack.v1 is as old as the core. */
function asks(rel, text) {
  let doc;
  try { doc = JSON.parse(text); } catch { return []; } // the asset validator names a file that is not JSON
  if (rel.includes('/packs/')) {
    const format = /^pack\.v(\d+)$/.exec(doc?.schema ?? '');
    return format && Number(format[1]) > 1 ? [{ what: format[0], file: `plugins/${CORE}/schemas/${format[0]}.schema.json`, holds: () => true }] : [];
  }
  const within = Array.isArray(doc?.rules) && doc.rules.some((r) => r?.within !== undefined);
  return within ? [{ what: 'the register rule "within"', file: `plugins/${CORE}/lib/register-description.mjs`, holds: (code) => /^\s*due:.*\bwithin\b/m.test(code) }] : [];
}

const byVersion = (a, b) => a.split('.').map(Number).reduce((d, n, i) => d || n - Number(b.split('.')[i]), 0);

/** { problems, unmeasured, raised }. `raised` is true when the version of the tree is not published yet. */
export function coreRanges(root, source, { plugins, marketplace }) {
  const version = marketplace.metadata?.version;
  const needs = plugins.filter((p) => p.name !== CORE && p.core).map((p) => {
    const files = ['packs', 'registers'].flatMap((d) => source.list(`${p.dir}/${d}`)).filter((f) => f.endsWith('.json'));
    return { ...p, asks: files.flatMap((f) => asks(f, source.read(f))) };
  }).filter((p) => p.asks.length > 0);
  if (needs.length === 0) return { problems: [], unmeasured: [], raised: false };
  let published;
  try { published = git(root, ['tag', '--list', `${CORE}--v*`]).split('\n').map((t) => t.slice(CORE.length + 3)).filter((v) => /^\d+\.\d+\.\d+$/.test(v)).sort(byVersion); } catch { published = []; }
  if (published.length === 0) return { problems: [], unmeasured: [`no ${CORE}--v* tag is here (fetch the tags), so the lowest core of ${needs.length} range(s) was not read`], raised: true };
  const problems = needs.flatMap((p) => {
    const lowest = published.find((v) => v !== version && satisfies(v, p.core));
    if (!lowest) return []; // only the core of this tree is allowed
    const old = gitSource(root, `${CORE}--v${lowest}`);
    const absent = p.asks.filter((a) => { try { return !a.holds(old.read(a.file)); } catch { return true; } });
    return absent.length ? [`${p.file}: the range "${p.core}" allows ${CORE} ${lowest}, which cannot read ${[...new Set(absent.map((a) => a.what))].join(' and ')}: raise the range`] : [];
  });
  return { problems, unmeasured: [], raised: !published.includes(version) };
}

export const tagNames = (plugins, version) => plugins.map((p) => `${p.name}--v${version}`);

/* ------------------------------------------------------- released sections */

/** Past releases whose section was put in another order later, each with its reason. Their lines still count. */
export const REORDERED = {
  '0.3.5': 'the Changed block moved to the top before 0.3.6 was tagged, and two entries swapped',
};

const unordered = (text) => text.split('\n').filter(Boolean).sort().join('\n');

/** `version -> text` of each released section, line ends and closing blank lines aside. */
export function releasedSections(changelog) {
  const sections = new Map();
  let lines = null;
  for (const line of changelog.split(/\r?\n/)) {
    if (/^## |^\[[^\]]+\]:\s/.test(line)) {
      const found = /^## \[(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\]/.exec(line);
      lines = found ? [] : null;
      if (found) sections.set(found[1], lines);
    }
    lines?.push(line);
  }
  return new Map([...sections].map(([v, l]) => [v, l.join('\n').trimEnd()]));
}

const newer = (a, b) => a.localeCompare(b, 'en', { numeric: true }) > 0;

function taggedChangelog(root, version) {
  try { return git(root, ['show', `refs/tags/v${version}:CHANGELOG.md`]); }
  catch (e) { return null; }
}

/** Each released section must equal the one at its own tag. The version of the manifests may have no
 *  tag: it is in preparation, or merged and not tagged. It is named and does not count. */
export function findRewritten(root, changelog, current) {
  let tags;
  try { tags = git(root, ['tag', '--list', 'v*']).split('\n').map((t) => t.slice(1)).filter((v) => SEMVER.test(v)); }
  catch (e) { throw new MeasureError(`cannot list the tags of ${root}`); }
  const here = releasedSections(changelog);
  const violations = tags
    .filter((v) => !here.has(v) && !newer(v, current))
    .map((v) => `CHANGELOG.md: no section [${v}], which tag v${v} released`);
  const unread = [];
  const notes = [];
  for (const [v, text] of here) {
    const shape = Object.hasOwn(REORDERED, v) ? unordered : (s) => s;
    const tagged = taggedChangelog(root, v);
    if (tagged === null) {
      if (v === current) notes.push(`CHANGELOG.md: section [${v}] not tagged yet, not compared`);
      else unread.push(`CHANGELOG.md: section [${v}] not compared, tag v${v} cannot be read (fetch the tags)`);
    } else if (shape(releasedSections(tagged).get(v) ?? '') !== shape(text)) {
      violations.push(`CHANGELOG.md: section [${v}] differs from the one at tag v${v}; new entries go under [Unreleased]`);
    }
  }
  return { violations, unread, notes };
}

/* --------------------------------------------------------------------- tags */

function resolveCommit(root, ref) {
  try { return git(root, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]); }
  catch (e) { throw new MeasureError(`cannot resolve ${ref} to a commit in ${root}`); }
}

function localTagCommit(root, tag) {
  try { return git(root, ['rev-parse', '--verify', '--quiet', `refs/tags/${tag}^{commit}`]); }
  catch (e) { return null; }
}

/** Commits the remote holds (the `^{}` pattern asks for the peeled commit of an annotated tag) for each tag name; a name absent from the remote is absent from the map. */
function remoteTagCommits(root, tags) {
  const lines = git(root, ['ls-remote', '--tags', REMOTE, ...tags.flatMap((t) => [`refs/tags/${t}`, `refs/tags/${t}^{}`])])
    .split('\n').filter(Boolean);
  return lines.reduce((acc, line) => {
    const [sha, ref] = line.split(/\s+/);
    const peeled = ref.endsWith('^{}');
    const name = ref.replace(/^refs\/tags\//, '').replace(/\^\{\}$/, '');
    return peeled || !(name in acc) ? { ...acc, [name]: sha } : acc;
  }, {});
}

/** Plan, without side effects: what each tag needs. Throws ViolationError when one sits elsewhere. */
export function planTags(root, tags, commit, { remote }) {
  const remoteMap = remote ? remoteTagCommits(root, tags) : {};
  const plan = tags.map((tag) => ({ tag, local: localTagCommit(root, tag), remote: remoteMap[tag] ?? null }));
  const moved = plan.filter((p) => (p.local && p.local !== commit) || (p.remote && p.remote !== commit));
  if (moved.length > 0) {
    throw new ViolationError(moved.map((p) =>
      `${p.tag} already exists at ${(p.local && p.local !== commit ? p.local : p.remote).slice(0, 12)}, not ${commit.slice(0, 12)}; tags never move, publish the next patch`).join('\n'));
  }
  return plan.map((p) => ({ ...p, create: p.local === null }));
}

function applyPlan(root, plan, commit, { push, dryRun, version }) {
  const lines = plan.map((p) => `${p.create ? (dryRun ? 'would create' : 'create') : 'skip (exists at this commit)'}: ${p.tag}`);
  if (!dryRun) {
    for (const p of plan.filter((x) => x.create)) {
      git(root, ['tag', '-a', p.tag, commit, '-m', `Emberdoor ${p.tag.split('--v')[0]} v${version}`]);
    }
    if (push) git(root, ['push', REMOTE, ...plan.map((p) => `refs/tags/${p.tag}:refs/tags/${p.tag}`)]);
  }
  return push ? [...lines, `${dryRun ? 'would push' : 'pushed'}: ${plan.length} tag(s) to ${REMOTE}`] : lines;
}

/* ---------------------------------------------------------------------- main */

export function run(argv) {
  const args = parseArgs(argv);
  const root = path.resolve(args.root ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  const needsGit = args.mode === 'create' || args.commit !== undefined;
  const commit = needsGit ? resolveCommit(root, args.commit ?? 'HEAD') : null;
  const source = commit === null ? fsSource(root) : gitSource(root, commit);
  const release = readRelease(source);
  const ranges = args.mode === 'list' ? { problems: [], unmeasured: [] } : coreRanges(root, source, release);
  const strict = ranges.raised || args.tag !== undefined || args.mode === 'create';
  const violations = [...findViolations(release, { tag: args.tag }), ...(strict ? ranges.problems : [])];
  const warnings = [...(strict ? [] : ranges.problems.map((p) => `warning, to settle before the next version: ${p}`)), ...ranges.unmeasured.map((u) => `not measured: ${u}`)].map((w) => `release-tags: ${w}`);
  const version = release.marketplace.metadata?.version;

  if (args.mode === 'check') {
    const history = violations.length > 0 && typeof version !== 'string'
      ? { violations: [], unread: [], notes: [] }
      : findRewritten(root, release.changelog, version);
    const faults = [...violations, ...history.violations];
    const notes = history.notes.map((v) => `release-tags: ${v}`);
    const unread = history.unread.map((v) => `release-tags: ${v}`);
    if (faults.length > 0) return { code: 1, out: notes, err: [...faults.map((v) => `release-tags: ${v}`), ...unread] };
    if (args.tag !== undefined && ranges.unmeasured.length > 0) throw new MeasureError(ranges.unmeasured[0]);
    if (unread.length > 0) return { code: 2, out: notes, err: [...unread, ...warnings] };
    return { code: 0, out: [`release-tags: ${release.plugins.length} plugins, marketplace and CHANGELOG agree on ${version} (${source.label})`, ...notes], err: warnings };
  }
  const tags = tagNames(release.plugins, version);
  if (args.mode === 'list') return { code: 0, out: tags, err: violations.map((v) => `release-tags: warning: ${v}`) };
  if (violations.length > 0) return { code: 1, out: [], err: ['release-tags: refusing to tag an inconsistent release', ...violations.map((v) => `release-tags: ${v}`)] };
  const plan = planTags(root, tags, commit, { remote: args.push });
  return { code: 0, out: applyPlan(root, plan, commit, { push: args.push, dryRun: args.dryRun, version }), err: [] };
}

function main() {
  try {
    const { code, out, err } = run(process.argv.slice(2));
    for (const l of out) console.log(l);
    for (const l of err) console.error(l);
    process.exit(code);
  } catch (e) {
    if (e instanceof ViolationError) { console.error(`release-tags: ${e.message}`); process.exit(1); }
    if (e instanceof MeasureError) { console.error(`release-tags: could not measure: ${e.message}`); process.exit(2); }
    console.error(`release-tags: git failed: ${e.stderr?.toString().trim() || e.message}`);
    process.exit(1);
  }
}

if (startedDirectly(import.meta.url)) main();
