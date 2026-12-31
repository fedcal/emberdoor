/**
 * `emberdoor delivery artifact <component> --of <file>`: `name@sha256:...` of one component. Node standard library only.
 *
 * The one word that a pipeline gives to the project's deploy command. The digest comes from the answer of `promote`, which
 * judged it, or from an earlier `observe`, to go back to what ran before; the name from the delivery file. Exit 1 when
 * nothing ran there before, because then there is nothing to go back to. An answer of `promote` that is not `allowed` gives none.
 */
import path from 'node:path';
import { digestsIn } from './observe.mjs';
import { readTenant } from './tenant.mjs';

const end = (exitCode, reason, artifact = null) => ({ command: 'artifact', format: 1, verdict: exitCode ? (exitCode === 1 ? 'none' : 'could-not-measure') : 'found', exitCode, artifact, reason });

export function artifact(ctx, { key, of = null }) {
  const read = readTenant(ctx.root, ctx.kernel);
  if (!read.tenant) return end(2, 'the delivery file cannot be used');
  const text = of === null ? null : ctx.kernel.readInside(ctx.root, path.resolve(ctx.root, of));
  const digests = text === null ? null : digestsIn(text);
  if (!digests) return end(2, 'name a file with the answer of promote or observe: --of <file>');
  const answer = JSON.parse(text);
  if (answer.command === 'promote' && answer.verdict !== 'allowed') return end(1, 'that promotion was not allowed');
  const component = read.tenant.components.find((c) => c.id === key);
  if (!component?.artifact?.name || !digests.has(key)) return end(2, 'neither the delivery file nor the answer has that component with an artefact');
  const digest = digests.get(key);
  return digest ? end(0, null, `${component.artifact.name}@${digest}`) : end(1, 'nothing ran there before, so there is nothing to go back to');
}
export const renderArtifact = (r) => r.artifact ?? `${r.reason} (exit ${r.exitCode})`;
