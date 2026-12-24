/**
 * The state one scan accumulates: findings, what could not be measured, recognised defences and
 * notes. Collectors add to it; nothing here reads a file.
 */
import crypto from 'node:crypto';
import { safe, redact, maskSecrets } from './safe-text.mjs';
import { LIMITS, SEVERITIES } from './limits.mjs';

const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');

/** `content` is what an acceptance of this finding accepts: change it and the finding returns. */
export function fingerprint(ruleId, layer, file, evidence, content = '') {
  const normalised = redact(evidence).replace(/\s+/g, ' ').trim();
  return sha([ruleId, layer, file, normalised, content].join('\0')).slice(0, 32);
}

export function createContext(options) {
  const found = new Map();
  const counts = new Map();
  const cnm = new Map();
  const defences = new Set();
  const notes = new Set();
  const layers = [];
  const digests = new Map();
  const digest = (content) => {
    const raw = typeof content === 'string' ? content : JSON.stringify(content) ?? '';
    // Blank lines and trailing space change nothing that runs, so they keep an acceptance.
    const text = raw.replace(/[ \t\r]+$/gm, '').replace(/\n{2,}/g, '\n').replace(/^\n+|\n+$/g, '');
    if (!digests.has(text)) digests.set(text, sha(maskSecrets(text)));
    return digests.get(text);
  };
  return {
    ...options,
    /** Configuration files read and judged; none means there was nothing to scan. */
    judged: 0,
    bytes: 0,
    seen: new Set(),
    /**
     * `at`: { layer, path, sourceKind }; `key` identifies the evidence, `content` is what an
     * acceptance binds to, `detail` is shown, `review` marks a match to be read, not failed.
     */
    add(ruleId, at, { line = null, key = '', content = '', detail = '', review = false } = {}) {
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
      found.set(print, { ruleId, layer, path: file, sourceKind: at.sourceKind, line, detail: safe(detail, 240), fingerprint: print, ...(review ? { review: true } : {}) });
    },
    cnm(at, reason, ruleId = null) {
      const entry = { layer: safe(at.layer), path: safe(at.path, 300), reason: safe(reason, 200), ...(ruleId ? { ruleId } : {}) };
      cnm.set(JSON.stringify(entry), entry);
    },
    cnmCount: () => cnm.size,
    defence(text) { defences.add(safe(text, 200)); },
    note(text) { notes.add(safe(text, 300)); },
    layer(name, file, status) { layers.push({ layer: safe(name), path: safe(file, 300), status }); },
    results: () => ({ findings: [...found.values()], couldNotMeasure: [...cnm.values()], defences: [...defences].sort(), notes: [...notes], layers }),
  };
}
