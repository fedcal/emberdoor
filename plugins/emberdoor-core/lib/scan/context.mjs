/**
 * The state one scan accumulates: findings, what could not be measured, recognised defences and
 * notes. Collectors add to it; nothing here reads a file.
 */
import crypto from 'node:crypto';
import { safe, redact, maskSecrets } from './safe-text.mjs';
import { createLedger } from './ledger.mjs';
import { LIMITS, SEVERITIES, FIXTURE_DIRS } from './limits.mjs';
import { valueDigest } from './acceptance.mjs';

const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');

/** `content` is what an acceptance of this finding accepts: change it and the finding returns. */
export function fingerprint(ruleId, layer, file, evidence, content = '') {
  const normalised = redact(evidence).replace(/\s+/g, ' ').trim();
  return sha([ruleId, layer, file, normalised, content].join('\0')).slice(0, 32);
}

/**
 * Blank lines, trailing space and line endings change nothing that runs, so they keep an
 * acceptance, except beside a line continuation, where they do.
 */
export function normalised(raw) {
  const out = [];
  let continued = false;
  for (const line of raw.split('\n')) {
    const bare = line.endsWith('\r') ? line.slice(0, -1) : line;
    const trimmed = bare.trimEnd();
    const continues = trimmed.endsWith('\\');
    if (continues || continued) out.push(bare);
    else if (trimmed) out.push(trimmed);
    continued = continues;
  }
  return out.join('\n');
}

export function createContext(options) {
  const said = new Set();
  const found = new Map();
  const counts = new Map();
  const cnm = new Map();
  const permissionRules = new Set();
  const defences = new Set();
  const notes = new Set();
  const layers = [];
  const digests = new Map();
  const digest = (content) => {
    const text = normalised(typeof content === 'string' ? content : JSON.stringify(content) ?? '');
    if (!digests.has(text)) digests.set(text, sha(maskSecrets(text)));
    return digests.get(text);
  };
  return {
    ...options,
    /** Configuration files read and judged; none means there was nothing to scan. */
    judged: 0,
    bytes: 0,
    ledger: createLedger(),
    saidOf: (at) => said.has(safe(at.path, 300)),
    seen: new Set(),
    /**
     * `at`: { layer, path, sourceKind }; `key` identifies the evidence, `content` is what an
     * acceptance binds to, `detail` is shown, `review` marks a match to be read, not failed.
     */
    add(ruleId, at, { line = null, key = '', content = '', detail = '', review = false, secret = null } = {}) {
      const rule = options.rules.get(ruleId);
      if (!rule) return;
      const layer = safe(at.layer);
      const file = safe(at.path, 300);
      const print = fingerprint(ruleId, layer, file, key, digest(content));
      const known = found.get(print);
      if (known) { if (known.review && !review) found.set(print, { ...known, review: false }); return; }
      const bucket = `${ruleId}\0${layer}\0${file}\0${review}`;
      counts.set(bucket, (counts.get(bucket) || 0) + 1);
      if (counts.get(bucket) > LIMITS.matchesPerRule) {
        const text = `more than ${LIMITS.matchesPerRule} matches of ${ruleId}; the rest are not listed`;
        if (SEVERITIES.indexOf(rule.severity) <= SEVERITIES.indexOf('medium') && !review) this.cnm(at, text, ruleId);
        else this.note(`${file}: ${text}`);
        return;
      }
      // Only in a test or example folder can a credential be accepted, and only by its value.
      const acceptance = secret && file.split('/').slice(0, -1).some((p) => FIXTURE_DIRS.includes(p.toLowerCase()))
        ? { detector: secret.detector, digest: valueDigest(secret.value, file, secret.detector) } : null;
      found.set(print, { ...(acceptance ? { acceptance } : {}), ruleId, layer, path: file, sourceKind: at.sourceKind, line, detail: safe(detail, 240), fingerprint: print, ...(review ? { review: true } : {}) });
    },
    cnm(at, reason, ruleId = null) {
      const entry = { layer: safe(at.layer), path: safe(at.path, 300), reason: safe(reason, 200), ...(ruleId ? { ruleId } : {}) };
      said.add(entry.path);
      cnm.set(JSON.stringify(entry), entry);
    },
    cnmCount: () => cnm.size,
    /** A rule needed file permissions on a platform that has none to read; the report says it once. */
    permissionsUnread(ruleId) { if (options.rules.has(ruleId)) permissionRules.add(ruleId); },
    unreadPermissionRules: () => [...permissionRules].sort(),
    defence(text) { defences.add(safe(text, 200)); },
    note(text) { notes.add(safe(text, 300)); },
    layer(name, file, status) { layers.push({ layer: safe(name), path: safe(file, 300), status }); },
    results: () => ({ findings: [...found.values()], couldNotMeasure: [...cnm.values()], defences: [...defences].sort(), notes: [...notes], layers }),
  };
}
