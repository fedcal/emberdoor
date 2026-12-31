/**
 * `emberdoor doctor --verify-release` (ROADMAP M99, D50): are the hook files on this computer the ones
 * a release published?
 *
 * `hooks/integrity.json` lies beside the hooks it describes, so whoever can write that folder can
 * change both. The anchor used here lies elsewhere: a list of hashes (`release-files.json`) attached
 * to the GitHub release and attested by the release workflow's own identity, with no key that a person
 * keeps. `gh` downloads the list and checks that the attestation was made by that workflow, on the tag
 * of the release; the list is not read before that holds.
 *
 * Covered, per plugin: every file its hooks execute (lib/integrity.mjs), `hooks/integrity.json`,
 * `.claude-plugin/plugin.json` and `.mcp.json`. What this cannot show: that the published code is
 * correct, and anything about this checker, which is itself in the folder being checked. Someone who
 * can write it can make it say yes, so a doubt is settled with a fresh copy of Emberdoor.
 *
 * Exit: 0 every file is the released one; 1 one differs, is missing or is not in the release; 2 the
 * list could not be fetched, attested or read, or a plugin is of another version. Findings win over 2.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { coveredFiles, hashText, MANIFEST } from './integrity.mjs';
import { defaultPluginsDir, pluginRoots } from './plugins.mjs';
import { ownPlugin } from './names.mjs';

export const ASSET = 'release-files.json';
export const FORMAT = 'emberdoor-release-files';
const REPOSITORY = 'fedcal/emberdoor';
const WORKFLOW = `${REPOSITORY}/.github/workflows/release.yml`;
const TIMEOUT_MS = 60_000;
const BESIDE = [`hooks/${MANIFEST}`, '.claude-plugin/plugin.json', '.mcp.json'];
const USAGE = 'usage: emberdoor doctor --verify-release [--json]';

/** `{ path: hash }` of the covered files of one plugin that are on the disk. */
function filesOf(root) {
  const { files } = coveredFiles(root);
  const present = [...new Set([...files, ...BESIDE])].filter((rel) => fs.existsSync(path.join(root, rel))).sort();
  return Object.fromEntries(present.map((rel) => [rel, hashText(fs.readFileSync(path.join(root, rel)))]));
}

const versionOf = (root) => JSON.parse(fs.readFileSync(path.join(root, '.claude-plugin', 'plugin.json'), 'utf8')).version;

/** The list a release publishes. `plugins` is `[{ name, root }]`. */
export function buildReleaseFiles(plugins, { version, commit = null }) {
  const entries = plugins.map(({ name, root }) => [name, { files: filesOf(root) }]).sort(([a], [b]) => (a < b ? -1 : 1));
  return { format: FORMAT, v: 1, version, commit, plugins: Object.fromEntries(entries) };
}

// Started from a folder of ours: a project can carry a program of the same name.
const runGh = (args, cwd) => spawnSync('gh', args, { cwd, encoding: 'utf8', timeout: TIMEOUT_MS, stdio: ['ignore', 'pipe', 'pipe'] });

const reasonOf = (r, what) => {
  if (r.error?.code === 'ENOENT') return 'the GitHub CLI (`gh`) is not on this computer; it fetches the list and checks its attestation';
  const said = String(r.stderr ?? '').split('\n').find((l) => l.trim()) ?? r.error?.code ?? `exit ${r.status}`;
  return `${what}: ${said.replace(/[\p{Cc}\p{Cf}]/gu, '?').slice(0, 200)}`;
};

/** The attested list of release `version`: `{ list }`, or `{ reason }` when there is no anchor. */
function fetchList(version, gh) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-release-'));
  try {
    const got = gh(['release', 'download', `v${version}`, '--repo', REPOSITORY, '--pattern', ASSET, '--dir', dir], dir);
    if (got.error || got.status !== 0) return { reason: reasonOf(got, `the list of release v${version} could not be fetched`) };
    const file = path.join(dir, ASSET);
    const proof = gh(['attestation', 'verify', file, '--repo', REPOSITORY, '--signer-workflow', WORKFLOW, '--source-ref', `refs/tags/v${version}`, '--deny-self-hosted-runners'], dir);
    if (proof.error || proof.status !== 0) return { reason: reasonOf(proof, `the list of release v${version} is not attested by the release workflow, or that could not be checked`) };
    let list;
    try { list = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return { reason: 'the list was fetched and is not readable JSON' }; }
    if (list?.format !== FORMAT || list.v !== 1 || !list.plugins || typeof list.plugins !== 'object') return { reason: 'the list was fetched and does not have the expected shape' };
    // An attested list of another release is genuine and answers another question.
    if (list.version !== version) return { reason: `the list fetched is of release v${String(list.version).slice(0, 40)}, not v${version}` };
    return { list };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function compare({ name, root }, published) {
  const at = (rel, why) => ({ path: `${name}/${rel}`, why });
  const here = filesOf(root);
  const all = [...new Set([...Object.keys(here), ...Object.keys(published)])].sort();
  return all.filter((rel) => here[rel] !== published[rel])
    .map((rel) => at(rel, here[rel] === undefined ? 'is missing' : published[rel] === undefined ? 'is not in the release' : 'differs from the release'));
}

/** `{ exitCode, version, plugins, checked, problems, reason }`; `reason` says what was not measured. */
export function verifyRelease({ plugins, version, gh = runGh }) {
  const result = (exitCode, more) => ({ exitCode, version, commit: null, plugins: 0, checked: 0, problems: [], reason: null, ...more });
  const { list, reason } = fetchList(version, gh);
  if (!list) return result(2, { reason });
  const sameVersion = plugins.filter((p) => versionOf(p.root) === version);
  const others = plugins.filter((p) => !sameVersion.includes(p)).map((p) => `${p.name} ${versionOf(p.root)}`);
  const absent = sameVersion.filter((p) => !Object.hasOwn(list.plugins, p.name)).map((p) => p.name);
  const known = sameVersion.filter((p) => !absent.includes(p.name));
  const unmeasured = [
    ...(others.length ? [`not of release v${version}, so not compared: ${others.join(', ')}`] : []),
    ...(absent.length ? [`the list of the release does not name: ${absent.join(', ')}`] : []),
    ...(known.length ? [] : ['no plugin could be compared']),
  ];
  const problems = known.flatMap((p) => compare(p, list.plugins[p.name].files ?? {}));
  const checked = known.reduce((n, p) => n + Object.keys(list.plugins[p.name].files ?? {}).length, 0);
  return result(problems.length ? 1 : unmeasured.length ? 2 : 0, { commit: /^[0-9a-f]{40}$/.test(list.commit) ? list.commit : null, plugins: known.length, checked, problems, reason: unmeasured.join('; ') || null });
}

const installedPlugins = () => pluginRoots(defaultPluginsDir()).filter((p) => ownPlugin(p.name) !== null && fs.existsSync(path.join(p.root, '.claude-plugin', 'plugin.json')));

const OWN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The command. Returns the exit code. */
export function verifyReleaseCommand(args, { plugins = installedPlugins(), version = versionOf(OWN_ROOT), gh = runGh, out = console.log } = {}) {
  const unknown = args.find((a) => a !== '--json');
  if (unknown !== undefined) { out(USAGE); return 2; }
  const r = verifyRelease({ plugins, version, gh });
  if (args.length) { out(JSON.stringify(r, null, 2)); return r.exitCode; }
  for (const p of r.problems) out(` FAIL  ${p.path} ${p.why}`);
  if (r.reason) out(` CNM   ${r.reason}`);
  if (r.exitCode === 0) out(`  ok   ${r.checked} files of ${r.plugins} plugins are the ones release v${r.version} published${r.commit ? `, commit ${r.commit}` : ''}.`);
  if (r.exitCode === 1) out(`${r.problems.length} file(s) are not the ones release v${r.version} published. Reinstall the plugins, or find out who changed them.`);
  out('This says where the hook files come from, not that the published code is correct. The checker lies in the folder it checks: in doubt, run it from a fresh copy.');
  return r.exitCode;
}
