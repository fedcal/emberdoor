/**
 * Bounded reader for JSONL transcripts and metrics logs (REQ-SP-026).
 *
 * Measures before it reads: the file is streamed in 1 MiB chunks, so memory stays flat whatever
 * its size, and each physical line gets its number (1-based, blank and malformed lines counted,
 * CRLF handled). A line over `maxLineBytes` is counted and never parsed or kept. A line that is
 * not a JSON object is reported by number and status only: its text is never echoed, because a
 * truncated line may end in the middle of a secret. Node standard library only; reads, never writes.
 */
import fs from 'node:fs';

export const MAX_LINE_BYTES = 1024 * 1024;
export const MAX_FILE_BYTES = 512 * 1024 * 1024;
const CHUNK = 1024 * 1024;
const LIST_CAP = 50;

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Stream `file` and call `onRecord(record, lineNumber, byteLength)` for each JSON object line.
 * Returns `{ ok: true, lines, bytes, blank, malformed, oversize, truncatedFinalLine, longest }`
 * (`malformed` and `oversize` are `{ count, lines[] }`, the list capped at 50) or
 * `{ ok: false, reason }` with reason `unreadable` or `too-large`. `onSkip(line, 'malformed'|'oversize', bytes)`
 * is called for each line that was not parsed. Never throws on bad content.
 */
export function scanJsonl(file, onRecord = () => {}, { maxLineBytes = MAX_LINE_BYTES, maxFileBytes = MAX_FILE_BYTES, onSkip = () => {} } = {}) {
  let fd;
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) return { ok: false, reason: 'unreadable' };
    if (stat.size > maxFileBytes) return { ok: false, reason: 'too-large' };
    fd = fs.openSync(file, 'r');
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
  const result = {
    ok: true, lines: 0, bytes: 0, blank: 0, truncatedFinalLine: false,
    malformed: { count: 0, lines: [] }, oversize: { count: 0, lines: [] }, longest: { line: 0, bytes: 0 },
  };
  const note = (bucket, n, kind) => { bucket.count += 1; if (bucket.lines.length < LIST_CAP) bucket.lines.push(n); onSkip(n, kind, size); };
  let parts = [];
  let size = 0;
  let over = false;
  let first = true;

  const finish = (hasNewline) => {
    result.lines += 1;
    const n = result.lines;
    if (size > result.longest.bytes) result.longest = { line: n, bytes: size };
    if (over) { note(result.oversize, n, 'oversize'); }
    else {
      let buf = parts.length === 1 ? parts[0] : Buffer.concat(parts);
      if (first && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) buf = buf.subarray(3);
      if (buf.length && buf[buf.length - 1] === 0x0d) buf = buf.subarray(0, buf.length - 1);
      if (buf.length === 0 || buf.toString('utf8').trim() === '') result.blank += 1;
      else {
        let rec;
        try { rec = JSON.parse(buf.toString('utf8')); } catch { rec = undefined; }
        if (isRecord(rec)) onRecord(rec, n, size);
        else { note(result.malformed, n, 'malformed'); if (!hasNewline) result.truncatedFinalLine = true; }
      }
    }
    first = false;
    parts = []; size = 0; over = false;
  };

  const buffer = Buffer.allocUnsafe(CHUNK);
  try {
    for (;;) {
      const got = fs.readSync(fd, buffer, 0, CHUNK, null);
      if (got === 0) break;
      result.bytes += got;
      const view = buffer.subarray(0, got);
      let start = 0;
      for (;;) {
        const nl = view.indexOf(0x0a, start);
        const end = nl === -1 ? got : nl;
        const piece = end - start;
        if (!over) {
          if (size + piece > maxLineBytes) { over = true; parts = []; } else if (piece) parts.push(Buffer.from(view.subarray(start, end)));
        }
        size += piece;
        if (nl === -1) break;
        finish(true);
        start = nl + 1;
      }
    }
    if (size > 0 || parts.length) finish(false);
  } catch {
    return { ok: false, reason: 'unreadable' };
  } finally {
    fs.closeSync(fd);
  }
  return result;
}

/** `message.content` as an array of blocks; a plain string becomes one text block. */
export function contentBlocks(rec) {
  const c = rec?.message?.content;
  if (typeof c === 'string') return [{ type: 'text', text: c }];
  return Array.isArray(c) ? c.filter(isRecord) : [];
}

/** The text of a tool_result block, whether `content` is a string or an array of text blocks. */
export function resultText(block) {
  const c = block?.content;
  if (typeof c === 'string') return c;
  return Array.isArray(c) ? c.filter((b) => isRecord(b) && typeof b.text === 'string').map((b) => b.text).join('\n') : '';
}

/** Every string a record shows a reader, joined: the input of the redactor for `slice`. */
export function recordText(rec) {
  const out = [];
  for (const b of contentBlocks(rec)) {
    if (b.type === 'text' && typeof b.text === 'string') out.push(b.text);
    else if (b.type === 'tool_use') out.push(`${typeof b.name === 'string' ? b.name : 'tool'} ${JSON.stringify(b.input ?? {})}`);
    else if (b.type === 'tool_result') out.push(resultText(b));
  }
  return out.join(' | ');
}
