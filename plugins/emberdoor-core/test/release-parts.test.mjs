// What a release carries besides its notes (flow F05, issue 435): its source, the list of its parts, and the attestation of where it
// was built. The workflow is read here; only a run of it on GitHub shows that it works.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SCRIPT = path.join(ROOT, 'scripts', 'release-parts.mjs');
const workflow = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'release.yml'), 'utf8').replace(/\r\n/g, '\n');
const job = (name) => new RegExp(`^  ${name}:\\n(?:(?:    .*|\\s*)\\n)+`, 'm').exec(`${workflow}\n`)?.[0] ?? '';

const plugin = (name, more = {}) => ({ name, version: '9.8.7', license: 'Apache-2.0', ...more });
function project(more = {}, { version = '9.8.7' } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'release-parts-'));
  const files = {
    '.claude-plugin/marketplace.json': JSON.stringify({ name: 'emberdoor', metadata: { version }, plugins: [{ name: 'emberdoor-core', source: './plugins/emberdoor-core' }, { name: 'emberdoor-dev', source: './plugins/emberdoor-dev' }] }),
    'plugins/emberdoor-core/.claude-plugin/plugin.json': JSON.stringify(plugin('emberdoor-core')),
    'plugins/emberdoor-dev/.claude-plugin/plugin.json': JSON.stringify(plugin('emberdoor-dev', { dependencies: [{ name: 'emberdoor-core', version: '^9.8.0' }] })),
    ...more,
  };
  for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); }
  for (const args of [['init', '-q'], ['add', '-A'], ['-c', 'user.name=E', '-c', 'user.email=e@example.com', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'x']]) assert.equal(spawnSync('git', args, { cwd: root }).status, 0);
  return root;
}
const make = (root, version = '9.8.7') => {
  const out = path.join(root, 'out');
  const r = spawnSync(process.execPath, [SCRIPT, '--root', root, '--version', version, '--out', out], { encoding: 'utf8', timeout: 60_000 });
  return { status: r.status, said: r.stdout + r.stderr, files: fs.existsSync(out) ? fs.readdirSync(out).sort() : [], out };
};

test('the list names each plugin with its version, its licence and what it needs', () => {
  const r = make(project());
  assert.equal(r.status, 0, r.said);
  assert.deepEqual(r.files, ['emberdoor-9.8.7.cdx.json', 'emberdoor-9.8.7.tar.gz']);
  const bom = JSON.parse(fs.readFileSync(path.join(r.out, r.files[0]), 'utf8'));
  assert.deepEqual([bom.bomFormat, bom.specVersion, bom.metadata.component.version], ['CycloneDX', '1.5', '9.8.7']);
  assert.deepEqual(bom.components.map((c) => [c.name, c.version, c.licenses[0].license.id]), [['emberdoor-core', '9.8.7', 'Apache-2.0'], ['emberdoor-dev', '9.8.7', 'Apache-2.0']]);
  assert.deepEqual(bom.dependencies.find((d) => d.ref === 'emberdoor-dev@9.8.7').dependsOn, ['emberdoor-core@9.8.7']);
  assert.match(bom.metadata.component.properties.find((p) => p.name === 'emberdoor:source-commit').value, /^[0-9a-f]{40}$/);
});

test('a list that would leave a part out is not made: 1, and nothing is written', () => {
  for (const [more, why] of [
    [{ 'plugins/emberdoor-dev/package.json': '{"dependencies":{"left-pad":"1.0.0"}}' }, /emberdoor-dev\/package\.json/], [{ 'plugins/emberdoor-dev/node_modules/x/index.js': 'x' }, /node_modules/],
    [{ 'plugins/emberdoor-dev/.claude-plugin/plugin.json': JSON.stringify(plugin('emberdoor-dev', { license: undefined })) }, /licence/], [{ 'plugins/emberdoor-dev/.claude-plugin/plugin.json': JSON.stringify(plugin('emberdoor-dev', { version: '9.8.6' })) }, /9\.8\.6/],
  ]) {
    const r = make(project(more));
    assert.deepEqual([r.status, r.files], [1, []], r.said);
    assert.match(r.said, why);
  }
  assert.equal(make(project(), '9.8.8').status, 1, 'another version than the one of the marketplace');
  assert.equal(make(fs.mkdtempSync(path.join(os.tmpdir(), 'release-none-'))).status, 2, 'no marketplace: not measured');
});

test('this repository has a list of all its plugins', () => {
  const { metadata, plugins } = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin', 'marketplace.json'), 'utf8'));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'release-own-'));
  const r = spawnSync(process.execPath, [SCRIPT, '--list-only', '--version', metadata.version, '--out', out], { encoding: 'utf8', timeout: 60_000 });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(fs.readFileSync(path.join(out, `emberdoor-${metadata.version}.cdx.json`), 'utf8')).components.length, plugins.length);
});

test('one job signs and cannot write, the other writes and cannot sign, and a release is never made without its parts', () => {
  const parts = job('parts');
  const release = job('release');
  assert.match(parts, /contents: read[^\n]*\n\s+id-token: write[^\n]*\n\s+attestations: write/);
  assert.doesNotMatch(parts, /contents: write/);
  assert.doesNotMatch(release, /id-token|attestations/);
  assert.match(parts, /actions\/attest-build-provenance@[0-9a-f]{40} # v\d+\.\d+\.\d+/);
  assert.match(release, /needs: \[verify, plugin-tags, parts\]/);
  assert.match(release, /gh release create "\$TAG" "\$\{files\[@\]\}"/);
  assert.match(parts, /persist-credentials: false/);
});

test('nothing is signed when the run belongs to another commit than the tag', () => {
  const parts = job('parts');
  const stop = parts.indexOf('[ "$GITHUB_SHA" = "$SHA" ]');
  assert.ok(stop > 0 && stop < parts.indexOf('attest-build-provenance@'), 'the attestation names the commit of the run');
  assert.match(parts, /SHA: \$\{\{ needs\.verify\.outputs\.sha \}\}/);
  assert.match(parts, /ref: \$\{\{ needs\.verify\.outputs\.sha \}\}/);
  const runbook = fs.readFileSync(path.join(ROOT, '.foundry', 'runbooks', 'publish-release.md'), 'utf8');
  for (const [line] of runbook.matchAll(/gh workflow run release\.yml[^`\n]*/g)) assert.match(line, /--ref "\$TAG"/);
});

test('the names of the files are the ones that F05 looks for', async () => {
  const { SBOM, PROVENANCE } = await import('../../emberdoor-standards/lib/sdlc.mjs');
  assert.ok(SBOM('emberdoor-9.8.7.cdx.json') && PROVENANCE('emberdoor-9.8.7.provenance.sigstore.json'));
  assert.ok(!SBOM('emberdoor-9.8.7.tar.gz') && !PROVENANCE('emberdoor-9.8.7.cdx.json'));
  assert.match(job('parts'), /emberdoor-\$VERSION\.provenance\.sigstore\.json/);
});
