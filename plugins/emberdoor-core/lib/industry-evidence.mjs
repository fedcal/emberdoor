/**
 * What the files of a project suggest about its industry (ROADMAP M132, REQ-CONS-IND-016). Node standard library only.
 *
 *   evidenceOf(root, packs)      [{ fact, file, why }], at most three files for each fact
 *   suggestedPacks(root)         { ids, evidence }: the packs with evidence for a fact that would load them
 *   proposeIndustry(root, cfg)   the lines `emberdoor init` prints. It switches nothing on
 */
import path from 'node:path';

import { matchFiles } from './check-kinds.mjs';
import { chosenPacks } from './industry.mjs';
import { industryPacks } from './industry-packs.mjs';
import { STATE_DIRS } from './names.mjs';
import { readInside } from './safe-write.mjs';
import { stateName } from './state-folders.mjs';

const MAX_READ = 400;
const OWN = new Set([...STATE_DIRS, '.git', '.claude']);
const holds = (root, file, words) => { try { const text = readInside(root, path.join(root, file))?.toLowerCase(); return text !== undefined && words.some((w) => text.includes(w.toLowerCase())); } catch { return false; } };

export function evidenceOf(root, packs) {
  const found = [];
  for (const { doc } of packs) for (const d of doc.detect ?? []) {
    const files = [...new Set(d.globs.flatMap((g) => matchFiles(root, g).files))].filter((f) => !OWN.has(f.split('/')[0])).slice(0, MAX_READ);
    let left = 3;
    for (const file of files) {
      if (left === 0) break;
      if (d.contains && !holds(root, file, d.contains)) continue;
      left -= 1;
      if (!found.some((x) => x.fact === d.fact && x.file === file)) found.push({ fact: d.fact, file, why: d.why });
    }
  }
  return found;
}

const factsOf = (pred) => (typeof pred === 'string' ? [pred] : Object.values(pred ?? {}).flat().flatMap(factsOf));
export function suggestedPacks(root, all = industryPacks().map((p) => ({ id: p.id, doc: p.industry }))) {
  const evidence = evidenceOf(root, all);
  const ids = all.filter((p) => factsOf(p.doc.pack.appliesWhen).some((f) => evidence.some((e) => e.fact === f))).map((p) => p.id);
  return { ids, evidence };
}

export function proposeIndustry(root, cfg) {
  try {
    const { ids, evidence } = suggestedPacks(root);
    const fresh = ids.filter((id) => !chosenPacks(cfg).includes(id));
    if (!fresh.length) return [];
    const one = evidence[0];
    return [`Industry packs the files suggest: ${fresh.join(', ')} (for example ${one.file}: ${one.why}). None is on.`,
      `  To use one, add "industry": { "packs": ["${fresh[0]}"] } to ${stateName(root)}/config.json, then run: emberdoor industry profile`];
  } catch { return ['Industry packs could not be read, so none is proposed.']; }
}
