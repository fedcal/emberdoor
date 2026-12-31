/**
 * Are the digests that a promotion names in their registry, and who built them? (REQ-DELIV-040) Node standard library only.
 *
 *   registryPart({ adapter, tenant, digests, tree, treeOf }) -> { checks: [check], provenance: 'verified' | 'unavailable' | 'not-checked' }
 *
 * The pipeline only says which digests it pushed. The registry is asked for each of them, in this run, by the adapter of the platform that
 * keeps them: readArtifact({ component, kind, name, digest }) ->
 *   { status: 'ok', artifact: { name, digest, provenance } } | { status: 'not-found' } | { status, reason }
 *   provenance = { status: 'verified', commit }   the signature was checked, and names the commit that the build used
 *              | { status: 'unavailable' }        the platform offers no attestation for this repository
 *              | { status: 'missing' }            it offers them, and this build has none
 *
 * The word of the adapter that a signature is good is not enough: the commit has to have the source tree of the promotion. `unavailable`
 * holds nothing up and is said, because the plan of the user decides it. `missing` is not measured: otherwise a branch that changes its own
 * build would only have to leave the attestation out.
 */
import { sentenceOf } from './messages.mjs';

const check = (id, status, reason = null) => ({ id, status, reason, ref: null });
const COMMIT = /^[a-f0-9]{40,64}$/;

function builtFrom(id, provenance, { tree, treeOf }) {
  const said = (status, reason) => ({ provenance: 'not-checked', check: check(id, status, reason) });
  if (provenance?.status === 'unavailable') return { provenance: 'unavailable', check: null };
  if (provenance?.status === 'missing') return said('could-not-measure', 'the platform offers attestations, and this build has none');
  if (provenance?.status !== 'verified' || !COMMIT.test(provenance.commit ?? '')) return said('could-not-measure', 'nobody could say which build made these digests');
  const built = treeOf(provenance.commit);
  if (!built) return said('could-not-measure', 'this clone does not hold the commit that the attestation names: fetch it');
  if (built !== tree) return said('fail', 'the attestation says that it was built from another source tree');
  return { provenance: 'verified', check: check(id, 'pass') };
}

async function readOne({ adapter, tenant, ...source }, { component, digest }) {
  const id = `registry:${component}`;
  const none = (status, reason) => ({ checks: [check(id, status, reason)], provenance: 'not-checked' });
  const artifact = tenant.components.find((c) => c.id === component)?.artifact;
  if (!artifact?.name) return none('could-not-measure', `the delivery file does not say where ${component} is kept: components[].artifact`);
  const answer = await adapter.readArtifact({ component, kind: artifact.kind, name: artifact.name, digest });
  if (answer.status === 'not-found') return none('fail', 'the registry does not have this digest');
  if (answer.status !== 'ok') return none('could-not-measure', sentenceOf(answer.reason));
  if (answer.artifact?.name !== artifact.name || answer.artifact.digest !== digest) return none('could-not-measure', 'the registry answered about something else');
  const built = builtFrom(`provenance:${component}`, answer.artifact.provenance, source);
  return { checks: [check(id, 'pass'), ...(built.check ? [built.check] : [])], provenance: built.provenance };
}

export async function registryPart(input) {
  if (!input.digests.length) return { checks: [], provenance: 'not-checked' };
  if (!input.adapter.readArtifact) return { checks: [check('registry', 'could-not-measure', 'this version does not read the registry of this platform')], provenance: 'not-checked' };
  const read = await Promise.all(input.digests.map((d) => readOne(input, d)));
  const all = read.map((r) => r.provenance);
  return {
    checks: read.flatMap((r) => r.checks),
    // One component that nobody checked speaks for the whole promotion.
    provenance: ['not-checked', 'unavailable'].find((p) => all.includes(p)) ?? 'verified',
  };
}
