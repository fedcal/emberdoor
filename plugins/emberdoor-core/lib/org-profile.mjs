/**
 * The organisation profile (ROADMAP M106, REQ-K410B-002): facts of the project tagged `profile` and
 * `field:<name>`, whose body carries one `Value:` line. `expires` dates the field, one by one, and the tag
 * `sensitive` marks a value that must not leave the machine without a question.
 *
 * An expired field is reported by review-due and its value is withheld from every reader of this module
 * except the sensitive check: an old figure is still a figure nobody meant to send out.
 */
import { listFacts } from './emberdoor.mjs';

const FIELD = 'field:';
const MAX_INPUT = 200_000;
const MIN_VALUE = 2;

const today = () => new Date().toISOString().slice(0, 10);

function profileFacts(root) {
  const facts = listFacts(root);
  const superseded = new Set(facts.map((f) => f.supersedes).filter(Boolean));
  return facts.flatMap((f) => {
    const tags = Array.isArray(f.tags) ? f.tags.map(String) : [];
    const field = tags.find((t) => t.startsWith(FIELD))?.slice(FIELD.length);
    if (!field || !tags.includes('profile') || superseded.has(f.id)) return [];
    const value = /^Value:[ \t]*(.+?)[ \t]*$/m.exec(f.body)?.[1] ?? null;
    return [{ field, value, sensitive: tags.includes('sensitive'), expires: f.expires ? String(f.expires) : null, id: f.id }];
  });
}

/** The fields by name; `value` is null when the field has expired. */
export function readProfile(root, on = today()) {
  return new Map(profileFacts(root).map((f) => {
    const expired = f.expires !== null && f.expires < on;
    return [f.field, { ...f, expired, value: expired ? null : f.value }];
  }));
}

/** One spelling for comparison: case, spacing and the thousands separators of a number do not count. */
const fold = (text) => text.normalize('NFKC').toLowerCase()
  .replace(/(?<=\d)[.,' ](?=\d{3}(?!\d))/g, '')
  .replace(/\s+/g, ' ');

function textsOf(value, out = [], depth = 0) {
  if (typeof value === 'string' || typeof value === 'number') out.push(String(value));
  else if (value && typeof value === 'object' && depth < 20) for (const v of Object.values(value)) textsOf(v, out, depth + 1);
  return out;
}

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The names of the sensitive fields whose value appears in a tool input. A rounded or reworded value is not
 * recognised, and an input past the bound is reported as holding every sensitive field: it was not read.
 */
export function sensitiveFieldsIn(root, toolInput) {
  const secret = profileFacts(root).filter((f) => f.sensitive && f.value && f.value.length >= MIN_VALUE);
  if (!secret.length) return [];
  const text = textsOf(toolInput).join('\n');
  if (text.length > MAX_INPUT) return [...new Set(secret.map((f) => f.field))].sort();
  const folded = fold(text);
  const found = secret.filter((f) => new RegExp(`(?<![\\p{L}\\p{N}])${escaped(fold(f.value))}(?![\\p{L}\\p{N}])`, 'u').test(folded));
  return [...new Set(found.map((f) => f.field))].sort();
}
