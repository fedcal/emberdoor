// M154 · the digests are read again from the registry, and who built them is said: REQ-DELIV-040.
import { test, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { renderPromote } from '../lib/promote.mjs';
import { registryPart } from '../lib/registry.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { adapterFor, changedPart } from './fixtures/platform.mjs';
import { cleanTemps } from './fixtures/project.mjs';

let c;
afterEach(async () => { await c?.close(); c = null; });
after(cleanTemps);
/** The registry answers for `web` what `change` makes of the good answer; `api` stays as it is. */
const registry = (change) => (component, url) => {
  const good = { name: url.searchParams.get('name'), digest: url.pathname.split('/')[3], provenance: { status: 'unavailable' } };
  return component === 'web' ? change(good) : { json: good };
};
async function asked(change, options = {}) {
  c = await cycle();
  c.upTo(145);
  if (change) c.p.state.artifacts = registry(change);
  const r = await c.promote(options);
  const said = Object.fromEntries((r.promotion?.checks ?? []).filter((x) => /^(registry|provenance)/.test(x.id)).map((x) => [x.id, x.status]));
  await c.close();
  return { ...r, said, text: renderPromote(r) };
}

test('each digest is asked for in the registry, and a platform without attestations is called that and never verified', async () => {
  const r = await asked(null);
  assert.deepEqual([r.exitCode, r.said, r.promotion.provenance], [0, { 'registry:api': 'pass', 'registry:web': 'pass' }, 'unavailable']);
  assert.match(r.text, /provenance +unavailable: the platform offers no attestation here/);
  assert.doesNotMatch(r.text, /verified/);
  assert.equal(c.p.server.calls.filter((x) => x.path.startsWith('/artifacts/')).length, 2);
});

test('a digest that the registry does not have refuses the promotion, and one that nobody could read is no yes', async () => {
  const gone = await asked(() => ({ status: 404, json: {} }));
  assert.deepEqual([gone.exitCode, gone.said['registry:web']], [1, 'fail'], gone.reason);
  assert.match(gone.text, /the registry does not have this digest/);
  const cases = { closed: () => ({ status: 403, json: {} }), other: (good) => ({ json: { ...good, digest: `sha256:${'0'.repeat(64)}` } }), odd: () => ({ json: {} }) };
  for (const [name, change] of Object.entries(cases)) {
    const r = await asked(change);
    assert.deepEqual([r.exitCode, r.said['registry:web'], r.promotion.provenance], [2, 'could-not-measure', 'not-checked'], name);
  }
});

test('an attestation counts only for the source tree of the release', async () => {
  const signed = (commit) => (good) => ({ json: { ...good, provenance: { status: 'verified', commit } } });
  const other = await asked((good) => signed(c.p.state.rehearsed().commit)(good));
  assert.deepEqual([other.exitCode, other.said['provenance:web'], other.promotion.provenance], [1, 'fail', 'not-checked'], other.reason);
  const good = await asked((answer) => signed(c.main)(answer));
  // The other component has none on offer, so the whole is not called verified.
  assert.deepEqual([good.exitCode, good.said['provenance:web'], good.promotion.provenance], [0, 'pass', 'unavailable'], good.reason);
  const unknown = await asked(signed('f'.repeat(40)));
  assert.deepEqual([unknown.exitCode, unknown.said['provenance:web']], [2, 'could-not-measure']);
  const missing = await asked((answer) => ({ json: { ...answer, provenance: { status: 'missing' } } }));
  assert.deepEqual([missing.exitCode, missing.said['provenance:web'], missing.promotion.provenance], [2, 'could-not-measure', 'not-checked']);
});

test('verified only when every component is, and nothing is asked when there is nothing to ask', async () => {
  const digest = `sha256:${'a'.repeat(64)}`;
  const tenant = { components: [{ id: 'api', artifact: { kind: 'container', name: 'x/api' } }, { id: 'web' }] };
  const adapter = { readArtifact: async ({ name }) => ({ status: 'ok', artifact: { name, digest, provenance: { status: 'verified', commit: 'b'.repeat(40) } } }) };
  const part = (digests, more = {}) => registryPart({ adapter, tenant, digests, tree: 't', treeOf: () => 't', ...more });
  assert.equal((await part([{ component: 'api', digest }])).provenance, 'verified');
  const unnamed = await part([{ component: 'api', digest }, { component: 'web', digest }]);
  assert.deepEqual([unnamed.provenance, unnamed.checks.at(-1).status], ['not-checked', 'could-not-measure']);
  assert.deepEqual(await part([]), { checks: [], provenance: 'not-checked' });
});

test('an adapter that cannot read a registry allows nothing', async () => {
  c = await cycle();
  c.upTo(145);
  const { p } = c;
  const ctx = p.ctx;
  p.ctx = (root, more) => { const made = ctx(root, more); return { ...made, http: { ...made.http, adapters: { facts: changedPart(adapterFor(p.server.url), 'ci', 'github-actions', ({ readArtifact, ...rest }) => rest) } } }; };
  const r = await c.promote();
  assert.deepEqual([r.exitCode, r.promotion.checks.find((x) => x.id === 'registry').status], [2, 'could-not-measure'], r.reason);
});
