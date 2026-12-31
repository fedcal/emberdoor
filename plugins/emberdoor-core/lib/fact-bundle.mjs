/**
 * Facts from one project to another (ROADMAP M102). `emberdoor memory export` prints a bundle.
 * `emberdoor memory import <file>` turns each fact of one into a candidate: text somebody else wrote, marked
 * untrusted, with the hash of the bundle it came in. It is not memory: no hook, index or search reads the
 * candidates, and only a person's yes brings one in.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { activeFacts, factFingerprint, loadSchema, validate } from './emberdoor.mjs';
import { putCandidate } from './candidate-store.mjs';
import { secretKind } from './corrections.mjs';

export const BUNDLE = 'emberdoor-fact-bundle';
const MAX_FACTS = 500;
const FIELDS = ['title', 'body', 'type', 'scope', 'tags', 'confidence', 'source', 'created'];
/** Characters that do not show, or turn the text around them: a reviewer would not see what they approve. */
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]|[\u{e0000}-\u{e007f}]/u;

const pick = (fact) => Object.fromEntries(FIELDS.filter((k) => fact[k] !== undefined && fact[k] !== null).map((k) => [k, fact[k]]));
const secretOf = (fact) => [fact.title, fact.source, ...(fact.tags ?? []), ...String(fact.body).split('\n')].map((t) => secretKind(String(t))).find(Boolean);

/** `{ code, text }`: the active facts as a bundle. A fact that seems to hold a secret is left out and named. */
export function exportFacts(root) {
  const facts = activeFacts(root);
  if (!facts.length) return { code: 2, text: 'could-not-measure: this project has no active fact to export' };
  const kept = facts.filter((f) => !secretOf(f));
  const note = kept.length < facts.length ? `left out, they seem to hold a secret: ${facts.filter((f) => secretOf(f)).map((f) => f.id).join(', ')}` : null;
  return { code: note ? 1 : 0, text: JSON.stringify({ bundle: BUNDLE, version: 1, facts: kept.map(pick) }, null, 2), note };
}

/** Why a fact of a bundle is refused, or null. The reason never repeats its text. */
function refusal(fact, loaded) {
  if (!fact || typeof fact !== 'object' || Array.isArray(fact)) return 'is not an object';
  const unknown = Object.keys(fact).filter((k) => !FIELDS.includes(k));
  if (unknown.length) return 'has fields a bundle does not carry';
  if (typeof fact.title !== 'string' || typeof fact.body !== 'string') return 'has no title or no body';
  if (HIDDEN.test(JSON.stringify(Object.values(fact).flat().join('\n').replace(/[\n\t\r]/g, ' ')))) return 'holds characters that do not show';
  const secret = secretOf(fact);
  if (secret) return `seems to hold a secret (${secret})`;
  const whole = { schema: 'fact.v1', producedBy: 'import', id: 'fact-0001', scope: 'project', tags: [], confidence: 'low', source: 'import', created: '2026-01-01', expires: null, supersedes: null, ...fact };
  return validate(loaded.schema, whole, { schemaDir: loaded.dir }).length ? 'is not a fact.v1' : null;
}

function readBundle(file, maxBytes) {
  let fd;
  try {
    // Opened once and measured there: the size that is checked is that of the bytes that are read.
    fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK ?? 0));
    const st = fs.fstatSync(fd);
    if (!st.isFile()) return { why: 'it is not a regular file' };
    if (st.size > maxBytes) return { why: `it has ${st.size} bytes, over the ${maxBytes} of learning.importMaxBytes` };
    const bytes = Buffer.alloc(st.size);
    const n = fs.readSync(fd, bytes, 0, st.size, 0);
    const data = bytes.subarray(0, n);
    const bundle = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data));
    if (bundle?.bundle !== BUNDLE || bundle.version !== 1 || !Array.isArray(bundle.facts)) return { why: 'it is not a fact bundle, version 1' };
    if (bundle.facts.length > MAX_FACTS) return { why: `it holds ${bundle.facts.length} facts, over ${MAX_FACTS}` };
    return { facts: bundle.facts, hash: crypto.createHash('sha256').update(data).digest('hex') };
  } catch (err) {
    return { why: err.code === 'ENOENT' ? 'there is no such file' : 'it cannot be read as UTF-8 JSON' };
  } finally { if (fd !== undefined) fs.closeSync(fd); }
}

/** `{ code, text }`: 0 all became candidates, 1 some were refused, 2 the bundle could not be read. */
export function importFacts(root, file, maxBytes, now = new Date()) {
  const bundle = readBundle(file, maxBytes);
  if (bundle.why) return { code: 2, text: `could-not-measure: the bundle was not read: ${bundle.why}` };
  if (!bundle.facts.length) return { code: 2, text: 'could-not-measure: the bundle holds no fact' };
  const loaded = loadSchema('fact.v1');
  const have = new Set(activeFacts(root).map((f) => factFingerprint(f.title, f.body)));
  const counts = { new: 0, updated: 0, settled: 0, present: 0 };
  const refused = [];
  bundle.facts.forEach((fact, i) => {
    const why = refusal(fact, loaded);
    if (why) { refused.push(`  fact ${i + 1} ${why}`); return; }
    const print = factFingerprint(fact.title, fact.body);
    if (have.has(print)) { counts.present += 1; return; }
    counts[putCandidate(root, { id: `import-${print}`, kind: 'imported-fact', trust: 'untrusted', bundle: `sha256:${bundle.hash}`, importedAt: now.toISOString(), fact: pick(fact) })] += 1;
  });
  return {
    code: refused.length ? 1 : 0,
    text: [`bundle sha256:${bundle.hash}`,
      `${counts.new} new candidate(s), ${counts.updated} already waiting, ${counts.settled} settled before, ${counts.present} already in memory, ${refused.length} refused`, ...refused,
      'Nothing is in the memory yet. `emberdoor memory review` lists what waits for a person.'].join('\n'),
  };
}
