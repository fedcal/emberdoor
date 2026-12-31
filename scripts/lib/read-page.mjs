/** Reads a page of the web for a script of this repository: bounded in time and in size, and no dependency. */
const TIMEOUT_MS = 30_000;
const PAGE_BYTES = 4 * 1024 * 1024;

/** The text of a page of at most `maxBytes`. A longer one throws, and the rest of it is not taken. */
export async function readPage(url, { maxBytes = PAGE_BYTES } = {}) {
  const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const parts = [];
  let size = 0;
  for await (const part of r.body ?? []) {
    size += part.length;
    // Leaving the loop cancels the body.
    if (size > maxBytes) throw new Error(`over ${maxBytes} bytes`);
    parts.push(part);
  }
  return Buffer.concat(parts).toString('utf8');
}
