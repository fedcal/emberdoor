/**
 * A published contract is never edited; one that carries the mark may change (AUTHORING.md §4). Node standard library only.
 *
 *   checkContractFreeze({ root })  every schema of the kernel is either frozen, so its bytes have the hash that
 *                                  plugins/emberdoor-core/test/fixtures/contract-hashes.json keeps, or its description
 *                                  starts with "[experimental]" and no hash is kept for it. The mark does not open a
 *                                  frozen one: the hash still counts. A contract that the last release holds without the
 *                                  mark is compared with that release as well (released-contracts.mjs): a hash that was
 *                                  edited together with its contract agrees with it, and the release does not.
 *
 * Returns the drift-gate shape used by scripts/validate-assets.mjs:
 *   { status: 'clean' | 'drift' | 'unmeasured', errors, unmeasured, frozen, experimental, released, notCompared }.
 * `notCompared` says why no release could be read. The status is then `unmeasured`, also where the hashes agree.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { releasedContracts } from './released-contracts.mjs';

export const EXPERIMENTAL_PREFIX = '[experimental]';
const SCHEMAS = 'plugins/emberdoor-core/schemas';
const HASHES = 'plugins/emberdoor-core/test/fixtures/contract-hashes.json';
const SUFFIX = '.schema.json';

const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };
const read = (file) => { try { return fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n'); } catch { return null; } };

const isMarked = (text) => String(parsed(text)?.description ?? '').startsWith(EXPERIMENTAL_PREFIX);

/** What the release promised and this tree does not keep. A contract that had the mark there promised nothing. */
function againstRelease({ tag, contracts }, textOf) {
  return [...contracts].filter(([, was]) => !isMarked(was)).flatMap(([id, was]) => {
    const now = textOf(id);
    if (now === was) return [];
    return [`${SCHEMAS}/${id}${SUFFIX}: ${id} was released in ${tag} and ${now === null ? 'is gone' : 'has changed since, whatever its hash here says'}: a published contract is never edited, add a new version`];
  });
}

export function checkContractFreeze({ root, released = releasedContracts({ root }) }) {
  const errors = [];
  const unmeasured = [];
  const experimental = [];
  const hashes = parsed(read(path.join(root, HASHES)) ?? '');
  const folder = path.join(root, SCHEMAS);
  const ids = fs.existsSync(folder) ? fs.readdirSync(folder).filter((f) => f.endsWith(SUFFIX)).map((f) => f.slice(0, -SUFFIX.length)).sort() : [];
  if (!hashes || typeof hashes !== 'object') unmeasured.push(`${HASHES} is missing or not JSON, so no contract could be compared`);
  if (!ids.length) unmeasured.push(`no contract under ${SCHEMAS}`);
  const base = { released: released.tag ?? null, notCompared: released.tag ? null : released.reason };
  if (unmeasured.length) return { status: 'unmeasured', errors, unmeasured, frozen: 0, experimental, ...base };
  if (released.tag) errors.push(...againstRelease(released, (id) => read(path.join(folder, `${id}${SUFFIX}`))));

  for (const id of Object.keys(hashes).filter((x) => !ids.includes(x))) errors.push(`${SCHEMAS}/${id}${SUFFIX}: ${id} is frozen and its file is gone`);
  for (const id of ids) {
    const file = `${SCHEMAS}/${id}${SUFFIX}`;
    const text = read(path.join(root, file));
    if (text === null) { unmeasured.push(`${file} could not be read`); continue; }
    if (Object.hasOwn(hashes, id)) {
      if (crypto.createHash('sha256').update(text).digest('hex') !== hashes[id]) errors.push(`${file}: ${id} is frozen and has changed: a published contract is never edited, add a new version`);
      continue;
    }
    const schema = parsed(text);
    if (!schema) unmeasured.push(`${file} is not JSON`);
    else if (String(schema.description ?? '').startsWith(EXPERIMENTAL_PREFIX)) experimental.push(id);
    else errors.push(`${file}: ${id} is neither frozen nor marked: add its SHA-256 to ${HASHES}, which freezes it, or start its description with "${EXPERIMENTAL_PREFIX}" and say when that ends`);
  }
  const status = errors.length ? 'drift' : unmeasured.length || base.notCompared ? 'unmeasured' : 'clean';
  return { status, errors, unmeasured, frozen: Object.keys(hashes).length, experimental, ...base };
}
