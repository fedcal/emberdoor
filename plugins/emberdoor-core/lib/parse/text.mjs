import { ok, cnm } from './result.mjs';

export const MAX_INPUT_BYTES = 16 * 1024 * 1024;

const BPLIST_MAGIC = 'bplist00';

function swapBytes(bytes) {
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    out[i] = bytes[i + 1];
    out[i + 1] = bytes[i];
  }
  return out;
}

function decodeStrict(label, bytes) {
  try {
    return ok(new TextDecoder(label, { fatal: true, ignoreBOM: true }).decode(bytes));
  } catch {
    return cnm('invalid-encoding', `input is not valid ${label}`);
  }
}

/**
 * Turn a string or byte array into text. Strips a UTF-8 or UTF-16 BOM, decodes
 * UTF-16LE/BE (BOM, or BOM-less UTF-16LE detected by an ASCII-looking NUL pattern,
 * which is what `secedit` output looks like), and refuses binary property lists.
 * Line endings are left untouched; use normalizeNewlines when they do not matter.
 */
export function decodeText(input, { maxBytes = MAX_INPUT_BYTES } = {}) {
  if (typeof input === 'string') {
    if (input.length > maxBytes) return cnm('too-large', `input exceeds ${maxBytes} bytes`);
    return ok(input.charCodeAt(0) === 0xfeff ? input.slice(1) : input, { encoding: 'string' });
  }
  if (!(input instanceof Uint8Array)) return cnm('invalid-input', 'expected a string or bytes');
  if (input.length > maxBytes) return cnm('too-large', `input exceeds ${maxBytes} bytes`);
  const head = Buffer.from(input.subarray(0, BPLIST_MAGIC.length)).toString('latin1');
  if (head === BPLIST_MAGIC) return cnm('binary-plist', 'binary bplist00 is not supported');

  let decoded;
  let encoding;
  if (input[0] === 0xef && input[1] === 0xbb && input[2] === 0xbf) {
    encoding = 'utf-8';
    decoded = decodeStrict('utf-8', input.subarray(3));
  } else if (input[0] === 0xff && input[1] === 0xfe) {
    encoding = 'utf-16le';
    decoded = input.length % 2 ? cnm('invalid-encoding', 'odd UTF-16 length') : decodeStrict('utf-16le', input.subarray(2));
  } else if (input[0] === 0xfe && input[1] === 0xff) {
    encoding = 'utf-16be';
    decoded = input.length % 2 ? cnm('invalid-encoding', 'odd UTF-16 length') : decodeStrict('utf-16le', swapBytes(input.subarray(2)));
  } else if (input.length >= 2 && input.length % 2 === 0 && input[0] !== 0 && input[1] === 0) {
    encoding = 'utf-16le';
    decoded = decodeStrict('utf-16le', input);
  } else {
    encoding = 'utf-8';
    decoded = decodeStrict('utf-8', input);
  }
  if (!decoded.ok) return decoded;
  if (decoded.value.includes('\0')) return cnm('binary-input', 'input contains NUL characters');
  return ok(decoded.value, { encoding });
}

export function normalizeNewlines(text) {
  return text.replace(/\r\n?/g, '\n');
}

/** decodeText then normalizeNewlines, the common entry for line-oriented parsers. */
export function readLines(input, options) {
  const decoded = decodeText(input, options);
  if (!decoded.ok) return decoded;
  const text = normalizeNewlines(decoded.value);
  return ok(text === '' ? [] : text.replace(/\n$/, '').split('\n'), { encoding: decoded.encoding });
}

/** The line of an offset, counted from 1. */
export function lineAt(text, index) {
  let n = 1;
  for (let i = 0; i < index; i += 1) if (text[i] === '\n') n += 1;
  return n;
}
