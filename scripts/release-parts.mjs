#!/usr/bin/env node
/**
 * The files that a release carries: its source, and the list of its parts in CycloneDX 1.5 (flow F05 of emberdoor-standards).
 *   node scripts/release-parts.mjs --version X.Y.Z --out <folder> [--root <folder>] [--list-only]
 * It writes emberdoor-X.Y.Z.cdx.json and emberdoor-X.Y.Z.tar.gz, the tree of HEAD. The parts are the plugins. A plugin that brings
 * packages of its own is refused, because the list would not name them. The packages of site/ and desktop/ are not part of a release.
 * Exit 0 written, 1 the list would be wrong, 2 the repository cannot be read. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const SITE = 'https://emberdoor.federicocalo.dev';
const SOURCE = 'https://github.com/fedcal/emberdoor';
const DEPENDENCY_FIELDS = ['dependencies', 'optionalDependencies', 'bundleDependencies', 'bundledDependencies', 'peerDependencies'];
class Wrong extends Error {}

const json = (root, file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const git = (root, ...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const ref = (p) => `${p.name}@${p.version}`;

/** Files under plugins/ that bring packages in. */
function bundled(root) {
  const files = git(root, 'ls-files', '-z', '--', 'plugins').split('\0').filter((f) => f && !/\/(?:test|tests|fixtures|templates|references)\//.test(f));
  return files.filter((f) => /(^|\/)node_modules\//.test(f) || /(^|\/)(?:package-lock|npm-shrinkwrap)\.json$/.test(f)
    || (/(^|\/)package\.json$/.test(f) && DEPENDENCY_FIELDS.some((k) => Object.keys(json(root, f)[k] ?? {}).length)));
}

/** The manifests of the plugins that the marketplace lists, all at the version released. */
function pluginsOf(root, version) {
  const market = json(root, '.claude-plugin/marketplace.json');
  if (market.metadata?.version !== version) throw new Wrong(`the marketplace is at ${market.metadata?.version}, not at ${version}`);
  const all = market.plugins.map((p) => json(root, path.posix.join(p.source, '.claude-plugin/plugin.json')));
  const wrong = [
    ...all.filter((p) => p.version !== version).map((p) => `${p.name} is at ${p.version}, not at ${version}`),
    ...all.filter((p) => !p.license).map((p) => `${p.name} gives no licence`),
    ...bundled(root).map((f) => `${f} brings packages that the list would not name`),
  ];
  if (wrong.length) throw new Wrong(wrong.join('\n'));
  return all.sort((a, b) => a.name.localeCompare(b.name));
}

function listOf(root, version) {
  const plugins = pluginsOf(root, version);
  const whole = { name: 'emberdoor', version };
  const needs = (p) => plugins.filter((q) => (p.dependencies ?? []).some((d) => d.name === q.name)).map(ref);
  const property = (name, value) => ({ name: `emberdoor:${name}`, value });
  return {
    bomFormat: 'CycloneDX', specVersion: '1.5', version: 1,
    metadata: {
      timestamp: new Date(git(root, 'log', '-1', '--format=%cI').trim()).toISOString(),
      component: {
        'bom-ref': ref(whole), type: 'application', ...whole, licenses: [{ license: { id: 'Apache-2.0' } }],
        externalReferences: [{ type: 'website', url: SITE }, { type: 'vcs', url: SOURCE }],
        properties: [property('source-commit', git(root, 'rev-parse', 'HEAD').trim()), property('third-party-packages', 'none: the plugins use the Node standard library only'),
          property('not-covered', 'packages of site/ and desktop/, which are not installed with a plugin; data and texts of others are named in NOTICE')],
      },
    },
    components: plugins.map((p) => ({ 'bom-ref': ref(p), type: 'application', name: p.name, version: p.version, ...(p.description ? { description: p.description } : {}), licenses: [{ license: { id: p.license } }] })),
    dependencies: [{ ref: ref(whole), dependsOn: plugins.map(ref) }, ...plugins.map((p) => ({ ref: ref(p), dependsOn: needs(p) }))],
  };
}

function main() {
  const { values: v } = parseArgs({ options: { version: { type: 'string' }, out: { type: 'string' }, root: { type: 'string' }, 'list-only': { type: 'boolean' } } });
  if (!v.version || !v.out) throw new Error('usage: release-parts.mjs --version X.Y.Z --out <folder> [--root <folder>] [--list-only]');
  const root = path.resolve(v.root ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  const list = listOf(root, v.version);
  const out = path.resolve(v.out);
  const name = `emberdoor-${v.version}`;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, `${name}.cdx.json`), `${JSON.stringify(list, null, 2)}\n`);
  if (!v['list-only']) git(root, 'archive', '--format=tar.gz', `--prefix=${name}/`, '-o', path.join(out, `${name}.tar.gz`), 'HEAD');
  console.log(`${list.components.length} plugins listed in ${name}.cdx.json`);
}

try { main(); } catch (e) {
  console.error(e.message);
  process.exitCode = e instanceof Wrong ? 1 : 2;
}
