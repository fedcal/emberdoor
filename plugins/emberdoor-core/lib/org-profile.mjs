/**
 * The organisation profile (ROADMAP M106, REQ-K410B-002): facts of the project tagged `profile` and
 * `field:<name>`, whose body carries one `Value:` line. `expires` dates the field, one by one, and the tag
 * `sensitive` marks a value that must not leave the machine without a question.
 *
 * An expired field is reported by review-due and its value is withheld from every reader of this module
 * except the sensitive check: an old or replaced figure is still a figure nobody meant to send out.
 */
import { amountOf, amountsIn } from './amounts.mjs';
import { listFacts } from './emberdoor.mjs';
import { tagsOf, VALUE_LINE } from './profile-fields.mjs';

const FIELD = 'field:';
const MAX_INPUT = 200_000;
const MAX_DEPTH = 20;
const MIN_VALUE = 2;

const today = () => new Date().toISOString().slice(0, 10);

function profileFacts(root) {
  const facts = listFacts(root);
  const superseded = new Set(facts.map((f) => f.supersedes).filter(Boolean));
  return facts.flatMap((f) => {
    const tags = tagsOf(f);
    const field = tags.find((t) => t.startsWith(FIELD))?.slice(FIELD.length);
    if (!field || !tags.includes('profile')) return [];
    const value = VALUE_LINE.exec(f.body)?.[1] ?? null;
    return [{ field, value, sensitive: tags.includes('sensitive'), expires: f.expires ? String(f.expires) : null, id: f.id,
      replaced: superseded.has(f.id) }];
  });
}

const names = (fields) => [...new Set(fields.map((f) => f.field))].sort();

const isExpired = (f, on) => f.expires !== null && !(/^\d{4}-\d{2}-\d{2}/.test(f.expires) && f.expires >= on);

/** The fields by name; `value` is null when the field has expired, or its date cannot be read. */
export function readProfile(root, on = today()) {
  return new Map(profileFacts(root).filter((f) => !f.replaced).map(({ replaced, ...f }) => {
    const expired = isExpired(f, on);
    return [f.field, { ...f, expired, value: expired ? null : f.value }];
  }));
}

/** Every fact, not replaced, that gives a field: two of them are two answers. An expired value is withheld. */
export function profileValues(root, field, on = today()) {
  return profileFacts(root).filter((f) => f.field === field && !f.replaced).map((f) => {
    const expired = isExpired(f, on);
    return { id: f.id, expired, value: expired ? null : f.value };
  });
}

/** The sensitive fields, not replaced, that hold no `Value:` line, so nothing can be compared. */
export function uncheckableFields(root) {
  return names(profileFacts(root).filter((f) => f.sensitive && !f.replaced && !f.value));
}

/** One spelling for comparison: case, spacing and the thousands separators of a number do not count. */
const fold = (text) => text.normalize('NFKC').toLowerCase()
  .replace(/(?<=\d)[.,' ](?=\d{3}(?!\d))/g, '')
  .replace(/\s+/g, ' ');

/** The text as it is and, when it looks like part of a URL, decoded. */
function spellings(text) {
  if (!/%[0-9a-f]{2}|\S\+\S/i.test(text)) return [text];
  return [text, text.replace(/\+/g, ' ').replace(/(?:%[0-9a-f]{2})+/gi, (run) => {
    try { return decodeURIComponent(run); } catch { return run; }
  })];
}

/** Every text and key of a tool input; `cut` when it is nested past the bound and so was not all read. */
function textsOf(value, out = { texts: [], cut: false }, depth = 0) {
  if (typeof value === 'string' || typeof value === 'number') out.texts.push(...spellings(String(value)));
  else if (value && typeof value === 'object') {
    if (depth >= MAX_DEPTH) out.cut = true;
    else for (const [key, v] of Object.entries(value)) {
      if (!Array.isArray(value)) out.texts.push(key);
      textsOf(v, out, depth + 1);
    }
  }
  return out;
}

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The names of the sensitive fields whose value appears in a tool input. A rounded or reworded value is not
 * recognised, and an input past a bound is reported as holding every sensitive field: it was not read.
 */
export function sensitiveFieldsIn(root, toolInput) {
  const secret = profileFacts(root).filter((f) => f.sensitive && f.value && f.value.length >= MIN_VALUE);
  if (!secret.length) return [];
  const { texts, cut } = textsOf(toolInput);
  const text = texts.join('\n');
  if (cut || text.length > MAX_INPUT) return names(secret);
  const folded = fold(text);
  const amounts = amountsIn(text);
  return names(secret.filter((f) => amountOf(f.value)?.some((n) => amounts.has(n))
    || new RegExp(`(?<![\\p{L}\\p{N}])${escaped(fold(f.value))}(?![\\p{L}\\p{N}])`, 'u').test(folded)));
}
