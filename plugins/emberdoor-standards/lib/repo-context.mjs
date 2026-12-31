/** How a check of the repository reads its files, once each. Node standard library only. */
import { realPathOf, textOf } from './files.mjs';

/** The files and three ways to read one: `read` reports what it cannot read, `peek` does not. */
export function context(root, files, unmeasured) {
  const texts = new Map();
  const failed = new Set();
  const load = (file) => {
    if (!texts.has(file)) {
      const place = realPathOf(root, file);
      texts.set(file, place.why ? { why: place.why } : textOf(place.file));
    }
    return texts.get(file);
  };
  const complain = (file, why) => { if (!failed.has(file)) { failed.add(file); unmeasured.push(`${file} ${why}`); } };
  const read = (file) => { const { text, why } = load(file); if (why) { complain(file, why); return null; } return text; };
  const parse = (text) => { try { return JSON.parse(text.replace(/^\uFEFF/, '')); } catch { return undefined; } };
  return {
    files, read, unread: () => failed.size > 0,
    peek: (file) => { const { text, why } = load(file); return why ? null : text; },
    json: (file) => { const text = read(file); if (text === null) return null; const v = parse(text); if (v === undefined) { complain(file, 'is not JSON'); return null; } return v; },
    quietJson: (file) => parse(load(file).text ?? '') ?? null,
  };
}
