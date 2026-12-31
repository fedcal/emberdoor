/** Does each fact taken from the tree cite an entry of the inventory (ROADMAP M137, REQ-ADOPT-006)? Pure; no I/O. */

/** What may be a citation: the text between backticks, and each word with the marks around it removed. */
const candidates = (body) => [
  ...[...body.matchAll(/`([^`\n]{1,1000})`/g)].map((m) => m[1].trim()),
  ...body.split(/[\s`"'()<>[\],;]+/).map((w) => w.replace(/[.:!?]+$/, '')),
].filter(Boolean);

/** `path`, `path:12` and `path:12-20`; a path that itself ends in `:12` is tried whole first. */
function cited(word, entries) {
  if (entries.has(word)) return { entry: entries.get(word), line: null };
  const m = /^(.+?):(\d{1,9})(?:-\d{1,9})?$/.exec(word);
  return m && entries.has(m[1]) ? { entry: entries.get(m[1]), line: Number(m[2]) } : null;
}

/**
 * `[{ id, why, unread? }]` for each fact that cites no entry, or only entries that do not hold what it says.
 * `linesIn(path)` gives the number of lines of a file, or null when it cannot be read: then `unread` is true.
 */
export function uncitedFacts(facts, inventoryEntries, linesIn) {
  const entries = new Map(inventoryEntries.map((e) => [e.path, e]));
  return facts.flatMap(({ id, body }) => {
    const found = candidates(body ?? '').map((w) => cited(w, entries)).filter(Boolean);
    if (!found.length) return [{ id, why: 'cites no entry of the inventory' }];
    const wrong = found.map(({ entry, line }) => {
      if (entry.state !== 'scanned') return `cites ${entry.path}, which the inventory did not read`;
      if (line === null) return null;
      const lines = linesIn(entry.path);
      if (lines === null) return { unread: `cites line ${line} of ${entry.path}, which could not be read now` };
      return line < 1 || line > lines ? `cites line ${line} of ${entry.path}, which has ${lines}` : null;
    });
    // One citation that holds is enough: a fact may also name a file in passing.
    if (wrong.includes(null)) return [];
    const unread = wrong.find((w) => w.unread);
    return [unread ? { id, why: unread.unread, unread: true } : { id, why: wrong[0] }];
  });
}
