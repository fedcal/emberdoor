/**
 * The tax pack of one jurisdiction, as this plugin ships it. Node standard library only.
 *
 *   openTaxPack(root, { jurisdiction, on })   { pack, data, name, unmeasured: [] }
 *   covered()                                 the jurisdictions a pack exists for
 *
 * A jurisdiction without a pack is said to be not covered, in the words of the kernel's coverage() (M112), and `notes` holds what to
 * ask an adviser there. A pack whose day to be read again has passed is
 * not used: a list copied from a law gets old without anybody touching it. Both are "could not measure".
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { configName } from './books.mjs';
import { kernel } from './kernel.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SUFFIX = '-tax';
/** The ISO code of a country whose pack has the name people use. */
const ALSO = { gb: 'uk' };
const nothing = (...unmeasured) => ({ pack: null, data: null, name: null, unmeasured });

const loadOwn = (packsDir) => kernel.loadPacks({ sources: [{ plugin: 'emberdoor-accounting', root: ROOT, packsDir }] });

/** `packsDir`: a test passes a folder of its own. */
export function covered(packsDir = path.join(ROOT, 'packs')) {
  return loadOwn(packsDir).packs.filter((p) => p.kind === 'tax').map((p) => p.id.slice(0, -SUFFIX.length)).sort();
}

/** The packs of the chain whose list must be read again before `on`. */
function outOfDate(data, chain, on) {
  return chain.map((key) => key.split('/')[1]).flatMap((id) => {
    const by = data?.readAgainBy?.[id];
    if (!kernel.isDate(by)) return [`the pack ${id} does not say when its sources must be read again, so it was not used`];
    return by < on ? [`the pack ${id} had to be read again by ${by}, so it was not used: compare it with its sources, or install a newer version of the plugin`] : [];
  });
}

export function openTaxPack(root, { jurisdiction, on = kernel.today(), packsDir = path.join(ROOT, 'packs') } = {}) {
  const wanted = jurisdiction ?? kernel.config(root).accounting?.jurisdiction;
  if (typeof wanted !== 'string' || !wanted.trim()) return nothing(`Whose tax rules apply? (set accounting.jurisdiction in ${configName(root)}, or give --jurisdiction: ${covered(packsDir).join(', ')})`);
  const loaded = loadOwn(packsDir);
  const code = wanted.trim().toLowerCase().replace(/-tax$/, '');
  const id = `${ALSO[code] ?? code}${SUFFIX}`;
  const pack = loaded.packs.find((p) => p.key === `tax/${id}`);
  const broken = loaded.problems.find((p) => path.basename(p.file, '.json') === id && p.level === 'error');
  if (broken) return nothing(`the tax pack ${id} cannot be used: ${kernel.brief(broken.message)}`);
  if (!pack) {
    const [none] = kernel.coverage({ kind: 'tax', jurisdictions: [code], on, loaded }).rows;
    return { ...nothing(`not covered: ${kernel.brief(none.message)}. ${none.limitation ?? ''} Covered: ${covered(packsDir).join(', ')}`), notes: (none.questions ?? []).map((q) => `ask an adviser there: ${q}`) };
  }
  const resolved = kernel.resolvePack(loaded, pack.key);
  const old = outOfDate(resolved.data, resolved.chain, on);
  return old.length ? nothing(...old) : { pack: resolved, data: resolved.data, name: pack.header.name, unmeasured: [] };
}
